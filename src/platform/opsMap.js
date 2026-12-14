/*
 * The Open jobs map's geometry, as pure functions (OpsMap.jsx draws; docs/platform/decisions.md, "Open jobs map").
 * Everything lives on one plane: us-atlas's albers files are already projected by d3's geoAlbersUsa at scale 1300,
 * translate [487.5, 305] (a 975 × 610 plane, Alaska and Hawaii inset), and jobs, interstates and cities are projected
 * the same way. The view fits that plane into the canvas, then d3-zoom's transform zooms and pans it.
 */
import { geoAlbersUsa } from "d3-geo";
import { placeOf } from "./seed.js";

export const PROJ = geoAlbersUsa().scale(1300).translate([487.5, 305]);
export const PLANE = [975, 610];
/** Zoom levels (1 is the whole country). Below `region` the map is hexes only. From `region` to `pins` jobs are clusters. From `pins` each job is a pin. `mid` is where a clicked market lands. */
export const ZOOM = {min: 1, max: 32, region: 2.4, mid: 4.8, pins: 8, layers: 4, roads: 4, counties: 6, cities: 6, states: 3, metrosFrom: 2.5};
export const URGENCY = ["new", "dispatching", "claimed", "prism_processing"];   // a cluster takes its most urgent status's color
export const CLUSTER_PX = 36, FAN_PX = 14, MAX_FAN = 16;
export const METROS = [["Denver", 39.7392, -104.9903], ["Dallas", 32.7767, -96.797], ["Atlanta", 33.749, -84.388], ["Nashville", 36.1627, -86.7816], ["Salt Lake City", 40.7608, -111.891]]
  .map(([name, lat, lon]) => { const [x, y] = PROJ([lon, lat]); return {name, x, y}; });
export const ABBR = {"01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC","12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY","22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT","31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH","40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT","50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY"};
const STATE_NAME = {AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",DC:"District of Columbia",FL:"Florida",GA:"Georgia",HI:"Hawaii",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming"};

/**
 * Where a job goes on the plane, from its ZIP (seed.js placeOf): the seed's ZIP table or us-zips' centroid is exact;
 * a state's center (the ZIP wasn't found) is approximate, drawn hollow; with neither ZIP nor state there is no place
 * (placeOf's Dallas default is never drawn) and the job is "not on the map".
 */
export function positionOf(form = {}){
  const p = placeOf(form.zip, form.state);
  if (p.from === "default") return null;
  const q = PROJ([p.lon, p.lat]);
  if (!q) return null;
  const st = String(form.state || "").trim().toUpperCase();
  return {x: q[0], y: q[1], approx: p.from === "state", stateName: STATE_NAME[st] || st};
}

/** The fit of the plane into a W × H canvas: base coordinates are bx + f·x, by + f·y; d3-zoom's transform goes on top. */
export function fitOf(W, H){
  const f = Math.min(W / PLANE[0], H / PLANE[1]) * 0.94;
  return {f, bx: (W - PLANE[0] * f) / 2, by: (H - PLANE[1] * f) / 2};
}

/** The clustering step for a zoom level: clusters are recomputed only when this changes, so nodes don't jitter. */
export const clusterStep = k => Math.floor(Math.log2(Math.max(1, k)) * 2) / 2;

/**
 * Greedy clustering on the plane: jobs taken most urgent first join the first cluster whose center is within
 * CLUSTER_PX screen pixels (at the step's scale), else start one. A grid of cell size R keeps it linear.
 * `pts` are {job, x, y}; returns [{x, y, jobs}] with x, y the mean of the members.
 */
export function cluster(pts, f, step){
  const R = CLUSTER_PX / (f * 2 ** step), grid = new Map(), out = [];
  const key = (i, j) => i + ":" + j;
  const sorted = [...pts].sort((a, b) => URGENCY.indexOf(a.job.status) - URGENCY.indexOf(b.job.status) || String(a.job.id).localeCompare(String(b.job.id)));
  for (const p of sorted) {
    const gi = Math.floor(p.x / R), gj = Math.floor(p.y / R);
    let hit = null;
    for (let di = -1; di <= 1 && !hit; di++) for (let dj = -1; dj <= 1 && !hit; dj++)
      for (const c of grid.get(key(gi + di, gj + dj)) || []) if (Math.hypot(c.x - p.x, c.y - p.y) < R) { hit = c; break; }
    if (hit) { hit.members.push(p); hit.x = hit.members.reduce((a, m) => a + m.x, 0) / hit.members.length; hit.y = hit.members.reduce((a, m) => a + m.y, 0) / hit.members.length; }
    else { const c = {x: p.x, y: p.y, members: [p], gi, gj}; out.push(c); const k = key(gi, gj); grid.set(k, [...(grid.get(k) || []), c]); }
  }
  return out.map(c => ({x: c.x, y: c.y, jobs: c.members.map(m => m.job), approx: c.members.every(m => m.approx)}));
}

/** A cluster's color: its most urgent status. */
export const topStatus = jobs => URGENCY.find(s => jobs.some(j => j.status === s)) || "claimed";
/** A node's radius in pixels: 7 for one job, growing with the square root of the count, at most 30. */
export const nodeRadius = n => Math.min(30, 7 + 4.2 * Math.sqrt(Math.max(0, n - 1)));

/**
 * Pins with fan-out, in screen space: pins within FAN_PX of each other form a group around their first point; a group
 * of n > 1 is spread evenly on a ring of 15 + 2n pixels (two rings past 10), each pin joined to the true point by a
 * hairline. More than MAX_FAN at one place is one node instead ("n here"). `pts` are {job, sx, sy, approx}.
 */
export function fanOut(pts){
  const groups = [];
  for (const p of pts) { const g = groups.find(g => Math.hypot(g.x - p.sx, g.y - p.sy) < FAN_PX); if (g) g.members.push(p); else groups.push({x: p.sx, y: p.sy, members: [p]}); }
  const marks = [];
  for (const g of groups) {
    const n = g.members.length;
    if (n > MAX_FAN) { marks.push({type: "node", x: g.x, y: g.y, jobs: g.members.map(m => m.job), here: true}); continue; }
    const rings = n > 10 ? [g.members.slice(0, 10), g.members.slice(10)] : [g.members];
    rings.forEach((ring, ri) => {
      const r = n > 1 ? 15 + 2 * Math.min(n, 10) + ri * 18 : 0;
      ring.forEach((m, i) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / ring.length + ri * 0.3;
        marks.push({type: "pin", job: m.job, approx: m.approx, x: g.x + r * Math.cos(a), y: g.y + r * Math.sin(a), ax: g.x, ay: g.y, fanned: n > 1, group: n}); });
    });
  }
  return marks;
}

/**
 * Greedy label placement: candidates in priority order, each kept only if its box overlaps no box already taken
 * (marks are passed in first, as blockers) and it lies inside the canvas. `measure(text, px, weight)` gives a width.
 */
export function placeLabels(cands, blockers, W, H, measure){
  const taken = blockers.slice(), out = [];
  for (const c of cands) {
    const w = measure(c.text, c.size, c.weight), h = c.size + 2;
    const x0 = c.align === "left" ? c.x : c.x - w / 2, box = [x0 - 2, c.y - h / 2 - 1, x0 + w + 2, c.y + h / 2 + 1];
    if (box[0] < 4 || box[2] > W - 4 || box[1] < 4 || box[3] > H - 4) continue;
    if (taken.some(b => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
    taken.push(box); out.push({...c, x0, w});
  }
  return out;
}

/*
 * Hex dot-matrix of the Albers USA landmass. Centers are chosen once, by point-in-polygon against the states
 * (the Great Lakes stay empty because they are not part of a state). Colors are applied later from job positions:
 * quiet land stays seafoam, and hexes that contain or sit next to an open inspection take one of three
 * solid blues. Each cell is one flat color: there is no radial blend.
 * HEX_SIZE is the cell's center-to-vertex; HEX_DRAW is smaller, so a hairline of the ice canvas shows between hexes.
 */
export const HEX_SIZE = 2.7;
export const HEX_DRAW = HEX_SIZE * 0.8;
export const HEX_TILE = 150;
/** Distance bands on the plane, inner to outer: cobalt, royal, cerulean. Beyond the last band the cell stays seafoam. */
export const HEX_BANDS = [8, 14, 21];
export const HEX_BUCKETS = 7;
export const HEX_RAMP_AT = [0, 0.16, 0.33, 0.5, 0.66, 0.82, 1];
export const HEX_RAMP_HEX = ["#68C3B2", "#58B8A8", "#3A9BBE", "#2E7CC6", "#0B63F6", "#1B56B5", "#0B2A5B"];
const HEX_COS = [0, 1, 2, 3, 4, 5].map(i => Math.cos(-Math.PI / 2 + (Math.PI / 3) * i));
const HEX_SIN = [0, 1, 2, 3, 4, 5].map(i => Math.sin(-Math.PI / 2 + (Math.PI / 3) * i));

function pointInRing(x, y, ring){
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Land hex centers on the plane, as a Float32Array of [x, y, ...]. `features` are projected GeoJSON states. */
export function buildLandHexes(features, size = HEX_SIZE){
  const polys = [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const f of features) {
    const g = f.geometry;
    if (!g) continue;
    const parts = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poly of parts) {
      const ring = poly[0];
      if (!ring || ring.length < 3) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const x = ring[i][0], y = ring[i][1];
        if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
      }
      if (x0 < minX) minX = x0; if (y0 < minY) minY = y0; if (x1 > maxX) maxX = x1; if (y1 > maxY) maxY = y1;
      polys.push({rings: poly, x0, y0, x1, y1});
    }
  }
  const CELL = 40, grid = new Map();
  for (const poly of polys) {
    const i0 = Math.floor(poly.x0 / CELL), i1 = Math.floor(poly.x1 / CELL);
    const j0 = Math.floor(poly.y0 / CELL), j1 = Math.floor(poly.y1 / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = i + ":" + j, bucket = grid.get(k);
      if (bucket) bucket.push(poly); else grid.set(k, [poly]);
    }
  }
  const inside = (x, y) => {
    const list = grid.get((Math.floor(x / CELL)) + ":" + Math.floor(y / CELL));
    if (!list) return false;
    for (let p = 0; p < list.length; p++) {
      const poly = list[p];
      if (x < poly.x0 || x > poly.x1 || y < poly.y0 || y > poly.y1) continue;
      if (!pointInRing(x, y, poly.rings[0])) continue;
      let hole = false;
      for (let h = 1; h < poly.rings.length; h++) if (pointInRing(x, y, poly.rings[h])) { hole = true; break; }
      if (!hole) return true;
    }
    return false;
  };
  const DX = Math.sqrt(3) * size, DY = 1.5 * size;
  const cols = Math.ceil((maxX - minX) / DX) + 3, rows = Math.ceil((maxY - minY) / DY) + 3;
  const pts = [];
  for (let row = -1; row < rows; row++) {
    const y = minY + row * DY, xoff = (row & 1) ? DX / 2 : 0;
    for (let col = -1; col < cols; col++) {
      const x = minX + col * DX + xoff;
      if (inside(x, y)) pts.push(x, y);
    }
  }
  return Float32Array.from(pts);
}

/** One pointy-top hex appended to a canvas path, in plane coordinates. */
export function appendHex(path, x, y, r){
  path.moveTo(x + r * HEX_COS[0], y + r * HEX_SIN[0]);
  for (let i = 1; i < 6; i++) path.lineTo(x + r * HEX_COS[i], y + r * HEX_SIN[i]);
  path.closePath();
}

/**
 * Discrete step at each hex, 0..3. 0 is seafoam. 1, 2, 3 are cerulean, royal, and cobalt.
 * A single inspection stays on the quieter step. A busy market (several inspections close together)
 * steps up to cobalt. The boundary is a hard distance, so cells do not blend into a glow.
 */
export function hexTones(xy, pts){
  const n = xy.length >> 1, out = new Float32Array(n);
  const [core, mid, edge] = HEX_BANDS;
  const edge2 = edge * edge, mid2 = mid * mid, core2 = core * core;
  for (let i = 0; i < n; i++) {
    const x = xy[i * 2], y = xy[i * 2 + 1];
    let best = edge2 + 1, count = 0;
    for (let p = 0; p < pts.length; p++) {
      const dx = x - pts[p].x, dy = y - pts[p].y, d2 = dx * dx + dy * dy;
      if (d2 <= edge2) count++;
      if (d2 < best) best = d2;
    }
    if (best > edge2) continue;
    let step = best <= core2 ? 3 : best <= mid2 ? 2 : 1;
    if (count <= 1) step = 1;
    else if (count < 4) step = Math.min(step, 2);
    else if (best <= mid2) step = 3;
    out[i] = step;
  }
  return out;
}

export function hexBucket(t){ return t | 0; }

const REGION_NAME = {Dallas: "Dallas–Fort Worth"};
const HEX_STEP = Math.sqrt(3) * HEX_SIZE;
const HEX_NEIGHBOR = HEX_STEP * 1.16;

function cityOf(job){ return String(job?.city || "").replace(/, [A-Z]{2}$/, ""); }

function marketName(members, x, y){
  const cities = members.map(m => cityOf(m.job));
  const has = re => cities.some(c => re.test(c));
  if (has(/Dallas|Fort Worth|Plano|Frisco|Irving|Arlington/)) return "Dallas–Fort Worth";
  if (has(/Denver|Aurora|Lakewood|Littleton/)) return "Denver";
  if (has(/Salt Lake|Sandy|West Valley/)) return "Salt Lake City";
  if (has(/Nashville|Brentwood|Murfreesboro|Franklin/)) return "Nashville–Murfreesboro";
  if (has(/Atlanta|Decatur|Alpharetta|Marietta/)) return "Atlanta";
  if (has(/Berkeley|Oakland/)) return "Berkeley";
  if (has(/Bronx|Manhattan|Brooklyn|Queens/)) return "Bronx";
  if (has(/Athens/)) return "Athens";
  if (has(/Miami|Coral Gables|Fort Lauderdale/)) return "Miami";
  if (has(/Tampa|St\. Petersburg/)) return "Tampa";
  if (has(/Raleigh|Durham/)) return "Raleigh";
  if (has(/Phoenix|Scottsdale|Tempe|Glendale/)) return "Phoenix";
  if (has(/Los Angeles|Pasadena|Santa Monica|Hollywood|Culver/)) return "Los Angeles";
  if (has(/Seattle|Bellevue/)) return "Seattle";
  let metro = null, best = 55;
  for (const m of METROS) { const d = Math.hypot(m.x - x, m.y - y); if (d < best) { best = d; metro = m.name; } }
  if (metro) return REGION_NAME[metro] || metro;
  const freq = new Map();
  for (const c of cities) freq.set(c || "Open inspections", (freq.get(c || "Open inspections") || 0) + 1);
  return [...freq.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

/** Markets on the national map. Jobs within `reach` plane units share one zone. 12 keeps a metro together and leaves Athens on its own. */
export function marketZones(pts, reach = 12){
  const groups = [];
  for (const p of pts) {
    const g = groups.find(g => g.members.some(m => Math.hypot(m.x - p.x, m.y - p.y) < reach));
    if (g) g.members.push(p); else groups.push({members: [p]});
  }
  return groups.map(g => {
    const x = g.members.reduce((a, m) => a + m.x, 0) / g.members.length;
    const y = g.members.reduce((a, m) => a + m.y, 0) / g.members.length;
    const name = marketName(g.members, x, y);
    const n = g.members.length;
    return {key: `${name}|${n}|${Math.round(x)}|${Math.round(y)}`, name, x, y, n, members: g.members, jobs: g.members.map(m => m.job)};
  });
}

function planeAxes(members){
  let lon = -97, lat = 38, found = false;
  for (const m of members) {
    const p = placeOf(m.job?.form?.zip, m.job?.form?.state);
    if (p && p.from !== "default") { lon = p.lon; lat = p.lat; found = true; break; }
  }
  if (!found) return {north: [0, -1], east: [1, 0]};
  const o = PROJ([lon, lat]), n = PROJ([lon, lat + 0.25]), e = PROJ([lon + 0.25, lat]);
  const nn = Math.hypot(n[0] - o[0], n[1] - o[1]) || 1, ee = Math.hypot(e[0] - o[0], e[1] - o[1]) || 1;
  return {north: [(n[0] - o[0]) / nn, (n[1] - o[1]) / nn], east: [(e[0] - o[0]) / ee, (e[1] - o[1]) / ee]};
}

function unit(x, y){ const l = Math.hypot(x, y) || 1; return [x / l, y / l]; }

/** How many cobalt-field hexes a market of `n` open inspections should occupy. */
export function hexTarget(n, mode){
  if (n <= 1) return mode === "tight" ? 5 : 7;
  if (n === 2) return 12;
  if (n === 3) return 18;
  if (n === 4) return 26;
  if (n === 5) return 34;
  if (n === 6) return 44;
  return 52;
}

function corridorOf(name, members){
  const axes = planeAxes(members);
  const nw = unit(axes.north[0] - axes.east[0], axes.north[1] - axes.east[1]);
  const ne = unit(axes.north[0] + axes.east[0], axes.north[1] + axes.east[1]);
  // One- and two-inspection markets keep the corridors they already have.
  if (name === "Berkeley") return {mode: "coast", stretch: 1.34, ux: nw[0], uy: nw[1], east: axes.east, biasWest: true};
  if (name === "Bronx") return {mode: "corridor", stretch: 1.72, ux: ne[0], uy: ne[1], east: axes.east};
  if (name === "Athens") return {mode: "tight", stretch: 1, ux: axes.north[0], uy: axes.north[1], east: axes.east};
  if (name === "Tampa" || name === "Raleigh") return {mode: "ew", stretch: 1.5, ux: axes.east[0], uy: axes.east[1], east: axes.east};
  if (members.length <= 2) return {mode: "sprawl", stretch: 1.04, ux: axes.north[0], uy: axes.north[1], east: axes.east};
  // Three or more: a short lean along the metro, with a lobed edge instead of a pill.
  let ux = axes.north[0], uy = axes.north[1], stretch = 1.16;
  if (name === "Dallas–Fort Worth" || name === "Phoenix") { ux = axes.east[0]; uy = axes.east[1]; stretch = 1.12; }
  else if (name === "Los Angeles") { ux = axes.east[0]; uy = axes.east[1]; stretch = 0.86; }
  else if (name === "Nashville–Murfreesboro") { ux = nw[0]; uy = nw[1]; stretch = 1.08; }
  else if (name === "Denver") stretch = 1.12;
  else if (name === "Salt Lake City") stretch = 1.1;
  else if (name === "Seattle") stretch = 1.12;
  else if (name === "Miami") stretch = 0.78;
  else if (name === "Atlanta") stretch = 1.08;
  return {mode: "metro", stretch, ux, uy, east: axes.east};
}

function hexScore(hx, hy, zone){
  const {ux, uy, stretch, mode, east, biasWest} = zone.axis;
  const phase = ((Math.round(zone.x) * 13 + Math.round(zone.y)) % 628) / 100;
  let minA = Infinity, maxA = -Infinity, best = Infinity;
  for (const p of zone.members) {
    const dx = p.x - zone.x, dy = p.y - zone.y, a = dx * ux + dy * uy;
    if (a < minA) minA = a; if (a > maxA) maxA = a;
    let along = (hx - p.x) * ux + (hy - p.y) * uy;
    let across = -(hx - p.x) * uy + (hy - p.y) * ux;
    if (biasWest) {
      const inland = (hx - p.x) * east[0] + (hy - p.y) * east[1];
      if (inland > 0) across += inland * 1.15;
    }
    const d = Math.hypot(along / stretch, across * stretch);
    if (d < best) best = d;
  }
  const dx = hx - zone.x, dy = hy - zone.y;
  const along = dx * ux + dy * uy, across = -dx * uy + dy * ux;
  const center = Math.hypot(along / stretch, across * stretch);
  let raw = mode === "metro" ? center : best;
  if (mode !== "tight" && mode !== "sprawl" && mode !== "coast" && mode !== "corridor" && mode !== "metro") {
    const pad = HEX_SIZE * 0.85;
    const clamped = Math.min(maxA + pad, Math.max(minA - pad, along));
    const spine = Math.hypot((along - clamped) / stretch, across * stretch * 0.82);
    raw = Math.min(best, spine);
  }
  const ang = Math.atan2(across, along || 1e-6);
  const mod = mode === "sprawl"
    ? 1 + 0.22 * Math.sin(3 * ang + phase) + 0.07 * Math.sin(5 * ang)
    : mode === "tight" || mode === "metro" ? 1
    : 1 + 0.08 * Math.sin(2 * ang + phase) + 0.05 * Math.sin(5 * ang + 0.6);
  const wobble = mode === "metro" ? 0.7 * Math.sin(3 * ang + phase) + 0.35 * Math.sin(5 * ang + 1.1) : 0;
  return raw / Math.max(0.7, mod) - wobble;
}

function growFootprint(xy, zone){
  const target = hexTarget(zone.n, zone.axis.mode);
  const reach = 8 + target * 0.55;
  const x0 = zone.x - reach, x1 = zone.x + reach, y0 = zone.y - reach, y1 = zone.y + reach;
  const cands = [];
  for (let i = 0, n = xy.length >> 1; i < n; i++) {
    const x = xy[i * 2], y = xy[i * 2 + 1];
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    cands.push({i, x, y, score: hexScore(x, y, zone)});
  }
  cands.sort((a, b) => a.score - b.score || a.x - b.x || a.y - b.y);
  const pool = cands.slice(0, Math.max(target * 4, target + 8));
  const chosen = [], taken = new Set();
  if (!pool.length) return chosen;
  chosen.push(pool[0]); taken.add(pool[0].i);
  while (chosen.length < target) {
    let best = null;
    for (let k = 0; k < pool.length; k++) {
      const c = pool[k];
      if (taken.has(c.i)) continue;
      let touch = false;
      for (let j = 0; j < chosen.length && !touch; j++) if (Math.hypot(c.x - chosen[j].x, c.y - chosen[j].y) <= HEX_NEIGHBOR) touch = true;
      if (!touch) continue;
      if (!best || c.score < best.score) best = c;
    }
    if (!best) break;
    chosen.push(best); taken.add(best.i);
  }
  return chosen;
}

function footprintNeighbors(chosen){
  const neigh = new Map();
  for (const c of chosen) neigh.set(c.i, []);
  for (let a = 0; a < chosen.length; a++) for (let b = a + 1; b < chosen.length; b++) {
    if (Math.hypot(chosen[a].x - chosen[b].x, chosen[a].y - chosen[b].y) <= HEX_NEIGHBOR) {
      neigh.get(chosen[a].i).push(chosen[b].i);
      neigh.get(chosen[b].i).push(chosen[a].i);
    }
  }
  return neigh;
}

function nearestCell(chosen, x, y){
  let best = chosen[0], bd = Infinity;
  for (const c of chosen) { const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; best = c; } }
  return best;
}

function flankCell(chosen, zone, sign, across){
  const {ux, uy} = zone.axis;
  let best = chosen[0], bv = -Infinity;
  for (const c of chosen) {
    const dx = c.x - zone.x, dy = c.y - zone.y;
    const along = dx * ux + dy * uy, side = -dx * uy + dy * ux;
    const v = across ? sign * side : sign * along;
    if (v > bv || (v === bv && c.i < best.i)) { bv = v; best = c; }
  }
  return best;
}

function growPocket(seed, count, free, neigh){
  const got = [];
  if (!seed || count <= 0 || !free.has(seed.i)) return got;
  const seen = new Set([seed.i]);
  const q = [seed.i];
  while (q.length && got.length < count) {
    const i = q.shift();
    if (!free.has(i)) continue;
    free.delete(i);
    got.push(i);
    const ns = neigh.get(i) || [];
    for (let k = 0; k < ns.length; k++) if (!seen.has(ns[k]) && free.has(ns[k])) { seen.add(ns[k]); q.push(ns[k]); }
  }
  return got;
}

function accentPlan(nHex, jobs){
  let dispJobs = 0, inspJobs = 0, prismJobs = 0;
  for (const j of jobs) {
    if (j.status === "dispatching") dispJobs++;
    else if (j.status === "claimed") inspJobs++;
    else if (j.status === "prism_processing") prismJobs++;
  }
  const activeCount = dispJobs + inspJobs + prismJobs;
  if (!activeCount) return {disp: 0, insp: 0, prism: 0};
  if (jobs.length <= 1) return {disp: dispJobs ? 1 : 0, insp: inspJobs ? 1 : 0, prism: prismJobs ? 1 : 0};
  const cap = Math.max(1, Math.round(nHex * 0.28));
  const kinds = (dispJobs ? 1 : 0) + (inspJobs ? 1 : 0) + (prismJobs ? 1 : 0);
  const total = Math.min(cap, Math.max(Math.ceil(nHex * 0.18), kinds * 2));
  let disp = dispJobs ? Math.max(1, Math.round(total * dispJobs / activeCount)) : 0;
  let insp = inspJobs ? Math.max(1, Math.round(total * inspJobs / activeCount)) : 0;
  let prism = prismJobs ? Math.max(1, Math.round(total * prismJobs / activeCount)) : 0;
  while (disp + insp + prism > cap) {
    if (disp >= insp && disp >= prism && disp > 1) disp--;
    else if (insp >= prism && insp > 1) insp--;
    else if (prism > 1) prism--;
    else break;
  }
  return {disp, insp, prism};
}

/**
 * National hex coloring. Each market grows a contiguous footprint along its metro corridor,
 * sized by open-inspection count. The field is cobalt. Dispatching and Claimed, when present,
 * each take one tight pocket (about 16–22% of the cells together).
 * Buckets: 0 seafoam, 3 cobalt, 4 amber, 5 navy.
 */
export function colorMarkets(xy, pts){
  const zones = marketZones(pts);
  const buckets = new Uint8Array(xy.length >> 1);
  for (const zone of zones) {
    zone.axis = corridorOf(zone.name, zone.members);
    const chosen = growFootprint(xy, zone);
    const neigh = footprintNeighbors(chosen);
    const cells = new Float32Array(chosen.length * 2);
    let maxA = 0, maxC = 0;
    const {ux, uy} = zone.axis;
    for (let k = 0; k < chosen.length; k++) {
      cells[k * 2] = chosen[k].x; cells[k * 2 + 1] = chosen[k].y;
      buckets[chosen[k].i] = 3;
      const dx = chosen[k].x - zone.x, dy = chosen[k].y - zone.y;
      maxA = Math.max(maxA, Math.abs(dx * ux + dy * uy));
      maxC = Math.max(maxC, Math.abs(-dx * uy + dy * ux));
    }
    zone.cells = cells;
    zone.halfL = maxA + HEX_SIZE * 1.45;
    zone.halfW = Math.max(HEX_SIZE * 1.7, maxC + HEX_SIZE * 1.25);
    const plan = accentPlan(chosen.length, zone.jobs);
    const free = new Set(chosen.map(c => c.i));
    const paint = (status, count, color) => {
      if (!count) return;
      const pts = zone.members.filter(m => m.job.status === status);
      const sx = pts.reduce((a, m) => a + m.x, 0) / pts.length;
      const sy = pts.reduce((a, m) => a + m.y, 0) / pts.length;
      const offset = Math.hypot(sx - zone.x, sy - zone.y);
      const open = chosen.filter(c => free.has(c.i));
      if (!open.length) return;
      const seed = offset >= HEX_SIZE * 1.15
        ? nearestCell(open, sx, sy)
        : flankCell(open, zone, color === 4 ? 1 : -1, (plan.disp ? 1 : 0) + (plan.insp ? 1 : 0) + (plan.prism ? 1 : 0) > 1);
      for (const i of growPocket(seed, count, free, neigh)) buckets[i] = color;
    };
    const pockets = [
      ["dispatching", plan.disp, 4],
      ["claimed", plan.insp, 5],
      ["prism_processing", plan.prism, 6],
    ].sort((a, b) => b[1] - a[1]);
    for (const [st, cnt, col] of pockets) paint(st, cnt, col);
    let spread = 0;
    for (let k = 0; k < cells.length; k += 2) spread = Math.max(spread, Math.hypot(cells[k] - zone.x, cells[k + 1] - zone.y));
    zone.hit = spread + HEX_SIZE;
  }
  return {zones, buckets};
}

function toLin(c){ const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }
function fromLin(c){
  const v = c <= 0.0031308 ? 12.92 * c : 1.055 * (c ** (1 / 2.4)) - 0.055;
  return Math.round(Math.min(255, Math.max(0, v * 255)));
}

/** `stops` are [r, g, b] aligned with HEX_RAMP_AT. Returns one css color per bucket, mixed in linear light. */
export function hexRampColors(stops, buckets = HEX_BUCKETS){
  const lin = stops.map(rgb => rgb.map(toLin)), colors = new Array(buckets);
  for (let b = 0; b < buckets; b++) {
    const t = buckets === 1 ? 0 : b / (buckets - 1);
    let i = 1;
    while (i < HEX_RAMP_AT.length && HEX_RAMP_AT[i] < t) i++;
    const i0 = i - 1, i1 = Math.min(i, HEX_RAMP_AT.length - 1);
    const span = HEX_RAMP_AT[i1] - HEX_RAMP_AT[i0] || 1;
    const u = i0 === i1 ? 0 : (t - HEX_RAMP_AT[i0]) / span;
    const rgb = [0, 1, 2].map(ch => fromLin(lin[i0][ch] * (1 - u) + lin[i1][ch] * u));
    colors[b] = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }
  return colors;
}

export function parseHexColor(s){
  const m = /^#([0-9a-f]{6})$/i.exec(String(s || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** A line layer from public/map (scripts/build-map-layers.mjs): {q, lines: [[x0, y0, dx, dy, ...]]} → plane polylines. */
export function decodeLines({ q, lines }){
  return lines.map(l => { const pts = new Float32Array(l.length); let x = 0, y = 0;
    for (let i = 0; i < l.length; i += 2) { x += l[i]; y += l[i + 1]; pts[i] = x / q; pts[i + 1] = y / q; } return pts; });
}
