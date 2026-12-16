import React, { useState } from 'react';
import { Check, Copy, Download, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { syncService } from '../services/syncService';
import { db, getVaultMeta, saveDocumentCrashSafe, saveVaultMeta } from '../storage/db';
import { migratePersonalDictionaryToVault } from '../storage/personalDictionary';
import { useAuthSyncStore, useVaultStore } from '../state/useStores';
import {
  workerEncryptDoc,
  workerInitVault,
  workerRecoverVault,
  workerUnlockVault,
} from '../workers/workerClient';

interface VaultModalProps {
  open: boolean;
  onClose: () => void;
  onVaultReady: () => Promise<void>;
}

export const VaultModal: React.FC<VaultModalProps> = ({ open, onClose, onVaultReady }) => {
  const { vaultEnabled, unlocked, autoLockMinutes, setVaultEnabled, setUnlocked, setAutoLockMinutes } =
    useVaultStore();
  const { account, authMode, cloudKeyMissingOnServer, setCloudKeyMissingOnServer } =
    useAuthSyncStore();

  const [tab, setTab] = useState<'passphrase' | 'recovery'>('passphrase');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [recoveryInput, setRecoveryInput] = useState('');
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(null);
  const [recoveryConfirmed, setRecoveryConfirmed] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isAuthenticatedCloud = authMode === 'authenticated' && account?.userId;

  const resetForm = () => {
    setPassphrase('');
    setConfirmPassphrase('');
    setRecoveryInput('');
    setError(null);
  };

  const encryptAllPlainDocsLocally = async () => {
    const allDocs = await db.documents.toArray();
    for (const doc of allDocs) {
      if (!doc.encrypted && doc.plainContent) {
        const { iv, ciphertext } = await workerEncryptDoc(
          doc.id,
          doc.schemaVersion || 1,
          doc.plainContent,
        );
        await saveDocumentCrashSafe(
          {
            ...doc,
            encrypted: true,
            schemaVersion: doc.schemaVersion || 1,
            iv,
            ciphertext,
          },
          { queueForSync: false },
        );
        await db.documents.update(doc.id, {
          plainContent: undefined,
          prevPlainContent: undefined,
        });
      }
    }
    await migratePersonalDictionaryToVault();
  };

  const handleEnableVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (passphrase.length < 8) {
      setError('Choose a passphrase of at least 8 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('Passphrases do not match.');
      return;
    }

    setBusy(true);
    try {
      let header;
      let recoveryKey;

      if (isAuthenticatedCloud && syncService.hasBackend()) {
        const res = await syncService.setupAndUploadCloudKey(account.userId, passphrase);
        header = res.header;
        recoveryKey = res.recoveryKey;
        setCloudKeyMissingOnServer(false);
      } else {
        const res = await workerInitVault(passphrase);
        header = res.header;
        recoveryKey = res.recoveryKey;
        await saveVaultMeta({
          id: 'primary',
          enabled: true,
          header,
          updatedAt: Date.now(),
        });
      }

      await encryptAllPlainDocsLocally();

      setVaultEnabled(true);
      setUnlocked(true);
      setGeneratedRecoveryKey(recoveryKey);
      setRecoveryConfirmed(false);
      resetForm();
      await onVaultReady();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize encryption vault');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passphrase) {
      setError('Enter your encryption passphrase.');
      return;
    }
    setBusy(true);
    try {
      if (isAuthenticatedCloud) {
        await syncService.unlockCloudKey(account.userId, passphrase);
      } else {
        const meta = await getVaultMeta();
        if (!meta?.header) {
          throw new Error('Vault header missing.');
        }
        await workerUnlockVault(passphrase, meta.header);
      }
      setUnlocked(true);
      resetForm();
      await onVaultReady();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unlock failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!recoveryInput.trim()) {
      setError('Enter your 32-character Recovery Key.');
      return;
    }
    if (passphrase.length < 8) {
      setError('New passphrase must be at least 8 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('New passphrases do not match.');
      return;
    }

    setBusy(true);
    try {
      if (isAuthenticatedCloud) {
        await syncService.recoverAndRotateCloudKey(account.userId, recoveryInput, passphrase);
      } else {
        const meta = await getVaultMeta();
        if (!meta?.header) {
          throw new Error('Vault header missing.');
        }
        const { header } = await workerRecoverVault(recoveryInput, passphrase, meta.header);
        await saveVaultMeta({
          id: 'primary',
          enabled: true,
          header,
          updatedAt: Date.now(),
        });
      }
      setUnlocked(true);
      resetForm();
      await onVaultReady();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery failed');
    } finally {
      setBusy(false);
    }
  };

  const downloadRecoveryKeyFile = () => {
    if (!generatedRecoveryKey) return;
    const text = [
      'silo-book — Your world. Your words.',
      'End-to-End Encryption Recovery Key',
      '==================================',
      '',
      `Recovery Key: ${generatedRecoveryKey}`,
      '',
      'Store this key offline in a password manager or printed safe place.',
      'If you forget your Encryption Passphrase, this key lets you decrypt your',
      'documents across devices and set a new passphrase.',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silo-book-recovery-key-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setRecoveryConfirmed(true);
  };

  const showSetupForm = !vaultEnabled || cloudKeyMissingOnServer;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        {/* Step 2 of Vault Setup: Mandatory Recovery Key Confirmation */}
        {generatedRecoveryKey ? (
          <div>
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-base">
              <ShieldCheck className="w-5 h-5" />
              <span>Encryption Ready — Save Your Recovery Key</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              All documents are encrypted with AES-256-GCM before saving or syncing. Neither silo-book
              nor the cloud database can recover lost passphrases without this Recovery Key.
            </p>

            <div className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs tracking-wider text-slate-900 dark:text-slate-100 break-all select-all">
              {generatedRecoveryKey}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={downloadRecoveryKeyFile}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Key (.txt)
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(generatedRecoveryKey);
                  setCopiedRecovery(true);
                  setRecoveryConfirmed(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {copiedRecovery ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedRecovery ? 'Copied' : 'Copy'}
              </button>
            </div>

            <label className="mt-4 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={recoveryConfirmed}
                onChange={(e) => setRecoveryConfirmed(e.target.checked)}
                className="h-4 w-4 accent-indigo-600"
              />
              <span>I have saved this Recovery Key securely.</span>
            </label>

            <button
              type="button"
              disabled={!recoveryConfirmed}
              onClick={() => {
                setGeneratedRecoveryKey(null);
                onClose();
              }}
              className="mt-4 w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40 cursor-pointer"
            >
              Finish &amp; Return to Notebook
            </button>
          </div>
        ) : showSetupForm ? (
          /* Setup New Vault / Cloud E2EE Passphrase */
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {isAuthenticatedCloud
                    ? 'Set Cloud Encryption Passphrase'
                    : 'Enable Local Vault Encryption'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {isAuthenticatedCloud
                ? 'Choose an encryption passphrase separate from your login password. It derives your AES-256-GCM key locally via Argon2id so the cloud server never sees readable documents.'
                : 'Currently running in Quick Local Mode. Setting a passphrase derives a non-extractable AES-256-GCM key via Argon2id in an isolated Web Worker.'}
            </p>

            <form onSubmit={(e) => void handleEnableVault(e)} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Encryption Passphrase (min. 8 characters)
                </label>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  autoFocus
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Confirm Passphrase
                </label>
                <input
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? 'Deriving Key...'
                    : isAuthenticatedCloud
                      ? 'Create Encryption Key'
                      : 'Encrypt Local Vault'}
                </button>
              </div>
            </form>
          </div>
        ) : !unlocked ? (
          /* Unlock or Recover Vault / Cloud E2EE */
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {isAuthenticatedCloud ? 'Unlock Encrypted Notes' : 'Vault Locked'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 flex gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('passphrase');
                  setError(null);
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  tab === 'passphrase'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Passphrase
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('recovery');
                  setError(null);
                }}
                className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  tab === 'recovery'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Recovery Key
              </button>
            </div>

            {tab === 'passphrase' ? (
              <form onSubmit={(e) => void handleUnlock(e)} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Enter Encryption Passphrase
                  </label>
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    autoFocus
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Unlocking (Argon2id)...' : 'Unlock Encrypted Workspace'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleRecover(e)} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    32-Character Recovery Key
                  </label>
                  <input
                    type="text"
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX-..."
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    New Passphrase (min. 8 characters)
                  </label>
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Confirm New Passphrase
                  </label>
                  <input
                    type="password"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Recovering...' : 'Recover & Set New Passphrase'}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Vault Preferences when Unlocked */
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Vault Lock Preferences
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
            <div className="mt-4 space-y-3 text-xs">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                Auto-Lock After Inactivity
                <select
                  value={autoLockMinutes}
                  onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value={2}>2 minutes</option>
                  <option value={5}>5 minutes (Recommended)</option>
                  <option value={15}>15 minutes</option>
                  <option value={0}>Manual lock only</option>
                </select>
              </label>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
