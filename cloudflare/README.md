# Polo Energy AI Radio on Cloudflare (Workers + D1 + Workers AI)

Deployed 2026-12-17 from the `ollama` branch. The Node/Postgres edition
(`server.ts`) is unchanged in behavior except the security tightening below;
this folder is the Cloudflare-native edition of the same app and API.

## What runs where

| Piece | Node edition | Cloudflare edition |
| --- | --- | --- |
| Frontend | Vite build served by Express | Same Vite build, embedded in the Worker (gzip JS/CSS, resized images) |
| API | Express `server.ts` (77 routes) | `cloudflare/worker.js`, same route paths and response shapes |
| Database | PostgreSQL via Drizzle | D1 database `polo_ai_radio`, JSON document store, seeded with the same synthetic catalog (46 stations, artists, tracks, legal docs, CMS) |
| Auth | Email+password, scrypt, HMAC tokens, `AUTH_SECRET` required | Email+password, PBKDF2 (WebCrypto), HMAC tokens; signing key from `AUTH_SECRET` secret if set, else generated once and kept in D1 |
| First admin | `ADMIN_BOOTSTRAP_TOKEN` env, only while no super_admin | Same, as a Worker secret set by the owner in the dashboard |
| AI | Local Ollama Llama | Workers AI hosted Llama `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, sign-in + 30/hr/user rate limit |
| Uploads | `uploads/` disk | Chunked into D1 (R2 is not enabled on the account), 12 MB/file cap, served at `/uploads/<id>` |
| Email | SMTP when configured, honest 503 otherwise | Dispatches logged in D1; sending honestly reported not configured (no SMTP on Workers) |

## Security tightening (both editions, 2026-12-17)

- Front-page uploads, assistant teach/chat/feedback, AI discover, and email
  dispatches now require sign-in (were anonymous). Public contact forms
  (disputes, inquiries, sync offers) stay public but rate-limited, stored
  only, never published.
- Front-page uploads from non-admins wait for admin featuring; track
  submissions from non-admins enter review (`submitted`), not rotation.
- Public bootstrap/front-page responses strip submitter/collaborator emails;
  email-dispatch responses return only `{id, deliveryStatus}`; moderators
  cannot change account roles.
- No Google/Gemini/Firebase code anywhere. YouTube links pasted by users
  still render as embeds (no API key), as before.

## Not ported from `main` (4bfe333, broadcast studio)

`main`'s Dec 17 broadcast-studio/live-stream work was inspected and NOT
merged: it reintroduces Gmail context/service, hardcoded admin email
addresses, and an ephemeral session-secret fallback, plus WebSocket studio
routes. Porting the studio UI onto this secure base is a separate project;
`main` was not modified.

## Rebuild / redeploy

```bash
bun install --ignore-scripts
bun run build                 # frontend dist/
python3 cloudflare/build-worker.py   # writes cloudflare/worker.deploy.js
# then upload worker.deploy.js as Worker "polo-ai-radio" with bindings
# DB (D1 polo_ai_radio) and AI (Workers AI), workers.dev subdomain on.
```

Owner setup after deploy: in Cloudflare dashboard → Workers →
`polo-ai-radio` → Settings → Variables and Secrets, add
`ADMIN_BOOTSTRAP_TOKEN` (a code only you know), register your account in
the app with that code in the First-Admin Setup Code field, then delete
the secret. Optionally also set `AUTH_SECRET` (32+ random characters).
