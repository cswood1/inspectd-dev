/* Entry for the real inspector app at /i/<token>. It opens without signal once it has been opened with signal
   (public worker made by the fieldWorker plugin in vite.config.js). */
import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import CaptureApp from "./CaptureApp.jsx";
import { FIELD, LIVE, SENDS } from "./field.js";
import { JOB, setJob } from "./model.js";
import { keepJob, keptJob, openLink, tidy } from "./sync.js";
import "./demo.css";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/i/sw.js", { scope: "/i/" }).catch(() => {});
}

function Notice({ title, children }) {
  return (
    <div style={{ padding: "28vh 28px 0", textAlign: "center", color: "#334155", lineHeight: 1.45 }}>
      {title ? <h1 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 700, color: "#0b2a5b" }}>{title}</h1> : null}
      {children}
    </div>
  );
}
const button = { display: "block", width: "100%", maxWidth: 320, margin: "20px auto 0", padding: "15px 16px", border: 0, borderRadius: 14, background: "#0b63f6", color: "#fff", font: "600 16px Inter, system-ui, sans-serif" };

/* A link opened before starts at once from what the phone kept, and checks with Inspectd behind it. */
function Field() {
  const [stage, setStage] = useState(() => {
    if (!SENDS) return "ready";
    const kept = keptJob();
    if (!kept) return "opening";
    setJob(kept);
    return "ready";
  });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!SENDS) return undefined;
    let gone = false;
    const first = stage !== "ready";
    openLink(first ? 20000 : 12000)
      .then(({ job, elsewhere, status, mine }) => {
        if (gone) return;
        if (!first) return keepJob(job); // shown the next time the link is opened
        setJob(job);
        if (!elsewhere && (status !== "submitted" || mine)) keepJob(job);
        if (status === "submitted" && !mine) setStage("submitted");
        else setStage(elsewhere ? "elsewhere" : "ready");
      })
      .catch((error) => {
        if (gone) return;
        // An inspector with photos on this phone is never shut out; the app itself says the link was closed.
        if (first) setStage(error?.status === 404 ? "inactive" : "no-signal");
      });
    return () => {
      gone = true;
    };
  }, [tries]);
  useEffect(tidy, []);

  if (stage === "ready") return <CaptureApp />;
  if (stage === "inactive") return <Notice>This link is not active. Contact Inspectd for a new one.</Notice>;
  if (stage === "submitted") return <Notice title="Already submitted">This inspection was submitted from another phone. Contact Inspectd if something needs to change.</Notice>;
  if (stage === "elsewhere")
    return (
      <Notice title="Started somewhere else">
        This inspection was started on another phone or in another browser. To keep going, open the link there.
        <button
          type="button"
          style={button}
          onClick={() => {
            keepJob(JOB);
            setStage("ready");
          }}
        >
          Start over here
        </button>
      </Notice>
    );
  if (stage === "no-signal")
    return (
      <Notice title="No signal">
        Open this link once with signal. After that it works without it.
        <button
          type="button"
          style={button}
          onClick={() => {
            setStage("opening");
            setTries((n) => n + 1);
          }}
        >
          Try again
        </button>
      </Notice>
    );
  return <Notice>Opening your inspection</Notice>;
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <div className="capture-demo" style={{ height: "100dvh", overflow: "auto" }}>
      {LIVE && !FIELD ? <Notice>Open the inspection link Inspectd sent you.</Notice> : <Field />}
    </div>
  </React.StrictMode>,
);
