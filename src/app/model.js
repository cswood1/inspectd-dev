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
export const ANGLES = [0, -45, -90, -135, 180, 135, 90, 45];

/* Inspection IDs: INS, then year and month (2612 is December 2026), then C for consumer or E for enterprise,
   then a random three-character code. */
export const JOB = {
  id: "INS-2612-C7K2",
  body: "suv", // suv, sedan or truck: picks the walk-around overlays
  type: "Pre-purchase inspection",
  client: "Clairvo",
  // Always known: VIN, where and the on-site contact. Name and spec come from decoding the VIN
  // (NHTSA vPIC) and show only when the decode returns them. Color and mileage show only when the
  // client gave them, marked Reported so the inspector confirms them. When is left out until
  // inspection timing is confirmed in a systematic way.
  name: "2018 Subaru Crosstrek",
  trim: "2.0L · CVT · AWD",
  color: "Dark Gray Metallic",
  miles: "48,113 mi",
  vin: "JF2GTACC0J8335233",
  when: null,
  // Full address and the on-site contact come from the order. Sample values are placeholders.
  where: "100 Sample Street, Lockport, IL 60441",
  contact: "Sample Contact",
  phone: "555-0100",
  request: [
    "The vehicle was in a rear-end collision. Check the hatch area for misalignment, panel gaps and structural damage.",
    "Seller is home all afternoon. Call 15 minutes before arriving.",
  ],
  attachments: [
    { src: `${import.meta.env.BASE_URL || "/"}portal/reports/20260616-150555-e65ab2/images/img-042.webp`, label: "Rear damage, sent by client" },
  ],
  /* NHTSA recalls issued for the 2018 Crosstrek. Whether each is still open on this VIN is not known. */
  watch: [
    "Recalls issued for this model year: PCV valve can come apart (19V744), engine control software can stall the engine (19V743, 21V264), rear stabilizer bracket bolts can loosen (21V263).",
    "All-wheel drive. Listen for how it pulls away.",
  ],
};

/* A real inspection's details come from its link and take the sample's place before the app starts. */
export function setJob(details) {
  const blank = { trim: "", color: "", miles: "", vin: "", when: "", where: "", contact: "", phone: "", client: "", request: [], attachments: [], watch: [], body: "suv" };
  Object.assign(JOB, blank, details);
}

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
  0: "Front",
  "-45": "Front, passenger corner",
  "-90": "Passenger side",
  "-135": "Rear, passenger corner",
  180: "Rear",
  135: "Rear, driver corner",
  90: "Driver side",
  45: "Front, driver corner",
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

/* The four tires, in the order an inspector walks round the car. Each one is a wheel photo, a tread
   reading and any other photos worth taking there. */
export const TIRES = [
  ["fl", "Driver front"],
  ["rl", "Driver rear"],
  ["rr", "Passenger rear"],
  ["fr", "Passenger front"],
];

export const WHEEL_SHOTS = TIRES.map(([key, label], index) => ({
  id: `w-${key}`,
  tire: key,
  kind: "wheel",
  index,
  label,
  caption: `${label} wheel and tire`,
  hint: "Center the wheel and tire in the outline.",
}));

/* Tread depth: a photo of the gauge in the tread, then the reading. */
export const TREAD_SHOTS = TIRES.map(([key, label], index) => ({
  id: `t-${key}`,
  tire: key,
  kind: "tread",
  index,
  label,
  caption: `${label} tread depth`,
  hint: "Gauge in the tread, reading facing the camera.",
  frame: { x: 95, y: 120, w: 200, h: 280, label: "Gauge in the tread" },
}));

/* Keys: one photo of every key that comes with the car, plus the count. Key count matters in a transaction. */
export const KEY_SHOTS = [
  {
    id: "keys",
    kind: "keys",
    label: "Keys",
    caption: "All keys",
    hint: "Lay out every key and fob together.",
    frame: { x: 40, y: 176, w: 310, h: 180, label: "All keys" },
  },
];
export const KEY_COUNTS = ["1", "2", "3", "4+"];

/* Vehicle ID: identity, the walk-around and the keys. The wheel shots are in Wheels, tires and brakes. */
export const SECTION1_SHOTS = [...ID_SHOTS, ...CLOSED_SHOTS, ...KEY_SHOTS];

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
    guide: [
      ["Same on every inspection", "Everything in this section is captured the same way every time, before the detailed inspection starts.", "info"],
      ["Identity", "VIN plate, door sticker and odometer. Key on, engine off."],
      ["Exterior 360", "Eight guided photos around the car. This is the baseline set; damage is logged in the sections that follow."],
      ["Keys", "Ask the on-site contact for every key and fob that comes with the car. Lay them out together, take one photo, and record how many."],
    ],
    n: 1,
    name: "Vehicle ID",
    /* No overview card: the screen shows what to shoot and the outlines show how. */
    noOverview: true,
  },
  {
    id: "systems",
    guide: [
      ["Cold start", "Start the engine cold, before anyone has run it. Choose OK, Issue or Couldn't conduct, then tell us what you noticed: cranking, smoke, smell, noise and idle."],
      ["OBD scan", "Plug in your scanner and run a full scan without clearing codes. Add a photo of the scanner or a screenshot from its app, and say or type any codes."],
      ["Functions check", "Tap each function on the list and mark it OK or Issue. Add anything else you test, such as the rear camera, heated seats or sunroof."],
    ],
    n: 2,
    name: "Cold start and systems check",
    purpose: "Start it cold, scan it, and check that its functions work.",
    cover: ["Cold start, before anyone runs the engine", "OBD scan, without clearing codes", "Lights, signals, horn, wipers, windows, heat and A/C, and anything else you test"],
    how: "steps",
  },
  {
    id: "tires",
    guide: [
      ["Go tire by tire", "Driver front, driver rear, passenger rear, passenger front. You can start with any of them."],
      ["Wheel photo", "Line the wheel and tire up with the outline."],
      ["Tread depth", "Photograph the gauge in the tread and record the reading, such as \"6/32, even wear\"."],
      ["Anything else", "Brakes through the spokes, curb rash, sidewalls and anything else worth capturing. Shoot, then tap [[ok]] or [[issue]] and caption it."],
    ],
    n: 3,
    name: "Wheels, tires and brakes",
    purpose: "Measure the tires and look at the brakes.",
    cover: ["Wheel photo of each tire", "Tread depth of each tire", "Brakes, curb rash and sidewalls"],
    capture: ["Brakes through the spokes", "Curb rash", "Sidewalls", "Uneven wear"],
    how: "loop",
    target: 12,
  },
  {
    id: "exterior",
    guide: [
      ["Walk the car", "Go around panel by panel: paint, glass, lights, mirrors, trim and bumpers."],
      ["Shoot and tag", "Take a photo, then tap [[ok]] or [[issue]]"],
      ["Caption it", "No issue: name what it shows, such as windshield. Issue: the part, the problem and how bad, such as driver door, dent, moderate."],
    ],
    n: 4,
    name: "Exterior",
    purpose: "Walk the car and capture its condition.",
    cover: ["Panels and paint", "Glass, lights and mirrors", "Trim, bumpers and any damage"],
    capture: ["Panels and paint", "Glass, lights and mirrors", "Trim and bumpers", "Fit and finish"],
    how: "loop",
    target: 30,
  },
  {
    id: "hood",
    guide: [
      ["Bay overview", "Start with one photo of the whole engine bay."],
      ["Fluids and leaks", "Check levels and condition, including the oil dipstick, and any seepage or drips."],
      ["Components", "Belts, hoses, the battery and any corrosion."],
      ["Shoot and tag", "Tag every photo [[ok]] or [[issue]], then caption it."],
    ],
    n: 5,
    name: "Under the hood",
    purpose: "Look over the engine bay.",
    cover: ["The whole engine bay", "Fluid levels and condition, oil dipstick", "Belts, hoses, battery, leaks and corrosion"],
    capture: ["Engine bay", "Fluids and dipstick", "Belts and hoses", "Battery", "Leaks and corrosion"],
    how: "loop",
    target: 8,
  },
  {
    id: "interior",
    guide: [
      ["Seats and surfaces", "Seats, headliner, carpets, door panels and the cargo area."],
      ["Dash and controls", "Condition of the dash, cluster, screen and switches, plus any warning lights still on."],
      ["Odor and water", "Smoke, pet or mildew smell, and any damp carpet or silt."],
      ["Shoot and tag", "Tag every photo [[ok]] or [[issue]], then caption it."],
    ],
    n: 6,
    name: "Interior",
    purpose: "Capture the cabin's condition.",
    cover: ["Seats and headliner", "Dash, controls and cargo area", "Odor and signs of flooding"],
    capture: ["Seats and headliner", "Dash and controls", "Warning lights", "Cargo area", "Odor and water"],
    how: "loop",
    target: 20,
  },
  {
    id: "underbody",
    guide: [
      ["Frame and structure", "Rails, crossmembers and welds, with any bends, damage or signs of prior repair."],
      ["Rust", "Surface rust versus scale or holes, with a close-up wherever it's more than surface."],
      ["Leaks", "Fresh drips or seepage from the engine, transmission, differential or coolant."],
      ["Suspension and exhaust", "Worn bushings, torn boots, leaking shocks, and loose or rusted exhaust hangers."],
      ["Shoot and tag", "Tag every photo [[ok]] or [[issue]], then caption it."],
    ],
    n: 7,
    name: "Underbody",
    purpose: "Look under the car.",
    cover: ["Frame and prior repair", "Rust", "Leaks, suspension and exhaust"],
    capture: ["Frame", "Rust", "Leaks", "Suspension", "Exhaust"],
    how: "loop",
    target: 12,
  },
  {
    id: "road",
    guide: [
      ["Check first", "Drive only if it is safe and the seller allows it. If not, mark Couldn't drive and say why."],
      ["Conduct a short road test", "Steering, braking, shifting, noises and warning lights."],
      ["Record your findings", "Mark OK, Issue or Couldn't drive, then add your notes."],
    ],
    n: 8,
    name: "Road test",
    purpose: "Drive it, if it is safe and the seller allows it.",
    cover: ["Steering and braking", "Shifting", "Noises and warning lights"],
    how: "note",
    note: "If you could not drive it, say why.",
  },
  {
    id: "narrative",
    guide: [
      ["Overview", "Provide your inspection overview and any additional thoughts."],
      ["Other items", "Anything that did not fit a section: tap Add another item, name it, then mark it [[ok]] or [[issue]]."],
      ["Conditions", "The weather and lighting during the inspection, since both affect what the photos can show."],
    ],
    n: 9,
    name: "Inspector overview",
    purpose: "Your overview of the inspection, plus anything that did not fit a section.",
    cover: ["Your overall assessment", "Anything that did not fit a section"],
    how: "note",
  },
  {
    id: "review",
    guide: [
      ["Check the gaps", "Give each one a reason."],
      ["Confirm", "That you inspected the vehicle in person."],
      ["Submit", "Inspectd builds the condition report from here."],
    ],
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
  loop: [["Shoot", "In your own order"], ["Tag it", "No issue or Issue"], ["Say or type what it is", "Part, problem and how bad"]],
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
  if (shot.kind === "keys") return KEY_SHOTS;
  if (shot.kind === "tread") return TREAD_SHOTS;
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
