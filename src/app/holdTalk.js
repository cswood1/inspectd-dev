import { useRef, useState } from "react";

const MIN_HOLD_MS = 350;

/* Simulated hold-to-talk. Nothing asks the device for a microphone. */
export function useHoldTalk(line = "") {
  const [listening, setListening] = useState(false);
  const [liveText, setLiveText] = useState("");
  const [micMessage, setMicMessage] = useState("");
  const holding = useRef(false);
  const started = useRef(0);
  const lineRef = useRef(line);
  lineRef.current = line;

  const begin = (event) => {
    if (event?.button != null && event.button !== 0) return;
    event?.preventDefault?.();
    try { event?.currentTarget?.setPointerCapture?.(event.pointerId); } catch { /* optional */ }
    if (holding.current) return;
    holding.current = true;
    started.current = Date.now();
    setMicMessage("");
    setLiveText(lineRef.current);
    setListening(true);
  };

  const finish = () => {
    if (!holding.current) return Promise.resolve(null);
    const elapsed = Date.now() - started.current;
    const text = lineRef.current;
    holding.current = false;
    setListening(false);
    setLiveText("");
    if (elapsed < MIN_HOLD_MS) return Promise.resolve({ tooShort: true, transcript: text, audio: null });
    return Promise.resolve({ tooShort: false, transcript: text, audio: null });
  };

  return { listening, liveText, micMessage, setMicMessage, begin, finish };
}
