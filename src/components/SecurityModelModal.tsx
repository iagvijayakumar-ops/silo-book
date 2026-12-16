import React from 'react';
import { EyeOff, Lock, ShieldAlert, X } from 'lucide-react';

interface SecurityModelModalProps {
  open: boolean;
  onClose: () => void;
}

export const SecurityModelModal: React.FC<SecurityModelModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Honest Security Boundaries
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Visual shoulder-surfing defense and cryptographic storage encryption solve two distinct threats.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close security model"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <EyeOff className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>1. Screen Shield — Visual Privacy (Not Encryption)</span>
            </div>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Defends against bystanders glancing at your monitor or phone from beside or behind you.
              It rotates four per-session shuffled font mappings per paragraph while keeping only your
              Active Caret Focus Window readable. To preserve native cursor placement, undo history,
              and mobile IME typing, plaintext stays inside the live browser DOM while unlocked.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>2. Vault Lock &amp; Zero-Knowledge Cloud Sync (AES-256-GCM)</span>
            </div>
            <p className="mt-2 text-slate-600 dark:text-slate-400">
              Protects documents both at rest in IndexedDB and in transit/storage across devices.
              Key derivation runs inside an isolated Web Worker via Argon2id (with 600,000-iteration
              PBKDF2 fallback), and non-extractable AES-256-GCM keys encrypt titles, content, and
              folder names on your device before upload. Neither the database nor server can read
              plaintext notes or recover forgotten passphrases without your offline Recovery Key.
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>3. Explicit Browser Limits</span>
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-slate-600 dark:text-slate-400">
              <li>
                No web app can block OS screenshots, screen-recording software, or an external camera.
              </li>
              <li>
                Someone with physical access to an unlocked keyboard can open browser DevTools until you
                engage Vault Lock and lock your OS screen.
              </li>
              <li>
                Exported PDF and TXT files leave the encrypted vault as unencrypted files on disk;
                use .privdoc backups for portable encrypted archives.
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-sm font-medium text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
          >
            Understood
          </button>
        </div>
      </div>
    </div>
  );
};
