/* Entry for the shareable capture app demo (npm run build:demo). The capture app alone: no access gate,
   no dev chrome, sample photos and sample voice notes. The dev app at /app is unchanged. */
import React from "react";
import ReactDOM from "react-dom/client";
import CaptureApp from "./CaptureApp.jsx";

const style = document.createElement("style");
style.textContent = `
  html, body, #root { margin: 0; padding: 0; height: 100%; background: #cbd5e1; }
  * { box-sizing: border-box; }
  body { font-family: Inter, system-ui, -apple-system, sans-serif; -webkit-font-smoothing: antialiased; }
`;
document.head.appendChild(style);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <div style={{ height: "100dvh", overflow: "auto" }}>
      <CaptureApp />
    </div>
  </React.StrictMode>,
);
