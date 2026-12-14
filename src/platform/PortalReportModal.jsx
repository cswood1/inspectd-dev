import React, { useEffect, useRef, useState } from "react";
import { ExternalLink, Link2, Check, X } from "lucide-react";
import { usePlatform } from "./PlatformStore.jsx";
import { PaneCtx } from "./ui.jsx";
import { reportShareUrl, copyText, vehicleOf, useNotices } from "./portalUi.jsx";
import { ReportView } from "./ReportView.jsx";

/*
 * Full-height framed in-portal Condition Report viewer overlay.
 * Preserves the underlying Inspections list (filters, sort, scroll position) while letting users
 * inspect the full report inline, pop it out to a new tab, or copy its shareable URL.
 * Supports loading a hosted external report URL (https://www.inspectd.com/report/...) in an <iframe>
 * in production, or rendering the local ReportView seamlessly in demo mode.
 */
export function PortalReportModal({ job, onClose, resolveReport = null, onNotify = null, onApproveReport = null, scoped = false }){
  const { portal } = usePlatform();
  const { notify } = useNotices();
  const [copied, setCopied] = useState(false);
  const scroller = useRef(null);
  const frame = useRef(null);
  const copyTimer = useRef(null);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  useEffect(() => {
    if (!job) return;
    const onKey = e => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [job, onClose]);

  if (!job || !(job.report || job.meta?.report)) return null;

  const rawRep = job.report || job.meta?.report;
  const resolvedDoc = resolveReport ? resolveReport(rawRep.id) : null;
  const rep = {
    ...rawRep,
    share_token: rawRep.share_token || resolvedDoc?.share?.token || "",
    external_url: rawRep.external_url || resolvedDoc?.external_url || "",
  };
  const shareUrl = rep.external_url || reportShareUrl(rep);
  const externalIframeUrl = rep.external_url && /^https?:\/\//i.test(rep.external_url) ? rep.external_url : "";
  const title = vehicleOf(job.form);
  const inPrismReview = !!onApproveReport && job.status === "prism_processing" && job.meta?.report_delivery?.status !== "delivered";

  const handleCopy = async () => {
    await copyText(shareUrl);
    setCopied(true);
    if (onNotify) onNotify("Shareable report link copied");
    else notify("Shareable report link copied", shareUrl, "teal", 3500);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      ref={frame}
      className="rvm-pane"
      role="region"
      aria-label={`Condition Report — ${title} · ${job.ref}`}
    >
      <div className="rvm-frame">
        <header className="rvm-bar">
          <div className="rvm-bar-left">
            <strong className="rvm-title">{title}</strong>
            <span className="rvm-sep" aria-hidden="true">·</span>
            <span className="rvm-ref mono">{job.ref}</span>
            {inPrismReview ? <span className="rvm-prism-pill" id="rvmPrismPill">Prism Review</span> : null}
          </div>
          <div className="rvm-bar-actions">
            {inPrismReview ? (
              <button
                type="button"
                className="rvm-btn rvm-approve"
                id="rvmApproveBtn"
                onClick={() => onApproveReport(job)}
              >
                <Check size={14} strokeWidth={2.4} />
                <span>Approve &amp; Send to Client</span>
              </button>
            ) : null}
            <a
              className="rvm-btn"
              id="rvmOpenNewTab"
              href={shareUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open report in new tab"
            >
              <ExternalLink size={14} strokeWidth={2} />
              <span>Open in new tab</span>
            </a>
            <button
              type="button"
              className={`rvm-btn${copied ? " copied" : ""}`}
              id="rvmCopyLink"
              onClick={handleCopy}
              title={copied ? "Copied!" : "Copy report link"}
            >
              {copied ? <Check size={14} strokeWidth={2.3} /> : <Link2 size={14} strokeWidth={2} />}
              <span>{copied ? "Copied!" : "Copy report link"}</span>
            </button>
            <button
              type="button"
              className="rvm-btn rvm-close"
              id="rvmClose"
              onClick={onClose}
              aria-label="Close report viewer"
            >
              <X size={15} strokeWidth={2.2} />
              <span>Close</span>
            </button>
          </div>
        </header>

        <div className="rvm-body" ref={scroller}>
          {externalIframeUrl ? (
            <iframe
              className="rvm-iframe"
              src={externalIframeUrl}
              title={`Condition Report for ${title} (${job.ref})`}
            />
          ) : (
            <PaneCtx.Provider value={{ scroller, pane: frame }}>
              <div className={`rvm-inline${scoped ? " ipp rvm-report-scope" : ""}`}>
                <ReportView
                  id={rep.id}
                  isPublic
                  ctx={{ navigate() {}, refreshCounts() {} }}
                  row={() => (resolveReport ? resolveReport(rep.id) : portal.report(rep.id))}
                />
              </div>
            </PaneCtx.Provider>
          )}
        </div>
      </div>
    </div>
  );
}
