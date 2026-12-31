import { useEffect, useRef, useState } from "react";
import "./capture.css";
import {
  CLOSED_SHOTS,
  ID_SHOTS,
  JOB,
  LIGHTING,
  SECTION1_SHOTS,
  KEY_SHOTS,
  KEY_COUNTS,
  SECTIONS,
  SEVERITY,
  SKIP_REASONS,
  WEATHER,
  TIRES,
  TREAD_SHOTS,
  WHEEL_SHOTS,
  groupOf,
  photoUrl,
  sectionGate,
  overlayFor,
} from "./model.js";
import { shotImage, useCaptureLibrary, checkRoom } from "./captureStore.js";
import { fillWords, stampNow, useInspection, noted } from "./inspectionStore.js";
import { camera, microphone } from "./media.js";
import { ShotCamera } from "./ShotCamera.jsx";
import { NoteField } from "./NoteField.jsx";
import { FIELD, SENDS, TOKEN } from "./field.js";
import { reopenedSeen, useAwake, useLateWords, useSync } from "./sync.js";
import { DEMO, demoPhotoBlob, demoSceneUrl, fillsFrame, hasMockShot } from "./demo.js";
import { BatteryIcon, IconBack, IconCam, IconCheck, IconChevron, IconLook, IconTrash, IconUpload, SignalIcon } from "./icons.jsx";

/* ---------- frame and chrome ---------- */

function measureFrame() {
  // A phone held sideways is still a phone: no desktop frame around it.
  const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  const narrow = window.innerWidth < 500 || (coarse && window.innerHeight < 500);
  if (narrow) return { narrow: true, scale: 1 };
  const scale = Math.min(1, (window.innerHeight - 36) / 844, (window.innerWidth - 36) / 390);
  return { narrow: false, scale };
}

export function usePhoneFrame() {
  const [frame, setFrame] = useState(measureFrame);
  useEffect(() => {
    const measure = () => setFrame(measureFrame());
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  return frame;
}

export function StatusBar({ dark = false }) {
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

export const HomeInd = () => <div className="home-ind" />;

export function Bar({ small, title, onBack }) {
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

/* Wheel and tire, straight on: the tire is the line to match; the arch, rim, spokes, lugs and ground are guides. */
const WHEEL_OVERLAY = (() => {
  const cx = 195, cy = 262;
  const circle = (r) => `M${cx - r},${cy} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
  const polar = (r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const parts = [];
  // fender arch over the tire
  const [ax0, ay0] = polar(146, 196);
  const [ax1, ay1] = polar(146, 344);
  parts.push(`M${ax0.toFixed(1)},${ay0.toFixed(1)} A146,146 0 0,1 ${ax1.toFixed(1)},${ay1.toFixed(1)}`);
  // rim lip, hub and five lugs
  parts.push(circle(80), circle(72), circle(22));
  for (let i = 0; i < 5; i += 1) {
    const [lx, ly] = polar(36, -90 + i * 72);
    parts.push(`M${(lx - 5).toFixed(1)},${ly.toFixed(1)} a5,5 0 1,0 10,0 a5,5 0 1,0 -10,0`);
  }
  // five spokes, each a tapered outline from hub to rim
  for (let i = 0; i < 5; i += 1) {
    const mid = -54 + i * 72;
    const pts = [polar(46, mid - 11), polar(70, mid - 7), polar(70, mid + 7), polar(46, mid + 11)];
    parts.push(`M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" L")} Z`);
  }
  // ground under the tire
  parts.push(`M${cx - 150},${cy + 120} L${cx + 150},${cy + 120}`);
  return { tire: circle(118), detail: parts.join(" ") };
})();

export function Overlay({ shot, landscape }) {
  if (!shot) return null; // free capture: the camera's corner brackets are the only guide
  if (shot.kind === "car") {
    const { body, detail } = overlayFor(shot.angle, JOB.body);
    return (
      <svg className="ov" viewBox={landscape ? "18 168 354 232" : "0 0 390 520"} preserveAspectRatio="xMidYMid meet">
        <path className="halo" d={body} />
        <path className="dt" d={detail} />
        <path className="ln" d={body} />
      </svg>
    );
  }
  if (shot.kind === "wheel") {
    const { tire, detail } = WHEEL_OVERLAY;
    return (
      <svg className="ov" viewBox="0 0 390 520" preserveAspectRatio="xMidYMid meet">
        <path className="halo" d={tire} />
        <path className="dt" d={detail} />
        <path className="ln" d={tire} />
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
  const d = shot.kind === "car" ? overlayFor(shot.angle, JOB.body).body : "";
  return (
    <svg className="mini" viewBox="0 0 390 520" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="390" height="520" fill="#3a4452" />
      {d && <path d={d} fill="none" stroke="#fff" strokeWidth="8" />}
    </svg>
  );
}

/* ---------- records: the cold start, the OBD scan and each function ---------- */

/* Each check asks for one answer first, then the note. answers: [status, label, what it means]. */
const STEP_INFO = {
  cold: {
    title: "Cold start",
    prompt: "Conduct the cold start and tell us what you noticed, if anything.",
    answers: [
      ["ok", "OK", "Started and idled normally"],
      ["issue", "Issue", "Something was off"],
      ["couldnt", "Couldn't conduct", "Engine was already warm, or it would not start"],
    ],
    notes: {
      ok: "Anything worth noting? Optional.",
      issue: "What was off? Cranking, smoke, smell, noise, idle.",
      couldnt: "Why could it not be done?",
    },
  },
  obd: {
    title: "OBD scan",
    prompt: "Run the scan without clearing codes, and tell us what it shows.",
    answers: [
      ["ok", "OK", "No codes"],
      ["issue", "Issue", "Codes or readiness problems"],
      ["couldnt", "Couldn't conduct", "No port access, or no connection"],
    ],
    notes: {
      ok: "Anything worth noting? Optional.",
      issue: "Say or type each code, such as P0420.",
      couldnt: "Why could it not be done?",
    },
    photo: true,
    photoLabel: "Scanner screen",
    photoHint: "A photo of the scanner, or a screenshot from your scanner app.",
    // Sits right under the answer, above the note, so it isn't missed.
    photoFirst: "Scanner photo",
    upload: true,
  },
  road: {
    title: "Road test",
    prompt: "Drive it and tell us how it steers, brakes, shifts and sounds.",
    answers: [
      ["ok", "OK", "Drove normally"],
      ["issue", "Issue", "Something was off"],
      ["couldnt", "Couldn't drive", "Not safe, or the seller did not allow it"],
    ],
    notes: {
      ok: "Anything worth noting? Optional.",
      issue: "What was off, and when did it happen?",
      couldnt: "Why could it not be driven?",
    },
    photo: true,
    photoLabel: "Add photo",
    photoHint: "Optional.",
  },
};

/* How this works for the functions check, shown as its own sheet. */
const FUNCTIONS_HOW = {
  n: 2,
  name: "Functions check",
  guide: [
    ["Check the basics", "Go through each item on the list."],
    ["Mark each one", "Tap it, then OK or Issue. For an issue, add a short note, such as front left headlight out."],
    ["Add anything else", "Tap a common item, or use Add another, for anything else the car has."],
  ],
};

/* Common on most cars from recent years; backup cameras are required on US cars built since May 2018.
   Shown under Add another as one-tap starters. */
const COMMON_FUNCTIONS = [
  "Backup camera",
  "Touchscreen and audio",
  "Power locks and key fob",
  "Heated seats",
  "Power seats",
  "Power mirrors",
  "Sunroof",
  "Remote start",
];

/* Items added in the inspector overview: anything that did not fit a section. */
const OTHER_INFO = {
  answers: [
    ["ok", "No issue", "Worth noting, nothing wrong"],
    ["issue", "Issue", "Something is off"],
  ],
  notes: { ok: "Anything worth noting? Optional.", issue: "What is off?" },
  photo: true,
  photoLabel: "Add photo",
};

const SAMPLE_REPORT_URL = "https://www.inspectd.com/report/partner/coldstart/0478d0ec97b23857f015d67e4220c06ad1c54d6c81a1457a19ce7d5dfa5352a3";
const LOOP = ["exterior", "tires", "hood", "interior", "underbody"];
const STEP_SECTION = { cold: "systems", obd: "systems", road: "road" };

/* A tire is done with its wheel photo taken or skipped, and a tread reading. */
const wheelTaken = (key, insp, photoUrls) => !!photoUrls[`w-${key}`] || !!insp.skipped[`w-${key}`];
const treadRead = (key, insp) => noted(insp, `t-${key}`, (insp.tread || {})[`t-${key}`]);
const tireDone = (key, insp, photoUrls) => wheelTaken(key, insp, photoUrls) && treadRead(key, insp);
const tireName = (key) => TIRES.find((item) => item[0] === key)?.[1] || "";

/* Whether a section has anything in it, for the section list and for review. */
function sectionDone(id, insp, section1Done, photoUrls) {
  if (id === "standard") return section1Done;
  if (id === "systems") return insp.section2Done;
  if (id === "tires") return TIRES.every(([key]) => tireDone(key, insp, photoUrls));
  if (LOOP.includes(id)) return insp.photos.some((photo) => photo.section === id);
  if (id === "road") return !!insp.steps.road?.status;
  if (id === "narrative") return noted(insp, "narrative", insp.narrative);
  if (id === "review") return !!insp.submittedAt;
  return false;
}

/* The four kinds of gap. The first three need a reason before submitting; under-target is information only. */
export function findGaps(insp, photoUrls) {
  const gaps = [];
  SECTION1_SHOTS.forEach((item) => {
    if (!photoUrls[item.id] && insp.skipped[item.id]) gaps.push({ key: `skip-${item.id}`, kind: "skip", label: `${item.caption} skipped`, reason: insp.skipped[item.id], section: "standard" });
    else if (!photoUrls[item.id]) gaps.push({ key: `miss-${item.id}`, kind: "need", label: `${item.caption} not taken`, section: "standard" });
  });
  WHEEL_SHOTS.forEach((item) => {
    if (!photoUrls[item.id] && insp.skipped[item.id]) gaps.push({ key: `skip-${item.id}`, kind: "skip", label: `${item.caption} skipped`, reason: insp.skipped[item.id], section: "tires" });
    else if (!photoUrls[item.id]) gaps.push({ key: `miss-${item.id}`, kind: "need", label: `${item.caption} not taken`, section: "tires" });
  });
  // Tread: the reading is required; the gauge photo is best practice.
  TREAD_SHOTS.forEach((item) => {
    if (!noted(insp, item.id, insp.tread?.[item.id])) gaps.push({ key: `read-${item.id}`, kind: "need", label: `${item.caption} has no reading`, section: "tires" });
  });
  if (!insp.keyCount) gaps.push({ key: "key-count", kind: "need", label: "Number of keys not recorded", section: "standard" });
  ["cold", "obd", "road"].forEach((id) => {
    if (!insp.steps[id]?.status) gaps.push({ key: `step-${id}`, kind: "need", label: `${STEP_INFO[id].title} has no answer`, section: STEP_SECTION[id] });
  });
  SECTIONS.filter((section) => LOOP.includes(section.id) && section.id !== "tires").forEach((section) => {
    const count = insp.photos.filter((photo) => photo.section === section.id).length;
    if (!count) gaps.push({ key: `empty-${section.id}`, kind: "need", label: `${section.name} has no photos`, section: section.id });
    else if (section.target && count < Math.round(section.target * 0.6)) gaps.push({ key: `under-${section.id}`, kind: "info", label: `${section.name}: ${count} photos, about ${section.target} recommended`, section: section.id });
  });
  if (!noted(insp, "narrative", insp.narrative)) gaps.push({ key: "narrative", kind: "need", label: "No inspector overview", section: "narrative" });
  return gaps;
}

function statusLabel(record) {
  if (!record || !record.status) return "";
  if (record.status === "ok") return record.id?.startsWith("ot-") ? "No issue" : "OK";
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

/* The tile's small copy shows at once, then the full photo from the phone's storage. */
function FullPhoto({ id, library, className }) {
  const [full, setFull] = useState("");
  const { fullPhoto } = library;
  useEffect(() => {
    let url = "";
    let gone = false;
    fullPhoto(id).then((made) => {
      if (gone) URL.revokeObjectURL(made);
      else setFull((url = made));
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
      setFull("");
    };
  }, [id, fullPhoto]);
  return <img className={className} src={full || library.photoUrls[id]} alt="" />;
}

export function useOnline() {
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine !== false);
  useEffect(() => {
    const change = () => setOnline(navigator.onLine !== false);
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    return () => {
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
    };
  }, []);
  return online;
}

/* ---------- the app ---------- */

/* begin: straight into Vehicle ID, for an open inspection whose details were just entered. */
export default function CaptureApp({ begin = false, onEditVehicle }) {
  const { narrow, scale } = usePhoneFrame();
  const store = useCaptureLibrary();
  const [insp, update, resetInspection, unsaved] = useInspection();
  // A recording without text still counts as the note, so no signal never blocks an inspector.
  const library = {
    ...store,
    putNote: async (note) => {
      const kept = await store.putNote(note);
      if (kept && note.audio && !note.transcript) update((prev) => ({ ...prev, recorded: { ...prev.recorded, [note.targetId]: true } }));
      return kept;
    },
  };
  const online = useOnline();
  const sync = useSync(insp);
  useLateWords(({ target: id, text }) => update((prev) => fillWords(prev, id, text)));
  const [tight, setTight] = useState(false); // the phone is short of space before starting
  useEffect(() => {
    if (FIELD) checkRoom().then((room) => setTight(!room));
  }, []);
  const [screen, setScreen] = useState(SENDS && (insp.submittedAt || sync.received) ? "done" : begin ? "standard" : "details");
  useEffect(() => {
    if (begin) stampNow(); // asks for location once, ahead of the first photo
  }, []);
  // Inspectd opened a submitted inspection again: back to work, to be confirmed and submitted once more.
  const takeBack = () => update((prev) => ({ ...prev, submittedAt: "", attested: false }));
  useEffect(() => {
    if (!sync.reopened) return;
    takeBack();
    setScreen("sections");
    reopenedSeen();
  }, [sync.reopened]);
  const [sectionId, setSectionId] = useState(begin ? "standard" : null);
  const [shot, setShot] = useState(null);
  const [camReturn, setCamReturn] = useState("standard"); // where the guided camera goes back to
  const [target, setTarget] = useState(null); // { kind: "step" | "other", id }
  const [reading, setReading] = useState(null); // tread shot id whose reading sheet is open
  const [readingEdit, setReadingEdit] = useState(false); // opened to change a reading, not on the way through a tire
  const [extras, setExtras] = useState(null); // tire whose "anything else" step is open
  const [tire, setTire] = useState(null); // tire the free camera is shooting, and whether it returns to that step
  const [sheet, setSheet] = useState(null);
  const [how, setHow] = useState(false); // the How this works sheet over the current section
  const [toast, setToast] = useState("");
  const toastTimer = useRef(0);

  const showToast = (message) => {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  };
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => setHow(false), [screen]);

  const captured = (id) => !!library.photoUrls[id];
  const handled = (id) => captured(id) || !!insp.skipped[id];
  const s1Handled = SECTION1_SHOTS.filter((item) => handled(item.id)).length;
  const section1Done = library.ready && s1Handled === SECTION1_SHOTS.length && !!insp.keyCount;
  const started = s1Handled > 0;
  // The demo lets people open any section in any order.
  const gateOf = (section) => (DEMO ? "open" : sectionGate(section, { section1Done, section2Done: insp.section2Done }));

  const getRecord = (t) => {
    if (!t) return null;
    if (t.kind === "step") return insp.steps[t.id] || {};
    if (t.kind === "other") return (insp.others || []).find((item) => item.id === t.id) || null;
    return insp.functions.find((fn) => fn.id === t.id) || null;
  };
  const patchRecord = (t, patch) => {
    update((prev) => {
      if (t.kind === "step") {
        return { ...prev, steps: { ...prev.steps, [t.id]: { ...(prev.steps[t.id] || {}), ...patch } } };
      }
      if (t.kind === "other") return { ...prev, others: (prev.others || []).map((item) => (item.id === t.id ? { ...item, ...patch } : item)) };
      return { ...prev, functions: prev.functions.map((fn) => (fn.id === t.id ? { ...fn, ...patch } : fn)) };
    });
  };

  const openSection = (section) => {
    const gate = gateOf(section);
    if (gate === "wait-1") return showToast("Finish Vehicle ID first");
    if (gate === "wait-2") return showToast("Cold start and systems check is next");
    enterSection(section.id);
  };

  /* Opens a section without the gate check, for the continue buttons, which only appear once the gate is met. */
  const enterSection = (id) => {
    setSectionId(id);
    // Sections open straight in. The overview is only reached through "How this works".
    if (id === "standard") {
      stampNow(); // asks for location once, ahead of the first photo
      goTo(id);
    }
    else goTo(id);
  };
  // Finishing a section goes back to the section list, so the inspector sees where they are.
  const continueFrom = () => setScreen("sections");

  const goTo = (id) => {
    if (id === "road") {
      setTarget({ kind: "step", id: "road" });
      setScreen("record");
    } else if (LOOP.includes(id)) setScreen("loop");
    else setScreen(id);
  };


  /* On a desktop, the phone frame turns a quarter left for the walk-around, as a phone held sideways
     would: the camera opens upright, holds a beat, then turns. Leaving turns it back first, then moves on. */
  const turnWanted = !narrow && screen === "camera" && shot?.kind === "car";
  const [turnedFrame, setTurnedFrame] = useState(false);
  const [unturning, setUnturning] = useState(false);
  useEffect(() => {
    if (!turnWanted) {
      setTurnedFrame(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setTurnedFrame(true), 450);
    return () => window.clearTimeout(timer);
  }, [turnWanted]);
  const leaveTurned = (go) => {
    if (!turnedFrame) return go();
    setTurnedFrame(false);
    setUnturning(true);
    window.setTimeout(() => {
      setUnturning(false);
      go();
    }, 620);
  };
  const turnScale = Math.min(1, (window.innerWidth - 36) / (844 * scale), (window.innerHeight - 36) / (390 * scale));

  /* Wheels, tires and brakes, one tire at a time: wheel photo, tread reading, anything else, next tire. */
  const openShot = (item) => {
    if (item.kind === "tread") setReadingEdit(treadRead(item.tire, insp));
    setShot(item);
    setCamReturn("loop");
    setScreen("camera");
  };
  const wheelOf = (key) => WHEEL_SHOTS.find((item) => item.tire === key);
  const treadOf = (key) => TREAD_SHOTS.find((item) => item.tire === key);
  const nextTire = (after) => {
    const index = TIRES.findIndex(([key]) => key === after);
    return [...TIRES.slice(index + 1), ...TIRES.slice(0, index + 1)].find(([key]) => !tireDone(key, insp, library.photoUrls))?.[0] || null;
  };
  const openTire = (key) => openShot(wheelTaken(key, insp, library.photoUrls) ? treadOf(key) : wheelOf(key));
  const openTireCamera = (key, fromStep) => {
    setTire({ key, fromStep });
    setExtras(null);
    setScreen("loopcam");
  };
  const leaveLoopCamera = () => {
    setScreen("loop");
    if (sectionId === "tires" && tire?.fromStep) setExtras(tire.key);
  };
  const loopPhotos = () => insp.photos.filter((photo) => photo.section === sectionId);

  /* Section 1 camera: advance through the group, skipping shots already handled. */
  const advance = (from, nowHandled) => {
    const group = groupOf(from);
    const index = group.findIndex((item) => item.id === from.id);
    const next = group.slice(index + 1).find((item) => !nowHandled(item.id));
    if (next) setShot(next);
    else {
      const finish = () => {
        setShot(null);
        setScreen(camReturn);
        if (camReturn !== "standard") return;
        const remaining = SECTION1_SHOTS.filter((item) => !nowHandled(item.id)).length;
        if (!remaining) showToast("Vehicle ID complete");
      };
      if (from.kind === "car") leaveTurned(finish);
      else finish();
    }
  };

  const afterWheel = (current, retake) => {
    if (!retake && !treadRead(current.tire, insp)) {
      setReadingEdit(false);
      return setShot(treadOf(current.tire));
    }
    setShot(null);
    setScreen(camReturn);
    if (!retake) setExtras(current.tire);
    return undefined;
  };

  const acceptShot = async (blob) => {
    const current = shot;
    const retake = captured(current.id);
    if (!(await library.putPhoto(current.id, blob))) return false;
    update((prev) => {
      const skipped = { ...prev.skipped };
      delete skipped[current.id];
      return { ...prev, skipped, stamps: { ...prev.stamps, [current.id]: stampNow() } };
    });
    if (current.id === "id-vin") showToast("VIN plate captured");
    if (current.kind === "tread") {
      // Each gauge photo is followed straight away by its reading.
      setShot(null);
      setScreen(camReturn);
      setReading(current.id);
      return;
    }
    if (current.kind === "wheel") return afterWheel(current, retake);
    advance(current, (id) => id === current.id || handled(id));
  };

  const skipShot = (reason) => {
    const current = shot;
    update((prev) => ({ ...prev, skipped: { ...prev.skipped, [current.id]: reason } }));
    setSheet(null);
    showToast(current.kind === "wheel" ? "Wheel photo skipped" : `${current.label} skipped`);
    if (current.kind === "wheel") return afterWheel(current, false);
    advance(current, (id) => id === current.id || handled(id));
  };

  const acceptRecordPhoto = async (blob) => {
    const record = getRecord(target) || {};
    const photos = record.photos || [];
    const id = `${target.id}-p${Date.now().toString(36)}`;
    if (!(await library.putPhoto(id, blob))) return false;
    patchRecord(target, { photos: [...photos, id] });
    update((prev) => ({ ...prev, stamps: { ...prev.stamps, [id]: stampNow() } }));
    setScreen("record");
    showToast("Photo saved");
  };

  const saveRecord = () => {
    const record = getRecord(target) || {};
    if (target.kind === "other" && !(record.name || "").trim()) return showToast("Name the item first");
    if (!record.status) return showToast("Choose an answer first");
    if (record.status === "issue" && !record.severity) return showToast("Choose how bad it is");
    if (record.status !== "ok" && !noted(insp, target.id, record.note)) return showToast(record.status === "issue" ? "Say or type what was off" : "Say or type why");
    if (target.id === "road") continueFrom("road");
    else setScreen(target.kind === "other" ? "narrative" : "systems");
  };

  /* Functions are checked in place on their list. An added one is dropped if it was closed without being
     marked, or, for one the inspector typed, without a name. */
  const keepFunction = (fn) => fn.starter || (fn.custom ? !!(fn.name || "").trim() : !!fn.status);
  const addFunction = (name = "") => {
    const id = `fn-${Date.now().toString(36)}`;
    update((prev) => ({ ...prev, functions: [...prev.functions.filter(keepFunction), { id, name, custom: !name }] }));
    return id;
  };
  const dropUnmarked = () =>
    update((prev) => (prev.functions.every(keepFunction) ? prev : { ...prev, functions: prev.functions.filter(keepFunction) }));

  const addOther = () => {
    const id = `ot-${Date.now().toString(36)}`;
    update((prev) => ({ ...prev, others: [...(prev.others || []), { id, name: "" }] }));
    setTarget({ kind: "other", id });
    setScreen("record");
  };

  const startOver = async () => {
    await library.clearAll();
    resetInspection();
    setScreen("details");
    showToast("Sample inspection reset");
  };

  /* The photo loop in sections 3 to 7: shoot, No issue or Issue, then a caption. */
  const [captionFor, setCaptionFor] = useState(null);
  const [editId, setEditId] = useState(null);
  const patchPhoto = (id, patch) =>
    update((prev) => ({ ...prev, photos: prev.photos.map((photo) => (photo.id === id ? { ...photo, ...patch } : photo)) }));
  const acceptLoopPhoto = async (blob, status) => {
    const id = `${sectionId}-${Date.now().toString(36)}`;
    if (!(await library.putPhoto(id, blob))) return false;
    update((prev) => ({
      ...prev,
      // mock: which sample drawing this was, so a click-through's sample caption matches it
      photos: [...prev.photos, { id, section: sectionId, status: status || "ok", severity: "", caption: "", ...(sectionId === "tires" && tire ? { tire: tire.key } : {}), mock: prev.photos.filter((item) => item.section === sectionId).length }],
      stamps: { ...prev.stamps, [id]: stampNow() },
    }));
    setCaptionFor(id);
  };
  const removePhoto = async (id) => {
    await library.deletePhoto(id);
    update((prev) => ({ ...prev, photos: prev.photos.filter((photo) => photo.id !== id) }));
  };
  const submit = () => {
    update((prev) => ({ ...prev, submittedAt: new Date().toISOString() }));
    camera.off();
    microphone.off();
    setScreen("done");
  };

  const section = SECTIONS.find((item) => item.id === sectionId);
  const record = getRecord(target);
  const captionPhoto = insp.photos.find((photo) => photo.id === captionFor);
  const editPhoto = insp.photos.find((photo) => photo.id === editId);

  return (
    <div className={"cap-stage" + (narrow ? " is-narrow" : "")}>
      <div
        className={"cap-fit" + (unturning ? " unturning" : "")}
        style={narrow ? undefined : { width: 390 * scale, height: 844 * scale, transform: turnedFrame ? `rotate(-90deg) scale(${turnScale})` : "none" }}
      >
        <div className="cap-phone" style={narrow ? undefined : { transform: `scale(${scale})` }}>
          {screen === "details" && (
            <Details onEdit={JOB.open ? onEditVehicle : null} started={started} online={online} tight={tight} onStart={() => (section1Done ? setScreen("sections") : enterSection("standard"))} onReset={startOver} />
          )}

          {screen === "sections" && (
            <SectionList
              online={online}
              sync={sync}
              insp={insp}
              doneOf={(id) => sectionDone(id, insp, section1Done, library.photoUrls)}
              section1Done={section1Done}
              s1Handled={s1Handled}
              gateOf={gateOf}
              onBack={() => setScreen("details")}
              onOpen={openSection}
            />
          )}

          {how && (typeof how === "object" || section) && (
            <HowSheet section={typeof how === "object" ? how : section} onClose={() => setHow(false)} />
          )}

          {screen === "standard" && (
            <StandardCapture
              insp={insp}
              update={update}
              photoUrls={library.photoUrls}
              handledCount={s1Handled}
              nextId={library.ready ? SECTION1_SHOTS.find((item) => !handled(item.id))?.id || (insp.keyCount ? "" : "key-count") : ""}
              done={section1Done}
              onContinue={() => continueFrom("standard")}
              onBack={() => setScreen("sections")}
              onOverview={() => setHow(true)}
              onOpen={(item) => {
                setShot(item);
                setCamReturn("standard");
                setScreen("camera");
              }}
            />
          )}

          {screen === "loop" && reading && (
            <ReadingSheet
              shot={TREAD_SHOTS.find((item) => item.id === reading)}
              src={library.photoUrls[reading]}
              recorded={!!insp.recorded?.[reading]}
              value={(insp.tread || {})[reading] || ""}
              library={library}
              onChange={(text) => update((prev) => ({ ...prev, tread: { ...(prev.tread || {}), [reading]: text } }))}
              onClose={() => setReading(null)}
              onRetake={() => {
                openShot(TREAD_SHOTS.find((item) => item.id === reading));
                setReading(null);
              }}
              onSave={() => {
                const key = TREAD_SHOTS.find((item) => item.id === reading).tire;
                setReading(null);
                if (!readingEdit) setExtras(key);
              }}
            />
          )}

          {screen === "loop" && sectionId === "tires" && extras && (
            <TireExtras
              tire={extras}
              list={SECTIONS.find((item) => item.id === "tires").capture}
              photos={insp.photos.filter((photo) => photo.section === "tires" && photo.tire === extras)}
              photoUrls={library.photoUrls}
              next={nextTire(extras)}
              onAdd={() => openTireCamera(extras, true)}
              onNext={() => {
                const next = nextTire(extras);
                setExtras(null);
                if (next) openTire(next);
                else showToast("All four tires done");
              }}
              onClose={() => setExtras(null)}
            />
          )}

          {screen === "camera" && shot && (
            <Camera
              shot={shot}
              handled={handled}
              photoUrls={library.photoUrls}
              onBack={() => leaveTurned(() => setScreen(camReturn))}
              onAccept={acceptShot}
              onSkip={() => {
                // Tread can go without its photo: straight to the reading.
                if (shot.kind === "tread") {
                  const id = shot.id;
                  setShot(null);
                  setScreen(camReturn);
                  setReading(id);
                } else setSheet({ kind: "skip" });
              }}
            />
          )}

          {screen === "systems" && (
            <Systems
              insp={insp}
              onBack={() => setScreen("sections")}
              onOverview={() => {
                setSectionId("systems");
                setHow(true);
              }}
              onOpenStep={(id) => {
                setTarget({ kind: "step", id });
                setScreen("record");
              }}
              onFunctions={() => setScreen("functions")}
              onDone={() => {
                update((prev) => ({ ...prev, section2Done: true }));
                continueFrom("systems");
              }}
            />
          )}

          {screen === "functions" && (
            <Functions
              functions={insp.functions}
              onOverview={() => setHow(FUNCTIONS_HOW)}
              library={library}
              onBack={() => {
                dropUnmarked();
                setScreen("systems");
              }}
              onChange={(id, patch) => patchRecord({ kind: "fn", id }, patch)}
              onAdd={addFunction}
              onDropUnmarked={dropUnmarked}
              onToast={showToast}
            />
          )}

          {screen === "record" && target && record && (
            <RecordScreen
              target={target}
              record={record}
              library={library}
              onChange={(patch) => patchRecord(target, patch)}
              onBack={() => {
                if (target.kind === "other" && !record.status) {
                  update((prev) => ({ ...prev, others: (prev.others || []).filter((item) => item.id !== target.id) }));
                }
                setScreen(target.kind === "other" ? "narrative" : target.id === "road" ? "sections" : "systems");
              }}
              onPhoto={() => setScreen("recordcam")}
              onOverview={target.id === "road" ? () => {
                setSectionId("road");
                setHow(true);
              } : null}
              onUpload={acceptRecordPhoto}
              onSave={saveRecord}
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
                  <small>{target.id === "road" ? "Road test" : target.kind === "other" ? "Inspector overview" : "Cold start and systems check"}</small>
                  <b>{target.kind === "step" ? STEP_INFO[target.id].photoLabel : record?.name || "Item"}</b>
                </div>
              </div>
              <ShotCamera
                shotKey={`${target.id}-cam${record?.status === "issue" ? "-issue" : ""}`}
                hint={target.kind === "step" ? STEP_INFO[target.id].photoHint : "Fill the frame with what you checked."}
                caption={target.kind === "step" ? STEP_INFO[target.id].photoLabel : record?.name || "Item"}
                placeholder={hasMockShot(`${target.id}-cam`) ? <img className="scene" src={demoSceneUrl(`${target.id}-cam${record?.status === "issue" ? "-issue" : ""}`)} alt="" /> : <Scene kind="id" />}
                overlay={<Overlay />}
                onAccept={acceptRecordPhoto}
                left={<span className="last" aria-hidden="true" />}
                right={<span className="side-spacer" aria-hidden="true" />}
              />
              <HomeInd />
            </section>
          )}

          {screen === "loop" && section?.id === "tires" && (
            <WheelsSection
              section={section}
              insp={insp}
              library={library}
              onBack={() => {
                setExtras(null);
                setScreen("sections");
              }}
              onOverview={() => setHow(true)}
              onWheel={(key) => openShot(wheelOf(key))}
              onTread={(key) => {
                const item = treadOf(key);
                const read = treadRead(key, insp);
                setReadingEdit(read);
                if (read || captured(item.id)) setReading(item.id);
                else openShot(item);
              }}
              onAdd={(key) => openTireCamera(key, false)}
              onNext={openTire}
              onTireMatch={(text) => update((prev) => ({ ...prev, tireMatch: text }))}
              onContinue={() => continueFrom(section.id)}
              onEdit={(id) => {
                setEditId(id);
                setScreen("photoedit");
              }}
            />
          )}

          {screen === "loop" && section && section.id !== "tires" && (
            <LoopSection
              section={section}
              photos={loopPhotos()}
              photoUrls={library.photoUrls}
              onBack={() => setScreen("sections")}
              onOverview={() => setHow(true)}
              onCamera={() => setScreen("loopcam")}
              onContinue={() => continueFrom(section.id)}
              onEdit={(id) => {
                setEditId(id);
                setScreen("photoedit");
              }}
            />
          )}

          {screen === "loopcam" && section && (
            <section className="scr dark cam" data-screen="loop-cam">
              <StatusBar dark />
              <div className="hd">
                <button className="back" type="button" aria-label="Back" onClick={leaveLoopCamera}>
                  <IconBack />
                </button>
                <div className="t">
                  <small>{section.id === "tires" && tire ? section.name : `Section ${section.n}`}</small>
                  <b>{section.id === "tires" && tire ? tireName(tire.key) : section.name}</b>
                </div>
                <span className="cnt">
                  {(() => {
                    const count = loopPhotos().filter((photo) => section.id !== "tires" || !tire || photo.tire === tire.key).length;
                    return `${count} ${count === 1 ? "photo" : "photos"}`;
                  })()}
                </span>
              </div>
              <ShotCamera
                shotKey={`${section.id}-loop-${insp.photos.filter((photo) => photo.section === section.id).length}`}
                hint="Take a photo, then tag it."
                caption={null}
                placeholder={(() => {
                  const key = `${section.id}-loop-${insp.photos.filter((photo) => photo.section === section.id).length}`;
                  return hasMockShot(key) ? <img className="scene" src={demoSceneUrl(key)} alt="" /> : <Scene kind="id" />;
                })()}
                overlay={<Overlay />}
                onAccept={acceptLoopPhoto}
                choices
                left={(
                  <div className="last" aria-hidden="true">
                    {(() => {
                      const mine = insp.photos.filter((photo) => photo.section === section.id);
                      const lastPhoto = mine[mine.length - 1];
                      return lastPhoto && library.photoUrls[lastPhoto.id] ? <img className="mini" src={library.photoUrls[lastPhoto.id]} alt="" /> : null;
                    })()}
                    <em>Last</em>
                  </div>
                )}
                right={(
                  <button className="log-btn skip-btn" type="button" onClick={leaveLoopCamera}>
                    <span className="mic">
                      <IconCheck />
                    </span>
                    <em>Done</em>
                  </button>
                )}
              />
              <HomeInd />
            </section>
          )}

          {screen === "loopcam" && captionPhoto && (
            <CaptionSheet
              photo={captionPhoto}
              src={library.photoUrls[captionPhoto.id]}
              recorded={!!insp.recorded?.[captionPhoto.id]}
              library={library}
              onChange={(patch) => patchPhoto(captionPhoto.id, patch)}
              onSave={() => {
                setCaptionFor(null);
                showToast(captionPhoto.status === "issue" ? "Issue saved" : "Photo saved");
              }}
              onDiscard={async () => {
                await removePhoto(captionPhoto.id);
                setCaptionFor(null);
              }}
            />
          )}

          {screen === "photoedit" && editPhoto && (
            <PhotoEdit
              photo={editPhoto}
              src={library.photoUrls[editPhoto.id]}
              library={library}
              onChange={(patch) => patchPhoto(editPhoto.id, patch)}
              onBack={() => setScreen("loop")}
              onDelete={async () => {
                await removePhoto(editPhoto.id);
                setScreen("loop");
                showToast("Photo deleted");
              }}
            />
          )}

          {screen === "narrative" && (
            <Narrative
              value={insp.narrative}
              recorded={!!insp.recorded?.narrative}
              others={insp.others || []}
              conditions={insp.conditions}
              onCondition={(key, choice) =>
                update((prev) => ({
                  ...prev,
                  conditions: { ...prev.conditions, [key]: key === "skipped" ? choice : prev.conditions[key] === choice ? "" : choice },
                }))
              }
              onAdd={addOther}
              onOpen={(id) => {
                setTarget({ kind: "other", id });
                setScreen("record");
              }}
              library={library}
              onChange={(narrative) => update((prev) => ({ ...prev, narrative }))}
              onOverview={() => {
                setSectionId("narrative");
                setHow(true);
              }}
              onBack={() => setScreen("sections")}
              onContinue={() => continueFrom("narrative")}
            />
          )}

          {screen === "review" && (
            <Review
              insp={insp}
              photoUrls={library.photoUrls}
              update={update}
              library={library}
              onBack={() => setScreen("sections")}
              onGo={(id) => {
                setSectionId(id);
                goTo(id);
              }}
              onSubmit={submit}
            />
          )}

          {screen === "done" && !SENDS && <Done insp={insp} onBack={() => setScreen("sections")} />}
          {screen === "done" && SENDS && (
            <Sending
              sync={sync}
              online={online}
              onBack={() => {
                takeBack();
                setScreen("review");
              }}
            />
          )}

          {sheet?.kind === "skip" && shot && (
            <ChoiceSheet
              title={shot.kind === "wheel" ? `Skip the ${shot.label.toLowerCase()} wheel photo` : `Skip ${shot.label.toLowerCase()}`}
              sub="Why can this shot not be taken?"
              options={SKIP_REASONS.map((reason) => [reason, reason])}
              onPick={skipShot}
              onClose={() => setSheet(null)}
            />
          )}


          {FIELD && (store.problem || unsaved) ? (
            <button type="button" className="save-warn" role="alert" onClick={store.clearProblem}>
              <b>Not saved</b>
              {store.problem === "space" ? "This phone is out of space. Free some up, then try that again." : "This phone did not save that. Keep this page open and try again."}
            </button>
          ) : null}
          {toast && <div className="toast">{toast}</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------- screens ---------- */

export function NoSignal({ online }) {
  if (!FIELD || online) return null;
  return <p className="room quiet">No signal. Keep going, everything is saved on this phone.</p>;
}

/* One quiet line on the section list: what has reached Inspectd so far. */
function Sent({ online, sync }) {
  if (!SENDS) return null;
  if (sync.problem === "link") return <p className="room">This link was closed. Contact Inspectd before you go on.</p>;
  if (sync.problem === "other") return <p className="room">This inspection was already submitted from another phone. Contact Inspectd.</p>;
  if (!online || !sync.total) return null;
  const sent = sync.total - sync.left;
  return <p className="sent-line">{sync.left ? `${sent} of ${sync.total} sent` : "Everything so far is sent"}</p>;
}

/* An address opens the phone's own maps app: Apple Maps on an iPhone or iPad, Google Maps elsewhere. */
function mapsLink(address) {
  const query = encodeURIComponent(address);
  const apple = typeof navigator !== "undefined" && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
  return apple ? `https://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
}

function Details({ onEdit, started, online, tight, onStart, onReset }) {
  const [viewing, setViewing] = useState(null);
  return (
    <section className="scr" data-screen="details">
      <StatusBar />
      <div className="head">
        <span className="logo">
          Inspectd<i />
        </span>
        {!SENDS ? <span className="sample">Sample</span> : JOB.test ? <span className="sample">Test</span> : null}
      </div>
      <h2>Inspection details</h2>
      <div className="sub mono">{JOB.id}</div>
      <div className="scroll">
        {tight ? <p className="room">This phone is low on space. Free up about 300 MB before you start.</p> : null}
        <NoSignal online={online} />
        <div className="card veh">
          <div className="b">
            {onEdit ? (
              <button type="button" className="cond-skip edit-car" onClick={onEdit}>
                Edit
              </button>
            ) : null}
            <h3>{JOB.name}</h3>
            {JOB.trim ? <div className="m">{JOB.trim}</div> : null}
            <dl className="kv">
              {JOB.vin ? (
                <>
                  <dt>VIN</dt>
                  <dd className="mono">{JOB.vin}</dd>
                </>
              ) : null}
              {JOB.miles ? (
                <>
                  <dt>Mileage</dt>
                  <dd>
                    {JOB.miles} <span className="reported">Reported</span>
                  </dd>
                </>
              ) : null}
              {JOB.color ? (
                <>
                  <dt>Color</dt>
                  <dd>
                    {JOB.color} <span className="reported">Reported</span>
                  </dd>
                </>
              ) : null}
              {JOB.when ? (
                <>
                  <dt>When</dt>
                  <dd>{JOB.when}</dd>
                </>
              ) : null}
              {JOB.where ? (
                <>
                  <dt>Where</dt>
                  <dd>
                    <a className="dd-link" href={mapsLink(JOB.where)} target="_blank" rel="noreferrer">
                      {JOB.where}
                    </a>
                  </dd>
                </>
              ) : null}
              {JOB.contact || JOB.phone ? (
                <>
                  <dt>Contact</dt>
                  <dd>
                    {JOB.contact}
                    {JOB.contact && JOB.phone ? " · " : null}
                    {JOB.phone ? (
                      <a className="dd-link" href={`tel:${JOB.phone.replace(/[^0-9+]/g, "")}`}>
                        {JOB.phone}
                      </a>
                    ) : null}
                  </dd>
                </>
              ) : null}
            </dl>
          </div>
        </div>
        {JOB.request.length || JOB.attachments.length || JOB.watch.length ? (
        <div className="card brief">
          <h4>Inspector brief</h4>
          {JOB.request.length || JOB.attachments.length ? (
          <div className="fg">
            <div className="gl">
              <i />
              From client
            </div>
            <ul>
              {JOB.request.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {JOB.attachments.length ? (
              <div className="att">
                {JOB.attachments.map((item) => (
                  <button key={item.src} type="button" onClick={() => setViewing(item)}>
                    <img src={item.src} alt="" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          ) : null}
          {JOB.watch.length ? (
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
          ) : null}
        </div>
        ) : null}
        {!FIELD || TOKEN.startsWith("sample") ? (
          <button className="clear-cap" type="button" onClick={onReset}>
            Reset sample inspection
          </button>
        ) : null}
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onStart}>
          <IconCam />
          {started ? "Continue inspection" : "Start inspection"}
        </button>
      </div>
      {viewing ? (
        <button className="viewer" type="button" onClick={() => setViewing(null)} aria-label="Close photo">
          <img src={viewing.src} alt="" />
          <span>{viewing.label} · Tap to close</span>
        </button>
      ) : null}
      <HomeInd />
    </section>
  );
}

function SectionList({ online, sync, insp, doneOf, section1Done, s1Handled, gateOf, onBack, onOpen }) {
  const total = SECTION1_SHOTS.length;
  const progress = Math.round((SECTIONS.filter((section) => doneOf(section.id)).length / SECTIONS.length) * 100);
  return (
    <section className="scr" data-screen="sections">
      <StatusBar />
      <Bar small={[JOB.name, JOB.id].filter(Boolean).join(" · ")} title="Inspection" onBack={onBack} />
      <div className="prog-wrap">
        <div className="prog" aria-hidden="true">
          <i style={{ width: `${progress}%` }} />
        </div>
      </div>
      <div className="scroll">
        <NoSignal online={online} />
        <Sent online={online} sync={sync} />
        <div className="sl">
          {SECTIONS.map((section) => {
            const gate = gateOf(section);
            const complete = doneOf(section.id);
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

function continueLabel() {
  return "Continue";
}

function SectionHint({ children, onOverview }) {
  return (
    <div className="hint-row">
      <span>{children || null}</span>
      <button type="button" onClick={onOverview}>
        How this works
      </button>
    </div>
  );
}

/* How this works: a sheet over the section, opened only when the inspector wants it. */
function HowSheet({ section, onClose }) {
  return (
    <>
      <button className="sheet-bg" type="button" aria-label="Close" onClick={onClose} />
      <div className="sheet how-sheet" role="dialog" aria-label={`How ${section.name} works`}>
        <div className="grab" />
        <div className="how-head">
          <small>Section {section.n}</small>
          <h3>{section.name}</h3>
        </div>
        <ol className="how-steps">
          {(section.guide || []).map(([title, text, kind], index, all) => (
            <li key={title} className={kind === "info" ? "info" : ""}>
              {/* An info line is not a step: it gets an i, and the steps after it count from 1. */}
              <span className={"ov-n" + (kind === "info" ? " ov-i" : "")}>
                {kind === "info" ? "i" : index + 1 - all.slice(0, index).filter((line) => line[2] === "info").length}
              </span>
              <div>
                <b>{title}</b>
                <p>{guideText(text)}</p>
              </div>
            </li>
          ))}
        </ol>
        {section.target ? <p className="ov-note">Recommended: about {section.target} photos.</p> : null}
        <button className="btn how-done" type="button" onClick={onClose}>
          Got it
        </button>
      </div>
    </>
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

/* The next step glows (.next). On a small phone it can be below the fold, such as the keys after the 360,
   so its card is brought into view. */
function useShowNext(nextId) {
  const pageRef = useRef(null);
  useEffect(() => {
    if (!nextId) return undefined;
    const timer = window.setTimeout(() => {
      const page = pageRef.current;
      const next = page?.querySelector(".next")?.closest(".card");
      if (!next) return;
      const zoom = page.getBoundingClientRect().height / page.offsetHeight || 1;
      const a = next.getBoundingClientRect();
      const b = page.getBoundingClientRect();
      // Never past the card's own top, for a card taller than the screen.
      const move = Math.min((a.bottom - b.bottom) / zoom + 12, (a.top - b.top) / zoom - 8);
      if (move > 0) page.scrollBy({ top: move, behavior: "smooth" });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [nextId]);
  return pageRef;
}

/* nextId is the first thing still to do, in order. It gets a faint glow as a guide; anything can be tapped. */
function StandardCapture({ insp, update, photoUrls, handledCount, nextId, done, onContinue, onBack, onOverview, onOpen }) {
  const total = SECTION1_SHOTS.length;
  const cell = (item) => {
    const src = shotImage(item.id, photoUrls);
    const skipped = !src && insp.skipped[item.id];
    return { src, skipped, cls: (src ? " d has-photo" : "") + (skipped ? " sk" : "") + (item.id === nextId ? " next" : "") };
  };
  const pageRef = useShowNext(nextId);
  return (
    <section className="scr" data-screen="standard">
      <StatusBar />
      <Bar small="Section 1" title="Vehicle ID" onBack={onBack} />
      <div className="prog-wrap">
        <div className="prog" aria-hidden="true">
          <i style={{ width: `${(handledCount / total) * 100}%` }} />
        </div>
      </div>
      <div className="scroll" ref={pageRef}>
        <SectionHint onOverview={onOverview} />
        <div className="card grp">
          <div className="gh">
            <b>Identity</b>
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
            <b>Exterior 360</b>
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
                  {c.src ? (
                    <img className="thumb" src={c.src} alt="" />
                  ) : c.skipped ? (
                    "–"
                  ) : (
                    <svg className="ang-ov" viewBox="15 175 360 220" aria-hidden="true">
                      <path d={overlayFor(item.angle, JOB.body).body} />
                    </svg>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div className="card grp">
          <div className="gh">
            <b>Keys</b>
          </div>
          <div className="keys-row">
            {KEY_SHOTS.map((item) => {
              const c = cell(item);
              return (
                <button key={item.id} type="button" data-shot={item.id} className={"named key-shot" + c.cls} onClick={() => onOpen(item)}>
                  {c.src ? <img className="thumb" src={c.src} alt="" /> : null}
                  <span className="nm-label">
                    Photo of all keys
                    {c.skipped ? <small>Skipped</small> : null}
                  </span>
                </button>
              );
            })}
            <div className={"key-count" + (nextId === "key-count" ? " next" : "")}>
              <div className="lbl">How many keys?</div>
              <Chips options={KEY_COUNTS} value={insp.keyCount} onPick={(value) => update((prev) => ({ ...prev, keyCount: prev.keyCount === value ? "" : value }))} />
            </div>
          </div>
        </div>
      </div>
      {done ? (
        <div className="foot">
          <button className="btn" type="button" onClick={onContinue}>
            {continueLabel("standard")} <IconChevron />
          </button>
        </div>
      ) : null}
      <HomeInd />
    </section>
  );
}

function Camera({ shot, handled, photoUrls, onBack, onAccept, onSkip }) {
  const group = groupOf(shot);
  const index = group.findIndex((item) => item.id === shot.id);
  const last = [...group.slice(0, index)].reverse().find((item) => photoUrls[item.id]);
  const demo = photoUrl(shot.id);
  const drawn = DEMO || hasMockShot(shot.id);
  const groupName = shot.kind === "car" ? "Exterior 360" : shot.kind === "wheel" ? "Wheel and tire" : shot.kind === "tread" ? "Tread depth" : shot.kind === "keys" ? "Keys" : "Identity";
  const lastThumb = (
    <div className="last" aria-hidden="true">
      {last ? <MiniShot shot={last} src={shotImage(last.id, photoUrls)} /> : null}
      <em>Last</em>
    </div>
  );
  const skipButton = (
    <button className="log-btn skip-btn" type="button" onClick={onSkip}>
      <span className="mic">
        <IconChevron />
      </span>
      <em>{shot.kind === "tread" ? "No photo" : "Skip"}</em>
    </button>
  );
  if (shot.kind === "car") {
    // The walk-around is laid out for a phone held sideways: a car is wider than it is tall.
    return (
      <section className="scr dark cam ls-scr" data-screen="camera" data-shot={shot.id}>
        <ShotCamera
          landscape
          shotKey={shot.id}
          hint={shot.hint}
          caption={shot.caption}
          placeholder={drawn ? <img className="scene" src={demoSceneUrl(shot.id)} alt="" /> : demo ? <img className="scene" src={demo} alt="" /> : <Scene kind="car" />}
          overlay={<Overlay shot={shot} landscape />}
          onAccept={onAccept}
          header={(
            <>
              <button className="back" type="button" aria-label="Back" onClick={onBack}>
                <IconBack />
              </button>
              <div className="t">
                <small>{groupName}</small>
                <b>{shot.place}</b>
              </div>
              <div className="segs ls-segs" aria-hidden="true">
                {group.map((item, dot) => (
                  <i key={item.id} className={handled(item.id) ? "d" : dot === index ? "c" : ""} />
                ))}
              </div>
              <span className="cnt">
                {index + 1} of {group.length}
              </span>
            </>
          )}
          left={lastThumb}
          right={skipButton}
        />
      </section>
    );
  }
  return (
    <section className="scr dark cam" data-screen="camera" data-shot={shot.id}>
      <StatusBar dark />
      <div className="hd">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>{groupName}</small>
          <b>{shot.kind === "car" ? shot.place : shot.label}</b>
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
        placeholder={drawn ? <img className={"scene" + (fillsFrame(shot.id) ? " fill" : "")} src={demoSceneUrl(shot.id)} alt="" /> : demo ? <img className="scene" src={demo} alt="" /> : <Scene kind={shot.kind} />}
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
            <em>{shot.kind === "tread" ? "No photo" : "Skip"}</em>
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
        <SectionHint onOverview={onOverview} />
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
          {continueLabel("systems")} <IconChevron />
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

/* A drawer that opens in place and unmounts once it has closed. */
function Drawer({ open, children }) {
  const [mounted, setMounted] = useState(open);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      const timer = window.setTimeout(() => setWide(true), 20);
      return () => window.clearTimeout(timer);
    }
    setWide(false);
    const timer = window.setTimeout(() => setMounted(false), 260);
    return () => window.clearTimeout(timer);
  }, [open]);
  if (!mounted) return null;
  return (
    <div className={"drawer" + (wide ? " open" : "")}>
      <div className="drawer-in">{children}</div>
    </div>
  );
}

/* One function on the list. Tapping it opens OK and Issue under it. OK closes it at once; Issue opens
   a second drawer for a short note, which stays open until Done. The report carries just that line. */
function FunctionItem({ fn, open, library, onToggle, onClose, onChange, onToast }) {
  const itemRef = useRef(null);
  const nameRef = useRef(null);
  const closing = useRef(0);
  const issue = fn.status === "issue";
  const named = !!(fn.name || "").trim();
  const note = (fn.note || "").trim();
  const recorded = library.notes.some((item) => item.targetId === fn.id);
  const stay = () => window.clearTimeout(closing.current);
  const closeSoon = (wait) => {
    stay();
    closing.current = window.setTimeout(onClose, wait);
  };
  useEffect(() => stay, []);
  useEffect(() => {
    if (!open) stay();
    else if (fn.custom && !fn.name) nameRef.current?.focus({ preventScroll: true });
  }, [open]);

  // Keep the whole item in view as its drawers open.
  useEffect(() => {
    if (!open) return undefined;
    const timer = window.setTimeout(() => {
      const item = itemRef.current;
      const box = item?.closest(".scroll");
      if (!box) return;
      const a = item.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      const zoom = b.height / box.offsetHeight || 1;
      const below = (a.bottom - b.bottom) / zoom + 14;
      const room = (a.top - b.top) / zoom - 8;
      if (below > 0) box.scrollBy({ top: Math.min(below, Math.max(room, 0)), behavior: "smooth" });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [open, issue]);

  const mark = (status) => {
    if (!named) {
      nameRef.current?.focus({ preventScroll: true });
      return onToast("Name what you checked first");
    }
    if (status === "ok") {
      onChange({ status, note: "" });
      closeSoon(320);
    } else if (!issue) onChange({ status });
    return undefined;
  };
  const done = () => {
    if (!note && !recorded) return onToast("Say or type what is wrong");
    return onClose();
  };
  const summary = issue ? note || (open ? "" : "Add a note") : "";
  return (
    <div className={"fn-item" + (open ? " open" : "")} ref={itemRef} data-fn={fn.name}>
      {fn.custom && open ? (
        // Add another: the row itself is the text field, so the item is named where it will stay.
        <div className="ck naming">
          <StatusDot record={fn} />
          <input
            ref={nameRef}
            value={fn.name || ""}
            placeholder="Name it, such as cooled seats"
            aria-label="What did you check?"
            enterKeyHint="done"
            onChange={(event) => onChange({ name: event.target.value })}
            onKeyDown={(event) => (event.key === "Enter" ? event.currentTarget.blur() : null)}
          />
          <button type="button" className="fn-shut" aria-label="Close" onClick={onToggle}>
            <IconChevron />
          </button>
        </div>
      ) : (
        <button className={"ck" + (fn.status ? " done" : "")} type="button" aria-expanded={open} aria-label={[fn.name || "New item", issue ? "Issue" : statusLabel(fn)].filter(Boolean).join(", ")} onClick={onToggle}>
          <StatusDot record={fn} />
          <span>
            <b>{fn.name || "New item"}</b>
            {summary ? <span className="s">{summary}</span> : null}
          </span>
          <IconChevron />
        </button>
      )}
      <Drawer open={open}>
        <div className="fn-body" onPointerDownCapture={stay} onKeyDownCapture={stay}>
          <div className={"fn-picks" + (named ? "" : " wait")}>
            <button type="button" className={"fn-pick ok" + (fn.status === "ok" ? " on" : "")} aria-pressed={fn.status === "ok"} onClick={() => mark("ok")}>
              <IconCheck /> OK
            </button>
            <button type="button" className={"fn-pick issue" + (issue ? " on" : "")} aria-pressed={issue} onClick={() => mark("issue")}>
              <i>!</i> Issue
            </button>
          </div>
          <Drawer open={issue}>
            <div className="fn-issue">
              <NoteField
                value={fn.note || ""}
                onChange={(value) => onChange({ note: value })}
                placeholder="What is wrong? For example, front left headlight out"
                targetId={fn.id}
                targetLabel={fn.name || "Function"}
                library={library}
                minHeight={64}
                onSubmit={done}
                demoHint={`${fn.name || ""}:issue`}
              />
              <button type="button" className="fn-done" disabled={!note && !recorded} onClick={done}>
                <IconCheck /> Done
              </button>
            </div>
          </Drawer>
        </div>
      </Drawer>
    </div>
  );
}

function Functions({ functions, library, onBack, onChange, onAdd, onDropUnmarked, onToast, onOverview }) {
  const [openId, setOpenId] = useState(null);
  const openRef = useRef(null);
  const show = (id) => {
    openRef.current = id;
    setOpenId(id);
  };
  const close = (id) => {
    if (openRef.current !== id) return;
    show(null);
    // An added item left unmarked or unnamed goes once its drawer has closed.
    window.setTimeout(() => {
      if (!openRef.current) onDropUnmarked();
    }, 260);
  };
  // The bottom button steps aside while an issue is open, so Hold to talk and Done stand alone.
  const noting = functions.some((fn) => fn.id === openId && fn.status === "issue");
  return (
    <section className="scr" data-screen="functions">
      <StatusBar />
      <Bar small="Cold start and systems check" title="Functions check" onBack={onBack} />
      <div className="scroll">
        <SectionHint onOverview={onOverview} />
        <div className="card grp">
          {functions.map((fn) => (
            <FunctionItem
              key={fn.id}
              fn={fn}
              open={openId === fn.id}
              library={library}
              onToggle={() => (openId === fn.id ? close(fn.id) : show(fn.id))}
              onClose={() => close(fn.id)}
              onChange={(patch) => onChange(fn.id, patch)}
              onToast={onToast}
            />
          ))}
        </div>
        <button className="add-row" type="button" onClick={() => show(onAdd(""))}>
          + Add another
        </button>
        {(() => {
          const have = new Set(functions.map((fn) => (fn.name || "").toLowerCase()));
          const left = COMMON_FUNCTIONS.filter((item) => !have.has(item.toLowerCase()));
          return left.length ? (
            <>
              <div className="lbl common-lbl">Common items</div>
              <div className="chips common-chips">
                {left.map((item) => (
                  <button key={item} type="button" className="chip" onClick={() => show(onAdd(item))}>
                    + {item}
                  </button>
                ))}
              </div>
            </>
          ) : null;
        })()}
      </div>
      <div className={"foot" + (noting ? " away" : "")} inert={noting ? "" : undefined}>
        <button className="btn" type="button" onClick={onBack}>
          <IconCheck /> Back to the section
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function RecordScreen({ target, record, library, onChange, onBack, onPhoto, onUpload, onSave, onOverview }) {
  const step = target.kind === "step" ? STEP_INFO[target.id] : null;
  const other = target.kind === "other";
  const info = step || OTHER_INFO;
  const fileRef = useRef(null);
  const name = record.name || "";
  const title = step ? step.title : name || "Add an item";
  const prompt = step
    ? step.prompt
    : name
      ? "Mark it No issue or Issue, then add a note."
      : "Name the item, then mark it No issue or Issue.";
  const photos = record.photos || [];
  const status = record.status || "";
  const onFile = (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (file && (!file.type || file.type.startsWith("image/"))) onUpload(file);
  };
  const pageRef = useRef(null);
  const pick = (value) => {
    onChange({ status: value, severity: value === "issue" ? record.severity || "" : "" });
    // On a phone, bring the note and Save into view, without scrolling the chosen answer away.
    window.setTimeout(() => {
      const page = pageRef.current;
      const chosen = page?.querySelector(".answer.on");
      if (!chosen) return;
      const zoom = page.getBoundingClientRect().height / page.offsetHeight || 1;
      const above = (chosen.getBoundingClientRect().top - page.getBoundingClientRect().top) / zoom - 8;
      const below = page.scrollHeight - page.clientHeight - page.scrollTop;
      if (below > 0) page.scrollBy({ top: Math.max(0, Math.min(above, below)), behavior: "smooth" });
    }, 60);
  };
  const [viewing, setViewing] = useState(null);
  const removePhoto = async (id) => {
    onChange({ photos: photos.filter((item) => item !== id) });
    setViewing(null);
    await library.deletePhoto(id);
  };
  const photoStrip = info.photo ? (
    <div className={"ph-strip" + (info.photoFirst ? " first" : "")}>
      {info.photoFirst ? (
        <div className="lbl">
          {info.photoFirst} <em>Optional</em>
        </div>
      ) : null}
      {photos.map((id) =>
        library.photoUrls[id] ? (
          <button key={id} type="button" className="ph-thumb" aria-label="Open photo" onClick={() => setViewing(id)}>
            <img src={library.photoUrls[id]} alt="" />
          </button>
        ) : null,
      )}
      <button type="button" className="ph-add" aria-label="Take photo" onClick={onPhoto}>
        <IconCam />
        <span>
          Take<i> photo</i>
        </span>
      </button>
      <button
        type="button"
        className="ph-add"
        aria-label="Upload photo"
        onClick={() => {
          // On a desktop click-through, Upload drops in the sample scanner photo.
          const key = `${target.id}-cam${status === "issue" ? "-issue" : ""}`;
          if (hasMockShot(key) && !window.matchMedia("(pointer: coarse)").matches) onUpload(demoPhotoBlob(key));
          else fileRef.current?.click();
        }}
      >
        <IconUpload />
        <span>
          Upload<i> photo</i>
        </span>
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
    </div>
  ) : null;
  return (
    <section className="scr" data-screen="record">
      <StatusBar />
      <Bar small={target.id === "road" ? "Section 8" : other ? "Inspector overview" : "Cold start and systems check"} title={title} onBack={onBack} />
      <div className="scroll" ref={pageRef}>
        {onOverview ? <SectionHint onOverview={onOverview}>Only if it is safe and allowed</SectionHint> : null}
        {other ? (
          <input
            className="fn-name"
            value={name}
            placeholder="What is it? For example, aftermarket tint"
            onChange={(event) => onChange({ name: event.target.value })}
          />
        ) : null}
        <p className="ck-prompt">{prompt}</p>
        <div className="answers">
          {info.answers.map(([value, label, help]) => (
            <button key={value} type="button" className={`answer a-${value}` + (status === value ? " on" : "")} onClick={() => pick(value)}>
              <span className="a-dot">{status === value ? <IconCheck /> : null}</span>
              <span>
                <b>{label}</b>
                <small>{help}</small>
              </span>
            </button>
          ))}
        </div>
        {status ? (
          <div className="answer-detail">
            {info.photoFirst ? photoStrip : null}
            {status === "issue" ? (
              <>
                <div className="lbl">How bad is it?</div>
                <SeverityChips value={record.severity} onPick={(severity) => onChange({ severity })} />
              </>
            ) : null}
            <NoteField
              value={record.note || ""}
              onChange={(note) => onChange({ note })}
              placeholder={info.notes[status]}
              targetId={target.id}
              targetLabel={title}
              library={library}
              onSubmit={onSave}
              minHeight={info.photoFirst ? 64 : undefined}
              demoHint={`${record.name || ""}:${status}`}
            />
            {info.photoFirst ? null : photoStrip}
            {/* Small and in the page, after the note, so it never sits against Hold to talk. */}
            <button className="save-sm" type="button" onClick={onSave}>
              <IconCheck /> Save
            </button>
          </div>
        ) : null}
      </div>
      {viewing && library.photoUrls[viewing] ? (
        <div className="viewer photo-viewer" role="dialog" aria-label="Photo">
          <FullPhoto id={viewing} library={library} />
          <div className="pv-actions">
            <button type="button" className="pv-btn" onClick={() => setViewing(null)}>
              Close
            </button>
            <button type="button" className="pv-btn danger" onClick={() => removePhoto(viewing)}>
              <IconTrash /> Delete
            </button>
          </div>
        </div>
      ) : null}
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


/* ---------- sections 3 to 7: the photo loop ---------- */

function LoopSection({ section, photos, photoUrls, onBack, onOverview, onCamera, onEdit, onContinue }) {
  const issues = photos.filter((photo) => photo.status === "issue").length;
  return (
    <section className="scr" data-screen="loop">
      <StatusBar />
      <Bar small={`Section ${section.n}`} title={section.name} onBack={onBack} />
      <div className="scroll">
        <SectionHint onOverview={onOverview}>About {section.target} photos recommended</SectionHint>
        <div className="card grp start-card">
          <div className="gh">
            <b>What to capture</b>
          </div>
          <CaptureList items={section.capture || section.cover} />
          {photos.length ? null : <p className="start-foot">Shoot in any order, then tag each photo {guideText("[[ok]] or [[issue]]")}</p>}
        </div>
        {photos.length ? (
          <div className="card grp">
            <div className="gh">
              <b>Photos</b>
              <span>
                {photos.length}
                {issues ? ` · ${issues} ${issues === 1 ? "issue" : "issues"}` : ""}
              </span>
            </div>
            <div className="loop-grid">
              {photos.map((photo) => (
                <button key={photo.id} type="button" className={"lp" + (photo.status === "issue" ? " is" : "")} onClick={() => onEdit(photo.id)}>
                  {photoUrls[photo.id] ? <img src={photoUrls[photo.id]} alt="" /> : <span className="lp-ph" />}
                  <span className="lp-cap">
                    {photo.status === "issue" ? <i>{photo.severity ? photo.severity : "Issue"}</i> : null}
                    {photo.caption || "No caption yet"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onCamera}>
          <IconCam /> {photos.length ? "Keep shooting" : "Open camera"}
        </button>
        {photos.length ? (
          <button className="next-link" type="button" onClick={onContinue}>
            {continueLabel(section.id)} <IconChevron />
          </button>
        ) : null}
      </div>
      <HomeInd />
    </section>
  );
}

function CaptureList({ items }) {
  return (
    <>
      <ul className="start-list">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="start-more">Plus anything else worth capturing.</p>
    </>
  );
}

function PhotoThumbs({ photos, photoUrls, onOpen }) {
  if (!photos.length) return null;
  return (
    <div className="tw-thumbs">
      {photos.map((photo) => (
        <button key={photo.id} type="button" className={photo.status === "issue" ? "is" : ""} aria-label={photo.caption || "Photo"} disabled={!onOpen} onClick={() => onOpen(photo.id)}>
          {photoUrls[photo.id] ? <img src={photoUrls[photo.id]} alt="" /> : null}
        </button>
      ))}
    </div>
  );
}

/* Wheels, tires and brakes: one card per tire, in walking order. The next thing still to do glows and the
   bottom button opens it; any tile can be tapped at any time. */
function WheelsSection({ section, insp, library, onBack, onOverview, onWheel, onTread, onAdd, onNext, onTireMatch, onContinue, onEdit }) {
  const { photoUrls, ready } = library;
  const photos = insp.photos.filter((photo) => photo.section === section.id);
  const next = ready ? TIRES.find(([key]) => !tireDone(key, insp, photoUrls)) : null;
  const nextId = next ? (wheelTaken(next[0], insp, photoUrls) ? `t-${next[0]}` : `w-${next[0]}`) : "";
  const begun = TIRES.some(([key]) => wheelTaken(key, insp, photoUrls) || treadRead(key, insp));
  const pageRef = useShowNext(nextId);
  const [match, setMatch] = useState(false);
  const note = (insp.tireMatch || "").trim();
  const loose = photos.filter((photo) => !photo.tire);
  return (
    <section className="scr" data-screen="wheels">
      <StatusBar />
      <Bar small={`Section ${section.n}`} title={section.name} onBack={onBack} />
      <div className="scroll" ref={pageRef}>
        <SectionHint onOverview={onOverview}>About {section.target} photos recommended</SectionHint>
        {TIRES.map(([key, name]) => {
          const wheel = shotImage(`w-${key}`, photoUrls);
          const skipped = !wheel && insp.skipped[`w-${key}`];
          const gauge = shotImage(`t-${key}`, photoUrls);
          const reading = (insp.tread || {})[`t-${key}`];
          const extra = photos.filter((photo) => photo.tire === key);
          return (
            <div className="card grp tw" key={key} data-tire={key}>
              <div className="gh">
                <b>{name}</b>
                {tireDone(key, insp, photoUrls) ? (
                  <span className="tw-ok" role="img" aria-label="Done">
                    <IconCheck />
                  </span>
                ) : null}
              </div>
              <div className="named-grid w3">
                <button type="button" data-shot={`w-${key}`} className={"named" + (wheel ? " d has-photo" : "") + (skipped ? " sk" : "") + (nextId === `w-${key}` ? " next" : "")} onClick={() => onWheel(key)}>
                  {wheel ? <img className="thumb" src={wheel} alt="" /> : null}
                  <span className="nm-label">
                    Wheel photo
                    {skipped ? <small>Skipped</small> : null}
                  </span>
                </button>
                <button type="button" data-shot={`t-${key}`} className={"named" + (gauge ? " d has-photo" : reading ? " d" : "") + (nextId === `t-${key}` ? " next" : "")} onClick={() => onTread(key)}>
                  {gauge ? <img className="thumb" src={gauge} alt="" /> : null}
                  <span className="nm-label">
                    Tread depth
                    {reading ? <small className="rd">{reading}</small> : insp.recorded?.[`t-${key}`] ? <small className="rd">Recorded</small> : gauge ? <small>No reading</small> : null}
                  </span>
                </button>
                <button type="button" className="named tw-add" onClick={() => onAdd(key)}>
                  <IconCam />
                  <span>Add photos</span>
                </button>
              </div>
              <PhotoThumbs photos={extra} photoUrls={photoUrls} onOpen={onEdit} />
            </div>
          );
        })}
        {loose.length ? (
          <div className="card grp tw">
            <div className="gh">
              <b>Other photos</b>
            </div>
            <PhotoThumbs photos={loose} photoUrls={photoUrls} onOpen={onEdit} />
          </div>
        ) : null}
        <div className={"card grp fn-item tw-match" + (match ? " open" : "")}>
          <button type="button" className="ck" aria-expanded={match} onClick={() => setMatch(!match)}>
            <span>
              <b>Tire match</b>
              <span className="s">{note || "Optional. Any mismatch in brand, size or wear."}</span>
            </span>
            <IconChevron />
          </button>
          <Drawer open={match}>
            <div className="fn-body">
              <NoteField
                value={insp.tireMatch || ""}
                onChange={onTireMatch}
                placeholder="Any mismatch in brand, size or wear?"
                targetId="tire-match"
                targetLabel="Tire match"
                library={library}
                minHeight={64}
                onSubmit={() => setMatch(false)}
              />
              <button type="button" className="fn-done" onClick={() => setMatch(false)}>
                <IconCheck /> Done
              </button>
            </div>
          </Drawer>
        </div>
      </div>
      {/* As in the functions check, the bottom button steps aside while the note is open. */}
      <div className={"foot" + (match ? " away" : "")} inert={match ? "" : undefined}>
        {next ? (
          <button className="btn" type="button" onClick={() => onNext(next[0])}>
            <IconCam /> {begun ? "Next" : "Start"}: {next[1].toLowerCase()}{nextId.startsWith("t-") ? " tread" : ""}
          </button>
        ) : (
          <button className="btn" type="button" onClick={onContinue}>
            {continueLabel(section.id)} <IconChevron />
          </button>
        )}
      </div>
      <HomeInd />
    </section>
  );
}

/* After a tire's reading: any other photos there, or on to the next tire. */
function TireExtras({ tire, list, photos, photoUrls, next, onAdd, onNext, onClose }) {
  return (
    <>
      <div className="sheet-bg" aria-hidden="true" onClick={onClose} />
      <div className="sheet tire-extras" role="dialog" aria-label={`${tireName(tire)}, more photos`}>
        <div className="grab" />
        <small className="te-tire">{tireName(tire)}</small>
        <h3>Anything else worth capturing?</h3>
        <ul className="start-list">
          {list.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <PhotoThumbs photos={photos} photoUrls={photoUrls} />
        <button type="button" className="te-add" onClick={onAdd}>
          <IconCam /> {photos.length ? "Add another photo" : "Add photos"}
        </button>
        <button className="btn" type="button" onClick={onNext}>
          {next ? (
            <>
              Next: {tireName(next).toLowerCase()} <IconChevron />
            </>
          ) : (
            <>
              <IconCheck /> Done
            </>
          )}
        </button>
      </div>
    </>
  );
}

/* After each gauge photo: the reading. */
function ReadingSheet({ shot, src, value, library, recorded, onChange, onClose, onRetake, onSave }) {
  const ready = !!(value || "").trim() || recorded;
  return (
    <>
      <div className="sheet-bg" aria-hidden="true" onClick={onClose} />
      <div className="sheet cap-sheet" role="dialog" aria-label={`${shot.label} tread depth`}>
        <div className="grab" />
        <div className="cap-head">
          {src ? <img src={src} alt="" /> : null}
          <div>
            <h3>{shot.label} tread depth</h3>
            <p>Type the reading, or hold the mic and say it.{src ? "" : " A photo of the gauge is best practice."}</p>
          </div>
        </div>
        <NoteField
          value={value}
          onChange={onChange}
          placeholder="Reading, such as 6/32."
          targetId={shot.id}
          targetLabel={`${shot.label} tread depth`}
          library={library}
          onSubmit={() => (ready ? onSave() : null)}
        />
        <div className="cap-actions">
          <button className="side-btn light" type="button" onClick={onRetake}>
            {src ? "Retake" : "Take photo"}
          </button>
          <button className="btn" type="button" disabled={!ready} onClick={onSave}>
            <IconCheck /> Save
          </button>
        </div>
      </div>
    </>
  );
}

function guessSeverity(text) {
  const t = (text || "").toLowerCase();
  if (/\bmajor\b|\bsevere\b|\bheavy\b/.test(t)) return "major";
  if (/\bmoderate\b|\bmedium\b/.test(t)) return "moderate";
  if (/\bminor\b|\bsmall\b|\blight\b/.test(t)) return "minor";
  return "";
}

function SeverityChips({ value, onPick }) {
  return (
    <div className="chips sev-chips">
      {SEVERITY.map(([id, label]) => (
        <button key={id} type="button" className={`chip s-${id}` + (value === id ? " on" : "")} onClick={() => onPick(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function CaptionFields({ photo, library, onChange, onSubmit }) {
  const issue = photo.status === "issue";
  return (
    <>
      <NoteField
        value={photo.caption || ""}
        onChange={(caption) => {
          const patch = { caption };
          if (issue && !photo.severity) {
            const guess = guessSeverity(caption);
            if (guess) patch.severity = guess;
          }
          onChange(patch);
        }}
        placeholder={
          photo.section === "tires"
            ? issue
              ? "Part, problem and how bad. For example, wheel, curb rash, moderate."
              : "What is this? For example, brake rotor."
            : issue
              ? "Part, problem and how bad. For example, driver door, dent, moderate."
              : "What is this? For example, windshield."
        }
        targetId={photo.id}
        targetLabel={issue ? "Issue" : "Caption"}
        library={library}
        onSubmit={onSubmit}
        demoHint={`${photo.section}:${photo.status}:${photo.mock || 0}`}
      />
      {issue ? (
        <>
          <div className="lbl">How bad is it?</div>
          <SeverityChips value={photo.severity} onPick={(severity) => onChange({ severity })} />
        </>
      ) : null}
    </>
  );
}

/* Guide text can show the photo loop buttons as small chips: [[ok]] and [[issue]]. */
function guideText(text) {
  return text.split(/(\[\[ok\]\]|\[\[issue\]\])/).map((part, index) =>
    part === "[[ok]]" ? (
      <span key={index} className="mini-pick ok">
        <IconCheck /> No issue
      </span>
    ) : part === "[[issue]]" ? (
      <span key={index} className="mini-pick issue">
        <IconLook /> Issue
      </span>
    ) : (
      part
    )
  );
}

function CaptionSheet({ photo, src, library, recorded, onChange, onSave, onDiscard }) {
  const issue = photo.status === "issue";
  const ready = ((photo.caption || "").trim() || recorded) && (!issue || photo.severity);
  return (
    <>
      <div className="sheet-bg" aria-hidden="true" />
      <div className="sheet cap-sheet" role="dialog" aria-label={issue ? "Describe the issue" : "Caption the photo"}>
        <div className="grab" />
        <div className="cap-head">
          {src ? <img src={src} alt="" /> : null}
          <div>
            <h3>{issue ? "Describe the issue" : "Provide a caption"}</h3>
            <p>{issue ? "Hold the mic and say the part, the problem and how bad." : "Hold the mic and give a brief caption or description. A word or two is enough."}</p>
          </div>
        </div>
        <div className="mark-toggle" role="group" aria-label="Mark the photo">
          <button type="button" className={"mt ok" + (!issue ? " on" : "")} onClick={() => onChange({ status: "ok", severity: "" })}>
            <IconCheck /> No issue
          </button>
          <button type="button" className={"mt issue" + (issue ? " on" : "")} onClick={() => onChange({ status: "issue" })}>
            <IconLook /> Issue
          </button>
        </div>
        <CaptionFields photo={photo} library={library} onChange={onChange} onSubmit={() => (ready ? onSave() : null)} />
        <div className="cap-actions">
          <button className="side-btn light" type="button" onClick={onDiscard}>
            Discard
          </button>
          <button className="btn" type="button" disabled={!ready} onClick={onSave}>
            <IconCheck /> Save, next photo
          </button>
        </div>
      </div>
    </>
  );
}

function PhotoEdit({ photo, src, library, onChange, onBack, onDelete }) {
  return (
    <section className="scr" data-screen="photo-edit">
      <StatusBar />
      <Bar small={photo.tire ? tireName(photo.tire) : "Photo"} title={photo.caption || "No caption yet"} onBack={onBack} />
      <div className="scroll">
        {src ? <FullPhoto id={photo.id} library={library} className="edit-img" /> : null}
        <div className="seg2">
          <button type="button" className={photo.status !== "issue" ? "on" : ""} onClick={() => onChange({ status: "ok", severity: "" })}>
            <IconCheck /> No issue
          </button>
          <button type="button" className={photo.status === "issue" ? "on" : ""} onClick={() => onChange({ status: "issue" })}>
            <IconLook /> Issue
          </button>
        </div>
        <CaptionFields photo={photo} library={library} onChange={onChange} onSubmit={onBack} />
        <button className="clear-cap" type="button" onClick={onDelete}>
          Delete photo
        </button>
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onBack}>
          <IconCheck /> Done
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

/* ---------- 9, 10 and after ---------- */

function Narrative({ value, recorded, others = [], conditions, onCondition, library, onChange, onOverview, onBack, onContinue, onAdd, onOpen }) {
  return (
    <section className="scr" data-screen="narrative">
      <StatusBar />
      <Bar small="Section 9" title="Inspector overview" onBack={onBack} />
      <div className="scroll">
        <SectionHint onOverview={onOverview} />
        <NoteField
          value={value}
          onChange={onChange}
          placeholder="Provide your inspection overview and any additional thoughts."
          targetId="narrative"
          targetLabel="Inspector overview"
          library={library}
        />
        <div className="lbl other-lbl">Other items</div>
        {others.length ? (
          <div className="card grp">
            {others.map((item) => (
              <button key={item.id} className={"ck" + (item.status ? " done" : "")} type="button" onClick={() => onOpen(item.id)}>
                <StatusDot record={item} />
                <span>
                  <b>{item.name || "Unnamed"}</b>
                  {item.status ? <span className="s">{[statusLabel(item), item.note].filter(Boolean).join(" · ")}</span> : null}
                </span>
                <IconChevron />
              </button>
            ))}
          </div>
        ) : null}
        <button className="add-row" type="button" onClick={onAdd}>
          + Add another item
        </button>
        <hr className="ov-divider" />
        <div className={"card grp cond-card" + (conditions.skipped ? " skipped" : "")}>
          <div className="gh">
            <b>Environmental conditions</b>
            <button type="button" className="cond-skip" onClick={() => onCondition("skipped", !conditions.skipped)}>
              {conditions.skipped ? "Undo" : "Skip"}
            </button>
          </div>
          {conditions.skipped ? (
            <p className="cond-note">Skipped.</p>
          ) : (
            <>
              <div className="lbl">Weather</div>
              <Chips options={WEATHER} value={conditions.weather} onPick={(choice) => onCondition("weather", choice)} />
              <div className="lbl">Lighting</div>
              <Chips options={LIGHTING} value={conditions.lighting} onPick={(choice) => onCondition("lighting", choice)} />
            </>
          )}
        </div>
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onContinue} disabled={!value.trim() && !recorded}>
          Continue <IconChevron />
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function allIssues(insp) {
  const lines = [];
  ["cold", "obd", "road"].forEach((id) => {
    const r = insp.steps[id];
    if (r?.status === "issue") lines.push({ key: id, where: STEP_INFO[id].title, text: r.note, severity: r.severity });
  });
  insp.functions.forEach((fn) => {
    if (fn.status === "issue") lines.push({ key: fn.id, where: fn.name, text: fn.note });
  });
  (insp.others || []).forEach((item) => {
    if (item.status === "issue") lines.push({ key: item.id, where: item.name, text: item.note, severity: item.severity });
  });
  insp.photos.forEach((photo) => {
    if (photo.status === "issue") {
      const sec = SECTIONS.find((item) => item.id === photo.section);
      lines.push({ key: photo.id, where: photo.tire ? tireName(photo.tire) : sec ? sec.name : "", text: photo.caption, severity: photo.severity });
    }
  });
  return lines;
}

/* Review: one card per section. Green when everything asked for is there and photos reach three
   quarters of the recommended count; yellow from half to three quarters, or when something was
   skipped with a reason; red when something required is missing or photos are under half.
   Proportional, so a small target such as 8 still has a yellow band. A red section needs a
   reason before submitting. */
function sectionReview(section, insp, photoUrls, gaps) {
  const id = section.id;
  const needs = gaps.filter((gap) => gap.section === id && gap.kind === "need" && !gap.key.startsWith("empty-"));
  const skips = gaps.filter((gap) => gap.section === id && gap.kind === "skip");
  // What is missing, in a line or two. The summary already says when photos are short.
  let lines = needs.map((gap) => gap.label);
  if (id === "tires") {
    const wheels = needs.filter((gap) => gap.key.startsWith("miss-w")).length;
    const reads = needs.filter((gap) => gap.key.startsWith("read-")).length;
    lines = [wheels ? `${wheels} wheel ${wheels === 1 ? "shot" : "shots"} missing` : "", reads ? `${reads} tread ${reads === 1 ? "reading" : "readings"} missing` : ""].filter(Boolean);
  }
  if (id === "road" || id === "narrative") lines = [];
  let summary = "";
  let short = false;
  let tooFew = false;
  if (id === "standard") {
    const n = SECTION1_SHOTS.filter((item) => photoUrls[item.id]).length;
    summary = `${n} of ${SECTION1_SHOTS.length} photos${insp.keyCount ? ` · ${insp.keyCount} ${insp.keyCount === "1" ? "key" : "keys"}` : ""}`;
  } else if (id === "systems") {
    const checked = insp.functions.filter((fn) => fn.status).length;
    summary = `Cold start and OBD${needs.length ? " incomplete" : " done"} · ${checked} functions checked`;
  } else if (LOOP.includes(id)) {
    let n = insp.photos.filter((photo) => photo.section === id).length;
    if (id === "tires") n += [...WHEEL_SHOTS, ...TREAD_SHOTS].filter((item) => photoUrls[item.id]).length;
    summary = `${n} ${n === 1 ? "photo" : "photos"} · ${section.target} recommended`;
    tooFew = n < Math.ceil(section.target / 2);
    short = n < Math.ceil(section.target * 0.75);
    if (tooFew) lines.push("Add more or give a reason.");
  } else if (id === "road") {
    summary = insp.steps.road?.status ? statusLabel(insp.steps.road) : "No answer";
    short = insp.steps.road?.status === "couldnt";
  } else if (id === "narrative") {
    const others = (insp.others || []).length;
    summary = `${noted(insp, "narrative", insp.narrative) ? "Overview written" : "No overview"}${others ? ` · ${others} other ${others === 1 ? "item" : "items"}` : ""}`;
  }
  const level = needs.length || tooFew ? "red" : skips.length || short ? "yellow" : "green";
  return { level, summary, lines, skips };
}

function Review({ insp, photoUrls, update, library, onBack, onGo, onSubmit }) {
  const gaps = findGaps(insp, photoUrls);
  const issues = allIssues(insp);
  const photoCount = Object.keys(photoUrls).length;
  const submitted = !!insp.submittedAt;
  const rows = SECTIONS.filter((section) => section.id !== "review").map((section) => ({ section, ...sectionReview(section, insp, photoUrls, gaps) }));
  const reasonKey = (id) => `sec-${id}`;
  const recordedReason = (key) => !!insp.recorded?.[`reason-${key}`];
  const reasonOf = (id) => (insp.gapReasons[reasonKey(id)] || "").trim() || (recordedReason(reasonKey(id)) ? "Recording" : "");
  const open = rows.filter((row) => row.level === "red" && !reasonOf(row.section.id));
  const [reasonFor, setReasonFor] = useState(null);
  const [draft, setDraft] = useState("");
  const saveReason = () => {
    const key = reasonFor.key;
    update((prev) => ({ ...prev, gapReasons: { ...prev.gapReasons, [key]: draft } }));
    setReasonFor(null);
  };
  return (
    <section className="scr" data-screen="review">
      <StatusBar />
      <Bar small="Section 10" title="Review and submit" onBack={onBack} />
      <div className="scroll">
        <div className="card grp rv-meta">
          <div className="gh">
            <b>This inspection</b>
          </div>
          <div className="rv-car">{JOB.name}</div>
          <div className="rv-vin">{JOB.vin}</div>
          <div className="rv-counts">
            <div>
              <b>{photoCount}</b>
              <span>Photos</span>
            </div>
            <div>
              <b>{issues.length}</b>
              <span>{issues.length === 1 ? "Issue" : "Issues"}</span>
            </div>
          </div>
        </div>

        {rows.map(({ section, level, summary, lines, skips }) => {
          const reason = reasonOf(section.id);
          return (
            <div className={`rv-sec l-${level}`} key={section.id}>
              <button type="button" className="rv-sec-main" onClick={() => onGo(section.id)}>
                <span className="rv-sec-dot">{level === "green" ? <IconCheck /> : "!"}</span>
                <span className="rv-sec-text">
                  <b>{section.name}</b>
                  <small>{summary}</small>
                  {level === "red" ? lines.map((line) => <em key={line}>{line}</em>) : null}
                  {skips.map((gap) => (
                    <em key={gap.key}>
                      {gap.label}: {gap.reason}
                    </em>
                  ))}
                  {level === "red" && reason ? <em className="why">Reason: {reason}</em> : null}
                </span>
                <IconChevron />
              </button>
              {level === "red" ? (
                <button
                  type="button"
                  className="gap-why-btn"
                  onClick={() => {
                    setDraft(insp.gapReasons[reasonKey(section.id)] || "");
                    setReasonFor({ key: reasonKey(section.id), label: section.name });
                  }}
                >
                  {reason ? "Edit reason" : "Add a reason"}
                </button>
              ) : null}
            </div>
          );
        })}
        {issues.length ? (
          <div className="card grp issue-list">
            <div className="gh">
              <b>Issues</b>
              <span>{issues.length}</span>
            </div>
            {issues.map((line) => (
              <div className="issue-row" key={line.key}>
                <b>
                  {line.where}
                  {line.severity ? ` · ${line.severity[0].toUpperCase()}${line.severity.slice(1)}` : ""}
                </b>
                <span>{line.text || "No note"}</span>
              </div>
            ))}
          </div>
        ) : null}
        <button
          className={"attest" + (insp.attested ? " on" : "")}
          type="button"
          onClick={() => update((prev) => ({ ...prev, attested: !prev.attested }))}
        >
          <span className="bx">{insp.attested ? <IconCheck /> : null}</span>
          <span>I inspected this vehicle in person, and the photos and notes are mine.</span>
        </button>
      </div>
      <div className="foot">
        <button className="btn" type="button" disabled={submitted || open.length > 0 || !insp.attested} onClick={onSubmit}>
          <IconCheck /> {submitted ? "Submitted" : open.length ? `${open.length} ${open.length === 1 ? "section needs" : "sections need"} a reason` : !insp.attested ? "Confirm to submit" : "Submit inspection"}
        </button>
      </div>
      {reasonFor ? (
        <>
          <div className="sheet-bg" aria-hidden="true" onClick={() => setReasonFor(null)} />
          <div className="sheet cap-sheet" role="dialog" aria-label="Add a reason">
            <div className="grab" />
            <div className="cap-head">
              <div>
                <h3>{reasonFor.label}</h3>
                <p>Say or type why this section is short, in a few words.</p>
              </div>
            </div>
            <NoteField
              value={draft}
              onChange={setDraft}
              placeholder="For example, seller would not allow it."
              targetId={`reason-${reasonFor.key}`}
              targetLabel={reasonFor.label}
              library={library}
              onSubmit={() => (draft.trim() || recordedReason(reasonFor.key) ? saveReason() : null)}
            />
            <div className="cap-actions">
              <button className="side-btn light" type="button" onClick={() => setReasonFor(null)}>
                Cancel
              </button>
              <button className="btn" type="button" disabled={!draft.trim() && !recordedReason(reasonFor.key)} onClick={saveReason}>
                <IconCheck /> Save reason
              </button>
            </div>
          </div>
        </>
      ) : null}
      <HomeInd />
    </section>
  );
}

function Done({ insp, onBack }) {
  const when = insp.submittedAt ? new Date(insp.submittedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  return (
    <section className="scr done-scr" data-screen="done">
      <StatusBar />
      <div className="done-body">
        <div className="done-mark">
          <IconCheck />
        </div>
        <h2>Inspection submitted</h2>
        <p>
          {JOB.name} · {JOB.id}
          {when ? ` · ${when}` : ""}. Inspectd builds the condition report from here.
        </p>
        <a className="btn" href={SAMPLE_REPORT_URL} target="_blank" rel="noreferrer">
          See a finished condition report
        </a>
        <button className="clear-cap plain" type="button" onClick={onBack}>
          Back to the inspection
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

/* After Submit on a real inspection. It says received only once Inspectd has every photo, recording and answer. */
function Sending({ sync, online, onBack }) {
  const waiting = !sync.received;
  useAwake(waiting);
  const sent = sync.total - sync.left;
  const stopped = sync.problem === "link" || sync.problem === "other";
  let title = "Inspection received";
  let text = `${[JOB.name, JOB.id].filter(Boolean).join(" · ")}. Inspectd has everything. You can close this page.`;
  if (waiting && sync.problem === "link") [title, text] = ["This link was closed", "Your photos and notes are still on this phone. Contact Inspectd."];
  else if (waiting && sync.problem === "other") [title, text] = ["Already submitted", "This inspection was submitted from another phone. Your photos and notes are still on this one. Contact Inspectd."];
  else if (waiting && (!online || sync.problem === "signal")) [title, text] = ["Waiting for signal", "Everything is saved on this phone. Open this page again when you have signal and it will finish sending."];
  else if (waiting) [title, text] = ["Sending your inspection", "Keep this page open until it finishes."];
  return (
    <section className="scr done-scr" data-screen="done">
      <StatusBar />
      <div className="done-body">
        <div className={"done-mark" + (waiting ? " wait" : "")}>{waiting ? <IconUpload /> : <IconCheck />}</div>
        <h2>{title}</h2>
        <p>{text}</p>
        {waiting && !stopped && sync.left ? (
          <div className="send-prog">
            <div className="prog" aria-hidden="true">
              <i style={{ width: `${Math.round((sent / sync.total) * 100)}%` }} />
            </div>
            <span>
              {sent} of {sync.total} photos and recordings sent
            </span>
          </div>
        ) : null}
        {waiting && !stopped ? (
          <button className="clear-cap plain" type="button" onClick={onBack}>
            Back to the inspection
          </button>
        ) : null}
        {!waiting && JOB.open ? (
          <a className="new-again" href="/new">
            Start another inspection
          </a>
        ) : null}
      </div>
      <HomeInd />
    </section>
  );
}
