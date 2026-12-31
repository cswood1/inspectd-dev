import { useEffect, useRef, useState } from "react";
import { IconCheck, IconLook, IconTarget } from "./icons.jsx";
import { DEMO, demoPhotoBlob, hasMockShot } from "./demo.js";
import { FIELD } from "./field.js";
import { camera } from "./media.js";
import { MAX_SIDE } from "./photoPrep.js";

const noCamera = () => DEMO || !navigator.mediaDevices?.getUserMedia;

/* A camera that was paused can show a dark frame or two before the real picture. */
function firstFrames(video, then) {
  if (!video.requestVideoFrameCallback) return void window.setTimeout(then, 300);
  video.requestVideoFrameCallback(() => video.requestVideoFrameCallback(then));
}

/* On a desktop with no camera, the shutter drops in a real inspection photo so the flow can be walked through.
   On a phone the camera is used, and if it is blocked the shutter opens the photo picker as before. */
const SAMPLE_REPORT = "/portal/reports/20261028-120952-5a7c31";
let samples = null;
let sampleIndex = 0;
const isDesktop = () => DEMO || (!FIELD && typeof window !== "undefined" && window.matchMedia && !window.matchMedia("(pointer: coarse)").matches);

async function nextSample(shotKey) {
  if (DEMO || hasMockShot(shotKey)) return demoPhotoBlob(shotKey);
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
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  canvas.width = Math.round((turn ? h : w) * scale);
  canvas.height = Math.round((turn ? w : h) * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.scale(scale, scale);
  if (turn) {
    ctx.translate(0, w);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(video, 0, 0, w, h);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      canvas.width = 0; // hand the memory back at once; Safari is slow to
      canvas.height = 0;
      resolve(blob);
    }, "image/jpeg", 0.84);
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
    if (noCamera()) {
      setPhase("fallback");
      return undefined;
    }
    let gone = false;
    let use = null;
    const start = () => {
      use = camera.take();
      use.ready.then((stream) => {
        if (gone) return;
        streamRef.current = stream;
        const node = videoRef.current;
        if (node) {
          node.muted = true;
          node.setAttribute("playsinline", "true");
          node.setAttribute("webkit-playsinline", "true");
          node.srcObject = stream;
          node.play().catch(() => {});
          firstFrames(node, () => {
            if (!gone && node.videoWidth) setLiveReady(true);
          });
        }
        setPhase((current) => (current === "preview" ? current : "live"));
      }).catch(() => {
        if (!gone) setPhase("fallback");
      });
    };
    start();
    // A phone call or a locked screen ends the camera. Wake it, or open it again, when the page is back.
    const back = () => {
      if (gone || document.visibilityState !== "visible" || !streamRef.current) return;
      const track = streamRef.current.getVideoTracks()[0];
      if (track && track.readyState === "live" && !track.muted) {
        videoRef.current?.play().catch(() => {});
        return;
      }
      setLiveReady(false);
      start();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", back);
      use?.release();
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
      // Not saved: the shot stays up, so nothing is lost and it can be tried again.
      if ((await onAccept(blob, meta)) !== false) retake();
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
