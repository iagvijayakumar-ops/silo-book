import Dexie, { type Table } from 'dexie';
import type { JSONContent } from '@tiptap/core';
import type { VaultHeader } from '../crypto/e2eeCore';

export type DocSyncStatus =
  | 'local-only'
  | 'pending'
  | 'syncing'
  | 'synced'
  | 'failed'
  | 'conflict';

export interface StoredDocumentRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  wordCount: number;
  encrypted: boolean;
  schemaVersion: number;
  // Encrypted mode fields (AEAD ciphertext over JSONContent)
  iv?: string;
  ciphertext?: string;
  prevIv?: string;
  prevCiphertext?: string;
  // Quick Local Mode fields (stripped when Vault is enabled)
  plainContent?: JSONContent;
  prevPlainContent?: JSONContent;
  // Organization, Sync & Tombstone fields (v3+)
  folderId?: string | null;
  deletedAt?: number | null;
  localVersion?: number;
  serverVersion?: number;
  syncStatus?: DocSyncStatus;
  ownerUserId?: string | null;
  conflictParentId?: string | null;
  encryptionMetadata?: {
    algorithm: 'AES-256-GCM';
    keyVersion: number;
  };
}

export interface FolderRecord {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  deletedAt?: number | null;
  localVersion: number;
  serverVersion: number;
  syncStatus: DocSyncStatus;
  ownerUserId?: string | null;
}

export interface SyncQueueItem {
  id: string; // `${entityType}:${entityId}` for atomic coalescing
  entityType: 'document' | 'folder';
  entityId: string;
  operation: 'upsert' | 'delete';
  enqueuedAt: number;
  retryCount: number;
  nextRetryAt: number;
  status: 'queued' | 'in-flight' | 'failed';
  lastError?: string | null;
}

export interface ConflictRecord {
  id: string;
  docId: string;
  detectedAt: number;
  resolved: boolean;
  localTitle: string;
  localContent: JSONContent;
  localUpdatedAt: number;
  localVersion: number;
  remoteTitle: string;
  remoteContent: JSONContent;
  remoteUpdatedAt: number;
  remoteVersion: number;
  remoteDeviceId?: string | null;
}

export interface DeviceMetaRecord {
  id: string; // 'current'
  deviceId: string;
  deviceName: string;
  platform: string;
  appVersion: string;
  autoSyncEnabled: boolean;
  updatedAt: number;
}

export interface SyncStateRecord {
  id: string; // 'primary'
  userId: string | null;
  lastPullAt: string | null; // ISO UTC timestamp from Supabase
  lastSyncedAt: number | null;
  guestChoiceDismissed: boolean;
  migratedGuestUserIds: string[];
}

export interface VaultMetaRecord {
  id: string; // 'primary'
  enabled: boolean;
  header: VaultHeader | null;
  updatedAt: number;
}

export interface PersonalDictionaryRecord {
  id: string; // 'primary'
  encrypted: boolean;
  iv?: string;
  ciphertext?: string;
  words?: string[];
  updatedAt: number;
}

export class VeilDocDatabase extends Dexie {
  documents!: Table<StoredDocumentRecord, string>;
  vaultMeta!: Table<VaultMetaRecord, string>;
  personalDictionary!: Table<PersonalDictionaryRecord, string>;
  folders!: Table<FolderRecord, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  deviceMeta!: Table<DeviceMetaRecord, string>;
  syncState!: Table<SyncStateRecord, string>;
  conflicts!: Table<ConflictRecord, string>;

  constructor(dbName = 'VeilDocOfflineDB') {
    super(dbName);
    this.version(1).stores({
      documents: 'id, updatedAt, createdAt, title',
      vaultMeta: 'id',
    });
    this.version(2).stores({
      documents: 'id, updatedAt, createdAt, title',
      vaultMeta: 'id',
      personalDictionary: 'id, updatedAt',
    });
    this.version(3)
      .stores({
        documents:
          'id, folderId, updatedAt, createdAt, deletedAt, syncStatus, localVersion, serverVersion, ownerUserId',
        vaultMeta: 'id',
        personalDictionary: 'id, updatedAt',
        folders: 'id, updatedAt, deletedAt, syncStatus, ownerUserId',
        syncQueue: 'id, entityType, entityId, status, nextRetryAt, enqueuedAt',
        deviceMeta: 'id',
        syncState: 'id',
        conflicts: 'id, docId, detectedAt, resolved',
      })
      .upgrade(async (tx) => {
        await tx
          .table('documents')
          .toCollection()
          .modify((doc: StoredDocumentRecord) => {
            if (doc.localVersion === undefined) doc.localVersion = 1;
            if (doc.serverVersion === undefined) doc.serverVersion = 0;
            if (doc.syncStatus === undefined) doc.syncStatus = 'local-only';
            if (doc.deletedAt === undefined) doc.deletedAt = null;
            if (doc.folderId === undefined) doc.folderId = null;
          });
      });
  }
}

export const db = new VeilDocDatabase();

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

export async function getVaultMeta(database: VeilDocDatabase = db): Promise<VaultMetaRecord | undefined> {
  return database.vaultMeta.get('primary');
}

export async function saveVaultMeta(meta: VaultMetaRecord, database: VeilDocDatabase = db): Promise<void> {
  await database.vaultMeta.put(meta);
}

export async function getSyncState(database: VeilDocDatabase = db): Promise<SyncStateRecord> {
  const existing = await database.syncState.get('primary');
  if (existing) return existing;
  const initial: SyncStateRecord = {
    id: 'primary',
    userId: null,
    lastPullAt: null,
    lastSyncedAt: null,
    guestChoiceDismissed: false,
    migratedGuestUserIds: [],
  };
  await database.syncState.put(initial);
  return initial;
}

export async function updateSyncState(
  patch: Partial<Omit<SyncStateRecord, 'id'>>,
  database: VeilDocDatabase = db,
): Promise<SyncStateRecord> {
  const cur = await getSyncState(database);
  const next: SyncStateRecord = { ...cur, ...patch, id: 'primary' };
  await database.syncState.put(next);
  return next;
}

export async function getOrCreateDeviceMeta(
  database: VeilDocDatabase = db,
): Promise<DeviceMetaRecord> {
  const existing = await database.deviceMeta.get('current');
  if (existing) return existing;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = /iPhone|iPad|iPod/i.test(ua)
    ? 'iOS'
    : /Android/i.test(ua)
      ? 'Android'
      : /Mac/i.test(ua)
        ? 'macOS'
        : /Win/i.test(ua)
          ? 'Windows'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Web';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';

  const record: DeviceMetaRecord = {
    id: 'current',
    deviceId: crypto.randomUUID(),
    deviceName: `${platform} (${browser})`,
    platform: platform.toLowerCase(),
    appVersion: '2.0.0',
    autoSyncEnabled: true,
    updatedAt: Date.now(),
  };
  await database.deviceMeta.put(record);
  return record;
}

export async function saveDocumentCrashSafe(
  record: StoredDocumentRecord,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction('rw', database.documents, database.syncQueue, async () => {
    const existing = await database.documents.get(record.id);
    const nextLocalVersion = (existing?.localVersion ?? 0) + 1;
    const queue = options?.queueForSync ?? Boolean(record.ownerUserId || existing?.ownerUserId);

    const nextRecord: StoredDocumentRecord = {
      ...existing,
      ...record,
      folderId: record.folderId !== undefined ? record.folderId : existing?.folderId ?? null,
      deletedAt: record.deletedAt !== undefined ? record.deletedAt : existing?.deletedAt ?? null,
      serverVersion: record.serverVersion ?? existing?.serverVersion ?? 0,
      localVersion: record.localVersion ?? nextLocalVersion,
      ownerUserId: record.ownerUserId !== undefined ? record.ownerUserId : existing?.ownerUserId ?? null,
      syncStatus: record.syncStatus ?? (queue ? 'pending' : existing?.syncStatus ?? 'local-only'),
      prevIv: existing?.iv,
      prevCiphertext: existing?.ciphertext,
      prevPlainContent: existing?.plainContent,
    };

    await database.documents.put(nextRecord);

    if (queue) {
      const queueId = `document:${record.id}`;
      await database.syncQueue.put({
        id: queueId,
        entityType: 'document',
        entityId: record.id,
        operation: nextRecord.deletedAt ? 'delete' : 'upsert',
        enqueuedAt: Date.now(),
        retryCount: 0,
        nextRetryAt: Date.now(),
        status: 'queued',
        lastError: null,
      });
    }
  });
}

export async function softDeleteDocumentCrashSafe(
  docId: string,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction('rw', database.documents, database.syncQueue, async () => {
    const existing = await database.documents.get(docId);
    if (!existing) return;
    const now = Date.now();
    const queue = options?.queueForSync ?? Boolean(existing.ownerUserId);

    await database.documents.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
      localVersion: (existing.localVersion ?? 0) + 1,
      syncStatus: queue ? 'pending' : existing.syncStatus ?? 'local-only',
    });

    if (queue) {
      await database.syncQueue.put({
        id: `document:${docId}`,
        entityType: 'document',
        entityId: docId,
        operation: 'delete',
        enqueuedAt: now,
        retryCount: 0,
        nextRetryAt: now,
        status: 'queued',
        lastError: null,
      });
    }
  });
}

export async function restoreDocumentCrashSafe(
  docId: string,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction('rw', database.documents, database.syncQueue, async () => {
    const existing = await database.documents.get(docId);
    if (!existing) return;
    const now = Date.now();
    const queue = options?.queueForSync ?? Boolean(existing.ownerUserId);

    await database.documents.put({
      ...existing,
      deletedAt: null,
      updatedAt: now,
      localVersion: (existing.localVersion ?? 0) + 1,
      syncStatus: queue ? 'pending' : existing.syncStatus ?? 'local-only',
    });

    if (queue) {
      await database.syncQueue.put({
        id: `document:${docId}`,
        entityType: 'document',
        entityId: docId,
        operation: 'upsert',
        enqueuedAt: now,
        retryCount: 0,
        nextRetryAt: now,
        status: 'queued',
        lastError: null,
      });
    }
  });
}

export async function saveFolderCrashSafe(
  folder: FolderRecord,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction('rw', database.folders, database.syncQueue, async () => {
    const existing = await database.folders.get(folder.id);
    const queue = options?.queueForSync ?? Boolean(folder.ownerUserId || existing?.ownerUserId);
    const nextFolder: FolderRecord = {
      ...existing,
      ...folder,
      localVersion: (existing?.localVersion ?? 0) + 1,
      serverVersion: folder.serverVersion ?? existing?.serverVersion ?? 0,
      syncStatus: queue ? 'pending' : folder.syncStatus ?? 'local-only',
    };
    await database.folders.put(nextFolder);

    if (queue) {
      await database.syncQueue.put({
        id: `folder:${folder.id}`,
        entityType: 'folder',
        entityId: folder.id,
        operation: nextFolder.deletedAt ? 'delete' : 'upsert',
        enqueuedAt: Date.now(),
        retryCount: 0,
        nextRetryAt: Date.now(),
        status: 'queued',
        lastError: null,
      });
    }
  });
}

export async function softDeleteFolderCrashSafe(
  folderId: string,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction(
    'rw',
    database.folders,
    database.documents,
    database.syncQueue,
    async () => {
      const existing = await database.folders.get(folderId);
      if (!existing) return;
      const now = Date.now();
      const queue = options?.queueForSync ?? Boolean(existing.ownerUserId);

      // Unassign docs from deleted folder cleanly without deleting user documents
      const affectedDocs = await database.documents.where('folderId').equals(folderId).toArray();
      for (const d of affectedDocs) {
        await database.documents.put({
          ...d,
          folderId: null,
          updatedAt: now,
          localVersion: (d.localVersion ?? 0) + 1,
          syncStatus: d.ownerUserId || queue ? 'pending' : d.syncStatus ?? 'local-only',
        });
        if (d.ownerUserId || queue) {
          await database.syncQueue.put({
            id: `document:${d.id}`,
            entityType: 'document',
            entityId: d.id,
            operation: d.deletedAt ? 'delete' : 'upsert',
            enqueuedAt: now,
            retryCount: 0,
            nextRetryAt: now,
            status: 'queued',
            lastError: null,
          });
        }
      }

      await database.folders.put({
        ...existing,
        deletedAt: now,
        updatedAt: now,
        localVersion: (existing.localVersion ?? 0) + 1,
        syncStatus: queue ? 'pending' : existing.syncStatus ?? 'local-only',
      });

      if (queue) {
        await database.syncQueue.put({
          id: `folder:${folderId}`,
          entityType: 'folder',
          entityId: folderId,
          operation: 'delete',
          enqueuedAt: now,
          retryCount: 0,
          nextRetryAt: now,
          status: 'queued',
          lastError: null,
        });
      }
    },
  );
}
