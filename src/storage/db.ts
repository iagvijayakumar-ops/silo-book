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

export type PageBackground = 'white' | 'warm' | 'dark';
export type PageMargins = 'narrow' | 'normal' | 'wide';

export interface DocumentPageSetup {
  background: PageBackground;
  margins: PageMargins;
}

export const DEFAULT_PAGE_SETUP: DocumentPageSetup = {
  background: 'white',
  margins: 'normal',
};

export interface StoredDocumentRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  wordCount: number;
  encrypted: boolean;
  schemaVersion: number;
  iv?: string;
  ciphertext?: string;
  prevIv?: string;
  prevCiphertext?: string;
  plainContent?: JSONContent;
  prevPlainContent?: JSONContent;
  starred?: boolean;
  pageSetup?: DocumentPageSetup;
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

export interface DocumentSnapshotRecord {
  id: string;
  docId: string;
  createdAt: number;
  title: string;
  wordCount: number;
  isManual: boolean;
  encrypted: boolean;
  iv?: string;
  ciphertext?: string;
  plainContent?: JSONContent;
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
  id: string;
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
  id: string;
  deviceId: string;
  deviceName: string;
  platform: string;
  appVersion: string;
  autoSyncEnabled: boolean;
  updatedAt: number;
}

export interface SyncStateRecord {
  id: string;
  userId: string | null;
  lastPullAt: string | null;
  lastSyncedAt: number | null;
  guestChoiceDismissed: boolean;
  migratedGuestUserIds: string[];
}

export interface VaultMetaRecord {
  id: string;
  enabled: boolean;
  header: VaultHeader | null;
  updatedAt: number;
}

export interface PersonalDictionaryRecord {
  id: string;
  encrypted: boolean;
  iv?: string;
  ciphertext?: string;
  words?: string[];
  updatedAt: number;
}

export class VeilDocDatabase extends Dexie {
  documents!: Table<StoredDocumentRecord, string>;
  snapshots!: Table<DocumentSnapshotRecord, string>;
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

    this.version(4)
      .stores({
        documents:
          'id, folderId, updatedAt, createdAt, deletedAt, starred, syncStatus, localVersion, serverVersion, ownerUserId',
        snapshots: 'id, docId, createdAt',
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
            if (doc.starred === undefined) doc.starred = false;
            if (doc.pageSetup === undefined) doc.pageSetup = { ...DEFAULT_PAGE_SETUP };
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
    autoSyncEnabled: false,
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
    const queue = options?.queueForSync ?? false;

    const nextRecord: StoredDocumentRecord = {
      ...existing,
      ...record,
      starred: record.starred !== undefined ? record.starred : existing?.starred ?? false,
      pageSetup: record.pageSetup !== undefined ? record.pageSetup : existing?.pageSetup ?? DEFAULT_PAGE_SETUP,
      folderId: record.folderId !== undefined ? record.folderId : existing?.folderId ?? null,
      deletedAt: record.deletedAt !== undefined ? record.deletedAt : existing?.deletedAt ?? null,
      serverVersion: record.serverVersion ?? existing?.serverVersion ?? 0,
      localVersion: record.localVersion ?? nextLocalVersion,
      ownerUserId: null,
      syncStatus: 'local-only',
      prevIv: existing?.iv,
      prevCiphertext: existing?.ciphertext,
      prevPlainContent: existing?.plainContent,
    };

    await database.documents.put(nextRecord);

    if (queue) {
      await database.syncQueue.put({
        id: `document:${record.id}`,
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

export async function toggleStarDocument(
  docId: string,
  database: VeilDocDatabase = db,
): Promise<boolean> {
  let nextStarred = false;
  await database.transaction('rw', database.documents, async () => {
    const existing = await database.documents.get(docId);
    if (!existing) return;
    nextStarred = !existing.starred;
    await database.documents.update(docId, { starred: nextStarred });
  });
  return nextStarred;
}

export async function updateDocumentPageSetup(
  docId: string,
  pageSetup: DocumentPageSetup,
  database: VeilDocDatabase = db,
): Promise<void> {
  await database.documents.update(docId, { pageSetup });
}

export async function softDeleteDocumentCrashSafe(
  docId: string,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction('rw', database.documents, async () => {
    const existing = await database.documents.get(docId);
    if (!existing) return;
    const now = Date.now();
    await database.documents.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
      localVersion: (existing.localVersion ?? 0) + 1,
    });
  });
}

export async function restoreDocumentCrashSafe(
  docId: string,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction('rw', database.documents, async () => {
    const existing = await database.documents.get(docId);
    if (!existing) return;
    const now = Date.now();
    await database.documents.put({
      ...existing,
      deletedAt: null,
      updatedAt: now,
      localVersion: (existing.localVersion ?? 0) + 1,
    });
  });
}

export async function purgeExpiredTrash(
  retentionDays = 7,
  database: VeilDocDatabase = db,
): Promise<number> {
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const expired = await database.documents
    .filter((d) => typeof d.deletedAt === 'number' && d.deletedAt > 0 && d.deletedAt < cutoff)
    .toArray();
  if (expired.length === 0) return 0;

  await database.transaction('rw', database.documents, database.snapshots, async () => {
    for (const doc of expired) {
      await database.documents.delete(doc.id);
      await database.snapshots.where('docId').equals(doc.id).delete();
    }
  });
  return expired.length;
}

export async function saveFolderCrashSafe(
  folder: FolderRecord,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.folders.put(folder);
}

export async function softDeleteFolderCrashSafe(
  folderId: string,
  options?: { queueForSync?: boolean; database?: VeilDocDatabase },
): Promise<void> {
  const database = options?.database ?? db;
  await database.transaction('rw', database.folders, database.documents, async () => {
    const existing = await database.folders.get(folderId);
    if (!existing) return;
    const now = Date.now();
    const affectedDocs = await database.documents.where('folderId').equals(folderId).toArray();
    for (const d of affectedDocs) {
      await database.documents.update(d.id, { folderId: null, updatedAt: now });
    }
    await database.folders.put({ ...existing, deletedAt: now, updatedAt: now });
  });
}
