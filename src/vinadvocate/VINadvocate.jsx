import { useEffect, useRef } from "react";
import "@fontsource-variable/inter-tight";
import { navigate, useRoute } from "../router.jsx";
import { Workspace } from "./Workspace.jsx";
import { Lockup } from "./parts.jsx";
import { Halftone } from "./Halftone.jsx";
import { SEARCH } from "./model.js";
import "./vinadvocate.css";

/*
 * VINadvocate: the standalone shopping product, free to use, with inspections as the only thing for sale. Three screens,
 * each with its own address so any of them can be opened or shared directly:
 *
 *   /vinadvocate            start: bring in a car
 *   /vinadvocate/car        the free first read: the car next to four others like it
 *   /vinadvocate/inspected  the same car after its inspection
 */
const PATHS = { start: "/vinadvocate", car: "/vinadvocate/car", inspected: "/vinadvocate/inspected" };

const heroCar = (w, h) => (w < 820 ? [-w * 0.12, h - w * 0.62, w * 1.3] : [w * 0.4, h - w * 0.335, w * 0.74]);

function Start({ onGo }) {
  return (
    <div className="va-start">
      <Halftone pitch={7} box={heroCar} flip still="start" />
      <header>
        <Lockup height={28} onClick={() => onGo("start")} />
        <button type="button" className="va-plain" onClick={() => onGo("car")}>Sign in</button>
      </header>
      <main>
        <h1>Is this car<br />a good deal?</h1>
        <form className="va-bring" onSubmit={(e) => { e.preventDefault(); onGo("car"); }}>
          <label htmlFor="va-car" className="va-hidden">Listing link, VIN or description</label>
          <input id="va-car" type="text" autoComplete="off" placeholder="Paste a link or VIN, or describe a car" />
          <div>
            <label htmlFor="va-near">Near</label>
            <input id="va-near" type="text" autoComplete="off" defaultValue={SEARCH.near} />
            <button type="submit" className="va-black">Compare it</button>
          </div>
        </form>
        <div className="va-pitch">
          <p>See it next to four others like it, near you and across the country. Free to use. Pay only when you want a car inspected.</p>
          <button type="button" className="va-link" onClick={() => onGo("inspected")}>See a car that has been inspected</button>
        </div>
      </main>
    </div>
  );
}

export default function VINadvocate() {
  const { path } = useRoute();
  const root = useRef(null);
  const here = path.replace(/\/$/, "");
  const screen = Object.keys(PATHS).find((key) => PATHS[key] === here) || "start";
  const go = (next) => { if (next !== screen) navigate(PATHS[next]); };

  // the dev shell scrolls, not the window, so a new screen has to be brought back to its top
  useEffect(() => { root.current?.scrollIntoView({ block: "start" }); }, [screen]);

  return (
    <div className="va" ref={root}>
      {screen === "start" ? <Start onGo={go} /> : <Workspace key={screen} inspected={screen === "inspected"} onGo={go} />}
    </div>
  );
}
