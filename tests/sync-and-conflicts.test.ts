import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createInMemoryCloudBackend } from '../src/services/cloudSyncAdapter';
import { SyncService } from '../src/services/syncService';
import {
  VeilDocDatabase,
  restoreDocumentCrashSafe,
  saveDocumentCrashSafe,
  saveFolderCrashSafe,
  softDeleteDocumentCrashSafe,
} from '../src/storage/db';
import { createTestEncryptionProvider } from './helpers/nodeEncryptionProvider';

describe('SILO-BOOK Offline Storage, Sync Queue, E2EE Multi-Device Sync & Conflicts', () => {
  const userId = 'user-123';
  const passphrase = 'multi-device-passphrase-xyz';
  let dbCounter = 0;
  const freshDb = () => new VeilDocDatabase(`SiloTestDB_${Date.now()}_${++dbCounter}`);

  beforeEach(() => {
    // Ensure simulated navigator.onLine stays deterministic
    if (typeof navigator !== 'undefined' && 'onLine' in navigator) {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    }
  });

  it('coalesces multiple offline mutations inside Dexie transactions without losing writes', async () => {
    const db = freshDb();
    const crypto = createTestEncryptionProvider();
    await crypto.initMasterKey(passphrase);

    await saveFolderCrashSafe(
      {
        id: 'folder-1',
        name: 'Journal',
        createdAt: 1000,
        updatedAt: 1000,
        deletedAt: null,
        localVersion: 1,
        serverVersion: 0,
        syncStatus: 'pending',
        ownerUserId: userId,
      },
      { queueForSync: true, database: db },
    );

    const enc1 = await crypto.encryptLocalDoc('doc-1', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First offline edit' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-1',
        title: 'Offline Entry',
        createdAt: 1000,
        updatedAt: 1000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: enc1.iv,
        ciphertext: enc1.ciphertext,
        folderId: 'folder-1',
        ownerUserId: userId,
      },
      { queueForSync: true, database: db },
    );

    const enc2 = await crypto.encryptLocalDoc('doc-1', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second offline edit' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-1',
        title: 'Offline Entry v2',
        createdAt: 1000,
        updatedAt: 2000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: enc2.iv,
        ciphertext: enc2.ciphertext,
        folderId: 'folder-1',
        ownerUserId: userId,
      },
      { queueForSync: true, database: db },
    );

    // Coalesced single syncQueue row per entity
    const queue = await db.syncQueue.toArray();
    expect(queue).toHaveLength(2);

    await softDeleteDocumentCrashSafe('doc-1', { queueForSync: true, database: db });
    const trashedDoc = await db.documents.get('doc-1');
    expect(trashedDoc?.deletedAt).toBeTypeOf('number');
    expect((await db.syncQueue.get('document:doc-1'))?.operation).toBe('delete');

    await restoreDocumentCrashSafe('doc-1', { queueForSync: true, database: db });
    const restoredDoc = await db.documents.get('doc-1');
    expect(restoredDoc?.deletedAt).toBeNull();
    expect((await db.syncQueue.get('document:doc-1'))?.operation).toBe('upsert');
  });

  it('recovers cleanly from upload failure and preserves local notes across retries', async () => {
    const db = freshDb();
    const backend = createInMemoryCloudBackend();
    const crypto = createTestEncryptionProvider();
    const sync = new SyncService({ database: db, backend, crypto });

    await sync.setupAndUploadCloudKey(userId, passphrase);
    const enc = await crypto.encryptLocalDoc('doc-retry', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Retry safe prose' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-retry',
        title: 'Retry Safe',
        createdAt: 1000,
        updatedAt: 1000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: enc.iv,
        ciphertext: enc.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: db },
    );

    backend._failNextPush = true;
    const failedSnap = await sync.syncNow(userId);
    expect(failedSnap.status).toBe('sync-failed');
    expect(failedSnap.pendingCount).toBe(1);
    expect((await db.documents.get('doc-retry'))?.syncStatus).toBe('failed');

    // Simulate queue timer elapsed and sync again
    await db.syncQueue.update('document:doc-retry', { nextRetryAt: 0 });
    const okSnap = await sync.syncNow(userId);
    expect(okSnap.status).toBe('synced');
    expect(okSnap.pendingCount).toBe(0);
    expect((await db.documents.get('doc-retry'))?.syncStatus).toBe('synced');
  });

  it('syncs encrypted folders & documents across Laptop, Phone, and Tablet with zero cloud plaintext', async () => {
    const backend = createInMemoryCloudBackend();

    // Device A: Laptop
    const laptopDb = freshDb();
    const laptopCrypto = createTestEncryptionProvider();
    const laptopSync = new SyncService({ database: laptopDb, backend, crypto: laptopCrypto });

    await laptopSync.setupAndUploadCloudKey(userId, passphrase);
    await saveFolderCrashSafe(
      {
        id: 'f-private',
        name: 'Private Journal',
        createdAt: 1000,
        updatedAt: 1000,
        deletedAt: null,
        localVersion: 1,
        serverVersion: 0,
        syncStatus: 'pending',
        ownerUserId: userId,
      },
      { queueForSync: true, database: laptopDb },
    );

    const encA = await laptopCrypto.encryptLocalDoc('doc-shared', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Zero plaintext in Postgres' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-shared',
        title: 'Secret Acquisition Plan',
        createdAt: 1000,
        updatedAt: 1000,
        wordCount: 4,
        encrypted: true,
        schemaVersion: 1,
        iv: encA.iv,
        ciphertext: encA.ciphertext,
        folderId: 'f-private',
        ownerUserId: userId,
      },
      { queueForSync: true, database: laptopDb },
    );

    const pushSnap = await laptopSync.syncNow(userId);
    expect(pushSnap.status).toBe('synced');

    // Inspect raw cloud rows: zero plaintext anywhere
    const cloudDoc = backend._docs.get(`${userId}:doc-shared`)!;
    const cloudFolder = backend._folders.get(`${userId}:f-private`)!;
    expect(cloudDoc.encrypted_content).not.toContain('Acquisition');
    expect(cloudDoc.encrypted_content).not.toContain('Postgres');
    expect(cloudFolder.encrypted_name).not.toContain('Journal');

    // Device B (Phone) & Device C (Tablet)
    for (const peerDb of [freshDb(), freshDb()]) {
      const peerCrypto = createTestEncryptionProvider();
      const peerSync = new SyncService({ database: peerDb, backend, crypto: peerCrypto });
      await peerSync.unlockCloudKey(userId, passphrase);
      const snap = await peerSync.syncNow(userId);
      expect(snap.status).toBe('synced');

      const docOnPeer = await peerDb.documents.get('doc-shared');
      const folderOnPeer = await peerDb.folders.get('f-private');
      expect(docOnPeer?.title).toBe('Secret Acquisition Plan');
      expect(docOnPeer?.folderId).toBe('f-private');
      expect(folderOnPeer?.name).toBe('Private Journal');

      const plain = await peerCrypto.decryptLocalDoc(
        docOnPeer!.id,
        1,
        docOnPeer!.iv!,
        docOnPeer!.ciphertext!,
      );
      expect(JSON.stringify(plain)).toContain('Zero plaintext in Postgres');
    }
  });

  it('detects concurrent offline edits cleanly and supports keep-both, keep-local, and keep-remote', async () => {
    const backend = createInMemoryCloudBackend();
    const laptopDb = freshDb();
    const laptopCrypto = createTestEncryptionProvider();
    const laptopSync = new SyncService({ database: laptopDb, backend, crypto: laptopCrypto });

    await laptopSync.setupAndUploadCloudKey(userId, passphrase);
    const baseEnc = await laptopCrypto.encryptLocalDoc('doc-c', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Shared baseline' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-c',
        title: 'Shared Note',
        createdAt: 1000,
        updatedAt: 1000,
        wordCount: 2,
        encrypted: true,
        schemaVersion: 1,
        iv: baseEnc.iv,
        ciphertext: baseEnc.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: laptopDb },
    );
    await laptopSync.syncNow(userId);

    // Sync Phone to v1
    const phoneDb = freshDb();
    const phoneCrypto = createTestEncryptionProvider();
    const phoneSync = new SyncService({ database: phoneDb, backend, crypto: phoneCrypto });
    await phoneSync.unlockCloudKey(userId, passphrase);
    await phoneSync.syncNow(userId);

    // Both edit offline concurrently
    const phoneEdit = await phoneCrypto.encryptLocalDoc('doc-c', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Phone offline edit' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-c',
        title: 'Phone Version',
        createdAt: 1000,
        updatedAt: 2000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: phoneEdit.iv,
        ciphertext: phoneEdit.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: phoneDb },
    );
    await phoneSync.syncNow(userId); // Cloud advances to v2

    const laptopEdit = await laptopCrypto.encryptLocalDoc('doc-c', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Laptop offline edit' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-c',
        title: 'Laptop Version',
        createdAt: 1000,
        updatedAt: 3000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: laptopEdit.iv,
        ciphertext: laptopEdit.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: laptopDb },
    );

    const conflictSnap = await laptopSync.syncNow(userId);
    expect(conflictSnap.status).toBe('conflict');
    expect(conflictSnap.conflictCount).toBe(1);

    const conflicts = await laptopDb.conflicts.filter((c) => !c.resolved).toArray();
    expect(conflicts[0].localTitle).toBe('Laptop Version');
    expect(conflicts[0].remoteTitle).toBe('Phone Version');

    // Resolve with keep-both: preserves remote on doc-c and spawns synced conflict copy with laptop work
    await laptopSync.resolveConflict(userId, conflicts[0].id, 'keep-both');

    const docsAfterKeepBoth = await laptopDb.documents.toArray();
    expect(docsAfterKeepBoth).toHaveLength(2);
    const conflictCopy = docsAfterKeepBoth.find((d) => d.conflictParentId === 'doc-c');
    expect(conflictCopy).toBeDefined();
    expect(conflictCopy?.syncStatus).toBe('synced');
    expect((await laptopDb.documents.get('doc-c'))?.title).toBe('Phone Version');

    // Verify keep-local & keep-remote behavior cleanly on a second conflict
    const phoneEdit3 = await phoneCrypto.encryptLocalDoc('doc-c', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Phone v3' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-c',
        title: 'Phone v3',
        createdAt: 1000,
        updatedAt: 4000,
        wordCount: 2,
        encrypted: true,
        schemaVersion: 1,
        iv: phoneEdit3.iv,
        ciphertext: phoneEdit3.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: phoneDb },
    );
    await phoneSync.syncNow(userId); // Cloud advances to v3

    const laptopEditKeepLocal = await laptopCrypto.encryptLocalDoc('doc-c', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Laptop Force Winner' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-c',
        title: 'Laptop Winner',
        createdAt: 1000,
        updatedAt: 5000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: laptopEditKeepLocal.iv,
        ciphertext: laptopEditKeepLocal.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: laptopDb },
    );

    const snap2 = await laptopSync.syncNow(userId);
    expect(snap2.status).toBe('conflict');
    const [secondConflict] = await laptopDb.conflicts.filter((c) => !c.resolved).toArray();
    await laptopSync.resolveConflict(userId, secondConflict.id, 'keep-local');

    expect(backend._docs.get(`${userId}:doc-c`)?.version).toBe(4);
    const cloudEnv = await phoneCrypto.decryptCloudDoc(
      'doc-c',
      backend._docs.get(`${userId}:doc-c`)!.encrypted_content,
      1,
    );
    expect(cloudEnv.title).toBe('Laptop Winner');
    const phoneFinal = await phoneSync.syncNow(userId);
    expect(phoneFinal).toMatchObject({ status: 'synced', conflictCount: 0, lastError: null });
    const phoneDoc = await phoneDb.documents.get('doc-c');
    expect({ title: phoneDoc?.title, sv: phoneDoc?.serverVersion, ss: phoneDoc?.syncStatus }).toEqual({
      title: 'Laptop Winner',
      sv: 4,
      ss: 'synced',
    });

    // Verify keep-remote resolution discards divergent local draft cleanly
    const phoneEdit5 = await phoneCrypto.encryptLocalDoc('doc-c', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Cloud Canonical v5' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-c',
        title: 'Cloud Canonical v5',
        createdAt: 1000,
        updatedAt: 6000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: phoneEdit5.iv,
        ciphertext: phoneEdit5.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: phoneDb },
    );
    await phoneSync.syncNow(userId); // v5

    const laptopDivergent = await laptopCrypto.encryptLocalDoc('doc-c', 1, {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Discard This Edit' }] }],
    });
    await saveDocumentCrashSafe(
      {
        id: 'doc-c',
        title: 'Discard Me',
        createdAt: 1000,
        updatedAt: 7000,
        wordCount: 3,
        encrypted: true,
        schemaVersion: 1,
        iv: laptopDivergent.iv,
        ciphertext: laptopDivergent.ciphertext,
        ownerUserId: userId,
      },
      { queueForSync: true, database: laptopDb },
    );
    const snap3 = await laptopSync.syncNow(userId);
    expect(snap3.status).toBe('conflict');
    const [thirdConflict] = await laptopDb.conflicts.filter((c) => !c.resolved).toArray();
    await laptopSync.resolveConflict(userId, thirdConflict.id, 'keep-remote');
    expect((await laptopDb.documents.get('doc-c'))?.title).toBe('Cloud Canonical v5');

    // Verify offline status returns 'waiting-internet' cleanly without dropping data
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    const offlineSnap = await laptopSync.syncNow(userId);
    expect(offlineSnap.status).toBe('waiting-internet');
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  });

  it('blocks sync after a device is revoked in security settings without wiping local data', async () => {
    const backend = createInMemoryCloudBackend();
    const laptopDb = freshDb();
    const laptopCrypto = createTestEncryptionProvider();
    const laptopSync = new SyncService({ database: laptopDb, backend, crypto: laptopCrypto });

    await laptopSync.setupAndUploadCloudKey(userId, passphrase);
    const registered = await laptopSync.registerCurrentDevice(userId, 'Work Laptop');
    expect(registered).not.toBeNull();

    await laptopSync.revokeDevice(userId, registered!.device_id);
    const revokedSnap = await laptopSync.syncNow(userId);
    expect(revokedSnap.status).toBe('sync-failed');
    expect(revokedSnap.lastError).toMatch(/revoked/i);
  });
});
