import { useCallback, useEffect, useRef, useState } from "react";
import { photoUrl } from "./model.js";
import { FIELD, SENDS, storeKey } from "./field.js";
import { preparePhoto } from "./photoPrep.js";

const DB_NAME = storeKey("inspectd-capture");
const DB_VERSION = 3; // 2: small copies of the photos, for the tiles. 3: the list of what is still to send
export const QUEUED = "capture:queued"; // tells sync.js there is something new to send

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("aborted"));
  });
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("no indexedDB"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      // Version 1 made the notes store without a key, so no recording could ever be written to it.
      if (event.oldVersion === 1) db.deleteObjectStore("notes");
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos");
      if (!db.objectStoreNames.contains("notes")) db.createObjectStore("notes", { keyPath: "id" });
      if (!db.objectStoreNames.contains("thumbs")) db.createObjectStore("thumbs");
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function runStore(names, mode, run) {
  const db = await openDb();
  try {
    const tx = db.transaction(names, mode);
    const done = transactionDone(tx);
    done.catch(() => {}); // reported below, after run
    const result = await run(tx);
    await done;
    return result;
  } finally {
    db.close();
  }
}

/* Safari can drop its database connection after the phone sleeps; a second try opens a new one. */
async function withStore(names, mode, run) {
  try {
    return await runStore(names, mode, run);
  } catch (error) {
    if (error?.name === "QuotaExceededError") throw error;
    return runStore(names, mode, run);
  }
}

export function newNoteId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `note-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function isSectionOneId(id) {
  return /^(c-|id-|w-)/.test(id);
}

/* Captured blob URL wins. PHOTOS stays the demo image until a real shot exists. */
export function shotImage(id, photoUrls) {
  if (photoUrls && photoUrls[id]) return photoUrls[id];
  return photoUrl(id) || "";
}

/* Only the small copies are opened at the start. Full photos stay on disk until one is looked at. */
async function readCapture() {
  return withStore(["photos", "thumbs", "notes"], "readonly", async (tx) => {
    const photoStore = tx.objectStore("photos");
    const thumbStore = tx.objectStore("thumbs");
    const [keys, thumbKeys, thumbs, notes] = await Promise.all([
      requestToPromise(photoStore.getAllKeys()),
      requestToPromise(thumbStore.getAllKeys()),
      requestToPromise(thumbStore.getAll()),
      requestToPromise(tx.objectStore("notes").getAll()),
    ]);
    const photos = {};
    thumbKeys.forEach((key, index) => {
      if (keys.includes(key)) photos[key] = thumbs[index];
    });
    const rest = keys.filter((key) => !photos[key]);
    const whole = await Promise.all(rest.map((key) => requestToPromise(photoStore.get(key))));
    rest.forEach((key, index) => {
      photos[key] = whole[index];
    });
    return { photos, notes: notes || [] };
  });
}

async function readPhoto(id) {
  return withStore(["photos"], "readonly", (tx) => requestToPromise(tx.objectStore("photos").get(id)));
}

/* What is still to send is written together with the photo or recording itself, so neither can exist without
   the other. rev tells a retake from the photo it replaces. */
let lastRev = 0;
const nextRev = () => (lastRev = Math.max(Date.now(), lastRev + 1));
const stores = (...names) => (SENDS ? [...names, "outbox"] : names);
const queue = (tx, item) => {
  if (SENDS) tx.objectStore("outbox").put({ rev: nextRev(), ...item });
};
const queued = () => {
  if (SENDS) window.dispatchEvent(new Event(QUEUED));
};

async function writePhoto(id, photo, thumb) {
  await withStore(stores("photos", "thumbs"), "readwrite", (tx) => {
    tx.objectStore("photos").put(photo, id);
    if (thumb) tx.objectStore("thumbs").put(thumb, id);
    else tx.objectStore("thumbs").delete(id);
    queue(tx, { key: `photo:${id}`, op: "send" });
  });
  queued();
}

async function removePhoto(id) {
  await withStore(stores("photos", "thumbs"), "readwrite", (tx) => {
    tx.objectStore("photos").delete(id);
    tx.objectStore("thumbs").delete(id);
    queue(tx, { key: `photo:${id}`, op: "remove" });
  });
  queued();
}

async function writeNote(note) {
  await withStore(stores("notes"), "readwrite", (tx) => {
    tx.objectStore("notes").put(note);
    // A sample note has words and no recording; the words are already in the answers.
    if (note.audio instanceof Blob) queue(tx, { key: `note:${note.id}`, op: "send" });
  });
  queued();
}

async function removeNote(id) {
  await withStore(stores("notes"), "readwrite", (tx) => {
    tx.objectStore("notes").delete(id);
    queue(tx, { key: `note:${id}`, op: "remove" });
  });
  queued();
}

/* ---------- for sync.js ---------- */

export const readOutbox = () => withStore(["outbox"], "readonly", (tx) => requestToPromise(tx.objectStore("outbox").getAll()));

/* Takes items off the list, unless a retake put a newer one there meanwhile. */
export const clearOutbox = (items) =>
  withStore(["outbox"], "readwrite", async (tx) => {
    const store = tx.objectStore("outbox");
    for (const item of items) {
      const now = await requestToPromise(store.get(item.key));
      if (now && now.rev === item.rev) store.delete(item.key);
    }
  });

/* Every photo and recording on the phone, by the name the server knows it by. */
export const savedKeys = () =>
  withStore(["photos", "notes"], "readonly", async (tx) => {
    const [photos, notes] = await Promise.all([requestToPromise(tx.objectStore("photos").getAllKeys()), requestToPromise(tx.objectStore("notes").getAll())]);
    return [...photos.map((id) => `photo:${id}`), ...notes.filter((note) => note.audio instanceof Blob).map((note) => `note:${note.id}`)];
  });

export const queueAgain = (keys) =>
  withStore(["outbox"], "readwrite", (tx) => {
    keys.forEach((key) => queue(tx, { key, op: "send" }));
  });

/* Words that came back for a recording made without them. */
export const keepWords = (id, transcript) =>
  withStore(["notes"], "readwrite", async (tx) => {
    const store = tx.objectStore("notes");
    const note = await requestToPromise(store.get(id));
    if (note && !note.transcript) store.put({ ...note, transcript });
  });

/* The file for one item on the list: { blob, meta }, or null when it is no longer on the phone. */
export async function savedFile(key) {
  const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  if (kind === "photo") {
    const blob = await readPhoto(id);
    return blob ? { blob, meta: {} } : null;
  }
  const note = await withStore(["notes"], "readonly", (tx) => requestToPromise(tx.objectStore("notes").get(id)));
  if (!(note?.audio instanceof Blob)) return null;
  return { blob: note.audio, meta: { targetId: note.targetId, label: note.label, transcript: note.transcript, createdAt: note.createdAt } };
}

async function clearCaptureDb() {
  await withStore(["photos", "thumbs", "notes", "outbox"], "readwrite", (tx) => {
    tx.objectStore("outbox").clear();
    tx.objectStore("photos").clear();
    tx.objectStore("thumbs").clear();
    tx.objectStore("notes").clear();
  });
}

function revokeAll(urls) {
  Object.values(urls).forEach((url) => URL.revokeObjectURL(url));
}

export function useCaptureLibrary() {
  const [photoUrls, setPhotoUrls] = useState({});
  const [notes, setNotes] = useState([]);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState(""); // "" | "space" | "storage": the last save that failed
  const urls = useRef({});

  useEffect(() => {
    let cancel = false;
    (async () => {
      const made = [];
      try {
        const data = await readCapture();
        if (cancel) return;
        const nextPhotos = {};
        for (const [id, blob] of Object.entries(data.photos)) {
          if (!(blob instanceof Blob)) continue;
          const url = URL.createObjectURL(blob);
          made.push(url);
          nextPhotos[id] = url;
        }
        const nextNotes = [];
        for (const note of data.notes) {
          if (!note || !note.id) continue;
          const audioUrl = note.audio instanceof Blob ? URL.createObjectURL(note.audio) : "";
          if (audioUrl) made.push(audioUrl);
          nextNotes.push({
            id: note.id,
            targetId: note.targetId,
            label: note.label || "Note",
            transcript: note.transcript || "",
            createdAt: note.createdAt || 0,
            audioUrl,
          });
        }
        if (cancel) {
          made.forEach((url) => URL.revokeObjectURL(url));
          return;
        }
        Object.entries(nextPhotos).forEach(([id, url]) => {
          urls.current[id] = url;
        });
        nextNotes.forEach((note) => {
          if (note.audioUrl) urls.current[`note:${note.id}`] = note.audioUrl;
        });
        setPhotoUrls(nextPhotos);
        setNotes(nextNotes.sort((a, b) => b.createdAt - a.createdAt));
      } catch {
        made.forEach((url) => URL.revokeObjectURL(url));
        if (!cancel && FIELD) setProblem("storage");
      } finally {
        if (!cancel) setReady(true);
      }
    })();
    return () => {
      cancel = true;
      revokeAll(urls.current);
      urls.current = {};
    };
  }, []);

  const clearProblem = useCallback(() => setProblem(""), []);
  const failed = (error) => setProblem(error?.name === "QuotaExceededError" ? "space" : "storage");

  /* Saved to the phone first, shown second. False means it was not saved, and the camera keeps the shot up
     to try again. The demo and dev click-through carry on in memory instead. */
  const putPhoto = useCallback(async (id, blob) => {
    let photo = blob;
    let thumb = null;
    try {
      ({ photo, thumb } = await preparePhoto(blob));
      await writePhoto(id, photo, thumb);
      setProblem("");
    } catch (error) {
      if (FIELD) {
        failed(error);
        return false;
      }
    }
    if (urls.current[id]) URL.revokeObjectURL(urls.current[id]);
    const url = URL.createObjectURL(thumb || photo);
    urls.current[id] = url;
    setPhotoUrls((prev) => ({ ...prev, [id]: url }));
    return true;
  }, []);

  /* The full photo, for looking at one closely. The caller revokes the address when done. */
  const fullPhoto = useCallback(async (id) => {
    const blob = await readPhoto(id).catch(() => null);
    return blob ? URL.createObjectURL(blob) : "";
  }, []);

  const deletePhoto = useCallback(async (id) => {
    if (urls.current[id]) {
      URL.revokeObjectURL(urls.current[id]);
      delete urls.current[id];
    }
    setPhotoUrls((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    try {
      await removePhoto(id);
    } catch {
      /* Already gone from the screen. */
    }
  }, []);

  const putNote = useCallback(async (note) => {
    const record = {
      id: note.id,
      targetId: note.targetId,
      label: note.label || "Note",
      transcript: note.transcript || "",
      createdAt: note.createdAt || Date.now(),
      audio: note.audio,
    };
    try {
      await writeNote(record);
      setProblem("");
    } catch (error) {
      if (FIELD) {
        failed(error);
        return false;
      }
    }
    const { audio, ...visible } = record;
    visible.audioUrl = audio instanceof Blob ? URL.createObjectURL(audio) : "";
    if (visible.audioUrl) urls.current[`note:${note.id}`] = visible.audioUrl;
    setNotes((prev) => [visible, ...prev.filter((item) => item.id !== note.id)]);
    return true;
  }, []);

  const deleteNote = useCallback(async (id) => {
    const key = `note:${id}`;
    if (urls.current[key]) {
      URL.revokeObjectURL(urls.current[key]);
      delete urls.current[key];
    }
    setNotes((prev) => prev.filter((note) => note.id !== id));
    try {
      await removeNote(id);
    } catch {
      /* Already gone from the list. */
    }
  }, []);

  const clearAll = useCallback(async () => {
    revokeAll(urls.current);
    urls.current = {};
    setPhotoUrls({});
    setNotes([]);
    try {
      await clearCaptureDb();
    } catch {
      /* Memory is already clear. */
    }
  }, []);

  return { photoUrls, notes, ready, problem, clearProblem, fullPhoto, putPhoto, deletePhoto, putNote, deleteNote, clearAll };
}

/* Asks the phone to keep this page's data, and reports whether there is room for an inspection. */
const ROOM_NEEDED = 300e6;
export async function checkRoom() {
  try {
    await navigator.storage?.persist?.();
    const { quota = 0, usage = 0 } = (await navigator.storage?.estimate?.()) || {};
    return !quota || quota - usage > ROOM_NEEDED;
  } catch {
    return true;
  }
}
