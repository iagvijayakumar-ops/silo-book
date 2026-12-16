# SILO-BOOK Security Model & Cryptographic Architecture

This document defines what `silo-book` protects against, how client-side encryption works, and what browser platforms cannot guarantee.

---

## 1. Key Hierarchy

- **Data Encryption Key (DEK)**: Fresh 256-bit cryptographically random key generated in Web Crypto (`crypto.getRandomValues`), imported as a non-extractable `CryptoKey` inside `crypto.worker.ts` for **AES-256-GCM**.
- **Passphrase Key Encryption Key (KEK)**: Derived solely on the client from the user's **Encryption Passphrase** using **Argon2id** (`hash-wasm`, desktop default 64 MiB / 3 iterations; mobile floor 19 MiB / 2 iterations) with a fresh 16-byte random salt, falling back to **PBKDF2-HMAC-SHA256 (>= 600,000 iterations)** if WebAssembly is restricted.
- **Recovery KEK**: Derived from an offline 160-bit Base32 Recovery Key wrapping the same DEK so users can recover encrypted cloud or local vaults without changing every stored document ciphertext.
- **Cloud Independence**: Login credentials (Google OAuth / Supabase password) authenticate **access** to rows via RLS; the **Encryption Passphrase** protects **confidentiality**. Even with full Supabase database read access, plaintext notes cannot be recovered without the Encryption Passphrase or Recovery Key.

---

## 2. Encryption & Integrity Controls

- **Authenticated Encryption**: AES-256-GCM via native browser `SubtleCrypto`.
- **Fresh 96-bit IV per Write**: Every local document write and every cloud push generates a fresh random 12-byte IV (`crypto.getRandomValues`).
- **Additional Authenticated Data (AAD)**:
  - Local records bind `doc:<docId>:v<schemaVersion>` and `personal-dict:v1`.
  - Cloud documents bind `silo-cloud-doc:<docId>:v<schemaVersion>`.
  - Cloud folders bind `silo-cloud-folder:<folderId>:v1`.
  This prevents server-side or local record-swapping attacks.
- **Strict Separation**: Never sends `SUPABASE_SERVICE_ROLE_KEY`, passphrases, Recovery Keys, or plaintext notes to Supabase.
- **Database Access Control**: Supabase RLS (`auth.uid() = user_id`) enforces strict per-user isolation on `user_encryption_keys`, `folders`, `documents`, and `user_devices`, paired with input-length and integer constraints inside `001_silo_book_sync.sql`.

---

## 3. Honest Threat Model & Limitations

1. **OS Screenshots, Malware & Cameras**: No browser web application can block OS-level screen capture, malicious browser extensions, physical cameras, or keyloggers. While **Screen Shield** is active, casual bystanders (and accidental screenshots) see obfuscated glyphs rather than readable prose, while live plaintext still exists inside the unlocked ProseMirror DOM for native cursor/IME fidelity.
2. **Unlocked Device Inspection**: Anyone with physical access to an unlocked tab can open browser DevTools until **Lock Vault** engages (which unmounts the editor DOM and wipes worker keys from memory).
3. **Passphrase Loss**: Because the server never stores your Encryption Passphrase or unencrypted Recovery Key, losing both permanently renders encrypted notes unrecoverable.
4. **Metadata Visibility**: While document titles, bodies, and folder names are encrypted, the cloud database necessarily observes account identity (`user_id`), row counts, approximate ciphertext byte sizes, timestamps (`updated_at`), and registered device metadata (`user_devices`) required for RLS and multi-device sync.
5. **Safari Browser-Tab Eviction**: Standard Safari tabs may evict script-written IndexedDB after 7 days of inactivity. Installing `silo-book` as a Home Screen/Dock PWA, syncing to an encrypted account, and exporting `.privdoc` backups mitigates local browser eviction.
