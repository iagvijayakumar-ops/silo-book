import React, { useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { AlertTriangle, Download, FileText, Lock, Upload, X } from 'lucide-react';
import { db, saveDocumentCrashSafe } from '../storage/db';
import { usePrivacyStore, useVaultStore } from '../state/useStores';
import {
  workerDecryptBackup,
  workerDecryptDoc,
  workerEncryptBackup,
  workerEncryptDoc,
  workerExportDocument,
} from '../workers/workerClient';
import { loadPersonalDictionary, savePersonalDictionary } from '../storage/personalDictionary';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  docTitle: string;
  getCurrentContent: () => JSONContent | null;
  onBackupRestored: () => Promise<void>;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  docTitle,
  getCurrentContent,
  onBackupRestored,
}) => {
  const { enabled: shieldOn, setPersonalWords } = usePrivacyStore();
  const { vaultEnabled, unlocked } = useVaultStore();

  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [importPassphrase, setImportPassphrase] = useState('');
  const [pendingArchiveText, setPendingArchiveText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const safeSlug =
    (docTitle || 'silo-book-note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'document';

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePlainExport = async (format: 'pdf' | 'txt') => {
    const content = getCurrentContent();
    if (!content) {
      setError('Unlock your notes or select a note before exporting.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const blob = await workerExportDocument(format, docTitle || 'Untitled Note', content);
      triggerDownload(blob, `${safeSlug}.${format}`);
      setStatusMsg(`Saved ${safeSlug}.${format} to your device.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  const handleExportPrivdoc = async () => {
    setError(null);
    setStatusMsg(null);
    if (!backupPassphrase && !(vaultEnabled && unlocked)) {
      setError('Enter a passphrase (min. 6 characters) to protect the .privdoc backup.');
      return;
    }
    if (backupPassphrase && backupPassphrase.length < 6) {
      setError('Backup passphrase must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const allDocs = await db.documents.filter((d) => !d.deletedAt).toArray();
      const decryptedDocs: Array<{
        id: string;
        title: string;
        createdAt: number;
        updatedAt: number;
        wordCount: number;
        content: JSONContent;
      }> = [];

      for (const d of allDocs) {
        let content: JSONContent | undefined = d.plainContent;
        if (d.encrypted && d.iv && d.ciphertext) {
          if (!unlocked) continue;
          content = await workerDecryptDoc(d.id, d.schemaVersion || 1, d.iv, d.ciphertext);
        }
        if (content) {
          decryptedDocs.push({
            id: d.id,
            title: d.title,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
            wordCount: d.wordCount,
            content,
          });
        }
      }

      const personalWords = await loadPersonalDictionary(vaultEnabled, unlocked);
      const payloadJson = JSON.stringify({
        exportedAt: Date.now(),
        documents: decryptedDocs,
        personalWords,
      });

      const archive = await workerEncryptBackup(payloadJson, backupPassphrase || undefined);
      triggerDownload(
        new Blob([archive], { type: 'application/json' }),
        `silo-book-backup-${new Date().toISOString().slice(0, 10)}.privdoc`,
      );
      setBackupPassphrase('');
      setStatusMsg(`Saved ${decryptedDocs.length} note(s) into encrypted .privdoc backup.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup creation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setStatusMsg(null);
    const text = await file.text();
    try {
      await restoreFromArchive(text, importPassphrase || undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'PASSPHRASE_REQUIRED') {
        setPendingArchiveText(text);
        setError('This .privdoc backup is protected. Enter its passphrase below.');
      } else {
        setError(msg || 'Failed to open backup file');
      }
    } finally {
      e.target.value = '';
    }
  };

  const restoreFromArchive = async (archiveText: string, pass?: string) => {
    setBusy(true);
    try {
      const plainJson = await workerDecryptBackup(archiveText, pass);
      const parsed = JSON.parse(plainJson) as {
        documents?: Array<{
          id: string;
          title: string;
          createdAt: number;
          updatedAt: number;
          wordCount: number;
          content: JSONContent;
        }>;
        personalWords?: string[];
      };
      if (!Array.isArray(parsed.documents)) {
        throw new Error('Invalid backup file');
      }

      for (const doc of parsed.documents) {
        if (vaultEnabled && unlocked) {
          const { iv, ciphertext } = await workerEncryptDoc(doc.id, 1, doc.content);
          await saveDocumentCrashSafe({
            id: doc.id,
            title: doc.title,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            wordCount: doc.wordCount,
            encrypted: true,
            schemaVersion: 1,
            iv,
            ciphertext,
          });
        } else {
          await saveDocumentCrashSafe({
            id: doc.id,
            title: doc.title,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            wordCount: doc.wordCount,
            encrypted: false,
            schemaVersion: 1,
            plainContent: doc.content,
          });
        }
      }

      if (Array.isArray(parsed.personalWords) && parsed.personalWords.length > 0) {
        const existing = await loadPersonalDictionary(vaultEnabled, unlocked);
        const merged = Array.from(new Set([...existing, ...parsed.personalWords]));
        await savePersonalDictionary(merged, vaultEnabled, unlocked);
        setPersonalWords(merged);
      }

      setPendingArchiveText(null);
      setImportPassphrase('');
      await onBackupRestored();
      setStatusMsg(`Restored ${parsed.documents.length} note(s).`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/65 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-6">
        <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3.5">
          <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
            Export &amp; Encrypted Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {(shieldOn || vaultEnabled) && (
          <div className="mt-4 flex items-start gap-2.5 border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 p-3 text-xs text-amber-950 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              PDF and TXT exports save readable files on your device. Use .privdoc for encrypted
              portable backups.
            </span>
          </div>
        )}

        {/* Current Note Export */}
        <div className="mt-4">
          <h3 className="text-xs font-semibold text-neutral-950 dark:text-white">Current Note</h3>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy || (vaultEnabled && !unlocked)}
              onClick={() => void handlePlainExport('pdf')}
              className="inline-flex items-center justify-center gap-2 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2.5 text-xs font-medium text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              Export PDF
            </button>
            <button
              type="button"
              disabled={busy || (vaultEnabled && !unlocked)}
              onClick={() => void handlePlainExport('txt')}
              className="inline-flex items-center justify-center gap-2 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2.5 text-xs font-medium text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-45 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-neutral-600 dark:text-neutral-300" />
              Export Plain Text (.txt)
            </button>
          </div>
        </div>

        {/* Encrypted Backup */}
        <div className="mt-5 border-t border-neutral-200 dark:border-neutral-800 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-950 dark:text-white">
            <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Encrypted Backup (.privdoc — All Notes)</span>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {vaultEnabled && unlocked
              ? 'Leave blank to use your Vault passphrase, or set a separate backup passphrase.'
              : 'Enter a passphrase to protect your portable .privdoc backup file.'}
          </p>

          <div className="mt-3 flex gap-2">
            <input
              type="password"
              value={backupPassphrase}
              onChange={(e) => setBackupPassphrase(e.target.value)}
              placeholder={vaultEnabled && unlocked ? 'Optional backup passphrase' : 'Backup passphrase (min 6 chars)'}
              className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExportPrivdoc()}
              className="bg-neutral-950 dark:bg-white px-3.5 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              Save .privdoc
            </button>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".privdoc,application/json"
              onChange={(e) => void handleSelectBackupFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Restore from .privdoc
            </button>
          </div>

          {pendingArchiveText && (
            <div className="mt-3 flex gap-2">
              <input
                type="password"
                value={importPassphrase}
                onChange={(e) => setImportPassphrase(e.target.value)}
                placeholder="Enter backup passphrase"
                className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void restoreFromArchive(pendingArchiveText, importPassphrase)}
                className="bg-indigo-700 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-800 cursor-pointer"
              >
                Unlock &amp; Restore
              </button>
            </div>
          )}
        </div>

        {statusMsg && (
          <p className="mt-4 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            {statusMsg}
          </p>
        )}
        {error && <p className="mt-4 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    </div>
  );
};
