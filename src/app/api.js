/* The capture app's server: one Supabase edge function (supabase/functions/capture). */
const SERVER = import.meta.env.VITE_CAPTURE_SERVER || "https://kdueuxfwnkwzwnjzcefq.supabase.co";

export class ServerError extends Error {
  constructor(status, code) {
    super(code || `server ${status}`);
    this.status = status;
    this.code = code || "";
  }
}

export async function call(action, body, wait = 20000) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), wait);
  try {
    // A plain text body keeps this a simple request, so a weak signal pays for one round trip and not two.
    const res = await fetch(`${SERVER}/functions/v1/capture`, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ action, ...body }), signal: stop.signal });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ServerError(res.status, data.error);
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/* Sends one file. Gives up only when nothing has moved for 30 seconds, so a slow upload is left to finish. */
export function upload(bucket, item, bytes, type) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let timer = 0;
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => xhr.abort(), 30000);
    };
    const fail = (status) => {
      clearTimeout(timer);
      reject(new ServerError(status, "upload"));
    };
    xhr.open("PUT", `${SERVER}/storage/v1/object/upload/sign/${bucket}/${item.path}?token=${encodeURIComponent(item.token)}`);
    xhr.setRequestHeader("Content-Type", type);
    xhr.setRequestHeader("x-upsert", "true");
    xhr.upload.onprogress = alive;
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        clearTimeout(timer);
        resolve();
      } else fail(xhr.status);
    };
    xhr.onerror = () => fail(0);
    xhr.onabort = () => fail(0);
    alive();
    xhr.send(new Blob([bytes], { type }));
  });
}
