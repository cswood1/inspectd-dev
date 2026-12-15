/*
 * Demo photos live in public/capture-mocks/.
 * Each slot points at a file from the supplied set. The 12 doors-closed
 * angles are not listed: they keep the outline art in outlines12.json.
 */

export const MOCK_ROOT = "/capture-mocks";
export const PLACEHOLDER = `${MOCK_ROOT}/placeholder.svg`;

const shot = (file, caption) => ({ file, caption });

export const CAPTURE_FILES = {
  /* 1 · Vehicle ID */
  "id-vin": shot("s1-vin-plate.jpg", "VIN plate at the base of the windshield"),
  "id-jamb": shot("s1-door-sticker.jpg", "Door jamb certification and tire pressure sticker"),
  "id-odo": shot("s1-odometer.jpg", "Odometer at key-on showing 48,113 mi"),
  "w-fl": shot("s4-wheel-tire.jpg", "Front wheel and tire, full wheel in frame"),
  "w-fr": shot("s4-wheel-tire.jpg", "Front wheel and tire, full wheel in frame"),
  "w-rl": shot("s4-wheel-tire.jpg", "Front wheel and tire, full wheel in frame"),
  "w-rr": shot("s4-wheel-tire.jpg", "Front wheel and tire, full wheel in frame"),

  /* 2 · Cold start */
  dash: shot("s2-dash-warning-lights.jpg", "Instrument cluster at key-on with warning lights lit"),
  "idle-photo": shot("s2-exhaust-cold-start.jpg", "Exhaust tailpipe with light vapor at cold start"),
  obd: shot("s2-obd-scanner.jpg", "OBD-II scanner showing no codes found"),
  volts: shot("s2-battery-multimeter.jpg", "Multimeter on the battery reading 12.6 V"),

  /* 3 · Exterior */
  "ext-Hood": shot("s3-hood.jpg", "Hood from the front, clean paint"),
  "ext-Roof": shot("s3-hood.jpg", "Hood from the front, clean paint"),
  "ext-Front bumper": shot("s3-front-left.jpg", "Front-left three-quarter view of the silver SUV on the suburban street"),
  "ext-Rear bumper": shot("s3-rear-quarter.jpg", "Rear three-quarter view showing hatch and rear bumper"),
  "ext-Driver front fender": shot("s3-front-left.jpg", "Front-left three-quarter view of the silver SUV on the suburban street"),
  "ext-Passenger front fender": shot("s3-front-left.jpg", "Front-left three-quarter view of the silver SUV on the suburban street"),
  "ext-Driver doors": shot("s3-door-panel.jpg", "Driver door panel and handle, clean paint"),
  "ext-Passenger doors": shot("s3-door-panel.jpg", "Driver door panel and handle, clean paint"),
  "ext-Driver quarter": shot("s3-rear-quarter.jpg", "Rear three-quarter view showing hatch and rear bumper"),
  "ext-Passenger quarter": shot("s3-rear-quarter.jpg", "Rear three-quarter view showing hatch and rear bumper"),
  "ext-Windshield": shot("s8-windshield-road.jpg", "View through the windshield on a suburban road"),
  "ext-Rear glass": shot("s3-rear-quarter.jpg", "Rear three-quarter view showing hatch and rear bumper"),
  "ext-Side glass": shot("s3-door-panel.jpg", "Driver door panel and handle, clean paint"),
  "ext-Headlights": shot("s3-headlight.jpg", "Front left headlight lens, clean"),
  "ext-Taillights": shot("s3-rear-quarter.jpg", "Rear three-quarter view showing hatch and rear bumper"),
  "ext-Driver mirror": shot("s3-side-mirror.jpg", "Driver side mirror"),
  "ext-Passenger mirror": shot("s3-side-mirror.jpg", "Driver side mirror"),
  "ext-Grille and trim": shot("s3-front-left.jpg", "Front-left three-quarter view of the silver SUV on the suburban street"),

  /* 4 · Tires and brakes */
  "side-Front left": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "side-Front right": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "side-Rear left": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "side-Rear right": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "dot-Front left": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "dot-Front right": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "dot-Rear left": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "dot-Rear right": shot("s4-tire-sidewall.jpg", "Tire sidewall showing size 225/60R17 99H"),
  "brake-Front left": shot("s4-brake-rotor.jpg", "Brake rotor and caliper seen through the wheel spokes"),
  "brake-Front right": shot("s4-brake-rotor.jpg", "Brake rotor and caliper seen through the wheel spokes"),
  "brake-Rear left": shot("s4-brake-rotor.jpg", "Brake rotor and caliper seen through the wheel spokes"),
  "brake-Rear right": shot("s4-brake-rotor.jpg", "Brake rotor and caliper seen through the wheel spokes"),
  spare: shot("s4-wheel-tire.jpg", "Front wheel and tire, full wheel in frame"),

  /* 5 · Under hood */
  "hood-Bay overview": shot("s5-engine-bay.jpg", "Engine bay overview with the hood open"),
  "hood-Oil": shot("s5-oil-dipstick.jpg", "Oil dipstick showing clean oil"),
  "hood-Coolant": shot("s5-coolant-reservoir.jpg", "Coolant reservoir with level visible"),
  "hood-Brake fluid": shot("s5-coolant-reservoir.jpg", "Coolant reservoir with level visible"),
  "hood-Battery date": shot("s5-battery.jpg", "Battery with date sticker 10/26"),
  "hood-Belts and hoses": shot("s5-belts-hoses.jpg", "Serpentine belt, pulleys and hoses"),
  "hood-Oil cap underside": shot("s5-oil-dipstick.jpg", "Oil dipstick showing clean oil"),

  /* 6 · Interior */
  "int-Dash": shot("s6-dashboard.jpg", "Dashboard and center touchscreen"),
  "int-Front seats": shot("s6-front-seats.jpg", "Front seats from the open driver door"),
  "int-Rear seats": shot("s6-front-seats.jpg", "Front seats from the open driver door"),
  "int-Cargo": shot("s6-cargo-area.jpg", "Cargo area with the rear hatch open"),
  "int-Headliner": shot("s6-dashboard.jpg", "Dashboard and center touchscreen"),

  /* 7 · Underbody */
  "ub-Front": shot("s7-suspension.jpg", "Front suspension strut, control arm and CV axle"),
  "ub-Rear": shot("s7-exhaust-underside.jpg", "Exhaust pipe and muffler underneath"),
  "ub-Driver side": shot("s7-undercarriage.jpg", "Undercarriage from the side: exhaust, suspension and wheel"),
  "ub-Passenger side": shot("s7-frame-rail.jpg", "Frame rail and floor pan underneath, clean"),

  /* 8 · Road test */
  "obd-warm": shot("s8-cluster-driving.jpg", "Instrument cluster while driving"),

  /* Findings */
  "issue-door-scratch": shot("issue-door-scratch.jpg", "Scratch on the front door panel"),
  "issue-bumper-scuff": shot("issue-rear-bumper-scuff.jpg", "Small scuff and scrape on the rear bumper corner"),
  "issue-windshield-crack": shot("issue-windshield-crack.jpg", "Stone chip with spreading cracks in the windshield"),
  "issue-seat-stain": shot("issue-seat-stain.jpg", "Dark stain on the cloth driver seat"),
  "issue-worn-tire": shot("issue-worn-tire-edge.jpg", "Tire with wear and cracking on the outer shoulder"),
  "issue-oil-seep": shot("issue-oil-seep.jpg", "Oil seep and grime around the valve cover"),
  "issue-curb-rash": shot("issue-curb-rash-wheel.jpg", "Curb rash and scrapes on the wheel and tire edge"),
  "issue-chipped-headlight": shot("issue-chipped-headlight.jpg", "Small chip and crack in the headlight lens"),
};

export function mockPath(id) {
  const row = CAPTURE_FILES[id];
  return row ? `${MOCK_ROOT}/${row.file}` : "";
}

export function captionFor(id) {
  return CAPTURE_FILES[id]?.caption || "";
}

export function issueExampleFor(shot) {
  const id = shot?.id || "";
  const label = `${shot?.caption || ""} ${shot?.label || ""} ${shot?.t || ""} ${id}`;
  if (id.startsWith("w-") || /curb/i.test(label)) return "issue-curb-rash";
  if (id === "ext-Headlights" || /headlight/i.test(label)) return "issue-chipped-headlight";
  if (/bumper/i.test(label)) return "issue-bumper-scuff";
  if (/glass|windshield/i.test(label)) return "issue-windshield-crack";
  if (id.startsWith("int-") || /seat/i.test(label)) return "issue-seat-stain";
  if (id.startsWith("hood-") || id.startsWith("ub-") || id === "volts") return "issue-oil-seep";
  if (id.startsWith("side-") || id.startsWith("dot-") || id.startsWith("brake-") || id === "spare") return "issue-worn-tire";
  if (id === "id-jamb" || /door/i.test(label)) return "issue-door-scratch";
  return "issue-door-scratch";
}

const LINES = {
  "id-vin": "VIN plate is readable and matches the job.",
  "id-jamb": "Door sticker is in place. The codes are readable.",
  "id-odo": "Odometer is on and the digits are steady.",
  dash: "Warning lights are on with the key. Engine is not started.",
  "idle-photo": "Engine is idling. The tailpipe shows a little vapor.",
  obd: "Scanner screen is in frame. Codes were not cleared.",
  volts: "Rest voltage, then charging voltage at idle.",
  "obd-warm": "Cluster is steady while the car is moving.",
  spare: "Spare is in its well.",
  overview: "Started and idled normally. Nothing else to add from the visit.",
  road: "Steering, braking, and shifting felt normal. No unusual noises.",
};

export function cannedLine(id, label = "This item") {
  if (LINES[id]) return LINES[id];
  if (id?.startsWith("c-")) return "Whole car is in frame. Doors are closed.";
  if (id?.startsWith("w-")) return "Full wheel and tire are in the ring.";
  if (id?.startsWith("ext-")) return `${label} is in frame. Paint matches the panels around it.`;
  if (id?.startsWith("side-")) return "Brand and size are readable on the sidewall.";
  if (id?.startsWith("dot-")) return "DOT date code is readable on the sidewall.";
  if (id?.startsWith("brake-")) return "Rotor and caliper are visible through the spokes.";
  if (id?.startsWith("hood-")) return `${label} is in frame under the hood.`;
  if (id?.startsWith("int-")) return `${label} is shown wide enough to judge the condition.`;
  if (id?.startsWith("ub-")) return `${label} of the underbody is lit and in frame.`;
  if (id?.startsWith("tread-")) return "Tread reading is entered for this corner.";
  if (id?.startsWith("issue-")) return captionFor(id) || `${label}. Sample note for this item.`;
  return `${label}. Sample note for this item.`;
}

export async function loadMockBlob(id) {
  const url = mockPath(id);
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (res.ok) {
      const blob = await res.blob();
      if (blob.size) return blob;
    }
  } catch {
    /* The slot file is not in the folder yet. */
  }
  const fallback = await fetch(PLACEHOLDER);
  if (!fallback.ok) return null;
  return fallback.blob();
}
