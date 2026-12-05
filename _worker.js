/* AM Motors PDI Yard — Cloudflare Pages worker.
   Serves the website files and reads the reports from Google Drive at /api/drive:
     GET /api/drive?list=1          → {files:[{id,name,mimeType,modifiedTime,size}], mode}
     GET /api/drive?id=<fileId>     → the file (Google Sheets come as CSV); add &fresh=1 to skip the cache
   How it reads Drive (the first one that is set up is used):
     1. GOOGLE_SERVICE_ACCOUNT  – service-account JSON key; the Drive folders are shared with its e-mail.
                                  Lists the folders, so the newest file is always found (even a new upload).
     2. GOOGLE_API_KEY          – API key; the folders are shared "Anyone with the link → Viewer".
                                  Lists the folders like option 1.
     3. nothing set (default)   – fixed file IDs below (or STOCK_FILE … variables); each file is
                                  shared "Anyone with the link → Viewer". Replace files in Drive with
                                  "Manage versions → Upload new version" so the ID stays the same.
   Optional: SITE_PASSWORD asks for a password (any user name) before anything is shown. */

const DEFAULT_FOLDER = "1IYtAvPPFMB3crzHoo-wJclC7IuZaeb0q";   // PDI reports
const DEFAULT_FOLDER2 = "1Kkm1ezevWiP_76q5e7vkMp-GjXj9x9lp";  // bookings, invoices, TVP reports
const DEFAULT_EXTRA = "1Kpi75PeN2jeh_8PzsgmlPcyrf85v7s7VV3Q4HrnMwZU,1xVaAIqb4evdGKAsnPDIDpTZR9JGLXRSn"; // delivery sheet, ACSRS

// kind: [variable that can override the ID, default file ID, name shown to the page, type]
const PUBLIC_DEFAULTS = {
  stock:    ["STOCK_FILE",       "1zNqp-9UlA2THEuOGXVtfTFnlPSdvmXQ9", "Stock report.xlsx"],
  ibnd:     ["IBND_FILE",        "1WAC-ubcYUNUkj4SiJiWShcmizdUCBU89", "IBND report.xlsx"],
  pdi:      ["PLAN_FILE",        "13OviUV91xngJ4uYl9mc4uHVn_gULyLvr", "Final plan report.xlsx"],
  jobs:     ["JOBCARD_FILE",     "1HRbZT0NEnRYzKG4AC-P7MaO80cpnTjMh", "Job card work report.xlsx"],
  delivery: ["DELIVERY_SHEET",   "1Kpi75PeN2jeh_8PzsgmlPcyrf85v7s7VV3Q4HrnMwZU", "Delivery report", "sheet"],
  delx:     ["DELIVERY_FILE",    "1FEm4wAk5Qnm52xgJlsXyfhiUqn4ygpz9", "Delivery report.xlsx"],
  hsrpr:    ["HSRP_FILE",        "1pOFtvF24mXXDHM7jJcn7ZSu-9nU52v0o", "HSRP report.xlsx"],
  book:     ["BOOKING_FILE",     "1R0vC3UkcP_uwi28NLy5g1E-UtB_iq5U2", "Pending booking report.xlsx"],
  inv:      ["INVOICE_FILE",     "1NoRum7O3fZDgzFbP8-YeSE1UFdocHl_B", "Sales invoice report.xlsx"],
  tvps:     ["TVP_STATUS_FILE",  "1wkUjkv1M2zVxGfSfDnsVnUdo1z_hpx9y", "TVP status report.xlsx"],
  tvpk:     ["TVP_STOCK_FILE",   "1E4YPkj9TObSAqHiBvtETcjJ2Oqlo4m2g", "TVP stock report.xlsx"],
  acc:      ["ACC_FILE",         "1xVaAIqb4evdGKAsnPDIDpTZR9JGLXRSn", "ACSRS Accessories Dashboard.html", "html"],
};

const CACHE_SECONDS = 120;
const SHEET = "application/vnd.google-apps.spreadsheet";
const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

// accepts a bare ID or any Drive / Docs link
function idFrom(v) {
  v = String(v || "").trim();
  const m = v.match(/\/d\/([\w-]{20,})/) || v.match(/[?&]id=([\w-]{20,})/);
  return m ? m[1] : (/^[\w-]{20,}$/.test(v) ? v : "");
}
function typeOf(name, mime) {
  if (mime === SHEET) return "sheet";
  if (/\.html?$/i.test(name || "") || /html/.test(mime || "")) return "html";
  if (/\.csv$/i.test(name || "")) return "csv";
  return "xlsx";
}
function contentType(t) {
  return t === "sheet" || t === "csv" ? "text/csv; charset=utf-8"
    : t === "html" ? "application/octet-stream"
    : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
}
function fileResponse(body, t, modified) {
  const h = { "content-type": contentType(t), "cache-control": "no-store", "x-content-type-options": "nosniff" };
  if (t === "html") h["content-disposition"] = "attachment";
  if (modified) h["x-file-modified"] = modified;
  return new Response(body, { headers: h });
}

/* ---------- cache (keeps Drive from being asked on every page load) ---------- */
async function cached(key, fresh, make) {
  const cache = caches.default, req = new Request("https://pdi-cache.local/" + encodeURIComponent(key));
  if (!fresh) { const hit = await cache.match(req); if (hit) return hit; }
  const res = await make();
  if (res.ok) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set("cache-control", "public, max-age=" + CACHE_SECONDS);
    await cache.put(req, copy).catch(() => {});
  }
  return res;
}
const noStore = r => { const x = new Response(r.body, r); x.headers.set("cache-control", "no-store"); return x; };

/* ---------- mode 3: public links ---------- */
function publicFiles(env) {
  return Object.entries(PUBLIC_DEFAULTS).map(([kind, [key, id, name, type]]) => ({
    id: idFrom(env[key]) || id, name, kind, mimeType: type === "sheet" ? SHEET : "", modifiedTime: "", type: type || typeOf(name) }));
}
async function publicDrive(env, url) {
  const files = publicFiles(env);
  if (url.searchParams.get("list")) return json({ mode: "public", files });
  const f = files.find(x => x.id === url.searchParams.get("id"));
  if (!f) return json({ error: "unknown_file", message: "This file is not one of the dashboard reports." }, 404);
  const fresh = !!url.searchParams.get("fresh");
  return noStore(await cached("pub:" + f.id, fresh, async () => {
    const src = f.type === "sheet"
      ? `https://docs.google.com/spreadsheets/d/${f.id}/export?format=csv`
      : `https://drive.usercontent.google.com/download?id=${f.id}&export=download&confirm=t`;
    const r = await fetch(src, { redirect: "follow" });
    const ct = r.headers.get("content-type") || "";
    const login = /accounts\.google\.com|ServiceLogin/.test(r.url);
    const page = f.type !== "html" && /text\/html/.test(ct);   // Google's sign-in / warning page instead of the file
    if (!r.ok || login || page)
      return json({ error: "not_public", message: `${f.name} is not shared "Anyone with the link → Viewer" in Google Drive.` }, 403);
    return fileResponse(r.body, f.type, r.headers.get("last-modified") || "");
  }));
}

/* ---------- modes 1 and 2: Drive API ---------- */
const API = "https://www.googleapis.com/drive/v3/files";
const FIELDS = "files(id,name,mimeType,modifiedTime,size,trashed)";
function folders(env) {
  return [env.DRIVE_FOLDER_ID || DEFAULT_FOLDER, env.DRIVE_FOLDER2_ID || DEFAULT_FOLDER2].map(idFrom).filter(Boolean);
}
function extras(env) {
  const own = Object.values(PUBLIC_DEFAULTS).map(([key]) => idFrom(env[key])).filter(Boolean);
  return [...new Set(String(env.DRIVE_EXTRA_IDS || DEFAULT_EXTRA).split(",").map(idFrom).filter(Boolean).concat(own))];
}
async function apiList(env, auth) {
  const out = [], seen = new Set();
  for (const fo of folders(env)) {
    const q = encodeURIComponent(`'${fo}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`);
    const r = await fetch(`${API}?q=${q}&fields=${FIELDS}&orderBy=modifiedTime desc&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true${auth.key}`, { headers: auth.headers });
    if (!r.ok) throw new Error(`Drive folder ${fo} could not be listed (${r.status}). ${auth.hint}`);
    for (const f of (await r.json()).files || []) if (!seen.has(f.id)) { seen.add(f.id); out.push(f); }
  }
  for (const id of extras(env)) {
    if (seen.has(id)) continue;
    const r = await fetch(`${API}/${id}?fields=id,name,mimeType,modifiedTime,size,trashed&supportsAllDrives=true${auth.key}`, { headers: auth.headers });
    if (r.ok) { const f = await r.json(); if (!f.trashed) { seen.add(id); out.push(f); } }
  }
  return out.map(f => ({ id: f.id, name: f.name, mimeType: f.mimeType, modifiedTime: f.modifiedTime, size: f.size }));
}
async function apiDrive(env, url, auth, mode) {
  let files;
  try { files = await apiList(env, auth); } catch (e) { return json({ error: "drive_list", message: String(e.message || e) }, 502); }
  if (url.searchParams.get("list")) return json({ mode, files });
  const f = files.find(x => x.id === url.searchParams.get("id"));
  if (!f) return json({ error: "unknown_file", message: "This file is not in the dashboard's Drive folders." }, 404);
  const t = typeOf(f.name, f.mimeType);
  // the cache key carries the change time, so a changed file is always downloaded again
  return noStore(await cached(`api:${f.id}:${f.modifiedTime}`, !!url.searchParams.get("fresh"), async () => {
    const src = t === "sheet" ? `${API}/${f.id}/export?mimeType=text/csv${auth.key}` : `${API}/${f.id}?alt=media&supportsAllDrives=true${auth.key}`;
    const r = await fetch(src, { headers: auth.headers });
    if (!r.ok) return json({ error: "drive_download", message: `${f.name} could not be downloaded (${r.status}).` }, 502);
    return fileResponse(r.body, t, f.modifiedTime);
  }));
}

/* service account → access token (JWT signed with RS256), kept for 50 minutes */
let token = { value: "", until: 0 };
const b64url = b => btoa(typeof b === "string" ? b : String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function accessToken(env) {
  if (token.value && Date.now() < token.until) return token.value;
  const sa = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + body));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + head + "." + body + "." + b64url(sig) });
  const j = await r.json();
  if (!j.access_token) throw new Error("Google sign-in for the service account failed: " + (j.error_description || j.error || r.status));
  token = { value: j.access_token, until: Date.now() + 50 * 60 * 1000 };
  return token.value;
}

async function drive(request, env) {
  const url = new URL(request.url);
  if (env.GOOGLE_SERVICE_ACCOUNT) {
    let t;
    try { t = await accessToken(env); } catch (e) { return json({ error: "service_account", message: String(e.message || e) }, 500); }
    return apiDrive(env, url, { headers: { authorization: "Bearer " + t }, key: "", hint: "Share the folder with the service account's e-mail (Viewer)." }, "service-account");
  }
  if (env.GOOGLE_API_KEY)
    return apiDrive(env, url, { headers: {}, key: "&key=" + encodeURIComponent(env.GOOGLE_API_KEY), hint: 'Share the folder "Anyone with the link → Viewer".' }, "api-key");
  return publicDrive(env, url);
}

/* optional password */
function locked(request, env) {
  if (!env.SITE_PASSWORD) return false;
  const h = request.headers.get("authorization") || "";
  if (h.startsWith("Basic ")) {
    try { const p = atob(h.slice(6)); if (p.slice(p.indexOf(":") + 1) === env.SITE_PASSWORD) return false; } catch (e) {}
  }
  return true;
}

export default {
  async fetch(request, env) {
    if (locked(request, env))
      return new Response("Password needed", { status: 401, headers: { "www-authenticate": 'Basic realm="AM Motors PDI Yard", charset="UTF-8"' } });
    const url = new URL(request.url);
    if (url.pathname === "/api/drive") {
      if (request.method !== "GET") return json({ error: "method" }, 405);
      try { return await drive(request, env); }
      catch (e) { return json({ error: "server", message: String(e && e.message || e) }, 500); }
    }
    if (url.pathname === "/api/health") return json({ ok: true, mode: env.GOOGLE_SERVICE_ACCOUNT ? "service-account" : env.GOOGLE_API_KEY ? "api-key" : "public" });
    return env.ASSETS.fetch(request);
  },
};
