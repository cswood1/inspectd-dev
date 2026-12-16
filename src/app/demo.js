/* The shareable click-through demo. Built with VITE_CAPTURE_DEMO=1 (npm run build:demo), it never asks
   for the camera or the microphone: the shutter drops in a real inspection photo that fits the shot, and
   Hold to talk types a sample note word by word, as live transcription would. */
export const DEMO = import.meta.env.VITE_CAPTURE_DEMO === "1";

const BASE = `${import.meta.env.BASE_URL || "/"}portal/reports/20261028-120952-5a7c31/images/`;
const img = (n) => `${BASE}img-${String(n).padStart(3, "0")}.webp`;
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/* Photos from a real inspection (a Lincoln Corsair), grouped by what they show. */
const SETS = {
  "id-vin": [14],
  "id-jamb": [15],
  "id-odo": [12],
  keys: [43],
  walk: [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 2, 63],
  wheel: [75, 77, 79, 81],
  tread: [74, 76, 78, 80],
  exterior: [2, 3, 5, 7, 9, 10, 62, 63, 1, 4, 6, 8, 11],
  tires: [75, 77, 79, 81, 76],
  hood: [64, 66, 67, 65],
  interior: [22, 30, 31, 47, 48, 50, 51, 23, 24, 27, 28, 33, 34, 40, 42, 52, 55, 58, 60, 61],
  underbody: [68, 69, 70, 71, 72, 73],
  cold: [13],
  obd: [16, 17, 18, 19],
  road: [20],
  other: [39, 40, 41, 42, 45, 46],
};
const seen = {};

function setFor(shotKey = "") {
  if (SETS[shotKey]) return shotKey;
  if (/^c-\d+$/.test(shotKey)) return "walk";
  if (shotKey.startsWith("w-")) return "wheel";
  if (shotKey.startsWith("t-")) return "tread";
  const loop = shotKey.match(/^(exterior|tires|hood|interior|underbody)-loop$/);
  if (loop) return loop[1];
  const step = shotKey.match(/^(cold|obd|road)-cam$/);
  if (step) return step[1];
  return "other";
}

export function demoPhotoUrl(shotKey) {
  const name = setFor(shotKey);
  const list = SETS[name];
  let index = seen[name] || 0;
  if (name === "walk") index = Number(shotKey.slice(2)) || 0;
  seen[name] = index + 1;
  return img(list[index % list.length]);
}

export const DEMO_IMAGES = [...new Set(Object.values(SETS).flat())].map((n) => `img-${String(n).padStart(3, "0")}.webp`);

/* Sample notes, by what the note is for. hint is the section and answer, such as "exterior:issue". */
const CAPTIONS = {
  exterior: ["Driver front door", "Hood", "Windshield", "Passenger quarter panel", "Tail lamp", "Rear hatch, panel gaps even", "Roof", "Driver mirror"],
  tires: ["Driver front brake through the spokes, good pad life", "Passenger rear sidewall", "Spare tire", "Driver rear brake rotor"],
  hood: ["Engine bay", "Oil dipstick, oil clean and full", "Coolant reservoir, full", "Battery terminals clean"],
  interior: ["Driver seat", "Rear seats", "Headliner", "Cargo area", "Dash and cluster", "Center console", "Driver door panel"],
  underbody: ["Front underbody", "Rear subframe", "Exhaust and hangers", "Driver side rocker"],
};
const ISSUES = {
  exterior: "Rear bumper, scuff on the lower edge, minor",
  tires: "Driver front wheel, curb rash on the rim, minor",
  hood: "Valve cover, light oil seep at the gasket, moderate",
  interior: "Driver seat bolster, wear in the leather, minor",
  underbody: "Rear subframe, surface rust, minor",
};
const turns = {};

export function demoScript(targetId = "", hint = "") {
  const [section, status] = hint.split(":");
  if (CAPTIONS[section]) {
    if (status === "issue") return ISSUES[section];
    const n = turns[section] || 0;
    turns[section] = n + 1;
    return CAPTIONS[section][n % CAPTIONS[section].length];
  }
  if (targetId === "cold") return status === "issue" ? "Slight tick at startup that faded after about ten seconds. Minor." : "Started right up. Smooth idle, no warning lights, no smoke.";
  if (targetId === "obd") return status === "issue" ? "P0420, catalyst efficiency below threshold. Moderate." : "No stored, pending or permanent codes.";
  if (targetId === "road") return status === "issue" ? "Light pull to the right under braking. Minor." : "Tracks straight, brakes smooth, shifts clean. No noises at highway speed.";
  if (targetId.startsWith("fn-")) return status === "issue" ? "Works, but the screen is slow to respond. Minor." : "Works as it should.";
  if (targetId.startsWith("ot-")) return "Front windows look darker than factory.";
  if (targetId.startsWith("t-")) return "6/32, even wear";
  if (targetId === "tire-match") return "All four match, same brand and size, even wear.";
  if (targetId.startsWith("reason-")) return "Seller would not allow it.";
  if (targetId === "narrative")
    return "Clean, well kept vehicle. Hatch area checked per the request: panel gaps even, no signs of structural repair. Minor wear on the driver seat bolster, otherwise good condition.";
  return "Looks good.";
}
