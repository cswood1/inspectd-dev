import closed12 from "./data/outlines12.json";
import legacy8 from "./data/outlines.json";

/* 12 doors-closed angles. Real photos can replace entries in PHOTOS later. */
export function silhouette(angle) {
  const key = String(angle);
  return closed12[key] || legacy8[key] || "";
}

export const PHOTOS = {
  /* shot id -> image URL, filled in when real captures exist */
};

export function photoUrl(id) {
  return PHOTOS[id] || "";
}

export const ANGLES = [30, 0, -30, -60, -90, -120, -150, 180, 150, 120, 90, 60];

export const JOB = {
  id: "SAMPLE-0001",
  type: "Pre-purchase inspection (PPI)",
  name: "2018 Subaru Crosstrek",
  trim: "2.0i Premium · 2.0L · CVT · AWD",
  color: "Dark Gray Metallic · Gray interior",
  miles: "48,113 mi",
  vin: "JF2GTACC0J8335233",
  when: "Today, 2:00 to 4:00 PM",
  where: "Lockport, IL",
  contact: "Sample contact",
  phone: "555-0100",
};

export const ID_SHOTS = [
  {
    id: "id-vin",
    kind: "id",
    label: "VIN plate",
    caption: "VIN plate",
    hint: "Line the VIN plate up inside the box.",
    frame: { x: 40, y: 196, w: 310, h: 120, label: "VIN plate" },
  },
  {
    id: "id-jamb",
    kind: "id",
    label: "Door sticker",
    caption: "Door sticker",
    hint: "Fit the whole sticker inside the box.",
    frame: { x: 56, y: 160, w: 278, h: 200, label: "Door sticker" },
  },
  {
    id: "id-odo",
    kind: "id",
    label: "Odometer",
    caption: "Odometer, key on",
    hint: "Key on. Do not start it yet.",
    frame: { x: 18, y: 196, w: 354, h: 150, label: "Odometer" },
  },
];

export const CLOSED_SHOTS = ANGLES.map((angle, index) => ({
  id: `c-${index}`,
  kind: "car",
  index,
  angle: String(angle),
  label: `Position ${index + 1}`,
  caption: `Doors closed · position ${index + 1} of 12`,
  hint: "Whole car in frame. Match the outline.",
}));

export const WHEEL_SHOTS = [
  ["fl", "Front left"],
  ["fr", "Front right"],
  ["rl", "Rear left"],
  ["rr", "Rear right"],
].map(([key, label], index) => ({
  id: `w-${key}`,
  kind: "wheel",
  index,
  label,
  caption: `${label} wheel and tire`,
  hint: "Full wheel and tire in the ring.",
}));

export const SECTION1_TOTAL = ID_SHOTS.length + CLOSED_SHOTS.length + WHEEL_SHOTS.length;

export const SECTIONS = [
  { id: "id360", n: 1, name: "Vehicle ID and 360 capture", weight: SECTION1_TOTAL },
  { id: "cold", n: 2, name: "Cold start and functions", weight: 18 },
  { id: "ext", n: 3, name: "Exterior", weight: 12 },
  { id: "tires", n: 4, name: "Tires, wheels and brakes", weight: 12 },
  { id: "hood", n: 5, name: "Under hood", weight: 8 },
  { id: "int", n: 6, name: "Interior condition", weight: 8 },
  { id: "under", n: 7, name: "Underbody", weight: 8 },
  { id: "drive", n: 8, name: "Road test and after-drive", weight: 6, suggestLast: true },
  { id: "review", n: 9, name: "Review and submit", weight: 1 },
];

export const INSPECTION_WEIGHT = SECTIONS.reduce((sum, section) => sum + section.weight, 0);

export function groupOf(shot) {
  if (shot.kind === "id") return ID_SHOTS;
  if (shot.kind === "wheel") return WHEEL_SHOTS;
  return CLOSED_SHOTS;
}

/* Until Section 1 is done, 2–9 stay locked. Section 2 opens next. After that, 3–9 are open and 8 is suggested last. */
export function sectionGate(section, { section1Done, section2Done }) {
  if (section.id === "id360") return "open";
  if (!section1Done) return "wait-1";
  if (section.id === "cold") return "open";
  if (!section2Done) return "wait-2";
  return "open";
}

export function issueLine(shot) {
  if (shot.kind === "wheel") return "Curb rash on the outer lip of the wheel. The tire still holds air.";
  if (shot.id === "id-vin") return "The plate is readable.";
  if (shot.id === "id-jamb") return "Door sticker is faded along one edge. The codes are still readable.";
  if (shot.id === "id-odo") return "Odometer is clear with the key on. Digits are steady.";
  return "Scuff along the lower cladding at this angle, about two inches. Paint is still intact.";
}
