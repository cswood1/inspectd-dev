/* Entry for the real inspector app at /i/<token>. It opens without signal once it has been opened with signal
   (public worker made by the fieldWorker plugin in vite.config.js). */
import React from "react";
import ReactDOM from "react-dom/client";
import CaptureApp from "./CaptureApp.jsx";
import { TOKEN } from "./field.js";
import "./demo.css";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("/i/sw.js", { scope: "/i/" }).catch(() => {});
}

// Only sample inspections exist until links come from the server.
const known = TOKEN.startsWith("sample");

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <div className="capture-demo" style={{ height: "100dvh", overflow: "auto" }}>
      {known ? (
        <CaptureApp />
      ) : (
        <p style={{ padding: "30vh 24px", textAlign: "center", color: "#334155" }}>This link is not active. Contact Inspectd for a new one.</p>
      )}
    </div>
  </React.StrictMode>,
);
