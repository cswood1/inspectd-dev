import { useRef } from "react";

export function NoteList({ notes, onDelete }) {
  const audioRef = useRef(null);
  if (!notes.length) return null;

  const play = (note) => {
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (!note.audioUrl) return;
      const audio = new Audio(note.audioUrl);
      audioRef.current = audio;
      audio.play().catch(() => {});
    } catch {
      /* Playback can fail without taking down the screen. */
    }
  };

  return (
    <div className="card grp note-list">
      <div className="gh">
        <b>Notes</b>
        <span>{notes.length}</span>
      </div>
      {notes.map((note) => (
        <div className="note-row" key={note.id} data-note={note.targetId}>
          <div className="meta">
            <b>{note.label}</b>
            <span>{note.transcript || "Voice note"}</span>
          </div>
          <button type="button" onClick={() => play(note)}>Play</button>
          <button type="button" onClick={() => onDelete(note.id)}>Delete</button>
        </div>
      ))}
    </div>
  );
}
