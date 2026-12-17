import React, { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  FileText,
  History,
  Lock,
  LockOpen,
  Menu,
  Moon,
  MoreVertical,
  Redo2,
  Search,
  Settings2,
  Shield,
  ShieldCheck,
  Sun,
  Undo2,
} from 'lucide-react';
import { usePrivacyStore, useVaultStore, useWorkspaceStore } from '../state/useStores';

interface MobileHeaderProps {
  editor: Editor | null;
  docTitle: string;
  onTitleChange: (title: string) => void;
  onToggleShield: () => void;
  onOpenVault: () => void;
  onLockNow: () => void;
  onOpenExport: () => void;
  onOpenVersionHistory: () => void;
  onOpenPageSetup: () => void;
  onOpenWordCount: () => void;
  onOpenSecurityModel: () => void;
}

export const MobileHeader: React.FC<MobileHeaderProps> = ({
  editor,
  docTitle,
  onTitleChange,
  onToggleShield,
  onOpenVault,
  onLockNow,
  onOpenExport,
  onOpenVersionHistory,
  onOpenPageSetup,
  onOpenWordCount,
  onOpenSecurityModel,
}) => {
  const {
    enabled: shieldOn,
    peekSentence,
    setPeekSentence,
    autocorrectMode,
    setAutocorrectMode,
    inputScript,
    setInputScript,
  } = usePrivacyStore();
  const { vaultEnabled, unlocked } = useVaultStore();
  const { darkMode, toggleDarkMode, toggleSidebar, setFindOpen } = useWorkspaceStore();

  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [moreOpen]);

  return (
    <header
      className={`md:hidden flex items-center justify-between gap-1.5 h-12 border-b px-2 bg-white dark:bg-[#0A0A0A] shrink-0 ${
        shieldOn
          ? 'border-indigo-700/50 dark:border-indigo-500/50'
          : 'border-neutral-200 dark:border-neutral-800'
      }`}
    >
      {/* Files / Outline Drawer Button */}
      <button
        type="button"
        onClick={toggleSidebar}
        className="flex items-center justify-center min-w-[44px] min-h-[44px] text-neutral-700 dark:text-neutral-200 active:bg-neutral-100 dark:active:bg-neutral-800 cursor-pointer"
        aria-label="Open documents"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Truncated Editable Document Title */}
      <input
        type="text"
        value={docTitle}
        onChange={(e) => onTitleChange(e.target.value)}
        disabled={vaultEnabled && !unlocked}
        aria-label="Document title"
        placeholder="Untitled"
        className="min-w-0 flex-1 border border-transparent bg-transparent px-1.5 py-1 text-sm font-semibold text-neutral-950 dark:text-white focus:border-indigo-700 focus:outline-none truncate"
      />

      {/* Quick Undo / Redo */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => editor?.chain().focus().undo().run()}
          disabled={!editor?.can().undo()}
          className="flex items-center justify-center min-w-[40px] min-h-[40px] text-neutral-700 dark:text-neutral-300 disabled:opacity-35 cursor-pointer"
          aria-label="Undo"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => editor?.chain().focus().redo().run()}
          disabled={!editor?.can().redo()}
          className="flex items-center justify-center min-w-[40px] min-h-[40px] text-neutral-700 dark:text-neutral-300 disabled:opacity-35 cursor-pointer"
          aria-label="Redo"
        >
          <Redo2 className="w-4 h-4" />
        </button>
      </div>

      {/* Hold to Peek when Hide Screen is ON */}
      {shieldOn && (
        <button
          type="button"
          onTouchStart={(e) => {
            e.preventDefault();
            setPeekSentence(true);
          }}
          onTouchEnd={() => setPeekSentence(false)}
          onTouchCancel={() => setPeekSentence(false)}
          onMouseDown={() => setPeekSentence(true)}
          onMouseUp={() => setPeekSentence(false)}
          onMouseLeave={() => setPeekSentence(false)}
          className={`flex items-center justify-center min-w-[40px] min-h-[40px] border px-2 text-xs font-medium select-none cursor-pointer ${
            peekSentence
              ? 'border-indigo-700 bg-indigo-700 text-white'
              : 'border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200'
          }`}
          aria-label="Hold to peek active sentence"
          title="Hold to Peek"
        >
          <Eye className="w-4 h-4" />
        </button>
      )}

      {/* Prominent Hide Screen Toggle */}
      <button
        type="button"
        onClick={onToggleShield}
        aria-pressed={shieldOn}
        className={`inline-flex items-center gap-1 min-h-[40px] px-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
          shieldOn
            ? 'bg-indigo-700 text-white'
            : 'border border-neutral-900 dark:border-neutral-200 bg-neutral-950 dark:bg-white text-white dark:text-neutral-950'
        }`}
      >
        {shieldOn ? <Shield className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
        <span>{shieldOn ? 'Hidden' : 'Hide'}</span>
      </button>

      {/* Overflow Menu */}
      <div ref={moreRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className="flex items-center justify-center min-w-[44px] min-h-[44px] text-neutral-700 dark:text-neutral-200 cursor-pointer"
          aria-label="More document options"
          aria-expanded={moreOpen}
        >
          <MoreVertical className="w-5 h-5" />
        </button>

        {moreOpen && (
          <div className="absolute right-0 top-full z-50 mt-1 w-64 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] py-1.5 text-sm shadow-md">
            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenExport();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Download className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <span>Download / Safe Backup</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                setFindOpen(true, true);
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Search className="w-4 h-4 text-neutral-500" />
              <span>Find &amp; Replace</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenVersionHistory();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <History className="w-4 h-4 text-neutral-500" />
              <span>Version History</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenPageSetup();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <Settings2 className="w-4 h-4 text-neutral-500" />
              <span>Page Setup</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenWordCount();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <FileText className="w-4 h-4 text-neutral-500" />
              <span>Word Count</span>
            </button>

            <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />

            <button
              type="button"
              onClick={() => {
                const order = ['auto', 'underline', 'off'] as const;
                const next = order[(order.indexOf(autocorrectMode) + 1) % order.length];
                setAutocorrectMode(next);
              }}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <span>Auto-Fix Spelling</span>
              <span className="text-xs font-mono uppercase text-indigo-700 dark:text-indigo-400">
                {autocorrectMode}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setInputScript(inputScript === 'kn' ? 'en' : 'kn')}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <span>Kannada Typing (EN / ಕ)</span>
              {inputScript === 'kn' && (
                <Check className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              )}
            </button>

            <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />

            {vaultEnabled && unlocked ? (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onLockNow();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <LockOpen className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>Lock Notes Now</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenVault();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              >
                <Lock className="w-4 h-4 text-neutral-500" />
                <span>{vaultEnabled ? 'Unlock Notes' : 'Lock App with Password'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                toggleDarkMode();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              {darkMode ? <Sun className="w-4 h-4 text-neutral-500" /> : <Moon className="w-4 h-4 text-neutral-500" />}
              <span>{darkMode ? 'Light Theme' : 'Dark Theme'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onOpenSecurityModel();
              }}
              className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-left text-indigo-700 dark:text-indigo-400 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Privacy Guide</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
