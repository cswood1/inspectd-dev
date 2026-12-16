import { useEffect, useRef, useState } from "react";
import { IconCheck, IconLook, IconTarget } from "./icons.jsx";
import { DEMO, demoPhotoUrl } from "./demo.js";

async function openEnvironmentCamera() {
  if (DEMO || !navigator.mediaDevices?.getUserMedia) {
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
const isDesktop = () => DEMO || (typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches);

async function nextSample(shotKey) {
  if (DEMO) {
    const res = await fetch(demoPhotoUrl(shotKey));
    return res.ok ? res.blob() : null;
  }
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

/* turn: the frame is taken with the page upright but the phone held sideways (top to the left), so it is
   turned a quarter left to come out level. */
function grabFrame(video, turnWanted = false) {
  if (!video || !video.videoWidth || !video.videoHeight) return Promise.resolve(null);
  const canvas = document.createElement("canvas");
  const w = video.videoWidth;
  const h = video.videoHeight;
  const turn = turnWanted && h > w; // only an upright frame needs turning
  canvas.width = turn ? h : w;
  canvas.height = turn ? w : h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  if (turn) {
    ctx.translate(0, w);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(video, 0, 0, w, h);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9);
  });
}

/* A landscape page on a touch device means the browser has already turned with the phone. */
function usePageLandscape() {
  const query = "(orientation: landscape) and (pointer: coarse)";
  const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia && window.matchMedia(query).matches);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mq = window.matchMedia(query);
    const change = () => setOn(mq.matches);
    mq.addEventListener ? mq.addEventListener("change", change) : mq.addListener(change);
    return () => (mq.removeEventListener ? mq.removeEventListener("change", change) : mq.removeListener(change));
  }, []);
  return on;
}

export function ShotCamera({ shotKey, hint, caption, overlay, placeholder, onAccept, left, right, banner, choices, landscape, header }) {
  const pageLandscape = usePageLandscape();
  // In landscape mode with an upright page, the controls are drawn turned a quarter so the phone is held sideways.
  const turned = !!landscape && !pageLandscape;
  const vfRef = useRef(null);
  const [vfSize, setVfSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!landscape || !vfRef.current || typeof ResizeObserver === "undefined") return undefined;
    const node = vfRef.current;
    const ro = new ResizeObserver(() => setVfSize({ w: node.clientWidth, h: node.clientHeight }));
    ro.observe(node);
    setVfSize({ w: node.clientWidth, h: node.clientHeight });
    return () => ro.disconnect();
  }, [landscape]);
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
    const blob = await grabFrame(videoRef.current, turned);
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
    const blob = await nextSample(shotKey).catch(() => null);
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
  const controls = (
    <>
      {phase === "preview" && choices ? (
        <div className="choice-row">
          <button className="side-btn" type="button" onClick={retake}>Retake</button>
          <button className="pick ok" type="button" onClick={() => accept("ok")} disabled={busy}>
            <IconCheck /> No issue
          </button>
          <button className="pick issue" type="button" onClick={() => accept("issue")} disabled={busy}>
            <IconLook /> Issue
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
    </>
  );
  const hintChip = (
    <div className="hint">
      <IconTarget />
      <span>{phase === "fallback" && !isDesktop() ? "Camera unavailable. Choose a photo." : hint}</span>
    </div>
  );
  const captionChip = caption ? (
    <div className="capchip">
      <span>
        <small>Caption · automatic</small>
        <b>{caption}</b>
      </span>
    </div>
  ) : null;
  const brackets = phase !== "preview" ? (
    <div className="frame-brackets" aria-hidden="true">
      <i /><i /><i /><i />
    </div>
  ) : null;
  const video = (
    <video ref={videoRef} className={"cam-video" + (live ? " on" : "")} autoPlay muted playsInline />
  );

  if (landscape) {
    const chromeStyle = turned && vfSize.w ? { width: vfSize.h, height: vfSize.w } : undefined;
    return (
      <div className="vf ls-vf" data-phase={phase} ref={vfRef}>
        {video}
        <div className={"ls-chrome" + (turned ? " turned" : "")} style={chromeStyle}>
          <div className="ls-bg">
            {live ? null : placeholder}
            {phase === "preview" && previewUrl ? <img className="shot-preview" src={previewUrl} alt="" /> : null}
          </div>
          <div className="ls-top">{header}</div>
          <div className="ls-stage">
            {brackets}
            {phase === "preview" ? null : overlay}
            {hintChip}
            {captionChip}
          </div>
          <div className="ls-ctl">{controls}</div>
          <div className={"flash" + (flash ? " go" : "")} />
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="vf" data-phase={phase}>
        {placeholder}
        {video}
        {phase === "preview" && previewUrl ? <img className="shot-preview" src={previewUrl} alt="" /> : null}
        {brackets}
        {overlay}
        {hintChip}
        {captionChip}
        <div className={"flash" + (flash ? " go" : "")} />
      </div>
      {banner}
      <div className="ctl">
        <div className="live">{controls}</div>
      </div>
    </>
  );
}
