import { useId, useRef } from "react";
import { Halftone } from "./Halftone.jsx";
import { ConditionMark, DotFade, Lockup, PlusIcon, PriceDots, SendIcon } from "./parts.jsx";
import {
  CARS, FINDINGS, INSPECTION_PRICE, KNOWN, NEXT_INSPECTION_PRICE, NOT_IN_LISTING, SEARCH, money, place, rankCars, repairTotal,
} from "./model.js";

// The car sits at the right of the answer, or along its foot when the column is narrow. The callouts below are placed
// on its wheels, measured from the same right edge.
const answerCar = (w, h) => (w < 820 ? [-w * 0.06, h - w * 0.5, w * 1.12] : [w - 660, 66, 690]);
const CALLOUTS = [
  { id: "tires", right: 138, top: 300, drop: 34 },
  { id: "brakes", right: 427, top: 266, drop: 50 },
];

function Rail({ cars, onGo, onShow }) {
  const byId = Object.fromEntries(cars.map((c) => [c.id, c]));
  const note = (c) => (c.repairs ? " with repairs" : c.transport ? " with transport" : c.delivered ? " delivered" : "");
  return (
    <nav className="va-rail" aria-label="Your cars">
      <Lockup height={22} onClick={() => onGo("start")} />
      <button type="button" className="va-black va-new" onClick={() => onGo("start")}>Compare another car<PlusIcon /></button>
      <div>
        <p>{SEARCH.model}</p>
        {CARS.map(({ id }) => {
          const car = byId[id];
          return (
            <button key={id} type="button" className="va-car" aria-current={car.yours ? "true" : undefined} onClick={onShow}>
              <ConditionMark inspected={car.inspected} />
              <span><b>{car.short}</b><small>{money(car.cost)}{note(car)}</small></span>
            </button>
          );
        })}
      </div>
      <p className="va-sample">Sample data</p>
    </nav>
  );
}

function Answer({ inspected, title, children }) {
  return (
    <section className="va-answer">
      <Halftone pitch={inspected ? 3.6 : 10} box={answerCar} still={inspected ? "fine" : "coarse"} />
      <div>
        <h1>{title}</h1>
        <p>{children}</p>
      </div>
      <p className="va-state">{inspected ? "Inspected" : "Not inspected"}</p>
      {inspected && CALLOUTS.map(({ id, right, top, drop }) => {
        const found = FINDINGS.find((f) => f.id === id);
        return (
          <div key={id} className="va-callout" style={{ right, top }}>
            <i /><i style={{ height: drop }} /><span>{found.label}, {money(found.cost)}</span>
          </div>
        );
      })}
    </section>
  );
}

function condition(car, inspected, onGo) {
  if (car.inspected) return "Inspected";
  if (car.yours) return <button type="button" className="va-link" onClick={() => onGo("inspected")}>Inspect it, {money(INSPECTION_PRICE)}</button>;
  if (car.delivered) return "After delivery only";
  if (inspected && car.id === "nearby") return <button type="button" className="va-link">Inspect it, {money(NEXT_INSPECTION_PRICE)}</button>;
  return "Not inspected";
}

function Comparison({ cars, inspected, onGo, tableRef }) {
  const where = (c) => {
    if (c.repairs) return `${c.place}, ${money(c.ask)} plus ${money(c.repairs)} of work`;
    if (c.transport) return `${c.place}, ${money(c.transport)} transport included`;
    return c.place;
  };
  return (
    <section className="va-compare" ref={tableRef}>
      <div className="va-scroll">
        <table>
          <thead><tr><th scope="col">Car</th><th scope="col">Miles</th><th scope="col">Cost to you</th><th scope="col">Condition</th></tr></thead>
          <tbody>
            {cars.map((c) => (
              <tr key={c.id} className={c.yours ? "va-yours" : undefined}>
                <th scope="row">{c.role}<small>{where(c)}</small></th>
                <td>{c.miles.toLocaleString("en-US")}</td>
                <td>{money(c.cost)}</td>
                <td>{condition(c, inspected, onGo)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="va-note">
        {inspected
          ? "Asking prices plus transport and known repairs, before tax and fees. Repair costs are estimates for the Dallas area."
          : "Asking prices plus transport, before tax and fees."}
      </p>
    </section>
  );
}

function FirstRead({ cars, onGo, table }) {
  const yours = cars.find((c) => c.yours);
  const cheaper = cars[0];
  return (
    <>
      <p className="va-ask">{SEARCH.question}</p>
      <Answer title={<>Good price.<br />Condition unknown.</>}>
        Only the {cheaper.place} car costs less, and it has {(cheaper.miles - yours.miles).toLocaleString("en-US")} more miles.
        The price assumes good condition, and nobody independent has checked that yet.
      </Answer>
      <PriceDots price={yours.cost} />
      <Comparison cars={cars} onGo={onGo} tableRef={table} />
      <div className="va-pair">
        <section className="va-list"><h2>What we know</h2><ul>{KNOWN.map((x) => <li key={x}>{x}</li>)}</ul></section>
        <section className="va-list"><h2>What the listing does not say</h2><ul>{NOT_IN_LISTING.map((x) => <li key={x}>{x}</li>)}</ul></section>
      </div>
      <section className="va-offer">
        <DotFade />
        <div>
          <h2>Have it inspected before you buy</h2>
          <p>An inspector goes to the dealer in {yours.place}. The results come back here and update your comparison.</p>
        </div>
        <button type="button" className="va-white" onClick={() => onGo("inspected")}>Inspect this car, {money(INSPECTION_PRICE)}</button>
      </section>
    </>
  );
}

function AfterInspection({ cars, onGo, table }) {
  const yours = cars.find((c) => c.yours);
  const nearby = cars.find((c) => c.id === "nearby");
  const work = money(repairTotal());
  const before = place(rankCars(false));
  return (
    <>
      <p className="va-ask">The inspection is back. Would you still buy it?</p>
      <Answer inspected title={<>Not at {money(yours.ask)}.<br />It needs {work} of work.</>}>
        The engine, transmission and body checked out. Tires and brakes move it from {before} to {place(cars)}. If the dealer
        takes {work} off, it is {before} again.
      </Answer>
      <section className="va-found">
        <div className="va-split"><h2>What the inspector found</h2><button type="button" className="va-link">Open the full report</button></div>
        <div>
          {FINDINGS.map((f) => (
            <figure key={f.id}>
              <div><span>{f.photo}</span></div>
              <figcaption><b>{f.title}{f.cost ? `, ${money(f.cost)}` : ""}</b>{f.detail}</figcaption>
            </figure>
          ))}
        </div>
      </section>
      <PriceDots price={yours.cost} was={yours.ask} />
      <Comparison cars={cars} inspected onGo={onGo} tableRef={table} />
      <div className="va-pair va-next">
        <section>
          <h2>Ask for {work} off</h2>
          <p>VINadvocate writes the message with the photos and tread readings attached. You send it.</p>
          <button type="button" className="va-black">Write the message</button>
        </section>
        <section>
          <h2>Check the {nearby.place} car</h2>
          <p>It is now the lowest-cost car near you. A second inspection in the same search costs less.</p>
          <button type="button" className="va-white">Inspect it, {money(NEXT_INSPECTION_PRICE)}</button>
        </section>
      </div>
    </>
  );
}

function Composer({ suggestions }) {
  const id = useId();
  return (
    <>
      <div className="va-suggest">{suggestions.map((s) => <button key={s} type="button">{s}</button>)}</div>
      <form className="va-composer" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor={id} className="va-hidden">Ask about these cars</label>
        <input id={id} type="text" autoComplete="off" placeholder="Ask about these cars, or paste another listing" />
        <button type="submit" className="va-black" aria-label="Send"><SendIcon /></button>
      </form>
    </>
  );
}

const SUGGESTIONS = {
  read: ["Only show cars near me", "What should I ask the dealer?", "Compare a RAV4 instead"],
  inspected: ["What if they only take $1,000 off?", "Can I drive it home on these tires?", "Show only cars near me"],
};

export function Workspace({ inspected, onGo }) {
  const table = useRef(null);
  const cars = rankCars(inspected);
  const Thread = inspected ? AfterInspection : FirstRead;
  return (
    <div className="va-workspace">
      <Rail cars={cars} onGo={onGo} onShow={() => table.current?.scrollIntoView({ block: "center" })} />
      <main>
        <div className="va-thread">
          <Thread cars={cars} onGo={onGo} table={table} />
          <Composer suggestions={inspected ? SUGGESTIONS.inspected : SUGGESTIONS.read} />
        </div>
      </main>
    </div>
  );
}
