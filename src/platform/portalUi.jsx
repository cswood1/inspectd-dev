import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal as createDomPortal } from "react-dom";
import { inspectionLabel, inspectionShort, classLabel, STATUS_LABELS } from "./jobModel.js";
import { FLAGS } from "./aiOverview.js";
import { vehicleName } from "./vehicleName.js";
import { shareLink, linkOrigin } from "./seed.js";

/*
 * The client portal's primitives, ported from inspection-dashboard/ui/shared/shell.js and
 * ui/jobs-client/shared.js: icons, the stage vocabulary, formatting, skeletons, the stacked notices
 * and the portal's own dialog (it never uses the browser's confirm or prompt). Same markup and class
 * names as Kavin's templates, so portal.css styles them unchanged.
 */

/* ---- icons: Kavin's SVG strings, drawn as real <svg> elements -------- */

const ATTR = {"stroke-width": "strokeWidth", "stroke-linecap": "strokeLinecap", "stroke-linejoin": "strokeLinejoin", class: "className", "aria-hidden": "aria-hidden", viewbox: "viewBox"};
/** One of Kavin's inline SVG strings as an element, its attributes and children exactly as written. */
export function Svg({ src, ...rest }){
  const m = /^<svg([^>]*)>([\s\S]*)<\/svg>$/.exec(src.trim());
  const props = {};
  for (const [, k, v] of m[1].matchAll(/([\w:-]+)="([^"]*)"/g)) props[ATTR[k] || k] = v;
  return <svg {...props} {...rest} dangerouslySetInnerHTML={{ __html: m[2] }} />;
}
export const I = {
  jobs: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h10M3 8h10M3 12h6"/></svg>`,
  reports: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2h5l3 3v9H4z"/><path d="M9 2v3h3"/><path d="M6 9h4M6 11.5h4"/></svg>`,
  // Intelligence: a plain bar chart (no sparkle)
  intel: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M3 13.5h10"/><path d="M4.5 11V8"/><path d="M8 11V4.5"/><path d="M11.5 11V6.5"/></svg>`,
  team: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5.5" r="2.25"/><path d="M1.75 13a4.25 4.25 0 0 1 8.5 0"/><circle cx="11.5" cy="6" r="1.75"/><path d="M11 9.5a3.25 3.25 0 0 1 3.25 3.5"/></svg>`,
  settings: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v1.7M8 12.5v1.7M1.8 8h1.7M12.5 8h1.7M3.6 3.6l1.2 1.2M11.2 11.2l1.2 1.2M12.4 3.6l-1.2 1.2M4.8 11.2l-1.2 1.2"/></svg>`,
  account: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="2.5" width="11" height="11" rx="2"/><path d="M5.5 6h5M5.5 9h5M5.5 11.5h3"/></svg>`,
  out: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5H3.5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1H6"/><path d="M10 5l3 3-3 3M13 8H6.5"/></svg>`,
  plus: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>`,
  chev: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>`,
  warn: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l6.5 11.5h-13z"/><path d="M8 6.5v3.5M8 12.2v.1"/></svg>',
  info: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 5v.1"/></svg>',
  x: '<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
  back: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3L5 8l5 5"/></svg>`,
  search: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>`,
  link: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6.8 9.2a3 3 0 0 0 4.2.1l2-2a3 3 0 0 0-4.2-4.2l-1.1 1.1"/><path d="M9.2 6.8a3 3 0 0 0-4.2-.1l-2 2a3 3 0 0 0 4.2 4.2l1.1-1.1"/></svg>`,
  check: `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3.2 8.4l3 3 6.6-6.8"/></svg>`,
  upload: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 10.5V3"/><path d="M5 5.8L8 2.8l3 3"/><path d="M2.5 11.2v1.3a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1.3"/></svg>`,
  download: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.8v7.5"/><path d="M5 7.5l3 3 3-3"/><path d="M2.5 12.8h11"/></svg>`,
  spark: `<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2l1.6 4.4L14 8l-4.4 1.6L8 14l-1.6-4.4L2 8l4.4-1.6z"/></svg>`,
  infoSm: `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M8 7.2v3.6"/><circle cx="8" cy="4.8" r=".7" fill="currentColor" stroke="none"/></svg>`,
  copy: `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V3.5a1.5 1.5 0 0 0-1.5-1.5H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h2"/></svg>`,
};
export { isBusiness } from "./portalRoutes.js";
// Simplified left rail: Inspections for all roles, plus Account for Owner / Admin only
export const SECTIONS = [
  ["jobs", "Inspections", "/jobs", I.jobs, false],
  ["account", "Account", "/account", I.account, true],
];

/* ---- vocabulary (jobs-client/shared.js) ------------------------------ */

// Locked 6-state customer order status architecture
const STAGE_ALIAS = {
  received: "new", submitted: "new",
  finding: "dispatching",
  confirmed: "claimed", booked: "claimed", in_progress: "claimed", inspecting: "claimed",
  prism: "prism_processing", processing: "prism_processing",
  cancelled: "canceled",
};
export const STATUS_THEME = {
  new:              { soft: "#CFFAFE", text: "#0E7490", border: "#22D3EE", solid: "#0891B2", pill: "st-submitted" },
  dispatching:      { soft: "#DBEAFE", text: "#1E40AF", border: "#60A5FA", solid: "#0B63F6", pill: "st-dispatching" },
  claimed:          { soft: "#FEF3C7", text: "#92400E", border: "#F59E0B", solid: "#D97706", pill: "st-progress" },
  prism_processing: { soft: "#E0E7FF", text: "#3730A3", border: "#818CF8", solid: "#4F46E5", pill: "st-prism" },
  complete:         { soft: "#D1FAE5", text: "#065F46", border: "#34D399", solid: "#059669", pill: "st-complete" },
  canceled:         { soft: "#E5E7EB", text: "#374151", border: "#9CA3AF", solid: "#4B5563", pill: "st-canceled" },
};
const STAGES = {
  new:              { label: STATUS_LABELS.customer.new,              ...STATUS_THEME.new },
  dispatching:      { label: STATUS_LABELS.customer.dispatching,      ...STATUS_THEME.dispatching },
  claimed:          { label: STATUS_LABELS.customer.claimed,          ...STATUS_THEME.claimed },
  prism_processing: { label: STATUS_LABELS.customer.prism_processing, ...STATUS_THEME.prism_processing },
  complete:         { label: STATUS_LABELS.customer.complete,         ...STATUS_THEME.complete },
  canceled:         { label: STATUS_LABELS.customer.canceled,         ...STATUS_THEME.canceled },
};
export const PRISM_TOOLTIP = "Field data received. Prism™ is validating media, checking scope compliance, and normalizing findings into your Inspectd Condition Report.";
export const PRISM_DRAWER_NOTE = "Automated intake & normalization in progress — mapping field observations to the Inspectd Condition Report schema.";

export const STAGE = {
  ...STAGES,
  key: s => STAGE_ALIAS[s] || s || "new",
  of: s => STAGES[STAGE.key(s)] || {label: String(s || "").replace(/[_-]+/g, " ").replace(/^\w/, c => c.toUpperCase()) || "Unknown", pill: "st-canceled"},
  type: f => inspectionLabel(f || {}),          // "Consumer · Pre-purchase" (jobModel.js)
  short: f => inspectionShort(f || {}),         // "Pre-purchase", or "Arbitration"
  vclass: c => classLabel(c || "standard"),
};

/** Status badge pill with soft pulse dot and non-clipped hover/focus tooltip for Prism Processing. */
export function StatusPill({ stage, showTooltip = true, className = "" }){
  const key = STAGE.key(stage);
  const st = STAGE.of(key);
  const isPrism = key === "prism_processing";
  const pillRef = useRef(null);
  const [tipPos, setTipPos] = useState(null);

  const openTip = () => {
    if (!isPrism || !showTooltip || !pillRef.current) return;
    const r = pillRef.current.getBoundingClientRect();
    const above = r.top > 110;
    const left = Math.min(Math.max(r.left + r.width / 2, 160), window.innerWidth - 160);
    setTipPos({ left, top: above ? r.top - 10 : r.bottom + 10, above });
  };
  const closeTip = () => setTipPos(null);

  return (
    <>
      <span
        ref={pillRef}
        className={`pill st-pill ${st.pill}${className ? ` ${className}` : ""}`}
        tabIndex={isPrism && showTooltip ? 0 : undefined}
        aria-label={isPrism && showTooltip ? `${st.label}. ${PRISM_TOOLTIP}` : undefined}
        onMouseEnter={openTip}
        onMouseLeave={closeTip}
        onFocus={openTip}
        onBlur={closeTip}
      >
        {isPrism ? <span className="prism-ico" aria-hidden="true"><Svg src={I.infoSm} /></span> : null}
        <span>{st.label}</span>
      </span>
      {tipPos && typeof document !== "undefined" ? createDomPortal(
        <div
          role="tooltip"
          className={`ipp-prism-tip ${tipPos.above ? "above" : "below"}`}
          style={{ left: tipPos.left, top: tipPos.top }}
        >
          {PRISM_TOOLTIP}
        </div>,
        document.body
      ) : null}
    </>
  );
}

/** Build a clean read-only hosted Inspectd Condition Report URL and copy it to the clipboard. */
export function reportShareUrl(report){
  if (!report) return "";
  if (report.external_url) return report.external_url;
  if (report.reportUrl) return report.reportUrl;
  if (report.share_token) return shareLink(report.share_token);
  return `${linkOrigin()}/reports/${report.id}`;
}
export async function copyText(text){
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through to textarea fallback */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/** Compact one-click Copy VIN icon button with 1.5s green checkmark confirmation. */
export function CopyVinBtn({ vin }){
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!vin) return null;
  const onCopy = (e) => {
    e.preventDefault();
    e.stopPropagation();
    copyText(vin);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };
  return (
    <button
      type="button"
      className={`vin-copy-btn${copied ? " copied" : ""}`}
      aria-label={copied ? "Copied!" : "Copy VIN"}
      title={copied ? "Copied!" : "Copy VIN"}
      onClick={onCopy}
    >
      <Svg src={copied ? I.check : I.copy} />
    </button>
  );
}

/**
 * Instant, unclipped custom tooltip mounted via portal directly above its trigger
 * (bottom: calc(100% + 7px) equivalent) so table/card overflow never clips row 1.
 */
export function ActionTip({ label, children }){
  const hostRef = useRef(null);
  const dismissedRef = useRef(false);
  const [pos, setPos] = useState(null);

  const show = () => {
    if (dismissedRef.current || !hostRef.current) return;
    const r = hostRef.current.getBoundingClientRect();
    const left = Math.min(Math.max(r.left + r.width / 2, 72), window.innerWidth - 72);
    setPos({ left, top: r.top - 7 });
  };
  const hide = () => setPos(null);
  const dismiss = () => { dismissedRef.current = true; setPos(null); };

  useEffect(() => {
    if (!pos) return;
    window.addEventListener("blur", dismiss);
    return () => window.removeEventListener("blur", dismiss);
  }, [pos]);

  return (
    <span
      ref={hostRef}
      className="act-tip-host"
      onMouseEnter={() => { dismissedRef.current = false; show(); }}
      onMouseLeave={() => { dismissedRef.current = false; hide(); }}
      onFocus={e => { if (e.target?.matches?.(":focus-visible")) show(); }}
      onBlur={hide}
      onPointerDown={dismiss}
      onClick={dismiss}
    >
      {children}
      {pos && label && typeof document !== "undefined" ? createDomPortal(
        <span
          role="tooltip"
          className="ipp-action-tip"
          style={{ left: pos.left, top: pos.top }}
        >
          {label}
        </span>,
        document.body
      ) : null}
    </span>
  );
}

export const vehicleOf = f => vehicleName(f || {}) || "Vehicle not given";
export const whereOf = f => [f.city, f.state, f.zip].filter(Boolean).join(", ");
export const fmtWhen = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}); };
export const OPEN_STAGES = ["new", "dispatching", "claimed", "prism_processing"];
/** Open jobs keyed by VIN, so a second request for the same car is noticed before it is created. */
export function openByVin(jobs){
  const out = {};
  for (const j of jobs || []) { const vin = (j.form?.vin || "").trim().toUpperCase(); if (vin && OPEN_STAGES.includes(STAGE.key(j.stage)) && !out[vin]) out[vin] = j; }
  return out;
}
// an inspection's link in the portal is its reference (/jobs/INS-1001), never its internal id
export const jobHref = j => `/jobs/${j.ref}`;

/* ---- reports (shell.js) ---------------------------------------------- */

export const title = r => vehicleName(r.vehicle || {}) || r.filename || "Inspection report";
export const worst = s => s.fail ? "red" : s.attention ? "amber" : s.pass ? "green" : "gray";
export const DOT = {red: "var(--red)", amber: "var(--amber)", green: "var(--green)", gray: "var(--faint)"};
export const fmtDate = d => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
  const t = m ? new Date(+m[1], +m[2] - 1, +m[3]) : /^\d{4}-\d{2}-\d{2}T/.test(d || "") ? new Date(d) : null;
  return t && !isNaN(t) ? t.toLocaleDateString(undefined, {year: "numeric", month: "short", day: "numeric"}) : (d || "");
};
export const issuesOf = r => { const s = r.summary || {}; return (s.fail || 0) + (s.attention || 0); };
/**
 * The report list: the one list of reports in the portal (Reports, and what a figure or, in step 4, an answer is
 * based on). Vehicle and VIN, city, inspection date, findings; `flags` adds each report's condition flags as dots.
 */
export function ReportRows({ rows, onOpen, onCopyLink, flags = false }){
  const [copiedId, setCopiedId] = useState(null);
  const doCopy = (e, r) => {
    e.preventDefault();
    e.stopPropagation();
    onCopyLink?.(r);
    setCopiedId(r.id);
    setTimeout(() => setCopiedId(cur => cur === r.id ? null : cur), 1800);
  };
  return (
    <div className="tablewrap"><table className="rtable"><thead><tr><th>Vehicle</th><th>City</th><th>Inspected</th><th>Findings</th>{flags ? <th>Flags</th> : null}<th className="r">Report</th></tr></thead><tbody>
      {rows.map(r => { const s = r.summary || {}, n = issuesOf(r), i = r.inspection || {}, v = r.vehicle || {}, f = r.insight_overview?.flags || {};
        const on = FLAGS.filter(([k]) => f[k]);
        const copied = copiedId === r.id;
        return (
          <tr key={r.id} className="row" data-id={r.id} onClick={() => onOpen(r.id)}>
            <td><span className="tx"><b>{title(r)}</b><span className="mono">{v.vin || ""}</span></span></td>
            <td className="sub">{cityOf(i.location)}</td>
            <td className="sub num">{fmtDate(i.date) || ""}</td>
            <td>{n ? <span className={`dotlabel ${s.fail ? "red" : "amber"}`}>{s.fail ? `${s.fail} failed${s.attention ? `, ${s.attention} attention` : ""}` : `${n} attention`}</span> : <span className="dotlabel green">No issues</span>}</td>
            {flags ? <td><span className="flagcell">{on.length ? on.map(([k, label]) => <span key={k} className={`flagdot ${FLAG_TONE[k]}`}>{label}</span>) : <span className="none">None</span>}</span></td> : null}
            <td className="r">
              <span className="rep-acts">
                <a className="repbtn" href={`/reports/${r.id}`} aria-label="View Report" title="View Report" onClick={e => { e.preventDefault(); e.stopPropagation(); onOpen(r.id); }}><Svg src={I.reports} /></a>
                <button type="button" className={`repbtn copybtn${copied ? " copied" : ""}`} aria-label="Copy shareable report link" title={copied ? "Copied!" : "Copy link"} onClick={e => doCopy(e, r)}><Svg src={copied ? I.check : I.link} /></button>
              </span>
            </td>
          </tr>);
      })}
    </tbody></table></div>
  );
}
const cityOf = loc => String(loc || "").replace(/,?\s*\d{5}\s*$/, "");
// a flag's dot: warning lights, leaks and structural read red; the rest amber
export const FLAG_TONE = {warning_lights: "red", leaks: "red", structural: "red", tires: "amber", prior_repair: "amber", rust_corrosion: "amber"};

/* ---- skeletons -------------------------------------------------------- */

export const Sk = ({ w, h = 14, extra = "" }) => <span className={`sk inline ${extra}`} style={{ width: typeof w === "number" ? w + "px" : w, height: h + "px" }} />;
export function SkelRows({ n = 5, cols = 5 }){
  const cell = i => i === 0
    ? <td key={i}><div className="who"><Sk w={30} h={30} /><span className="tx"><Sk w={180} h={14} /><span style={{ marginTop: 6 }}><Sk w={120} h={11} /></span></span></div></td>
    : <td key={i}><Sk w={i === 3 ? 68 : 84} h={i === 3 ? 20 : 13} /></td>;
  return (
    <div className="tablewrap"><table className="rtable skrows" aria-busy="true"><thead><tr><th>Vehicle</th><th>Inspected</th><th>Findings</th><th>Photos</th><th>Uploaded</th></tr></thead>
      <tbody>{Array.from({length: n}, (_, r) => <tr key={r}>{Array.from({length: cols}, (_, i) => cell(i))}</tr>)}</tbody></table></div>
  );
}

/* ---- notices and the dialog ------------------------------------------- */

const NOOP_NOTICES = { notify: () => {}, progressToast: () => ({ set: () => {}, done: () => {} }), ask: async () => null };
const NoticeCtx = createContext(NOOP_NOTICES);
export const useNotices = () => useContext(NoticeCtx) || NOOP_NOTICES;
let seq = 0;

/** The stacked notices (notify, progressToast) and the portal's own dialog (ask). */
export function NoticeProvider({ children }){
  const [items, setItems] = useState([]);
  const [dialog, setDialog] = useState(null);
  const remove = useCallback(id => setItems(xs => xs.filter(x => x.id !== id)), []);
  const notify = useCallback((title, text, kind = "amber", ms = 7000) => {
    const id = ++seq; setItems(xs => [...xs, {id, title, text, kind}]);
    if (ms) setTimeout(() => remove(id), ms);
  }, [remove]);
  const progressToast = useCallback((title, text) => {
    const id = ++seq; setItems(xs => [...xs, {id, progress: true, title, text, pct: null}]);
    return {
      set: (t, x, pct) => setItems(xs => xs.map(i => i.id === id ? {...i, title: t, text: x, pct} : i)),
      done: (kind, t, x, ms = 5000) => { remove(id); notify(t, x, kind, ms); },
    };
  }, [notify, remove]);
  const ask = useCallback(opts => new Promise(resolve => setDialog({...opts, resolve})), []);
  const api = useRef({});
  Object.assign(api.current, {notify, progressToast, ask});
  return (
    <NoticeCtx.Provider value={api.current}>
      {children}
      <div className="notices" id="notices">{items.map(n => n.progress ? (
        <div key={n.id} className="notice blue"><span className="spin" aria-hidden="true"></span><div className="nb"><b>{n.title}</b><p>{n.text}</p>
          <div className={`bar${n.pct == null ? " busy" : ""}`}><i style={n.pct != null ? { width: Math.round(n.pct * 100) + "%" } : undefined}></i></div></div></div>
      ) : (
        <div key={n.id} className={`notice ${n.kind}`}><Svg src={n.kind === "teal" ? I.check : n.kind === "blue" ? I.info : I.warn} /><div className="nb"><b>{n.title}</b>{n.text ? <p>{n.text}</p> : null}</div>
          <button className="nx" aria-label="Dismiss" onClick={() => remove(n.id)}><Svg src={I.x} /></button></div>
      ))}</div>
      {dialog && <Dialog {...dialog} onDone={v => { setDialog(null); dialog.resolve(v); }} />}
    </NoticeCtx.Provider>
  );
}

// shell.ask: Cancel, Esc and a click outside resolve null; OK resolves true, or the typed text
function Dialog({ title, text = "", input = null, ok = "OK", cancel = "Cancel", danger = false, onDone }){
  const veil = useRef(null), field = useRef(null), okBtn = useRef(null), prev = useRef(document.activeElement);
  const done = v => { onDone(v); prev.current?.focus?.(); };
  const value = () => (input ? field.current.value.trim() : true);
  useEffect(() => {
    (input ? field.current : okBtn.current)?.focus();
    const keys = e => {
      if (e.key === "Escape") { e.preventDefault(); done(null); }
      else if (e.key === "Enter" && !(e.target.tagName === "BUTTON" && e.target.id === "dlgCancel")) { e.preventDefault(); done(value()); }
      else if (e.key === "Tab") {   // keep focus inside the dialog
        const f = [...veil.current.querySelectorAll("input,button")], i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", keys, true);
    return () => document.removeEventListener("keydown", keys, true);
  }, []);
  return (
    <div className="veil" ref={veil} onMouseDown={e => { if (e.target === veil.current) done(null); }}>
      <div className="dlg" role="dialog" aria-modal="true" aria-labelledby="dlgTitle">
        <h3 id="dlgTitle">{title}</h3>{text ? <p>{text}</p> : null}
        {input ? <label className="dlgf">{input.label ? <span>{input.label}</span> : null}<input id="dlgInput" ref={field} placeholder={input.placeholder || ""} maxLength={input.maxlength || 300} autoComplete="off" /></label> : null}
        <div className="acts"><button className="btn" id="dlgCancel" onClick={() => done(null)}>{cancel}</button><button className={`btn ${danger ? "danger" : "primary"}`} id="dlgOk" ref={okBtn} onClick={() => done(value())}>{ok}</button></div>
      </div>
    </div>
  );
}

/** A fetch that takes as long as one would: the page shows its skeleton first, as Kavin's pages do. */
export const FETCH_MS = 300;
export function useLoaded(ms = FETCH_MS, deps = []){
  const [on, setOn] = useState(false);
  useEffect(() => { setOn(false); const t = setTimeout(() => setOn(true), ms); return () => clearTimeout(t); }, deps);
  return on;
}
