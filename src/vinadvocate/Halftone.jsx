import { useEffect, useRef, useState } from "react";
import { mountHalftone } from "./halftone.js";

const MAP = "/vinadvocate/car-map.png";

/** The halftone car, filling its positioned parent. `still` is the picture shown where WebGL isn't available. */
export function Halftone({ pitch, box, flip, still }) {
  const canvas = useRef(null);
  const [live, setLive] = useState(true);

  useEffect(() => {
    const stop = mountHalftone(canvas.current, { src: MAP, pitch, box, flip });
    if (!stop) setLive(false);
    return stop || undefined;
  }, [pitch, box, flip]);

  if (!live) return <img className="va-halftone" src={`/vinadvocate/still-${still}.png`} alt="" />;
  return <canvas ref={canvas} className="va-halftone" aria-hidden="true" />;
}
