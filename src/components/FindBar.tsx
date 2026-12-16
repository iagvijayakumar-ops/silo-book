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
    <div className="flex items-center justify-end px-4 py-2 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A]">
      <div className="flex items-center gap-2 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 px-2.5 py-1">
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
          placeholder="Find in document..."
          autoFocus
          className="w-48 sm:w-56 bg-transparent text-xs text-neutral-950 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none"
        />
        <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums whitespace-nowrap font-mono">
          {matches.length > 0 ? `${activeIdx + 1}/${matches.length}` : '0/0'}
        </span>
        <button
          type="button"
          onClick={() => jumpTo(activeIdx - 1)}
          disabled={matches.length === 0}
          className="p-1 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer"
          aria-label="Previous match"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => jumpTo(activeIdx + 1)}
          disabled={matches.length === 0}
          className="p-1 text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 disabled:opacity-35 cursor-pointer"
          aria-label="Next match"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
          aria-label="Close find bar"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
