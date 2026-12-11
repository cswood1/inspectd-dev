/*
 * Inspection references: the one human identifier an inspection has, everywhere people see one
 * (docs/platform/decisions.md, "Job references"). "INS-" plus four digits, sequential from INS-1001.
 * The oldest record is INS-1001; each newer one takes the next number. Never derived from the internal id.
 * In production the database assigns it on insert; here the seed and portalServer.js call newRef.
 */

export const REF_START = 1001;
export const REF_RE = /^INS-[1-9]\d{3}$/;

/** INS-1001 for 1001. */
export const formatRef = n => `INS-${n}`;

/** The next reference after every one in `taken` (a Set), added to it. The first is INS-1001. */
export function newRef(taken){
  let n = REF_START - 1;
  for (const s of taken) {
    const m = /^INS-(\d+)$/.exec(String(s));
    if (m) n = Math.max(n, Number(m[1]));
  }
  const ref = formatRef(n + 1);
  taken.add(ref);
  return ref;
}

/** A reference as typed, in any case, with or without the dash ("ins1001", "INS-1001"), as stored, or null. */
export function normRef(s){
  const k = String(s || "").trim().toUpperCase().replace(/[\s-]/g, "");
  const m = k.match(/^INS(\d{4})$/);
  if (!m) return null;
  const ref = `INS-${m[1]}`;
  return REF_RE.test(ref) ? ref : null;
}

/**
 * Rewrite each row's reference to INS-1001, INS-1002, … in created_at order (oldest first), and the same
 * string anywhere that row already stored it (email subjects). Newest row gets the highest number.
 */
export function stampSequentialRefs(rows){
  const order = [...rows].sort((a, b) => a.created_at.localeCompare(b.created_at) || String(a.id).localeCompare(String(b.id)));
  order.forEach((row, i) => {
    const next = formatRef(REF_START + i), prev = row.ref;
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
  });
}

/** What a search box matches a job's references against: our reference with and without the dash, and the customer's. */
export const refHay = (ref, customerRef = "") => [ref || "", (ref || "").replace("-", ""), customerRef || ""].join(" ").toLowerCase();
