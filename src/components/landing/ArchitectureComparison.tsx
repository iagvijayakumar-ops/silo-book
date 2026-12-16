import React from 'react';
import { ArrowRight, Check, Cloud, HardDrive, ShieldAlert } from 'lucide-react';
import { AppLink } from '../../router/navigation';
import { useAuthSyncStore } from '../../state/useStores';

interface SpecRow {
  label: string;
  value: string;
}

const OFFLINE_SPECS: SpecRow[] = [
  { label: 'Sign-in requirement', value: 'None — opens directly at /editor' },
  { label: 'Document storage', value: 'Browser IndexedDB (two-slot crash guard)' },
  { label: 'Optional local crypto', value: 'Web Crypto AES-256-GCM + Argon2id Vault' },
  { label: 'Network requests', value: 'Zero document network calls' },
  { label: 'Offline exports', value: 'PDF, Plain Text (.txt), encrypted .privdoc' },
];

const CLOUD_SPECS: SpecRow[] = [
  { label: 'Authentication', value: 'Optional Email or Google OAuth (Supabase)' },
  { label: 'Encryption boundary', value: 'Encrypted locally before leaving your device' },
  { label: 'Offline continuity', value: 'Durable queue replays automatically online' },
  { label: 'Conflict safety', value: 'Explicit side-by-side resolution, zero silent overwrite' },
  { label: 'Account recovery', value: 'Vault Passphrase + 24-word Base32 Recovery Key' },
];

export const ArchitectureComparison: React.FC = () => {
  const { account } = useAuthSyncStore();

  return (
    <section
      id="comparison"
      className="border-b border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-[#0A0A0A]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="max-w-2xl mb-10 sm:mb-12">
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-indigo-700 dark:text-indigo-400">
            Storage &amp; Sync Model
          </p>
          <h2 className="mt-2.5 text-2xl sm:text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
            Start offline with zero account. Add encrypted sync only if you need multiple devices.
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 border border-neutral-900 dark:border-neutral-800 bg-white dark:bg-[#111111]">
          {/* Column 1: Offline Local Mode */}
          <div className="border-b lg:border-b-0 lg:border-r border-neutral-300 dark:border-neutral-800 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.1em] text-neutral-700 dark:text-neutral-300">
                  <HardDrive className="w-4 h-4 text-neutral-950 dark:text-white" />
                  <span>Mode A · Default</span>
                </span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  Zero Account
                </span>
              </div>

              <h3 className="mt-4 text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Offline Local Mode
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                Ideal for single-device journals, confidential field notes, and flight or metro
                drafts that never touch any remote server.
              </p>

              <dl className="mt-6 divide-y divide-neutral-200 dark:divide-neutral-800 border-t border-b border-neutral-200 dark:border-neutral-800 text-xs">
                {OFFLINE_SPECS.map((row) => (
                  <div key={row.label} className="py-3 flex items-start justify-between gap-4">
                    <dt className="text-neutral-500 dark:text-neutral-400 shrink-0">{row.label}</dt>
                    <dd className="font-medium text-right text-neutral-900 dark:text-neutral-100 inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-neutral-900 dark:text-neutral-200 shrink-0" />
                      <span>{row.value}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            <AppLink
              to="/editor"
              className="w-full inline-flex items-center justify-center gap-2 bg-neutral-950 dark:bg-white px-5 py-3 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 transition-opacity"
            >
              <span>Use Offline Right Now</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </AppLink>
          </div>

          {/* Column 2: Optional Supabase Account */}
          <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.1em] text-indigo-700 dark:text-indigo-400">
                  <Cloud className="w-4 h-4" />
                  <span>Mode B · Optional</span>
                </span>
                <span className="text-[11px] font-mono uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                  End-to-End Encrypted
                </span>
              </div>

              <h3 className="mt-4 text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
                Optional Supabase Sync Account
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                Keep working offline seamlessly while replicating AES-256-GCM encrypted notebooks
                between your laptop and phone when connectivity returns.
              </p>

              <dl className="mt-6 divide-y divide-neutral-200 dark:divide-neutral-800 border-t border-b border-neutral-200 dark:border-neutral-800 text-xs">
                {CLOUD_SPECS.map((row) => (
                  <div key={row.label} className="py-3 flex items-start justify-between gap-4">
                    <dt className="text-neutral-500 dark:text-neutral-400 shrink-0">{row.label}</dt>
                    <dd className="font-medium text-right text-neutral-900 dark:text-neutral-100 inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400 shrink-0" />
                      <span>{row.value}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>

            {account ? (
              <AppLink
                to="/editor"
                className="w-full inline-flex items-center justify-center gap-2 bg-indigo-700 px-5 py-3 text-xs font-semibold text-white hover:bg-indigo-800 transition-colors"
              >
                <span>Open Synced Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </AppLink>
            ) : (
              <AppLink
                to="/signup"
                className="w-full inline-flex items-center justify-center gap-2 border border-indigo-700 bg-indigo-700 px-5 py-3 text-xs font-semibold text-white hover:bg-indigo-800 transition-colors"
              >
                <span>Create Optional Sync Account</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </AppLink>
            )}
          </div>
        </div>

        {/* Honest Threat-Model Callout */}
        <div className="mt-6 flex items-start gap-3 border border-neutral-300 dark:border-neutral-800 bg-white dark:bg-[#111111] px-4 py-3.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
          <ShieldAlert className="w-4 h-4 text-neutral-700 dark:text-neutral-300 shrink-0 mt-0.5" />
          <p>
            <strong className="font-semibold text-neutral-900 dark:text-neutral-100">
              Honest browser threat boundary:
            </strong>{' '}
            Screen Shield defends against casual visual eavesdropping in public spaces, and Vault
            Lock encrypts stored documents at rest with AES-256-GCM. No browser web application can
            block OS-level screenshots, cameras, or physical access to an unlocked keyboard.
          </p>
        </div>
      </div>
    </section>
  );
};
