/* How speech becomes text, for both sides: the app while the inspector talks, and the server for a recording
   made without signal. Plain JavaScript so both can use it. */

/* Words a general model gets wrong around cars. Deepgram takes up to 100. */
export const TERMS = [
  "CV boot", "CV axle", "ball joint", "control arm", "control arm bushing", "tie rod", "sway bar", "end link", "strut", "strut mount", "shock absorber",
  "wheel bearing", "subframe", "rocker panel", "quarter panel", "fender", "fender liner", "A-pillar", "B-pillar", "headliner", "liftgate", "tailgate", "tonneau",
  "curb rash", "clear coat", "orange peel", "overspray", "Bondo", "paintwork", "repaint", "panel gap", "door ding", "rock chip", "swirl marks", "oxidation",
  "rotor", "brake pads", "caliper", "tread depth", "thirty-seconds", "sidewall", "dry rot", "cupping", "date code", "lug nut", "TPMS",
  "OBD", "OBD-II", "DTC", "check engine light", "readiness monitor", "misfire", "catalytic converter", "O2 sensor", "EVAP", "MAF sensor",
  "dipstick", "serpentine belt", "tensioner", "valve cover gasket", "oil pan", "rear main seal", "head gasket", "timing cover", "coolant", "power steering fluid", "differential",
  "transfer case", "transmission", "CVT", "torque converter", "idle", "lifter tick", "rod knock", "blow-by", "turbo", "intercooler", "motor mount",
  "exhaust hanger", "muffler", "heat shield", "surface rust", "frame rust", "scale rust", "undercoating", "skid plate",
  "infotainment", "CarPlay", "sunroof", "HVAC", "blend door", "key fob", "odometer", "VIN",
];

/* mip_opt_out: recordings are not kept or used to train Deepgram's models. */
export const listenQuery = (extra = {}) => {
  const query = new URLSearchParams({ model: "nova-3", language: "en-US", smart_format: "true", mip_opt_out: "true", ...extra });
  TERMS.slice(0, 100).forEach((term) => query.append("keyterm", term));
  return query.toString();
};

const NUMBERS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const COUNT = `(\\d{1,2}|${Object.keys(NUMBERS).join("|")})`;

/* Writes tread depths and trouble codes the way inspectors do. "30 seconds" is only a tread depth when a
   reading was asked for; anywhere else it may well be a time. */
export function tidyWords(text, target = "") {
  let out = String(text || "").replace(/\s+/g, " ").trim();
  const depth = /^t-/.test(target) ? "(?:thirty[- ]?seconds?|thirty[- ]?second|32nds?|30[- ]?seconds?|over 32|/ ?32)" : "(?:thirty-seconds|32nds?)";
  out = out.replace(new RegExp(`\\b${COUNT}[ -]?${depth}(?!\\d)`, "gi"), (_, n) => `${NUMBERS[n.toLowerCase()] || Number(n)}/32`);
  // "P 0 4 2 0", "P0 420", "PO420" and "P-0420" are all P0420
  out = out.replace(/\b([PBCU])[ -]?([0O])[ -]?(\d)[ -]?(\d)[ -]?(\d)\b/g, (_, letter, __, a, b, c) => `${letter}0${a}${b}${c}`);
  // Only P here: "Plan B 2018" is not a code
  out = out.replace(/\bP[ -]?([1-3])[ -]?(\d)[ -]?(\d)[ -]?(\d)\b/g, "P$1$2$3$4");
  return out;
}
