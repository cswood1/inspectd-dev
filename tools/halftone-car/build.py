"""Render the halftone car map. See README.md."""
import pathlib, subprocess, tempfile
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).parent
OUT = HERE.parent.parent / "public/vinadvocate/car-map.png"
W, H = 1000, 430
# width, height, turn and tilt in degrees, field of view, look-at x and y
VIEW = [str(W), str(H), "32", "9", ".27", "0", ".72"]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


with tempfile.TemporaryDirectory() as tmp:
    exe = f"{tmp}/car"
    subprocess.run(["gcc", "-O3", "-ffast-math", "-fopenmp", str(HERE / "car.c"), "-o", exe, "-lm"], check=True)
    raw = subprocess.run([exe, *VIEW], check=True, stdout=subprocess.PIPE).stdout

light, where, shine, cover = np.moveaxis(np.frombuffer(raw, "f4").reshape(H, W, 4), 2, 0)
x, y = np.linspace(0, 1, W)[None], np.linspace(0, 1, H)[:, None]
floor = smooth(.02, .40, x) * smooth(.98, .60, x) * smooth(1, .88, y)
keep = cover + (1 - cover) * floor
rgb = np.stack([np.clip(light * keep, 0, 1) ** .6, where, np.clip(shine * keep, 0, 1)], -1)
Image.fromarray((rgb * 255 + .5).astype("uint8")).save(OUT, optimize=True)
