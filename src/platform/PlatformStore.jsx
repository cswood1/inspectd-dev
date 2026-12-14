import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { buildSeed, lookupFor, SEED_VERSION, mailSubject, payoutAt, costAt, reportId } from "./seed.js";
import { createAuth, ApiError } from "./authServer.js";
import { createPortal } from "./portalServer.js";
import { isClosed, STATUS_LABELS } from "./jobModel.js";
import { shopKey } from "./derive.js";
import { vehicleName } from "./vehicleName.js";
import { newLiveRef } from "./jobRef.js";
import { REPORT_INDEX } from "./reportIndex.js";
import { demoDay } from "./demoDay.js";

export { ApiError };

/*
 * The platform's request list: the one GET /api/requests answer that every console section (and,
 * from step 4, the client portal) is a view of. In Kavin's apps the server owns it; here it lives
 * in the browser, persisted to one localStorage key so reset() is a single delete.
 *
 * Every write mirrors the server route behind it (apps/requests: store.py, router.py, booking.py,
 * notifications/client.py) and leaves the record exactly as the server would, emails logged and all.
 * Self-contained: OrderStore, OfferStore, RequestStore and SavedStore are untouched.
 */

export const STORAGE_KEY = "inspectd_platform_v1";
const LOOKUP_MS = 4000;   // a real lookup takes one to three minutes; the demo takes about four seconds

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
const b64url = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, "0")).join("").slice(0, n);
const alnum = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[b % 62]).join("");

function load(){
  try {
    const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (s && s.version === SEED_VERSION && Array.isArray(s.rows)) return withProviders(s);
  } catch {
    // unreadable or blocked storage: start from a fresh seed
  }
  return buildSeed();
}
// provider records arrived after seed 13 without a bump: a stored state without them gets an empty list, and keeps the rest
const withProviders = s => Array.isArray(s.providers) ? s : {...s, providers: []};
function save(state){
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch { /* storage may be unavailable; state stays in memory for the session */ }
}

/* ---- the server's side, as pure functions on a record ------------- */

const veh = (f, none) => vehicleName(f) || none;
const locationString = f => [f.address, f.city, f.state, f.zip].filter(Boolean).join(", ");

// store.update: status, notes, result, a shallow meta merge; a change of status goes into the history
function update(r, {status, notes, result, meta} = {}){
  const newMeta = {...r.meta, ...(meta || {})};
  const next = status ?? r.status;
  if (next !== r.status) newMeta.history = [...(r.meta?.history || []), {stage: next, at: nowIso()}];
  return {...r, status: next, notes: notes ?? r.notes, result: result ?? r.result, meta: newMeta, updated_at: nowIso()};
}
const mail = (to, subject, extra = {}) => ({to, subject, at: nowIso(), sent: true, id: `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`, ...extra});
const withMail = (r, entry) => entry ? {...r, meta: {...r.meta, emails: [...(r.meta?.emails || []), entry]}} : r;

export function createServer(state){
  const me = state.users.find(u => u.id === state.meId);
  const who = me.name || me.email;
  // client.recipient: the workspace account that filed it, else the email on the form
  const recipient = r => ((r.user_id && state.users.find(u => u.id === r.user_id)?.email) || r.form?.email || "").trim();
  // the provider who claimed it is told, when they left an email, that a claimed job is off
  const tellClaimer = (r, was) => {
    const to = r.meta?.link?.claim?.email;
    if (was !== "claimed" || !to) return r;
    const f = r.form;
    return withMail(r, mail(to, `${mailSubject("canceled", veh(f, "a vehicle"), r.ref)} · ${f.city || locationString(f)}`, {kind: "inspector_canceled"}));
  };
  const cancelChange = reason => ({canceled: {at: nowIso(), by: who, by_id: me.id, reason: String(reason || "").trim().slice(0, 300)}});

  return {
    // PATCH /api/requests/{id}: the team's internal notes
    patch(r, body){
      return update(r, {notes: body.notes});
    },
    // POST /api/requests/{id}/link: the job's one link, open to every provider it is shared with. A Submitted job goes to Dispatching.
    createLink(r, body = {}){
      if (!["new", "dispatching"].includes(r.status)) throw new ApiError(`An inspection link can be created while the inspection is ${STATUS_LABELS.console.new} or ${STATUS_LABELS.console.dispatching}`);
      if (r.meta?.link && !r.meta.link.off_at) throw new ApiError("This inspection already has a live link");
      let payout = r.payout_cents;
      if (body && body.payout_cents !== undefined && body.payout_cents !== null && body.payout_cents !== "") {
        const n = Math.round(Number(body.payout_cents));
        if (!Number.isFinite(n) || n < 100 || n > 1000000) throw new ApiError("Enter a valid inspector payout between $1 and $10,000");
        payout = n;
      }
      const link = {token: b64url(24), created_at: nowIso(), created_by: who, off_at: null, views: [], declines: [], claim: null};
      return {...update(r, {status: "dispatching", meta: {link, payout_cents: payout}}), payout_cents: payout};
    },
    // POST /api/requests/{id}/status: manual status override across all 6 unified stages (hard guardrail on Complete)
    setStatus(r, nextStatus){
      const VALID = ["new", "dispatching", "claimed", "prism_processing", "complete", "canceled"];
      if (!VALID.includes(nextStatus)) throw new ApiError(`Unknown status: ${nextStatus}`);
      if (r.status === nextStatus) return r;
      if (nextStatus === "complete" && r.meta?.report_delivery?.status !== "delivered") {
        throw new ApiError("Complete unlocks automatically once the Condition Report is approved and sent to the client.");
      }
      const at = nowIso();
      const metaPatch = {};
      if (nextStatus === "canceled") {
        metaPatch.canceled = r.meta?.canceled || {at, by: who, by_id: me.id, reason: "Updated by Ops"};
      } else if (r.status === "canceled") {
        metaPatch.canceled = null;
      }
      if (nextStatus === "prism_processing" && !r.meta?.report_processing) {
        metaPatch.report_processing = {phase: "processing", updated_at: at};
      }
      if (nextStatus === "prism_processing" && !r.meta?.report_delivery) {
        metaPatch.report_delivery = {status: "pending", recipient: recipient(r), created_at: at};
      }
      return update(r, {status: nextStatus, meta: metaPatch});
    },
    // PATCH /api/requests/{id}/pricing: editable client pass-through cost & inspector payout
    updatePricing(r, body = {}){
      let cost = r.cost_cents;
      let payout = r.payout_cents;
      if (body.cost_cents !== undefined && body.cost_cents !== null && body.cost_cents !== "") {
        const c = Math.round(Number(body.cost_cents));
        if (!Number.isFinite(c) || c < 0 || c > 10000000) throw new ApiError("Enter a valid client cost");
        cost = c;
      }
      if (body.payout_cents !== undefined && body.payout_cents !== null && body.payout_cents !== "") {
        const p = Math.round(Number(body.payout_cents));
        if (!Number.isFinite(p) || p < 0 || p > 10000000) throw new ApiError("Enter a valid inspector payout");
        payout = p;
      }
      const metaPatch = {payout_cents: payout};
      return {...update(r, {meta: metaPatch}), cost_cents: cost, payout_cents: payout};
    },
    // PATCH /api/requests/{id}/provider-contact: persist Contacted / Booked call-sheet checkboxes
    toggleProviderContact(r, providerKey, field){
      if (!["contacted", "booked"].includes(field)) throw new ApiError("Invalid call-sheet field");
      const shops = r.result?.shops || [];
      if (!shops.length) throw new ApiError("No providers listed on this order");
      let matched = false;
      const nextShops = shops.map((s, idx) => {
        const hit = shopKey(s) === providerKey || String(idx) === String(providerKey) || s.name === providerKey;
        if (!hit) return s;
        matched = true;
        return {...s, [field]: !s[field]};
      });
      if (!matched) throw new ApiError("Provider not found on call sheet");
      return update(r, {result: {...r.result, shops: nextShops}});
    },
    // POST /api/requests/{id}/cancel: stopped, with a reason. A paid job is refunded and the customer told, as before.
    cancel(r, body = {}){
      if (r.status === "canceled") throw new ApiError("This inspection is already canceled");
      if (r.status === "complete") throw new ApiError("A complete inspection can't be canceled");
      const order = r.meta?.order || {};
      if (order.payment_intent && order.amount_cents && !r.meta?.refund) return this.refund(r, body);
      const was = r.status;
      return tellClaimer(update(r, {status: "canceled", meta: cancelChange(body.reason)}), was);
    },
    // POST /api/requests/{id}/reset: Reopen. A canceled job goes back to Received (status "new"). Its link is turned off (the page says the job is
    // no longer available) and kept with the job; the provider results stay, so it can be dispatched again.
    reset(r){
      if (r.status !== "canceled") throw new ApiError("Only a canceled inspection can be reopened");
      const at = nowIso(), link = r.meta?.link;
      const meta = {link: null, resets: [...(r.meta?.resets || []), {at, by: who, by_id: me.id, canceled: r.meta?.canceled || null}], canceled: null,
                    past_links: link ? [...(r.meta?.past_links || []), {...link, off_at: at}] : (r.meta?.past_links || [])};
      return update(r, {status: "new", meta});   // history records "new": Received again
    },
    // POST /api/requests/{id}/refund: the job's own share refunded, the job canceled, the customer told
    refund(r, body){
      const order = r.meta?.order || {};
      if (r.meta?.refund) throw new ApiError("This inspection was already refunded");
      if (!order.payment_intent || !order.amount_cents) throw new ApiError("Nothing was paid for this inspection, so there is nothing to refund");
      const at = nowIso();
      const change = {refund: {id: "re_" + alnum(24), status: "succeeded", amount_cents: +order.amount_cents, at, by: who, by_id: me.id}};
      if (r.status !== "canceled") Object.assign(change, cancelChange(body.reason));
      const to = recipient(r);
      if (to) change.emails = [...(r.meta?.emails || []), mail(to, mailSubject("canceled", veh(r.form, "your vehicle"), r.ref), {kind: "refunded"})];
      const was = r.status;
      return tellClaimer(update(r, {status: "canceled", meta: change}), was);
    },
  };
}

/* ---- the store ------------------------------------------------------ */

const Ctx = createContext(null);

export function PlatformStoreProvider({ children }){
  const [state, setState] = useState(load);
  const live = useRef(state);            // the latest state, so a write that follows another in the same tick sees it
  const timers = useRef(new Map());
  useEffect(() => { save(state); }, [state]);
  // another tab wrote the list (a provider claiming on the job link, say): take it, so this tab's next save can't undo it
  useEffect(() => {
    const onStorage = e => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try { const next = JSON.parse(e.newValue); if (next?.version === SEED_VERSION && Array.isArray(next.rows)) { live.current = withProviders(next); setState(live.current); } }
      catch { /* a half-written value: the next write brings it */ }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback(fn => { live.current = fn(live.current); setState(live.current); return live.current; }, []);
  const setRows = useCallback(rows => commit(s => ({...s, rows: typeof rows === "function" ? rows(s.rows) : rows})), [commit]);
  const patchRow = useCallback((id, fn) => setRows(rows => rows.map(r => r.id === id ? fn(r) : r)), [setRows]);
  const row = id => live.current.rows.find(r => r.id === id);

  // the search finishing: a fresh call sheet replaces the old one (the agent's answer, located and sorted)
  const finish = useCallback(id => {
    timers.current.delete(id);
    patchRow(id, r => r.search?.state !== "running" ? r : {...r, search: {...r.search, state: "done", done_at: nowIso(), error: null}, updated_at: nowIso(), result: lookupFor(r, r.updated_at, live.current.providers)});
  }, [patchRow]);
  const schedule = useCallback((id, ms) => {
    clearTimeout(timers.current.get(id));
    timers.current.set(id, setTimeout(() => finish(id), Math.max(0, ms)));
  }, [finish]);

  /** Start finding providers. The old results stay until the new ones land. Whether providers have been
   *  found is a detail of the job (r.search), not its status: the job stays New until its link goes live.
   *  `by` is who started it, for the job's activity ("Automatic" when a request arrives). */
  const fulfill = useCallback((id, by = "") => {
    const at = nowIso();
    patchRow(id, r => {
      if (r.search?.state === "running" || isClosed(r)) return r;
      return {...r, search: {state: "running", started_at: r.search?.started_at || at, at, by, error: null}, updated_at: at};
    });
    schedule(id, LOOKUP_MS);
  }, [patchRow, schedule]);

  // a lookup still running when the page was left finishes where it would have
  useEffect(() => {
    for (const r of state.rows) if (r.search?.state === "running" && !timers.current.has(r.id))
      schedule(r.id, LOOKUP_MS - (Date.now() - new Date(r.search.at).getTime()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => { for (const t of timers.current.values()) clearTimeout(t); }, []);

  /** One server call against the current record: the row it leaves is stored and handed back. */
  const call = useCallback((id, fn) => {
    const r = row(id); if (!r) throw new ApiError("No such request");
    const out = fn(createServer(live.current), r);
    const next = out.row || out;
    patchRow(id, () => next);
    return out;
  }, [patchRow]);
  const publishReport = useCallback((jobId, { reportUrl = "", filename = "", markDelivered = true, phase = null } = {}) => {
    const s = live.current;
    const r = s.rows.find(x => x.id === jobId);
    if (!r) throw new ApiError("No such request");
    const meUser = s.users.find(u => u.id === s.meId);
    const who = meUser?.name || meUser?.email || "Ops";
    const at = nowIso();
    const cleanUrl = String(reportUrl || "").trim();
    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) throw new ApiError("Report URL must start with http:// or https://");

    const sampleDocs = Object.values(REPORT_INDEX);
    const existingRepId = r.meta?.report?.id;
    const existingDoc = existingRepId ? s.reports.find(x => x.id === existingRepId) : null;
    const repId = existingRepId || reportId(at, hex(12));
    const safeFile = String(filename || r.meta?.report?.filename || r.meta?.report_processing?.filename || `${(r.form.make || "vehicle").replace(/\W/g, "")}_${(r.form.vin || r.ref || "report").slice(-6)}_inspection.pdf`);

    let nextReports = s.reports;
    let shareToken = existingDoc?.share?.token || hex(32);
    if (!existingDoc) {
      const tpl = sampleDocs[Math.abs(jobId.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0)) % sampleDocs.length];
      const nextDoc = {
        ...tpl,
        id: repId,
        source_report_id: tpl.id,
        filename: safeFile,
        uploaded_at: at,
        request_id: r.id,
        inspection_type: r.form.inspection_type || "condition",
        inspection_subtype: r.form.inspection_subtype || "general",
        org_id: r.org_id || s.orgs[0]?.id,
        uploaded_by: meUser?.id || null,
        uploaded_by_name: r.meta?.link?.claim?.company || who,
        vehicle: {
          ...tpl.vehicle,
          year: r.form.year ? Number(r.form.year) || r.form.year : tpl.vehicle?.year,
          make: r.form.make || tpl.vehicle?.make,
          model: r.form.model || tpl.vehicle?.model,
          trim: r.form.trim || "",
          vin: r.form.vin || tpl.vehicle?.vin,
        },
        inspection: {
          ...tpl.inspection,
          customer: r.org?.name || r.form.name || tpl.inspection?.customer,
          location: [r.form.city, r.form.state].filter(Boolean).join(", ") || tpl.inspection?.location,
          date: demoDay(Date.now()),
        },
        share: {token: shareToken, listing: hex(32)},
        ...(cleanUrl ? {external_url: cleanUrl} : {}),
      };
      nextReports = [nextDoc, ...s.reports];
    } else if (cleanUrl || filename) {
      nextReports = s.reports.map(doc => doc.id === repId ? {...doc, filename: safeFile, ...(cleanUrl ? {external_url: cleanUrl} : {})} : doc);
    }

    const hasAttachedReport = !!(r.meta?.report?.id || r.meta?.report_processing?.filename || cleanUrl || filename);
    if (markDelivered && !hasAttachedReport) {
      throw new ApiError("Attach a PDF or hosted Report URL before approving and sending to the client.");
    }
    const nextStatus = markDelivered ? "complete" : (r.status === "complete" ? "complete" : "prism_processing");
    const nextMeta = {
      ...r.meta,
      report: {
        ...(r.meta?.report || {}),
        id: repId,
        at: r.meta?.report?.at || at,
        filename: safeFile,
        share_token: shareToken,
        ...(cleanUrl ? {external_url: cleanUrl} : {}),
      },
      report_processing: {
        phase: phase || "ready",
        filename: safeFile,
        updated_at: at,
      },
      report_delivery: markDelivered
        ? {
            status: "delivered",
            method: "magic_link_email",
            report_id: repId,
            recipient: r.form.email || "",
            approved_by: who,
            approved_at: at,
            sent_at: at,
          }
        : {status: "pending", report_id: repId, recipient: r.form.email || "", updated_at: at},
      history: nextStatus !== r.status ? [...(r.meta?.history || []), {stage: nextStatus, at, method: markDelivered ? "magic_link_email" : undefined}] : (r.meta?.history || []),
      emails: markDelivered && r.form.email
        ? [...(r.meta?.emails || []), mail(r.form.email, mailSubject("complete", veh(r.form, "your vehicle"), r.ref), {kind: "complete"})]
        : (r.meta?.emails || []),
    };
    const nextRow = {...r, status: nextStatus, meta: nextMeta, updated_at: at};
    commit(prev => ({...prev, rows: prev.rows.map(x => x.id === jobId ? nextRow : x), reports: nextReports}));
    return nextRow;
  }, [commit]);

  const markDeliveredExternally = useCallback((jobId, { note = "" } = {}) => {
    const cleanNote = String(note || "").trim().slice(0, 300);
    if (!cleanNote) throw new ApiError("Enter a short delivery note explaining how the report was sent.");
    const s = live.current;
    const r = s.rows.find(x => x.id === jobId);
    if (!r) throw new ApiError("No such request");
    if (r.status === "canceled") throw new ApiError("Cannot mark a canceled order delivered");
    const meUser = s.users.find(u => u.id === s.meId);
    const who = meUser?.name || meUser?.email || "Ops";
    const at = nowIso();
    const nextMeta = {
      ...r.meta,
      report_delivery: {
        status: "delivered",
        method: "external_override",
        report_id: r.meta?.report?.id || null,
        recipient: r.form.email || "",
        approved_by: who,
        approved_at: at,
        sent_at: at,
        note: cleanNote,
      },
      history: [...(r.meta?.history || []), {stage: "complete", at, method: "external_override", by: who, detail: cleanNote}],
    };
    const nextRow = {...r, status: "complete", meta: nextMeta, updated_at: at};
    commit(prev => ({...prev, rows: prev.rows.map(x => x.id === jobId ? nextRow : x)}));
    return nextRow;
  }, [commit]);

  const createManualOrder = useCallback((payload = {}) => {
    const s = live.current;
    const meUser = s.users.find(u => u.id === s.meId);
    const who = meUser?.name || meUser?.email || "Ops";
    const name = String(payload.name || "").trim();
    const email = String(payload.email || "").trim().toLowerCase();
    if (!name) throw new ApiError("Enter the customer or contact name");
    if (!email || !email.includes("@")) throw new ApiError("Enter a valid customer email");
    const at = nowIso();
    const taken = new Set(s.rows.map(x => x.ref));
    const org = s.orgs.find(o => o.id === payload.org_id) || s.orgs.find(o => o.slug === "clairvo") || s.orgs[0];
    const ref = newLiveRef(taken, at, null, org?.type === "consumer" ? "C" : "E");
    const zip = String(payload.zip || "").trim();
    const vclass = payload.vehicle_class || "standard";
    const parsedPaid = payload.amount_cents !== undefined && payload.amount_cents !== null && payload.amount_cents !== ""
      ? Math.round(Number(payload.amount_cents))
      : costAt(zip, vclass);
    const costCents = Number.isFinite(parsedPaid) && parsedPaid >= 0 ? parsedPaid : costAt(zip, vclass);
    const payoutCents = payoutAt(zip, vclass);
    const filename = String(payload.filename || "").trim();
    const id = hex(12);
    const newRow = {
      id,
      ref,
      created_at: at,
      updated_at: at,
      status: "prism_processing",
      search: null,
      notes: String(payload.internal_notes || "").trim(),
      cost_cents: costCents,
      payout_cents: payoutCents,
      ordered_by: org?.type || "consumer",
      form: {
        name,
        email,
        phone: String(payload.phone || "").trim(),
        year: String(payload.year || "").trim(),
        make: String(payload.make || "").trim(),
        model: String(payload.model || "").trim(),
        vin: String(payload.vin || "").trim().toUpperCase(),
        vehicle_class: vclass,
        inspection_type: org?.type === "consumer" ? "consumer" : "condition",
        inspection_subtype: org?.type === "consumer" ? "pre-purchase" : "general",
        service_tier: "vinsight",
        address: String(payload.address || "").trim(),
        city: String(payload.city || "").trim(),
        state: String(payload.state || "").trim().toUpperCase(),
        zip,
        notes: String(payload.notes || "").trim(),
        specific_requests: "",
        customer_ref: String(payload.customer_ref || "").trim(),
        listing_url: "",
        reference_photos: [],
      },
      result: null,
      meta: {
        source: "manual",
        manual_order: {created_by: who, created_at: at, completed_on: String(payload.completed_on || demoDay(Date.now()))},
        emails: [],
        history: [{stage: "new", at}, {stage: "prism_processing", at}],
        report_processing: {phase: filename ? "ready" : "processing", filename: filename || "uploaded_report.pdf", updated_at: at},
        report_delivery: {status: "pending", recipient: email, created_at: at},
      },
      org_id: org?.id || null,
      user_id: meUser?.id || null,
      org: org ? {id: org.id, name: org.name, type: org.type} : null,
      partner: null,
    };
    commit(prev => ({...prev, rows: [newRow, ...prev.rows]}));
    if (filename) {
      return publishReport(id, {filename, markDelivered: false, phase: "ready"});
    }
    return newRow;
  }, [commit, publishReport]);

  const addProviderNote = useCallback((jobId, providerKey, { text = "", sentiment = "neutral", syncToMaster = false, shop = null } = {}) => {
    const cleanText = String(text || "").trim().slice(0, 600);
    if (!cleanText) throw new ApiError("Enter a note before saving");
    const sentVal = ["neutral", "positive", "caution"].includes(sentiment) ? sentiment : "neutral";
    const s = live.current;
    const r = s.rows.find(x => x.id === jobId);
    if (!r) throw new ApiError("No such request");
    const meUser = s.users.find(u => u.id === s.meId);
    const author = meUser?.name || meUser?.email || "Ops";
    const at = nowIso();
    const entry = {
      id: "pn_" + hex(8),
      timestamp: at,
      author,
      text: cleanText,
      sentiment: sentVal,
      jobRef: r.ref || "",
    };
    const shops = r.result?.shops || [];
    let matchedShop = shop;
    const nextShops = shops.map((sh, idx) => {
      const hit = shopKey(sh) === providerKey || String(idx) === String(providerKey) || (shop && sh.name === shop.name);
      if (!hit) return sh;
      matchedShop = sh;
      return {...sh, callNotes: [entry, ...(sh.callNotes || [])]};
    });
    const nextRow = {...r, result: {...(r.result || {}), shops: nextShops}, updated_at: at};
    commit(prev => {
      let nextProviders = prev.providers || [];
      if (syncToMaster) {
        const key = matchedShop ? shopKey(matchedShop) : providerKey;
        const cur = nextProviders.find(p => p.key === key);
        const masterRec = cur
          ? {
              ...cur,
              notesLog: [entry, ...(cur.notesLog || [])],
              log: [...(cur.log || []), {at, by: author, what: `Note from ${r.ref || "order"}`, detail: cleanText.slice(0, 120)}],
            }
          : {
              key,
              source: "search",
              status: "active",
              name: matchedShop?.name || "Inspector",
              metro: matchedShop?.metro || "",
              phone: matchedShop?.phone || "",
              assignmentSmsPhone: matchedShop?.phone || "",
              assignmentSmsSameAsCell: true,
              website: matchedShop?.website || "",
              coverageRadius: "35 mi",
              contact: {name: "", email: matchedShop?.email || "", cell: matchedShop?.phone || ""},
              secondaryContact: {name: "", role: "", email: "", phone: ""},
              vetting: {experience: matchedShop?.services || "", aseCertified: false, insurance: false, w9: false},
              documents: [],
              notes: "",
              notesLog: [entry],
              added_at: at,
              added_by: author,
              log: [{at, by: author, what: `Note from ${r.ref || "order"}`, detail: cleanText.slice(0, 120)}],
            };
        nextProviders = cur ? nextProviders.map(p => p.key === key ? masterRec : p) : [...nextProviders, masterRec];
      }
      return {
        ...prev,
        rows: prev.rows.map(x => x.id === jobId ? nextRow : x),
        providers: nextProviders,
      };
    });
    return entry;
  }, [commit]);

  const setMeta = useCallback((patch = {}) => {
    commit(prev => ({...prev, meta: {...prev.meta, ...patch}}));
    return live.current.meta;
  }, [commit]);

  const api = useMemo(() => ({
    patch: (id, body) => call(id, (s, r) => s.patch(r, body)),
    createLink: (id, body = {}) => call(id, (s, r) => s.createLink(r, body)),
    cancel: (id, body = {}) => call(id, (s, r) => s.cancel(r, body)),
    reset: id => call(id, (s, r) => s.reset(r)),
    setStatus: (id, nextStatus) => call(id, (s, r) => s.setStatus(r, nextStatus)),
    updatePricing: (id, body) => call(id, (s, r) => s.updatePricing(r, body)),
    toggleProviderContact: (id, providerKey, field) => call(id, (s, r) => s.toggleProviderContact(r, providerKey, field)),
    addProviderNote,
    publishReport,
    markDeliveredExternally,
    createManualOrder,
    setMeta,
  }), [call, addProviderNote, publishReport, markDeliveredExternally, createManualOrder, setMeta]);

  // provider records: contacts, self-service applicants, approval status, vetting flags, and hand-added inspectors.
  const providers = useMemo(() => {
    const who = () => { const u = live.current.users.find(x => x.id === live.current.meId); return u?.name || u?.email || ""; };
    const clean = v => String(v ?? "").trim().slice(0, 200);
    const contactOf = c => ({name: clean(c?.name), email: clean(c?.email), cell: clean(c?.cell)});
    const check = c => { if (c.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)) throw new ApiError("That email doesn't look right"); };
    const STATUS_LABELS_P = { pending_approval: "Pending Approval", active: "Active", paused: "Paused", declined: "Declined" };
    return {
      /** Save a provider's contact. `shop` is the provider as listed ({name, website, phone}, its key, its metro). */
      saveContact(shop, contact){
        const c = contactOf(contact); check(c);
        const at = nowIso(), by = who(), key = shop.key || shopKey(shop);
        const detail = [c.name, c.email, c.cell].filter(Boolean).join(" · ") || "Cleared";
        commit(s => {
          const list = s.providers || [], cur = list.find(p => p.key === key);
          const rec = cur ? {...cur, contact: c, log: [...(cur.log || []), {at, by, what: "Contact updated", detail}]}
            : {key, source: "search", status: "active", name: shop.name || "", metro: shop.metro || "", website: shop.website || "", phone: shop.phone || "",
               coverageRadius: shop.coverageRadius || "35 mi", contact: c, vetting: shop.vetting || null, notes: shop.notes || "", added_at: at, added_by: by,
               log: [{at, by, what: "Contact updated", detail}]};
          return {...s, providers: cur ? list.map(p => p.key === key ? rec : p) : [...list, rec]};
        });
        return c;
      },
      /** Transition an inspector's approval/roster status: pending_approval | active | paused | declined. */
      setStatus(shopOrKey, nextStatus){
        if (!STATUS_LABELS_P[nextStatus]) throw new ApiError("Invalid inspector status");
        const isObj = typeof shopOrKey === "object" && shopOrKey !== null;
        const key = isObj ? (shopOrKey.key || shopKey(shopOrKey)) : String(shopOrKey || "");
        if (!key) throw new ApiError("Unknown inspector");
        const at = nowIso(), by = who();
        const verb = nextStatus === "active" ? "Approved & activated" : nextStatus === "declined" ? "Declined application" : nextStatus === "paused" ? "Paused inspector" : "Moved to pending approval";
        let out = null;
        commit(s => {
          const list = s.providers || [], cur = list.find(p => p.key === key);
          const rec = cur
            ? {...cur, status: nextStatus, status_updated_at: at, status_updated_by: by, log: [...(cur.log || []), {at, by, what: verb, detail: STATUS_LABELS_P[nextStatus]}]}
            : {
                key,
                source: isObj ? (shopOrKey.source || "search") : "search",
                status: nextStatus,
                status_updated_at: at,
                status_updated_by: by,
                name: isObj ? (shopOrKey.name || "") : "",
                metro: isObj ? (shopOrKey.metro || "") : "",
                website: isObj ? (shopOrKey.website || "") : "",
                phone: isObj ? (shopOrKey.phone || "") : "",
                coverageRadius: isObj ? (shopOrKey.coverageRadius || "35 mi") : "35 mi",
                contact: isObj && shopOrKey.contact ? contactOf(shopOrKey.contact) : {name: "", email: "", cell: ""},
                vetting: isObj ? (shopOrKey.vetting || null) : null,
                notes: isObj ? (shopOrKey.notes || "") : "",
                added_at: at,
                added_by: by,
                log: [{at, by, what: verb, detail: STATUS_LABELS_P[nextStatus]}],
              };
          out = rec;
          return {...s, providers: cur ? list.map(p => p.key === key ? rec : p) : [...list, rec]};
        });
        return out;
      },
      /** Update full inspector record (base ZIP/address, region, SMS phone, secondary contact, docs, status, notes). */
      update(shop, patch = {}){
        const key = shop.key || shopKey(shop);
        if (!key) throw new ApiError("Unknown inspector");
        const c = patch.contact !== undefined ? contactOf(patch.contact) : contactOf(shop.contact);
        check(c);
        const secIn = patch.secondaryContact;
        const secondaryContact = secIn !== undefined
          ? {name: clean(secIn?.name), role: clean(secIn?.role), email: clean(secIn?.email), phone: clean(secIn?.phone)}
          : (shop.secondaryContact || {name: "", role: "", email: "", phone: ""});
        if (secondaryContact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(secondaryContact.email)) {
          throw new ApiError("Secondary contact email doesn't look right");
        }
        const status = patch.status && STATUS_LABELS_P[patch.status] ? patch.status : (shop.status || "active");
        const at = nowIso(), by = who();
        let out = null;
        commit(s => {
          const list = s.providers || [], cur = list.find(p => p.key === key);
          const docs = Array.isArray(patch.documents) ? patch.documents : (cur?.documents || shop.documents || []);
          const hasDoc = t => docs.some(d => d.type === t);
          const prevVetting = cur?.vetting || shop.vetting || {experience: "", aseCertified: false, insurance: false, w9: false};
          const vetting = {
            ...(patch.vetting ? {...prevVetting, ...patch.vetting, experience: String(patch.vetting.experience ?? prevVetting.experience ?? "").trim().slice(0, 300)} : prevVetting),
            aseCertified: hasDoc("ase") || !!(patch.vetting ? patch.vetting.aseCertified : prevVetting.aseCertified),
            insurance: hasDoc("coi") || !!(patch.vetting ? patch.vetting.insurance : prevVetting.insurance),
            w9: hasDoc("w9") || !!(patch.vetting ? patch.vetting.w9 : prevVetting.w9),
          };
          const baseLocIn = patch.baseLocation;
          const baseLocation = baseLocIn !== undefined
            ? {address: clean(baseLocIn?.address), city: clean(baseLocIn?.city), state: clean(baseLocIn?.state).toUpperCase().slice(0, 2), zip: clean(baseLocIn?.zip).slice(0, 10)}
            : (cur?.baseLocation || shop.baseLocation || null);
          const smsSame = patch.assignmentSmsSameAsCell !== undefined ? !!patch.assignmentSmsSameAsCell : (cur?.assignmentSmsSameAsCell ?? shop.assignmentSmsSameAsCell ?? true);
          const assignmentSmsPhone = smsSame
            ? (c.cell || clean(patch.phone ?? cur?.phone ?? shop.phone))
            : clean(patch.assignmentSmsPhone ?? cur?.assignmentSmsPhone ?? shop.assignmentSmsPhone);
          const rec = {
            ...(cur || {key, source: shop.source || "search", added_at: at, added_by: by, log: [], notesLog: []}),
            name: clean(patch.name ?? cur?.name ?? shop.name),
            metro: clean(patch.metro ?? cur?.metro ?? shop.metro ?? "Rural / Independent"),
            baseLocation,
            phone: clean(patch.phone ?? cur?.phone ?? shop.phone),
            assignmentSmsPhone,
            assignmentSmsSameAsCell: smsSame,
            website: clean(patch.website ?? cur?.website ?? shop.website),
            coverageRadius: clean(patch.coverageRadius ?? cur?.coverageRadius ?? shop.coverageRadius ?? "35 mi"),
            status,
            contact: c,
            secondaryContact,
            vetting,
            documents: docs,
            notes: String(patch.notes ?? cur?.notes ?? shop.notes ?? "").trim().slice(0, 1000),
            notesLog: cur?.notesLog || shop.notesLog || [],
            log: [...(cur?.log || []), {at, by, what: "Inspector updated", detail: STATUS_LABELS_P[status]}],
          };
          out = rec;
          return {...s, providers: cur ? list.map(p => p.key === key ? rec : p) : [...list, rec]};
        });
        return out;
      },
      /** Append a timestamped note directly to an Inspector's master Internal Notes & Audit Log. */
      addMasterNote(shop, { text = "", sentiment = "neutral", jobRef = "" } = {}){
        const cleanText = String(text || "").trim().slice(0, 600);
        if (!cleanText) throw new ApiError("Enter a note before adding");
        const key = shop.key || shopKey(shop);
        if (!key) throw new ApiError("Unknown inspector");
        const sentVal = ["neutral", "positive", "caution"].includes(sentiment) ? sentiment : "neutral";
        const at = nowIso(), by = who();
        const entry = {id: "mn_" + hex(8), timestamp: at, author: by, text: cleanText, sentiment: sentVal, jobRef: clean(jobRef)};
        commit(s => {
          const list = s.providers || [], cur = list.find(p => p.key === key);
          const rec = cur
            ? {...cur, notesLog: [entry, ...(cur.notesLog || [])], log: [...(cur.log || []), {at, by, what: "Note added", detail: cleanText.slice(0, 120)}]}
            : {
                key,
                source: shop.source || "search",
                status: shop.status || "active",
                name: shop.name || "",
                metro: shop.metro || "",
                baseLocation: shop.baseLocation || null,
                phone: shop.phone || "",
                assignmentSmsPhone: shop.assignmentSmsPhone || shop.phone || "",
                assignmentSmsSameAsCell: true,
                website: shop.website || "",
                coverageRadius: shop.coverageRadius || "35 mi",
                contact: contactOf(shop.contact),
                secondaryContact: shop.secondaryContact || {name: "", role: "", email: "", phone: ""},
                vetting: shop.vetting || {experience: shop.services || "", aseCertified: false, insurance: false, w9: false},
                documents: shop.documents || [],
                notes: shop.notes || "",
                notesLog: [entry],
                added_at: at,
                added_by: by,
                log: [{at, by, what: "Note added", detail: cleanText.slice(0, 120)}],
              };
          return {...s, providers: cur ? list.map(p => p.key === key ? rec : p) : [...list, rec]};
        });
        return entry;
      },
      /** Attach or replace a compliance document (w9 | coi | ase | other) on an inspector record. */
      addDocument(shop, { type = "other", filename = "", sizeLabel = "" } = {}){
        const docType = ["w9", "coi", "ase", "other"].includes(type) ? type : "other";
        const fname = clean(filename);
        if (!fname) throw new ApiError("Select a file to upload");
        const key = shop.key || shopKey(shop);
        const at = nowIso(), by = who();
        const doc = {id: "doc_" + hex(8), type: docType, filename: fname, sizeLabel: clean(sizeLabel), uploadedAt: at};
        const labels = {w9: "W-9", coi: "COI", ase: "ASE / Certs", other: "Document"};
        commit(s => {
          const list = s.providers || [], cur = list.find(p => p.key === key);
          const prevDocs = cur?.documents || shop.documents || [];
          const nextDocs = docType === "other" ? [doc, ...prevDocs] : [doc, ...prevDocs.filter(d => d.type !== docType)];
          const prevV = cur?.vetting || shop.vetting || {experience: shop.services || "", aseCertified: false, insurance: false, w9: false};
          const nextV = {
            ...prevV,
            w9: prevV.w9 || docType === "w9",
            insurance: prevV.insurance || docType === "coi",
            aseCertified: prevV.aseCertified || docType === "ase",
          };
          const rec = cur
            ? {...cur, documents: nextDocs, vetting: nextV, log: [...(cur.log || []), {at, by, what: `Uploaded ${labels[docType]}`, detail: fname}]}
            : {
                key,
                source: shop.source || "search",
                status: shop.status || "active",
                name: shop.name || "",
                metro: shop.metro || "",
                baseLocation: shop.baseLocation || null,
                phone: shop.phone || "",
                assignmentSmsPhone: shop.assignmentSmsPhone || shop.phone || "",
                assignmentSmsSameAsCell: true,
                website: shop.website || "",
                coverageRadius: shop.coverageRadius || "35 mi",
                contact: contactOf(shop.contact),
                secondaryContact: shop.secondaryContact || {name: "", role: "", email: "", phone: ""},
                vetting: nextV,
                documents: nextDocs,
                notes: shop.notes || "",
                notesLog: shop.notesLog || [],
                added_at: at,
                added_by: by,
                log: [{at, by, what: `Uploaded ${labels[docType]}`, detail: fname}],
              };
          return {...s, providers: cur ? list.map(p => p.key === key ? rec : p) : [...list, rec]};
        });
        return doc;
      },
      /** Remove a compliance document by id from an inspector record. */
      removeDocument(shop, docId){
        const key = shop.key || shopKey(shop);
        const at = nowIso(), by = who();
        commit(s => {
          const list = s.providers || [], cur = list.find(p => p.key === key);
          if (!cur) return s;
          const target = (cur.documents || []).find(d => d.id === docId);
          const nextDocs = (cur.documents || []).filter(d => d.id !== docId);
          const has = t => nextDocs.some(d => d.type === t);
          const prevV = cur.vetting || {experience: "", aseCertified: false, insurance: false, w9: false};
          const nextV = {
            ...prevV,
            w9: target?.type === "w9" ? has("w9") : prevV.w9,
            insurance: target?.type === "coi" ? has("coi") : prevV.insurance,
            aseCertified: target?.type === "ase" ? has("ase") : prevV.aseCertified,
          };
          const rec = {...cur, documents: nextDocs, vetting: nextV, log: [...(cur.log || []), {at, by, what: "Removed document", detail: target?.filename || docId}]};
          return {...s, providers: list.map(p => p.key === key ? rec : p)};
        });
      },
      /** Add a provider by hand: joins the active roster (or pending queue if specified). */
      add(form){
        const name = clean(form.name), metro = clean(form.metro) || "Rural / Independent", website = clean(form.website), phone = clean(form.phone), c = contactOf(form.contact);
        if (!name) throw new ApiError("Enter the business or inspector name");
        const baseLoc = {
          address: clean(form.baseLocation?.address),
          city: clean(form.baseLocation?.city),
          state: clean(form.baseLocation?.state).toUpperCase().slice(0, 2),
          zip: clean(form.baseLocation?.zip).slice(0, 10),
        };
        if (!baseLoc.zip && !baseLoc.city) throw new ApiError("Enter a base city or ZIP code");
        check(c);
        const sec = {
          name: clean(form.secondaryContact?.name),
          role: clean(form.secondaryContact?.role),
          email: clean(form.secondaryContact?.email),
          phone: clean(form.secondaryContact?.phone),
        };
        if (sec.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sec.email)) throw new ApiError("Secondary contact email doesn't look right");
        const key = shopKey({name, website, phone});
        if ((live.current.providers || []).some(p => p.key === key)) throw new ApiError("That inspector is already listed");
        const status = STATUS_LABELS_P[form.status] ? form.status : "active";
        const docs = Array.isArray(form.documents) ? form.documents : [];
        const has = t => docs.some(d => d.type === t);
        const smsSame = form.assignmentSmsSameAsCell !== false;
        const assignmentSmsPhone = smsSame ? (c.cell || phone) : clean(form.assignmentSmsPhone);
        const at = nowIso(), by = who();
        const locLabel = [baseLoc.city, baseLoc.state, baseLoc.zip].filter(Boolean).join(" ") || metro;
        const rec = {
          key,
          source: "manual",
          status,
          name,
          metro,
          baseLocation: baseLoc,
          website,
          phone,
          assignmentSmsPhone,
          assignmentSmsSameAsCell: smsSame,
          coverageRadius: clean(form.coverageRadius) || "40 mi",
          contact: c,
          secondaryContact: sec,
          documents: docs,
          metrics: { completedJobs: 0 },
          vetting: {
            experience: String(form.vetting?.experience || "").trim().slice(0, 300),
            aseCertified: !!form.vetting?.aseCertified || has("ase"),
            insurance: !!form.vetting?.insurance || has("coi"),
            w9: !!form.vetting?.w9 || has("w9"),
          },
          notes: String(form.notes || "").trim().slice(0, 1000),
          notesLog: [],
          added_at: at,
          added_by: by,
          log: [{at, by, what: "Inspector added", detail: `${locLabel} · ${STATUS_LABELS_P[status]}`}],
        };
        commit(s => ({...s, providers: [...(s.providers || []), rec]}));
        return rec;
      },
    };
  }, [commit]);

  // the auth service (authServer.js): reads answer from the latest state; writes store what they leave
  const auth = useMemo(() => {
    const read = name => (...args) => createAuth(live.current)[name](...args);
    const write = name => (...args) => { const { state: next, out } = createAuth(live.current)[name](...args); commit(() => next); return out; };
    return {
      me: read("me"), listOrgs: read("listOrgs"), members: read("members"), supers: read("supers"),
      createOrg: write("createOrg"), updateOrg: write("updateOrg"), addMember: write("addMember"),
      renameOrg: write("renameOrg"), invite: write("invite"), revokeInvitation: write("revokeInvitation"), setRole: write("setRole"),
      removeMember: write("removeMember"), inviteTeam: write("inviteTeam"), revokeSuper: write("revokeSuper"), updateMe: write("updateMe"),
    };
  }, [commit]);

  // the client portal's server (portalServer.js). A request it creates starts its lookup by itself,
  // as portal.py does when the agent is on: the same simulated search as the console's Find providers.
  const portal = useMemo(() => {
    const read = name => (...args) => createPortal(live.current)[name](...args);
    const write = name => (...args) => { const { state: next, out } = createPortal(live.current)[name](...args); commit(() => next); return out; };
    return {
      me: read("me"), reports: read("reports"), listJobs: read("listJobs"), getJob: read("getJob"),
      report: read("report"), reportOrg: read("reportOrg"), shared: read("shared"), team: read("team"), billing: read("billing"), inspection: read("inspection"),
      chooseWorkspace: write("chooseWorkspace"), setViewRole: write("setViewRole"), cancelJob: write("cancelJob"), deleteReport: write("deleteReport"),
      teamWrite: (name, ...args) => write("teamWrite")(name, ...args), rename: write("rename"),
      view: write("view"), claim: write("claim"), reject: write("reject"),
      createJob: body => { const out = write("createJob")(body); fulfill(out.id, "Automatic"); return out; },
      createBulk: body => { const out = write("createBulk")(body); out.created.forEach(r => fulfill(r.id, "Automatic")); return out; },
    };
  }, [commit, fulfill]);

  const reset = useCallback(() => {
    for (const t of timers.current.values()) clearTimeout(t);
    timers.current.clear();
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* nothing stored */ }
    commit(() => buildSeed());
  }, [commit]);

  const value = useMemo(() => ({
    rows: state.rows, reports: state.reports, providerRecords: state.providers || [], orgs: state.orgs, users: state.users, memberships: state.memberships, me: state.users.find(u => u.id === state.meId), meta: state.meta, seededAt: state.seededAt,
    setRows, fulfill, reset, api, auth, portal, providers,
  }), [state, setRows, fulfill, reset, api, auth, portal, providers]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePlatform(){
  const v = useContext(Ctx);
  if (!v) throw new Error("usePlatform must be used inside PlatformStoreProvider");
  return v;
}
