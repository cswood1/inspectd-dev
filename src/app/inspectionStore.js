import { useCallback, useEffect, useRef, useState } from "react";
import { STARTER_FUNCTIONS } from "./model.js";
import { storeKey } from "./field.js";

/* Everything the inspector records except photo and audio blobs, which live in IndexedDB (captureStore.js).
   Kept in localStorage so a reload or a backgrounded tab picks up where it left off. */
const KEY = storeKey("inspectd_capture_v1");

export function freshInspection() {
  return {
    conditions: { weather: "", lighting: "" },
    skipped: {}, // Section 1 shot id -> reason
    stamps: {}, // photo id -> { at, lat, lng, acc }
    seen: {}, // section id -> overview read
    steps: {}, // "cold" | "obd" -> { status, severity, note, photos: [] }
    functions: STARTER_FUNCTIONS.map((name, index) => ({ id: `fn-${index}`, name, starter: true })),
    section2Done: false,
    photos: [], // free captures in sections 3 to 7: { id, section, status, severity, caption }, plus tire on a wheel photo
    tread: {}, // tread shot id -> reading, such as 6/32
    recorded: {}, // note target id -> true, for a recording that has no text yet
    tireMatch: "", // optional note on mismatched tires
    narrative: "",
    others: [], // items added in the inspector overview that did not fit a section
    gapReasons: {}, // gap key -> reason
    attested: false,
    submittedAt: "",
  };
}

function load() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return freshInspection();
    return { ...freshInspection(), ...JSON.parse(raw) };
  } catch {
    return freshInspection();
  }
}

export function useInspection() {
  const [state, setState] = useState(load);
  const first = useRef(true);
  const [unsaved, setUnsaved] = useState(false);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
      setUnsaved(false);
    } catch {
      setUnsaved(true); // full or blocked: the page says so
    }
  }, [state]);

  const update = useCallback((fn) => setState((prev) => fn(prev)), []);
  const reset = useCallback(() => setState(freshInspection()), []);
  return [state, update, reset, unsaved];
}

/* Location is asked for once. A denial is remembered for the visit and photos carry the time only. */
let lastFix = null;
let denied = false;
export function stampNow() {
  const at = new Date().toISOString();
  if (!denied && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        lastFix = { lat: +pos.coords.latitude.toFixed(5), lng: +pos.coords.longitude.toFixed(5), acc: Math.round(pos.coords.accuracy) };
      },
      (err) => {
        if (err && err.code === 1) denied = true;
      },
      { enableHighAccuracy: false, maximumAge: 120000, timeout: 8000 },
    );
  }
  return lastFix ? { at, ...lastFix } : { at };
}

/* Words that arrived late go where the recording was made, unless the inspector has written there since. */
export function fillWords(insp, target, text) {
  const blank = (value) => !(value || "").trim();
  const inList = (name, field) => {
    if (!(insp[name] || []).some((item) => item.id === target && blank(item[field]))) return null;
    return { ...insp, [name]: insp[name].map((item) => (item.id === target ? { ...item, [field]: text } : item)) };
  };
  if (insp.steps[target]) return blank(insp.steps[target].note) ? { ...insp, steps: { ...insp.steps, [target]: { ...insp.steps[target], note: text } } } : insp;
  if (/^t-/.test(target)) return blank(insp.tread?.[target]) ? { ...insp, tread: { ...insp.tread, [target]: text } } : insp;
  if (target === "narrative") return blank(insp.narrative) ? { ...insp, narrative: text } : insp;
  if (target === "tire-match") return blank(insp.tireMatch) ? { ...insp, tireMatch: text } : insp;
  if (/^reason-/.test(target)) {
    const key = target.slice(7);
    return blank(insp.gapReasons[key]) ? { ...insp, gapReasons: { ...insp.gapReasons, [key]: text } } : insp;
  }
  return inList("functions", "note") || inList("others", "note") || inList("photos", "caption") || insp;
}

/* A note counts once it has words, or a recording whose text is still to come. */
export const noted = (insp, id, text) => !!(text || "").trim() || !!insp.recorded?.[id];
