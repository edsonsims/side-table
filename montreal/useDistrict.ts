import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { Point } from "../src/montreal/catalog";
import { districtCamera, home, type View } from "./districtCamera";

export function useDistrict(w: number, h: number) {
  const target = useRef<HTMLDivElement>(null);
  const [view, set] = useState(home);
  const [moving, track] = useState(false);
  const camera = useMemo(() => districtCamera(w, h, view), [w, h, view]);
  const frame = useRef(0);
  const destination = useRef<View | null>(null);
  const pointers = useRef(new Map<number, Point>());
  function stop() {
    cancelAnimationFrame(frame.current);
    destination.current = null;
  }
  function fly(next: View) {
    stop();
    const start = camera.view;
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      (start.zoom === next.zoom && start.u === next.u && start.v === next.v)
    ) {
      set(next);
      return;
    }
    destination.current = next;
    const begin = performance.now();
    function step(now: number) {
      const t = Math.min(1, Math.max(0, (now - begin) / 400));
      const ease = (a: number, b: number) => b + (a - b) * (1 - t) ** 3;
      // Interpolate in screen space. Zooming out from a restaurant should
      // bring the other branches into view without flying past the target.
      const zoom = ease(start.zoom, next.zoom);
      const pan = (from: number, to: number) =>
        to + ((from - to) * start.zoom * (1 - t) ** 3) / zoom;
      set({ u: pan(start.u, next.u), v: pan(start.v, next.v), zoom });
      if (t < 1) frame.current = requestAnimationFrame(step);
      else destination.current = null;
    }
    frame.current = requestAnimationFrame(step);
  }
  useEffect(() => {
    return stop;
  }, []);
  // React's delegated wheel events are passive. Only consume gestures on
  // the map, leaving the menu, notes and search results free to scroll.
  useEffect(() => {
    const el = target.current?.parentElement;
    if (!el) return;
    function wheel(e: WheelEvent) {
      if (
        !target.current ||
        !e.deltaY ||
        (e.target instanceof Element && e.target.closest(".cluster-menu, .map-actions, .maptools"))
      )
        return;
      e.preventDefault();
      const rect = el!.getBoundingClientRect();
      const factor = Math.exp(
        Math.max(
          -0.55,
          Math.min(0.55, -e.deltaY * (e.deltaMode ? 0.055 : e.ctrlKey ? 0.012 : 0.0024)),
        ),
      );
      stop();
      set((prev) =>
        districtCamera(w, h, prev).move(0, 0, factor, e.clientX - rect.left, e.clientY - rect.top),
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [w, h]);
  function fingers() {
    const [a, b] = pointers.current.values();
    const rect = target.current!.getBoundingClientRect();
    return {
      x: (a[0] + (b ?? a)[0]) / 2 - rect.left,
      y: (a[1] + (b ?? a)[1]) / 2 - rect.top,
      dist: b ? Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) : 1,
    };
  }
  function release(e: PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (!pointers.current.size) track(false);
  }
  const gestures = {
    onDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
      const rect = e.currentTarget.getBoundingClientRect();
      fly(camera.move(0, 0, 1.85, e.clientX - rect.left, e.clientY - rect.top));
    },
    onPointerDown(e: PointerEvent<HTMLDivElement>) {
      if (e.button !== 0 || pointers.current.size >= 2) return;
      stop();
      track(true);
      pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>) {
      if (!pointers.current.has(e.pointerId)) return;
      const a = fingers();
      pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
      const b = fingers();
      set((prev) =>
        districtCamera(w, h, prev).move(b.x - a.x, b.y - a.y, b.dist / a.dist, a.x, a.y),
      );
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
  return {
    target,
    gestures,
    moving,
    stop,
    camera,
    reset: () => fly(home),
    fit: (points: Point[], ceiling?: number) => fly(camera.fit(points, ceiling)),
    focus: (point: Point, zoom?: number) => fly(camera.focus(point, zoom)),
    zoom: (by: number) => {
      const from = destination.current ? districtCamera(w, h, destination.current) : camera;
      fly(from.move(0, 0, by));
    },
  };
}
