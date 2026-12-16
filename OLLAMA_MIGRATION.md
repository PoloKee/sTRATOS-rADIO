# Polo AI Radio — Llama / Ollama migration

All Google service code was removed: no Firebase Auth, Firestore, Gmail
API, Google Fonts, Gemini capability, or AI API keys. What replaced it:

| Feature | Before | Now |
| --- | --- | --- |
| AI (track analysis, scheduling, discovery, assistant) | Ollama, default qwen3.5, optional bearer API key | Llama via local Ollama, default `llama3.2`, `OLLAMA_BASE_URL` / `OLLAMA_MODEL` configurable, no API key. If Ollama is unreachable the API returns an honest error — no fake replies. |
| Accounts | Firebase Google sign-in; roles auto-granted by hardcoded email | Email + password in the existing PostgreSQL `users` table. scrypt hashes (node:crypto), 24h HMAC session tokens signed with `AUTH_SECRET`, `/api/auth/register|login|logout|me`, sign-in/create-account dialog in the app. |
| Artist applications & music submissions | Firestore documents + client rules | PostgreSQL `artist_applications` / `music_submissions` tables behind the Express API. Owner-scoped reads, admin-only review, lists poll every 15s instead of realtime snapshots. |
| Form email | Browser Gmail API with the visitor's Google token | Logged to PostgreSQL, then sent by the server over SMTP (nodemailer) when `SMTP_HOST` + `SMTP_FROM` are set. Unconfigured SMTP is reported plainly; nothing is marked sent unless SMTP accepted it. Recipient is fixed server-side (`FORM_RECIPIENT_EMAIL`). |
| Fonts | Google Fonts | System font stacks. |

## First admin (important)

No email address is special anymore — registering with the owner's email
grants nothing. To create the first super admin:

1. Set `AUTH_SECRET` (32+ random characters) and a one-time
   `ADMIN_BOOTSTRAP_TOKEN` in the server environment.
2. Register the owner's account in the app and enter that code in the
   "First-Admin Setup Code" field. It works only while no super admin
   exists.
3. Remove `ADMIN_BOOTSTRAP_TOKEN` from the environment and restart.

Pre-migration user rows have no password hash, so they cannot sign in
until a password is set for them; in practice, register fresh accounts.
There is no password-reset flow yet (it needs working SMTP) — an admin
with database access is the recovery path for now.

## Database migration

Fresh database: `npx drizzle-kit push --config=src/db/drizzle.config.ts`
creates everything. Existing database, run once:

```sql
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash text;
ALTER TABLE email_dispatches RENAME COLUMN gmail_status TO delivery_status;
ALTER TABLE email_dispatches RENAME COLUMN gmail_message_id TO message_id;
-- plus the new artist_applications and music_submissions tables
-- (drizzle-kit push creates them from src/db/schema.ts)
```

Old Firestore artist applications/submissions and Firebase accounts are
not imported automatically; that data stays in the old project unless
exported separately.

## YouTube

YouTube is a Google service. The app never calls a YouTube/Google API and
holds no key, but user-pasted YouTube links still render as embeds
(`youtube.com/embed/...`) and thumbnails (`img.youtube.com`). That user
content feature was kept working deliberately; removing embeds entirely
is an owner decision.

## Run locally

```bash
ollama pull llama3.2
# .env: SQL_*, AUTH_SECRET, optional SMTP_* (see .env.example)
bun install
npx drizzle-kit push --config=src/db/drizzle.config.ts
bun run build
bun run start
```

## Hosting note

This is a long-running Express server with PostgreSQL, local `uploads/`
file writes, and a local Ollama dependency. It does not run as-is on
Cloudflare Workers/Pages: it needs a Node host (or a rewrite to Workers +
a hosted Postgres + R2 for uploads + a reachable Ollama endpoint).
