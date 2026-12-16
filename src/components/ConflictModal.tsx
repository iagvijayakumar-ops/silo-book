import React, { useState } from 'react';
import { AlertTriangle, Check, Copy, GitMerge, X } from 'lucide-react';
import type { ConflictRecord } from '../storage/db';
import { extractPlainTextFromJSON } from '../storage/persistence';

interface ConflictModalProps {
  open: boolean;
  conflicts: ConflictRecord[];
  onClose: () => void;
  onResolve: (conflictId: string, strategy: 'keep-local' | 'keep-remote' | 'keep-both') => Promise<void>;
}

export const ConflictModal: React.FC<ConflictModalProps> = ({
  open,
  conflicts,
  onClose,
  onResolve,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open || conflicts.length === 0) return null;

  const active = conflicts[0];
  const localPreview = extractPlainTextFromJSON(active.localContent).slice(0, 600);
  const remotePreview = extractPlainTextFromJSON(active.remoteContent).slice(0, 600);

  const handleAction = async (strategy: 'keep-local' | 'keep-remote' | 'keep-both') => {
    setError(null);
    setBusyId(active.id);
    try {
      await onResolve(active.id, strategy);
      if (conflicts.length <= 1) {
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve conflict');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Sync Conflict Detected ({conflicts.length} remaining)
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Both this device and another device edited this encrypted document while offline. No
                content was overwritten—choose how to keep your work.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close conflict resolver"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>This Device (Local)</span>
              <span className="tabular-nums font-normal text-slate-500">
                {new Date(active.localUpdatedAt).toLocaleString()}
              </span>
            </div>
            <div className="mt-2 text-xs font-semibold text-indigo-700 dark:text-indigo-400 truncate">
              {active.localTitle || 'Untitled Document'}
            </div>
            <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {localPreview || '(Empty document)'}
            </pre>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
              <span>Cloud Revision (v{active.remoteVersion})</span>
              <span className="tabular-nums font-normal text-slate-500">
                {new Date(active.remoteUpdatedAt).toLocaleString()}
              </span>
            </div>
            <div className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
              {active.remoteTitle || 'Untitled Document'}
            </div>
            <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {remotePreview || '(Empty document)'}
            </pre>
          </div>
        </div>

        {error && <p className="mt-3 text-xs text-rose-600 dark:text-rose-400">{error}</p>}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-4">
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleAction('keep-remote')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5" />
            Keep Cloud Version
          </button>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleAction('keep-local')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <GitMerge className="w-3.5 h-3.5" />
            Overwrite Cloud With Mine
          </button>
          <button
            type="button"
            disabled={busyId !== null}
            onClick={() => void handleAction('keep-both')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            Keep Both (Create Conflict Copy)
          </button>
        </div>
      </div>
    </div>
  );
};
