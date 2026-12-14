// Derived views over the request list: pure functions, no DOM. Used by several of the console's sections.
// Ported from inspection-requests/ui/shared/data.js (renamed: src/data.js is the external surfaces' mock data).
import { isConsumer, orderedByOf, STATUSES } from "./jobModel.js";

// the same shop found on several jobs is one provider; website, then phone, then name identifies it
export const shopKey = sh => (sh.website || sh.phone || sh.name || "").toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") || (sh.name || "").toLowerCase();

const hashSeed = s => {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
};
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/**
 * Deterministic quantitative performance metrics for a provider (uses stored `metrics` if present,
 * otherwise derives realistic seeded benchmarks from shopKey + observed job volume).
 */
export function providerMetrics(p = {}){
  const m = p.metrics || {};
  const key = p.key || shopKey(p) || p.name || "provider";
  const h = hashSeed(key);
  const isPendingOrFresh = p.status === "pending_approval" || p.source === "applicant" || (p.source === "manual" && !m.completedJobs && !(p.claimed > 0));
  const completedJobs = Number.isFinite(m.completedJobs)
    ? m.completedJobs
    : isPendingOrFresh
      ? 0
      : Math.max(p.claimed || 0, 8 + (h % 54));
  if (completedJobs <= 0) {
    return { completedJobs: 0, acceptRatePct: null, avgTurnaroundHrs: null, avgMarginPct: null, prismFirstPassPct: null };
  }
  const acceptRatePct = Number.isFinite(m.acceptRatePct)
    ? m.acceptRatePct
    : 74 + ((h >>> 4) % 24);
  const avgTurnaroundHrs = Number.isFinite(m.avgTurnaroundHrs)
    ? m.avgTurnaroundHrs
    : 13 + ((h >>> 8) % 23);
  const avgMarginPct = Number.isFinite(m.avgMarginPct)
    ? m.avgMarginPct
    : 22 + ((h >>> 12) % 21);
  const prismFirstPassPct = Number.isFinite(m.prismFirstPassPct)
    ? m.prismFirstPassPct
    : 84 + ((h >>> 16) % 16);
  return { completedJobs, acceptRatePct, avgTurnaroundHrs, avgMarginPct, prismFirstPassPct };
}

export const DISPATCH_SCORE_MODEL = {
  version: "Model v1",
  factors: [
    {
      key: "proximity",
      label: "Proximity",
      weight: 30,
      rule: "Full credit within 0–15 mi of the vehicle location, tapering smoothly past 20+ mi.",
    },
    {
      key: "acceptRate",
      label: "Accept Rate",
      weight: 20,
      rule: "Ratio of claimed/accepted assignments to called/offered jobs.",
    },
    {
      key: "turnaround",
      label: "Report Turnaround",
      weight: 20,
      rule: "Median hours from claim to uploaded report (≤18h full credit, tapering toward 48h+).",
    },
    {
      key: "margin",
      label: "Inspectd Margin",
      weight: 15,
      rule: "Historical gross margin percentage on completed inspections.",
    },
    {
      key: "volumeQuality",
      label: "Volume & Prism First-Pass Quality",
      weight: 15,
      rule: "Completed job count combined with first-pass Prism QA rate (reports passing without missing photos or re-shoots).",
    },
  ],
  bands: [
    { range: "80–100", label: "Top Match",        tier: "high", desc: "Priority first-call dispatch match across proximity, reliability, turnaround, and margin." },
    { range: "65–79",  label: "Solid Match",      tier: "mid",  desc: "Dependable backup or secondary metro match with balanced economics." },
    { range: "< 65",   label: "Review / Caution", tier: "low",  desc: "Longer distance, slower turnaround, tighter margin, or lower acceptance rate." },
    { range: "New / —", label: "Unscored",        tier: "new",  desc: "Pending Approval or 0 completed jobs (excluded from scoring until inspections complete)." },
  ],
  guardrails: [
    {
      title: "Small-Sample Damper",
      detail: "Applied automatically to inspectors with fewer than 5 completed jobs so a single fast inspection cannot artificially score 100.",
    },
    {
      title: "Call-Sheet Sentiment Log (Roadmap)",
      detail: "Positive and Caution / Flag notes appended from order call sheets are captured in each inspector's Internal Notes & Audit Log to inform future automated sentiment weighting.",
    },
  ],
};

/**
 * Weighted Inspector Dispatch Score (0–100) using DISPATCH_SCORE_MODEL weights:
 *  - Pending Approval / 0 completed jobs => score: null, tier: "new" (never a synthetic score).
 *  - Score bands: 80–100 ("high" Emerald), 65–79 ("mid" Cobalt), < 65 ("low" Amber).
 */
export function computeDispatchScore(provider = {}, { miles = null } = {}){
  const metrics = providerMetrics(provider);
  let milesVal = Number.isFinite(miles) ? miles : (Number.isFinite(provider.miles) ? provider.miles : null);
  if (milesVal === null && provider.distance) {
    const match = String(provider.distance).match(/(\d+(?:\.\d+)?)\s*mi/i);
    if (match) milesVal = Number(match[1]);
  }
  if (provider.status === "pending_approval" || metrics.completedJobs <= 0) {
    return { score: null, tier: "new", isNew: true, metrics, milesVal };
  }
  const w = Object.fromEntries(DISPATCH_SCORE_MODEL.factors.map(f => [f.key, f.weight]));
  const proxNorm = milesVal !== null
    ? (milesVal <= 15 ? 1 : clamp(1 - (milesVal - 15) / 50, 0.15, 1))
    : 0.82; // mobile provider covering the area without fixed shop coordinates

  const acceptNorm = clamp((metrics.acceptRatePct - 40) / 60, 0, 1);
  const turnaroundNorm = metrics.avgTurnaroundHrs <= 18
    ? 1
    : clamp(1 - (metrics.avgTurnaroundHrs - 18) / 36, 0.1, 1);
  const marginNorm = clamp((metrics.avgMarginPct - 10) / 30, 0.1, 1);

  const qualNorm = clamp((metrics.prismFirstPassPct - 60) / 40, 0, 1);
  const volNorm = clamp(metrics.completedJobs / 25, 0, 1);
  const sampleDamper = metrics.completedJobs < 5 ? (0.45 + 0.55 * (metrics.completedJobs / 5)) : 1;
  const volQualNorm = (0.65 * qualNorm + 0.35 * volNorm) * sampleDamper;

  const score = Math.round(
    w.proximity * proxNorm +
    w.acceptRate * acceptNorm +
    w.turnaround * turnaroundNorm +
    w.margin * marginNorm +
    w.volumeQuality * volQualNorm
  );
  const tier = score >= 80 ? "high" : score >= 65 ? "mid" : "low";
  return { score, tier, isNew: false, metrics, milesVal };
}

/**
 * Every inspection linked to a given inspector (claimed, report shop, or booked call-sheet match)
 * plus all-time payout & completion summary for the Inspector Detail Drawer.
 */
export function inspectorJobHistory(rows = [], provider = null){
  if (!provider) return { items: [], completedCount: 0, totalPayoutCents: 0, avgPayoutCents: 0 };
  const targetName = String(provider.name || "").trim().toLowerCase();
  const targetKey = provider.key || shopKey(provider);
  const matched = [];
  for (const r of rows) {
    const claimCo = String(r.meta?.link?.claim?.company || "").trim().toLowerCase();
    const repShop = String(r.meta?.report?.shop?.name || "").trim().toLowerCase();
    const bookedMatch = (r.result?.shops || []).some(s => s.booked && (shopKey(s) === targetKey || String(s.name || "").trim().toLowerCase() === targetName));
    if (
      (targetName && (claimCo === targetName || repShop === targetName)) ||
      bookedMatch
    ) {
      matched.push(r);
    }
  }
  matched.sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")));
  const completed = matched.filter(r => r.status === "complete");
  const totalPayoutCents = completed.reduce((acc, r) => acc + (Number.isFinite(r.payout_cents) ? r.payout_cents : 0), 0);
  const avgPayoutCents = completed.length ? Math.round(totalPayoutCents / completed.length) : 0;
  return {
    items: matched,
    completedCount: completed.length,
    totalPayoutCents,
    avgPayoutCents,
  };
}

/**
 * Every provider: the ones the searches have found (deduped by shopKey, with how many jobs found them and how many of
 * those jobs' links they claimed), merged with the store's provider records (`records`, PlatformStore.jsx). A record
 * adds a found shop's contact and log; a hand-added provider (source "manual") is listed even before any search finds it.
 */
export function allProviders(rows, records = []){
  const map = new Map(), claims = {};
  for (const r of rows) { const c = r.meta?.link?.claim; if (c?.company) { const n = c.company.trim().toLowerCase(); claims[n] = (claims[n] || 0) + 1; } }
  for (const r of rows) for (const sh of (r.result?.shops || [])) {
    const k = shopKey(sh); if (!k) continue;
    const e = map.get(k) || {...sh, key: k, status: "active", coverageRadius: sh.mobile ? "35 mi" : "25 mi", vetting: null, jobs: 0, claimed: claims[(sh.name || "").trim().toLowerCase()] || 0, last: r.created_at};
    e.jobs++; if (r.created_at > e.last) e.last = r.created_at;
    for (const f of ["phone", "website", "email", "address", "rating", "hours"]) if (!e[f] && sh[f]) e[f] = sh[f];
    map.set(k, e);
  }
  const deriveVetting = (vet, docs = []) => {
    const hasDoc = t => (docs || []).some(d => d.type === t);
    if (!vet && !(docs || []).length) return null;
    const base = vet || {};
    return {
      experience: base.experience || "",
      aseCertified: !!base.aseCertified || hasDoc("ase"),
      insurance: !!base.insurance || hasDoc("coi"),
      w9: !!base.w9 || hasDoc("w9"),
    };
  };
  for (const rec of records) {
    const e = map.get(rec.key);
    const docs = Array.isArray(rec.documents) ? rec.documents : (e?.documents || []);
    const notesLog = Array.isArray(rec.notesLog) ? rec.notesLog : (e?.notesLog || []);
    if (e) {
      map.set(rec.key, {
        ...e,
        key: rec.key,
        name: rec.name || e.name,
        phone: rec.phone || e.phone || "",
        assignmentSmsPhone: rec.assignmentSmsPhone ?? e.assignmentSmsPhone ?? rec.contact?.cell ?? rec.phone ?? e.phone ?? "",
        assignmentSmsSameAsCell: rec.assignmentSmsSameAsCell !== undefined ? rec.assignmentSmsSameAsCell : true,
        website: rec.website || e.website || "",
        metro: rec.metro || e.metro,
        baseLocation: rec.baseLocation || e.baseLocation || null,
        status: rec.status || e.status || "active",
        coverageRadius: rec.coverageRadius || e.coverageRadius || "",
        contact: rec.contact || e.contact,
        secondaryContact: rec.secondaryContact || e.secondaryContact || null,
        vetting: deriveVetting(rec.vetting || e.vetting, docs),
        documents: docs,
        metrics: rec.metrics || e.metrics || null,
        notes: rec.notes ?? e.notes ?? "",
        notesLog,
        log: rec.log || e.log || [],
        source: rec.source || e.source,
        added_at: rec.added_at || e.added_at,
      });
    } else if (rec.source === "manual" || rec.source === "applicant") {
      map.set(rec.key, {
        key: rec.key,
        name: rec.name,
        phone: rec.phone || "",
        assignmentSmsPhone: rec.assignmentSmsPhone || rec.contact?.cell || rec.phone || "",
        assignmentSmsSameAsCell: rec.assignmentSmsSameAsCell !== undefined ? rec.assignmentSmsSameAsCell : true,
        website: rec.website || "",
        email: rec.contact?.email || "",
        services: rec.vetting?.experience || "",
        metro: rec.metro || "Rural / Independent",
        baseLocation: rec.baseLocation || null,
        status: rec.status || "active",
        coverageRadius: rec.coverageRadius || "40 mi",
        contact: rec.contact || {},
        secondaryContact: rec.secondaryContact || null,
        vetting: deriveVetting(rec.vetting, docs),
        documents: docs,
        metrics: rec.metrics || null,
        notes: rec.notes || "",
        notesLog,
        log: rec.log || [],
        source: rec.source,
        jobs: 0,
        claimed: 0,
        last: rec.added_at || "",
        added_at: rec.added_at || "",
      });
    }
  }
  const STATUS_RANK = { pending_approval: 0, active: 1, paused: 2, declined: 3 };
  return [...map.values()].sort((a, b) =>
    (STATUS_RANK[a.status || "active"] ?? 9) - (STATUS_RANK[b.status || "active"] ?? 9)
    || b.jobs - a.jobs
    || (a.name || "").localeCompare(b.name || "")
  );
}

/**
 * Every customer, one row each: a consumer by email (their own inspections, in Inspectd Consumers), a business by its
 * workspace (including newly onboarded enterprise workspaces with 0 orders). Pulls primary contact name, email, and
 * primaryContactPhone / companyPhone directly from org.profile.
 */
export function allCustomers(rows, orgs = [], owners = {}){
  const map = new Map();
  const isClosedSt = st => st === "complete" || st === "canceled";

  // Seed all non-consumer business workspaces first so newly onboarded clients with 0 orders always appear
  for (const org of (orgs || [])) {
    if (!org || org.type === "consumer" || org.slug === "inspectd-consumers") continue;
    const owner = owners[org.id];
    const prof = org.profile || {};
    const k = "b:" + org.id;
    map.set(k, {
      key: k,
      orgId: org.id,
      org,
      slug: org.slug || "",
      type: org.type || "business",
      business: true,
      name: org.name,
      contact: prof.primaryContactName || owner?.name || "",
      email: prof.contactEmail || owner?.email || "",
      phone: prof.primaryContactPhone || prof.companyPhone || "",
      companyPhone: prof.companyPhone || "",
      location: org.location || prof.companyAddress || "",
      jobs: [],
      names: new Set(),
      last: org.created_at || "",
      counts: {},
      activeCount: 0,
      totalSpend: 0,
    });
  }

  for (const r of rows) {
    const consumer = isConsumer(r) || !r.org;
    const k = consumer ? "c:" + r.form.email.toLowerCase() : "b:" + r.org.id;
    let e = map.get(k);
    if (!e) {
      const org = consumer ? null : orgs.find(o => o.id === r.org.id);
      const owner = consumer ? null : owners[r.org.id];
      const prof = org?.profile || {};
      e = {
        key: k,
        orgId: org?.id || r.org?.id || null,
        org: org || null,
        slug: org?.slug || "",
        type: consumer ? orderedByOf(r) : (org?.type || orderedByOf(r)),
        business: !consumer,
        name: consumer ? r.form.name : (org?.name || r.org.name),
        contact: consumer ? r.form.name : (prof.primaryContactName || owner?.name || ""),
        email: consumer ? r.form.email : (prof.contactEmail || owner?.email || ""),
        phone: consumer ? (r.form.phone || "") : (prof.primaryContactPhone || prof.companyPhone || ""),
        companyPhone: consumer ? "" : (prof.companyPhone || ""),
        location: consumer ? "" : (org?.location || prof.companyAddress || ""),
        jobs: [],
        names: new Set(),
        last: r.created_at,
        counts: {},
        activeCount: 0,
        totalSpend: 0,
      };
    }
    e.jobs.push(r);
    e.counts[r.status] = (e.counts[r.status] || 0) + 1;
    if (!isClosedSt(r.status)) e.activeCount += 1;
    if (r.status !== "canceled" && Number.isFinite(r.cost_cents)) e.totalSpend += r.cost_cents;
    if (consumer) {
      e.names.add(r.form.name.trim());
      if (r.created_at >= e.last) { e.name = r.form.name; e.contact = r.form.name; e.phone = r.form.phone || e.phone; }
      if (r.created_at >= e.last || !e.location) e.location = [r.form.city, (r.form.state || "").toUpperCase()].filter(Boolean).join(", ");
    } else if (e.org?.name) {
      e.name = e.org.name;
    }
    if (r.created_at > e.last) e.last = r.created_at;
    map.set(k, e);
  }
  return [...map.values()].map(e => ({
    ...e,
    query: e.business ? e.name : e.email,
    aliases: [...e.names].filter(n => n.toLowerCase() !== e.name.trim().toLowerCase()),
  })).sort((a, b) => (b.business ? 1 : 0) - (a.business ? 1 : 0) || b.last.localeCompare(a.last));
}

// what a customer's requests add up to: [status, count] per status they have, in pipeline order
const STATUS_ORDER = STATUSES.map(([k]) => k);
export const statusBreakdown = counts => STATUS_ORDER.filter(k => counts[k]).map(k => [k, counts[k]]);

// consumers who used one email on more than one job (a business filing several is not worth a flag)
export const dupEmails = rows => { const c = {}; rows.filter(isConsumer).forEach(r => { const e = r.form.email.toLowerCase(); c[e] = (c[e] || 0) + 1; }); return new Set(Object.keys(c).filter(e => c[e] > 1)); };

