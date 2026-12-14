import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";
import { SURFACE_MENU, surfaceOfView } from "./surfaceRoutes.js";

const PHONE_QUERY = "(max-width: 500px)";

function subscribePhone(onChange) {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

export function usePhoneWidth() {
  return useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
}

function menuGroups() {
  const groups = [];
  for (const item of SURFACE_MENU) {
    const last = groups[groups.length - 1];
    if (!last || last.name !== item.group) groups.push({ name: item.group, items: [item] });
    else last.items.push(item);
  }
  return groups;
}

const GROUPS = menuGroups();

/**
 * Tap-to-open surface menu. Hover never opens or dismisses it.
 * On the capture app at phone width the bar is hidden; a corner control opens the same menu.
 */
export function SurfaceSwitcher({ activeView, onSelect }) {
  const phone = usePhoneWidth();
  const immersive = phone && activeView === "capture-app";
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const activeSurface = surfaceOfView(activeView);
  const current = SURFACE_MENU.find((item) => item.view === activeView)
    || SURFACE_MENU.find((item) => surfaceOfView(item.view) === activeSurface)
    || SURFACE_MENU[0];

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
  }, [activeView]);

  const pick = (view) => {
    setOpen(false);
    onSelect(view);
  };

  const menu = open && (
    <div
      id="surfaceMenu"
      role="menu"
      aria-label="Surfaces"
      className="absolute inset-x-0 top-full z-[90] max-h-[min(70dvh,560px)] overflow-auto border-b border-slate-800 bg-slate-950 py-1 shadow-2xl"
    >
      {GROUPS.map((group) => (
        <div key={group.name} className="px-2 py-1">
          <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            {group.name}
          </div>
          {group.items.map((item) => {
            const on = item.view === activeView;
            return (
              <button
                key={item.view}
                type="button"
                role="menuitem"
                data-surface={surfaceOfView(item.view)}
                data-view={item.view}
                aria-current={on ? "page" : undefined}
                onClick={() => pick(item.view)}
                className={
                  "flex min-h-11 w-full items-center rounded-lg px-3 text-left text-base font-medium touch-manipulation " +
                  (on
                    ? "bg-white text-slate-950"
                    : "text-slate-100 hover:bg-slate-800")
                }
              >
                {item.label}
              </button>
            );
          })}
        </div>
      ))}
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

  if (immersive && !open) {
    return (
      <button
        id="surfaceCorner"
        type="button"
        aria-label="Surfaces"
        aria-haspopup="menu"
        aria-expanded={false}
        onClick={() => setOpen(true)}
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
          <span className="hidden sm:inline">INSPECTD DEV+STAGING</span>
          <span className="sm:hidden">Inspectd</span>
        </button>
        <button
          id="surfaceToggle"
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls="surfaceMenu"
          onClick={() => setOpen((value) => !value)}
          className="ml-auto flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-white touch-manipulation hover:bg-slate-800"
        >
          {current.label}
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
