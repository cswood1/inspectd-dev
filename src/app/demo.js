/* The shareable click-through demo. Built with VITE_CAPTURE_DEMO=1 (npm run build:demo), it never asks
   for the camera or the microphone. The shutter drops in a simple drawn stand-in for the shot (the VIN
   plate, door sticker, odometer, keys, the guided outline of the car or wheel, a tread gauge, or a plain
   sample card), and Hold to talk types a sample note word by word, as live transcription would. */
import { JOB, overlayFor } from "./model.js";

export const DEMO = import.meta.env.VITE_CAPTURE_DEMO === "1";

const W = 1200;
const H = 800;
const svg = (body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
  `<defs>${defs}</defs>${body}</svg>`;
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const FONT = "font-family='Inter, system-ui, sans-serif'";
const MONO = "font-family='ui-monospace, Menlo, monospace'";

/* A plain card for photos with no drawing of their own. */
function card(title, sub) {
  return svg(
    `<rect width="${W}" height="${H}" fill="url(#g)"/>` +
      `<rect x="420" y="250" width="360" height="240" rx="28" fill="none" stroke="#94a3b8" stroke-width="10"/>` +
      `<circle cx="600" cy="370" r="62" fill="none" stroke="#94a3b8" stroke-width="10"/>` +
      `<rect x="470" y="222" width="110" height="40" rx="12" fill="#94a3b8"/>` +
      `<text x="600" y="590" text-anchor="middle" ${FONT} font-size="44" font-weight="700" fill="#334155">${esc(title)}</text>` +
      `<text x="600" y="645" text-anchor="middle" ${FONT} font-size="30" fill="#64748b">${esc(sub)}</text>`,
    `<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef2f7"/><stop offset="1" stop-color="#d9e1ea"/></linearGradient>`,
  );
}

/* The car at this angle, drawn from the walk-around outline: a dark gray SUV in a parking lot. In the
   viewfinder it sits a little off the outline (offset), so it is clear the car is lined up to the guide;
   the saved shot is the car itself. The frame matches the landscape overlay's. */
function car(angle, offset = false) {
  const { body, detail } = overlayFor(angle, JOB.body);
  const shift = offset ? `translate(170 291) scale(0.93) translate(-195 -285)` : "";
  const stalls = Array.from({ length: 11 }, (_, i) => `<path d="M${-200 + i * 80},500 L${-150 + i * 80},350" stroke="#e5e7eb" stroke-width="2.2" opacity="0.8"/>`).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="1062" height="696" viewBox="-95 100 580 370" preserveAspectRatio="xMidYMid slice">` +
    `<defs>` +
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcd3ea"/><stop offset="1" stop-color="#e8eef5"/></linearGradient>` +
    `<linearGradient id="lot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b939e"/><stop offset="1" stop-color="#6b7380"/></linearGradient>` +
    `<linearGradient id="paint" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b8696"/><stop offset="0.45" stop-color="#4b5563"/><stop offset="1" stop-color="#2b323c"/></linearGradient>` +
    `<radialGradient id="shade" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#1f2937" stop-opacity="0.55"/><stop offset="1" stop-color="#1f2937" stop-opacity="0"/></radialGradient>` +
    `</defs>` +
    `<rect x="-200" y="0" width="800" height="360" fill="url(#sky)"/>` +
    `<rect x="-200" y="236" width="800" height="10" fill="#a7b3a1" opacity="0.7"/>` +
    `<rect x="-200" y="246" width="800" height="300" fill="url(#lot)"/>` +
    stalls +
    `<g transform="${shift}">` +
    `<ellipse cx="195" cy="${offset ? 380 : 378}" rx="150" ry="12" fill="url(#shade)"/>` +
    `<path d="${body}" fill="url(#paint)" stroke="#111827" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="${detail}" fill="#111827" fill-opacity="0.55" fill-rule="evenodd" stroke="#cbd5e1" stroke-width="0.9" stroke-linejoin="round"/>` +
    `</g></svg>`
  );
}

function wheel() {
  const cx = 600, cy = 400;
  const spokes = Array.from({ length: 5 }, (_, i) => {
    const a = ((-90 + i * 72) * Math.PI) / 180;
    return `<line x1="${cx + 60 * Math.cos(a)}" y1="${cy + 60 * Math.sin(a)}" x2="${cx + 190 * Math.cos(a)}" y2="${cy + 190 * Math.sin(a)}" stroke="#94a3b8" stroke-width="34" stroke-linecap="round"/>`;
  }).join("");
  return svg(
    `<rect width="${W}" height="${H}" fill="#cbd5e1"/>` +
      `<path d="M${cx - 360},${cy + 40} A370,370 0 0,1 ${cx + 360},${cy + 40} L${W},${cy + 40} L${W},0 L0,0 L0,${cy + 40} Z" fill="#556274"/>` +
      `<rect x="0" y="${cy + 300}" width="${W}" height="${H}" fill="#9aa5b1"/>` +
      `<circle cx="${cx}" cy="${cy}" r="320" fill="#1f2937"/>` +
      `<circle cx="${cx}" cy="${cy}" r="215" fill="#475569"/>` +
      spokes +
      `<circle cx="${cx}" cy="${cy}" r="62" fill="#64748b"/>`,
  );
}

function tread() {
  const ribs = Array.from({ length: 6 }, (_, i) => `<rect x="${140 + i * 160}" y="0" width="70" height="${H}" fill="#111827"/>`).join("");
  return svg(
    `<rect width="${W}" height="${H}" fill="#273140"/>` +
      ribs +
      `<rect x="520" y="140" width="160" height="420" rx="20" fill="#e5e7eb" stroke="#475569" stroke-width="6"/>` +
      `<rect x="585" y="560" width="30" height="120" fill="#cbd5e1"/>` +
      `<text x="600" y="300" text-anchor="middle" ${MONO} font-size="64" font-weight="700" fill="#0f172a">6/32</text>` +
      `<text x="600" y="360" text-anchor="middle" ${FONT} font-size="26" fill="#475569">inch</text>`,
  );
}

function vinPlate() {
  const bars = Array.from({ length: 46 }, (_, i) => `<rect x="${260 + i * 15}" y="470" width="${i % 3 ? 6 : 10}" height="80" fill="#0f172a"/>`).join("");
  return svg(
    `<rect width="${W}" height="${H}" fill="#1e293b"/><g transform="translate(600 400) scale(0.6) translate(-600 -420)">` +
      `<rect x="200" y="250" width="800" height="340" rx="18" fill="#cbd5e1" stroke="#64748b" stroke-width="6"/>` +
      `<text x="600" y="340" text-anchor="middle" ${FONT} font-size="34" font-weight="700" fill="#334155">VEHICLE IDENTIFICATION NUMBER</text>` +
      `<text x="600" y="430" text-anchor="middle" ${MONO} font-size="62" font-weight="700" fill="#0f172a">${esc(JOB.vin)}</text>` +
      bars +
      `</g>`,
  );
}

function doorSticker() {
  const rows = [
    ["MFD BY", "SUBARU CORPORATION"],
    ["DATE", "02/18"],
    ["GVWR", "4385 LB"],
    ["FRONT GAWR", "2370 LB"],
    ["REAR GAWR", "2205 LB"],
    ["TIRES", "225/60R17 98H"],
    ["COLD PRESSURE", "F 33 PSI  R 32 PSI"],
  ]
    .map(([k, v], i) => `<text x="230" y="${255 + i * 50}" ${FONT} font-size="30" fill="#475569">${k}</text><text x="560" y="${255 + i * 50}" ${MONO} font-size="30" font-weight="700" fill="#0f172a">${v}</text>`)
    .join("");
  return svg(
    `<rect width="${W}" height="${H}" fill="#3b4656"/><g transform="translate(600 400) scale(0.6) translate(-600 -420)">` +
      `<rect x="180" y="160" width="840" height="520" rx="14" fill="#f8fafc" stroke="#94a3b8" stroke-width="4"/>` +
      `<rect x="180" y="160" width="840" height="50" rx="14" fill="#e2e8f0"/>` +
      `<text x="600" y="196" text-anchor="middle" ${FONT} font-size="28" font-weight="700" fill="#334155">VEHICLE INFORMATION</text>` +
      rows +
      `<text x="230" y="640" ${MONO} font-size="34" font-weight="700" fill="#0f172a">VIN ${esc(JOB.vin)}</text></g>`,
  );
}

function odometer() {
  const gauge = (cx) =>
    `<circle cx="${cx}" cy="360" r="190" fill="none" stroke="#334155" stroke-width="16"/>` +
    Array.from({ length: 9 }, (_, i) => {
      const a = ((140 + i * 32.5) * Math.PI) / 180;
      return `<line x1="${cx + 150 * Math.cos(a)}" y1="${360 + 150 * Math.sin(a)}" x2="${cx + 175 * Math.cos(a)}" y2="${360 + 175 * Math.sin(a)}" stroke="#e2e8f0" stroke-width="6"/>`;
    }).join("") +
    `<line x1="${cx}" y1="360" x2="${cx - 110}" y2="440" stroke="#f97316" stroke-width="8" stroke-linecap="round"/>`;
  return svg(
    `<rect width="${W}" height="${H}" fill="#0b1220"/>` +
      gauge(330) +
      gauge(870) +
      `<rect x="440" y="560" width="320" height="90" rx="14" fill="#111827" stroke="#334155" stroke-width="4"/>` +
      `<text x="600" y="622" text-anchor="middle" ${MONO} font-size="48" font-weight="700" fill="#e2e8f0">${esc((JOB.miles || "").replace(" mi", ""))}</text>` +
      `<text x="600" y="690" text-anchor="middle" ${FONT} font-size="26" fill="#94a3b8">ODO mi</text>`,
  );
}

function keys() {
  const fob = (x, rot) =>
    `<g transform="rotate(${rot} ${x} 400)">` +
    `<rect x="${x - 70}" y="250" width="140" height="210" rx="56" fill="#111827"/>` +
    `<circle cx="${x}" cy="315" r="20" fill="#374151"/><circle cx="${x}" cy="375" r="20" fill="#374151"/>` +
    `<rect x="${x - 16}" y="460" width="32" height="200" rx="6" fill="#cbd5e1"/>` +
    `<path d="M${x + 16},500 l20,10 l-20,10 l20,10 l-20,10 l20,10 l-20,10" fill="none" stroke="#cbd5e1" stroke-width="8"/>` +
    `</g>`;
  return svg(`<rect width="${W}" height="${H}" fill="#5b6472"/>` + fob(470, -12) + fob(740, 10));
}

const SECTION_NAMES = { exterior: "Exterior", tires: "Wheels, tires and brakes", hood: "Under the hood", interior: "Interior", underbody: "Underbody" };

function drawingFor(shotKey = "") {
  if (shotKey === "id-vin") return vinPlate();
  if (shotKey === "id-jamb") return doorSticker();
  if (shotKey === "id-odo") return odometer();
  if (shotKey === "keys") return keys();
  if (/^c-\d+$/.test(shotKey)) {
    const shotIndex = Number(shotKey.slice(2));
    const angles = [0, -45, -90, -135, 180, 135, 90, 45];
    return car(angles[shotIndex] ?? 0);
  }
  if (shotKey.startsWith("w-")) return wheel();
  if (shotKey.startsWith("t-")) return tread();
  const loop = shotKey.match(/^(exterior|tires|hood|interior|underbody)-loop$/);
  if (loop) {
    const list = SUBJECTS[loop[1]];
    const n = shown[loop[1]] === undefined ? 0 : shown[loop[1]] + 1;
    shown[loop[1]] = n;
    return card(list[n % list.length][0], `Sample photo · ${SECTION_NAMES[loop[1]]}`);
  }
  if (shotKey === "cold-cam") return card("Sample photo", "Dash at start-up");
  if (shotKey === "obd-cam") return card("Sample photo", "OBD scanner");
  if (shotKey === "road-cam") return card("Sample photo", "Road test");
  return card("Sample photo", "");
}

/* What the viewfinder shows before the shutter, as an image address: for the walk-around, the car a
   little off the outline; for other guided shots, the same drawing as the photo. */
export function demoSceneUrl(shotKey = "") {
  let drawing;
  if (/^c-\d+$/.test(shotKey)) {
    const angles = [0, -45, -90, -135, 180, 135, 90, 45];
    drawing = car(angles[Number(shotKey.slice(2))] ?? 0, true);
  } else drawing = drawingFor(shotKey);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawing)}`;
}

/* The stand-in for this shot, as an image file. */
export function demoPhotoBlob(shotKey) {
  return new Blob([drawingFor(shotKey)], { type: "image/svg+xml" });
}

/* What each free photo shows, by section, in turn: the card names it, and the sample caption matches,
   as a part for No issue or as part, problem and severity for Issue. */
const SUBJECTS = {
  exterior: [
    ["Driver front door", "Driver front door, door ding, minor"],
    ["Rear bumper", "Rear bumper, scuff on the lower edge, minor"],
    ["Hood", "Hood, rock chips at the leading edge, minor"],
    ["Windshield", "Windshield, star chip on the passenger side, moderate"],
    ["Passenger quarter panel", "Passenger quarter panel, scratch through the clear coat, minor"],
    ["Tail lamp", "Driver tail lamp, cracked lens, moderate"],
    ["Rear hatch", "Rear hatch, panel gap wider on the driver side, moderate"],
    ["Driver mirror", "Driver mirror, scuffed housing, minor"],
  ],
  tires: [
    ["Driver front brake through the spokes", "Driver front brake, rotor lip, moderate"],
    ["Driver front wheel", "Driver front wheel, curb rash on the rim, minor"],
    ["Passenger rear sidewall", "Passenger rear sidewall, scuff, minor"],
    ["Spare tire", "Spare tire, low pressure, minor"],
  ],
  hood: [
    ["Engine bay", "Engine bay, dirty and dusty, minor"],
    ["Oil dipstick", "Oil dipstick, oil dark and due for a change, minor"],
    ["Coolant reservoir", "Coolant reservoir, level below minimum, moderate"],
    ["Battery", "Battery terminals, corrosion, minor"],
    ["Valve cover", "Valve cover, light oil seep at the gasket, moderate"],
    ["Serpentine belt", "Serpentine belt, cracking, moderate"],
  ],
  interior: [
    ["Driver seat", "Driver seat bolster, wear in the leather, minor"],
    ["Rear seats", "Rear seat, stain on the cushion, minor"],
    ["Headliner", "Headliner, sagging at the rear, minor"],
    ["Dash and cluster", "Dash, crack near the vent, minor"],
    ["Cargo area", "Cargo area, torn carpet, minor"],
    ["Center console", "Center console lid, scratched, minor"],
    ["Driver door panel", "Driver door panel, scuffed trim, minor"],
  ],
  underbody: [
    ["Front underbody", "Front splash shield, cracked, minor"],
    ["Rear subframe", "Rear subframe, surface rust, minor"],
    ["Exhaust", "Exhaust hanger, rusted, minor"],
    ["Driver side rocker", "Driver rocker, scraped, minor"],
    ["Rear differential", "Rear differential, light seep, moderate"],
  ],
};
const shown = {};

export function demoScript(targetId = "", hint = "") {
  const [section, status] = hint.split(":");
  if (SUBJECTS[section]) {
    // The caption matches the last photo drawn for this section.
    const list = SUBJECTS[section];
    const [part, issue] = list[(shown[section] || 0) % list.length];
    return status === "issue" ? issue : part;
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
