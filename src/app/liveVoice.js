import { call } from "./api.js";
import { SENDS, TOKEN } from "./field.js";
import { deviceId, tellFirst } from "./sync.js";
import { listenQuery } from "../../supabase/functions/capture/words.js";

/* Live text while the inspector talks. The phone gets a short pass from the server, then streams its microphone
   straight to Deepgram. The recording itself is made separately (holdTalk.js), so when the signal is poor
   nothing is lost: this gives up quietly and the words are filled in once the recording is sent. */

const RATE = 16000;
const LISTEN = "wss://api.deepgram.com/v1/listen";

let pass = null; // { key, until }
let asking = null;
const good = () => pass && pass.until > Date.now() + 20000;

/* Asked for when a note field opens, so it is ready before the button is held. */
export function readyVoice() {
  if (!SENDS || navigator.onLine === false || good()) return asking;
  asking = asking || tellFirst().then(() => call("voice", { token: TOKEN, device: deviceId() }, 8000))
    .then((data) => {
      pass = { key: data.pass, until: Date.now() + data.seconds * 1000 };
    })
    .catch(() => {})
    .finally(() => {
      asking = null;
    });
  return asking;
}

/* Runs beside the page: brings the microphone down to 16 kHz so it fits through a weak signal. */
const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / ${RATE}; this.at = 0; this.sum = 0; this.n = 0; this.out = []; this.port.onmessage = () => { this.flush(); this.port.postMessage("end"); }; }
  flush() { if (this.out.length) { const a = new Int16Array(this.out); this.port.postMessage(a.buffer, [a.buffer]); this.out = []; } }
  process(inputs) {
    const x = inputs[0][0];
    if (x) for (let i = 0; i < x.length; i++) {
      this.sum += x[i]; this.n++; this.at++;
      if (this.at >= this.step) { this.at -= this.step; const v = Math.max(-1, Math.min(1, this.sum / this.n)); this.out.push(v * 32767); this.sum = 0; this.n = 0; }
    }
    if (this.out.length >= 1600) this.flush();
    return true;
  }
})`;
let tapUrl = "";

/* Returns { finish }: finish() resolves to the words, or null when they could not all be had. */
export function listenLive(stream, onText) {
  let ctx = null;
  let tap = null;
  let socket = null;
  let broken = false;
  let over = false;
  let closing = false;
  const waiting = []; // what was said before the line opened
  const said = [];
  let now = "";
  let settle;
  const done = new Promise((resolve) => (settle = resolve));
  const words = () => [...said, now].filter(Boolean).join(" ");

  const stop = () => {
    over = true;
    try { tap?.disconnect(); } catch { /* not connected */ }
    ctx?.close().catch(() => {});
    try { socket?.close(); } catch { /* already closed */ }
  };
  const fail = () => {
    broken = true;
    settle(null);
    stop();
  };
  const send = (data) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(data);
    else waiting.push(data);
  };

  const listen = async () => {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      ctx = new Context();
      ctx.resume?.().catch(() => {});
      tapUrl = tapUrl || URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
      await ctx.audioWorklet.addModule(tapUrl);
      if (over) return;
      tap = new AudioWorkletNode(ctx, "tap", { numberOfOutputs: 1 });
      tap.port.onmessage = (event) => (event.data === "end" ? hangUp() : send(event.data));
      ctx.createMediaStreamSource(stream).connect(tap);
      tap.connect(ctx.destination); // it makes no sound; Safari only runs what is connected
    } catch {
      fail();
    }
  };
  const dial = async () => {
    await readyVoice();
    if (over) return;
    if (!good()) return fail();
    socket = new WebSocket(`${LISTEN}?${listenQuery({ encoding: "linear16", sample_rate: String(RATE), channels: "1", interim_results: "true" })}`, ["bearer", pass.key]);
    socket.binaryType = "arraybuffer";
    socket.onopen = () => waiting.splice(0).forEach((data) => socket.send(data));
    socket.onmessage = (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      if (data.type === "Metadata" && closing) return settle(words());
      if (data.type !== "Results") return;
      const text = data.channel?.alternatives?.[0]?.transcript || "";
      if (data.is_final) {
        if (text) said.push(text);
        now = "";
      } else now = text;
      if (!over) onText(words());
    };
    socket.onerror = () => fail();
    socket.onclose = () => (closing ? settle(words()) : fail());
  };
  /* Everything heard so far has gone; ask for the last words. */
  const hangUp = () => {
    closing = true;
    send(JSON.stringify({ type: "CloseStream" }));
  };

  if (navigator.onLine === false) fail();
  else {
    listen();
    dial();
  }

  return {
    finish: async () => {
      if (broken || !tap) {
        fail();
        return null;
      }
      tap.port.postMessage("end");
      const late = new Promise((resolve) => setTimeout(() => resolve(null), 3500));
      const text = await Promise.race([done, late]);
      stop();
      return text || null; // nothing heard live: the recording gets its own turn once it is sent
    },
    cancel: stop,
  };
}
