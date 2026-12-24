import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";
import { surfaceOfView } from "./surfaceRoutes.js";

const PHONE_QUERY = "(max-width: 767px)";

function subscribePhone(onChange) {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function usePhoneWidth() {
  return useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
}

const PLATFORM_ITEMS = [
  { view: "platform-ops", label: "Operations" },
  { view: "platform-portal", label: "Client portal" },
  { view: "platform-enterprise", label: "Enterprise" },
  { view: "platform-provider", label: "Provider" },
  { view: "platform-internal", label: "Internal" },
  { view: "platform-vinadvocate", label: "VINadvocate" },
];

const EMBEDDED_ITEMS = [
  { view: "search", label: "Dealer SRP" },
  { view: "vdp", label: "Dealer VDP" },
  { view: "dn-srp", label: "SRP v2" },
  { view: "dn-vdp", label: "VDP v2" },
  { view: "wholesale", label: "Auction" },
];

function topLevelLabel(view) {
  const surface = surfaceOfView(view);
  if (surface === "app") return "App";
  if (surface === "embedded") return "Embedded";
  return "Platform";
}

function Item({ view, label, active, onClick }) {
  return (
    <button
      type="button"
      role="menuitem"
      data-surface={surfaceOfView(view)}
      data-view={view}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={
        "flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base font-medium touch-manipulation " +
        (active ? "bg-white text-slate-950" : "text-slate-100 hover:bg-slate-800")
      }
    >
      {label}
    </button>
  );
}

/**
 * Phone tap menu. Desktop uses DesktopChrome.
 * On the capture app the bar is hidden; a corner control opens the same menu.
 * First level is App, Platform, Embedded. Platform and Embedded open their surfaces.
 */
export function SurfaceSwitcher({ activeView, onSelect }) {
  const phone = usePhoneWidth();
  const immersive = phone && activeView === "capture-app";
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState(null);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
    setPanel(null);
  }, [activeView]);

  if (!phone) return null;

  const pick = (view) => {
    setOpen(false);
    setPanel(null);
    onSelect(view);
  };

  const menu = open && (
    <div
      id="surfaceMenu"
      role="menu"
      aria-label="Surfaces"
      className="absolute inset-x-0 top-full z-[90] max-h-[min(70dvh,560px)] overflow-auto border-b border-slate-800 bg-slate-950 py-1 shadow-2xl"
    >
      <div className="px-2 py-1">
        {panel === null && (
          <>
            <Item view="capture-app" label="App" active={activeView === "capture-app"} onClick={() => pick("capture-app")} />
            <button
              type="button"
              role="menuitem"
              data-view="platform"
              onClick={() => setPanel("platform")}
              className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base font-medium text-slate-100 touch-manipulation hover:bg-slate-800"
            >
              Platform
              <ChevronDown className="ml-auto h-4 w-4 -rotate-90" />
            </button>
            <button
              type="button"
              role="menuitem"
              data-view="embedded"
              onClick={() => setPanel("embedded")}
              className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base font-medium text-slate-100 touch-manipulation hover:bg-slate-800"
            >
              Embedded
              <ChevronDown className="ml-auto h-4 w-4 -rotate-90" />
            </button>
          </>
        )}
        {panel !== null && (
          <button
            type="button"
            onClick={() => setPanel(null)}
            className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base font-medium text-slate-300 touch-manipulation hover:bg-slate-800"
          >
            Back
          </button>
        )}
        {panel === "platform" && PLATFORM_ITEMS.map((item) => (
          <Item
            key={item.view}
            view={item.view}
            label={item.label}
            active={activeView === item.view}
            onClick={() => pick(item.view)}
          />
        ))}
        {panel === "embedded" && EMBEDDED_ITEMS.map((item) => (
          <Item
            key={item.view}
            view={item.view}
            label={item.label}
            active={activeView === item.view}
            onClick={() => pick(item.view)}
          />
        ))}
      </div>
    </div>
  );

  const scrim = open && (
    <button
      type="button"
      aria-label="Close surfaces"
      tabIndex={-1}
      className="fixed inset-0 z-[70] cursor-default bg-slate-950/40"
      onClick={() => setOpen(false)}
    />
  );

  const openMenu = () => {
    setPanel(null);
    setOpen(true);
  };

  if (immersive && !open) {
    return (
      <button
        id="surfaceCorner"
        type="button"
        aria-label="Surfaces"
        aria-haspopup="menu"
        aria-expanded={false}
        onClick={openMenu}
        className="fixed z-[90] grid h-11 w-11 place-items-center touch-manipulation"
        style={{
          top: "calc(env(safe-area-inset-top, 0px) + 4px)",
          right: "calc(env(safe-area-inset-right, 0px) + 6px)",
        }}
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-950/75 text-white shadow-md ring-1 ring-white/25">
          <img src="/inspectd-symbol.png" alt="" className="h-4 w-4" />
        </span>
      </button>
    );
  }

  const bar = (
    <div ref={rootRef} className="relative">
      <header
        id="devChrome"
        className="flex items-center gap-2 border-b border-slate-900 bg-slate-950 px-2 text-white"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <button
          type="button"
          onClick={() => pick("home")}
          className="flex min-h-11 min-w-11 items-center gap-2 rounded-md px-2 text-xs font-semibold tracking-wide text-slate-200 touch-manipulation hover:text-white"
        >
          <img src="/inspectd-symbol.png" alt="" className="h-5 w-5" />
          <span>Inspectd</span>
        </button>
        <button
          id="surfaceToggle"
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls="surfaceMenu"
          onClick={() => {
            if (open) setOpen(false);
            else openMenu();
          }}
          className="ml-auto flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-white touch-manipulation hover:bg-slate-800"
        >
          {topLevelLabel(activeView)}
          <ChevronDown className={"h-4 w-4 transition " + (open ? "rotate-180" : "")} />
        </button>
      </header>
      {menu}
    </div>
  );

  if (immersive) {
    return (
      <>
        {scrim}
        <div className="fixed inset-x-0 top-0 z-[80]">{bar}</div>
      </>
    );
  }

  return (
    <>
      {scrim}
      <div className="relative z-[80] shrink-0">{bar}</div>
    </>
  );
}
