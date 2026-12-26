import { useEffect, useRef } from "react";
import { IconMic } from "./icons.jsx";
import { useHoldTalk } from "./holdTalk.js";
import { newNoteId } from "./captureStore.js";
import { DEMO, demoScript, hasScript } from "./demo.js";
import { SENDS } from "./field.js";
import { readyVoice } from "./liveVoice.js";
import { tidyWords } from "../../supabase/functions/capture/words.js";

const desktop = typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches;
const liveSpeech = (typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition));

const LATER = "Recording saved. The words fill in once it is sent.";

/* One note field everywhere: a text box with a full-width Hold to talk button under it. Spoken words
   land in the box, where they can be read and fixed; typing works too, and Return saves. */
export function NoteField({ value, onChange, placeholder, targetId, targetLabel, library, onSubmit, minHeight = 92, demoHint = "" }) {
  const talk = useHoldTalk();
  // The demo, and a desktop click-through of the systems checks, type out a sample note instead of recording.
  const scripted = DEMO || (desktop && hasScript(targetId));
  // Real inspections: live text whenever there is signal (liveVoice.js).
  const canTranscribe = scripted || (SENDS ? navigator.onLine !== false : liveSpeech);
  const ended = useRef(false);
  const boxRef = useRef(null);
  const hasText = !!(value || "").trim();

  useEffect(() => void (SENDS && readyVoice()), []);

  const shown = talk.listening || talk.settling ? `${value ? `${value} ` : ""}${talk.liveText}` : value;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.max(minHeight, Math.min(box.scrollHeight, 200))}px`;
  }, [shown]);

  const down = (event) => {
    ended.current = false;
    talk.begin(event, scripted ? demoScript(targetId, demoHint) : "", scripted);
  };
  const up = async () => {
    if (ended.current) return;
    ended.current = true;
    const result = await talk.finish();
    if (!result) return;
    if (SENDS && result.transcript) result.transcript = tidyWords(result.transcript, targetId);
    if (result.tooShort) {
      talk.setMicMessage("Hold the mic while you talk.");
      return;
    }
    const kept = await library.putNote({
      id: newNoteId(),
      targetId,
      label: targetLabel,
      transcript: result.transcript || "",
      createdAt: Date.now(),
      audio: result.audio,
    });
    if (!kept) talk.setMicMessage("That recording did not save. Try again, or type it.");
    if (result.transcript) {
      onChange(value ? `${value.trim()} ${result.transcript}` : result.transcript);
    } else if (kept) {
      talk.setMicMessage(!SENDS ? "Recording saved without text. Carry on, or type it." : result.missed ? LATER : "Recording saved, but no words were heard.");
    }
  };

  const submit = () => {
    boxRef.current?.blur();
    if (onSubmit) onSubmit();
  };

  const saved = library.notes.filter((note) => note.targetId === targetId).length;
  // Once the words have arrived, or been typed, there is nothing left to wait for.
  const message = talk.micMessage === LATER && hasText ? "" : talk.micMessage;
  const help = message
    || (talk.settling ? "Getting the last words." : "")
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
        rows={minHeight < 92 ? 2 : 3}
        style={{ minHeight }}
        readOnly={talk.listening || talk.settling}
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
