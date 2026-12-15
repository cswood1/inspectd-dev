import { useRef } from "react";
import { IconMic } from "./icons.jsx";
import { useHoldTalk } from "./holdTalk.js";
import { newNoteId } from "./captureStore.js";

const canTranscribe = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

/* Voice first, text always editable. Holding the mic records audio and, where the browser can, transcribes live.
   The words land in the box, where the inspector can read and fix them. */
export function NoteField({ value, onChange, placeholder, targetId, targetLabel, library }) {
  const talk = useHoldTalk();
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
      talk.setMicMessage("Hold the mic while you talk.");
      return;
    }
    await library.putNote({
      id: newNoteId(),
      targetId,
      label: targetLabel,
      transcript: result.transcript || "",
      createdAt: Date.now(),
      audio: result.audio,
    });
    if (result.transcript) {
      onChange(value ? `${value.trim()} ${result.transcript}` : result.transcript);
    } else {
      talk.setMicMessage("Recording saved. Live text is not available in this browser yet, so type anything you need here.");
    }
  };

  const saved = library.notes.filter((note) => note.targetId === targetId).length;

  return (
    <div className="nf">
      <textarea
        className="nf-text"
        value={talk.listening ? `${value ? `${value} ` : ""}${talk.liveText}` : value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        readOnly={talk.listening}
        rows={3}
      />
      <button
        className={"talk" + (talk.listening ? " rec" : "")}
        type="button"
        aria-label="Hold to talk"
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
        onContextMenu={(event) => event.preventDefault()}
      >
        <IconMic /> {talk.listening ? (canTranscribe ? "Listening" : "Recording") : "Hold to talk"}
      </button>
      {talk.micMessage ? <p className="mic-msg">{talk.micMessage}</p> : null}
      {saved > 0 && !talk.micMessage ? (
        <p className="nf-meta">{saved === 1 ? "1 recording saved" : `${saved} recordings saved`}</p>
      ) : null}
    </div>
  );
}
