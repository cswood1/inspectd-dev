/* The camera and the microphone, kept between uses.

   Chrome on an iPhone drops a "Camera access allowed" banner over the page each time a site's camera goes from off
   to on, and the same for the microphone. Turning them off after every photo and every hold brought it back every
   time. So they are paused instead (a paused microphone hears nothing, a paused camera sees nothing), and turned
   off for real once unused for a while, or when the inspector leaves the page. */

const IDLE_MS = 3 * 60 * 1000;
const WAKE_MS = 1000; // a phone can need a moment to give a paused one back

function kept(open) {
  let stream = null;
  let opening = null;
  let holder = null; // whoever is using it now
  let timer = 0;

  const track = () => stream?.getTracks()[0];
  const off = () => {
    window.clearTimeout(timer);
    stream?.getTracks().forEach((item) => item.stop());
    stream = null;
  };
  const pause = () => {
    if (!stream) return;
    if (document.visibilityState === "hidden") return void off();
    stream.getTracks().forEach((item) => (item.enabled = false));
    window.clearTimeout(timer);
    timer = window.setTimeout(off, IDLE_MS);
  };
  const awake = async () => {
    const mine = track();
    if (!mine || mine.readyState !== "live") return false;
    mine.enabled = true;
    if (mine.muted) {
      await new Promise((resolve) => {
        const wait = window.setTimeout(resolve, WAKE_MS);
        mine.addEventListener("unmute", () => {
          window.clearTimeout(wait);
          resolve();
        }, { once: true });
      });
    }
    return mine === track() && mine.readyState === "live" && !mine.muted;
  };
  const get = async () => {
    if (await awake()) return stream;
    if (!holder) return stream; // let go meanwhile: nothing to open
    if (!opening) {
      off();
      opening = open().then((fresh) => {
        stream = fresh;
        if (!holder) pause(); // let go while the phone was still asking
        return fresh;
      }).finally(() => (opening = null));
    }
    return opening;
  };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && !holder) off();
  });
  window.addEventListener("pagehide", off);

  return {
    /* { ready, release }: ready resolves to the stream. Only the latest holder's release counts. */
    take() {
      const me = {};
      holder = me;
      window.clearTimeout(timer);
      return {
        ready: get(),
        release() {
          if (holder !== me) return;
          holder = null;
          pause();
        },
      };
    },
    off() {
      if (!holder) off();
    },
  };
}

export const microphone = kept(() => navigator.mediaDevices.getUserMedia({ audio: true }));

export const camera = kept(async () => {
  const attempts = [
    // Ask for full resolution. Without a size most phones hand back 640x480, too low for a report or for CV.
    { video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false },
    { video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
    { video: { facingMode: { ideal: "environment" } }, audio: false },
    { video: true, audio: false },
  ];
  let lastError;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
      const name = error?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") throw error;
    }
  }
  throw lastError || new Error("camera");
});
