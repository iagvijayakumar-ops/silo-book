import React, { useEffect, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import { Color, FontFamily, FontSize, TextStyle } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { BookPlus, Eye } from 'lucide-react';
import {
  AutocorrectExtension,
  dispatchAutocorrectMeta,
} from '../editor/autocorrect/AutocorrectExtension';
import { autocorrectEngine } from '../editor/autocorrect/engine';
import { DocumentLayoutExtension, extractDocumentStats } from '../editor/core/DocumentExtensions';
import { dispatchPrivacyMeta, PrivacyExtension } from '../editor/core/PrivacyExtension';
import { clipboardGuard, type InternalClipboardEntry } from '../editor/privacy/ClipboardGuard';
import {
  commitKannadaCandidate,
  dispatchTransliterationMeta,
  TransliterationExtension,
} from '../editor/transliteration/TransliterationExtension';
import { addWordToPersonalDictionary } from '../storage/personalDictionary';
import { usePrivacyStore, useVaultStore, useWorkspaceStore } from '../state/useStores';
import { FindBar } from './FindBar';
import { HorizontalRuler } from './HorizontalRuler';

interface EditorCanvasProps {
  docId: string;
  initialContent: JSONContent;
  onEditorReady: (editor: Editor | null) => void;
  onContentChanged: (content: JSONContent, wordCount: number) => void;
}

interface TypoPopoverState {
  word: string;
  from: number;
  to: number;
  suggestions: string[];
  left: number;
  top: number;
}

const MARGIN_CLASSES = {
  narrow: 'px-4 sm:px-7 py-6 sm:py-8',
  normal: 'px-5 sm:px-12 py-7 sm:py-12',
  wide: 'px-6 sm:px-20 py-8 sm:py-14',
} as const;

export const EditorCanvas: React.FC<EditorCanvasProps> = ({
  docId,
  initialContent,
  onEditorReady,
  onContentChanged,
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
    kannadaLive,
    setPeekSentence,
    setPersonalWords,
    setKannadaLive,
  } = usePrivacyStore();
  const { vaultEnabled, unlocked, touchActivity } = useVaultStore();
  const {
    findOpen,
    findReplaceMode,
    setFindOpen,
    showRuler,
    zenMode,
    zoom,
    pageSetup,
    counts,
    setCounts,
    setOutlineHeadings,
  } = useWorkspaceStore();

  const [blockedCopy, setBlockedCopy] = useState<InternalClipboardEntry | null>(null);
  const [autocorrectToast, setAutocorrectToast] = useState<string | null>(null);
  const [typoPopover, setTypoPopover] = useState<TypoPopoverState | null>(null);

  const countTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wordCountRef = useRef(0);
  const revertCountsRef = useRef<Map<string, number>>(new Map());
  const latestShieldRef = useRef({ shieldOn, blockExternalCopy, inputScript });
  latestShieldRef.current = { shieldOn, blockExternalCopy, inputScript };

  const latestVaultRef = useRef({ vaultEnabled, unlocked });
  latestVaultRef.current = { vaultEnabled, unlocked };

  const latestKannadaRef = useRef(kannadaLive);
  latestKannadaRef.current = kannadaLive;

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
        showAutocorrectToast('Auto-fixed · Backspace to undo');
      } else {
        showAutocorrectToast(`Fixed "${original}" → "${corrected}" · Backspace to undo`);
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
            ? 'Saved to Personal Dictionary'
            : `Saved "${original}" to Personal Dictionary`,
        );
      } else {
        showAutocorrectToast(
          latestShieldRef.current.shieldOn
            ? 'Undone (undo twice to keep word)'
            : `Kept "${original}" (undo twice to save)`,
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
        TextStyle,
        Color,
        FontFamily,
        FontSize,
        Highlight.configure({ multicolor: true }),
        Subscript,
        Superscript,
        TaskList,
        TaskItem.configure({ nested: true }),
        Table.configure({ resizable: true }),
        TableRow,
        TableHeader,
        TableCell,
        Image.configure({ allowBase64: true }),
        DocumentLayoutExtension,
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
                showAutocorrectToast(`${original} → ${converted} (Backspace to undo)`);
              } else {
                showAutocorrectToast('Converted to ಕನ್ನಡ · Backspace to undo');
              }
            },
            onCandidatesChange: (payload) => {
              setKannadaLive(payload);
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
        const stats = extractDocumentStats(ed.state.doc);
        wordCountRef.current = stats.words;
        setCounts({
          words: stats.words,
          characters: stats.characters,
          charsNoSpaces: stats.charsNoSpaces,
          readingMinutes: stats.readingMinutes,
        });
        setOutlineHeadings(stats.headings);
      },
      onUpdate({ editor: ed }) {
        touchActivity();
        setTypoPopover(null);
        const json = ed.getJSON();

        if (countTimerRef.current !== null) {
          window.clearTimeout(countTimerRef.current);
        }
        countTimerRef.current = window.setTimeout(() => {
          const stats = extractDocumentStats(ed.state.doc);
          wordCountRef.current = stats.words;
          setCounts({
            words: stats.words,
            characters: stats.characters,
            charsNoSpaces: stats.charsNoSpaces,
            readingMinutes: stats.readingMinutes,
          });
          setOutlineHeadings(stats.headings);
          onContentChanged(ed.getJSON(), stats.words);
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

  // Sync autocorrect mode & dictionary updates to AutocorrectPlugin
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

  // Intercept DOM copy inside editor while Hide Screen + Clipboard Guard are active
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
          '[silo-book: Copy paused while Hide Screen is on]',
        );
      }
    };

    dom.addEventListener('copy', handleCopy);
    return () => dom.removeEventListener('copy', handleCopy);
  }, [editor]);

  // Digit shortcuts 1/2/3 to pick live Kannada candidate when typing in KN mode
  useEffect(() => {
    if (!editor) return;
    const dom = editor.view.dom;
    const onKeyDown = (e: KeyboardEvent) => {
      if (latestShieldRef.current.inputScript !== 'kn') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== '1' && e.key !== '2' && e.key !== '3') return;
      const live = latestKannadaRef.current;
      const idx = Number(e.key) - 1;
      const candidate = live.candidates[idx];
      if (!live.activeToken || !candidate) return;
      e.preventDefault();
      commitKannadaCandidate(editor.view, live.from, live.to, live.activeToken, candidate, true);
    };

    dom.addEventListener('keydown', onKeyDown, true);
    return () => dom.removeEventListener('keydown', onKeyDown, true);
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

  const paperThemeClass =
    pageSetup.background === 'warm'
      ? 'paper-warm'
      : pageSetup.background === 'dark'
        ? 'paper-dark'
        : 'paper-white';

  const paperMaxWidth = Math.round(760 * (zoom / 100));
  const paperPadding = MARGIN_CLASSES[pageSetup.margins] ?? MARGIN_CLASSES.normal;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const kannadaPillPos = kannadaLive.caretRect
    ? {
        left: Math.min(Math.max(12, kannadaLive.caretRect.left), Math.max(12, vw - 290)),
        top:
          kannadaLive.caretRect.bottom + 54 < vh
            ? kannadaLive.caretRect.bottom + 8
            : Math.max(12, kannadaLive.caretRect.top - 48),
      }
    : null;

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-[#F4F4F5] dark:bg-[#0A0A0A]">
      <FindBar
        editor={editor}
        open={findOpen}
        replaceMode={findReplaceMode}
        onToggleReplaceMode={() => setFindOpen(true, !findReplaceMode)}
        onClose={() => setFindOpen(false)}
      />

      <HorizontalRuler margins={pageSetup.margins} visible={showRuler && !zenMode} />

      {/* Scrollable Centered Paper Viewport */}
      <div
        className="flex-1 overflow-y-auto px-2.5 sm:px-6 lg:px-10 py-3 sm:py-8 pb-20 md:pb-8"
        onClick={() => editor?.commands.focus()}
      >
        <div
          style={
            {
              '--privacy-blur': `${blurPx}px`,
              maxWidth: `${paperMaxWidth}px`,
              fontSize: zoom !== 100 ? `${Math.round(16 * (zoom / 100))}px` : undefined,
            } as React.CSSProperties
          }
          className={`veildoc-editor ${paperThemeClass} ${paperPadding} mx-auto w-full border transition-colors ${
            shieldOn
              ? 'border-indigo-700 dark:border-indigo-500'
              : 'border-neutral-300 dark:border-neutral-800'
          }`}
        >
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Desktop Live Kannada 3-Candidate Pill Near Caret */}
      {inputScript === 'kn' &&
        kannadaLive.activeToken &&
        kannadaLive.candidates.length > 0 &&
        kannadaPillPos &&
        editor && (
          <div
            style={{ left: `${kannadaPillPos.left}px`, top: `${kannadaPillPos.top}px` }}
            className="hidden md:flex fixed z-40 items-center gap-1 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] px-1.5 py-1 text-xs shadow-sm"
          >
            {kannadaLive.candidates.map((cand, idx) => (
              <button
                key={`${cand}-${idx}`}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitKannadaCandidate(
                    editor.view,
                    kannadaLive.from,
                    kannadaLive.to,
                    kannadaLive.activeToken!,
                    cand,
                    true,
                  );
                }}
                className={`inline-flex items-center gap-1.5 px-2 py-1 whitespace-nowrap cursor-pointer ${
                  idx === 0
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 font-semibold'
                    : 'text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                }`}
              >
                <span className="font-mono text-[10px] text-neutral-500 dark:text-neutral-400">
                  {idx + 1}
                </span>
                <span>{cand}</span>
              </button>
            ))}
          </div>
        )}

      {/* Underline-Mode Typo Correction Popover */}
      {typoPopover && (
        <div
          data-typo-popover
          style={{ left: `${typoPopover.left}px`, top: `${typoPopover.top}px` }}
          className="fixed z-40 w-56 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-1.5 text-xs"
        >
          <div className="px-2 py-1 text-[11px] font-medium text-neutral-500 dark:text-neutral-400 border-b border-neutral-200 dark:border-neutral-800 truncate">
            {typoPopover.suggestions.length > 0
              ? `Suggestions for "${typoPopover.word}"`
              : `No matches for "${typoPopover.word}"`}
          </div>
          {typoPopover.suggestions.length > 0 && (
            <div className="py-1 space-y-0.5">
              {typoPopover.suggestions.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  onClick={() => applyUnderlineSuggestion(sug)}
                  className="w-full px-2 py-1.5 text-left font-medium text-neutral-950 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-900 hover:text-indigo-700 dark:hover:text-indigo-400 cursor-pointer"
                >
                  {sug}
                </button>
              ))}
            </div>
          )}
          <div className="pt-1 border-t border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={() => void ignoreUnderlineWord()}
              className="w-full inline-flex items-center gap-1.5 px-2 py-1.5 text-left font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <BookPlus className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
              <span>Keep in Dictionary</span>
            </button>
          </div>
        </div>
      )}

      {/* Non-blocking Auto-Fix / Kannada Toast */}
      {autocorrectToast && !blockedCopy && (
        <div className="pointer-events-none fixed bottom-16 md:bottom-12 left-1/2 -translate-x-1/2 z-30 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] px-3 py-1.5 text-xs font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap">
          {autocorrectToast}
        </div>
      )}

      {/* Clipboard Guard Toast */}
      {blockedCopy && (
        <div className="fixed bottom-16 md:bottom-14 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] px-3.5 py-2 text-xs">
          <span className="text-neutral-800 dark:text-neutral-200">
            Copy paused while Hide Screen is on.
          </span>
          <button
            type="button"
            onClick={() => {
              void clipboardGuard.allowCopyOnce(blockedCopy.text);
              setBlockedCopy(null);
            }}
            className="font-semibold text-indigo-700 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
          >
            Copy Once
          </button>
          <button
            type="button"
            onClick={() => setBlockedCopy(null)}
            className="text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Quiet Desktop Bottom Status Bar (Mobile uses MobileBottomToolbar) */}
      <div className="hidden md:flex items-center justify-between gap-4 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] px-4 py-1.5 text-xs text-neutral-500 dark:text-neutral-400">
        <div className="flex items-center gap-2 tabular-nums font-mono">
          <span>{counts.words} words</span>
          <span aria-hidden="true">·</span>
          <span>{counts.characters} chars</span>
          <span aria-hidden="true">·</span>
          <span>{counts.readingMinutes} min read</span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 dark:text-emerald-400 font-sans font-medium">
            Offline Ready
          </span>
        </div>

        <div className="flex items-center gap-3">
          {shieldOn && (
            <button
              type="button"
              onMouseDown={() => setPeekSentence(true)}
              onMouseUp={() => setPeekSentence(false)}
              onMouseLeave={() => setPeekSentence(false)}
              className="inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-neutral-800 dark:text-neutral-200 select-none active:bg-indigo-700 active:text-white cursor-pointer"
              title="Hold Alt (or press and hold) to peek active sentence"
            >
              <Eye className="w-3 h-3" />
              <span>{peekSentence ? 'Peeking Sentence' : 'Hold Alt to Peek'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
