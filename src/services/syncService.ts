import type { JSONContent } from '@tiptap/core';
import type { VaultHeader } from '../crypto/e2eeCore';
import {
  getOrCreateDeviceMeta,
  getSyncState,
  getVaultMeta,
  saveDocumentCrashSafe,
  saveVaultMeta,
  updateSyncState,
  type ConflictRecord,
  type FolderRecord,
  type StoredDocumentRecord,
  type VeilDocDatabase,
  db as defaultDb,
} from '../storage/db';
import { extractPlainTextFromJSON } from '../storage/persistence';
import { countWordsAndGraphemes } from '../editor/core/segmenter';
import {
  createSupabaseSyncBackend,
  type CloudDeviceRow,
  type CloudDocumentRow,
  type CloudEncryptionKeyRow,
  type CloudSyncBackend,
} from './cloudSyncAdapter';
import {
  createWorkerEncryptionProvider,
  type CloudDocumentEnvelope,
  type EncryptionProvider,
} from './encryptionService';
import { supabaseClient } from './supabaseClient';

export type SyncOverallStatus =
  | 'local-only'
  | 'saved-locally'
  | 'waiting-internet'
  | 'syncing'
  | 'synced'
  | 'sync-failed'
  | 'conflict'
  | 'key-locked';

export interface SyncStatusSnapshot {
  status: SyncOverallStatus;
  pendingCount: number;
  conflictCount: number;
  lastSyncedAt: number | null;
  lastError: string | null;
}

export interface GuestMigrationSummary {
  guestDocCount: number;
  guestFolderCount: number;
}

const MAX_BACKOFF_MS = 60_000;
const BASE_BACKOFF_MS = 2_000;

export class SyncService {
  private readonly database: VeilDocDatabase;
  private readonly backend: CloudSyncBackend | null;
  private readonly crypto: EncryptionProvider;
  private syncInFlight: Promise<SyncStatusSnapshot> | null = null;
  private listeners = new Set<(snapshot: SyncStatusSnapshot) => void>();
  private retryTimer: number | null = null;

  constructor(options?: {
    database?: VeilDocDatabase;
    backend?: CloudSyncBackend | null;
    crypto?: EncryptionProvider;
  }) {
    this.database = options?.database ?? defaultDb;
    this.backend =
      options?.backend !== undefined
        ? options.backend
        : supabaseClient
          ? createSupabaseSyncBackend(supabaseClient)
          : null;
    this.crypto = options?.crypto ?? createWorkerEncryptionProvider();
  }

  hasBackend(): boolean {
    return this.backend !== null;
  }

  subscribe(listener: (snapshot: SyncStatusSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private async emitStatus(
    userId: string | null,
    override?: Partial<SyncStatusSnapshot>,
  ): Promise<SyncStatusSnapshot> {
    const [queueItems, conflicts, syncState, keyReady] = await Promise.all([
      this.database.syncQueue.toArray(),
      this.database.conflicts.filter((c) => !c.resolved).toArray(),
      getSyncState(this.database),
      this.crypto.hasActiveKey().catch(() => false),
    ]);

    const pendingCount = queueItems.length;
    const conflictCount = conflicts.length;
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    const failedItems = queueItems.filter((q) => q.status === 'failed');

    let status: SyncOverallStatus = override?.status ?? 'local-only';
    if (!override?.status) {
      if (!userId || !this.backend) {
        status = 'local-only';
      } else if (conflictCount > 0) {
        status = 'conflict';
      } else if (!keyReady) {
        status = 'key-locked';
      } else if (!isOnline && pendingCount > 0) {
        status = 'waiting-internet';
      } else if (!isOnline) {
        status = 'waiting-internet';
      } else if (failedItems.length > 0 && pendingCount > 0) {
        status = 'sync-failed';
      } else if (pendingCount > 0) {
        status = 'saved-locally';
      } else {
        status = 'synced';
      }
    }

    const snapshot: SyncStatusSnapshot = {
      status,
      pendingCount,
      conflictCount,
      lastSyncedAt: syncState.lastSyncedAt,
      lastError: override?.lastError ?? failedItems[0]?.lastError ?? null,
    };

    for (const fn of this.listeners) {
      fn(snapshot);
    }
    return snapshot;
  }

  async getStatus(userId: string | null): Promise<SyncStatusSnapshot> {
    return this.emitStatus(userId);
  }

  async fetchCloudEncryptionKey(userId: string): Promise<CloudEncryptionKeyRow | null> {
    if (!this.backend) return null;
    return this.backend.getEncryptionKey(userId);
  }

  async setupAndUploadCloudKey(
    userId: string,
    passphrase: string,
  ): Promise<{ header: VaultHeader; recoveryKey: string }> {
    if (!this.backend) {
      throw new Error('Cloud backend is unavailable.');
    }
    const existingCloud = await this.backend.getEncryptionKey(userId);
    if (existingCloud) {
      throw new Error('This account already has an encryption passphrase. Unlock it instead.');
    }

    const { header, recoveryKey } = await this.crypto.initMasterKey(passphrase);
    await this.backend.upsertEncryptionKey({
      user_id: userId,
      wrapped_master_key: header,
      key_derivation_metadata: { kdf: header.kdf, version: header.version },
      key_version: header.version,
    });
    await saveVaultMeta(
      {
        id: 'primary',
        enabled: true,
        header,
        updatedAt: Date.now(),
      },
      this.database,
    );
    return { header, recoveryKey };
  }

  async unlockCloudKey(userId: string, passphrase: string): Promise<VaultHeader> {
    let header: VaultHeader | null = null;
    if (this.backend) {
      try {
        const remote = await this.backend.getEncryptionKey(userId);
        if (remote?.wrapped_master_key) {
          header = remote.wrapped_master_key;
        }
      } catch {
        // Offline fallback to cached local header
      }
    }
    if (!header) {
      const localMeta = await getVaultMeta(this.database);
      header = localMeta?.header ?? null;
    }
    if (!header) {
      throw new Error('Encryption key metadata not found locally or in cloud.');
    }

    await this.crypto.unlockWithPassphrase(passphrase, header);
    await saveVaultMeta(
      {
        id: 'primary',
        enabled: true,
        header,
        updatedAt: Date.now(),
      },
      this.database,
    );
    return header;
  }

  async recoverAndRotateCloudKey(
    userId: string,
    recoveryKey: string,
    newPassphrase: string,
  ): Promise<VaultHeader> {
    let header: VaultHeader | null = null;
    if (this.backend) {
      const remote = await this.backend.getEncryptionKey(userId);
      header = remote?.wrapped_master_key ?? null;
    }
    if (!header) {
      const localMeta = await getVaultMeta(this.database);
      header = localMeta?.header ?? null;
    }
    if (!header) {
      throw new Error('Encryption key header missing.');
    }
    const { header: updated } = await this.crypto.recoverWithKey(recoveryKey, newPassphrase, header);
    if (this.backend) {
      await this.backend.upsertEncryptionKey({
        user_id: userId,
        wrapped_master_key: updated,
        key_derivation_metadata: { kdf: updated.kdf, version: updated.version },
        key_version: updated.version,
      });
    }
    await saveVaultMeta(
      {
        id: 'primary',
        enabled: true,
        header: updated,
        updatedAt: Date.now(),
      },
      this.database,
    );
    return updated;
  }

  async changeCloudPassphrase(
    userId: string,
    currentPassphrase: string,
    newPassphrase: string,
  ): Promise<{ header: VaultHeader; recoveryKey: string }> {
    const localMeta = await getVaultMeta(this.database);
    const remote = this.backend ? await this.backend.getEncryptionKey(userId) : null;
    const baseHeader = remote?.wrapped_master_key ?? localMeta?.header;
    if (!baseHeader) {
      throw new Error('Encryption key header missing.');
    }

    const { header, recoveryKey } = await this.crypto.changePassphrase(
      currentPassphrase,
      newPassphrase,
      baseHeader,
    );

    if (this.backend) {
      await this.backend.upsertEncryptionKey({
        user_id: userId,
        wrapped_master_key: header,
        key_derivation_metadata: { kdf: header.kdf, version: header.version },
        key_version: header.version,
      });
    }

    await saveVaultMeta(
      {
        id: 'primary',
        enabled: true,
        header,
        updatedAt: Date.now(),
      },
      this.database,
    );

    return { header, recoveryKey };
  }

  async inspectGuestDataForMigration(): Promise<GuestMigrationSummary> {
    const [docs, folders] = await Promise.all([
      this.database.documents.filter((d) => !d.ownerUserId && !d.deletedAt).toArray(),
      this.database.folders.filter((f) => !f.ownerUserId && !f.deletedAt).toArray(),
    ]);
    return {
      guestDocCount: docs.length,
      guestFolderCount: folders.length,
    };
  }

  async migrateGuestDataToAccount(userId: string): Promise<number> {
    const hasKey = await this.crypto.hasActiveKey();
    if (!hasKey) {
      throw new Error('Unlock or set up encryption before uploading local documents.');
    }

    const [guestDocs, guestFolders] = await Promise.all([
      this.database.documents.filter((d) => !d.ownerUserId && !d.deletedAt).toArray(),
      this.database.folders.filter((f) => !f.ownerUserId && !f.deletedAt).toArray(),
    ]);

    const preparedDocs: StoredDocumentRecord[] = [];
    for (const d of guestDocs) {
      let nextRecord: StoredDocumentRecord = {
        ...d,
        ownerUserId: userId,
        syncStatus: 'pending',
        localVersion: (d.localVersion ?? 0) + 1,
        updatedAt: Date.now(),
      };
      if (!d.encrypted && d.plainContent) {
        const { iv, ciphertext } = await this.crypto.encryptLocalDoc(
          d.id,
          d.schemaVersion || 1,
          d.plainContent,
        );
        nextRecord = {
          ...nextRecord,
          encrypted: true,
          iv,
          ciphertext,
          plainContent: undefined,
          prevPlainContent: undefined,
        };
      }
      preparedDocs.push(nextRecord);
    }

    await this.database.transaction(
      'rw',
      this.database.documents,
      this.database.folders,
      this.database.syncQueue,
      this.database.syncState,
      async () => {
        const now = Date.now();
        for (const doc of preparedDocs) {
          await this.database.documents.put(doc);
          await this.database.syncQueue.put({
            id: `document:${doc.id}`,
            entityType: 'document',
            entityId: doc.id,
            operation: 'upsert',
            enqueuedAt: now,
            retryCount: 0,
            nextRetryAt: now,
            status: 'queued',
            lastError: null,
          });
        }
        for (const folder of guestFolders) {
          await this.database.folders.put({
            ...folder,
            ownerUserId: userId,
            syncStatus: 'pending',
            localVersion: (folder.localVersion ?? 0) + 1,
            updatedAt: now,
          });
          await this.database.syncQueue.put({
            id: `folder:${folder.id}`,
            entityType: 'folder',
            entityId: folder.id,
            operation: 'upsert',
            enqueuedAt: now,
            retryCount: 0,
            nextRetryAt: now,
            status: 'queued',
            lastError: null,
          });
        }

        const state = await getSyncState(this.database);
        const migrated = Array.from(new Set([...state.migratedGuestUserIds, userId]));
        await updateSyncState({ userId, migratedGuestUserIds: migrated }, this.database);
      },
    );

    return preparedDocs.length + guestFolders.length;
  }

  async registerCurrentDevice(userId: string, customName?: string): Promise<CloudDeviceRow | null> {
    if (!this.backend) return null;
    const device = await getOrCreateDeviceMeta(this.database);
    const nextName = customName?.trim() || device.deviceName;
    if (customName?.trim()) {
      await this.database.deviceMeta.update('current', {
        deviceName: nextName,
        updatedAt: Date.now(),
      });
    }
    return this.backend.upsertDevice({
      user_id: userId,
      device_id: device.deviceId,
      device_name: nextName,
      platform: device.platform,
      app_version: device.appVersion,
      last_seen_at: new Date().toISOString(),
    });
  }

  async listDevices(userId: string): Promise<CloudDeviceRow[]> {
    if (!this.backend) return [];
    return this.backend.listDevices(userId);
  }

  async revokeDevice(userId: string, deviceId: string): Promise<void> {
    if (!this.backend) return;
    await this.backend.revokeDevice(userId, deviceId);
  }

  async syncNow(userId: string | null): Promise<SyncStatusSnapshot> {
    if (!userId || !this.backend) {
      return this.emitStatus(null, { status: 'local-only', lastError: null });
    }

    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (!isOnline) {
      return this.emitStatus(userId, { status: 'waiting-internet' });
    }

    const keyReady = await this.crypto.hasActiveKey();
    if (!keyReady) {
      return this.emitStatus(userId, { status: 'key-locked' });
    }

    if (this.syncInFlight) {
      return this.syncInFlight;
    }

    this.syncInFlight = this.runSyncCycle(userId).finally(() => {
      this.syncInFlight = null;
    });
    return this.syncInFlight;
  }

  private scheduleRetry(userId: string, delayMs: number) {
    if (typeof window === 'undefined') return;
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
    }
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      void this.syncNow(userId);
    }, delayMs);
  }

  private async runSyncCycle(userId: string): Promise<SyncStatusSnapshot> {
    await this.emitStatus(userId, { status: 'syncing', lastError: null });
    const device = await getOrCreateDeviceMeta(this.database);
    const syncState = await getSyncState(this.database);

    try {
      // 1. Register / heartbeat device & check revocation
      const deviceRow = await this.backend!.upsertDevice({
        user_id: userId,
        device_id: device.deviceId,
        device_name: device.deviceName,
        platform: device.platform,
        app_version: device.appVersion,
        last_seen_at: new Date().toISOString(),
      });
      if (deviceRow.revoked_at) {
        return this.emitStatus(userId, {
          status: 'sync-failed',
          lastError: 'This device was revoked in account security settings.',
        });
      }

      // Reset pull cursor if switching accounts
      const effectiveSince = syncState.userId === userId ? syncState.lastPullAt : null;

      // 2. Push queued folders first so document folderId references remain tidy
      const now = Date.now();
      const queue = await this.database.syncQueue.orderBy('enqueuedAt').toArray();
      const folderQueue = queue.filter((q) => q.entityType === 'folder' && q.nextRetryAt <= now);
      const docQueue = queue.filter((q) => q.entityType === 'document' && q.nextRetryAt <= now);

      for (const item of folderQueue) {
        await this.pushQueuedFolder(userId, device.deviceId, item.entityId, item.retryCount);
      }

      for (const item of docQueue) {
        await this.pushQueuedDocument(userId, device.deviceId, item.entityId, item.retryCount);
      }

      // 3. Pull incremental remote folders
      let latestIso = effectiveSince;
      const remoteFolders = await this.backend!.fetchFoldersSince(userId, effectiveSince);
      for (const rf of remoteFolders) {
        if (!latestIso || rf.updated_at > latestIso) latestIso = rf.updated_at;
        await this.reconcileRemoteFolder(userId, rf);
      }

      // 4. Pull incremental remote documents
      const remoteDocs = await this.backend!.fetchDocumentsSince(userId, effectiveSince);
      for (const rd of remoteDocs) {
        if (!latestIso || rd.updated_at > latestIso) latestIso = rd.updated_at;
        await this.reconcileRemoteDocument(userId, rd);
      }

      await updateSyncState(
        {
          userId,
          lastPullAt: latestIso ?? new Date().toISOString(),
          lastSyncedAt: Date.now(),
        },
        this.database,
      );

      return this.emitStatus(userId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud sync failed';
      this.scheduleRetry(userId, BASE_BACKOFF_MS);
      return this.emitStatus(userId, { status: 'sync-failed', lastError: msg });
    }
  }

  private async pushQueuedFolder(
    userId: string,
    deviceId: string,
    folderId: string,
    retryCount: number,
  ): Promise<void> {
    const folder = await this.database.folders.get(folderId);
    if (!folder) {
      await this.database.syncQueue.delete(`folder:${folderId}`);
      return;
    }

    try {
      const { serializedCipher, metadata } = await this.crypto.encryptCloudFolder(
        folder.id,
        folder.name,
      );
      const res = await this.backend!.pushFolder({
        userId,
        id: folder.id,
        encryptedName: serializedCipher,
        encryptedMetadata: metadata,
        expectedVersion: folder.serverVersion ?? 0,
        deletedAt: folder.deletedAt ? new Date(folder.deletedAt).toISOString() : null,
        deviceId,
      });

      if (res.status === 'ok') {
        await this.database.transaction('rw', this.database.folders, this.database.syncQueue, async () => {
          await this.database.folders.put({
            ...folder,
            ownerUserId: userId,
            serverVersion: res.row.version,
            syncStatus: 'synced',
          });
          await this.database.syncQueue.delete(`folder:${folderId}`);
        });
      } else if (res.serverRow) {
        // Folder conflict: adopt remote name/version smoothly unless local deleted
        const dec = await this.crypto.decryptCloudFolder(
          res.serverRow.id,
          res.serverRow.encrypted_name,
        );
        await this.database.transaction('rw', this.database.folders, this.database.syncQueue, async () => {
          await this.database.folders.put({
            ...folder,
            name: dec.name,
            deletedAt: res.serverRow!.deleted_at
              ? new Date(res.serverRow!.deleted_at).getTime()
              : null,
            serverVersion: res.serverRow!.version,
            ownerUserId: userId,
            syncStatus: 'synced',
          });
          await this.database.syncQueue.delete(`folder:${folderId}`);
        });
      }
    } catch (err) {
      const nextRetry = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, retryCount));
      await this.database.syncQueue.update(`folder:${folderId}`, {
        status: 'failed',
        retryCount: retryCount + 1,
        nextRetryAt: Date.now() + nextRetry,
        lastError: err instanceof Error ? err.message : 'Folder upload failed',
      });
      throw err;
    }
  }

  private async pushQueuedDocument(
    userId: string,
    deviceId: string,
    docId: string,
    retryCount: number,
  ): Promise<void> {
    const doc = await this.database.documents.get(docId);
    if (!doc) {
      await this.database.syncQueue.delete(`document:${docId}`);
      return;
    }

    try {
      const localContent = await this.extractLocalDocumentContent(doc);
      const envelope: CloudDocumentEnvelope = {
        title: doc.title,
        content: localContent,
        folderId: doc.folderId ?? null,
        wordCount: doc.wordCount,
        schemaVersion: doc.schemaVersion || 1,
      };
      const { serializedCipher, metadata } = await this.crypto.encryptCloudDoc(doc.id, envelope);

      const res = await this.backend!.pushDocument({
        userId,
        id: doc.id,
        encryptedContent: serializedCipher,
        encryptedMetadata: metadata,
        expectedVersion: doc.serverVersion ?? 0,
        deletedAt: doc.deletedAt ? new Date(doc.deletedAt).toISOString() : null,
        deviceId,
      });

      if (res.status === 'ok') {
        await this.database.transaction(
          'rw',
          this.database.documents,
          this.database.syncQueue,
          async () => {
            await this.database.documents.put({
              ...doc,
              ownerUserId: userId,
              serverVersion: res.row.version,
              syncStatus: 'synced',
            });
            await this.database.syncQueue.delete(`document:${docId}`);
          },
        );
      } else if (res.serverRow) {
        await this.recordConflict(doc, localContent, res.serverRow);
      }
    } catch (err) {
      const nextRetry = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, retryCount));
      await this.database.transaction(
        'rw',
        this.database.syncQueue,
        this.database.documents,
        async () => {
          await this.database.syncQueue.update(`document:${docId}`, {
            status: 'failed',
            retryCount: retryCount + 1,
            nextRetryAt: Date.now() + nextRetry,
            lastError: err instanceof Error ? err.message : 'Document upload failed',
          });
          await this.database.documents.update(docId, { syncStatus: 'failed' });
        },
      );
      this.scheduleRetry(userId, nextRetry);
      throw err;
    }
  }

  private async reconcileRemoteFolder(
    userId: string,
    remote: {
      id: string;
      encrypted_name: string;
      version: number;
      updated_at: string;
      deleted_at: string | null;
    },
  ): Promise<void> {
    const existing = await this.database.folders.get(remote.id);
    if (existing && (existing.serverVersion ?? 0) >= remote.version && existing.syncStatus === 'synced') {
      return;
    }
    const dec = await this.crypto.decryptCloudFolder(remote.id, remote.encrypted_name);
    const updatedMs = new Date(remote.updated_at).getTime();
    const deletedMs = remote.deleted_at ? new Date(remote.deleted_at).getTime() : null;

    await this.database.folders.put({
      id: remote.id,
      name: dec.name,
      createdAt: existing?.createdAt ?? updatedMs,
      updatedAt: updatedMs,
      deletedAt: deletedMs,
      localVersion: existing?.localVersion ?? 1,
      serverVersion: remote.version,
      syncStatus: 'synced',
      ownerUserId: userId,
    } satisfies FolderRecord);
  }

  private async reconcileRemoteDocument(userId: string, remote: CloudDocumentRow): Promise<void> {
    const existing = await this.database.documents.get(remote.id);
    const hasPendingQueue = Boolean(await this.database.syncQueue.get(`document:${remote.id}`));

    if (!existing) {
      const env = await this.crypto.decryptCloudDoc(
        remote.id,
        remote.encrypted_content,
        remote.encrypted_metadata?.schemaVersion ?? 1,
      );
      const { iv, ciphertext } = await this.crypto.encryptLocalDoc(
        remote.id,
        env.schemaVersion,
        env.content,
      );
      const updatedMs = new Date(remote.updated_at).getTime();
      const deletedMs = remote.deleted_at ? new Date(remote.deleted_at).getTime() : null;
      await this.database.documents.put({
        id: remote.id,
        title: env.title,
        createdAt: updatedMs,
        updatedAt: updatedMs,
        wordCount: env.wordCount,
        encrypted: true,
        schemaVersion: env.schemaVersion,
        iv,
        ciphertext,
        folderId: env.folderId ?? null,
        deletedAt: deletedMs,
        localVersion: 1,
        serverVersion: remote.version,
        syncStatus: 'synced',
        ownerUserId: userId,
      });
      return;
    }

    if ((existing.serverVersion ?? 0) >= remote.version && !hasPendingQueue) {
      return;
    }

    const isDirty =
      hasPendingQueue ||
      existing.syncStatus === 'pending' ||
      existing.syncStatus === 'failed' ||
      existing.syncStatus === 'conflict';
    if (!isDirty && remote.version > (existing.serverVersion ?? 0)) {
      const env = await this.crypto.decryptCloudDoc(
        remote.id,
        remote.encrypted_content,
        remote.encrypted_metadata?.schemaVersion ?? 1,
      );
      const { iv, ciphertext } = await this.crypto.encryptLocalDoc(
        remote.id,
        env.schemaVersion,
        env.content,
      );
      const updatedMs = new Date(remote.updated_at).getTime();
      const deletedMs = remote.deleted_at ? new Date(remote.deleted_at).getTime() : null;
      await saveDocumentCrashSafe(
        {
          id: remote.id,
          title: env.title,
          createdAt: existing.createdAt,
          updatedAt: updatedMs,
          wordCount: env.wordCount,
          encrypted: true,
          schemaVersion: env.schemaVersion,
          iv,
          ciphertext,
          plainContent: undefined,
          prevPlainContent: undefined,
          folderId: env.folderId ?? null,
          deletedAt: deletedMs,
          serverVersion: remote.version,
          localVersion: existing.localVersion,
          ownerUserId: userId,
          syncStatus: 'synced',
        },
        { queueForSync: false, database: this.database },
      );
      return;
    }

    if (isDirty && remote.version > (existing.serverVersion ?? 0)) {
      const existingConflict = await this.database.conflicts.get(
        `conflict:${existing.id}:${remote.version}`,
      );
      if (!existingConflict || existingConflict.resolved) {
        const localContent = await this.extractLocalDocumentContent(existing);
        await this.recordConflict(existing, localContent, remote);
      }
    }
  }

  private async extractLocalDocumentContent(doc: StoredDocumentRecord): Promise<JSONContent> {
    if (doc.encrypted && doc.iv && doc.ciphertext) {
      return this.crypto.decryptLocalDoc(doc.id, doc.schemaVersion || 1, doc.iv, doc.ciphertext);
    }
    return (
      doc.plainContent ??
      doc.prevPlainContent ?? {
        type: 'doc',
        content: [{ type: 'paragraph' }],
      }
    );
  }

  private async recordConflict(
    localDoc: StoredDocumentRecord,
    localContent: JSONContent,
    remoteRow: CloudDocumentRow,
  ): Promise<void> {
    const remoteEnv = await this.crypto.decryptCloudDoc(
      remoteRow.id,
      remoteRow.encrypted_content,
      remoteRow.encrypted_metadata?.schemaVersion ?? 1,
    );

    // If decrypted content + title + folder match identically, no actual conflict—fast-forward
    if (
      localDoc.title === remoteEnv.title &&
      (localDoc.folderId ?? null) === (remoteEnv.folderId ?? null) &&
      JSON.stringify(localContent) === JSON.stringify(remoteEnv.content)
    ) {
      await this.database.transaction(
        'rw',
        this.database.documents,
        this.database.syncQueue,
        async () => {
          await this.database.documents.put({
            ...localDoc,
            serverVersion: remoteRow.version,
            syncStatus: 'synced',
          });
          await this.database.syncQueue.delete(`document:${localDoc.id}`);
        },
      );
      return;
    }

    const conflict: ConflictRecord = {
      id: `conflict:${localDoc.id}:${remoteRow.version}`,
      docId: localDoc.id,
      detectedAt: Date.now(),
      resolved: false,
      localTitle: localDoc.title,
      localContent,
      localUpdatedAt: localDoc.updatedAt,
      localVersion: localDoc.localVersion ?? 1,
      remoteTitle: remoteEnv.title,
      remoteContent: remoteEnv.content,
      remoteUpdatedAt: new Date(remoteRow.updated_at).getTime(),
      remoteVersion: remoteRow.version,
      remoteDeviceId: remoteRow.last_device_id,
    };

    await this.database.transaction(
      'rw',
      this.database.conflicts,
      this.database.documents,
      this.database.syncQueue,
      async () => {
        await this.database.conflicts.put(conflict);
        await this.database.documents.update(localDoc.id, {
          syncStatus: 'conflict',
        });
        // Pause automatic push retry until user picks resolution
        await this.database.syncQueue.delete(`document:${localDoc.id}`);
      },
    );
  }

  async resolveConflict(
    userId: string | null,
    conflictId: string,
    strategy: 'keep-local' | 'keep-remote' | 'keep-both',
  ): Promise<void> {
    const conflict = await this.database.conflicts.get(conflictId);
    if (!conflict) return;
    const doc = await this.database.documents.get(conflict.docId);
    if (!doc) {
      await this.database.conflicts.update(conflictId, { resolved: true });
      return;
    }

    if (strategy === 'keep-local') {
      const { iv, ciphertext } = await this.crypto.encryptLocalDoc(
        doc.id,
        doc.schemaVersion || 1,
        conflict.localContent,
      );
      const plainText = extractPlainTextFromJSON(conflict.localContent);
      const { words } = countWordsAndGraphemes(plainText);

      await this.database.transaction(
        'rw',
        this.database.documents,
        this.database.syncQueue,
        this.database.conflicts,
        async () => {
          await this.database.documents.put({
            ...doc,
            title: conflict.localTitle,
            wordCount: words,
            encrypted: true,
            iv,
            ciphertext,
            plainContent: undefined,
            prevPlainContent: undefined,
            serverVersion: conflict.remoteVersion,
            localVersion: (doc.localVersion ?? 1) + 1,
            updatedAt: Date.now(),
            syncStatus: 'pending',
          });
          await this.database.syncQueue.put({
            id: `document:${doc.id}`,
            entityType: 'document',
            entityId: doc.id,
            operation: doc.deletedAt ? 'delete' : 'upsert',
            enqueuedAt: Date.now(),
            retryCount: 0,
            nextRetryAt: Date.now(),
            status: 'queued',
            lastError: null,
          });
          await this.database.conflicts.update(conflictId, { resolved: true });
        },
      );
    } else if (strategy === 'keep-remote') {
      const { iv, ciphertext } = await this.crypto.encryptLocalDoc(
        doc.id,
        doc.schemaVersion || 1,
        conflict.remoteContent,
      );
      const plainText = extractPlainTextFromJSON(conflict.remoteContent);
      const { words } = countWordsAndGraphemes(plainText);

      await this.database.transaction(
        'rw',
        this.database.documents,
        this.database.syncQueue,
        this.database.conflicts,
        async () => {
          await this.database.documents.put({
            ...doc,
            title: conflict.remoteTitle,
            wordCount: words,
            encrypted: true,
            iv,
            ciphertext,
            plainContent: undefined,
            prevPlainContent: undefined,
            updatedAt: conflict.remoteUpdatedAt,
            serverVersion: conflict.remoteVersion,
            syncStatus: 'synced',
          });
          await this.database.syncQueue.delete(`document:${doc.id}`);
          await this.database.conflicts.update(conflictId, { resolved: true });
        },
      );
    } else {
      // keep-both: primary doc adopts remote canonical revision, local edit preserved as Conflict Copy
      const remoteEnc = await this.crypto.encryptLocalDoc(
        doc.id,
        doc.schemaVersion || 1,
        conflict.remoteContent,
      );
      const remoteText = extractPlainTextFromJSON(conflict.remoteContent);
      const remoteWords = countWordsAndGraphemes(remoteText).words;

      const copyId = crypto.randomUUID();
      const copyTitle = `${conflict.localTitle || 'Untitled'} (Conflict Copy - ${new Date(
        conflict.localUpdatedAt,
      ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
      const localEnc = await this.crypto.encryptLocalDoc(copyId, 1, conflict.localContent);
      const localText = extractPlainTextFromJSON(conflict.localContent);
      const localWords = countWordsAndGraphemes(localText).words;

      await this.database.transaction(
        'rw',
        this.database.documents,
        this.database.syncQueue,
        this.database.conflicts,
        async () => {
          await this.database.documents.put({
            ...doc,
            title: conflict.remoteTitle,
            wordCount: remoteWords,
            encrypted: true,
            iv: remoteEnc.iv,
            ciphertext: remoteEnc.ciphertext,
            plainContent: undefined,
            prevPlainContent: undefined,
            updatedAt: conflict.remoteUpdatedAt,
            serverVersion: conflict.remoteVersion,
            syncStatus: 'synced',
          });

          await this.database.documents.put({
            id: copyId,
            title: copyTitle,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            wordCount: localWords,
            encrypted: true,
            schemaVersion: 1,
            iv: localEnc.iv,
            ciphertext: localEnc.ciphertext,
            folderId: doc.folderId ?? null,
            deletedAt: null,
            localVersion: 1,
            serverVersion: 0,
            syncStatus: 'pending',
            ownerUserId: userId,
            conflictParentId: doc.id,
          });

          await this.database.syncQueue.delete(`document:${doc.id}`);
          await this.database.syncQueue.put({
            id: `document:${copyId}`,
            entityType: 'document',
            entityId: copyId,
            operation: 'upsert',
            enqueuedAt: Date.now(),
            retryCount: 0,
            nextRetryAt: Date.now(),
            status: 'queued',
            lastError: null,
          });
          await this.database.conflicts.update(conflictId, { resolved: true });
        },
      );
    }

    if (userId) {
      await this.syncNow(userId);
    } else {
      await this.emitStatus(null);
    }
  }
}

export const syncService = new SyncService();
