import closed12 from "./data/outlines12.json";
import legacy8 from "./data/outlines.json";
import { slotLabel } from "./data/captureManifest.js";

/* 12 doors-closed angles. Outline art stays in outlines12.json. */
export function silhouette(angle) {
  const key = String(angle);
  return closed12[key] || legacy8[key] || "";
}

export const ANGLES = [30, 0, -30, -60, -90, -120, -150, 180, 150, 120, 90, 60];

export const JOB = {
  id: "INS-2701-C1A1",
  type: "Pre-purchase inspection",
  name: "2020 Lexus RX 350",
  trim: "Premium · 3.5L V6 · 8-speed · AWD",
  color: "Silver",
  miles: "36,420 mi",
  vin: "2T2HZMDA5LC100001",
  when: "Today, 10:00 AM to 12:00 PM",
  where: "418 West Oak Street, Naperville, IL",
  contact: "Jordan Hale",
  phone: "555-0148",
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

export const CLOSED_SHOTS = ANGLES.map((angle, index) => {
  const id = `c-${index}`;
  const label = slotLabel(id);
  return {
    id,
    kind: "car",
    index,
    angle: String(angle),
    label,
    caption: label,
    hint: "Whole car in frame. Match the outline.",
  };
});

export const WHEEL_SHOTS = [
  ["fl", "Front left"],
  ["fr", "Front right"],
  ["rl", "Rear left"],
  ["rr", "Rear right"],
].map(([key, label], index) => ({
  id: `w-${key}`,
  kind: "wheel",
  index,
  label: slotLabel(`w-${key}`) || label,
  caption: `${slotLabel(`w-${key}`) || label} wheel and tire`,
  hint: "Full wheel and tire in the ring.",
}));

export const SECTION1_TOTAL = ID_SHOTS.length + CLOSED_SHOTS.length + WHEEL_SHOTS.length;

export function groupOf(shot) {
  if (shot.kind === "id") return ID_SHOTS;
  if (shot.kind === "wheel") return WHEEL_SHOTS;
  return CLOSED_SHOTS;
}
