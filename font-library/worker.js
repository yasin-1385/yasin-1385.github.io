const MAX_FILE_BYTES = 20 * 1024 * 1024;
const DEFAULT_STORAGE_LIMIT = 9_500_000_000;
const ALLOWED_EXTENSIONS = new Set(["ttf", "otf", "woff", "woff2"]);
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://yasin-1385.github.io",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400"
};
function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } });
}
function extensionOf(name) {
  const match = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/);
  return match ? match[1] : "";
}
function validFontBytes(bytes, ext) {
  if (ext === "woff2") return bytes.length >= 4 && bytes[0] === 0x77 && bytes[1] === 0x4f && bytes[2] === 0x46 && bytes[3] === 0x32;
  if (ext === "woff") return bytes.length >= 4 && bytes[0] === 0x77 && bytes[1] === 0x4f && bytes[2] === 0x46 && bytes[3] === 0x46;
  if (ext === "otf") return bytes.length >= 4 && bytes[0] === 0x4f && bytes[1] === 0x54 && bytes[2] === 0x54 && bytes[3] === 0x4f;
  if (ext === "ttf") return bytes.length >= 4 && ((bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0) || (bytes[0] === 0x74 && bytes[1] === 0x72 && bytes[2] === 0x75 && bytes[3] === 0x65));
  return false;
}
function safeName(value) {
  return String(value || "فونت جدید").replace(/[<>"'\\\x60]/g, "").trim().slice(0, 80) || "فونت جدید";
}
function ghHeaders(env, extra = {}) {
  return { Authorization: "Bearer " + env.GITHUB_TOKEN, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...extra };
}
function repoPath(env, suffix = "") {
  const repo = String(env.GITHUB_REPO || "").trim();
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) throw new Error("GITHUB_REPO is not configured");
  return "https://api.github.com/repos/" + repo + suffix;
}
async function ghJson(env, url, init = {}) {
  const response = await fetch(url, { ...init, headers: ghHeaders(env, init.headers || {}) });
  const body = await response.text();
  if (!response.ok) throw new Error("GitHub API " + response.status + ": " + body.slice(0, 500));
  return body ? JSON.parse(body) : {};
}
async function createReleaseAsset(env, id, family, originalName, ext, buffer, contentType) {
  const tag = "font-" + id;
  const release = await ghJson(env, repoPath(env, "/releases"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tag_name: tag, name: "Font: " + family, body: "Managed font asset. Added by the font library bot.", draft: false, prerelease: true })
  });
  const uploadUrl = "https://uploads.github.com/repos/" + env.GITHUB_REPO + "/releases/" + release.id + "/assets?name=" + encodeURIComponent(originalName);
  const uploaded = await ghJson(env, uploadUrl, { method: "POST", headers: { "Content-Type": contentType, "Content-Length": String(buffer.byteLength) }, body: buffer });
  return { releaseId: release.id, assetId: uploaded.id, objectKey: String(release.id) + ":" + String(uploaded.id) };
}
async function deleteReleaseAsset(env, objectKey) {
  const [releaseId, assetId] = String(objectKey).split(":");
  if (!releaseId || !assetId) throw new Error("Invalid GitHub release asset reference");
  await ghJson(env, repoPath(env, "/releases/assets/" + assetId), { method: "DELETE" });
  await ghJson(env, repoPath(env, "/releases/" + releaseId), { method: "DELETE" });
}
async function sendTelegram(env, chatId, message) {
  await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendMessage", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, text: message }) });
}
async function telegramWebhook(request, env) {
  const supplied = request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "";
  if (!env.TELEGRAM_WEBHOOK_SECRET || supplied !== env.TELEGRAM_WEBHOOK_SECRET) return new Response("Unauthorized", { status: 401 });
  const update = await request.json();
  const message = update.message;
  if (!message || !message.chat || !message.from) return json({ ok: true });
  const chatId = message.chat.id;
  if (String(message.from.id) !== String(env.ADMIN_TELEGRAM_ID || "")) {
    await sendTelegram(env, chatId, "دسترسی افزودن فونت برای این حساب فعال نیست.");
    return json({ ok: true });
  }
  if (message.text && message.text.startsWith("/start")) {
    await sendTelegram(env, chatId, "فایل فونت TTF، OTF، WOFF یا WOFF2 را ارسال کن. فقط حساب مدیر اجازه افزودن فونت دارد. برای نام نمایشی فونت می‌توانی نام را در توضیح فایل بنویسی.");
    return json({ ok: true });
  }
  const doc = message.document;
  if (!doc) {
    await sendTelegram(env, chatId, "لطفاً فایل فونت را به‌صورت Document بفرست؛ فرمت‌های مجاز: TTF، OTF، WOFF و WOFF2.");
    return json({ ok: true });
  }
  const ext = extensionOf(doc.file_name);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    await sendTelegram(env, chatId, "این فرمت پشتیبانی نمی‌شود. فقط TTF، OTF، WOFF و WOFF2 مجاز هستند.");
    return json({ ok: true });
  }
  if (!doc.file_size || doc.file_size > MAX_FILE_BYTES) {
    await sendTelegram(env, chatId, "حجم هر فایل باید حداکثر ۲۰ مگابایت باشد.");
    return json({ ok: true });
  }
  const infoResponse = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/getFile?file_id=" + encodeURIComponent(doc.file_id));
  const info = await infoResponse.json();
  if (!info.ok || !info.result || !info.result.file_path) {
    await sendTelegram(env, chatId, "دریافت فایل از تلگرام ناموفق بود. دوباره تلاش کن.");
    return json({ ok: true });
  }
  const download = await fetch("https://api.telegram.org/file/bot" + env.TELEGRAM_BOT_TOKEN + "/" + info.result.file_path);
  if (!download.ok) {
    await sendTelegram(env, chatId, "دانلود فایل از تلگرام ناموفق بود.");
    return json({ ok: true });
  }
  const buffer = await download.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength > MAX_FILE_BYTES || !validFontBytes(bytes, ext)) {
    await sendTelegram(env, chatId, "محتوای فایل با فرمت فونت اعلام‌شده مطابقت ندارد یا حجم آن بیش از حد مجاز است.");
    return json({ ok: true });
  }
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const hash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  const duplicate = await env.DB.prepare("SELECT id, family FROM fonts WHERE sha256 = ? LIMIT 1").bind(hash).first();
  if (duplicate) {
    await sendTelegram(env, chatId, "این فایل قبلاً در کتابخانه ثبت شده است: " + duplicate.family + "؛ نسخه تکراری ذخیره نشد.");
    return json({ ok: true });
  }
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPO) {
    await sendTelegram(env, chatId, "اتصال GitHub هنوز تنظیم نشده است؛ فایل ذخیره نشد.");
    return json({ ok: true });
  }
  const cap = Number(env.STORAGE_LIMIT_BYTES || DEFAULT_STORAGE_LIMIT);
  const sizeRow = await env.DB.prepare("SELECT COALESCE(SUM(size_bytes), 0) AS total FROM fonts").first();
  const total = Number(sizeRow && sizeRow.total || 0);
  if (bytes.byteLength > cap) {
    await sendTelegram(env, chatId, "این فایل از کل ظرفیت مجاز کتابخانه بزرگ‌تر است.");
    return json({ ok: true });
  }
  let projected = total;
  const victims = [];
  while (projected + bytes.byteLength > cap) {
    const victim = await env.DB.prepare("SELECT id, object_key, size_bytes, family, use_count FROM fonts ORDER BY use_count ASC, last_used_at ASC, created_at ASC LIMIT 1 OFFSET ?").bind(victims.length).first();
    if (!victim) {
      await sendTelegram(env, chatId, "فضای کافی وجود ندارد و فونتی برای آزادسازی فضا در کتابخانه ثبت نشده است.");
      return json({ ok: true });
    }
    victims.push(victim);
    projected -= Number(victim.size_bytes || 0);
  }
  const id = crypto.randomUUID();
  const family = safeName(message.caption || doc.file_name.replace(/\.[^.]+$/, ""));
  const contentType = ext === "woff2" ? "font/woff2" : ext === "woff" ? "font/woff" : ext === "otf" ? "font/otf" : "font/ttf";
  let stored;
  try {
    stored = await createReleaseAsset(env, id, family, doc.file_name, ext, buffer, contentType);
  } catch (error) {
    await sendTelegram(env, chatId, "ذخیره در GitHub ناموفق بود؛ فونت‌های قبلی حذف نشدند. خطا: " + String(error.message || error).slice(0, 250));
    return json({ ok: true });
  }
  try {
    for (const victim of victims) {
      await deleteReleaseAsset(env, victim.object_key);
      await env.DB.prepare("DELETE FROM fonts WHERE id = ?").bind(victim.id).run();
    }
    await env.DB.prepare("INSERT INTO fonts (id, family, original_name, extension, bucket_key, object_key, size_bytes, sha256, use_count, created_at, last_used_at) VALUES (?, ?, ?, ?, 'GITHUB_RELEASE', ?, ?, ?, 0, datetime('now'), datetime('now'))").bind(id, family, doc.file_name, ext, stored.objectKey, bytes.byteLength, hash).run();
  } catch (error) {
    try { await deleteReleaseAsset(env, stored.objectKey); } catch (_) {}
    await sendTelegram(env, chatId, "ثبت نهایی فونت کامل نشد. برای جلوگیری از ناسازگاری، فایل تازه پاک شد. خطا: " + String(error.message || error).slice(0, 200));
    return json({ ok: true });
  }
  await sendTelegram(env, chatId, "فونت در GitHub Releases ذخیره شد.\nنام: " + family + "\nحجم: " + (bytes.byteLength / 1024).toFixed(1) + " کیلوبایت\nتعداد فونت‌های آزادشده: " + victims.length);
  return json({ ok: true });
}
async function handleApi(request, env, url) {
  if (request.method === "GET" && url.pathname === "/api/fonts") {
    const query = (url.searchParams.get("q") || "").trim().slice(0, 80);
    const rows = query
      ? await env.DB.prepare("SELECT id, family, extension, size_bytes, use_count FROM fonts WHERE family LIKE ? ORDER BY use_count DESC, family COLLATE NOCASE LIMIT 100").bind("%" + query + "%").all()
      : await env.DB.prepare("SELECT id, family, extension, size_bytes, use_count FROM fonts ORDER BY use_count DESC, family COLLATE NOCASE LIMIT 100").all();
    return json({ fonts: rows.results || [] });
  }
  if (request.method === "GET" && url.pathname === "/api/usage") {
    const row = await env.DB.prepare("SELECT COALESCE(SUM(size_bytes), 0) AS used, COUNT(*) AS count FROM fonts").first();
    const limit = Number(env.STORAGE_LIMIT_BYTES || DEFAULT_STORAGE_LIMIT);
    return json({ used: Number(row.used || 0), limit, count: Number(row.count || 0), free: Math.max(0, limit - Number(row.used || 0)) });
  }
  const match = url.pathname.match(/^\/api\/font\/([a-f0-9-]+)(?:\/use)?$/i);
  if (request.method === "POST" && match && url.pathname.endsWith("/use")) {
    const result = await env.DB.prepare("UPDATE fonts SET use_count = use_count + 1, last_used_at = datetime('now') WHERE id = ?").bind(match[1]).run();
    if (!result.meta || result.meta.changes === 0) return json({ error: "Font not found" }, 404);
    return json({ ok: true });
  }
  if (request.method === "GET" && match && !url.pathname.endsWith("/use")) {
    const font = await env.DB.prepare("SELECT * FROM fonts WHERE id = ?").bind(match[1]).first();
    if (!font) return json({ error: "Font not found" }, 404);
    if (font.bucket_key !== "GITHUB_RELEASE") return json({ error: "Unsupported legacy storage record" }, 503);
    const [releaseId, assetId] = String(font.object_key).split(":");
    const response = await fetch(repoPath(env, "/releases/assets/" + assetId), { headers: ghHeaders(env, { Accept: "application/octet-stream" }) });
    if (!response.ok) return json({ error: "GitHub asset unavailable" }, 502);
    const headers = new Headers(CORS_HEADERS);
    headers.set("Content-Type", response.headers.get("Content-Type") || (font.extension === "woff2" ? "font/woff2" : font.extension === "woff" ? "font/woff" : font.extension === "otf" ? "font/otf" : "font/ttf"));
    headers.set("Cache-Control", "public, max-age=86400");
    headers.set("Content-Disposition", "inline; filename*=UTF-8''" + encodeURIComponent(font.original_name));
    return new Response(response.body, { headers });
  }
  return json({ error: "Not found" }, 404);
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
    if (url.pathname === "/telegram/webhook" && request.method === "POST") return telegramWebhook(request, env);
    if (url.pathname === "/health") return json({ ok: true, service: "font-library", storage: "github-releases" });
    if (url.pathname.startsWith("/api/")) return handleApi(request, env, url);
    return json({ error: "Not found" }, 404);
  }
};