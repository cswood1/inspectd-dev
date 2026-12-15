import { useEffect, useState } from "react";
import { IconTarget } from "./icons.jsx";
import { loadMockBlob, mockPath } from "./data/captureManifest.js";

/* Demo shutter. A tap stores the slot's example image. No camera permission. */
export function ShotCamera({ shotKey, hint, caption, overlay, placeholder, onAccept, left, right, banner }) {
  const [readySrc, setReadySrc] = useState("");
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    setReadySrc("");
    setFlash(false);
    setBusy(false);
    const url = mockPath(shotKey);
    const img = new Image();
    img.onload = () => { if (!gone) setReadySrc(url); };
    img.onerror = () => { if (!gone) setReadySrc(""); };
    img.src = url;
    return () => { gone = true; };
  }, [shotKey]);

  const take = async () => {
    if (busy) return;
    setBusy(true);
    setFlash(true);
    try {
      const blob = await loadMockBlob(shotKey);
      await onAccept(blob);
    } finally {
      window.setTimeout(() => setFlash(false), 280);
      setBusy(false);
    }
  };

  return (
    <>
      <div className="vf" data-phase="mock">
        {placeholder}
        {readySrc ? <img className="shot-preview" src={readySrc} alt="" /> : null}
        {overlay}
        <div className="hint">
          <IconTarget />
          <span>{hint}</span>
        </div>
        <div className="capchip">
          <span>
            <small>Caption · automatic</small>
            <b>{caption}</b>
          </span>
        </div>
        <div className={"flash" + (flash ? " go" : "")} />
      </div>
      {banner}
      <div className="ctl">
        <div className="live">
          {left}
          <button className="shutter" type="button" aria-label="Take photo" onClick={take} disabled={busy}>
            <i />
          </button>
          {right}
        </div>
      </div>
    </>
  );
}
