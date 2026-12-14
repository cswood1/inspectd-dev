import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Wrench, MapPin, User, Users, ShieldCheck, StickyNote, Plus, Check, X, Upload, FileText, Trash2, Smartphone, DollarSign, ChevronDown, ChevronUp,
} from "lucide-react";
import { usePlatform } from "./PlatformStore.jsx";
import { allProviders, shopKey, computeDispatchScore, inspectorJobHistory } from "./derive.js";
import { PROVIDER_METROS, providerMetro, providerBaseLocation } from "./seed.js";
import { dollars, STATUS_LABELS } from "./jobModel.js";
import { fmt, Icon, SkelRows, CSelect, PageDock, paged, STATUS, useJobVehicle, useToast, useAsk, PaneCtx } from "./ui.jsx";

/*
 * Operations Console — Inspectors Hub & Approval Queue (V1 Consolidated Polish):
 * - All Table | By Region toggle (supporting Rural / Independent non-metro coverage) + "+ Add Inspector" modal
 * - Base Location (Address optional, City, State, ZIP) + Coverage radius (mi) + optional Region tag
 * - Dedicated Assignment SMS Phone ("Same as primary cell" toggle) + Secondary Contact
 * - Experience & Qualifications with real PDF/image uploads for W-9, COI, ASE, and Other Documents
 * - Pending Approval / 0-job inspectors show clean neutral "New / —" (never a synthetic score)
 * - 5 single-line baseline-aligned KPI tiles + Running timestamped Internal Notes & Audit Log + Inspection & Payout History
 */

const STATUS_META = {
  pending_approval: { label: "Pending Approval", pill: "st-progress", solid: "#D97706" },
  active:           { label: "Active",           pill: "st-complete", solid: "#059669" },
  paused:           { label: "Paused",           pill: "st-canceled", solid: "#4B5563" },
  declined:         { label: "Declined",         pill: "st-canceled", solid: "#6B7280" },
};

const STATUS_OPTIONS = [
  { value: "pending_approval", label: "Pending Approval" },
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "declined", label: "Declined" },
];

const DOC_SLOTS = [
  { type: "w9",    label: "W-9 Tax Form",              badge: "W-9" },
  { type: "coi",   label: "Certificate of Insurance (COI)", badge: "COI" },
  { type: "ase",   label: "ASE / Certifications",      badge: "ASE" },
  { type: "other", label: "Other Document",            badge: "Doc" },
];

const COLS = [
  ["name", "Inspector / Company"],
  ["location", "Base Location & Coverage"],
  ["score", "Dispatch Score"],
  ["contact", "Contact"],
  ["status", "Status"],
];

const regionOf = p => providerMetro(p);
const baseLocOf = p => providerBaseLocation(p);
const firstPhone = t => (String(t || "").match(/\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [""])[0];
const cleanHost = u => String(u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
const splitName = n => {
  const m = String(n || "").split(/\s+[—–-]\s+|\s+\(/);
  return [m[0] || "Unnamed", m.length > 1 ? String(n).slice(m[0].length).replace(/^\s*[—–-]\s*|^\s*\(|\)\s*$/g, "") : ""];
};
function formatPhone(raw = ""){
  let d = String(raw || "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("1")) d = d.slice(1);
  d = d.slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}
function formatBytes(bytes){
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function baseLocLine(p){
  const b = baseLocOf(p);
  const citySt = [b.city, b.state].filter(Boolean).join(", ");
  const full = [citySt, b.zip].filter(Boolean).join(" ");
  return full || regionOf(p);
}
const shortDate = iso => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

/* ---- Reusable Compliance Document Uploader Grid ---- */

function DocUploadGrid({ documents = [], onUpload, onRemove, idPrefix = "doc" }){
  const refs = useRef({});
  const handlePick = (type, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onUpload({ type, filename: file.name, sizeLabel: formatBytes(file.size) || "PDF" });
  };
  return (
    <div className="insp-doc-grid">
      {DOC_SLOTS.map(slot => {
        const attached = documents.filter(d => d.type === slot.type);
        const inputId = `${idPrefix}-${slot.type}`;
        return (
          <div key={slot.type} className={`insp-doc-slot${attached.length ? " has-doc" : ""}`}>
            <div className="insp-doc-top">
              <span className="insp-doc-lbl">
                <b>{slot.label}</b>
                {slot.type !== "other" ? (
                  <span className={`vet-chip ${attached.length ? "ok" : "warn"}`}>
                    {attached.length ? `${slot.badge} verified` : `${slot.badge} missing`}
                  </span>
                ) : null}
              </span>
              <input
                ref={el => { refs.current[slot.type] = el; }}
                id={inputId}
                type="file"
                accept=".pdf,image/*"
                className="hide"
                onChange={e => handlePick(slot.type, e)}
              />
              <button
                type="button"
                className="btn sm insp-doc-btn"
                data-doc-upload={slot.type}
                onClick={() => refs.current[slot.type]?.click()}
              >
                <Upload size={12} strokeWidth={2.2} />
                <span>{attached.length && slot.type !== "other" ? "Replace" : "Upload"}</span>
              </button>
            </div>
            {attached.length ? (
              <div className="insp-doc-files">
                {attached.map(doc => (
                  <div key={doc.id} className="insp-doc-file" data-doc-file={doc.type}>
                    <FileText size={13} strokeWidth={2} />
                    <span className="insp-doc-name" title={doc.filename}>{doc.filename}</span>
                    <small>{[doc.sizeLabel, doc.uploadedAt ? shortDate(doc.uploadedAt) : ""].filter(Boolean).join(" · ")}</small>
                    <button
                      type="button"
                      className="insp-doc-rm"
                      aria-label={`Remove ${doc.filename}`}
                      onClick={() => onRemove(doc.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <span className="insp-doc-empty">PDF or image · click Upload to attach</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---- "+ Add Inspector" Modal ---- */

function AddInspectorModal({ open, onClose, onAdded }){
  const { providers } = usePlatform();
  const { pane } = useContext(PaneCtx);
  const toast = useToast();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const empty = {
    name: "",
    status: "active",
    region: "Denver",
    address: "",
    city: "",
    state: "",
    zip: "",
    coverageRadius: "45 mi",
    phone: "",
    website: "",
    contactName: "",
    contactEmail: "",
    contactCell: "",
    assignmentSmsSameAsCell: true,
    assignmentSmsPhone: "",
    secName: "",
    secRole: "",
    secEmail: "",
    secPhone: "",
    experience: "",
    documents: [],
  };
  const [f, setF] = useState(empty);
  const [showSec, setShowSec] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!open) return;
    setF(empty);
    setShowSec(false);
    setErr("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = e => {
      if (e.key === "Escape" && !e.closedASelect) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (!open) return null;

  const set = (k, v) => setF(prev => ({...prev, [k]: v}));

  const addDraftDoc = ({ type, filename, sizeLabel }) => {
    const doc = { id: "newdoc_" + Math.random().toString(16).slice(2, 10), type, filename, sizeLabel, uploadedAt: new Date().toISOString() };
    setF(prev => ({
      ...prev,
      documents: type === "other" ? [doc, ...prev.documents] : [doc, ...prev.documents.filter(d => d.type !== type)],
    }));
  };
  const removeDraftDoc = docId => setF(prev => ({...prev, documents: prev.documents.filter(d => d.id !== docId)}));

  const submit = e => {
    e.preventDefault();
    setErr("");
    try {
      const rec = providers.add({
        name: f.name,
        metro: f.region,
        baseLocation: { address: f.address, city: f.city, state: f.state, zip: f.zip },
        coverageRadius: f.coverageRadius,
        status: f.status,
        phone: f.phone,
        website: f.website,
        assignmentSmsSameAsCell: f.assignmentSmsSameAsCell,
        assignmentSmsPhone: f.assignmentSmsSameAsCell ? f.contactCell : f.assignmentSmsPhone,
        contact: { name: f.contactName, email: f.contactEmail, cell: f.contactCell },
        secondaryContact: { name: f.secName, role: f.secRole, email: f.secEmail, phone: f.secPhone },
        documents: f.documents,
        vetting: {
          experience: f.experience,
          aseCertified: f.documents.some(d => d.type === "ase"),
          insurance: f.documents.some(d => d.type === "coi"),
          w9: f.documents.some(d => d.type === "w9"),
        },
      });
      toast(`${rec.name} added to Inspectors`);
      onAdded(rec);
    } catch (er) {
      setErr(er.message || "Could not add inspector");
    }
  };

  const modal = (
    <div className="veil ops-modal-veil" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg ops-manual-dlg ops-add-insp-dlg" role="dialog" aria-modal="true" aria-labelledby="addInspTitle">
        <div className="om-head">
          <div>
            <h3 id="addInspTitle">Add Inspector</h3>
            <p>Onboard an independent mobile inspector or shop with base ZIP coverage, SMS dispatch number, and compliance docs.</p>
          </div>
          <button type="button" className="btn icon" aria-label="Close modal" onClick={onClose}><X size={16} /></button>
        </div>

        <form className="om-form" noValidate onSubmit={submit}>
          <div className="om-grid om-2">
            <label>
              <span>Inspector / Company name *</span>
              <input id="aiName" type="text" placeholder="e.g., Western Slope Mobile PPI" value={f.name} onChange={e => set("name", e.target.value)} required />
            </label>
            <div className="om-field">
              <span>Initial status</span>
              <CSelect
                id="aiStatus"
                label="Initial status"
                value={f.status}
                options={[{ value: "active", label: "Active (dispatch ready)" }, { value: "pending_approval", label: "Pending Approval" }]}
                onChange={v => set("status", v)}
              />
            </div>
          </div>

          <div className="om-sec-lbl">Base Location &amp; Coverage</div>
          <label>
            <span>Street address (optional)</span>
            <input id="aiAddress" type="text" placeholder="Shop or base office street (leave blank if mobile)" value={f.address} onChange={e => set("address", e.target.value)} />
          </label>
          <div className="om-grid om-3">
            <label>
              <span>City *</span>
              <input id="aiCity" type="text" placeholder="e.g., Grand Junction" value={f.city} onChange={e => set("city", e.target.value)} />
            </label>
            <label>
              <span>State</span>
              <input id="aiState" type="text" maxLength={2} placeholder="CO" value={f.state} onChange={e => set("state", e.target.value.toUpperCase())} />
            </label>
            <label>
              <span>Base ZIP *</span>
              <input id="aiZip" type="text" placeholder="81501" value={f.zip} onChange={e => set("zip", e.target.value)} />
            </label>
          </div>
          <div className="om-grid om-2">
            <label>
              <span>Coverage radius (mi)</span>
              <input id="aiRadius" type="text" placeholder="60 mi" value={f.coverageRadius} onChange={e => set("coverageRadius", e.target.value)} />
            </label>
            <div className="om-field">
              <span>Region / Metro tag (optional)</span>
              <CSelect
                id="aiMetro"
                label="Region / Metro"
                value={f.region}
                options={PROVIDER_METROS.map(m => ({ value: m, label: m }))}
                onChange={v => set("region", v)}
              />
            </div>
          </div>

          <div className="om-sec-lbl">Primary Contact &amp; Assignment SMS</div>
          <div className="om-grid om-3">
            <label>
              <span>Contact name</span>
              <input id="aiContactName" type="text" placeholder="e.g., Sam Carter" value={f.contactName} onChange={e => set("contactName", e.target.value)} />
            </label>
            <label>
              <span>Contact email</span>
              <input id="aiContactEmail" type="email" placeholder="inspector@example.com" value={f.contactEmail} onChange={e => set("contactEmail", e.target.value)} />
            </label>
            <label>
              <span>Primary cell</span>
              <input id="aiContactCell" type="tel" placeholder="(555) 234-5678" value={f.contactCell} onChange={e => set("contactCell", formatPhone(e.target.value))} />
            </label>
          </div>
          <div className="insp-sms-row">
            <label className="ob-check-row">
              <input id="aiSmsSame" type="checkbox" checked={f.assignmentSmsSameAsCell} onChange={e => set("assignmentSmsSameAsCell", e.target.checked)} />
              <span>Assignment SMS Phone is same as primary cell</span>
            </label>
            {!f.assignmentSmsSameAsCell ? (
              <label>
                <span>Assignment SMS Phone (where Inspectd texts job offers)</span>
                <input id="aiSmsPhone" type="tel" placeholder="(555) 234-9999" value={f.assignmentSmsPhone} onChange={e => set("assignmentSmsPhone", formatPhone(e.target.value))} />
              </label>
            ) : null}
          </div>

          <button type="button" className="linkbtn insp-sec-toggle" id="aiSecToggle" onClick={() => setShowSec(s => !s)}>
            <span>{showSec ? "Hide Secondary Contact" : "+ Add Secondary Contact (optional)"}</span>
            {showSec ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          {showSec ? (
            <div className="om-grid om-2">
              <label><span>Secondary name</span><input id="aiSecName" type="text" placeholder="e.g., Office manager" value={f.secName} onChange={e => set("secName", e.target.value)} /></label>
              <label><span>Role / Title</span><input id="aiSecRole" type="text" placeholder="Dispatcher / Billing" value={f.secRole} onChange={e => set("secRole", e.target.value)} /></label>
              <label><span>Email</span><input id="aiSecEmail" type="email" placeholder="dispatch@example.com" value={f.secEmail} onChange={e => set("secEmail", e.target.value)} /></label>
              <label><span>Phone</span><input id="aiSecPhone" type="tel" placeholder="(555) 234-5678" value={f.secPhone} onChange={e => set("secPhone", formatPhone(e.target.value))} /></label>
            </div>
          ) : null}

          <div className="om-sec-lbl">Experience &amp; Qualifications</div>
          <label>
            <span>Experience summary</span>
            <input id="aiExperience" type="text" placeholder="e.g., ASE Master Tech · 10 yrs domestic & European PPIs" value={f.experience} onChange={e => set("experience", e.target.value)} />
          </label>
          <DocUploadGrid documents={f.documents} onUpload={addDraftDoc} onRemove={removeDraftDoc} idPrefix="aiDoc" />

          {err ? <div className="om-err" role="alert">{err}</div> : null}

          <div className="om-foot">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary" id="aiSubmitBtn">Add Inspector</button>
          </div>
        </form>
      </div>
    </div>
  );

  return pane?.current ? createPortal(modal, pane.current) : modal;
}

/* ---- Inspector Detail Slide-Over Drawer ---- */

function InspectorDrawer({ provider, rows, onClose, onApprove, onDecline, onOpenOrder }){
  const { providers } = usePlatform();
  const { pane } = useContext(PaneCtx);
  const toast = useToast();
  const jobVehicle = useJobVehicle();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [draft, setDraft] = useState({
    status: "active",
    region: "Denver",
    address: "",
    city: "",
    state: "",
    zip: "",
    coverageRadius: "40 mi",
    phone: "",
    website: "",
    contactName: "",
    contactEmail: "",
    contactCell: "",
    assignmentSmsSameAsCell: true,
    assignmentSmsPhone: "",
    secName: "",
    secRole: "",
    secEmail: "",
    secPhone: "",
    experience: "",
  });
  const [newNoteText, setNewNoteText] = useState("");
  const [newNoteSent, setNewNoteSent] = useState("neutral");

  useEffect(() => {
    if (!provider) return;
    const c = provider.contact || {};
    const sec = provider.secondaryContact || {};
    const v = provider.vetting || {};
    const b = baseLocOf(provider);
    setDraft({
      status: provider.status || "active",
      region: regionOf(provider),
      address: b.address || "",
      city: b.city || "",
      state: b.state || "",
      zip: b.zip || "",
      coverageRadius: provider.coverageRadius || "35 mi",
      phone: provider.phone || "",
      website: provider.website || "",
      contactName: c.name || "",
      contactEmail: c.email || provider.email || "",
      contactCell: c.cell || "",
      assignmentSmsSameAsCell: provider.assignmentSmsSameAsCell !== false,
      assignmentSmsPhone: provider.assignmentSmsPhone || c.cell || provider.phone || "",
      secName: sec.name || "",
      secRole: sec.role || "",
      secEmail: sec.email || "",
      secPhone: sec.phone || "",
      experience: v.experience || provider.services || "",
    });
    setNewNoteText("");
    setNewNoteSent("neutral");
  }, [provider?.key, provider?.status]);

  useEffect(() => {
    if (!provider) return;
    const onKey = e => {
      if (e.key === "Escape" && !e.closedASelect) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [provider?.key]);

  if (!provider) return null;

  const set = (k, v) => setDraft(prev => ({...prev, [k]: v}));
  const st = STATUS_META[draft.status] || STATUS_META.active;
  const isPending = (provider.status || "active") === "pending_approval";
  const ds = computeDispatchScore(provider);
  const docs = Array.isArray(provider.documents) ? provider.documents : [];
  const history = inspectorJobHistory(rows, provider);

  // Merge timestamped master notes & audit log events newest-first
  const combinedLog = [
    ...(provider.notesLog || []).map(n => ({
      id: n.id,
      at: n.timestamp,
      author: n.author,
      text: n.text,
      sentiment: n.sentiment || "neutral",
      jobRef: n.jobRef || "",
      kind: "note",
    })),
    ...(provider.log || []).map((ev, idx) => ({
      id: `audit-${idx}-${ev.at}`,
      at: ev.at,
      author: ev.by || "System",
      text: ev.detail ? `${ev.what} — ${ev.detail}` : ev.what,
      sentiment: null,
      jobRef: "",
      kind: "audit",
    })),
  ].sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));

  const handleSave = e => {
    e.preventDefault();
    try {
      providers.update(provider, {
        status: draft.status,
        metro: draft.region,
        baseLocation: { address: draft.address, city: draft.city, state: draft.state, zip: draft.zip },
        coverageRadius: draft.coverageRadius,
        phone: draft.phone,
        website: draft.website,
        assignmentSmsSameAsCell: draft.assignmentSmsSameAsCell,
        assignmentSmsPhone: draft.assignmentSmsSameAsCell ? (draft.contactCell || draft.phone) : draft.assignmentSmsPhone,
        contact: { name: draft.contactName, email: draft.contactEmail, cell: draft.contactCell },
        secondaryContact: { name: draft.secName, role: draft.secRole, email: draft.secEmail, phone: draft.secPhone },
        vetting: { experience: draft.experience },
      });
      toast(`${provider.name} saved`);
    } catch (er) {
      toast(er.message, { kind: "bad" });
    }
  };

  const handleAddMasterNote = e => {
    e.preventDefault();
    try {
      providers.addMasterNote(provider, { text: newNoteText, sentiment: newNoteSent });
      setNewNoteText("");
      setNewNoteSent("neutral");
      toast("Note added to Inspector master log");
    } catch (er) { toast(er.message, { kind: "warn" }); }
  };

  const handleUploadDoc = doc => {
    try {
      providers.addDocument(provider, doc);
      toast(`Uploaded ${doc.filename}`);
    } catch (er) { toast(er.message, { kind: "bad" }); }
  };
  const handleRemoveDoc = docId => {
    providers.removeDocument(provider, docId);
    toast("Document removed");
  };

  const node = (
    <div className="od-veil ops-dveil" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="ops-drawer" role="dialog" aria-modal="true" aria-label={`Inspector ${provider.name}`} style={{ borderTop: `4px solid ${st.solid}` }}>
        <header className="ohead ops-dhead">
          <div className="ht">
            <div className="ops-dhead-top">
              <span className={`pill st-pill ${st.pill}`} id="idStatusPill">{st.label}</span>
              {ds.isNew ? (
                <span className="dscore-pill dscore-new" id="idDispatchScore">New</span>
              ) : (
                <span className={`dscore-pill dscore-${ds.tier}`} id="idDispatchScore">{`Score ${ds.score}`}</span>
              )}
              <span className="ops-dref">{`${baseLocLine(provider)} · ${provider.coverageRadius || "35 mi"}`}</span>
            </div>
            <h2>{splitName(provider.name)[0]}</h2>
            <div className="ops-dhead-meta">
              <span>{provider.source === "applicant" ? "Self-service applicant" : provider.source === "manual" ? "Added by Ops" : "Network provider"}</span>
              <span className="ops-dot-sep" aria-hidden="true">·</span>
              <span id="idMatchesMeta">{`${provider.jobs || 0} current dispatch match${(provider.jobs || 0) === 1 ? "" : "es"}`}</span>
            </div>
            {isPending ? (
              <div className="cd-head-actions">
                <button type="button" className="btn sm insp-approve-btn" id="idApproveBtn" onClick={() => onApprove(provider)}>
                  <Check size={13} strokeWidth={2.4} />
                  <span>Approve inspector</span>
                </button>
                <button type="button" className="btn sm danger" id="idDeclineBtn" onClick={() => onDecline(provider)}>
                  <X size={13} strokeWidth={2.2} />
                  <span>Decline</span>
                </button>
              </div>
            ) : null}
          </div>
          <button type="button" className="btn icon" id="inspDrawerClose" aria-label="Close drawer" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>

        <div className="obody ops-dbody">
          {/* Card 1: Dispatch Score & Performance (5 single-line baseline-aligned KPI tiles) */}
          <section className="od-card">
            <div className="od-card-head">
              <span className="od-ico od-ico-cobalt"><Wrench size={15} strokeWidth={2} /></span>
              <h3>Dispatch Score &amp; Performance</h3>
              {ds.isNew ? (
                <span className="dscore-pill dscore-new" style={{ marginLeft: "auto" }}>New · —</span>
              ) : (
                <span className={`dscore-pill dscore-${ds.tier}`} style={{ marginLeft: "auto" }}>{`${ds.score} / 100`}</span>
              )}
            </div>
            {ds.isNew ? (
              <div className="insp-new-banner" id="idNewScoreBanner">
                No completed jobs yet — Dispatch Score unlocks automatically once this inspector completes inspections.
              </div>
            ) : null}
            <div className="insp-perf-grid" id="idPerfGrid">
              <div className="insp-perf-item"><small>ACCEPT RATE</small><b>{ds.isNew ? "—" : `${ds.metrics.acceptRatePct}%`}</b></div>
              <div className="insp-perf-item"><small>TURNAROUND</small><b>{ds.isNew ? "—" : `${ds.metrics.avgTurnaroundHrs}h`}</b></div>
              <div className="insp-perf-item"><small>AVG MARGIN</small><b>{ds.isNew ? "—" : `${ds.metrics.avgMarginPct}%`}</b></div>
              <div className="insp-perf-item"><small>PRISM PASS</small><b>{ds.isNew ? "—" : `${ds.metrics.prismFirstPassPct}%`}</b></div>
              <div className="insp-perf-item"><small>JOBS</small><b>{ds.metrics.completedJobs}</b></div>
            </div>
          </section>

          {/* Editable Inspector Profile Form */}
          <form className="insp-edit-stack" noValidate onSubmit={handleSave}>
            {/* Card 2: Base Location & Coverage */}
            <section className="od-card">
              <div className="od-card-head">
                <span className="od-ico od-ico-teal"><MapPin size={15} strokeWidth={2} /></span>
                <h3>Status &amp; Base Coverage</h3>
              </div>
              <div className="cd-grid-2">
                <div className="om-field">
                  <span>Roster status</span>
                  <CSelect id="idStatusSelect" label="Roster status" value={draft.status} options={STATUS_OPTIONS} onChange={v => set("status", v)} />
                </div>
                <div className="om-field">
                  <span>Region / Metro tag (optional)</span>
                  <CSelect id="idMetroSelect" label="Region / Metro" value={draft.region} options={PROVIDER_METROS.map(m => ({ value: m, label: m }))} onChange={v => set("region", v)} />
                </div>
                <label className="span2">
                  <span>Base street address (optional)</span>
                  <input id="idBaseAddress" type="text" placeholder="Leave blank for mobile-only inspector" value={draft.address} onChange={e => set("address", e.target.value)} />
                </label>
                <label>
                  <span>Base city</span>
                  <input id="idBaseCity" type="text" placeholder="e.g., Grand Junction" value={draft.city} onChange={e => set("city", e.target.value)} />
                </label>
                <div className="insp-stzip-pair">
                  <label>
                    <span>State</span>
                    <input id="idBaseState" type="text" maxLength={2} placeholder="CO" value={draft.state} onChange={e => set("state", e.target.value.toUpperCase())} />
                  </label>
                  <label>
                    <span>Base ZIP</span>
                    <input id="idBaseZip" type="text" placeholder="81501" value={draft.zip} onChange={e => set("zip", e.target.value)} />
                  </label>
                </div>
                <label>
                  <span>Coverage radius (mi)</span>
                  <input id="idRadius" type="text" placeholder="45 mi" value={draft.coverageRadius} onChange={e => set("coverageRadius", e.target.value)} />
                </label>
                <label>
                  <span>Business phone</span>
                  <input id="idPhone" type="tel" placeholder="(555) 234-5678" value={draft.phone} onChange={e => set("phone", e.target.value)} />
                </label>
                <label className="span2">
                  <span>Website</span>
                  <input id="idWebsite" type="text" placeholder="https://..." value={draft.website} onChange={e => set("website", e.target.value)} />
                </label>
              </div>
            </section>

            {/* Card 3: Primary Contact, Assignment SMS Phone & Secondary Contact */}
            <section className="od-card">
              <div className="od-card-head">
                <span className="od-ico od-ico-cobalt"><User size={15} strokeWidth={2} /></span>
                <h3>Primary Contact &amp; Assignment SMS</h3>
              </div>
              <div className="cd-grid-2">
                <label className="span2">
                  <span>Primary contact name</span>
                  <input id="idContactName" type="text" placeholder="Inspector or lead dispatcher" value={draft.contactName} onChange={e => set("contactName", e.target.value)} />
                </label>
                <label>
                  <span>Email</span>
                  <input id="idContactEmail" type="email" placeholder="name@example.com" value={draft.contactEmail} onChange={e => set("contactEmail", e.target.value)} />
                </label>
                <label>
                  <span>Primary cell</span>
                  <input id="idContactCell" type="tel" placeholder="(555) 234-5678" value={draft.contactCell} onChange={e => set("contactCell", formatPhone(e.target.value))} />
                </label>
              </div>
              <div className="insp-sms-box">
                <div className="insp-sms-head">
                  <span className="insp-sms-lbl"><Smartphone size={13} strokeWidth={2.2} /> <b>Assignment SMS Phone</b> <small>(number Inspectd texts job assignments to)</small></span>
                  <label className="ob-check-row">
                    <input id="idSmsSame" type="checkbox" checked={draft.assignmentSmsSameAsCell} onChange={e => set("assignmentSmsSameAsCell", e.target.checked)} />
                    <span>Same as primary cell</span>
                  </label>
                </div>
                <input
                  id="idSmsPhone"
                  type="tel"
                  disabled={draft.assignmentSmsSameAsCell}
                  placeholder="(555) 234-5678"
                  value={draft.assignmentSmsSameAsCell ? (draft.contactCell || draft.phone) : draft.assignmentSmsPhone}
                  onChange={e => set("assignmentSmsPhone", formatPhone(e.target.value))}
                />
              </div>

              <div className="insp-sub-divider">
                <Users size={13} strokeWidth={2.1} />
                <span>Secondary Contact (Optional)</span>
              </div>
              <div className="cd-grid-2">
                <label>
                  <span>Name</span>
                  <input id="idSecName" type="text" placeholder="Backup dispatcher or office mgr" value={draft.secName} onChange={e => set("secName", e.target.value)} />
                </label>
                <label>
                  <span>Role / Title</span>
                  <input id="idSecRole" type="text" placeholder="e.g., Scheduling / Billing" value={draft.secRole} onChange={e => set("secRole", e.target.value)} />
                </label>
                <label>
                  <span>Email</span>
                  <input id="idSecEmail" type="email" placeholder="backup@example.com" value={draft.secEmail} onChange={e => set("secEmail", e.target.value)} />
                </label>
                <label>
                  <span>Phone</span>
                  <input id="idSecPhone" type="tel" placeholder="(555) 234-5678" value={draft.secPhone} onChange={e => set("secPhone", formatPhone(e.target.value))} />
                </label>
              </div>

              <div className="cd-form-foot">
                <button type="submit" className="btn sm primary" id="idSaveBtn">Save inspector details</button>
              </div>
            </section>
          </form>

          {/* Card 4: Experience & Qualifications (with Real PDF/Image Uploads) */}
          <section className="od-card" id="idExpQualCard">
            <div className="od-card-head">
              <span className="od-ico od-ico-indigo"><ShieldCheck size={15} strokeWidth={2} /></span>
              <h3>Experience &amp; Qualifications</h3>
            </div>
            <label className="cd-single-field">
              <span>Experience summary</span>
              <textarea
                id="idExperience"
                rows={2}
                placeholder="Certifications, specialty makes, diagnostic tools carried…"
                value={draft.experience}
                onChange={e => set("experience", e.target.value)}
                onBlur={() => providers.update(provider, { vetting: { experience: draft.experience } })}
              />
            </label>
            <DocUploadGrid documents={docs} onUpload={handleUploadDoc} onRemove={handleRemoveDoc} idPrefix="idDoc" />
          </section>

          {/* Card 5: Inspection & Payout History */}
          <section className="od-card" id="idPayoutHistoryCard">
            <div className="od-card-head">
              <span className="od-ico od-ico-teal"><DollarSign size={15} strokeWidth={2} /></span>
              <h3>Inspection &amp; Payout History</h3>
            </div>
            <div className="insp-pay-strip">
              <div className="insp-pay-stat">
                <small>ALL-TIME PAYOUTS</small>
                <b id="idAllTimePayout">{dollars(history.totalPayoutCents)}</b>
              </div>
              <div className="insp-pay-stat">
                <small>COMPLETED INSPECTIONS</small>
                <b>{history.completedCount}</b>
              </div>
              <div className="insp-pay-stat">
                <small>AVG PAYOUT / JOB</small>
                <b>{history.completedCount ? dollars(history.avgPayoutCents) : "—"}</b>
              </div>
            </div>
            {history.items.length ? (
              <div className="insp-hist-table-wrap">
                <table className="insp-hist-table">
                  <thead>
                    <tr><th>Order ID</th><th>Date</th><th>Vehicle</th><th>Status</th><th className="num-r">Payout</th></tr>
                  </thead>
                  <tbody>
                    {history.items.map(job => {
                      const [pillCls, stLbl] = STATUS[job.status] || ["st-canceled", STATUS_LABELS.console[job.status] || job.status];
                      return (
                        <tr
                          key={job.id}
                          className="insp-hist-row"
                          data-hist-order={job.ref}
                          onClick={() => { onClose(); onOpenOrder?.(job.id); }}
                        >
                          <td className="mono">{job.ref}</td>
                          <td>{shortDate(job.created_at)}</td>
                          <td className="hist-veh">{jobVehicle(job)}</td>
                          <td><span className={`pill st-pill ${pillCls}`}>{stLbl}</span></td>
                          <td className="num-r mono">{job.payout_cents != null ? dollars(job.payout_cents) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="bnone">No inspections assigned or paid out to this inspector yet.</p>
            )}
          </section>

          {/* Card 6: Running Internal Notes & Audit Log */}
          <section className="od-card" id="idMasterNotesCard">
            <div className="od-card-head">
              <span className="od-ico od-ico-slate"><StickyNote size={15} strokeWidth={2} /></span>
              <h3>Internal Notes &amp; Audit Log</h3>
            </div>
            <form className="insp-note-composer" onSubmit={handleAddMasterNote}>
              <textarea
                id="idNewNoteInput"
                className="ops-inotes"
                rows={2}
                placeholder="Log a call, rate agreement, scheduling preference, or QA flag…"
                value={newNoteText}
                onChange={e => setNewNoteText(e.target.value)}
              />
              <div className="insp-note-bar">
                <div className="ops-sent-pills" role="group" aria-label="Master note sentiment">
                  {[["neutral", "Neutral"], ["positive", "Positive"], ["caution", "Caution / Flag"]].map(([sk, slbl]) => (
                    <button
                      key={sk}
                      type="button"
                      className={`sent-pick sent-${sk}${newNoteSent === sk ? " on" : ""}`}
                      onClick={() => setNewNoteSent(sk)}
                    >
                      {slbl}
                    </button>
                  ))}
                </div>
                <button type="submit" className="btn sm primary" id="idAddNoteBtn">Add note</button>
              </div>
            </form>

            {combinedLog.length ? (
              <ol className="insp-master-log" id="idMasterLogList">
                {combinedLog.map(item => (
                  <li key={item.id} className={`insp-log-item kind-${item.kind}${item.sentiment ? ` sent-${item.sentiment}` : ""}`}>
                    <div className="insp-log-head">
                      <span className="insp-log-when">{fmt(item.at)}</span>
                      <span className="insp-log-by">{item.author}</span>
                      {item.sentiment ? (
                        <span className={`sent-tag sent-${item.sentiment}`}>
                          {item.sentiment === "positive" ? "Positive" : item.sentiment === "caution" ? "Caution / Flag" : "Neutral"}
                        </span>
                      ) : null}
                      {item.jobRef ? <span className="mono insp-log-ref">{item.jobRef}</span> : null}
                    </div>
                    <p className="insp-log-txt">{item.text}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="bnone">No notes or audit entries yet.</p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );

  return pane?.current ? createPortal(node, pane.current) : node;
}

/* ---- Reusable Inspector Table ---- */

function InspectorRows({ list, openKey, onSelect, onApprove, onDecline, onSort, sortKey, sortDir, hideRegion = false }){
  const visibleCols = hideRegion ? COLS.filter(([k]) => k !== "location") : COLS;
  return (
    <table className="board ops-board ops-insp-table">
      <thead>
        <tr>
          {visibleCols.map(([k, lbl]) => (
            <th
              key={k}
              className={onSort ? `sortable${sortKey === k ? " on" : ""}` : undefined}
              onClick={onSort ? () => onSort(k) : undefined}
            >
              {onSort ? (
                <button type="button" className="th-sort">
                  <span>{lbl}</span>
                  <span className={`sort-ico${sortKey === k ? " active" : ""}`} aria-hidden="true">
                    {sortKey === k ? (sortDir > 0 ? "▲" : "▼") : "⇅"}
                  </span>
                </button>
              ) : lbl}
            </th>
          ))}
          <th className="num-r">Actions</th>
          <th className="chev-th" aria-hidden="true" />
        </tr>
      </thead>
      <tbody>
        {list.map(p => {
          const k = shopKey(p);
          const [nm, tag] = splitName(p.name);
          const stKey = p.status || "active";
          const st = STATUS_META[stKey] || STATUS_META.active;
          const isPending = stKey === "pending_approval";
          const c = p.contact || {};
          const phone = p.assignmentSmsPhone || c.cell || firstPhone(p.phone) || p.phone || "";
          const email = c.email || p.email || "";
          const vet = p.vetting || null;
          const ds = computeDispatchScore(p);
          const reg = regionOf(p);
          const isRural = reg === "Rural / Independent";
          return (
            <tr
              key={k}
              className={`row${openKey === k ? " on" : ""}`}
              data-inspector={p.name}
              data-insp-status={stKey}
              data-dispatch-score={ds.score ?? ""}
              onClick={() => onSelect(k)}
            >
              <td>
                <div className="client-name-cell">
                  <b className="veh-title">{nm}</b>
                  <span className="client-loc">{vet?.experience || tag || p.services || cleanHost(p.website) || "Mobile & shop PPI"}</span>
                </div>
              </td>
              {!hideRegion ? (
                <td className="where-cell">
                  <div className="contact-stack">
                    <b>{baseLocLine(p)}</b>
                    <span className="contact-meta">
                      {`${p.coverageRadius || "35 mi"}${isRural ? " · Rural" : ""}`}
                    </span>
                  </div>
                </td>
              ) : null}
              <td className="dscore-cell">
                {ds.isNew ? (
                  <div className="dscore-stack">
                    <span className="dscore-pill dscore-new">New</span>
                    <span className="dscore-sub">No completed jobs yet</span>
                  </div>
                ) : (
                  <div className="dscore-stack">
                    <span className={`dscore-pill dscore-${ds.tier}`}>{ds.score}</span>
                    <span className="dscore-sub">{`${ds.metrics.acceptRatePct}% acc · ${ds.metrics.avgTurnaroundHrs}h · ${ds.metrics.completedJobs} jobs`}</span>
                  </div>
                )}
              </td>
              <td>
                <div className="contact-stack">
                  <b>{c.name || phone || "—"}</b>
                  <span className="contact-meta">{[email, c.name ? phone : ""].filter(Boolean).join(" · ") || (p.website ? cleanHost(p.website) : "—")}</span>
                </div>
              </td>
              <td className="status-cell">
                <span className={`pill st-pill ${st.pill}`}>{st.label}</span>
              </td>
              <td className="num-r actions-cell">
                {isPending ? (
                  <span className="insp-row-acts">
                    <button
                      type="button"
                      className="btn sm insp-approve-btn"
                      data-approve-insp={p.name}
                      onClick={e => { e.stopPropagation(); onApprove(p); }}
                    >
                      <Check size={13} strokeWidth={2.4} />
                      <span>Approve</span>
                    </button>
                    <button
                      type="button"
                      className="btn sm danger"
                      data-decline-insp={p.name}
                      onClick={e => { e.stopPropagation(); onDecline(p); }}
                    >
                      <span>Decline</span>
                    </button>
                  </span>
                ) : (
                  <span className="insp-meta-jobs">
                    {p.jobs > 0 ? `${p.jobs} match${p.jobs === 1 ? "" : "es"}` : "Ready"}
                  </span>
                )}
              </td>
              <td className="chev-cell" aria-hidden="true">
                <span className="row-chev">›</span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ---- Main Inspectors Hub ---- */

export function OpsInspectors({ loaded, onOpenOrder = null }){
  const { rows, providerRecords, providers } = usePlatform();
  const toast = useToast(), ask = useAsk();
  const [viewMode, setViewMode] = useState("table"); // "table" | "region"
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortKey, setSortKey] = useState("status");
  const [sortDir, setSortDir] = useState(1);
  const [page, setPage] = useState(0);
  const [openKey, setOpenKey] = useState(null);
  const [addOpen, setAddOpen] = useState(false);

  const all = useMemo(() => (loaded ? allProviders(rows, providerRecords) : []), [loaded, rows, providerRecords]);
  const counts = useMemo(() => {
    const c = { all: all.length, pending_approval: 0, active: 0, paused: 0, declined: 0 };
    for (const p of all) {
      const k = p.status || "active";
      c[k] = (c[k] || 0) + 1;
    }
    return c;
  }, [all]);

  const ql = q.trim().toLowerCase();
  const STATUS_RANK = { pending_approval: 0, active: 1, paused: 2, declined: 3 };
  const list = useMemo(() => {
    return all
      .filter(p => {
        const st = p.status || "active";
        if (statusFilter && st !== statusFilter) return false;
        if (!ql) return true;
        const b = baseLocOf(p);
        const hay = [
          p.name, regionOf(p), b.address, b.city, b.state, b.zip, p.phone, p.assignmentSmsPhone, p.website, p.email,
          p.services, p.contact?.name, p.contact?.email, p.contact?.cell, p.vetting?.experience,
        ].join(" ").toLowerCase();
        return hay.includes(ql);
      })
      .sort((a, b) => {
        let cmp = 0;
        const sa = computeDispatchScore(a).score ?? -1;
        const sb = computeDispatchScore(b).score ?? -1;
        if (sortKey === "name") cmp = (a.name || "").localeCompare(b.name || "");
        else if (sortKey === "location") cmp = baseLocLine(a).localeCompare(baseLocLine(b));
        else if (sortKey === "score") cmp = sb - sa;
        else if (sortKey === "contact") cmp = (a.contact?.name || a.phone || "").localeCompare(b.contact?.name || b.phone || "");
        else if (sortKey === "status") cmp = (STATUS_RANK[a.status || "active"] ?? 9) - (STATUS_RANK[b.status || "active"] ?? 9) || sb - sa;
        return cmp * sortDir;
      });
  }, [all, statusFilter, ql, sortKey, sortDir]);

  const pg = list.length ? paged(list, page) : null;
  const regionBlocks = useMemo(
    () => PROVIDER_METROS.map(r => [r, list.filter(p => regionOf(p) === r)]).filter(([, arr]) => arr.length),
    [list]
  );

  const openProvider = openKey ? all.find(p => shopKey(p) === openKey) || null : null;
  const anyFilter = !!(ql || statusFilter);

  const sortBy = k => {
    if (sortKey === k) setSortDir(d => -d);
    else { setSortKey(k); setSortDir(1); }
    setPage(0);
  };

  const handleApprove = p => {
    try {
      providers.setStatus(p, "active");
      toast(`${splitName(p.name)[0]} approved and moved to Active roster`);
    } catch (er) { toast(er.message, { kind: "bad" }); }
  };

  const handleDecline = async p => {
    const ok = await ask({
      title: `Decline ${splitName(p.name)[0]}?`,
      text: "This removes them from the Pending Approval queue. You can still reactivate them later from the inspector drawer.",
      ok: "Decline applicant",
      cancel: "Keep pending",
      danger: true,
    });
    if (!ok) return;
    try {
      providers.setStatus(p, "declined");
      toast(`${splitName(p.name)[0]} marked Declined`);
    } catch (er) { toast(er.message, { kind: "bad" }); }
  };

  const statusPills = [
    ["pending_approval", "Pending Approval", "st-progress", counts.pending_approval],
    ["active", "Active", "st-complete", counts.active],
    ["paused", "Paused", "st-canceled", counts.paused],
    ...(counts.declined > 0 ? [["declined", "Declined", "st-canceled", counts.declined]] : []),
  ];

  return (
    <>
      <div className="pad greet ops-head">
        <div className="ops-head-left">
          <h1>Inspectors</h1>
          <span className="viewseg" id="inspViewSwitch" role="group" aria-label="Inspector layout">
            <button type="button" data-insp-view="table" className={viewMode === "table" ? "on" : ""} aria-pressed={viewMode === "table"} onClick={() => setViewMode("table")}>All Table</button>
            <button type="button" data-insp-view="region" className={viewMode === "region" ? "on" : ""} aria-pressed={viewMode === "region"} onClick={() => setViewMode("region")}>By Region</button>
          </span>
        </div>
        <div className="ops-head-right">
          <button type="button" className="btn primary ops-add-btn" id="addInspectorBtn" onClick={() => setAddOpen(true)}>
            <Plus size={15} strokeWidth={2.2} />
            <span>Add Inspector</span>
          </button>
        </div>
      </div>

      <div className="pad">
        <div className="ops-toolbar">
          <div className="ops-toolbar-top">
            <div className="search ops-search">
              <Icon name="search" size={14} />
              <input
                id="inspSearch"
                type="search"
                placeholder="Search inspector, company, city, ZIP, phone, or email"
                autoComplete="off"
                value={q}
                onChange={e => { setQ(e.target.value); setPage(0); }}
              />
            </div>
            {loaded && anyFilter ? (
              <div className="active-filter-meta" role="status">
                <span className="af-count">{`Showing ${list.length} of ${all.length}`}</span>
                <button type="button" className="af-clear-btn" onClick={() => { setQ(""); setStatusFilter(""); setPage(0); }}>Clear filters</button>
              </div>
            ) : null}
          </div>

          <div className="filters ops-toolbar-filters" id="inspStatusFilters" role="group" aria-label="Filter by inspector status">
            <button
              type="button"
              data-insp-filter=""
              className={`fbtn fbtn-all${!statusFilter ? " on" : ""}`}
              aria-pressed={!statusFilter}
              disabled={!loaded}
              onClick={() => { setStatusFilter(""); setPage(0); }}
            >
              <span>All</span>
              <span className="n">{loaded ? counts.all : ""}</span>
            </button>
            {statusPills.map(([k, lbl, pillCls, n]) => {
              const active = statusFilter === k;
              return (
                <button
                  key={k}
                  type="button"
                  data-insp-filter={k}
                  className={`fbtn fbtn-st ${pillCls}${active ? " on" : ""}`}
                  aria-pressed={active}
                  disabled={!loaded}
                  onClick={() => { setStatusFilter(cur => cur === k ? "" : k); setPage(0); }}
                >
                  <span>{lbl}</span>
                  <span className="n">{loaded ? n : ""}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pad ops-table-outer" id="inspectorsList">
        {!loaded ? (
          <div className="ops-card">
            <SkelRows n={6} heads={["Inspector / Company", "Base Location & Coverage", "Dispatch Score", "Contact", "Status", "Actions"]} />
          </div>
        ) : !list.length ? (
          <div className="ops-card">
            <div className="empty">
              <b>{all.length ? "Nothing matches" : "No inspectors yet"}</b>
              {all.length ? "Try clearing your search or status filter." : "Click + Add Inspector to add your first provider."}
            </div>
          </div>
        ) : viewMode === "region" ? (
          <div className="insp-metro-stack">
            {regionBlocks.map(([region, items]) => (
              <section key={region} className="ops-card insp-metro-card" data-region={region}>
                <div className="insp-metro-head">
                  <h2>{region}</h2>
                  <span className="insp-metro-count">{`${items.length} inspector${items.length === 1 ? "" : "s"}`}</span>
                </div>
                <div className="ops-table-scroll">
                  <InspectorRows
                    list={items}
                    openKey={openKey}
                    onSelect={setOpenKey}
                    onApprove={handleApprove}
                    onDecline={handleDecline}
                    hideRegion
                  />
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="ops-card">
            <div className="ops-table-scroll">
              <InspectorRows
                list={pg.slice}
                openKey={openKey}
                onSelect={setOpenKey}
                onApprove={handleApprove}
                onDecline={handleDecline}
                onSort={sortBy}
                sortKey={sortKey}
                sortDir={sortDir}
              />
            </div>
          </div>
        )}
      </div>

      {viewMode === "table" ? (
        <PageDock pg={pg} rowSelector="#inspectorsList tbody tr.row" onChange={d => setPage(p => p + d)} />
      ) : null}

      <InspectorDrawer
        provider={openProvider}
        rows={rows}
        onClose={() => setOpenKey(null)}
        onApprove={handleApprove}
        onDecline={handleDecline}
        onOpenOrder={onOpenOrder}
      />

      <AddInspectorModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onAdded={rec => {
          setAddOpen(false);
          setStatusFilter("");
          setQ("");
          setOpenKey(rec.key);
        }}
      />
    </>
  );
}
