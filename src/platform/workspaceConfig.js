/*
 * Workspace-level configuration for the Inspectd Client Portal (V1).
 * Centralizes per-client defaults and feature flags so future client onboarding
 * only needs a typed config entry without UI forks.
 */

/**
 * @typedef {Object} WorkspaceFeatureFlags
 * @property {boolean} showListingUrl      Show the optional Listing URL input on New inspection request.
 * @property {boolean} allowScopeDeselect  Allow users to expand and uncheck individual VINsight™ scope items.
 * @property {boolean} enableBulkUpload    Show bulk upload entry points on Inspections and New inspection request.
 */

/**
 * @typedef {Object} WorkspaceConfig
 * @property {string} workspaceSlug
 * @property {string[]} defaultInspectorInstructions
 * @property {WorkspaceFeatureFlags} featureFlags
 */

export const PRISM_QA_POLICIES = [
  { value: "inherit", label: "Use global default" },
  { value: "always",  label: "Always require Prism QA" },
  { value: "bypass",  label: "Straight-through (Auto-deliver)" },
];

/** @type {WorkspaceConfig} */
export const DEFAULT_WORKSPACE_CONFIG = {
  workspaceSlug: "default",
  defaultInspectorInstructions: [],
  featureFlags: {
    showListingUrl: true,
    allowScopeDeselect: true,
    enableBulkUpload: true,
    showPassThroughCost: true,
    vinscanPreview: true,
    prismQaPolicy: "inherit",
  },
};

/** @type {Record<string, WorkspaceConfig>} */
export const WORKSPACE_CONFIGS = {
  clairvo: {
    workspaceSlug: "clairvo",
    defaultInspectorInstructions: [
      "Do not discuss offer price, valuation, or buyer identity with the seller.",
    ],
    featureFlags: {
      showListingUrl: true,
      allowScopeDeselect: true,
      enableBulkUpload: true,
      showPassThroughCost: true,
      vinscanPreview: true,
      prismQaPolicy: "inherit",
    },
  },
};

/**
 * Standard VINsight™ inspection scope items. All are included by default;
 * when `featureFlags.allowScopeDeselect` is enabled, users may uncheck items
 * they do not need on a specific unit.
 */
export const VINSIGHT_SCOPE_ITEMS = [
  { id: "exterior", label: "Exterior panels, glass & paintwork" },
  { id: "interior", label: "Interior condition & cabin electronics" },
  { id: "engine_bay", label: "Engine bay, fluids & cold start" },
  { id: "undercarriage", label: "Undercarriage, frame & rust check" },
  { id: "tires_brakes", label: "Tires, wheels & brake wear" },
  { id: "obd_scan", label: "OBD-II diagnostic scan & codes" },
  { id: "road_test", label: "Road test (where seller permits)" },
];

/**
 * Resolve the typed workspace config for an account object or workspace slug.
 * @param {{ slug?: string } | string | null | undefined} accountOrSlug
 * @returns {WorkspaceConfig}
 */
export function getWorkspaceConfig(accountOrSlug) {
  const slug = typeof accountOrSlug === "string"
    ? accountOrSlug.trim().toLowerCase()
    : String(accountOrSlug?.slug || "").trim().toLowerCase();
  const custom = typeof accountOrSlug === "object" && accountOrSlug?.config ? accountOrSlug.config : null;
  const hit = slug ? WORKSPACE_CONFIGS[slug] : null;
  const baseInstructions = hit ? hit.defaultInspectorInstructions : DEFAULT_WORKSPACE_CONFIG.defaultInspectorInstructions;
  const baseFlags = hit ? { ...DEFAULT_WORKSPACE_CONFIG.featureFlags, ...hit.featureFlags } : { ...DEFAULT_WORKSPACE_CONFIG.featureFlags };
  return {
    workspaceSlug: hit?.workspaceSlug || slug || DEFAULT_WORKSPACE_CONFIG.workspaceSlug,
    defaultInspectorInstructions: Array.isArray(custom?.defaultInspectorInstructions)
      ? [...custom.defaultInspectorInstructions]
      : [...baseInstructions],
    featureFlags: {
      ...baseFlags,
      ...(custom?.featureFlags || {}),
    },
  };
}

/**
 * React hook returning the resolved WorkspaceConfig for the active portal workspace.
 * @param {{ slug?: string } | string | null | undefined} accountOrSlug
 * @returns {WorkspaceConfig}
 */
export function useWorkspaceConfig(accountOrSlug) {
  return getWorkspaceConfig(accountOrSlug);
}

/**
 * Pricing & billing visibility gate: only Owner / Admin (and Inspectd team SUPER)
 * may see order costs, KPI spend roll-ups, or billing statements.
 * @param {string | null | undefined} role
 * @returns {boolean}
 */
export function canViewPricing(role) {
  const r = String(role || "").toUpperCase();
  return r === "OWNER" || r === "ADMIN" || r === "SUPER";
}

/**
 * Resolve the effective Prism QA policy for a workspace given the global Settings toggle.
 * Supports 3-state client policy: "inherit" (global default), "always" (force manual QA),
 * or "bypass" (straight-through auto-delivery).
 */
export function resolvePrismQaPolicy(orgOrConfig, globalRequireQa = true) {
  const flags = orgOrConfig?.config?.featureFlags || orgOrConfig?.featureFlags || {};
  let policy = flags.prismQaPolicy;
  if (!["inherit", "always", "bypass"].includes(policy)) {
    policy = flags.requirePrismQa === false ? "bypass" : "inherit";
  }
  const effectiveRequireQa = policy === "always" ? true : policy === "bypass" ? false : !!globalRequireQa;
  const isOverride = policy !== "inherit";
  const modeLabel = effectiveRequireQa ? "Manual QA" : "Straight-through";
  const sourceLabel = isOverride ? "Client override" : "Global default";
  return {
    policy,
    effectiveRequireQa,
    isOverride,
    modeLabel,
    sourceLabel,
    badgeText: `Policy: ${modeLabel} (${sourceLabel})`,
  };
}
