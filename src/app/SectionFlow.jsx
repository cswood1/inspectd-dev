import { useEffect, useRef, useState } from "react";
import { BatteryIcon, IconBack, IconCheck, IconMic, SignalIcon } from "./icons.jsx";
import {
  FLOW,
  ISSUE_LINE,
  SAMPLE_REPORT_URL,
  stillNeeded,
} from "./sectionsData.js";
import { newNoteId, shotImage } from "./captureStore.js";
import { useHoldTalk } from "./holdTalk.js";
import { cannedLine, PLACEHOLDER, mockPath } from "./data/captureManifest.js";
import { ShotCamera } from "./ShotCamera.jsx";
import { NoteList } from "./NoteList.jsx";

function StatusBar() {
  return (
    <div className="sb">
      <span>9:41</span>
      <span className="r">
        <SignalIcon />
        <BatteryIcon />
      </span>
    </div>
  );
}

function Hold({ label, targetId, targetLabel, library, onDone }) {
  const talk = useHoldTalk(cannedLine(targetId, targetLabel));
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
      if (result.transcript && onDone) onDone(result.transcript);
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
    if (result.transcript && onDone) onDone(result.transcript);
  };
  return (
    <div className="hold-wrap">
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
        <IconMic /> {talk.listening ? "Listening" : label}
        {talk.listening ? <span className="talk-live">{talk.liveText || "Recording"}</span> : null}
      </button>
      {talk.micMessage ? <p className="mic-msg">{talk.micMessage}</p> : null}
    </div>
  );
}

export default function SectionFlow({ sectionId, bag, setBag, target, library, onClearCaptures, onBack, onColdDone, onGoto }) {
  const [mode, setMode] = useState(sectionId === "review" ? "review" : "hub");
  const [item, setItem] = useState(null);
  const [note, setNote] = useState("");
  const block = FLOW[sectionId];

  const openItem = (next) => {
    setItem(next);
    setNote("");
    if (next.kind === "photo") setMode("cam");
    else if (next.kind === "check") setMode("check");
    else if (next.kind === "tread") setMode("tread");
    else setMode("road");
  };

  useEffect(() => {
    if (bag.submitted) {
      setMode("done");
      return;
    }
    if (sectionId === "review") {
      setMode("review");
      return;
    }
    if (target) openItem(target);
    else setMode("hub");
  }, [sectionId, target, bag.submitted]);

  const markPhoto = () => {
    setBag((prev) => ({ ...prev, photos: { ...prev.photos, [item.id]: true } }));
    setMode("hub");
  };
  const markCheck = (value, extra) => {
    setBag((prev) => ({
      ...prev,
      checks: { ...prev.checks, [item.id]: value },
      notes: extra ? { ...prev.notes, [item.id]: extra } : prev.notes,
    }));
    setMode("hub");
  };

  if (mode === "done" || bag.submitted && sectionId === "review" && mode !== "review") {
    return (
      <section className="scr done-scr" data-screen="done">
        <StatusBar />
        <div className="done-body">
          <div className="done-mark"><IconCheck /></div>
          <h2>Inspection submitted</h2>
          <p>This visit is locked in the sample. The Cold Start report opens in a new tab.</p>
          <a className="btn" href={SAMPLE_REPORT_URL} target="_blank" rel="noreferrer">Cold Start sample report</a>
        </div>
        <div className="home-ind" />
      </section>
    );
  }

  if (mode === "review" || sectionId === "review" && mode === "hub") {
    const needed = stillNeeded(bag);
    const issues = Object.entries(bag.checks).filter(([, value]) => value === "issue");
    const findings = bag.findings || [];
    return (
      <section className="scr" data-screen="review">
        <StatusBar />
        <div className="bar">
          <button className="back" type="button" aria-label="Back" onClick={onBack}><IconBack /></button>
          <div className="t"><small>2018 Subaru Crosstrek · sample</small><b>Review and submit</b></div>
        </div>
        <div className="scroll">
          <div className={"card need" + (needed.length ? "" : " good")}>
            <h3>{needed.length ? "Still needed" : "Ready to submit"}</h3>
            <p>{needed.length ? "Each line opens the spot to finish." : "Every required shot and check has an answer."}</p>
            {needed.map((line) => (
              <button key={`${line.sectionId}-${line.item.id}`} className="nd" type="button" onClick={() => onGoto(line.sectionId, line.item)}>
                <i />
                <span><b>{line.label}</b></span>
              </button>
            ))}
          </div>
          <div className="card grp">
            <div className="gh"><b>Quality check</b></div>
            <button className="nd" type="button" onClick={() => setBag((prev) => ({ ...prev, retakeFlag: false }))}>
              <span><b>{bag.retakeFlag ? "2 photos to retake" : "Retake flags cleared"}</b><small>Rear bumper, battery label</small></span>
            </button>
          </div>
          <div className="card grp">
            <div className="gh"><b>Issues</b></div>
            {issues.length === 0 && findings.length === 0 && <p className="note">No issues logged yet.</p>}
            {findings.map((finding) => (
              <div className="issue-row" key={finding.id}>
                <img
                  className="issue-example"
                  src={mockPath(finding.exampleId)}
                  alt=""
                  onError={(event) => { event.currentTarget.src = PLACEHOLDER; }}
                />
                <b>{finding.label} · {finding.severity[0].toUpperCase() + finding.severity.slice(1)}</b>
                <span>{finding.text}</span>
              </div>
            ))}
            {issues.map(([id]) => (
              <div className="issue-row" key={id}><b>{id}</b><span>{bag.notes[id] || "Issue noted"}</span></div>
            ))}
          </div>
          <div className="card grp">
            <div className="gh"><b>Closing overview</b><span className="hint-tag">Optional</span></div>
            <p className="note">{bag.overview || "Optional. Say anything else in your own words."}</p>
            <Hold
              label="Hold to talk"
              targetId="overview"
              targetLabel="Closing overview"
              library={library}
              onDone={(text) => setBag((prev) => ({ ...prev, overview: text }))}
            />
          </div>
          <NoteList notes={library.notes} onDelete={library.deleteNote} />
          <button className="clear-cap" type="button" onClick={onClearCaptures}>Clear captured data</button>
          <button
            className={"attest" + (bag.attested ? " on" : "")}
            type="button"
            onClick={() => setBag((prev) => ({ ...prev, attested: !prev.attested }))}
          >
            <span className="bx">{bag.attested ? <IconCheck /> : null}</span>
            <span>I inspected this vehicle in person and the photos and notes are mine.</span>
          </button>
        </div>
        <div className="foot">
          <button
            className="btn"
            type="button"
            disabled={needed.length > 0 || !bag.attested}
            onClick={() => setBag((prev) => ({ ...prev, submitted: true }))}
          >
            <IconCheck /> {needed.length ? `${needed.length} still needed` : "Submit"}
          </button>
        </div>
        <div className="home-ind" />
      </section>
    );
  }

  if (mode === "cam" && item) {
    return (
      <section className="scr dark cam" data-screen="sec-cam">
        <div className="sb dark"><span>9:41</span><span className="r"><SignalIcon /><BatteryIcon /></span></div>
        <div className="hd">
          <button className="back" type="button" aria-label="Back" onClick={() => setMode("hub")}><IconBack /></button>
          <div className="t"><small>{block.title}</small><b>{item.t}</b></div>
        </div>
        <ShotCamera
          shotKey={item.id}
          hint={item.hint}
          caption={item.t}
          placeholder={<div className="id-scene" />}
          overlay={<div className="brackets" aria-hidden="true"><i /><i /><i /><i /></div>}
          onAccept={async (blob) => {
            await library.putPhoto(item.id, blob);
            markPhoto();
          }}
          left={<span className="last" aria-hidden="true" />}
          right={(
            <Hold
              label="Hold to talk"
              targetId={item.id}
              targetLabel={item.t}
              library={library}
              onDone={(text) => {
                setBag((prev) => ({ ...prev, notes: { ...prev.notes, [item.id]: text } }));
              }}
            />
          )}
        />
        <div className="home-ind" />
      </section>
    );
  }

  if (mode === "check" && item) {
    const saved = bag.checks[item.id];
    return (
      <section className="scr" data-screen="check">
        <StatusBar />
        <div className="bar">
          <button className="back" type="button" aria-label="Back" onClick={() => setMode("hub")}><IconBack /></button>
          <div className="t"><small>{block.title}</small><b>{item.t}</b></div>
        </div>
        <div className="scroll">
          <div className="card stub"><p>{item.prompt}</p></div>
          {saved && <div className="card recd"><b>{saved === "works" ? "Works" : saved === "issue" ? "Issue" : "Can't check"}</b><p>{bag.notes[item.id]}</p></div>}
          {note && <div className="card say">{note}</div>}
          <Hold label="Hold to talk" targetId={item.id} targetLabel={item.t} library={library} onDone={setNote} />
          <NoteList notes={library.notes.filter((entry) => entry.targetId === item.id)} onDelete={library.deleteNote} />
        </div>
        <div className="kbtns">
          <button className="works" type="button" onClick={() => markCheck("works", note)}><IconCheck /> Works</button>
          <div className="two">
            <button className="iss" type="button" onClick={() => markCheck("issue", note || ISSUE_LINE)}>Issue</button>
            <button className="una" type="button" onClick={() => markCheck("unable", note || "Can't check this one.")}>Can't check</button>
          </div>
        </div>
        <div className="home-ind" />
      </section>
    );
  }

  if (mode === "tread" && item) {
    const reading = bag.tread[item.id] || { inner: 6, center: 6, outer: 6 };
    const setPart = (key, delta) => {
      const next = { ...reading, [key]: Math.max(0, Math.min(20, reading[key] + delta)) };
      setBag((prev) => ({ ...prev, tread: { ...prev.tread, [item.id]: next } }));
    };
    return (
      <section className="scr" data-screen="tread">
        <StatusBar />
        <div className="bar">
          <button className="back" type="button" aria-label="Back" onClick={() => setMode("hub")}><IconBack /></button>
          <div className="t"><small>32nds of an inch</small><b>{item.t}</b></div>
        </div>
        <div className="scroll">
          {["inner", "center", "outer"].map((key) => (
            <div className="trow" key={key}>
              <button type="button" onClick={() => setPart(key, -1)}>−</button>
              <div><b>{key}</b><span>{reading[key]}/32</span></div>
              <button type="button" onClick={() => setPart(key, 1)}>+</button>
            </div>
          ))}
        </div>
        <div className="foot">
          <button className="btn" type="button" onClick={() => { setBag((prev) => ({ ...prev, tread: { ...prev.tread, [item.id]: prev.tread[item.id] || reading } })); setMode("hub"); }}><IconCheck /> Save reading</button>
        </div>
        <div className="home-ind" />
      </section>
    );
  }

  if (mode === "road") {
    return (
      <section className="scr" data-screen="road">
        <StatusBar />
        <div className="bar">
          <button className="back" type="button" aria-label="Back" onClick={() => setMode("hub")}><IconBack /></button>
          <div className="t"><small>Only if it is safe and allowed</small><b>Road test</b></div>
        </div>
        <div className="scroll">
          <div className="prompts">
            {FLOW.drive.road.map((name) => (
              <button
                key={name}
                type="button"
                className={"pt" + (bag.roadTaps[name] ? " ok" : "")}
                onClick={() => setBag((prev) => ({ ...prev, roadTaps: { ...prev.roadTaps, [name]: prev.roadTaps[name] ? "" : "works" } }))}
              >
                {name}
              </button>
            ))}
          </div>
          <p className="note">{bag.roadSummary || bag.cantDrive || "Hold to talk for how it drove, or record why you could not drive."}</p>
          <Hold
            label="Hold to talk"
            targetId="road"
            targetLabel="Road test"
            library={library}
            onDone={(text) => setBag((prev) => ({ ...prev, roadSummary: text, cantDrive: "" }))}
          />
          <NoteList notes={library.notes.filter((entry) => entry.targetId === "road")} onDelete={library.deleteNote} />
          <button className="una block" type="button" onClick={() => setBag((prev) => ({ ...prev, cantDrive: "Owner did not allow a drive.", roadSummary: "" }))}>
            Can't drive
          </button>
        </div>
        <div className="foot">
          <button className="btn" type="button" onClick={() => setMode("hub")} disabled={!bag.roadSummary && !bag.cantDrive}><IconCheck /> Save</button>
        </div>
        <div className="home-ind" />
      </section>
    );
  }

  const items = [
    ...(block.photos || []),
    ...(block.checks || []),
    ...((block.tread || []).map((corner) => ({ id: `tread-${corner}`, kind: "tread", t: `Tread · ${corner}`, corner }))),
    ...(sectionId === "drive" ? [{ id: "road", kind: "road", t: "Road test" }] : []),
  ];
  const doneItem = (entry) => {
    if (entry.kind === "photo") return bag.photos[entry.id];
    if (entry.kind === "check") return bag.checks[entry.id];
    if (entry.kind === "tread") return bag.tread[entry.id];
    return bag.roadSummary || bag.cantDrive;
  };

  return (
    <section className="scr" data-screen="hub">
      <StatusBar />
      <div className="bar">
        <button className="back" type="button" aria-label="Back" onClick={onBack}><IconBack /></button>
        <div className="t"><small>Section</small><b className="wrap">{block.title}</b></div>
      </div>
      <div className="scroll">
        <div className="card grp">
          {items.map((entry) => {
            const src = entry.kind === "photo" ? shotImage(entry.id, library.photoUrls) : "";
            return (
              <button key={entry.id} className={"ck" + (doneItem(entry) ? " done" : "")} type="button" data-shot={entry.id} onClick={() => openItem(entry)}>
                {src ? <img className="ck-thumb" src={src} alt="" /> : <span className={"st" + (doneItem(entry) ? " works" : "")}>{doneItem(entry) ? <IconCheck /> : null}</span>}
                <span><b>{entry.t}</b>{bag.notes[entry.id] ? <span className="s">{bag.notes[entry.id]}</span> : null}</span>
              </button>
            );
          })}
        </div>
        <NoteList
          notes={library.notes.filter((entry) => items.some((item) => item.id === entry.targetId))}
          onDelete={library.deleteNote}
        />
        {sectionId === "drive" && <p className="note">Suggested last. You can do it whenever the car is safe to move.</p>}
      </div>
      <div className="foot">
        <button
          className="btn"
          type="button"
          onClick={() => {
            if (sectionId === "cold") onColdDone();
            onBack();
          }}
        >
          <IconCheck /> {sectionId === "cold" ? "Done, unlock the rest" : "Back to the list"}
        </button>
      </div>
      <div className="home-ind" />
    </section>
  );
}
