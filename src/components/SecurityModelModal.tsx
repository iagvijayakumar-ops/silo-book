import React from 'react';
import { EyeOff, Lock, ShieldAlert, X } from 'lucide-react';

interface SecurityModelModalProps {
  open: boolean;
  onClose: () => void;
}

export const SecurityModelModal: React.FC<SecurityModelModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/65 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-neutral-900 dark:border-neutral-700 bg-white dark:bg-[#111111] p-6">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-neutral-950 dark:text-white">
              Privacy &amp; Security Guide
            </h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
              How Screen Shield and Passphrase Lock protect your writing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
            aria-label="Close privacy guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          <div className="border border-neutral-300 dark:border-neutral-700 p-4">
            <div className="flex items-center gap-2 font-semibold text-neutral-950 dark:text-white">
              <EyeOff className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
              <span>1. Screen Shield — Nearby Eye Protection</span>
            </div>
            <p className="mt-2 text-neutral-600 dark:text-neutral-400">
              Hides your text on screen from people looking over your shoulder by scrambling glyphs
              or softening paragraphs, while keeping the word at your cursor readable so you can
              write naturally without losing formatting or undo history.
            </p>
          </div>

          <div className="border border-neutral-300 dark:border-neutral-700 p-4">
            <div className="flex items-center gap-2 font-semibold text-neutral-950 dark:text-white">
              <Lock className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>2. Passphrase Lock &amp; Private Sync</span>
            </div>
            <p className="mt-2 text-neutral-600 dark:text-neutral-400">
              Setting a Vault Passphrase encrypts your note titles, content, and folders on your
              device before saving locally or syncing online. Servers cannot read your notes or
              recover forgotten passphrases without your Recovery Key.
            </p>
          </div>

          <div className="border border-neutral-300 dark:border-neutral-700 p-4">
            <div className="flex items-center gap-2 font-semibold text-neutral-950 dark:text-white">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>3. Practical Device Limits</span>
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-neutral-600 dark:text-neutral-400">
              <li>
                No website can block device screenshots, screen recording, or external cameras.
              </li>
              <li>
                Lock your Vault and device screen whenever you step away from your keyboard.
              </li>
              <li>
                Exported PDF and TXT files are saved as readable files; use .privdoc for encrypted
                portable backups.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-neutral-950 dark:bg-white px-4 py-2 text-sm font-semibold text-white dark:text-neutral-950 hover:opacity-90 transition-opacity cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
