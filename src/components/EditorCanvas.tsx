import React, { useEffect, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import { BookPlus, Eye, Shield, ShieldOff } from 'lucide-react';
import {
  AutocorrectExtension,
  dispatchAutocorrectMeta,
} from '../editor/autocorrect/AutocorrectExtension';
import { autocorrectEngine } from '../editor/autocorrect/engine';
import { dispatchPrivacyMeta, PrivacyExtension } from '../editor/core/PrivacyExtension';
import { countWordsAndGraphemes } from '../editor/core/segmenter';
import { clipboardGuard, type InternalClipboardEntry } from '../editor/privacy/ClipboardGuard';
import {
  dispatchTransliterationMeta,
  TransliterationExtension,
} from '../editor/transliteration/TransliterationExtension';
import { addWordToPersonalDictionary } from '../storage/personalDictionary';
import { usePrivacyStore, useVaultStore, useWorkspaceStore } from '../state/useStores';
import { FindBar } from './FindBar';

interface EditorCanvasProps {
  docId: string;
  initialContent: JSONContent;
  onEditorReady: (editor: Editor | null) => void;
  onContentChanged: (content: JSONContent, wordCount: number) => void;
  onToggleShield: () => void;
}

interface TypoPopoverState {
  word: string;
  from: number;
  to: number;
  suggestions: string[];
  left: number;
  top: number;
}

export const EditorCanvas: React.FC<EditorCanvasProps> = ({
  docId,
  initialContent,
  onEditorReady,
  onContentChanged,
  onToggleShield,
}) => {
  const {
    enabled: shieldOn,
    style,
    revealScope,
    peekSentence,
    blurPx,
    blockExternalCopy,
    suppressScreenReader,
    fontsReady,
    autocorrectMode,
    inputScript,
    dictVersion,
    setPeekSentence,
    setPersonalWords,
  } = usePrivacyStore();
  const { vaultEnabled, unlocked, touchActivity } = useVaultStore();
  const { findOpen, setFindOpen, zenMode } = useWorkspaceStore();

  const [counts, setCounts] = useState<{ words: number; characters: number }>({
    words: 0,
    characters: 0,
  });
  const [blockedCopy, setBlockedCopy] = useState<InternalClipboardEntry | null>(null);
  const [autocorrectToast, setAutocorrectToast] = useState<string | null>(null);
  const [typoPopover, setTypoPopover] = useState<TypoPopoverState | null>(null);

  const countTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wordCountRef = useRef(0);
  const revertCountsRef = useRef<Map<string, number>>(new Map());
  const latestShieldRef = useRef({ shieldOn, blockExternalCopy });
  latestShieldRef.current = { shieldOn, blockExternalCopy };

  const latestVaultRef = useRef({ vaultEnabled, unlocked });
  latestVaultRef.current = { vaultEnabled, unlocked };

  const showAutocorrectToast = (msg: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setAutocorrectToast(msg);
    toastTimerRef.current = window.setTimeout(() => {
      setAutocorrectToast(null);
      toastTimerRef.current = null;
    }, 2600);
  };

  const handleCallbacksRef = useRef({
    onApplied: ({ original, corrected }: { original: string; corrected: string }) => {
      if (latestShieldRef.current.shieldOn) {
        showAutocorrectToast('Autocorrected · Press Backspace to revert');
      } else {
        showAutocorrectToast(`Fixed "${original}" → "${corrected}" · Backspace to revert`);
      }
    },
    onReverted: async ({ original }: { original: string; corrected: string }) => {
      const key = original.toLowerCase();
      const nextCount = (revertCountsRef.current.get(key) ?? 0) + 1;
      revertCountsRef.current.set(key, nextCount);

      if (nextCount >= 2) {
        revertCountsRef.current.delete(key);
        const { vaultEnabled: vEnabled, unlocked: vUnlocked } = latestVaultRef.current;
        const updated = await addWordToPersonalDictionary(original, vEnabled, vUnlocked);
        setPersonalWords(updated);
        showAutocorrectToast(
          latestShieldRef.current.shieldOn
            ? 'Word added to Personal Dictionary'
            : `Added "${original}" to Personal Dictionary`,
        );
      } else {
        showAutocorrectToast(
          latestShieldRef.current.shieldOn
            ? 'Reverted autocorrection (revert twice to save word)'
            : `Reverted to "${original}" (revert twice to save)`,
        );
      }
    },
    onTypoClicked: ({
      word,
      from,
      to,
      rect,
    }: {
      word: string;
      from: number;
      to: number;
      rect: { left: number; bottom: number };
    }) => {
      const suggestions = autocorrectEngine.getSuggestions(word);
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
      setTypoPopover({
        word,
        from,
        to,
        suggestions,
        left: Math.min(Math.max(12, rect.left), Math.max(12, vw - 240)),
        top: Math.min(rect.bottom + 6, Math.max(12, vh - 200)),
      });
    },
  });

  const editor = useEditor(
    {
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          link: { openOnClick: false, autolink: true },
        }),
        TextAlign.configure({
          types: ['heading', 'paragraph'],
        }),
        Placeholder.configure({
          placeholder: 'Start writing privately...',
        }),
        PrivacyExtension.configure({
          initialConfig: {
            enabled: shieldOn,
            style,
            revealScope,
            peekSentence,
            blurPx,
            suppressScreenReader,
          },
        }),
        TransliterationExtension.configure({
          initialScript: inputScript,
          callbacks: {
            onTransliterated: ({ original, converted }) => {
              if (!latestShieldRef.current.shieldOn) {
                showAutocorrectToast(`${original} → ${converted} (Backspace to revert)`);
              } else {
                showAutocorrectToast('Transliterated to ಕನ್ನಡ · Backspace to revert');
              }
            },
          },
        }),
        AutocorrectExtension.configure({
          initialConfig: {
            mode: autocorrectMode,
            dictVersion,
          },
          callbacks: {
            onApplied: (info) => handleCallbacksRef.current.onApplied(info),
            onReverted: (info) => {
              void handleCallbacksRef.current.onReverted(info);
            },
            onTypoClicked: (info) => handleCallbacksRef.current.onTypoClicked(info),
          },
        }),
      ],
      content: initialContent,
      onCreate({ editor: ed }) {
        onEditorReady(ed);
        const text = ed.state.doc.textBetween(0, ed.state.doc.content.size, '\n');
        const initialCounts = countWordsAndGraphemes(text);
        wordCountRef.current = initialCounts.words;
        setCounts(initialCounts);
      },
      onUpdate({ editor: ed }) {
        touchActivity();
        setTypoPopover(null);
        const json = ed.getJSON();

        if (countTimerRef.current !== null) {
          window.clearTimeout(countTimerRef.current);
        }
        countTimerRef.current = window.setTimeout(() => {
          const text = ed.state.doc.textBetween(0, ed.state.doc.content.size, '\n');
          const nextCounts = countWordsAndGraphemes(text);
          wordCountRef.current = nextCounts.words;
          setCounts(nextCounts);
          onContentChanged(ed.getJSON(), nextCounts.words);
        }, 300);

        onContentChanged(json, wordCountRef.current);
      },
      onSelectionUpdate() {
        touchActivity();
      },
    },
    [docId],
  );

  useEffect(() => {
    setTypoPopover(null);
    return () => {
      if (countTimerRef.current !== null) {
        window.clearTimeout(countTimerRef.current);
      }
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      onEditorReady(null);
    };
  }, [docId, onEditorReady]);

  // Sync privacy settings to ProseMirror PrivacyPlugin via non-mutating metadata transaction
  useEffect(() => {
    dispatchPrivacyMeta(editor, {
      enabled: shieldOn,
      style,
      revealScope,
      peekSentence,
      blurPx,
      suppressScreenReader,
    });
  }, [editor, shieldOn, style, revealScope, peekSentence, blurPx, suppressScreenReader, fontsReady]);

  // Sync autocorrect mode & dictionary updates to AutocorrectPlugin without touching document history
  useEffect(() => {
    setTypoPopover(null);
    dispatchAutocorrectMeta(editor, {
      mode: autocorrectMode,
      dictVersion,
    });
  }, [editor, autocorrectMode, dictVersion]);

  // Sync offline Kanglish -> Kannada transliteration toggle
  useEffect(() => {
    dispatchTransliterationMeta(editor, inputScript);
  }, [editor, inputScript]);

  // Close underline suggestion popover on Escape or outside click
  useEffect(() => {
    if (!typoPopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTypoPopover(null);
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-typo-popover]') || target?.closest?.('.autocorrect-typo')) {
        return;
      }
      setTypoPopover(null);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [typoPopover]);

  // ClipboardGuard listener
  useEffect(() => {
    clipboardGuard.setOnBlocked((entry) => {
      setBlockedCopy(entry);
    });
    return () => clipboardGuard.setOnBlocked(null);
  }, []);

  // Intercept DOM copy inside editor while Screen Shield + ClipboardGuard are active
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;

    const handleCopy = (e: ClipboardEvent) => {
      const { shieldOn: isOn, blockExternalCopy: guardOn } = latestShieldRef.current;
      if (!isOn || !guardOn) return;

      const { from, to, empty } = editor.state.selection;
      if (empty) return;
      const selectedText = editor.state.doc.textBetween(from, to, '\n');
      if (!selectedText) return;

      e.preventDefault();
      clipboardGuard.captureBlockedCopy(selectedText, '');
      if (e.clipboardData) {
        e.clipboardData.setData(
          'text/plain',
          '[silo-book Clipboard Guard: Copy held internally while Screen Shield is active]',
        );
      }
    };

    dom.addEventListener('copy', handleCopy);
    return () => dom.removeEventListener('copy', handleCopy);
  }, [editor]);

  // Hold Alt/Option to Peek active sentence
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt' && !e.ctrlKey && !e.metaKey && latestShieldRef.current.shieldOn) {
        setPeekSentence(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') {
        setPeekSentence(false);
      }
    };
    const resetPeek = () => setPeekSentence(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', resetPeek);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', resetPeek);
    };
  }, [setPeekSentence]);

  const applyUnderlineSuggestion = (choice: string) => {
    if (!editor || !typoPopover) return;
    const { from, to } = typoPopover;
    const docSize = editor.state.doc.content.size;
    if (from >= 0 && to <= docSize && from <= to) {
      const tr = closeHistory(editor.view.state.tr.insertText(choice, from, to));
      editor.view.dispatch(tr);
      editor.commands.focus();
    }
    setTypoPopover(null);
  };

  const ignoreUnderlineWord = async () => {
    if (!typoPopover) return;
    const updated = await addWordToPersonalDictionary(typoPopover.word, vaultEnabled, unlocked);
    setPersonalWords(updated);
    setTypoPopover(null);
    editor?.commands.focus();
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-slate-100/75 dark:bg-slate-900/70">
      <FindBar editor={editor} open={findOpen} onClose={() => setFindOpen(false)} />

      {/* Scrollable Centered Paper Viewport */}
      <div
        className="flex-1 overflow-y-auto px-3 sm:px-6 lg:px-10 py-5 sm:py-8"
        onClick={() => editor?.commands.focus()}
      >
        <div
          style={{ '--privacy-blur': `${blurPx}px` } as React.CSSProperties}
          className={`veildoc-editor mx-auto w-full max-w-[760px] rounded-xl border bg-white dark:bg-slate-950 px-6 sm:px-12 py-8 sm:py-12 transition-colors ${
            shieldOn
              ? 'border-indigo-200/90 dark:border-indigo-900/60 shadow-xs'
              : 'border-slate-200/90 dark:border-slate-800 shadow-xs'
          }`}
        >
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Underline-Mode Typo Correction Popover */}
      {typoPopover && (
        <div
          data-typo-popover
          style={{ left: `${typoPopover.left}px`, top: `${typoPopover.top}px` }}
          className="fixed z-40 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-xl text-xs"
        >
          <div className="px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 truncate">
            {typoPopover.suggestions.length > 0
              ? `Suggestions for "${typoPopover.word}"`
              : `No offline matches for "${typoPopover.word}"`}
          </div>
          {typoPopover.suggestions.length > 0 && (
            <div className="py-1 space-y-0.5">
              {typoPopover.suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => applyUnderlineSuggestion(sug)}
                  className="w-full rounded-md px-2 py-1.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-700 dark:hover:text-indigo-300 cursor-pointer"
                >
                  {sug}
                </button>
              ))}
            </div>
          )}
          <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => void ignoreUnderlineWord()}
              className="w-full inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-left font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <BookPlus className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>Add to Dictionary</span>
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking Autocorrect / Revert Toast */}
      {autocorrectToast && !blockedCopy && (
        <div className="pointer-events-none fixed bottom-12 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 shadow-md whitespace-nowrap">
          {autocorrectToast}
        </div>
      )}

      {/* Clipboard Guard Toast */}
      {blockedCopy && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs shadow-lg">
          <span className="text-slate-700 dark:text-slate-200">
            External clipboard blocked while Shield is on.
          </span>
          <button
            type="button"
            onClick={() => {
              void clipboardGuard.allowCopyOnce(blockedCopy.text);
              setBlockedCopy(null);
            }}
            className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            Copy Plaintext Once
          </button>
          <button
            type="button"
            onClick={() => setBlockedCopy(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quiet Bottom Status & Touch Hold-to-Peek Footer */}
      <div className="flex items-center justify-between gap-4 border-t border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 px-4 py-1.5 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2 tabular-nums">
          <span>{counts.words} words</span>
          <span aria-hidden="true">·</span>
          <span>{counts.characters} characters</span>
        </div>

        <div className="flex items-center gap-3">
          {shieldOn && (
            <button
              type="button"
              onMouseDown={() => setPeekSentence(true)}
              onMouseUp={() => setPeekSentence(false)}
              onMouseLeave={() => setPeekSentence(false)}
              onTouchStart={(e) => {
                e.preventDefault();
                setPeekSentence(true);
              }}
              onTouchEnd={() => setPeekSentence(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 select-none active:bg-indigo-50 dark:active:bg-indigo-950 cursor-pointer"
              title="Hold Alt (or press and hold) to peek active sentence"
            >
              <Eye className="w-3 h-3" />
              <span>{peekSentence ? 'Peeking Sentence' : 'Hold Alt to Peek'}</span>
            </button>
          )}
          {!zenMode && (
            <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-slate-500">
              Alt+P to toggle Shield
            </span>
          )}
        </div>
      </div>

      {/* Single-Thumb Mobile Floating Quick-Shield Button */}
      <button
        type="button"
        onClick={onToggleShield}
        aria-label={shieldOn ? 'Turn Screen Shield Off' : 'Turn Screen Shield On'}
        className={`md:hidden fixed right-4 bottom-12 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full shadow-lg transition-colors cursor-pointer ${
          shieldOn
            ? 'bg-indigo-600 text-white'
            : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
        }`}
      >
        {shieldOn ? <Shield className="w-5 h-5" /> : <ShieldOff className="w-5 h-5" />}
      </button>
    </div>
  );
};
