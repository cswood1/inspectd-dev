import { useCallback, useEffect, useRef, useState } from "react";
import { photoUrl } from "./model.js";

const DB_NAME = "inspectd-capture";
const DB_VERSION = 1;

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
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos");
      if (!db.objectStoreNames.contains("notes")) db.createObjectStore("notes");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore(names, mode, run) {
  const db = await openDb();
  try {
    const tx = db.transaction(names, mode);
    const result = await run(tx);
    await transactionDone(tx);
    return result;
  } finally {
    db.close();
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

async function readCapture() {
  return withStore(["photos", "notes"], "readonly", async (tx) => {
    const photoStore = tx.objectStore("photos");
    const keys = await requestToPromise(photoStore.getAllKeys());
    const values = await requestToPromise(photoStore.getAll());
    const notes = await requestToPromise(tx.objectStore("notes").getAll());
    const photos = {};
    keys.forEach((key, index) => {
      photos[key] = values[index];
    });
    return { photos, notes: notes || [] };
  });
}

async function writePhoto(id, blob) {
  await withStore(["photos"], "readwrite", (tx) => {
    tx.objectStore("photos").put(blob, id);
  });
}

async function removePhoto(id) {
  await withStore(["photos"], "readwrite", (tx) => {
    tx.objectStore("photos").delete(id);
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
  await withStore(["photos", "notes"], "readwrite", (tx) => {
    tx.objectStore("photos").clear();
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

  const putPhoto = useCallback(async (id, blob) => {
    if (urls.current[id]) URL.revokeObjectURL(urls.current[id]);
    const url = URL.createObjectURL(blob);
    urls.current[id] = url;
    setPhotoUrls((prev) => ({ ...prev, [id]: url }));
    try {
      await writePhoto(id, blob);
    } catch {
      /* The object URL still shows the shot for this visit. */
    }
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
    const audioUrl = note.audio instanceof Blob ? URL.createObjectURL(note.audio) : "";
    if (audioUrl) urls.current[`note:${note.id}`] = audioUrl;
    const visible = {
      id: note.id,
      targetId: note.targetId,
      label: note.label || "Note",
      transcript: note.transcript || "",
      createdAt: note.createdAt || Date.now(),
      audioUrl,
    };
    setNotes((prev) => [visible, ...prev.filter((item) => item.id !== note.id)]);
    try {
      await writeNote({
        id: note.id,
        targetId: note.targetId,
        label: visible.label,
        transcript: visible.transcript,
        createdAt: visible.createdAt,
        audio: note.audio,
      });
    } catch {
      /* Kept in memory for this visit. */
    }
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

  return { photoUrls, notes, ready, putPhoto, deletePhoto, putNote, deleteNote, clearAll };
}
