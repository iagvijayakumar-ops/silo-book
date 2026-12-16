import { create } from 'zustand';
import type { AutocorrectMode } from '../editor/autocorrect/AutocorrectPlugin';
import type { FocusScope } from '../editor/core/segmenter';
import type { PrivacyStyle } from '../editor/privacy/PrivacyPlugin';
import type { InputScriptMode } from '../editor/transliteration/TransliterationExtension';
import type { AuthAccountSummary } from '../services/authService';
import type { SyncStatusSnapshot } from '../services/syncService';
import type { StoragePersistenceInfo } from '../storage/persistence';

interface PrivacyState {
  enabled: boolean;
  style: PrivacyStyle;
  revealScope: FocusScope;
  peekSentence: boolean;
  blurPx: number;
  blockExternalCopy: boolean;
  suppressScreenReader: boolean;
  fontsReady: boolean;
  fontShuffleMs: number | null;
  autocorrectMode: AutocorrectMode;
  inputScript: InputScriptMode;
  dictVersion: number;
  personalWords: string[];
  setEnabled: (enabled: boolean) => void;
  toggleEnabled: () => void;
  setStyle: (style: PrivacyStyle) => void;
  setRevealScope: (scope: FocusScope) => void;
  setPeekSentence: (peek: boolean) => void;
  setBlurPx: (px: number) => void;
  setBlockExternalCopy: (block: boolean) => void;
  setSuppressScreenReader: (suppress: boolean) => void;
  setFontsReady: (ready: boolean, ms?: number) => void;
  setAutocorrectMode: (mode: AutocorrectMode) => void;
  setInputScript: (script: InputScriptMode) => void;
  bumpDictVersion: () => void;
  setPersonalWords: (words: string[]) => void;
}

export const usePrivacyStore = create<PrivacyState>((set) => ({
  enabled: true,
  style: 'scramble',
  revealScope: '1-word',
  peekSentence: false,
  blurPx: 7,
  blockExternalCopy: true,
  suppressScreenReader: false,
  fontsReady: false,
  fontShuffleMs: null,
  autocorrectMode: 'auto',
  inputScript: 'en',
  dictVersion: 0,
  personalWords: [],
  setEnabled: (enabled) => set({ enabled }),
  toggleEnabled: () => set((s) => ({ enabled: !s.enabled })),
  setStyle: (style) => set({ style }),
  setRevealScope: (revealScope) => set({ revealScope }),
  setPeekSentence: (peekSentence) => set({ peekSentence }),
  setBlurPx: (blurPx) => set({ blurPx }),
  setBlockExternalCopy: (blockExternalCopy) => set({ blockExternalCopy }),
  setSuppressScreenReader: (suppressScreenReader) => set({ suppressScreenReader }),
  setFontsReady: (fontsReady, fontShuffleMs) =>
    set({ fontsReady, fontShuffleMs: fontShuffleMs ?? null }),
  setAutocorrectMode: (autocorrectMode) => set({ autocorrectMode }),
  setInputScript: (inputScript) => set({ inputScript }),
  bumpDictVersion: () => set((s) => ({ dictVersion: s.dictVersion + 1 })),
  setPersonalWords: (personalWords) =>
    set((s) => ({ personalWords, dictVersion: s.dictVersion + 1 })),
}));

interface VaultState {
  vaultEnabled: boolean;
  unlocked: boolean;
  autoLockMinutes: number;
  lastActivityAt: number;
  setVaultEnabled: (enabled: boolean) => void;
  setUnlocked: (unlocked: boolean) => void;
  setAutoLockMinutes: (minutes: number) => void;
  touchActivity: () => void;
}

export const useVaultStore = create<VaultState>((set) => ({
  vaultEnabled: false,
  unlocked: true,
  autoLockMinutes: 5,
  lastActivityAt: Date.now(),
  setVaultEnabled: (vaultEnabled) => set({ vaultEnabled }),
  setUnlocked: (unlocked) => set({ unlocked }),
  setAutoLockMinutes: (autoLockMinutes) => set({ autoLockMinutes }),
  touchActivity: () => set({ lastActivityAt: Date.now() }),
}));

interface AuthAndSyncState {
  account: AuthAccountSummary | null;
  authMode: 'guest' | 'authenticated';
  autoSyncEnabled: boolean;
  syncStatus: SyncStatusSnapshot;
  cloudKeyMissingOnServer: boolean;
  setAccount: (account: AuthAccountSummary | null) => void;
  setAutoSyncEnabled: (enabled: boolean) => void;
  setSyncStatus: (snapshot: SyncStatusSnapshot) => void;
  setCloudKeyMissingOnServer: (missing: boolean) => void;
}

export const useAuthSyncStore = create<AuthAndSyncState>((set) => ({
  account: null,
  authMode: 'guest',
  autoSyncEnabled: true,
  syncStatus: {
    status: 'local-only',
    pendingCount: 0,
    conflictCount: 0,
    lastSyncedAt: null,
    lastError: null,
  },
  cloudKeyMissingOnServer: false,
  setAccount: (account) =>
    set({
      account,
      authMode: account ? 'authenticated' : 'guest',
    }),
  setAutoSyncEnabled: (autoSyncEnabled) => set({ autoSyncEnabled }),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
  setCloudKeyMissingOnServer: (cloudKeyMissingOnServer) => set({ cloudKeyMissingOnServer }),
}));

interface WorkspaceState {
  activeDocId: string | null;
  activeFolderFilter: string | 'all' | 'trash';
  saveState: 'saved' | 'saving' | 'error';
  saveError: string | null;
  sidebarOpen: boolean;
  zenMode: boolean;
  darkMode: boolean;
  findOpen: boolean;
  storageInfo: StoragePersistenceInfo | null;
  unlockedTextIndex: Record<string, string>;
  setActiveDocId: (id: string | null) => void;
  setActiveFolderFilter: (filter: string | 'all' | 'trash') => void;
  setSaveState: (state: 'saved' | 'saving' | 'error', error?: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setZenMode: (zen: boolean) => void;
  setDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;
  setFindOpen: (open: boolean) => void;
  setStorageInfo: (info: StoragePersistenceInfo) => void;
  updateSearchIndexEntry: (docId: string, text: string) => void;
  clearSearchIndex: () => void;
}

const getInitialDark = (): boolean => {
  if (typeof window === 'undefined') return false;
  const saved = localStorage.getItem('veildoc-theme');
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
};

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  activeDocId: null,
  activeFolderFilter: 'all',
  saveState: 'saved',
  saveError: null,
  sidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  zenMode: false,
  darkMode: getInitialDark(),
  findOpen: false,
  storageInfo: null,
  unlockedTextIndex: {},
  setActiveDocId: (activeDocId) => set({ activeDocId }),
  setActiveFolderFilter: (activeFolderFilter) => set({ activeFolderFilter }),
  setSaveState: (saveState, saveError = null) => set({ saveState, saveError }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setZenMode: (zenMode) => set({ zenMode }),
  setDarkMode: (darkMode) => {
    localStorage.setItem('veildoc-theme', darkMode ? 'dark' : 'light');
    set({ darkMode });
  },
  toggleDarkMode: () =>
    set((s) => {
      const next = !s.darkMode;
      localStorage.setItem('veildoc-theme', next ? 'dark' : 'light');
      return { darkMode: next };
    }),
  setFindOpen: (findOpen) => set({ findOpen }),
  setStorageInfo: (storageInfo) => set({ storageInfo }),
  updateSearchIndexEntry: (docId, text) =>
    set((s) => ({
      unlockedTextIndex: { ...s.unlockedTextIndex, [docId]: text },
    })),
  clearSearchIndex: () => set({ unlockedTextIndex: {} }),
}));
