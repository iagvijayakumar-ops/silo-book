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

  const safeSlug = (docTitle || 'silo-book-note')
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
      setError('Unlock the Vault or select a document before exporting.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const blob = await workerExportDocument(format, docTitle || 'Untitled Document', content);
      triggerDownload(blob, `${safeSlug}.${format}`);
      setStatusMsg(`Exported ${safeSlug}.${format} locally.`);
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
      setError('Enter a backup passphrase (min. 6 characters) to encrypt the .privdoc archive.');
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
      setStatusMsg(`Exported ${decryptedDocs.length} document(s) into encrypted .privdoc archive.`);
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
        setError('This .privdoc archive is passphrase-protected. Enter the passphrase below.');
      } else {
        setError(msg || 'Failed to decrypt backup archive');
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
        throw new Error('Invalid backup archive structure');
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
      setStatusMsg(`Restored ${parsed.documents.length} document(s) into local library.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3.5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Offline Export &amp; Encrypted Backup
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {(shieldOn || vaultEnabled) && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/35 p-3 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              PDF and TXT exports write unencrypted plaintext files to your device disk. Use
              encrypted .privdoc archives for portable backups.
            </span>
          </div>
        )}

        {/* Section 1: Current Document Plaintext Exports */}
        <div className="mt-4">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Current Document
          </h3>
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy || (vaultEnabled && !unlocked)}
              onClick={() => void handlePlainExport('pdf')}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
            >
              <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Export PDF
            </button>
            <button
              type="button"
              disabled={busy || (vaultEnabled && !unlocked)}
              onClick={() => void handlePlainExport('txt')}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              Export Plain Text (.txt)
            </button>
          </div>
        </div>

        {/* Section 2: Encrypted .privdoc Library Archive */}
        <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Encrypted .privdoc Library Archive (All Documents)</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {vaultEnabled && unlocked
              ? 'Leave passphrase blank to encrypt with your Vault key, or enter a portable archive passphrase.'
              : 'Enter a passphrase to encrypt your portable .privdoc backup with AES-256-GCM.'}
          </p>

          <div className="mt-3 flex gap-2">
            <input
              type="password"
              value={backupPassphrase}
              onChange={(e) => setBackupPassphrase(e.target.value)}
              placeholder={vaultEnabled && unlocked ? 'Optional portable passphrase' : 'Archive passphrase (min 6 chars)'}
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleExportPrivdoc()}
              className="rounded-lg bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-45 whitespace-nowrap cursor-pointer"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
                placeholder="Enter backup archive passphrase"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void restoreFromArchive(pendingArchiveText, importPassphrase)}
                className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer"
              >
                Decrypt &amp; Restore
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
