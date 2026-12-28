import { useEffect, useRef, useState } from "react";
import { Bar, HomeInd, NoSignal, Overlay, StatusBar, useOnline, usePhoneFrame } from "./CaptureApp.jsx";
import { ShotCamera } from "./ShotCamera.jsx";
import { IconBack, IconCam, IconChevron } from "./icons.jsx";
import { useCaptureLibrary } from "./captureStore.js";
import { stampNow, useInspection } from "./inspectionStore.js";
import { ID_SHOTS } from "./model.js";
import { LIVE } from "./field.js";
import { call } from "./api.js";
import { deviceId } from "./sync.js";
import { begin, carName, cleanVin, decodeVin, inspectorOk, me, photoForReading, setVehicle, unfinished, vinAddsUp, wholeVin } from "./open.js";

function Phone({ children }) {
  const { narrow, scale } = usePhoneFrame();
  return (
    <div className={"cap-stage" + (narrow ? " is-narrow" : "")}>
      <div className="cap-fit" style={narrow ? undefined : { width: 390 * scale, height: 844 * scale }}>
        <div className="cap-phone" style={narrow ? undefined : { transform: `scale(${scale})` }}>
          {children}
        </div>
      </div>
    </div>
  );
}

function Head() {
  return (
    <div className="head">
      <span className="logo">
        Inspectd<i />
      </span>
      {LIVE ? null : <span className="sample">Test</span>}
    </div>
  );
}

function Field({ label, ...input }) {
  return (
    <label className="fld">
      <span>{label}</span>
      <input autoComplete="off" autoCorrect="off" spellCheck={false} {...input} />
    </label>
  );
}

/* /new: who is doing it. Remembered on this phone, so next time it is one tap. */
export function NewInspection() {
  const [who, setWho] = useState(me);
  const [stuck, setStuck] = useState(false);
  const [waiting] = useState(unfinished);
  const set = (name) => (event) => setWho((prev) => ({ ...prev, [name]: event.target.value }));
  const go = (event) => {
    event.preventDefault();
    if (!inspectorOk(who)) return;
    const address = begin({ name: who.name.trim(), phone: who.phone.trim(), email: who.email.trim() });
    if (address) window.location.assign(address);
    else setStuck(true);
  };
  return (
    <Phone>
      <form className="scr" data-screen="new" onSubmit={go}>
        <StatusBar />
        <Head />
        <h2>New inspection</h2>
        <div className="scroll new-scroll">
          {stuck ? <p className="room">This browser will not save your work. Turn off private browsing and try again.</p> : null}
          {waiting.length ? (
            <div className="card grp new-card">
              <div className="gh">
                <b>On this phone</b>
              </div>
              {waiting.map((item) => (
                <a key={item.token} className="new-row" href={`/i/${item.token}`}>
                  <span>
                    <b>{item.name}</b>
                    <small>{item.submitted ? "Still sending" : "Not finished"}</small>
                  </span>
                  <IconChevron />
                </a>
              ))}
            </div>
          ) : null}
          <div className="card grp new-card">
            <div className="gh">
              <b>Your details</b>
            </div>
            <Field label="Name" name="name" autoComplete="name" value={who.name} onChange={set("name")} maxLength={80} />
            <Field label="Mobile number" name="tel" type="tel" inputMode="tel" autoComplete="tel" value={who.phone} onChange={set("phone")} maxLength={30} />
            <Field label="Email (optional)" name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="email" value={who.email} onChange={set("email")} maxLength={120} />
          </div>
        </div>
        <div className="foot">
          <button className="btn" type="submit" disabled={!inspectorOk(who)}>
            Continue
          </button>
        </div>
        <HomeInd />
      </form>
    </Phone>
  );
}

const BODIES = [
  ["suv", "SUV or van"],
  ["sedan", "Car"],
  ["truck", "Truck"],
];
const VIN_SHOT = ID_SHOTS[0];
const BLANK = { year: "", make: "", model: "", trim: "", body: "" };

/* The vehicle: a photo of the VIN, the VIN typed, or the car typed in. The photo is kept as Vehicle ID's VIN
   plate, so it is taken once. kept: the details so far, when they are being changed. */
export function Vehicle({ kept, onDone, onBack }) {
  const online = useOnline();
  const library = useCaptureLibrary();
  const [, update] = useInspection();
  const [vin, setVin] = useState(kept?.vin || "");
  const [car, setCar] = useState(kept ? { ...BLANK, ...kept } : BLANK);
  const [byHand, setByHand] = useState(false); // the car's own fields are showing
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const latest = useRef(kept?.vin || ""); // only the newest VIN's answer is used
  const known = !!(car.make && car.model);

  const look = async (value) => {
    latest.current = value;
    setBusy("Looking up the vehicle");
    setNote("");
    let found = null;
    let reached = true;
    try {
      found = await decodeVin(value);
    } catch {
      reached = false;
    }
    if (latest.current !== value) return;
    setBusy("");
    if (found) {
      setCar(found);
      setByHand(false);
    } else {
      setCar((prev) => (prev.typed ? prev : BLANK));
      setByHand(true);
    }
    if (!vinAddsUp(value)) setNote("One character may be wrong. Check it against the plate.");
    else if (!found) setNote(reached ? "No match for this VIN. Enter the vehicle below." : "No signal to look it up. Enter the vehicle below.");
  };
  const typeVin = (text) => {
    const value = cleanVin(text).slice(0, 17);
    setVin(value);
    if (value === latest.current) return;
    latest.current = "";
    setBusy("");
    setNote("");
    if (wholeVin(value)) look(value);
  };
  const takeVin = async (blob) => {
    if (!(await library.putPhoto(VIN_SHOT.id, blob))) return false;
    update((prev) => ({ ...prev, stamps: { ...prev.stamps, [VIN_SHOT.id]: stampNow() } }));
    setCamera(false);
    latest.current = "";
    setBusy("Reading the VIN");
    setNote("");
    let read = "";
    let reached = true;
    try {
      const image = await photoForReading(blob);
      if (image) read = (await call("vin", { device: deviceId(), image }, 25000)).vin;
    } catch (error) {
      reached = !!error?.status;
    }
    setBusy("");
    if (read) {
      setVin(read);
      look(read);
    } else setNote(reached ? "Couldn't read the VIN. Try another photo, or type it." : "Photo saved. There's no signal to read it, so type the VIN or enter the vehicle.");
    return true;
  };
  const set = (name) => (event) => setCar((prev) => ({ ...prev, trim: "", typed: true, [name]: event.target.value }));

  const ready = known && !!car.body && !busy;
  const start = (event) => {
    event.preventDefault();
    if (!ready) return;
    const details = { open: true, year: car.year.trim(), make: car.make.trim(), model: car.model.trim(), trim: car.trim, body: car.body, vin: vin.length === 17 ? vin : "" };
    const whole = { ...details, name: carName(details) };
    setVehicle(whole);
    onDone(whole);
  };

  if (camera)
    return (
      <Phone>
        <section className="scr dark cam" data-screen="camera" data-shot={VIN_SHOT.id}>
          <StatusBar dark />
          <div className="hd">
            <button className="back" type="button" aria-label="Back" onClick={() => setCamera(false)}>
              <IconBack />
            </button>
            <div className="t">
              <small>New inspection</small>
              <b>VIN</b>
            </div>
          </div>
          <ShotCamera shotKey={VIN_SHOT.id} hint="Windshield plate or door sticker. Fill the box with the VIN." overlay={<Overlay shot={{ ...VIN_SHOT, frame: { ...VIN_SHOT.frame, label: "VIN" } }} />} onAccept={takeVin} left={<span className="side-spacer" aria-hidden="true" />} right={<span className="side-spacer" aria-hidden="true" />} />
          <HomeInd />
        </section>
      </Phone>
    );

  return (
    <Phone>
      <form className="scr" data-screen="vehicle" onSubmit={start}>
        <StatusBar />
        <Bar small={kept ? kept.name : "New inspection"} title="Inspection details" onBack={onBack} />
        <div className="scroll new-scroll">
          <NoSignal online={online} />
          <div className="card grp new-card">
            <button className="te-add vin-photo" type="button" onClick={() => setCamera(true)} disabled={!library.ready || !!busy}>
              <IconCam /> Take a photo of the VIN
            </button>
            <Field label="Or type the VIN" name="vin" className="mono" value={vin} onChange={(event) => typeVin(event.target.value)} maxLength={24} autoCapitalize="characters" />
            <p className={"vin-line" + (note ? " say" : "")} role="status">
              {busy ? `${busy}…` : note || (vin && vin.length < 17 ? `${vin.length} of 17 characters` : "")}
            </p>
          </div>

          {known && !byHand ? (
            <div className="card grp new-card new-car">
              <div className="gh">
                <h3>{carName(car)}</h3>
                <button type="button" className="cond-skip" onClick={() => setByHand(true)}>
                  Edit
                </button>
              </div>
              {car.trim ? <p>{car.trim}</p> : null}
            </div>
          ) : byHand ? (
            <div className="card grp new-card">
              <div className="gh">
                <b>Vehicle</b>
              </div>
              <Field label="Year" name="year" inputMode="numeric" value={car.year} onChange={set("year")} maxLength={4} />
              <Field label="Make" name="make" autoCapitalize="words" value={car.make} onChange={set("make")} maxLength={40} />
              <Field label="Model" name="model" autoCapitalize="words" value={car.model} onChange={set("model")} maxLength={60} />
            </div>
          ) : (
            <button className="clear-cap plain" type="button" onClick={() => setByHand(true)}>
              Enter the vehicle myself
            </button>
          )}

          {known || byHand ? (
            <div className="card grp new-card">
              <div className="gh">
                <b>Body style</b>
              </div>
              <div className="chips">
                {BODIES.map(([id, label]) => (
                  <button key={id} type="button" className={"chip" + (car.body === id ? " on" : "")} aria-pressed={car.body === id} onClick={() => setCar((prev) => ({ ...prev, body: id }))}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <div className="foot">
          <button className="btn" type="submit" disabled={!ready}>
            {kept ? "Save" : "Start inspection"}
          </button>
        </div>
        <HomeInd />
      </form>
    </Phone>
  );
}
