/*
 * The client portal's side of the server, as pure functions on the stored state. What Kavin's portal
 * gateway does (inspection-dashboard/apps/jobs_service, accounts_service, common/auth.py) and what it
 * forwards to (inspection-requests/apps/requests/portal.py, views.client_view, store.validate_form),
 * folded into one hop. Writes return {state, out}; refusals throw ApiError carrying the status and,
 * for a bulk upload, the per-row errors.
 */
import { ApiError, createAuth } from "./authServer.js";
import { PROVIDER_TERMS_VERSION, mailSubject, payoutAt, costAt, shareLink } from "./seed.js";
import { newLiveRef, normRef } from "./jobRef.js";
import { vehicleName } from "./vehicleName.js";
import { INSPECTION_TYPES, VEHICLE_CLASSES, classifyInspection, typesFor, consumerTypeAllowed, CONSUMER_TYPE_RULE, classifyClass, inspectionLabel, classLabel, subtypesOf,
         requirementsFor, TIME_WINDOWS, PROPOSE_DAYS, plannedLabel, DECLINE_REASONS, STATUS_LABELS } from "./jobModel.js";
import { vinCheck } from "./vin.js";
import { getWorkspaceConfig, canViewPricing } from "./workspaceConfig.js";

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, "0")).join("").slice(0, n);
const mailId = () => `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`;
const alnum = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"[b % 62]).join("");
const fail = (status, message, extra = {}) => Object.assign(new ApiError(message), {status, body: {error: message, ...extra}});

// one vocabulary on every surface: the job's stored status keys, and the words for them (docs/platform/decisions.md, "Job statuses")
export const STAGES = ["new", "dispatching", "claimed", "prism_processing", "complete", "canceled"];
const STAGE_LABELS = STATUS_LABELS.customer;   // the customer's words: the first status is "Submitted"
const ROLE_LABEL = {OWNER: "Owner", ADMIN: "Admin", USER: "User", SUPER: "Inspectd team"};

/* ---- the taxonomy and the form (jobModel.js; requests/store.py) ---- */

const TYPE_KEYS = INSPECTION_TYPES.map(([k]) => k), CLASS_KEYS = VEHICLE_CLASSES.map(([k]) => k);

const FIELDS = ["name", "email", "phone", "year", "make", "model", "vin", "vehicle_class", "inspection_type", "inspection_subtype", "service_tier", "address", "city", "state", "zip", "notes", "specific_requests", "customer_ref", "listing_url"];
const REQUIRED = ["name", "address", "city", "state", "zip", "inspection_type"];
const ZIP = /^\d{5}(-\d{4})?$/;
// store.validate_form: the form as it is kept, or the fields that are missing or invalid
function validateForm(form){
  const c = Object.fromEntries(FIELDS.map(k => [k, String(form[k] ?? "").trim()]));
  c.email = c.email.toLowerCase(); c.state = c.state.toUpperCase(); c.zip = c.zip.replace(/ /g, "");
  c.customer_ref = c.customer_ref.slice(0, 40);   // "Your reference": a unit number, stock number or PO
  c.listing_url = c.listing_url.slice(0, 500);
  c.specific_requests = c.specific_requests.slice(0, 600);
  c.service_tier = c.service_tier || "vinsight";
  const problems = REQUIRED.filter(k => !c[k]);
  if (c.zip && !ZIP.test(c.zip)) problems.push("zip");
  if (c.email && !c.email.includes("@")) problems.push("email");
  if (c.inspection_type && !TYPE_KEYS.includes(c.inspection_type)) problems.push("inspection_type");
  if (c.inspection_subtype && !subtypesOf(c.inspection_type).some(([k]) => k === c.inspection_subtype)) problems.push("inspection_subtype");
  c.inspection_subtype = c.inspection_subtype || null;
  if (!CLASS_KEYS.includes(c.vehicle_class)) problems.push("vehicle_class");
  if (problems.length) throw new ApiError("Missing or invalid: " + [...new Set(problems)].join(", "));
  return c;
}
// jobs_service._intake_problem: the location and the on-site contact, all in one message
function intakeProblem(row, defaults = null, { emailOptional = false } = {}){
  for (const k of ["name", "email", "phone"]) if (!String(row[k] ?? "").trim() && defaults && String(defaults[k] ?? "").trim()) row[k] = String(defaults[k]).trim();
  const missing = ["address", "city", "state", "zip"].filter(k => !String(row[k] ?? "").trim());
  if (!missing.includes("zip") && !ZIP.test(String(row.zip).trim())) missing.push("zip");
  const contactKeys = emailOptional ? ["name", "phone"] : ["name", "email", "phone"];
  const contact = contactKeys.filter(k => !String(row[k] ?? "").trim());
  const email = String(row.email ?? "").trim();
  if (email && !email.includes("@")) contact.push("email");
  if (!contact.includes("phone") && !/\d{7,}/.test(String(row.phone).replace(/\D/g, ""))) contact.push("phone");
  const all = [...missing, ...contact];
  return all.length ? "Missing or invalid: " + all.join(", ") : null;
}
// jobs_service._classify: canonical type, subtype and vehicle class, or what is wrong. The old type names and
// "designation" are still read, so older lists import.
// A business workspace can't order the Consumer type (jobModel.consumerTypeAllowed).
function classify(row, orderedBy = "consumer"){
  const t = classifyInspection(row.inspection_type, row.inspection_subtype, orderedBy);
  if (!t) return `Unknown inspection type '${[row.inspection_type, row.inspection_subtype].filter(Boolean).join(" / ")}' (use one of: ${typesFor(orderedBy).map(([k]) => k).join(", ")}, with a subtype where it has one)`;
  if (t.inspection_type === "consumer" && !consumerTypeAllowed(orderedBy)) return CONSUMER_TYPE_RULE;
  const c = classifyClass(row.vehicle_class || row.designation);
  if (!c) return `Unknown vehicle class '${row.vehicle_class || row.designation}' (use one of: ${CLASS_KEYS.join(", ")})`;
  Object.assign(row, t); row.vehicle_class = c; delete row.designation;
  return null;
}

/* ---- what a client sees of a job (views.client_view, then the gateway's _client_view) ---- */

const shopCard = s => s && (s.name || "").trim() ? Object.fromEntries(["name", "phone", "email", "address", "website", "hours"].map(k => [k, String(s[k] || "")])) : null;
const STAGE_ORDER = STAGES;
/**
 * The status a customer sees: the job's own, the same word Inspectd staff see. A job is Dispatching from the moment its
 * job link is created, not while providers are only being looked up (that stays a detail of a Submitted job).
 */
export function portalStage(r){
  return STAGES.includes(r.status) ? r.status : "new";
}
function historyOf(r){
  const meta = r.meta || {}, seen = {}, stage = portalStage(r);
  for (const h of meta.history || []) if (STAGES.includes(h.stage) && h.at) seen[h.stage] = h.at;   // a reopened job: the latest time each was reached
  seen.new ??= r.created_at;
  if ((stage === "claimed" || stage === "prism_processing" || stage === "complete") && !seen.claimed) {
    const at = meta.link?.claim?.at;
    if (at) seen.claimed = at;
  }
  if (stage === "prism_processing" && !seen.prism_processing) seen.prism_processing = r.updated_at;
  if (stage === "complete" && !seen.complete && meta.report?.at) seen.complete = meta.report.at;
  if (stage === "canceled" && !seen.canceled && meta.canceled?.at) seen.canceled = meta.canceled.at;
  // only the stages up to where the job is now (a reset job starts over)
  const upto = stage === "canceled" ? STAGE_ORDER : STAGE_ORDER.slice(0, STAGE_ORDER.indexOf(stage) + 1);
  return upto.filter(s => seen[s]).map(s => ({stage: s, at: seen[s]}));
}
// who claimed the job, as a shop card: their company, else their name
const claimShop = r => { const c = r.meta?.link?.claim; return c ? {name: c.company || c.name, phone: c.phone, email: c.email} : null; };
export function clientView(r, reports = [], { includeCost = false } = {}){
  const shops = r.result?.shops || [], rep = r.meta?.report;
  let report = rep?.id ? {id: rep.id, at: rep.at || "", filename: rep.filename || "", shop: shopCard(rep.shop) || shopCard(claimShop(r))} : null;
  if (!report) {   // _our_reports: a report in the store the request service never heard about
    const ours = reports.filter(x => x.request_id === r.id).sort((a, b) => (b.uploaded_at || "").localeCompare(a.uploaded_at || ""))[0];
    if (ours && (!r.org_id || r.org_id === ours.org_id)) report = {id: ours.id, at: ours.uploaded_at || "", filename: ours.filename || "", from_records: true};
  }
  const repDoc = report ? reports.find(x => x.id === report.id) : null;
  if (report && repDoc?.share?.token) {
    report = {
      ...report,
      share_token: repDoc.share.token,
      reportUrl: shareLink(repDoc.share.token),
      ...(repDoc.external_url ? {external_url: repDoc.external_url} : {}),
    };
  }
  const stage = portalStage(r);
  // a job with a report is named as its report names the car (vehicleName.js): the form carries the report's trim
  const trim = repDoc?.vehicle?.trim || "";
  const cost_cents = includeCost
    ? (stage === "canceled" ? 0 : (r.cost_cents ?? r.meta?.order?.amount_cents ?? costAt(r.form?.zip, r.form?.vehicle_class)))
    : undefined;
  // no planned date: the provider's proposed day stays in the Operations console (docs/platform/decisions.md)
  return {id: r.id, ref: r.ref || "", customer_ref: r.form.customer_ref || "", stage, stage_label: STAGE_LABELS[stage], created_at: r.created_at, updated_at: r.updated_at, form: trim && !r.form.trim ? {...r.form, trim} : r.form,
          org_id: r.org_id, user_id: r.user_id, shops_found: r.search?.state === "done" ? shops.length : null, lookup_pending: !r.search || r.search.state === "running",
          report, history: historyOf(r), can_cancel: canCancel(r), canceled: r.meta?.canceled || null,
          inspector_instructions: r.meta?.inspector_instructions || [],
          ...(includeCost ? {cost_cents} : {})};
}
const canCancel = r => ["new", "dispatching"].includes(r.status) && !r.meta?.report?.id;

/* ---- the portal server ---------------------------------------------------- */

export function createPortal(state){
  const me = state.users.find(u => u.id === state.meId);
  const orgById = id => state.orgs.find(o => o.id === id) || null;
  // common/auth.workspaces_of: memberships first, then for a SUPER account every other workspace as SUPER
  const workspaces = () => {
    const mine = state.memberships.filter(m => m.user_id === me.id).sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      .map(m => ({org: orgById(m.org_id), role: m.role})).filter(w => w.org);
    if (me.is_super) {
      const seen = new Set(mine.map(w => w.org.id));
      for (const o of [...state.orgs].sort((a, b) => a.created_at.localeCompare(b.created_at))) if (!seen.has(o.id)) mine.push({org: o, role: "SUPER"});
    }
    return mine;
  };
  // the current workspace: the one chosen (the workspace cookie) when it is still theirs, else the first
  const current = () => { const ws = workspaces(); return ws.find(w => w.org.id === state.portal?.orgId) || ws[0] || null; };
  const activeRole = () => {
    const cur = current();
    const base = cur?.role || (me.is_super ? "SUPER" : null);
    const preview = me.is_super && ["OWNER", "ADMIN", "USER"].includes(state.portal?.viewRole) ? state.portal.viewRole : null;
    return preview || base;
  };
  const showCost = () => canViewPricing(activeRole());
  const actorRole = oid => me.is_super ? "OWNER" : state.memberships.find(m => m.org_id === oid && m.user_id === me.id)?.role || null;
  const ws = () => { const c = current(); if (!c) throw fail(409, "Choose the workspace this inspection belongs to before creating it"); return c.org; };
  const withState = patch => ({...state, ...patch});
  // reports_service.without_urls: the inspector's name and private urls stay on the server; portal lists receive share_token for Copy link
  const withoutUrls = ({uploaded_by_name, share, pdf_url, raw_text, ...doc}, { includeShare = false } = {}) => {
    if (doc.inspection && "inspector" in doc.inspection) { const {inspector, ...i} = doc.inspection; doc.inspection = i; }
    if (includeShare && share?.token) doc.share_token = share.token;
    return doc;
  };
  // a report as it goes out: its job's reference (and, for the workspace, the customer's own); never the internal id
  const withJob = doc => { const row = state.rows.find(x => x.id === doc.request_id); return {...doc, job_ref: row?.ref || "", customer_ref: row?.form.customer_ref || ""}; };
  const taken = () => new Set(state.rows.map(x => x.ref).filter(Boolean));   // every reference in use, for newRef
  const recipient = r => ((r.user_id && state.users.find(u => u.id === r.user_id)?.email) || r.form?.email || "").trim();
  // a link turned off (a reset job's old link) is no longer valid
  // The job behind a link: its one live link, or a link a reset turned off (the job is then no longer available)
  const byToken = token => {
    const r = token && state.rows.find(x => x.meta?.link?.token === token || (x.meta?.past_links || []).some(l => l.token === token));
    if (!r) throw fail(404, "This link is not valid. Ask your contact for a new one.");
    if (r.meta?.link?.token !== token || r.meta.link.off_at) throw fail(410, "This inspection is no longer available. Inspectd may send a new link if it needs an inspector again.");
    return r;
  };
  const putLink = (r, link, extra = {}) => ({...r, ...extra, meta: {...r.meta, ...(extra.meta || {}), link}});
  const save = next => withState({rows: state.rows.map(x => x.id === next.id ? next : x)});
  // booking._instance: what the page behind the link may see; the customer stays anonymous to the provider.
  // `viewer` is the browser asking: the claimer sees the job as theirs, a decliner as declined, anyone else as taken once claimed.
  // What the job card may show, and in which state, for the browser asking (`viewer`). Before a claim it shows what a
  // provider needs to decide: payout, vehicle, inspection and what the report covers, city and state, the customer's
  // notes. The address, the on-site contact and the lot's contact are for the provider who claimed it.
  const instance = (r, viewer) => {
    const f = r.form, link = r.meta.link, rep = r.meta?.report || {}, rv = r.meta?.revroom || {}, lot = rv.location || {}, c = link.claim;
    const mine = !!(c && viewer && c.viewer === viewer), declined = !c && !!viewer && link.declines.some(d => d.viewer === viewer);
    const state = r.status === "complete" ? "complete" : mine ? "claimed" : c ? "taken" : declined ? "declined" : "open";
    const site = {name: lot.name || "", contact_name: lot.contact_name || "", contact_phone: lot.contact_phone || ""};
    return {
      request_id: r.id, ref: r.ref || "", state, payout_cents: r.payout_cents ?? null,
      vehicle: [f.year, f.make, f.model].filter(Boolean).join(" ") || "Vehicle", vehicle_class: f.vehicle_class || "standard", vehicle_class_label: classLabel(f.vehicle_class || "standard"),
      inspection: inspectionLabel(f), requirements: requirementsFor(f), where: [f.city, (f.state || "").toUpperCase()].filter(Boolean).join(", "),
      notes: f.notes || "", timeframe: f.timeframe || "",
      listing: rv.title_status || rv.damage?.length ? {title_status: rv.title_status || "", mileage: rv.mileage ?? null, damage: rv.damage || []} : null,
      declined_at: declined ? link.declines.filter(d => d.viewer === viewer).at(-1).at : null,
      uploaded_at: r.status === "complete" ? rep.at || "" : "",
      terms: {url: "", version: PROVIDER_TERMS_VERSION, summary: "By claiming this inspection you agree to the Inspectd provider terms, including that Inspectd may keep, alter, own and freely use the completed report."},
      ...(mine ? {
        claim: {at: c.at, name: c.name, company: c.company, proposed_time: c.proposed_time || null},
        customer_ref: f.customer_ref || "",   // the customer's own reference, for the provider who claimed it only
        planned: r.meta?.scheduled_at || plannedLabel(c.proposed_time),
        vin: f.vin || "", address: [f.address, f.city, f.state, f.zip].filter(Boolean).join(", "),
        contact: {name: f.name || "", phone: f.phone || ""},
        site: Object.values(site).some(Boolean) ? site : null,
      } : {}),
    };
  };
  // a new job's reference uses INS-E-YYMM-XXXX (Enterprise) or INS-C-YYMM-XXXX (Consumer)
  const newRow = (form, org, ts, meta, refs) => ({id: hex(12), ref: newLiveRef(refs, ts, null, org?.type === "consumer" ? "C" : "E"), created_at: ts, updated_at: ts, status: "new", search: null, notes: "",
    payout_cents: payoutAt(form.zip, form.vehicle_class), cost_cents: costAt(form.zip, form.vehicle_class), ordered_by: org.type || "consumer", form, result: null, meta, org_id: org.id, user_id: me.id,
    org: {id: org.id, name: org.name, type: org.type || "consumer"}, partner: null});

  return {
    // GET /api/me
    me(){
      const cur = current(), role = activeRole();
      return {user: {id: me.id, name: me.name, email: me.email, role, role_label: ROLE_LABEL[role] || "", is_super: !!me.is_super, has_password: !!me.has_password, google_linked: !!me.google_linked},
              account: cur ? {id: cur.org.id, name: cur.org.name, slug: cur.org.slug, type: cur.org.type || "consumer", plan: "pilot", profile: cur.org.profile || null, config: cur.org.config || null} : {id: "", name: me.is_super ? "Inspectd" : "", slug: "", plan: "", profile: null, config: null},
              role, viewRole: state.portal?.viewRole || null, authenticated: true,
              workspaces: workspaces().map(w => ({id: w.org.id, name: w.org.name, slug: w.org.slug, role: w.role, role_label: ROLE_LABEL[w.role] || "", current: !!cur && w.org.id === cur.org.id})),
              ...(me.is_super ? {console_url: "/dashboard"} : {})};
    },
    // Role preview switcher for Inspectd super-accounts to verify Owner / Admin / User permissions
    setViewRole(role){
      if (!me.is_super) throw fail(403, "Role preview is restricted");
      const next = ["OWNER", "ADMIN", "USER"].includes(role) ? role : null;
      return {state: withState({portal: {...state.portal, viewRole: next}}), out: {ok: true, role: next}};
    },
    // POST /auth/workspace
    chooseWorkspace(orgId){
      const match = workspaces().find(w => w.org.id === orgId);
      if (!match) throw fail(403, "That workspace is not yours");
      return {state: withState({portal: {...state.portal, orgId}}), out: {ok: true, org: match.org, role: match.role}};
    },
    // GET /api/reports: the chosen workspace's reports, newest first, as they go out on the wire (without_urls)
    reports(){
      const org = current()?.org;
      return {reports: state.reports.filter(r => r.org_id === org?.id).map(d => withJob(withoutUrls(d, {includeShare: true}))), llm: false, cloud: true, max_part: 4194304};
    },
    // GET /api/reports/{id}: the row the store keeps; the viewer adds the document it fetches (reportDoc)
    report(id){
      const doc = state.reports.find(r => r.id === id);
      if (!doc || !(me.is_super || doc.org_id === current()?.org.id)) throw fail(404, "No such report");
      return withJob(withoutUrls(doc, {includeShare: true}));
    },
    // DELETE /api/reports/{id}: the Inspectd team only. The job keeps its link to the report (the request service is not told)
    deleteReport(id){
      const doc = state.reports.find(r => r.id === id);
      if (!doc || !(me.is_super || doc.org_id === current()?.org.id)) throw fail(404, "No such report");
      if (!me.is_super) throw fail(403, "Reports are managed by the Inspectd team");
      return {state: withState({reports: state.reports.filter(r => r.id !== id)}), out: {ok: true}};
    },
    // which workspace a report is kept in, for the console's hand-off (the Inspectd team sees every one)
    reportOrg(id){
      const doc = state.reports.find(r => r.id === id);
      return doc && workspaces().some(w => w.org.id === doc.org_id) ? doc.org_id : null;
    },
    // GET /api/r/{token}: one report, for whoever holds its link; nothing about whose workspace it sits in
    shared(token){
      const doc = state.reports.find(r => r.share?.token === token);
      if (!doc) throw fail(404, "No such report");
      // the job's reference, not the customer's own: the share page goes to people outside the workspace
      const {org_id, uploaded_by, request_id, linked, link_error, llm_error, customer_ref, ...view} = withJob(withoutUrls(doc));
      return view;
    },

    /* ---- Team and Settings (accounts_service): the auth service's rules, in the current workspace ---- */
    // GET /api/team
    team(){
      const org = current()?.org;
      if (!org) throw fail(404, "Your account is not in a workspace yet");
      const data = createAuth(state).members(org.id);
      const effective = activeRole();
      return {...data, role: effective === "SUPER" ? "OWNER" : effective, me: me.id};
    },
    // GET /api/billing: Owner / Admin spend roll-up & monthly statements (strictly forbidden for User role)
    billing(){
      const org = current()?.org;
      if (!org) throw fail(404, "Your account is not in a workspace yet");
      if (!showCost()) throw fail(403, "Billing and spend data is restricted to workspace Owners and Admins");
      const completed = state.rows
        .filter(r => r.org_id === org.id && portalStage(r) === "complete")
        .map(r => {
          const completedAt = r.meta?.report?.at || r.updated_at || r.created_at;
          const cost_cents = r.cost_cents ?? r.meta?.order?.amount_cents ?? costAt(r.form?.zip, r.form?.vehicle_class);
          return {
            id: r.id, ref: r.ref || "", customer_ref: r.form?.customer_ref || "",
            completed_at: completedAt, created_at: r.created_at,
            vehicle: vehicleName(r.form || {}) || "Vehicle",
            vin: r.form?.vin || "",
            location: [r.form?.city, r.form?.state].filter(Boolean).join(", "),
            vehicle_class: r.form?.vehicle_class || "standard",
            cost_cents,
          };
        })
        .sort((a, b) => b.completed_at.localeCompare(a.completed_at));
      const completedCount = completed.length;
      const totalSpendCents = completed.reduce((sum, item) => sum + item.cost_cents, 0);
      const avgCostCents = completedCount ? Math.round(totalSpendCents / completedCount) : 0;
      const now = new Date();
      const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const byMonth = new Map();
      for (const item of completed) {
        const d = new Date(item.completed_at);
        const key = isNaN(d) ? "unknown" : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (!byMonth.has(key)) {
          const label = isNaN(d) ? "Unknown" : d.toLocaleDateString("en-US", {month: "long", year: "numeric"});
          byMonth.set(key, {
            periodKey: key, label,
            statementId: `INV-${key.replace("-", "")}`,
            count: 0, totalCents: 0,
            status: key === currentMonthKey ? "Current Period" : "Paid",
            items: [],
          });
        }
        const st = byMonth.get(key);
        st.count += 1;
        st.totalCents += item.cost_cents;
        st.items.push(item);
      }
      const statements = [...byMonth.values()].sort((a, b) => b.periodKey.localeCompare(a.periodKey));
      return {completedCount, totalSpendCents, avgCostCents, statements, lineItems: completed};
    },
    teamWrite(name, ...args){   // addMember, invite, revokeInvitation, setRole, removeMember, renameOrg, updateProfile
      const org = current()?.org;
      if (!org) throw fail(404, "Your account is not in a workspace yet");
      if (!showCost()) throw fail(403, "Account management is restricted to workspace Owners and Admins");
      try { return createAuth(state)[name](org.id, ...args); }
      catch (e) { throw fail(e.status || 403, e.message); }
    },
    // PATCH /api/me
    rename(name){
      try { return createAuth(state).updateMe(name); } catch (e) { throw fail(422, e.message); }
    },

    /* ---- the inspector's page, /inspect/<token> (requests/booking.py) ---- */
    // GET /api/inspect/{token}: the job card. A link a reset turned off, or a canceled job, is "gone": a short message
    // with the vehicle, rather than an error.
    inspection(token, viewer = ""){
      const r = token && state.rows.find(x => x.meta?.link?.token === token || (x.meta?.past_links || []).some(l => l.token === token));
      if (!r) throw fail(404, "This link is not valid. Ask whoever sent it to you for a new one.");
      const off = r.meta.link?.token !== token || !!r.meta.link.off_at;
      if (off || r.status === "canceled") {
        const f = r.form;
        return {state: "gone", why: off ? "reset" : "canceled", request_id: r.id, ref: r.ref || "", vehicle: [f.year, f.make, f.model].filter(Boolean).join(" ") || "Vehicle",
                vehicle_class: f.vehicle_class || "standard", vehicle_class_label: classLabel(f.vehicle_class || "standard"),
                inspection: inspectionLabel(f), where: [f.city, (f.state || "").toUpperCase()].filter(Boolean).join(", ")};
      }
      return instance(r, viewer);
    },
    // a provider opened the link: one view per page load. The console's "Open" is a preview and never calls this.
    view(token, viewer = ""){
      const r = byToken(token), link = r.meta.link;
      const next = putLink(r, {...link, views: [...link.views, {at: nowIso(), viewer: String(viewer || "")}]});
      return {state: save(next), out: {ok: true}};
    },
    // POST /api/inspect/{token}/claim: the first provider to claim gets the job, with who they are and the terms accepted.
    // The job is Claimed and the customer told. Everyone else's view of the link shows it taken.
    claim(token, body = {}, viewer = ""){
      const r = byToken(token), link = r.meta.link;
      if (r.status === "canceled") throw fail(409, "This inspection was canceled");
      if (link.claim) {
        if (viewer && link.claim.viewer === viewer) return {state, out: {ok: true, claim: link.claim, status: r.status}};
        throw fail(409, "This inspection has been taken by another provider.");
      }
      const v = k => String(body[k] || "").trim().slice(0, 120);
      const missing = ["name", "company", "phone"].filter(k => !v(k));
      if (missing.length) throw fail(422, `Please give your ${missing.join(", ")}`);
      if (v("email") && !v("email").includes("@")) throw fail(422, "That email doesn't look right");
      const pt = body.proposed_time || {}, day = /^\d{4}-\d{2}-\d{2}$/.test(pt.date || "") ? new Date(`${pt.date}T00:00:00`) : null;
      const today = new Date(); today.setHours(0, 0, 0, 0);
      if (!day || isNaN(day) || !TIME_WINDOWS.some(([k]) => k === pt.window)) throw fail(422, "Say when you can inspect it: a date and morning, afternoon or evening");
      if (day < today || (day - today) / 864e5 > PROPOSE_DAYS) throw fail(422, `Pick a date from today to ${PROPOSE_DAYS} days out`);
      if (!body.accept_terms) throw fail(422, "Accept the terms to claim this inspection");
      const at = nowIso();
      const claim = {at, name: v("name"), company: v("company"), phone: v("phone"), email: v("email"), viewer: String(viewer || ""), provider_id: null,
                     terms: {version: PROVIDER_TERMS_VERSION, accepted_at: at}, proposed_time: {date: pt.date, window: pt.window}};
      const status = ["new", "dispatching"].includes(r.status) ? "claimed" : r.status;
      const meta = {...r.meta};
      if (status !== r.status) {   // the customer is told the job is Claimed (client.status_changed)
        meta.history = [...(r.meta.history || []), {stage: status, at}];
        const to = recipient(r);
        if (to) meta.emails = [...(r.meta.emails || []), {to, subject: mailSubject("claimed", vehicleName(r.form) || "your vehicle", r.ref), at, sent: true, id: mailId(), kind: "claimed"}];
      }
      const next = putLink({...r, status, updated_at: at, meta}, {...link, claim});
      return {state: save(next), out: {ok: true, claim, status}};
    },
    // POST /api/inspect/{token}/reject: a provider passes, with a reason and, if they like, who they are. The job is
    // unchanged: the link stays live for everyone else and the status stays as it was (open dispatch).
    reject(token, body = {}, viewer = ""){
      const r = byToken(token), link = r.meta.link;
      if (link.claim && viewer && link.claim.viewer === viewer) throw fail(409, "You claimed this inspection; ask Inspectd if you can no longer do it");
      if (!DECLINE_REASONS.includes(body.reason)) throw fail(422, "Pick a reason from the list");   // the card's short list
      const decline = {at: nowIso(), reason: String(body.reason || "").trim().slice(0, 300), name: String(body.name || "").trim().slice(0, 120), viewer: String(viewer || ""), provider_id: null};
      const next = putLink({...r, updated_at: decline.at}, {...link, declines: [...link.declines, decline]});
      return {state: save(next), out: {ok: true, status: r.status}};
    },
    // GET /api/jobs
    listJobs(){
      const org = current()?.org;
      const includeCost = showCost();
      const rows = state.rows.filter(r => r.org_id === org?.id).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return {requests: rows.map(r => clientView(r, state.reports, {includeCost})), stages: STAGES};
    },
    // GET /api/jobs/{ref}: any job of a workspace the account acts in (a SUPER account acts in all), by its reference in
    // any case, with or without the dash. An internal id is still read, so an old link can be sent on to the reference.
    getJob(key){
      const k = normRef(key), r = state.rows.find(x => k ? x.ref === k : x.id === key);
      if (!r || !r.org_id || !actorRole(r.org_id)) throw fail(404, "No such request");
      return clientView(r, state.reports, {includeCost: showCost()});
    },
    // POST /api/jobs: the gateway's checks, then portal.create_request
    createJob(body){
      const org = ws();
      const wsConfig = getWorkspaceConfig(org);
      body = {...body};
      const vinRaw = String(body.vin || "").trim();
      if (!vinRaw) throw fail(422, "Missing or invalid: vin");
      const v = vinCheck(vinRaw);
      if (!v.ok) throw fail(422, `Invalid VIN: ${v.reason}`);
      body.vin = v.vin;
      body.service_tier = "vinsight";
      const problem = intakeProblem(body, null, {emailOptional: true}) || classify(body, org?.type);
      if (problem) throw fail(422, problem);
      const form = Object.fromEntries(FIELDS.map(k => [k, body[k]]));
      form.name = form.name || me.name;   // name falls back to the signed-in person; email stays blank when they leave it off
      if (!wsConfig.featureFlags.showListingUrl) form.listing_url = "";
      let clean;
      try { clean = validateForm(form); } catch (e) { throw fail(422, e.message); }
      if (Array.isArray(body.reference_photos)) {
        clean.reference_photos = body.reference_photos
          .filter(p => p && typeof p.dataUrl === "string" && p.dataUrl.startsWith("data:image/"))
          .slice(0, 6)
          .map(p => ({id: String(p.id || hex(6)), name: String(p.name || "photo.jpg").slice(0, 80), dataUrl: p.dataUrl}));
      } else {
        clean.reference_photos = [];
      }
      if (wsConfig.featureFlags.allowScopeDeselect && Array.isArray(body.excluded_scope)) {
        clean.excluded_scope = body.excluded_scope.filter(s => typeof s === "string").slice(0, 20);
      } else {
        clean.excluded_scope = [];
      }
      const ts = nowIso(), row = newRow(clean, org, ts, {}, taken());
      row.meta = {
        emails: [{to: clean.email, subject: mailSubject("new", vehicleName(clean) || "your vehicle", row.ref), at: ts, sent: true, id: mailId(), kind: "submitted"}],
        history: [{stage: "new", at: ts}],
        source: "portal",
        inspector_instructions: [...wsConfig.defaultInspectorInstructions],
      };
      return {state: withState({rows: [row, ...state.rows]}), out: {...clientView(row, state.reports, {includeCost: showCost()}), auto_start: false}};
    },
    // POST /api/jobs/bulk: the gateway sorts rows into kept, skipped and incomplete; portal.create_requests_bulk
    // creates the kept ones together, or nothing at all
    createBulk(body){
      const org = ws();
      const rows = Array.isArray(body.rows) ? body.rows : [];
      const keep = [], keptIndex = [], skipped = [], incomplete = [];
      rows.forEach((raw, i) => {
        const r = {...(raw || {})};
        const problem = intakeProblem(r, body);
        if (problem) { incomplete.push({row: i + 1, error: problem}); return; }
        if (String(r.vin || "").trim()) {
          const v = vinCheck(r.vin);
          if (!v.ok) { skipped.push({row: i + 1, vin: r.vin, error: `Invalid VIN: ${v.reason}`}); return; }
          r.vin = v.vin;
        }
        const p = classify(r, org?.type);
        if (p) { skipped.push({row: i + 1, vin: r.vin || "", error: p}); return; }
        keep.push(r); keptIndex.push(i + 1);
      });
      if (incomplete.length) throw fail(422, `${incomplete.length} of ${rows.length} rows need attention; nothing was created`, {errors: incomplete});
      if (rows.length && !keep.length) throw fail(422, `${skipped.length} of ${rows.length} rows could not be accepted; nothing was created`, {errors: skipped, skipped});
      if (!keep.length) throw fail(422, "Send at least one row");
      if (keep.length > 200) throw fail(422, "At most 200 requests per upload");
      const forms = [], errors = [];
      keep.forEach((row, i) => {
        const form = Object.fromEntries(FIELDS.map(k => [k, row[k]]));
        form.name = form.name || body.name || me.name; form.email = form.email || body.email || me.email; form.phone = form.phone || body.phone || "";
        try { forms.push(validateForm(form)); } catch (e) { errors.push({row: keptIndex[i], error: e.message}); }
      });
      if (errors.length) throw fail(422, `${errors.length} of ${keep.length} rows need attention; nothing was created`, {errors});
      // one write for the whole list: every request shares its moment of creation
      const wsConfig = getWorkspaceConfig(org);
      const refs = taken(), ts = nowIso(), created = forms.map(f => newRow(f, org, ts, {source: "portal-bulk", history: [{stage: "new", at: ts}], inspector_instructions: [...wsConfig.defaultInspectorInstructions]}, refs));
      const n = created.length;
      // one email for the list: the status, the first car and its reference, and how many more
      const subject = n === 1 ? mailSubject("new", vehicleName(forms[0]) || "your vehicle", created[0].ref)
        : `${STATUS_LABELS.customer.new}: ${n} vehicles · ${created[0].ref} and ${n - 1} more`;
      created[0].meta = {...created[0].meta, emails: [{to: forms[0].email, subject, at: ts, sent: true, id: mailId(), kind: "submitted"}]};
      return {state: withState({rows: [...created, ...state.rows]}), out: {created: created.map(r => clientView(r, state.reports, {includeCost: showCost()})), count: n, auto_start: false, fulfill_urls: [], skipped}};
    },
    // POST /api/jobs/{id}/cancel: only while it is still being sourced
    cancelJob(id, reason = ""){
      const r = state.rows.find(x => x.id === id);
      if (!r || !r.org_id || !actorRole(r.org_id)) throw fail(404, "No such inspection");
      if (r.status === "canceled") return {state, out: {...clientView(r, state.reports), already: true}};
      if (!["new", "dispatching"].includes(r.status)) throw fail(409, "An inspector has already been booked for this inspection; ask Inspectd to cancel it");
      if (!canCancel(r)) throw fail(409, "An inspector is already booked for this request, so it can no longer be canceled here. Contact the Inspectd team and they will sort it out.");
      const at = nowIso(), canceled = {at, by: me.name || me.email, by_id: me.id, reason: String(reason || "").trim().slice(0, 300)};
      // a job the customer paid for (a consumer's, or a shopper's through a partner's embed) is refunded and the customer told,
      // as the console's cancel does
      const order = r.meta?.order || {}, paid = order.payment_intent && order.amount_cents && !r.meta?.refund;
      const refund = paid ? {refund: {id: "re_" + alnum(24), status: "succeeded", amount_cents: +order.amount_cents, at, by: me.name || me.email, by_id: me.id},
        emails: [...(r.meta?.emails || []), {to: r.form.email, subject: mailSubject("canceled", vehicleName(r.form) || "your vehicle", r.ref),
                 at, sent: true, id: mailId(), kind: "refunded"}]} : {};
      const next = {...r, status: "canceled", updated_at: at, meta: {...r.meta, ...refund, canceled, history: [...(r.meta?.history || []), {stage: "canceled", at}]}};
      return {state: withState({rows: state.rows.map(x => x.id === id ? next : x)}), out: clientView(next, state.reports, {includeCost: showCost()})};
    },
  };
}
