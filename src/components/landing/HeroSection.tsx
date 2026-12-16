import React from 'react';
import { ArrowRight } from 'lucide-react';
import { AppLink } from '../../router/navigation';
import { useAuthSyncStore } from '../../state/useStores';
import { PrivacyMiniEditorDemo } from './PrivacyMiniEditorDemo';

export const HeroSection: React.FC = () => {
  const { account } = useAuthSyncStore();

  return (
    <section className="border-b border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-[#0A0A0A]">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Editorial Headline + Dual CTAs */}
          <div className="lg:col-span-5 space-y-6">
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-indigo-700 dark:text-indigo-400">
              Offline-First · Zero AI · Client-Encrypted
            </p>

            <h1 className="text-[clamp(2.25rem,4vw,3.45rem)] font-bold tracking-[-0.03em] leading-[1.06] text-neutral-950 dark:text-white">
              Write Sensitive Drafts in Public Without Anyone Reading Over Your Shoulder.
            </h1>

            <p className="text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
              Built for commuter trains, flights, open offices, and cafés. Mask surrounding
              paragraphs in a single frame while keeping only your active word legible—with zero
              cloud dependency or mandatory sign-in.
            </p>

            {/* Primary + Secondary CTAs */}
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-3 pt-1">
              <AppLink
                to="/editor"
                className="inline-flex items-center justify-center gap-2 bg-indigo-700 px-5 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-indigo-800 transition-colors whitespace-nowrap"
              >
                <span>Launch Offline Editor — No Account Needed</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </AppLink>

              {account ? (
                <AppLink
                  to="/editor"
                  className="inline-flex items-center justify-center border border-neutral-900 dark:border-neutral-300 bg-white dark:bg-neutral-950 px-5 py-3 text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap"
                >
                  Continue as {account.email?.split('@')[0] ?? 'Member'}
                </AppLink>
              ) : (
                <AppLink
                  to="/signup"
                  className="inline-flex items-center justify-center border border-neutral-900 dark:border-neutral-300 bg-white dark:bg-neutral-950 px-5 py-3 text-xs sm:text-sm font-semibold text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap"
                >
                  Sign Up for Cloud Sync
                </AppLink>
              )}
            </div>

            {/* Structured Swiss Technical Baselines */}
            <dl className="grid grid-cols-3 border-t border-neutral-300 dark:border-neutral-800 pt-5 gap-4">
              <div>
                <dt className="text-base sm:text-lg font-bold tracking-tight text-neutral-950 dark:text-white tabular-nums">
                  &lt; 16 ms
                </dt>
                <dd className="mt-0.5 text-[11px] leading-snug text-neutral-600 dark:text-neutral-400">
                  Single-frame keystroke render budget
                </dd>
              </div>
              <div className="border-l border-neutral-200 dark:border-neutral-800 pl-3.5">
                <dt className="text-base sm:text-lg font-bold tracking-tight text-neutral-950 dark:text-white tabular-nums">
                  0 Bytes
                </dt>
                <dd className="mt-0.5 text-[11px] leading-snug text-neutral-600 dark:text-neutral-400">
                  Sent to servers in local offline mode
                </dd>
              </div>
              <div className="border-l border-neutral-200 dark:border-neutral-800 pl-3.5">
                <dt className="text-base sm:text-lg font-bold tracking-tight text-neutral-950 dark:text-white tabular-nums">
                  AES-256
                </dt>
                <dd className="mt-0.5 text-[11px] leading-snug text-neutral-600 dark:text-neutral-400">
                  Client-side GCM vault + Argon2id KDF
                </dd>
              </div>
            </dl>
          </div>

          {/* Right Column: Interactive Hero Demo */}
          <div className="lg:col-span-7">
            <PrivacyMiniEditorDemo />
          </div>
        </div>
      </div>
    </section>
  );
};
