import { useRef } from "react";
import { IconMic } from "./icons.jsx";
import { captionFor, cannedLine } from "./data/captureManifest.js";
import { formatHold, useHoldTalk, useTypewriter } from "./holdTalk.js";
import { newNoteId } from "./captureStore.js";

export function Hold({ label = "Hold to talk", line, targetId, targetLabel, library, onDone, committed, compact = false }) {
  const spoken = line || cannedLine(targetId, targetLabel);
  const talk = useHoldTalk(spoken);
  const typed = useTypewriter(committed || "");
  const ended = useRef(false);

  const down = (event) => {
    ended.current = false;
    talk.begin(event);
  };
  const up = async () => {
    if (ended.current) return;
    ended.current = true;
    const result = await talk.finish();
    if (!result) return;
    if (result.tooShort) {
      talk.setMicMessage("Hold to record a note.");
      return;
    }
    if (library) {
      await library.putNote({
        id: newNoteId(),
        targetId,
        label: targetLabel || label,
        transcript: result.transcript || "",
        createdAt: Date.now(),
        audio: null,
      });
    }
    if (result.transcript && onDone) onDone(result.transcript);
  };

  return (
    <div className={"hold-wrap" + (compact ? " compact" : "")}>
      <button
        className={(compact ? "cap-mic" : "talk") + (talk.listening ? " rec" : "")}
        type="button"
        aria-label="Hold to talk"
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
        onContextMenu={(event) => event.preventDefault()}
      >
        <IconMic />
        {talk.listening ? <span className="hold-timer">{formatHold(talk.elapsed)}</span> : (compact ? "Caption" : label)}
      </button>
      {typed ? <p className="cap-typed">{typed}</p> : null}
      {talk.micMessage ? <p className="mic-msg">{talk.micMessage}</p> : null}
    </div>
  );
}

export function PhotoCaption({ slotId, saved, onSave }) {
  const line = captionFor(slotId);
  if (!line) return null;
  return (
    <Hold
      compact
      label="Caption"
      line={line}
      targetId={slotId}
      targetLabel="Caption"
      committed={saved || ""}
      onDone={(text) => onSave(slotId, text)}
    />
  );
}
