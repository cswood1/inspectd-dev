import { TOKEN, storeKey } from "./field.js";
import { cleanVin, vinAddsUp, wholeVin } from "../../supabase/functions/capture/vin.js";

/* Open inspections: started at /new with no order behind them. The phone makes the private token itself, so one
   can be started, and done, with no signal at all. sync.js tells Inspectd about it before anything else goes. */

export { cleanVin, vinAddsUp, wholeVin };
export const OPEN = TOKEN.startsWith("new_");
const ME = "inspectd_me_v1"; // the inspector, remembered for next time
const LIST = "inspectd_open_v1"; // open inspections begun on this phone
const START = storeKey("inspectd_start_v1"); // what Inspectd still has to be told: { inspector, details }

const read = (key) => {
  try {
    return JSON.parse(window.localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
};
/* false when the browser will not keep it, as in some private windows. */
const write = (key, value) => {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

export const me = () => read(ME) || { name: "", phone: "", email: "" };
export const inspectorOk = ({ name, phone }) => !!name.trim() && phone.replace(/\D/g, "").length >= 10;

/* Returns the new inspection's address, or "" when this browser cannot keep it. */
export function begin(inspector) {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = `new_${btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_")}`;
  write(ME, inspector);
  return write(`inspectd_start_v1:${token}`, { inspector }) ? `/i/${token}` : "";
}

export const toTell = () => (OPEN ? read(START) : null);
export const told = () => write(START, null);
export const needsVehicle = () => {
  const start = toTell();
  return !!start && !start.details;
};
export function setVehicle(details) {
  const start = toTell() || { inspector: me() };
  write(START, { ...start, details });
  const list = (read(LIST) || []).filter((item) => item.token !== TOKEN);
  write(LIST, [{ token: TOKEN, name: details.name, at: Date.now() }, ...list].slice(0, 30));
}

/* The ones on this phone that Inspectd does not have yet. */
export function unfinished() {
  const has = (base, token) => {
    try {
      return window.localStorage.getItem(`${base}:${token}`);
    } catch {
      return null;
    }
  };
  return (read(LIST) || [])
    .filter(({ token }) => has("inspectd_job_v1", token) && !has("inspectd_received_v1", token))
    .map((item) => ({ ...item, submitted: !!read(`inspectd_capture_v1:${item.token}`)?.submittedAt }));
}

/* ---------- the vehicle ---------- */

const SMALL = { KIA: "Kia", RAM: "Ram", FIAT: "Fiat", MINI: "Mini" };
const title = (text) =>
  String(text || "").trim().split(/([\s-]+)/).map((word) => SMALL[word] || (word.length <= 3 || /\d/.test(word) ? word : word[0] + word.slice(1).toLowerCase())).join("");
export const carName = ({ year, make, model }) => [year, make, model].map((part) => String(part || "").trim()).filter(Boolean).join(" ");

/* Year, make, model and body style from NHTSA's free decoder. null when it does not know the VIN; throws with no signal. */
export async function decodeVin(vin) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 9000);
  try {
    const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`, { signal: stop.signal });
    if (!res.ok) throw new Error("vin");
    const car = (await res.json()).Results?.[0] || {};
    if (!car.Make || !car.Model) return null;
    const shape = car.BodyClass || "";
    const size = Number(car.DisplacementL);
    // "Premium+BSD" is Premium. A list means the VIN does not say which, so nothing is claimed.
    const trim = /[,/;]/.test(car.Trim || "") ? "" : (car.Trim || "").split("+")[0].trim();
    return {
      year: car.ModelYear || "",
      make: title(car.Make),
      model: car.Model,
      trim: [trim, size ? `${size.toFixed(1)}L` : "", (car.DriveType || "").split("/")[0]].filter(Boolean).join(" · "),
      body: /pickup|truck/i.test(shape) ? "truck" : /sedan|coupe|convertible/i.test(shape) ? "sedan" : "suv",
    };
  } finally {
    clearTimeout(timer);
  }
}

/* The photo, small enough to go quickly but sharp enough to read, as text the server takes. */
export async function photoForReading(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [side, quality] of [[1800, 0.85], [1500, 0.75], [1200, 0.7]]) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      const text = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      canvas.width = 0;
      if (text.length < 1_900_000) return text;
    }
    return "";
  } finally {
    URL.revokeObjectURL(url);
  }
}
