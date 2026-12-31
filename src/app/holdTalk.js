import { useEffect, useRef, useState } from "react";
import { DEMO } from "./demo.js";
import { SENDS } from "./field.js";
import { listenLive } from "./liveVoice.js";

const MIN_HOLD_MS = 350;
const ASKED_MS = 1500; // the microphone took this long: the phone was asking for permission
const KEEP_MS = 15000; // how long the microphone stays ready after that
export const HOLD = "Hold the button down while you talk.";
const READY = "Microphone is on. Hold the button and talk.";

function audioMime() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

export function useHoldTalk() {
  const [listening, setListening] = useState(false);
  const [starting, setStarting] = useState(false); // held, and the microphone is not on yet
  const [liveText, setLiveText] = useState("");
  const [micMessage, setMicMessage] = useState("");
  const [settling, setSettling] = useState(false); // let go, and waiting for the last words
  const press = useRef(null); // the latest press: { released, over }, over once it has ended without a recording
  const started = useRef(0);
  const chunks = useRef([]);
  const transcript = useRef("");
  const recorderRef = useRef(null);
  const speechRef = useRef(null);
  const liveRef = useRef(null); // real inspections: live text from liveVoice.js
  const streamRef = useRef(null);
  const pending = useRef(null);
  const ready = useRef(null); // a microphone just allowed, kept for the next hold: { stream, timer }

  const dropReady = () => {
    if (!ready.current) return;
    window.clearTimeout(ready.current.timer);
    ready.current.stream.getTracks().forEach((track) => track.stop());
    ready.current = null;
  };
  const takeReady = () => {
    const kept = ready.current;
    if (!kept) return null;
    if (!kept.stream.getAudioTracks().some((track) => track.readyState === "live" && !track.muted)) {
      dropReady();
      return null;
    }
    window.clearTimeout(kept.timer);
    ready.current = null;
    return kept.stream;
  };

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => () => {
    press.current = null;
    try { recorderRef.current?.stop(); } catch { /* already stopped */ }
    try { speechRef.current?.stop(); } catch { /* already stopped */ }
    liveRef.current?.cancel();
    stopStream();
    dropReady();
  }, []);

  const demoTimer = useRef(null);
  const demoText = useRef("");

  const scriptedRef = useRef(false);
  /* Returns true when this press is the one to finish. */
  const begin = (event, script = "", scripted = DEMO) => {
    if (event.button != null && event.button !== 0) return false;
    event.preventDefault();
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* pointer capture is optional */ }
    // Still recording from a press whose release never arrived: letting go now ends it.
    if (recorderRef.current) return true;
    if (pending.current) return false;
    const mine = { released: false };
    press.current = mine;
    started.current = Date.now();
    const asking = Date.now();
    chunks.current = [];
    transcript.current = "";
    setMicMessage("");
    setLiveText("");

    scriptedRef.current = scripted;
    if (scripted) {
      // The demo types a sample note word by word, as live transcription would.
      const words = (script || "").split(" ").filter(Boolean);
      demoText.current = script || "";
      let count = 0;
      setListening(true);
      window.clearInterval(demoTimer.current);
      demoTimer.current = window.setInterval(() => {
        count += 1;
        transcript.current = words.slice(0, count).join(" ");
        setLiveText(transcript.current);
        if (count >= words.length) window.clearInterval(demoTimer.current);
      }, 140);
      return true;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setMicMessage("Recording is not available in this browser.");
      return false;
    }

    setStarting(true);
    const kept = takeReady();
    (kept ? Promise.resolve(kept) : navigator.mediaDevices.getUserMedia({ audio: true })).then((stream) => {
      // The phone asked for permission, so the finger left the button to answer, whether or not the page was told.
      const asked = Date.now() - asking > ASKED_MS;
      if (press.current !== mine) { // closed, or pressed again since
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      if (asked || mine.released) {
        setStarting(false);
        mine.over = true;
        if (asked) {
          dropReady();
          ready.current = { stream, timer: window.setTimeout(dropReady, KEEP_MS) };
          setMicMessage(READY);
        } else stream.getTracks().forEach((track) => track.stop());
        return;
      }
      setStarting(false);
      streamRef.current = stream;
      let recorder;
      try {
        const mime = audioMime();
        recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setMicMessage("Recording is not available in this browser.");
        return;
      }
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size) chunks.current.push(ev.data);
      };
      recorderRef.current = recorder;
      try {
        recorder.start(200);
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setMicMessage("Recording is not available in this browser.");
        return;
      }
      started.current = Date.now(); // from when it could hear, not from the press
      setListening(true);
      if (SENDS) {
        liveRef.current = listenLive(stream, (text) => {
          if (!mine.released) setLiveText(text);
        });
        return;
      }
      const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Speech) return;
      try {
        const speech = new Speech();
        speech.continuous = true;
        speech.interimResults = true;
        speech.onresult = (ev) => {
          let text = "";
          for (let i = 0; i < ev.results.length; i += 1) text += ev.results[i][0].transcript;
          transcript.current = text.trim();
          setLiveText(transcript.current);
        };
        speech.onerror = () => {};
        speech.start();
        speechRef.current = speech;
      } catch {
        /* A transcript is optional. The audio note still saves. */
      }
    }).catch(() => {
      if (press.current !== mine) return;
      mine.over = true;
      setStarting(false);
      setListening(false);
      setMicMessage("Microphone is off. Allow it for this site in your phone settings, or type.");
    });
    return true;
  };

  const finish = () => {
    if (pending.current) return pending.current;
    const elapsed = Date.now() - started.current;
    if (press.current) press.current.released = true;
    if (scriptedRef.current) {
      // Letting go early still keeps the whole sample note.
      window.clearInterval(demoTimer.current);
      setListening(false);
      setLiveText("");
      if (elapsed < MIN_HOLD_MS) return Promise.resolve({ tooShort: true });
      return Promise.resolve({ tooShort: false, audio: null, transcript: demoText.current });
    }
    setStarting(false);
    const recorder = recorderRef.current;
    if (!recorder && press.current?.over) return Promise.resolve(null); // already said why
    if (!recorder) {
      // Let go before the microphone was on. Nothing to wait for, and the button must work again next time.
      return Promise.resolve({ tooShort: true });
    }
    const speech = speechRef.current;
    recorderRef.current = null;
    speechRef.current = null;
    const live = liveRef.current;
    liveRef.current = null;
    try { speech?.stop(); } catch { /* already stopped */ }
    // Asked for at once, while the microphone is still open, so the last word is not cut off.
    const words = live && elapsed >= MIN_HOLD_MS ? live.finish() : null;
    if (live && !words) live.cancel();

    let ended = false;
    const ending = new Promise((resolve) => {
      const done = (value) => {
        ended = true;
        stopStream();
        setListening(false);
        setLiveText("");
        pending.current = null;
        resolve(value);
      };
      if (recorder.state === "inactive") {
        setMicMessage("The microphone stopped. Try again, or type it.");
        done(null);
        return;
      }
      recorder.onstop = () => {
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunks.current, { type });
        if (elapsed < MIN_HOLD_MS) {
          done({ tooShort: true });
          return;
        }
        if (!blob.size) {
          setMicMessage("No audio recorded.");
          done(null);
          return;
        }
        if (words) {
          // The button is let go straight away; the words follow in a moment.
          setListening(false);
          setSettling(true);
          words.then((text) => {
            setSettling(false);
            done({ tooShort: false, audio: blob, transcript: (text || "").trim(), missed: text === null });
          });
          return;
        }
        done({ tooShort: false, audio: blob, transcript: transcript.current.trim() });
      };
      try {
        recorder.stop();
      } catch {
        setMicMessage("No audio recorded.");
        done(null);
      }
    });
    // Only while it is still going: anything already ended above has cleared itself.
    if (!ended) pending.current = ending;
    return ending;
  };

  return { listening, starting, settling, liveText, micMessage, setMicMessage, begin, finish };
}
