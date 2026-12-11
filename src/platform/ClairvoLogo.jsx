import logo from "./assets/clairvo-logo-navy.png";

/* Cam's lockup: navy C and "Cl…rvo", teal pointer and "ai". The file is 350×100. */
export function ClairvoLogo({ variant = "lockup", className = "" }){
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
