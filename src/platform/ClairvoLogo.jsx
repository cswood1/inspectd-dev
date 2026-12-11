/*
 * Clairvo's mark: a navy C ring open only at the upper right, a teal compass needle through
 * that gap, and the wordmark (navy "Cl" / "rvo", teal "ai" with a round dot on the i).
 * Light surfaces use #0B2A5B and #00B5A8. On a navy pill, pass tone="dark" (#FFFFFF and #00D1C1).
 *
 * The ring is one ~305° arc (center 14,14, r 10.5). The gap is the upper-right sector from
 * about -70° to -15° (1–2 o'clock). The viewBox is padded so the stroke and needle are not clipped.
 */

const NAVY = "#0B2A5B";
const TEAL = "#00C4B4";

export function ClairvoLogo({ variant = "lockup", tone = "light", className = "" }){
  const dark = tone === "dark";
  return (
    <span className={`clairvo-logo${dark ? " on-dark" : ""}${variant === "mark" ? " mark-only" : ""} ${className}`.trim()} role="img" aria-label="Clairvo">
      <svg className="clairvo-mark" viewBox="-2 -2 32 32" width="28" height="28" overflow="visible" aria-hidden="true">
        <path
          d="M 24.14 11.28 A 10.5 10.5 0 1 1 17.59 4.13"
          fill="none"
          stroke={dark ? "#FFFFFF" : NAVY}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path d="M 13 15 L 24.9 3.3 L 22.3 6.5 Z" fill={TEAL} />
      </svg>
      {variant === "lockup" ? (
        <span className="clairvo-word" aria-hidden="true">
          <span className="nv">Cl</span>
          <span className="tl">a</span>
          <span className="tl idot">ı<span className="dot" /></span>
          <span className="nv">rvo</span>
        </span>
      ) : null}
    </span>
  );
}
