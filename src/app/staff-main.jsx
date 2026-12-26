/* Entry for /inspections: Inspectd's own page to make inspector links and see what came in. */
import React from "react";
import ReactDOM from "react-dom/client";
import Staff from "./Staff.jsx";
import "./staff.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Staff />
  </React.StrictMode>,
);
