import { useEffect, useRef, useState } from "react";
import { IconCheck, IconTarget } from "./icons.jsx";

async function openEnvironmentCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    const error = new Error("no getUserMedia");
    error.name = "NotSupportedError";
    throw error;
  }
  const attempts = [
    // Ask for full resolution. Without a size most phones hand back 640x480, too low for a report or for CV.
    { video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } }, audio: false },
    { video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
    { video: { facingMode: { ideal: "environment" } }, audio: false },
    { video: true, audio: false },
  ];
  let lastError;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
      const name = error?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") throw error;
    }
  }
  throw lastError || new Error("camera");
}

/* On a desktop with no camera, the shutter drops in a real inspection photo so the flow can be walked through.
   On a phone the camera is used, and if it is blocked the shutter opens the photo picker as before. */
const SAMPLE_REPORT = "/portal/reports/20261028-120952-5a7c31";
let samples = null;
let sampleIndex = 0;
const isDesktop = () => typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches;

async function nextSample() {
  if (!samples) {
    const res = await fetch(`${SAMPLE_REPORT}/report.json`);
    const report = await res.json();
    samples = (report.images || []).map((image) => `${SAMPLE_REPORT}/images/${image.filename}`);
  }
  if (!samples.length) return null;
  const url = samples[sampleIndex % samples.length];
  sampleIndex += 1;
  const res = await fetch(url);
  return res.ok ? res.blob() : null;
}

function grabFrame(video) {
  if (!video || !video.videoWidth || !video.videoHeight) return Promise.resolve(null);
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9);
  });
}

export function ShotCamera({ shotKey, hint, caption, overlay, placeholder, onAccept, left, right, banner, choices }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const previewRef = useRef("");
  const blobRef = useRef(null);
  const [phase, setPhase] = useState("starting");
  const [liveReady, setLiveReady] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [flash, setFlash] = useState(false);
  const [busy, setBusy] = useState(false);

  const clearPreview = () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = "";
    blobRef.current = null;
    setPreviewUrl("");
  };

  useEffect(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = "";
    blobRef.current = null;
    setPreviewUrl("");
    setFlash(false);
    setBusy(false);
    if (streamRef.current) setPhase("live");
    else setPhase((current) => (current === "starting" ? "starting" : "fallback"));
  }, [shotKey]);

  useEffect(() => {
    let gone = false;
    const video = videoRef.current;
    const markReady = () => {
      if (!gone && videoRef.current?.videoWidth) setLiveReady(true);
    };
    if (video) {
      video.onloadedmetadata = markReady;
      video.onloadeddata = markReady;
    }
    openEnvironmentCamera().then((stream) => {
      if (gone) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const node = videoRef.current;
      if (node) {
        node.muted = true;
        node.setAttribute("playsinline", "true");
        node.setAttribute("webkit-playsinline", "true");
        node.srcObject = stream;
        node.onloadedmetadata = markReady;
        node.onloadeddata = markReady;
        node.play().catch(() => {});
      }
      setPhase((current) => (current === "preview" ? current : "live"));
      markReady();
    }).catch(() => {
      if (!gone) setPhase("fallback");
    });
    return () => {
      gone = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = "";
    };
  }, []);

  const showPreview = (blob) => {
    clearPreview();
    blobRef.current = blob;
    const url = URL.createObjectURL(blob);
    previewRef.current = url;
    setPreviewUrl(url);
    setPhase("preview");
  };

  const take = async () => {
    const blob = await grabFrame(videoRef.current);
    if (!blob) return;
    setFlash(true);
    window.setTimeout(() => setFlash(false), 350);
    showPreview(blob);
  };

  const retake = () => {
    clearPreview();
    setPhase(streamRef.current ? "live" : "fallback");
  };

  const accept = async (meta) => {
    const blob = blobRef.current;
    if (!blob || busy) return;
    setBusy(true);
    try {
      await onAccept(blob, meta);
      retake();
    } finally {
      setBusy(false);
    }
  };

  const takeSample = async () => {
    const blob = await nextSample().catch(() => null);
    if (!blob) return;
    setFlash(true);
    window.setTimeout(() => setFlash(false), 350);
    showPreview(blob);
  };

  const onFile = (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) return;
    showPreview(file);
  };

  const live = phase === "live";

  return (
    <>
      <div className="vf" data-phase={phase}>
        {placeholder}
        <video
          ref={videoRef}
          className={"cam-video" + (live ? " on" : "")}
          autoPlay
          muted
          playsInline
        />
        {phase === "preview" && previewUrl ? <img className="shot-preview" src={previewUrl} alt="" /> : null}
        {phase !== "preview" ? (
          <div className="frame-brackets" aria-hidden="true">
            <i /><i /><i /><i />
          </div>
        ) : null}
        {overlay}
        <div className="hint">
          <IconTarget />
          <span>{phase === "fallback" && !isDesktop() ? "Camera unavailable. Choose a photo." : hint}</span>
        </div>
        {caption ? (
          <div className="capchip">
            <span>
              <small>Caption · automatic</small>
              <b>{caption}</b>
            </span>
          </div>
        ) : null}
        <div className={"flash" + (flash ? " go" : "")} />
      </div>
      {banner}
      <div className="ctl">
        <div className="live">
          {phase === "preview" && choices ? (
            <div className="choice-row">
              <button className="side-btn" type="button" onClick={retake}>Retake</button>
              <button className="pick ok" type="button" onClick={() => accept("ok")} disabled={busy}>
                <IconCheck /> OK
              </button>
              <button className="pick issue" type="button" onClick={() => accept("issue")} disabled={busy}>
                Issue
              </button>
            </div>
          ) : phase === "preview" ? (
            <>
              <button className="side-btn" type="button" onClick={retake}>Retake</button>
              <button className="shutter ok-shot" type="button" aria-label="OK" onClick={() => accept()} disabled={busy}>
                <IconCheck />
              </button>
              <span className="side-spacer" aria-hidden="true" />
            </>
          ) : phase === "fallback" && isDesktop() ? (
            <>
              {left}
              <button className="shutter" type="button" aria-label="Add a sample photo" onClick={takeSample}>
                <i />
              </button>
              {right}
            </>
          ) : phase === "fallback" ? (
            <>
              {left}
              <label className="shutter file-shutter">
                <i />
                <input type="file" accept="image/*" capture="environment" onChange={onFile} aria-label="Choose a photo" />
              </label>
              {right}
            </>
          ) : (
            <>
              {left}
              <button className="shutter" type="button" aria-label="Take photo" onClick={take} disabled={!liveReady}>
                <i />
              </button>
              {right}
            </>
          )}
        </div>
      </div>
    </>
  );
}
