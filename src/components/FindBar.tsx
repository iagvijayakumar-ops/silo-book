import React, { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

interface FindBarProps {
  editor: Editor | null;
  open: boolean;
  onClose: () => void;
}

interface TextMatch {
  from: number;
  to: number;
}

export const FindBar: React.FC<FindBarProps> = ({ editor, open, onClose }) => {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<TextMatch[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (!open || !editor || !query.trim()) {
      setMatches([]);
      setActiveIdx(0);
      return;
    }

    const q = query.toLowerCase();
    const found: TextMatch[] = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text) {
        const lower = node.text.toLowerCase();
        let idx = 0;
        while ((idx = lower.indexOf(q, idx)) !== -1) {
          found.push({ from: pos + idx, to: pos + idx + q.length });
          idx += q.length;
        }
      }
      return true;
    });

    setMatches(found);
    setActiveIdx(0);
    if (found.length > 0) {
      editor.chain().setTextSelection(found[0]).scrollIntoView().run();
    }
  }, [query, open, editor]);

  if (!open) return null;

  const jumpTo = (nextIdx: number) => {
    if (!editor || matches.length === 0) return;
    const wrapped = (nextIdx + matches.length) % matches.length;
    setActiveIdx(wrapped);
    editor.chain().setTextSelection(matches[wrapped]).scrollIntoView().run();
  };

  return (
    <div className="flex items-center justify-end px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              jumpTo(e.shiftKey ? activeIdx - 1 : activeIdx + 1);
            }
            if (e.key === 'Escape') {
              onClose();
            }
          }}
          placeholder="Find in canonical text..."
          autoFocus
          className="w-48 sm:w-56 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
        />
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
          {matches.length > 0 ? `${activeIdx + 1}/${matches.length}` : '0/0'}
        </span>
        <button
          type="button"
          onClick={() => jumpTo(activeIdx - 1)}
          disabled={matches.length === 0}
          className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
          aria-label="Previous match"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => jumpTo(activeIdx + 1)}
          disabled={matches.length === 0}
          className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
          aria-label="Next match"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          aria-label="Close find bar"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
