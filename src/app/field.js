/* The real inspector app is its own page at /i/<token>: a real camera and microphone, no sample photos or
   notes, and it opens without signal. The dev click-through at /app and the shareable demo are separate. */
const match = typeof window !== "undefined" ? /^\/i\/([A-Za-z0-9_-]{1,64})\/?$/.exec(window.location.pathname) : null;
/* /new starts an inspection that no order is waiting for (open.js), then carries on at its own /i/<token>. */
export const NEW = typeof window !== "undefined" && /^\/new\/?$/.test(window.location.pathname);
export const FIELD = !!match;
export const TOKEN = match ? match[1] : "";

/* Each inspection keeps its own photos, notes and answers on the phone. */
export const storeKey = (base) => (TOKEN ? `${base}:${TOKEN}` : base);

/* The build inspectors use (inspectd-app) has no sample inspection anywhere. */
export const LIVE = import.meta.env.VITE_LIVE === "1";

/* Sample links stay on the phone. Every other link is a real inspection and sends to Inspectd. */
export const SENDS = FIELD && (LIVE || !TOKEN.startsWith("sample"));
