import React, { Suspense, lazy, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, ExternalLink, Link2, Check, Plus, RefreshCw, Upload, X, FileText, MapPin, Columns3, SlidersHorizontal } from "lucide-react";
import { usePlatform } from "./PlatformStore.jsx";
import { dupEmails } from "./derive.js";
import {
  STATUS, received, useJobVehicle, isClosed, Icon, Who, ClassTag, SkelRows, CSelect, PageDock, paged, anySelectOpen, useToast, PaneCtx,
} from "./ui.jsx";
import {
  ORDERED_BY, STATUSES, STATUS_LABELS, VEHICLE_CLASSES, OPEN_STATUSES, CLOSED_STATUSES,
  orderedByOf, orderedByLabel, isConsumer, inspectionLabel, dollars,
} from "./jobModel.js";
import { CopyVinBtn, ActionTip, reportShareUrl, copyText } from "./portalUi.jsx";
import { decodeVin, vinCheck } from "./vin.js";
import { JobPanel, requester } from "./JobPanel.jsx";
import { refHay } from "./jobRef.js";

/*
 * Unified Operations Orders Board (V1 Light Mode):
 * - Open | Closed | All segmented toggle + List | Map view switch
 * - Website intake sync status pill + "+ Add completed order" modal
 * - Search + Ordered by / Vehicle Class / State dropdowns + multi-select unified status filter pills
 * - Framed #FFFFFF rounded-xl sortable table card with inline Copy VIN & 3-action report cluster
 */

const COLS = [
  ["ref", "ID"],
  ["name", "Client"],
  ["vehicle", "Vehicle"],
  ["where", "Location"],
  ["status", "Status"],
  ["cost", "Economics"],
  ["report", "Report"],
  ["created_at", "Submitted"],
];
const STATUS_ORDER = STATUSES.map(([k]) => k);
const ORDERED_ORDER = ORDERED_BY.map(([k]) => k);
const CLASS_ORDER = VEHICLE_CLASSES.map(([k]) => k);
const place = f => [f?.city, (f?.state || "").toUpperCase()].filter(Boolean).join(", ");
const fullAddressOf = f => [f?.address, f?.city, (f?.state || "").toUpperCase(), f?.zip].filter(Boolean).join(", ");
const mapsUrlFor = f => {
  const q = fullAddressOf(f);
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : "";
};
const shortDate = iso => {
  const d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};
const LOCKED_COLS = new Set(["ref", "vehicle", "status"]);
const TOGGLEABLE_COLS = ["name", "where", "cost", "report", "created_at"];
const COLS_STORAGE_KEY = "inspectd_ops_order_cols";
const DEFAULT_VISIBLE_COLS = Object.fromEntries(TOGGLEABLE_COLS.map(k => [k, true]));
function readVisibleCols(){
  try {
    const saved = JSON.parse(localStorage.getItem(COLS_STORAGE_KEY) || "null");
    if (saved && typeof saved === "object") {
      return Object.fromEntries(TOGGLEABLE_COLS.map(k => [k, saved[k] !== false]));
    }
  } catch { /* ignore */ }
  return { ...DEFAULT_VISIBLE_COLS };
}
const slaAgeInfo = iso => {
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const hrs = Math.max(0, (Date.now() - d.getTime()) / 3600e3);
  const mins = Math.max(0, Math.floor((Date.now() - d.getTime()) / 60e3));
  const label = mins < 60
    ? (mins < 1 ? "Just now" : `${mins}m ago`)
    : hrs < 100
      ? `${Math.floor(hrs)}h ago`
      : `${Math.floor(hrs / 24)}d ago`;
  const cls = hrs > 24 ? "sla-bad" : hrs >= 12 ? "sla-orange" : hrs >= 4 ? "sla-amber" : "sla-ok";
  return { label, cls, hrs };
};
const L = STATUS_LABELS.console;

const SCOPE_STAGES = {
  open: OPEN_STATUSES,
  closed: CLOSED_STATUSES,
  all: STATUS_ORDER,
};

const OpsMap = lazy(() => import("./OpsMap.jsx"));
const VIEW_KEY = "inspectd_ops_view";

function formatPhone(raw = ""){
  const digits = String(raw || "").replace(/\D/g, "").slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/* ---- Add Completed Order Modal (Manual Offline / PDF Intake) ---- */

function ManualOrderModal({ open, onClose, onCreated }){
  const { api, orgs } = usePlatform();
  const { pane } = useContext(PaneCtx);
  const toast = useToast();
  const fileRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [form, setForm] = useState({
    org_id: "",
    name: "",
    email: "",
    phone: "",
    vin: "",
    year: "",
    make: "",
    model: "",
    vehicle_class: "standard",
    city: "",
    state: "",
    zip: "",
    amount: "199.00",
    filename: "",
    notes: "",
  });
  const [vinDecoded, setVinDecoded] = useState(false);
  const [drag, setDrag] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const defaultOrg = (orgs || []).find(o => o.slug === "clairvo") || (orgs || [])[0];
    setForm({
      org_id: defaultOrg?.id || "",
      name: "",
      email: "",
      phone: "",
      vin: "",
      year: "",
      make: "",
      model: "",
      vehicle_class: "standard",
      city: "",
      state: "",
      zip: "",
      amount: "199.00",
      filename: "",
      notes: "",
    });
    setVinDecoded(false);
    setErr("");
    setBusy(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCloseRef.current(); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (!open) return null;

  const set = (k, v) => setForm(f => ({...f, [k]: v}));

  const onVinChange = async val => {
    const clean = val.toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, "").slice(0, 17);
    set("vin", clean);
    setVinDecoded(false);
    if (clean.length === 17 && vinCheck(clean).ok) {
      const d = await decodeVin(clean);
      if (d?.valid) {
        setForm(prev => ({
          ...prev,
          vin: clean,
          year: d.year || prev.year,
          make: d.make || prev.make,
          model: d.model || prev.model,
          vehicle_class: d.vehicle_class || prev.vehicle_class,
        }));
        setVinDecoded(true);
      }
    }
  };

  const acceptFile = f => {
    if (!f) return;
    if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") {
      setErr("Choose a PDF inspection report file.");
      return;
    }
    setErr("");
    set("filename", f.name);
  };

  const submit = e => {
    e.preventDefault();
    setErr("");
    if (!form.name.trim()) return setErr("Enter the customer or contact name.");
    if (!form.email.trim() || !form.email.includes("@")) return setErr("Enter a valid customer email.");
    const parsedAmt = form.amount.trim() ? Math.round(Number(form.amount) * 100) : null;
    if (form.amount.trim() && (!Number.isFinite(parsedAmt) || parsedAmt < 0)) {
      return setErr("Enter a valid paid amount in USD.");
    }
    setBusy(true);
    try {
      const created = api.createManualOrder({
        ...form,
        amount_cents: parsedAmt,
      });
      toast(`Order ${created.ref} added to Prism Review`);
      onCreated(created);
    } catch (er) {
      setErr(er.message || "Could not create order");
      setBusy(false);
    }
  };

  const modal = (
    <div className="veil ops-modal-veil" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg ops-manual-dlg" role="dialog" aria-modal="true" aria-labelledby="manualModalTitle">
        <div className="om-head">
          <div>
            <h3 id="manualModalTitle">Add completed order</h3>
            <p>Log an offline or externally paid inspection and queue its PDF in Prism Review for QA approval.</p>
          </div>
          <button type="button" className="btn icon" aria-label="Close modal" onClick={onClose}><X size={16} /></button>
        </div>

        <form className="om-form" noValidate onSubmit={submit}>
          <div className="om-grid om-2">
            <div className="om-field">
              <span>Client workspace</span>
              <CSelect
                id="omOrg"
                label="Client workspace"
                value={form.org_id}
                options={(orgs || []).map(o => ({ value: o.id, label: o.name }))}
                onChange={v => set("org_id", v)}
              />
            </div>
            <label>
              <span>Amount paid (USD)</span>
              <input id="omAmount" type="text" inputMode="decimal" placeholder="199.00" value={form.amount} onChange={e => set("amount", e.target.value)} />
            </label>
          </div>

          <div className="om-grid om-3">
            <label>
              <span>Customer / contact name *</span>
              <input id="omName" type="text" placeholder="e.g., Alex Rivera" value={form.name} onChange={e => set("name", e.target.value)} required />
            </label>
            <label>
              <span>Email *</span>
              <input id="omEmail" type="email" placeholder="name@example.com" value={form.email} onChange={e => set("email", e.target.value)} required />
            </label>
            <label>
              <span>Phone</span>
              <input id="omPhone" type="tel" placeholder="(555) 234-5678" value={form.phone} onChange={e => set("phone", formatPhone(e.target.value))} />
            </label>
          </div>

          <div className="om-grid om-vin">
            <label>
              <span className="om-lbl-row">
                <span>VIN</span>
                {vinDecoded ? <em className="om-decoded">VIN decoded</em> : null}
              </span>
              <input id="omVin" className="mono" type="text" placeholder="17-char VIN (optional)" value={form.vin} onChange={e => onVinChange(e.target.value)} />
            </label>
            <label>
              <span>Year</span>
              <input id="omYear" type="text" placeholder="2021" value={form.year} onChange={e => set("year", e.target.value)} />
            </label>
            <label>
              <span>Make</span>
              <input id="omMake" type="text" placeholder="Honda" value={form.make} onChange={e => set("make", e.target.value)} />
            </label>
            <label>
              <span>Model</span>
              <input id="omModel" type="text" placeholder="Accord" value={form.model} onChange={e => set("model", e.target.value)} />
            </label>
          </div>

          <div className="om-grid om-3">
            <label>
              <span>City</span>
              <input id="omCity" type="text" placeholder="Austin" value={form.city} onChange={e => set("city", e.target.value)} />
            </label>
            <label>
              <span>State</span>
              <input id="omState" type="text" maxLength={2} placeholder="TX" value={form.state} onChange={e => set("state", e.target.value.toUpperCase())} />
            </label>
            <label>
              <span>ZIP</span>
              <input id="omZip" type="text" placeholder="78701" value={form.zip} onChange={e => set("zip", e.target.value)} />
            </label>
          </div>

          <div className="om-drop-wrap">
            <span className="om-drop-lbl">Inspection report PDF (optional)</span>
            <div
              className={`om-drop${drag ? " drag" : ""}${form.filename ? " has-file" : ""}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={e => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); acceptFile(e.dataTransfer.files?.[0]); }}
            >
              <input ref={fileRef} id="omPdf" type="file" accept=".pdf,application/pdf" className="hide" onChange={e => acceptFile(e.target.files?.[0])} />
              {form.filename ? (
                <div className="om-file-pill">
                  <FileText size={16} strokeWidth={2} />
                  <b>{form.filename}</b>
                  <button type="button" className="om-file-clear" aria-label="Remove PDF" onClick={e => { e.stopPropagation(); set("filename", ""); }}>
                    <X size={13} />
                  </button>
                </div>
              ) : (
                <>
                  <Upload size={18} strokeWidth={1.9} />
                  <b>Drag and drop inspection PDF here, or click to browse</b>
                  <span>PDF up to 50 MB · Prism™ extracts findings &amp; holds in QA review</span>
                </>
              )}
            </div>
          </div>

          {err ? <div className="om-err" role="alert">{err}</div> : null}

          <div className="om-foot">
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn primary" id="omSubmitBtn" disabled={busy}>
              {busy ? "Creating…" : "Create order & send to Prism Review"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
  return pane?.current ? createPortal(modal, pane.current) : modal;
}

/* ---- Main Orders Board ---- */

export function Board({ loaded, onOpenPortal, onOpenReport, initialScope = "open", initialQ = "", initialOpen = null }){
  const { rows, reports } = usePlatform();
  const toast = useToast();
  const vehicle = useJobVehicle();

  const [scope, setScope] = useState(initialScope); // "open" | "closed" | "all"
  const [selectedStages, setSelectedStages] = useState([]);
  const [q, setQ] = useState(initialQ);
  const [jf, setJf] = useState({ordered: "", vclass: "", state: ""});
  const [sortKey, setSortKey] = useState("created_at");
  const [sortDir, setSortDir] = useState(-1);
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [shownId, setShownId] = useState(null);
  const [intent, setIntent] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState("Synced");
  const [visibleCols, setVisibleCols] = useState(readVisibleCols);
  const [colsMenuOpen, setColsMenuOpen] = useState(false);
  const [filtersMenuOpen, setFiltersMenuOpen] = useState(false);
  const colsWrapRef = useRef(null);
  const filtersWrapRef = useRef(null);

  useEffect(() => {
    if (!colsMenuOpen) return;
    const onDoc = e => { if (colsWrapRef.current && !colsWrapRef.current.contains(e.target)) setColsMenuOpen(false); };
    const onKey = e => { if (e.key === "Escape") { setColsMenuOpen(false); e.stopPropagation(); } };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [colsMenuOpen]);

  useEffect(() => {
    if (!filtersMenuOpen) return;
    const onDoc = e => { if (filtersWrapRef.current && !filtersWrapRef.current.contains(e.target)) setFiltersMenuOpen(false); };
    const onKey = e => {
      if (e.key === "Escape" && !e.closedASelect && !anySelectOpen()) {
        setFiltersMenuOpen(false);
        e.stopPropagation();
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [filtersMenuOpen]);

  const toggleCol = key => {
    if (LOCKED_COLS.has(key)) return;
    setVisibleCols(prev => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  const resetCols = () => {
    const next = { ...DEFAULT_VISIBLE_COLS };
    setVisibleCols(next);
    try { localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };
  const showCol = key => LOCKED_COLS.has(key) || visibleCols[key] !== false;
  const activeCols = useMemo(() => COLS.filter(([k]) => LOCKED_COLS.has(k) || visibleCols[k] !== false), [visibleCols]);
  const hiddenColsCount = TOGGLEABLE_COLS.filter(k => visibleCols[k] === false).length;

  const returnFocus = useRef(null), closeBtn = useRef(null), searchBox = useRef(null), syncTimer = useRef(null);
  const [view, setView] = useState(() => {
    try { return sessionStorage.getItem(VIEW_KEY) === "map" ? "map" : "list"; }
    catch { return "list"; }
  });
  const pickView = v => { setView(v); try { sessionStorage.setItem(VIEW_KEY, v); } catch { /* ignore */ } };
  const mapView = useRef(null);
  const onMap = view === "map";

  useEffect(() => () => clearTimeout(syncTimer.current), []);

  const reportById = useMemo(() => new Map((reports || []).map(x => [x.id, x])), [reports]);
  const shareUrlFor = r => {
    const rep = r.meta?.report;
    if (!rep) return "";
    const doc = reportById.get(rep.id);
    return rep.external_url || doc?.external_url || reportShareUrl({...rep, share_token: rep.share_token || doc?.share?.token || ""});
  };

  const scopePool = useMemo(() => {
    if (!loaded) return [];
    if (scope === "open") return rows.filter(r => !isClosed(r));
    if (scope === "closed") return rows.filter(r => isClosed(r));
    return rows;
  }, [rows, loaded, scope]);

  const visibleStages = SCOPE_STAGES[scope] || STATUS_ORDER;
  const counts = useMemo(() => {
    const c = {all: scopePool.length};
    scopePool.forEach(r => { c[r.status] = (c[r.status] || 0) + 1; });
    return c;
  }, [scopePool]);

  const opts = (label, values, fmtv, cur) => [
    {value: "", label},
    ...(cur && !values.includes(cur) ? [...values, cur] : values).map(v => ({value: v, label: fmtv ? fmtv(v) : v})),
  ];
  const stateValues = useMemo(
    () => [...new Set(scopePool.map(r => (r.form?.state || "").toUpperCase()).filter(Boolean))].sort(),
    [scopePool]
  );
  const orderedOpts = opts("All", ORDERED_ORDER, orderedByLabel, jf.ordered);
  const classOpts = opts("All", CLASS_ORDER, c => VEHICLE_CLASSES.find(([k]) => k === c)?.[1] || c, jf.vclass);
  const stateOpts = opts("All", stateValues, null, jf.state);
  const vclassLabel = c => VEHICLE_CLASSES.find(([k]) => k === c)?.[1] || c;
  const activeFilterChips = [
    ...(jf.ordered ? [{ key: "ordered", label: `Ordered by: ${orderedByLabel(jf.ordered)}` }] : []),
    ...(jf.vclass ? [{ key: "vclass", label: `Class: ${vclassLabel(jf.vclass)}` }] : []),
    ...(jf.state ? [{ key: "state", label: `State: ${jf.state}` }] : []),
  ];
  const popoverFilterCount = activeFilterChips.length;

  const dups = useMemo(() => dupEmails(rows), [rows]);
  const ql = q.trim().toLowerCase();
  const hay = r => [
    r.form?.name, r.form?.email, r.form?.phone, vehicle(r), place(r.form), r.form?.zip, r.form?.vin,
    inspectionLabel(r.form), orderedByLabel(orderedByOf(r)), refHay(r.ref, r.form?.customer_ref),
    r.notes, isConsumer(r) ? "" : r.org?.name, L[r.status],
  ].join(" ").toLowerCase();

  const colVal = (r, k) => {
    if (k === "ref") return String(r.ref || "").toUpperCase();
    if (k === "name") return requester(r).name.toLowerCase();
    if (k === "vehicle") return vehicle(r).toLowerCase();
    if (k === "where") return place(r.form).toLowerCase();
    if (k === "status") return STATUS_ORDER.indexOf(r.status);
    if (k === "cost") return r.status === "canceled" ? -1 : (r.cost_cents ?? r.payout_cents ?? -1);
    if (k === "report") return r.meta?.report?.id ? 1 : 0;
    return r.created_at || "";
  };

  const list = useMemo(() => {
    const activeStages = selectedStages.filter(s => visibleStages.includes(s));
    return scopePool
      .filter(r =>
        (!activeStages.length || activeStages.includes(r.status)) &&
        (!jf.ordered || orderedByOf(r) === jf.ordered) &&
        (!jf.vclass || (r.form?.vehicle_class || "standard") === jf.vclass) &&
        (!jf.state || (r.form?.state || "").toUpperCase() === jf.state) &&
        (!ql || hay(r).includes(ql))
      )
      .sort((a, b) => {
        const x = colVal(a, sortKey), y = colVal(b, sortKey);
        const cmp = typeof x === "number" && typeof y === "number"
          ? x - y
          : sortKey === "ref"
            ? String(x).localeCompare(String(y))
            : String(x).localeCompare(String(y), undefined, {numeric: true});
        return cmp * sortDir;
      });
  }, [scopePool, selectedStages, visibleStages, jf, ql, sortKey, sortDir, vehicle]);

  const pg = list.length ? paged(list, page) : null;
  const activeStagesCount = selectedStages.filter(s => visibleStages.includes(s)).length;
  const anyFilter = !!(jf.ordered || jf.vclass || jf.state || activeStagesCount || ql);

  const changeScope = next => {
    setScope(next);
    setSelectedStages(prev => prev.filter(s => (SCOPE_STAGES[next] || STATUS_ORDER).includes(s)));
    setPage(0);
  };
  const toggleStage = st => {
    if (!st) setSelectedStages([]);
    else setSelectedStages(prev => prev.includes(st) ? prev.filter(x => x !== st) : [...prev, st]);
    setPage(0);
  };
  const setJ = (k, v) => { setJf(f => ({...f, [k]: v})); setPage(0); };
  const resetPopoverFilters = () => { setJf({ordered: "", vclass: "", state: ""}); setPage(0); };
  const clearAll = () => { setJf({ordered: "", vclass: "", state: ""}); setSelectedStages([]); setQ(""); setPage(0); };
  const sortBy = k => {
    if (sortKey === k) setSortDir(d => -d);
    else { setSortKey(k); setSortDir(k === "created_at" || k === "cost" ? -1 : 1); }
    setPage(0);
  };

  const triggerSync = () => {
    if (syncing) return;
    setSyncing(true);
    setSyncedAt("Checking…");
    clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      setSyncing(false);
      setSyncedAt("Synced");
      toast("Website intake checked — all paid orders synced");
    }, 550);
  };

  const handleRowCopy = async (e, r) => {
    e.preventDefault();
    e.stopPropagation();
    const url = shareUrlFor(r);
    if (!url) return;
    await copyText(url);
    setCopiedId(r.id);
    toast("Shareable report link copied");
    setTimeout(() => setCopiedId(cur => cur === r.id ? null : cur), 1500);
  };

  const openOver = (id, force = false) => {
    if (!force && !rows.some(r => r.id === id)) return;
    returnFocus.current = document.activeElement;
    setOpenId(id); setShownId(id);
  };
  const closeOver = () => {
    if (!openId) return;
    setOpenId(null);
    const back = returnFocus.current, over = closeBtn.current?.closest(".ops-drawer");
    if (back && document.contains(back) && !over?.contains(back) && back !== document.body) back.focus();
    else searchBox.current?.focus();
    returnFocus.current = null;
  };
  useEffect(() => { if (openId) closeBtn.current?.focus({ preventScroll: true }); }, [openId]);
  const pendingOpen = useRef(initialOpen);
  useEffect(() => {
    if (loaded && pendingOpen.current) {
      const id = pendingOpen.current;
      pendingOpen.current = null;
      if (rows.some(r => r.id === id)) openOver(id);
    }
  }, [loaded]);
  useEffect(() => { if (openId && !rows.some(r => r.id === openId)) setOpenId(null); }, [rows, openId]);
  useEffect(() => {
    if (!openId) return;
    const onKey = e => { if (e.key === "Escape" && !manualOpen && !e.closedASelect && !anySelectOpen()) closeOver(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openId, manualOpen]);

  const viewAll = value => {
    setOpenId(null);
    returnFocus.current = null;
    setScope("all");
    setJf({ordered: "", vclass: "", state: ""});
    setSelectedStages([]);
    setSortKey("created_at");
    setSortDir(-1);
    setPage(0);
    setQ(value);
  };

  const mapJobs = useMemo(
    () => list.filter(r => !isClosed(r)).map(r => ({
      id: r.id,
      ref: r.ref,
      vehicle: vehicle(r),
      status: r.status,
      label: (STATUS[r.status] || [])[1] || r.status,
      city: place(r.form),
      form: r.form,
    })),
    [list, vehicle]
  );

  return (
    <>
      <div className="pad greet ops-head">
        <div className="ops-head-left">
          <h1>Orders</h1>
          <span className="viewseg ops-scope-seg" id="scopeSwitch" role="group" aria-label="Order queue">
            {[["open", "Active"], ["closed", "Closed"], ["all", "All"]].map(([k, lbl]) => (
              <button key={k} type="button" data-scope={k} className={scope === k ? "on" : ""} aria-pressed={scope === k} onClick={() => changeScope(k)}>
                {lbl}
              </button>
            ))}
          </span>
        </div>
        <div className="ops-head-right">
          <div className={`intake-inline${syncing ? " syncing" : ""}`} id="websiteSyncStatus">
            <span className="intake-dot" aria-hidden="true" />
            <span className="intake-txt">{syncedAt}</span>
            <ActionTip label="Website intake synced">
              <button
                type="button"
                className="intake-ref-btn"
                id="websiteSyncBtn"
                aria-label="Website intake synced — check for new website orders"
                onClick={e => { e.currentTarget.blur(); triggerSync(); }}
              >
                <RefreshCw size={13} strokeWidth={2.1} className={syncing ? "spin-ico" : ""} />
              </button>
            </ActionTip>
          </div>
          <span className="viewseg" id="viewSwitch" role="group" aria-label="View mode">
            <button type="button" id="viewList" className={onMap ? "" : "on"} aria-pressed={!onMap} onClick={() => pickView("list")}>List</button>
            <button type="button" id="viewMap" className={onMap ? "on" : ""} aria-pressed={onMap} onClick={() => pickView("map")}>Map</button>
          </span>
          <button
            type="button"
            className="btn primary ops-add-btn"
            id="addManualOrderBtn"
            onClick={() => setManualOpen(true)}
          >
            <Plus size={15} strokeWidth={2.2} />
            <span>Add completed order</span>
          </button>
        </div>
      </div>

      <div className="pad">
        <div className="ops-row2">
          <div className={`search ops-search ops-search-pill${q ? " has-val" : ""}`}>
            <Icon name="search" size={14} />
            <input
              type="search"
              id="opsSearch"
              ref={searchBox}
              placeholder="Search VIN, ID, vehicle, client…"
              autoComplete="off"
              value={q}
              onChange={e => { setQ(e.target.value); setPage(0); }}
            />
            {q ? (
              <button
                type="button"
                className="ops-search-clear"
                id="opsSearchClear"
                aria-label="Clear search"
                onClick={() => { setQ(""); setPage(0); searchBox.current?.focus(); }}
              >
                <X size={13} strokeWidth={2.4} />
              </button>
            ) : null}
          </div>

          <span className="ops-row2-div" aria-hidden="true" />

          <div className="ops-stage-pills" id="statusChips" role="group" aria-label="Filter by status">
            <button
              type="button"
              className={`sp-pill sp-all${activeStagesCount === 0 ? " on" : ""}`}
              data-status="all"
              aria-pressed={activeStagesCount === 0}
              disabled={!loaded}
              onClick={() => toggleStage("")}
            >
              <span>All</span>
              <span className="sp-n">{loaded ? counts.all || 0 : ""}</span>
            </button>
            {visibleStages.map(st => {
              const [pillCls, label] = STATUS[st] || ["st-canceled", st];
              const active = selectedStages.includes(st);
              return (
                <button
                  key={st}
                  type="button"
                  className={`sp-pill sp-st ${pillCls}${active ? " on" : ""}`}
                  data-status={st}
                  aria-pressed={active}
                  disabled={!loaded}
                  onClick={() => toggleStage(st)}
                >
                  <span>{label}</span>
                  <span className="sp-n">{loaded ? counts[st] || 0 : ""}</span>
                </button>
              );
            })}
          </div>

          <div className="ops-row2-right">
            <div className="ops-flt-wrap" ref={filtersWrapRef}>
              <button
                type="button"
                id="opsFiltersBtn"
                className={`btn sm ops-pill-btn${popoverFilterCount > 0 ? " has-active" : ""}`}
                aria-haspopup="dialog"
                aria-expanded={filtersMenuOpen ? "true" : "false"}
                onClick={() => { setFiltersMenuOpen(o => !o); setColsMenuOpen(false); }}
              >
                <SlidersHorizontal size={14} strokeWidth={2} />
                <span>Filters</span>
                {popoverFilterCount > 0 ? <span className="ops-flt-num" id="opsFiltersCount">{popoverFilterCount}</span> : null}
              </button>
              {filtersMenuOpen ? (
                <div className="ops-flt-pop" id="opsFiltersMenu" role="dialog" aria-label="Filter orders">
                  <div className="ops-cols-head">
                    <b>Filter orders</b>
                    <button
                      type="button"
                      className={`ops-flt-reset${popoverFilterCount > 0 ? " is-active" : ""}`}
                      id="opsFiltersReset"
                      disabled={popoverFilterCount === 0}
                      onClick={resetPopoverFilters}
                    >
                      Reset filters
                    </button>
                  </div>
                  <div className="ops-flt-fields">
                    <div className="ops-flt-field">
                      <span>Ordered by</span>
                      <CSelect id="fltOrderedBy" className={`fsel${jf.ordered ? " on" : ""}`} label="Ordered by" options={orderedOpts} value={jf.ordered} onChange={v => setJ("ordered", v)} />
                    </div>
                    <div className="ops-flt-field">
                      <span>Class</span>
                      <CSelect id="fltVclass" className={`fsel${jf.vclass ? " on" : ""}`} label="Vehicle Class" options={classOpts} value={jf.vclass} onChange={v => setJ("vclass", v)} />
                    </div>
                    <div className="ops-flt-field">
                      <span>State</span>
                      <CSelect id="fltState" className={`fsel${jf.state ? " on" : ""}`} label="State" options={stateOpts} value={jf.state} onChange={v => setJ("state", v)} />
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            {!onMap ? (
              <div className="ops-cols-wrap" ref={colsWrapRef}>
                <button
                  type="button"
                  id="opsColumnsBtn"
                  className={`btn sm ops-pill-btn${hiddenColsCount > 0 ? " has-active" : ""}`}
                  aria-haspopup="menu"
                  aria-expanded={colsMenuOpen ? "true" : "false"}
                  onClick={() => { setColsMenuOpen(o => !o); setFiltersMenuOpen(false); }}
                >
                  <Columns3 size={14} strokeWidth={2} />
                  <span>Columns</span>
                  {hiddenColsCount > 0 ? <em className="ops-cols-badge">{`${activeCols.length}/${COLS.length}`}</em> : null}
                </button>
                {colsMenuOpen ? (
                  <div className="ops-cols-pop" id="opsColumnsMenu" role="menu">
                    <div className="ops-cols-head">
                      <b>Show columns</b>
                      <button type="button" className="linkbtn ops-cols-reset" id="opsColsReset" onClick={resetCols}>Reset default</button>
                    </div>
                    <div className="ops-cols-list">
                      {COLS.map(([k, lbl]) => {
                        const locked = LOCKED_COLS.has(k);
                        const checked = showCol(k);
                        return (
                          <label key={k} className={`ops-col-opt${locked ? " locked" : ""}`}>
                            <input
                              type="checkbox"
                              data-col-toggle={k}
                              checked={checked}
                              disabled={locked}
                              onChange={() => toggleCol(k)}
                            />
                            <span>{lbl}</span>
                            {locked ? <small>Locked</small> : null}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {activeFilterChips.length > 0 ? (
          <div className="ops-active-chips" id="activeFilterChips" role="status" aria-label="Active filters">
            {activeFilterChips.map(ch => (
              <span key={ch.key} className="ops-fchip" data-filter-chip={ch.key}>
                <span>{ch.label}</span>
                <button
                  type="button"
                  className="ops-fchip-x"
                  aria-label={`Remove ${ch.label}`}
                  onClick={() => setJ(ch.key, "")}
                >
                  <X size={12} strokeWidth={2.4} />
                </button>
              </span>
            ))}
            <button type="button" className="ops-fchips-clear" id="opsClearFilters" onClick={resetPopoverFilters}>
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      {onMap ? (
        loaded ? (
          <Suspense fallback={<div className="opsmap loading" aria-busy="true" />}>
            <OpsMap
              jobs={mapJobs}
              openId={openId}
              panelOpen={!!openId}
              viewRef={mapView}
              onOpen={openOver}
              onEmptyClick={closeOver}
              onShowList={() => pickView("list")}
              emptyText={scope === "closed" ? "Switch to Active or All to view active inspections on the map" : (scopePool.length ? "Nothing matches" : "No active inspections")}
              onClearFilters={scope === "closed" ? () => changeScope("open") : (scopePool.length && anyFilter ? clearAll : null)}
            />
          </Suspense>
        ) : <div className="opsmap loading" aria-busy="true" />
      ) : (
        <div className="pad ops-table-outer">
          <div className="ops-card">
            <div className="ops-table-scroll">
              {!loaded ? (
                <SkelRows n={6} heads={COLS.map(([, t]) => t)} />
              ) : !list.length ? (
                <div className="empty">
                  <b>{scopePool.length ? "Nothing matches" : "No orders in this view"}</b>
                  {scopePool.length ? "Try clearing or adjusting your active filters." : "Requests arrive from the client portal, website intake, or + Add completed order."}
                </div>
              ) : (
                <table className="board ops-board">
                  <thead>
                    <tr>
                      {activeCols.map(([k, t]) => (
                        <th
                          key={k}
                          className={`sortable${sortKey === k ? " on" : ""}${k === "cost" ? " num-r" : ""}`}
                          aria-sort={sortKey === k ? (sortDir > 0 ? "ascending" : "descending") : "none"}
                          onClick={() => sortBy(k)}
                        >
                          <button type="button" className={`th-sort${k === "cost" ? " num-r" : ""}`}>
                            <span>{t}</span>
                            <span className={`sort-ico${sortKey === k ? " active" : ""}`} aria-hidden="true">
                              {sortKey === k ? (sortDir > 0 ? "▲" : "▼") : "⇅"}
                            </span>
                          </button>
                        </th>
                      ))}
                      <th className="chev-th" aria-hidden="true" />
                    </tr>
                  </thead>
                  <tbody>
                    {pg.slice.map(r => {
                      const f = r.form || {};
                      const [pillCls, label] = STATUS[r.status] || ["st-canceled", r.status];
                      const dup = isConsumer(r) && dups.has((f.email || "").toLowerCase())
                        ? <Icon name="warn" size={13} className="warnico" role="img" aria-label="Another request uses this email"><title>Another request uses this email</title></Icon>
                        : null;
                      const w = requester(r);
                      const hasReport = !!r.meta?.report?.id;
                      const shareUrl = hasReport ? shareUrlFor(r) : "";
                      const copied = copiedId === r.id;
                      const canceled = r.status === "canceled";
                      return (
                        <tr
                          key={r.id}
                          className={`row st-${r.status}${r.id === openId ? " on" : ""}`}
                          data-id={r.id}
                          onClick={() => openOver(r.id)}
                        >
                          <td className="jobcell">
                            <span className="mono ref-id">{r.ref}</span>
                            {f.customer_ref ? <span className="cref mono">{f.customer_ref}</span> : null}
                          </td>
                          {showCol("name") ? (
                            <td className="client-cell">
                              <Who name={w.name} email={w.sub} extra={dup} />
                            </td>
                          ) : null}
                          <td className="vehcell">
                            <div className="tx">
                              <b className="veh-title">{vehicle(r)}<ClassTag c={f.vehicle_class} /></b>
                              {f.vin ? (
                                <span className="vin-inline">
                                  <span className="mono">{f.vin}</span>
                                  <CopyVinBtn vin={f.vin} />
                                </span>
                              ) : null}
                            </div>
                          </td>
                          {showCol("where") ? (
                            <td className="sub where-cell">
                              <span className="where-wrap">
                                <span className="where-txt" title={fullAddressOf(f) || place(f)}>{place(f) || "—"}</span>
                                {mapsUrlFor(f) ? (
                                  <ActionTip label="Open in Google Maps">
                                    <a
                                      className="loc-map-btn"
                                      href={mapsUrlFor(f)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label="Open in Google Maps"
                                      onClick={e => { e.stopPropagation(); e.currentTarget.blur(); }}
                                    >
                                      <MapPin size={13} strokeWidth={2.1} />
                                    </a>
                                  </ActionTip>
                                ) : null}
                              </span>
                            </td>
                          ) : null}
                          <td className="status-cell">
                            <span className={`pill st-pill ${pillCls}`}>{label}</span>
                          </td>
                          {showCol("cost") ? (
                            <td className={`cost-cell${canceled ? " zero" : ""}`}>
                              {canceled ? (
                                <span className="cost-na">—</span>
                              ) : (() => {
                                const hasBoth = r.cost_cents != null && r.payout_cents != null;
                                const marginCents = hasBoth ? r.cost_cents - r.payout_cents : null;
                                const marginPct = hasBoth && r.cost_cents > 0 ? Math.round((marginCents / r.cost_cents) * 100) : null;
                                const mCls = marginPct == null ? "" : marginPct >= 25 ? "econ-good" : marginPct >= 15 ? "econ-warn" : "econ-bad";
                                return (
                                  <div className="cost-pair">
                                    <span className="econ-top">
                                      <b className="cost-client">{r.cost_cents != null ? dollars(r.cost_cents) : "—"}</b>
                                      <span className="econ-slash"> / </span>
                                      <span className="cost-payout">{r.payout_cents != null ? dollars(r.payout_cents) : "—"}</span>
                                    </span>
                                    {marginCents != null ? (
                                      <span className={`econ-margin ${mCls}`}>
                                        {`${marginCents >= 0 ? "+" : "-"}${dollars(Math.abs(marginCents))}${marginPct != null ? ` (${marginPct}%)` : ""}`}
                                      </span>
                                    ) : null}
                                  </div>
                                );
                              })()}
                            </td>
                          ) : null}
                          {showCol("report") ? (
                            <td className="rep-cell">
                              {hasReport ? (
                                <span className="rep-acts">
                                  <ActionTip label="View report">
                                    <button
                                      type="button"
                                      className="repbtn rep-view"
                                      data-rep-action="view"
                                      aria-label="View report"
                                      onClick={e => { e.preventDefault(); e.stopPropagation(); onOpenReport?.(r); }}
                                    >
                                      <Eye size={15} strokeWidth={1.9} />
                                    </button>
                                  </ActionTip>
                                  <ActionTip label="Open in new tab">
                                    <a
                                      className="repbtn rep-ext"
                                      data-rep-action="external"
                                      href={shareUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label="Open in new tab"
                                      onClick={e => { e.stopPropagation(); e.currentTarget.blur(); }}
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
                                      onClick={e => handleRowCopy(e, r)}
                                    >
                                      {copied ? <Check size={15} strokeWidth={2.2} /> : <Link2 size={15} strokeWidth={1.9} />}
                                    </button>
                                  </ActionTip>
                                </span>
                              ) : <span className="rep-dash" aria-label="No report yet">—</span>}
                            </td>
                          ) : null}
                          {showCol("created_at") ? (
                            <td className="sub req-cell" title={new Date(r.created_at).toLocaleString()}>
                              {(() => {
                                const sla = !isClosed(r) ? slaAgeInfo(r.created_at) : null;
                                return (
                                  <div className="subm-pair">
                                    <span className="subm-date">{shortDate(r.created_at)}</span>
                                    {sla ? <span className={`subm-sla ${sla.cls}`}>{sla.label}</span> : null}
                                  </div>
                                );
                              })()}
                            </td>
                          ) : null}
                          <td className="chev-cell" aria-hidden="true">
                            <span className="row-chev">›</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      <PageDock pg={onMap ? null : pg} rowSelector=".ops-board tbody tr.row" onChange={d => setPage(p => p + d)} />

      <JobPanel
        row={rows.find(r => r.id === shownId) || null}
        rows={rows}
        open={!!openId}
        closeRef={closeBtn}
        intent={intent}
        onClose={closeOver}
        onViewAll={viewAll}
        onOpenPortal={onOpenPortal}
        onOpenReport={onOpenReport}
      />

      <ManualOrderModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onCreated={created => {
          setManualOpen(false);
          setScope("open");
          setSelectedStages([]);
          openOver(created.id, true);
        }}
      />
    </>
  );
}
