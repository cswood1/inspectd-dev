import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Sliders, Send, Sparkles, Car, StickyNote, Eye, Check, Upload, ExternalLink, FileText, X, MessageSquarePlus, ChevronDown, ChevronUp, UserCheck, Smartphone,
} from "lucide-react";
import { usePlatform } from "./PlatformStore.jsx";
import { inspectLink } from "./seed.js";
import { fmt, useJobVehicle, isClosed, Icon, ClassTag, CSelect, useToast, useAsk, PaneCtx } from "./ui.jsx";
import {
  inspectionLabel, classLabel, dollars, plannedLabel, isConsumer, orderedByOf, orderedByLabel,
  STATUSES, STATUS_LABELS, UNIFIED_STATUS_THEME,
} from "./jobModel.js";
import { CopyVinBtn, ActionTip } from "./portalUi.jsx";
import { VINSIGHT_SCOPE_ITEMS, resolvePrismQaPolicy } from "./workspaceConfig.js";
import { shopKey, computeDispatchScore } from "./derive.js";
import { activityOf } from "./activity.js";

/*
 * Full-Lifecycle Ops Order Drawer (V1 Light Mode):
 * 4px status-colored top bar, #F8FAFC header with Copy VIN, #EEF2F6 scrollable body with crisp #FFFFFF cards:
 *  1. Ops Control Card (6-stage manual status selector + editable Client Cost / Inspector Payout + live Gross Margin)
 *  2. Dispatch & Call-Sheet Card (Find providers + Contacted/Booked checkboxes + explicit Payout confirmation + open job link)
 *  3. Prism QA & Report Delivery Gate Card (live processing phase badge + Report URL + Upload/Replace PDF + Review report + Approve & send)
 *  4. Full Client Order Context Card (service tier, excluded scope, listing URL, reference photos, Ice-Blue callouts for notes/requests/instructions)
 *  5. Internal Ops Notes & Chronological Activity Card
 */

export const requester = r => !isConsumer(r) && r.org
  ? {name: r.org.name, sub: r.form.email, business: true}
  : {name: r.form.name, sub: r.form.email, business: false};

const orderedByText = r => {
  const k = orderedByOf(r), label = orderedByLabel(k);
  return k === "consumer" || !r.org ? label : `${label} · ${r.org.name}${r.partner ? ", through its embed" : ""}`;
};
const money = c => "$" + ((c || 0) / 100).toFixed(2);
const centsToInput = c => c != null && Number.isFinite(c) ? (c / 100).toFixed(2) : "";
const place = f => [f?.city, (f?.state || "").toUpperCase()].filter(Boolean).join(", ");
const site = u => (u || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "");
const stay = e => e.preventDefault();
const TOP = 5;

const SCOPE_LABELS = Object.fromEntries(VINSIGHT_SCOPE_ITEMS.map(x => [x.id, x.label]));

function phaseInfo(r){
  const deliv = r.meta?.report_delivery;
  const proc = r.meta?.report_processing;
  if (deliv?.status === "delivered" || deliv?.status === "sent" || r.status === "complete") {
    return {label: "Delivered", cls: "phase-delivered"};
  }
  if (proc?.phase === "uploading") return {label: "Uploading", cls: "phase-uploading"};
  if (proc?.phase === "ready" || r.meta?.report?.id) return {label: "Ready for review", cls: "phase-ready"};
  if (proc?.phase === "processing" || r.status === "prism_processing") return {label: "Processing", cls: "phase-processing"};
  return {label: "Awaiting upload", cls: "phase-idle"};
}

function Listing({ r }){
  const x = r.meta?.partner_ref, rv = r.meta?.revroom;
  if (!x && !rv) return null;
  const lot = rv?.location || {}, dmg = rv?.damage || [];
  const parts = [
    x?.title ? `${x.title} title` : "",
    Number.isFinite(rv?.mileage) ? `${rv.mileage.toLocaleString()} mi` : "",
    lot.name ? `at ${lot.name}` : "",
    [lot.contact_name, lot.contact_phone].filter(Boolean).join(" · "),
  ].filter(Boolean);
  return (
    <div className="od-callout-group">
      <span className="od-note-lbl">From partner listing</span>
      <div className="od-note-box">
        <div>{`${r.partner?.name || "Listing"} (${x?.listing || rv?.listing_id || ""}): ${parts.join(", ")}.`}</div>
        {dmg.map((d, i) => (
          <div key={i}>
            {`${(d.type || "").replaceAll("_", " ")}${d.severity ? ` (${d.severity})` : ""}, ${(d.areas || []).map(a => a.replaceAll("_", " ")).join(", ")}${d.notes ? `. ${d.notes}` : ""}`}
          </div>
        ))}
      </div>
    </div>
  );
}

export function JobPanel({ row: r, rows, open, onClose, onOpenPortal, onOpenReport, onViewAll, intent, closeRef }){
  const { api, fulfill, me, orgs, meta, providerRecords } = usePlatform();
  const { pane } = useContext(PaneCtx);
  const toast = useToast(), ask = useAsk();
  const jobVehicle = useJobVehicle();
  const over = useRef(null), body = useRef(null), notesTimer = useRef(null), handled = useRef(null), pdfInput = useRef(null);

  const [allShops, setAllShops] = useState(false);
  const [shopSort, setShopSort] = useState("best"); // "best" | "closest"
  const [showMatchesExpanded, setShowMatchesExpanded] = useState(false);
  const [noteOpenKey, setNoteOpenKey] = useState(null);
  const [noteText, setNoteText] = useState("");
  const [noteSentiment, setNoteSentiment] = useState("neutral");
  const [noteSyncMaster, setNoteSyncMaster] = useState(false);
  const [busy, setBusy] = useState(false);
  const [costDraft, setCostDraft] = useState("");
  const [payoutDraft, setPayoutDraft] = useState("");
  const [dispatchPayout, setDispatchPayout] = useState("");
  const [reportUrlDraft, setReportUrlDraft] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState(null);

  useEffect(() => {
    setAllShops(false);
    setShowMatchesExpanded(false);
    setNoteOpenKey(null);
    setNoteText("");
    setNoteSentiment("neutral");
    setNoteSyncMaster(false);
    setBusy(false);
    setPreviewPhoto(null);
    if (r) {
      setCostDraft(centsToInput(r.cost_cents));
      setPayoutDraft(centsToInput(r.payout_cents));
      setDispatchPayout(centsToInput(r.payout_cents));
      setReportUrlDraft(r.meta?.report?.external_url || "");
    }
  }, [r?.id, r?.cost_cents, r?.payout_cents, r?.meta?.report?.external_url]);

  useEffect(() => () => clearTimeout(notesTimer.current), [r?.id]);
  const shownId = useRef(null);
  useLayoutEffect(() => {
    if (r && r.id !== shownId.current) {
      if (body.current) body.current.scrollTop = 0;
      shownId.current = r.id;
    }
  }, [r?.id]);

  const fail = e => toast(e.message, {kind: "bad", ms: 3200});
  const search = () => { fulfill(r.id, me?.name || me?.email || ""); toast("Finding providers near vehicle…"); };

  const handleStatusChange = next => {
    if (!r || next === r.status) return;
    try {
      api.setStatus(r.id, next);
      toast(`Status updated to ${STATUS_LABELS.console[next] || next}`);
    } catch (e) { fail(e); }
  };

  const handleSavePricing = e => {
    e?.preventDefault();
    if (!r) return;
    const costCents = costDraft.trim() !== "" ? Math.round(Number(costDraft) * 100) : r.cost_cents;
    const payoutCents = payoutDraft.trim() !== "" ? Math.round(Number(payoutDraft) * 100) : r.payout_cents;
    if (!Number.isFinite(costCents) || costCents < 0) return toast("Enter a valid client cost", {kind: "warn"});
    if (!Number.isFinite(payoutCents) || payoutCents < 0) return toast("Enter a valid inspector payout", {kind: "warn"});
    if (costCents === r.cost_cents && payoutCents === r.payout_cents) return;
    try {
      api.updatePricing(r.id, {cost_cents: costCents, payout_cents: payoutCents});
      toast("Pricing & margin saved");
    } catch (er) { fail(er); }
  };

  const handleCreateLink = e => {
    e?.preventDefault();
    if (!r) return;
    const payoutCents = dispatchPayout.trim() !== "" ? Math.round(Number(dispatchPayout) * 100) : r.payout_cents;
    try {
      api.createLink(r.id, {payout_cents: payoutCents});
      toast("Open inspection link created");
    } catch (er) { fail(er); }
  };

  const handlePdfPick = e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !r) return;
    try {
      api.publishReport(r.id, {
        filename: file.name,
        reportUrl: reportUrlDraft.trim(),
        markDelivered: false,
        phase: "ready",
      });
      toast(`Uploaded ${file.name} — ready for Prism Review`);
    } catch (er) { fail(er); }
  };

  const handleSaveReportUrl = () => {
    if (!r) return;
    const url = reportUrlDraft.trim();
    if (!url) return toast("Enter a report URL first", {kind: "warn"});
    try {
      api.publishReport(r.id, {reportUrl: url, markDelivered: false, phase: "ready"});
      toast("Report URL attached — ready for review");
    } catch (er) { fail(er); }
  };

  const handleApproveAndSend = async () => {
    if (!r) return;
    const hasAttached = !!(r.meta?.report?.id || r.meta?.report_processing?.filename || reportUrlDraft.trim());
    if (!hasAttached) {
      return toast("Upload a PDF or attach a hosted Report URL before approving and sending.", {kind: "warn", ms: 3400});
    }
    const ok = await ask({
      title: "Approve & send report to client?",
      text: `This marks ${r.ref} Complete, verifies report delivery via magic link email, activates the client's Condition Report link, and notifies ${r.form?.email || "the client"}.`,
      ok: "Approve & send",
      cancel: "Keep in review",
    });
    if (!ok) return;
    try {
      api.publishReport(r.id, {reportUrl: reportUrlDraft.trim(), markDelivered: true, phase: "ready"});
      toast("Report approved & delivered to client");
    } catch (er) { fail(er); }
  };

  const handleMarkExternal = async () => {
    if (!r) return;
    const note = await ask({
      title: "Mark report sent externally?",
      text: `Log how the Condition Report for ${r.ref} was delivered outside the portal. This verifies delivery and unlocks Complete.`,
      input: {label: "Delivery note (required)", placeholder: "e.g., Emailed PDF directly per client request"},
      ok: "Mark delivered & Complete",
      cancel: "Cancel",
    });
    if (note === null) return;
    if (!String(note).trim()) {
      return toast("A short delivery note is required for external override.", {kind: "warn", ms: 3200});
    }
    try {
      api.markDeliveredExternally(r.id, {note});
      toast("External delivery logged — order marked Complete");
    } catch (er) { fail(er); }
  };

  const cancel = async () => {
    const paid = r.meta?.order?.payment_intent && r.meta.order.amount_cents && !r.meta.refund;
    const text = [
      paid ? `The customer paid ${money(r.meta.order.amount_cents)}. They will be refunded and emailed.` : "",
      r.status === "claimed" ? "An inspector has claimed it; if they left an email, they are told it's off." : "",
      r.meta?.link ? "The inspection link will show the inspection as canceled." : "",
    ].filter(Boolean).join(" ");
    const reason = await ask({
      title: "Cancel this order?",
      text,
      input: {label: "Reason", placeholder: "For example: the car was sold"},
      ok: paid ? "Cancel and refund" : "Cancel order",
      cancel: "Keep it",
      danger: true,
    });
    if (reason === null) return;
    setBusy(true);
    try {
      api.cancel(r.id, {reason});
      toast(paid ? `Canceled; ${money(r.meta.order.amount_cents)} refunded` : "Order canceled");
    } catch (e) { fail(e); }
    setBusy(false);
  };

  const reset = async () => {
    const ok = await ask({
      title: "Reopen this order?",
      text: `${r.meta?.link ? "Its inspection link is turned off. " : ""}It returns the order to ${STATUS_LABELS.console.new} while keeping provider results.`,
      ok: "Reopen",
      cancel: "Keep canceled",
    });
    if (!ok) return;
    try { api.reset(r.id); toast("Order reopened"); } catch (e) { fail(e); }
  };

  useEffect(() => {
    if (!open || !r || !intent || intent.id !== r.id || handled.current === intent.n) return;
    handled.current = intent.n;
    if (intent.action === "search" && !isClosed(r) && (!r.search || r.search.state === "failed")) search();
    if (intent.action === "reset" && r.status === "canceled") reset();
  }, [open, r?.id, intent?.id, intent?.n, intent?.action]);

  if (!open || !r) return null;

  const theme = UNIFIED_STATUS_THEME[r.status] || UNIFIED_STATUS_THEME.canceled;

  const shell = inner => {
    const node = (
      <>
        <div className="od-veil ops-dveil" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
          <aside
            className="ops-drawer"
            ref={over}
            role="dialog"
            aria-modal="true"
            aria-label={`Order ${r.ref}`}
            style={{borderTop: `4px solid ${theme.solid}`}}
          >
            {inner}
          </aside>
        </div>
        {previewPhoto ? (
          <div className="veil ops-lb" role="dialog" aria-label="Reference photo preview" onClick={() => setPreviewPhoto(null)}>
            <figure className="ops-lb-fig" onClick={e => e.stopPropagation()}>
              <button type="button" className="btn icon ops-lb-x" aria-label="Close preview" onClick={() => setPreviewPhoto(null)}><X size={16} /></button>
              <img src={previewPhoto.dataUrl} alt={previewPhoto.name || "Reference photo"} />
              {previewPhoto.name ? <figcaption>{previewPhoto.name}</figcaption> : null}
            </figure>
          </div>
        ) : null}
      </>
    );
    return pane?.current ? createPortal(node, pane.current) : node;
  };

  const f = r.form || {}, w = requester(r);
  const m = r.meta || {}, link = m.link, rep = m.report, o = m.order, closed = isClosed(r);
  const phase = phaseInfo(r);
  const related = w.business
    ? rows.filter(x => x.id !== r.id && x.org?.id === r.org.id)
    : rows.filter(x => x.id !== r.id && isConsumer(x) && (x.form?.email || "").toLowerCase() === (f.email || "").toLowerCase());
  const shopsRaw = r.result?.shops || [];
  const scoredShops = shopsRaw.map(s => ({ shop: s, dispatch: computeDispatchScore(s) }));
  const sortedShops = [...scoredShops].sort((a, b) => {
    if (shopSort === "closest") {
      const am = a.dispatch.milesVal ?? 9999, bm = b.dispatch.milesVal ?? 9999;
      return am - bm || b.dispatch.score - a.dispatch.score;
    }
    return b.dispatch.score - a.dispatch.score || (a.dispatch.milesVal ?? 9999) - (b.dispatch.milesVal ?? 9999);
  });
  const shops = sortedShops.map(x => x.shop);
  const shownShops = allShops ? sortedShops : sortedShops.slice(0, TOP);
  const searching = r.search?.state === "running";
  const deliveryVerified = m.report_delivery?.status === "delivered";
  const orgObj = r.org_id ? (orgs || []).find(o => o.id === r.org_id) : null;
  const qaPolicy = resolvePrismQaPolicy(orgObj, meta?.require_prism_qa !== false);
  const isEarlyStage = ["new", "dispatching"].includes(r.status);
  const isPrismStage = r.status === "prism_processing";

  const provRecByKey = new Map((providerRecords || []).map(p => [p.key, p]));
  const smsPhoneFor = shop => {
    if (!shop) return "";
    const rec = provRecByKey.get(shopKey(shop)) || (providerRecords || []).find(p => p.name === shop.name);
    return rec?.assignmentSmsPhone || rec?.contact?.cell || shop.phone || "";
  };
  const assignedClaim = link?.claim || null;
  const assignedShop = assignedClaim
    ? (shops.find(s => s.name === assignedClaim.company) || { name: assignedClaim.company || assignedClaim.name, phone: assignedClaim.phone })
    : (shops.find(s => s.booked) || (rep?.shop ? { name: rep.shop.name, phone: rep.shop.phone } : null));
  const assignedSms = assignedClaim?.phone || smsPhoneFor(assignedShop);

  const openNoteFor = pKey => {
    if (noteOpenKey === pKey) { setNoteOpenKey(null); return; }
    setNoteOpenKey(pKey);
    setNoteText("");
    setNoteSentiment("neutral");
    setNoteSyncMaster(false);
  };
  const saveCallNote = (e, pKey, shop) => {
    e.preventDefault();
    try {
      api.addProviderNote(r.id, pKey, { text: noteText, sentiment: noteSentiment, syncToMaster: noteSyncMaster, shop });
      toast(noteSyncMaster ? "Note saved & appended to Inspector master record" : "Call-sheet note saved");
      setNoteOpenKey(null);
      setNoteText("");
      setNoteSentiment("neutral");
      setNoteSyncMaster(false);
    } catch (er) { fail(er); }
  };

  // Live Gross Margin calculation from draft inputs
  const liveCost = costDraft.trim() !== "" ? Math.round(Number(costDraft) * 100) : (r.cost_cents || 0);
  const livePayout = payoutDraft.trim() !== "" ? Math.round(Number(payoutDraft) * 100) : (r.payout_cents || 0);
  const marginCents = (Number.isFinite(liveCost) ? liveCost : 0) - (Number.isFinite(livePayout) ? livePayout : 0);
  const marginPct = liveCost > 0 ? Math.round((marginCents / liveCost) * 100) : 0;
  const pricingDirty = (Number.isFinite(liveCost) && liveCost !== (r.cost_cents || 0)) || (Number.isFinite(livePayout) && livePayout !== (r.payout_cents || 0));

  const onNotes = e => {
    const v = e.target.value;
    clearTimeout(notesTimer.current);
    notesTimer.current = setTimeout(() => {
      try { api.patch(r.id, {notes: v}); toast("Internal notes saved"); }
      catch (er) { fail(er); }
    }, 650);
  };

  const copyContacts = () => {
    const lines = [`Providers for ${jobVehicle(r)}, ${place(f)}`, ""];
    shops.forEach((s, i) => {
      lines.push(`${i + 1}. ${s.name} (${s.mobile ? "mobile" : "shop"}, ${s.distance || ""})`);
      [s.phone, s.email, s.website].filter(Boolean).forEach(v => lines.push(`   ${v}`));
    });
    navigator.clipboard.writeText(lines.join("\n")).then(() => toast("Copied provider contact list"), () => toast("Copy failed"));
  };

  const excludedScope = Array.isArray(f.excluded_scope) ? f.excluded_scope : [];
  const photos = Array.isArray(f.reference_photos) ? f.reference_photos : [];
  const instructions = Array.isArray(r.inspector_instructions) ? r.inspector_instructions : [];
  const act = activityOf(r);

  return shell(
    <>
      <header className="ohead ops-dhead">
        <div className="ht">
          <div className="ops-dhead-top">
            <span className="mono ops-dref" id="oref">{r.ref}</span>
            {f.customer_ref ? <span className="cref mono" id="ocref">{f.customer_ref}</span> : null}
            <span className={`pill st-pill ${theme.pill}`}>{STATUS_LABELS.console[r.status] || r.status}</span>
          </div>
          <h2 id="otitle">{jobVehicle(r)}<ClassTag c={f.vehicle_class} /></h2>
          <div className="ops-dhead-meta">
            <span>{w.name}</span>
            {f.vin ? (
              <>
                <span className="ops-dot-sep" aria-hidden="true">·</span>
                <span className="vin-inline">
                  <span className="mono">{f.vin}</span>
                  <CopyVinBtn vin={f.vin} />
                </span>
              </>
            ) : null}
          </div>
        </div>
        <button className="btn icon" id="closebtn" title="Close" ref={closeRef} onClick={onClose}><Icon name="x" /></button>
      </header>

      <div className="obody ops-dbody" id="obody" ref={body}>
        {m.canceled ? (
          <div className="od-canceled-note">
            <b>Canceled</b>{` ${fmt(m.canceled.at)}${m.canceled.by ? ` by ${m.canceled.by}` : ""}${m.canceled.reason ? ` · ${m.canceled.reason}` : ""}`}
          </div>
        ) : null}

        {/* Card 1: Ops Control Card (Status + Pricing & Margin) */}
        <section className="od-card">
          <div className="od-card-head">
            <span className="od-ico od-ico-cobalt"><Sliders size={15} strokeWidth={2} /></span>
            <h3>Ops Controls &amp; Margin</h3>
          </div>

          <div className="ops-ctrl-row">
            <div className="ops-ctrl-field">
              <small>Order Status</small>
              <CSelect
                id="opsStatusSelect"
                className="ops-status-sel"
                label="Order Status"
                value={r.status}
                options={STATUSES.map(([k, lbl]) => ({
                  value: k,
                  label: k === "complete" && !deliveryVerified ? `${lbl} (requires report delivery)` : lbl,
                  disabled: k === "complete" && !deliveryVerified,
                }))}
                onChange={v => handleStatusChange(v)}
              />
            </div>
            <div className="ops-stage-pills" role="group" aria-label="Quick stage selector">
              {STATUSES.map(([k, lbl, pillCls]) => {
                const lockedComplete = k === "complete" && !deliveryVerified;
                const btn = (
                  <button
                    key={k}
                    type="button"
                    data-stage-btn={k}
                    disabled={lockedComplete}
                    className={`ops-st-btn ${pillCls}${r.status === k ? " on" : ""}${lockedComplete ? " locked" : ""}`}
                    onClick={() => !lockedComplete && handleStatusChange(k)}
                  >
                    {lbl}
                  </button>
                );
                return lockedComplete ? (
                  <ActionTip key={k} label="Unlocks automatically once the Condition Report is approved and sent to the client.">
                    {btn}
                  </ActionTip>
                ) : btn;
              })}
            </div>
            {!deliveryVerified && r.status !== "canceled" ? (
              <p className="ops-guard-hint" id="opsCompleteGuardHint">
                Unlocks <b>Complete</b> automatically once the Condition Report is approved and sent to the client.
              </p>
            ) : null}
          </div>

          <form className="ops-pricing-row" onSubmit={handleSavePricing}>
            <label className="ops-price-field">
              <small>Client Cost ($)</small>
              <input
                id="opsCostInput"
                type="text"
                inputMode="decimal"
                value={costDraft}
                onChange={e => setCostDraft(e.target.value)}
                onBlur={handleSavePricing}
              />
            </label>
            <label className="ops-price-field">
              <small>Inspector Payout ($)</small>
              <input
                id="opsPayoutInput"
                type="text"
                inputMode="decimal"
                value={payoutDraft}
                onChange={e => setPayoutDraft(e.target.value)}
                onBlur={handleSavePricing}
              />
            </label>
            <div className={`ops-margin-box${marginCents < 0 ? " bad" : marginPct >= 30 ? " good" : ""}`} id="opsMarginReadout">
              <small>Gross Margin</small>
              <b>{`${marginCents < 0 ? "-" : ""}${money(Math.abs(marginCents))}`}<span>{`${marginPct}%`}</span></b>
            </div>
            <button type="submit" className="btn sm primary ops-price-save" id="opsSavePricingBtn" disabled={!pricingDirty}>
              Save
            </button>
          </form>
        </section>

        {/* Stage-Aware Ordering: Prism QA & Report Delivery pinned immediately below Ops Controls when in Prism Review */}
        {(() => {
          const dispatchCard = (
            <section className="od-card" id="opsDispatchCard" key="dispatch">
              <div className="od-card-head">
                <span className="od-ico od-ico-teal">{isEarlyStage ? <Send size={15} strokeWidth={2} /> : <UserCheck size={15} strokeWidth={2} />}</span>
                <h3>{isEarlyStage ? "Dispatch & Call Sheet" : "Assigned Inspector"}</h3>
                {isEarlyStage && r.search?.state === "done" ? (
                  <div className="od-card-acts">
                    <button type="button" className="btn sm" id="copyall" onClick={copyContacts}><Icon name="copy" size={12} /> Copy list</button>
                    {!closed ? <button type="button" className="btn sm" id="researchbtn" onClick={search} disabled={searching}>Search again</button> : null}
                  </div>
                ) : !isEarlyStage ? (
                  <div className="od-card-acts">
                    <button
                      type="button"
                      className="btn sm"
                      id="opsToggleMatchesBtn"
                      onClick={() => setShowMatchesExpanded(v => !v)}
                    >
                      <span>{showMatchesExpanded ? "Hide matches" : "Reassign / View matches"}</span>
                      {showMatchesExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Compact Assigned Inspector Summary on Inspecting / Prism Review / Complete / Canceled */}
              {!isEarlyStage ? (
                <div className="ops-assigned-box" id="opsAssignedSummary">
                  {assignedClaim || assignedShop ? (
                    <div className="ops-assigned-grid">
                      <div className="od-kv">
                        <small>Inspector / Company</small>
                        <span>{assignedClaim ? `${assignedClaim.name}${assignedClaim.company ? ` · ${assignedClaim.company}` : ""}` : assignedShop.name}</span>
                      </div>
                      <div className="od-kv">
                        <small>Assignment SMS Phone</small>
                        <span className="ops-sms-val">
                          {assignedSms ? (
                            <>
                              <Smartphone size={12} strokeWidth={2.2} />
                              <a href={`tel:${assignedSms.replace(/[^\d+]/g, "")}`} onClick={stay}>{assignedSms}</a>
                            </>
                          ) : "—"}
                        </span>
                      </div>
                      <div className="od-kv">
                        <small>Claimed / Scheduled</small>
                        <span>{assignedClaim?.at ? `${fmt(assignedClaim.at)}${assignedClaim.proposed_time ? ` · ${plannedLabel(assignedClaim.proposed_time)}` : ""}` : (m.scheduled_at || "—")}</span>
                      </div>
                      <div className="od-kv">
                        <small>Inspector Payout</small>
                        <span>{r.payout_cents != null ? dollars(r.payout_cents) : "—"}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="bnone">No inspector claimed yet. Click <b>Reassign / View matches</b> to dispatch.</p>
                  )}
                </div>
              ) : null}

              {/* Expanded Open Link + Dispatch Matches (default on Submitted/Dispatching, or toggled open later) */}
              {isEarlyStage || showMatchesExpanded ? (
                <>
                  <div className="ops-link-block">
                    <div className="ops-sub-lbl">Open Inspection Link</div>
                    {!link ? (
                      ["new", "dispatching"].includes(r.status) ? (
                        <form className="ops-dispatch-form" onSubmit={handleCreateLink}>
                          <label className="ops-dp-field">
                            <small>Confirm payout ($)</small>
                            <input
                              id="opsDispatchPayout"
                              type="text"
                              inputMode="decimal"
                              value={dispatchPayout}
                              onChange={e => setDispatchPayout(e.target.value)}
                            />
                          </label>
                          <button type="submit" className="btn primary sm" id="mklink">
                            <Icon name="copy" size={13} /> Create inspection link
                          </button>
                        </form>
                      ) : (
                        <p className="bnone">No active open inspection link.</p>
                      )
                    ) : (
                      <>
                        <div className="linkrow">
                          <span className="linkurl" id="linkurl">{inspectLink(link.token)}</span>
                          <button
                            type="button"
                            className="btn sm"
                            id="copylink"
                            onClick={() => navigator.clipboard.writeText(inspectLink(link.token)).then(() => toast("Inspection link copied"), () => toast("Copy failed"))}
                          >
                            Copy
                          </button>
                          <a className="btn sm" id="openlink" href={`${inspectLink(link.token)}?preview=1`} target="_blank" rel="noopener">Preview</a>
                        </div>
                        <div className="lstats">
                          <span>{`Created ${fmt(link.created_at)}${link.created_by ? ` by ${link.created_by}` : ""}`}</span>
                          <span id="linkviews">{`${link.views.length} view${link.views.length === 1 ? "" : "s"}`}</span>
                          {link.declines.length ? (
                            <details className="declines">
                              <summary>{`${link.declines.length} decline${link.declines.length === 1 ? "" : "s"}`}</summary>
                              <ul>{link.declines.map((d, i) => <li key={i}><b>{d.name || "Provider"}</b>{d.reason ? `: ${d.reason}` : ""} <span className="sub">{fmt(d.at)}</span></li>)}</ul>
                            </details>
                          ) : <span>0 declines</span>}
                        </div>
                        {link.claim ? (
                          <div className="claimed" id="claimline">
                            <Icon name="check" size={14} />
                            <span>
                              <b>{`Claimed by ${link.claim.name}${link.claim.company ? `, ${link.claim.company}` : ""}`}</b>
                              {link.claim.proposed_time ? ` · plans ${plannedLabel(link.claim.proposed_time)}` : ""}
                              {` · claimed ${fmt(link.claim.at)}`}
                              {link.claim.phone ? ` · ${link.claim.phone}` : ""}
                            </span>
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>

                  {/* Dispatch Matches */}
                  <div className="ops-providers-block">
                    <div className="ops-prov-head">
                      <div className="ops-sub-lbl">Dispatch Matches</div>
                      {shops.length > 1 ? (
                        <span className="viewseg ops-psort" id="opsProviderSort" role="group" aria-label="Sort dispatch matches">
                          <button type="button" data-psort="best" className={shopSort === "best" ? "on" : ""} aria-pressed={shopSort === "best"} onClick={() => setShopSort("best")}>Best Match</button>
                          <button type="button" data-psort="closest" className={shopSort === "closest" ? "on" : ""} aria-pressed={shopSort === "closest"} onClick={() => setShopSort("closest")}>Closest</button>
                        </span>
                      ) : null}
                    </div>
                    {searching ? (
                      <div className="busy"><span className="spin" />{` Finding dispatch matches near ${place(f)}…`}</div>
                    ) : !r.search ? (
                      closed ? <p className="bnone">No dispatch matches were searched for.</p> : (
                        <div className="pempty">
                          <p className="bnone">Not searched yet.</p>
                          <button type="button" className="btn primary sm" id="findbtn" onClick={search}><Icon name="search" size={13} /> Find matches</button>
                        </div>
                      )
                    ) : r.search.state === "failed" ? (
                      <>
                        <div className="fail">{r.search.error || "The search failed."}</div>
                        {!closed ? <button type="button" className="btn sm" id="findbtn" onClick={search}><Icon name="refresh" size={13} /> Search again</button> : null}
                      </>
                    ) : (
                      <>
                        {r.result?.summary ? <p className="psum">{r.result.summary}</p> : null}
                        <div className="ops-plist">
                          {shownShops.map(({ shop: s, dispatch }, i) => {
                            const pKey = shopKey(s) || String(i);
                            const dm = dispatch.metrics;
                            const distTxt = dispatch.milesVal != null ? `${Math.round(dispatch.milesVal)} mi` : (s.mobile ? "Mobile" : "Local");
                            const breakdown = dispatch.isNew
                              ? `${distTxt} · No completed jobs yet`
                              : `${distTxt} · ${dm.acceptRatePct}% accept · ${dm.avgTurnaroundHrs}h avg · ${dm.avgMarginPct}% margin · ${dm.completedJobs} jobs`;
                            const smsNum = smsPhoneFor(s);
                            const callNotes = Array.isArray(s.callNotes) ? s.callNotes : [];
                            const latestNote = callNotes[0] || null;
                            const noteCls = latestNote ? (latestNote.sentiment === "caution" ? " has-note-caution" : " has-note") : "";
                            const composerOpen = noteOpenKey === pKey;
                            return (
                              <div key={pKey + i} className={`ops-prow${s.booked ? " is-booked" : ""}${noteCls}`} data-dispatch-score={dispatch.score ?? ""}>
                                <div className="ops-prow-top">
                                  <div className="ops-prow-main">
                                    <span className="ops-prow-title">
                                      {dispatch.isNew ? (
                                        <span className="dscore-pill dscore-new" title="No completed jobs yet">New</span>
                                      ) : (
                                        <span className={`dscore-pill dscore-${dispatch.tier}`} title={`Dispatch Score ${dispatch.score}/100 (Prism first-pass: ${dm.prismFirstPassPct}%)`}>
                                          {dispatch.score}
                                        </span>
                                      )}
                                      <b>{s.name}</b>
                                    </span>
                                    <span className="ops-pbreakdown">{breakdown}</span>
                                    <span className="ops-pcontact">
                                      {smsNum ? (
                                        <span className="ops-sms-inline" title="Assignment SMS Phone">
                                          <Smartphone size={11} strokeWidth={2.2} />
                                          <a href={`tel:${smsNum.replace(/[^\d+]/g, "")}`} onClick={stay}>{`SMS: ${smsNum}`}</a>
                                        </span>
                                      ) : null}
                                      {s.website ? <a href={s.website} target="_blank" rel="noopener" onClick={stay}>{site(s.website)}</a> : null}
                                    </span>
                                  </div>
                                  <div className="ops-pflags">
                                    <label className="ops-pflag">
                                      <input
                                        type="checkbox"
                                        data-provider-flag="contacted"
                                        checked={!!s.contacted}
                                        onChange={() => { api.toggleProviderContact(r.id, pKey, "contacted"); toast(s.contacted ? "Unmarked contacted" : `Marked ${s.name} contacted`); }}
                                      />
                                      <span>Contacted</span>
                                    </label>
                                    <label className="ops-pflag">
                                      <input
                                        type="checkbox"
                                        data-provider-flag="booked"
                                        checked={!!s.booked}
                                        onChange={() => { api.toggleProviderContact(r.id, pKey, "booked"); toast(s.booked ? "Unmarked booked" : `Marked ${s.name} booked`); }}
                                      />
                                      <span>Booked</span>
                                    </label>
                                    <button
                                      type="button"
                                      className={`ops-pnote-btn${callNotes.length ? " has-notes" : ""}`}
                                      data-note-toggle={pKey}
                                      onClick={() => openNoteFor(pKey)}
                                    >
                                      <MessageSquarePlus size={12} strokeWidth={2.1} />
                                      <span>{callNotes.length ? `Note (${callNotes.length})` : "+ Note"}</span>
                                    </button>
                                  </div>
                                </div>

                                {latestNote && !composerOpen ? (
                                  <div className={`ops-pnote-preview sent-${latestNote.sentiment || "neutral"}`}>
                                    <span className={`sent-tag sent-${latestNote.sentiment || "neutral"}`}>
                                      {latestNote.sentiment === "positive" ? "Positive" : latestNote.sentiment === "caution" ? "Caution" : "Note"}
                                    </span>
                                    <span className="ops-pnote-txt">{latestNote.text}</span>
                                    <span className="ops-pnote-at">{fmt(latestNote.timestamp)}</span>
                                  </div>
                                ) : null}

                                {composerOpen ? (
                                  <form className="ops-pnote-composer" onSubmit={e => saveCallNote(e, pKey, s)}>
                                    <textarea
                                      rows={2}
                                      className="ops-pnote-input"
                                      data-note-input="true"
                                      placeholder="Call outcome, rate quote, availability, or dispatch flag…"
                                      value={noteText}
                                      onChange={e => setNoteText(e.target.value)}
                                    />
                                    <div className="ops-pnote-controls">
                                      <div className="ops-sent-pills" role="group" aria-label="Note sentiment">
                                        {[
                                          ["neutral", "Neutral"],
                                          ["positive", "Positive"],
                                          ["caution", "Caution / Flag"],
                                        ].map(([sk, slbl]) => (
                                          <button
                                            key={sk}
                                            type="button"
                                            data-note-sentiment={sk}
                                            className={`sent-pick sent-${sk}${noteSentiment === sk ? " on" : ""}`}
                                            onClick={() => setNoteSentiment(sk)}
                                          >
                                            {slbl}
                                          </button>
                                        ))}
                                      </div>
                                      <label className="ob-check-row ops-sync-check">
                                        <input
                                          type="checkbox"
                                          data-note-sync="true"
                                          checked={noteSyncMaster}
                                          onChange={e => setNoteSyncMaster(e.target.checked)}
                                        />
                                        <span>Also append to Inspector master record</span>
                                      </label>
                                    </div>
                                    {callNotes.length ? (
                                      <div className="ops-pnote-hist">
                                        {callNotes.map(cn => (
                                          <div key={cn.id} className="ops-pnote-hrow">
                                            <span className={`sent-tag sent-${cn.sentiment || "neutral"}`}>{cn.sentiment}</span>
                                            <span>{cn.text}</span>
                                            <small>{`${cn.author} · ${fmt(cn.timestamp)}`}</small>
                                          </div>
                                        ))}
                                      </div>
                                    ) : null}
                                    <div className="ops-pnote-foot">
                                      <button type="button" className="btn sm" onClick={() => setNoteOpenKey(null)}>Cancel</button>
                                      <button type="submit" className="btn sm primary" data-note-save="true">Save note</button>
                                    </div>
                                  </form>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                        {shops.length > TOP ? (
                          <button type="button" className="linkbtn" id="showall" onClick={() => setAllShops(a => !a)}>
                            {allShops ? "Show fewer" : `Show all ${shops.length} matches`}
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                </>
              ) : null}
            </section>
          );

          const prismCard = (
            <section className={`od-card${isPrismStage ? " ops-prism-pinned" : ""}`} id="opsPrismQaCard" key="prism">
              <div className="od-card-head">
                <span className="od-ico od-ico-indigo"><Sparkles size={15} strokeWidth={2} /></span>
                <h3>Prism QA &amp; Report Delivery</h3>
                <span className={`ops-phase-pill ${phase.cls}`} id="opsPhaseBadge">{phase.label}</span>
              </div>

              <div className={`ops-qa-policy-row${qaPolicy.isOverride ? " is-override" : ""}`} id="opsQaPolicyBadge">
                <span>{qaPolicy.badgeText}</span>
              </div>

              {rep?.filename || m.report_processing?.filename ? (
                <div className="ops-pdf-chip">
                  <FileText size={14} strokeWidth={2} />
                  <span>{rep?.filename || m.report_processing?.filename}</span>
                  {rep?.at ? <small>{`Attached ${fmt(rep.at)}`}</small> : null}
                </div>
              ) : null}

              <div className="ops-report-url-row">
                <label className="ops-url-field">
                  <small>Hosted Report URL (optional override)</small>
                  <div className="ops-url-combo">
                    <input
                      id="opsReportUrl"
                      type="url"
                      placeholder="https://www.inspectd.com/report/..."
                      value={reportUrlDraft}
                      onChange={e => setReportUrlDraft(e.target.value)}
                    />
                    <button type="button" className="btn sm" id="opsSaveUrlBtn" onClick={handleSaveReportUrl}>Attach URL</button>
                  </div>
                </label>
              </div>

              <div className="ops-delivery-acts">
                <input ref={pdfInput} id="opsPdfInput" type="file" accept=".pdf,application/pdf" className="hide" onChange={handlePdfPick} />
                <button type="button" className="btn sm" id="opsUploadPdfBtn" onClick={() => pdfInput.current?.click()}>
                  <Upload size={13} strokeWidth={2} />
                  {rep?.id ? "Replace PDF" : "Upload PDF"}
                </button>
                {rep?.id ? (
                  <button
                    type="button"
                    className="btn sm"
                    id="opsReviewReportBtn"
                    onClick={() => onOpenReport?.(r)}
                  >
                    <Eye size={13} strokeWidth={2} />
                    Review report
                  </button>
                ) : null}
                {r.status !== "canceled" && !deliveryVerified ? (
                  <button
                    type="button"
                    className="btn sm primary"
                    id="opsApproveReportBtn"
                    onClick={handleApproveAndSend}
                  >
                    <Check size={14} strokeWidth={2.2} />
                    Approve &amp; send to client
                  </button>
                ) : null}
                {r.status !== "canceled" && !deliveryVerified ? (
                  <button
                    type="button"
                    className="linkbtn ops-ext-deliv-btn"
                    id="opsMarkExternalBtn"
                    onClick={handleMarkExternal}
                  >
                    Mark sent externally
                  </button>
                ) : null}
              </div>
              {m.report_delivery?.sent_at ? (
                <p className="ops-deliv-meta">
                  {m.report_delivery.method === "external_override"
                    ? `Sent externally · logged by ${m.report_delivery.approved_by || "Ops"} on ${fmt(m.report_delivery.sent_at)}${m.report_delivery.note ? ` — "${m.report_delivery.note}"` : ""}`
                    : `Approved by ${m.report_delivery.approved_by || "Ops"} · sent via magic link email to ${m.report_delivery.recipient || f.email} on ${fmt(m.report_delivery.sent_at)}`}
                </p>
              ) : null}
            </section>
          );

          return isPrismStage ? [prismCard, dispatchCard] : [dispatchCard, prismCard];
        })()}

        {/* Card 4: Full Client Order Context Card */}
        <section className="od-card">
          <div className="od-card-head">
            <span className="od-ico od-ico-amber"><Car size={15} strokeWidth={2} /></span>
            <h3>Client Order Context</h3>
          </div>
          <div className="od-grid">
            <div className="od-kv">
              <small>Service Tier</small>
              <span>{f.service_tier === "vinscan" ? "VINscan™ Self-Capture" : "VINsight™ In-Person"}</span>
            </div>
            <div className="od-kv">
              <small>Inspection &amp; Class</small>
              <span>{`${inspectionLabel(f)} · ${classLabel(f.vehicle_class || "standard")}`}</span>
            </div>
            <div className="od-kv span2">
              <small>Location</small>
              <span>{[f.address, f.city, f.state, f.zip].filter(Boolean).join(", ") || "—"}</span>
            </div>
            <div className="od-kv span2">
              <small>On-Site Contact</small>
              <span>{[f.name, f.phone, f.email].filter(Boolean).join(" · ") || "—"}</span>
            </div>
            <div className="od-kv">
              <small>Ordered By</small>
              <span>{orderedByText(r)}</span>
            </div>
            <div className="od-kv">
              <small>Requested</small>
              <span>{fmt(r.created_at)}</span>
            </div>
            {o ? (
              <div className="od-kv span2">
                <small>Stripe Payment</small>
                <span className="ops-stripe-line">
                  {`${money(o.amount_cents)}${m.refund ? ` · refunded ${fmt(m.refund.at)}` : " · Paid"}`}
                  {o.payment_intent ? (
                    <a
                      className="ops-stripe-link"
                      href={`https://dashboard.stripe.com/${o.livemode ? "" : "test/"}payments/${encodeURIComponent(o.payment_intent)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Stripe <ExternalLink size={11} />
                    </a>
                  ) : null}
                </span>
              </div>
            ) : null}
            {f.listing_url ? (
              <div className="od-kv span2">
                <small>Listing URL</small>
                <a href={f.listing_url} target="_blank" rel="noopener noreferrer">{f.listing_url}</a>
              </div>
            ) : null}
          </div>

          {excludedScope.length ? (
            <div className="od-callout-group">
              <span className="od-note-lbl">Excluded Scope Items</span>
              <div className="ops-excl-pills">
                {excludedScope.map(id => (
                  <span key={id} className="ops-excl-pill">{SCOPE_LABELS[id] || id}</span>
                ))}
              </div>
            </div>
          ) : null}

          {f.notes ? (
            <div className="od-callout-group">
              <span className="od-note-lbl">Availability &amp; Access Notes</span>
              <div className="od-note-box">{f.notes}</div>
            </div>
          ) : null}

          {f.specific_requests ? (
            <div className="od-callout-group">
              <span className="od-note-lbl">Specific Requests</span>
              <div className="od-note-box">{f.specific_requests}</div>
            </div>
          ) : null}

          {instructions.length ? (
            <div className="od-callout-group">
              <span className="od-note-lbl">Inspector Instructions</span>
              <div className="od-note-box">
                {instructions.map((line, i) => <div key={i}>{line}</div>)}
              </div>
            </div>
          ) : null}

          <Listing r={r} />

          {photos.length ? (
            <div className="od-callout-group">
              <span className="od-note-lbl">{`Reference Photos (${photos.length})`}</span>
              <div className="od-photos">
                {photos.map((p, idxP) => (
                  <button key={p.id || idxP} type="button" className="od-photo" onClick={() => setPreviewPhoto(p)} title={p.name || `Photo ${idxP + 1}`}>
                    <img src={p.dataUrl} alt={p.name || `Reference photo ${idxP + 1}`} />
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {related.length ? (
            <button type="button" className="linkbtn ops-related-btn" id="relatedlink" onClick={() => onViewAll(w.business ? r.org.name : f.email)}>
              {`View ${related.length} other order${related.length === 1 ? "" : "s"} from ${w.name} →`}
            </button>
          ) : null}
        </section>

        {/* Card 5: Internal Ops Notes & Chronological Activity */}
        <section className="od-card">
          <div className="od-card-head">
            <span className="od-ico od-ico-slate"><StickyNote size={15} strokeWidth={2} /></span>
            <h3>Internal Ops Notes &amp; Activity</h3>
          </div>
          <textarea
            key={r.id}
            className="internal small ops-inotes"
            id="inotes"
            placeholder="Who you called, what they quoted, dispatch handoff notes…"
            defaultValue={r.notes}
            onChange={onNotes}
          />
          <ol className="activity ops-activity" id="activity">
            {act.map((a, i) => (
              <li key={i}>
                <span className="when">{fmt(a.at)}</span>
                <span>
                  <b>{a.what}</b>
                  {a.who ? <span className="sub">{` · ${a.who}`}</span> : null}
                  {a.detail ? <span className="det">{a.detail}</span> : null}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <footer className="od-foot ops-dfoot">
        {r.status === "canceled" ? (
          <button type="button" className="btn sm primary" id="resetbtn" onClick={reset}>
            <Icon name="refresh" size={13} /> Reopen order
          </button>
        ) : !closed ? (
          <button type="button" className="btn sm danger" id="cancelbtn" disabled={busy} onClick={cancel}>
            <Icon name="x" size={13} /> Cancel order
          </button>
        ) : <span />}
        <div className="od-foot-right">
          {rep?.id ? (
            <button type="button" className="btn sm primary" id="viewreport" onClick={() => onOpenReport?.(r)}>
              <Eye size={13} strokeWidth={2} /> View Report
            </button>
          ) : null}
        </div>
      </footer>
    </>
  );
}
