import { useEffect, useRef } from "react";
import { IconCheck, IconMic } from "./icons.jsx";
import { useHoldTalk } from "./holdTalk.js";
import { newNoteId } from "./captureStore.js";

const canTranscribe = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

/* One composer for every note, like a messaging app: an empty box offers the mic (hold to talk),
   a box with text in it offers a checkmark that saves. Return saves too. Spoken words land in the
   box, where they can be read and fixed. */
export function NoteField({ value, onChange, placeholder, targetId, targetLabel, library, onSubmit }) {
  const talk = useHoldTalk();
  const ended = useRef(false);
  const boxRef = useRef(null);
  const hasText = !!(value || "").trim();

  const shown = talk.listening ? `${value ? `${value} ` : ""}${talk.liveText}` : value;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 180)}px`;
  }, [shown]);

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
    || (!hasText ? "Hold the mic to talk, or type." : "")
    || (saved ? (saved === 1 ? "1 recording saved" : `${saved} recordings saved`) : "");

  return (
    <div className="nf">
      <div className={"composer" + (talk.listening ? " rec" : "")}>
        <textarea
          ref={boxRef}
          className="nf-text"
          value={shown}
          placeholder={placeholder}
          rows={1}
          readOnly={talk.listening}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (hasText) submit();
            }
          }}
        />
        {hasText && !talk.listening ? (
          <button className="cmp-btn send" type="button" aria-label="Save note" onClick={submit}>
            <IconCheck />
          </button>
        ) : (
          <button
            className={"cmp-btn mic" + (talk.listening ? " on" : "")}
            type="button"
            aria-label="Hold to talk"
            onPointerDown={down}
            onPointerUp={up}
            onPointerCancel={up}
            onLostPointerCapture={up}
            onContextMenu={(event) => event.preventDefault()}
          >
            <IconMic />
          </button>
        )}
      </div>
      {help ? <p className="nf-help">{help}</p> : null}
    </div>
  );
}
