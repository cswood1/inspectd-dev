import { useEffect, useRef, useState } from "react";

const MIN_HOLD_MS = 350;

export function formatHold(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/* Simulated hold-to-talk. Nothing asks the device for a microphone. */
export function useHoldTalk(line = "") {
  const [listening, setListening] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [micMessage, setMicMessage] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const holding = useRef(false);
  const started = useRef(0);
  const tick = useRef(0);
  const lineRef = useRef(line);
  lineRef.current = line;

  useEffect(() => () => clearInterval(tick.current), []);

  const begin = (event) => {
    if (event?.button != null && event.button !== 0) return;
    event?.preventDefault?.();
    try { event?.currentTarget?.setPointerCapture?.(event.pointerId); } catch { /* optional */ }
    if (holding.current) return;
    holding.current = true;
    started.current = Date.now();
    setMicMessage("");
    setLiveText("");
    setElapsed(0);
    setListening(true);
    clearInterval(tick.current);
    tick.current = setInterval(() => setElapsed(Date.now() - started.current), 200);
  };

  const finish = () => {
    if (!holding.current) return Promise.resolve(null);
    const elapsedMs = Date.now() - started.current;
    const text = lineRef.current;
    holding.current = false;
    clearInterval(tick.current);
    setListening(false);
    setLiveText("");
    setElapsed(0);
    if (elapsedMs < MIN_HOLD_MS) return Promise.resolve({ tooShort: true, transcript: text, audio: null });
    return Promise.resolve({ tooShort: false, transcript: text, audio: null });
  };

  return { listening, liveText, micMessage, setMicMessage, elapsed, begin, finish };
}

export function useTypewriter(text, speed = 28) {
  const [shown, setShown] = useState("");
  useEffect(() => {
    if (!text) {
      setShown("");
      return undefined;
    }
    setShown("");
    let index = 0;
    const timer = setInterval(() => {
      index += 1;
      setShown(text.slice(0, index));
      if (index >= text.length) clearInterval(timer);
    }, speed);
    return () => clearInterval(timer);
  }, [text, speed]);
  return shown;
}
