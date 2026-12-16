import React, { useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Redo2,
  RefreshCw,
  Search,
  SlidersHorizontal,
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
  {
    value: 'auto',
    label: 'Auto-Fix',
    title: 'Automatically fix common typos offline on Space or punctuation',
  },
  {
    value: 'underline',
    label: 'Underline',
    title: 'Underline unrecognized words with click-to-correct suggestions',
  },
  { value: 'off', label: 'Off', title: 'Turn off spellcheck and autocorrect' },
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

  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionsTab, setOptionsTab] = useState<'shield' | 'dictionary'>('shield');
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
    `p-1.5 border transition-colors shrink-0 cursor-pointer ${
      active
        ? 'border-indigo-700/35 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
        : 'border-transparent text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800'
    }`;

  return (
    <div className="relative border-b border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-[#0A0A0A] px-3 sm:px-5 py-1.5">
      <div className="flex items-center justify-between gap-3 overflow-x-auto no-scrollbar">
        {/* Left: Essential Rich-Text Formatting */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => editor?.chain().focus().undo().run()}
            disabled={!editor?.can().undo()}
            className="p-1.5 border border-transparent text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer"
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().redo().run()}
            disabled={!editor?.can().redo()}
            className="p-1.5 border border-transparent text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/70 dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer"
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <div className="mx-1.5 h-4 w-px bg-neutral-300 dark:bg-neutral-700 shrink-0" />

          <select
            value={currentHeading}
            onChange={(e) => handleHeadingChange(e.target.value)}
            aria-label="Text style"
            className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 py-1 text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-indigo-700 cursor-pointer"
          >
            <option value="0">Normal</option>
            <option value="1">Heading 1</option>
            <option value="2">Heading 2</option>
            <option value="3">Heading 3</option>
          </select>

          <div className="mx-1.5 h-4 w-px bg-neutral-300 dark:bg-neutral-700 shrink-0" />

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

          <div className="mx-1.5 h-4 w-px bg-neutral-300 dark:bg-neutral-700 shrink-0" />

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

          <div className="mx-1.5 h-4 w-px bg-neutral-300 dark:bg-neutral-700 shrink-0" />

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

          <div className="mx-1.5 h-4 w-px bg-neutral-300 dark:bg-neutral-700 shrink-0" />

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
            title="Focus Mode"
            aria-label="Focus Mode"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Typing Assist & Screen Shield Controls */}
        <div className="flex items-center gap-2 shrink-0 pl-2 border-l border-neutral-300 dark:border-neutral-700">
          <div
            className="flex items-center border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-0.5"
            role="group"
            aria-label="Offline autocorrect mode"
          >
            {AUTOCORRECT_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                title={opt.title}
                onClick={() => setAutocorrectMode(opt.value)}
                className={`px-2 py-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autocorrectMode === opt.value
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white font-medium'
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
            className={`inline-flex items-center gap-1 border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              inputScript === 'kn'
                ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold'
                : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
            title="Toggle Kanglish to Kannada typing (e.g. namaskara + Space)"
          >
            <span>{inputScript === 'kn' ? 'KN · ಕನ್ನಡ' : 'KN'}</span>
          </button>

          <div className="h-4 w-px bg-neutral-300 dark:bg-neutral-700 shrink-0" />

          <div
            className="flex items-center border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-0.5"
            role="group"
            aria-label="Screen Shield visual style"
          >
            {STYLE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStyle(opt.value)}
                className={`px-2.5 py-1 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  style === opt.value
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white font-medium'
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
              aria-label="Readable focus window"
              title="How many words stay readable around your cursor"
              className="border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-2 py-1 text-xs font-medium text-neutral-800 dark:text-neutral-200 focus:outline-none focus:border-indigo-700 cursor-pointer"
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
              <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400 tabular-nums whitespace-nowrap">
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
                className="w-16 accent-indigo-700 cursor-pointer"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => setOptionsOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              optionsOpen
                ? 'border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                : 'border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
            title="Shield Options & Personal Dictionary"
            aria-label="Shield Options & Personal Dictionary"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Options</span>
          </button>
        </div>
      </div>

      {/* Inline Link Editor Popover */}
      {linkPromptOpen && (
        <div className="mt-2 flex items-center gap-2 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-2 max-w-md">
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
            className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-xs text-neutral-950 dark:text-neutral-100 focus:outline-none focus:border-indigo-700"
          />
          <button
            type="button"
            onClick={applyLink}
            className="bg-indigo-700 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-800 cursor-pointer"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              editor?.chain().focus().unsetLink().run();
              setLinkPromptOpen(false);
            }}
            className="border border-neutral-300 dark:border-neutral-700 px-2.5 py-1 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            Remove
          </button>
        </div>
      )}

      {/* Unified Options Popover (Shield Controls + Personal Dictionary) */}
      {optionsOpen && (
        <div className="absolute right-4 top-full z-30 mt-1.5 w-80 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-4">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2.5">
            <div className="flex items-center border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setOptionsTab('shield')}
                className={`px-2.5 py-1 transition-colors cursor-pointer ${
                  optionsTab === 'shield'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Shield
              </button>
              <button
                type="button"
                onClick={() => setOptionsTab('dictionary')}
                className={`px-2.5 py-1 transition-colors cursor-pointer tabular-nums ${
                  optionsTab === 'dictionary'
                    ? 'bg-white dark:bg-neutral-950 text-neutral-950 dark:text-white font-semibold'
                    : 'text-neutral-600 dark:text-neutral-400'
                }`}
              >
                Dictionary ({personalWords.length})
              </button>
            </div>
            <button
              type="button"
              onClick={() => setOptionsOpen(false)}
              className="p-1 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
              aria-label="Close options"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {optionsTab === 'shield' ? (
            <div className="mt-3 space-y-3 text-xs">
              <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                <span>Screen Shield</span>
                <span className={shieldOn ? 'text-indigo-700 dark:text-indigo-400 font-semibold' : ''}>
                  {shieldOn ? 'ON' : 'OFF'}
                </span>
              </div>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Clipboard Guard
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    Avoid copying plain text to your device clipboard while Shield is on.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={blockExternalCopy}
                  onChange={(e) => setBlockExternalCopy(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-indigo-700 cursor-pointer"
                />
              </label>

              <label className="flex items-start justify-between gap-3 cursor-pointer">
                <div>
                  <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                    Mute Screen-Reader Output
                  </div>
                  <div className="text-neutral-500 dark:text-neutral-400 leading-relaxed">
                    Silence spoken accessibility output in public when Shield is on.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={suppressScreenReader}
                  onChange={(e) => setSuppressScreenReader(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-indigo-700 cursor-pointer"
                />
              </label>

              <div className="pt-2.5 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onReshuffleFonts();
                    setOptionsOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-2.5 py-1.5 font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh Mask
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOptionsOpen(false);
                    onOpenSecurityModel();
                  }}
                  className="text-indigo-700 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  Privacy Guide
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 text-xs">
              <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                Undo an auto-fix twice with Backspace to save a word automatically.{' '}
                {vaultEnabled ? 'Encrypted in Vault.' : 'Saved on this device.'}
              </p>

              <form onSubmit={(e) => void handleAddPersonalWord(e)} className="mt-2.5 flex gap-1.5">
                <input
                  type="text"
                  value={newDictWord}
                  onChange={(e) => setNewDictWord(e.target.value)}
                  placeholder="Add name, slang, or term..."
                  disabled={vaultEnabled && !unlocked}
                  className="flex-1 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-xs text-neutral-950 dark:text-neutral-100 focus:border-indigo-700 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={vaultEnabled && !unlocked}
                  className="bg-neutral-950 dark:bg-white px-2.5 py-1 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Add
                </button>
              </form>

              <div className="mt-3 max-h-40 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800">
                {personalWords.length === 0 ? (
                  <p className="py-3 text-center text-[11px] text-neutral-400 dark:text-neutral-500">
                    No custom words saved yet.
                  </p>
                ) : (
                  personalWords.map((word) => (
                    <div key={word} className="flex items-center justify-between py-1.5 text-xs">
                      <span className="text-neutral-900 dark:text-neutral-200 font-medium">{word}</span>
                      <button
                        type="button"
                        onClick={() => void handleRemovePersonalWord(word)}
                        className="p-1 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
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
        </div>
      )}
    </div>
  );
};
