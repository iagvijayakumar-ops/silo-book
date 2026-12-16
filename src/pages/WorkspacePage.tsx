import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { AuthModal, type AuthModalView } from '../components/AuthModal';
import { ConflictModal } from '../components/ConflictModal';
import { DocumentSidebar } from '../components/DocumentSidebar';
import { EditorCanvas } from '../components/EditorCanvas';
import { ExportModal } from '../components/ExportModal';
import { HeaderBar } from '../components/HeaderBar';
import { SecurityModelModal } from '../components/SecurityModelModal';
import { SettingsModal } from '../components/SettingsModal';
import { Toolbar } from '../components/Toolbar';
import { VaultModal } from '../components/VaultModal';
import { autocorrectEngine } from '../editor/autocorrect/engine';
import { countWordsAndGraphemes } from '../editor/core/segmenter';
import { DEFAULT_WELCOME_DOC, type DocTemplate } from '../editor/core/templates';
import { consumeHeroDraftForEditor } from '../router/navigation';
import { authService, toAccountSummary } from '../services/authService';
import { syncService, type GuestMigrationSummary } from '../services/syncService';
import { autosaveController } from '../storage/autosave';
import {
  db,
  getSyncState,
  getVaultMeta,
  restoreDocumentCrashSafe,
  saveDocumentCrashSafe,
  saveFolderCrashSafe,
  saveVaultMeta,
  softDeleteDocumentCrashSafe,
  softDeleteFolderCrashSafe,
  updateSyncState,
  type ConflictRecord,
  type FolderRecord,
  type StoredDocumentRecord,
} from '../storage/db';
import { loadPersonalDictionary } from '../storage/personalDictionary';
import { extractPlainTextFromJSON, requestAndInspectStorage } from '../storage/persistence';
import {
  useAuthSyncStore,
  usePrivacyStore,
  useVaultStore,
  useWorkspaceStore,
} from '../state/useStores';
import {
  initializeShuffledPrivacyFonts,
  workerDecryptDoc,
  workerEncryptDoc,
  workerHasCryptoKey,
  workerLockVault,
} from '../workers/workerClient';

interface WorkspacePageProps {
  pwaNeedRefresh: boolean;
  onDismissPwaRefresh: () => void;
  onTriggerPwaRefresh: () => void;
  recoverySignal: number;
}

function textToTipTapContent(rawText: string): JSONContent {
  const lines = rawText.split(/\r?\n/);
  const paragraphs = lines.map((line) =>
    line.trim().length > 0
      ? { type: 'paragraph', content: [{ type: 'text', text: line }] }
      : { type: 'paragraph' },
  );
  return {
    type: 'doc',
    content: paragraphs.length > 0 ? paragraphs : [{ type: 'paragraph' }],
  };
}

export const WorkspacePage: React.FC<WorkspacePageProps> = ({
  pwaNeedRefresh,
  onDismissPwaRefresh,
  onTriggerPwaRefresh,
  recoverySignal,
}) => {
  const { toggleEnabled, setFontsReady, bumpDictVersion, setPersonalWords } = usePrivacyStore();
  const {
    vaultEnabled,
    unlocked,
    autoLockMinutes,
    lastActivityAt,
    setVaultEnabled,
    setUnlocked,
    touchActivity,
  } = useVaultStore();
  const {
    account,
    autoSyncEnabled,
    setAccount,
    setSyncStatus,
    setCloudKeyMissingOnServer,
  } = useAuthSyncStore();
  const {
    activeDocId,
    saveState,
    saveError,
    setActiveDocId,
    setSaveState,
    setFindOpen,
    setStorageInfo,
    updateSearchIndexEntry,
    clearSearchIndex,
  } = useWorkspaceStore();

  const documents = useLiveQuery(() => db.documents.toArray(), [], [] as StoredDocumentRecord[]);
  const folders = useLiveQuery(() => db.folders.toArray(), [], [] as FolderRecord[]);
  const unresolvedConflicts = useLiveQuery(
    () => db.conflicts.filter((c) => !c.resolved).toArray(),
    [],
    [] as ConflictRecord[],
  );

  const [booting, setBooting] = useState(true);
  const [activeDocContent, setActiveDocContent] = useState<JSONContent | null>(null);
  const [activeDocTitle, setActiveDocTitle] = useState('');
  const [activeDocCreatedAt, setActiveDocCreatedAt] = useState(Date.now());
  const [activeDocFolderId, setActiveDocFolderId] = useState<string | null>(null);

  const [vaultModalOpen, setVaultModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalView, setAuthModalView] = useState<AuthModalView>('signin');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [guestMigrationSummary, setGuestMigrationSummary] =
    useState<GuestMigrationSummary | null>(null);

  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);

  const editorRef = useRef<Editor | null>(null);
  const handledUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (recoverySignal > 0) {
      setAuthModalView('recovery-reset');
      setAuthModalOpen(true);
    }
  }, [recoverySignal]);

  // Subscribe to SyncService status updates
  useEffect(() => {
    const unsub = syncService.subscribe((snapshot) => {
      setSyncStatus(snapshot);
    });
    return unsub;
  }, [setSyncStatus]);

  // Wire autosave status + background sync trigger
  useEffect(() => {
    autosaveController.setListener((status, errMsg) => {
      setSaveState(status, errMsg ?? null);
    });
    autosaveController.setOnSavedHook((_docId, queued) => {
      const authState = useAuthSyncStore.getState();
      if (queued && authState.autoSyncEnabled && authState.account?.userId) {
        void syncService.syncNow(authState.account.userId);
      } else {
        void syncService.getStatus(authState.account?.userId ?? null);
      }
    });
    return () => {
      autosaveController.setListener(null);
      autosaveController.setOnSavedHook(null);
    };
  }, [setSaveState]);

  const loadDocumentIntoEditor = useCallback(
    async (record: StoredDocumentRecord) => {
      await autosaveController.flush();

      let content: JSONContent | null = null;
      if (record.encrypted && record.iv && record.ciphertext) {
        try {
          content = await workerDecryptDoc(
            record.id,
            record.schemaVersion || 1,
            record.iv,
            record.ciphertext,
          );
        } catch {
          if (record.prevIv && record.prevCiphertext) {
            content = await workerDecryptDoc(
              record.id,
              record.schemaVersion || 1,
              record.prevIv,
              record.prevCiphertext,
            );
          }
        }
      } else {
        content = record.plainContent ?? record.prevPlainContent ?? {
          type: 'doc',
          content: [{ type: 'paragraph' }],
        };
      }

      if (content) {
        setActiveDocId(record.id);
        setActiveDocTitle(record.title);
        setActiveDocCreatedAt(record.createdAt);
        setActiveDocFolderId(record.folderId ?? null);
        setActiveDocContent(content);
        updateSearchIndexEntry(record.id, extractPlainTextFromJSON(content));
      }
    },
    [setActiveDocId, updateSearchIndexEntry],
  );

  const refreshUnlockedDocuments = useCallback(async () => {
    const docs = (await db.documents.toArray()).filter((d) => !d.deletedAt);
    const vaultState = useVaultStore.getState();
    const personal = await loadPersonalDictionary(vaultState.vaultEnabled, vaultState.unlocked);
    setPersonalWords(personal);

    if (docs.length === 0) {
      setActiveDocContent(null);
      setActiveDocId(null);
      return;
    }

    for (const d of docs) {
      if (!d.encrypted && d.plainContent) {
        updateSearchIndexEntry(d.id, extractPlainTextFromJSON(d.plainContent));
      } else if (d.encrypted && d.iv && d.ciphertext) {
        try {
          const dec = await workerDecryptDoc(d.id, d.schemaVersion || 1, d.iv, d.ciphertext);
          updateSearchIndexEntry(d.id, extractPlainTextFromJSON(dec));
        } catch {
          // Skip locked records
        }
      }
    }

    const sorted = [...docs].sort((a, b) => b.updatedAt - a.updatedAt);
    const target = sorted.find((d) => d.id === activeDocId) ?? sorted[0];
    if (target) {
      await loadDocumentIntoEditor(target);
    }
  }, [activeDocId, loadDocumentIntoEditor, setActiveDocId, setPersonalWords, updateSearchIndexEntry]);

  const checkGuestMigrationPrompt = useCallback(async (userId: string) => {
    const syncState = await getSyncState();
    if (syncState.migratedGuestUserIds.includes(userId)) {
      return;
    }
    const summary = await syncService.inspectGuestDataForMigration();
    if (summary.guestDocCount > 0 || summary.guestFolderCount > 0) {
      setGuestMigrationSummary(summary);
      setAuthModalView('guest-migration');
      setAuthModalOpen(true);
    }
  }, []);

  const handleSessionEstablished = useCallback(
    async (userId: string) => {
      if (handledUserIdRef.current === userId) {
        return;
      }
      handledUserIdRef.current = userId;

      if (syncService.hasBackend()) {
        await syncService.registerCurrentDevice(userId).catch(() => null);
      }

      const remoteKey = await syncService.fetchCloudEncryptionKey(userId).catch(() => null);
      const hasActiveKey = await workerHasCryptoKey().catch(() => false);

      if (remoteKey) {
        setCloudKeyMissingOnServer(false);
        setVaultEnabled(true);
        await saveVaultMeta({
          id: 'primary',
          enabled: true,
          header: remoteKey.wrapped_master_key,
          updatedAt: Date.now(),
        });

        if (!hasActiveKey) {
          setUnlocked(false);
          setVaultModalOpen(true);
          await syncService.getStatus(userId);
          return;
        }
        setUnlocked(true);
      } else if (syncService.hasBackend()) {
        const localMeta = await getVaultMeta();
        if (localMeta?.enabled && localMeta.header && hasActiveKey) {
          setCloudKeyMissingOnServer(true);
          setVaultModalOpen(true);
          await syncService.getStatus(userId);
          return;
        }
        setCloudKeyMissingOnServer(true);
        setVaultModalOpen(true);
        await syncService.getStatus(userId);
        return;
      }

      await refreshUnlockedDocuments();
      if (useAuthSyncStore.getState().autoSyncEnabled) {
        await syncService.syncNow(userId);
        await refreshUnlockedDocuments();
      }
      await checkGuestMigrationPrompt(userId);
    },
    [
      checkGuestMigrationPrompt,
      refreshUnlockedDocuments,
      setCloudKeyMissingOnServer,
      setUnlocked,
      setVaultEnabled,
    ],
  );

  // Initial Workspace Boot: Fonts, Autocorrect, Storage, Vault, Supabase Session
  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      try {
        void autocorrectEngine.initialize().then(() => {
          if (mounted) bumpDictVersion();
        });

        const [shuffleMs, storage, vaultMeta, existingDocs, sessionResult] = await Promise.all([
          initializeShuffledPrivacyFonts().catch(() => null),
          requestAndInspectStorage(),
          getVaultMeta(),
          db.documents.toArray(),
          authService.restoreSession(),
        ]);

        if (!mounted) return;

        if (shuffleMs !== null) {
          setFontsReady(true, shuffleMs);
        }
        setStorageInfo(storage);

        const activeDocs = existingDocs.filter((d) => !d.deletedAt);
        const sessionUser = sessionResult.data?.user ?? null;
        const accountSummary = toAccountSummary(sessionUser);
        setAccount(accountSummary);

        const heroDraft = consumeHeroDraftForEditor();

        if (vaultMeta?.enabled) {
          const hasKey = await workerHasCryptoKey().catch(() => false);
          setVaultEnabled(true);
          setUnlocked(hasKey);
          if (!hasKey) {
            setVaultModalOpen(true);
          } else {
            await refreshUnlockedDocuments();
          }
        } else {
          setVaultEnabled(false);
          setUnlocked(true);
          const personal = await loadPersonalDictionary(false, true);
          if (mounted) setPersonalWords(personal);

          if (heroDraft && heroDraft.trim().length > 0) {
            const content = textToTipTapContent(heroDraft);
            const { words } = countWordsAndGraphemes(heroDraft);
            const now = Date.now();
            const draftRecord: StoredDocumentRecord = {
              id: crypto.randomUUID(),
              title: 'Live Demo Draft',
              createdAt: now,
              updatedAt: now,
              wordCount: words,
              encrypted: false,
              schemaVersion: 1,
              plainContent: content,
              folderId: null,
              deletedAt: null,
              syncStatus: 'local-only',
            };
            await saveDocumentCrashSafe(draftRecord, { queueForSync: false });
            await loadDocumentIntoEditor(draftRecord);
          } else if (activeDocs.length === 0) {
            const text = extractPlainTextFromJSON(DEFAULT_WELCOME_DOC.content);
            const { words } = countWordsAndGraphemes(text);
            const welcomeRecord: StoredDocumentRecord = {
              id: crypto.randomUUID(),
              title: DEFAULT_WELCOME_DOC.title,
              createdAt: Date.now(),
              updatedAt: Date.now(),
              wordCount: words,
              encrypted: false,
              schemaVersion: 1,
              plainContent: DEFAULT_WELCOME_DOC.content,
              folderId: null,
              deletedAt: null,
              syncStatus: 'local-only',
            };
            await saveDocumentCrashSafe(welcomeRecord, { queueForSync: false });
            await loadDocumentIntoEditor(welcomeRecord);
          } else {
            const sorted = [...activeDocs].sort((a, b) => b.updatedAt - a.updatedAt);
            await loadDocumentIntoEditor(sorted[0]);
            for (const d of activeDocs) {
              if (d.plainContent) {
                updateSearchIndexEntry(d.id, extractPlainTextFromJSON(d.plainContent));
              }
            }
          }
        }

        if (accountSummary) {
          await handleSessionEstablished(accountSummary.userId);
        } else {
          await syncService.getStatus(null);
        }
      } finally {
        if (mounted) setBooting(false);
      }
    };

    void boot();
    return () => {
      mounted = false;
      void autosaveController.flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to workspace auth events (e.g. inline AuthModal sign-in or sign-out)
  useEffect(() => {
    if (account?.userId) {
      setAuthModalOpen((prevOpen) => (authModalView === 'recovery-reset' ? prevOpen : false));
      void handleSessionEstablished(account.userId);
    } else {
      handledUserIdRef.current = null;
      setCloudKeyMissingOnServer(false);
      void syncService.getStatus(null);
    }
  }, [account?.userId, authModalView, handleSessionEstablished, setCloudKeyMissingOnServer]);

  // Network & Visibility sync triggers
  useEffect(() => {
    const triggerSyncIfEligible = () => {
      const { account: curAccount, autoSyncEnabled: enabled } = useAuthSyncStore.getState();
      if (curAccount?.userId && enabled) {
        void syncService.syncNow(curAccount.userId).then(() => refreshUnlockedDocuments());
      } else {
        void syncService.getStatus(curAccount?.userId ?? null);
      }
    };

    const handleOffline = () => {
      const curAccount = useAuthSyncStore.getState().account;
      void syncService.getStatus(curAccount?.userId ?? null);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSyncIfEligible();
      }
    };

    window.addEventListener('online', triggerSyncIfEligible);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', triggerSyncIfEligible);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshUnlockedDocuments]);

  const handleLockVaultNow = useCallback(async () => {
    await autosaveController.flush();
    autosaveController.cancel();
    await workerLockVault();
    autocorrectEngine.setPersonalDictionary([]);
    setPersonalWords([]);
    setUnlocked(false);
    setActiveDocContent(null);
    clearSearchIndex();
    setVaultModalOpen(true);
    await syncService.getStatus(useAuthSyncStore.getState().account?.userId ?? null);
  }, [clearSearchIndex, setPersonalWords, setUnlocked]);

  // Inactivity Auto-Lock Timer when Vault is enabled & unlocked
  useEffect(() => {
    if (!vaultEnabled || !unlocked || autoLockMinutes <= 0) return;
    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityAt >= autoLockMinutes * 60_000) {
        void handleLockVaultNow();
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [vaultEnabled, unlocked, autoLockMinutes, lastActivityAt, handleLockVaultNow]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      touchActivity();
      const isMod = e.ctrlKey || e.metaKey;

      if (
        (e.altKey && !isMod && e.key.toLowerCase() === 'p') ||
        (isMod && e.shiftKey && e.key.toLowerCase() === 'h')
      ) {
        e.preventDefault();
        toggleEnabled();
        return;
      }

      if (isMod && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
        return;
      }

      if (isMod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void autosaveController.flush();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setFindOpen, toggleEnabled, touchActivity]);

  const handleReshuffleFonts = async () => {
    const ms = await initializeShuffledPrivacyFonts();
    setFontsReady(true, ms);
  };

  const handleSelectDoc = async (id: string) => {
    if (id === activeDocId) return;
    const rec = await db.documents.get(id);
    if (rec && !rec.deletedAt) {
      await loadDocumentIntoEditor(rec);
    }
  };

  const handleCreateDoc = async (template: DocTemplate, folderId: string | null = null) => {
    if (vaultEnabled && !unlocked) return;
    await autosaveController.flush();

    const id = crypto.randomUUID();
    const now = Date.now();
    const text = extractPlainTextFromJSON(template.content);
    const { words } = countWordsAndGraphemes(text);
    const ownerUserId = account?.userId ?? null;
    const queueForSync = Boolean(ownerUserId && syncService.hasBackend());

    let record: StoredDocumentRecord;
    if (vaultEnabled) {
      const { iv, ciphertext } = await workerEncryptDoc(id, 1, template.content);
      record = {
        id,
        title: template.title,
        createdAt: now,
        updatedAt: now,
        wordCount: words,
        encrypted: true,
        schemaVersion: 1,
        iv,
        ciphertext,
        folderId,
        deletedAt: null,
        ownerUserId,
        syncStatus: queueForSync ? 'pending' : 'local-only',
      };
    } else {
      record = {
        id,
        title: template.title,
        createdAt: now,
        updatedAt: now,
        wordCount: words,
        encrypted: false,
        schemaVersion: 1,
        plainContent: template.content,
        folderId,
        deletedAt: null,
        ownerUserId,
        syncStatus: queueForSync ? 'pending' : 'local-only',
      };
    }

    await saveDocumentCrashSafe(record, { queueForSync });
    await loadDocumentIntoEditor(record);
    if (queueForSync && autoSyncEnabled && ownerUserId) {
      void syncService.syncNow(ownerUserId);
    }
  };

  const handleTitleChange = (title: string) => {
    setActiveDocTitle(title);
    if (!activeDocId) return;
    const content = editorRef.current?.getJSON() ?? activeDocContent;
    if (!content) return;
    const text = extractPlainTextFromJSON(content);
    const { words } = countWordsAndGraphemes(text);
    const ownerUserId = account?.userId ?? null;
    autosaveController.schedule({
      docId: activeDocId,
      title,
      createdAt: activeDocCreatedAt,
      wordCount: words,
      content,
      encrypted: vaultEnabled,
      folderId: activeDocFolderId,
      ownerUserId,
      queueForSync: Boolean(ownerUserId && syncService.hasBackend()),
    });
  };

  const handleContentChanged = useCallback(
    (content: JSONContent, wordCount: number) => {
      setActiveDocContent(content);
      if (!activeDocId) return;
      updateSearchIndexEntry(activeDocId, extractPlainTextFromJSON(content));
      const ownerUserId = useAuthSyncStore.getState().account?.userId ?? null;
      autosaveController.schedule({
        docId: activeDocId,
        title: activeDocTitle,
        createdAt: activeDocCreatedAt,
        wordCount,
        content,
        encrypted: vaultEnabled,
        folderId: activeDocFolderId,
        ownerUserId,
        queueForSync: Boolean(ownerUserId && syncService.hasBackend()),
      });
    },
    [activeDocId, activeDocTitle, activeDocCreatedAt, activeDocFolderId, vaultEnabled, updateSearchIndexEntry],
  );

  const handleRenameDoc = async (id: string, newTitle: string) => {
    const existing = await db.documents.get(id);
    if (!existing) return;
    const ownerUserId = existing.ownerUserId ?? account?.userId ?? null;
    const queueForSync = Boolean(ownerUserId && syncService.hasBackend());
    await saveDocumentCrashSafe(
      {
        ...existing,
        title: newTitle,
        updatedAt: Date.now(),
        ownerUserId,
      },
      { queueForSync },
    );
    if (id === activeDocId) {
      setActiveDocTitle(newTitle);
    }
    if (queueForSync && autoSyncEnabled && ownerUserId) {
      void syncService.syncNow(ownerUserId);
    }
  };

  const handleDuplicateDoc = async (id: string) => {
    if (vaultEnabled && !unlocked) return;
    const src = await db.documents.get(id);
    if (!src) return;
    let content: JSONContent | undefined = src.plainContent;
    if (src.encrypted && src.iv && src.ciphertext) {
      content = await workerDecryptDoc(src.id, src.schemaVersion || 1, src.iv, src.ciphertext);
    }
    if (!content) return;

    const copyId = crypto.randomUUID();
    const now = Date.now();
    const copyTitle = `${src.title || 'Untitled'} (Copy)`;
    const ownerUserId = account?.userId ?? src.ownerUserId ?? null;
    const queueForSync = Boolean(ownerUserId && syncService.hasBackend());

    if (vaultEnabled) {
      const { iv, ciphertext } = await workerEncryptDoc(copyId, 1, content);
      await saveDocumentCrashSafe(
        {
          id: copyId,
          title: copyTitle,
          createdAt: now,
          updatedAt: now,
          wordCount: src.wordCount,
          encrypted: true,
          schemaVersion: 1,
          iv,
          ciphertext,
          folderId: src.folderId ?? null,
          deletedAt: null,
          ownerUserId,
        },
        { queueForSync },
      );
    } else {
      await saveDocumentCrashSafe(
        {
          id: copyId,
          title: copyTitle,
          createdAt: now,
          updatedAt: now,
          wordCount: src.wordCount,
          encrypted: false,
          schemaVersion: 1,
          plainContent: content,
          folderId: src.folderId ?? null,
          deletedAt: null,
          ownerUserId,
        },
        { queueForSync },
      );
    }
    if (queueForSync && autoSyncEnabled && ownerUserId) {
      void syncService.syncNow(ownerUserId);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    const queueForSync = Boolean(account?.userId && syncService.hasBackend());
    await softDeleteDocumentCrashSafe(id, { queueForSync });
    const remaining = (await db.documents.toArray()).filter((d) => !d.deletedAt);
    if (remaining.length === 0) {
      await handleCreateDoc({
        id: 'blank',
        label: 'Blank Document',
        title: 'Untitled Document',
        content: { type: 'doc', content: [{ type: 'paragraph' }] },
      });
    } else if (id === activeDocId) {
      const sorted = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt);
      await loadDocumentIntoEditor(sorted[0]);
    }
    if (queueForSync && autoSyncEnabled && account?.userId) {
      void syncService.syncNow(account.userId);
    }
  };

  const handleRestoreDoc = async (id: string) => {
    const queueForSync = Boolean(account?.userId && syncService.hasBackend());
    await restoreDocumentCrashSafe(id, { queueForSync });
    if (queueForSync && autoSyncEnabled && account?.userId) {
      void syncService.syncNow(account.userId);
    }
  };

  const handlePermanentDeleteDoc = async (id: string) => {
    await db.transaction('rw', db.documents, db.syncQueue, async () => {
      await db.documents.delete(id);
      await db.syncQueue.delete(`document:${id}`);
    });
  };

  const handleMoveDocToFolder = async (docId: string, folderId: string | null) => {
    const doc = await db.documents.get(docId);
    if (!doc) return;
    const ownerUserId = doc.ownerUserId ?? account?.userId ?? null;
    const queueForSync = Boolean(ownerUserId && syncService.hasBackend());
    await saveDocumentCrashSafe(
      {
        ...doc,
        folderId,
        updatedAt: Date.now(),
        ownerUserId,
      },
      { queueForSync },
    );
    if (docId === activeDocId) {
      setActiveDocFolderId(folderId);
    }
    if (queueForSync && autoSyncEnabled && ownerUserId) {
      void syncService.syncNow(ownerUserId);
    }
  };

  const handleCreateFolder = async (name: string) => {
    const ownerUserId = account?.userId ?? null;
    const queueForSync = Boolean(ownerUserId && syncService.hasBackend());
    const now = Date.now();
    await saveFolderCrashSafe(
      {
        id: crypto.randomUUID(),
        name,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        localVersion: 1,
        serverVersion: 0,
        syncStatus: queueForSync ? 'pending' : 'local-only',
        ownerUserId,
      },
      { queueForSync },
    );
    if (queueForSync && autoSyncEnabled && ownerUserId) {
      void syncService.syncNow(ownerUserId);
    }
  };

  const handleRenameFolder = async (id: string, name: string) => {
    const folder = await db.folders.get(id);
    if (!folder) return;
    const ownerUserId = folder.ownerUserId ?? account?.userId ?? null;
    const queueForSync = Boolean(ownerUserId && syncService.hasBackend());
    await saveFolderCrashSafe(
      {
        ...folder,
        name,
        updatedAt: Date.now(),
        ownerUserId,
      },
      { queueForSync },
    );
    if (queueForSync && autoSyncEnabled && ownerUserId) {
      void syncService.syncNow(ownerUserId);
    }
  };

  const handleDeleteFolder = async (id: string) => {
    const queueForSync = Boolean(account?.userId && syncService.hasBackend());
    await softDeleteFolderCrashSafe(id, { queueForSync });
    if (activeDocFolderId === id) {
      setActiveDocFolderId(null);
    }
    if (queueForSync && autoSyncEnabled && account?.userId) {
      void syncService.syncNow(account.userId);
    }
  };

  const handleVaultReady = async () => {
    await refreshUnlockedDocuments();
    const userId = useAuthSyncStore.getState().account?.userId;
    if (userId) {
      if (useAuthSyncStore.getState().autoSyncEnabled) {
        await syncService.syncNow(userId);
        await refreshUnlockedDocuments();
      }
      await checkGuestMigrationPrompt(userId);
    }
  };

  const handleManualSyncNow = async () => {
    const userId = account?.userId ?? null;
    if (!userId) {
      setAuthModalView('signin');
      setAuthModalOpen(true);
      return;
    }
    const status = await syncService.syncNow(userId);
    if (status.status === 'key-locked') {
      setVaultModalOpen(true);
    } else if (status.status === 'conflict') {
      setConflictModalOpen(true);
    } else {
      await refreshUnlockedDocuments();
    }
  };

  const handleSignOut = async () => {
    await autosaveController.flush();
    await authService.signOut();
    handledUserIdRef.current = null;
    setAccount(null);
    setCloudKeyMissingOnServer(false);
    await syncService.getStatus(null);
  };

  const handleMigrateGuestData = async () => {
    const userId = account?.userId;
    if (!userId) return;
    const hasKey = await workerHasCryptoKey();
    if (!hasKey) {
      setAuthModalOpen(false);
      setVaultModalOpen(true);
      return;
    }
    await syncService.migrateGuestDataToAccount(userId);
    setAuthModalOpen(false);
    await syncService.syncNow(userId);
    await refreshUnlockedDocuments();
  };

  const handleSkipGuestMigration = async () => {
    const userId = account?.userId;
    if (userId) {
      const state = await getSyncState();
      const merged = Array.from(new Set([...state.migratedGuestUserIds, userId]));
      await updateSyncState({ migratedGuestUserIds: merged, guestChoiceDismissed: true });
    }
    setAuthModalOpen(false);
  };

  const getCurrentContent = () => editorRef.current?.getJSON() ?? activeDocContent;

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* PWA Prompt-to-Update Banner */}
      {pwaNeedRefresh && (
        <div className="flex items-center justify-between gap-4 bg-indigo-600 px-4 py-1.5 text-xs text-white">
          <span>An updated offline version of silo-book is ready.</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onTriggerPwaRefresh}
              className="inline-flex items-center gap-1 rounded bg-white/15 px-2.5 py-0.5 font-semibold hover:bg-white/25 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Reload Now
            </button>
            <button
              type="button"
              onClick={onDismissPwaRefresh}
              className="text-white/80 hover:text-white cursor-pointer"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Save Error / QuotaExceeded Recovery Banner */}
      {saveState === 'error' && (
        <div className="flex items-center justify-between gap-4 bg-rose-600 px-4 py-2 text-xs text-white">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{saveError || 'Local save failed — export a .privdoc backup immediately.'}</span>
          </div>
          <button
            type="button"
            onClick={() => setExportModalOpen(true)}
            className="rounded bg-white px-3 py-1 font-semibold text-rose-700 hover:bg-rose-50 shrink-0 cursor-pointer"
          >
            Export Backup
          </button>
        </div>
      )}

      <HeaderBar
        docTitle={activeDocTitle}
        onTitleChange={handleTitleChange}
        onToggleShield={toggleEnabled}
        onOpenVault={() => setVaultModalOpen(true)}
        onOpenExport={() => setExportModalOpen(true)}
        onLockNow={() => void handleLockVaultNow()}
        onOpenAuth={() => {
          setAuthModalView('signin');
          setAuthModalOpen(true);
        }}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onOpenConflicts={() => setConflictModalOpen(true)}
        onSyncNow={() => void handleManualSyncNow()}
      />

      <Toolbar
        editor={editorInstance}
        onReshuffleFonts={() => void handleReshuffleFonts()}
        onOpenSecurityModel={() => setSecurityModalOpen(true)}
      />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <DocumentSidebar
          documents={documents}
          folders={folders}
          onSelectDoc={(id) => void handleSelectDoc(id)}
          onCreateDoc={(tpl, folderId) => void handleCreateDoc(tpl, folderId)}
          onRenameDoc={(id, title) => void handleRenameDoc(id, title)}
          onDuplicateDoc={(id) => void handleDuplicateDoc(id)}
          onDeleteDoc={(id) => void handleDeleteDoc(id)}
          onRestoreDoc={(id) => void handleRestoreDoc(id)}
          onPermanentDeleteDoc={(id) => void handlePermanentDeleteDoc(id)}
          onMoveDocToFolder={(docId, fId) => void handleMoveDocToFolder(docId, fId)}
          onCreateFolder={(name) => void handleCreateFolder(name)}
          onRenameFolder={(id, name) => void handleRenameFolder(id, name)}
          onDeleteFolder={(id) => void handleDeleteFolder(id)}
          onOpenSecurityModel={() => setSecurityModalOpen(true)}
          onOpenBackup={() => setExportModalOpen(true)}
        />

        {booting ? (
          <main className="flex-1 flex items-center justify-center bg-slate-100/75 dark:bg-slate-900/70">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Initializing silo-book workspace &amp; shuffled fonts...
            </div>
          </main>
        ) : vaultEnabled && !unlocked ? (
          <main className="flex-1 flex items-center justify-center bg-slate-100/75 dark:bg-slate-900/70 p-6">
            <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-8 text-center shadow-sm">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
                Encrypted Vault Locked
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                All document text has been cleared from memory and remains encrypted with AES-256-GCM.
                Unlock with your Encryption Passphrase or Recovery Key to resume editing.
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setVaultModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Unlock Encryption Key
                </button>
              </div>
            </div>
          </main>
        ) : activeDocId && activeDocContent ? (
          <EditorCanvas
            docId={activeDocId}
            initialContent={activeDocContent}
            onEditorReady={(ed) => {
              editorRef.current = ed;
              setEditorInstance(ed);
            }}
            onContentChanged={handleContentChanged}
            onToggleShield={toggleEnabled}
          />
        ) : (
          <main className="flex-1 flex items-center justify-center bg-slate-100/75 dark:bg-slate-900/70">
            <button
              type="button"
              onClick={() => void handleCreateDoc(DEFAULT_WELCOME_DOC, null)}
              className="rounded-lg bg-slate-900 dark:bg-slate-100 px-4 py-2 text-xs font-semibold text-white dark:text-slate-900 cursor-pointer"
            >
              Create First Note
            </button>
          </main>
        )}
      </div>

      <VaultModal
        open={vaultModalOpen}
        onClose={() => setVaultModalOpen(false)}
        onVaultReady={handleVaultReady}
      />

      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        docTitle={activeDocTitle}
        getCurrentContent={getCurrentContent}
        onBackupRestored={refreshUnlockedDocuments}
      />

      <SecurityModelModal
        open={securityModalOpen}
        onClose={() => setSecurityModalOpen(false)}
      />

      <AuthModal
        open={authModalOpen}
        initialView={authModalView}
        guestMigrationSummary={guestMigrationSummary}
        onClose={() => setAuthModalOpen(false)}
        onMigrateGuestData={handleMigrateGuestData}
        onSkipGuestMigration={handleSkipGuestMigration}
      />

      <SettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        onOpenAuth={() => {
          setSettingsModalOpen(false);
          setAuthModalView('signin');
          setAuthModalOpen(true);
        }}
        onOpenExport={() => setExportModalOpen(true)}
        onOpenSecurityModel={() => setSecurityModalOpen(true)}
        onOpenVault={() => setVaultModalOpen(true)}
        onSignOut={handleSignOut}
        onSyncNow={handleManualSyncNow}
      />

      <ConflictModal
        open={conflictModalOpen}
        conflicts={unresolvedConflicts}
        onClose={() => setConflictModalOpen(false)}
        onResolve={async (conflictId, strategy) => {
          await syncService.resolveConflict(account?.userId ?? null, conflictId, strategy);
          await refreshUnlockedDocuments();
        }}
      />
    </div>
  );
};
