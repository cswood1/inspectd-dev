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
  id: "INS-1047",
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
  brief: [
    "Seller is home all afternoon. Call 15 minutes before arriving.",
    "Mileage on the listing is 48,113. Confirm it on the odometer.",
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

export const CLOSED_SHOTS = ANGLES.map((angle, index) => ({
  id: `c-${index}`,
  kind: "car",
  index,
  angle: String(angle),
  label: `Position ${index + 1}`,
  caption: `Exterior 360 · position ${index + 1} of 12`,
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
  hint: "Center the wheel and tire in the ring.",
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

/* Sections 3 to 8 carry a soft photo target in their overview: guidance, never a gate. */
export const SECTIONS = [
  {
    id: "standard",
    n: 1,
    name: "Vehicle ID and standard capture",
    overview: [
      "Confirm the vehicle and capture the standard set: VIN plate, door sticker and odometer, 12 photos around the car with the doors closed, then all four wheels.",
      "Each photo is captioned for you. Match the outline on screen.",
      "No issues here. Damage gets logged in the sections that follow.",
      "If a shot cannot be taken, skip it with a reason.",
    ],
    reminder: "19 guided shots. Match the outline. Captions are automatic.",
  },
  {
    id: "systems",
    n: 2,
    name: "Cold start and systems check",
    overview: [
      "Start with a cold start before anyone runs the engine. Then the OBD scan, then the functions.",
      "Hold the mic and talk. Your words become the notes, so say what you see, hear and smell.",
      "Mark each one OK or Issue. If you could not do it, say why.",
      "For functions, check at least lights, turn signals, horn, wipers, windows, and heat and A/C. Add anything else you test, such as the rear camera, heated seats or sunroof.",
    ],
    reminder: "Cold start, OBD scan, then functions. Talk as you go.",
  },
  {
    id: "exterior",
    n: 3,
    name: "Exterior",
    target: 30,
    overview: [
      "Walk the car and capture its condition: panels, glass, lights, trim.",
      "Take a photo, mark it OK or Issue, then say what it is.",
      "Recommended: about 30 photos.",
    ],
  },
  {
    id: "tires",
    n: 4,
    name: "Tires and brakes",
    target: 8,
    overview: [
      "Tread depth on each tire, wear or damage, curb rash, and the brakes through the spokes.",
      "Say the measurements, such as \"front left, 6/32, even wear\".",
      "Recommended: about 8 photos.",
    ],
  },
  {
    id: "hood",
    n: 5,
    name: "Under hood",
    target: 10,
    overview: ["Bay overview, fluids, and any leaks or damage.", "Recommended: about 10 photos."],
  },
  {
    id: "interior",
    n: 6,
    name: "Interior",
    target: 20,
    overview: ["Seats, headliner, odor and signs of flooding.", "Recommended: about 20 photos."],
  },
  {
    id: "underbody",
    n: 7,
    name: "Underbody",
    target: 12,
    overview: ["Frame, rust and leaks.", "Recommended: about 12 photos."],
  },
  {
    id: "road",
    n: 8,
    name: "Road test",
    overview: [
      "Only if it is safe and the seller allows it.",
      "Steering, braking, shifting and any sounds. One voice note covers it.",
      "If you could not drive it, say why.",
    ],
  },
  {
    id: "narrative",
    n: 9,
    name: "Inspector overview",
    overview: [
      "Your summary of the vehicle in your own words.",
      "Your overall assessment, plus anything you noticed that did not fit a section.",
    ],
  },
  {
    id: "review",
    n: 10,
    name: "Review and submit",
    overview: ["A look back before you submit. Gaps are flagged, never blocking."],
  },
];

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
