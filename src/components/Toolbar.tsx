import React, { useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Redo2,
  RefreshCw,
  Search,
  SlidersHorizontal,
  SpellCheck,
  Strikethrough,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import type { AutocorrectMode } from '../editor/autocorrect/AutocorrectPlugin';
import type { FocusScope } from '../editor/core/segmenter';
import type { PrivacyStyle } from '../editor/privacy/PrivacyPlugin';
import {
  addWordToPersonalDictionary,
  removeWordFromPersonalDictionary,
} from '../storage/personalDictionary';
import { usePrivacyStore, useVaultStore, useWorkspaceStore } from '../state/useStores';

interface ToolbarProps {
  editor: Editor | null;
  onReshuffleFonts: () => void;
  onOpenSecurityModel: () => void;
}

const STYLE_OPTIONS: Array<{ value: PrivacyStyle; label: string }> = [
  { value: 'scramble', label: 'Scramble' },
  { value: 'blind', label: 'Blind' },
  { value: 'blur', label: 'Soft Blur' },
  { value: 'mask', label: 'Dot Mask' },
];

const SCOPE_OPTIONS: Array<{ value: FocusScope; label: string }> = [
  { value: '1-word', label: '1 Word' },
  { value: '3-words', label: '3 Words' },
  { value: '0-words', label: '0 Words' },
];

const AUTOCORRECT_OPTIONS: Array<{ value: AutocorrectMode; label: string; title: string }> = [
  { value: 'auto', label: 'Auto-Fix', title: 'Offline autocorrect on Space & punctuation (ideal with Shield On)' },
  { value: 'underline', label: 'Underline', title: 'Wavy spellcheck underlines with click-to-correct' },
  { value: 'off', label: 'Off', title: 'Disable offline spellcheck and autocorrect' },
];

export const Toolbar: React.FC<ToolbarProps> = ({
  editor,
  onReshuffleFonts,
  onOpenSecurityModel,
}) => {
  const {
    enabled: shieldOn,
    style,
    revealScope,
    blurPx,
    blockExternalCopy,
    suppressScreenReader,
    autocorrectMode,
    inputScript,
    personalWords,
    setStyle,
    setRevealScope,
    setBlurPx,
    setBlockExternalCopy,
    setSuppressScreenReader,
    setAutocorrectMode,
    setInputScript,
    setPersonalWords,
  } = usePrivacyStore();
  const { vaultEnabled, unlocked } = useVaultStore();
  const { zenMode, setZenMode, findOpen, setFindOpen } = useWorkspaceStore();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dictOpen, setDictOpen] = useState(false);
  const [newDictWord, setNewDictWord] = useState('');
  const [linkPromptOpen, setLinkPromptOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [, setFormatSig] = useState('');

  React.useEffect(() => {
    if (!editor) return;
    const computeSig = () =>
      [
        editor.isActive('bold') ? 1 : 0,
        editor.isActive('italic') ? 1 : 0,
        editor.isActive('underline') ? 1 : 0,
        editor.isActive('strike') ? 1 : 0,
        editor.isActive('bulletList') ? 1 : 0,
        editor.isActive('orderedList') ? 1 : 0,
        editor.isActive('link') ? 1 : 0,
        editor.isActive('heading', { level: 1 })
          ? 1
          : editor.isActive('heading', { level: 2 })
            ? 2
            : editor.isActive('heading', { level: 3 })
              ? 3
              : 0,
        editor.isActive({ textAlign: 'center' })
          ? 'c'
          : editor.isActive({ textAlign: 'right' })
            ? 'r'
            : 'l',
        editor.can().undo() ? 1 : 0,
        editor.can().redo() ? 1 : 0,
      ].join(':');

    const sync = () => {
      const next = computeSig();
      setFormatSig((prev) => (prev === next ? prev : next));
    };

    sync();
    editor.on('selectionUpdate', sync);
    editor.on('transaction', sync);
    return () => {
      editor.off('selectionUpdate', sync);
      editor.off('transaction', sync);
    };
  }, [editor]);

  if (zenMode) return null;

  const currentHeading = editor?.isActive('heading', { level: 1 })
    ? '1'
    : editor?.isActive('heading', { level: 2 })
      ? '2'
      : editor?.isActive('heading', { level: 3 })
        ? '3'
        : '0';

  const handleHeadingChange = (val: string) => {
    if (!editor) return;
    if (val === '0') {
      editor.chain().focus().setParagraph().run();
    } else {
      const level = Number(val) as 1 | 2 | 3;
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  const applyLink = () => {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
    } else {
      const href = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      editor.chain().focus().setLink({ href }).run();
    }
    setLinkPromptOpen(false);
    setLinkUrl('');
  };

  const handleAddPersonalWord = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newDictWord.trim();
    if (!clean) return;
    const updated = await addWordToPersonalDictionary(clean, vaultEnabled, unlocked);
    setPersonalWords(updated);
    setNewDictWord('');
  };

  const handleRemovePersonalWord = async (word: string) => {
    const updated = await removeWordFromPersonalDictionary(word, vaultEnabled, unlocked);
    setPersonalWords(updated);
  };

  const btnCls = (active: boolean) =>
    `rounded-md p-1.5 transition-colors shrink-0 cursor-pointer ${
      active
        ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="relative border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 px-3 sm:px-5 py-1.5">
      <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
        {/* Left: Google Docs-style Rich-Text Formatting Controls */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            className="rounded-md p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            className="rounded-md p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          <select
            value={currentHeading}
            onChange={(e) => handleHeadingChange(e.target.value)}
            aria-label="Text style"
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            <option value="0">Normal</option>
            <option value="1">Heading 1</option>
            <option value="2">Heading 2</option>
            <option value="3">Heading 3</option>
          </select>

          <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={btnCls(!!editor?.isActive('bold'))}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
          >
            <Bold className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            className={btnCls(!!editor?.isActive('italic'))}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
          >
            <Italic className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
            className={btnCls(!!editor?.isActive('underline'))}
            title="Underline (Ctrl+U)"
            aria-label="Underline"
          >
            <Underline className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleStrike().run()}
            className={btnCls(!!editor?.isActive('strike'))}
            title="Strikethrough"
            aria-label="Strikethrough"
          >
            <Strikethrough className="w-4 h-4" />
          </button>

          <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('left').run()}
            className={btnCls(!!editor?.isActive({ textAlign: 'left' }))}
            title="Align Left"
            aria-label="Align Left"
          >
            <AlignLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('center').run()}
            className={btnCls(!!editor?.isActive({ textAlign: 'center' }))}
            title="Align Center"
            aria-label="Align Center"
          >
            <AlignCenter className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().setTextAlign('right').run()}
            className={btnCls(!!editor?.isActive({ textAlign: 'right' }))}
            title="Align Right"
            aria-label="Align Right"
          >
            <AlignRight className="w-4 h-4" />
          </button>

          <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            className={btnCls(!!editor?.isActive('bulletList'))}
            title="Bulleted List"
            aria-label="Bulleted List"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            className={btnCls(!!editor?.isActive('orderedList'))}
            title="Numbered List"
            aria-label="Numbered List"
          >
            <ListOrdered className="w-4 h-4" />
          </button>

          <div className="mx-1.5 h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          <button
            type="button"
            onClick={() => {
              const prev = editor?.getAttributes('link').href as string | undefined;
              setLinkUrl(prev ?? '');
              setLinkPromptOpen((o) => !o);
            }}
            className={btnCls(!!editor?.isActive('link'))}
            title="Insert / Edit Link"
            aria-label="Link"
          >
            <Link2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setFindOpen(!findOpen)}
            className={btnCls(findOpen)}
            title="Find in Document (Ctrl+F)"
            aria-label="Find in Document"
          >
            <Search className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setZenMode(true)}
            className={btnCls(false)}
            title="Focus / Zen Mode"
            aria-label="Focus Mode"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Offline Autocorrect + Screen Shield Style & Caret Focus Window Controls */}
        <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-slate-200 dark:border-slate-700">
          {/* 3-Way Offline Autocorrect Mode Switch */}
          <div className="flex items-center gap-1 shrink-0">
            <SpellCheck className="w-3.5 h-3.5 text-slate-400 hidden lg:block" aria-hidden="true" />
            <div
              className="flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5"
              role="group"
              aria-label="Offline autocorrect mode"
            >
              {AUTOCORRECT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  title={opt.title}
                  onClick={() => setAutocorrectMode(opt.value)}
                  className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    autocorrectMode === opt.value
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setInputScript(inputScript === 'kn' ? 'en' : 'kn')}
              aria-pressed={inputScript === 'kn'}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inputScript === 'kn'
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Toggle offline Kanglish to Kannada transliteration (type e.g. namaskara + Space)"
            >
              <span>{inputScript === 'kn' ? 'KN · ಕನ್ನಡ' : 'KN'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDictOpen((v) => !v);
                setSettingsOpen(false);
              }}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dictOpen
                  ? 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title="Personal Dictionary (auto-learns reverted words)"
              aria-label="Personal Dictionary"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden md:inline tabular-nums">Dict ({personalWords.length})</span>
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

          <div
            className="flex items-center rounded-lg bg-slate-200/70 dark:bg-slate-800 p-0.5"
            role="group"
            aria-label="Privacy visual style"
          >
            {STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStyle(opt.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  style === opt.value
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {style !== 'blind' && (
            <select
              value={revealScope}
              onChange={(e) => setRevealScope(e.target.value as FocusScope)}
              aria-label="Caret focus reveal window"
              title="Active Caret Focus Window size"
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              {SCOPE_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  Focus: {s.label}
                </option>
              ))}
            </select>
          )}

          {style === 'blur' && (
            <div className="hidden md:flex items-center gap-1.5 px-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {blurPx}px
              </span>
              <input
                type="range"
                min={4}
                max={12}
                step={1}
                value={blurPx}
                onChange={(e) => setBlurPx(Number(e.target.value))}
                aria-label="Blur strength"
                className="w-16 accent-indigo-600 cursor-pointer"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSettingsOpen((v) => !v);
              setDictOpen(false);
            }}
            className={btnCls(settingsOpen)}
            title="Screen Shield options"
            aria-label="Screen Shield options"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline Link Editor Popover */}
      {linkPromptOpen && (
        <div className="mt-2 flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 shadow-md max-w-md">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyLink();
              if (e.key === 'Escape') setLinkPromptOpen(false);
            }}
            placeholder="https://example.com"
            autoFocus
            className="flex-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={applyLink}
            className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 cursor-pointer"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              editor?.chain().focus().unsetLink().run();
              setLinkPromptOpen(false);
            }}
            className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Remove
          </button>
        </div>
      )}

      {/* Personal Dictionary Popover */}
      {dictOpen && (
        <div className="absolute right-12 top-full z-30 mt-1.5 w-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Personal Dictionary ({personalWords.length})
            </span>
            <button
              type="button"
              onClick={() => setDictOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Close Personal Dictionary"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            Reverting a correction twice with Backspace adds the word here automatically.{' '}
            {vaultEnabled ? 'Encrypted in Vault.' : 'Saved locally.'}
          </p>

          <form onSubmit={(e) => void handleAddPersonalWord(e)} className="mt-2.5 flex gap-1.5">
            <input
              type="text"
              value={newDictWord}
              onChange={(e) => setNewDictWord(e.target.value)}
              placeholder="Add name, slang, or term..."
              disabled={vaultEnabled && !unlocked}
              className="flex-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={vaultEnabled && !unlocked}
              className="rounded-md bg-slate-900 dark:bg-slate-100 px-2.5 py-1 text-xs font-semibold text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              Add
            </button>
          </form>

          <div className="mt-3 max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {personalWords.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-slate-400 dark:text-slate-500">
                No custom words saved yet.
              </p>
            ) : (
              personalWords.map((word) => (
                <div key={word} className="flex items-center justify-between py-1.5 text-xs">
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{word}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemovePersonalWord(word)}
                    className="rounded p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    aria-label={`Remove ${word}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Shield Preferences Popover */}
      {settingsOpen && (
        <div className="absolute right-4 top-full z-30 mt-1.5 w-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Screen Shield Controls
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {shieldOn ? 'Active' : 'Paused'}
            </span>
          </div>

          <div className="mt-3 space-y-3 text-xs">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-medium text-slate-800 dark:text-slate-200">
                  Clipboard Guard
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Block plaintext OS clipboard writes while Shield is active.
                </div>
              </div>
              <input
                type="checkbox"
                checked={blockExternalCopy}
                onChange={(e) => setBlockExternalCopy(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-indigo-600 cursor-pointer"
              />
            </label>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="font-medium text-slate-800 dark:text-slate-200">
                  Mute Screen-Reader Output
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Prevent speech output in public when Shield is on (wear headphones when off).
                </div>
              </div>
              <input
                type="checkbox"
                checked={suppressScreenReader}
                onChange={(e) => setSuppressScreenReader(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-indigo-600 cursor-pointer"
              />
            </label>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onReshuffleFonts();
                  setSettingsOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reshuffle Glyphs
              </button>

              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  onOpenSecurityModel();
                }}
                className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline cursor-pointer"
              >
                Security Model
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
