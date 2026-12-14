import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { select } from "d3-selection";
import { zoom as d3zoom, zoomIdentity } from "d3-zoom";
import "d3-transition";
import { quadtree } from "d3-quadtree";
import { feature, mesh } from "topojson-client";
import { geoPath } from "d3-geo";
import states from "us-atlas/states-albers-10m.json";
import { ZOOM, URGENCY, METROS, ABBR, positionOf, fitOf, clusterStep, cluster, topStatus, nodeRadius, fanOut, placeLabels, decodeLines, HEX_DRAW, HEX_SIZE, HEX_TILE, HEX_BUCKETS, buildLandHexes, appendHex, colorMarkets } from "./opsMap.js";

/*
 * Open jobs as a map (Board.jsx's "List | Map"): the same jobs, filtered by the same chips and search, drawn on one
 * canvas over a stylized US (us-atlas states, pre-projected; no tiles, no map service, no request to any other host).
 * The land is a hex dot-matrix on an ice canvas: quiet ground is seafoam, and open jobs warm nearby hexes toward
 * cobalt. The grid is built once; colors are rebaked only when the jobs move. Zoomed out, that field is painted to a
 * bitmap that pans and zooms with the gesture and is redrawn crisp when the gesture ends, so the pulse can keep
 * running at 60fps. Zoomed in, only the visible tiles are filled, directly. Zoomed out, jobs close together merge
 * into glowing nodes sized by count; from 8x each job is a pin, jobs at one place fanning out. Hover shows the job;
 * a click opens the board's own job panel. The county lines, interstates and major cities load from public/map the
 * first time the map zooms past 4x. docs/platform/decisions.md, "Open jobs map".
 */

/** The slow, faint pulse on Received marks. Off here turns it off everywhere; it is always off with reduced motion. */
export const PULSE = true;
const PULSE_MS = 3200;
const LABEL = {new: "Submitted", dispatching: "Dispatching", claimed: "Inspecting", prism_processing: "Prism Review"};
const FONT = (px, w = 500) => `${w} ${px}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;

// the states, once: the lines between states, each state's label point, and the land as a hex field
const path = geoPath();
const stateFc = feature(states, states.objects.states);
const BASE = {
  borders: new Path2D(path(mesh(states, states.objects.states, (a, b) => a !== b))),
  states: stateFc.features.map(f => ({ab: ABBR[f.id], c: path.centroid(f), area: path.area(f)})).filter(s => s.ab),
};
const HEX_XY = buildLandHexes(stateFc.features);

// the lazy layers: fetched once per page load, from the app's own files
let layers = null;
const layerUrl = n => `${import.meta.env.BASE_URL || "/"}map/${n}.json`;
function loadLayers(){
  if (!layers) layers = Promise.all(["county-lines", "interstates", "cities"].map(n => fetch(layerUrl(n)).then(r => { if (!r.ok) throw new Error(n); return r.json(); })))
    .then(([c, i, ci]) => ({counties: toPath(decodeLines(c)), roads: toPath(decodeLines(i)), cities: ci.cities}))
    .catch(() => { layers = null; return null; });
  return layers;
}
function toPath(lines){ const p = new Path2D(); for (const l of lines) { p.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]); } return p; }

export default function OpsMap({ jobs, openId, panelOpen, viewRef, onOpen, onEmptyClick, onShowList, onClearFilters, emptyText }){
  const wrap = useRef(null), canvas = useRef(null), zoomRef = useRef(null);
  const t = useRef(viewRef.current || zoomIdentity), size = useRef({W: 0, H: 0, dpr: 1});
  const frame = useRef(0), marksRef = useRef([]), treeRef = useRef(null), clusterMemo = useRef({key: "", out: []});
  const layerData = useRef(null), colors = useRef(null), hoverRef = useRef(null);
  const hexRef = useRef({key: "", tiles: null, fills: null, snap: null, board: null, interacting: false});
  const zonesRef = useRef([]);
  const [hover, setHover] = useState(null), [list, setList] = useState([]), [height, setHeight] = useState(560);
  const reduced = useMemo(() => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches, []);

  // jobs on the plane; those without a place are counted, not drawn
  const placed = useMemo(() => jobs.map(j => ({job: j, pos: positionOf(j.form)})), [jobs]);
  const drawn = placed.filter(p => p.pos), missing = placed.length - drawn.length;
  const counts = Object.fromEntries(URGENCY.map(s => [s, drawn.filter(p => p.job.status === s).length]));
  const live = useRef({}); live.current = {drawn, openId, hover};

  /* ---- drawing ---- */
  const request = () => { if (!frame.current) frame.current = requestAnimationFrame(draw); };
  function draw(now = performance.now()){
    frame.current = 0;
    const cv = canvas.current; if (!cv) return;
    const { W, H, dpr } = size.current, g = cv.getContext("2d"), C = colors.current, tr = t.current, k = tr.k;
    if (!C || !W || !H) return;
    const { f, bx, by } = fitOf(W, H), s = f * k, ox = tr.x + k * bx, oy = tr.y + k * by;
    const toScreen = (x, y) => [ox + s * x, oy + s * y];
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.shadowBlur = 0;
    g.fillStyle = C.canvas; g.fillRect(0, 0, W, H);
    const national = k < ZOOM.region;
    const { drawn, openId, hover } = live.current;
    // hex land only on the national view; then the lazy layers and a hairline between states
    syncHex(drawn, C.palette, hexRef.current);
    const pulsing = PULSE && !reduced && document.visibilityState === "visible";
    const phaseNow = (now % PULSE_MS) / PULSE_MS;
    if (national) {
      const zones = hexRef.current.zones || [];
      zonesRef.current = zones;
      g.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
      for (const z of zones) {
        const [sx, sy] = toScreen(z.x, z.y); z.sx = sx; z.sy = sy;
        zoneGlow(g, z);
      }
      drawHexLayer(g, dpr, tr, hexRef.current, size);
      if (pulsing) {
        g.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
        for (const z of zones) {
          let seed = 0;
          for (let i = 0; i < z.key.length; i++) seed = (seed + z.key.charCodeAt(i) * (i + 1)) % 997;
          zonePing(g, z, (phaseNow + seed / 997) % 1);
        }
      }
    }
    g.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
    const L = layerData.current;
    if (L && k >= ZOOM.counties) { g.globalAlpha = Math.min(1, 0.35 + (k - ZOOM.counties) / 6); g.strokeStyle = C.county; g.lineWidth = 0.6 / s; g.stroke(L.counties); g.globalAlpha = 1; }
    if (L && k >= ZOOM.roads) { g.globalAlpha = Math.min(1, 0.4 + (k - ZOOM.roads) / 8); g.strokeStyle = C.road; g.lineWidth = (k >= ZOOM.pins ? 1.1 : 0.8) / s; g.lineJoin = "round"; g.stroke(L.roads); g.globalAlpha = 1; }
    g.strokeStyle = C.state; g.lineWidth = 0.7 / s; g.stroke(BASE.borders);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Level 1 is hexes only. Level 2 (from the regional zoom) is clusters. Level 3 (from the pin zoom) is one pin per job.
    let marks = [];
    if (!national) {
      if (k < ZOOM.pins) {
        const step = clusterStep(k), key = `${step}|${W}x${H}|${drawn.map(p => p.job.id + p.job.status).join()}`;
        if (clusterMemo.current.key !== key) clusterMemo.current = {key, out: cluster(drawn.map(p => ({job: p.job, x: p.pos.x, y: p.pos.y, approx: p.pos.approx})), f, step)};
        marks = clusterMemo.current.out.map(c => { const [x, y] = toScreen(c.x, c.y); return {type: "node", x, y, jobs: c.jobs, approx: c.approx, px: c.x, py: c.y}; });
      } else {
        marks = fanOut(drawn.map(p => { const [sx, sy] = toScreen(p.pos.x, p.pos.y); return {job: p.job, sx, sy, approx: p.pos.approx}; }));
      }
      marks = marks.filter(m => m.x > -40 && m.x < W + 40 && m.y > -40 && m.y < H + 40);
    }

    // labels, under the marks: job cities, metro names, state abbreviations, then major cities; nothing overlaps
    const measure = (text, px, w) => { g.font = FONT(px, w); return g.measureText(text).width; };
    const blockers = marks.map(m => m.type === "node" ? [m.x - nodeRadius(m.jobs.length) - 6, m.y - nodeRadius(m.jobs.length) - 6, m.x + nodeRadius(m.jobs.length) + 6, m.y + nodeRadius(m.jobs.length) + 6]
      : [m.x - 8, m.y - 22, m.x + 8, m.y + 2]);
    const cands = [];
    if (k >= ZOOM.pins) { const seen = new Set(); for (const m of marks) { if (m.type !== "pin") continue; const c = m.job.city.replace(/, [A-Z]{2}$/, ""); if (seen.has(c + m.ax)) continue; seen.add(c + m.ax);
      const off = m.fanned ? 15 + 2 * Math.min(m.group, 10) + 12 : 12; cands.push({text: c, x: m.ax + off, y: m.ay - 8, align: "left", size: 12, weight: 500, color: C.label, kind: "job"}); } }
    if (k >= ZOOM.metrosFrom && k < ZOOM.pins) for (const m of METROS) { const [x, y] = toScreen(m.x, m.y); cands.push({text: m.name, x, y: y + 30, align: "center", size: 12, weight: 600, color: C.label, kind: "metro"}); }
    if (k < ZOOM.states) for (const st of BASE.states) { if (st.area * s * s < 1400) continue; const [x, y] = toScreen(st.c[0], st.c[1]); cands.push({text: st.ab, x, y, align: "center", size: 11, weight: 600, color: C.stateLabel, kind: "state"}); }
    if (L && k >= ZOOM.cities) { const shown = new Set(cands.map(c => c.text)); for (const [name, , x, y] of L.cities) { if (shown.has(name)) continue; const [sx, sy] = toScreen(x, y);
      if (sx < 0 || sx > W || sy < 0 || sy > H) continue; cands.push({text: name, x: sx, y: sy, align: "center", size: 11, weight: 400, color: C.city, kind: "city", dot: true}); } }
    g.lineJoin = "round";
    for (const l of placeLabels(cands, blockers, W, H, measure)) {
      g.font = FONT(l.size, l.weight); g.textAlign = "left"; g.textBaseline = "middle";
      g.lineWidth = l.kind === "state" ? 4 : 3.5; g.strokeStyle = C.canvas; g.strokeText(l.text, l.x0, l.y);
      g.fillStyle = l.color; g.fillText(l.text, l.x0, l.y);
    }

    // glows, then marks; the selected job's pin has an ink ring
    const phase = phaseNow;
    let anyPulse = national && pulsing && zonesRef.current.length > 0;
    for (const m of marks.filter(m => m.type === "pin" && m.fanned)) { g.beginPath(); g.moveTo(m.ax, m.ay); g.lineTo(m.x, m.y); g.strokeStyle = C.leader; g.lineWidth = 1; g.stroke(); }
    for (const m of marks.filter(m => m.type === "pin" && m.fanned)) { g.beginPath(); g.arc(m.ax, m.ay, 2, 0, 7); g.fillStyle = C.leaderDot; g.fill(); }
    for (const m of marks) {
      if (m.type === "node") {
        const n = m.jobs.length, r = nodeRadius(n), top = topStatus(m.jobs);
        const hov = hover && hover.kind === "node" && hover.key === nodeKey(m);
        glow(g, m.x, m.y, r, C.glow[top]);
        g.save();
        g.shadowColor = "rgba(11,42,91,0.40)"; g.shadowBlur = 10; g.shadowOffsetY = 1.5;
        g.beginPath(); g.arc(m.x, m.y, r + 2.2, 0, 7); g.fillStyle = C.white; g.fill();
        g.restore();
        g.beginPath(); g.arc(m.x, m.y, r, 0, 7);
        if (m.approx) { g.fillStyle = C.white; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.mark[top]; g.stroke(); }
        else { g.fillStyle = C.mark[top]; g.fill(); g.lineWidth = 2.5; g.strokeStyle = C.white; g.stroke(); }
        // the mix, as a thin ring of arcs outside the white edge, most urgent first
        if (new Set(m.jobs.map(j => j.status)).size > 1) {
          g.beginPath(); g.arc(m.x, m.y, r + 4.6, 0, 7); g.strokeStyle = C.white; g.lineWidth = 4.2; g.stroke();
          let a0 = -Math.PI / 2; for (const st of URGENCY) { const c = m.jobs.filter(j => j.status === st).length; if (!c) continue;
            const a1 = a0 + 2 * Math.PI * c / n; g.beginPath(); g.arc(m.x, m.y, r + 4.6, a0 + 0.08, a1 - 0.08); g.strokeStyle = C.mark[st]; g.lineWidth = 2.4; g.stroke(); a0 = a1; }
        }
        if (n > 1) { g.font = FONT(n > 99 ? 10 : n > 9 ? 11 : 12, 600); g.fillStyle = m.approx ? C.mark[top] : C.white; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), m.x, m.y + 0.5); }
        if (hov) { g.beginPath(); g.arc(m.x, m.y, r + 7.6, 0, 7); g.strokeStyle = C.white; g.lineWidth = 3.4; g.stroke(); g.beginPath(); g.arc(m.x, m.y, r + 7.6, 0, 7); g.strokeStyle = C.ink; g.lineWidth = 1.6; g.stroke(); }
        if (pulsing && top === "new") { anyPulse = true; pulse(g, m.x, m.y, r, C.mark.new, phase); }
      } else {
        const st = m.job.status, sel = m.job.id === openId, hov = hover?.kind === "pin" && hover.id === m.job.id;
        glow(g, m.x, m.y - 13, 6.5, C.glow[st]);
        pin(g, m.x, m.y, C.mark[st], m.approx, sel, hov);
        if (pulsing && st === "new") { anyPulse = true; pulse(g, m.x, m.y - 13, 7, C.mark.new, phase); }
      }
    }
    marksRef.current = marks;
    treeRef.current = quadtree().x(m => m.x).y(m => m.type === "pin" ? m.y - 13 : m.y).addAll(marks);
    if (anyPulse) frame.current = requestAnimationFrame(draw);
  }

  /* ---- size, colors, zoom ---- */
  useLayoutEffect(() => {
    const fit = () => { const top = wrap.current?.getBoundingClientRect().top ?? 0; setHeight(Math.max(520, Math.round(window.innerHeight - top - 16))); };
    fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    const cs = getComputedStyle(wrap.current), v = n => cs.getPropertyValue(n).trim();
    const palette = ["#68C3B2", "#2E7CC6", "#1B6AC9", "#0891B2"].map((fallback, i) => v(`--map-hex-${i}`) || fallback);
    palette.push(v("--map-dispatching") || "#0B63F6", v("--map-claimed") || "#D97706", v("--map-prism") || "#4F46E5");
    colors.current = {canvas: v("--map-canvas") || "#F7FAFD", state: v("--map-state"), county: v("--map-county"), road: v("--map-road"),
      city: v("--map-city"), label: v("--map-label") || "#0B2A5B", stateLabel: v("--map-state-label") || "rgba(11,42,91,.58)",
      ink: v("--ink"), white: "#ffffff", leader: v("--map-leader"), leaderDot: v("--map-leader-dot"), palette,
      mark: {new: v("--map-received") || "#0891B2", dispatching: v("--map-dispatching") || "#0B63F6", claimed: v("--map-claimed") || "#D97706", prism_processing: v("--map-prism") || "#4F46E5"},
      glow: {new: v("--map-received-glow") || "rgba(8,145,178,.32)", dispatching: v("--map-dispatching-glow") || "rgba(11,99,246,.32)", claimed: v("--map-claimed-glow") || "rgba(217,119,6,.30)", prism_processing: v("--map-prism-glow") || "rgba(79,70,229,.34)"}};
    const cv = canvas.current, sel = select(cv);
    const resize = () => { const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; size.current = {W: r.width, H: r.height, dpr};
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      const { f, bx, by } = fitOf(r.width, r.height), m = 120;
      z.extent([[0, 0], [r.width, r.height]]).translateExtent([[bx - m, by - m], [bx + 975 * f + m, by + 610 * f + m]]);
      request(); };
    const z = d3zoom().scaleExtent([ZOOM.min, ZOOM.max]).clickDistance(4)
      .on("zoom", e => { t.current = e.transform; viewRef.current = e.transform; hexRef.current.interacting = true; if (e.transform.k >= ZOOM.layers && !layerData.current) loadLayers().then(d => { if (d) { layerData.current = d; request(); } });
        if (hoverRef.current) { hoverRef.current = null; setHover(null); } request(); })
      .on("end", () => { hexRef.current.interacting = false; syncList(); });
    zoomRef.current = z;
    const ro = new ResizeObserver(resize); ro.observe(cv); resize();
    sel.call(z).call(z.transform, t.current);
    if (t.current.k >= ZOOM.layers) loadLayers().then(d => { if (d) { layerData.current = d; request(); } });
    document.fonts?.ready.then(request);
    const vis = () => request(); document.addEventListener("visibilitychange", vis);
    return () => { ro.disconnect(); sel.on(".zoom", null); document.removeEventListener("visibilitychange", vis); cancelAnimationFrame(frame.current); frame.current = 0; };
  }, []);
  useEffect(() => { request(); const id = setTimeout(syncList, 0); return () => clearTimeout(id); }, [jobs, openId]);

  // the accessible list of what's drawn (and where), refreshed when a zoom or pan ends
  function syncList(){
    request();
    requestAnimationFrame(() => {
      const tr = t.current, { W, H } = size.current;
      if (!W) { setList([]); return; }
      if (tr.k < ZOOM.region) {
        const { f, bx, by } = fitOf(W, H), s = f * tr.k, ox = tr.x + tr.k * bx, oy = tr.y + tr.k * by;
        setList(zonesRef.current.map(z => ({kind: "zone", key: z.key, text: `${z.name} · ${z.n} open ${z.n === 1 ? "inspection" : "inspections"}`, n: z.n, x: Math.round(ox + s * z.x), y: Math.round(oy + s * z.y)})));
        return;
      }
      setList(marksRef.current.map(m => m.type === "pin"
        ? {kind: "pin", id: m.job.id, ref: m.job.ref, text: `${m.job.vehicle}, ${m.job.ref}, ${m.job.label}, ${m.job.city}`, x: Math.round(m.x), y: Math.round(m.y - 13)}
        : {kind: "node", key: nodeKey(m), text: `${m.jobs.length} ${m.jobs.length === 1 ? "inspection" : "inspections"}: ${URGENCY.filter(s => m.jobs.some(j => j.status === s)).map(s => `${m.jobs.filter(j => j.status === s).length} ${LABEL[s]}`).join(", ")}`, x: Math.round(m.x), y: Math.round(m.y), n: m.jobs.length}));
    });
  }

  /* ---- pointer, click, keys ---- */
  const hitAt = (x, y) => { const m = treeRef.current?.find(x, y, 34); if (!m) return null;
    const cy = m.type === "pin" ? m.y - 13 : m.y, r = m.type === "pin" ? 11 : nodeRadius(m.jobs.length) + 4; return Math.hypot(m.x - x, cy - y) <= r ? m : null; };
  const local = e => { const r = canvas.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const zoneAt = (x, y) => {
    if (t.current.k >= ZOOM.region) return null;
    const { W, H } = size.current, tr = t.current, { f, bx, by } = fitOf(W, H), s = f * tr.k;
    const px = (x - (tr.x + tr.k * bx)) / s, py = (y - (tr.y + tr.k * by)) / s;
    const limit2 = (HEX_SIZE * 1.35) ** 2;
    let best = null, bd = limit2;
    for (const z of zonesRef.current) {
      const cells = z.cells;
      if (!cells) continue;
      for (let i = 0; i < cells.length; i += 2) {
        const dx = cells[i] - px, dy = cells[i + 1] - py, d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = z; }
      }
    }
    return best;
  };
  const onMove = e => {
    const [x, y] = local(e);
    if (t.current.k < ZOOM.region) {
      const z = zoneAt(x, y);
      canvas.current.style.cursor = z ? "pointer" : "";
      const h = z ? {kind: "zone", key: z.key, name: z.name, n: z.n, jobs: z.jobs, x: z.sx, y: z.sy - 14} : null;
      if ((h?.key || null) !== (hoverRef.current?.key || null)) { hoverRef.current = h; setHover(h); request(); }
      return;
    }
    const m = hitAt(x, y);
    canvas.current.style.cursor = m ? "pointer" : "";
    const h = !m ? null : m.type === "pin" ? {kind: "pin", id: m.job.id, job: m.job, approx: m.approx, x: m.x, y: m.y - 26}
      : {kind: "node", key: nodeKey(m), jobs: m.jobs, x: m.x, y: m.y - nodeRadius(m.jobs.length) - 6, here: m.here};
    if ((h?.id || h?.key || null) !== (hoverRef.current?.id || hoverRef.current?.key || null)) { hoverRef.current = h; setHover(h); request(); }
  };
  const onLeave = () => { if (hoverRef.current) { hoverRef.current = null; setHover(null); request(); } };
  const zoomTo = (m) => {
    const z = zoomRef.current, sel = select(canvas.current), { W, H } = size.current, { f, bx, by } = fitOf(W, H);
    const pts = m.jobs.map(j => positionOf(j.form)).filter(Boolean), xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const span = Math.max((x1 - x0) * f / (W * 0.6), (y1 - y0) * f / (H * 0.6), 1e-6);
    const k = Math.min(ZOOM.max, Math.max(ZOOM.pins, Math.min(1 / span, ZOOM.max)));
    const cx = bx + f * (x0 + x1) / 2, cy = by + f * (y0 + y1) / 2;
    sel.transition().duration(450).call(z.transform, zoomIdentity.translate(W / 2 - k * cx, H / 2 - k * cy).scale(k));
  };
  // a pin the panel would cover pans just clear of it
  const keepClear = (sx) => {
    const r = canvas.current.getBoundingClientRect(), panelW = Math.min(760, window.innerWidth * 0.96), right = window.innerWidth - panelW - 48;
    if (r.left + sx <= right) return;
    const target = r.left + Math.max(60, (window.innerWidth - panelW - r.left) / 2);
    select(canvas.current).transition().duration(350).call(zoomRef.current.translateBy, (target - (r.left + sx)) / t.current.k, 0);
  };
  const zoomToPlane = (px, py, k) => {
    const { W, H } = size.current, { f, bx, by } = fitOf(W, H);
    const cx = bx + f * px, cy = by + f * py;
    select(canvas.current).transition().duration(450).call(zoomRef.current.transform, zoomIdentity.translate(W / 2 - k * cx, H / 2 - k * cy).scale(k));
  };
  const onClick = e => {
    const [x, y] = local(e);
    if (t.current.k < ZOOM.region) {
      const z = zoneAt(x, y);
      if (!z) { onEmptyClick(); return; }
      zoomToPlane(z.x, z.y, ZOOM.mid);
      return;
    }
    const m = hitAt(x, y);
    if (!m) { onEmptyClick(); return; }
    if (m.type === "node") { zoomTo(m); return; }
    onOpen(m.job.id); keepClear(m.x);
  };
  const openFromList = item => {
    if (item.kind === "zone") { const z = zonesRef.current.find(z => z.key === item.key); if (z) zoomToPlane(z.x, z.y, ZOOM.mid); return; }
    if (item.kind === "pin") { onOpen(item.id); keepClear(item.x); return; }
    const m = marksRef.current.find(x => x.type === "node" && nodeKey(x) === item.key); if (m) zoomTo(m);
  };
  const by = (fn) => { const sel = select(canvas.current).transition().duration(250); fn(sel, zoomRef.current); };
  const onKey = e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = 80 / t.current.k, moves = {ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step]};
    if (moves[e.key]) { e.preventDefault(); by((s, z) => s.call(z.translateBy, ...moves[e.key])); }
    else if (e.key === "+" || e.key === "=") { e.preventDefault(); by((s, z) => s.call(z.scaleBy, 1.6)); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); by((s, z) => s.call(z.scaleBy, 1 / 1.6)); }
    else if (e.key === "0") { e.preventDefault(); select(canvas.current).transition().duration(450).call(zoomRef.current.transform, zoomIdentity); }
  };

  const card = hover && (hover.kind === "zone" ? (
    <div className="mapcard" style={{left: hover.x, top: hover.y}} role="tooltip" id="mapCard">
      <b>{`${hover.name} · ${hover.n} open ${hover.n === 1 ? "inspection" : "inspections"}`}</b>
      {URGENCY.filter(s => hover.jobs.some(j => j.status === s)).map(s => <span key={s} className="ln"><i className={`md md-${s}`}></i>{`${hover.jobs.filter(j => j.status === s).length} ${LABEL[s]}`}</span>)}
      <span className="ln sub">Click to zoom in</span>
    </div>) : hover.kind === "pin" ? (
    <div className="mapcard" style={{left: hover.x, top: hover.y}} role="tooltip" id="mapCard">
      <b>{hover.job.vehicle}</b>
      <span className="ln"><i className={`md md-${hover.job.status}`}></i><span className="mono">{hover.job.ref}</span> · {hover.job.label}</span>
      <span className="ln sub">{hover.job.city}</span>
      {hover.approx ? <span className="ln sub">{`Approximate: ${positionOf(hover.job.form)?.stateName || "state"} (ZIP not found)`}</span> : null}
    </div>) : (
    <div className="mapcard" style={{left: hover.x, top: hover.y}} role="tooltip" id="mapCard">
      <b>{`${hover.jobs.length} ${hover.jobs.length === 1 ? "inspection" : "inspections"}${hover.here ? " here" : ""}`}</b>
      {URGENCY.filter(s => hover.jobs.some(j => j.status === s)).map(s => <span key={s} className="ln"><i className={`md md-${s}`}></i>{`${hover.jobs.filter(j => j.status === s).length} ${LABEL[s]}`}</span>)}
      <span className="ln sub">Click to zoom in</span>
    </div>));

  return (
    <div className={`opsmap${panelOpen ? " panel" : ""}`} ref={wrap} style={{height}}>
      <canvas ref={canvas} tabIndex={0} aria-label={`Map of open inspections: ${drawn.length} shown. Arrow keys pan, plus and minus zoom, 0 resets.`}
        onPointerMove={onMove} onPointerLeave={onLeave} onClick={onClick} onKeyDown={onKey} aria-describedby="mapList" />
      {card}
      <div className="mapctl">
        <button type="button" id="mapIn" aria-label="Zoom in" onClick={() => by((s, z) => s.call(z.scaleBy, 1.6))}>+</button>
        <button type="button" id="mapOut" aria-label="Zoom out" onClick={() => by((s, z) => s.call(z.scaleBy, 1 / 1.6))}>−</button>
        <button type="button" id="mapReset" className="reset" onClick={() => select(canvas.current).transition().duration(450).call(zoomRef.current.transform, zoomIdentity)}>Reset view</button>
      </div>
      <div className="mapleg" id="mapLegend">
        {URGENCY.map(s => <span key={s} data-status={s}><i className={`md md-${s}`}></i>{LABEL[s]}<b>{counts[s]}</b></span>)}
        {missing ? <button type="button" className="linkbtn" id="mapMissing" onClick={onShowList}>{`${missing} not on the map`}</button> : null}
      </div>
      {!jobs.length ? <div className="mapempty" id="mapEmpty"><b>{emptyText}</b>{onClearFilters ? <button type="button" className="btn sm" onClick={onClearFilters}>Clear filters</button> : null}</div> : null}
      <ul className="maplist" id="mapList" aria-label="Inspections on the map">
        {list.map(it => <li key={it.kind + (it.id || it.key)}><button type="button" tabIndex={-1} data-kind={it.kind} data-ref={it.ref || ""} data-n={it.n || 1} data-x={it.x} data-y={it.y} onClick={() => openFromList(it)}>{it.text}</button></li>)}
      </ul>
    </div>
  );
}

const nodeKey = m => m.jobs.map(j => j.id).sort().join(",");
function traceEllipse(g, z, scale){
  const {ux, uy} = z.axis;
  g.beginPath();
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const lx = Math.cos(t) * z.halfL * scale, ly = Math.sin(t) * z.halfW * scale;
    const x = z.x + ux * lx - uy * ly, y = z.y + uy * lx + ux * ly;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
}
function zoneGlow(g, z){
  if (!z.axis) return;
  const a = z.n >= 5 ? 0.16 : 0.10;
  g.save();
  g.translate(z.x, z.y);
  g.transform(z.axis.ux * z.halfL, z.axis.uy * z.halfL, -z.axis.uy * z.halfW, z.axis.ux * z.halfW, 0, 0);
  const gr = g.createRadialGradient(0, 0, 0.2, 0, 0, 1);
  gr.addColorStop(0, `rgba(11,99,246,${a})`);
  gr.addColorStop(1, "rgba(11,99,246,0)");
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill();
  g.restore();
}
function zonePing(g, z, phase){
  if (!z.axis) return;
  const e = 1 - (1 - phase) ** 2, scale = 0.72 + 0.48 * e, fade = 1 - phase;
  traceEllipse(g, z, scale);
  g.lineWidth = 0.72; g.strokeStyle = "#ffffff"; g.globalAlpha = 0.5 * fade; g.stroke();
  traceEllipse(g, z, scale);
  g.lineWidth = 0.42; g.strokeStyle = "#0B63F6"; g.globalAlpha = 0.38 * fade; g.stroke();
  g.globalAlpha = 1;
}
function glow(g, x, y, r, color){
  const gr = g.createRadialGradient(x, y, r * 0.45, x, y, r * 2.4); gr.addColorStop(0, color); gr.addColorStop(1, "rgba(244,248,252,0)");
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 2.4, 0, 7); g.fill();
}
// one slow ring, growing out from the mark and fading; a white understroke so it reads on seafoam and on cobalt
function pulse(g, x, y, r, color, phase){
  const e = 1 - (1 - phase) ** 2, rad = r * (1.2 + 1.05 * e), fade = 1 - phase;
  g.beginPath(); g.arc(x, y, rad, 0, 7); g.lineWidth = 2.6; g.strokeStyle = "#ffffff"; g.globalAlpha = 0.55 * fade; g.stroke();
  g.beginPath(); g.arc(x, y, rad, 0, 7); g.lineWidth = 1.5; g.strokeStyle = color; g.globalAlpha = 0.75 * fade; g.stroke();
  g.globalAlpha = 1;
}
function tracePin(g, x, y){
  g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 2, y - 5, x - 7, y - 8, x - 7, y - 13); g.arc(x, y - 13, 7, Math.PI, 0); g.bezierCurveTo(x + 7, y - 8, x + 2, y - 5, x, y); g.closePath();
}
// a small teardrop with its point at (x, y). White halo and stroke so the status fill stays legible on seafoam and
// on cobalt; hollow when the place is approximate (a state's center). Selection is a navy ring outside the halo.
function pin(g, x, y, col, hollow, selected, hovered){
  tracePin(g, x, y);
  g.save();
  g.shadowColor = "rgba(11,42,91,0.40)"; g.shadowBlur = selected ? 12 : 8; g.shadowOffsetY = 1.5;
  g.fillStyle = "#ffffff"; g.fill();
  g.restore();
  if (selected || hovered) {
    tracePin(g, x, y);
    g.lineWidth = selected ? 5.2 : 3.8; g.strokeStyle = "#ffffff"; g.stroke();
    g.lineWidth = selected ? 2.05 : 1.4; g.strokeStyle = "#0B2A5B"; g.stroke();
  }
  tracePin(g, x, y);
  if (hollow) {
    g.fillStyle = "#ffffff"; g.fill(); g.lineWidth = 2.25; g.strokeStyle = col; g.stroke();
    g.beginPath(); g.arc(x, y - 13, 2.5, 0, 7); g.fillStyle = col; g.fill();
    return;
  }
  g.fillStyle = col; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#ffffff"; g.stroke();
  g.beginPath(); g.arc(x, y - 13, 2.5, 0, 7); g.fillStyle = "#ffffff"; g.fill();
}

// rebake hex colors when the set of places changes; the geometry itself never changes
function syncHex(drawn, palette, field){
  field.fills = palette;
  let key = String(drawn.length);
  for (let i = 0; i < drawn.length; i++) key += ";" + drawn[i].job.status + "@" + drawn[i].pos.x.toFixed(2) + "," + drawn[i].pos.y.toFixed(2);
  if (field.key === key && field.tiles) return;
  const pts = drawn.map(p => ({job: p.job, x: p.pos.x, y: p.pos.y}));
  const colored = colorMarkets(HEX_XY, pts);
  field.zones = colored.zones;
  const buckets = colored.buckets;
  const tiles = new Map();
  for (let i = 0, n = HEX_XY.length >> 1; i < n; i++) {
    const x = HEX_XY[i * 2], y = HEX_XY[i * 2 + 1];
    const tx = Math.floor(x / HEX_TILE), ty = Math.floor(y / HEX_TILE), id = tx + ":" + ty;
    let tile = tiles.get(id);
    if (!tile) {
      tile = {x0: tx * HEX_TILE - HEX_DRAW, y0: ty * HEX_TILE - HEX_DRAW, x1: (tx + 1) * HEX_TILE + HEX_DRAW, y1: (ty + 1) * HEX_TILE + HEX_DRAW, paths: new Array(HEX_BUCKETS), used: []};
      tiles.set(id, tile);
    }
    const b = buckets[i];
    const radius = HEX_DRAW;
    let path = tile.paths[b];
    if (!path) { path = tile.paths[b] = new Path2D(); tile.used.push(b); }
    appendHex(path, x, y, radius);
  }
  field.key = key; field.tiles = [...tiles.values()]; field.snap = null;
}

function viewRect(tr, sizeRef){
  const {W, H} = sizeRef.current, {f, bx, by} = fitOf(W, H);
  const s = f * tr.k, ox = tr.x + tr.k * bx, oy = tr.y + tr.k * by, pad = HEX_DRAW * 3;
  return {W, H, s, ox, oy, x0: -ox / s - pad, y0: -oy / s - pad, x1: (W - ox) / s + pad, y1: (H - oy) / s + pad};
}

function visibleTiles(field, tr, sizeRef){
  const v = viewRect(tr, sizeRef), out = [];
  const tiles = field.tiles || [];
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    if (tile.x1 < v.x0 || tile.x0 > v.x1 || tile.y1 < v.y0 || tile.y0 > v.y1) continue;
    out.push(tile);
  }
  return out;
}

function paintTiles(g, dpr, tr, field, sizeRef){
  const v = viewRect(tr, sizeRef);
  g.setTransform(dpr * v.s, 0, 0, dpr * v.s, dpr * v.ox, dpr * v.oy);
  const tiles = visibleTiles(field, tr, sizeRef), fills = field.fills;
  for (let i = 0; i < tiles.length; i++) {
    const tile = tiles[i];
    for (let u = 0; u < tile.used.length; u++) {
      const b = tile.used[u];
      g.fillStyle = fills[b];
      g.fill(tile.paths[b]);
    }
  }
  return tiles.length;
}

function rasterHex(dpr, tr, field, sizeRef){
  const {W, H} = sizeRef.current;
  const w = Math.max(1, Math.round(W * dpr)), h = Math.max(1, Math.round(H * dpr));
  const board = field.board || (field.board = document.createElement("canvas"));
  if (board.width !== w || board.height !== h) { board.width = w; board.height = h; }
  const cg = board.getContext("2d");
  cg.setTransform(1, 0, 0, 1, 0, 0); cg.clearRect(0, 0, board.width, board.height);
  paintTiles(cg, dpr, tr, field, sizeRef);
  field.snap = {key: field.key, k: tr.k, x: tr.x, y: tr.y, W, H, dpr};
}

function blitHex(g, tr, field, sizeRef){
  const snap = field.snap, {W, H, dpr} = sizeRef.current, {f, bx, by} = fitOf(W, H);
  const scale = tr.k / snap.k;
  const ox = tr.x + tr.k * bx, oy = tr.y + tr.k * by;
  const ox0 = snap.x + snap.k * bx, oy0 = snap.y + snap.k * by;
  const dx = ox - scale * ox0, dy = oy - scale * oy0;
  const resting = Math.abs(scale - 1) < 1e-6 && Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.imageSmoothingEnabled = !resting;
  if (resting) g.drawImage(field.board, 0, 0, W, H);
  else g.drawImage(field.board, dx, dy, W * scale, H * scale);
}

// Hexes belong to the national view only. Regional and city zooms are the light land, roads, and marks.
function hexAlpha(k){
  return k < ZOOM.region ? 1 : 0;
}

// Country view is a bitmap (one fill of the whole field would miss 60fps while the pulse runs). A gesture
// transforms that bitmap; when it ends, the field is redrawn crisp. Past the regional zoom the hexes are not drawn.
function drawHexLayer(g, dpr, tr, field, sizeRef){
  const alpha = hexAlpha(tr.k);
  if (alpha <= 0 || !field.tiles || !field.fills) return;
  const many = visibleTiles(field, tr, sizeRef).length > 8;
  const snap = field.snap;
  const same = snap && snap.key === field.key && snap.W === sizeRef.current.W && snap.H === sizeRef.current.H && snap.dpr === dpr;
  const crisp = same && snap.k === tr.k && snap.x === tr.x && snap.y === tr.y;
  g.save();
  g.globalAlpha = alpha;
  if (!many) { paintTiles(g, dpr, tr, field, sizeRef); g.restore(); return; }
  if (same && (crisp || field.interacting)) { blitHex(g, tr, field, sizeRef); g.restore(); return; }
  rasterHex(dpr, tr, field, sizeRef);
  blitHex(g, tr, field, sizeRef);
  g.restore();
}
