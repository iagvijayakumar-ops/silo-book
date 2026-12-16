# SILO-BOOK System Architecture

`silo-book` separates live editing latency (<16 ms main-thread target), off-thread cryptography/font shuffling, local durable IndexedDB persistence, and optional zero-knowledge cloud sync.

---

## High-Level Data Flow

```text
+-------------------------------------------------------------------+
| Main Thread (React 19 + Tiptap v3 / ProseMirror + Screen Shield)  |
| - Clean canonical plaintext inside ProseMirror EditorState        |
| - PrivacyPlugin (4 rotated shuffled FontFaces + Caret Window)     |
| - Offline Autocorrect (Fast-Path + SymSpell + nspell)             |
| - Debounced Autosave (1.2s idle / 5s max-wait)                    |
+------------------------+------------------------------------------+
                         | postMessage (structured payloads)
                         v
+-------------------------------------------------------------------+
| Dedicated Web Worker (src/workers/crypto.worker.ts)               |
| - Non-extractable AES-256-GCM Master Key in volatile RAM          |
| - Argon2id (hash-wasm) / PBKDF2-SHA256 (600k+) key wrapping       |
| - Encrypts/decrypts local IndexedDB records & cloud envelopes     |
+------------------------+------------------------------------------+
                         |
                         v
+-------------------------------------------------------------------+
| Local Storage Layer (Dexie.js v4 IndexedDB v3 + Workbox PWA)      |
| - documents: encrypted payload + prev slot + soft-delete + ver    |
| - folders: metadata + soft-delete + version                       |
| - syncQueue: coalesced per-entity queue ('document:<id>')         |
| - conflicts: local vs. remote decrypted comparison snapshots      |
| - deviceMeta / syncState / vaultMeta                              |
+------------------------+------------------------------------------+
                         | HTTPS (Bearer JWT) via CloudSyncBackend
                         | (Only when signed in, key unlocked & online)
                         v
+-------------------------------------------------------------------+
| Supabase PostgreSQL + Auth (Optional)                             |
| - Auth: Google OAuth + Email/Password + Recovery                  |
| - user_encryption_keys: wrapped DEK header (never raw DEK/pass)   |
| - documents / folders: opaque AES-256-GCM ciphertexts only        |
| - push_encrypted_document/folder: optimistic concurrency RPCs     |
| - user_devices: per-device heartbeat + revocation enforcement     |
+-------------------------------------------------------------------+
```

---

## IndexedDB v3 Schema & Crash Safety

Defined in `src/storage/db.ts`:

- **Two-Slot Crash Safety**: `saveDocumentCrashSafe` keeps `prevIv` / `prevCiphertext` (or `prevPlainContent`) alongside the active write slot inside a single Dexie read-write transaction.
- **Transactional Queue Coalescing**: Every local save, rename, folder move, soft-delete, or restore atomically updates both the entity record and its `syncQueue` entry (`document:<id>` or `folder:<id>`), ensuring offline edits coalesce cleanly and survive abrupt tab closes.
- **Soft-Delete Tombstones**: Deleted documents move to **Trash** (`deletedAt` timestamp) so deletions sync across devices without orphaned ghost recreations; users can restore notes or permanently purge them locally.

---

## Sync Engine & Conflict Resolution

Implemented in `src/services/syncService.ts` and `supabase/migrations/001_silo_book_sync.sql`:

1. **Key Gate**: Sync refuses to push plaintext. If an authenticated session is active without an unlocked Master Key, status transitions to `key-locked` and prompts passphrase unlock.
2. **Device Heartbeat & Revocation Check**: Registers/updates `user_devices`; if `revoked_at` is set on the server, sync halts cleanly with an explicit warning without destroying local notes.
3. **Push Phase**: Flushes queued folders first, then documents via `push_encrypted_document` / `push_encrypted_folder` with `expected_version`. Failures schedule bounded exponential backoff retries (2s -> 60s max).
4. **Conflict Detection**: If another device incremented `version` while this device was offline, the server returns `{ status: 'conflict', server_row }`. Identical content fast-forwards cleanly; divergent content writes an unresolved record into `db.conflicts` with no data overwritten.
5. **User Conflict Resolution**:
   - **Keep Cloud Version**: Adopts remote version locally.
   - **Keep Local Version**: Bumps `expectedVersion` to remote version + 1 and re-queues local work.
   - **Keep Both**: Adopts remote on primary document ID and creates a synced **Conflict Copy** preserving the local edit.
6. **Pull Phase**: Fetches records updated since `syncState.lastPullAt`, decrypts inside the Web Worker, updates local IndexedDB unless dirty, and advances the sync cursor only after server acknowledgment.
