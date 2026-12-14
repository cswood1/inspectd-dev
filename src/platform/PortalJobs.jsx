import React, { useEffect, useRef, useState } from "react";
import { Car, ClipboardCheck, MapPin, User, Eye, ExternalLink, Link2, Check, X } from "lucide-react";
import { usePlatform } from "./PlatformStore.jsx";
import { CSelect, ClassTag, PageDock } from "./ui.jsx";
import {
  Svg, I, STAGE, StatusPill, CopyVinBtn, ActionTip, PRISM_DRAWER_NOTE, reportShareUrl, copyText,
  vehicleOf, whereOf, fmtWhen, openByVin, jobHref, Sk, SkelRows, useNotices, useLoaded,
} from "./portalUi.jsx";
import { refHay } from "./jobRef.js";
import { vinCheck, decodeVin } from "./vin.js";
import { matchAddresses, remoteAddresses } from "./addressSuggest.js";
import { readTable, writeTable } from "./xlsx.js";
import {
  VEHICLE_CLASSES, classifyInspection, classifyClass, typesFor,
  consumerTypeAllowed, CONSUMER_TYPE_RULE, defaultTypeFor, defaultSubtype, dollars,
} from "./jobModel.js";
import { useWorkspaceConfig, canViewPricing, VINSIGHT_SCOPE_ITEMS } from "./workspaceConfig.js";

/*
 * The client portal's job pages:
 *  - Inspections list (Jobs) with locked 6-state filter bar, role-gated Cost column,
 *    one-click shareable report link copying, and right-hand Order Detail Slide-Over Drawer.
 *  - Two-column New inspection request (NewJob) optimized for high-speed copy-paste intake.
 *  - Bulk upload (BulkJobs) and standalone Job route (Job) for deep links.
 */

const paged = (list, page = 0, size = 25) => {
  const pages = Math.max(1, Math.ceil(list.length / size));
  page = Math.min(Math.max(0, page), pages - 1);
  return {
    slice: list.slice(page * size, (page + 1) * size),
    page, pages,
    start: list.length ? page * size + 1 : 0,
    end: Math.min(list.length, (page + 1) * size),
    total: list.length,
  };
};
const latency = () => new Promise(r => setTimeout(r, 280));
const stay = (e, ctx, to) => { e.preventDefault(); e.stopPropagation(); ctx.navigate(to); };
const download = (bytes, type, name) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], {type}));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
};

const PIPELINE_ORDER = ["new", "dispatching", "claimed", "prism_processing", "complete"];
const STAGE_SORT_ORDER = ["new", "dispatching", "claimed", "prism_processing", "complete", "canceled"];
const CANCELABLE = ["new", "dispatching"];
const LOCKED_CANCEL = ["claimed", "prism_processing"];

function SortIcon({ active, dir }){
  if (active) {
    return (
      <svg className="sort-ico active" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dir === 1 ? <path d="M4.5 10L8 6.5 11.5 10" /> : <path d="M4.5 6L8 9.5 11.5 6" />}
      </svg>
    );
  }
  return (
    <svg className="sort-ico idle" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 6.2L8 3.2l3 3" />
      <path d="M5 9.8L8 12.8l3-3" />
    </svg>
  );
}

function formatPhone(raw){
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

async function fileToDataUrl(file){
  const rawUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = rawUrl;
    });
    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round((img.width || 1) * scale));
    const h = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return rawUrl;
    ctx2d.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return rawUrl;
  }
}

/* ---- Order Detail Slide-Over Drawer ---- */

function OrderDrawer({ job, showPricing, onClose, onViewReport, onCopyReport, onCancel }){
  const [previewPhoto, setPreviewPhoto] = useState(null);
  const [copied, setCopied] = useState(false);
  const [canceling, setCanceling] = useState(false);

  useEffect(() => {
    if (!job) return;
    const onKey = e => {
      if (e.key === "Escape") {
        if (previewPhoto) setPreviewPhoto(null);
        else onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [job, previewPhoto, onClose]);

  if (!job) return null;

  const f = job.form || {};
  const canceled = job.stage === "canceled";
  const isPrism = job.stage === "prism_processing";
  const idx = canceled ? -1 : Math.max(0, PIPELINE_ORDER.indexOf(job.stage));
  const reached = Object.fromEntries((job.history || []).map(h => [STAGE.key(h.stage), h.at]));
  const photos = Array.isArray(f.reference_photos) ? f.reference_photos : [];
  const excluded = Array.isArray(f.excluded_scope) ? f.excluded_scope : [];
  const excludedLabels = VINSIGHT_SCOPE_ITEMS.filter(item => excluded.includes(item.id)).map(item => item.label);
  const rep = canceled ? null : job.report;

  const handleCopy = async () => {
    if (!rep) return;
    await onCopyReport(rep);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleCancel = async () => {
    setCanceling(true);
    try { await onCancel(job); }
    finally { setCanceling(false); }
  };

  const stageInfo = STAGE.of(job.stage);

  return (
    <>
      <div className="od-veil" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
        <aside className={`od-drawer ${stageInfo.pill}`} role="dialog" aria-modal="true" aria-label={`Inspection ${job.ref}`}>
          <header className="od-head">
            <div className="od-head-main">
              <div className="od-head-refs">
                <span className="mono" style={{ fontWeight: 600, color: "#041635" }}>{job.ref}</span>
                {job.customer_ref ? <span className="mono" style={{ color: "#64748B", fontSize: 12 }}>{job.customer_ref}</span> : null}
                <StatusPill stage={job.stage} />
              </div>
              <h2>{vehicleOf(f)}<ClassTag c={f.vehicle_class} /></h2>
              {f.vin ? (
                <span className="vin-inline od-vin-row">
                  <span className="od-vin">{f.vin}</span>
                  <CopyVinBtn vin={f.vin} />
                </span>
              ) : null}
            </div>
            <button type="button" className="btn icon" aria-label="Close order details" onClick={onClose}>
              <Svg src={I.x} />
            </button>
          </header>

          <div className="od-body">
            <section className="od-card">
              {canceled ? (
                <div className="od-canceled-note">
                  <b>Canceled</b>{reached.canceled ? ` · ${fmtWhen(reached.canceled)}` : ""}
                  {job.canceled?.reason ? <div style={{ marginTop: 4 }}>{job.canceled.reason}</div> : null}
                </div>
              ) : (
                <div className="od-stepper" aria-label="Order progress">
                  {PIPELINE_ORDER.map((s, i) => {
                    const isFinalComplete = idx === PIPELINE_ORDER.length - 1 && i === idx;
                    const done = i < idx || isFinalComplete;
                    const current = i === idx;
                    const at = reached[s];
                    const st = STAGE.of(s);
                    return (
                      <div key={s} className={`od-step ${st.pill}${done ? " done" : ""}${current ? " current" : ""}`}>
                        <span className="od-step-dot" aria-hidden="true">
                          {done ? <Svg src={I.check} width="11" height="11" /> : i + 1}
                        </span>
                        <span className="od-step-lbl">{st.label}</span>
                        <span className="od-step-at">{at ? fmtWhen(at) : "\u00a0"}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {isPrism ? (
                <div className="od-prism-note" style={{ marginTop: 12 }} role="status">
                  <span className="prism-ico" aria-hidden="true"><Svg src={I.infoSm} /></span>
                  <span>{PRISM_DRAWER_NOTE}</span>
                </div>
              ) : null}
            </section>

            <section className="od-card">
              <div className="od-card-head">
                <span className="od-mini-ico cobalt" aria-hidden="true"><Car size={15} strokeWidth={2.2} /></span>
                <h3>Vehicle &amp; Location</h3>
              </div>
              <div className="od-grid">
                <div className="od-kv">
                  <small>Service</small>
                  <span>VINsight™ In-Person</span>
                </div>
                <div className="od-kv">
                  <small>Vehicle class</small>
                  <span>{STAGE.vclass(f.vehicle_class)}</span>
                </div>
                <div className="od-kv span2">
                  <small>Location</small>
                  <span>{[f.address, f.city, f.state, f.zip].filter(Boolean).join(", ") || "—"}</span>
                </div>
                {f.listing_url ? (
                  <div className="od-kv span2">
                    <small>Listing URL</small>
                    <a href={f.listing_url} target="_blank" rel="noopener noreferrer">{f.listing_url}</a>
                  </div>
                ) : null}
                <div className="od-kv">
                  <small>Requested</small>
                  <span>{fmtWhen(job.created_at)}</span>
                </div>
                {showPricing && job.cost_cents !== undefined ? (
                  <div className="od-kv">
                    <small>Pass-through cost</small>
                    <span>{canceled ? "—" : dollars(job.cost_cents)}</span>
                  </div>
                ) : null}
              </div>
              {excludedLabels.length ? (
                <div className="od-kv" style={{ marginTop: 10 }}>
                  <small>Excluded from scope</small>
                  <span style={{ color: "#64748B", fontSize: 13, fontWeight: 500 }}>{excludedLabels.join(" · ")}</span>
                </div>
              ) : null}
            </section>

            <section className="od-card">
              <div className="od-card-head">
                <span className="od-mini-ico amber" aria-hidden="true"><User size={15} strokeWidth={2.2} /></span>
                <h3>On-Site Contact &amp; Availability</h3>
              </div>
              <div className="od-grid">
                <div className="od-kv">
                  <small>Contact</small>
                  <span>{f.name || "—"}</span>
                </div>
                <div className="od-kv">
                  <small>Phone</small>
                  <span>{f.phone || "—"}</span>
                </div>
                {f.email ? (
                  <div className="od-kv span2">
                    <small>Email</small>
                    <span>{f.email}</span>
                  </div>
                ) : null}
              </div>
              {f.notes ? (
                <div className="od-callout-group">
                  <span className="od-note-lbl">Availability &amp; access notes</span>
                  <div className="od-note-box">{f.notes}</div>
                </div>
              ) : null}
              {f.specific_requests ? (
                <div className="od-callout-group">
                  <span className="od-note-lbl">Specific requests</span>
                  <div className="od-note-box">{f.specific_requests}</div>
                </div>
              ) : null}
            </section>

            {photos.length ? (
              <section className="od-card">
                <div className="od-card-head">
                  <h3>Reference Photos ({photos.length})</h3>
                </div>
                <div className="od-photos">
                  {photos.map((p, idxP) => (
                    <button key={p.id || idxP} type="button" className="od-photo" onClick={() => setPreviewPhoto(p)} title={p.name || `Photo ${idxP + 1}`}>
                      <img src={p.dataUrl} alt={p.name || `Reference photo ${idxP + 1}`} />
                    </button>
                  ))}
                </div>
              </section>
            ) : null}
          </div>

          <footer className="od-foot">
            {CANCELABLE.includes(job.stage) ? (
              <button type="button" className="btn sm danger" id="drawerCancelBtn" disabled={canceling} onClick={handleCancel}>
                {canceling ? "Canceling…" : "Cancel request"}
              </button>
            ) : LOCKED_CANCEL.includes(job.stage) ? (
              <button type="button" className="btn sm cancel-locked" id="drawerCancelBtn" disabled aria-disabled="true">
                Cancel request
              </button>
            ) : <span />}
            <div className="od-foot-right">
              {rep ? (
                <>
                  <button
                    type="button"
                    className="btn sm primary"
                    id="drawerViewReportBtn"
                    onClick={() => { onClose(); onViewReport(job); }}
                  >
                    <Eye size={14} strokeWidth={2} />View Report
                  </button>
                  <a
                    className="btn sm icon"
                    id="drawerOpenNewTabBtn"
                    href={reportShareUrl(rep)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open report in new tab"
                    aria-label="Open report in new tab"
                  >
                    <ExternalLink size={14} strokeWidth={2} />
                  </a>
                  <button type="button" className="btn sm" id="drawerCopyLinkBtn" onClick={handleCopy}>
                    {copied ? <Check size={14} strokeWidth={2.3} /> : <Link2 size={14} strokeWidth={2} />}
                    {copied ? "Copied!" : "Copy report link"}
                  </button>
                </>
              ) : null}
            </div>
          </footer>
        </aside>
      </div>
      {previewPhoto ? (
        <div className="lb open" role="dialog" aria-label="Reference photo preview" onClick={() => setPreviewPhoto(null)}>
          <button type="button" className="btn icon lbx" aria-label="Close preview" onClick={() => setPreviewPhoto(null)}><Svg src={I.x} /></button>
          <figure className="lbfig" onClick={e => e.stopPropagation()}>
            <img src={previewPhoto.dataUrl} alt={previewPhoto.name || "Reference photo"} />
            {previewPhoto.name ? <figcaption>{previewPhoto.name}</figcaption> : null}
          </figure>
        </div>
      ) : null}
    </>
  );
}

/* ---- Inspections: the workspace's requests, newest first, 6-state filter bar ---- */

export function Jobs({ ctx }){
  const { portal, rows: _ } = usePlatform();
  const { notify, ask } = useNotices();
  const loaded = useLoaded();
  const me = portal.me();
  const showPricing = canViewPricing(me.role);

  const [raw, setRaw] = useState("");
  const searchInputRef = useRef(null);
  const [selectedStages, setSelectedStages] = useState([]);
  const [sortKey, setSortKey] = useState("created_at");
  const [sortDir, setSortDir] = useState(-1);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const q = raw.trim().toLowerCase();
  const list = loaded ? portal.listJobs() : null;
  const jobs = list ? list.requests.map(j => ({...j, stage: STAGE.key(j.stage)})) : [];
  const counts = list ? Object.fromEntries(list.stages.map(s => [s, jobs.filter(j => j.stage === s).length])) : {};
  const hay = j => [refHay(j.ref, j.customer_ref), vehicleOf(j.form), j.form.vin, whereOf(j.form), j.form.address, j.form.name, j.form.email, STAGE.of(j.stage).label].filter(Boolean).join(" ").toLowerCase();
  const filtered = jobs.filter(j => (!selectedStages.length || selectedStages.includes(j.stage)) && (!q || hay(j).includes(q)));
  const toggleSort = key => {
    if (sortKey === key) setSortDir(d => -d);
    else {
      setSortKey(key);
      setSortDir(key === "created_at" || key === "cost" ? -1 : 1);
    }
    setPage(0);
  };
  const sortVal = (j, key) => {
    if (key === "ref") return String(j.ref || "").toUpperCase();
    if (key === "vehicle") return vehicleOf(j.form).toLowerCase();
    if (key === "where") return [j.form?.city, j.form?.state].filter(Boolean).join(", ").toLowerCase();
    if (key === "status") {
      const idx = STAGE_SORT_ORDER.indexOf(j.stage);
      return idx < 0 ? 99 : idx;
    }
    if (key === "cost") return j.stage === "canceled" ? -1 : (j.cost_cents ?? -1);
    return j.created_at || "";
  };
  const shown = [...filtered].sort((a, b) => {
    const av = sortVal(a, sortKey), bv = sortVal(b, sortKey);
    const cmp = typeof av === "number" && typeof bv === "number"
      ? av - bv
      : sortKey === "ref"
      ? String(av).localeCompare(String(bv))
      : String(av).localeCompare(String(bv), undefined, {numeric: true});
    return cmp !== 0 ? cmp * sortDir : String(b.created_at || "").localeCompare(String(a.created_at || ""));
  });
  const toggleStage = s => {
    if (!s) {
      setSelectedStages([]);
      setPage(0);
      return;
    }
    setSelectedStages(prev => (prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]));
    setPage(0);
  };
  const clearFilters = () => {
    setRaw("");
    setSelectedStages([]);
    setPage(0);
  };
  const hasFilters = selectedStages.length > 0 || q.length > 0;
  const selectedJob = selectedId ? jobs.find(j => j.id === selectedId) || null : null;

  const copyReport = async (rep) => {
    const url = reportShareUrl(rep);
    await copyText(url);
    notify("Shareable report link copied", url, "teal", 3500);
  };

  const handleRowCopy = async (e, j) => {
    e.preventDefault();
    e.stopPropagation();
    if (!j.report) return;
    await copyReport(j.report);
    setCopiedId(j.id);
    setTimeout(() => setCopiedId(cur => cur === j.id ? null : cur), 1500);
  };

  const handleCancel = async (j) => {
    const why = await ask({
      title: "Cancel this inspection request?",
      text: `${vehicleOf(j.form)} · ${j.ref} will not be dispatched. This cannot be undone.`,
      input: {label: "Reason (optional)", placeholder: "For example: car sold"},
      ok: "Cancel request", cancel: "Keep it", danger: true,
    });
    if (why === null) return;
    try {
      await latency();
      portal.cancelJob(j.id, why.trim());
      notify("Request canceled", `${vehicleOf(j.form)} · ${j.ref} will not be dispatched.`, "blue", 4500);
      ctx.refreshCounts();
    } catch (e) {
      notify("Could not cancel", e.message, "red", 7000);
    }
  };

  let table, pg = null;
  if (!list) table = <div className="pad"><div className="insp-card"><SkelRows n={5} cols={showPricing ? 7 : 6} /></div></div>;
  else if (!jobs.length) table = (
    <div className="placeholder inset">
      <b>No requests yet</b>Tell us where the car is and what you need; we find a mobile inspector and keep you posted here.
      <div style={{ marginTop: 14 }}><button className="btn primary" id="firstJob" onClick={() => ctx.navigate("/jobs/new")}>New inspection</button></div>
    </div>
  );
  else if (!shown.length) table = (
    <div className="placeholder inset">
      <b>No inspections match</b>
      {q ? `Nothing matches "${q}". ` : selectedStages.length === 1 ? `No ${STAGE.of(selectedStages[0]).label.toLowerCase()} inspections. ` : "No inspections match the selected statuses. "}
      {hasFilters ? <a href="#" id="jclear" onClick={e => { e.preventDefault(); clearFilters(); }}>Show all</a> : null}
    </div>
  );
  else {
    pg = paged(shown, page);
    const sortTh = (key, label, extraCls = "") => {
      const active = sortKey === key;
      const ariaSort = active ? (sortDir === 1 ? "ascending" : "descending") : "none";
      return (
        <th className={`sortable${extraCls ? ` ${extraCls}` : ""}`} aria-sort={ariaSort}>
          <button type="button" className={`sort-btn${active ? " on" : ""}`} data-sort={key} onClick={() => toggleSort(key)}>
            <span>{label}</span>
            <SortIcon active={active} dir={sortDir} />
          </button>
        </th>
      );
    };
    table = (
      <div className="pad insp-card-wrap">
        <div className="insp-card">
          <div className="insp-table-scroll">
            <table className="rtable insp-table">
              <thead>
                <tr>
                  {sortTh("ref", "ID", "ref-th")}
                  {sortTh("vehicle", "Vehicle", "veh-th")}
                  {sortTh("where", "Location", "where-th")}
                  {sortTh("status", "Status", "status-th")}
                  {showPricing ? sortTh("cost", "Cost", "cost-th") : null}
                  <th className="rep-th">Report</th>
                  {sortTh("created_at", "Requested", "req-th")}
                  <th className="chev-th" aria-hidden="true"></th>
                </tr>
              </thead>
              <tbody>
                {pg.slice.map(j => {
                  const copied = copiedId === j.id;
                  return (
                    <tr key={j.id} className="row" data-ref={j.ref} onClick={() => setSelectedId(j.id)}>
                      <td className="jobref">
                        <span className="mono">{j.ref}</span>
                        {j.customer_ref ? <span className="cref mono">{j.customer_ref}</span> : null}
                      </td>
                      <td className="veh-cell">
                        <div className="who">
                          <span className="tx">
                            <b>{vehicleOf(j.form)}<ClassTag c={j.form.vehicle_class} /></b>
                            <span className="vin-inline">
                              <span className="mono">{j.form.vin}</span>
                              <CopyVinBtn vin={j.form.vin} />
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="sub where-cell">{whereOf(j.form)}</td>
                      <td className="status-cell"><StatusPill stage={j.stage} /></td>
                      {showPricing ? (
                        <td className={`cost-cell${j.stage === "canceled" ? " zero" : ""}`}>
                          {j.stage === "canceled" ? "—" : dollars(j.cost_cents)}
                        </td>
                      ) : null}
                      <td className="rep-cell">
                        {j.report ? (
                          <span className="rep-acts">
                            <ActionTip label="View report">
                              <button
                                type="button"
                                className="repbtn rep-view"
                                data-rep-action="view"
                                aria-label="View report"
                                onClick={e => { e.preventDefault(); e.stopPropagation(); ctx.openReport?.(j); }}
                              >
                                <Eye size={15} strokeWidth={1.9} />
                              </button>
                            </ActionTip>
                            <ActionTip label="Open in new tab">
                              <a
                                className="repbtn rep-ext"
                                data-rep-action="external"
                                href={reportShareUrl(j.report)}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Open in new tab"
                                onClick={e => e.stopPropagation()}
                              >
                                <ExternalLink size={15} strokeWidth={1.9} />
                              </a>
                            </ActionTip>
                            <ActionTip label={copied ? "Copied!" : "Copy report link"}>
                              <button
                                type="button"
                                className={`repbtn rep-copy${copied ? " copied" : ""}`}
                                data-rep-action="copy"
                                aria-label={copied ? "Copied!" : "Copy report link"}
                                onClick={e => handleRowCopy(e, j)}
                              >
                                {copied ? <Check size={15} strokeWidth={2.2} /> : <Link2 size={15} strokeWidth={1.9} />}
                              </button>
                            </ActionTip>
                          </span>
                        ) : <span className="rep-dash" aria-label="No report yet">—</span>}
                      </td>
                      <td className="sub req-cell">{fmtWhen(j.created_at)}</td>
                      <td className="chev-cell" aria-hidden="true">
                        <span className="row-chev">›</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }
  return (<>
    <section className="pad">
      <div className="greet">
        <div className="gt"><h1>Inspections</h1></div>
      </div>
      <div className="insp-row2">
        <div className={`search insp-search-pill${raw ? " has-val" : ""}`}>
          <Svg src={I.search} />
          <input
            ref={searchInputRef}
            id="jq"
            type="search"
            placeholder="Search VIN, ID, vehicle, or city…"
            autoComplete="off"
            aria-label="Search inspections"
            value={raw}
            onChange={e => { setRaw(e.target.value); setPage(0); }}
          />
          {raw ? (
            <button
              type="button"
              className="insp-search-clear"
              id="jqClear"
              aria-label="Clear search"
              onClick={() => { setRaw(""); setPage(0); searchInputRef.current?.focus(); }}
            >
              <X size={13} strokeWidth={2.4} />
            </button>
          ) : null}
        </div>

        <span className="insp-row2-div" aria-hidden="true" />

        <div className="insp-stage-pills" id="jf" role="group" aria-label="Filter by status">
          {list && jobs.length ? (
            <>
              <button
                type="button"
                className={`sp-pill sp-all${selectedStages.length === 0 ? " on" : ""}`}
                data-s=""
                aria-pressed={selectedStages.length === 0}
                onClick={() => toggleStage("")}
              >
                <span>All</span>
                <span className="sp-n">{jobs.length}</span>
              </button>
              {list.stages.map(s => {
                const active = selectedStages.includes(s);
                const st = STAGE.of(s);
                return (
                  <button
                    key={s}
                    type="button"
                    className={`sp-pill sp-st ${st.pill}${active ? " on" : ""}`}
                    data-s={s}
                    aria-pressed={active}
                    onClick={() => toggleStage(s)}
                  >
                    <span>{st.label}</span>
                    <span className="sp-n">{counts[s] || 0}</span>
                  </button>
                );
              })}
            </>
          ) : null}
        </div>
      </div>
    </section>
    <div id="jobsTable">{table}</div>
    <PageDock pg={pg && pg.pages > 1 ? pg : null} rowSelector="#jobsTable tbody tr.row" onChange={d => setPage(pg.page + d)} />
    <OrderDrawer
      job={selectedJob}
      showPricing={showPricing}
      onClose={() => setSelectedId(null)}
      onViewReport={j => ctx.openReport?.(j)}
      onCopyReport={copyReport}
      onCancel={handleCancel}
    />
  </>);
}

/* ---- Two-Column New inspection request (High-Speed Copy-Paste Flow) ---- */

export function NewJob({ ctx }){
  const { portal } = usePlatform();
  const { notify, progressToast, ask } = useNotices();
  const me = portal.me();
  const wsConfig = useWorkspaceConfig(me.account);
  const open = openByVin(portal.listJobs().requests);
  const orderedBy = me.account?.type || "consumer";

  const form = useRef(null), vinEl = useRef(null), addrBox = useRef(null), fileInput = useRef(null);
  const lastLookup = useRef(""), decodeGen = useRef(0), addrTimer = useRef(0), addrAbort = useRef(null);

  const [vclass, setVclass] = useState("standard");
  const [phoneVal, setPhoneVal] = useState("");
  const [decodedFields, setDecodedFields] = useState(new Set());
  const [scopeOpen, setScopeOpen] = useState(false);
  const [excludedScope, setExcludedScope] = useState([]);
  const [photos, setPhotos] = useState([]);
  const [photoDrag, setPhotoDrag] = useState(false);
  const [bad, setBad] = useState(new Set());
  const [vinState, setVinState] = useState({cls: "", hint: "", hintCls: "hint", pill: "idle"});
  const [err, setErr] = useState("");
  const [sending, setSending] = useState(false);
  const [ready, setReady] = useState(false);
  const [addr, setAddr] = useState({open: false, items: [], hi: 0});

  const field = id => form.current?.querySelector("#" + id);

  useEffect(() => { field("vin")?.focus(); }, []);

  useEffect(() => {
    const onDoc = e => { if (!addrBox.current?.contains(e.target)) setAddr(a => a.open ? {...a, open: false} : a); };
    document.addEventListener("pointerdown", onDoc);
    return () => { document.removeEventListener("pointerdown", onDoc); clearTimeout(addrTimer.current); addrAbort.current?.abort(); };
  }, []);

  const addImageFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter(f => f && f.type && f.type.startsWith("image/"));
    if (!files.length) return;
    const room = Math.max(0, 6 - photos.length);
    if (!room) {
      notify("Maximum photos reached", "You can attach up to 6 reference photos per order.", "amber", 3500);
      return;
    }
    const picked = files.slice(0, room);
    const converted = [];
    for (const f of picked) {
      try {
        const dataUrl = await fileToDataUrl(f);
        converted.push({id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: f.name || "pasted-photo.jpg", dataUrl});
      } catch { /* skip unreadable file */ }
    }
    if (converted.length) setPhotos(prev => [...prev, ...converted].slice(0, 6));
  };

  // Global Ctrl+V / Cmd+V image paste support while on New inspection request
  useEffect(() => {
    const onPaste = e => {
      const items = Array.from(e.clipboardData?.items || []);
      const imgFiles = items.filter(it => it.type && it.type.startsWith("image/")).map(it => it.getAsFile()).filter(Boolean);
      if (imgFiles.length) {
        e.preventDefault();
        addImageFiles(imgFiles);
      }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  const refreshReady = (phoneOverride = null) => {
    const need = ["address", "city", "state", "zip", "name"];
    const vinOk = vinCheck(field("vin")?.value || "").ok;
    const pStr = phoneOverride !== null ? phoneOverride : (field("phone")?.value || "");
    setReady(
      vinOk
      && need.every(id => (field(id)?.value || "").trim())
      && pStr.replace(/\D/g, "").length >= 7
      && /^\d{5}(-\d{4})?$/.test((field("zip")?.value || "").trim())
    );
  };

  const dupNote = vin => {
    const d = open[vin];
    if (!d) return false;
    setVinState(s => ({
      ...s,
      hint: <>{"Already requested as "}<a href={jobHref(d)} onClick={e => stay(e, ctx, jobHref(d))}>{d.ref}</a>{` · ${STAGE.of(d.stage).label}`}</>,
      hintCls: "hint warn",
    }));
    return true;
  };

  const applyDecode = (d) => {
    if (!d?.valid) return false;
    const filled = new Set();
    for (const k of ["year", "make", "model"]) {
      if (d[k] && field(k)) {
        field(k).value = d[k];
        filled.add(k);
      }
    }
    setDecodedFields(filled);
    if (d.vehicle_class) setVclass(d.vehicle_class);
    const complete = ["year", "make", "model"].every(k => (field(k)?.value || "").trim());
    setVinState(s => ({...s, cls: complete ? "mono good" : "mono", hint: "", hintCls: "hint", pill: complete ? "ok" : "idle"}));
    return complete;
  };

  const clearDecodedField = (k) => {
    setDecodedFields(prev => {
      if (!prev.has(k)) return prev;
      const next = new Set(prev);
      next.delete(k);
      return next;
    });
  };

  const decodeNow = async (raw) => {
    const res = vinCheck(raw);
    if (!res.ok) { setVinState({cls: "mono bad", hint: res.reason, hintCls: "hint warn", pill: "idle"}); return; }
    if (res.vin === lastLookup.current) return;
    const gen = ++decodeGen.current;
    lastLookup.current = res.vin;
    if (vinEl.current) vinEl.current.value = res.vin;
    setVinState({cls: "mono", hint: "", hintCls: "hint", pill: "busy"});
    const d = await decodeVin(res.vin);
    if (gen !== decodeGen.current) return;
    applyDecode(d);
    dupNote(res.vin);
    refreshReady();
  };

  const onVinInput = () => {
    const v = (vinEl.current?.value || "").trim();
    if (v.replace(/[\s-]/g, "").length < 17) {
      lastLookup.current = "";
      setDecodedFields(new Set());
      setVinState({cls: "mono", hint: "", hintCls: "hint", pill: "idle"});
      refreshReady();
      return;
    }
    decodeNow(v);
  };

  const onVinPaste = (e) => {
    const text = e.clipboardData?.getData("text") || "";
    if (text.replace(/[\s-]/g, "").length >= 17) {
      setTimeout(() => decodeNow(vinEl.current?.value || text), 0);
    }
  };

  const pickAddress = (s) => {
    field("address").value = s.address;
    field("city").value = s.city;
    field("state").value = s.state;
    if (s.zip) field("zip").value = s.zip;
    setAddr({open: false, items: [], hi: 0});
    refreshReady();
  };

  const onAddress = (e) => {
    const q = e.target.value;
    clearTimeout(addrTimer.current);
    addrAbort.current?.abort();
    if (q.trim().length < 3) { setAddr({open: false, items: [], hi: 0}); return; }
    addrTimer.current = setTimeout(async () => {
      const local = matchAddresses(q);
      if (local.length) setAddr({open: true, items: local, hi: 0});
      const ctrl = new AbortController();
      addrAbort.current = ctrl;
      const remote = await remoteAddresses(q, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (remote.length) setAddr({open: true, items: remote, hi: 0});
      else if (!local.length) setAddr({open: false, items: [], hi: 0});
    }, 250);
  };

  const onAddressKey = (e) => {
    if (e.key === "Escape") { setAddr(a => ({...a, open: false})); return; }
    if (!addr.open || !addr.items.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setAddr(a => ({...a, hi: (a.hi + 1) % a.items.length})); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAddr(a => ({...a, hi: (a.hi - 1 + a.items.length) % a.items.length})); }
    else if (e.key === "Enter") { e.preventDefault(); pickAddress(addr.items[addr.hi]); }
  };

  const toggleScopeItem = (id) => {
    setExcludedScope(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const submit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form.current).entries());
    const typeKey = defaultTypeFor(orderedBy);
    data.inspection_type = typeKey;
    data.inspection_subtype = typeKey === "condition" ? "general" : defaultSubtype(typeKey);
    data.service_tier = "vinsight";
    data.vehicle_class = vclass;
    data.state = (data.state || "").toUpperCase();
    data.phone = phoneVal;
    data.reference_photos = photos;
    data.excluded_scope = wsConfig.featureFlags.allowScopeDeselect ? excludedScope : [];
    if (!wsConfig.featureFlags.showListingUrl) delete data.listing_url;

    const missing = ["address", "city", "state", "zip", "name", "phone"].filter(k =>
      !(data[k] || "").trim()
      || (k === "zip" && !/^\d{5}(-\d{4})?$/.test(data.zip.trim()))
      || (k === "phone" && data.phone.replace(/\D/g, "").length < 7)
    );
    if ((data.email || "").trim() && !data.email.includes("@")) missing.push("email");
    const vinRes = vinCheck(data.vin);
    if (!vinRes.ok) missing.unshift("vin");
    setBad(new Set(missing));
    if (!vinRes.ok) {
      setVinState({cls: "mono bad", hint: vinRes.reason, hintCls: "hint warn", pill: "idle"});
      setErr(vinRes.vin ? "Fix the VIN before submitting." : "Enter the 17-character VIN before submitting.");
      vinEl.current?.focus();
      return;
    }
    data.vin = vinRes.vin;
    if (missing.length) {
      setErr("Please complete the highlighted required fields.");
      field(missing[0])?.focus();
      return;
    }
    const dup = data.vin ? open[data.vin] : null;
    if (dup && !await ask({
      title: "This car already has an open request",
      text: `${vehicleOf(dup.form)} · ${dup.ref} is ${STAGE.of(dup.stage).label}. Create another request for the same VIN anyway?`,
      ok: "Create anyway", cancel: "Go back",
    })) {
      dupNote(data.vin);
      vinEl.current?.focus();
      return;
    }
    setErr("");
    setSending(true);
    const toast = progressToast("Submitting request", "Creating your VINsight™ inspection order");
    try {
      await latency();
      const r = portal.createJob(data);
      toast.done("teal", "Inspection request submitted", `${r.ref} · ${vehicleOf(r.form)}`, 5000);
      ctx.refreshCounts();
      ctx.navigate("/jobs");
    } catch (e2) {
      toast.done("red", "Could not submit request", e2.message, 8000);
      setErr(e2.message);
      setSending(false);
    }
  };

  const cls = (id, base = "") => [base, bad.has(id) ? "bad" : "", decodedFields.has(id) ? "vin-decoded" : ""].filter(Boolean).join(" ") || undefined;
  const includedCount = VINSIGHT_SCOPE_ITEMS.length - excludedScope.length;

  return (
    <section className="pad">
      <div className="req-page">
        <div className="greet">
          <div className="gt"><h1>New inspection request</h1></div>
          <div className="actions">
            {wsConfig.featureFlags.enableBulkUpload ? (
              <a className="btn" href="/jobs/bulk" onClick={e => stay(e, ctx, "/jobs/bulk")}>Upload a list</a>
            ) : null}
            <button type="button" className="btn" id="cancelJob" onClick={() => ctx.navigate("/jobs")}>Cancel</button>
          </div>
        </div>

        <form className="reqform" id="jobForm" noValidate ref={form} onSubmit={submit} onInput={() => refreshReady()}>
          <div className="req-rows">
            {/* ---- Row 1 (stretched): Step 1 Vehicle + Step 2 Location & Timing ---- */}
            <div className="req-row req-row-top">
              <section className="req-card accent-cobalt" data-step="1">
                <div className="req-card-head">
                  <span className="sec-ico-box" aria-hidden="true"><Car size={18} strokeWidth={2.2} /></span>
                  <h2>Vehicle</h2>
                  <span className="sec-step-pill">Step 1</span>
                </div>
                <div className="req-card-body">
                  <div className="grid6">
                    <div className="f c6">
                      <label htmlFor="vin">
                        VIN
                        {vinState.pill === "ok" ? (
                          <span className="vinpill ok" id="vinDecode">✓ VIN decoded</span>
                        ) : null}
                      </label>
                      <input
                        id="vin" name="vin" ref={vinEl}
                        className={cls("vin", vinState.cls || "mono")}
                        maxLength="20" placeholder="e.g., 1HGCM82633A004352"
                        autoComplete="off" spellCheck="false" required aria-required="true"
                        onInput={onVinInput} onPaste={onVinPaste}
                      />
                      {vinState.hint ? <small className={vinState.hintCls} id="vinHint">{vinState.hint}</small> : null}
                    </div>
                    <div className="f c2"><label htmlFor="year">Year</label><input id="year" name="year" className={cls("year")} inputMode="numeric" placeholder="2021" onInput={() => clearDecodedField("year")} /></div>
                    <div className="f c2"><label htmlFor="make">Make</label><input id="make" name="make" className={cls("make")} placeholder="Honda" onInput={() => clearDecodedField("make")} /></div>
                    <div className="f c2"><label htmlFor="model">Model</label><input id="model" name="model" className={cls("model")} placeholder="Accord" onInput={() => clearDecodedField("model")} /></div>
                    <div className="f c3">
                      <label htmlFor="vehicle_class">Vehicle class</label>
                      <CSelect value={vclass} onChange={setVclass} label="Vehicle class" options={VEHICLE_CLASSES.map(([value, label]) => ({value, label}))} />
                    </div>
                  </div>
                </div>
              </section>

              <section className="req-card accent-teal" data-step="2">
                <div className="req-card-head">
                  <span className="sec-ico-box" aria-hidden="true"><MapPin size={18} strokeWidth={2.2} /></span>
                  <h2>Location &amp; Timing</h2>
                  <span className="sec-step-pill">Step 2</span>
                </div>
                <div className="req-card-body">
                  <div className="grid6">
                    <div className="f c6 addr" ref={addrBox}>
                      <label htmlFor="address">Street address</label>
                      <input
                        id="address" name="address" className={cls("address")}
                        autoComplete="off" placeholder="e.g., 123 Main St." required
                        role="combobox" aria-autocomplete="list" aria-expanded={addr.open} aria-controls="addrSuggest"
                        onInput={onAddress} onKeyDown={onAddressKey}
                      />
                      {addr.open && addr.items.length ? (
                        <ul className="addrsug" id="addrSuggest" role="listbox">
                          {addr.items.map((s, i) => (
                            <li key={`${s.address}|${s.zip}|${i}`}>
                              <button type="button" role="option" aria-selected={i === addr.hi} className={i === addr.hi ? "on" : ""} onMouseDown={e => { e.preventDefault(); pickAddress(s); }}>
                                <b>{s.address}</b><span>{`${s.city}, ${s.state}${s.zip ? ` ${s.zip}` : ""}`}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    <div className="f c3"><label htmlFor="city">City</label><input id="city" name="city" className={cls("city")} placeholder="Austin" required /></div>
                    <div className="f c1"><label htmlFor="state">State</label><input id="state" name="state" className={cls("state")} maxLength="2" placeholder="TX" required /></div>
                    <div className="f c2"><label htmlFor="zip">ZIP</label><input id="zip" name="zip" className={cls("zip")} inputMode="numeric" maxLength="10" placeholder="78701" required /></div>
                    <div className="f c6">
                      <label htmlFor="notes">Availability &amp; access notes <span className="opt">optional</span></label>
                      <textarea id="notes" name="notes" rows={2} placeholder="e.g., Weekends, Mon/Thu/Fri work best. Car is in driveway; keys with seller." />
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* ---- Row 2 (aligned top): Step 3 Inspection Scope & Context + Step 4 On-Site Contact & Submit ---- */}
            <div className="req-row req-row-bottom">
              <section className="req-card accent-purple" data-step="3">
                <div className="req-card-head">
                  <span className="sec-ico-box" aria-hidden="true"><ClipboardCheck size={18} strokeWidth={2.2} /></span>
                  <h2>Inspection Scope &amp; Context</h2>
                  <span className="sec-step-pill">Step 3</span>
                </div>
                <div className="req-card-body">
                  <div className="svc-grid" role="radiogroup" aria-label="Inspection service">
                    <button
                      type="button"
                      role="radio"
                      aria-checked="true"
                      className="svc-card selected"
                      data-service="vinsight"
                    >
                      <div className="svc-card-top">
                        <span className="svc-card-name">VINsight™</span>
                        <span className="svc-check" aria-hidden="true"><Svg src={I.check} /></span>
                      </div>
                      <span className="svc-card-desc">In-person inspection performed at the vehicle's location.</span>
                    </button>

                    <div
                      role="radio"
                      aria-checked="false"
                      aria-disabled="true"
                      tabIndex={-1}
                      className="svc-card coming-soon"
                      data-service="vinscan"
                    >
                      <div className="svc-card-top">
                        <span className="svc-card-name">VINscan™</span>
                        <span className="svc-soon">Coming Soon</span>
                      </div>
                      <span className="svc-card-desc">AI-guided smartphone walkaround for rapid cosmetic capture (e.g., PAVE / Self Inspection-style).</span>
                    </div>
                  </div>

                  {wsConfig.featureFlags.allowScopeDeselect ? (
                    <div className="scope-wrap">
                      <button
                        type="button"
                        className="scope-toggle"
                        aria-expanded={scopeOpen ? "true" : "false"}
                        onClick={() => setScopeOpen(o => !o)}
                      >
                        <span>Exclude items from inspection (optional)</span>
                        <span className={`scope-meta${excludedScope.length ? " modified" : ""}`}>
                          {excludedScope.length
                            ? `${includedCount} of ${VINSIGHT_SCOPE_ITEMS.length} included`
                            : `All ${VINSIGHT_SCOPE_ITEMS.length} included`}
                        </span>
                        <Svg src={I.chev} />
                      </button>
                      {scopeOpen ? (
                        <div className="scope-panel">
                          <div className="scope-help-row">
                            <p className="scope-help">All 7 standard checks are included by default. Uncheck anything you don't need on this vehicle.</p>
                            {excludedScope.length ? (
                              <button type="button" className="scope-reset" onClick={() => setExcludedScope([])}>Reset to all</button>
                            ) : null}
                          </div>
                          <div className="scope-list">
                            {VINSIGHT_SCOPE_ITEMS.map(item => {
                              const checked = !excludedScope.includes(item.id);
                              return (
                                <label key={item.id} className={`scope-item${checked ? "" : " off"}`}>
                                  <input type="checkbox" checked={checked} onChange={() => toggleScopeItem(item.id)} />
                                  <span>{item.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="grid6">
                    <div className="f c6">
                      <label htmlFor="specific_requests">Specific requests or image capture <span className="opt">optional</span></label>
                      <textarea
                        id="specific_requests" name="specific_requests" rows={3}
                        placeholder="e.g., Rear-end collision—verify no frame damage, check rear bumper alignment, paintwork, or undercarriage rust."
                      />
                    </div>
                    <div className={wsConfig.featureFlags.showListingUrl ? "f c3" : "f c6"}>
                      <label htmlFor="customer_ref">Your reference <span className="opt">optional</span></label>
                      <input id="customer_ref" name="customer_ref" maxLength="40" placeholder="e.g., Deal #1042" autoComplete="off" />
                    </div>
                    {wsConfig.featureFlags.showListingUrl ? (
                      <div className="f c3">
                        <label htmlFor="listing_url">Listing URL <span className="opt">optional</span></label>
                        <input id="listing_url" name="listing_url" type="url" maxLength="500" placeholder="https://..." autoComplete="off" />
                      </div>
                    ) : null}
                    <div className="f c6">
                      <label htmlFor="refPhotos">Reference photos <span className="opt">optional</span></label>
                      <div
                        className={`photo-drop${photoDrag ? " drag" : ""}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => fileInput.current?.click()}
                        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.current?.click(); } }}
                        onDragOver={e => { e.preventDefault(); setPhotoDrag(true); }}
                        onDragLeave={() => setPhotoDrag(false)}
                        onDrop={e => { e.preventDefault(); setPhotoDrag(false); addImageFiles(e.dataTransfer.files); }}
                      >
                        <input
                          ref={fileInput}
                          id="refPhotos"
                          type="file"
                          accept="image/*"
                          multiple
                          className="hide"
                          onChange={e => { addImageFiles(e.target.files); e.target.value = ""; }}
                        />
                        <span className="photo-drop-ico" aria-hidden="true"><Svg src={I.upload} /></span>
                        <span className="photo-drop-title">Drag and drop photos here, or click to browse</span>
                        <span className="photo-drop-sub">JPG, PNG, or HEIC · or press Ctrl+V / ⌘V to paste</span>
                      </div>
                      {photos.length ? (
                        <div className="photo-thumbs">
                          {photos.map(p => (
                            <div key={p.id} className="photo-thumb">
                              <img src={p.dataUrl} alt={p.name} />
                              <button
                                type="button"
                                className="photo-rm"
                                aria-label={`Remove ${p.name}`}
                                onClick={() => setPhotos(prev => prev.filter(x => x.id !== p.id))}
                              >
                                <Svg src={I.x} />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>
              </section>

              <div className="req-step4-col">
                <section className="req-card accent-amber" data-step="4">
                  <div className="req-card-head">
                    <span className="sec-ico-box" aria-hidden="true"><User size={18} strokeWidth={2.2} /></span>
                    <h2>On-Site Contact</h2>
                    <span className="sec-step-pill">Step 4</span>
                  </div>
                  <div className="req-card-body">
                    <div className="grid6">
                      <div className="f c3">
                        <label htmlFor="name">Contact name</label>
                        <input id="name" name="name" className={cls("name")} autoComplete="name" placeholder="e.g., Alex Rivera" required />
                      </div>
                      <div className="f c3">
                        <label htmlFor="phone">Phone</label>
                        <input
                          id="phone" name="phone" className={cls("phone")} type="tel" autoComplete="tel"
                          placeholder="(555) 234-5678" required
                          value={phoneVal}
                          onChange={e => {
                            const fmt = formatPhone(e.target.value);
                            setPhoneVal(fmt);
                            refreshReady(fmt);
                          }}
                        />
                      </div>
                      <div className="f c6">
                        <label htmlFor="email">Email <span className="opt">optional</span></label>
                        <input id="email" name="email" className={cls("email")} type="email" autoComplete="email" placeholder="name@example.com" />
                      </div>
                    </div>
                  </div>
                </section>

                <div className="req-submit-bar">
                  {err ? <span className="err" id="jobErr">{err}</span> : null}
                  <button className="btn primary" type="submit" id="submitJob" disabled={sending || !ready}>
                    {sending ? <><span className="spin" aria-hidden="true"></span> Submitting…</> : "Submit request"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}

/* ---- Upload a list: many requests at once, from a CSV, an Excel file or pasted rows ---- */

export const COLUMNS = ["year", "make", "model", "vin", "vehicle_class", "inspection_type", "inspection_subtype", "address", "city", "state", "zip", "notes", "name", "email", "phone", "reference"];
const EXAMPLE_ROWS = [
  ["2019", "Honda", "Civic", "1HGCM82633A004352", "standard", "consumer", "pre-purchase", "1200 Congress Ave", "Austin", "TX", "78701", "", "", "", "", ""],
  ["2023", "Tesla", "Model 3", "", "ev", "condition", "lease-return", "4500 N Lamar Blvd", "Austin", "TX", "78756", "Keys at the front desk", "", "", "", "Unit 4471"],
  ["2017", "Ford", "F-150", "", "standard", "arbitration", "", "201 E Main St", "Round Rock", "TX", "78664", "", "", "", "", "PO 88120"],
];
const ZIP = /^\d{5}(-\d{4})?$/;
const ALIAS = {type: "inspection_type", inspection: "inspection_type", subtype: "inspection_subtype", "inspection subtype": "inspection_subtype",
  class: "vehicle_class", "vehicle class": "vehicle_class", designation: "vehicle_class", category: "vehicle_class", tier: "vehicle_class", street: "address", postal: "zip", zipcode: "zip", note: "notes", contact: "name", tel: "phone", telephone: "phone", "vin number": "vin",
  "your reference": "reference", "customer reference": "reference", ref: "reference", unit: "reference", "unit number": "reference", "unit #": "reference",
  stock: "reference", "stock number": "reference", "stock #": "reference", po: "reference", "po number": "reference", "po #": "reference"};
const typeHelp = orderedBy => typesFor(orderedBy).map(([k, , subs]) => subs.length ? `${k} (${subs.map(([s]) => s).join(", ")})` : k).join(", ");
const CLASS_HELP = VEHICLE_CLASSES.map(([k]) => k).join(", ");
const MAX = 200;

export function parseCsv(text){
  const sep = text.includes("\t") && !text.split("\n")[0].includes(",") ? "\t" : ",";
  const out = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; continue; }
    if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); if (row.some(v => v.trim())) out.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell); if (row.some(v => v.trim())) out.push(row);
  return out;
}
const normHead = h => {
  const k = h.trim().toLowerCase().replace(/[\s-]+/g, "_");
  const c = COLUMNS.includes(k) ? k : (ALIAS[k.replace(/_/g, " ")] || ALIAS[k] || null);
  return c === "reference" ? "customer_ref" : c;
};
function toRows(table){
  if (!table.length) return {rows: [], unknown: []};
  const heads = table[0].map(normHead), unknown = table[0].filter((h, i) => !heads[i] && h.trim());
  return {rows: table.slice(1).map(r => Object.fromEntries(heads.map((h, i) => [h, (r[i] || "").trim()]).filter(([h]) => h))), unknown};
}
function check(r, d, orderedBy){
  const p = [], name = r.name || d.name, email = r.email || d.email, phone = r.phone || d.phone;
  if (!name) p.push("name"); if (!email || !email.includes("@")) p.push("email"); if (!phone || phone.replace(/\D/g, "").length < 7) p.push("phone");
  if (!r.address) p.push("address"); if (!r.city) p.push("city"); if (!r.state) p.push("state"); if (!r.zip || !ZIP.test(r.zip)) p.push("zip");
  const ct = classifyInspection(r.inspection_type, r.inspection_subtype, orderedBy); if (ct) Object.assign(r, ct);
  const cd = classifyClass(r.vehicle_class); if (cd) r.vehicle_class = cd;
  return p;
}
const SHOW = ["year", "make", "model", "vin", "vehicle_class", "inspection_type", "inspection_subtype", "address", "city", "state", "zip", "name", "email", "customer_ref"];

export function BulkJobs({ ctx }){
  const { portal } = usePlatform();
  const { progressToast } = useNotices();
  const me = portal.me(), open = openByVin(portal.listJobs().requests);
  const orderedBy = me.account?.type || "consumer";
  const [rows, setRows] = useState([]), [unknown, setUnknown] = useState([]), [serverErrors, setServerErrors] = useState([]);
  const [contact, setContact] = useState({name: me.user?.name || "", email: me.user?.email || "", phone: ""});
  const [note, setNote] = useState(null), [bulkErr, setBulkErr] = useState(""), [sending, setSending] = useState(false), [drag, setDrag] = useState(false);
  const text = useRef(null);
  const problems = {}, skips = {};
  rows.forEach((r, i) => {
    const p = check(r, contact, orderedBy); if (p.length) problems[i] = "Missing or invalid: " + p.join(", ");
    if ((r.vin || "").trim()) { const v = vinCheck(r.vin); if (!v.ok) skips[i] = "Invalid VIN: " + v.reason; else { r.vin = v.vin; const d = open[v.vin]; if (d) skips[i] = `Already requested as ${d.ref} (${STAGE.of(d.stage).label}); cancel that inspection first if this is a new inspection`; } }
    if (!skips[i] && !classifyInspection(r.inspection_type, r.inspection_subtype, orderedBy)) skips[i] = `Unknown inspection type "${[r.inspection_type, r.inspection_subtype].filter(Boolean).join(" / ")}"; use ${typeHelp(orderedBy)}`;
    if (!skips[i] && r.inspection_type === "consumer" && !consumerTypeAllowed(orderedBy)) skips[i] = CONSUMER_TYPE_RULE;
    if (!skips[i] && !classifyClass(r.vehicle_class)) skips[i] = `Unknown vehicle class "${r.vehicle_class}"; use ${CLASS_HELP}`;
  });
  serverErrors.forEach(e => { problems[e.row - 1] = e.error; });
  const bad = Object.keys(problems).length, skip = Object.keys(skips).length, n = rows.length, sendable = n - skip;
  const summary = !n ? "Nothing loaded yet." : `${n} row${n === 1 ? "" : "s"}${bad ? `, ${bad} need${bad === 1 ? "s" : ""} attention` : ""}${skip ? `, ${skip} will be skipped (invalid VIN, unknown type, or already requested)` : ""}${!bad && !skip ? ", all good" : ""}${n > MAX ? ` (at most ${MAX} per upload)` : ""}${unknown.length ? ` · ignored columns: ${unknown.join(", ")}` : ""}`;
  const label = n ? (skip ? `Send ${sendable} request${sendable === 1 ? "" : "s"}, skip ${skip}` : `Send ${n} request${n === 1 ? "" : "s"}`) : "Send requests";

  const load = (table, source = "") => {
    const {rows: rs, unknown: un} = toRows(table);
    setRows(rs); setUnknown(un); setServerErrors([]); setNote(null);
    if (!rs.length) setNote(`No rows found${source ? ` in ${source}` : ""}. The first line must be the column names, followed by one car per line.`);
    else {
      const p = rs.some(r => check({...r}, contact).some(k => ["name", "email", "phone"].includes(k)));
      if (p && !contact.phone) setBulkErr("Some rows have no on-site contact. Fill in the contact below or add name, email and phone columns.");
    }
  };
  const loadFile = async f => {
    setBulkErr(""); setNote(`Reading ${f.name}…`);
    try {
      if (/\.xlsx?$/i.test(f.name)) load(await readTable(await f.arrayBuffer()), f.name);
      else load(parseCsv(await f.text()), f.name);
    } catch (e) { setBulkErr(/\.xlsx?$/i.test(f.name) ? e.message : `Could not read ${f.name}: ${e.message}`); setNote("Nothing loaded yet."); }
  };
  const send = async () => {
    const keep = rows.filter((_, i) => !skips[i]), left = rows.filter((_, i) => skips[i]), k = keep.length;
    setBulkErr(""); setSending(true);
    const toast = progressToast(`Sending ${k} request${k === 1 ? "" : "s"}`, "Creating an inspection for each car");
    try {
      await latency();
      const r = portal.createBulk({rows: keep.map(x => ({...x})), name: contact.name.trim(), email: contact.email.trim(), phone: contact.phone.trim()});
      const skipped = (r.skipped || []).length + left.length;
      toast.done(skipped ? "amber" : "teal", `${r.count} request${r.count === 1 ? "" : "s"} sent${skipped ? `, ${skipped} skipped` : ""}`,
        skipped ? `${skipped} row${skipped === 1 ? " was" : "s were"} not sent (invalid VIN, unknown type, or already requested). Fix ${skipped === 1 ? "it" : "them"} below and send again.` : "We are finding mobile inspectors for each car. Follow them on the Inspections page.", 8000);
      ctx.refreshCounts();
      setRows(left); setServerErrors([]); setSending(false);
      if (!left.length) ctx.navigate("/jobs");
    } catch (e) {
      toast.done("red", "Could not send", e.message, 8000);
      setBulkErr(e.message);
      if (Array.isArray(e.body?.errors)) setServerErrors(e.body.errors);
      setSending(false);
    }
  };
  const xlsxTemplate = e => { e.preventDefault(); download(writeTable([COLUMNS, ...EXAMPLE_ROWS], "Requests", [7, 10, 10, 20, 12, 16, 16, 22, 14, 6, 8, 26, 16, 24, 14, 14]), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "inspection-requests.xlsx"); };
  const csvTemplate = () => download(COLUMNS.join(",") + "\n2019,Honda,Civic,,standard,consumer,pre-purchase,1200 Congress Ave,Austin,TX,78701,,,,,Unit 4471\n", "text/csv", "inspection-requests.csv");
  const setC = k => e => setContact(c => ({...c, [k]: e.target.value}));
  return (
    <section className="pad"><div className="narrow wide">
      <div className="greet"><div className="gt"><h1>Bulk inspection request upload</h1></div>
        <div className="actions"><a className="btn" href="/api/jobs/template.xlsx" download onClick={xlsxTemplate}>Excel template</a><button className="btn" id="tmplBtn" onClick={csvTemplate}>CSV template</button><a className="btn" href="/jobs" onClick={e => stay(e, ctx, "/jobs")}>Cancel</a></div></div>
      <div className="bulkgrid">
        <label className={`drop${drag ? " drag" : ""}`} id="drop" htmlFor="csvFile" onDragOver={e => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={e => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) loadFile(f); }}>
          <input type="file" id="csvFile" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hide" onChange={e => { const f = e.target.files[0]; if (f) loadFile(f); e.target.value = ""; }} />
          <b>Drop an Excel or CSV file here, or click to choose</b><span>{`Columns: ${COLUMNS.join(", ")}. Street address, city, state and ZIP are required, and so is an on-site contact (name, email, phone: per row, or once for the whole list below). Everything else is optional. Inspection type, with its subtype: ${typeHelp(orderedBy)}; a subtype on its own also works, and blank means consumer pre-purchase. Vehicle class: standard (default), ev, exotic.`}</span></label>
        <div><label htmlFor="csvText">Or paste rows</label><textarea id="csvText" ref={text} placeholder={"year,make,model,address,city,state,zip\n2019,Honda,Civic,1200 Congress Ave,Austin,TX,78701\n2021,Toyota,Camry,2100 Ross Ave,Dallas,TX,75201"}></textarea>
          <div className="formfoot" style={{ marginTop: 8 }}><button className="btn sm" id="parseBtn" onClick={() => load(parseCsv(text.current.value), "the pasted text")}>Preview</button></div></div>
      </div>
      <div className="sechead"><h2>On-site contact for these requests</h2><span className="secnote">Every request needs a name, email and phone the inspector can call. These fill any row that leaves them empty.</span></div>
      <div className="grid6 contactrow">
        <div className="f c2"><label htmlFor="bName">Name</label><input id="bName" value={contact.name} onChange={setC("name")} /></div>
        <div className="f c2"><label htmlFor="bEmail">Email</label><input id="bEmail" type="email" value={contact.email} onChange={setC("email")} /></div>
        <div className="f c2"><label htmlFor="bPhone">Phone</label><input id="bPhone" type="tel" placeholder="(512) 555-0100" value={contact.phone} onChange={setC("phone")} /></div>
      </div>
      <div className="sechead"><h2>Preview</h2><span className="secnote" id="previewNote">{note ?? summary}</span></div>
      <div className="tablewrap" id="preview">{n ? (
        <table className="rtable bulk"><thead><tr><th>#</th>{SHOW.map(c => <th key={c}>{c === "customer_ref" ? "reference" : c.replace("_", " ")}</th>)}<th>Check</th></tr></thead><tbody>
          {rows.slice(0, 200).map((r, i) => (
            <tr key={i} className={problems[i] ? "bad" : skips[i] ? "skip" : ""}><td className="sub">{i + 1}</td>{SHOW.map(c => <td key={c}>{r[c] || ""}</td>)}
              <td>{problems[i] ? <span className="pill red">{problems[i]}</span> : skips[i] ? <span className="pill amber" title={skips[i]}>{`${skips[i].startsWith("Invalid VIN") ? "Invalid VIN" : skips[i].startsWith("Already") ? "Already open" : skips[i].startsWith("Unknown inspection") ? "Unknown type" : "Unknown class"} · skipped`}</span> : <span className="pill green">OK</span>}</td></tr>))}
        </tbody></table>) : null}</div>
      <div className="formfoot"><button className="btn primary" id="sendBulk" disabled={sending || !n || bad > 0 || n > MAX || sendable === 0} onClick={send}>{sending ? <><span className="spin" aria-hidden="true"></span> Sending</> : label}</button><span className="err" id="bulkErr">{bulkErr}</span></div>
    </div></section>
  );
}

/* ---- standalone job deep-link route (/jobs/INS-XXXX) ---- */

export function Job({ id, ctx }){
  const { portal, rows: _ } = usePlatform();
  const { notify, ask } = useNotices();
  const loaded = useLoaded();
  const me = portal.me();
  const showPricing = canViewPricing(me.role);
  const [canceling, setCanceling] = useState(false);
  const told = useRef(false);
  let j = null, error = null;
  if (loaded) { try { j = portal.getJob(id); j.stage = STAGE.key(j.stage); } catch (e) { error = e; } }
  useEffect(() => { if (error && !told.current) { told.current = true; notify("Could not open this request", error.message, "red", 6000); } });

  const cancel = async () => {
    const why = await ask({
      title: "Cancel this inspection request?",
      text: `${vehicleOf(j.form)} · ${j.ref} will not be dispatched. This cannot be undone.`,
      input: {label: "Reason (optional)", placeholder: "For example: car sold"},
      ok: "Cancel request", cancel: "Keep it", danger: true,
    });
    if (why === null) return;
    setCanceling(true);
    try { await latency(); portal.cancelJob(j.id, why.trim()); notify("Request canceled", `${vehicleOf(j.form)} · ${j.ref} will not be dispatched.`, "blue", 5000); ctx.refreshCounts(); }
    catch (e) { notify("Could not cancel", e.message, "red", 8000); }
    setCanceling(false);
  };

  const head = (title, actions) => (
    <div className="greet"><div className="gt"><a className="backlink" href="/jobs" id="jobBack" onClick={e => stay(e, ctx, "/jobs")}><Svg src={I.back} />All inspections</a><h1 id="jobTitle">{title}</h1></div>
      <div className="actions"><span id="jobActions">{actions}</span></div></div>
  );

  if (!j) return (
    <section className="pad jobpage">{head(<Sk w={220} h={26} />, null)}
      <div className="cards" id="jobSteps">{PIPELINE_ORDER.map(s => <div key={s} className="card"><Sk w={60} h={10} /><Sk w={120} h={16} /><Sk w={150} h={11} /></div>)}</div>
      <div className="facts" id="jobFacts">{Array.from({length: 5}, (_, i) => <div key={i}><Sk w={56} h={9} /><Sk w={96} h={14} /></div>)}</div>
      <div className="cols2" id="jobCols"></div></section>
  );

  const f = j.form, canceled = j.stage === "canceled", idx = canceled ? -1 : Math.max(0, PIPELINE_ORDER.indexOf(j.stage));
  const reached = Object.fromEntries((j.history || []).map(h => [STAGE.key(h.stage), h.at]));
  const updated = fmtWhen(j.updated_at), requested = fmtWhen(j.created_at);
  const facts = [
    ["Reference", j.ref, "mono"],
    ["Your reference", j.customer_ref, "mono"],
    ["Service", "VINsight™ In-Person"],
    ["Vehicle class", STAGE.vclass(f.vehicle_class)],
    ["Location", [f.address, f.city, f.state, f.zip].filter(Boolean).join(", ")],
    ["VIN", f.vin, "mono"],
    ["Contact", [f.name, f.phone].filter(Boolean).join(" · ")],
    ...(showPricing && j.cost_cents !== undefined ? [["Pass-through cost", canceled ? "—" : dollars(j.cost_cents)]] : []),
    ["Requested", requested],
    ["Updated", updated !== requested ? updated : ""],
  ].filter(([, v]) => v);
  const rep = canceled ? null : j.report, ink = {color: "var(--ink)"};

  const copyRep = async () => {
    if (!rep) return;
    const url = reportShareUrl(rep);
    await copyText(url);
    notify("Shareable report link copied", url, "teal", 3500);
  };

  return (
    <section className="pad jobpage">
      {head(vehicleOf(f),
        CANCELABLE.includes(j.stage) ? <button className="btn sm danger" id="cancelJob" disabled={canceling} onClick={cancel}>{canceling ? "Canceling" : "Cancel request"}</button> : null)}
      <div className="cards" id="jobSteps">{canceled
        ? <div className="card on"><div className="t">{fmtWhen(reached.canceled || j.updated_at)}</div><div className="d st">Canceled</div>{j.canceled?.reason ? <div className="d">{j.canceled.reason}</div> : null}</div>
        : PIPELINE_ORDER.map((s, i) => {
            const at = reached[s];
            const isComplete = idx === PIPELINE_ORDER.length - 1;
            return (
              <div key={s} className={`card ${i === idx ? "on" : ""}${i > idx ? " later" : ""}`} data-stage={s}>
                <div className="t">{i <= idx || isComplete ? `${i < idx || isComplete ? "Done" : "Now"}${at ? ` · ${fmtWhen(at)}` : ""}` : "\u00a0"}</div>
                <div className="d st">{STAGE.of(s).label}</div>
              </div>
            );
          })}
      </div>
      {j.stage === "prism_processing" ? (
        <div className="od-prism-note" style={{ marginTop: 16 }} role="status">
          <span className="prism-ico" aria-hidden="true"><Svg src={I.infoSm} /></span>
          <span>{PRISM_DRAWER_NOTE}</span>
        </div>
      ) : null}
      <div className="facts" id="jobFacts">{facts.map(([k, v, c]) => <div key={k}><small>{k}</small><span className={c || ""}>{v}</span></div>)}</div>
      <div className="cols2" id="jobCols">
        {canceled ? null : (
          <div className="kv" id="jobReport"><h3>Report</h3><div className="none" style={rep ? ink : undefined}>{rep
            ? <><b>Ready</b>{` · ${fmtWhen(rep.at)}`}
                <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <a className="btn primary" href={`/reports/${rep.id}`} onClick={e => stay(e, ctx, `/reports/${rep.id}`)}>View Report</a>
                  <button type="button" className="btn" onClick={copyRep}><Svg src={I.link} />Copy link</button>
                </div></>
            : "No report yet"}</div></div>
        )}
        {f.notes || f.specific_requests ? (
          <div className="kv">
            <h3>Notes &amp; Requests</h3>
            <div className="none" style={ink}>
              {f.specific_requests ? <p style={{ marginBottom: f.notes ? 8 : 0 }}><b>Specific requests: </b>{f.specific_requests}</p> : null}
              {f.notes ? <p>{f.notes}</p> : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
