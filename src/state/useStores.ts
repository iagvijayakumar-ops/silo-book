import { create } from 'zustand';
import type { AutocorrectMode } from '../editor/autocorrect/AutocorrectPlugin';
import type { FocusScope } from '../editor/core/segmenter';
import type { PrivacyStyle } from '../editor/privacy/PrivacyPlugin';
import type { InputScriptMode } from '../editor/transliteration/TransliterationExtension';
import type { DocumentPageSetup } from '../storage/db';
import type { StoragePersistenceInfo } from '../storage/persistence';

export interface DocumentHeading {
  id: string;
  level: 1 | 2 | 3;
  text: string;
  pos: number;
}

export interface DocumentCounts {
  words: number;
  characters: number;
  charsNoSpaces: number;
  readingMinutes: number;
}

export interface KannadaLiveState {
  activeToken: string | null;
  from: number;
  to: number;
  candidates: string[];
  caretRect: { left: number; top: number; bottom: number } | null;
}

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
  kannadaLive: KannadaLiveState;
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
  setKannadaLive: (live: KannadaLiveState) => void;
}

export const usePrivacyStore = create<PrivacyState>((set) => ({
  enabled: false,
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
  kannadaLive: {
    activeToken: null,
    from: 0,
    to: 0,
    candidates: [],
    caretRect: null,
  },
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
  setKannadaLive: (kannadaLive) => set({ kannadaLive }),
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

interface WorkspaceState {
  activeDocId: string | null;
  activeFolderFilter: 'all' | 'starred' | 'trash';
  sidebarTab: 'docs' | 'outline';
  saveState: 'saved' | 'saving' | 'error';
  saveError: string | null;
  sidebarOpen: boolean;
  zenMode: boolean;
  darkMode: boolean;
  findOpen: boolean;
  findReplaceMode: boolean;
  showRuler: boolean;
  zoom: number;
  pageSetup: DocumentPageSetup;
  counts: DocumentCounts;
  outlineHeadings: DocumentHeading[];
  storageInfo: StoragePersistenceInfo | null;
  unlockedTextIndex: Record<string, string>;
  welcomeTipsDismissed: boolean;
  safariBannerDismissed: boolean;
  setActiveDocId: (id: string | null) => void;
  setActiveFolderFilter: (filter: 'all' | 'starred' | 'trash') => void;
  setSidebarTab: (tab: 'docs' | 'outline') => void;
  setSaveState: (state: 'saved' | 'saving' | 'error', error?: string | null) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  setZenMode: (zen: boolean) => void;
  setDarkMode: (dark: boolean) => void;
  toggleDarkMode: () => void;
  setFindOpen: (open: boolean, replaceMode?: boolean) => void;
  setShowRuler: (show: boolean) => void;
  setZoom: (zoom: number) => void;
  setPageSetup: (setup: DocumentPageSetup) => void;
  setCounts: (counts: DocumentCounts) => void;
  setOutlineHeadings: (headings: DocumentHeading[]) => void;
  setStorageInfo: (info: StoragePersistenceInfo) => void;
  updateSearchIndexEntry: (docId: string, text: string) => void;
  clearSearchIndex: () => void;
  dismissWelcomeTips: () => void;
  dismissSafariBanner: () => void;
}

const getInitialDark = (): boolean => {
  if (typeof window === 'undefined') return false;
  const saved = localStorage.getItem('silobook-theme');
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
};

const getFlag = (key: string): boolean => {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(key) === '1';
};

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  activeDocId: null,
  activeFolderFilter: 'all',
  sidebarTab: 'docs',
  saveState: 'saved',
  saveError: null,
  sidebarOpen: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  zenMode: false,
  darkMode: getInitialDark(),
  findOpen: false,
  findReplaceMode: false,
  showRuler: true,
  zoom: 100,
  pageSetup: { background: 'white', margins: 'normal' },
  counts: { words: 0, characters: 0, charsNoSpaces: 0, readingMinutes: 1 },
  outlineHeadings: [],
  storageInfo: null,
  unlockedTextIndex: {},
  welcomeTipsDismissed: getFlag('silobook-welcome-dismissed'),
  safariBannerDismissed: getFlag('silobook-safari-dismissed'),
  setActiveDocId: (activeDocId) => set({ activeDocId }),
  setActiveFolderFilter: (activeFolderFilter) => set({ activeFolderFilter }),
  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  setSaveState: (saveState, saveError = null) => set({ saveState, saveError }),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setZenMode: (zenMode) => set({ zenMode }),
  setDarkMode: (darkMode) => {
    localStorage.setItem('silobook-theme', darkMode ? 'dark' : 'light');
    set({ darkMode });
  },
  toggleDarkMode: () =>
    set((s) => {
      const next = !s.darkMode;
      localStorage.setItem('silobook-theme', next ? 'dark' : 'light');
      return { darkMode: next };
    }),
  setFindOpen: (findOpen, replaceMode) =>
    set((s) => ({
      findOpen,
      findReplaceMode: replaceMode !== undefined ? replaceMode : findOpen ? s.findReplaceMode : false,
    })),
  setShowRuler: (showRuler) => set({ showRuler }),
  setZoom: (zoom) => set({ zoom }),
  setPageSetup: (pageSetup) => set({ pageSetup }),
  setCounts: (counts) => set({ counts }),
  setOutlineHeadings: (outlineHeadings) => set({ outlineHeadings }),
  setStorageInfo: (storageInfo) => set({ storageInfo }),
  updateSearchIndexEntry: (docId, text) =>
    set((s) => ({
      unlockedTextIndex: { ...s.unlockedTextIndex, [docId]: text },
    })),
  clearSearchIndex: () => set({ unlockedTextIndex: {} }),
  dismissWelcomeTips: () => {
    localStorage.setItem('silobook-welcome-dismissed', '1');
    set({ welcomeTipsDismissed: true });
  },
  dismissSafariBanner: () => {
    localStorage.setItem('silobook-safari-dismissed', '1');
    set({ safariBannerDismissed: true });
  },
}));
