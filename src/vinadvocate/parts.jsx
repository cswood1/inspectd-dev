import { Logo } from "./Logo.jsx";
import { PRICE_RANGE, SIMILAR, money, similarCounts } from "./model.js";

/** The Inspectd logo with the product name, linking back to the start screen. */
export function Lockup({ height, onClick }) {
  return (
    <button type="button" className="va-lockup" style={{ "--h": `${height}px` }} onClick={onClick}>
      <Logo height={height} />
      <span>VINadvocate</span>
    </button>
  );
}

/** A car's condition in the rail: a scatter of dots until it is inspected, a solid check after. */
export function ConditionMark({ inspected }) {
  if (inspected) {
    return (
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26">
        <rect width="26" height="26" fill="currentColor" />
        <path d="M7 13.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth="2" />
      </svg>
    );
  }
  const dots = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      dots.push(<circle key={`${x}${y}`} cx={4 + x * 6} cy={4 + y * 6} r={Math.max(0.7, 2.9 - 0.42 * (x + 3 - y))} />);
    }
  }
  return <svg aria-hidden="true" width="26" height="26" viewBox="0 0 26 26" fill="currentColor">{dots}</svg>;
}

/** Dots that grow toward the right edge, behind the inspection offer. */
export function DotFade() {
  const dots = [];
  for (let y = 0; y < 24; y++) {
    for (let x = 6; x < 36; x++) {
      dots.push(<circle key={`${x}-${y}`} cx={x * 13 + (y % 2 ? 0 : 6.5)} cy={y * 6.5 + 3} r={((x / 34) ** 1.6 * 6.2).toFixed(2)} />);
    }
  }
  return (
    <svg className="va-fade" aria-hidden="true" viewBox="0 0 455 156" preserveAspectRatio="xMaxYMid slice" fill="#fff">
      {dots}
    </svg>
  );
}

const WIDTH = 930;
const [LOW, HIGH] = PRICE_RANGE;
const xOf = (price) => 8 + ((price - LOW) / (HIGH - LOW)) * 920;

/** One dot per similar car for sale: large if it costs less than the shopper's car, small if it costs more. */
export function PriceDots({ price, was }) {
  const { less, more, total } = similarCounts(price);
  const withRepairs = was !== undefined;
  const title = withRepairs
    ? `Counting repairs, your car costs more than ${less} of ${total} similar cars`
    : `Your car is priced below ${more} of ${total} similar cars`;
  const x = xOf(price);
  const from = withRepairs ? xOf(was) : 0;
  return (
    <section className="va-prices">
      <div className="va-split">
        <h2>{title}</h2>
        <p className="va-note">Large dots cost less than your car. Small dots cost more.</p>
      </div>
      <div className="va-scroll">
        <svg role="img" aria-label={`${title}. Asking prices run from ${money(SIMILAR[0][0])} to ${money(SIMILAR.at(-1)[0])}.`} viewBox={`0 0 ${WIDTH} 152`}>
          {SIMILAR.map(([ask, n]) =>
            Array.from({ length: n }, (_, i) => (
              <circle key={`${ask}-${i}`} cx={xOf(ask)} cy={104 - i * 22} r={ask < price ? 9 : 4} />
            )),
          )}
          {withRepairs && (
            <g fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d={`M${from} 12v28`} strokeDasharray="2 4" />
              <path d={`M${from + 6} 18H${x - 12}`} />
              <path d={`M${x - 12} 12l9 6-9 6z`} fill="currentColor" stroke="none" />
            </g>
          )}
          <rect x={x - 1} y="8" width="2" height="112" />
          <path d={`M0 120.5H${WIDTH}`} stroke="currentColor" />
          <text x="0" y="144" className="va-axis">{money(LOW)}</text>
          <text x={WIDTH} y="144" textAnchor="end" className="va-axis">{money(HIGH)}</text>
          <text x={x} y="144" textAnchor="middle" className="va-axis-you">
            {withRepairs ? "Your car with repairs" : "Your car"}, {money(price)}
          </text>
        </svg>
      </div>
    </section>
  );
}

export function PlusIcon() {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M8 2v12M2 8h12" /></svg>;
}

export function SendIcon() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 17V3M4 9l6-6 6 6" /></svg>;
}
