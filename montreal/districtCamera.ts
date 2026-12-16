import type { Point } from "../src/montreal/catalog";
import { coreCorners, localPoint } from "../src/montreal/centre";

export type View = { u: number; v: number; zoom: number };
export const minDetail = 0.13,
  maxDetail = 6;
const limit = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
const scale = (z: number) => limit(z, minDetail, maxDetail);

// The core is a framing reference only. Any location can be the camera centre.
const corners = coreCorners.map(localPoint);
export const home: View = {
  u: (corners[0].along + corners[2].along) / 2,
  v: (corners[0].across + corners[2].across) / 2 + 86,
  zoom: 1,
};
export const closePitch = 0.86;
function depth(zoom: number) {
  const t = limit((zoom - 1.08) / 1.15, 0, 1);
  const relief = t * t * (3 - 2 * t);
  return { relief, flat: Math.cos(closePitch * relief) };
}
export function districtCamera(w: number, h: number, view: View = home) {
  const angle = limit((h / Math.max(1, w)) * 0.73, 0.22, 0.91);
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const { flat, relief } = depth(view.zoom);
  const cx = w * 0.49,
    cy = h * 0.51;
  const width = Math.max(1, w - 62),
    height = Math.max(1, h - 100);
  function frame(points: { along: number; across: number }[]) {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const { along, across } of points) {
      const x = along * c + across * s,
        y = across * c - along * s;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const x = (left + right) / 2,
      y = (top + bottom) / 2;
    return {
      u: x * c - y * s,
      v: x * s + y * c,
      fit: Math.min(width / Math.max(1, right - left), height / Math.max(1, bottom - top)),
    };
  }
  const base = frame(corners).fit;
  const k = base * view.zoom;
  function xyz(u: number, v: number): Point {
    const x = u - view.u,
      y = v - view.v;
    return [cx + (x * c + y * s) * k, cy + (y * c - x * s) * flat * k];
  }
  function pixel(point: Point) {
    const { along, across } = localPoint(point);
    return xyz(along, across);
  }
  // Invert both projections so zoom also preserves the point under a moving
  // pinch midpoint when the ground plane tips towards the viewer.
  function move(dx: number, dy: number, ratio = 1, px = cx, py = cy): View {
    const zoom = scale(view.zoom * ratio),
      next = base * zoom;
    const x = (px - cx) / k - (px + dx - cx) / next;
    const y = (py - cy) / (k * flat) - (py + dy - cy) / (next * depth(zoom).flat);
    return { u: view.u + x * c - y * s, v: view.v + x * s + y * c, zoom };
  }
  function focus(point: Point, zoom = 2.85): View {
    const { along: u, across: v } = localPoint(point);
    return { u, v, zoom: scale(zoom) };
  }
  function fit(points: Point[], ceiling = 1): View {
    if (!points.length) return home;
    const f = frame(points.map(localPoint));
    return { u: f.u, v: f.v, zoom: scale(Math.min(ceiling, f.fit / base)) };
  }
  return { view, xyz, pixel, move, focus, fit, w, h, c, s, k, flat, relief };
}
export type DistrictCamera = ReturnType<typeof districtCamera>;
