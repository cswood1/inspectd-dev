"""Builds the 12 walk-around overlays for each body type from a simple 3D model.

Each body type is described in metres: a side profile for the lower body (bumper to beltline), a roof profile for
the greenhouse, wheel positions and sizes. The script lofts those into solids, views them from 12 positions around
the car with a phone-height perspective camera, and writes two SVG paths per angle:

  body    the outer silhouette, unioned and lightly smoothed
  detail  glass, lights, grille, wheels and wheel arches on the faces that point at the camera

Output: src/app/data/overlays.json, plus optional PNG contact sheets for review.

    python3 tools/overlays/build_overlays.py [--preview DIR]

Needs shapely; the preview needs cairosvg. Neither is part of the app build.
"""

import json
import math
import sys
from pathlib import Path

from shapely.geometry import MultiPoint, Polygon
from shapely.ops import unary_union

ANGLES = [30, 0, -30, -60, -90, -120, -150, 180, 150, 120, 90, 60]
VIEW_W, VIEW_H = 390, 520
FIT_W, FIT_H = 330, 185  # the largest box an overlay may fill; front and rear views are height-bound
CENTER = (195, 285)

# x forward, y to the car's left (driver side in the US), z up. Metres.
BODIES = {
    "suv": {
        "length": 4.48, "half_width": 0.90, "front_axle": 1.36, "rear_axle": -1.31,
        "wheel_r": 0.345, "tire_w": 0.22, "track_half": 0.79,
        # lower body: (x, bottom z, top z), rear to front
        "lower": [(-2.24, 0.42, 0.92), (-2.17, 0.30, 1.00), (-1.95, 0.26, 1.01), (1.25, 0.26, 0.99),
                  (1.55, 0.27, 0.96), (1.95, 0.30, 0.90), (2.17, 0.34, 0.82), (2.24, 0.42, 0.70)],
        # roof: (x, z); the greenhouse runs from the beltline up to this line
        "roof": [(-2.19, 1.00), (-2.12, 1.40), (-2.00, 1.57), (-1.70, 1.62), (0.10, 1.63), (0.45, 1.59), (1.25, 0.99)],
        "tumblehome": 0.76,
        "pillars": [-0.33, -1.38],  # B and C pillar centres along x
        "lights": {"head": (0.70, 0.80, 0.42, 0.88), "tail": (0.90, 1.00, 0.52, 0.94), "grille": (0.48, 0.66, 0.36)},
    },
    "sedan": {
        "length": 4.85, "half_width": 0.92, "front_axle": 1.45, "rear_axle": -1.38,
        "wheel_r": 0.33, "tire_w": 0.22, "track_half": 0.80,
        "lower": [(-2.42, 0.36, 0.92), (-2.32, 0.24, 1.00), (-1.40, 0.18, 1.01), (1.05, 0.18, 0.93),
                  (1.70, 0.20, 0.86), (2.20, 0.24, 0.76), (2.36, 0.28, 0.68), (2.42, 0.34, 0.58)],
        "roof": [(-1.55, 1.00), (-1.10, 1.32), (-0.70, 1.44), (0.35, 1.45), (0.65, 1.40), (1.12, 0.94)],
        "tumblehome": 0.74,
        "pillars": [-0.08],
        "lights": {"head": (0.62, 0.71, 0.44, 0.90), "tail": (0.88, 0.97, 0.50, 0.94), "grille": (0.40, 0.58, 0.40)},
    },
    "truck": {
        "length": 5.90, "half_width": 1.00, "front_axle": 1.85, "rear_axle": -1.85,
        "wheel_r": 0.42, "tire_w": 0.28, "track_half": 0.86,
        "lower": [(-2.95, 0.48, 1.28), (-2.88, 0.40, 1.34), (-0.55, 0.36, 1.34), (-0.50, 0.36, 1.26),
                  (1.55, 0.36, 1.24), (2.20, 0.38, 1.20), (2.78, 0.42, 1.12), (2.95, 0.50, 1.00)],
        "roof": [(-0.52, 1.26), (-0.48, 1.90), (-0.30, 1.95), (0.80, 1.95), (1.05, 1.90), (1.55, 1.24)],
        "tumblehome": 0.84,
        "pillars": [0.02],
        "bed": (-2.86, -0.62, 1.34),  # x from, x to, rail height
        "lights": {"head": (0.98, 1.10, 0.48, 0.90), "tail": (0.95, 1.20, 0.80, 0.96), "grille": (0.62, 0.98, 0.46)},
    },
}


def interp(profile, x, index):
    """Linear interpolation of column `index` of a profile sorted by x."""
    if x <= profile[0][0]:
        return profile[0][index]
    for a, b in zip(profile, profile[1:]):
        if a[0] <= x <= b[0]:
            t = (x - a[0]) / (b[0] - a[0]) if b[0] != a[0] else 0
            return a[index] + t * (b[index] - a[index])
    return profile[-1][index]


def half_width(body, x):
    """Body half-width, tapering toward the bumpers."""
    end = body["length"] / 2
    return body["half_width"] * (1 - 0.13 * (abs(x) / end) ** 6)


def belt(body, x):
    return interp(body["lower"], x, 2)


class Camera:
    def __init__(self, body, angle_deg):
        a = math.radians(angle_deg)
        dist = body["length"] * 1.55
        self.eye = (dist * math.cos(a), dist * math.sin(a), 1.35)
        target = (0.0, 0.0, 0.78)
        f = [t - e for t, e in zip(target, self.eye)]
        n = math.sqrt(sum(c * c for c in f))
        self.f = [c / n for c in f]
        up = (0, 0, 1)
        r = [self.f[1] * up[2] - self.f[2] * up[1], self.f[2] * up[0] - self.f[0] * up[2], self.f[0] * up[1] - self.f[1] * up[0]]
        n = math.sqrt(sum(c * c for c in r))
        self.r = [c / n for c in r]
        self.u = [self.r[1] * self.f[2] - self.r[2] * self.f[1], self.r[2] * self.f[0] - self.r[0] * self.f[2], self.r[0] * self.f[1] - self.r[1] * self.f[0]]

    def project(self, p):
        d = [p[i] - self.eye[i] for i in range(3)]
        z = sum(d[i] * self.f[i] for i in range(3))
        return (sum(d[i] * self.r[i] for i in range(3)) / z, -sum(d[i] * self.u[i] for i in range(3)) / z)

    def facing(self, point, normal):
        to_eye = [self.eye[i] - point[i] for i in range(3)]
        return sum(to_eye[i] * normal[i] for i in range(3)) > 0.05 * math.sqrt(sum(c * c for c in to_eye))


def section_lower(body, x):
    zb, zt = interp(body["lower"], x, 1), belt(body, x)
    hw, c = half_width(body, x), 0.07
    return [(x, -hw + c, zb), (x, -hw, zb + c), (x, -hw, zt - c), (x, -hw + c, zt),
            (x, hw - c, zt), (x, hw, zt - c), (x, hw, zb + c), (x, hw - c, zb)]


def section_green(body, x):
    zb = belt(body, x)
    zt = max(zb, interp(body["roof"], x, 1))
    hw = half_width(body, x) - 0.03
    ht = hw * body["tumblehome"]
    return [(x, -hw, zb), (x, -ht, zt), (x, ht, zt), (x, hw, zb)]


def stations(profile, extra=12):
    xs = sorted({p[0] for p in profile})
    out = []
    for a, b in zip(xs, xs[1:]):
        for i in range(extra):
            out.append(a + (b - a) * i / extra)
    out.append(xs[-1])
    return out


def circle3d(cx, y, cz, r, n=36):
    return [(cx + r * math.cos(2 * math.pi * i / n), y, cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def side_face_point(body, x, z, side):
    """A point on the slanted greenhouse side at height z."""
    zb = belt(body, x)
    zt = max(zb + 1e-6, interp(body["roof"], x, 1))
    hw = half_width(body, x) - 0.03
    ht = hw * body["tumblehome"]
    t = (z - zb) / (zt - zb)
    return (x, side * (hw + (ht - hw) * t + 0.004), z)


def glass_panels(body):
    """Side windows split at the pillars, plus windshield and rear glass, as (points, normal) pairs."""
    roof = body["roof"]
    x0, x1 = roof[0][0], roof[-1][0]
    panels = []
    usable = [x for x in [x0 + (x1 - x0) * i / 160 for i in range(161)] if interp(roof, x, 1) - belt(body, x) > 0.24]
    if usable:
        lo, hi = usable[0] + 0.10, usable[-1] - 0.12
        cuts = [lo] + [c for p in sorted(body["pillars"]) for c in (p - 0.05, p + 0.05) if lo < p < hi] + [hi]
        for side in (1, -1):
            for a, b in zip(cuts[0::2], cuts[1::2]):
                xs = [a + (b - a) * i / 24 for i in range(25)]
                top = [side_face_point(body, x, interp(roof, x, 1) - 0.07, side) for x in xs]
                bottom = [side_face_point(body, x, belt(body, x) + 0.05, side) for x in reversed(xs)]
                panels.append((top + bottom, (0, side, 0.25)))
    # windshield: from the front roof point down to the base
    fr, base = roof[-2], roof[-1]
    hw_b, hw_t = half_width(body, base[0]) - 0.15, half_width(body, fr[0]) * body["tumblehome"] - 0.10
    pts = [(base[0] - 0.05, -hw_b, base[1] + 0.04), (fr[0] + 0.03, -hw_t, fr[1] - 0.04), (fr[0] + 0.03, hw_t, fr[1] - 0.04), (base[0] - 0.05, hw_b, base[1] + 0.04)]
    nx, nz = fr[1] - base[1], base[0] - fr[0]
    panels.append((pts, (nx, 0, nz)))
    # rear glass: from the rear roof point down toward the rear base
    rr, rb = roof[1], roof[0]
    zt, zb = rr[1] - 0.05, rb[1] + 0.10
    xt = rr[0] + 0.02
    xb = rb[0] + (rr[0] - rb[0]) * 0.25 + 0.02
    hw_b, hw_t = half_width(body, xb) - 0.16, half_width(body, xt) * body["tumblehome"] - 0.10
    pts = [(xb, -hw_b, zb), (xt, -hw_t, zt), (xt, hw_t, zt), (xb, hw_b, zb)]
    nx, nz = -(rr[1] - rb[1]), -(rr[0] - rb[0])
    panels.append((pts, (nx, 0, -nz if nz < 0 else nz)))
    return panels


def end_details(body):
    """Headlights, grille and taillights on the end faces."""
    L2 = body["length"] / 2
    lights = body["lights"]
    out = []
    z0, z1, y0, y1 = lights["head"]
    hw = half_width(body, L2 - 0.04)
    for s in (1, -1):
        out.append(([(L2 - 0.03, s * hw * y0, z0), (L2 - 0.05, s * hw * y1, z0 + 0.02), (L2 - 0.06, s * hw * y1, z1), (L2 - 0.03, s * hw * y0, z1)], (1, 0, 0)))
    g0, g1, gy = lights["grille"]
    out.append(([(L2 + 0.005, -hw * gy, g0), (L2 + 0.005, -hw * gy, g1), (L2 + 0.005, hw * gy, g1), (L2 + 0.005, hw * gy, g0)], (1, 0, 0)))
    z0, z1, y0, y1 = lights["tail"]
    hw = half_width(body, -L2 + 0.04)
    for s in (1, -1):
        out.append(([(-L2 + 0.03, s * hw * y0, z0), (-L2 + 0.04, s * hw * y1, z0), (-L2 + 0.05, s * hw * y1, z1), (-L2 + 0.03, s * hw * y0, z1)], (-1, 0, 0)))
    return out


def bed_details(body):
    if "bed" not in body:
        return []
    x0, x1, z = body["bed"]
    hw = body["half_width"] - 0.09
    rim = [(x0, -hw, z + 0.002), (x1, -hw, z + 0.002), (x1, hw, z + 0.002), (x0, hw, z + 0.002)]
    return [(rim, (0, 0, 1))]


def path_of(points, close=True):
    if len(points) < 2:
        return ""
    d = "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in points)
    return d + (" Z" if close else "")


def build(body_name, angle):
    body = BODIES[body_name]
    cam = Camera(body, angle)
    proj = cam.project
    shapes = []
    for xs, section in ((stations(body["lower"]), section_lower), (stations(body["roof"]), section_green)):
        secs = [section(body, x) for x in xs]
        for a, b in zip(secs, secs[1:]):
            shapes.append(MultiPoint([proj(p) for p in a + b]).convex_hull)
    for ax in (body["front_axle"], body["rear_axle"]):
        for s in (1, -1):
            outer = circle3d(ax, s * (body["track_half"] + body["tire_w"] / 2), body["wheel_r"], body["wheel_r"])
            inner = circle3d(ax, s * (body["track_half"] - body["tire_w"] / 2), body["wheel_r"], body["wheel_r"])
            shapes.append(MultiPoint([proj(p) for p in outer + inner]).convex_hull)
    # mirrors
    mx = body["roof"][-1][0] - 0.25
    for s in (1, -1):
        hw = half_width(body, mx)
        box = [(mx + dx, s * (hw + dy), belt(body, mx) + dz) for dx in (-0.06, 0.08) for dy in (-0.12, 0.17) for dz in (0.06, 0.20)]
        shapes.append(MultiPoint([proj(p) for p in box]).convex_hull)
    silhouette = unary_union([g.buffer(0) for g in shapes if not g.is_empty])

    details = []
    for pts, normal in glass_panels(body) + end_details(body):
        c = [sum(p[i] for p in pts) / len(pts) for i in range(3)]
        if cam.facing(c, normal):
            details.append([proj(p) for p in pts])
    for pts, _ in bed_details(body):  # the camera sits near rail height, so the rim is always drawn
        details.append([proj(p) for p in pts])
    wheels = []
    for ax in (body["front_axle"], body["rear_axle"]):
        for s in (1, -1):
            y = s * (body["track_half"] + body["tire_w"] / 2)
            center = (ax, y, body["wheel_r"])
            if cam.facing(center, (0, s, 0)):
                wheels.append([proj(p) for p in circle3d(ax, y, body["wheel_r"], body["wheel_r"] * 0.98, 48)])
                wheels.append([proj(p) for p in circle3d(ax, y + s * 0.005, body["wheel_r"], body["wheel_r"] * 0.60, 40)])
                # arch: the upper part of a circle on the body side, above the sill
                hw = half_width(body, ax)
                arch = [(ax + (body["wheel_r"] + 0.07) * math.cos(t), s * (hw + 0.002), body["wheel_r"] + (body["wheel_r"] + 0.07) * math.sin(t))
                        for t in [math.pi * i / 30 for i in range(31)]]
                arch = [p for p in arch if p[2] >= interp(body["lower"], ax, 1) + 0.02]
                details.append(("open", [proj(p) for p in arch]))

    # fit to the frame
    minx, miny, maxx, maxy = silhouette.bounds
    scale = min(FIT_W / (maxx - minx), FIT_H / (maxy - miny))
    ox = CENTER[0] - (minx + maxx) / 2 * scale
    oy = CENTER[1] - (miny + maxy) / 2 * scale

    def tf(pts):
        return [(x * scale + ox, y * scale + oy) for x, y in pts]

    sil = silhouette.buffer(0.004, join_style=1).buffer(-0.004, join_style=1).simplify(0.0008)
    polys = list(sil.geoms) if sil.geom_type == "MultiPolygon" else [sil]
    body_d = " ".join(path_of(tf(list(p.exterior.coords)[:-1])) for p in polys)

    detail_parts = []
    for item in details:
        if isinstance(item, tuple):
            detail_parts.append(path_of(tf(item[1]), close=False))
        else:
            detail_parts.append(path_of(tf(item)))
    for w in wheels:
        detail_parts.append(path_of(tf(w)))
    return {"body": body_d, "detail": " ".join(detail_parts)}


def main():
    out = {name: {str(a): build(name, a) for a in ANGLES} for name in BODIES}
    target = Path(__file__).resolve().parents[2] / "src/app/data/overlays.json"
    target.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {target} ({target.stat().st_size // 1024} KB)")
    if "--preview" in sys.argv:
        import cairosvg
        folder = Path(sys.argv[sys.argv.index("--preview") + 1])
        folder.mkdir(parents=True, exist_ok=True)
        for name, views in out.items():
            cells = []
            for i, a in enumerate(ANGLES):
                x, y = (i % 4) * VIEW_W, (i // 4) * VIEW_H
                v = views[str(a)]
                cells.append(
                    f'<g transform="translate({x},{y})"><rect width="{VIEW_W}" height="{VIEW_H}" fill="#3d4652" stroke="#222"/>'
                    f'<text x="12" y="24" fill="#fff" font-size="16" font-family="sans-serif">{i + 1} · {a}°</text>'
                    f'<path d="{v["body"]}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="5" stroke-linejoin="round"/>'
                    f'<path d="{v["body"]}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>'
                    f'<path d="{v["detail"]}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.3" stroke-linejoin="round"/></g>'
                )
            svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{VIEW_W * 4}" height="{VIEW_H * 3}">{"".join(cells)}</svg>'
            cairosvg.svg2png(bytestring=svg.encode(), write_to=str(folder / f"{name}.png"), output_width=VIEW_W * 2)
        print(f"previews in {folder}")


if __name__ == "__main__":
    main()
