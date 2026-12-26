/* The capture app's server. One address, one JSON body: { action, ... }.
   Inspectors are known by their inspection's private link token. Inspectd staff are known by the staff code
   (the CAPTURE_STAFF_CODE secret). The tables and the photo bucket are closed to everything else. */
import { createClient } from "npm:@supabase/supabase-js@2.49.4";

const BUCKET = "capture-media";
const MAX_STATE = 2_000_000; // characters of answers
const MAX_FILES = 600; // per phone, per inspection
const BATCH = 12;
const KEY = /^(photo|note):[A-Za-z0-9_-]{1,80}$/;
const DEVICE = /^[A-Za-z0-9-]{8,64}$/;
const REF = /^(INS-[0-9]{4}-[EC][0-9A-Z]{3}|OS-[0-9]{4}-[0-9A-Z]{4})$/;
const EXT: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif",
  "audio/webm": "webm", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/aac": "aac", "audio/wav": "wav",
};

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const media = db.storage.from(BUCKET);

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, authorization, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Cache-Control": "no-store",
};
class Refused extends Error {
  constructor(public status: number, public code: string) { super(code); }
}
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, "Content-Type": "application/json" } });
// deno-lint-ignore no-explicit-any
type Any = any;
const must = ({ data, error }: { data: Any; error: Any }) => { if (error) throw error; return data; };
const now = () => new Date().toISOString();

/* ---------- inspectors ---------- */

async function byToken(body: Any) {
  const token = String(body.token || "");
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new Refused(404, "inactive");
  const row = must(await db.from("capture_inspections").select("*").eq("token", token).maybeSingle());
  if (!row || row.status === "closed") throw new Refused(404, "inactive");
  if (!DEVICE.test(String(body.device || ""))) throw new Refused(400, "device");
  return row;
}
const stillOpen = (row: Any) => { if (row.status !== "open") throw new Refused(409, "submitted"); };
const mine = (table: string, row: Any, device: string) => db.from(table).select("*").eq("inspection_id", row.id).eq("device_id", device);

async function open(body: Any) {
  const row = await byToken(body);
  must(await db.from("capture_inspections").update({ opened_at: row.opened_at || now(), last_seen_at: now() }).eq("id", row.id));
  const devices = must(await db.from("capture_answers").select("device_id").eq("inspection_id", row.id));
  return {
    ref: row.ref, details: row.details, test: row.is_test, status: row.status, submittedAt: row.submitted_at,
    mine: row.submitted_device === body.device,
    elsewhere: devices.length > 0 && !devices.some((item: Any) => item.device_id === body.device),
  };
}

async function writeAnswers(row: Any, device: string, state: Any, agent: string) {
  if (!state || typeof state !== "object" || Array.isArray(state)) throw new Refused(400, "answers");
  if (JSON.stringify(state).length > MAX_STATE) throw new Refused(413, "answers");
  must(await db.from("capture_answers").upsert({ inspection_id: row.id, device_id: device, state, saved_at: now(), user_agent: agent.slice(0, 300) }, { onConflict: "inspection_id,device_id" }));
}

async function save(body: Any, agent: string) {
  const row = await byToken(body);
  stillOpen(row);
  await writeAnswers(row, body.device, body.state, agent);
  must(await db.from("capture_inspections").update({ last_seen_at: now() }).eq("id", row.id));
  return { ok: true };
}

const baseType = (type: unknown) => String(type || "").split(";")[0].trim().toLowerCase();
function readFiles(body: Any) {
  const files = Array.isArray(body.files) ? body.files : [];
  if (!files.length || files.length > BATCH) throw new Refused(400, "files");
  return files.map((file: Any) => {
    const key = String(file.key || "");
    const rev = Number(file.rev);
    const type = baseType(file.type);
    if (!KEY.test(key) || !Number.isSafeInteger(rev) || rev <= 0) throw new Refused(400, "files");
    return { key, rev, type, bytes: Number(file.bytes) || 0, meta: file.meta };
  });
}
/* Each retake gets its own address, so a late, half-finished upload can never replace a newer photo. */
const pathOf = (row: Any, device: string, file: Any) => `${row.id}/${device}/${file.key.replace(":", "/")}.${file.rev}.${EXT[file.type]}`;

/* Addresses the phone may upload to, one per file, good for two hours. */
async function sign(body: Any) {
  const row = await byToken(body);
  stillOpen(row);
  const files = readFiles(body);
  const { count, error } = await db.from("capture_files").select("file_key", { count: "exact", head: true }).eq("inspection_id", row.id).eq("device_id", body.device);
  if (error) throw error;
  if ((count || 0) > MAX_FILES) throw new Refused(413, "too-many");
  const uploads = await Promise.all(files.map(async (file: Any) => {
    if (!EXT[file.type]) return { key: file.key, rev: file.rev, refused: true };
    const made = must(await media.createSignedUploadUrl(pathOf(row, body.device, file), { upsert: true }));
    return { key: file.key, rev: file.rev, path: made.path, token: made.token };
  }));
  return { bucket: BUCKET, uploads };
}

const metaOf = (meta: Any) => {
  const clean: Record<string, unknown> = {};
  for (const name of ["targetId", "label", "transcript"]) if (typeof meta?.[name] === "string") clean[name] = meta[name].slice(0, 20_000);
  if (Number.isFinite(meta?.createdAt)) clean.createdAt = meta.createdAt;
  return clean;
};

/* The phone says a file is up. Storage is asked, and only what is really there is recorded. */
async function done(body: Any) {
  const row = await byToken(body);
  stillOpen(row);
  const kept: { key: string; rev: number }[] = [];
  await Promise.all(readFiles(body).map(async (file: Any) => {
    if (!EXT[file.type]) return;
    const path = pathOf(row, body.device, file);
    const { data: info } = await media.info(path);
    if (!info || !(Number(info.size) > 0) || (file.bytes && Number(info.size) !== file.bytes)) return;
    const before = must(await mine("capture_files", row, body.device).eq("file_key", file.key).maybeSingle());
    if (before && Number(before.rev) > file.rev) { kept.push({ key: file.key, rev: file.rev }); return; }
    must(await db.from("capture_files").upsert({
      inspection_id: row.id, device_id: body.device, file_key: file.key, path, rev: file.rev, bytes: Number(info.size),
      mime: file.type, meta: metaOf(file.meta), uploaded_at: now(), removed_at: null,
    }, { onConflict: "inspection_id,device_id,file_key" }));
    if (before && before.path !== path) await media.remove([before.path]);
    kept.push({ key: file.key, rev: file.rev });
  }));
  return { kept };
}

async function remove(body: Any) {
  const row = await byToken(body);
  stillOpen(row);
  const keys = (Array.isArray(body.keys) ? body.keys : []).map(String).filter((key: string) => KEY.test(key)).slice(0, 100);
  if (keys.length) must(await db.from("capture_files").update({ removed_at: now() }).eq("inspection_id", row.id).eq("device_id", body.device).in("file_key", keys));
  return { ok: true };
}

/* Submitted only when every photo and recording on the phone's list has arrived. Otherwise says which have not. */
async function submit(body: Any, agent: string) {
  const row = await byToken(body);
  if (row.status === "submitted" && row.submitted_device === body.device) return { ok: true, submittedAt: row.submitted_at };
  stillOpen(row);
  const keys: string[] = (Array.isArray(body.keys) ? body.keys : []).map(String);
  if (keys.length > MAX_FILES || !keys.every((key) => KEY.test(key))) throw new Refused(400, "files");
  const files = must(await mine("capture_files", row, body.device));
  const here = new Set(files.map((file: Any) => file.file_key));
  const missing = keys.filter((key) => !here.has(key));
  if (missing.length) return { ok: false, missing };
  await writeAnswers(row, body.device, body.state, agent);
  const listed = new Set(keys);
  const gone = files.filter((file: Any) => !listed.has(file.file_key) && !file.removed_at).map((file: Any) => file.file_key);
  const back = files.filter((file: Any) => listed.has(file.file_key) && file.removed_at).map((file: Any) => file.file_key);
  if (gone.length) must(await db.from("capture_files").update({ removed_at: now() }).eq("inspection_id", row.id).eq("device_id", body.device).in("file_key", gone));
  if (back.length) must(await db.from("capture_files").update({ removed_at: null }).eq("inspection_id", row.id).eq("device_id", body.device).in("file_key", back));
  const submittedAt = now();
  must(await db.from("capture_inspections").update({ status: "submitted", submitted_at: submittedAt, submitted_device: body.device, last_seen_at: submittedAt }).eq("id", row.id).eq("status", "open"));
  return { ok: true, submittedAt };
}

/* ---------- Inspectd staff ---------- */

const sha = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
const hex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");

async function staffOnly(body: Any, req: Request) {
  const code = Deno.env.get("CAPTURE_STAFF_CODE") || "";
  if (code.length < 12) throw new Refused(503, "no-code");
  const who = hex(await sha(`capture:${(req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim()}`)).slice(0, 32);
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count, error } = await db.from("capture_code_misses").select("id", { count: "exact", head: true }).eq("who", who).gte("at", since);
  if (error) throw error;
  if ((count || 0) >= 10) throw new Refused(429, "wait");
  const [a, b] = await Promise.all([sha(String(body.code || "")), sha(code)]);
  let different = 0;
  for (let i = 0; i < a.length; i += 1) different |= a[i] ^ b[i];
  if (different) {
    must(await db.from("capture_code_misses").insert({ who }));
    throw new Refused(401, "code");
  }
}

async function list() {
  const rows = must(await db.from("capture_inspections").select("*").order("created_at", { ascending: false }).limit(200));
  const ids = rows.map((row: Any) => row.id);
  const answers = ids.length ? must(await db.from("capture_answers").select("inspection_id,device_id,saved_at").in("inspection_id", ids)) : [];
  const counts = await Promise.all(rows.map(async (row: Any) => {
    const devices = answers.filter((item: Any) => item.inspection_id === row.id).sort((x: Any, y: Any) => (x.saved_at < y.saved_at ? 1 : -1));
    const device = row.submitted_device || devices[0]?.device_id;
    if (!device) return 0;
    const { count } = await db.from("capture_files").select("file_key", { count: "exact", head: true }).eq("inspection_id", row.id).eq("device_id", device).is("removed_at", null).like("file_key", "photo:%");
    return count || 0;
  }));
  return { inspections: rows.map((row: Any, index: number) => ({ ...row, started: answers.some((item: Any) => item.inspection_id === row.id), photos: counts[index] })) };
}

const CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const pick = (n: number, from: string) => [...crypto.getRandomValues(new Uint8Array(n))].map((byte) => from[byte % from.length]).join("");
const line = (value: unknown, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const lines = (value: unknown) => (Array.isArray(value) ? value : []).map((item) => line(item, 600)).filter(Boolean).slice(0, 20);

async function create(body: Any) {
  const from = body.details || {};
  const details = {
    name: line(from.name, 120), trim: line(from.trim, 120), vin: line(from.vin, 17).toUpperCase(), color: line(from.color, 60), miles: line(from.miles, 40),
    body: ["suv", "sedan", "truck"].includes(from.body) ? from.body : "suv",
    where: line(from.where), when: line(from.when, 120), contact: line(from.contact, 120), phone: line(from.phone, 40), client: line(from.client, 120),
    request: lines(from.request), watch: lines(from.watch),
  };
  if (!details.name) throw new Refused(400, "name");
  const asked = line(body.ref, 20).toUpperCase();
  if (asked && !REF.test(asked)) throw new Refused(400, "ref");
  const month = new Date().toISOString().slice(2, 7).replace("-", "");
  for (let tries = 0; tries < 6; tries += 1) {
    const ref = asked || `INS-${month}-${body.enterprise ? "E" : "C"}${pick(3, CODE)}`;
    const token = pick(28, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_");
    const { data, error } = await db.from("capture_inspections").insert({ ref, token, details, is_test: !!body.test }).select("*").single();
    if (!error) return { inspection: data };
    if (error.code !== "23505") throw error;
    if (asked) throw new Refused(409, "ref-taken");
  }
  throw new Error("no free ref");
}

async function byId(body: Any) {
  if (!/^[0-9a-f-]{36}$/.test(String(body.id || ""))) throw new Refused(404, "missing");
  const row = must(await db.from("capture_inspections").select("*").eq("id", body.id).maybeSingle());
  if (!row) throw new Refused(404, "missing");
  return row;
}

async function get(body: Any) {
  const row = await byId(body);
  const answers = must(await db.from("capture_answers").select("*").eq("inspection_id", row.id).order("saved_at", { ascending: false }));
  const files = must(await db.from("capture_files").select("*").eq("inspection_id", row.id).is("removed_at", null).order("uploaded_at").limit(1000));
  const addresses: Record<string, string> = {};
  for (let i = 0; i < files.length; i += 200) {
    const made = must(await media.createSignedUrls(files.slice(i, i + 200).map((file: Any) => file.path), 6 * 3600));
    made.forEach((item: Any) => { if (item.path && item.signedUrl) addresses[item.path] = item.signedUrl; });
  }
  return { inspection: row, answers, files: files.map((file: Any) => ({ ...file, url: addresses[file.path] || "" })) };
}

/* Reopen a submitted inspection for more photos, or close a link so it stops working. */
async function setStatus(body: Any) {
  const row = await byId(body);
  if (!["open", "closed"].includes(body.status)) throw new Refused(400, "status");
  const change = body.status === "open" ? { status: "open", submitted_at: null, submitted_device: null } : { status: "closed" };
  return { inspection: must(await db.from("capture_inspections").update(change).eq("id", row.id).select("*").single()) };
}

/* ---------- */

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: HEADERS });
  if (req.method !== "POST") return reply(405, { error: "method" });
  let action = "";
  try {
    const text = await req.text();
    if (text.length > MAX_STATE + 200_000) throw new Refused(413, "size");
    let body: Any;
    try { body = JSON.parse(text); } catch { throw new Refused(400, "json"); }
    if (!body || typeof body !== "object") throw new Refused(400, "json");
    action = String(body.action || "");
    const agent = req.headers.get("user-agent") || "";
    if (action === "open") return reply(200, await open(body));
    if (action === "save") return reply(200, await save(body, agent));
    if (action === "sign") return reply(200, await sign(body));
    if (action === "done") return reply(200, await done(body));
    if (action === "remove") return reply(200, await remove(body));
    if (action === "submit") return reply(200, await submit(body, agent));
    if (["list", "create", "get", "status"].includes(action)) {
      await staffOnly(body, req);
      if (action === "list") return reply(200, await list());
      if (action === "create") return reply(200, await create(body));
      if (action === "get") return reply(200, await get(body));
      return reply(200, await setStatus(body));
    }
    throw new Refused(400, "action");
  } catch (error) {
    if (error instanceof Refused) return reply(error.status, { error: error.code });
    console.error("capture", action, (error as Any)?.code || "", (error as Any)?.message || "error");
    return reply(500, { error: "server" });
  }
});
