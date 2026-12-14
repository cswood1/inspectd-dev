/*
 * Inspection references: the one human identifier an inspection has, everywhere people see one
 * (docs/platform/decisions.md, "Job references"). "INS-" plus four digits, sequential from INS-1001.
 * The oldest record is INS-1001; each newer one takes the next number. Never derived from the internal id.
 * In production the database assigns it on insert; here the seed and portalServer.js call newRef.
 */

export const REF_START = 1001;
export const REF_RE = /^INS-(?:[1-9]\d{3}|(?:[EC]-)?\d{4}-[A-Z0-9]{4})$/;
const LIVE_HEX = "0123456789ABCDEF";

/** INS-1001 for 1001. */
export const formatRef = n => `INS-${n}`;

/** The next sequential reference after every one in `taken` (a Set), added to it. */
export function newRef(taken){
  let n = REF_START - 1;
  for (const s of taken) {
    const m = /^INS-(\d{4})$/.exec(String(s));
    if (m) n = Math.max(n, Number(m[1]));
  }
  const ref = formatRef(n + 1);
  taken.add(ref);
  return ref;
}

/** Generate a live inspection reference in INS-E-YYMM-XXXX (Enterprise) or INS-C-YYMM-XXXX (Consumer) format. */
export function newLiveRef(taken, isoDate = null, rand = null, kind = "E"){
  const d = isoDate ? new Date(isoDate) : new Date();
  const valid = !isNaN(d.getTime()) ? d : new Date();
  const yy = String(valid.getUTCFullYear()).slice(-2);
  const mm = String(valid.getUTCMonth() + 1).padStart(2, "0");
  const k = String(kind || "E").toUpperCase();
  const prefix = k === "C" || k === "CONSUMER" ? "C" : "E";
  const nextHex4 = () => {
    if (typeof rand === "function") {
      return Array.from({length: 4}, () => LIVE_HEX[Math.floor(rand() * 16)]).join("");
    }
    const bytes = new Uint8Array(2);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  };
  let ref = "";
  for (let i = 0; i < 64; i++) {
    ref = `INS-${prefix}-${yy}${mm}-${nextHex4()}`;
    if (!taken || !taken.has(ref)) break;
  }
  taken?.add(ref);
  return ref;
}

/** A reference as typed, in any case, with or without dashes ("inse26128e8b", "INS-E-2612-8E8B", "ins1001"), as stored, or null. */
export function normRef(s){
  const k = String(s || "").trim().toUpperCase().replace(/[\s-]/g, "");
  const typed = k.match(/^INS([EC])(\d{4})([A-Z0-9]{4})$/);
  if (typed) return `INS-${typed[1]}-${typed[2]}-${typed[3]}`;
  const live = k.match(/^INS(\d{4})([A-Z0-9]{4})$/);
  if (live) return `INS-${live[1]}-${live[2]}`;
  const seq = k.match(/^INS(\d{4})$/);
  if (!seq) return null;
  const ref = `INS-${seq[1]}`;
  return REF_RE.test(ref) ? ref : null;
}

/** Rewrite one row's stored reference string everywhere inside the row (including email subjects). */
export function replaceRowRef(row, next){
  const prev = row.ref;
  if (!prev || prev === next) { row.ref = next; return; }
  const walk = (obj) => {
    if (!obj || typeof obj !== "object") return;
    if (Array.isArray(obj)) { obj.forEach(walk); return; }
    for (const k of Object.keys(obj)) {
      const v = obj[k];
      if (typeof v === "string") obj[k] = v.split(prev).join(next);
      else if (v && typeof v === "object") walk(v);
    }
  };
  walk(row);
}

/**
 * Rewrite each row's reference to INS-1001, INS-1002, … in created_at order (oldest first), and the same
 * string anywhere that row already stored it (email subjects). Newest row gets the highest number.
 */
export function stampSequentialRefs(rows){
  const order = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at) || String(a.id).localeCompare(String(b.id)));
  order.forEach((row, i) => replaceRowRef(row, formatRef(REF_START + i)));
}

/** What a search box matches a job's references against: our reference with and without dashes, and the customer's. */
export const refHay = (ref, customerRef = "") => [ref || "", (ref || "").replace(/-/g, ""), customerRef || ""].join(" ").toLowerCase();
