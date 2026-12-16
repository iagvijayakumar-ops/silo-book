import React, { useState } from 'react';
import { CheckCircle2, Download, Share } from 'lucide-react';
import { AppLink, navigate } from '../../router/navigation';
import { usePWAInstall } from '../usePWAInstall';

export const LandingFooter: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [installTipOpen, setInstallTipOpen] = useState(false);

  const handleInstallAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setInstallTipOpen((v) => !v);
  };

  return (
    <footer className="bg-white dark:bg-[#0D0D0D] text-neutral-700 dark:text-neutral-300">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-neutral-200 dark:border-neutral-800">
          {/* Brand & Privacy Guarantee */}
          <div className="md:col-span-5 space-y-3">
            <AppLink
              to="/"
              className="inline-block text-base font-bold tracking-tight text-neutral-950 dark:text-white"
            >
              silo-book
            </AppLink>
            <p className="text-xs leading-relaxed text-neutral-600 dark:text-neutral-400 max-w-md">
              Offline-first, AI-free privacy document editor. Every document stays strictly on your
              device in browser IndexedDB unless you explicitly create an account and enable
              client-encrypted cloud synchronization.
            </p>
          </div>

          {/* Direct Product Routes */}
          <div className="md:col-span-3 space-y-2.5 text-xs">
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
              Workspace &amp; Access
            </div>
            <ul className="space-y-2">
              <li>
                <AppLink
                  to="/editor"
                  className="font-medium text-neutral-900 dark:text-neutral-100 hover:underline"
                >
                  Open Offline Editor (/editor)
                </AppLink>
              </li>
              <li>
                <AppLink
                  to="/login"
                  className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white"
                >
                  Sign In (/login)
                </AppLink>
              </li>
              <li>
                <AppLink
                  to="/signup"
                  className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white"
                >
                  Create Sync Account (/signup)
                </AppLink>
              </li>
              <li>
                <a
                  href="#comparison"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/#comparison');
                  }}
                  className="text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white"
                >
                  Local vs. Sync Architecture
                </a>
              </li>
            </ul>
          </div>

          {/* PWA Install & Safari Durability */}
          <div className="md:col-span-4 space-y-3 text-xs">
            <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-neutral-500 dark:text-neutral-400">
              Offline Installation (PWA)
            </div>

            {isInstalled ? (
              <div className="inline-flex items-center gap-2 border border-emerald-700/40 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Installed as Standalone Offline App</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void handleInstallAction()}
                className="inline-flex items-center gap-2 border border-neutral-900 dark:border-neutral-300 bg-white dark:bg-neutral-950 px-3.5 py-2 text-xs font-semibold text-neutral-950 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
              >
                {isIOS ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                <span>{isInstallable ? 'Install Offline App' : 'How to Install Offline'}</span>
              </button>
            )}

            {installTipOpen && !isInstalled && (
              <p className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-2.5 text-[11px] leading-relaxed text-neutral-600 dark:text-neutral-400">
                {isIOS
                  ? 'On iPhone/iPad Safari: tap Share, then Add to Home Screen so iOS exempts your local documents from 7-day tab eviction.'
                  : 'In Chrome or Edge: click the install icon in your address bar (or File → Add to Dock on macOS Safari) to run offline in a standalone window.'}
              </p>
            )}

            <p className="text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              On Safari desktop or iOS, installing as a Home Screen or Dock web app protects local
              notes against 7-day idle browser cache eviction.
            </p>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
          <span>silo-book — Your world. Your words.</span>
          <span>Local-first IndexedDB · Approach 4B Visual Privacy · AES-256-GCM</span>
        </div>
      </div>
    </footer>
  );
};
