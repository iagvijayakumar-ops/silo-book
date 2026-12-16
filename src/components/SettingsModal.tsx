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
      setMsg('Device revoked. Sign-out or rotation stops future sync from that device.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke device.');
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
        if (!meta?.header) throw new Error('Local vault header not initialized.');
        const { encryptionService } = await import('../services/encryptionService');
        const { saveVaultMeta } = await import('../storage/db');
        const res = await encryptionService.changePassphrase(curPass, newPass, meta.header);
        await saveVaultMeta({ id: 'primary', enabled: true, header: res.header, updatedAt: Date.now() });
        setNewRecoveryKey(res.recoveryKey);
      }
      setCurPass('');
      setNewPass('');
      setConfirmNewPass('');
      setMsg('Encryption passphrase rotated. Save your new Recovery Key below.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change passphrase.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              silo-book Settings
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Your world. Your words. Manage account, sync, devices, and encryption.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-4 flex gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'account'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Account &amp; Sync
          </button>
          <button
            type="button"
            onClick={() => setTab('devices')}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'devices'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Devices
          </button>
          <button
            type="button"
            onClick={() => setTab('encryption')}
            className={`flex-1 rounded-md py-1.5 text-xs font-medium cursor-pointer ${
              tab === 'encryption'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Security &amp; Keys
          </button>
        </div>

        {tab === 'account' && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <Cloud className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{authMode === 'authenticated' ? 'Cloud Account Connected' : 'Guest / Local Mode'}</span>
                </div>
                {authMode === 'authenticated' ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
                    className="rounded-md bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                )}
              </div>

              {account ? (
                <div className="space-y-1 text-slate-600 dark:text-slate-400">
                  <div>
                    Email: <strong className="text-slate-900 dark:text-slate-100">{account.email ?? 'Authenticated user'}</strong>
                  </div>
                  <div>
                    Provider: <span className="capitalize">{account.provider}</span>
                  </div>
                  <div>
                    Sync Status:{' '}
                    <span className="font-medium text-slate-900 dark:text-slate-100">
                      {syncStatus.status}
                    </span>
                    {syncStatus.lastSyncedAt && (
                      <span className="ml-2 text-slate-500">
                        (Last synced {new Date(syncStatus.lastSyncedAt).toLocaleTimeString()})
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                  You are writing 100% locally in browser IndexedDB. Creating an account is optional
                  and lets you sync end-to-end encrypted documents across devices.
                </p>
              )}

              {authMode === 'authenticated' && (
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={autoSyncEnabled}
                      onChange={(e) => setAutoSyncEnabled(e.target.checked)}
                      className="h-4 w-4 accent-indigo-600"
                    />
                    <span>Automatic background sync</span>
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onSyncNow()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sync Now
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Portable Backup &amp; Export
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Export encrypted .privdoc library archives, PDFs, or plain text files anytime.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenExport();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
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
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
            >
              <label className="block font-semibold text-slate-900 dark:text-slate-100">
                Current Device Label
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={deviceNameInput}
                  onChange={(e) => setDeviceNameInput(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-1.5 font-semibold text-white dark:text-slate-900 hover:opacity-90 cursor-pointer"
                >
                  Save Name
                </button>
              </div>
              <div className="text-[11px] text-slate-500 font-mono truncate">
                Device ID: {currentDeviceId}
              </div>
            </form>

            {account ? (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                <div className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between">
                  <span>Synced Account Devices</span>
                  {devicesLoading && <span className="text-[11px] font-normal text-slate-500">Loading...</span>}
                </div>
                {devices.length === 0 ? (
                  <div className="px-4 py-5 text-center text-slate-500">
                    No cloud devices registered yet. Run Sync Now to register this browser.
                  </div>
                ) : (
                  devices.map((d) => {
                    const isCurrent = d.device_id === currentDeviceId;
                    return (
                      <div key={d.device_id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                            <Laptop className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{d.device_name}</span>
                            {isCurrent && (
                              <span className="text-[11px] text-indigo-600 dark:text-indigo-400 font-semibold">
                                (This device)
                              </span>
                            )}
                            {d.revoked_at && (
                              <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">
                                (Revoked)
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums pl-5">
                            Last seen: {new Date(d.last_seen_at).toLocaleString()}
                          </div>
                        </div>

                        {!isCurrent && !d.revoked_at && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRevokeDevice(d.device_id)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-900 px-2.5 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3 h-3" />
                            Revoke
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 text-slate-500 dark:text-slate-400">
                Sign in to manage multi-device access and revoke lost devices.
              </div>
            )}
          </div>
        )}

        {tab === 'encryption' && (
          <div className="mt-4 space-y-4 text-xs">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {vaultEnabled
                      ? 'AES-256-GCM Vault Active'
                      : 'Local Encryption Off (Quick Local Mode)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVault();
                  }}
                  className="rounded-md border border-slate-200 dark:border-slate-700 px-3 py-1 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {vaultEnabled ? 'Vault Status' : 'Enable Vault'}
                </button>
              </div>

              {vaultEnabled && (
                <label className="block font-medium text-slate-700 dark:text-slate-300">
                  Auto-Lock After Inactivity
                  <select
                    value={autoLockMinutes}
                    onChange={(e) => setAutoLockMinutes(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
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
                className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
              >
                Read Honest Security Boundaries →
              </button>
            </div>

            {vaultEnabled && (
              <form
                onSubmit={(e) => void handleChangePassphrase(e)}
                className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                  <KeyRound className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Change Encryption Passphrase</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Re-wraps your master key under a new passphrase without re-encrypting every document.
                </p>
                <input
                  type="password"
                  value={curPass}
                  onChange={(e) => setCurPass(e.target.value)}
                  placeholder="Current passphrase"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="New passphrase (min. 8 chars)"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="password"
                  value={confirmNewPass}
                  onChange={(e) => setConfirmNewPass(e.target.value)}
                  placeholder="Confirm new passphrase"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Rotating Key...' : 'Update Encryption Passphrase'}
                </button>

                {newRecoveryKey && (
                  <div className="mt-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 space-y-2">
                    <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                      New Recovery Key Generated
                    </div>
                    <div className="font-mono text-[11px] break-all select-all text-slate-900 dark:text-slate-100">
                      {newRecoveryKey}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(newRecoveryKey);
                        setCopiedKey(true);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-emerald-300 dark:border-emerald-800 px-2 py-1 text-[11px] font-medium cursor-pointer"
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
