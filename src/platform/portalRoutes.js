/*
 * The client portal's pages and where the old ones land (Portal.jsx). Pure, so it can be checked on its own.
 * Fewer pages than Kavin's (docs/platform/decisions.md, "Simplicity"): Overview, Vehicles, Invoices and the Inspectd
 * AI page were folded into Jobs, Reports and Settings, and their paths redirect.
 */

import { normRef } from "./jobRef.js";
import { canViewPricing } from "./workspaceConfig.js";

// path -> sidebar item and page
export const ROUTES = [
  [/^\/jobs$/, "jobs", "jobs"],
  [/^\/jobs\/new$/, "jobs", "new"],
  [/^\/jobs\/bulk$/, "jobs", "bulk"],
  [/^\/jobs\/(INS-(?:[1-9]\d{3}|\d{4}-[A-Z0-9]{4}))$/, "jobs", "job"],   // an inspection's URL is its reference (jobRef.js)
  [/^\/reports\/([0-9]{8}-[0-9]{6}-[a-f0-9]{6})$/, "jobs", "report"],   // report viewer opened from Inspections
  [/^\/account$/, "account", "account"],                                // Owner / Admin unified Account hub
];
export const isBusiness = type => type === "fleet" || type === "dealer";
const asAccount = account => (account && typeof account === "object" ? account : {type: account || "", slug: ""});
export const showsIntelligence = () => false;
export const landing = () => "/jobs";

/**
 * Resolve incoming portal path, enforcing Owner/Admin gating on /account and redirecting legacy paths cleanly.
 */
export function resolve(path, type, refOf = () => "", account = null, role = "OWNER"){
  const [bare, hash = ""] = String(path || "/").split("#");
  const isManager = canViewPricing(role);
  const job = bare.match(/^\/jobs\/([^/]+)$/);
  if (job && !["new", "bulk"].includes(job[1])) {
    const ref = normRef(job[1]) || (/^[0-9a-f]{12}$/.test(job[1]) ? refOf(job[1]) : "");
    return ref ? `/jobs/${ref}` : "/jobs";
  }
  if (bare === "/account") return isManager ? (hash ? `/account#${hash}` : "/account") : "/jobs";
  if (bare === "/team") return isManager ? "/account#team" : "/jobs";
  if (bare === "/settings") return isManager ? (hash === "billing" ? "/account#billing" : "/account#profile") : "/jobs";
  if (bare === "/invoices") return isManager ? "/account#billing" : "/jobs";
  if (bare === "/reports" || bare === "/vehicles" || bare === "/intelligence" || bare === "/ai") return "/jobs";
  void type; void account;
  return ROUTES.some(([re]) => re.test(bare)) ? path : landing();
}
