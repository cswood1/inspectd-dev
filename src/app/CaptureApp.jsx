import { useEffect, useRef, useState } from "react";
import "./capture.css";
import {
  CLOSED_SHOTS,
  ID_SHOTS,
  JOB,
  LIGHTING,
  SECTION1_SHOTS,
  SECTIONS,
  SEVERITY,
  SKIP_REASONS,
  WEATHER,
  WHEEL_SHOTS,
  groupOf,
  photoUrl,
  sectionGate,
  silhouette,
} from "./model.js";
import { shotImage, useCaptureLibrary } from "./captureStore.js";
import { stampNow, useInspection } from "./inspectionStore.js";
import { ShotCamera } from "./ShotCamera.jsx";
import { NoteField } from "./NoteField.jsx";
import { BatteryIcon, IconBack, IconCam, IconCheck, IconChevron, SignalIcon } from "./icons.jsx";

/* ---------- frame and chrome ---------- */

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

const HomeInd = () => <div className="home-ind" />;

function Bar({ small, title, onBack }) {
  return (
    <div className="bar">
      <button className="back" type="button" aria-label="Back" onClick={onBack}>
        <IconBack />
      </button>
      <div className="t">
        <small>{small}</small>
        <b className="wrap">{title}</b>
      </div>
    </div>
  );
}

/* ---------- art ---------- */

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
      <rect x="0" y="300" width="390" height="100" fill="url(#list-lot)" />
      <path d={d} fill="none" stroke="#0B2A5B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function Scene({ kind }) {
  if (kind === "car") {
    return (
      <svg className="scene" viewBox="0 0 390 520" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7eabc9" />
            <stop offset="100%" stopColor="#e4edf3" />
          </linearGradient>
          <linearGradient id="asphalt" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6e767f" />
            <stop offset="100%" stopColor="#3e4650" />
          </linearGradient>
        </defs>
        <rect width="390" height="520" fill="url(#sky)" />
        <rect y="248" width="390" height="272" fill="url(#asphalt)" />
      </svg>
    );
  }
  return (
    <svg className="scene" viewBox="0 0 390 520" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="panel" cx="50%" cy="42%" r="68%">
          <stop offset="0%" stopColor="#4c5968" />
          <stop offset="100%" stopColor="#242b34" />
        </radialGradient>
      </defs>
      <rect width="390" height="520" fill="url(#panel)" />
    </svg>
  );
}

function Overlay({ shot }) {
  if (!shot) {
    return (
      <div className="brackets" aria-hidden="true">
        <i /><i /><i /><i />
      </div>
    );
  }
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

function MiniShot({ shot, src }) {
  if (src) return <img className="mini" src={src} alt="" />;
  const d = shot.kind === "car" ? silhouette(shot.angle) : "";
  return (
    <svg className="mini" viewBox="0 0 390 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="390" height="520" fill="#3a4452" />
      {d && <path d={d} fill="none" stroke="#fff" strokeWidth="8" />}
    </svg>
  );
}

/* ---------- records: the cold start, the OBD scan and each function ---------- */

const STEP_INFO = {
  cold: {
    title: "Cold start",
    prompt: "Start it cold. Say how it cranked and caught, any smoke, smell or noise in the first minute, and how it idles.",
    photoLabel: "Dash, key on, engine off",
    photoHint: "Optional. Warning lights on, before the engine starts.",
    canCouldnt: true,
  },
  obd: {
    title: "OBD scan",
    prompt: "Run the scan without clearing codes. Say or type any codes it shows.",
    photoLabel: "Scanner screen",
    photoHint: "A photo of the scanner, or a screenshot from your scanner app.",
    canCouldnt: true,
    upload: true,
  },
};

function statusLabel(record) {
  if (!record || !record.status) return "";
  if (record.status === "ok") return "OK";
  if (record.status === "couldnt") return "Couldn't conduct";
  const sev = SEVERITY.find(([id]) => id === record.severity);
  return sev ? `Issue · ${sev[1]}` : "Issue";
}

function StatusDot({ record }) {
  const status = record?.status;
  return (
    <span className={"st" + (status ? ` s-${status}` : "")}>
      {status === "ok" ? <IconCheck /> : status === "issue" ? "!" : status === "couldnt" ? "–" : null}
    </span>
  );
}

/* ---------- the app ---------- */

export default function CaptureApp() {
  const { narrow, scale } = usePhoneFrame();
  const library = useCaptureLibrary();
  const [insp, update, resetInspection] = useInspection();
  const [screen, setScreen] = useState("details");
  const [sectionId, setSectionId] = useState(null);
  const [shot, setShot] = useState(null);
  const [target, setTarget] = useState(null); // { kind: "step" | "fn", id }
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef(0);

  const showToast = (message) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  };
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const captured = (id) => !!library.photoUrls[id];
  const handled = (id) => captured(id) || !!insp.skipped[id];
  const s1Handled = SECTION1_SHOTS.filter((item) => handled(item.id)).length;
  const section1Done = library.ready && s1Handled === SECTION1_SHOTS.length;
  const started = s1Handled > 0 || !!insp.conditions.weather;
  const gateOf = (section) => sectionGate(section, { section1Done, section2Done: insp.section2Done });

  const getRecord = (t) => {
    if (!t) return null;
    if (t.kind === "step") return insp.steps[t.id] || {};
    return insp.functions.find((fn) => fn.id === t.id) || null;
  };
  const patchRecord = (t, patch) => {
    update((prev) => {
      if (t.kind === "step") {
        return { ...prev, steps: { ...prev.steps, [t.id]: { ...(prev.steps[t.id] || {}), ...patch } } };
      }
      return { ...prev, functions: prev.functions.map((fn) => (fn.id === t.id ? { ...fn, ...patch } : fn)) };
    });
  };

  const openSection = (section) => {
    const gate = gateOf(section);
    if (gate === "wait-1") return showToast("Finish the standard capture first");
    if (gate === "wait-2") return showToast("Cold start and systems check is next");
    setSectionId(section.id);
    if (!insp.seen[section.id] || !["standard", "systems"].includes(section.id)) setScreen("overview");
    else setScreen(section.id);
  };

  const startSection = () => {
    update((prev) => ({ ...prev, seen: { ...prev.seen, [sectionId]: true } }));
    if (sectionId === "standard") stampNow(); // asks for location once, ahead of the first photo
    setScreen(["standard", "systems"].includes(sectionId) ? sectionId : "sections");
  };

  /* Section 1 camera: advance through the group, skipping shots already handled. */
  const advance = (from, nowHandled) => {
    const group = groupOf(from);
    const index = group.findIndex((item) => item.id === from.id);
    const next = group.slice(index + 1).find((item) => !nowHandled(item.id));
    if (next) setShot(next);
    else {
      setShot(null);
      setScreen("standard");
    }
  };

  const acceptShot = async (blob) => {
    const current = shot;
    await library.putPhoto(current.id, blob);
    update((prev) => {
      const skipped = { ...prev.skipped };
      delete skipped[current.id];
      return { ...prev, skipped, stamps: { ...prev.stamps, [current.id]: stampNow() } };
    });
    if (current.id === "id-vin") showToast("VIN plate captured");
    advance(current, (id) => id === current.id || handled(id));
  };

  const skipShot = (reason) => {
    const current = shot;
    update((prev) => ({ ...prev, skipped: { ...prev.skipped, [current.id]: reason } }));
    setSheet(null);
    showToast(`${current.label} skipped`);
    advance(current, (id) => id === current.id || handled(id));
  };

  const acceptRecordPhoto = async (blob) => {
    const record = getRecord(target) || {};
    const photos = record.photos || [];
    const id = `${target.id}-p${Date.now().toString(36)}`;
    await library.putPhoto(id, blob);
    patchRecord(target, { photos: [...photos, id] });
    update((prev) => ({ ...prev, stamps: { ...prev.stamps, [id]: stampNow() } }));
    setScreen("record");
    showToast("Photo saved");
  };

  const decide = (status, severity) => {
    const record = getRecord(target) || {};
    if (status === "couldnt" && !(record.note || "").trim()) {
      showToast("Say or type why first");
      return;
    }
    if (target.kind === "fn" && !(record.name || "").trim()) {
      showToast("Name what you checked first");
      return;
    }
    patchRecord(target, { status, severity: severity || "" });
    setSheet(null);
    setScreen(target.kind === "fn" ? "functions" : "systems");
  };

  const addFunction = () => {
    const id = `fn-${Date.now().toString(36)}`;
    update((prev) => ({ ...prev, functions: [...prev.functions, { id, name: "" }] }));
    setTarget({ kind: "fn", id });
    setScreen("record");
  };

  const startOver = async () => {
    await library.clearAll();
    resetInspection();
    setScreen("details");
    showToast("Sample inspection reset");
  };

  const section = SECTIONS.find((item) => item.id === sectionId);
  const record = getRecord(target);

  return (
    <div className={"cap-stage" + (narrow ? " is-narrow" : "")}>
      <div className="cap-fit" style={narrow ? undefined : { width: 390 * scale, height: 844 * scale }}>
        <div className="cap-phone" style={narrow ? undefined : { transform: `scale(${scale})` }}>
          {screen === "details" && (
            <Details started={started} onStart={() => setScreen("sections")} onReset={startOver} />
          )}

          {screen === "sections" && (
            <SectionList
              insp={insp}
              section1Done={section1Done}
              s1Handled={s1Handled}
              gateOf={gateOf}
              onBack={() => setScreen("details")}
              onOpen={openSection}
            />
          )}

          {screen === "overview" && section && (
            <Overview section={section} onBack={() => setScreen(insp.seen[section.id] && ["standard", "systems"].includes(section.id) ? section.id : "sections")} onStart={startSection} />
          )}

          {screen === "standard" && (
            <StandardCapture
              insp={insp}
              update={update}
              photoUrls={library.photoUrls}
              handledCount={s1Handled}
              onBack={() => setScreen("sections")}
              onOverview={() => setScreen("overview")}
              onOpen={(item) => {
                setShot(item);
                setScreen("camera");
              }}
            />
          )}

          {screen === "camera" && shot && (
            <Camera
              shot={shot}
              handled={handled}
              photoUrls={library.photoUrls}
              onBack={() => setScreen("standard")}
              onAccept={acceptShot}
              onSkip={() => setSheet({ kind: "skip" })}
            />
          )}

          {screen === "systems" && (
            <Systems
              insp={insp}
              onBack={() => setScreen("sections")}
              onOverview={() => {
                setSectionId("systems");
                setScreen("overview");
              }}
              onOpenStep={(id) => {
                setTarget({ kind: "step", id });
                setScreen("record");
              }}
              onFunctions={() => setScreen("functions")}
              onDone={() => {
                update((prev) => ({ ...prev, section2Done: true }));
                setScreen("sections");
                showToast("The rest of the inspection is open");
              }}
            />
          )}

          {screen === "functions" && (
            <Functions
              functions={insp.functions}
              onBack={() => setScreen("systems")}
              onOpen={(id) => {
                setTarget({ kind: "fn", id });
                setScreen("record");
              }}
              onAdd={addFunction}
            />
          )}

          {screen === "record" && target && record && (
            <RecordScreen
              target={target}
              record={record}
              library={library}
              onChange={(patch) => patchRecord(target, patch)}
              onBack={() => {
                if (target.kind === "fn" && !(record.name || "").trim() && !record.status) {
                  update((prev) => ({ ...prev, functions: prev.functions.filter((fn) => fn.id !== target.id) }));
                }
                setScreen(target.kind === "fn" ? "functions" : "systems");
              }}
              onPhoto={() => setScreen("recordcam")}
              onUpload={acceptRecordPhoto}
              onOk={() => decide("ok")}
              onIssue={() => setSheet({ kind: "severity" })}
              onCouldnt={() => decide("couldnt")}
            />
          )}

          {screen === "recordcam" && target && (
            <section className="scr dark cam" data-screen="record-cam">
              <StatusBar dark />
              <div className="hd">
                <button className="back" type="button" aria-label="Back" onClick={() => setScreen("record")}>
                  <IconBack />
                </button>
                <div className="t">
                  <small>Cold start and systems check</small>
                  <b>{target.kind === "step" ? STEP_INFO[target.id].photoLabel : record?.name || "Function"}</b>
                </div>
              </div>
              <ShotCamera
                shotKey={`${target.id}-cam`}
                hint={target.kind === "step" ? STEP_INFO[target.id].photoHint : "Fill the frame with what you checked."}
                caption={target.kind === "step" ? STEP_INFO[target.id].photoLabel : record?.name || "Function"}
                placeholder={<Scene kind="id" />}
                overlay={<Overlay />}
                onAccept={acceptRecordPhoto}
                left={<span className="last" aria-hidden="true" />}
                right={<span className="side-spacer" aria-hidden="true" />}
              />
              <HomeInd />
            </section>
          )}

          {sheet?.kind === "skip" && shot && (
            <ChoiceSheet
              title={`Skip ${shot.label.toLowerCase()}`}
              sub="Why can this shot not be taken?"
              options={SKIP_REASONS.map((reason) => [reason, reason])}
              onPick={skipShot}
              onClose={() => setSheet(null)}
            />
          )}

          {sheet?.kind === "severity" && (
            <ChoiceSheet
              title="How bad is it?"
              sub={target?.kind === "step" ? STEP_INFO[target.id].title : record?.name}
              options={SEVERITY.map(([id, label, help]) => [id, label, help])}
              tone
              onPick={(severity) => decide("issue", severity)}
              onClose={() => setSheet(null)}
            />
          )}

          {toast && <div className="toast">{toast}</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------- screens ---------- */

function Details({ started, onStart, onReset }) {
  return (
    <section className="scr" data-screen="details">
      <StatusBar />
      <div className="head">
        <span className="logo">
          Inspectd<i />
        </span>
        <span className="sample">Sample job</span>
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
              From {JOB.client}
            </div>
            <ul>
              {JOB.brief.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="fg">
            <div className="gl w">
              <i />
              Watch for on this vehicle
            </div>
            <ul>
              {JOB.watch.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
        <button className="clear-cap" type="button" onClick={onReset}>
          Reset sample inspection
        </button>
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

function SectionList({ insp, section1Done, s1Handled, gateOf, onBack, onOpen }) {
  const total = SECTION1_SHOTS.length;
  const progress = Math.round(((s1Handled / total) * 0.5 + (insp.section2Done ? 0.15 : 0)) * 100);
  return (
    <section className="scr" data-screen="sections">
      <StatusBar />
      <Bar small={`${JOB.name} · ${JOB.id}`} title="Inspection" onBack={onBack} />
      <div className="prog-wrap">
        <div className="prog" aria-hidden="true">
          <i style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="scroll">
        <div className="sl">
          {SECTIONS.map((section) => {
            const gate = gateOf(section);
            const complete = (section.id === "standard" && section1Done) || (section.id === "systems" && insp.section2Done);
            const current =
              (section.id === "standard" && !section1Done) || (section.id === "systems" && section1Done && !insp.section2Done);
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
                  <b>{section.name}</b>
                </span>
                <span className="rt">
                  {section.id === "standard" && !section1Done && s1Handled > 0 ? (
                    <span className="cnt-tag">
                      {s1Handled}/{total}
                    </span>
                  ) : null}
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

function Overview({ section, onBack, onStart }) {
  const built = ["standard", "systems"].includes(section.id);
  return (
    <section className="scr" data-screen="overview">
      <StatusBar />
      <Bar small={`Section ${section.n}`} title={section.name} onBack={onBack} />
      <div className="scroll">
        <div className="card ovc">
          <ul>
            {section.overview.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
        {!built && <p className="note">Capture for this section comes in the next build.</p>}
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onStart}>
          {built ? (
            <>
              <IconCam /> Start section
            </>
          ) : (
            "Back to the sections"
          )}
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function Chips({ options, value, onPick }) {
  return (
    <div className="chips">
      {options.map((option) => (
        <button key={option} type="button" className={"chip" + (value === option ? " on" : "")} onClick={() => onPick(option)}>
          {option}
        </button>
      ))}
    </div>
  );
}

function StandardCapture({ insp, update, photoUrls, handledCount, onBack, onOverview, onOpen }) {
  const total = SECTION1_SHOTS.length;
  const setCondition = (key, value) =>
    update((prev) => ({ ...prev, conditions: { ...prev.conditions, [key]: prev.conditions[key] === value ? "" : value } }));
  const cell = (item) => {
    const src = shotImage(item.id, photoUrls);
    const skipped = !src && insp.skipped[item.id];
    return { src, skipped, cls: (src ? " d has-photo" : "") + (skipped ? " sk" : "") };
  };
  return (
    <section className="scr" data-screen="standard">
      <StatusBar />
      <Bar small="Section 1" title="Vehicle ID and standard capture" onBack={onBack} />
      <div className="prog-wrap">
        <div className="prog" aria-hidden="true">
          <i style={{ width: `${(handledCount / total) * 100}%` }} />
        </div>
      </div>
      <div className="scroll">
        <button className="reminder" type="button" onClick={onOverview}>
          {SECTIONS[0].reminder} <u>Overview</u>
        </button>
        <div className="card grp">
          <div className="gh">
            <b>Conditions</b>
          </div>
          <div className="lbl">Weather</div>
          <Chips options={WEATHER} value={insp.conditions.weather} onPick={(value) => setCondition("weather", value)} />
          <div className="lbl">Lighting</div>
          <Chips options={LIGHTING} value={insp.conditions.lighting} onPick={(value) => setCondition("lighting", value)} />
        </div>
        <div className="card grp">
          <div className="gh">
            <b>Vehicle ID</b>
          </div>
          <div className="named-grid w3">
            {ID_SHOTS.map((item) => {
              const c = cell(item);
              return (
                <button key={item.id} type="button" data-shot={item.id} className={"named" + c.cls} onClick={() => onOpen(item)}>
                  {c.src ? <img className="thumb" src={c.src} alt="" /> : null}
                  <span className="nm-label">
                    {item.label}
                    {c.skipped ? <small>Skipped</small> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="card grp">
          <div className="gh">
            <b>Exterior 360 · doors closed</b>
          </div>
          <div className="ang-grid">
            {CLOSED_SHOTS.map((item) => {
              const c = cell(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-shot={item.id}
                  className={"ang" + c.cls}
                  aria-label={`${item.caption}${c.src ? ", captured" : c.skipped ? ", skipped" : ""}`}
                  onClick={() => onOpen(item)}
                >
                  {c.src ? <img className="thumb" src={c.src} alt="" /> : c.skipped ? "–" : item.index + 1}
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
            {WHEEL_SHOTS.map((item) => {
              const c = cell(item);
              return (
                <button key={item.id} type="button" data-shot={item.id} className={"named" + c.cls} onClick={() => onOpen(item)}>
                  {c.src ? <img className="thumb" src={c.src} alt="" /> : null}
                  <span className="nm-label">
                    {item.label}
                    {c.skipped ? <small>Skipped</small> : null}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <HomeInd />
    </section>
  );
}

function Camera({ shot, handled, photoUrls, onBack, onAccept, onSkip }) {
  const group = groupOf(shot);
  const index = group.findIndex((item) => item.id === shot.id);
  const last = [...group.slice(0, index)].reverse().find((item) => photoUrls[item.id]);
  const demo = photoUrl(shot.id);
  const groupName = shot.kind === "car" ? "Exterior 360" : shot.kind === "wheel" ? "Wheels and tires" : "Vehicle ID";
  return (
    <section className="scr dark cam" data-screen="camera" data-shot={shot.id}>
      <StatusBar dark />
      <div className="hd">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>{groupName}</small>
          <b>{shot.kind === "car" ? `Position ${shot.index + 1} of 12` : shot.label}</b>
        </div>
        <span className="cnt">
          {index + 1} of {group.length}
        </span>
      </div>
      <div className="segs" aria-hidden="true">
        {group.map((item, dot) => (
          <i key={item.id} className={handled(item.id) ? "d" : dot === index ? "c" : ""} />
        ))}
      </div>
      <ShotCamera
        shotKey={shot.id}
        hint={shot.hint}
        caption={shot.caption}
        placeholder={demo ? <img className="scene" src={demo} alt="" /> : <Scene kind={shot.kind} />}
        overlay={<Overlay shot={shot} />}
        onAccept={onAccept}
        left={(
          <div className="last" aria-hidden="true">
            {last ? <MiniShot shot={last} src={shotImage(last.id, photoUrls)} /> : null}
            <em>Last</em>
          </div>
        )}
        right={(
          <button className="log-btn skip-btn" type="button" onClick={onSkip}>
            <span className="mic">
              <IconChevron />
            </span>
            <em>Skip</em>
          </button>
        )}
      />
      <HomeInd />
    </section>
  );
}

function Systems({ insp, onBack, onOverview, onOpenStep, onFunctions, onDone }) {
  const checked = insp.functions.filter((fn) => fn.status).length;
  const issues = insp.functions.filter((fn) => fn.status === "issue").length;
  const startersDone = insp.functions.filter((fn) => fn.starter).every((fn) => fn.status);
  const ready = !!insp.steps.cold?.status && !!insp.steps.obd?.status;
  const Row = ({ id }) => {
    const record = insp.steps[id];
    return (
      <button className={"ck" + (record?.status ? " done" : "")} type="button" onClick={() => onOpenStep(id)}>
        <StatusDot record={record} />
        <span>
          <b>{STEP_INFO[id].title}</b>
          <span className="s">{record?.status ? [statusLabel(record), record.note].filter(Boolean).join(" · ") : "Not done yet"}</span>
        </span>
        <IconChevron />
      </button>
    );
  };
  return (
    <section className="scr" data-screen="systems">
      <StatusBar />
      <Bar small="Section 2" title="Cold start and systems check" onBack={onBack} />
      <div className="scroll">
        <button className="reminder" type="button" onClick={onOverview}>
          {SECTIONS[1].reminder} <u>Overview</u>
        </button>
        <div className="card grp">
          <Row id="cold" />
          <Row id="obd" />
          <button className={"ck" + (startersDone ? " done" : "")} type="button" onClick={onFunctions}>
            <span className={"st" + (startersDone ? " s-ok" : "")}>{startersDone ? <IconCheck /> : null}</span>
            <span>
              <b>Functions check</b>
              <span className="s">
                {checked} of {insp.functions.length} checked{issues ? ` · ${issues} ${issues === 1 ? "issue" : "issues"}` : ""}
              </span>
            </span>
            <IconChevron />
          </button>
        </div>
      </div>
      <div className="foot">
        <button className="btn" type="button" disabled={!ready} onClick={onDone}>
          <IconCheck /> {ready ? "Done, open the rest" : "Cold start and OBD scan first"}
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function Functions({ functions, onBack, onOpen, onAdd }) {
  return (
    <section className="scr" data-screen="functions">
      <StatusBar />
      <Bar small="Cold start and systems check" title="Functions check" onBack={onBack} />
      <div className="scroll">
        <p className="reminder static">Check these on every car. Add anything else you test.</p>
        <div className="card grp">
          {functions.map((fn) => (
            <button key={fn.id} className={"ck" + (fn.status ? " done" : "")} type="button" onClick={() => onOpen(fn.id)}>
              <StatusDot record={fn} />
              <span>
                <b>{fn.name || "Unnamed"}</b>
                {fn.status ? <span className="s">{[statusLabel(fn), fn.note].filter(Boolean).join(" · ")}</span> : null}
              </span>
              <IconChevron />
            </button>
          ))}
        </div>
        <button className="add-row" type="button" onClick={onAdd}>
          + Add another
        </button>
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onBack}>
          <IconCheck /> Back to the section
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function RecordScreen({ target, record, library, onChange, onBack, onPhoto, onUpload, onOk, onIssue, onCouldnt }) {
  const step = target.kind === "step" ? STEP_INFO[target.id] : null;
  const fileRef = useRef(null);
  const title = step ? step.title : record.name || "Add a function";
  const photos = record.photos || [];
  const onFile = (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file && (!file.type || file.type.startsWith("image/"))) onUpload(file);
  };
  return (
    <section className="scr" data-screen="record">
      <StatusBar />
      <Bar small={step ? "Cold start and systems check" : "Functions check"} title={title} onBack={onBack} />
      <div className="scroll">
        {step ? (
          <p className="reminder static">{step.prompt}</p>
        ) : record.starter ? (
          <p className="reminder static">Check it, then mark it OK or Issue. Talk through anything worth noting.</p>
        ) : (
          <input
            className="fn-name"
            value={record.name || ""}
            placeholder="What did you check? For example, sunroof"
            onChange={(event) => onChange({ name: event.target.value })}
          />
        )}
        <NoteField
          value={record.note || ""}
          onChange={(note) => onChange({ note })}
          placeholder={step ? "Your notes appear here as you talk." : "Optional note"}
          targetId={target.id}
          targetLabel={title}
          library={library}
        />
        <div className="ph-strip">
          {photos.map((id) =>
            library.photoUrls[id] ? <img key={id} src={library.photoUrls[id]} alt="" /> : null,
          )}
          <button type="button" className="ph-add" onClick={onPhoto}>
            <IconCam />
            <span>{photos.length ? "Add photo" : step ? step.photoLabel : "Add photo"}</span>
          </button>
          {step?.upload ? (
            <button type="button" className="ph-add" onClick={() => fileRef.current?.click()}>
              <span>Upload screenshot</span>
            </button>
          ) : null}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
        </div>
        {record.status ? <p className="note">Saved as {statusLabel(record)}. Choose again to change it.</p> : null}
      </div>
      <div className="kbtns">
        <button className="works" type="button" onClick={onOk}>
          <IconCheck /> OK
        </button>
        <div className={step?.canCouldnt ? "two" : "one"}>
          <button className="iss" type="button" onClick={onIssue}>
            Issue
          </button>
          {step?.canCouldnt ? (
            <button className="una" type="button" onClick={onCouldnt}>
              Couldn't conduct
            </button>
          ) : null}
        </div>
      </div>
      <HomeInd />
    </section>
  );
}

function ChoiceSheet({ title, sub, options, tone, onPick, onClose }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setLive(true), 300);
    return () => window.clearTimeout(timer);
  }, []);
  const colors = { minor: ["#0da2e7", "#f3fbfe"], moderate: ["#f59f0a", "#fff8eb"], major: ["#ef4444", "#fff5f5"] };
  return (
    <>
      <button className="sheet-bg" type="button" aria-label="Close" onClick={onClose} style={{ pointerEvents: live ? "auto" : "none" }} />
      <div className="sheet" role="dialog" aria-label={title} style={{ pointerEvents: live ? "auto" : "none" }}>
        <div className="grab" />
        <h3>{title}</h3>
        {sub ? <p>{sub}</p> : null}
        <div className={tone ? "sev" : "sev list"}>
          {options.map(([id, label, help]) => (
            <button
              key={id}
              type="button"
              className="sv3"
              style={tone && colors[id] ? { "--c": colors[id][0], "--tint": colors[id][1] } : { "--c": "#64748b", "--tint": "#f8fafc" }}
              onClick={() => onPick(id)}
            >
              <b>{label}</b>
              {help ? <span>{help}</span> : null}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

