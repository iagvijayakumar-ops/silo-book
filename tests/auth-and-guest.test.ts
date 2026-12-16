import 'fake-indexeddb/auto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/services/authService';
import { createInMemoryCloudBackend } from '../src/services/cloudSyncAdapter';
import { SyncService } from '../src/services/syncService';
import { VeilDocDatabase, saveDocumentCrashSafe, saveFolderCrashSafe } from '../src/storage/db';
import { createTestEncryptionProvider } from './helpers/nodeEncryptionProvider';

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx|css)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

describe('SILO-BOOK Authentication, Guest Mode, Consented Migration & Security Hygiene', () => {
  it('operates 100% locally in Guest Mode with zero cloud requests', async () => {
    const db = new VeilDocDatabase(`SiloGuestDB_${Date.now()}`);
    const auth = new AuthService(null);
    const backend = createInMemoryCloudBackend();
    const sync = new SyncService({
      database: db,
      backend,
      crypto: createTestEncryptionProvider(),
    });

    expect(auth.isAvailable()).toBe(false);
    const restored = await auth.restoreSession();
    expect(restored.ok).toBe(true);
    expect(restored.data).toBeNull();

    await saveDocumentCrashSafe(
      {
        id: 'guest-doc-1',
        title: 'Local Diary Entry',
        createdAt: 1000,
        updatedAt: 1000,
        wordCount: 5,
        encrypted: false,
        schemaVersion: 1,
        plainContent: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Offline only note' }] }],
        },
        ownerUserId: null,
      },
      { queueForSync: false, database: db },
    );

    const status = await sync.syncNow(null);
    expect(status.status).toBe('local-only');
    expect(backend._docs.size).toBe(0);
    expect((await db.syncQueue.toArray()).length).toBe(0);
  });

  it('validates email auth inputs, handles Google OAuth & password recovery cleanly', async () => {
    const mockAuth = {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      signInWithOAuth: vi.fn().mockResolvedValue({ data: {}, error: null }),
      signUp: vi.fn().mockResolvedValue({
        data: { user: { id: 'u-1', email: 'user@example.com' }, session: null },
        error: null,
      }),
      signInWithPassword: vi.fn().mockResolvedValue({
        data: { user: null, session: null },
        error: { message: 'Email not confirmed' },
      }),
      resend: vi.fn().mockResolvedValue({ data: {}, error: null }),
      resetPasswordForEmail: vi.fn().mockResolvedValue({ data: {}, error: null }),
      updateUser: vi.fn().mockResolvedValue({ data: {}, error: null }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    };
    const fakeClient = { auth: mockAuth } as unknown as SupabaseClient;
    const auth = new AuthService(fakeClient);

    const badSignup = await auth.signUpWithEmail('invalid-email', '123');
    expect(badSignup.ok).toBe(false);

    const okSignup = await auth.signUpWithEmail('user@example.com', 'StrongPass123!');
    expect(okSignup.ok).toBe(true);
    expect(okSignup.needsEmailConfirmation).toBe(true);

    const unconfirmedLogin = await auth.signInWithEmail('user@example.com', 'StrongPass123!');
    expect(unconfirmedLogin.ok).toBe(false);
    expect(unconfirmedLogin.error).toContain('Verify your email');

    const googleRes = await auth.signInWithGoogle();
    expect(googleRes.ok).toBe(true);
    expect(mockAuth.signInWithOAuth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'google' }),
    );

    const resetRes = await auth.sendPasswordReset('user@example.com');
    expect(resetRes.ok).toBe(true);

    const shortNewPw = await auth.updatePassword('1234');
    expect(shortNewPw.ok).toBe(false);

    const goodNewPw = await auth.updatePassword('BrandNewSecret123!');
    expect(goodNewPw.ok).toBe(true);
  });

  it('encrypts and migrates unowned guest notes only when user explicitly consents', async () => {
    const db = new VeilDocDatabase(`SiloMigrationDB_${Date.now()}`);
    const backend = createInMemoryCloudBackend();
    const crypto = createTestEncryptionProvider();
    const sync = new SyncService({ database: db, backend, crypto });

    await saveFolderCrashSafe(
      {
        id: 'guest-folder',
        name: 'Travel Plans',
        createdAt: 1000,
        updatedAt: 1000,
        deletedAt: null,
        localVersion: 1,
        serverVersion: 0,
        syncStatus: 'local-only',
        ownerUserId: null,
      },
      { queueForSync: false, database: db },
    );

    await saveDocumentCrashSafe(
      {
        id: 'guest-note',
        title: 'Kyoto Itinerary',
        createdAt: 1000,
        updatedAt: 1000,
        wordCount: 3,
        encrypted: false,
        schemaVersion: 1,
        plainContent: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Fushimi Inari morning' }] }],
        },
        folderId: 'guest-folder',
        ownerUserId: null,
      },
      { queueForSync: false, database: db },
    );

    const summary = await sync.inspectGuestDataForMigration();
    expect(summary).toEqual({ guestDocCount: 1, guestFolderCount: 1 });

    // Must refuse unencrypted upload before key setup
    await expect(sync.migrateGuestDataToAccount('user-999')).rejects.toThrow();

    await sync.setupAndUploadCloudKey('user-999', 'migration-passphrase-1');
    const migratedCount = await sync.migrateGuestDataToAccount('user-999');
    expect(migratedCount).toBe(2);

    const localNoteAfter = await db.documents.get('guest-note');
    expect(localNoteAfter?.encrypted).toBe(true);
    expect(localNoteAfter?.plainContent).toBeUndefined();
    expect(localNoteAfter?.ownerUserId).toBe('user-999');

    const finalSnap = await sync.syncNow('user-999');
    expect(finalSnap.status).toBe('synced');
    expect(backend._docs.get('user-999:guest-note')).toBeDefined();
    expect(backend._folders.get('user-999:guest-folder')).toBeDefined();
  });

  it('contains zero service-role keys, AI API SDK imports, or client secrets in src/', () => {
    const files = collectSourceFiles(join(process.cwd(), 'src'));
    expect(files.length).toBeGreaterThan(5);

    const forbiddenPatterns = [
      /SUPABASE_SERVICE_ROLE_KEY/,
      /@google\/genai/,
      /OPENAI_API_KEY/,
      /ANTHROPIC_API_KEY/,
      /dangerouslySetInnerHTML/,
    ];

    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      for (const pattern of forbiddenPatterns) {
        expect(content, `Forbidden pattern ${pattern} found in ${file}`).not.toMatch(pattern);
      }
    }
  });
});
