# silo-book — *Your world. Your words.*

An offline-first, zero-knowledge, AI-free privacy digital notebook combining real-time shoulder-surfing visual protection with AES-256-GCM local storage and optional end-to-end encrypted multi-device synchronization.

---

## Core Principles

1. **Offline-First & Local-Immediately**: Every edit saves atomically into IndexedDB (via Dexie.js) before any network sync is attempted.
2. **Optional Accounts (Guest Mode Always Works)**: Start writing without signing in. Supabase authentication adds cross-device encrypted sync, never a login gate.
3. **True End-to-End Encryption (E2EE)**: Document titles, rich-text JSON, and folder names are encrypted inside a Web Worker with AES-256-GCM using a key derived from your **Encryption Passphrase** (Argon2id via WebAssembly, with PBKDF2-HMAC-SHA256 fallback) *before* leaving the device.
4. **Decoupled Real-Time Screen Shield**: Uses Approach 4B rotated shuffled WebFonts, an `Intl.Segmenter` Caret Focus Window, Soft Blur/Uniform Mask fallbacks, and Clipboard Guard without mutating editor state or breaking IME/undo history.
5. **100% AI-Free**: Deterministic client-side autocomplete/autocorrect (Fast-Path Map + SymSpell + `nspell`) runs locally with zero AI APIs or telemetry.

---

## Quick Start (Local Development)

```bash
npm install
cp .env.example .env
npm run dev
```

Without Supabase variables set, `silo-book` launches cleanly in **Guest / Local-Only Mode** with full rich-text editing, Screen Shield, offline spellcheck/autocorrect, `.privdoc` encrypted backup export/import, PDF/TXT export, and optional local Vault Lock.

To enable optional Google OAuth, Email Auth, and Multi-Device Encrypted Sync, follow [`docs/SUPABASE_SETUP.md`](./docs/SUPABASE_SETUP.md).

---

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite development server on port 3000 |
| `npm run build` | Build production PWA bundle (`dist/`) |
| `npm run lint` | Run TypeScript typecheck (`tsc --noEmit`) |
| `npm test` | Run automated Vitest cryptography, sync, conflict & auth suites |

---

## Documentation Index

- [`docs/SUPABASE_SETUP.md`](./docs/SUPABASE_SETUP.md) — Setting up Supabase Auth, PostgreSQL schema, RLS policies, and Google OAuth.
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — Execution layers, IndexedDB v3 schema, durable sync queue, and conflict flow.
- [`docs/SECURITY.md`](./docs/SECURITY.md) — Key hierarchy, AEAD/AAD parameters, threat model, and browser security boundaries.
