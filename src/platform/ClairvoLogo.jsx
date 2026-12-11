/*
 * Clairvo's mark: a navy C ring open at the upper right, a teal compass shard through that gap,
 * and the wordmark (navy "Cl" / "rvo", teal "ai" with a round dot on the i).
 * Light surfaces use #0B2A5B and #00B5A8. On a navy pill, pass tone="dark" (#FFFFFF and #00D1C1).
 */

const NAVY = "#0B2A5B";
const TEAL = "#00C4B4";

export function ClairvoLogo({ variant = "lockup", tone = "light", className = "" }){
  const dark = tone === "dark";
  return (
    <span className={`clairvo-logo${dark ? " on-dark" : ""}${variant === "mark" ? " mark-only" : ""} ${className}`.trim()} role="img" aria-label="Clairvo">
      <svg className="clairvo-mark" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M19.4 5.54 A 11 11 0 1 1 26.46 12.6" fill="none" stroke={dark ? "#FFFFFF" : NAVY} strokeWidth="3.5" strokeLinecap="round" transform="rotate(32 16 16)" />
        <path d="M15.7 16.5 L21.5 7.6 L27.2 3.4 L28.5 6.7 L24.2 10.4 Z" fill={TEAL} />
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
