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
  const { enabled: shieldOn } = usePrivacyStore();
  const { vaultEnabled, unlocked } = useVaultStore();
  const { account, authMode, syncStatus } = useAuthSyncStore();
  const { saveState, saveError, darkMode, toggleDarkMode, toggleSidebar, zenMode, setZenMode } =
    useWorkspaceStore();
  const isOnline = useOnlineStatus();

  const renderSyncIndicator = () => {
    if (authMode === 'guest') {
      return (
        <span className="text-neutral-500 dark:text-neutral-400">
          {isOnline ? 'Local only' : 'Offline'}
        </span>
      );
    }

    switch (syncStatus.status) {
      case 'syncing':
        return (
          <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-400">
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
          <span className="inline-flex items-center gap-1 text-neutral-500 dark:text-neutral-400">
            <CloudOff className="w-3 h-3" />
            Offline
          </span>
        );
      case 'saved-locally':
        return (
          <button
            type="button"
            onClick={onSyncNow}
            className="inline-flex items-center gap-1 text-neutral-700 dark:text-neutral-300 hover:underline cursor-pointer"
          >
            <Cloud className="w-3 h-3" />
            Pending sync ({syncStatus.pendingCount})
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
            className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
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
      <header className="flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] px-4 py-2">
        <div className="flex items-center gap-3 min-w-0">
          <AppLink
            to="/"
            className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white hover:underline whitespace-nowrap shrink-0"
            title="Return to overview"
          >
            silo-book
          </AppLink>
          <span className="text-xs text-neutral-400" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-neutral-600 dark:text-neutral-400 truncate max-w-[220px]">
            {docTitle || 'Untitled Document'}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleShield}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              shieldOn
                ? 'bg-indigo-700 text-white hover:bg-indigo-800'
                : 'border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
            title="Toggle Screen Shield (Alt+P)"
          >
            {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
            <span>Shield {shieldOn ? 'On' : 'Off'}</span>
          </button>
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className="border border-neutral-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Exit Focus
          </button>
        </div>
      </header>
    );
  }

  return (
    <header
      className={`flex items-center justify-between gap-3 border-b px-3 sm:px-5 py-2.5 transition-colors bg-white dark:bg-[#0A0A0A] ${
        shieldOn
          ? 'border-indigo-700/40 dark:border-indigo-500/40'
          : 'border-neutral-200 dark:border-neutral-800'
      }`}
    >
      {/* Left Zone: Sidebar toggle + Wordmark + Document Title + Quiet Status */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={toggleSidebar}
          className="border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700 p-1.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0 cursor-pointer"
          aria-label="Toggle document library"
          title="Notes"
        >
          <Menu className="w-4 h-4" />
        </button>

        <AppLink
          to="/"
          className="hidden sm:inline-block text-base font-bold tracking-tight text-neutral-950 dark:text-white hover:text-indigo-700 dark:hover:text-indigo-400 transition-colors whitespace-nowrap shrink-0"
          title="Return to overview"
        >
          silo-book
        </AppLink>

        <span className="hidden sm:inline text-neutral-300 dark:text-neutral-700" aria-hidden="true">
          /
        </span>

        <input
          type="text"
          value={docTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          disabled={vaultEnabled && !unlocked}
          aria-label="Document title"
          placeholder="Untitled Document"
          className="min-w-0 flex-1 max-w-xs sm:max-w-sm border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 hover:border-neutral-300 dark:hover:border-neutral-700 focus:border-indigo-700 focus:bg-neutral-50 dark:focus:bg-neutral-900 focus:outline-none truncate"
        />

        <div className="hidden xl:flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0 pl-2 font-mono">
          <span>
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'error'
                ? saveError || 'Save failed'
                : 'Saved'}
          </span>
          <span aria-hidden="true">·</span>
          {renderSyncIndicator()}
        </div>
      </div>

      {/* Right Zone: Essential End-User Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <PWAInstallButton />

        {syncStatus.conflictCount > 0 && (
          <button
            type="button"
            onClick={onOpenConflicts}
            className="inline-flex items-center gap-1.5 border border-amber-500 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap shrink-0 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Lock Vault"
            >
              <LockOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span className="hidden md:inline">Lock Vault</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenVault}
              className="inline-flex items-center gap-1.5 border border-amber-500 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Unlock</span>
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={onOpenVault}
            className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Set a passphrase to lock local notes"
          >
            <Lock className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
            <span className="hidden md:inline">Passphrase Lock</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Export PDF, TXT, or backup"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>

        {account ? (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title={`Account & Settings (${account.email ?? 'Signed In'})`}
          >
            <User className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
            <span className="hidden lg:inline max-w-[120px] truncate">
              {account.email?.split('@')[0] ?? 'Account'}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Optional sign in to sync across devices"
          >
            <Cloud className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
            <span>Sign In</span>
          </button>
        )}

        {/* Primary Screen Shield Toggle */}
        <button
          type="button"
          onClick={onToggleShield}
          aria-pressed={shieldOn}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            shieldOn
              ? 'bg-indigo-700 text-white hover:bg-indigo-800'
              : 'border border-neutral-900 dark:border-neutral-200 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90'
          }`}
          title="Toggle Screen Shield (Alt + P)"
        >
          {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <ShieldOff className="w-3.5 h-3.5" />}
          <span>{shieldOn ? 'Shield On' : 'Shield Off'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="border border-neutral-300 dark:border-neutral-700 p-1.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0 cursor-pointer"
          aria-label="Settings"
          title="Settings"
        >
          <Settings className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={toggleDarkMode}
          className="border border-neutral-300 dark:border-neutral-700 p-1.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0 cursor-pointer"
          aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          title={darkMode ? 'Light mode' : 'Dark mode'}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
