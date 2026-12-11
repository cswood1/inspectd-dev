import React, { useEffect, useRef, useState } from "react";
import { usePlatform } from "./PlatformStore.jsx";
import { CSelect, ClassTag, PageDock } from "./ui.jsx";
import { Svg, I, STAGE, vehicleOf, whereOf, fmtWhen, openByVin, jobHref, Sk, SkelRows, useNotices, useLoaded } from "./portalUi.jsx";
import { refHay } from "./jobRef.js";
import { vinCheck, decodeVin } from "./vin.js";
import { matchAddresses, remoteAddresses } from "./addressSuggest.js";
import { readTable, writeTable } from "./xlsx.js";
import { VEHICLE_CLASSES, classifyInspection, classifyClass, typesFor, consumerTypeAllowed, CONSUMER_TYPE_RULE } from "./jobModel.js";

/*
 * The portal's job pages, ported from inspection-dashboard/ui/jobs-client: the Jobs list (client.js),
 * New inspection request (new.js), Upload a list (bulk.js) and one job (job.js). Every call goes to
 * the portal server in PlatformStore, which keeps the record exactly as Kavin's server would; the
 * console reads the same records.
 */

const paged = (list, page = 0, size = 25) => { const pages = Math.max(1, Math.ceil(list.length / size)); page = Math.min(Math.max(0, page), pages - 1);
  return {slice: list.slice(page * size, (page + 1) * size), page, pages, start: list.length ? page * size + 1 : 0, end: Math.min(list.length, (page + 1) * size), total: list.length}; };
const latency = () => new Promise(r => setTimeout(r, 350));   // a send takes a moment on the wire
const stay = (e, ctx, to) => { e.preventDefault(); e.stopPropagation(); ctx.navigate(to); };
const download = (bytes, type, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], {type})); a.download = name; a.click(); URL.revokeObjectURL(a.href); };

/* ---- Jobs: the workspace's requests, newest first, with where each one stands ---- */

export function Jobs({ ctx }){
  const { portal, rows: _ } = usePlatform();
  const loaded = useLoaded();
  const [raw, setRaw] = useState(""), [stage, setStage] = useState(""), [page, setPage] = useState(0);
  const q = raw.trim().toLowerCase();   // what is matched; the box keeps what was typed
  const list = loaded ? portal.listJobs() : null;
  const jobs = list ? list.requests.map(j => ({...j, stage: STAGE.key(j.stage)})) : [];
  const counts = list ? Object.fromEntries(list.stages.map(s => [s, jobs.filter(j => j.stage === s).length])) : {};
  const hay = j => [refHay(j.ref, j.customer_ref), vehicleOf(j.form), j.form.vin, whereOf(j.form), j.form.address, j.form.name, j.form.email, STAGE.of(j.stage).label].filter(Boolean).join(" ").toLowerCase();
  const shown = jobs.filter(j => (!stage || j.stage === stage) && (!q || hay(j).includes(q)));
  const pick = s => { setStage(s); setPage(0); };
  // the workspace's usual inspection type: a row names its type only when it differs
  let table, pg = null;
  if (!list) table = <SkelRows n={4} cols={6} />;
    else if (!jobs.length) table = <div className="placeholder inset"><b>No requests yet</b>Tell us where the car is and what you need; we find a mobile inspector and keep you posted here.<div style={{ marginTop: 14 }}><button className="btn primary" id="firstJob" onClick={() => ctx.navigate("/jobs/new")}>New inspection</button></div></div>;
  else if (!shown.length) table = <div className="placeholder inset"><b>No inspections match</b>{`${q ? `Nothing matches "${q}"` : `No ${STAGE.of(stage).label.toLowerCase()} inspections`}${stage || q ? ". " : ""}`}
    {stage || q ? <a href="#" id="jclear" onClick={e => { e.preventDefault(); setRaw(""); setStage(""); setPage(0); }}>Show all</a> : null}</div>;
  else {
    pg = paged(shown, page);
    table = (
      <div className="tablewrap listgap"><table className="rtable"><thead><tr><th>Inspection</th><th>Vehicle</th><th>Where</th><th>Status</th><th>Report</th><th>Requested</th></tr></thead><tbody>
        {pg.slice.map(j => (
          <tr key={j.id} className="row" data-ref={j.ref} onClick={() => ctx.navigate(jobHref(j))}>
            <td className="jobref"><span className="mono">{j.ref}</span>{j.customer_ref ? <span className="cref mono">{j.customer_ref}</span> : null}</td>
            <td><div className="who"><span className="tx"><b>{vehicleOf(j.form)}<ClassTag c={j.form.vehicle_class} /></b>
              <span className="mono">{j.form.vin}</span></span></div></td>
            <td className="sub">{whereOf(j.form)}</td><td><span className={`pill ${STAGE.of(j.stage).pill}`}>{STAGE.of(j.stage).label}</span></td>
            <td>{j.report ? <a className="repbtn" href={`/reports/${j.report.id}`} aria-label="Open report" title="Open report" onClick={e => stay(e, ctx, `/reports/${j.report.id}`)}><Svg src={I.reports} /></a> : null}</td><td className="sub">{fmtWhen(j.created_at)}</td>
          </tr>))}
      </tbody></table></div>
    );
  }
  return (<>
    <section className="pad"><div className="greet"><div className="gt"><h1>Inspections</h1></div>
      <div className="actions"><a className="btn" id="bulkLink" href="/jobs/bulk" onClick={e => stay(e, ctx, "/jobs/bulk")}>Upload a list</a></div></div>
      <div className="toolbar"><div className="search"><Svg src={I.search} /><input id="jq" placeholder="Search reference, VIN, vehicle, city or contact" autoComplete="off" aria-label="Search inspections"
        value={raw} onChange={e => { setRaw(e.target.value); setPage(0); }} /></div>
        <div className="filters" id="jf" role="group" aria-label="Filter by status">{list && jobs.length ? ["", ...list.stages].map(s => (
          <button key={s || "all"} type="button" className={`fbtn ${stage === s ? "on" : ""}`} data-s={s} onClick={() => pick(s)}>{s ? `${STAGE.of(s).label} ` : "All"}{s ? <span className="n">{counts[s]}</span> : null}</button>)) : null}</div></div></section>
    <div id="jobsTable">{table}</div>
    <PageDock pg={pg && pg.pages > 1 ? pg : null} rowSelector="#jobsTable tbody tr.row" onChange={d => setPage(pg.page + d)} />
  </>);
}

/* ---- New inspection request ---- */


export function NewJob({ ctx }){
  const { portal } = usePlatform();
  const { notify, progressToast, ask } = useNotices();
  const me = portal.me(), open = openByVin(portal.listJobs().requests);   // to notice a second request for the same car
  const form = useRef(null), vinEl = useRef(null), addrBox = useRef(null), lastLookup = useRef(""), decodeGen = useRef(0), addrTimer = useRef(0), addrAbort = useRef(null);
  const orderedBy = me.account?.type || "consumer";
  const [vclass, setVclass] = useState("standard");
  const [bad, setBad] = useState(new Set()), [vinState, setVinState] = useState({cls: "", hint: "", hintCls: "hint", pill: "idle"});
  const [err, setErr] = useState(""), [sending, setSending] = useState(false), [ready, setReady] = useState(false);
  const [addr, setAddr] = useState({open: false, items: [], hi: 0});
  const field = id => form.current?.querySelector("#" + id);
  useEffect(() => { field("vin")?.focus(); }, []);
  useEffect(() => {
    const onDoc = e => { if (!addrBox.current?.contains(e.target)) setAddr(a => a.open ? {...a, open: false} : a); };
    document.addEventListener("pointerdown", onDoc);
    return () => { document.removeEventListener("pointerdown", onDoc); clearTimeout(addrTimer.current); addrAbort.current?.abort(); };
  }, []);
  const refreshReady = () => {
    const need = ["address", "city", "state", "zip", "name", "phone"];
    const vinOk = vinCheck(field("vin")?.value || "").ok;
    setReady(vinOk && need.every(id => (field(id)?.value || "").trim()) && (field("phone")?.value || "").replace(/\D/g, "").length >= 7 && /^\d{5}(-\d{4})?$/.test((field("zip")?.value || "").trim()));
  };
  const dupNote = vin => { const d = open[vin]; if (!d) return false;
    setVinState(s => ({...s, hint: <>{"Already requested as "}<a href={jobHref(d)} onClick={e => stay(e, ctx, jobHref(d))}>{d.ref}</a>{` · ${STAGE.of(d.stage).label}`}</>, hintCls: "hint warn"})); return true; };
  const applyDecode = (d) => {
    if (!d?.valid) return false;
    for (const k of ["year", "make", "model"]) if (d[k]) field(k).value = d[k];
    if (d.vehicle_class) setVclass(d.vehicle_class);
    const complete = ["year", "make", "model"].every(k => (field(k)?.value || "").trim()) && d.vehicle_class;
    setVinState(s => ({...s, cls: complete ? "mono good" : "mono", hint: "", hintCls: "hint", pill: complete ? "ok" : "idle"}));
    return complete;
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
    const v = vinEl.current.value.trim();
    if (v.replace(/[\s-]/g, "").length < 17) { lastLookup.current = ""; setVinState({cls: "mono", hint: "", hintCls: "hint", pill: "idle"}); return; }
    decodeNow(v);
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
  const submit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form.current).entries());
    const phrase = (data.inspection_phrase || "").trim();
    delete data.inspection_phrase;
    const hit = phrase ? (classifyInspection(phrase, "", orderedBy) || classifyInspection(phrase.replace(/\b(standard|inspection|request)\b/gi, " "), "", orderedBy)) : null;
    if (hit && (hit.inspection_type !== "consumer" || consumerTypeAllowed(orderedBy))) {
      data.inspection_type = hit.inspection_type; data.inspection_subtype = hit.inspection_subtype || "";
    } else {
      data.inspection_type = ""; data.inspection_subtype = "";
      if (phrase) data.notes = [`Inspection type: ${phrase}`, data.notes].filter(Boolean).join("\n");
    }
    data.vehicle_class = vclass;
    data.state = (data.state || "").toUpperCase();
    const specific = (data.specific_requests || "").trim();
    if (specific) data.notes = [`Specific requests: ${specific}`, (data.notes || "").trim()].filter(Boolean).join("\n");
    const missing = ["address", "city", "state", "zip", "name", "phone"].filter(k => !(data[k] || "").trim() || (k === "zip" && !/^\d{5}(-\d{4})?$/.test(data.zip.trim())) || (k === "phone" && data.phone.replace(/\D/g, "").length < 7));
    if ((data.email || "").trim() && !data.email.includes("@")) missing.push("email");
    const vinRes = vinCheck(data.vin);
    if (!vinRes.ok) missing.unshift("vin");
    setBad(new Set(missing));
    if (!vinRes.ok) { setVinState({cls: "mono bad", hint: vinRes.reason, hintCls: "hint warn", pill: "idle"}); setErr(vinRes.vin ? "Fix the VIN before sending." : "Enter the VIN before sending."); vinEl.current.focus(); return; }
    data.vin = vinRes.vin;
    if (missing.length) { setErr("Please fill in the highlighted fields."); field(missing[0]).focus(); return; }
    const dup = data.vin ? open[data.vin] : null;
    if (dup && !await ask({title: "This car already has an open request", text: `${vehicleOf(dup.form)} · ${dup.ref} is ${STAGE.of(dup.stage).label}. Create another request for the same VIN anyway?`, ok: "Create anyway", cancel: "Go back"})) { dupNote(data.vin); vinEl.current.focus(); return; }
    setErr(""); setSending(true);
    const toast = progressToast("Sending your request", "Creating the inspection");
    try {
      await latency();
      const r = portal.createJob(data);
      toast.done("blue", "Request sent", `${r.ref} · Submitted`, 6000);
      ctx.refreshCounts(); ctx.navigate(jobHref(r));
    } catch (e2) { toast.done("red", "Could not send", e2.message, 8000); setErr(e2.message); setSending(false); }
  };
  const cls = (id, base = "") => [base, bad.has(id) ? "bad" : ""].filter(Boolean).join(" ") || undefined;
  return (
    <section className="pad"><div className="narrow wide"><div className="greet"><div className="gt"><h1>New inspection request</h1></div>
      <div className="actions"><a className="btn" href="/jobs/bulk" onClick={e => stay(e, ctx, "/jobs/bulk")}>Bulk request? Upload a list</a><button className="btn" id="cancelJob" onClick={() => ctx.navigate("/jobs")}>Cancel</button></div></div>
      <form className="reqform" id="jobForm" noValidate ref={form} onSubmit={submit} onInput={refreshReady}><div className="fsgrid">
        <section className="fs span2"><div className="fsh"><div><h2>Vehicle</h2></div></div><div className="grid6">
          <div className="f c6"><label htmlFor="vin">VIN <span className={`vinpill ${vinState.pill === "ok" ? "ok" : vinState.pill === "busy" ? "busy" : ""}`} id="vinDecode">{vinState.pill === "ok" ? "✓ VIN decoded" : vinState.pill === "busy" ? <><i className="spin" aria-hidden="true"></i> Decoding…</> : "VIN decode"}</span></label><input id="vin" name="vin" ref={vinEl} className={cls("vin", vinState.cls || "mono")} maxLength="20" placeholder="17 characters" autoComplete="off" spellCheck="false" required aria-required="true"
            onInput={onVinInput} /><small className={vinState.hintCls} id="vinHint">{vinState.hint}</small></div>
          <div className="f c1"><label htmlFor="year">Year</label><input id="year" name="year" inputMode="numeric" placeholder="2019" /></div>
          <div className="f c2"><label htmlFor="make">Make</label><input id="make" name="make" placeholder="Honda" /></div>
          <div className="f c3"><label htmlFor="model">Model</label><input id="model" name="model" placeholder="Civic" /></div>
          <div className="f c3"><label htmlFor="vehicle_class">Vehicle class <i>affects inspector selection and the price</i></label><CSelect value={vclass} onChange={setVclass} options={VEHICLE_CLASSES.map(([value, label]) => ({value, label}))} /></div>
        </div></section>
        <section className="fs span2"><div className="fsh"><div><h2>Inspection details</h2></div></div><div className="grid6">
          <div className="f c6"><label htmlFor="inspection_phrase">Inspection type <i>optional</i></label><input id="inspection_phrase" name="inspection_phrase" placeholder="Standard pre-purchase inspection" autoComplete="off" /></div>
          <div className="f c6"><label htmlFor="specific_requests">Specific requests <i>optional</i></label><textarea id="specific_requests" name="specific_requests" className="short" rows={2} placeholder="e.g., Check transmission shifting, smoke smell, brake wear, or undercarriage rust"></textarea></div>
          <div className="f c6"><label htmlFor="customer_ref">Your reference <i>optional</i></label><input id="customer_ref" name="customer_ref" maxLength="40" placeholder="Unit number, stock number, etc." autoComplete="off" /></div>
        </div></section>
        <section className="fs span2"><div className="fsh"><div><h2>Location</h2><p>Address of vehicle location</p></div></div><div className="grid6">
          <div className="f c6 addr" ref={addrBox}><label htmlFor="address">Street address</label><input id="address" name="address" className={cls("address")} autoComplete="off" placeholder="1200 Congress Ave" required role="combobox" aria-autocomplete="list" aria-expanded={addr.open} aria-controls="addrSuggest"
            onInput={onAddress} onKeyDown={onAddressKey} />
            {addr.open && addr.items.length ? <ul className="addrsug" id="addrSuggest" role="listbox">{addr.items.map((s, i) => <li key={`${s.address}|${s.zip}|${i}`}><button type="button" role="option" aria-selected={i === addr.hi} className={i === addr.hi ? "on" : ""} onMouseDown={e => { e.preventDefault(); pickAddress(s); }}><b>{s.address}</b><span>{`${s.city}, ${s.state}${s.zip ? ` ${s.zip}` : ""}`}</span></button></li>)}</ul> : null}</div>
          <div className="f c3"><label htmlFor="city">City</label><input id="city" name="city" className={cls("city")} required /></div>
          <div className="f c1"><label htmlFor="state">State</label><input id="state" name="state" className={cls("state")} maxLength="2" placeholder="TX" required /></div>
          <div className="f c2"><label htmlFor="zip">ZIP</label><input id="zip" name="zip" className={cls("zip")} inputMode="numeric" maxLength="10" placeholder="78701" required /></div>
          <div className="f c6"><label htmlFor="notes">Anything the inspector should know <i>optional</i></label><textarea id="notes" name="notes" placeholder="Seller only allows weekends, car does not start, keys at the front desk, etc."></textarea></div>
        </div></section>
        <section className="fs span2"><div className="fsh"><div><h2>On-site contact</h2><p>Who we call to get access to the vehicle and confirm inspection timing.</p></div></div><div className="grid6">
          <div className="f c6"><label htmlFor="name">Name</label><input id="name" name="name" className={cls("name")} autoComplete="name" required defaultValue={me.user?.name || ""} /></div>
          <div className="f c3"><label htmlFor="phone">Phone</label><input id="phone" name="phone" className={cls("phone")} type="tel" autoComplete="tel" placeholder="(512) 555-0100" required /></div>
          <div className="f c3"><label htmlFor="email">Email <i>optional</i></label><input id="email" name="email" className={cls("email")} type="email" autoComplete="email" /></div>
        </div></section>
      </div>
        <div className="formfoot"><button className="btn primary" type="submit" id="submitJob" disabled={sending || !ready}>{sending ? <><span className="spin" aria-hidden="true"></span> Sending</> : "Send request"}</button><span className="err" id="jobErr">{err}</span></div>
      </form></div></section>
  );
}

/* ---- Upload a list: many requests at once, from a CSV, an Excel file or pasted rows ---- */

// "reference" is the customer's own (a unit number, stock number or PO), kept as customer_ref ("Your reference")
export const COLUMNS = ["year", "make", "model", "vin", "vehicle_class", "inspection_type", "inspection_subtype", "address", "city", "state", "zip", "notes", "name", "email", "phone", "reference"];
const EXAMPLE_ROWS = [
  ["2019", "Honda", "Civic", "1HGCM82633A004352", "standard", "consumer", "pre-purchase", "1200 Congress Ave", "Austin", "TX", "78701", "", "", "", "", ""],
  ["2023", "Tesla", "Model 3", "", "ev", "condition", "lease-return", "4500 N Lamar Blvd", "Austin", "TX", "78756", "Keys at the front desk", "", "", "", "Unit 4471"],
  ["2017", "Ford", "F-150", "", "standard", "arbitration", "", "201 E Main St", "Round Rock", "TX", "78664", "", "", "", "", "PO 88120"],
];
const ZIP = /^\d{5}(-\d{4})?$/;
// other names a column goes by; "designation" is the old name of vehicle_class, so older lists still import
const ALIAS = {type: "inspection_type", inspection: "inspection_type", subtype: "inspection_subtype", "inspection subtype": "inspection_subtype",
  class: "vehicle_class", "vehicle class": "vehicle_class", designation: "vehicle_class", category: "vehicle_class", tier: "vehicle_class", street: "address", postal: "zip", zipcode: "zip", note: "notes", contact: "name", tel: "phone", telephone: "phone", "vin number": "vin",
  "your reference": "reference", "customer reference": "reference", ref: "reference", unit: "reference", "unit number": "reference", "unit #": "reference",
  stock: "reference", "stock number": "reference", "stock #": "reference", po: "reference", "po number": "reference", "po #": "reference"};
// the type and class columns take the new values, and the old ones as aliases (jobModel.classifyInspection, classifyClass)
const typeHelp = orderedBy => typesFor(orderedBy).map(([k, , subs]) => subs.length ? `${k} (${subs.map(([s]) => s).join(", ")})` : k).join(", ");
const CLASS_HELP = VEHICLE_CLASSES.map(([k]) => k).join(", ");
const MAX = 200;
// a small CSV reader: quotes, escaped quotes, commas or tabs, CR/LF line ends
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
const normHead = h => { const k = h.trim().toLowerCase().replace(/[\s-]+/g, "_"), c = COLUMNS.includes(k) ? k : (ALIAS[k.replace(/_/g, " ")] || ALIAS[k] || null);
  return c === "reference" ? "customer_ref" : c; };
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
  const me = portal.me(), open = openByVin(portal.listJobs().requests);   // to notice cars that already have an open job
  const orderedBy = me.account?.type || "consumer";
  const [rows, setRows] = useState([]), [unknown, setUnknown] = useState([]), [serverErrors, setServerErrors] = useState([]);
  const [contact, setContact] = useState({name: me.user?.name || "", email: me.user?.email || "", phone: ""});
  const [note, setNote] = useState(null), [bulkErr, setBulkErr] = useState(""), [sending, setSending] = useState(false), [drag, setDrag] = useState(false);
  const text = useRef(null);
  // what each row needs before it can go, and which rows are left out of the send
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
      if (/\.xlsx?$/i.test(f.name)) load(await readTable(await f.arrayBuffer()), f.name);   // Kavin's server unpacks Excel; here it is read in the page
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
      toast.done(skipped ? "amber" : "blue", `${r.count} request${r.count === 1 ? "" : "s"} sent${skipped ? `, ${skipped} skipped` : ""}`,
        skipped ? `${skipped} row${skipped === 1 ? " was" : "s were"} not sent (invalid VIN, unknown type, or already requested). Fix ${skipped === 1 ? "it" : "them"} below and send again.` : "We are finding mobile inspectors for each car. Follow them on the Inspections page.", 8000);
      ctx.refreshCounts();
      setRows(left); setServerErrors([]); setSending(false);   // sent rows never get offered twice; the skipped ones stay here to be fixed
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
          <b>Drop an Excel or CSV file here, or click to choose</b><span>{`Columns: ${COLUMNS.join(", ")}. Street address, city, state and ZIP are required, and so is an on-site contact (name, email, phone: per row, or once for the whole list below). Everything else is optional. Inspection type, with its subtype: ${typeHelp(orderedBy)}; a subtype on its own also works, and blank means consumer pre-purchase. Vehicle class: standard (default), ev, exotic. Older lists with the previous type names or a designation column still import.`}</span></label>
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

/* ---- one job: its status, its references and its report ---- */

const ORDER = ["new", "dispatching", "claimed", "complete"];
const CANCELABLE = ["new", "dispatching"];   // once a job is Claimed, canceling goes through Inspectd

export function Job({ id, ctx }){
  const { portal, rows: _ } = usePlatform();
  const { notify, ask } = useNotices();
  const loaded = useLoaded();
  const [canceling, setCanceling] = useState(false);
  const told = useRef(false);
  let j = null, error = null;
  if (loaded) { try { j = portal.getJob(id); j.stage = STAGE.key(j.stage); } catch (e) { error = e; } }
  useEffect(() => { if (error && !told.current) { told.current = true; notify("Could not open this request", error.message, "red", 6000); } });
  const cancel = async () => {
    const why = await ask({title: "Cancel this inspection request?", text: `${vehicleOf(j.form)} · ${j.ref} will not be dispatched. This cannot be undone.`,
                           input: {label: "Reason (optional)", placeholder: "For example: car sold"}, ok: "Cancel request", cancel: "Keep it", danger: true});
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
      <div className="cards" id="jobSteps">{ORDER.map(s => <div key={s} className="card"><Sk w={60} h={10} /><Sk w={120} h={16} /><Sk w={150} h={11} /></div>)}</div>
      <div className="facts" id="jobFacts">{Array.from({length: 5}, (_, i) => <div key={i}><Sk w={56} h={9} /><Sk w={96} h={14} /></div>)}</div>
      <div className="cols2" id="jobCols"></div></section>
  );
  const f = j.form, canceled = j.stage === "canceled", idx = canceled ? -1 : Math.max(0, ORDER.indexOf(j.stage));
  const reached = Object.fromEntries((j.history || []).map(h => [STAGE.key(h.stage), h.at]));   // when each status was reached
  const updated = fmtWhen(j.updated_at), requested = fmtWhen(j.created_at);
  // our reference, with the customer's own beside it; no internal id anywhere
  const facts = [["Reference", j.ref, "mono"], ["Your reference", j.customer_ref, "mono"], ["Inspection", STAGE.type(f)], ["Vehicle class", STAGE.vclass(f.vehicle_class)],
    ["Location", [f.address, f.city, f.state, f.zip].filter(Boolean).join(", ")], ["VIN", f.vin, "mono"], ["Contact", [f.name, f.phone].filter(Boolean).join(" · ")],
    ["Requested", requested], ["Updated", updated !== requested ? updated : ""]].filter(([, v]) => v);
  const rep = canceled ? null : j.report, ink = {color: "var(--ink)"};
  // the status cards carry the four names and when each was reached; no descriptions (docs/platform/decisions.md, "Job statuses").
  // No planned date: the provider's proposed day stays in the Operations console.
  return (
    <section className="pad jobpage">
      {head(vehicleOf(f),
        CANCELABLE.includes(j.stage) ? <button className="btn sm danger" id="cancelJob" disabled={canceling} onClick={cancel}>{canceling ? "Cancelling" : "Cancel request"}</button> : null)}
      <div className="cards" id="jobSteps">{canceled
        ? <div className="card on"><div className="t">{fmtWhen(reached.canceled || j.updated_at)}</div><div className="d st">Canceled</div>{j.canceled?.reason ? <div className="d">{j.canceled.reason}</div> : null}</div>
        : ORDER.map((s, i) => { const at = reached[s]; return (
            <div key={s} className={`card ${i === idx ? "on" : ""}${i > idx ? " later" : ""}`} data-stage={s}><div className="t">{i <= idx || idx === 3 ? `${i < idx || idx === 3 ? "Done" : "Now"}${at ? ` · ${fmtWhen(at)}` : ""}` : "\u00a0"}</div>
              <div className="d st">{STAGE.of(s).label}</div></div>); })}</div>
      <div className="facts" id="jobFacts">{facts.map(([k, v, c]) => <div key={k}><small>{k}</small><span className={c || ""}>{v}</span></div>)}</div>
      <div className="cols2" id="jobCols">
        {canceled ? null : <div className="kv" id="jobReport"><h3>Report</h3><div className="none" style={rep ? ink : undefined}>{rep
          ? <><b>Ready</b>{` · ${fmtWhen(rep.at)}`}<div style={{ marginTop: 10 }}><a className="btn primary" href={`/reports/${rep.id}`} onClick={e => stay(e, ctx, `/reports/${rep.id}`)}>Open the report</a></div></>
          : "No report yet"}</div></div>}
        {f.notes ? <div className="kv"><h3>Your notes</h3><div className="none" style={ink}>{f.notes}</div></div> : null}
      </div>
    </section>
  );
}
