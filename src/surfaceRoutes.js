/*
 * Bookmarkable surfaces for the dev shell.
 *
 * / and /platform  Platform (the environment home)
 * /app             Capture app
 * /client          Client portal
 * /ops             Operations
 *
 * /enterprise, /provider, /internal and /embedded keep the other demo
 * surfaces reachable. Operations sidebar links (/dashboard, /dashboard/clients,
 * /dashboard/inspectors, /dashboard/settings) still switch view state in the
 * console; these paths only matter when the browser actually loads them.
 * /job, /r, /inspect and /reports stay owned by main.jsx / router.jsx.
 */

const EMBEDDED_VIEWS = new Set(["search", "vdp", "dn-srp", "dn-vdp", "dn-saved", "about", "wholesale"]);

const VIEW_PATH = {
  home: "/",
  "capture-app": "/app",
  "platform-portal": "/client",
  "platform-ops": "/ops",
  "platform-enterprise": "/enterprise",
  "platform-provider": "/provider",
  "platform-internal": "/internal",
  search: "/embedded",
  vdp: "/embedded",
  "dn-srp": "/embedded",
  "dn-vdp": "/embedded",
  "dn-saved": "/embedded",
  about: "/embedded",
  wholesale: "/embedded",
};

const OPS_SECTIONS = {
  "/dashboard": "jobs",
  "/dashboard/clients": "customers",
  "/dashboard/inspectors": "providers",
  "/dashboard/settings": "settings",
};

export const SURFACE_MENU = [
  { group: "Surfaces", view: "home", label: "Platform" },
  { group: "Surfaces", view: "capture-app", label: "App" },
  { group: "Surfaces", view: "platform-portal", label: "Client portal" },
  { group: "Surfaces", view: "platform-ops", label: "Operations" },
  { group: "More", view: "platform-enterprise", label: "Enterprise" },
  { group: "More", view: "platform-provider", label: "Provider" },
  { group: "More", view: "platform-internal", label: "Internal" },
  { group: "More", view: "search", label: "Dealer SRP" },
  { group: "More", view: "vdp", label: "Dealer VDP" },
  { group: "More", view: "dn-srp", label: "SRP v2" },
  { group: "More", view: "dn-vdp", label: "VDP v2" },
  { group: "More", view: "wholesale", label: "Auction" },
];

export function normalizePath(pathname) {
  const raw = String(pathname || "/").split("?")[0].split("#")[0];
  if (raw.length > 1 && raw.endsWith("/")) return raw.slice(0, -1);
  return raw || "/";
}

export function pathForView(view) {
  return VIEW_PATH[view] || null;
}

export function surfaceOfView(view) {
  if (view === "home") return "platform";
  if (view === "capture-app") return "app";
  if (view === "platform-portal") return "client";
  if (view === "platform-ops") return "ops";
  if (view === "platform-enterprise") return "enterprise";
  if (view === "platform-provider") return "provider";
  if (view === "platform-internal") return "internal";
  if (EMBEDDED_VIEWS.has(view)) return "embedded";
  return "platform";
}

export function matchSurface(pathname) {
  const path = normalizePath(pathname);
  if (path === "/" || path === "/platform") return { path, view: "home", surface: "platform" };
  if (path === "/app") return { path, view: "capture-app", surface: "app" };
  if (path === "/client") return { path, view: "platform-portal", surface: "client" };
  if (path === "/ops") return { path, view: "platform-ops", surface: "ops" };
  if (OPS_SECTIONS[path]) return { path, view: "platform-ops", surface: "ops", opsSection: OPS_SECTIONS[path] };
  if (path === "/enterprise") return { path, view: "platform-enterprise", surface: "enterprise" };
  if (path === "/provider") return { path, view: "platform-provider", surface: "provider" };
  if (path === "/internal") return { path, view: "platform-internal", surface: "internal" };
  if (path === "/embedded") return { path, view: "search", surface: "embedded" };
  if (/^\/reports\/\d{8}-\d{6}-[a-f0-9]{6}$/.test(path)) {
    return { path, view: "platform-portal", surface: "client" };
  }
  return { path, view: "home", surface: "platform" };
}
