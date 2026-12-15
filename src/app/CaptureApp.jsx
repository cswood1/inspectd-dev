import { useEffect, useRef, useState } from "react";
import "./capture.css";
import {
  CLOSED_SHOTS,
  ID_SHOTS,
  JOB,
  SECTION1_TOTAL,
  WHEEL_SHOTS,
  groupOf,
  silhouette,
} from "./model.js";
import { ShotCamera } from "./ShotCamera.jsx";
import { BatteryIcon, IconBack, IconCam, IconCheck, SignalIcon } from "./icons.jsx";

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

function pathBounds(d) {
  const nums = String(d).match(/-?\d+(?:\.\d+)?/g) || [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < nums.length - 1; i += 2) {
    const x = Number(nums[i]);
    const y = Number(nums[i + 1]);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

/* Fit the generic outline into the middle of the frame. No photo to match. */
function outlineTransform(d) {
  const box = pathBounds(d);
  const scale = (390 * 0.88) / box.w;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return `translate(195 300) scale(${scale.toFixed(3)}) translate(${(-cx).toFixed(1)} ${(-cy).toFixed(1)})`;
}

function Overlay({ shot }) {
  if (shot.kind === "car") {
    const d = silhouette(shot.angle);
    return (
      <svg className="ov" viewBox="0 0 390 520" preserveAspectRatio="xMidYMid meet">
        <g transform={outlineTransform(d)}>
          <path className="halo" d={d} />
          <path className="ln" d={d} />
        </g>
      </svg>
    );
  }
  if (shot.kind === "wheel") {
    return (
      <svg className="ov" viewBox="0 0 390 520" preserveAspectRatio="xMidYMid meet">
        <circle className="halo" cx="195" cy="262" r="112" />
        <circle className="ln" cx="195" cy="262" r="112" />
        <circle className="halo" cx="195" cy="262" r="66" />
        <circle className="ln" cx="195" cy="262" r="66" strokeDasharray="3 7" />
      </svg>
    );
  }
  const { x, y, w, h, label } = shot.frame;
  return (
    <svg className="ov" viewBox="0 0 390 520" preserveAspectRatio="xMidYMid meet">
      <rect className="halo" x={x} y={y} width={w} height={h} rx="12" />
      <rect className="ln" x={x} y={y} width={w} height={h} rx="12" strokeDasharray="9 6" />
      <text className="lab" x={x + w / 2} y={y - 10} textAnchor="middle">
        {label}
      </text>
    </svg>
  );
}

function SlotFace({ label, done }) {
  if (!done) return label;
  return <span className="slot-ph">{label}</span>;
}

export default function CaptureApp() {
  const { narrow, scale } = usePhoneFrame();
  const [screen, setScreen] = useState("details");
  const [active, setActive] = useState(null);
  const [done, setDone] = useState(() => new Set());
  const doneRef = useRef(done);
  doneRef.current = done;

  const captured = done.size;
  const sectionPct = Math.min(100, (captured / SECTION1_TOTAL) * 100);
  const complete = captured >= SECTION1_TOTAL;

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
    if (upcoming) {
      setActive(upcoming);
      return;
    }
    setActive(null);
    setScreen("section");
  };

  return (
    <div className={"cap-stage" + (narrow ? " is-narrow" : "")}>
      <div className="cap-fit" style={narrow ? undefined : { width: 390 * scale, height: 844 * scale }}>
        <div className="cap-phone" style={narrow ? undefined : { transform: `scale(${scale})` }}>
          {screen === "details" && <Details started={captured > 0} onStart={() => setScreen("section")} />}
          {screen === "section" && (
            <SectionOne
              shots={CLOSED_SHOTS}
              done={done}
              sectionPct={sectionPct}
              complete={complete}
              onBack={() => setScreen("details")}
              onOpen={openCamera}
              onReview={() => setScreen("review")}
            />
          )}
          {screen === "camera" && active && (
            <Camera
              shot={active}
              onBack={() => setScreen("section")}
              onAccept={() => capture(active)}
            />
          )}
          {screen === "review" && (
            <Review
              done={done}
              complete={complete}
              onBack={() => setScreen("section")}
              onSubmit={() => setScreen("done")}
            />
          )}
          {screen === "done" && <Done onBack={() => setScreen("review")} />}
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
              From the requester
            </div>
            <ul>
              <li>Pre-purchase inspection for a private buyer.</li>
              <li>Mileage on the order is {JOB.miles}.</li>
            </ul>
          </div>
          <div className="fg">
            <div className="gl w">
              <i />
              This vehicle
            </div>
            <ul>
              <li>Silver 2020 Lexus RX 350.</li>
              <li>All-wheel drive. Note how it tracks in a straight line.</li>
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

function SectionOne({ shots, done, sectionPct, complete, onBack, onOpen, onReview }) {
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
          <div className="gh"><b>Vehicle ID</b></div>
          <div className="named-grid w3">
            {ID_SHOTS.map((shot) => (
              <button
                key={shot.id}
                type="button"
                data-shot={shot.id}
                className={"named" + (done.has(shot.id) ? " d" : "")}
                onClick={() => onOpen(shot)}
              >
                {done.has(shot.id) ? <span className="slot-ph">{shot.label}</span> : null}
                <span className="nm-label">{shot.label}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="card grp">
          <div className="gh"><b>360 · doors closed</b></div>
          <div className="ang-grid">
            {shots.map((shot) => (
              <button
                key={shot.id}
                type="button"
                data-shot={shot.id}
                className={"ang" + (done.has(shot.id) ? " d" : "")}
                aria-label={shot.label}
                onClick={() => onOpen(shot)}
              >
                <SlotFace label={shot.label} done={done.has(shot.id)} />
              </button>
            ))}
          </div>
        </div>
        <div className="card grp">
          <div className="gh"><b>Wheels and tires</b></div>
          <div className="named-grid w4">
            {WHEEL_SHOTS.map((shot) => (
              <button
                key={shot.id}
                type="button"
                data-shot={shot.id}
                className={"named" + (done.has(shot.id) ? " d" : "")}
                onClick={() => onOpen(shot)}
              >
                {done.has(shot.id) ? <span className="slot-ph">{shot.label}</span> : null}
                <span className="nm-label">{shot.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onReview} disabled={!complete}>
          <IconCheck />
          {complete ? "Review" : `${SECTION1_TOTAL - done.size} shots left`}
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function Camera({ shot, onBack, onAccept }) {
  const group = groupOf(shot);
  const index = group.findIndex((item) => item.id === shot.id);
  return (
    <section className="scr dark cam" data-screen="camera" data-shot={shot.id}>
      <StatusBar dark />
      <div className="hd">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>{shot.kind === "car" ? "360 · doors closed" : "Vehicle ID and 360 capture"}</small>
          <b>{shot.label}</b>
        </div>
        <span className="cnt">
          {index + 1} of {group.length}
        </span>
      </div>
      <ShotCamera
        shotKey={shot.id}
        hint={shot.hint}
        caption={shot.label}
        plain
        overlay={<Overlay shot={shot} />}
        onAccept={onAccept}
      />
      <HomeInd />
    </section>
  );
}

function Review({ done, complete, onBack, onSubmit }) {
  const groups = [
    ["Vehicle ID", ID_SHOTS],
    ["360 · doors closed", CLOSED_SHOTS],
    ["Wheels and tires", WHEEL_SHOTS],
  ];
  return (
    <section className="scr" data-screen="review">
      <StatusBar />
      <div className="bar">
        <button className="back" type="button" aria-label="Back" onClick={onBack}>
          <IconBack />
        </button>
        <div className="t">
          <small>{JOB.name} · sample</small>
          <b>Review and submit</b>
        </div>
      </div>
      <div className="scroll">
        {groups.map(([title, shots]) => (
          <div className="card grp" key={title}>
            <div className="gh"><b>{title}</b></div>
            {shots.map((shot) => (
              <div className="issue-row" key={shot.id}>
                <b>{shot.label}</b>
                <span>{done.has(shot.id) ? "Captured" : "Not captured"}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="foot">
        <button className="btn" type="button" onClick={onSubmit} disabled={!complete}>
          <IconCheck /> Submit
        </button>
      </div>
      <HomeInd />
    </section>
  );
}

function Done({ onBack }) {
  return (
    <section className="scr done-scr" data-screen="done">
      <StatusBar />
      <div className="done-body">
        <div className="done-mark"><IconCheck /></div>
        <h2>Inspection submitted</h2>
        <p>This sample visit is complete. Vehicle ID, the doors-closed walk-around, and the four wheels are in.</p>
        <button className="btn" type="button" onClick={onBack}>Back to review</button>
      </div>
      <HomeInd />
    </section>
  );
}
