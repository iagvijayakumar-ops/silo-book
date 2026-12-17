import { Extension } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import type { EditorState, Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { getKannadaCandidates, transliterateKanglishWord } from './kanglishToKannada';

export type InputScriptMode = 'en' | 'kn';

interface LastTransliteration {
  from: number;
  to: number;
  delimiterEnd: number;
  original: string;
  converted: string;
  delimiter: string;
}

export interface KannadaLivePayload {
  activeToken: string | null;
  from: number;
  to: number;
  candidates: string[];
  caretRect: { left: number; top: number; bottom: number } | null;
}

export const TRANSLITERATION_PLUGIN_KEY = new PluginKey<{
  script: InputScriptMode;
  lastTransliteration: LastTransliteration | null;
}>('silobook-transliteration');

const DELIMITER_RE = /^[ \t.,!?;:]$/;
const ASCII_WORD_RE = /[A-Za-z]/;

function extractPrecedingLatinWord(
  state: EditorState,
  caretPos: number,
): { word: string; from: number; to: number } | null {
  const $pos = state.doc.resolve(caretPos);
  const parent = $pos.parent;
  if (!parent.isTextblock) return null;

  const blockStart = $pos.start();
  const offsetInBlock = $pos.parentOffset;
  if (offsetInBlock <= 0) return null;

  const textBefore = parent.textBetween(0, offsetInBlock, '\uFFFC', '\uFFFC');
  if (!textBefore || !ASCII_WORD_RE.test(textBefore[textBefore.length - 1])) {
    return null;
  }

  let start = textBefore.length;
  while (start > 0 && /[A-Za-z]/.test(textBefore[start - 1])) {
    start--;
  }
  if (start === textBefore.length) return null;

  return {
    word: textBefore.slice(start),
    from: blockStart + start,
    to: caretPos,
  };
}

export interface TransliterationCallbacks {
  onTransliterated?: (info: { original: string; converted: string }) => void;
  onCandidatesChange?: (payload: KannadaLivePayload) => void;
}

export function createTransliterationPlugin(
  initialScript: InputScriptMode,
  callbacks: TransliterationCallbacks = {},
) {
  const emitLive = (view: EditorView) => {
    if (!callbacks.onCandidatesChange) return;
    const pluginState = TRANSLITERATION_PLUGIN_KEY.getState(view.state);
    if (!pluginState || pluginState.script !== 'kn' || !view.state.selection.empty) {
      callbacks.onCandidatesChange({
        activeToken: null,
        from: 0,
        to: 0,
        candidates: [],
        caretRect: null,
      });
      return;
    }

    const extracted = extractPrecedingLatinWord(view.state, view.state.selection.from);
    if (!extracted || extracted.word.length < 1) {
      callbacks.onCandidatesChange({
        activeToken: null,
        from: 0,
        to: 0,
        candidates: [],
        caretRect: null,
      });
      return;
    }

    const candidates = getKannadaCandidates(extracted.word, 3);
    let caretRect: { left: number; top: number; bottom: number } | null = null;
    try {
      const coords = view.coordsAtPos(view.state.selection.from);
      caretRect = { left: coords.left, top: coords.top, bottom: coords.bottom };
    } catch {
      caretRect = null;
    }

    callbacks.onCandidatesChange({
      activeToken: extracted.word,
      from: extracted.from,
      to: extracted.to,
      candidates,
      caretRect,
    });
  };

  return new Plugin({
    key: TRANSLITERATION_PLUGIN_KEY,
    state: {
      init(): { script: InputScriptMode; lastTransliteration: LastTransliteration | null } {
        return { script: initialScript, lastTransliteration: null };
      },
      apply(tr: Transaction, prev) {
        const meta = tr.getMeta(TRANSLITERATION_PLUGIN_KEY) as
          | { script?: InputScriptMode; lastTransliteration?: LastTransliteration | null }
          | undefined;

        let script = prev.script;
        let lastTransliteration = prev.lastTransliteration;

        if (meta?.script !== undefined) {
          script = meta.script;
        }
        if (meta && 'lastTransliteration' in meta) {
          lastTransliteration = meta.lastTransliteration ?? null;
        } else if (tr.docChanged) {
          lastTransliteration = null;
        }

        return { script, lastTransliteration };
      },
    },
    view() {
      return {
        update(view, prevState) {
          const prevPlugin = TRANSLITERATION_PLUGIN_KEY.getState(prevState);
          const curPlugin = TRANSLITERATION_PLUGIN_KEY.getState(view.state);
          if (
            view.state.doc !== prevState.doc ||
            !view.state.selection.eq(prevState.selection) ||
            prevPlugin?.script !== curPlugin?.script
          ) {
            emitLive(view);
          }
        },
      };
    },
    props: {
      handleTextInput(view: EditorView, from: number, to: number, text: string): boolean {
        if (view.composing) return false;
        const pluginState = TRANSLITERATION_PLUGIN_KEY.getState(view.state);
        if (!pluginState || pluginState.script !== 'kn') return false;
        if (!DELIMITER_RE.test(text)) return false;
        if (from !== to) return false;

        const target = extractPrecedingLatinWord(view.state, from);
        if (!target) return false;

        const converted = transliterateKanglishWord(target.word);
        if (!converted || converted === target.word) return false;

        const tr = closeHistory(view.state.tr);
        const inserted = `${converted}${text}`;
        tr.insertText(inserted, target.from, target.to);
        const nextCursor = target.from + inserted.length;
        tr.setSelection(TextSelection.create(tr.doc, nextCursor));
        tr.setMeta(TRANSLITERATION_PLUGIN_KEY, {
          lastTransliteration: {
            from: target.from,
            to: target.from + converted.length,
            delimiterEnd: nextCursor,
            original: target.word,
            converted,
            delimiter: text,
          },
        });
        view.dispatch(tr);
        callbacks.onTransliterated?.({ original: target.word, converted });
        return true;
      },

      handleKeyDown(view: EditorView, event: KeyboardEvent): boolean {
        if (view.composing) return false;
        const pluginState = TRANSLITERATION_PLUGIN_KEY.getState(view.state);
        if (!pluginState) return false;

        if (
          event.key === 'Backspace' &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey &&
          pluginState.lastTransliteration
        ) {
          const last = pluginState.lastTransliteration;
          const { selection } = view.state;
          if (selection.empty && selection.from === last.delimiterEnd) {
            event.preventDefault();
            const tr = closeHistory(view.state.tr);
            tr.insertText(last.original, last.from, last.delimiterEnd);
            tr.setSelection(TextSelection.create(tr.doc, last.from + last.original.length));
            tr.setMeta(TRANSLITERATION_PLUGIN_KEY, { lastTransliteration: null });
            view.dispatch(tr);
            return true;
          }
        }
        return false;
      },
    },
  });
}

export function commitKannadaCandidate(
  view: EditorView,
  from: number,
  to: number,
  original: string,
  candidate: string,
  appendSpace = true,
): void {
  if (from < 0 || to > view.state.doc.content.size || from >= to) return;
  const suffix = appendSpace ? ' ' : '';
  const inserted = `${candidate}${suffix}`;
  const tr = closeHistory(view.state.tr.insertText(inserted, from, to));
  const nextCursor = from + inserted.length;
  tr.setSelection(TextSelection.create(tr.doc, nextCursor));
  tr.setMeta(TRANSLITERATION_PLUGIN_KEY, {
    lastTransliteration: {
      from,
      to: from + candidate.length,
      delimiterEnd: nextCursor,
      original,
      converted: candidate,
      delimiter: suffix,
    },
  });
  view.dispatch(tr);
  view.focus();
}

export interface TransliterationExtensionOptions {
  initialScript: InputScriptMode;
  callbacks?: TransliterationCallbacks;
}

export const TransliterationExtension = Extension.create<TransliterationExtensionOptions>({
  name: 'silobookTransliteration',

  addOptions() {
    return {
      initialScript: 'en',
      callbacks: {},
    };
  },

  addProseMirrorPlugins() {
    return [createTransliterationPlugin(this.options.initialScript, this.options.callbacks)];
  },
});

export function dispatchTransliterationMeta(
  editor: { view?: EditorView } | null | undefined,
  script: InputScriptMode,
): void {
  if (!editor?.view) return;
  const view = editor.view;
  const current = TRANSLITERATION_PLUGIN_KEY.getState(view.state)?.script;
  if (current === script) return;
  const tr = view.state.tr
    .setMeta(TRANSLITERATION_PLUGIN_KEY, { script, lastTransliteration: null })
    .setMeta('addToHistory', false);
  view.dispatch(tr);
}
