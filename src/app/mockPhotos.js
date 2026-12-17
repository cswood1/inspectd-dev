/* Drawn stand-in photos for the click-through: three per photo section (two with nothing wrong, the third
   showing an issue you can see), plus the wheel and tread-gauge shots. Each is drawn on the viewfinder's
   390 x 520 grid. The captions are what a spoken note would say for each, as No issue and as Issue. */

const W = 390;
const H = 520;

const FILTERS =
  `<filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="1.5" dy="4" stdDeviation="4" flood-color="#000" flood-opacity="0.45"/></filter>` +
  `<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6"/></filter>` +
  `<filter id="blur2" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2"/></filter>` +
  `<filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
  // fine grain, for paint, rubber, plastic and fabric
  `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0.5"/></feComponentTransfer></filter>` +
  // woven fabric
  `<filter id="weave" x="0" y="0" width="100%" height="100%"><feTurbulence type="turbulence" baseFrequency="0.9 0.25" numOctaves="2" seed="8"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="table" tableValues="0 0.45"/></feComponentTransfer></filter>` +
  // patchy rust, orange-brown where the noise runs high
  `<filter id="rust" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="4" seed="21"/>` +
  `<feColorMatrix type="matrix" values="0 0 0 0 0.62  0 0 0 0 0.30  0 0 0 0 0.10  0 0 0 -2.6 1.55"/><feComposite in2="SourceGraphic" operator="in"/></filter>` +
  `<filter id="rustfine" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.5" numOctaves="2" seed="5"/>` +
  `<feColorMatrix type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.15  0 0 0 0 0.05  0 0 0 -2 1.3"/><feComposite in2="SourceGraphic" operator="in"/></filter>` +
  // crusty corrosion
  `<filter id="crust" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.22" numOctaves="3" seed="11"/>` +
  `<feColorMatrix type="matrix" values="0 0 0 0 0.86  0 0 0 0 0.93  0 0 0 0 0.86  0 0 0 -3 2.1"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;

const photo = (defs, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
  `<defs>${FILTERS}${defs}</defs>${body}</svg>`;

const lin = (id, stops, x2 = 0, y2 = 1, x1 = 0, y1 = 0) =>
  `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">` +
  stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("") +
  `</linearGradient>`;
const rad = (id, stops, cx = 0.5, cy = 0.5, r = 0.5, fx = cx, fy = cy) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" fx="${fx}" fy="${fy}">` +
  stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("") +
  `</radialGradient>`;
const grainOver = (opacity = 0.18, clip = "") =>
  `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="${opacity}" ${clip ? `clip-path="url(#${clip})"` : ""}/>`;
const FONT = "font-family='Inter, system-ui, sans-serif'";
const pts = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
const f1 = (v) => v.toFixed(1);

const PAINT = [[0, "#8d97a5"], [0.35, "#5d6672"], [0.7, "#3e4550"], [1, "#2a3038"]];

/* ---------- Exterior ---------- */

function headlight() {
  const honey = pts(9, (r) => pts(8, (c) => {
    const x = -10 + c * 20 + (r % 2) * 10;
    const y = 250 + r * 15;
    return `<path d="M${x},${y} l8,-6 l8,6 l0,8 l-8,6 l-8,-6 z" fill="#07090c" stroke="#2c323a" stroke-width="1"/>`;
  }));
  return photo(
    lin("sky", [[0, "#9fbbd8"], [1, "#e9eef4"]]) +
      lin("paint", PAINT, 0.3, 1) +
      lin("lens", [[0, "#f4f8fc", 0.9], [0.5, "#aeb9c6", 0.55], [1, "#2b333d", 0.9]], 0.2, 1) +
      rad("proj", [[0, "#ffffff"], [0.25, "#dfe7f0"], [0.6, "#6f7c8b"], [1, "#1c2229"]], 0.42, 0.38, 0.6) +
      lin("chrome", [[0, "#f6f8fa"], [0.45, "#9aa4b0"], [0.55, "#5a636e"], [1, "#d4dae1"]]) +
      `<clipPath id="lensclip"><path d="M150,170 C220,150 330,160 400,190 L400,300 C330,300 240,292 172,276 C150,260 140,200 150,170 Z"/></clipPath>`,
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
      `<path d="M0,96 Q60,70 120,92 T260,84 T390,90 V140 H0 Z" fill="#6f8a6a" opacity="0.6" filter="url(#soft)"/>` +
      // hood and fender
      `<path d="M-10,120 C120,110 300,112 400,128 L400,520 L-10,520 Z" fill="url(#paint)"/>` +
      `<path d="M-10,128 C120,118 300,120 400,136" fill="none" stroke="#c9d1db" stroke-opacity="0.55" stroke-width="2"/>` +
      `<path d="M30,150 C140,138 270,142 400,160" fill="none" stroke="#fff" stroke-opacity="0.16" stroke-width="14" filter="url(#blur2)"/>` +
      // grille
      `<path d="M-10,236 L150,232 C160,300 160,360 150,388 L-10,392 Z" fill="#0c0f13"/>` +
      `<g clip-path="url(#gclip)">${honey}</g><clipPath id="gclip"><path d="M-10,240 L144,236 C152,300 152,356 144,382 L-10,386 Z"/></clipPath>` +
      `<path d="M-10,232 L152,228" stroke="url(#chrome)" stroke-width="7" stroke-linecap="round"/>` +
      // headlight housing
      `<path d="M146,164 C220,144 334,154 404,184 L404,306 C330,306 236,298 168,282 C144,266 134,200 146,164 Z" fill="#111519"/>` +
      `<g clip-path="url(#lensclip)">` +
      `<rect x="140" y="150" width="270" height="160" fill="#1b2128"/>` +
      `<path d="M150,250 C230,262 330,268 400,262 L400,300 L150,300 Z" fill="#2a3139"/>` +
      `<circle cx="226" cy="222" r="42" fill="url(#chrome)" opacity="0.85"/><circle cx="226" cy="222" r="30" fill="url(#proj)"/><circle cx="218" cy="213" r="8" fill="#fff" opacity="0.8"/>` +
      `<circle cx="320" cy="226" r="34" fill="url(#chrome)" opacity="0.7"/><circle cx="320" cy="226" r="23" fill="url(#proj)"/>` +
      `<path d="M168,186 C240,170 330,176 396,198" fill="none" stroke="#f1fbff" stroke-width="5" stroke-linecap="round" filter="url(#glow)"/>` +
      `<path d="M170,276 C240,288 320,292 396,288" fill="none" stroke="#ffb02e" stroke-width="4" stroke-linecap="round" opacity="0.9"/>` +
      `<rect x="140" y="150" width="270" height="160" fill="url(#lens)" opacity="0.35"/>` +
      `<path d="M160,170 C210,160 250,160 290,166 L240,210 C210,206 180,204 160,206 Z" fill="#fff" opacity="0.22"/>` +
      `</g>` +
      `<path d="M146,164 C220,144 334,154 404,184" fill="none" stroke="#5b6470" stroke-width="2"/>` +
      // bumper, fog lamp, lower valance
      `<path d="M-10,392 L160,388 C230,330 330,320 400,322 L400,430 C300,440 160,448 -10,452 Z" fill="url(#paint)"/>` +
      `<path d="M150,388 C230,334 330,326 400,328" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="3"/>` +
      `<ellipse cx="292" cy="392" rx="40" ry="20" fill="#0c0f13"/><ellipse cx="292" cy="392" rx="24" ry="12" fill="url(#proj)" opacity="0.85"/>` +
      `<path d="M-10,452 C160,448 300,440 400,430 L400,520 L-10,520 Z" fill="#14181d"/>` +
      `<path d="M-10,470 C160,466 300,458 400,450" stroke="#2b323b" stroke-width="2" fill="none"/>` +
      grainOver(0.12),
  );
}

function mirrorDoor() {
  return photo(
    lin("sky", [[0, "#a9c3dd"], [1, "#eef2f6"]]) +
      lin("paint", PAINT, 0.2, 1) +
      lin("glass", [[0, "#3a4656"], [0.5, "#1a2129"], [1, "#0d1116"]], 0.4, 1) +
      lin("mglass", [[0, "#c9dcef"], [0.55, "#9db6cf"], [0.56, "#6f8a6a"], [1, "#4d5d4b"]]) +
      lin("cap", [[0, "#97a1ae"], [0.4, "#5d6672"], [1, "#2b3139"]], 0.3, 1),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
      // window glass with a reflection of the sky
      `<path d="M-10,40 L300,40 L380,170 L-10,176 Z" fill="url(#glass)"/>` +
      `<path d="M40,40 L120,40 L40,176 L-10,176 L-10,120 Z" fill="#fff" opacity="0.08"/>` +
      `<path d="M-10,40 L300,40 L380,170" fill="none" stroke="#0b0d10" stroke-width="7"/>` +
      // door panel with its character line and handle
      `<path d="M-10,176 L384,166 L400,180 L400,520 L-10,520 Z" fill="url(#paint)"/>` +
      `<path d="M-10,300 C120,292 260,286 400,282" fill="none" stroke="#c7cfd9" stroke-opacity="0.5" stroke-width="2"/>` +
      `<path d="M-10,306 C120,298 260,292 400,288" fill="none" stroke="#1d2228" stroke-opacity="0.6" stroke-width="2"/>` +
      `<path d="M-10,220 C140,210 270,206 400,204" fill="none" stroke="#fff" stroke-opacity="0.13" stroke-width="20" filter="url(#blur2)"/>` +
      `<rect x="70" y="330" width="96" height="26" rx="13" fill="url(#cap)" stroke="#1c2127"/><rect x="78" y="337" width="80" height="6" rx="3" fill="#fff" opacity="0.2"/>` +
      `<path d="M-10,470 C140,466 270,462 400,458" fill="none" stroke="#1b1f25" stroke-width="2"/>` +
      // mirror on its stalk
      `<path d="M252,182 L300,176 L304,206 L262,214 Z" fill="#14181d"/>` +
      `<g filter="url(#sh)"><path d="M228,120 C228,96 250,82 300,80 C350,78 384,92 388,124 C392,170 376,212 330,218 C276,226 236,212 228,184 Z" fill="url(#cap)"/>` +
      `<path d="M240,128 C240,108 260,98 300,96 C342,94 370,106 372,130 C376,168 362,200 328,204 C282,210 248,198 242,178 Z" fill="url(#mglass)"/>` +
      `<path d="M252,120 C262,106 282,102 302,102 L262,180 C252,170 248,150 252,120 Z" fill="#fff" opacity="0.25"/>` +
      `<path d="M232,118 C236,96 258,86 300,84" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="2.5"/>` +
      `<path d="M262,214 C300,212 344,206 370,196" fill="none" stroke="#ffb02e" stroke-width="3.5" stroke-linecap="round"/></g>` +
      grainOver(0.12),
  );
}

function bumperScuff() {
  // scratches: groups of jagged light strokes across the corner
  const scratch = (x, y, len, ang, n, seed) =>
    pts(n, (i) => {
      const off = i * 4.5 + ((seed * (i + 3)) % 5);
      const [x2, y2] = [x + len * Math.cos((ang * Math.PI) / 180), y + len * Math.sin((ang * Math.PI) / 180) + off];
      const mx = (x + x2) / 2 + ((seed * i) % 7) - 3;
      const my = (y + off + y2) / 2 + ((seed * i * 3) % 5) - 2;
      return `<path d="M${f1(x)},${f1(y + off)} Q${f1(mx)},${f1(my)} ${f1(x2)},${f1(y2)}" fill="none" stroke="#e8edf2" stroke-opacity="${(0.55 + (i % 3) * 0.15).toFixed(2)}" stroke-width="${(0.8 + (i % 3) * 0.6).toFixed(1)}" stroke-linecap="round"/>`;
    });
  return photo(
    lin("lot", [[0, "#7d858f"], [1, "#4f565f"]]) +
      lin("paint", PAINT, 0.15, 1) +
      lin("lamp", [[0, "#ff5a4e"], [0.45, "#c3141a"], [1, "#5a0608"]], 0.3, 1) +
      rad("scuff", [[0, "#c9cfd6", 0.85], [0.6, "#9aa2ab", 0.5], [1, "#9aa2ab", 0]]) +
      `<clipPath id="bclip"><path d="M-10,190 C120,180 260,176 400,186 L400,452 C260,470 120,472 -10,468 Z"/></clipPath>`,
    `<rect width="${W}" height="${H}" fill="url(#lot)"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.35"/>` +
      // tail lamp and hatch above the bumper
      `<path d="M-10,0 L400,0 L400,170 C280,160 120,164 -10,176 Z" fill="url(#paint)"/>` +
      `<path d="M210,40 C280,34 350,38 400,48 L400,150 C330,144 260,146 196,152 C190,110 196,70 210,40 Z" fill="url(#lamp)"/>` +
      `<path d="M220,60 C280,54 340,58 400,66" stroke="#fff" stroke-opacity="0.45" stroke-width="3" fill="none"/>` +
      `<path d="M206,100 C270,96 340,98 400,104" stroke="#ff9a90" stroke-opacity="0.5" stroke-width="2" fill="none"/>` +
      `<path d="M-10,176 C120,164 280,160 400,170" fill="none" stroke="#0e1115" stroke-width="5"/>` +
      // bumper cover
      `<path d="M-10,190 C120,180 260,176 400,186 L400,452 C260,470 120,472 -10,468 Z" fill="url(#paint)"/>` +
      `<path d="M-10,214 C130,204 270,200 400,208" fill="none" stroke="#fff" stroke-opacity="0.22" stroke-width="10" filter="url(#blur2)"/>` +
      `<path d="M-10,330 C130,326 270,322 400,326" fill="none" stroke="#1f242b" stroke-opacity="0.7" stroke-width="2"/>` +
      `<g clip-path="url(#bclip)">` +
      // the scuffed corner: paint worn through to grey primer, scratches and a short crack
      `<ellipse cx="270" cy="372" rx="120" ry="58" fill="url(#scuff)"/>` +
      `<path d="M190,352 C230,340 300,344 360,360 C330,380 260,392 200,380 Z" fill="#b9c0c8" opacity="0.6"/>` +
      `<path d="M210,360 C250,352 300,354 340,364 C310,374 262,380 222,374 Z" fill="#dfe3e7" opacity="0.55"/>` +
      scratch(160, 340, 220, -4, 7, 3) +
      scratch(190, 382, 190, -7, 5, 5) +
      `<path d="M300,396 l10,8 l-4,9 l12,10 l-3,10" fill="none" stroke="#1a1d22" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="M301,396 l10,8 l-4,9 l12,10" fill="none" stroke="#f0f3f6" stroke-opacity="0.4" stroke-width="0.8"/>` +
      `</g>` +
      `<path d="M-10,468 C120,472 260,470 400,452 L400,520 L-10,520 Z" fill="#121519"/>` +
      `<rect x="40" y="480" width="60" height="18" rx="4" fill="#2a2f36"/>` +
      grainOver(0.14),
  );
}

/* ---------- Wheels, tires and brakes ---------- */

function brake() {
  const cx = 200, cy = 280;
  const vents = pts(60, (i) => {
    const [x1, y1] = polar(cx, cy, 92, i * 6);
    const [x2, y2] = polar(cx, cy, 168, i * 6);
    return `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="#4b525b" stroke-opacity="0.25" stroke-width="1"/>`;
  });
  const rings = pts(12, (i) => `<circle cx="${cx}" cy="${cy}" r="${98 + i * 6}" fill="none" stroke="#fff" stroke-opacity="${(0.04 + (i % 3) * 0.03).toFixed(2)}" stroke-width="1.6"/>`);
  const spoke = (deg) => {
    const a = polar(cx, cy, 70, deg - 9), b = polar(cx, cy, 250, deg - 5), c = polar(cx, cy, 250, deg + 5), d = polar(cx, cy, 70, deg + 9);
    return `<path d="M${f1(a[0])},${f1(a[1])} L${f1(b[0])},${f1(b[1])} L${f1(c[0])},${f1(c[1])} L${f1(d[0])},${f1(d[1])} Z" fill="url(#alloy)" stroke="#59616b" stroke-width="1.2"/>`;
  };
  return photo(
    rad("rotor", [[0, "#7c838c"], [0.55, "#a7aeb6"], [0.8, "#8a9199"], [1, "#5d646c"]]) +
      lin("alloy", [[0, "#eef1f4"], [0.5, "#b4bcc6"], [1, "#7b8590"]], 1, 1) +
      lin("cal", [[0, "#3a3f46"], [0.5, "#1c2025"], [1, "#0f1215"]], 0.4, 1) +
      rad("dark", [[0.5, "#000", 0], [1, "#000", 0.7]]),
    `<rect width="${W}" height="${H}" fill="#0c0e11"/>` +
      // rotor face, machined rings and the hub hat
      `<circle cx="${cx}" cy="${cy}" r="172" fill="url(#rotor)"/>` + vents + rings +
      `<circle cx="${cx}" cy="${cy}" r="92" fill="#5d646c" stroke="#3c4249" stroke-width="3"/>` +
      `<circle cx="${cx}" cy="${cy}" r="60" fill="#3a4047"/>` +
      // caliper over the top of the rotor
      `<g filter="url(#sh)"><path d="M70,150 C110,92 190,70 270,84 C300,90 318,104 324,118 L292,150 C250,128 190,124 140,150 C120,160 104,176 96,190 Z" fill="url(#cal)" stroke="#000"/>` +
      `<path d="M108,140 C150,104 220,94 280,104" fill="none" stroke="#fff" stroke-opacity="0.2" stroke-width="3"/>` +
      `<circle cx="132" cy="140" r="7" fill="#8e969f" stroke="#2b3036"/><circle cx="278" cy="108" r="7" fill="#8e969f" stroke="#2b3036"/></g>` +
      // spokes in front, then the rim
      spoke(-90) + spoke(-18) + spoke(54) + spoke(126) + spoke(198) +
      `<circle cx="${cx}" cy="${cy}" r="62" fill="url(#alloy)" stroke="#59616b" stroke-width="1.5"/>` +
      pts(5, (i) => { const [x, y] = polar(cx, cy, 38, -90 + i * 72); return `<circle cx="${f1(x)}" cy="${f1(y)}" r="7.5" fill="#c9cfd6" stroke="#4a525b"/>`; }) +
      `<circle cx="${cx}" cy="${cy}" r="18" fill="#2a2f36"/>` +
      `<circle cx="${cx}" cy="${cy}" r="252" fill="none" stroke="url(#alloy)" stroke-width="22"/>` +
      `<circle cx="${cx}" cy="${cy}" r="275" fill="none" stroke="#111" stroke-width="26"/>` +
      `<rect width="${W}" height="${H}" fill="url(#dark)"/>` +
      grainOver(0.12),
  );
}

function sidewall() {
  const tread = pts(14, (i) => `<path d="M${-20 + i * 30},0 l16,0 l6,58 l-16,0 z" fill="#0b0c0e"/>`);
  return photo(
    lin("rub", [[0, "#2f3338"], [0.5, "#1d2024"], [1, "#121417"]]) +
      lin("rim", [[0, "#e9edf1"], [0.5, "#aab3bd"], [1, "#6c7680"]]),
    `<rect width="${W}" height="${H}" fill="url(#rub)"/>` +
      `<rect width="${W}" height="70" fill="#17191c"/>` + tread +
      `<path d="M-10,70 C120,92 270,92 400,70" fill="none" stroke="#3a3f45" stroke-width="3"/>` +
      // the sidewall curves away from the lens; raised lettering catches the light
      `<path d="M-10,110 C120,138 270,138 400,110 L400,430 C270,446 120,446 -10,430 Z" fill="#202327"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.35"/>` +
      `<g transform="rotate(-2 195 240)">` +
      `<text x="195" y="222" text-anchor="middle" ${FONT} font-size="40" font-weight="800" letter-spacing="2" fill="#4a4f56" stroke="#0a0b0d" stroke-width="1">225/60R17</text>` +
      `<text x="194" y="220" text-anchor="middle" ${FONT} font-size="40" font-weight="800" letter-spacing="2" fill="#5a6069" opacity="0.6">225/60R17</text>` +
      `<text x="195" y="262" text-anchor="middle" ${FONT} font-size="22" font-weight="700" letter-spacing="3" fill="#41464d">98H   M+S</text>` +
      `<text x="195" y="318" text-anchor="middle" ${FONT} font-size="15" font-weight="700" letter-spacing="2.5" fill="#3b4046">DOT  4B7J  XR4E  2321</text>` +
      `<rect x="96" y="300" width="198" height="26" rx="6" fill="none" stroke="#3b4046" stroke-width="1.2"/>` +
      `</g>` +
      `<path d="M-10,120 C120,146 270,146 400,120" fill="none" stroke="#fff" stroke-opacity="0.06" stroke-width="16" filter="url(#blur2)"/>` +
      // rim lip at the bottom
      `<path d="M-10,430 C120,446 270,446 400,430 L400,470 C270,486 120,486 -10,470 Z" fill="url(#rim)"/>` +
      `<path d="M-10,470 C120,486 270,486 400,470 L400,520 L-10,520 Z" fill="#7b8590"/>` +
      `<path d="M-10,440 C120,456 270,456 400,440" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="2"/>`,
  );
}

function curbRash() {
  // A close look at the rim lip where it met the curb: the wheel's centre sits below the frame, so the lip
  // arcs across the middle; the scraped stretch runs over the top of the arc.
  const cx = 195, cy = 560, lip = 300;
  const arc = (r, a0, a1) => {
    const [x0, y0] = polar(cx, cy, r, a0);
    const [x1, y1] = polar(cx, cy, r, a1);
    return `M${f1(x0)},${f1(y0)} A${r},${r} 0 0 1 ${f1(x1)},${f1(y1)}`;
  };
  const gouges = pts(26, (i) => {
    const deg = 214 + i * 4.4 + (i % 3);
    const [x1, y1] = polar(cx, cy, lip + 10 - (i % 4) * 2, deg);
    const [x2, y2] = polar(cx, cy, lip - 10 - (i % 5) * 4, deg + 1.5 + (i % 4) * 1.2);
    return `<path d="M${f1(x1)},${f1(y1)} L${f1(x2)},${f1(y2)}" stroke="#3b3631" stroke-width="${(1.2 + (i % 3) * 0.9).toFixed(1)}" stroke-linecap="round"/>`;
  });
  return photo(
    lin("rub", [[0, "#2a2e33"], [1, "#121417"]]) +
      lin("alloy", [[0, "#f4f6f8"], [0.45, "#c3cad2"], [1, "#7f8994"]], 0.3, 1) +
      lin("face", [[0, "#a7afb8"], [1, "#5d656e"]]),
    `<rect width="${W}" height="${H}" fill="#1b1e22"/>` +
      `<circle cx="${cx}" cy="${cy}" r="430" fill="url(#rub)"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.3"/>` +
      // tread shoulder at the very top
      pts(12, (i) => `<path d="M${-10 + i * 36},0 l18,0 l4,34 l-18,0 z" fill="#0b0c0e"/>`) +
      // rim lip and spoke faces
      `<circle cx="${cx}" cy="${cy}" r="${lip + 14}" fill="url(#alloy)"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${lip - 16}" fill="url(#face)"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${lip + 6}" fill="none" stroke="#fff" stroke-opacity="0.75" stroke-width="2"/>` +
      pts(5, (i) => { const d0 = -90 + i * 72; const a = polar(cx, cy, 110, d0 - 10), b = polar(cx, cy, lip - 18, d0 - 5), c = polar(cx, cy, lip - 18, d0 + 5), d = polar(cx, cy, 110, d0 + 10); return `<path d="M${f1(a[0])},${f1(a[1])} L${f1(b[0])},${f1(b[1])} L${f1(c[0])},${f1(c[1])} L${f1(d[0])},${f1(d[1])} Z" fill="url(#alloy)" stroke="#59616b"/>`; }) +
      // the rash: a rough, dull band with brown curb grime, chipped edges and gouges
      `<path d="${arc(lip, 208, 330)}" fill="none" stroke="#8d8579" stroke-width="30" stroke-linecap="round" opacity="0.9"/>` +
      `<path d="${arc(lip + 2, 212, 326)}" fill="none" stroke="#cfc8bc" stroke-width="16" stroke-dasharray="18 4 30 6 12 5 24 3"/>` +
      `<path d="${arc(lip + 12, 210, 328)}" fill="none" stroke="#5c5146" stroke-width="5" stroke-dasharray="6 9 14 5 4 8"/>` +
      gouges +
      `<path d="${arc(lip, 208, 330)}" fill="none" stroke="#000" stroke-width="30" filter="url(#grain)" opacity="0.5"/>` +
      grainOver(0.1),
  );
}

/* ---------- Under the hood ---------- */

function engineBay() {
  const ribs = pts(7, (i) => `<rect x="${110 + i * 26}" y="196" width="14" height="96" rx="6" fill="#1d2126"/>`);
  return photo(
    lin("paint", PAINT, 0.2, 1) +
      lin("cover", [[0, "#3a3f46"], [0.5, "#1e2227"], [1, "#121418"]], 0.3, 1) +
      lin("strut", [[0, "#c9cfd6"], [1, "#7b8590"]]) +
      lin("cool", [[0, "#f3d1e3", 0.85], [0.5, "#e58db4", 0.85], [1, "#b8457a", 0.9]]) +
      lin("wash", [[0, "#8fd1ff"], [1, "#2f7fd1"]]) +
      rad("lamp", [[0, "#fff", 0.18], [1, "#000", 0]], 0.5, 0.35, 0.7),
    `<rect width="${W}" height="${H}" fill="#121417"/>` +
      // radiator support and hood latch at the bottom, fenders at the sides
      `<path d="M-10,430 L400,430 L400,520 L-10,520 Z" fill="#1a1d21"/>` +
      `<rect x="40" y="440" width="310" height="22" rx="6" fill="#0b0d0f"/><rect x="178" y="444" width="34" height="14" rx="3" fill="url(#strut)"/>` +
      `<path d="M-10,0 L40,0 L56,430 L-10,430 Z" fill="url(#paint)"/><path d="M400,0 L350,0 L334,430 L400,430 Z" fill="url(#paint)"/>` +
      // strut towers
      `<ellipse cx="84" cy="76" rx="40" ry="30" fill="#2a2f36"/><circle cx="84" cy="74" r="14" fill="url(#strut)"/>` +
      `<ellipse cx="306" cy="76" rx="40" ry="30" fill="#2a2f36"/><circle cx="306" cy="74" r="14" fill="url(#strut)"/>` +
      // engine cover with ribs and the oil cap
      `<g filter="url(#sh)"><path d="M100,150 C100,130 120,120 195,118 C270,120 290,130 290,150 L296,320 C296,340 280,350 195,352 C110,350 94,340 94,320 Z" fill="url(#cover)"/>` +
      ribs +
      `<path d="M112,140 C150,130 240,130 280,140" fill="none" stroke="#fff" stroke-opacity="0.18" stroke-width="3"/>` +
      `<circle cx="248" cy="318" r="15" fill="#0c0e11" stroke="#454b53" stroke-width="2"/><path d="M240,318 h16 M248,310 v16" stroke="#e0b100" stroke-width="2.4"/></g>` +
      // battery, left
      `<g filter="url(#sh)"><rect x="20" y="300" width="70" height="110" rx="5" fill="#1b1e22" stroke="#000"/><rect x="26" y="306" width="58" height="30" rx="3" fill="#2b2f35"/>` +
      `<rect x="30" y="312" width="18" height="14" rx="3" fill="#c62828"/><rect x="62" y="312" width="18" height="14" rx="3" fill="#2b2f35" stroke="#555"/></g>` +
      `<path d="M40,312 C50,260 80,240 100,230" fill="none" stroke="#c62828" stroke-width="5" stroke-linecap="round"/>` +
      // coolant reservoir and washer bottle, right
      `<g filter="url(#sh)"><rect x="300" y="300" width="64" height="90" rx="14" fill="url(#cool)" stroke="#e6dfe6" stroke-opacity="0.6"/><circle cx="332" cy="300" r="14" fill="#1a1c20" stroke="#444"/>` +
      `<rect x="306" y="330" width="52" height="1.5" fill="#fff" opacity="0.6"/><rect x="306" y="360" width="52" height="1.5" fill="#fff" opacity="0.6"/></g>` +
      `<circle cx="322" cy="200" r="16" fill="url(#wash)" stroke="#123" stroke-width="1.5"/>` +
      // brake fluid reservoir behind the cover
      `<rect x="150" y="62" width="54" height="40" rx="8" fill="#e8e2c9" opacity="0.85"/><circle cx="177" cy="62" r="12" fill="#1a1c20"/>` +
      `<path d="M110,370 C150,390 240,392 280,372" fill="none" stroke="#2b3036" stroke-width="10" stroke-linecap="round"/>` +
      `<rect width="${W}" height="${H}" fill="url(#lamp)"/>` +
      grainOver(0.14),
  );
}

function dipstick() {
  return photo(
    lin("towel", [[0, "#f7f6f2"], [1, "#e4e1d9"]]) +
      lin("steel", [[0, "#e9edf1"], [0.5, "#aab3bd"], [1, "#7b8590"]]) +
      lin("oil", [[0, "#d39a2c", 0.9], [1, "#a86c12", 0.85]]),
    `<rect width="${W}" height="${H}" fill="url(#towel)"/>` +
      // shop towel texture: quilted dimples
      pts(10, (r) => pts(8, (c) => `<circle cx="${c * 52 + (r % 2) * 26}" cy="${r * 54 + 20}" r="16" fill="#d9d5cb" opacity="0.35" filter="url(#blur2)"/>`)) +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.18"/>` +
      // oil wiped onto the towel
      `<path d="M70,380 C120,360 170,370 210,350 C230,342 240,356 222,368 C180,392 120,404 76,398 Z" fill="#c98d2a" opacity="0.35" filter="url(#blur2)"/>` +
      // the dipstick: handle top right, blade down to the lower left with the two marks and the oil line between
      `<g transform="rotate(-28 195 260)" filter="url(#sh)">` +
      `<rect x="183" y="40" width="24" height="52" rx="10" fill="#f2b500" stroke="#7a5a00"/><circle cx="195" cy="56" r="7" fill="#7a5a00" opacity="0.6"/>` +
      `<rect x="189" y="90" width="12" height="380" rx="3" fill="url(#steel)" stroke="#5f6772" stroke-width="0.8"/>` +
      `<rect x="189" y="330" width="12" height="120" fill="url(#oil)"/>` +
      `<path d="M189,330 q6,-6 12,0" fill="url(#oil)"/>` +
      `<circle cx="195" cy="360" r="3.6" fill="#3b2a10"/><circle cx="195" cy="420" r="3.6" fill="#3b2a10"/>` +
      `<path d="M190,368 l10,10 M190,382 l10,10 M190,396 l10,10 M190,410 l10,10" stroke="#3b2a10" stroke-width="1.2" opacity="0.7"/>` +
      `<rect x="192" y="92" width="3" height="370" fill="#fff" opacity="0.5"/>` +
      `</g>`,
  );
}

function batteryCorrosion() {
  return photo(
    lin("case", [[0, "#2a2e33"], [1, "#131518"]]) +
      lin("lead", [[0, "#c9cdd2"], [1, "#7b8188"]]) +
      lin("clamp", [[0, "#d7b56a"], [1, "#8a6a22"]]) +
      rad("crustglow", [[0, "#e7f1e2"], [0.6, "#b9d6b8"], [1, "#b9d6b8", 0]]),
    `<rect width="${W}" height="${H}" fill="#0e1013"/>` +
      // battery top, angled away
      `<path d="M-10,150 L400,130 L400,520 L-10,520 Z" fill="url(#case)"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.25"/>` +
      `<path d="M-10,150 L400,130" stroke="#3c4249" stroke-width="3"/>` +
      `<rect x="40" y="330" width="300" height="60" rx="6" fill="#1d2024" stroke="#2c3137"/>` +
      pts(6, (i) => `<circle cx="${70 + i * 48}" cy="360" r="11" fill="#2a2e33" stroke="#3a3f45"/>`) +
      // negative post, clean, on the right
      `<ellipse cx="300" cy="230" rx="30" ry="14" fill="url(#lead)"/><rect x="270" y="200" width="60" height="30" fill="url(#lead)"/><ellipse cx="300" cy="200" rx="30" ry="14" fill="#d8dcdf"/>` +
      `<path d="M300,190 C330,150 360,120 400,110" stroke="#111" stroke-width="18" fill="none" stroke-linecap="round"/>` +
      // positive post and clamp on the left, buried in white-green crust
      `<path d="M30,120 C60,140 90,170 110,200" stroke="#a51d1d" stroke-width="20" fill="none" stroke-linecap="round"/>` +
      `<rect x="80" y="196" width="90" height="40" rx="8" fill="url(#clamp)"/><circle cx="150" cy="216" r="9" fill="#5a4513"/>` +
      `<ellipse cx="120" cy="234" rx="32" ry="15" fill="url(#lead)"/>` +
      `<ellipse cx="118" cy="222" rx="86" ry="52" fill="url(#crustglow)" opacity="0.9"/>` +
      `<ellipse cx="118" cy="222" rx="80" ry="48" fill="#fff" filter="url(#crust)"/>` +
      `<ellipse cx="110" cy="214" rx="58" ry="32" fill="#fff" filter="url(#crust)"/>` +
      pts(18, (i) => { const [x, y] = polar(118, 222, 30 + (i % 4) * 12, i * 21); return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${(3 + (i % 3) * 2).toFixed(1)}" fill="#d9ead6" stroke="#9fbf9b" stroke-width="0.8"/>`; }) +
      `<text x="132" y="290" ${FONT} font-size="26" font-weight="800" fill="#c62828">+</text>` +
      `<text x="292" y="270" ${FONT} font-size="26" font-weight="800" fill="#8a9098">−</text>`,
  );
}

/* ---------- Interior ---------- */

function dash() {
  return photo(
    lin("glass", [[0, "#bcd3ea"], [1, "#eef3f8"]]) +
      lin("dashtop", [[0, "#2b3037"], [1, "#16191d"]]) +
      lin("lthr", [[0, "#3a3f46"], [1, "#16191d"]], 0.4, 1) +
      lin("screen", [[0, "#0e2238"], [1, "#081626"]]) +
      rad("dial", [[0, "#0f1824"], [1, "#05080c"]]),
    `<rect width="${W}" height="${H}" fill="url(#glass)"/>` +
      `<path d="M0,110 Q80,90 150,104 T300,96 T400,104 V170 H0 Z" fill="#7d9a77" opacity="0.55" filter="url(#soft)"/>` +
      `<path d="M-10,0 L60,0 L10,200 L-10,200 Z" fill="#111" /><path d="M400,0 L330,0 L380,200 L400,200 Z" fill="#111"/>` +
      // dash with the cluster, centre screen and vents
      `<path d="M-10,170 C100,150 290,150 400,170 L400,520 L-10,520 Z" fill="url(#dashtop)"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.18"/>` +
      `<path d="M-10,176 C100,156 290,156 400,176" fill="none" stroke="#fff" stroke-opacity="0.08" stroke-width="6"/>` +
      `<path d="M70,206 C110,190 210,190 250,206 L246,268 C206,276 114,276 74,268 Z" fill="#06080b"/>` +
      `<circle cx="120" cy="236" r="28" fill="url(#dial)" stroke="#3aa0ff" stroke-opacity="0.45" stroke-width="2"/><circle cx="200" cy="236" r="28" fill="url(#dial)" stroke="#3aa0ff" stroke-opacity="0.45" stroke-width="2"/>` +
      `<line x1="120" y1="236" x2="104" y2="250" stroke="#ff5a1f" stroke-width="2.4"/><line x1="200" y1="236" x2="184" y2="252" stroke="#ff5a1f" stroke-width="2.4"/>` +
      `<g transform="rotate(4 330 260)"><rect x="282" y="212" width="98" height="70" rx="8" fill="#0b0d10" stroke="#3a3f46"/><rect x="288" y="218" width="86" height="58" rx="4" fill="url(#screen)"/>` +
      `<rect x="294" y="226" width="40" height="22" rx="3" fill="#1d4f8a"/><rect x="338" y="226" width="30" height="10" rx="2" fill="#2d6bb3"/><rect x="338" y="240" width="30" height="8" rx="2" fill="#244a74"/><rect x="294" y="254" width="74" height="14" rx="3" fill="#143150"/></g>` +
      `<rect x="282" y="300" width="40" height="18" rx="5" fill="#0b0d10"/><rect x="330" y="300" width="40" height="18" rx="5" fill="#0b0d10"/>` +
      // steering wheel in front, cut by the bottom of the frame
      `<g filter="url(#sh)"><circle cx="160" cy="400" r="132" fill="none" stroke="url(#lthr)" stroke-width="28"/>` +
      `<circle cx="160" cy="400" r="132" fill="none" stroke="#fff" stroke-opacity="0.08" stroke-width="2" stroke-dasharray="3 5"/>` +
      `<path d="M40,410 C80,380 120,370 160,370 C200,370 240,380 280,410 L260,440 C230,420 200,414 160,414 C120,414 90,420 60,440 Z" fill="#1c1f24"/>` +
      `<ellipse cx="160" cy="400" rx="44" ry="36" fill="#22262c" stroke="#3a3f46"/>` +
      `<rect x="84" y="396" width="26" height="14" rx="4" fill="#2e333a"/><rect x="210" y="396" width="26" height="14" rx="4" fill="#2e333a"/>` +
      `<path d="M50,360 C70,300 110,272 160,268" fill="none" stroke="#fff" stroke-opacity="0.15" stroke-width="5" stroke-linecap="round"/></g>`,
  );
}

function rearSeats() {
  const seat = (x, w) =>
    `<g filter="url(#sh)"><path d="M${x},150 C${x},120 ${x + 10},110 ${x + w / 2},108 C${x + w - 10},110 ${x + w},120 ${x + w},150 L${x + w - 4},330 L${x + 4},330 Z" fill="url(#fab)"/>` +
    `<path d="M${x + 14},160 L${x + w - 14},160 M${x + 14},230 L${x + w - 14},230" stroke="#16191d" stroke-opacity="0.5" stroke-width="2"/>` +
    `<rect x="${x + w / 2 - 30}" y="52" width="60" height="44" rx="14" fill="url(#fab)"/><rect x="${x + w / 2 - 14}" y="96" width="4" height="16" fill="#9aa3ad"/><rect x="${x + w / 2 + 10}" y="96" width="4" height="16" fill="#9aa3ad"/></g>`;
  return photo(
    lin("fab", [[0, "#5b616a"], [0.5, "#454a52"], [1, "#30343a"]], 0.3, 1) +
      lin("cush", [[0, "#50565e"], [1, "#2c3035"]]) +
      lin("win", [[0, "#cfe0f0"], [1, "#9db5cc"]]) +
      `<clipPath id="fabclip"><rect x="20" y="40" width="350" height="440"/></clipPath>`,
    `<rect width="${W}" height="${H}" fill="#1f2328"/>` +
      `<path d="M-10,20 L60,20 L40,200 L-10,220 Z" fill="url(#win)" opacity="0.8"/><path d="M400,20 L330,20 L350,200 L400,220 Z" fill="url(#win)" opacity="0.8"/>` +
      `<rect x="-10" y="0" width="410" height="24" fill="#2b2f35"/>` +
      seat(30, 110) + seat(140, 110) + seat(250, 110) +
      // cushion
      `<path d="M20,320 C120,306 270,306 370,320 L380,420 C270,436 120,436 10,420 Z" fill="url(#cush)" filter="url(#sh)"/>` +
      `<path d="M140,318 L136,424 M250,318 L254,424" stroke="#16191d" stroke-opacity="0.55" stroke-width="2"/>` +
      `<rect width="${W}" height="${H}" filter="url(#weave)" opacity="0.4" clip-path="url(#fabclip)"/>` +
      // belts and buckles
      `<path d="M60,110 L96,320" stroke="#15181c" stroke-width="9"/><path d="M330,110 L294,320" stroke="#15181c" stroke-width="9"/>` +
      `<rect x="128" y="300" width="16" height="30" rx="3" fill="#0d0f12"/><rect x="246" y="300" width="16" height="30" rx="3" fill="#0d0f12"/>` +
      `<path d="M-10,430 L400,430 L400,520 L-10,520 Z" fill="#15181c"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.15"/>`,
  );
}

function bolsterWear() {
  const perf = pts(12, (r) => pts(14, (c) => `<circle cx="${30 + c * 26 + (r % 2) * 13}" cy="${150 + r * 22}" r="1.6" fill="#0d0e10" opacity="0.55"/>`));
  return photo(
    lin("lthr", [[0, "#55473d"], [0.5, "#3c322b"], [1, "#2a231e"]], 0.3, 1) +
      lin("bol", [[0, "#5e4f44"], [0.6, "#42372f"], [1, "#2b241f"]]) +
      rad("worn", [[0, "#8a7a6b"], [0.55, "#6e5f52", 0.8], [1, "#6e5f52", 0]]) +
      `<clipPath id="bolclip"><path d="M-10,60 C80,40 170,60 200,120 C220,170 220,360 200,520 L-10,520 Z"/></clipPath>`,
    `<rect width="${W}" height="${H}" fill="url(#lthr)"/>` +
      // the seat back face with perforated inserts, stitched seams
      perf +
      `<path d="M220,120 C230,200 232,360 222,520" fill="none" stroke="#1a1512" stroke-width="3"/>` +
      `<path d="M226,120 C236,200 238,360 228,520" fill="none" stroke="#9c8a78" stroke-width="1.3" stroke-dasharray="4 4"/>` +
      // the side bolster, rounded toward the lens
      `<path d="M-10,60 C80,40 170,60 200,120 C220,170 220,360 200,520 L-10,520 Z" fill="url(#bol)" filter="url(#sh)"/>` +
      `<g clip-path="url(#bolclip)">` +
      `<path d="M40,80 C100,70 150,90 170,140" fill="none" stroke="#fff" stroke-opacity="0.15" stroke-width="10" filter="url(#blur2)"/>` +
      // wear: a pale rubbed patch with crazed cracks and a short split showing foam
      `<ellipse cx="110" cy="250" rx="96" ry="76" fill="url(#worn)"/>` +
      pts(14, (i) => { const [x1, y1] = polar(110, 250, 16 + (i % 3) * 10, i * 26); const [x2, y2] = polar(110, 250, 60 + (i % 4) * 12, i * 26 + 8); const [mx, my] = polar(110, 250, 40, i * 26 + 18); return `<path d="M${f1(x1)},${f1(y1)} Q${f1(mx)},${f1(my)} ${f1(x2)},${f1(y2)}" fill="none" stroke="#2b221c" stroke-width="${(1 + (i % 2)).toFixed(1)}" stroke-linecap="round"/>`; }) +
      `<path d="M76,268 C96,256 124,254 150,262 C128,276 100,282 76,268 Z" fill="#e3c77a"/>` +
      `<path d="M76,268 C96,256 124,254 150,262" fill="none" stroke="#1e1814" stroke-width="2.6"/>` +
      `<path d="M78,270 C100,280 128,276 150,264" fill="none" stroke="#1e1814" stroke-width="1.6"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.3"/>` +
      `</g>` +
      `<path d="M-10,60 C80,40 170,60 200,120 C220,170 220,360 200,520" fill="none" stroke="#9c8a78" stroke-width="1.3" stroke-dasharray="4 4" transform="translate(-8 6)"/>`,
  );
}

/* ---------- Underbody ---------- */

function frontUnder() {
  return photo(
    rad("lamp", [[0, "#fff", 0.32], [0.5, "#fff", 0.08], [1, "#000", 0]], 0.45, 0.45, 0.6) +
      lin("black", [[0, "#2a2e33"], [1, "#0f1114"]]) +
      lin("pan", [[0, "#7d858e"], [0.5, "#5a6169"], [1, "#3a4047"]]) +
      lin("pipe", [[0, "#8e8a83"], [0.5, "#5e5a54"], [1, "#3a3733"]]) +
      lin("boot", [[0, "#2a2d31"], [1, "#0c0d0f"]]),
    `<rect width="${W}" height="${H}" fill="#0a0b0d"/>` +
      `<rect width="${W}" height="${H}" fill="url(#black)" opacity="0.8"/>` +
      // subframe crossmember and control arms
      `<path d="M-10,90 L400,70 L400,120 L-10,140 Z" fill="#1a1d21" stroke="#2f343a"/>` +
      `<path d="M10,150 L130,200 L120,230 L0,190 Z" fill="#202328"/><path d="M380,140 L270,196 L280,226 L392,180 Z" fill="#202328"/>` +
      // oil pan with drain plug, clean and dry
      `<g filter="url(#sh)"><path d="M120,170 L280,166 L292,300 L110,306 Z" fill="url(#pan)" stroke="#2b3036"/>` +
      `<path d="M128,184 L272,180" stroke="#fff" stroke-opacity="0.2" stroke-width="3"/><circle cx="200" cy="270" r="10" fill="#3a4047" stroke="#9aa2ab"/></g>` +
      // axle boots
      `<path d="M0,250 C40,240 80,246 110,252" stroke="#0e1012" stroke-width="22" stroke-linecap="round"/>` +
      pts(5, (i) => `<ellipse cx="${30 + i * 14}" cy="${248 + i * 0.6}" rx="5" ry="13" fill="url(#boot)"/>`) +
      `<path d="M290,252 C320,246 360,240 400,250" stroke="#0e1012" stroke-width="22" stroke-linecap="round"/>` +
      // front exhaust pipe running back, and the transmission behind
      `<path d="M210,310 C214,360 220,420 226,530" stroke="url(#pipe)" stroke-width="26" fill="none"/>` +
      `<path d="M204,312 C208,360 213,420 218,530" stroke="#fff" stroke-opacity="0.12" stroke-width="3" fill="none"/>` +
      `<path d="M90,330 L330,326 L350,520 L70,520 Z" fill="#16181b" opacity="0.8"/>` +
      `<rect width="${W}" height="${H}" fill="url(#lamp)"/>` +
      grainOver(0.2),
  );
}

function exhaust() {
  const coil = pts(8, (i) => `<ellipse cx="318" cy="${150 + i * 20}" rx="38" ry="9" fill="none" stroke="#2a2e33" stroke-width="9"/><ellipse cx="318" cy="${150 + i * 20}" rx="38" ry="9" fill="none" stroke="#6b737c" stroke-width="2" stroke-dasharray="40 200"/>`);
  return photo(
    rad("lamp", [[0, "#fff", 0.28], [0.6, "#fff", 0.05], [1, "#000", 0]], 0.4, 0.5, 0.65) +
      lin("pipe", [[0, "#b9b2a7"], [0.45, "#7d766c"], [1, "#44403a"]]) +
      lin("muff", [[0, "#a7a096"], [0.5, "#6d675e"], [1, "#3c3833"]]) +
      lin("shield", [[0, "#d1d5da"], [1, "#8a9098"]]),
    `<rect width="${W}" height="${H}" fill="#0b0c0e"/>` +
      // floor pan with heat shield
      `<path d="M-10,0 L400,0 L400,90 L-10,110 Z" fill="#1d2024"/>` +
      `<path d="M30,30 L250,22 L256,110 L30,120 Z" fill="url(#shield)" opacity="0.55"/>` +
      pts(10, (i) => `<path d="M${40 + i * 21},28 l0,86" stroke="#6b717a" stroke-opacity="0.5" stroke-width="2"/>`) +
      // pipe from the top into the muffler, out to the tail
      `<path d="M150,-10 C150,80 140,160 140,220" stroke="url(#pipe)" stroke-width="28" fill="none"/>` +
      `<g filter="url(#sh)"><rect x="70" y="210" width="150" height="190" rx="40" fill="url(#muff)"/>` +
      `<path d="M84,232 L206,232 M84,378 L206,378" stroke="#2f2c28" stroke-width="3"/><path d="M88,240 C90,300 90,340 88,370" stroke="#fff" stroke-opacity="0.2" stroke-width="5"/></g>` +
      `<path d="M150,400 C150,450 170,490 210,540" stroke="url(#pipe)" stroke-width="24" fill="none"/>` +
      `<rect x="138" y="128" width="24" height="10" rx="3" fill="#202326"/><path d="M150,128 L190,100" stroke="#202326" stroke-width="6"/>` +
      // rear coil spring and shock
      `<rect x="306" y="90" width="24" height="330" rx="8" fill="#22262b"/><rect x="312" y="96" width="5" height="320" fill="#fff" opacity="0.12"/>` +
      coil +
      `<path d="M240,420 L400,400 L400,450 L240,470 Z" fill="#1d2024" stroke="#30353b"/>` +
      `<rect width="${W}" height="${H}" fill="url(#lamp)"/>` +
      grainOver(0.2),
  );
}

function rustSubframe() {
  return photo(
    rad("lamp", [[0, "#fff", 0.3], [0.55, "#fff", 0.06], [1, "#000", 0]], 0.5, 0.45, 0.65) +
      lin("beam", [[0, "#3d3f42"], [0.5, "#2a2c2f"], [1, "#17181a"]]) +
      `<clipPath id="beamclip"><path d="M-10,150 L400,110 L400,330 L-10,370 Z"/></clipPath>` +
      `<clipPath id="armclip"><path d="M60,360 L140,350 L200,520 L110,520 Z"/></clipPath>`,
    `<rect width="${W}" height="${H}" fill="#0c0d0f"/>` +
      `<path d="M-10,0 L400,0 L400,80 L-10,110 Z" fill="#1b1d20"/>` +
      // the subframe beam across the frame, then a trailing arm below
      `<path d="M-10,150 L400,110 L400,330 L-10,370 Z" fill="url(#beam)"/>` +
      `<g clip-path="url(#beamclip)">` +
      `<rect width="${W}" height="${H}" fill="#a4521d" filter="url(#rust)"/>` +
      `<rect width="${W}" height="${H}" fill="#5c2a0c" filter="url(#rustfine)" opacity="0.8"/>` +
      // flaking: pale scale lifting at the edges of the worst patches
      pts(22, (i) => `<path d="M${30 + ((i * 53) % 340)},${180 + ((i * 37) % 140)} l${6 + (i % 4) * 3},-3 l2,${5 + (i % 3) * 2} z" fill="#d98a4b" opacity="0.8"/>`) +
      `<path d="M-10,160 L400,120" stroke="#fff" stroke-opacity="0.08" stroke-width="6"/>` +
      `</g>` +
      `<path d="M-10,150 L400,110 M-10,370 L400,330" stroke="#0a0a0b" stroke-width="3"/>` +
      `<path d="M60,360 L140,350 L200,520 L110,520 Z" fill="url(#beam)"/>` +
      `<g clip-path="url(#armclip)"><rect width="${W}" height="${H}" fill="#a4521d" filter="url(#rust)" opacity="0.7"/></g>` +
      `<circle cx="100" cy="370" r="16" fill="#2c2e31" stroke="#4a4d51" stroke-width="3"/><circle cx="100" cy="370" r="6" fill="#77502f"/>` +
      `<path d="M260,340 C280,420 300,470 330,530" stroke="#1d1f22" stroke-width="18"/>` +
      `<rect width="${W}" height="${H}" fill="url(#lamp)"/>` +
      grainOver(0.22),
  );
}

/* ---------- Guided wheel and tread shots ---------- */

/* The wheel shot lines up with the wheel outline, which is drawn on the same grid but fitted by width, so
   this drawing runs taller than the grid (the extra sky and ground fall outside the viewfinder). */
export function wheelShot() {
  const cx = 195, cy = 262;
  const spoke = (deg) => {
    const a = polar(cx, cy, 30, deg - 14), b = polar(cx, cy, 78, deg - 6), c = polar(cx, cy, 78, deg + 6), d = polar(cx, cy, 30, deg + 14);
    return `<path d="M${f1(a[0])},${f1(a[1])} L${f1(b[0])},${f1(b[1])} L${f1(c[0])},${f1(c[1])} L${f1(d[0])},${f1(d[1])} Z" fill="url(#alloy)" stroke="#5a626c" stroke-width="0.8"/>`;
  };
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="780" height="1600" viewBox="0 -140 390 800" preserveAspectRatio="xMidYMid slice">` +
    `<defs>${FILTERS}` +
    lin("paint", PAINT, 0.2, 1) + lin("alloy", [[0, "#f1f4f7"], [0.5, "#b8c0c9"], [1, "#77818c"]], 1, 1) +
    rad("tire", [[0.78, "#1b1d20"], [0.9, "#2b2e32"], [1, "#121315"]]) + lin("ground", [[0, "#7b828b"], [1, "#4b5159"]]) +
    rad("well", [[0, "#050607"], [1, "#16181b"]]) +
    `</defs>` +
    `<rect x="0" y="-140" width="390" height="800" fill="url(#paint)"/>` +
    `<path d="M0,40 C120,30 270,30 390,40" stroke="#fff" stroke-opacity="0.15" stroke-width="14" filter="url(#blur2)"/>` +
    `<rect x="0" y="382" width="390" height="280" fill="url(#ground)"/>` +
    `<rect x="0" y="382" width="390" height="280" filter="url(#grain)" opacity="0.4"/>` +
    `<path d="M${f1(polar(cx, cy, 150, 190)[0])},${f1(polar(cx, cy, 150, 190)[1])} A150,150 0 0 1 ${f1(polar(cx, cy, 150, 350)[0])},${f1(polar(cx, cy, 150, 350)[1])} L${f1(polar(cx, cy, 150, 350)[0])},382 L${f1(polar(cx, cy, 150, 190)[0])},382 Z" fill="url(#well)"/>` +
    `<ellipse cx="${cx}" cy="382" rx="140" ry="10" fill="#000" opacity="0.5" filter="url(#blur2)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="118" fill="url(#tire)"/>` +
    pts(36, (i) => { const [x1, y1] = polar(cx, cy, 112, i * 10); const [x2, y2] = polar(cx, cy, 118, i * 10 + 4); return `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="#0a0b0c" stroke-width="3"/>`; }) +
    `<circle cx="${cx}" cy="${cy}" r="82" fill="url(#alloy)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="74" fill="#2a2f35"/>` +
    `<circle cx="${cx}" cy="${cy}" r="66" fill="#8a9199" opacity="0.5"/>` +
    spoke(-90) + spoke(-18) + spoke(54) + spoke(126) + spoke(198) +
    `<circle cx="${cx}" cy="${cy}" r="24" fill="url(#alloy)" stroke="#5a626c"/>` +
    pts(5, (i) => { const [x, y] = polar(cx, cy, 36, -90 + i * 72); return `<circle cx="${f1(x)}" cy="${f1(y)}" r="4.6" fill="#d5dbe1" stroke="#4a525b"/>`; }) +
    `<circle cx="${cx}" cy="${cy}" r="9" fill="#262a30"/>` +
    `<circle cx="${cx}" cy="${cy}" r="80" fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="1.4"/>` +
    `</svg>`
  );
}

/* The gauge in the tread, laid out on the dotted box. */
export function treadShot(frame) {
  const cx = frame.x + frame.w / 2;
  const cy = frame.y + frame.h / 2;
  const grooves = pts(5, (i) => `<rect x="${12 + i * 78}" y="-20" width="26" height="560" fill="#0b0c0d"/><rect x="${12 + i * 78}" y="-20" width="4" height="560" fill="#2b2e32"/>`);
  const sipes = pts(5, (c) => pts(14, (r) => `<path d="M${42 + c * 78},${r * 40} l40,10" stroke="#0d0e10" stroke-width="2"/>`));
  return photo(
    lin("rub", [[0, "#2d3034"], [1, "#16181b"]]) +
      lin("gauge", [[0, "#f7f8f9"], [0.5, "#d9dde2"], [1, "#aeb5bd"]], 1, 0) +
      lin("brass", [[0, "#f2d27a"], [1, "#b58a2a"]], 1, 0),
    `<rect width="${W}" height="${H}" fill="url(#rub)"/>` +
      `<rect width="${W}" height="${H}" filter="url(#grain)" opacity="0.4"/>` +
      grooves + sipes +
      `<g transform="translate(${cx} ${cy}) rotate(-4)" filter="url(#sh)">` +
      `<rect x="-34" y="-120" width="68" height="200" rx="10" fill="url(#gauge)" stroke="#7d858e"/>` +
      pts(16, (i) => `<rect x="-34" y="${-100 + i * 10}" width="${i % 4 === 0 ? 20 : 11}" height="1.6" fill="#1b1e22"/>`) +
      pts(4, (i) => `<text x="-8" y="${-96 + i * 40}" ${FONT} font-size="10" font-weight="700" fill="#1b1e22">${(i + 1) * 4}</text>`) +
      `<rect x="10" y="-112" width="18" height="168" rx="3" fill="url(#brass)"/>` +
      `<text x="19" y="-40" text-anchor="middle" ${FONT} font-size="9" font-weight="800" fill="#4b3708" transform="rotate(-90 19 -40)">32nds</text>` +
      `<rect x="-6" y="80" width="12" height="44" fill="url(#gauge)" stroke="#7d858e"/>` +
      `</g>`,
  );
}

/* Three photos per section: two with nothing wrong, then one showing an issue. */
export const SECTION_MOCKS = {
  exterior: [
    { draw: headlight, part: "Passenger headlight and front bumper", issue: "Passenger headlight, light haze on the lens, minor" },
    { draw: mirrorDoor, part: "Driver mirror and front door", issue: "Driver mirror, scuffed housing, minor" },
    { draw: bumperScuff, part: "Rear bumper, passenger corner", issue: "Rear bumper, passenger corner, scuffs and scratches through the paint with a small crack, moderate" },
  ],
  tires: [
    { draw: brake, part: "Driver front brake through the spokes", issue: "Driver front brake, lip on the rotor edge, minor" },
    { draw: sidewall, part: "Passenger rear tire sidewall, size and date code", issue: "Passenger rear sidewall, scuff, minor" },
    { draw: curbRash, part: "Driver front wheel", issue: "Driver front wheel, curb rash along the rim lip, moderate" },
  ],
  hood: [
    { draw: engineBay, part: "Engine bay overview", issue: "Engine bay, dusty, minor" },
    { draw: dipstick, part: "Oil dipstick, level between the marks, clean amber oil", issue: "Oil dipstick, oil due for a change, minor" },
    { draw: batteryCorrosion, part: "Battery", issue: "Battery positive terminal, heavy corrosion on the post and clamp, moderate" },
  ],
  interior: [
    { draw: dash, part: "Dash, steering wheel and center screen", issue: "Dash, light scuffs on the trim, minor" },
    { draw: rearSeats, part: "Rear seats", issue: "Rear seat, light stain on the cushion, minor" },
    { draw: bolsterWear, part: "Driver seat bolster", issue: "Driver seat bolster, worn and cracked leather with a split to the foam, moderate" },
  ],
  underbody: [
    { draw: frontUnder, part: "Front underbody, oil pan and subframe", issue: "Front underbody, light surface rust, minor" },
    { draw: exhaust, part: "Exhaust, muffler and rear suspension", issue: "Exhaust hanger, worn rubber, minor" },
    { draw: rustSubframe, part: "Rear subframe", issue: "Rear subframe, heavy surface rust with flaking scale, moderate" },
  ],
};

export function sectionMock(section, index) {
  const list = SECTION_MOCKS[section];
  return list ? list[((index % list.length) + list.length) % list.length] : null;
}

/* ---------- Road test and the inspector overview ---------- */

/* Through the windshield on the road test: a two-lane highway, the hood line and the cluster below. */
export function roadPhoto() {
  const dashes = pts(7, (i) => {
    const t = i / 7;
    const y = 250 + t * t * 260;
    const w = 1.5 + t * 6;
    const h = 4 + t * t * 40;
    return `<path d="M${f1(195 + t * 8 - w / 2)},${f1(y)} L${f1(195 + t * 8 + w / 2)},${f1(y)} L${f1(195 + t * 12 + w)},${f1(y + h)} L${f1(195 + t * 12 - w)},${f1(y + h)} Z" fill="#f3f1e9" opacity="0.9"/>`;
  });
  return photo(
    lin("sky", [[0, "#6f9fd0"], [0.6, "#b7d0e8"], [1, "#e6eef5"]]) +
      lin("road", [[0, "#6d7076"], [1, "#3e4146"]]) +
      lin("hill", [[0, "#7d9a73"], [1, "#5f7a58"]]) +
      lin("dashtop", [[0, "#24282e"], [1, "#101215"]]) +
      rad("glare", [[0, "#fff", 0.35], [1, "#fff", 0]], 0.7, 0.2, 0.5),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
      `<path d="M-10,130 C40,110 90,96 140,108 C190,120 230,104 280,96 C330,88 370,104 400,112 L400,250 L-10,250 Z" fill="#8aa1b8" opacity="0.55" filter="url(#soft)"/>` +
      `<path d="M-10,190 C60,170 120,176 170,196 C210,212 260,188 320,178 C360,172 390,182 400,186 L400,262 L-10,262 Z" fill="url(#hill)"/>` +
      // road to the horizon, shoulders, centre dashes
      `<path d="M188,248 L202,248 L420,520 L-30,520 Z" fill="url(#road)"/>` +
      `<path d="M188,248 L-30,520" stroke="#f3f1e9" stroke-width="3"/><path d="M202,248 L420,520" stroke="#f3f1e9" stroke-width="3"/>` +
      dashes +
      `<rect x="0" y="240" width="${W}" height="280" filter="url(#grain)" opacity="0.15"/>` +
      // a car well ahead
      `<rect x="212" y="262" width="16" height="10" rx="2" fill="#2a2f36"/><rect x="213" y="268" width="3" height="2" fill="#e04b3a"/><rect x="224" y="268" width="3" height="2" fill="#e04b3a"/>` +
      // windshield glare, the A-pillar, mirror and the dash below
      `<rect width="${W}" height="${H}" fill="url(#glare)"/>` +
      `<path d="M-10,0 L30,0 L-10,300 Z" fill="#0e1013"/>` +
      `<path d="M150,0 L240,0 L238,36 C238,46 230,52 220,52 L170,52 C160,52 152,46 152,36 Z" fill="#15181c"/><rect x="158" y="8" width="74" height="36" rx="6" fill="#55657a" opacity="0.8"/>` +
      `<path d="M-10,400 C100,380 290,380 400,400 L400,520 L-10,520 Z" fill="url(#dashtop)"/>` +
      `<path d="M-10,404 C100,384 290,384 400,404" stroke="#3a4048" stroke-width="2" fill="none"/>` +
      `<path d="M40,520 C60,450 120,420 190,420 C260,420 320,450 340,520" fill="none" stroke="#1a1d22" stroke-width="26"/>` +
      `<path d="M58,500 C80,452 130,432 190,432" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="3"/>`,
  );
}

/* Aftermarket tint: the front door glass much darker than the windshield, with a lifted bubble at the edge. */
export function tintPhoto() {
  return photo(
    lin("sky", [[0, "#a8c2dc"], [1, "#eef2f6"]]) +
      lin("paint", PAINT, 0.2, 1) +
      lin("tint", [[0, "#151a20"], [0.6, "#0b0e12"], [1, "#06080a"]], 0.3, 1) +
      lin("factory", [[0, "#7f97ad"], [1, "#4d6276"]], 0.3, 1) +
      lin("chrome", [[0, "#e9edf1"], [1, "#8d97a2"]]),
    `<rect width="${W}" height="${H}" fill="url(#sky)"/>` +
      `<path d="M0,70 Q90,52 170,66 T330,60 T400,64 V120 H0 Z" fill="#7d9a77" opacity="0.5" filter="url(#soft)"/>` +
      // roof and pillars
      `<path d="M-10,90 L400,70 L400,104 L-10,126 Z" fill="url(#paint)"/>` +
      // windshield edge on the left: factory glass, light, you can see the seat through it
      `<path d="M-10,126 L60,122 L20,300 L-10,302 Z" fill="url(#factory)" opacity="0.85"/>` +
      `<path d="M-6,200 C10,190 26,196 30,214 L22,260 L-6,262 Z" fill="#2c333c" opacity="0.6"/>` +
      `<path d="M60,122 L20,300" stroke="#0d0f12" stroke-width="14"/>` +
      // front door glass, deep tint
      `<path d="M74,120 L330,106 C362,104 380,120 386,140 L392,296 L34,304 Z" fill="url(#tint)"/>` +
      `<path d="M120,118 L180,114 L86,300 L46,302 Z" fill="#fff" opacity="0.07"/>` +
      `<path d="M230,112 L250,110 L170,298 L156,298 Z" fill="#fff" opacity="0.05"/>` +
      // the film lifting at the edge: a pale bubble and a ragged gap near the trim
      `<ellipse cx="350" cy="252" rx="22" ry="13" fill="#5f6b78" opacity="0.65"/><ellipse cx="346" cy="248" rx="10" ry="5" fill="#cfd8e2" opacity="0.5"/>` +
      `<path d="M74,124 L330,110 C356,108 372,120 378,136" fill="none" stroke="#56606b" stroke-width="2.5" stroke-dasharray="7 3 4 5"/>` +
      `<path d="M74,120 L330,106 C362,104 380,120 386,140 L392,296" fill="none" stroke="#0a0b0d" stroke-width="6"/>` +
      `<path d="M34,304 L392,296" stroke="url(#chrome)" stroke-width="7"/>` +
      // door below, with the mirror at the corner
      `<path d="M-10,306 L400,298 L400,520 L-10,520 Z" fill="url(#paint)"/>` +
      `<path d="M-10,340 C140,332 270,328 400,326" fill="none" stroke="#fff" stroke-opacity="0.14" stroke-width="14" filter="url(#blur2)"/>` +
      `<path d="M-10,420 C140,414 270,410 400,408" fill="none" stroke="#c7cfd9" stroke-opacity="0.45" stroke-width="2"/>` +
      `<rect x="240" y="440" width="96" height="24" rx="12" fill="#5d6672" stroke="#1c2127"/>` +
      `<g filter="url(#sh)"><path d="M14,296 C6,270 18,250 52,248 C84,246 98,262 96,286 C94,312 76,328 48,330 C26,332 18,316 14,296 Z" fill="url(#paint)"/>` +
      `<path d="M24,294 C20,274 30,262 52,260 C76,258 86,270 84,288 C82,306 70,316 50,318 C34,320 26,308 24,294 Z" fill="#9db6cf"/></g>` +
      grainOver(0.12),
  );
}
