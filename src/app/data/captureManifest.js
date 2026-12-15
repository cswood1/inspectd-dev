/*
 * One folder for the demo photos: public/capture-mocks/.
 * Drop a file under the name below and that slot (or finding) shows it.
 * Until the file is there, the app uses placeholder.svg, and the 12
 * doors-closed angles keep the outline art already in outlines12.json.
 */

export const MOCK_ROOT = "/capture-mocks";
export const PLACEHOLDER = `${MOCK_ROOT}/placeholder.svg`;

const file = (name) => name;

export const CAPTURE_FILES = {
  /* 1 · Vehicle ID and 360. Angles c-0…c-11 are optional replacements for the outlines. */
  "id-vin": file("id-vin.webp"),
  "id-jamb": file("id-sticker.webp"),
  "id-odo": file("id-odo.webp"),
  "w-fl": file("wheel.webp"),
  "w-fr": file("wheel.webp"),
  "w-rl": file("wheel.webp"),
  "w-rr": file("wheel.webp"),
  "c-0": file("c-0.webp"),
  "c-1": file("c-1.webp"),
  "c-2": file("c-2.webp"),
  "c-3": file("c-3.webp"),
  "c-4": file("c-4.webp"),
  "c-5": file("c-5.webp"),
  "c-6": file("c-6.webp"),
  "c-7": file("c-7.webp"),
  "c-8": file("c-8.webp"),
  "c-9": file("c-9.webp"),
  "c-10": file("c-10.webp"),
  "c-11": file("c-11.webp"),

  /* 2 · Cold start and functions */
  dash: file("cold-dash.webp"),
  "idle-photo": file("cold-idle.webp"),
  obd: file("cold-obd.webp"),
  volts: file("cold-volts.webp"),

  /* 3 · Exterior. Several slots share one example photo. */
  "ext-Hood": file("ext-panel.webp"),
  "ext-Roof": file("ext-panel.webp"),
  "ext-Front bumper": file("ext-bumper.webp"),
  "ext-Rear bumper": file("ext-bumper.webp"),
  "ext-Driver front fender": file("ext-panel.webp"),
  "ext-Passenger front fender": file("ext-panel.webp"),
  "ext-Driver doors": file("ext-panel.webp"),
  "ext-Passenger doors": file("ext-panel.webp"),
  "ext-Driver quarter": file("ext-panel.webp"),
  "ext-Passenger quarter": file("ext-panel.webp"),
  "ext-Windshield": file("ext-glass.webp"),
  "ext-Rear glass": file("ext-glass.webp"),
  "ext-Side glass": file("ext-glass.webp"),
  "ext-Headlights": file("ext-light.webp"),
  "ext-Taillights": file("ext-light.webp"),
  "ext-Driver mirror": file("ext-panel.webp"),
  "ext-Passenger mirror": file("ext-panel.webp"),
  "ext-Grille and trim": file("ext-panel.webp"),

  /* 4 · Tires, wheels and brakes */
  "side-Front left": file("tire-sidewall.webp"),
  "side-Front right": file("tire-sidewall.webp"),
  "side-Rear left": file("tire-sidewall.webp"),
  "side-Rear right": file("tire-sidewall.webp"),
  "dot-Front left": file("tire-dot.webp"),
  "dot-Front right": file("tire-dot.webp"),
  "dot-Rear left": file("tire-dot.webp"),
  "dot-Rear right": file("tire-dot.webp"),
  "brake-Front left": file("tire-brake.webp"),
  "brake-Front right": file("tire-brake.webp"),
  "brake-Rear left": file("tire-brake.webp"),
  "brake-Rear right": file("tire-brake.webp"),
  spare: file("tire-spare.webp"),

  /* 5 · Under hood */
  "hood-Bay overview": file("hood-bay.webp"),
  "hood-Oil": file("hood-fluids.webp"),
  "hood-Coolant": file("hood-fluids.webp"),
  "hood-Brake fluid": file("hood-fluids.webp"),
  "hood-Battery date": file("hood-battery.webp"),
  "hood-Belts and hoses": file("hood-belts.webp"),
  "hood-Oil cap underside": file("hood-fluids.webp"),

  /* 6 · Interior */
  "int-Dash": file("int-dash.webp"),
  "int-Front seats": file("int-seats.webp"),
  "int-Rear seats": file("int-rear.webp"),
  "int-Cargo": file("int-cargo.webp"),
  "int-Headliner": file("int-cargo.webp"),

  /* 7 · Underbody */
  "ub-Front": file("ub-front.webp"),
  "ub-Rear": file("ub-rear.webp"),
  "ub-Driver side": file("ub-driver.webp"),
  "ub-Passenger side": file("ub-passenger.webp"),

  /* 8 · Road test */
  "obd-warm": file("drive-obd.webp"),

  /* Finding examples */
  "issue-door-scratch": file("issue-door-scratch.webp"),
  "issue-bumper-dent": file("issue-bumper-dent.webp"),
  "issue-windshield-crack": file("issue-windshield-crack.webp"),
  "issue-seat-stain": file("issue-seat-stain.webp"),
  "issue-worn-tire": file("issue-worn-tire.webp"),
  "issue-oil-leak": file("issue-oil-leak.webp"),
};

export function mockPath(id) {
  const name = CAPTURE_FILES[id];
  return name ? `${MOCK_ROOT}/${name}` : PLACEHOLDER;
}

export function issueExampleFor(shot) {
  const id = shot?.id || "";
  const label = `${shot?.caption || ""} ${shot?.label || ""} ${shot?.t || ""}`;
  if (shot?.kind === "wheel" || id.startsWith("side-") || id.startsWith("dot-") || id === "spare") return "issue-worn-tire";
  if (/bumper/i.test(id) || /bumper/i.test(label)) return "issue-bumper-dent";
  if (/glass|windshield/i.test(id) || /glass|windshield/i.test(label)) return "issue-windshield-crack";
  if (id.startsWith("int-") || /seat/i.test(label)) return "issue-seat-stain";
  if (id.startsWith("hood-") || id.startsWith("ub-") || id === "volts") return "issue-oil-leak";
  if (id === "id-jamb" || /door/i.test(label)) return "issue-door-scratch";
  return "issue-door-scratch";
}

export async function loadMockBlob(id) {
  const url = mockPath(id);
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
  return fallback.blob();
}

const LINES = {
  "id-vin": "VIN plate is readable and matches the job.",
  "id-jamb": "Door sticker is in place. The codes are readable.",
  "id-odo": "Odometer is on and the digits are steady.",
  dash: "Warning lights are on with the key. Engine is not started.",
  "idle-photo": "Engine is idling. The dash stays in frame.",
  obd: "Scanner screen is in frame. Codes were not cleared.",
  volts: "Rest voltage, then charging voltage at idle.",
  "obd-warm": "Warm scan is in frame. Codes were not cleared.",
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
  return `${label}. Sample note for this item.`;
}
