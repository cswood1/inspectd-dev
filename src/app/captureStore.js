import { useCallback, useEffect, useRef, useState } from "react";
import { photoUrl } from "./model.js";
import { FIELD, storeKey } from "./field.js";
import { preparePhoto } from "./photoPrep.js";

const DB_NAME = storeKey("inspectd-capture");
const DB_VERSION = 2; // 2: small copies of the photos, for the tiles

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

async function writePhoto(id, photo, thumb) {
  await withStore(["photos", "thumbs"], "readwrite", (tx) => {
    tx.objectStore("photos").put(photo, id);
    if (thumb) tx.objectStore("thumbs").put(thumb, id);
    else tx.objectStore("thumbs").delete(id);
  });
}

async function removePhoto(id) {
  await withStore(["photos", "thumbs"], "readwrite", (tx) => {
    tx.objectStore("photos").delete(id);
    tx.objectStore("thumbs").delete(id);
  });
}

async function writeNote(note) {
  await withStore(["notes"], "readwrite", (tx) => {
    tx.objectStore("notes").put(note);
  });
}

async function removeNote(id) {
  await withStore(["notes"], "readwrite", (tx) => {
    tx.objectStore("notes").delete(id);
  });
}

async function clearCaptureDb() {
  await withStore(["photos", "thumbs", "notes"], "readwrite", (tx) => {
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
