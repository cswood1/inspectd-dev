import closed12 from "./data/outlines12.json";
import open12 from "./data/outlinesOpen.json";
import legacy8 from "./data/outlines.json";

/*
 * Closed paths are outlines12.json, the 12-angle (30°) walk.
 * Open paths are the doors-open drawings for those same angles.
 * outlines.json is the earlier 8-angle body and fills in only if a 12-angle key is missing.
 */
export function silhouette(set, angle) {
  const table = set === "open" ? open12 : closed12;
  const key = String(angle);
  return table[key] || legacy8[key] || "";
}

export const ANGLES = [30, 0, -30, -60, -90, -120, -150, 180, 150, 120, 90, 60];

export const JOB = {
  id: "SAMPLE-0001",
  type: "Pre-purchase inspection (PPI)",
  name: "1993 Toyota 4Runner",
  trim: "SR5 · 3.0L V6 · 4WD · sample trim",
  vin: "JT3VN39W0P0000000",
  when: "Today, 2:00 to 4:00 PM",
  where: "123 Sample Street, Anytown, CO 80000",
  contact: "Sample contact",
  phone: "555-0100",
};

const WHEEL_ORDER = [
  ["fl", "Front left"],
  ["fr", "Front right"],
  ["rl", "Rear left"],
  ["rr", "Rear right"],
];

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
    label: "Door jamb sticker",
    caption: "Door jamb sticker",
    hint: "Fit the whole sticker inside the box.",
    frame: { x: 56, y: 160, w: 278, h: 200, label: "Door jamb sticker" },
  },
  {
    id: "id-odo",
    kind: "id",
    label: "Odometer",
    caption: "Odometer",
    hint: "Key on, not started. Frame the odometer.",
    frame: { x: 18, y: 196, w: 354, h: 150, label: "Odometer" },
  },
];

export const CLOSED_SHOTS = ANGLES.map((angle, index) => ({
  id: `c-${index}`,
  kind: "car",
  set: "closed",
  index,
  angle: String(angle),
  label: `Position ${index + 1}`,
  caption: `Doors closed · position ${index + 1} of 12`,
  hint: "Whole car in frame. Match the outline.",
}));

export const OPEN_SHOTS = ANGLES.map((angle, index) => ({
  id: `o-${index}`,
  kind: "car",
  set: "open",
  index,
  angle: String(angle),
  label: `Position ${index + 1}`,
  caption: `Doors open · position ${index + 1} of 12`,
  hint: "Doors, hatch and trunk open. Match the outline.",
}));

export const WHEEL_SHOTS = WHEEL_ORDER.map(([key, label], index) => ({
  id: `w-${key}`,
  kind: "wheel",
  index,
  label,
  caption: `${label} wheel and tire`,
  hint: "Full wheel and tire in the ring.",
}));

export const SECTION1_TOTAL = ID_SHOTS.length + CLOSED_SHOTS.length + OPEN_SHOTS.length + WHEEL_SHOTS.length;

export const SECTIONS = [
  { id: "id360", name: "Vehicle ID and 360 capture", weight: SECTION1_TOTAL },
  { id: "cold", name: "Cold start and functions", weight: 14 },
  { id: "ext", name: "Exterior", weight: 8 },
  { id: "tires", name: "Tires, wheels and brakes", weight: 8 },
  { id: "hood", name: "Under hood", weight: 6 },
  { id: "int", name: "Interior condition", weight: 6 },
  { id: "under", name: "Underbody", weight: 6 },
  { id: "road", name: "Road test", weight: 1 },
  { id: "after", name: "After-drive", weight: 3 },
  { id: "other", name: "Other and notes", weight: 1 },
  { id: "review", name: "Review and submit", weight: 1 },
];

export const INSPECTION_WEIGHT = SECTIONS.reduce((sum, section) => sum + section.weight, 0);

export function groupOf(shot) {
  if (shot.kind === "id") return ID_SHOTS;
  if (shot.kind === "wheel") return WHEEL_SHOTS;
  return shot.set === "open" ? OPEN_SHOTS : CLOSED_SHOTS;
}

export function issueLine(shot) {
  if (shot.kind === "wheel") return "Curb rash on the outer lip of the wheel. The tire still holds air.";
  if (shot.id === "id-vin") return "VIN plate is readable. Characters match the job.";
  if (shot.id === "id-jamb") return "Door jamb sticker is faded along one edge. The codes are still readable.";
  if (shot.id === "id-odo") return "Odometer is clear with the key on. Digits are steady.";
  if (shot.set === "open") return "Scuff on the inner door edge at this angle. Paint is still intact.";
  return "Scuff along the lower cladding at this angle, about two inches. Paint is still intact.";
}
