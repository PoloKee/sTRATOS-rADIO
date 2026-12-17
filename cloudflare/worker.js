// Polo Energy AI Radio — Cloudflare Workers edition (2026-12-17).
// Same API surface as the Express/Postgres server (server.ts, ollama branch),
// reimplemented for Workers + D1 + Workers AI (Llama). No Google/Gemini/
// Firebase code. Differences from the Node edition, by design:
//  - Passwords: PBKDF2-SHA256 via WebCrypto (Workers has no scrypt).
//  - Sessions: HMAC-SHA256 tokens. Signing key = AUTH_SECRET secret if set
//    (>=32 chars), otherwise a random key generated once and kept in D1 so
//    auth works without any secret in code or chat. Setting AUTH_SECRET in
//    the Cloudflare dashboard overrides it (and invalidates old tokens).
//  - First super_admin: only via ADMIN_BOOTSTRAP_TOKEN secret set by the
//    owner in Cloudflare settings, while no super_admin exists. No email
//    address ever grants a role.
//  - Uploads: media bytes chunked into D1 (R2 is not enabled on the
//    account); capped at 12 MB per file. Served from /uploads/<id>.
//  - Email: dispatches are stored; sending reports honestly as not
//    configured (no SMTP on Workers). Nothing is marked sent.
//  - AI: Workers AI Llama (@cf/meta/llama-3.3-70b-instruct-fp8-fast),
//    sign-in required + per-user rate limit on every AI endpoint.
//  - Anonymous publishing is closed: front-page uploads and assistant
//    teaching require sign-in; public contact forms are rate-limited and
//    stored only (never published, never emailed automatically).
// __SEED__ and __ASSETS__ are injected at deploy time by build script.

async function gunzipB64(b64) {
  const bin = atob(b64.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return JSON.parse(await new Response(stream).text());
}
let seedPromise = null, assetsPromise = null;
function getSeed() { if (!seedPromise) seedPromise = gunzipB64("__SEED_GZ__"); return seedPromise; }
function getAssets() { if (!assetsPromise) assetsPromise = gunzipB64("__ASSETS_GZ__"); return assetsPromise; }
const AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const ADMIN_ROLES = ["super_admin", "admin", "moderator"];

// ---------- small helpers ----------
const enc = new TextEncoder();
const dec = new TextDecoder();
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
const err = (msg, status = 400) => json({ error: msg }, status);
function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(str) {
  const pad = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}
const nowIso = () => new Date().toISOString();
function slugify(s) {
  return String(s || "item").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "item";
}
function isSafeUrl(url) {
  if (!url) return true;
  if (url.startsWith("/src/assets/") || url.startsWith("/uploads/") || url.startsWith("data:audio/") || url.startsWith("data:image/")) return true;
  try {
    const p = new URL(url);
    return p.protocol === "https:" || p.protocol === "http:";
  } catch { return false; }
}
function youtubeId(url) {
  if (!url) return null;
  const m = String(url).trim().match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/) || String(url).trim().match(/^([A-Za-z0-9_-]{11})$/);
  return m ? m[1] : null;
}

// ---------- D1 document store ----------
let schemaReady = null;
async function ensureSchema(env) {
  if (!schemaReady) {
    schemaReady = (async () => {
      await env.DB.batch([
        env.DB.prepare("CREATE TABLE IF NOT EXISTS docs (collection TEXT NOT NULL, id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (collection, id))"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, content_type TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL)"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS media_chunks (id TEXT NOT NULL, idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY (id, idx))"),
        env.DB.prepare("CREATE TABLE IF NOT EXISTS rate (k TEXT PRIMARY KEY, count INTEGER NOT NULL, window_start INTEGER NOT NULL)"),
      ]);
      const row = await env.DB.prepare("SELECT COUNT(*) AS c FROM docs WHERE collection='stations'").first();
      if (!row || row.c === 0) {
        const stmts = [];
        for (const [collection, rows] of Object.entries(await getSeed())) {
          for (const r of rows) {
            const data = { createdAt: nowIso(), ...defaultsFor(collection), ...r };
            stmts.push(env.DB.prepare("INSERT OR IGNORE INTO docs (collection,id,data) VALUES (?,?,?)").bind(collection, r.id, JSON.stringify(data)));
          }
        }
        for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
      }
    })().catch((e) => { schemaReady = null; throw e; });
  }
  await schemaReady;
}
function defaultsFor(collection) {
  const base = {
    stations: { status: "live", customFieldsJson: "{}", fieldsLocked: false, submissionEligible: true, featured: false, trending: false },
    artists: { verified: false, featured: false, artistOfTheWeek: false, artistOfTheMonth: false, isNewlyEmerged: false, followersCount: 0, monthlyListeners: 0 },
    producers: { verified: false, featured: false, beatsCount: 0, radioPlacements: 0, openForCollab: true },
    tracks: { submissionStatus: "broadcasting", playsCount: 0, favoritesCount: 0, explicit: false, isPremiere: false, isEditorPick: false, isPromoted: false, language: "English", durationSec: 210, bpm: 120, musicalKey: "Am" },
    playlists: { trackIds: "[]", isCurated: false },
    awardsNominees: { votesCount: 0, finalist: true },
    communityPosts: { likesCount: 0, isSponsored: false },
    frontpageUploads: { playsCount: 0, featuredOnFrontPage: false, visualType: "image" },
    assistantKnowledge: { usageCount: 0, confidenceScore: 90, source: "seeded" },
    promotionalItems: { isActive: true, displayOrder: 0 },
    stationFieldRegistry: { isCore: false, showOnHomepage: false, displayOrder: 0 },
  };
  return base[collection] || {};
}
async function listDocs(env, collection) {
  const { results } = await env.DB.prepare("SELECT data FROM docs WHERE collection=? ORDER BY id ASC").bind(collection).all();
  return results.map((r) => JSON.parse(r.data));
}
async function getDoc(env, collection, id) {
  const row = await env.DB.prepare("SELECT data FROM docs WHERE collection=? AND id=?").bind(collection, id).first();
  return row ? JSON.parse(row.data) : null;
}
async function nextId(env, collection) {
  const key = "seq:" + collection;
  const row = await env.DB.prepare(
    "INSERT INTO kv (k,v) VALUES (?, '1') ON CONFLICT(k) DO UPDATE SET v = CAST(v AS INTEGER) + 1 RETURNING v"
  ).bind(key).first();
  let id = parseInt(row.v, 10);
  const max = await env.DB.prepare("SELECT COALESCE(MAX(id),0) AS m FROM docs WHERE collection=?").bind(collection).first();
  if (id <= max.m) {
    id = max.m + 1;
    await env.DB.prepare("UPDATE kv SET v=? WHERE k=?").bind(String(id), key).run();
  }
  return id;
}
async function insertDoc(env, collection, data) {
  const id = await nextId(env, collection);
  const row = { id, createdAt: nowIso(), ...defaultsFor(collection), ...data, id };
  await env.DB.prepare("INSERT INTO docs (collection,id,data) VALUES (?,?,?)").bind(collection, id, JSON.stringify(row)).run();
  return row;
}
async function updateDoc(env, collection, id, patch) {
  const existing = await getDoc(env, collection, id);
  if (!existing) return null;
  const row = { ...existing, ...patch, id: existing.id, updatedAt: nowIso() };
  await env.DB.prepare("UPDATE docs SET data=? WHERE collection=? AND id=?").bind(JSON.stringify(row), collection, id).run();
  return row;
}
async function deleteDoc(env, collection, id) {
  const res = await env.DB.prepare("DELETE FROM docs WHERE collection=? AND id=?").bind(collection, id).run();
  return res.meta.changes > 0;
}
async function kvGet(env, k) {
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first();
  return row ? row.v : null;
}
async function kvSet(env, k, v) {
  await env.DB.prepare("INSERT INTO kv (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run();
}
async function rateLimited(env, key, limit, windowMs) {
  const now = Date.now();
  const row = await env.DB.prepare("SELECT count, window_start FROM rate WHERE k=?").bind(key).first();
  if (!row || now - row.window_start > windowMs) {
    await env.DB.prepare("INSERT INTO rate (k,count,window_start) VALUES (?,1,?) ON CONFLICT(k) DO UPDATE SET count=1, window_start=excluded.window_start").bind(key, now).run();
    return false;
  }
  const count = row.count + 1;
  await env.DB.prepare("UPDATE rate SET count=? WHERE k=?").bind(count, key).run();
  return count > limit;
}

// ---------- auth ----------
async function signingKey(env) {
  if (env.AUTH_SECRET && env.AUTH_SECRET.trim().length >= 32) return env.AUTH_SECRET.trim();
  let key = await kvGet(env, "session_signing_key");
  if (!key) {
    key = b64url(crypto.getRandomValues(new Uint8Array(48)));
    await kvSet(env, "session_signing_key", key);
  }
  return key;
}
async function hmac(env, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(await signingKey(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}
async function signToken(env, uid) {
  const payload = b64url(enc.encode(JSON.stringify({ uid, iat: Date.now(), exp: Date.now() + 24 * 3600 * 1000 })));
  return payload + "." + b64url(await hmac(env, payload));
}
async function verifyToken(env, token) {
  try {
    const [payload, sig] = String(token || "").split(".");
    if (!payload || !sig) return null;
    const expected = b64url(await hmac(env, payload));
    if (!timingSafeEqual(sig, expected)) return null;
    const data = JSON.parse(dec.decode(b64urlDecode(payload)));
    if (!data.uid || data.exp < Date.now()) return null;
    return data;
  } catch { return null; }
}
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256));
  return "pbkdf2$100000$" + b64url(salt) + "$" + b64url(bits);
}
async function verifyPassword(password, stored) {
  try {
    const [scheme, iter, saltB64, hashB64] = String(stored || "").split("$");
    if (scheme !== "pbkdf2") return false;
    const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: b64urlDecode(saltB64), iterations: parseInt(iter, 10), hash: "SHA-256" }, key, 256));
    return timingSafeEqual(b64url(bits), hashB64);
  } catch { return false; }
}
function publicUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return rest;
}
async function currentUser(env, req) {
  const auth = req.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : null;
  if (!token) return null;
  const payload = await verifyToken(env, token);
  if (!payload) return null;
  const users = await listDocs(env, "users");
  const user = users.find((u) => u.uid === payload.uid);
  if (!user || user.suspended) return null;
  return user;
}
const isAdmin = (u) => u && ADMIN_ROLES.includes(u.role);

// ---------- media (chunked in D1; R2 not enabled) ----------
async function storeDataUrl(env, dataUrl, maxBytes) {
  const m = String(dataUrl).match(/^data:([\w/+.-]+);base64,(.+)$/s);
  if (!m) return null;
  const bin = atob(m[2]);
  if (bin.length > maxBytes) throw new Error("File is too large for this deployment (12 MB max per file).");
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO media (id,content_type,size,created_at) VALUES (?,?,?,?)")
    .bind(id, m[1], bytes.length, nowIso()).run();
  const CHUNK = 800 * 1024;
  const stmts = [];
  for (let i = 0, idx = 0; i < bytes.length; i += CHUNK, idx++) {
    stmts.push(env.DB.prepare("INSERT INTO media_chunks (id,idx,data) VALUES (?,?,?)").bind(id, idx, bytes.slice(i, i + CHUNK)));
  }
  for (let i = 0; i < stmts.length; i += 20) await env.DB.batch(stmts.slice(i, i + 20));
  return "/uploads/" + id;
}
async function serveMedia(env, id) {
  const meta = await env.DB.prepare("SELECT content_type, size FROM media WHERE id=?").bind(id).first();
  if (!meta) return err("Not found.", 404);
  const { results } = await env.DB.prepare("SELECT data FROM media_chunks WHERE id=? ORDER BY idx ASC").bind(id).all();
  const out = new Uint8Array(meta.size);
  let off = 0;
  for (const r of results) {
    const chunk = new Uint8Array(r.data);
    out.set(chunk, off);
    off += chunk.length;
  }
  return new Response(out, { headers: { "content-type": meta.content_type, "cache-control": "public, max-age=86400" } });
}
async function resolveMediaField(env, value, kind) {
  if (!value) return null;
  const v = String(value).trim();
  if (v.startsWith("data:")) return storeDataUrl(env, v, 12 * 1024 * 1024);
  if (!isSafeUrl(v)) throw new Error("Invalid " + kind + " URL format.");
  return v;
}

// ---------- AI (Workers AI Llama) ----------
async function aiChat(env, system, user, maxTokens = 900) {
  if (!env.AI) throw new Error("Hosted Llama (Workers AI) is not bound on this deployment.");
  const res = await env.AI.run(AI_MODEL, {
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    max_tokens: maxTokens,
  });
  const text = res && (res.response || res.result || "");
  if (!text) throw new Error("Hosted Llama returned an empty response.");
  return String(text).trim();
}
function parseAiJson(text) {
  const m = String(text).match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

// ---------- generic create validation ----------
const DROP_KEYS = new Set(["id", "passwordHash", "role", "verified", "suspended", "uid", "submittedByUid", "submittedByEmail", "userUid", "senderUid", "authorUid", "createdByUid", "actorUid", "actorEmail", "isCurated", "featuredOnFrontPage", "playsCount", "favoritesCount", "likesCount", "votesCount"]);
function sanitizeBody(body) {
  const out = {};
  for (const [k, v] of Object.entries(body || {})) {
    if (DROP_KEYS.has(k)) continue;
    if (typeof v === "string") out[k] = v.slice(0, 20000);
    else if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    else if (typeof v === "boolean" || v === null) out[k] = v;
    else if (Array.isArray(v)) out[k] = JSON.stringify(v).slice(0, 20000);
    else if (typeof v === "object") out[k] = JSON.stringify(v).slice(0, 20000);
  }
  return out;
}
function requireFields(body, fields) {
  return fields.every((f) => body[f] !== undefined && body[f] !== null && String(body[f]).trim().length >= 2);
}
function stripEmails(rows, admin) {
  if (admin) return rows;
  return rows.map((r) => ({ ...r, submittedByEmail: null, submittedByUid: null, collaboratorEmail: null, createdByEmail: null }));
}

// route table for simple creates: [path, collection, responseKey, required, authLevel]
const CREATES = [
  ["/api/artist-applications", "artistApplications", "application", ["stageName", "legalName", "primaryGenres", "region", "bio", "legalSignature"], "auth", { status: "pending_review" }],
  ["/api/music-submissions", "musicSubmissions", "submission", ["title", "artistName", "genre"], "auth", { status: "submitted" }],
  ["/api/playlists", "playlists", "playlist", ["name"], "auth", {}],
  ["/api/artists", "artists", "artist", ["name", "bio", "genres"], "auth", {}],
  ["/api/producers", "producers", "producer", ["name", "bio", "specialties", "dawTools"], "auth", {}],
  ["/api/disputes", "copyrightDisputes", "dispute", ["claimantName", "claimantEmail"], "public", { status: "open" }],
  ["/api/inquiries", "networkInquiries", "inquiry", ["name", "email", "topic", "message"], "public", { status: "new" }],
  ["/api/sync-offers", "syncLicensingOffers", "syncOffer", ["buyerName", "buyerEmail"], "public", { status: "pending" }],
  ["/api/collab-requests", "collabRequests", "collabRequest", ["senderName", "projectTitle", "message"], "auth", { status: "pending" }],
  ["/api/community", "communityPosts", "post", ["postType", "title", "body"], "auth", {}],
  ["/api/promotions", "promotions", "promotion", ["artistName", "packageType"], "auth", { status: "pending_review" }],
];
// admin generic: segment -> collection, responseKey
const ADMIN_COLLECTIONS = {
  tracks: ["tracks", "track"], stations: ["stations", "station"], users: ["users", "user"],
  promotions: ["promotions", "promotion"], schedules: ["broadcastSchedules", "schedule"],
  disputes: ["copyrightDisputes", "dispute"], inquiries: ["networkInquiries", "inquiry"],
  "sync-offers": ["syncLicensingOffers", "syncOffer"], premieres: ["premiereRequests", "premiere"],
  promos: ["promotionalItems", "promo"], "field-registry": ["stationFieldRegistry", "field"],
  "station-templates": ["stationTemplates", "template"], artists: ["artists", "artist"],
  "frontpage-uploads": ["frontpageUploads", "upload"], producers: ["producers", "producer"],
  community: ["communityPosts", "post"], awards: ["awardsNominees", "nominee"],
  "artist-applications": ["artistApplications", "application"],
};

async function siteConfig(env) {
  const rows = await listDocs(env, "siteSettings");
  const row = rows.find((r) => r.settingKey === "global_cms");
  try { return row ? JSON.parse(row.configJson) : {}; } catch { return {}; }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    const method = req.method;
    const ip = req.headers.get("cf-connecting-ip") || "unknown";
    try {
      // static frontend
      if (method === "GET" && !path.startsWith("/api/") && !path.startsWith("/uploads/")) {
        return serveAsset(path);
      }
      await ensureSchema(env);
      if (method === "GET" && path.startsWith("/uploads/")) {
        return serveMedia(env, decodeURIComponent(path.slice("/uploads/".length)));
      }
      let body = {};
      if (method !== "GET" && method !== "DELETE") {
        const text = await req.text();
        if (text.length > 18 * 1024 * 1024) return err("Request body too large.", 413);
        try { body = text ? JSON.parse(text) : {}; } catch { return err("Invalid JSON body."); }
      }
      const user = await currentUser(env, req);
      const needAuth = () => (user ? null : err("Sign in required.", 401));
      const needAdmin = () => (!user ? err("Sign in required.", 401) : !isAdmin(user) ? err("Admin access required.", 403) : null);

      if (path === "/api/health") return json({ status: "ok", service: "Polo Energy AI Radio Platform", runtime: "cloudflare-workers", timestamp: nowIso() });

      // ----- bootstrap -----
      if (path === "/api/bootstrap" && method === "GET") {
        const [stations, artists, producers, tracks, playlists, awardsNominees, communityPosts, legalDocuments, broadcastSchedules, royaltySplits, trackComments, frontpageUploads, knowledge, promotionalItems, stationFieldRegistry, stationTemplates, config] =
          await Promise.all(["stations", "artists", "producers", "tracks", "playlists", "awardsNominees", "communityPosts", "legalDocuments", "broadcastSchedules", "royaltySplits", "trackComments", "frontpageUploads", "assistantKnowledge", "promotionalItems", "stationFieldRegistry", "stationTemplates"].map((c) => listDocs(env, c)).concat([siteConfig(env)]));
        let favorites = [], listeningHistory = [], notifications = [], userVotes = [], promotions = [], collabRequests = [], signedAgreements = [], premiereRequests = [];
        if (user) {
          const mine = async (c) => (await listDocs(env, c)).filter((r) => r.userUid === user.uid || r.senderUid === user.uid);
          [favorites, listeningHistory, notifications, userVotes, promotions, collabRequests, signedAgreements, premiereRequests] =
            await Promise.all(["userFavorites", "listeningHistory", "notifications", "awardVotes", "promotions", "collabRequests", "signedAgreements", "premiereRequests"].map(mine));
        }
        const admin = isAdmin(user);
        return json({
          user: publicUser(user),
          stations: stations.sort((a, b) => (b.featured - a.featured) || (b.listenersCount - a.listenersCount)),
          artists: artists.sort((a, b) => (b.artistOfTheWeek - a.artistOfTheWeek) || (b.monthlyListeners - a.monthlyListeners)),
          producers: producers.sort((a, b) => (b.featured - a.featured) || (b.radioPlacements - a.radioPlacements)),
          tracks: tracks.filter((t) => t.submissionStatus === "broadcasting" || t.submissionStatus === "scheduled" || (user && (t.submittedByUid === user.uid || admin)))
            .sort((a, b) => (b.playsCount - a.playsCount)),
          playlists: playlists.filter((p) => p.isCurated || (user && p.userUid === user.uid)),
          awardsNominees, communityPosts: communityPosts.reverse(), favorites, listeningHistory, notifications,
          userVotes, promotions, collabRequests, legalDocuments, signedAgreements,
          royaltySplits: stripEmails(royaltySplits, admin), trackComments, broadcastSchedules, premiereRequests,
          frontpageUploads: stripEmails(frontpageUploads.filter((u) => u.featuredOnFrontPage || admin || (user && u.submittedByUid === user.uid)).slice(-40).reverse(), admin),
          assistantKnowledgeCount: knowledge.length, siteConfig: config,
          promotionalItems: promotionalItems.filter((p) => p.isActive), stationFieldRegistry, stationTemplates,
        });
      }

      // ----- auth -----
      if (path === "/api/auth/register" && method === "POST") {
        if (await rateLimited(env, "auth:" + ip, 20, 15 * 60 * 1000)) return err("Too many attempts. Try again later.", 429);
        const email = String(body.email || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || String(body.password || "").length < 10 || String(body.displayName || "").trim().length < 2)
          return err("Enter a display name, a valid email, and a password of at least 10 characters.");
        const users = await listDocs(env, "users");
        if (users.some((u) => u.email === email)) return err("An account with this email already exists. Sign in instead.", 409);
        let role = "listener", verified = false;
        if (body.bootstrapToken) {
          const expected = (env.ADMIN_BOOTSTRAP_TOKEN || "").trim();
          if (!expected || !timingSafeEqual(String(body.bootstrapToken), expected)) return err("Invalid first-admin setup code.", 403);
          if (users.some((u) => u.role === "super_admin")) return err("A super admin already exists; the setup code no longer grants access.", 403);
          role = "super_admin"; verified = true;
        }
        const row = await insertDoc(env, "users", {
          uid: crypto.randomUUID(), email, passwordHash: await hashPassword(String(body.password)),
          displayName: String(body.displayName).trim().slice(0, 80), role, verified, suspended: false,
          avatarUrl: null, bio: null, location: null,
        });
        return json({ token: await signToken(env, row.uid), user: publicUser(row) }, 201);
      }
      if (path === "/api/auth/login" && method === "POST") {
        if (await rateLimited(env, "auth:" + ip, 20, 15 * 60 * 1000)) return err("Too many attempts. Try again later.", 429);
        const email = String(body.email || "").trim().toLowerCase();
        if (!email || !body.password) return err("Enter your email and password.");
        const row = (await listDocs(env, "users")).find((u) => u.email === email);
        if (!row || !(await verifyPassword(String(body.password), row.passwordHash))) return err("Invalid email or password.", 401);
        if (row.suspended) return err("This account is currently suspended.", 403);
        return json({ token: await signToken(env, row.uid), user: publicUser(row) });
      }
      if (path === "/api/auth/logout" && method === "POST") return json({ ok: true });
      if ((path === "/api/auth/me" || path === "/api/me") && method === "GET") {
        const denied = needAuth(); if (denied) return denied;
        return json({ user: publicUser(user) });
      }
      if (path === "/api/me" && method === "PATCH") {
        const denied = needAuth(); if (denied) return denied;
        const patch = {};
        for (const k of ["displayName", "avatarUrl", "bio", "location"]) if (body[k] !== undefined) patch[k] = body[k] === null ? null : String(body[k]).slice(0, 1000);
        if (patch.avatarUrl && !isSafeUrl(patch.avatarUrl)) return err("Invalid avatar URL format.");
        return json({ user: publicUser(await updateDoc(env, "users", user.id, patch)) });
      }

      // ----- portal mine / admin applications list -----
      if (path === "/api/artist-applications/mine" && method === "GET") {
        const denied = needAuth(); if (denied) return denied;
        return json({ applications: (await listDocs(env, "artistApplications")).filter((r) => r.userUid === user.uid).reverse() });
      }
      if (path === "/api/music-submissions/mine" && method === "GET") {
        const denied = needAuth(); if (denied) return denied;
        return json({ submissions: (await listDocs(env, "musicSubmissions")).filter((r) => r.userUid === user.uid).reverse() });
      }
      if (path === "/api/admin/artist-applications" && method === "GET") {
        const denied = needAdmin(); if (denied) return denied;
        return json({ applications: (await listDocs(env, "artistApplications")).reverse() });
      }

      // ----- simple creates -----
      for (const [route, collection, key, required, level, extra] of CREATES) {
        if (path === route && method === "POST") {
          if (level === "auth") { const denied = needAuth(); if (denied) return denied; }
          else if (await rateLimited(env, "form:" + ip, 30, 3600 * 1000)) return err("Too many submissions. Try again later.", 429);
          if (!requireFields(body, required)) return err("Please complete all required fields.");
          if (route === "/api/community" && ["news", "takeover", "announcement"].includes(body.postType) && !isAdmin(user))
            return err("Editorial privileges required for official announcements.", 403);
          const data = { ...sanitizeBody(body), ...extra };
          if (user) { data.userUid = user.uid; data.senderUid = user.uid; data.authorUid = user.uid; data.submittedByUid = user.uid; }
          if ((collection === "artists" || collection === "producers") && !data.slug) data.slug = slugify(data.name) + "-" + Math.random().toString(36).slice(2, 6);
          if (collection === "communityPosts" && !data.authorName) data.authorName = user.displayName;
          if (data.avatarUrl && !isSafeUrl(data.avatarUrl)) return err("Invalid avatar URL format.");
          if (data.portfolioUrl && !isSafeUrl(data.portfolioUrl)) return err("Invalid portfolio URL.");
          const row = await insertDoc(env, collection, data);
          return json({ [key]: row }, 201);
        }
      }

      // ----- plays / favorites / playlists patch -----
      if (path === "/api/plays" && method === "POST") {
        if (await rateLimited(env, "plays:" + ip, 240, 3600 * 1000)) return err("Too many requests.", 429);
        const trackId = Number(body.trackId), stationId = Number(body.stationId);
        if (Number.isInteger(trackId)) {
          const t = await getDoc(env, "tracks", trackId);
          if (t) await updateDoc(env, "tracks", trackId, { playsCount: (t.playsCount || 0) + 1 });
        }
        if (user && (Number.isInteger(trackId) || Number.isInteger(stationId)))
          await insertDoc(env, "listeningHistory", { userUid: user.uid, trackId: Number.isInteger(trackId) ? trackId : null, stationId: Number.isInteger(stationId) ? stationId : null, playedAt: nowIso() });
        return json({ recorded: true });
      }
      if (path === "/api/favorites/toggle" && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        const itemType = String(body.itemType || ""), itemId = Number(body.itemId);
        if (!["track", "station", "artist"].includes(itemType) || !Number.isInteger(itemId)) return err("Invalid favorite request.");
        const existing = (await listDocs(env, "userFavorites")).find((f) => f.userUid === user.uid && f.itemType === itemType && f.itemId === itemId);
        if (existing) { await deleteDoc(env, "userFavorites", existing.id); return json({ favorited: false }); }
        await insertDoc(env, "userFavorites", { userUid: user.uid, itemType, itemId });
        return json({ favorited: true });
      }
      const playlistPatch = path.match(/^\/api\/playlists\/(\d+)$/);
      if (playlistPatch && method === "PATCH") {
        const denied = needAuth(); if (denied) return denied;
        const existing = await getDoc(env, "playlists", Number(playlistPatch[1]));
        if (!existing) return err("Playlist not found.", 404);
        if (existing.userUid !== user.uid && !isAdmin(user)) return err("Not authorized to modify this playlist.", 403);
        const patch = sanitizeBody(body);
        return json({ playlist: await updateDoc(env, "playlists", existing.id, patch) });
      }

      // ----- tracks (submission; goes to review, not straight to air) -----
      if (path === "/api/tracks" && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        if (!requireFields(body, ["title", "artistName", "genre", "mood"])) return err("Provide track title, artist, genre, and mood.");
        let audioUrl, artworkUrl;
        try {
          audioUrl = await resolveMediaField(env, body.audioUrl, "audio");
          artworkUrl = await resolveMediaField(env, body.artworkUrl, "image");
        } catch (e) { return err(e.message); }
        const data = { ...sanitizeBody(body), audioUrl, artworkUrl, submittedByUid: user.uid,
          submissionStatus: isAdmin(user) ? (body.submissionStatus || "broadcasting") : "submitted",
          releaseDate: body.releaseDate || nowIso().slice(0, 10) };
        const track = await insertDoc(env, "tracks", data);
        let signedAgreement = null;
        if (body.legalSignature && String(body.legalSignature).trim().length >= 2) {
          const docs = await listDocs(env, "legalDocuments");
          const doc = docs.find((d) => d.category === "artist_upload") || docs[0];
          if (doc) signedAgreement = await insertDoc(env, "signedAgreements", {
            userUid: user.uid, signerEmail: user.email, signerName: String(body.legalSignature).slice(0, 120),
            legalDocumentId: doc.id, documentSlug: doc.slug, documentVersion: doc.version, acceptedAt: nowIso(),
          });
        }
        return json({ track, signedAgreement }, 201);
      }
      if (path === "/api/legal/sign" && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        const name = String(body.signerName || body.legalSignature || body.fullName || "").trim();
        if (name.length < 2) return err("Enter your full legal name to electronically sign this agreement.");
        const docs = await listDocs(env, "legalDocuments");
        const doc = docs.find((d) => d.id === Number(body.legalDocumentId) || d.slug === body.documentSlug) || docs[0];
        if (!doc) return err("Legal document not found.", 404);
        const row = await insertDoc(env, "signedAgreements", {
          userUid: user.uid, signerEmail: user.email, signerName: name.slice(0, 120),
          legalDocumentId: doc.id, documentSlug: doc.slug, documentVersion: doc.version, acceptedAt: nowIso(),
        });
        return json({ signedAgreement: row }, 201);
      }
      const commentRoute = path.match(/^\/api\/tracks\/(\d+)\/comments$/);
      if (commentRoute && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        const text = String(body.body || body.comment || "").trim();
        if (text.length < 3 || text.length > 600) return err("Enter a review comment (3–600 characters).");
        const row = await insertDoc(env, "trackComments", {
          trackId: Number(commentRoute[1]), userUid: user.uid, authorName: user.displayName,
          body: text, rating: Number(body.rating) || null,
        });
        return json({ comment: row }, 201);
      }
      if (path === "/api/awards/vote" && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        const nominee = await getDoc(env, "awardsNominees", Number(body.nomineeId));
        if (!nominee) return err("Nominee not found.", 404);
        const votes = await listDocs(env, "awardVotes");
        if (votes.some((v) => v.userUid === user.uid && v.category === nominee.category))
          return json({ alreadyVoted: true, category: nominee.category, nomineeId: nominee.id });
        await insertDoc(env, "awardVotes", { userUid: user.uid, category: nominee.category, nomineeId: nominee.id });
        return json({ nominee: await updateDoc(env, "awardsNominees", nominee.id, { votesCount: (nominee.votesCount || 0) + 1 }) });
      }
      const likeRoute = path.match(/^\/api\/community\/(\d+)\/like$/);
      if (likeRoute && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        const post = await getDoc(env, "communityPosts", Number(likeRoute[1]));
        if (!post) return err("Post not found.", 404);
        return json({ post: await updateDoc(env, "communityPosts", post.id, { likesCount: (post.likesCount || 0) + 1 }) });
      }
      if (path === "/api/notifications/read-all" && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        for (const n of (await listDocs(env, "notifications")).filter((n) => n.userUid === user.uid && !n.read))
          await updateDoc(env, "notifications", n.id, { read: true });
        return json({ ok: true });
      }

      // ----- front-page uploads (sign-in required; admin features them) -----
      if (path === "/api/frontpage-uploads" && method === "GET") {
        const rows = (await listDocs(env, "frontpageUploads")).filter((u) => u.featuredOnFrontPage).slice(-40).reverse();
        return json({ uploads: stripEmails(rows, isAdmin(user)) });
      }
      if (path === "/api/frontpage-uploads" && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        if (!requireFields(body, ["title", "artistName"])) return err("Enter track title, artist name, and valid media inputs.");
        let audioUrl, coverImageUrl;
        try {
          audioUrl = await resolveMediaField(env, body.audioUrl, "audio");
          coverImageUrl = await resolveMediaField(env, body.coverImageUrl, "image");
        } catch (e) { return err(e.message); }
        let vid = null, youtubeUrl = null;
        if (body.visualType === "youtube") {
          vid = youtubeId(body.youtubeUrl);
          if (!vid) return err("Enter a valid YouTube link (e.g., https://www.youtube.com/watch?v=... or https://youtu.be/...).");
          youtubeUrl = String(body.youtubeUrl).slice(0, 400);
          if (!coverImageUrl) coverImageUrl = "https://img.youtube.com/vi/" + vid + "/hqdefault.jpg";
        }
        const row = await insertDoc(env, "frontpageUploads", {
          title: String(body.title).slice(0, 140), artistName: String(body.artistName).slice(0, 120),
          genre: String(body.genre || "AI Electronic").slice(0, 80), description: body.description ? String(body.description).slice(0, 1000) : null,
          audioUrl, visualType: body.visualType === "youtube" ? "youtube" : "image", coverImageUrl,
          youtubeUrl, youtubeVideoId: vid, bpm: Number(body.bpm) || 120,
          submittedByEmail: user.email, submittedByUid: user.uid,
          featuredOnFrontPage: isAdmin(user),
        });
        return json({ upload: stripEmails([row], isAdmin(user))[0], pendingReview: !isAdmin(user) }, 201);
      }
      const fpPlay = path.match(/^\/api\/frontpage-uploads\/(\d+)\/play$/);
      if (fpPlay && method === "POST") {
        if (await rateLimited(env, "plays:" + ip, 240, 3600 * 1000)) return err("Too many requests.", 429);
        const row = await getDoc(env, "frontpageUploads", Number(fpPlay[1]));
        if (!row) return json({ upload: null });
        const updated = await updateDoc(env, "frontpageUploads", row.id, { playsCount: (row.playsCount || 0) + 1 });
        return json({ upload: stripEmails([updated], isAdmin(user))[0] });
      }

      // ----- email dispatches (stored; sending not configured on Workers) -----
      if (path === "/api/email-dispatches" && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        if (!requireFields(body, ["formType", "subject", "summaryText"])) return err("Invalid email dispatch payload.");
        const row = await insertDoc(env, "emailDispatches", {
          formType: String(body.formType).slice(0, 120), senderEmail: user.email,
          recipientEmail: "POLO1ENERGY@GMAIL.COM", subject: String(body.subject).slice(0, 240),
          summaryText: String(body.summaryText).slice(0, 4000),
          payloadJson: String(body.payloadJson || "{}").slice(0, 20000),
          deliveryStatus: "logged_not_sent", messageId: null,
        });
        return json({ dispatch: { id: row.id, deliveryStatus: row.deliveryStatus }, smtpConfigured: false }, 201);
      }
      const dispatchSend = path.match(/^\/api\/email-dispatches\/(\d+)\/send$/);
      if (dispatchSend && method === "POST") {
        const denied = needAuth(); if (denied) return denied;
        const row = await getDoc(env, "emailDispatches", Number(dispatchSend[1]));
        if (!row) return err("Dispatch not found.", 404);
        if (row.senderEmail !== user.email && !isAdmin(user)) return err("Not authorized.", 403);
        return json({ dispatch: { id: row.id, deliveryStatus: row.deliveryStatus }, smtpConfigured: false,
          error: "Email sending is not configured on the Cloudflare deployment; the dispatch is logged in the database." }, 503);
      }

      // ----- AI endpoints (sign-in + rate limit) -----
      if (path.startsWith("/api/ai/") || path === "/api/admin/ai-schedule") {
        if (path === "/api/ai/assistant/knowledge" && method === "GET") {
          const rows = (await listDocs(env, "assistantKnowledge")).sort((a, b) => (b.confidenceScore - a.confidenceScore)).slice(0, 100);
          return json({ knowledge: rows, model: AI_MODEL });
        }
        const denied = path === "/api/admin/ai-schedule" ? needAdmin() : needAuth();
        if (denied) return denied;
        if (await rateLimited(env, "ai:" + user.uid, 30, 3600 * 1000)) return err("AI rate limit reached. Try again later.", 429);
        try {
          if (path === "/api/ai/analyze-track" && method === "POST") {
            if (!requireFields(body, ["title", "artistName", "genre", "mood"])) return err("Provide track title, genre, and mood for AI analysis.");
            const stations = await listDocs(env, "stations");
            const text = await aiChat(env,
              "You are the Polo Energy AI Radio programming analyst. Reply with ONLY a JSON object: {\"score\":number 0-100,\"summary\":string,\"suggestedStations\":[station names],\"programmingNotes\":string,\"riskFlags\":[string]}",
              JSON.stringify({ track: sanitizeBody(body), stations: stations.map((s) => ({ name: s.name, genre: s.genre, mood: s.mood })) }));
            const analysis = parseAiJson(text) || { summary: text };
            return json({ analysis });
          }
          if (path === "/api/ai/discover" && method === "POST") {
            const prompt = String(body.prompt || "").trim();
            if (prompt.length < 3) return err("Enter a mood, genre, or listening request.");
            const [stations, tracks] = await Promise.all([listDocs(env, "stations"), listDocs(env, "tracks")]);
            const text = await aiChat(env,
              "You are the Polo Energy AI Radio discovery DJ. Reply with ONLY a JSON object: {\"message\":string,\"stationNames\":[names from the list],\"trackTitles\":[titles from the list]}",
              JSON.stringify({ prompt: prompt.slice(0, 400), stations: stations.map((s) => s.name), tracks: tracks.filter((t) => t.submissionStatus === "broadcasting").map((t) => t.title) }));
            return json({ recommendation: parseAiJson(text) || { message: text } });
          }
          if (path === "/api/ai/assistant/teach" && method === "POST") {
            if (!requireFields(body, ["topic"]) || String(body.knowledgeText || "").trim().length < 8)
              return err("Provide a topic and instruction/fact (minimum 8 characters) to teach the assistant.");
            const row = await insertDoc(env, "assistantKnowledge", {
              topic: String(body.topic).slice(0, 120),
              questionPattern: String(body.questionPattern || body.topic).toLowerCase().slice(0, 240),
              knowledgeText: String(body.knowledgeText).slice(0, 2000),
              source: "user_taught", confidenceScore: 95, usageCount: 0, taughtByUid: user.uid,
            });
            return json({ knowledge: row }, 201);
          }
          if (path === "/api/ai/assistant/feedback" && method === "POST") {
            const conv = await getDoc(env, "assistantConversations", Number(body.conversationId));
            if (!conv || ![1, -1].includes(body.feedback)) return err("Invalid feedback payload.");
            await updateDoc(env, "assistantConversations", conv.id, { feedback: body.feedback });
            return json({ updated: true });
          }
          if (path === "/api/ai/assistant/chat" && method === "POST") {
            const message = String(body.message || "").trim();
            const sessionId = String(body.sessionId || "").slice(0, 120);
            if (!message || sessionId.length < 4) return err("Please enter a message for the AI Assistant.");
            const knowledge = await listDocs(env, "assistantKnowledge");
            const words = message.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length >= 3);
            const recalled = knowledge
              .map((k) => ({ k, score: words.reduce((a, w) => a + ((k.topic + " " + k.questionPattern + " " + k.knowledgeText).toLowerCase().includes(w) ? 1 : 0), 0) }))
              .sort((a, b) => b.score - a.score).slice(0, 8).map((r) => r.k);
            await insertDoc(env, "assistantConversations", { sessionId, userUid: user.uid, role: "user", content: message.slice(0, 2000) });
            const reply = await aiChat(env,
              "You are the Polo Energy AI Radio assistant. Answer helpfully and briefly using this platform knowledge when relevant: " +
              recalled.map((k) => k.topic + ": " + k.knowledgeText).join(" | ").slice(0, 4000),
              message.slice(0, 2000));
            const turn = await insertDoc(env, "assistantConversations", { sessionId, userUid: user.uid, role: "assistant", content: reply.slice(0, 4000) });
            return json({ reply, conversationId: turn.id, learnedItem: null, recalledCount: recalled.length, totalMemories: knowledge.length, suggestedFollowUps: [], model: AI_MODEL });
          }
          if (path === "/api/admin/ai-schedule" && method === "POST") {
            const [stations, tracks] = await Promise.all([listDocs(env, "stations"), listDocs(env, "tracks")]);
            const text = await aiChat(env,
              "You are the Polo Energy AI Radio scheduler. Reply with ONLY a JSON object: {\"summary\":string,\"slots\":[{\"station\":string,\"track\":string,\"note\":string}]}",
              JSON.stringify({ request: sanitizeBody(body), stations: stations.map((s) => s.name), tracks: tracks.filter((t) => t.submissionStatus === "broadcasting").map((t) => t.title) }), 1200);
            return json({ schedule: parseAiJson(text) || { summary: text } });
          }
        } catch (e) {
          return err(e.message || "AI service unavailable.", 502);
        }
        return err("Not found.", 404);
      }

      // ----- admin -----
      if (path.startsWith("/api/admin/")) {
        const denied = needAdmin(); if (denied) return denied;
        if (path === "/api/admin/overview" && method === "GET") {
          const cols = ["users", "tracks", "stations", "artists", "producers", "promotions", "auditLogs", "signedAgreements", "copyrightDisputes", "networkInquiries", "broadcastSchedules", "premiereRequests", "syncLicensingOffers", "legalDocuments", "royaltySplits", "trackComments", "communityPosts", "awardsNominees", "frontpageUploads", "promotionalItems", "stationFieldRegistry", "stationTemplates", "artistApplications", "musicSubmissions", "emailDispatches"];
          const data = {};
          await Promise.all(cols.map(async (c) => { data[c] = await listDocs(env, c); }));
          const live = data.stations.filter((s) => s.status === "live");
          return json({
            metrics: {
              totalUsers: data.users.length, totalArtists: data.artists.length, totalProducers: data.producers.length,
              totalSubmissions: data.tracks.length, activeChannels: live.length,
              tracksInRotation: data.tracks.filter((t) => t.submissionStatus === "broadcasting").length,
              liveListeners: live.reduce((a, s) => a + (s.listenersCount || 0), 0),
              totalPlays: data.stations.reduce((a, s) => a + (s.totalPlays || 0), 0),
              pendingApprovals: data.tracks.filter((t) => ["submitted", "under_review"].includes(t.submissionStatus)).length,
              signedContracts: data.signedAgreements.length,
              openDisputes: data.copyrightDisputes.filter((d) => ["open", "investigating"].includes(d.status)).length,
              legalTemplates: data.legalDocuments.length, royaltySplitsLogged: data.royaltySplits.length,
              listenerReviews: data.trackComments.length, activePromos: data.promotionalItems.filter((p) => p.isActive).length,
            },
            users: data.users.map(publicUser), tracks: data.tracks, stations: data.stations, artists: data.artists,
            producers: data.producers, communityPosts: data.communityPosts, awardsNominees: data.awardsNominees,
            frontpageUploads: data.frontpageUploads, promotions: data.promotions, auditLogs: data.auditLogs.slice(-80),
            signedAgreements: data.signedAgreements, copyrightDisputes: data.copyrightDisputes,
            networkInquiries: data.networkInquiries, broadcastSchedules: data.broadcastSchedules,
            premiereRequests: data.premiereRequests, syncLicensingOffers: data.syncLicensingOffers,
            siteConfig: await siteConfig(env), promotionalItems: data.promotionalItems,
            stationFieldRegistry: data.stationFieldRegistry, stationTemplates: data.stationTemplates,
            artistApplications: data.artistApplications, musicSubmissions: data.musicSubmissions,
            emailDispatches: data.emailDispatches.map((d) => ({ id: d.id, formType: d.formType, subject: d.subject, deliveryStatus: d.deliveryStatus, createdAt: d.createdAt })),
          });
        }
        if (path === "/api/admin/site-config" && method === "PATCH") {
          const rows = await listDocs(env, "siteSettings");
          const existing = rows.find((r) => r.settingKey === "global_cms");
          const merged = { ...(await siteConfig(env)), ...(body.config || body) };
          const saved = existing
            ? await updateDoc(env, "siteSettings", existing.id, { configJson: JSON.stringify(merged), updatedByEmail: user.email })
            : await insertDoc(env, "siteSettings", { settingKey: "global_cms", configJson: JSON.stringify(merged), updatedByEmail: user.email });
          return json({ siteConfig: JSON.parse(saved.configJson) });
        }
        if (path === "/api/admin/site-config/reset" && method === "POST") {
          const seedRow = ((await getSeed()).siteSettings || [])[0];
          const rows = await listDocs(env, "siteSettings");
          const existing = rows.find((r) => r.settingKey === "global_cms");
          if (existing && seedRow) await updateDoc(env, "siteSettings", existing.id, { configJson: seedRow.configJson, updatedByEmail: user.email });
          return json({ siteConfig: await siteConfig(env) });
        }
        if (path === "/api/admin/upload-media" && method === "POST") {
          try {
            const mediaUrl = await resolveMediaField(env, body.dataUrl || body.mediaUrl || body.fileData, "media");
            if (!mediaUrl) return err("Provide media data to upload.");
            return json({ mediaUrl, url: mediaUrl }, 201);
          } catch (e) { return err(e.message); }
        }
        const m = path.match(/^\/api\/admin\/([a-z-]+)(?:\/(\d+))?$/);
        if (m && ADMIN_COLLECTIONS[m[1]]) {
          const [collection, key] = ADMIN_COLLECTIONS[m[1]];
          const id = m[2] ? Number(m[2]) : null;
          if (method === "POST" && !id) {
            const data = sanitizeBody(body);
            if ((collection === "artists" || collection === "stations") && data.name && !data.slug) data.slug = slugify(data.name);
            const row = await insertDoc(env, collection, data);
            await audit(env, user, "create", collection, row.id);
            return json({ [key]: collection === "users" ? publicUser(row) : row }, 201);
          }
          if (method === "PATCH" && id) {
            const existing = await getDoc(env, collection, id);
            if (!existing) return err("Not found.", 404);
            let patch = sanitizeBody(body);
            // sanitizeBody drops role/verified/suspended; admins may set them here with guards
            if (collection === "users") {
              if (user.role === "moderator" && (body.role || body.suspended !== undefined))
                return err("Moderators cannot change account roles.", 403);
              if (body.role && ["listener", "artist", "producer", "moderator", "admin", "super_admin"].includes(body.role)) {
                if (body.role === "super_admin" && user.role !== "super_admin") return err("Only a super admin can grant super admin.", 403);
                patch.role = body.role;
              }
              if (body.verified !== undefined) patch.verified = !!body.verified;
              if (body.suspended !== undefined) {
                if (existing.role === "super_admin" && body.suspended) {
                  const supers = (await listDocs(env, "users")).filter((u) => u.role === "super_admin" && !u.suspended);
                  if (supers.length <= 1) return err("Cannot suspend the last super admin.", 403);
                }
                patch.suspended = !!body.suspended;
              }
            }
            if (collection === "frontpageUploads" && body.featuredOnFrontPage !== undefined) patch.featuredOnFrontPage = !!body.featuredOnFrontPage;
            const row = await updateDoc(env, collection, id, patch);
            await audit(env, user, "update", collection, id);
            return json({ [key]: collection === "users" ? publicUser(row) : row });
          }
          if (method === "DELETE" && id) {
            if (!(await deleteDoc(env, collection, id))) return err("Not found.", 404);
            await audit(env, user, "delete", collection, id);
            return json({ ok: true });
          }
        }
        return err("Not found.", 404);
      }

      return err("Not found.", 404);
    } catch (e) {
      console.error(e);
      return err("Server error. Please try again.", 500);
    }
  },
};

async function audit(env, user, action, entityType, entityId) {
  try {
    await insertDoc(env, "auditLogs", { actorUid: user.uid, actorEmail: user.email, action, entityType, entityId: String(entityId), details: null });
  } catch { /* audit must not break the request */ }
}

async function serveAsset(path) {
  const ASSETS = await getAssets();
  const asset = ASSETS[path] || (path.includes(".") ? null : ASSETS["/index.html"]);
  if (!asset) {
    // Station artwork lives in the GitHub repo; proxy it (cached at edge)
    // instead of embedding megabytes of JPEGs in the Worker bundle.
    if (/^\/src\/assets\/images\/[\w.-]+\.jpg$/.test(path)) {
      const upstream = await fetch("https://raw.githubusercontent.com/PoloKee/sTRATOS-rADIO/ollama" + path, { cf: { cacheTtl: 86400, cacheEverything: true } });
      if (upstream.ok) return new Response(upstream.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400" } });
    }
    return new Response("Not found", { status: 404 });
  }
  const bytes = b64urlDecode(asset.data);
  const headers = { "content-type": asset.type, "cache-control": path === "/" || path === "/index.html" ? "no-cache" : "public, max-age=86400" };
  if (asset.gz) headers["content-encoding"] = "gzip";
  return new Response(bytes, { headers });
}
