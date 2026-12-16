# Supabase & Google OAuth Setup Guide (`silo-book`)

Follow these steps to enable optional cloud authentication and end-to-end encrypted multi-device synchronization.

---

## 1. Create a Supabase Project

1. Sign in at [supabase.com](https://supabase.com) and create a new project.
2. Open **Project Settings → API** and copy:
   - **Project URL** (`https://<your-project-ref>.supabase.co`)
   - **anon / public key** (`eyJ...`)
   > Never place `service_role` keys in client `.env` or frontend code.

---

## 2. Run Database Migration & RLS Policies

1. Open **SQL Editor** in your Supabase Dashboard.
2. Paste and execute the contents of [`supabase/migrations/001_silo_book_sync.sql`](../supabase/migrations/001_silo_book_sync.sql).
3. Verify the following tables and RPCs exist in `public`:
   - `user_encryption_keys` (wrapped DEK headers & KDF metadata)
   - `folders` (encrypted folder names, optimistic version, soft-delete timestamp)
   - `documents` (encrypted document payloads, optimistic version, soft-delete timestamp)
   - `user_devices` (connected device tracking & revocation timestamps)
   - `push_encrypted_document(...)` and `push_encrypted_folder(...)` RPC functions (`SECURITY INVOKER`)

All tables enforce Row Level Security (`auth.uid() = user_id`), ensuring authenticated users can only read or mutate their own encrypted records.

---

## 3. Configure Email Authentication & Recovery

1. Navigate to **Authentication → Providers → Email**.
2. Keep **Confirm email** enabled so email sign-ups verify ownership before cloud sync unlocks.
3. Under **Authentication → URL Configuration**:
   - **Site URL**: Your production or preview URL (for example `http://localhost:3000/`).
   - **Redirect URLs**: Add every environment origin you run `silo-book` from:
     - `http://localhost:3000/`
     - Your deployed HTTPS origin (e.g., `https://your-app.example.com/`)

Password reset links use Supabase's recovery flow and automatically open the password-update view inside `silo-book`.

---

## 4. Configure Google OAuth

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), configure an **OAuth consent screen** and create an **OAuth 2.0 Client ID (Web application)**.
2. Add your Supabase callback URI to **Authorized redirect URIs**:
   ```text
   https://<your-project-ref>.supabase.co/auth/v1/callback
   ```
3. Copy the Google **Client ID** and **Client Secret** into **Supabase → Authentication → Providers → Google** and enable the provider.

---

## 5. Set Environment Variables

Create a `.env` file (or configure your hosting Secrets panel) using `.env.example`:

```bash
VITE_SUPABASE_URL="https://<your-project-ref>.supabase.co"
VITE_SUPABASE_ANON_KEY="your-public-anon-key"
```

Restart the dev server (`npm run dev`) or rebuild (`npm run build`) after setting environment variables.

---

## 6. First-Time User Flow

1. Open **Sign In** → continue with Google or Email/Password.
2. Create an **Encryption Passphrase** (separate from your login password) and download your **Recovery Key**.
3. If you already wrote notes in Guest Mode, `silo-book` will ask whether you want to encrypt and link those local notes to your account or keep them device-only.
4. On any second device, sign in with the same account and enter your **Encryption Passphrase** to unlock and sync your encrypted library.
