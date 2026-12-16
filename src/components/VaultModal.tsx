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
      setError(err instanceof Error ? err.message : 'Failed to lock vault');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!passphrase) {
      setError('Enter your passphrase.');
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
      'silo-book Recovery Key',
      '======================',
      '',
      `Recovery Key: ${generatedRecoveryKey}`,
      '',
      'Store this key offline in a password manager or printed safe place.',
      'If you forget your Vault passphrase, this key lets you unlock your',
      'notes and set a new passphrase.',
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/65 p-4">
      <div className="w-full max-w-md border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-6">
        {/* Step 2 of Vault Setup: Mandatory Recovery Key Confirmation */}
        {generatedRecoveryKey ? (
          <div>
            <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold text-base">
              <ShieldCheck className="w-5 h-5" />
              <span>Save Your Recovery Key</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              All notes are encrypted on your device before saving or syncing. Without this Recovery
              Key, forgotten passphrases cannot be reset.
            </p>

            <div className="mt-4 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 p-3 font-mono text-xs tracking-wider text-neutral-950 dark:text-white break-all select-all">
              {generatedRecoveryKey}
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={downloadRecoveryKeyFile}
                className="flex-1 inline-flex items-center justify-center gap-1.5 bg-neutral-950 dark:bg-white px-3 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 cursor-pointer"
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
                className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                {copiedRecovery ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedRecovery ? 'Copied' : 'Copy'}
              </button>
            </div>

            <label className="mt-4 flex items-center gap-2 text-xs text-neutral-800 dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={recoveryConfirmed}
                onChange={(e) => setRecoveryConfirmed(e.target.checked)}
                className="h-4 w-4 accent-indigo-700"
              />
              <span>I have saved this Recovery Key safely.</span>
            </label>

            <button
              type="button"
              disabled={!recoveryConfirmed}
              onClick={() => {
                setGeneratedRecoveryKey(null);
                onClose();
              }}
              className="mt-4 w-full bg-indigo-700 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-40 cursor-pointer"
            >
              Finish &amp; Return to Notes
            </button>
          </div>
        ) : showSetupForm ? (
          /* Setup New Vault / Cloud E2EE Passphrase */
          <div>
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                  {isAuthenticatedCloud ? 'Set Sync Passphrase' : 'Protect Notes with Passphrase'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {isAuthenticatedCloud
                ? 'Choose a passphrase separate from your login password so only your devices can read your notes.'
                : 'Protect your local notes with a passphrase. Everything stays encrypted on your device.'}
            </p>

            <form onSubmit={(e) => void handleEnableVault(e)} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Passphrase (min. 8 characters)
                </label>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  autoFocus
                  className="mt-1 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Confirm Passphrase
                </label>
                <input
                  type="password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  className="mt-1 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                />
              </div>

              {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="border border-neutral-300 dark:border-neutral-700 px-3.5 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? 'Setting Up...'
                    : isAuthenticatedCloud
                      ? 'Save Passphrase'
                      : 'Lock Notes'}
                </button>
              </div>
            </form>
          </div>
        ) : !unlocked ? (
          /* Unlock or Recover Vault */
          <div>
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                  {isAuthenticatedCloud ? 'Unlock Synced Notes' : 'Vault Locked'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setTab('passphrase');
                  setError(null);
                }}
                className={`py-1.5 transition-colors cursor-pointer ${
                  tab === 'passphrase'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 font-medium'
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
                className={`py-1.5 transition-colors cursor-pointer ${
                  tab === 'recovery'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 font-medium'
                }`}
              >
                Recovery Key
              </button>
            </div>

            {tab === 'passphrase' ? (
              <form onSubmit={(e) => void handleUnlock(e)} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Enter Passphrase
                  </label>
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    autoFocus
                    className="mt-1 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-indigo-700 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Unlocking...' : 'Unlock Notes'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleRecover(e)} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    32-Character Recovery Key
                  </label>
                  <input
                    type="text"
                    value={recoveryInput}
                    onChange={(e) => setRecoveryInput(e.target.value)}
                    placeholder="XXXX-XXXX-XXXX-..."
                    className="mt-1 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 font-mono text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    New Passphrase (min. 8 characters)
                  </label>
                  <input
                    type="password"
                    value={passphrase}
                    onChange={(e) => setPassphrase(e.target.value)}
                    className="mt-1 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Confirm New Passphrase
                  </label>
                  <input
                    type="password"
                    value={confirmPassphrase}
                    onChange={(e) => setConfirmPassphrase(e.target.value)}
                    className="mt-1 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-sm text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                  />
                </div>
                {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-indigo-700 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Recovering...' : 'Recover & Set New Passphrase'}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Vault Preferences when Unlocked */
          <div>
            <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-3">
              <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
                Auto-Lock Preferences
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
            <div className="mt-4 space-y-3 text-xs">
              <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                Lock Notes After Inactivity
                <select
                  value={autoLockMinutes}
                  onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
                  className="mt-1.5 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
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
                className="bg-neutral-950 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 cursor-pointer"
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
