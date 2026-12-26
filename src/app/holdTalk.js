import { useEffect, useRef, useState } from "react";
import { DEMO } from "./demo.js";
import { SENDS } from "./field.js";
import { listenLive } from "./liveVoice.js";

const MIN_HOLD_MS = 350;

function audioMime() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return "";
  const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"];
  return types.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

export function useHoldTalk() {
  const [listening, setListening] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [micMessage, setMicMessage] = useState("");
  const [settling, setSettling] = useState(false); // let go, and waiting for the last words
  const session = useRef(0);
  const holding = useRef(false);
  const started = useRef(0);
  const chunks = useRef([]);
  const transcript = useRef("");
  const recorderRef = useRef(null);
  const speechRef = useRef(null);
  const liveRef = useRef(null); // real inspections: live text from liveVoice.js
  const streamRef = useRef(null);
  const pending = useRef(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => () => {
    session.current += 1;
    try { recorderRef.current?.stop(); } catch { /* already stopped */ }
    try { speechRef.current?.stop(); } catch { /* already stopped */ }
    liveRef.current?.cancel();
    stopStream();
  }, []);

  const demoTimer = useRef(null);
  const demoText = useRef("");

  const scriptedRef = useRef(false);
  const begin = (event, script = "", scripted = DEMO) => {
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* pointer capture is optional */ }
    if (holding.current || pending.current) return;
    holding.current = true;
    started.current = Date.now();
    const token = session.current + 1;
    session.current = token;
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
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      holding.current = false;
      setMicMessage("Recording is not available in this browser.");
      return;
    }

    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      if (!holding.current || session.current !== token) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      let recorder;
      try {
        const mime = audioMime();
        recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      } catch {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        holding.current = false;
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
        holding.current = false;
        setMicMessage("Recording is not available in this browser.");
        return;
      }
      setListening(true);
      if (SENDS) {
        liveRef.current = listenLive(stream, (text) => {
          if (session.current === token) setLiveText(text);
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
      if (session.current !== token) return;
      holding.current = false;
      setListening(false);
      setMicMessage("Microphone is off. Allow it to record a note.");
    });
  };

  const finish = () => {
    if (pending.current) return pending.current;
    const elapsed = Date.now() - started.current;
    holding.current = false;
    session.current += 1;
    if (scriptedRef.current) {
      // Letting go early still keeps the whole sample note.
      window.clearInterval(demoTimer.current);
      setListening(false);
      setLiveText("");
      if (elapsed < MIN_HOLD_MS) return Promise.resolve({ tooShort: true });
      return Promise.resolve({ tooShort: false, audio: null, transcript: demoText.current });
    }
    const recorder = recorderRef.current;
    const speech = speechRef.current;
    recorderRef.current = null;
    speechRef.current = null;
    const live = liveRef.current;
    liveRef.current = null;
    try { speech?.stop(); } catch { /* already stopped */ }
    // Asked for at once, while the microphone is still open, so the last word is not cut off.
    const words = live && elapsed >= MIN_HOLD_MS ? live.finish() : null;
    if (live && !words) live.cancel();

    pending.current = new Promise((resolve) => {
      const done = (value) => {
        stopStream();
        setListening(false);
        setLiveText("");
        pending.current = null;
        resolve(value);
      };
      if (!recorder || recorder.state === "inactive") {
        done(elapsed < MIN_HOLD_MS ? { tooShort: true } : null);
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
    return pending.current;
  };

  return { listening, settling, liveText, micMessage, setMicMessage, begin, finish };
}
