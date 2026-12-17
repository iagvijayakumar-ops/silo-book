import React from 'react';
import {
  Download,
  EyeOff,
  Lock,
  LockOpen,
  Menu,
  Moon,
  Shield,
  Star,
  Sun,
} from 'lucide-react';
import { usePrivacyStore, useVaultStore, useWorkspaceStore } from '../state/useStores';
import { PWAInstallButton } from './PWAInstallButton';
import { useOnlineStatus } from './usePWAInstall';

interface HeaderBarProps {
  docTitle: string;
  docStarred: boolean;
  titleInputRef?: React.RefObject<HTMLInputElement | null>;
  onTitleChange: (title: string) => void;
  onToggleStar: () => void;
  onToggleShield: () => void;
  onOpenVault: () => void;
  onOpenExport: () => void;
  onLockNow: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  docTitle,
  docStarred,
  titleInputRef,
  onTitleChange,
  onToggleStar,
  onToggleShield,
  onOpenVault,
  onOpenExport,
  onLockNow,
}) => {
  const { enabled: shieldOn } = usePrivacyStore();
  const { vaultEnabled, unlocked } = useVaultStore();
  const { saveState, saveError, darkMode, toggleDarkMode, toggleSidebar, zenMode, setZenMode } =
    useWorkspaceStore();
  const isOnline = useOnlineStatus();

  if (zenMode) {
    return (
      <header className="hidden md:flex items-center justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] px-4 py-2">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0">
            silo-book
          </span>
          <span className="text-xs text-neutral-400" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-neutral-600 dark:text-neutral-400 truncate max-w-[260px]">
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
            title="Scrambles text from people nearby (Alt + P)"
          >
            {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{shieldOn ? 'Hide Screen: On' : 'Hide Screen'}</span>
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
      className={`hidden md:flex items-center justify-between gap-3 border-b px-4 py-2 transition-colors bg-white dark:bg-[#0A0A0A] ${
        shieldOn
          ? 'border-indigo-700/45 dark:border-indigo-500/45'
          : 'border-neutral-200 dark:border-neutral-800'
      }`}
    >
      {/* Left Zone: Sidebar toggle + Wordmark + Star + Document Title + Saved Status */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={toggleSidebar}
          className="border border-transparent hover:border-neutral-300 dark:hover:border-neutral-700 p-1.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0 cursor-pointer"
          aria-label="Open documents & outline"
          title="My Documents & Outline"
        >
          <Menu className="w-4 h-4" />
        </button>

        <span className="text-base font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0">
          silo-book
        </span>

        <span className="text-neutral-300 dark:text-neutral-700" aria-hidden="true">
          /
        </span>

        <button
          type="button"
          onClick={onToggleStar}
          disabled={vaultEnabled && !unlocked}
          className="p-1 text-neutral-400 hover:text-amber-500 transition-colors shrink-0 cursor-pointer"
          aria-label={docStarred ? 'Unstar document' : 'Star document'}
          title={docStarred ? 'Starred' : 'Star this document'}
        >
          <Star className={`w-4 h-4 ${docStarred ? 'fill-amber-400 text-amber-500' : ''}`} />
        </button>

        <input
          ref={titleInputRef}
          type="text"
          value={docTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          disabled={vaultEnabled && !unlocked}
          aria-label="Document title"
          placeholder="Untitled Document"
          className="min-w-0 flex-1 max-w-xs lg:max-w-sm border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 hover:border-neutral-300 dark:hover:border-neutral-700 focus:border-indigo-700 focus:bg-neutral-50 dark:focus:bg-neutral-900 focus:outline-none truncate"
        />

        <div className="hidden xl:flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap shrink-0 pl-1">
          <span>
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'error'
                ? saveError || 'Save failed'
                : 'Saved on this device'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
            {isOnline ? 'Offline Ready' : 'Working Offline'}
          </span>
        </div>
      </div>

      {/* Right Zone: Plain-Language Everyday User Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <PWAInstallButton />

        {vaultEnabled ? (
          unlocked ? (
            <button
              type="button"
              onClick={onLockNow}
              className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Lock your notes right now"
            >
              <LockOpen className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
              <span>Lock Now</span>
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
            title="Protects saved notes on this device"
          >
            <Lock className="w-3.5 h-3.5 text-neutral-500 dark:text-neutral-400" />
            <span>Lock App with Password</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Download Word, PDF, Markdown, Text, or Save Safe Backup"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download</span>
        </button>

        {/* Primary Hide Screen Toggle */}
        <button
          type="button"
          onClick={onToggleShield}
          aria-pressed={shieldOn}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            shieldOn
              ? 'bg-indigo-700 text-white hover:bg-indigo-800'
              : 'border border-neutral-900 dark:border-neutral-200 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 hover:opacity-90'
          }`}
          title="Scrambles text from people nearby (Alt + P)"
        >
          {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{shieldOn ? 'Hide Screen: On' : 'Hide Screen'}</span>
        </button>

        <button
          type="button"
          onClick={toggleDarkMode}
          className="border border-neutral-300 dark:border-neutral-700 p-1.5 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0 cursor-pointer"
          aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
          title={darkMode ? 'Light theme' : 'Dark theme'}
        >
          {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};
