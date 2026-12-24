import React, { useEffect, useRef, useState } from "react";
import { INVENTORY, DN_INVENTORY, PRICE } from "./data.js";
import { useOrderStore } from "./OrderStore.jsx";
import { SearchPage, VDPPage, AboutPage } from "./Dealer.jsx";
import { BrowserChrome, InspectdLanding, InspectdOrder, InspectdConfirm } from "./Inspectd.jsx";
import { WholesalePage } from "./Wholesale.jsx";
import { DigitalNativeSRP, DigitalNativeVDP, DigitalNativeSaved } from "./DigitalNative.jsx";
import { EnterprisePortal } from "./EnterprisePortal.jsx";
import { ProviderPortal } from "./ProviderPortal.jsx";
import { InternalRequests } from "./InternalRequests.jsx";
import { Console } from "./platform/Console.jsx";
import { ClientPortal, portalAt } from "./platform/ClientPortal.jsx";
import { gridBg } from "./AccessGate.jsx";
import CaptureApp from "./app/CaptureApp.jsx";
import VINadvocate from "./vinadvocate/VINadvocate.jsx";
import { navigate } from "./router.jsx";
import { matchSurface, normalizePath, pathForView } from "./surfaceRoutes.js";
import { SurfaceSwitcher } from "./SurfaceSwitcher.jsx";
import { DesktopChrome } from "./DesktopChrome.jsx";

/* ---- home ------------------------------------------------------- */

function Homepage({ onGo }) {
  const links = [
    { label: "App", view: "capture-app" },
    { label: "Platform", view: "platform-ops" },
    { label: "Embedded", view: "search" },
  ];
  return (
    <div className="flex h-full items-center justify-center px-6 text-white" style={gridBg}>
      <div className="flex flex-col items-center">
        <img src="/inspectd-symbol.png" alt="" className="h-24 w-24" />
        <div className="mt-4 text-4xl font-bold tracking-tight text-white">Inspectd</div>
        <div className="mt-14 flex flex-wrap items-center justify-center gap-10">
          {links.map((l) => (
            <button
              key={l.view}
              onClick={() => onGo(l.view)}
              className="text-sm font-medium tracking-wide text-slate-500 transition hover:text-white"
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---- app ------------------------------------------------------- */

export default function App({ initialView } = {}) {
  const initialMatch = matchSurface(typeof window !== "undefined" ? window.location.pathname : "/");
  const [path, setPath] = useState(initialMatch.path);
  const [view, setView] = useState(initialView || initialMatch.view);
  const [opsImpersonating, setOpsImpersonating] = useState(false);
  const [opsSection, setOpsSection] = useState(initialMatch.opsSection || "jobs");
  const [vehicle, setVehicle] = useState(INVENTORY[0]);
  const [dnVehicle, setDnVehicle] = useState(DN_INVENTORY[0]);
  const [tab, setTab] = useState(null); // null | { context, step, orderId? }
  const ignorePop = useRef(false);
  const { addOrder } = useOrderStore();

  useEffect(() => {
    const onPop = () => {
      // navigate() emits a synthetic popstate; browser back/forward is the real one.
      if (ignorePop.current) return;
      const next = normalizePath(window.location.pathname);
      const matched = matchSurface(next);
      setPath(next);
      if (matched.opsSection) setOpsSection(matched.opsSection);
      if (matched.view !== "platform-portal") setOpsImpersonating(false);
      setView(matched.view);
      setTab(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = (nextView) => {
    if (nextView !== "platform-portal") setOpsImpersonating(false);
    setTab(null);
    const dest = pathForView(nextView);
    const current = normalizePath(window.location.pathname);
    if (dest && current !== dest) {
      ignorePop.current = true;
      navigate(dest);
      ignorePop.current = false;
    }
    setPath(normalizePath(window.location.pathname));
    setView(nextView);
  };

  const openVehicle = (v) => {
    setVehicle(v);
    go("vdp");
  };
  const openTab = (context) => setTab({ context, step: "landing" });
  const openAbout = () => go("about");
  const openDnVehicle = (v) => {
    setDnVehicle(v);
    go("dn-vdp");
  };

  const tabUrl =
    tab && `inspectd.com/${tab.context.dealer.key}/inspect/${tab.context.vehicle.vin.slice(-6)}`;

  const routeOps = matchSurface(path).opsSection;

  return (
    <div
      className="fixed inset-x-0 top-0 flex flex-col overflow-hidden bg-slate-300"
      style={{ height: "100dvh" }}
    >
      <DesktopChrome view={view} onSelect={go} />
      <SurfaceSwitcher activeView={view} onSelect={go} />

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className="h-full overflow-auto">
          {view === "home" && <Homepage onGo={go} />}
          {view === "capture-app" && <CaptureApp />}
          {view === "platform-ops" && (
            <Console
              key={routeOps ? `ops-${routeOps}` : "ops"}
              initialSection={opsSection}
              onOpenPortal={(portalPath, opts) => {
                setOpsImpersonating(false);
                if (portalPath) portalAt(portalPath, opts);
                go("platform-portal");
              }}
              onViewAsClient={(orgId) => {
                setOpsSection("customers");
                setOpsImpersonating(true);
                portalAt("/jobs", { orgId });
                go("platform-portal");
              }}
              onExit={() => go("home")}
            />
          )}
          {view === "platform-portal" && (
            <ClientPortal
              impersonating={opsImpersonating}
              onReturnToOps={() => {
                setOpsImpersonating(false);
                setOpsSection("customers");
                go("platform-ops");
              }}
              onExit={() => go("home")}
            />
          )}
          {view === "platform-enterprise" && <EnterprisePortal onExit={() => go("home")} />}
          {view === "platform-provider" && <ProviderPortal onExit={() => go("home")} />}
          {view === "platform-internal" && <InternalRequests />}
          {view === "platform-vinadvocate" && <VINadvocate />}
          {view === "search" && (
            <SearchPage onOpenVehicle={openVehicle} onOpenAbout={openAbout} />
          )}
          {view === "vdp" && (
            <VDPPage v={vehicle} onBack={() => go("search")} onOrder={openTab} onOpenAbout={openAbout} />
          )}
          {view === "wholesale" && <WholesalePage />}
          {view === "dn-srp" && (
            <DigitalNativeSRP onOpenVehicle={openDnVehicle} onNavigate={go} />
          )}
          {view === "dn-vdp" && (
            <DigitalNativeVDP
              v={dnVehicle}
              onBack={() => go("dn-srp")}
              onOrder={openTab}
              onNavigate={go}
            />
          )}
          {view === "dn-saved" && (
            <DigitalNativeSaved
              onOpenVehicle={openDnVehicle}
              onNavigate={go}
              onOrder={openTab}
            />
          )}
          {view === "about" && (
            <AboutPage onBack={() => go("search")} onOpenAbout={openAbout} />
          )}
        </div>

        {tab && (
          <div className="absolute inset-0 z-20">
            <BrowserChrome url={tabUrl} onClose={() => setTab(null)}>
              {tab.step === "landing" && (
                <InspectdLanding context={tab.context} onContinue={(ctx) => setTab({ context: ctx, step: "order" })} />
              )}
              {tab.step === "order" && (
                <InspectdOrder
                  context={tab.context}
                  onPlace={() => {
                    const v = tab.context.vehicle;
                    const d = tab.context.dealer;
                    const id = addOrder({
                      requestor: d.key,
                      title: d.name,
                      location: `${d.city}, ${d.state}`,
                      vehicle: `${v.year} ${v.make} ${v.model}`,
                      serviceLevel: "VINsight",
                      price: PRICE,
                    });
                    setTab({ ...tab, step: "confirm", orderId: id });
                  }}
                />
              )}
              {tab.step === "confirm" && (
                <InspectdConfirm
                  context={tab.context}
                  orderRef={tab.orderId}
                  onClose={() => setTab(null)}
                />
              )}
            </BrowserChrome>
          </div>
        )}
      </div>
    </div>
  );
}
