import { useState } from "react";
import { IconTarget } from "./icons.jsx";

/* Demo shutter. A tap marks the slot. No camera and no photo file. */
export function ShotCamera({ shotKey, hint, caption, overlay, onAccept, plain = false }) {
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);

  const take = async () => {
    if (busy) return;
    setBusy(true);
    setFlash(true);
    try {
      await onAccept();
    } finally {
      window.setTimeout(() => setFlash(false), 280);
      setBusy(false);
    }
  };

  return (
    <>
      <div className={"vf" + (plain ? " plain" : "")} data-phase="mock" data-shot={shotKey}>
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
      <div className="ctl">
        <div className="live solo">
          <button className="shutter" type="button" aria-label="Take photo" onClick={take} disabled={busy}>
            <i />
          </button>
        </div>
      </div>
    </>
  );
}
