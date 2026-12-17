import React, { useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { AlertTriangle, Code, Download, FileText, Lock, Upload, X } from 'lucide-react';
import { db, saveDocumentCrashSafe, type DocumentPageSetup } from '../storage/db';
import { loadPersonalDictionary, savePersonalDictionary } from '../storage/personalDictionary';
import { usePrivacyStore, useVaultStore } from '../state/useStores';
import {
  workerDecryptBackup,
  workerDecryptDoc,
  workerEncryptBackup,
  workerEncryptDoc,
  workerExportDocument,
  type DocumentExportFormat,
} from '../workers/workerClient';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  docTitle: string;
  pageSetup: DocumentPageSetup;
  getCurrentContent: () => JSONContent | null;
  onBackupRestored: () => Promise<void>;
}

const FORMAT_OPTIONS: Array<{
  format: DocumentExportFormat;
  label: string;
  ext: string;
}> = [
  { format: 'docx', label: 'Word Document', ext: '.docx' },
  { format: 'pdf', label: 'PDF Document', ext: '.pdf' },
  { format: 'md', label: 'Markdown', ext: '.md' },
  { format: 'txt', label: 'Plain Text', ext: '.txt' },
  { format: 'rtf', label: 'Rich Text', ext: '.rtf' },
  { format: 'html', label: 'Web Page', ext: '.html' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  docTitle,
  pageSetup,
  getCurrentContent,
  onBackupRestored,
}) => {
  const { enabled: shieldOn, setPersonalWords } = usePrivacyStore();
  const { vaultEnabled, unlocked } = useVaultStore();

  const [backupPassword, setBackupPassword] = useState('');
  const [importPassword, setImportPassword] = useState('');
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

  const handleDownloadFormat = async (format: DocumentExportFormat) => {
    const content = getCurrentContent();
    if (!content) {
      setError('Unlock your notes or select a document first.');
      return;
    }
    setError(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const blob = await workerExportDocument(
        format,
        docTitle || 'Untitled Document',
        content,
        pageSetup,
      );
      triggerDownload(blob, `${safeSlug}.${format}`);
      setStatusMsg(`Downloaded ${safeSlug}.${format} to your device.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBackup = async () => {
    setError(null);
    setStatusMsg(null);
    if (!backupPassword && !(vaultEnabled && unlocked)) {
      setError('Enter a password (min. 6 characters) to protect the Safe Backup file.');
      return;
    }
    if (backupPassword && backupPassword.length < 6) {
      setError('Backup password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const allDocs = await db.documents.filter((d) => !d.deletedAt).toArray();
      const readyDocs: Array<{
        id: string;
        title: string;
        createdAt: number;
        updatedAt: number;
        wordCount: number;
        starred?: boolean;
        pageSetup?: DocumentPageSetup;
        content: JSONContent;
      }> = [];

      for (const d of allDocs) {
        let content: JSONContent | undefined = d.plainContent;
        if (d.encrypted && d.iv && d.ciphertext) {
          if (!unlocked) continue;
          content = await workerDecryptDoc(d.id, d.schemaVersion || 1, d.iv, d.ciphertext);
        }
        if (content) {
          readyDocs.push({
            id: d.id,
            title: d.title,
            createdAt: d.createdAt,
            updatedAt: d.updatedAt,
            wordCount: d.wordCount,
            starred: d.starred,
            pageSetup: d.pageSetup,
            content,
          });
        }
      }

      const personalWords = await loadPersonalDictionary(vaultEnabled, unlocked);
      const payloadJson = JSON.stringify({
        exportedAt: Date.now(),
        documents: readyDocs,
        personalWords,
      });

      const archive = await workerEncryptBackup(payloadJson, backupPassword || undefined);
      triggerDownload(
        new Blob([archive], { type: 'application/json' }),
        `silo-book-backup-${new Date().toISOString().slice(0, 10)}.privdoc`,
      );
      setBackupPassword('');
      setStatusMsg(`Saved ${readyDocs.length} note(s) into a Safe Backup file (.privdoc).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create Safe Backup');
    } finally {
      setBusy(false);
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
          starred?: boolean;
          pageSetup?: DocumentPageSetup;
          content: JSONContent;
        }>;
        personalWords?: string[];
      };
      if (!Array.isArray(parsed.documents)) {
        throw new Error('Invalid Safe Backup file');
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
            starred: doc.starred,
            pageSetup: doc.pageSetup,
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
            starred: doc.starred,
            pageSetup: doc.pageSetup,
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
      setImportPassword('');
      await onBackupRestored();
      setStatusMsg(`Restored ${parsed.documents.length} note(s) from Safe Backup.`);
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
      await restoreFromArchive(text, importPassword || undefined);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'PASSPHRASE_REQUIRED') {
        setPendingArchiveText(text);
        setError('This Safe Backup is password-protected. Enter its password below.');
      } else {
        setError(msg || 'Could not open Safe Backup file');
      }
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/65 p-4">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-6">
        <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3.5">
          <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
            Download to Device &amp; Save Safe Backup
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
              Downloaded document files are readable on your device. Use Safe Backup (.privdoc) if
              you want password protection.
            </span>
          </div>
        )}

        {/* Download Current Document */}
        <div className="mt-4">
          <h3 className="text-xs font-semibold text-neutral-950 dark:text-white">
            Download Current Document
          </h3>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {FORMAT_OPTIONS.map((item) => (
              <button
                key={item.format}
                type="button"
                disabled={busy || (vaultEnabled && !unlocked)}
                onClick={() => void handleDownloadFormat(item.format)}
                className="flex items-center justify-between gap-2 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2.5 text-left text-xs font-medium text-neutral-900 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-45 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  {item.format === 'html' || item.format === 'md' ? (
                    <Code className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400 shrink-0" />
                  ) : item.format === 'pdf' || item.format === 'docx' ? (
                    <Download className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400 shrink-0" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                  )}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="font-mono text-[10px] text-neutral-500">{item.ext}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Save Safe Backup */}
        <div className="mt-5 border-t border-neutral-200 dark:border-neutral-800 pt-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-neutral-950 dark:text-white">
            <Lock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Save Safe Backup (.privdoc — All Notes)</span>
          </div>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {vaultEnabled && unlocked
              ? 'Leave blank to use your app lock password, or choose a separate backup password.'
              : 'Choose a password to lock all your notes into one portable backup file.'}
          </p>

          <div className="mt-3 flex gap-2">
            <input
              type="password"
              value={backupPassword}
              onChange={(e) => setBackupPassword(e.target.value)}
              placeholder={
                vaultEnabled && unlocked ? 'Optional backup password' : 'Backup password (min 6 chars)'
              }
              className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSaveBackup()}
              className="bg-neutral-950 dark:bg-white px-3.5 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              Save Safe Backup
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
              Restore Safe Backup (.privdoc)
            </button>
          </div>

          {pendingArchiveText && (
            <div className="mt-3 flex gap-2">
              <input
                type="password"
                value={importPassword}
                onChange={(e) => setImportPassword(e.target.value)}
                placeholder="Enter backup password"
                className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void restoreFromArchive(pendingArchiveText, importPassword)}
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
