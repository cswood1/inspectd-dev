/* The shareable click-through demo. Built with VITE_CAPTURE_DEMO=1 (npm run build:demo), it never asks
   for the camera or the microphone. The shutter drops in a simple drawn stand-in for the shot (the VIN
   plate, door sticker, odometer, keys, the guided outline of the car or wheel, a tread gauge, or a plain
   sample card), and Hold to talk types a sample note word by word, as live transcription would. */
import { ID_SHOTS, JOB, KEY_SHOTS, overlayFor } from "./model.js";

const ID_FRAMES = Object.fromEntries([...ID_SHOTS, ...KEY_SHOTS].map((shot) => [shot.id, shot.frame]));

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

/* Vehicle ID stand-ins are drawn on the viewfinder's own 390 x 520 grid, the same grid as the dotted
   box, so each subject sits centered in its box (a little crooked, as a real shot would be). */
const PW = 390;
const PH = 520;
const portrait = (body, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${PW * 2}" height="${PH * 2}" viewBox="0 0 ${PW} ${PH}" preserveAspectRatio="none">` +
  `<defs>${defs}<filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="1.5" dy="4" stdDeviation="3.5" flood-color="#000" flood-opacity="0.45"/></filter></defs>${body}</svg>`;
const centerOf = (frame) => [frame.x + frame.w / 2, frame.y + frame.h / 2];
const barcode = (x, y, w, h, seed = 7) => {
  let out = "";
  let at = x;
  let n = seed;
  while (at < x + w) {
    n = (n * 9301 + 49297) % 233280;
    const bar = 0.6 + (n % 4) * 0.55;
    out += `<rect x="${at.toFixed(2)}" y="${y}" width="${bar.toFixed(2)}" height="${h}" fill="#111"/>`;
    at += bar + 0.7 + ((n >> 3) % 3) * 0.5;
  }
  return out;
};

/* The VIN plate on the dash, seen through the windshield: textured dash, the glass's dotted frit band,
   and sky glare across the glass. */
function vinPlate() {
  const [cx, cy] = centerOf(ID_FRAMES["id-vin"]);
  const vents = Array.from({ length: 18 }, (_, i) => `<rect x="${40 + i * 17}" y="410" width="9" height="34" rx="3" fill="#0b0e12"/>`).join("");
  const frit = Array.from({ length: 4 }, (_, row) =>
    Array.from({ length: 50 }, (_, i) => `<circle cx="${i * 8 + (row % 2) * 4}" cy="${486 - row * 7}" r="${2.6 - row * 0.6}" fill="#05070a"/>`).join(""),
  ).join("");
  return portrait(
    `<rect width="${PW}" height="${PH}" fill="url(#dash)"/>` +
      `<rect width="${PW}" height="${PH}" fill="url(#grain)" opacity="0.6"/>` +
      `<path d="M0,120 C120,104 270,104 390,120 L390,0 L0,0 Z" fill="#0f1318"/>` +
      `<path d="M0,120 C120,104 270,104 390,120" fill="none" stroke="#2c333d" stroke-width="2"/>` +
      vents +
      `<rect x="0" y="490" width="${PW}" height="30" fill="#05070a"/>` +
      frit +
      `<g transform="translate(${cx} ${cy}) rotate(-3.5)" filter="url(#sh)">` +
      `<rect x="-128" y="-40" width="256" height="80" rx="5" fill="url(#alu)" stroke="#6b7684" stroke-width="1.2"/>` +
      `<rect x="-122" y="-34" width="244" height="68" rx="3" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="0.8"/>` +
      `<circle cx="-116" cy="0" r="3.4" fill="#8a94a1" stroke="#5c6672" stroke-width="0.8"/><circle cx="116" cy="0" r="3.4" fill="#8a94a1" stroke="#5c6672" stroke-width="0.8"/>` +
      `<text x="1" y="-4" text-anchor="middle" ${MONO} font-size="17.5" font-weight="700" letter-spacing="1.4" fill="#f3f5f7">${esc(JOB.vin)}</text>` +
      `<text x="0" y="-5" text-anchor="middle" ${MONO} font-size="17.5" font-weight="700" letter-spacing="1.4" fill="#2a3038">${esc(JOB.vin)}</text>` +
      `<g transform="translate(-96 8)">${barcode(0, 0, 192, 20, 11)}</g>` +
      `</g>` +
      `<path d="M-20,0 L120,0 L-20,330 Z" fill="#fff" opacity="0.07"/>` +
      `<path d="M210,0 L300,0 L130,520 L60,520 Z" fill="#fff" opacity="0.06"/>` +
      `<path d="M330,0 L350,0 L190,520 L176,520 Z" fill="#fff" opacity="0.08"/>`,
    `<linearGradient id="dash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#262c35"/><stop offset="0.6" stop-color="#1b2028"/><stop offset="1" stop-color="#12161c"/></linearGradient>` +
      `<pattern id="grain" width="3" height="3" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.55" fill="#3a424e"/><circle cx="2.4" cy="2.2" r="0.4" fill="#0d1014"/></pattern>` +
      `<linearGradient id="alu" x1="0" y1="0" x2="0.15" y2="1"><stop offset="0" stop-color="#e7ebef"/><stop offset="0.5" stop-color="#c3cad2"/><stop offset="1" stop-color="#a3acb7"/></linearGradient>`,
  );
}

/* The door jamb sticker on the painted jamb, with the weatherstrip, spot welds and the latch striker. */
function doorSticker() {
  const [cx, cy] = centerOf(ID_FRAMES["id-jamb"]);
  const rows = [
    ["MFD. BY", "SUBARU CORPORATION"],
    ["DATE", "02/18"],
    ["GVWR", "1990 KG (4385 LB)"],
    ["GAWR FR", "1075 KG (2370 LB)"],
    ["GAWR RR", "1000 KG (2205 LB)"],
  ]
    .map(([k, v], i) => `<text x="-112" y="${-44 + i * 13}" ${FONT} font-size="7.6" font-weight="600" fill="#3b4048">${k}</text><text x="-58" y="${-44 + i * 13}" ${MONO} font-size="7.8" font-weight="700" fill="#14171b">${v}</text>`)
    .join("");
  const fine = Array.from({ length: 3 }, (_, i) => `<rect x="-112" y="${24 + i * 6}" width="${210 - i * 38}" height="2.4" rx="1" fill="#9aa1aa"/>`).join("");
  const welds = Array.from({ length: 9 }, (_, i) => `<circle cx="336" cy="${70 + i * 48}" r="4" fill="#3c434d" stroke="#646d79" stroke-width="0.8"/>`).join("");
  return portrait(
    `<rect width="${PW}" height="${PH}" fill="url(#paint)"/>` +
      `<rect x="0" y="0" width="34" height="${PH}" fill="#15181c"/>` +
      `<rect x="30" y="0" width="14" height="${PH}" rx="7" fill="#272b31"/>` +
      `<rect x="34" y="0" width="3" height="${PH}" fill="#3b414a"/>` +
      `<rect x="320" y="0" width="70" height="${PH}" fill="url(#pillar)"/>` +
      welds +
      `<g transform="translate(352 438)"><rect x="-20" y="-26" width="40" height="52" rx="5" fill="url(#chrome)" stroke="#4b5360"/><path d="M-8,-12 h14 a8,8 0 0 1 0,24 h-14" fill="none" stroke="#2a3038" stroke-width="5"/></g>` +
      `<g transform="translate(${cx} ${cy}) rotate(2.2)" filter="url(#sh)">` +
      `<rect x="-124" y="-86" width="248" height="172" rx="5" fill="#f6f4ee"/>` +
      `<rect x="-124" y="-86" width="248" height="22" rx="5" fill="#e3e0d6"/><rect x="-124" y="-70" width="248" height="6" fill="#e3e0d6"/>` +
      `<text x="0" y="-71" text-anchor="middle" ${FONT} font-size="9" font-weight="800" letter-spacing="0.6" fill="#1f2328">VEHICLE INFORMATION</text>` +
      rows +
      fine +
      `<text x="-112" y="56" ${MONO} font-size="9.4" font-weight="700" fill="#14171b">VIN ${esc(JOB.vin)}</text>` +
      `<g transform="translate(-112 62)">${barcode(0, 0, 150, 16, 5)}</g>` +
      `<text x="112" y="74" text-anchor="end" ${FONT} font-size="8" font-weight="700" fill="#3b4048">TYPE: MPV</text>` +
      `</g>` +
      `<path d="M0,0 L390,0 L390,180 Q200,120 0,240 Z" fill="#fff" opacity="0.05"/>`,
    `<linearGradient id="paint" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b7380"/><stop offset="0.5" stop-color="#4d5460"/><stop offset="1" stop-color="#363c46"/></linearGradient>` +
      `<linearGradient id="pillar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f353e"/><stop offset="0.25" stop-color="#58606c"/><stop offset="1" stop-color="#3c434d"/></linearGradient>` +
      `<linearGradient id="chrome" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e5e9ee"/><stop offset="0.5" stop-color="#9aa3ae"/><stop offset="1" stop-color="#cfd5dc"/></linearGradient>`,
  );
}

/* The cluster with the key on and the engine off: both dials, the odometer display in the middle, and
   the usual warning lamps lit. */
function odometer() {
  const [cx, cy] = centerOf(ID_FRAMES["id-odo"]);
  const dial = (x, labels) => {
    const ticks = Array.from({ length: 41 }, (_, i) => {
      const a = ((135 + i * 6.75) * Math.PI) / 180;
      const long = i % 5 === 0;
      const r0 = long ? 112 : 120;
      return `<line x1="${(x + r0 * Math.cos(a)).toFixed(1)}" y1="${(cy + r0 * Math.sin(a)).toFixed(1)}" x2="${(x + 128 * Math.cos(a)).toFixed(1)}" y2="${(cy + 128 * Math.sin(a)).toFixed(1)}" stroke="#dbe4ee" stroke-width="${long ? 2.4 : 1.1}"/>`;
    }).join("");
    const nums = labels.map((t, i) => {
      const a = ((135 + i * (270 / (labels.length - 1))) * Math.PI) / 180;
      return `<text x="${(x + 96 * Math.cos(a)).toFixed(1)}" y="${(cy + 96 * Math.sin(a) + 4).toFixed(1)}" text-anchor="middle" ${FONT} font-size="11" font-weight="600" fill="#cfd8e3">${t}</text>`;
    }).join("");
    return `<circle cx="${x}" cy="${cy}" r="134" fill="#0a0d12" stroke="#2b3542" stroke-width="3"/>` +
      `<circle cx="${x}" cy="${cy}" r="131" fill="none" stroke="#3aa0ff" stroke-opacity="0.35" stroke-width="2"/>` +
      ticks + nums +
      `<line x1="${x}" y1="${cy}" x2="${(x + 100 * Math.cos((140 * Math.PI) / 180)).toFixed(1)}" y2="${(cy + 100 * Math.sin((140 * Math.PI) / 180)).toFixed(1)}" stroke="#ff5a1f" stroke-width="4" stroke-linecap="round"/>` +
      `<circle cx="${x}" cy="${cy}" r="12" fill="#1b2129" stroke="#3b4552"/>`;
  };
  const lamp = (x, color, shape) => `<g transform="translate(${x} 0)" fill="${color}">${shape}</g>`;
  const battery = `<rect x="-8" y="-5" width="16" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="-6" y="-8" width="3" height="3"/><rect x="3" y="-8" width="3" height="3"/>`;
  const brake = `<circle r="7" fill="none" stroke="currentColor" stroke-width="2"/><rect x="-1.2" y="-4.5" width="2.4" height="5.5"/><rect x="-1.2" y="2.4" width="2.4" height="2.2"/>`;
  const engine = `<path d="M-9,-4 h4 v-3 h6 v3 h3 l2,2 h3 v7 h-3 l-2,2 h-13 z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>`;
  const oil = `<path d="M-9,2 l5,-5 h7 l3,-3 l3,2 l-2,2 l2,1 v4 h-14 z" fill="currentColor"/><circle cx="8" cy="5" r="1.6"/>`;
  return portrait(
    `<rect width="${PW}" height="${PH}" fill="url(#hood)"/>` +
      `<path d="M-30,150 Q195,96 420,150 L420,420 Q195,452 -30,420 Z" fill="#05070a"/>` +
      dial(-10, ["0", "1", "2", "3", "4", "5", "6", "7", "8"]) +
      dial(400, ["0", "20", "40", "60", "80", "100", "120", "140", "160"]) +
      `<g transform="translate(${cx} ${cy}) rotate(-1.6)">` +
      `<rect x="-86" y="-58" width="172" height="116" rx="12" fill="#06090d" stroke="#2c3644" stroke-width="2"/>` +
      `<rect x="-78" y="-50" width="156" height="100" rx="8" fill="url(#lcd)"/>` +
      `<text x="-66" y="-26" ${FONT} font-size="11" font-weight="700" fill="#7fb6ff">P</text>` +
      `<text x="66" y="-26" text-anchor="end" ${FONT} font-size="10" fill="#9fb3c8">34°F</text>` +
      `<text x="-66" y="6" ${FONT} font-size="9" font-weight="700" fill="#9fb3c8">ODO</text>` +
      `<text x="66" y="10" text-anchor="end" ${MONO} font-size="22" font-weight="700" fill="#f1f6ff">${esc((JOB.miles || "").replace(" mi", ""))}</text>` +
      `<text x="66" y="24" text-anchor="end" ${FONT} font-size="8.5" fill="#9fb3c8">mi</text>` +
      `<text x="-66" y="38" ${FONT} font-size="8.5" fill="#9fb3c8">TRIP A  212.4</text>` +
      `</g>` +
      `<g transform="translate(${cx - 60} 378)" style="color:#ff3b30">${lamp(0, "#ff3b30", battery)}${lamp(32, "#ff3b30", brake)}${lamp(64, "#ffb020", engine)}<g style="color:#ff3b30">${lamp(98, "#ff3b30", oil)}</g></g>` +
      `<path d="M0,0 L390,0 L390,60 Q195,20 0,90 Z" fill="#fff" opacity="0.04"/>`,
    `<linearGradient id="hood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a1f27"/><stop offset="1" stop-color="#0c0f14"/></linearGradient>` +
      `<linearGradient id="lcd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#132238"/><stop offset="1" stop-color="#0a1322"/></linearGradient>`,
  );
}

/* Both keys on a wooden table: the smart key fob and the spare, on one ring. */
function keys() {
  const [cx, cy] = centerOf(ID_FRAMES.keys);
  const grain = Array.from({ length: 46 }, (_, i) => {
    const y = i * 12 + ((i * 37) % 7);
    const a = 3 + ((i * 13) % 6);
    const op = (0.05 + ((i * 29) % 9) / 60).toFixed(2);
    const w = (0.6 + ((i * 17) % 5) * 0.45).toFixed(2);
    return `<path d="M-10,${y} C90,${y - a} 160,${y + a * 1.4} 250,${y - a * 0.4} S380,${y + a} 400,${y}" fill="none" stroke="#5a3618" stroke-opacity="${op}" stroke-width="${w}"/>`;
  }).join("");
  const icon = {
    lock: `<rect x="-5" y="-1" width="10" height="8" rx="1.5" fill="#b9c0c9"/><path d="M-3,-1 v-3 a3,3 0 0 1 6,0 v3" fill="none" stroke="#b9c0c9" stroke-width="1.6"/>`,
    unlock: `<rect x="-5" y="-1" width="10" height="8" rx="1.5" fill="#b9c0c9"/><path d="M-3,-1 v-3 a3,3 0 0 1 6,0" fill="none" stroke="#b9c0c9" stroke-width="1.6"/>`,
    hatch: `<path d="M-7,5 v-4 l3,-5 h8 l3,5 v4 z" fill="none" stroke="#b9c0c9" stroke-width="1.5" stroke-linejoin="round"/><path d="M-4,1 h8" stroke="#b9c0c9" stroke-width="1.3"/>`,
  };
  const button = (y, kind) => `<g transform="translate(0 ${y})"><rect x="-17" y="-11" width="34" height="22" rx="9" fill="url(#btn)" stroke="#000" stroke-opacity="0.6"/>${icon[kind]}</g>`;
  // The fob, with the ring through its top.
  const fob =
    `<g transform="translate(${cx - 34} ${cy + 8}) rotate(-16)" filter="url(#sh)">` +
    `<rect x="-31" y="-58" width="62" height="114" rx="27" fill="url(#fob)" stroke="#000" stroke-width="1"/>` +
    `<rect x="-28" y="-55" width="56" height="108" rx="25" fill="none" stroke="#6b737e" stroke-opacity="0.55" stroke-width="1"/>` +
    `<path d="M-22,-40 Q-20,-52 -6,-54" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2.4" stroke-linecap="round"/>` +
    button(-22, "lock") + button(4, "unlock") + button(30, "hatch") +
    `<circle cx="0" cy="47" r="5.5" fill="#c62828" stroke="#000" stroke-opacity="0.5"/>` +
    `<rect x="-9" y="-70" width="18" height="16" rx="5" fill="#16191e" stroke="#000"/><circle cx="0" cy="-64" r="3.6" fill="#7a5130"/>` +
    `</g>`;
  // The spare: rubber head, cut steel blade.
  const spare =
    `<g transform="translate(${cx} ${cy - 28}) rotate(-30)" filter="url(#sh)">` +
    `<path d="M-6,22 L-6,92 L2,100 L6,96 L6,90 L3,86 L6,80 L3,74 L6,68 L3,62 L6,56 L3,50 L6,44 L6,22 Z" fill="url(#steel)" stroke="#5f6772" stroke-width="0.8"/>` +
    `<line x1="-2" y1="26" x2="-2" y2="92" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1"/>` +
    `<rect x="-22" y="-40" width="44" height="64" rx="16" fill="url(#fob)" stroke="#000"/>` +
    `<path d="M-14,-30 Q-12,-37 -2,-38" fill="none" stroke="#fff" stroke-opacity="0.3" stroke-width="2" stroke-linecap="round"/>` +
    `<circle cx="0" cy="-28" r="4" fill="#7a5130"/>` +
    `</g>`;
  // The split ring joining them, drawn over both.
  const rx = cx - 32;
  const ry = cy - 60;
  const ring =
    `<g filter="url(#sh)"><ellipse cx="${rx}" cy="${ry}" rx="24" ry="19" fill="none" stroke="url(#ringm)" stroke-width="3.4" transform="rotate(-8 ${rx} ${ry})"/>` +
    `<ellipse cx="${rx + 1}" cy="${ry}" rx="24" ry="19" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="0.8" transform="rotate(-8 ${rx + 1} ${ry})"/></g>`;
  return portrait(
    `<rect width="${PW}" height="${PH}" fill="url(#wood)"/>` +
      grain +
      `<ellipse cx="320" cy="430" rx="22" ry="8" fill="none" stroke="#5a3618" stroke-opacity="0.25" stroke-width="2"/>` +
      `<rect width="${PW}" height="${PH}" fill="url(#vig)"/>` +
      spare +
      fob +
      ring,
    `<linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c99a68"/><stop offset="0.55" stop-color="#b4834f"/><stop offset="1" stop-color="#94673a"/></linearGradient>` +
      `<radialGradient id="vig" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient>` +
      `<linearGradient id="fob" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3f47"/><stop offset="0.45" stop-color="#16191e"/><stop offset="1" stop-color="#0a0b0d"/></linearGradient>` +
      `<linearGradient id="btn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3038"/><stop offset="1" stop-color="#121519"/></linearGradient>` +
      `<linearGradient id="steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d96a2"/><stop offset="0.4" stop-color="#e9edf1"/><stop offset="1" stop-color="#a5aeb9"/></linearGradient>` +
      `<linearGradient id="ringm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1f4f7"/><stop offset="0.5" stop-color="#8b95a1"/><stop offset="1" stop-color="#dfe4ea"/></linearGradient>`,
  );
}

/* The OBD scanner in one hand, shot with the phone in the other: plugged in under the dash, showing the
   code it found, or no codes. */
function obdScanner(issue) {
  const screen = issue
    ? `<text x="-56" y="-66" ${FONT} font-size="8" font-weight="700" fill="#9fb3c8">READ CODES · 1 OF 1</text>` +
      `<rect x="-58" y="-58" width="116" height="1" fill="#2c3a4c"/>` +
      `<text x="-56" y="-38" ${MONO} font-size="20" font-weight="700" fill="#ffb020">P0420</text>` +
      `<text x="-56" y="-24" ${FONT} font-size="7.4" fill="#e6edf5">Catalyst system efficiency</text>` +
      `<text x="-56" y="-15" ${FONT} font-size="7.4" fill="#e6edf5">below threshold (bank 1)</text>` +
      `<text x="-56" y="-3" ${FONT} font-size="7" font-weight="700" fill="#ff6b5e">STORED</text>`
    : `<text x="-56" y="-66" ${FONT} font-size="8" font-weight="700" fill="#9fb3c8">READ CODES</text>` +
      `<rect x="-58" y="-58" width="116" height="1" fill="#2c3a4c"/>` +
      `<circle cx="-42" cy="-35" r="11" fill="#1f9d6b"/><path d="M-47,-35 l4,4 l7,-8" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<text x="-24" y="-38" ${FONT} font-size="11" font-weight="700" fill="#e6edf5">No codes</text>` +
      `<text x="-24" y="-27" ${FONT} font-size="7.4" fill="#9fb3c8">Stored 0 · Pending 0</text>` +
      `<text x="-56" y="-6" ${FONT} font-size="7.2" fill="#9fb3c8">Monitors ready 8 of 8</text>`;
  const finger = (x, y, w, h, rot) =>
    `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="url(#skin)" stroke="#8a5a3c" stroke-opacity="0.5" stroke-width="0.8"/>` +
    `<rect x="${-w / 2 + 2}" y="${-h / 2 + 2}" width="${h * 0.7}" height="${h - 4}" rx="${(h - 4) / 2}" fill="#e9b996" opacity="0.8"/></g>`;
  return portrait(
    `<rect width="${PW}" height="${PH}" fill="url(#cabin)"/>` +
      // underside of the dash and the steering column
      `<path d="M0,0 H390 V70 Q260,96 120,84 Q40,78 0,92 Z" fill="#15191f"/>` +
      `<path d="M230,0 L330,0 L310,64 Q280,80 250,66 Z" fill="#20252d"/>` +
      `<rect x="70" y="56" width="58" height="26" rx="4" fill="#0b0d10" stroke="#2c323a"/>` +
      `<rect x="82" y="63" width="34" height="13" rx="3" fill="#30363f"/>` +
      // carpet and pedal
      `<rect x="0" y="380" width="${PW}" height="140" fill="url(#carpet)"/>` +
      `<rect x="20" y="420" width="70" height="40" rx="8" fill="#2a2f36" transform="rotate(-8 55 440)"/>` +
      // cable from the port to the scanner
      `<path d="M99,80 C96,130 150,150 176,150" fill="none" stroke="#0b0d10" stroke-width="7" stroke-linecap="round"/>` +
      // left hand: palm and wrist behind the scanner, from the lower left
      `<path d="M30,520 C40,470 70,420 110,380 C140,350 190,340 230,356 C250,380 240,430 220,470 C205,500 200,515 198,520 Z" fill="url(#skin)" stroke="#8a5a3c" stroke-opacity="0.4"/>` +
      `<g transform="translate(200 268) rotate(-7)" filter="url(#sh)">` +
      `<rect x="-82" y="-128" width="164" height="252" rx="26" fill="url(#rubber)"/>` +
      `<rect x="-70" y="-114" width="140" height="224" rx="18" fill="#1b2129"/>` +
      `<rect x="-62" y="-82" width="124" height="92" rx="5" fill="url(#scr)"/>` +
      screen +
      `<text x="0" y="-92" text-anchor="middle" ${FONT} font-size="8" font-weight="800" letter-spacing="1.2" fill="#8a96a6">CODE READER</text>` +
      `<circle cx="-24" cy="56" r="24" fill="#262d37" stroke="#3a4350"/><circle cx="-24" cy="56" r="9" fill="#323a46"/>` +
      `<path d="M-24,38 l-4,5 h8 z M-24,74 l-4,-5 h8 z M-42,56 l5,-4 v8 z M-6,56 l-5,-4 v8 z" fill="#8a96a6"/>` +
      `<rect x="16" y="36" width="36" height="16" rx="8" fill="#1f9d6b"/><text x="34" y="47.5" text-anchor="middle" ${FONT} font-size="8" font-weight="800" fill="#fff">YES</text>` +
      `<rect x="16" y="60" width="36" height="16" rx="8" fill="#c0392b"/><text x="34" y="71.5" text-anchor="middle" ${FONT} font-size="8" font-weight="800" fill="#fff">NO</text>` +
      `<rect x="-14" y="-128" width="28" height="12" rx="4" fill="#0b0d10"/>` +
      `<path d="M-70,-110 Q-70,-120 -56,-122" fill="none" stroke="#fff" stroke-opacity="0.25" stroke-width="3" stroke-linecap="round"/>` +
      `</g>` +
      // fingertips curled round the right edge, thumb over the left edge
      finger(286, 262, 26, 18, -7) + finger(290, 288, 28, 19, -7) + finger(293, 314, 26, 18, -7) + finger(296, 338, 22, 16, -7) +
      `<path d="M92,414 C100,384 112,352 124,326 C130,312 144,312 146,326 C144,352 136,384 128,416 Z" fill="url(#skin)" stroke="#8a5a3c" stroke-opacity="0.5" stroke-width="0.8"/>` +
      `<ellipse cx="136" cy="324" rx="5" ry="8" fill="#f4d3bd" opacity="0.85" transform="rotate(20 136 324)"/>` +
      `<path d="M0,0 L390,0 L390,40 Q195,10 0,60 Z" fill="#fff" opacity="0.03"/>`,
    `<linearGradient id="cabin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3039"/><stop offset="1" stop-color="#191d23"/></linearGradient>` +
      `<linearGradient id="carpet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22262c"/><stop offset="1" stop-color="#121418"/></linearGradient>` +
      `<linearGradient id="rubber" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb935"/><stop offset="0.5" stop-color="#f29a0c"/><stop offset="1" stop-color="#c57405"/></linearGradient>` +
      `<linearGradient id="scr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f1c2e"/><stop offset="1" stop-color="#0a1320"/></linearGradient>` +
      `<linearGradient id="skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2ae8a"/><stop offset="0.6" stop-color="#cf966f"/><stop offset="1" stop-color="#b47b55"/></linearGradient>`,
  );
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
  if (shotKey.startsWith("obd-cam")) return obdScanner(shotKey.endsWith("-issue"));
  if (shotKey === "road-cam") return card("Sample photo", "Road test");
  return card("Sample photo", "");
}

/* Vehicle ID shots (identity, the walk-around and keys) use drawn stand-ins outside the demo too, so a
   desktop click-through shows the right subject in each guide. */
export const hasMockShot = (shotKey = "") => /^(id-(vin|jamb|odo)|keys|c-\d+|obd-cam(-issue)?)$/.test(shotKey);
export const fillsFrame = (shotKey = "") => /^(id-|keys$)/.test(shotKey);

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

/* Sample notes for each function: [No issue, Issue]. */
const FUNCTION_NOTES = {
  lights: ["Headlights, high beams, brake and reverse lights all work.", "Passenger low beam is out, the rest work. Minor."],
  "turn signals": ["All four signals and the hazards flash normally.", "Rear passenger signal flashes fast, bulb likely out. Minor."],
  horn: ["Horn works, loud and clear.", "Horn is weak and cuts out. Minor."],
  wipers: ["Front and rear wipers work at every speed, washers spray.", "Front blades streak, due for replacement. Minor."],
  windows: ["All four windows go up and down smoothly, auto up works.", "Rear driver window is slow going up. Minor."],
  "heat and a/c": ["Heat gets hot, A/C blows cold, every fan speed and vent works.", "A/C blows cool but not cold. Moderate."],
  "backup camera": ["Clear picture, guidelines show when in reverse.", "Picture is cloudy, the lens is hazy. Minor."],
  "touchscreen and audio": ["Screen responds right away, radio and Bluetooth play through every speaker.", "Screen is slow to respond to touch. Minor."],
  "power locks and key fob": ["Every door locks and unlocks from the fob and the switch.", "Fob lock button only works up close. Minor."],
  "heated seats": ["Both front seats heat up on every setting.", "Driver seat heater does not warm up. Moderate."],
  "power seats": ["Driver seat moves in every direction.", "Lumbar adjustment does not work. Minor."],
  "power mirrors": ["Both mirrors adjust in every direction.", "Passenger mirror will not tilt down. Minor."],
  sunroof: ["Opens, closes and tilts, no noise.", "Slow to close, with a grinding sound. Moderate."],
  "remote start": ["Starts from the fob, runs and shuts off normally.", "Does not respond from the fob. Minor."],
};

/* Notes outside the demo that are typed out from a sample on a desktop click-through. */
export const hasScript = (targetId = "") => /^(cold|obd|fn-)/.test(targetId);

export function demoScript(targetId = "", hint = "") {
  const [section, status] = hint.split(":");
  if (SUBJECTS[section]) {
    // The caption matches the last photo drawn for this section.
    const list = SUBJECTS[section];
    const [part, issue] = list[(shown[section] || 0) % list.length];
    return status === "issue" ? issue : part;
  }
  if (targetId === "cold")
    return status === "issue"
      ? "Slight tick at startup that faded after about ten seconds. Minor."
      : status === "couldnt"
        ? "Engine was already warm when I arrived. Seller ran it this morning."
        : "Started right up. Smooth idle, no warning lights, no smoke.";
  if (targetId === "obd")
    return status === "issue"
      ? "P0420, catalyst efficiency below threshold, bank 1. Moderate."
      : status === "couldnt"
        ? "Scanner would not connect to the port."
        : "No stored, pending or permanent codes. All monitors ready.";
  if (targetId === "road") return status === "issue" ? "Light pull to the right under braking. Minor." : "Tracks straight, brakes smooth, shifts clean. No noises at highway speed.";
  if (targetId.startsWith("fn-")) {
    const lines = FUNCTION_NOTES[section.trim().toLowerCase()];
    if (lines) return status === "issue" ? lines[1] : lines[0];
    return status === "issue" ? "Works, but not as it should. Minor." : "Works as it should.";
  }
  if (targetId.startsWith("ot-")) return "Front windows look darker than factory.";
  if (targetId.startsWith("t-")) return "6/32, even wear";
  if (targetId === "tire-match") return "All four match, same brand and size, even wear.";
  if (targetId.startsWith("reason-")) return "Seller would not allow it.";
  if (targetId === "narrative")
    return "Clean, well kept vehicle. Hatch area checked per the request: panel gaps even, no signs of structural repair. Minor wear on the driver seat bolster, otherwise good condition.";
  return "Looks good.";
}
