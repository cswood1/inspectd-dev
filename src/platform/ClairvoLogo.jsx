import React from "react";
import logo from "./assets/clairvo-logo-navy.png";

/* Cam's lockup: navy C and "Cl…rvo", teal pointer and "ai". The file is 350×100. */
export function ClairvoLogo({ variant = "lockup", className = "" }){
  if (variant === "icon") {
    return (
      <span className={`brand-mark-box clairvo-mark-box ${className}`.trim()} aria-label="Clairvo">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M16.8 7.4A6.8 6.8 0 1 0 16.8 16.6" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="17.8" cy="12" r="2.3" fill="#1de9b6" />
        </svg>
      </span>
    );
  }
  return (
    <img
      className={`clairvo-logo${variant === "mark" ? " mark-only" : ""} ${className}`.trim()}
      src={logo}
      alt="Clairvo"
      width={350}
      height={100}
    />
  );
}
