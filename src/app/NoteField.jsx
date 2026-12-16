import { useEffect, useRef } from "react";
import { IconMic } from "./icons.jsx";
import { useHoldTalk } from "./holdTalk.js";
import { newNoteId } from "./captureStore.js";
import { DEMO, demoScript } from "./demo.js";

const canTranscribe = DEMO || (typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition));

/* One note field everywhere: a text box with a full-width Hold to talk button under it. Spoken words
   land in the box, where they can be read and fixed; typing works too, and Return saves. */
export function NoteField({ value, onChange, placeholder, targetId, targetLabel, library, onSubmit, demoHint = "" }) {
  const talk = useHoldTalk();
  const ended = useRef(false);
  const boxRef = useRef(null);
  const hasText = !!(value || "").trim();

  const shown = talk.listening ? `${value ? `${value} ` : ""}${talk.liveText}` : value;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.max(92, Math.min(box.scrollHeight, 200))}px`;
  }, [shown]);

  const down = (event) => {
    ended.current = false;
    talk.begin(event, DEMO ? demoScript(targetId, demoHint) : "");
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
      talk.setMicMessage("Recording saved. Live text is not available in this browser yet, so type anything you need.");
    }
  };

  const submit = () => {
    boxRef.current?.blur();
    if (onSubmit) onSubmit();
  };

  const saved = library.notes.filter((note) => note.targetId === targetId).length;
  const help = talk.micMessage
    || (talk.listening ? (canTranscribe ? "Listening. Let go when you are done." : "Recording. Let go when you are done.") : "")
    || (!hasText ? "Hold to talk, or tap the box to type." : "")
    || (saved ? (saved === 1 ? "1 recording saved" : `${saved} recordings saved`) : "");

  return (
    <div className="nf">
      <textarea
        ref={boxRef}
        className={"nf-text" + (talk.listening ? " rec" : "")}
        value={shown}
        placeholder={placeholder}
        rows={3}
        readOnly={talk.listening}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (hasText) submit();
          }
        }}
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
      {help ? <p className="nf-help">{help}</p> : null}
    </div>
  );
}
