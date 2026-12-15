/* Swap this for the hosted Cold Start sample report. No report payload lives in the app. */
export const SAMPLE_REPORT_URL = "https://www.inspectd.com/report/partner/coldstart/0478d0ec97b23857f015d67e4220c06ad1c54d6c81a1457a19ce7d5dfa5352a3";

const photo = (id, t, hint) => ({ id, kind: "photo", t, hint });
const check = (id, t, prompt) => ({ id, kind: "check", t, prompt });

export const FLOW = {
  cold: {
    title: "Cold start and functions",
    photos: [
      photo("dash", "Dash, key on", "Warning lights on. Do not start it yet."),
      photo("idle-photo", "Idle photo", "Engine running. Keep the dash in frame."),
      photo("obd", "OBD scanner", "Photo of the scanner screen. Do not clear codes."),
      photo("volts", "Battery voltage", "Key-on rest, then charging at idle."),
    ],
    checks: [
      check("start", "Cold start", "Engine cold. Start it and listen for how it starts."),
      check("exhaust", "Exhaust, first minute", "Smoke, smell, and noise in the first minute."),
      check("idle", "Idle", "Idle quality and any noises."),
      check("ac", "A/C and heat", "Run it cold, then hot. Feel the vents."),
      check("win", "Windows", "Run each window down and up."),
      check("lock", "Locks", "Lock and unlock from the switch."),
      check("mir", "Mirrors", "Move each mirror with the switch."),
      check("wip", "Wipers", "Every speed, then the washers."),
      check("lights", "Lights", "Headlights, signals, brake, reverse, and hazards."),
      check("horn", "Horn", "Press it once."),
      check("audio", "Screen and audio", "Turn on the screen, radio, and speakers."),
      check("seats", "Seats", "Adjust the seats and try the seat heat."),
    ],
  },
  ext: {
    title: "Exterior",
    photos: [
      "Hood", "Roof", "Front bumper", "Rear bumper", "Driver front fender", "Passenger front fender",
      "Driver doors", "Passenger doors", "Driver quarter", "Passenger quarter", "Windshield", "Rear glass",
      "Side glass", "Headlights", "Taillights", "Driver mirror", "Passenger mirror", "Grille and trim",
    ].map((t) => photo(`ext-${t}`, t, "Close-up. Fill the frame with this part.")),
    checks: [],
  },
  tires: {
    title: "Tires, wheels and brakes",
    photos: ["Front left", "Front right", "Rear left", "Rear right"].flatMap((corner) => [
      photo(`side-${corner}`, `${corner} sidewall`, "Brand and size on the sidewall."),
      photo(`dot-${corner}`, `${corner} DOT date`, "The DOT date code on the sidewall."),
      photo(`brake-${corner}`, `${corner} brakes`, "Rotor and caliper through the spokes."),
    ]).concat([photo("spare", "Spare tire", "Spare, or where the spare would be.")]),
    checks: [check("spare-there", "Spare", "Present, missing, or not on this vehicle.")],
    tread: ["Front left", "Front right", "Rear left", "Rear right"],
  },
  hood: {
    title: "Under hood",
    photos: ["Bay overview", "Oil", "Coolant", "Brake fluid", "Battery date", "Belts and hoses", "Oil cap underside"].map((t) =>
      photo(`hood-${t}`, t, "Close-up under the hood."),
    ),
    checks: [check("leaks", "Leaks", "Any fresh leak under the hood.")],
  },
  int: {
    title: "Interior condition",
    photos: ["Dash", "Front seats", "Rear seats", "Cargo", "Headliner"].map((t) =>
      photo(`int-${t}`, t, "Wide enough to show the area."),
    ),
    checks: [
      check("odor", "Odor", "Smoke, mildew, or pet smell."),
      check("flood", "Flood signs", "Damp carpet, silt, or rust on the seat rails."),
    ],
  },
  under: {
    title: "Underbody",
    photos: ["Front", "Rear", "Driver side", "Passenger side"].map((t) =>
      photo(`ub-${t}`, t, "Flashlight on. Frame and exhaust in frame."),
    ),
    checks: [
      check("frame", "Frame", "Rails, welds, and prior repair."),
      check("rust", "Rust", "Scale or holes, not light surface rust only."),
      check("ubleak", "Leaks", "Fresh drips under the car."),
      check("susp", "Suspension", "Boots, bushings, and shocks."),
      check("exh", "Exhaust", "Hangers, leaks, and contact."),
    ],
  },
  drive: {
    title: "Road test and after-drive",
    photos: [
      photo("obd-warm", "Warm OBD scan", "Second scan. Do not clear codes."),
    ],
    checks: [
      check("warm-idle", "Warm idle", "Idle, fan, and warning lights after the drive."),
      check("drips", "Fresh drips or smoke", "Look under the car and at the exhaust."),
    ],
    road: ["Steering", "Braking", "Shifting", "Noises"],
  },
};

export function emptyBag() {
  return {
    photos: {},
    checks: {},
    notes: {},
    findings: [],
    captions: {},
    tread: {},
    roadTaps: {},
    roadSummary: "",
    cantDrive: "",
    overview: "",
    attested: false,
    submitted: false,
    retakeFlag: true,
  };
}

export function itemsOf(sectionId) {
  const block = FLOW[sectionId];
  if (!block) return [];
  const items = [...block.photos, ...block.checks];
  (block.tread || []).forEach((corner) => items.push({ id: `tread-${corner}`, kind: "tread", t: `Tread · ${corner}`, corner }));
  return items;
}

export function stillNeeded(bag) {
  const lines = [];
  for (const [sectionId, block] of Object.entries(FLOW)) {
    for (const item of itemsOf(sectionId)) {
      if (item.kind === "photo" && !bag.photos[item.id]) lines.push({ sectionId, item, label: `${block.title} · ${item.t}` });
      if (item.kind === "check" && !bag.checks[item.id]) lines.push({ sectionId, item, label: `${block.title} · ${item.t}` });
      if (item.kind === "tread" && !bag.tread[item.id]) lines.push({ sectionId, item, label: `${block.title} · ${item.t}` });
    }
    if (sectionId === "drive" && !bag.cantDrive && !bag.roadSummary) {
      lines.push({ sectionId, item: { id: "road", kind: "road", t: "Road test" }, label: "Road test and after-drive · Road test" });
    }
  }
  return lines;
}

export function laterCount(bag) {
  let n = Object.keys(bag.photos).length + Object.keys(bag.checks).length + Object.keys(bag.tread).length;
  if (bag.roadSummary || bag.cantDrive) n += 1;
  return n;
}

export const ISSUE_LINE = "Small scuff, about two inches. Paint is still intact.";
export const ROAD_LINE = "Steering, braking, and shifting felt normal. No unusual noises.";
export const OVERVIEW_LINE = "Started and idled normally. Nothing else to add from the visit.";
