import React, { useState } from 'react';
import { LogOut, Menu, Moon, Sun, Wifi, WifiOff, X } from 'lucide-react';
import { AppLink, navigate } from '../../router/navigation';
import { authService } from '../../services/authService';
import { useAuthSyncStore, useWorkspaceStore } from '../../state/useStores';
import { useOnlineStatus } from '../usePWAInstall';

export const LandingNavbar: React.FC = () => {
  const { account, setAccount, setCloudKeyMissingOnServer } = useAuthSyncStore();
  const { darkMode, toggleDarkMode } = useWorkspaceStore();
  const isOnline = useOnlineStatus();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await authService.signOut();
      setAccount(null);
      setCloudKeyMissingOnServer(false);
    } finally {
      setSigningOut(false);
      setMobileOpen(false);
    }
  };

  const handleAnchor = (hash: string) => {
    setMobileOpen(false);
    navigate(`/${hash}`);
  };

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA]/95 dark:bg-[#0A0A0A]/95 backdrop-blur-xs">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left: Wordmark + Architectural Offline Status */}
        <div className="flex items-center gap-3.5 shrink-0">
          <AppLink
            to="/"
            className="text-base font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0"
          >
            silo-book
          </AppLink>
          <span
            className="hidden sm:inline-flex items-center gap-1.5 border-l border-neutral-300 dark:border-neutral-700 pl-3.5 text-[11px] font-mono uppercase tracking-[0.08em] text-neutral-600 dark:text-neutral-400 whitespace-nowrap shrink-0"
            title={
              isOnline
                ? 'App shell precached for offline launch'
                : 'Currently offline — local workspace ready'
            }
          >
            {isOnline ? (
              <Wifi className="w-3 h-3 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <WifiOff className="w-3 h-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            )}
            <span>{isOnline ? 'Offline-Ready' : 'Offline Active'}</span>
          </span>
        </div>

        {/* Center: Section Anchor Links */}
        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-7 text-xs font-medium text-neutral-600 dark:text-neutral-300"
        >
          <a
            href="#features"
            onClick={(e) => {
              e.preventDefault();
              handleAnchor('#features');
            }}
            className="hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Features
          </a>
          <a
            href="#demo"
            onClick={(e) => {
              e.preventDefault();
              handleAnchor('#demo');
            }}
            className="hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Live Demo
          </a>
          <a
            href="#comparison"
            onClick={(e) => {
              e.preventDefault();
              handleAnchor('#comparison');
            }}
            className="hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Offline vs. Sync
          </a>
        </nav>

        {/* Right: Session-Aware Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="border border-neutral-300 dark:border-neutral-700 p-2 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {account ? (
            <>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void handleSignOut()}
                className="hidden sm:inline-flex items-center gap-1.5 border border-neutral-300 dark:border-neutral-700 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{signingOut ? 'Signing Out...' : 'Sign Out'}</span>
              </button>
              <AppLink
                to="/editor"
                className="inline-flex items-center bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Workspace
              </AppLink>
            </>
          ) : (
            <>
              <AppLink
                to="/login"
                className="hidden sm:inline-flex items-center px-3 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </AppLink>
              <AppLink
                to="/signup"
                className="hidden sm:inline-flex items-center border border-neutral-300 dark:border-neutral-700 px-3 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Up
              </AppLink>
              <AppLink
                to="/editor"
                className="inline-flex items-center bg-neutral-950 dark:bg-white px-4 py-2 text-xs font-semibold text-white dark:text-neutral-950 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                Start Writing Offline
              </AppLink>
            </>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden border border-neutral-300 dark:border-neutral-700 p-2 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-b border-neutral-200 dark:border-neutral-800 bg-[#FAFAFA] dark:bg-[#0A0A0A] px-4 py-4 space-y-3">
          <div className="flex flex-col gap-2 text-sm font-medium text-neutral-700 dark:text-neutral-200">
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                handleAnchor('#features');
              }}
              className="py-1.5 border-b border-neutral-200 dark:border-neutral-800"
            >
              Features
            </a>
            <a
              href="#demo"
              onClick={(e) => {
                e.preventDefault();
                handleAnchor('#demo');
              }}
              className="py-1.5 border-b border-neutral-200 dark:border-neutral-800"
            >
              Live Demo
            </a>
            <a
              href="#comparison"
              onClick={(e) => {
                e.preventDefault();
                handleAnchor('#comparison');
              }}
              className="py-1.5 border-b border-neutral-200 dark:border-neutral-800"
            >
              Offline vs. Sync
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {account ? (
              <>
                <AppLink
                  to="/editor"
                  onClick={() => setMobileOpen(false)}
                  className="bg-indigo-700 px-4 py-2 text-xs font-semibold text-white"
                >
                  Open Workspace
                </AppLink>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="border border-neutral-300 dark:border-neutral-700 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200 cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <AppLink
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="border border-neutral-300 dark:border-neutral-700 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200"
                >
                  Sign In
                </AppLink>
                <AppLink
                  to="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="border border-neutral-300 dark:border-neutral-700 px-3.5 py-2 text-xs font-medium text-neutral-800 dark:text-neutral-200"
                >
                  Sign Up
                </AppLink>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
