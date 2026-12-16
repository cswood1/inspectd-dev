/* Entry for the shareable capture app demo (npm run build:demo). The capture app alone: no access gate,
   no dev chrome, sample photos and sample voice notes. The dev app at /app is unchanged. */
import React from "react";
import ReactDOM from "react-dom/client";
import CaptureApp from "./CaptureApp.jsx";
import "./demo.css";


ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <div className="capture-demo" style={{ height: "100dvh", overflow: "auto" }}>
      <CaptureApp />
    </div>
  </React.StrictMode>,
);
