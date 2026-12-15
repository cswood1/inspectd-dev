import overlays from "./data/overlays.json";

/* Walk-around overlays rendered from a 3D model per body type (tools/overlays/build_overlays.py).
   body is the outline the inspector matches; detail is glass, lights and wheels. */
export function overlayFor(angle, bodyType = "suv") {
  const set = overlays[bodyType] || overlays.suv;
  return set[String(angle)] || { body: "", detail: "" };
}

export function silhouette(angle, bodyType) {
  return overlayFor(angle, bodyType).body;
}

export const PHOTOS = {
  /* shot id -> image URL, filled in when real captures exist */
};

export function photoUrl(id) {
  return PHOTOS[id] || "";
}

/* Starts dead front, then steps 30 degrees at a time down the passenger side, across the rear and up the driver side. */
export const ANGLES = [0, -30, -60, -90, -120, -150, 180, 150, 120, 90, 60, 30];

/* Inspection IDs: INS, then year and month (2612 is December 2026), then C for consumer or E for enterprise,
   then a random three-character code. */
export const JOB = {
  id: "INS-2612-C7K2",
  body: "suv", // suv, sedan or truck: picks the walk-around overlays
  type: "Pre-purchase inspection",
  client: "Clairvo",
  name: "2018 Subaru Crosstrek",
  trim: "2.0i Premium · 2.0L · CVT · AWD",
  color: "Dark Gray Metallic · Gray interior",
  miles: "48,113 mi",
  vin: "JF2GTACC0J8335233",
  when: "Today, 2:00 to 4:00 PM",
  where: "Lockport, IL",
  contact: "On-site contact",
  phone: "555-0100",
  request: [
    "The vehicle was in a rear-end collision. Check the hatch area for misalignment, panel gaps and structural damage.",
    "Seller is home all afternoon. Call 15 minutes before arriving.",
  ],
  attachments: [
    { src: "/portal/reports/20260616-150555-e65ab2/images/img-042.webp", label: "Rear damage, sent by Clairvo" },
  ],
  /* NHTSA recalls issued for the 2018 Crosstrek. Whether each is still open on this VIN is not known. */
  watch: [
    "Recalls issued for this model year: PCV valve can come apart (19V744), engine control software can stall the engine (19V743, 21V264), rear stabilizer bracket bolts can loosen (21V263).",
    "All-wheel drive. Listen for how it pulls away.",
  ],
};

export const ID_SHOTS = [
  {
    id: "id-vin",
    kind: "id",
    label: "VIN plate",
    caption: "VIN plate",
    hint: "Through the windshield. Line the plate up inside the box.",
    frame: { x: 40, y: 196, w: 310, h: 120, label: "VIN plate" },
  },
  {
    id: "id-jamb",
    kind: "id",
    label: "Door sticker",
    caption: "Door jamb sticker",
    hint: "Fit the whole sticker inside the box.",
    frame: { x: 56, y: 160, w: 278, h: 200, label: "Door sticker" },
  },
  {
    id: "id-odo",
    kind: "id",
    label: "Odometer",
    caption: "Odometer, key on",
    hint: "Key on. Do not start the engine yet.",
    frame: { x: 18, y: 196, w: 354, h: 150, label: "Odometer" },
  },
];

/* Positive angles are on the driver side (the car's left), 0 is straight on at the front. */
const PLACES = {
  30: "Front, driver corner",
  0: "Front",
  "-30": "Front, passenger corner",
  "-60": "Passenger side, front",
  "-90": "Passenger side, full",
  "-120": "Passenger side, rear",
  "-150": "Rear, passenger corner",
  180: "Rear",
  150: "Rear, driver corner",
  120: "Driver side, rear",
  90: "Driver side, full",
  60: "Driver side, front",
};

export const CLOSED_SHOTS = ANGLES.map((angle, index) => ({
  id: `c-${index}`,
  kind: "car",
  index,
  angle: String(angle),
  place: PLACES[angle],
  label: `Position ${index + 1}`,
  caption: `Exterior 360 · ${PLACES[angle]}`,
  hint: "Whole car in frame. Match the outline.",
}));

export const WHEEL_SHOTS = [
  ["fl", "Driver front"],
  ["fr", "Passenger front"],
  ["rl", "Driver rear"],
  ["rr", "Passenger rear"],
].map(([key, label], index) => ({
  id: `w-${key}`,
  kind: "wheel",
  index,
  label,
  caption: `${label} wheel and tire`,
  hint: "Center the wheel and tire in the outline.",
}));

export const SECTION1_SHOTS = [...ID_SHOTS, ...CLOSED_SHOTS, ...WHEEL_SHOTS];

export const SKIP_REASONS = [
  "Blocked or covered",
  "Not on this vehicle",
  "Not safe to take",
  "Seller did not allow it",
];

export const WEATHER = ["Clear", "Overcast", "Rain", "Snow"];
export const LIGHTING = ["Daylight", "Low light", "Dark", "Indoors"];

export const STARTER_FUNCTIONS = ["Lights", "Turn signals", "Horn", "Wipers", "Windows", "Heat and A/C"];

export const SEVERITY = [
  ["minor", "Minor", "Small or cosmetic. Works as intended."],
  ["moderate", "Moderate", "Works partly, or not as intended."],
  ["major", "Major", "Not working or badly impaired."],
];

/* Each section opens with an overview: what it is for, what to cover, and how the screen works.
   target is a soft photo count for the free-capture sections, shown as guidance, never a gate. */
export const SECTIONS = [
  {
    id: "standard",
    n: 1,
    name: "Vehicle ID",
    /* No overview card: the screen shows what to shoot and the outlines show how. */
    noOverview: true,
  },
  {
    id: "systems",
    n: 2,
    name: "Cold start and systems check",
    purpose: "Start it cold, scan it, and check that its functions work.",
    cover: ["Cold start, before anyone runs the engine", "OBD scan, without clearing codes", "Lights, signals, horn, wipers, windows, heat and A/C, and anything else you test"],
    how: "steps",
  },
  {
    id: "exterior",
    n: 3,
    name: "Exterior",
    purpose: "Walk the car and capture its condition.",
    cover: ["Panels and paint", "Glass, lights and mirrors", "Trim, bumpers and any damage"],
    how: "loop",
    target: 30,
  },
  {
    id: "tires",
    n: 4,
    name: "Tires and brakes",
    purpose: "Measure the tires and look at the brakes.",
    cover: ["Tread depth on each tire", "Wear, damage and curb rash", "Brakes through the spokes"],
    how: "loop",
    target: 8,
    note: "Say the readings, such as \"front left, 6/32, even wear\".",
  },
  {
    id: "hood",
    n: 5,
    name: "Under hood",
    purpose: "Look over the engine bay.",
    cover: ["Bay overview", "Fluid levels and condition", "Leaks, belts, hoses and damage"],
    how: "loop",
    target: 10,
  },
  {
    id: "interior",
    n: 6,
    name: "Interior",
    purpose: "Capture the cabin's condition.",
    cover: ["Seats and headliner", "Dash, controls and cargo area", "Odor and signs of flooding"],
    how: "loop",
    target: 20,
  },
  {
    id: "underbody",
    n: 7,
    name: "Underbody",
    purpose: "Look under the car.",
    cover: ["Frame and prior repair", "Rust", "Leaks, suspension and exhaust"],
    how: "loop",
    target: 12,
  },
  {
    id: "road",
    n: 8,
    name: "Road test",
    purpose: "Drive it, if it is safe and the seller allows it.",
    cover: ["Steering and braking", "Shifting", "Noises and warning lights"],
    how: "note",
    note: "If you could not drive it, say why.",
  },
  {
    id: "narrative",
    n: 9,
    name: "Inspector overview",
    purpose: "Your summary of the vehicle, in your own words.",
    cover: ["Your overall assessment", "Anything that did not fit a section"],
    how: "note",
  },
  {
    id: "review",
    n: 10,
    name: "Review and submit",
    purpose: "A look back before you submit.",
    cover: ["Gaps, each with a reason", "Every issue in one list"],
    how: "review",
  },
];

/* The three-step strip on each overview card. */
export const HOW = {
  guided: [["Match the outline", "Line the shot up on screen"], ["Tap the shutter", "Retake if it missed"], ["Captioned for you", "Skip a shot with a reason"]],
  steps: [["Do the check", "In the order shown"], ["Answer", "OK, Issue or Couldn't conduct"], ["Talk or type", "Your words become the notes"]],
  loop: [["Shoot", "In your own order"], ["Mark it", "OK or Issue"], ["Say or type what it is", "Part, problem and how bad"]],
  note: [["Talk or type", "Hold the mic to talk"], ["Tell it like you would the buyer", "Plain words are fine"], ["Read it back", "Fix anything before saving"]],
  review: [["Check the gaps", "Give each one a reason"], ["Confirm", "You were there in person"], ["Submit", "Inspectd takes it from here"]],
};

export function nextSection(id) {
  const index = SECTIONS.findIndex((section) => section.id === id);
  return index >= 0 ? SECTIONS[index + 1] || null : null;
}

export function groupOf(shot) {
  if (shot.kind === "id") return ID_SHOTS;
  if (shot.kind === "wheel") return WHEEL_SHOTS;
  return CLOSED_SHOTS;
}

/* Section 1 must be captured or skipped first. Section 2 is next, since the cold start comes before walking the car. Then everything is open. */
export function sectionGate(section, { section1Done, section2Done }) {
  if (section.id === "standard") return "open";
  if (!section1Done) return "wait-1";
  if (section.id === "systems") return "open";
  if (!section2Done) return "wait-2";
  return "open";
}
