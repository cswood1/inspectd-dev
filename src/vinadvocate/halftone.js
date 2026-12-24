/*
 * The live halftone: a car drawn as white dots on black, with a studio light that sweeps across it and follows the
 * pointer. The dots grow where the light lands.
 *
 * It reads a map image (public/vinadvocate/car-map.png, made by tools/halftone-car): red is the still light, green is
 * where on the car the moving light lands, blue is how strongly that point shines back.
 *
 * mountHalftone returns a cleanup function, or null when the browser has no WebGL.
 */

const MAP_RATIO = 0.43;
const SWEEP_SECONDS = 9;
const REST = 0.4; // where the light sits when nothing moves

const VERTEX = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

const FRAGMENT = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform sampler2D map;
uniform vec2 size;      // canvas, in device pixels
uniform vec4 box;       // the car's x, y, width and height
uniform float dot_;     // distance between dots
uniform float light;    // where the moving light is
uniform float flip;

vec3 at(vec2 q) {
  vec2 u = (q - box.xy) / box.zw;
  if (flip > .5) u.x = 1. - u.x;
  if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return vec3(0.);
  vec3 v = texture2D(map, u).rgb;
  float edge = smoothstep(0., .10, u.x) * smoothstep(1., .93, u.x) * smoothstep(1., .86, u.y);
  return v * vec3(edge, 1., edge);
}

float bright(vec2 q) {
  vec3 v = at(q);
  float wide = (v.g - light) / .030;
  float thin = (v.g - light + .075) / .012;
  return pow(v.r, 1. / .6) * 1.5 + v.b * .9 * (exp(-wide * wide) + .45 * exp(-thin * thin));
}

void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  mat2 turn = mat2(.70711, .70711, -.70711, .70711);
  vec2 cell = turn * q / dot_;
  vec2 mid = ((floor(cell) + .5) * dot_) * turn;
  float w = dot_ * .28;
  float v = (bright(mid) * 2. + bright(mid + vec2(w, 0.)) + bright(mid - vec2(w, 0.))
    + bright(mid + vec2(0., w)) + bright(mid - vec2(0., w))) / 6.;
  v = pow(clamp(mix(v, bright(q), .35), 0., 1.), .62);
  vec2 h = fract(cell) - .5;
  float spot = .5 + .25 * (cos(6.28318 * h.x) + cos(6.28318 * h.y));
  float edge = 1.03 - v * .98;
  float soft = max(1.8 / dot_, .02);
  float on = smoothstep(edge - soft, edge + soft, spot) * smoothstep(.10, .17, v);
  gl_FragColor = vec4(vec3(on), 1.);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/**
 * @param canvas  fills its positioned parent
 * @param opts.src    the map image
 * @param opts.pitch  distance between dots in CSS pixels: large is coarse, small is detailed
 * @param opts.box    (width, height) => [x, y, carWidth], in CSS pixels
 * @param opts.flip   face the car left
 */
export function mountHalftone(canvas, { src, pitch, box, flip = false }) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension("OES_standard_derivatives")) return null;

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const uniform = Object.fromEntries(
    ["size", "box", "dot_", "light", "flip"].map((name) => [name, gl.getUniformLocation(program, name)]),
  );

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const host = canvas.parentElement;
  let dead = false;
  let texture = null;
  let frame = 0;
  let visible = true;
  let started = 0;
  let last = 0;
  let light = REST;
  let pointer = { at: -Infinity, light: REST };
  let drawn = "";

  const draw = () => {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    // nothing to redraw while the light is still and the size is the same
    const key = `${width}x${height}@${scale}:${light.toFixed(4)}`;
    if (key === drawn) return;
    drawn = key;
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const [x, y, car] = box(width, height);
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uniform.size, w, h);
    gl.uniform4f(uniform.box, x * scale, y * scale, car * scale, car * MAP_RATIO * scale);
    gl.uniform1f(uniform.dot_, pitch * scale);
    gl.uniform1f(uniform.light, light);
    gl.uniform1f(uniform.flip, flip ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const tick = (now) => {
    if (dead) return;
    frame = requestAnimationFrame(tick);
    if (!visible || now - last < 30) return;
    last = now;
    if (still.matches) {
      light = REST;
    } else {
      started = started || now;
      const turn = (((now - started) / 1000) % SWEEP_SECONDS) / SWEEP_SECONDS;
      const sweep = 0.16 + 0.62 * (0.5 - 0.5 * Math.cos(turn * Math.PI * 2));
      const target = now - pointer.at < 1600 ? pointer.light : sweep;
      light += (target - light) * 0.07;
    }
    draw();
  };

  const onPointer = (event) => {
    const rect = canvas.getBoundingClientRect();
    const across = (event.clientX - rect.left) / rect.width;
    pointer = { at: performance.now(), light: 0.18 + (flip ? 1 - across : across) * 0.5 };
  };
  host.addEventListener("pointermove", onPointer);
  const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
  watcher.observe(canvas);

  fetch(src)
    .then((res) => { if (!res.ok) throw new Error(`halftone map: ${res.status}`); return res.blob(); })
    .then((blob) => createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }))
    .then((image) => {
      if (dead) return;
      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      draw();
      frame = requestAnimationFrame(tick);
    })
    .catch((error) => { if (!dead) console.warn(error); });

  return () => {
    dead = true;
    cancelAnimationFrame(frame);
    host.removeEventListener("pointermove", onPointer);
    watcher.disconnect();
    if (texture) gl.deleteTexture(texture);
    gl.deleteBuffer(quad);
    gl.deleteProgram(program);
  };
}
