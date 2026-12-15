import { useEffect, useMemo, useRef, useState } from "react";
import "./capture.css";
import {
  CLOSED_SHOTS,
  ID_SHOTS,
  INSPECTION_WEIGHT,
  JOB,
  SECTION1_TOTAL,
  SECTIONS,
  WHEEL_SHOTS,
  groupOf,
  issueLine,
  sectionGate,
  silhouette,
} from "./model.js";
import SectionFlow from "./SectionFlow.jsx";
import { emptyBag, laterCount } from "./sectionsData.js";
import { isSectionOneId, newNoteId, shotImage, useCaptureLibrary } from "./captureStore.js";
import { formatHold, useHoldTalk, useTypewriter } from "./holdTalk.js";
import { cannedLine, captionFor, issueExampleFor, PLACEHOLDER, mockPath } from "./data/captureManifest.js";
import { Hold, PhotoCaption } from "./HoldTalk.jsx";
import { ShotCamera } from "./ShotCamera.jsx";
import { NoteList } from "./NoteList.jsx";
import {
  BatteryIcon,
  IconBack,
  IconCam,
  IconCheck,
  IconChevron,
  IconMic,
  SignalIcon,
} from "./icons.jsx";

function measureFrame() {
  const narrow = window.innerWidth < 500;
  if (narrow) return { narrow: true, scale: 1 };
  const scale = Math.min(1, (window.innerHeight - 36) / 844, (window.innerWidth - 36) / 390);
  return { narrow: false, scale };
}

function usePhoneFrame() {
  const [frame, setFrame] = useState(measureFrame);
  useEffect(() => {
    const measure = () => setFrame(measureFrame());
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return frame;
}

function StatusBar({ dark = false }) {
  return (
    <div className={"sb" + (dark ? " dark" : "")}>
      <span>9:41</span>
      <span className="r">
        <SignalIcon />
        <BatteryIcon />
      </span>
    </div>
  );
}

function HomeInd() {
  return <div className="home-ind" />;
}

function ListingArt() {
  const d = silhouette("-90");
  return (
    <svg className="listing-art" viewBox="0 160 390 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="list-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9ebbd4" />
          <stop offset="70%" stopColor="#d5e3ee" />
          <stop offset="100%" stopColor="#e7eef3" />
        </linearGradient>
        <linearGradient id="list-lot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8b939c" />
          <stop offset="100%" stopColor="#6a727b" />
        </linearGradient>
      </defs>
      <rect x="0" y="160" width="390" height="240" fill="url(#list-sky)" />
      <ellipse cx="70" cy="190" rx="36" ry="12" fill="#fff" opacity="0.7" />
      <ellipse cx="300" cy="200" rx="48" ry="14" fill="#fff" opacity="0.55" />
      <rect x="0" y="300" width="390" height="100" fill="url(#list-lot)" />
      <path d="M20 318 H370" stroke="#f8fafc" strokeWidth="3" opacity="0.45" />
      <path d={d} fill="none" stroke="#0B2A5B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function LotScene() {
  return (
    <svg className="scene" viewBox="0 0 390 520" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7eabc9" />
          <stop offset="55%" stopColor="#c5d6e4" />
          <stop offset="100%" stopColor="#e4edf3" />
        </linearGradient>
        <linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6e767f" />
          <stop offset="100%" stopColor="#3e4650" />
        </linearGradient>
      </defs>
      <rect width="390" height="520" fill="url(#sky)" />
      <ellipse cx="78" cy="54" rx="42" ry="14" fill="#fff" opacity="0.75" />
      <ellipse cx="108" cy="58" rx="28" ry="12" fill="#fff" opacity="0.55" />
      <ellipse cx="286" cy="78" rx="54" ry="16" fill="#fff" opacity="0.6" />
      <rect x="18" y="168" width="70" height="78" rx="2" fill="#8fa0b0" />
      <rect x="96" y="150" width="54" height="96" rx="2" fill="#7d8fa0" />
      <rect x="250" y="158" width="92" height="88" rx="2" fill="#93a4b4" />
      <ellipse cx="40" cy="250" rx="28" ry="36" fill="#3f6b4e" />
      <ellipse cx="168" cy="246" rx="22" ry="30" fill="#4d7b58" />
      <ellipse cx="340" cy="242" rx="34" ry="40" fill="#3d684c" />
      <rect y="248" width="390" height="272" fill="url(#asphalt)" />
      <path d="M46 270 L18 520" stroke="#f4f7fa" strokeWidth="7" opacity="0.8" />
      <path d="M210 300 H390" stroke="#f4f7fa" strokeWidth="4" opacity="0.35" />
    </svg>
  );
}

function WheelScene() {
  return (
    <svg className="scene" viewBox="0 0 390 520" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2a3340" />
          <stop offset="100%" stopColor="#1a212b" />
        </linearGradient>
        <radialGradient id="well" cx="50%" cy="48%" r="55%">
          <stop offset="0%" stopColor="#5c6773" />
          <stop offset="70%" stopColor="#3a434e" />
          <stop offset="100%" stopColor="#2a313a" />
        </radialGradient>
      </defs>
      <rect width="390" height="210" fill="url(#body)" />
      <path d="M0 168 C80 120 200 150 390 110 V230 H0 Z" fill="#141a22" opacity="0.85" />
      <rect y="190" width="390" height="330" fill="url(#well)" />
      <path d="M0 430 H390" stroke="#d5dde6" strokeWidth="6" opacity="0.35" />
      <rect y="448" width="390" height="72" fill="#2c333c" />
    </svg>
  );
}

function IdScene() {
  return (
    <svg className="scene" viewBox="0 0 390 520" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="panel" cx="50%" cy="42%" r="68%">
          <stop offset="0%" stopColor="#4c5968" />
          <stop offset="100%" stopColor="#242b34" />
        </radialGradient>
      </defs>
      <rect width="390" height="520" fill="url(#panel)" />
      <rect x="28" y="36" width="334" height="448" rx="18" fill="#1c232c" opacity="0.35" />
    </svg>
  );
}

function Overlay({ shot }) {
  if (shot.kind === "car") {
    const d = silhouette(shot.angle);
    return (
      <svg className="ov" viewBox="0 0 390 520" preserveAspectRatio="none">
        <path className="halo" d={d} />
        <path className="ln" d={d} />
      </svg>
    );
  }
  if (shot.kind === "wheel") {
    return (
      <svg className="ov" viewBox="0 0 390 520" preserveAspectRatio="none">
        <circle className="halo" cx="195" cy="262" r="112" />
        <circle className="ln" cx="195" cy="262" r="112" />
        <circle className="halo" cx="195" cy="262" r="66" />
        <circle className="ln" cx="195" cy="262" r="66" strokeDasharray="3 7" />
      </svg>
    );
  }
  const { x, y, w, h, label } = shot.frame;
  return (
    <svg className="ov" viewBox="0 0 390 520" preserveAspectRatio="none">
      <rect className="halo" x={x} y={y} width={w} height={h} rx="12" />
      <rect className="ln" x={x} y={y} width={w} height={h} rx="12" strokeDasharray="9 6" />
      <text className="lab" x={x + w / 2} y={y - 10} textAnchor="middle">
        {label}
      </text>
    </svg>
  );
}

function Wave() {
  const heights = [10, 18, 26, 14, 22, 12, 28, 16, 24, 10, 20];
  return (
    <span className="wave" aria-hidden="true">
      {heights.map((height, index) => (
        <i key={index} style={{ height, animationDelay: `${(index % 7) * 0.09}s` }} />
      ))}
    </span>
  );
}

export default function CaptureApp() {
  const { narrow, scale } = usePhoneFrame();
  const [screen, setScreen] = useState("details");
  const [stubId, setStubId] = useState(null);
  const [flowId, setFlowId] = useState(null);
  const [target, setTarget] = useState(null);
  const [bag, setBag] = useState(emptyBag);
  const [section2Done, setSection2Done] = useState(false);
  const [active, setActive] = useState(null);
  const [done, setDone] = useState(() => new Set());
  const [issues, setIssues] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [severity, setSeverity] = useState("minor");
  const [toast, setToast] = useState("");
  const toastTimer = useRef(0);
  const sheetGuard = useRef(0);
  const library = useCaptureLibrary();
  const doneRef = useRef(done);
  const hydrated = useRef(false);
  doneRef.current = done;

  const showToast = (message) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  };

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    if (!library.ready || hydrated.current) return;
    hydrated.current = true;
    const ids = Object.keys(library.photoUrls);
    if (!ids.length) return;
    setDone((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => {
        if (isSectionOneId(id)) next.add(id);
      });
      return next;
    });
    setBag((prev) => {
      const photos = { ...prev.photos };
      ids.forEach((id) => {
        if (!isSectionOneId(id)) photos[id] = true;
      });
      return { ...prev, photos };
    });
  }, [library.ready, library.photoUrls]);

  const captured = done.size;
  const overall = Math.min(100, ((captured + laterCount(bag)) / INSPECTION_WEIGHT) * 100);
  const sectionPct = Math.min(100, (captured / SECTION1_TOTAL) * 100);
  const section1Done = captured >= SECTION1_TOTAL;
  const started = captured > 0 || issues.length > 0;

  const openCamera = (shot) => {
    setActive(shot);
    setScreen("camera");
  };

  const capture = (shot) => {
    const nextDone = new Set(doneRef.current);
    nextDone.add(shot.id);
    doneRef.current = nextDone;
    setDone(nextDone);
    const group = groupOf(shot);
    const index = group.findIndex((item) => item.id === shot.id);
    const upcoming = group.slice(index + 1).find((item) => !nextDone.has(item.id));
    if (shot.id === "id-vin") showToast("VIN plate captured");
    if (upcoming) {
      setActive(upcoming);
      return;
    }
    setActive(null);
    setScreen("section");
    if (shot.id !== "id-vin") showToast("Photo saved");
  };

  const saveSheet = () => {
    if (!sheet) return;
    const entry = {
      id: `${sheet.shot.id}-${issues.length + 1}`,
      shotId: sheet.shot.id,
      label: sheet.shot.caption,
      text: sheet.text || captionFor(issueExampleFor(sheet.shot)),
      severity,
      exampleId: issueExampleFor(sheet.shot),
    };
    setIssues((prev) => [...prev, entry]);
    setBag((prev) => ({ ...prev, findings: [...(prev.findings || []), entry] }));
    setSheet(null);
    showToast("Issue logged");
  };

  const saveShotNote = async (shot, result) => {
    if (!result || result.tooShort) return;
    await library.putNote({
      id: newNoteId(),
      targetId: shot.id,
      label: shot.caption,
      transcript: result.transcript || "",
      createdAt: Date.now(),
      audio: null,
    });
    showToast("Note saved");
  };

  const clearCaptured = async () => {
    await library.clearAll();
    const empty = new Set();
    doneRef.current = empty;
    setDone(empty);
    setBag((prev) => ({ ...prev, photos: {} }));
    showToast("Captured data cleared");
  };

  const stub = SECTIONS.find((section) => section.id === stubId);
  const gateOf = (section) => sectionGate(section, { section1Done, section2Done });

  return (
    <div className={"cap-stage" + (narrow ? " is-narrow" : "")}>
      <div
        className="cap-fit"
        style={narrow ? undefined : { width: 390 * scale, height: 844 * scale }}
      >
        <div className="cap-phone" style={narrow ? undefined : { transform: `scale(${scale})` }}>
          {screen === "details" && (
            <Details started={started} onStart={() => setScreen("sections")} />
          )}
          {screen === "sections" && (
            <SectionList
              overall={overall}
              section1Done={section1Done}
              gateOf={gateOf}
              onBack={() => setScreen("details")}
              onOpen={(section) => {
                const gate = gateOf(section);
                if (gate === "wait-1") {
                  showToast("Finish Vehicle ID and 360 capture first");
                  return;
                }
                if (gate === "wait-2") {
                  showToast("Cold start and functions is next");
                  return;
                }
                if (section.id === "id360") setScreen("section");
                else {
                  setTarget(null);
                  setFlowId(section.id);
                  setScreen("flow");
                }
              }}
            />
          )}
          {screen === "section" && (
            <SectionOne
              shots={CLOSED_SHOTS}
              done={done}
              issues={issues}
              sectionPct={sectionPct}
              photoUrls={library.photoUrls}
              captions={bag.captions || {}}
              onCaption={(id, text) => setBag((prev) => ({ ...prev, captions: { ...(prev.captions || {}), [id]: text } }))}
              notes={library.notes.filter((note) => isSectionOneId(note.targetId))}
              onDeleteNote={library.deleteNote}
              onBack={() => setScreen("sections")}
              onOpen={openCamera}
            />
          )}
          {screen === "camera" && active && (
            <Camera
              shot={active}
              done={done}
              photoUrls={library.photoUrls}
              onBack={() => setScreen("section")}
              onAccept={async (blob) => {
                if (blob) await library.putPhoto(active.id, blob);
                capture(active);
              }}
              onNote={(result) => saveShotNote(active, result)}
              onClickOpen={() => {
                window.setTimeout(() => {
                  sheetGuard.current = Date.now();
                  setSeverity("minor");
                  setSheet({ shot: active, text: "" });
                }, 0);
              }}
            />
          )}
          {screen === "flow" && flowId && (
            <SectionFlow
              sectionId={flowId}
              bag={bag}
              setBag={setBag}
              target={target}
              library={library}
              onClearCaptures={clearCaptured}
              onBack={() => {
                setTarget(null);
                setScreen("sections");
              }}
              onColdDone={() => setSection2Done(true)}
              onGoto={(id, item) => {
                setFlowId(id);
                setTarget(item);
                setScreen("flow");
              }}
            />
          )}
          {screen === "stub" && stub && (
            <Stub section={stub} onBack={() => setScreen("sections")} />
          )}
          {sheet && (
            <IssueSheet
              sheet={sheet}
              severity={severity}
              onSeverity={setSeverity}
              onClose={() => {
                if (Date.now() - sheetGuard.current < 500) return;
                setSheet(null);
              }}
              onSave={saveSheet}
              onSpeak={(text) => setSheet((prev) => (prev ? { ...prev, text } : prev))}
            />
          )}
          {toast && <div className="toast">{toast}</div>}
        </div>
      </div>
    </div>
  );
}

function Details({ started, onStart }) {
  return (
    <section className="scr" data-screen="details">
      <StatusBar />
      <div className="head">
        <span className="logo">
          Inspectd<i />
        </span>
        <span className="sample">Sample data</span>
      </div>
      <h2>Inspection details</h2>
      <div className="sub">Job {JOB.id}</div>
      <div className="scroll">
        <div className="card veh">
          <div className="ph">
            <ListingArt />
            <span className="tag gray">Listing photo</span>
          </div>
          <div className="b">
            <span className="tag blue">{JOB.type}</span>
            <h3>{JOB.name}</h3>
            <div className="m">{JOB.trim}</div>
            <dl className="kv">
              <dt>Color</dt>
              <dd>{JOB.color}</dd>
              <dt>Mileage</dt>
              <dd>{JOB.miles}</dd>
              <dt>VIN</dt>
              <dd className="mono">{JOB.vin}</dd>
              <dt>When</dt>
              <dd>{JOB.when}</dd>
              <dt>Where</dt>
              <dd>{JOB.where}</dd>
              <dt>Contact</dt>
              <dd>
                {JOB.contact} · {JOB.phone}
              </dd>
            </dl>
          </div>
        </div>
        <div className="card brief">
          <h4>Job brief</h4>
          <div className="fg">
            <div className="gl">
              <i />
              From the client
            </div>
            <ul>
              <li>Pre-purchase inspection for Clairvo.</li>
              <li>Mileage on the order is {JOB.miles}.</li>
            </ul>
          </div>
          <div className="fg">
            <div className="gl w">
              <i />
              This vehicle
            </div>
            <ul>
              <li>Dark Gray Metallic Crosstrek, gray interior.</li>
              <li>All-wheel drive. Listen for how it pulls away.</li>
            </ul>
          </div>
        </div>
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onStart}>
          <IconCam />
          {started ? "Continue inspection" : "Start inspection"}
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function SectionList({ overall, section1Done, gateOf, onBack, onOpen }) {
  return (
    <section className="scr" data-screen="sections">
      <StatusBar />
      <div className="bar">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>{JOB.name} · sample</small>
          <b>Inspection</b>
        </div>
      </div>
      <div className="prog-wrap">
        <div className="prog" aria-hidden="true">
          <i style={{ width: `${overall}%` }} />
        </div>
      </div>
      <div className="scroll">
        <div className="sl">
          {SECTIONS.map((section) => {
            const gate = gateOf(section);
            const current = section.id === "id360" ? !section1Done : gate === "open" && section.id === "cold" && section1Done;
            const complete = section.id === "id360" && section1Done;
            const locked = gate !== "open";
            return (
              <button
                key={section.id}
                type="button"
                className={"si" + (current ? " cur" : "") + (complete ? " done" : "") + (locked ? " lock" : "")}
                onClick={() => onOpen(section)}
              >
                <span className="n">{complete ? <IconCheck /> : section.n}</span>
                <span className="nm">
                  <b>
                    {section.name}
                    {section.suggestLast && !locked ? <span className="hint-tag">Suggested last</span> : null}
                  </b>
                </span>
                <span className="rt">
                  <IconChevron />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <HomeInd />
    </section>
  );
}

function SectionOne({ shots, done, issues, sectionPct, photoUrls, captions, onCaption, notes, onDeleteNote, onBack, onOpen }) {
  const flagged = useMemo(() => new Set(issues.map((issue) => issue.shotId)), [issues]);
  return (
    <section className="scr" data-screen="section">
      <StatusBar />
      <div className="bar">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>One shot at a time</small>
          <b className="wrap">Vehicle ID and 360 capture</b>
        </div>
      </div>
      <div className="prog-wrap">
        <div className="prog" aria-hidden="true">
          <i style={{ width: `${sectionPct}%` }} />
        </div>
      </div>
      <div className="scroll">
        <div className="card grp">
          <div className="gh">
            <b>Vehicle ID</b>
          </div>
          <div className="named-grid w3">
            {ID_SHOTS.map((shot) => {
              const src = shotImage(shot.id, photoUrls);
              return (
                <div className="shot-wrap" key={shot.id}>
                  <button
                    type="button"
                    data-shot={shot.id}
                    className={"named" + (done.has(shot.id) ? " d" : "") + (src ? " has-photo" : "") + (flagged.has(shot.id) ? " issue" : "")}
                    onClick={() => onOpen(shot)}
                  >
                    {src ? <img className="thumb" src={src} alt="" loading="lazy" /> : null}
                    <span className="nm-label">
                      {shot.label}
                      {shot.id === "id-vin" && done.has(shot.id) && <small>VIN plate captured</small>}
                    </span>
                  </button>
                  {done.has(shot.id) ? (
                    <PhotoCaption slotId={shot.id} saved={captions[shot.id] || ""} onSave={onCaption} />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        <div className="card grp">
          <div className="gh">
            <b>360 · doors closed</b>
          </div>
          <div className="ang-grid">
            {shots.map((shot) => {
              const src = shotImage(shot.id, photoUrls);
              return (
                <button
                  key={shot.id}
                  type="button"
                  data-shot={shot.id}
                  className={"ang" + (done.has(shot.id) ? " d" : "") + (src ? " has-photo" : "") + (flagged.has(shot.id) ? " issue" : "")}
                  aria-label={`${shot.caption}${done.has(shot.id) ? ", captured" : ""}`}
                  onClick={() => onOpen(shot)}
                >
                  {src ? <img className="thumb" src={src} alt="" loading="lazy" /> : done.has(shot.id) ? <IconCheck /> : shot.index + 1}
                </button>
              );
            })}
          </div>
        </div>
        <div className="card grp">
          <div className="gh">
            <b>Wheels and tires</b>
          </div>
          <div className="named-grid w4">
            {WHEEL_SHOTS.map((shot) => {
              const src = shotImage(shot.id, photoUrls);
              return (
                <div className="shot-wrap" key={shot.id}>
                  <button
                    type="button"
                    data-shot={shot.id}
                    className={"named" + (done.has(shot.id) ? " d" : "") + (src ? " has-photo" : "") + (flagged.has(shot.id) ? " issue" : "")}
                    onClick={() => onOpen(shot)}
                  >
                    {src ? <img className="thumb" src={src} alt="" loading="lazy" /> : null}
                    <span className="nm-label">{shot.label}</span>
                  </button>
                  {done.has(shot.id) ? (
                    <PhotoCaption slotId={shot.id} saved={captions[shot.id] || ""} onSave={onCaption} />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
        <NoteList notes={notes} onDelete={onDeleteNote} />
        {issues.length > 0 && (
          <div className="card grp issue-list">
            <div className="gh">
              <b>Issues</b>
              <span>{issues.length}</span>
            </div>
            {issues.map((issue) => (
              <div className="issue-row" key={issue.id}>
                <b>
                  {issue.label} · {issue.severity[0].toUpperCase() + issue.severity.slice(1)}
                </b>
                <span>{issue.text}</span>
              </div>
            ))}
          </div>
        )}
        <p className="note">Tap a shot. The camera opens. Hold the mic to record a note.</p>
      </div>
      <HomeInd />
    </section>
  );
}

function Camera({ shot, done, photoUrls, onBack, onAccept, onNote, onClickOpen }) {
  const talk = useHoldTalk(cannedLine(shot.id, shot.caption));
  const [spoken, setSpoken] = useState("");
  const typed = useTypewriter(spoken);
  const ended = useRef(false);
  const group = groupOf(shot);
  const index = group.findIndex((item) => item.id === shot.id);
  const last = [...group.slice(0, index)].reverse().find((item) => done.has(item.id));

  const pointerDown = (event) => {
    ended.current = false;
    talk.begin(event);
  };
  const pointerUp = async () => {
    if (ended.current) return;
    ended.current = true;
    const result = await talk.finish();
    if (!result) return;
    if (result.tooShort) {
      talk.setMicMessage("");
      onClickOpen();
      return;
    }
    await onNote(result);
    setSpoken(result.transcript || "");
  };

  return (
    <section className="scr dark cam" data-screen="camera" data-shot={shot.id}>
      <StatusBar dark />
      <div className="hd">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>{shot.kind === "car" ? "Vehicle ID and 360 capture · 360" : "Vehicle ID and 360 capture"}</small>
          <b>{shot.kind === "car" ? `Position ${shot.index + 1} of 12` : shot.caption}</b>
        </div>
        <span className="cnt">
          {index + 1} of {group.length}
        </span>
      </div>
      <div className="segs" aria-hidden="true">
        {group.map((item, dot) => (
          <i key={item.id} className={done.has(item.id) ? "d" : dot === index ? "c" : ""} />
        ))}
      </div>
      <ShotCamera
        shotKey={shot.id}
        hint={shot.hint}
        caption={shot.caption}
        placeholder={(
          <>
            {shot.kind === "car" && <LotScene />}
            {shot.kind === "wheel" && <WheelScene />}
            {shot.kind === "id" && <IdScene />}
          </>
        )}
        overlay={<Overlay shot={shot} />}
        onAccept={onAccept}
        left={(
          <div className="last" aria-hidden="true">
            {last ? <MiniShot shot={last} src={shotImage(last.id, photoUrls)} /> : null}
            <em>Last</em>
          </div>
        )}
        right={(
          <button
            className={"log-btn" + (talk.listening ? " rec" : "")}
            type="button"
            aria-label="Hold to talk"
            onPointerDown={pointerDown}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onLostPointerCapture={pointerUp}
            onContextMenu={(event) => event.preventDefault()}
          >
            <span className="mic">{talk.listening ? <Wave /> : <IconMic />}</span>
            <em>{talk.listening ? formatHold(talk.elapsed) : "Hold to talk"}</em>
          </button>
        )}
        banner={talk.listening ? (
          <div className="listen">
            <small>Recording</small>
            {formatHold(talk.elapsed)}
          </div>
        ) : typed ? (
          <div className="listen">
            <small>Note</small>
            {typed}
          </div>
        ) : talk.micMessage ? (
          <div className="listen">
            <small>Note</small>
            {talk.micMessage}
          </div>
        ) : null}
      />
      <HomeInd />
    </section>
  );
}

function MiniShot({ shot, src }) {
  if (src) return <img className="mini" src={src} alt="" />;
  const d = shot.kind === "car" ? silhouette(shot.angle) : "";
  return (
    <svg className="mini" viewBox="0 0 390 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="390" height="520" fill="#3a4452" />
      {d && <path d={d} fill="none" stroke="#fff" strokeWidth="8" />}
      {shot.kind === "wheel" && <circle cx="195" cy="262" r="90" fill="none" stroke="#fff" strokeWidth="10" />}
      {shot.kind === "id" && <rect x="70" y="180" width="250" height="140" rx="16" fill="none" stroke="#fff" strokeWidth="10" />}
    </svg>
  );
}

function Stub({ section, onBack }) {
  return (
    <section className="scr" data-screen="stub">
      <StatusBar />
      <div className="bar">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>Inspection</small>
          <b className="wrap">{section.name}</b>
        </div>
      </div>
      <div className="scroll">
        <div className="card stub">
          <p>
            {section.name} is next in the inspection. Walk through Vehicle ID and 360 capture first. This section is
            in place so the full order is visible.
          </p>
        </div>
      </div>
      <HomeInd />
    </section>
  );
}

function IssueSheet({ sheet, severity, onSeverity, onClose, onSave, onSpeak }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLive(true), 450);
    return () => window.clearTimeout(timer);
  }, []);
  const options = [
    ["minor", "#0da2e7", "#f3fbfe", "Minor", "Small or cosmetic. Works as intended."],
    ["moderate", "#f59f0a", "#fff8eb", "Moderate", "Works partly, or not as intended."],
    ["major", "#ef4444", "#fff5f5", "Major", "Not working or badly impaired."],
  ];
  return (
    <>
      <button className="sheet-bg" type="button" aria-label="Close" onClick={onClose} style={{ pointerEvents: live ? "auto" : "none" }} />
      <div className="sheet" role="dialog" aria-label="Log issue" style={{ pointerEvents: live ? "auto" : "none" }}>
        <div className="grab" />
        <h3>Log issue</h3>
        <p>{sheet.shot.caption}</p>
        <img
          className="issue-example"
          src={mockPath(issueExampleFor(sheet.shot))}
          alt=""
          loading="lazy"
          onError={(event) => { event.currentTarget.src = PLACEHOLDER; }}
        />
        <Hold
          label="Hold to talk"
          line={captionFor(issueExampleFor(sheet.shot))}
          targetId={issueExampleFor(sheet.shot)}
          targetLabel="Finding"
          committed={sheet.text}
          onDone={onSpeak}
        />
        <div className="lbl">How bad is it?</div>
        <div className="sev">
          {options.map(([id, color, tint, label, help]) => (
            <button
              key={id}
              type="button"
              className={"sv3" + (severity === id ? " sel" : "")}
              style={{ "--c": color, "--tint": tint }}
              onClick={() => onSeverity(id)}
            >
              <b>{label}</b>
              <span>{help}</span>
            </button>
          ))}
        </div>
        <button className="btn" type="button" onClick={onSave}>
          <IconCheck /> Save issue
        </button>
      </div>
    </>
  );
}
