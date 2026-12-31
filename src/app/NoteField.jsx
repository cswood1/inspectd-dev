import { useEffect, useRef, useState } from "react";
import { IconCheck, IconMic } from "./icons.jsx";
import { HOLD, useHoldTalk } from "./holdTalk.js";
import { newNoteId } from "./captureStore.js";
import { DEMO, demoScript, hasScript } from "./demo.js";
import { SENDS } from "./field.js";
import { readyVoice } from "./liveVoice.js";
import { tidyWords } from "../../supabase/functions/capture/words.js";

const desktop = typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches;
const liveSpeech = (typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition));

const LATER = "Recording saved. The words fill in once it is sent.";

/* One note field everywhere: a text box with a full-width Hold to talk button under it. Spoken words
   land in the box, where they can be read and fixed. While someone types, the button is Save text instead,
   then goes back to Hold to talk. Return still saves and moves on. */
export function NoteField({ value, onChange, placeholder, targetId, targetLabel, library, onSubmit, minHeight = 92, demoHint = "" }) {
  const talk = useHoldTalk();
  // The demo, and a desktop click-through of the systems checks, type out a sample note instead of recording.
  const scripted = DEMO || (desktop && hasScript(targetId));
  // Real inspections: live text whenever there is signal (liveVoice.js).
  const canTranscribe = scripted || (SENDS ? navigator.onLine !== false : liveSpeech);
  const ended = useRef(true); // no press waiting to be finished
  const boxRef = useRef(null);
  const buttonRef = useRef(null);
  const [typing, setTyping] = useState(false);
  const [kept, setKept] = useState(false); // Save text was just tapped
  const saving = useRef(false); // a finger is on Save text
  const hasText = !!(value || "").trim();
  const canSave = typing && hasText;

  useEffect(() => void (SENDS && readyVoice()), []);

  const shown = talk.listening || talk.settling ? `${value ? `${value} ` : ""}${talk.liveText}` : value;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.max(minHeight, Math.min(box.scrollHeight, 200))}px`;
  }, [shown]);

  // A long press on an iPhone would otherwise start selecting text, and end the hold.
  useEffect(() => {
    const button = buttonRef.current;
    if (!button || canSave) return undefined;
    const hold = (event) => event.preventDefault();
    button.addEventListener("touchstart", hold, { passive: false });
    return () => button.removeEventListener("touchstart", hold);
  }, [canSave]);

  // Keep the button in sight above the keyboard, or Save text would be behind it. The screen or sheet it sits
  // in gets just enough extra room at the bottom to lift it, and loses it again when the typing is done.
  useEffect(() => {
    const view = window.visualViewport;
    const box = buttonRef.current?.closest(".sheet, .scroll");
    if (!canSave || desktop || !view || !box) return undefined;
    const usual = parseFloat(getComputedStyle(box).paddingBottom) || 0;
    let extra = 0;
    const hidden = () => (buttonRef.current ? buttonRef.current.getBoundingClientRect().bottom + 10 - (view.offsetTop + view.height) : 0);
    const show = () => {
      if (hidden() <= 0) return;
      box.scrollTop += hidden();
      if (hidden() <= 0) return;
      extra += hidden();
      box.style.paddingBottom = `${usual + extra}px`;
      box.scrollTop += Math.max(0, hidden());
    };
    show();
    view.addEventListener("resize", show);
    const text = boxRef.current;
    text?.addEventListener("input", show);
    return () => {
      view.removeEventListener("resize", show);
      text?.removeEventListener("input", show);
      box.style.paddingBottom = "";
    };
  }, [canSave]);

  useEffect(() => {
    if (!kept) return undefined;
    const timer = window.setTimeout(() => setKept(false), 2500);
    return () => window.clearTimeout(timer);
  }, [kept]);

  // The words are stored as they are typed. This is the clear way to finish, and puts the keyboard away.
  const keep = () => {
    saving.current = false;
    setTyping(false);
    setKept(true);
    talk.setMicMessage("");
    boxRef.current?.blur();
  };
  // Leaving the box ends typing too, after a moment so a tap on Save text still lands on it.
  const left = () => window.setTimeout(() => {
    if (!saving.current && document.activeElement !== boxRef.current) setTyping(false);
  }, 400);

  const down = (event) => {
    setTyping(false);
    setKept(false);
    if (talk.begin(event, scripted ? demoScript(targetId, demoHint) : "", scripted)) ended.current = false;
  };
  const up = async () => {
    if (ended.current) return;
    ended.current = true;
    const result = await talk.finish();
    if (!result) return;
    if (SENDS && result.transcript) result.transcript = tidyWords(result.transcript, targetId);
    if (result.tooShort) {
      talk.setMicMessage(HOLD);
      return;
    }
    const stored = await library.putNote({
      id: newNoteId(),
      targetId,
      label: targetLabel,
      transcript: result.transcript || "",
      createdAt: Date.now(),
      audio: result.audio,
    });
    if (!stored) talk.setMicMessage("That recording did not save. Try again, or type it.");
    if (result.transcript) {
      onChange(value ? `${value.trim()} ${result.transcript}` : result.transcript);
    } else if (stored) {
      talk.setMicMessage(!SENDS ? "Recording saved without text. Carry on, or type it." : result.missed ? LATER : "Recording saved, but no words were heard.");
    }
  };

  const submit = () => {
    setTyping(false);
    boxRef.current?.blur();
    if (onSubmit) onSubmit();
  };

  const saved = library.notes.filter((note) => note.targetId === targetId).length;
  // Once the words have arrived, or been typed, there is nothing left to wait for.
  const message = talk.micMessage === LATER && hasText ? "" : talk.micMessage;
  const help = message
    || (talk.starting ? "Turning the microphone on." : "")
    || (kept ? "Text saved." : "")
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
        onChange={(event) => {
          setTyping(true);
          setKept(false);
          onChange(event.target.value);
        }}
        onBlur={left}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            if (hasText) submit();
          }
        }}
      />
      {canSave ? (
        <button
          ref={buttonRef}
          key="save"
          className="talk save"
          type="button"
          onPointerDown={(event) => {
            event.preventDefault(); // keeps the box in use until the tap is done
            saving.current = true;
          }}
          onPointerCancel={() => (saving.current = false)}
          onPointerLeave={() => {
            saving.current = false;
            left();
          }}
          onClick={keep}
        >
          <IconCheck /> Save text
        </button>
      ) : (
        <button
          ref={buttonRef}
          key="talk"
          className={"talk" + (talk.listening ? " rec" : "")}
          type="button"
          aria-label="Hold to talk"
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={up}
          onLostPointerCapture={up}
          onContextMenu={(event) => event.preventDefault()}
        >
          <IconMic /> {talk.listening ? (canTranscribe ? "Listening" : "Recording") : talk.starting || talk.settling ? "One moment" : "Hold to talk"}
        </button>
      )}
      {help ? <p className="nf-help">{help}</p> : null}
    </div>
  );
}
