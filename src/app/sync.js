import { useEffect, useRef, useSyncExternalStore } from "react";
import { call, upload } from "./api.js";
import { QUEUED, clearOutbox, keepWords, queueAgain, readOutbox, savedFile, savedKeys } from "./captureStore.js";
import { LIVE, SENDS, TOKEN, storeKey } from "./field.js";
import { freshInspection } from "./inspectionStore.js";
import { JOB } from "./model.js";
import { needsVehicle, told, toTell } from "./open.js";

/* Sends the inspection while it is being done: the answers first, then photos and recordings one at a time.
   Everything is already saved on the phone; this only empties the list of what is left to send. It stops
   without fuss when there is no signal and carries on by itself when there is.

   A phone's browser cannot send while the page is closed or the phone is locked, so it starts again whenever
   the page is opened, shown, back in signal, or has something new. */

const BATCH = 6;
const WORDS = "capture:words";
const WAITS = [2000, 5000, 15000, 30000, 60000];
const RECEIVED = storeKey("inspectd_received_v1");

const remember = (key, value) => {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    /* private mode or full: asked again next time */
  }
};
const recall = (key) => {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};

let madeUp = "";
export function deviceId() {
  const kept = recall("inspectd_device");
  if (kept) return kept;
  madeUp = madeUp || (crypto.randomUUID ? crypto.randomUUID() : `d-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  remember("inspectd_device", madeUp);
  return madeUp;
}
const me = () => ({ token: TOKEN, device: deviceId() });

/* ---------- what the screens show ---------- */

let view = { id: "", left: 0, total: 0, received: SENDS ? recall(RECEIVED) : "", problem: "", reopened: false }; // problem: "" | "link" | "signal" | "other"
const watchers = new Set();
const show = (patch) => {
  if (Object.keys(patch).every((key) => view[key] === patch[key])) return;
  view = { ...view, ...patch };
  watchers.forEach((tell) => tell());
};
const watch = (tell) => {
  watchers.add(tell);
  return () => watchers.delete(tell);
};

export const reopenedSeen = () => show({ reopened: false });
export function setReceived(at) {
  remember(RECEIVED, at);
  show({ received: at });
}

/* ---------- sending ---------- */

let answers = null; // the latest answers from the screen
let sentAnswers = ""; // the last ones the server has
let running = false;
let again = false;
let timer = 0;
let misses = 0;

async function count() {
  const [list, keys] = await Promise.all([readOutbox(), savedKeys()]);
  show({ left: list.filter((item) => item.op === "send").length, total: keys.length });
  return list;
}

/* An open inspection is new to Inspectd, so it hears of it, or of a change to its vehicle, ahead of anything else.
   Nothing is said until there is something to send. */
let telling = null;
export function tellFirst() {
  const start = toTell();
  if (!start?.details) return Promise.resolve();
  telling = telling || call("start", { ...me(), ...start, test: !LIVE })
    .then((made) => {
      if (JSON.stringify(toTell()) === JSON.stringify(start)) told(); // unless it changed meanwhile
      Object.assign(JOB, { id: made.ref, test: made.test });
      keepJob({ ...keptJob(), id: made.ref, test: made.test });
      show({ id: made.ref });
    })
    .finally(() => {
      telling = null;
    });
  return telling;
}
const send = async (action, body, wait) => {
  await tellFirst();
  return call(action, body, wait);
};

/* Opening the link is not starting the inspection: nothing goes until the inspector has done something. */
const untouched = JSON.stringify(freshInspection());
async function sendAnswers() {
  const text = JSON.stringify(answers);
  if (!answers || text === sentAnswers || (!sentAnswers && text === untouched)) return;
  await send("save", { ...me(), state: answers });
  sentAnswers = text;
}

/* A file the phone could not name properly still goes, rather than holding up the rest. */
const TYPES = /^(image\/(jpeg|png|webp|heic|heif)|audio\/(webm|mp4|ogg|mpeg|aac|wav))$/;
const typeOf = (key, blob) => {
  const type = (blob.type || "").split(";")[0].trim().toLowerCase();
  return TYPES.test(type) ? type : key.startsWith("photo:") ? "image/jpeg" : "audio/webm";
};

async function sendFiles(items) {
  const files = [];
  for (const item of items) {
    const file = await savedFile(item.key);
    if (file) files.push({ item, file });
    else await clearOutbox([item]); // taken off the phone since
  }
  if (!files.length) return;
  const about = ({ item, file }) => ({ key: item.key, rev: item.rev, type: typeOf(item.key, file.blob), bytes: file.blob.size, meta: file.meta });
  const { bucket, uploads } = await send("sign", { ...me(), files: files.map(about) });
  for (const entry of files) {
    const { item, file } = entry;
    const to = uploads.find((up) => up.key === item.key && up.rev === item.rev);
    if (!to || to.refused) throw new Error("not accepted");
    // Read into memory first: Safari can lose a stored file halfway through sending it.
    await upload(bucket, to, await file.blob.arrayBuffer(), typeOf(item.key, file.blob));
    const { kept } = await send("done", { ...me(), files: [about(entry)] }, 40000);
    if (!kept.length) throw new Error("not kept");
    await clearOutbox([item]);
    if (kept[0].text) {
      // Said without signal: the words come back now, and fill in the note they were for.
      await keepWords(item.key.slice(5), kept[0].text).catch(() => {});
      window.dispatchEvent(new CustomEvent(WORDS, { detail: { target: file.meta.targetId, text: kept[0].text } }));
      await new Promise((resolve) => setTimeout(resolve, 60)); // so the answers sent next include them
    }
    misses = 0;
    await count();
  }
}

async function pass() {
  await sendAnswers();
  for (;;) {
    const list = await count();
    const gone = list.filter((item) => item.op === "remove").slice(0, 50);
    if (gone.length) {
      await send("remove", { ...me(), keys: gone.map((item) => item.key) });
      await clearOutbox(gone);
      continue;
    }
    const next = list.filter((item) => item.op === "send").sort((a, b) => a.rev - b.rev).slice(0, BATCH);
    if (!next.length) break;
    await sendFiles(next);
    await sendAnswers();
  }
  if (answers?.submittedAt) {
    const sending = answers;
    const result = await send("submit", { ...me(), state: sending, keys: await savedKeys() });
    if (result.ok) setReceived(result.submittedAt);
    else {
      await queueAgain(result.missing);
      again = true;
    }
  }
}

/* The server already has a submitted inspection: from this phone (its answer got lost on the way back), or another. */
async function alreadyIn() {
  try {
    const data = await send("open", me());
    if (data.status === "submitted" && data.mine) setReceived(data.submittedAt);
    else if (data.status === "submitted") show({ problem: "other" });
  } catch {
    timer = setTimeout(flush, WAITS[2]);
  }
}

export async function flush() {
  if (!SENDS || view.received || needsVehicle()) return;
  if (running) {
    again = true;
    return;
  }
  clearTimeout(timer);
  running = true;
  again = false;
  try {
    await count();
    if (navigator.onLine === false) throw new Error("offline");
    await pass();
    misses = 0;
    show({ problem: "" });
  } catch (error) {
    again = false;
    if (error?.status === 404) show({ problem: "link" });
    else if (error?.status === 409) await alreadyIn();
    else {
      if (misses > 0 || navigator.onLine === false) show({ problem: "signal" });
      timer = setTimeout(flush, WAITS[Math.min(misses, WAITS.length - 1)]);
      misses += 1;
    }
  } finally {
    running = false;
    if (again) flush();
  }
}

const now = () => {
  misses = 0;
  flush();
};
if (SENDS) {
  window.addEventListener(QUEUED, flush);
  window.addEventListener("online", now);
  window.addEventListener("pageshow", now);
  document.addEventListener("visibilitychange", () => (document.visibilityState === "visible" ? now() : null));
}

/* Hands the latest answers to the sender, a moment after the inspector stops changing them. */
export function useSync(insp) {
  const state = useSyncExternalStore(watch, () => view);
  useEffect(() => {
    if (!SENDS) return undefined;
    answers = insp;
    const wait = setTimeout(flush, insp.submittedAt ? 0 : 1500);
    return () => clearTimeout(wait);
  }, [insp]);
  return state;
}

/* Calls back with { target, text } when the words for a recording arrive. */
export function useLateWords(onWords) {
  const latest = useRef(onWords);
  latest.current = onWords;
  useEffect(() => {
    const hear = (event) => latest.current(event.detail);
    window.addEventListener(WORDS, hear);
    return () => window.removeEventListener(WORDS, hear);
  }, []);
}

/* Keeps the screen on while the last photos go, where the phone allows it. */
export function useAwake(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined;
    let lock = null;
    let over = false;
    const hold = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((made) => {
        if (over) made.release();
        else lock = made;
      }).catch(() => {});
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      lock?.release().catch(() => {});
    };
  }, [on]);
}

/* ---------- opening a link ---------- */

const JOB_KEY = storeKey("inspectd_job_v1");
export function keptJob() {
  try {
    return JSON.parse(recall(JOB_KEY) || "null");
  } catch {
    return null;
  }
}
export const keepJob = (job) => remember(JOB_KEY, JSON.stringify(job));
/* { job, elsewhere, status, mine } from the server. Throws ServerError 404 for a link that is not active. */
export async function openLink(wait) {
  if (toTell()) return { job: keptJob(), elsewhere: false, status: "open", mine: false }; // Inspectd has not heard of it yet
  const data = await call("open", me(), wait);
  const job = { ...data.details, id: data.ref, test: data.test };
  if (data.status === "submitted" && data.mine) setReceived(data.submittedAt);
  else if (data.status === "open" && view.received) {
    // Inspectd opened it again for more
    setReceived("");
    show({ reopened: true });
  }
  return { job, elsewhere: data.elsewhere, status: data.status, mine: data.mine };
}

/* An inspection that arrived a week ago does not need to stay on the phone. */
export function tidy() {
  try {
    const prefix = "inspectd_received_v1:";
    for (const key of Object.keys(window.localStorage)) {
      if (!key.startsWith(prefix) || key === RECEIVED) continue;
      if (Date.now() - Date.parse(window.localStorage.getItem(key)) < 7 * 86400000) continue;
      const token = key.slice(prefix.length);
      indexedDB.deleteDatabase(`inspectd-capture:${token}`);
      ["inspectd_capture_v1", "inspectd_job_v1", "inspectd_received_v1", "inspectd_start_v1"].forEach((base) => window.localStorage.removeItem(`${base}:${token}`));
    }
  } catch {
    /* nothing to tidy */
  }
}
