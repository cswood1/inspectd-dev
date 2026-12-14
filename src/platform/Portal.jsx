import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen, ArrowLeft, Shield } from "lucide-react";
import "./tokens.css";
import "./portal.css";
import { usePlatform } from "./PlatformStore.jsx";
import { PaneCtx } from "./ui.jsx";
import { Svg, I, SECTIONS, Sk, NoticeProvider } from "./portalUi.jsx";
import { ROUTES, resolve } from "./portalRoutes.js";
import { ClairvoLogo } from "./ClairvoLogo.jsx";
import { Jobs, NewJob, BulkJobs, Job } from "./PortalJobs.jsx";
import { Account } from "./PortalAccount.jsx";
import { ReportView } from "./ReportView.jsx";
import { PortalReportModal } from "./PortalReportModal.jsx";
import { canViewPricing } from "./workspaceConfig.js";

/*
 * The client portal: Kavin's inspection-dashboard shell (ui/nav-client) with its workspace switcher, the job pages
 * (PortalJobs.jsx), Reports (PortalReports.jsx), the report viewer (ReportView.jsx), and Team and Settings
 * (PortalTeam.jsx). Pages switch as view state, not URLs; the page you were on is kept when you go to Operations and
 * come back. Fewer pages than Kavin's: no Overview, Vehicles, Invoices or Inspectd AI page (docs/platform/decisions.md,
 * "Simplicity"); their old paths redirect.
 *
 * .ipp is the pane: the scope for portal.css, and the containing block for the notices, the page dock
 * and the dialogs, so they anchor below the dev bar. .ipp-scroll inside it is what scrolls.
 *
 * Kavin's sidebar ends with an "Operations console" link for Inspectd team accounts. It is left out on
 * purpose (docs/platform-iteration-notes.md): the dev bar switches surfaces, and a customer's portal
 * never links to the ops console.
 */

// the routing table and where the folded pages land: portalRoutes.js
const match = path => ROUTES.find(([re]) => re.test(path));
// kept between visits to the tab: the page, and whether this page load has fetched the account yet
let lastPath = "/", booted = false, pending = null;

/** Open the portal at a page, as the console's links do: a report or View as Client switches workspace cleanly. */
export function portalAt(path, { report = null, orgId = null } = {}){ pending = {path, report, orgId}; }

const SIDE_COLLAPSED_KEY = "inspectd_portal_side_collapsed";
function readSideCollapsed(){
  try { return localStorage.getItem(SIDE_COLLAPSED_KEY) === "1"; }
  catch { return false; }
}
function initialsOf(name = "", email = ""){
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(email || "U").slice(0, 2).toUpperCase();
}

/* ---- the sidebar ------------------------------------------------------- */

function Sidebar({ active, me, ctx, collapsed, onToggleCollapse, onSwitch, onRoleSwitch, onSignOut }){
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const outside = () => setOpen(false);
    const t = setTimeout(() => document.addEventListener("click", outside), 0);
    return () => { clearTimeout(t); document.removeEventListener("click", outside); };
  }, [open]);
  const ws = me?.workspaces || [], cur = ws.find(w => w.current) || ws[0], many = ws.length > 1, u = me?.user || {};
  const effRole = me?.role === "SUPER" ? "OWNER" : (me?.role || "OWNER");
  const go = (e, href) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); ctx.navigate(href); };
  return (
    <aside className={`side${collapsed ? " collapsed" : ""}`} aria-label="Portal navigation">
      <div className="side-head">
        <div className="wswrap">
          <button
            className={`brand wsbtn${me && !many ? " static" : ""}`}
            id="wsBtn"
            aria-haspopup="menu"
            aria-expanded={open ? "true" : "false"}
            title={cur?.name || "Workspace"}
            onClick={e => { if (!me) return; if (!many) { ctx.navigate("/"); return; } e.stopPropagation(); setOpen(o => !o); }}
          >
            {me && cur?.slug === "clairvo" ? (
              <>
                <span className="brand-full"><ClairvoLogo variant="lockup" /></span>
                <span className="brand-compact"><ClairvoLogo variant="icon" /></span>
              </>
            ) : me && cur ? (
              <>
                <span className="bt brand-full"><b id="brandName">{cur.name}</b></span>
                <span className="brand-compact">
                  <span className="brand-mark-box" aria-hidden="true">{initialsOf(cur.name, "")}</span>
                </span>
              </>
            ) : (
              <span className="bt"><b id="brandName"><Sk w={collapsed ? 32 : 116} h={collapsed ? 32 : 14} /></b></span>
            )}
            <span className="chev side-lbl" id="wsChev">{me && many ? <Svg src={I.chev} /> : null}</span>
          </button>
          <div className={`wsmenu${open ? "" : " hide"}`} id="wsMenu" role="menu">{me && many ? (<>
            <div className="wshead">Switch workspace</div>
            {ws.map(w => (
              <button key={w.id} className={`wsitem ${w.current ? "on" : ""}`} role="menuitem" data-id={w.id} data-slug={w.slug} onClick={e => { e.stopPropagation(); if (w.current) { setOpen(false); return; } onSwitch(w.id); }}>
                {w.slug === "clairvo" ? <ClairvoLogo variant="mark" /> : null}
                <span className="wt"><b>{w.name}</b></span><span className="wrole">{w.role_label || w.role}</span>
              </button>))}
          </>) : null}</div>
        </div>
        <button
          type="button"
          className="side-toggle"
          id="sideToggle"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={16} strokeWidth={2} /> : <PanelLeftClose size={16} strokeWidth={2} />}
        </button>
      </div>

      <button
        className="btn primary new"
        id="newReq"
        title="New inspection"
        aria-label="New inspection"
        onClick={() => ctx.navigate("/jobs/new")}
      >
        <Svg src={I.plus} />
        <span className="side-lbl">New inspection</span>
      </button>

      <nav id="sidenav" aria-label="Sections">
        {SECTIONS.filter(([, , , , managerOnly]) => !managerOnly || (me && canViewPricing(me.role))).map(([k, name, href, icon]) => (
          <a
            key={k}
            className={`navitem row ${active === k ? "active" : ""}`}
            href={href}
            aria-current={active === k ? "page" : "false"}
            title={collapsed ? name : undefined}
            aria-label={name}
            onClick={e => go(e, href)}
          >
            <Svg src={icon} />
            <span className="nl side-lbl">{name}</span>
          </a>
        ))}
      </nav>

      <div className="side-foot" id="sidefoot">
        {me?.user?.is_super ? (
          <div className="role-preview" role="group" aria-label="Preview portal role">
            <span className="rp-lbl">Role</span>
            <div className="rp-seg">
              {[["OWNER", "Owner"], ["ADMIN", "Admin"], ["USER", "User"]].map(([r, lbl]) => (
                <button key={r} type="button" className={effRole === r ? "on" : ""} data-role={r} onClick={() => onRoleSwitch(r)}>{lbl}</button>
              ))}
            </div>
          </div>
        ) : null}
        {!me ? (
          <div className="usertile" aria-busy="true">
            <span className="ut"><Sk w={100} h={13} /><span style={{ marginTop: 5 }}><Sk w={80} h={11} /></span></span>
          </div>
        ) : (
          <div className="usertile">
            <span className="av side-av" title={`${u.name || ""}${u.email ? ` (${u.email})` : ""}`}>{initialsOf(u.name, u.email)}</span>
            <span className="ut side-lbl"><b>{u.name || ""}</b><span title={u.email}>{u.email}</span></span>
            <button className="btn icon" id="signout" title="Sign out" aria-label="Sign out" onClick={onSignOut}><Svg src={I.out} /></button>
          </div>
        )}
      </div>
    </aside>
  );
}

/* ---- the shell --------------------------------------------------------- */

function Shell({ onExit, onReload, impersonating = false, onReturnToOps = null }){
  const { portal, rows } = usePlatform();
  const [path0, setPath] = useState(lastPath);
  const [meReady, setMeReady] = useState(booted);
  const [viewerJob, setViewerJob] = useState(null);
  const [collapsed, setCollapsed] = useState(readSideCollapsed);
  const toggleCollapse = () => {
    setCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem(SIDE_COLLAPSED_KEY, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  };
  const meNow = portal.me();
  const account = meNow.account;
  const type = account?.type;
  const currentRole = meNow.role;
  // "/" and legacy/role-gated paths resolve cleanly; User role viewing /account redirects to /jobs
  const path = resolve(path0, type, id => { try { return portal.getJob(id).ref; } catch { return ""; } }, account, currentRole);
  lastPath = path;
  const pane = useRef(null), scroller = useRef(null), first = useRef(true);
  const navigate = to => {
    setViewerJob(null);
    if (to === path0) return;
    lastPath = to;
    setPath(to);
  };
  const ctx = {
    navigate,
    openReport: job => setViewerJob(job),
    closeReport: () => setViewerJob(null),
    refreshCounts: () => {},
    reload: onReload,
    signOut: onExit,
  };

  // the account: fetched once per page load, as nav.js does
  useEffect(() => {
    if (booted) return;
    const a = setTimeout(() => { booted = true; setMeReady(true); }, 300);
    return () => clearTimeout(a);
  }, []);
  // the page is the path without its #hash: a link that only changes the hash stays on the same page
  const [bare, tab = ""] = path.split("#"), hit = match(bare) || ROUTES[0], [re, active, page] = hit, id = re.exec(bare)?.[1];
  // a new page starts at the top, and the reader moves to its heading
  useEffect(() => {
    if (first.current) first.current = false; else scroller.current?.scrollTo(0, 0);
    const t = setTimeout(() => { const h = scroller.current?.querySelector("main h1"); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }, 0);
    return () => clearTimeout(t);
  }, [bare]);

  const me = meReady ? portal.me() : null;
  void rows;   // the pages re-read the store whenever it changes
  const switchTo = orgId => {
    try {
      setViewerJob(null);
      const out = portal.chooseWorkspace(orgId);   // Kavin's switcher reloads the page
      if (out?.org?.slug === "clairvo") lastPath = "/jobs";   // empty workspace: the request-ready jobs page, not another client's report
      booted = false; onReload();
    } catch (e) { /* only an unknown workspace is refused; the menu offers none */ }
  };
  const switchRole = role => {
    try {
      setViewerJob(null);
      portal.setViewRole(role);
      if (!canViewPricing(role) && bare === "/account") {
        lastPath = "/jobs";
        setPath("/jobs");
      }
    } catch { /* ignored for non-super */ }
  };
  const body = page === "jobs" ? <Jobs key={bare} ctx={ctx} />
    : page === "new" ? <NewJob key={bare} ctx={ctx} />
    : page === "bulk" ? <BulkJobs key={bare} ctx={ctx} />
    : page === "job" ? <Job key={bare} id={id} ctx={ctx} />
    : page === "report" ? <ReportPage key={bare} id={id} tab={tab} ctx={ctx} />
    : page === "account" ? <Account key={bare} ctx={ctx} tab={tab} />
    : <Jobs key={bare} ctx={ctx} />;
  const effRole = currentRole === "SUPER" ? "OWNER" : (currentRole || "OWNER");
  return (
    <div className={`ipp${collapsed ? " side-collapsed" : ""}${impersonating ? " has-godbar" : ""}`} ref={pane}>
      {impersonating ? (
        <div className="ops-godbar" id="opsGodModeBar" role="region" aria-label="Ops God Mode">
          <div className="gb-left">
            <span className="gb-badge"><Shield size={12} strokeWidth={2.4} />OPS GOD MODE</span>
            <span className="gb-who">Viewing as <b>{account?.name || "Client Workspace"}</b></span>
          </div>
          <div className="gb-right">
            <div className="gb-roles" role="group" aria-label="Preview role">
              {[["OWNER", "Owner"], ["ADMIN", "Admin"], ["USER", "User"]].map(([r, lbl]) => (
                <button key={r} type="button" className={effRole === r ? "on" : ""} data-god-role={r} onClick={() => switchRole(r)}>
                  {lbl}
                </button>
              ))}
            </div>
            <button type="button" className="gb-return" id="returnToOpsBtn" onClick={onReturnToOps}>
              <ArrowLeft size={13} strokeWidth={2.2} />
              <span>Return to Ops</span>
            </button>
          </div>
        </div>
      ) : null}
      <NoticeProvider>
        <PaneCtx.Provider value={{ scroller, pane }}>
          <div className="ipp-scroll" ref={scroller}>
            <div className={`shell${collapsed ? " collapsed" : ""}`}>
              <Sidebar
                active={active}
                me={me}
                ctx={ctx}
                collapsed={collapsed}
                onToggleCollapse={toggleCollapse}
                onSwitch={switchTo}
                onRoleSwitch={switchRole}
                onSignOut={onExit}
              />
              <main id="outlet" key={bare}>{body}</main>
            </div>
          </div>
          <PortalReportModal job={viewerJob} onClose={() => setViewerJob(null)} />
        </PaneCtx.Provider>
      </NoticeProvider>
    </div>
  );
}

// /reports/<id>: the viewer, given the row the store keeps (a report from another workspace is "not found")
function ReportPage({ id, tab, ctx }){
  const { portal } = usePlatform();
  return <ReportView id={id} tab={tab} ctx={ctx} row={() => portal.report(id)} />;
}

export function Portal({ onExit = () => {}, impersonating = false, onReturnToOps = null }){
  const { portal } = usePlatform();
  // a reload, as after switching workspace: the shell starts over on the same page
  const [gen, setGen] = useState(0), [ready, setReady] = useState(!pending);
  useLayoutEffect(() => {   // the console's hand-off: the workspace first, then the page
    if (!pending) return;
    const { path, report, orgId } = pending; pending = null;
    const targetOrg = orgId || (report && portal.reportOrg(report));
    if (targetOrg && targetOrg !== portal.me().account.id) { portal.chooseWorkspace(targetOrg); booted = false; }
    lastPath = path; setReady(true); setGen(g => g + 1);
  }, []);
  return ready ? <Shell key={gen} onExit={onExit} onReload={() => setGen(g => g + 1)} impersonating={impersonating} onReturnToOps={onReturnToOps} /> : null;
}
