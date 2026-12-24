import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { usePhoneWidth } from "./SurfaceSwitcher.jsx";

/* Desktop shell, restored from main at 0da1fdd. Phone uses SurfaceSwitcher. */

const DEALER_VIEWS = new Set(["search", "vdp", "dn-srp", "dn-vdp", "dn-saved", "about"]);
const PLATFORM_VIEWS = new Set([
  "platform-ops",
  "platform-portal",
  "platform-enterprise",
  "platform-provider",
  "platform-internal",
  "platform-vinadvocate",
]);

function sectionOf(view) {
  if (view === "home") return "home";
  if (view === "capture-app") return "app";
  if (PLATFORM_VIEWS.has(view)) return "platform";
  if (view === "wholesale" || DEALER_VIEWS.has(view)) return "external";
  return "home";
}

function areaOf(view) {
  if (view === "wholesale") return "auction";
  if (DEALER_VIEWS.has(view)) return "dealer";
  return null;
}

const DEALER_SURFACES = [
  { view: "search", label: "SRP" },
  { view: "vdp", label: "VDP" },
  { view: "dn-srp", label: "SRP v2" },
  { view: "dn-vdp", label: "VDP v2" },
];

const PLATFORM_SURFACES = [
  { view: "platform-ops", label: "Operations" },
  { view: "platform-portal", label: "Client portal" },
  { view: "platform-enterprise", label: "Enterprise" },
  { view: "platform-provider", label: "Provider" },
  { view: "platform-internal", label: "Internal" },
  { view: "platform-vinadvocate", label: "VINadvocate" },
];

const EXTERNAL_AREAS = [
  { key: "dealer", label: "Dealer", defaultView: "search" },
  { key: "auction", label: "Auction", defaultView: "wholesale" },
];

function Crumb({ children }) {
  return <span className="text-xs font-medium text-slate-400">{children}</span>;
}

function Sep() {
  return <span className="text-slate-600">/</span>;
}

function TabPill({ label, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "rounded-md px-3 py-1 text-[11px] font-medium transition " +
        (active ? "bg-white text-slate-900" : "text-slate-400 hover:bg-slate-900 hover:text-slate-200")
      }
    >
      {label}
    </button>
  );
}

function AreaSwitcher({ area, onSelect, onOpenChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const setShown = (next) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setShown(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);
  const current = EXTERNAL_AREAS.find((a) => a.key === area);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setShown(!open)}
        className="flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800"
      >
        {current?.label ?? "Select"}
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-40 overflow-hidden rounded-md border border-slate-800 bg-slate-950 shadow-xl">
          {EXTERNAL_AREAS.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => {
                setShown(false);
                onSelect(a);
              }}
              className={
                "block w-full px-3 py-2 text-left text-xs font-medium " +
                (a.key === area
                  ? "bg-slate-900 text-white"
                  : "text-slate-300 hover:bg-slate-900 hover:text-white")
              }
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function DesktopChrome({ view, onSelect }) {
  const phone = usePhoneWidth();
  const [chromeOn, setChromeOn] = useState(false);
  const chromeRef = useRef(null);
  const hideChrome = useRef(0);
  const menuOpen = useRef(false);
  const showChrome = () => {
    clearTimeout(hideChrome.current);
    setChromeOn(true);
  };
  const scheduleHideChrome = () => {
    clearTimeout(hideChrome.current);
    hideChrome.current = setTimeout(() => {
      const bar = chromeRef.current;
      if (menuOpen.current) return;
      if (bar && bar.contains(document.activeElement)) return;
      setChromeOn(false);
    }, 200);
  };
  useEffect(() => () => clearTimeout(hideChrome.current), []);

  if (phone) return null;

  const section = sectionOf(view);
  const area = areaOf(view);

  return (
    <div
      ref={chromeRef}
      className="fixed inset-x-0 top-0 z-[80]"
      onMouseEnter={showChrome}
      onMouseLeave={scheduleHideChrome}
      onFocusCapture={showChrome}
      onBlurCapture={(e) => { if (!chromeRef.current?.contains(e.relatedTarget)) scheduleHideChrome(); }}
    >
      {/* The top edge still reveals the bar on hover. A click does the same, so it is not hover-only. */}
      <div className="h-2.5 w-full" onClick={showChrome} />
      <div
        id="devChrome"
        className={
          "absolute inset-x-0 top-0 flex h-11 items-center gap-3 border-b border-slate-900 bg-slate-950 px-4 text-white transition-transform duration-200 ease-out motion-reduce:transition-none " +
          (chromeOn ? "translate-y-0 shadow-[0_10px_28px_rgba(0,0,0,.35)]" : "-translate-y-[105%]")
        }
      >
        <button
          type="button"
          onClick={() => onSelect("home")}
          className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-200 hover:text-white"
        >
          <img src="/inspectd-symbol.png" alt="" className="h-5 w-5" />
          INSPECTD DEV+STAGING
        </button>

        {section === "external" && (
          <>
            <Sep />
            <Crumb>Embedded</Crumb>
            <Sep />
            <AreaSwitcher area={area} onOpenChange={(open) => { menuOpen.current = open; if (open) showChrome(); else scheduleHideChrome(); }} onSelect={(a) => onSelect(a.defaultView)} />
            <div className="ml-auto flex gap-1">
              {area === "dealer" &&
                DEALER_SURFACES.map((t) => (
                  <TabPill
                    key={t.view}
                    label={t.label}
                    active={view === t.view}
                    onClick={() => onSelect(t.view)}
                  />
                ))}
            </div>
          </>
        )}

        {section === "app" && (
          <>
            <Sep />
            <Crumb>App</Crumb>
          </>
        )}

        {section === "platform" && (
          <>
            <Sep />
            <Crumb>Platform</Crumb>
            <div className="ml-auto flex gap-1">
              {PLATFORM_SURFACES.map((t) => (
                <TabPill
                  key={t.view}
                  label={t.label}
                  active={view === t.view}
                  onClick={() => onSelect(t.view)}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
