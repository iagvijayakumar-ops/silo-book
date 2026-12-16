import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Download,
  KeyRound,
  Laptop,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { CloudDeviceRow } from '../services/cloudSyncAdapter';
import { syncService } from '../services/syncService';
import { getOrCreateDeviceMeta, getVaultMeta } from '../storage/db';
import { useAuthSyncStore, useVaultStore } from '../state/useStores';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  onOpenExport: () => void;
  onOpenSecurityModel: () => void;
  onOpenVault: () => void;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  onOpenAuth,
  onOpenExport,
  onOpenSecurityModel,
  onOpenVault,
  onSignOut,
  onSyncNow,
}) => {
  const { account, authMode, autoSyncEnabled, syncStatus, setAutoSyncEnabled } = useAuthSyncStore();
  const { vaultEnabled, autoLockMinutes, setAutoLockMinutes } = useVaultStore();

  const [tab, setTab] = useState<'account' | 'devices' | 'encryption'>('account');
  const [devices, setDevices] = useState<CloudDeviceRow[]>([]);
  const [currentDeviceId, setCurrentDeviceId] = useState('');
  const [deviceNameInput, setDeviceNameInput] = useState('');
  const [devicesLoading, setDevicesLoading] = useState(false);

  // Passphrase rotation form
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmNewPass, setConfirmNewPass] = useState('');
  const [newRecoveryKey, setNewRecoveryKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMsg(null);
    setNewRecoveryKey(null);
    void (async () => {
      const dev = await getOrCreateDeviceMeta();
      setCurrentDeviceId(dev.deviceId);
      setDeviceNameInput(dev.deviceName);
      if (account?.userId && syncService.hasBackend()) {
        setDevicesLoading(true);
        try {
          const list = await syncService.listDevices(account.userId);
          setDevices(list);
        } catch {
          // Offline or unavailable
        } finally {
          setDevicesLoading(false);
        }
      } else {
        setDevices([]);
      }
    })();
  }, [open, account?.userId]);

  if (!open) return null;

  const handleRenameDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deviceNameInput.trim()) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      if (account?.userId && syncService.hasBackend()) {
        await syncService.registerCurrentDevice(account.userId, deviceNameInput.trim());
        setDevices(await syncService.listDevices(account.userId));
      }
      setMsg('Device name updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update device name.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeDevice = async (deviceId: string) => {
    if (!account?.userId) return;
    setBusy(true);
    setError(null);
    try {
      await syncService.revokeDevice(account.userId, deviceId);
      setDevices(await syncService.listDevices(account.userId));
      setMsg('Device removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove device.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    if (newPass.length < 8) {
      setError('New passphrase must be at least 8 characters.');
      return;
    }
    if (newPass !== confirmNewPass) {
      setError('New passphrases do not match.');
      return;
    }
    setBusy(true);
    try {
      if (account?.userId && syncService.hasBackend()) {
        const res = await syncService.changeCloudPassphrase(account.userId, curPass, newPass);
        setNewRecoveryKey(res.recoveryKey);
      } else {
        const meta = await getVaultMeta();
        if (!meta?.header) throw new Error('Passphrase lock is not initialized.');
        const { encryptionService } = await import('../services/encryptionService');
        const { saveVaultMeta } = await import('../storage/db');
        const res = await encryptionService.changePassphrase(curPass, newPass, meta.header);
        await saveVaultMeta({ id: 'primary', enabled: true, header: res.header, updatedAt: Date.now() });
        setNewRecoveryKey(res.recoveryKey);
      }
      setCurPass('');
      setNewPass('');
      setConfirmNewPass('');
      setMsg('Passphrase updated. Save your new Recovery Key below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change passphrase.');
    } finally {
      setBusy(false);
    }
  };

  const formatSyncState = (status: string) => {
    if (status === 'synced') return 'Synced';
    if (status === 'syncing') return 'Syncing';
    if (status === 'offline') return 'Offline';
    if (status === 'conflict') return 'Needs review';
    if (status === 'error') return 'Retry pending';
    return 'Local only';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/65 p-4">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-neutral-950 dark:text-white">
              Settings
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              Account, sync, devices, and Vault security.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 grid grid-cols-3 border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`py-1.5 cursor-pointer ${
              tab === 'account'
                ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                : 'text-neutral-600 dark:text-neutral-400 font-medium'
            }`}
          >
            Account &amp; Sync
          </button>
          <button
            type="button"
            onClick={() => setTab('devices')}
            className={`py-1.5 cursor-pointer ${
              tab === 'devices'
                ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                : 'text-neutral-600 dark:text-neutral-400 font-medium'
            }`}
          >
            Devices
          </button>
          <button
            type="button"
            onClick={() => setTab('encryption')}
            className={`py-1.5 cursor-pointer ${
              tab === 'encryption'
                ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                : 'text-neutral-600 dark:text-neutral-400 font-medium'
            }`}
          >
            Vault Security
          </button>
        </div>

        {tab === 'account' && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="border border-neutral-300 dark:border-neutral-700 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-neutral-950 dark:text-white">
                  <Cloud className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                  <span>{authMode === 'authenticated' ? 'Cloud Sync Connected' : 'Local Only Mode'}</span>
                </div>
                {authMode === 'authenticated' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-1 border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="bg-indigo-700 px-3 py-1.5 font-semibold text-white hover:bg-indigo-800 cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                )}
              </div>

              {account ? (
                <div className="space-y-1 text-neutral-600 dark:text-neutral-400">
                  <div>
                    Email:{' '}
                    <strong className="text-neutral-950 dark:text-white">
                      {account.email ?? 'Signed-in account'}
                    </strong>
                  </div>
                  <div>
                    Sync:{' '}
                    <span className="font-medium text-neutral-950 dark:text-white">
                      {formatSyncState(syncStatus.status)}
                    </span>
                    {syncStatus.lastSyncedAt && (
                      <span className="ml-2 text-neutral-500 font-mono tabular-nums">
                        (Last synced {new Date(syncStatus.lastSyncedAt).toLocaleTimeString()})
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Notes are saved privately on this device. Signing in is optional and lets you sync
                  encrypted notes across devices.
                </p>
              )}

              {authMode === 'authenticated' && (
                <div className="flex items-center justify-between pt-2.5 border-t border-neutral-200 dark:border-neutral-800">
                  <label className="flex items-center gap-2 cursor-pointer text-neutral-700 dark:text-neutral-300">
                    <input
                      type="checkbox"
                      checked={autoSyncEnabled}
                      onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                      className="h-4 w-4 accent-indigo-700"
                    />
                    <span>Automatic background sync</span>
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSyncNow()}
                    className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Now
                  </button>
                </div>
              )}
            </div>

            <div className="border border-neutral-300 dark:border-neutral-700 p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-semibold text-neutral-950 dark:text-white">
                  Backups &amp; Export
                </div>
                <div className="text-neutral-500 dark:text-neutral-400">
                  Save encrypted .privdoc archives, PDFs, or plain text files anytime.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExport();
                }}
                className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export / Backup
              </button>
            </div>
          </div>
        )}

        {tab === 'devices' && (
          <div className="mt-4 space-y-4 text-xs">
            <form
              onSubmit={(e) => void handleRenameDevice(e)}
              className="border border-neutral-300 dark:border-neutral-700 p-4 space-y-2.5"
            >
              <label className="block font-semibold text-neutral-950 dark:text-white">
                This Device Name
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={deviceNameInput}
                  onChange={(e) => setDeviceNameInput(e.target.value)}
                  className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-1.5 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="bg-neutral-950 dark:bg-white px-3 py-1.5 font-semibold text-white dark:text-neutral-950 hover:opacity-90 cursor-pointer"
                >
                  Save Name
                </button>
              </div>
            </form>

            {account ? (
              <div className="border border-neutral-300 dark:border-neutral-700 divide-y divide-neutral-200 dark:divide-neutral-800">
                <div className="px-4 py-2.5 font-semibold text-neutral-950 dark:text-white flex items-center justify-between">
                  <span>Synced Devices</span>
                  {devicesLoading && (
                    <span className="text-[11px] font-normal text-neutral-500">Loading...</span>
                  )}
                </div>
                {devices.length === 0 ? (
                  <div className="px-4 py-5 text-center text-neutral-500">
                    No synced devices listed yet. Run Sync Now to connect this browser.
                  </div>
                ) : (
                  devices.map((d) => {
                    const isCurrent = d.device_id === currentDeviceId;
                    return (
                      <div key={d.device_id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-medium text-neutral-950 dark:text-white">
                            <Laptop className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                            <span className="truncate">{d.device_name}</span>
                            {isCurrent && (
                              <span className="text-[11px] text-indigo-700 dark:text-indigo-400 font-semibold">
                                (This device)
                              </span>
                            )}
                            {d.revoked_at && (
                              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                                (Removed)
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-neutral-500 font-mono tabular-nums pl-5">
                            Last active: {new Date(d.last_seen_at).toLocaleString()}
                          </div>
                        </div>

                        {!isCurrent && !d.revoked_at && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRevokeDevice(d.device_id)}
                            className="inline-flex items-center gap-1 border border-rose-300 dark:border-rose-800 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            Remove
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="border border-neutral-300 dark:border-neutral-700 p-4 text-neutral-500 dark:text-neutral-400">
                Sign in to manage multiple devices and remove lost devices.
              </div>
            )}
          </div>
        )}

        {tab === 'encryption' && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="border border-neutral-300 dark:border-neutral-700 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-neutral-950 dark:text-white">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>{vaultEnabled ? 'Vault Passphrase Active' : 'Passphrase Lock Off'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVault();
                  }}
                  className="border border-neutral-300 dark:border-neutral-700 px-3 py-1 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  {vaultEnabled ? 'Vault Status' : 'Set Passphrase'}
                </button>
              </div>

              {vaultEnabled && (
                <label className="block font-medium text-neutral-700 dark:text-neutral-300">
                  Lock Notes After Inactivity
                  <select
                    value={autoLockMinutes}
                    onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
                    className="mt-1 w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-2 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                  >
                    <option value={2}>2 minutes</option>
                    <option value={5}>5 minutes (Recommended)</option>
                    <option value={15}>15 minutes</option>
                    <option value={0}>Manual lock only</option>
                  </select>
                </label>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSecurityModel();
                }}
                className="text-indigo-700 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
              >
                Read Privacy &amp; Security Guide →
              </button>
            </div>

            {vaultEnabled && (
              <form
                onSubmit={(e) => void handleChangePassphrase(e)}
                className="border border-neutral-300 dark:border-neutral-700 p-4 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 font-semibold text-neutral-950 dark:text-white">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                  <span>Change Vault Passphrase</span>
                </div>
                <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                  Updates your passphrase and issues a fresh Recovery Key without touching your notes.
                </p>
                <input
                  type="password"
                  value={curPass}
                  onChange={(e) => setCurPass(e.target.value)}
                  placeholder="Current passphrase"
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-1.5 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                />
                <input
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="New passphrase (min. 8 chars)"
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-1.5 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                />
                <input
                  type="password"
                  value={confirmNewPass}
                  onChange={(e) => setConfirmNewPass(e.target.value)}
                  placeholder="Confirm new passphrase"
                  className="w-full border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-3 py-1.5 text-xs text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="bg-indigo-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Updating...' : 'Update Passphrase'}
                </button>

                {newRecoveryKey && (
                  <div className="mt-3 border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3 space-y-2">
                    <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                      New Recovery Key Generated
                    </div>
                    <div className="font-mono text-[11px] break-all select-all text-neutral-950 dark:text-white">
                      {newRecoveryKey}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(newRecoveryKey);
                        setCopiedKey(true);
                      }}
                      className="inline-flex items-center gap-1 border border-emerald-400 dark:border-emerald-800 px-2 py-1 text-[11px] font-medium cursor-pointer"
                    >
                      {copiedKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedKey ? 'Copied' : 'Copy Recovery Key'}
                    </button>
                  </div>
                )}
              </form>
            )}
          </div>
        )}

        {msg && <p className="mt-3 text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}
        {error && <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>
    </div>
  );
};
