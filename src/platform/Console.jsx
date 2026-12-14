import React, { useEffect, useRef, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import "./tokens.css";
import "./platform.css";
import { usePlatform } from "./PlatformStore.jsx";
import { Icon, Sk, ToastProvider, DialogProvider, PaneCtx, useToast, useAsk } from "./ui.jsx";
import symbol from "./assets/inspectd-symbol.png";
import { Board } from "./Board.jsx";
import { OpsClients } from "./OpsClients.jsx";
import { OpsInspectors } from "./OpsInspectors.jsx";
import { Settings } from "./Settings.jsx";
import { PortalReportModal } from "./PortalReportModal.jsx";

/*
 * Operations Console V1 (Light Mode):
 * Slim collapsible left rail (216px expanded / 64px icon rail, persisted in localStorage),
 * 4 focused nav items (Orders, Clients, Inspectors, Settings), and an in-workspace framed
 * report viewer pane that keeps the left rail visible and interactive at all times.
 */

export const NAV = [
  ["jobs", "Orders", "/dashboard", "list"],
  ["customers", "Clients", "/dashboard/clients", "user"],
  ["providers", "Inspectors", "/dashboard/inspectors", "pin"],
  ["settings", "Settings", "/dashboard/settings", "gear"],
];

const OPS_SIDE_COLLAPSED_KEY = "inspectd_ops_side_collapsed";
function readSideCollapsed(){
  try { return localStorage.getItem(OPS_SIDE_COLLAPSED_KEY) === "1"; }
  catch { return false; }
}
function initialsOf(name = "", email = ""){
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(email || "OP").slice(0, 2).toUpperCase();
}

const LOAD_MS = 320;
let everLoaded = false;
let tileMe = null;

function UserTile({ me, onSignOut }){
  const out = (
    <button className="btn icon" id="opsSignout" title="Sign out" aria-label="Sign out" onClick={onSignOut}>
      <Icon name="signout" size={15} />
    </button>
  );
  if (!me) {
    return (
      <div className="usertile" aria-busy="true">
        <span className="ut side-lbl"><Sk w={104} h={12} /><Sk w={76} h={10} /></span>
        {out}
      </div>
    );
  }
  const name = me.name || me.email || "";
  return (
    <div className="usertile">
      <span className="av side-av" title={`${name}${me.email ? ` (${me.email})` : ""}`}>{initialsOf(name, me.email)}</span>
      <span className="ut side-lbl"><b>{name}</b><span title={me.email}>{me.email}</span></span>
      {out}
    </div>
  );
}

function Sidebar({ active, onNav, me, collapsed, onToggleCollapse, onSignOut }){
  const go = (e, k) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onNav(k); };
  return (
    <aside className={`side${collapsed ? " collapsed" : ""}`} aria-label="Operations navigation">
      <div className="side-head">
        <a className="brand ops-brand" href="/dashboard" title="Inspectd Ops" onClick={e => go(e, "jobs")}>
          <span className="brand-full">
            <img className="brandmark" src={symbol} alt="" />
            <span className="bt"><b>Inspectd</b></span>
            <span className="ops-badge">OPS</span>
          </span>
          <span className="brand-compact">
            <img className="brandmark compact" src={symbol} alt="Inspectd Ops" />
          </span>
        </a>
        <button
          type="button"
          className="side-toggle"
          id="opsSideToggle"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={16} strokeWidth={2} /> : <PanelLeftClose size={16} strokeWidth={2} />}
        </button>
      </div>

      <nav id="opsSidenav" aria-label="Sections">
        {NAV.map(([k, name, href, ic]) => (
          <a
            key={k}
            className={`navitem ${active === k ? "active" : ""}`}
            data-k={k}
            href={href}
            aria-current={active === k ? "page" : "false"}
            title={collapsed ? name : undefined}
            aria-label={name}
            onClick={e => go(e, k)}
          >
            <Icon name={ic} />
            <span className="nl side-lbl">{name}</span>
          </a>
        ))}
      </nav>

      <div className="side-foot"><UserTile me={me} onSignOut={onSignOut} /></div>
    </aside>
  );
}

function ConsoleInner({ onOpenPortal, onViewAsClient, onExit, collapsed, onToggleCollapse, pane, initialSection = "jobs" }){
  const { me, rows, reports, api } = usePlatform();
  const toast = useToast(), ask = useAsk();
  const [nav, setNav] = useState({section: initialSection || "jobs", params: {}, seq: 0});
  const [viewerJob, setViewerJob] = useState(null);
  const section = nav.section;
  const viewerJobLive = viewerJob ? (rows.find(x => x.id === viewerJob.id) || viewerJob) : null;

  const handleApproveFromViewer = async job => {
    if (!job) return;
    const ok = await ask({
      title: "Approve & send report to client?",
      text: `This marks ${job.ref} Complete, verifies delivery via magic link email, and notifies ${job.form?.email || "the client"}.`,
      ok: "Approve & send",
      cancel: "Keep in review",
    });
    if (!ok) return;
    try {
      const updated = api.publishReport(job.id, { reportUrl: job.meta?.report?.external_url || "", markDelivered: true, phase: "ready" });
      setViewerJob(updated);
      toast("Report approved & delivered to client");
    } catch (er) {
      toast(er.message, { kind: "bad", ms: 3200 });
    }
  };

  const navigate = (k, params = {}) => {
    setViewerJob(null);
    const target = k === "closed" ? "jobs" : k;
    const nextParams = k === "closed" ? {scope: "closed", ...params} : params;
    setNav(n => {
      if (n.section === target && !Object.keys(nextParams).length && !Object.keys(n.params).length) return n;
      return {section: target, params: nextParams, seq: n.seq + 1};
    });
  };

  if (!tileMe && me) tileMe = me;
  const [loaded, setLoaded] = useState(everLoaded);
  const [meShown, setMeShown] = useState(everLoaded);
  const scroller = useRef(null), first = useRef(true), timer = useRef(null);

  const fetchRows = () => {
    clearTimeout(timer.current);
    setLoaded(false);
    timer.current = setTimeout(() => { everLoaded = true; setLoaded(true); setMeShown(true); }, LOAD_MS);
  };
  useEffect(() => { if (!everLoaded) fetchRows(); return () => clearTimeout(timer.current); }, []);

  useEffect(() => {
    if (first.current) { first.current = false; }
    else scroller.current?.scrollTo(0, 0);
    const h = scroller.current?.querySelector("main h1");
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }, [nav.seq]);

  const resolveReport = id => {
    const doc = (reports || []).find(x => x.id === id);
    if (!doc) throw new Error("Report not found");
    return doc;
  };

  return (
    <PaneCtx.Provider value={{ scroller, pane }}>
      <div className="ip-scroll" ref={scroller}>
        <div className={`shell${collapsed ? " collapsed" : ""}`}>
          <Sidebar
            active={section}
            onNav={k => navigate(k)}
            me={meShown ? tileMe : null}
            collapsed={collapsed}
            onToggleCollapse={onToggleCollapse}
            onSignOut={onExit}
          />
          <main id="outlet">
            {section === "jobs" && (
              <Board
                key={nav.seq}
                loaded={loaded}
                onOpenPortal={onOpenPortal}
                onOpenReport={job => setViewerJob(job)}
                initialScope={nav.params.scope || "open"}
                initialQ={nav.params.q || ""}
                initialOpen={nav.params.open || null}
              />
            )}
            {section === "providers" && <OpsInspectors key={nav.seq} loaded={loaded} onOpenOrder={id => navigate("jobs", { scope: "all", open: id })} />}
            {section === "customers" && <OpsClients key={nav.seq} loaded={loaded} onNavigate={navigate} onViewAsClient={onViewAsClient} />}
            {section === "settings" && <Settings key={nav.seq} onOpenPortal={onOpenPortal} />}
          </main>
        </div>
      </div>
      <PortalReportModal
        job={viewerJobLive}
        onClose={() => setViewerJob(null)}
        resolveReport={resolveReport}
        onNotify={msg => toast(msg)}
        onApproveReport={handleApproveFromViewer}
        scoped
      />
    </PaneCtx.Provider>
  );
}

export function Console({ onOpenPortal = () => {}, onViewAsClient = () => {}, onExit = () => {}, initialSection = "jobs" }){
  const [collapsed, setCollapsed] = useState(readSideCollapsed);
  const pane = useRef(null);
  const toggleCollapse = () => {
    setCollapsed(prev => {
      const next = !prev;
      try { localStorage.setItem(OPS_SIDE_COLLAPSED_KEY, next ? "1" : "0"); } catch { /* ignore */ }
      return next;
    });
  };
  return (
    <div className={`ip${collapsed ? " side-collapsed" : ""}`} ref={pane}>
      <ToastProvider>
        <DialogProvider>
          <ConsoleInner
            onOpenPortal={onOpenPortal}
            onViewAsClient={onViewAsClient}
            onExit={onExit}
            collapsed={collapsed}
            onToggleCollapse={toggleCollapse}
            pane={pane}
            initialSection={initialSection}
          />
        </DialogProvider>
      </ToastProvider>
    </div>
  );
}
