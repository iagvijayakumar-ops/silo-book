import React from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Download,
  Lock,
  LockOpen,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  Shield,
  ShieldOff,
  Sun,
  User,
} from 'lucide-react';
import { AppLink } from '../router/navigation';
import {
  useAuthSyncStore,
  usePrivacyStore,
  useVaultStore,
  useWorkspaceStore,
} from '../state/useStores';
import { PWAInstallButton } from './PWAInstallButton';
import { useOnlineStatus } from './usePWAInstall';

interface HeaderBarProps {
  docTitle: string;
  onTitleChange: (title: string) => void;
  onToggleShield: () => void;
  onOpenVault: () => void;
  onOpenExport: () => void;
  onLockNow: () => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onOpenConflicts: () => void;
  onSyncNow: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  docTitle,
  onTitleChange,
  onToggleShield,
  onOpenVault,
  onOpenExport,
  onLockNow,
  onOpenAuth,
  onOpenSettings,
  onOpenConflicts,
  onSyncNow,
}) => {
  const { enabled: shieldOn, style, revealScope } = usePrivacyStore();
  const { vaultEnabled, unlocked } = useVaultStore();
  const { account, authMode, syncStatus } = useAuthSyncStore();
  const { saveState, saveError, darkMode, toggleDarkMode, toggleSidebar, zenMode, setZenMode } =
    useWorkspaceStore();
  const isOnline = useOnlineStatus();

  const shieldSummary = !shieldOn
    ? 'Off'
    : style === 'blind'
      ? 'Blind'
      : style === 'blur'
        ? 'Soft Blur'
        : style === 'mask'
          ? 'Mask'
          : revealScope === '3-words'
            ? '3-Word Focus'
            : revealScope === '0-words'
              ? 'Blind'
              : 'Word Focus';

  const renderSyncIndicator = () => {
    if (authMode === 'guest') {
      return (
        <span className="text-slate-500 dark:text-slate-400">
          {isOnline ? 'Local only' : 'Offline mode'}
        </span>
      );
    }

    switch (syncStatus.status) {
      case 'syncing':
        return (
          <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
            <RefreshCw className="w-3 h-3 animate-spin" />
            Syncing...
          </span>
        );
      case 'synced':
        return (
          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
            <Cloud className="w-3 h-3" />
            Synced
          </span>
        );
      case 'waiting-internet':
        return (
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <CloudOff className="w-3 h-3" />
            Waiting for internet
          </span>
        );
      case 'saved-locally':
        return (
          <button
            type="button"
            onClick={onSyncNow}
            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
          >
            <Cloud className="w-3 h-3" />
            Saved locally ({syncStatus.pendingCount} pending)
          </button>
        );
      case 'key-locked':
        return (
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
          >
            <Lock className="w-3 h-3" />
            Unlock to sync
          </button>
        );
      case 'conflict':
        return (
          <button
            type="button"
            onClick={onOpenConflicts}
            className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3" />
            Conflict ({syncStatus.conflictCount})
          </button>
        );
      case 'sync-failed':
        return (
          <button
            type="button"
            onClick={onSyncNow}
            className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            title={syncStatus.lastError ?? 'Sync failed'}
          >
            <AlertTriangle className="w-3 h-3" />
            Sync failed · Retry
          </button>
        );
      default:
        return <span>Local only</span>;
    }
  };

  if (zenMode) {
    return (
      <header className="flex items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 px-4 py-2">
        <div className="flex items-center gap-3 min-w-0">
          <AppLink
            to="/"
            className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 hover:underline whitespace-nowrap shrink-0"
            title="Return to silo-book overview"
          >
            silo-book
          </AppLink>
          <span className="text-xs text-slate-400" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
            {docTitle || 'Untitled Document'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleShield}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              shieldOn
                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Toggle Screen Shield (Alt+P)"
          >
            {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
            <span>Shield {shieldOn ? 'On' : 'Off'}</span>
          </button>
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Exit Focus
          </button>
        </div>
      </header>
    );
  }

  return (
    <header
      className={`flex items-center justify-between gap-3 border-b px-3 sm:px-5 py-2.5 transition-colors ${
        shieldOn
          ? 'border-indigo-200/80 dark:border-indigo-900/60 bg-white dark:bg-slate-950'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950'
      }`}
    >
      {/* Left Zone: Sidebar toggle + Wordmark + Inline Document Title */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={toggleSidebar}
          className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          aria-label="Toggle document library"
          title="Document Library"
        >
          <Menu className="w-4 h-4" />
        </button>

        <AppLink
          to="/"
          className="hidden sm:inline-block text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
          title="Return to silo-book overview"
        >
          silo-book
        </AppLink>

        <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
          /
        </span>

        <input
          type="text"
          value={docTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          disabled={vaultEnabled && !unlocked}
          aria-label="Document title"
          placeholder="Untitled Document"
          className="min-w-0 flex-1 max-w-xs sm:max-w-sm rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 hover:border-slate-200 dark:hover:border-slate-800 focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none truncate"
        />

        {/* Quiet unboxed status text (Zero-Pill Discipline) */}
        <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 pl-2">
          <span>
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'error'
                ? saveError || 'Save failed'
                : 'Saved locally'}
          </span>
          <span aria-hidden="true">·</span>
          {renderSyncIndicator()}
          {shieldOn && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-indigo-600 dark:text-indigo-400 font-medium">
                Shield: {shieldSummary}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Right Zone: Primary Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <PWAInstallButton />

        {syncStatus.conflictCount > 0 && (
          <button
            type="button"
            onClick={onOpenConflicts}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Resolve ({syncStatus.conflictCount})</span>
          </button>
        )}

        {vaultEnabled ? (
          unlocked ? (
            <button
              type="button"
              onClick={onLockNow}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Lock Vault and clear memory keys"
            >
              <LockOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden md:inline">Lock Vault</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenVault}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Unlock</span>
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Enable AES-256-GCM encryption"
          >
            <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden md:inline">Enable Vault</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Export PDF, TXT, or .privdoc backup"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>

        {account ? (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={`Account & Sync Settings (${account.email ?? 'Signed In'})`}
          >
            <User className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span className="hidden lg:inline max-w-[120px] truncate">
              {account.email?.split('@')[0] ?? 'Account'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Optional sign in for encrypted multi-device sync"
          >
            <Cloud className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>Sign In</span>
          </button>
        )}

        {/* Primary Screen Shield Toggle */}
        <button
          type="button"
          onClick={onToggleShield}
          aria-pressed={shieldOn}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            shieldOn
              ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs'
              : 'border border-slate-300 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90'
          }`}
          title="Toggle Screen Shield (Alt + P or Ctrl + Shift + H)"
        >
          {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
          <span>{shieldOn ? 'Shield On' : 'Shield Off'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          aria-label="Settings"
          title="Settings"
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleDarkMode}
          className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={darkMode ? 'Light mode' : 'Dark mode'}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
