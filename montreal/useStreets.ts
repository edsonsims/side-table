import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Map as GLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { cityStyle, lightCity } from "./streets";
import { districtCamera, home, type DistrictCamera, type View } from "./districtCamera";
import { cityPoint } from "../src/montreal/centre";
import type { Point } from "../src/montreal/catalog";

export const blockView = { zoom: 16.3, bearing: -32 };
const minZoom = 9,
  maxZoom = 19;
const duration = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 680);
export function streetPitch(zoom: number, base: number) {
  const start = Math.min(14.85, base + 0.12);
  const end = Math.min(16.2, start + 1.26);
  const t = Math.max(0, Math.min(1, (zoom - start) / (end - start)));
  return 57 * t * t * (3 - 2 * t);
}

// Match the framing of the local metre grid to a 512px Web Mercator world.
// The native camera then owns gestures and all screen projections.
export function framing(camera: DistrictCamera) {
  const { w, h } = camera;
  const frame = camera.view === home ? camera : districtCamera(w, h);
  const base = Math.min(
    14.7,
    Math.log2((frame.k * 40075016.69 * Math.cos((45.502 * Math.PI) / 180)) / 512),
  );
  const bearing = (Math.atan2(frame.s, frame.c) * 180) / Math.PI - 58.33;
  function view({ u, v, zoom }: View) {
    const z = Math.max(minZoom, Math.min(maxZoom, base + Math.log2(zoom)));
    return { center: cityPoint(u, v), zoom: z, bearing };
  }
  return { base, view };
}

export function useStreets(camera: DistrictCamera, day: boolean, enabled: boolean) {
  const host = useRef<HTMLDivElement>(null);
  const [map, ready] = useState<GLMap>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const [, update] = useState(0);
  const latest = useRef({ camera, day });
  latest.current = { camera, day };
  const offset = useRef({ left: 0, top: 0 });
  const base = useRef(framing(camera).base);
  function resize(m: GLMap, initial = false) {
    const node = host.current!;
    const r = node.parentElement!.getBoundingClientRect(),
      full = node.getBoundingClientRect();
    const left = Math.max(0, r.left - full.left),
      top = Math.max(0, r.top - full.top);
    const padding = {
      left,
      top,
      right: Math.max(0, full.right - r.right),
      bottom: Math.max(0, full.bottom - r.bottom),
    };
    const wasHome = Math.abs(m.getZoom() - base.current) < 0.001;
    const frame = framing(latest.current.camera);
    base.current = frame.base;
    offset.current = { left, top };
    m.resize();
    m.jumpTo({
      padding,
      ...(initial
        ? frame.view(latest.current.camera.view)
        : wasHome
          ? { zoom: frame.base, bearing: frame.view(home).bearing }
          : {}),
    });
  }
  useEffect(() => {
    if (
      !enabled ||
      !host.current ||
      typeof WebGL2RenderingContext === "undefined" ||
      navigator.onLine === false
    ) {
      fail(enabled);
      return;
    }
    const el = host.current;
    let m: GLMap | undefined,
      disposed = false,
      loaded = false;
    fail(false);
    const cancel = () => {
      if (disposed) return;
      disposed = true;
      clearTimeout(deadline);
      ready(undefined);
      m?.remove();
    };
    const fallback = () => {
      if (disposed) return;
      cancel();
      fail(true);
    };
    const deadline = setTimeout(fallback, 20000);
    // Keep the offline layer available through WebGL startup and tile loading.
    import("maplibre-gl")
      .then(({ Map }) => {
        if (disposed) return;
        const frame = framing(latest.current.camera);
        base.current = frame.base;
        const current = (m = new Map({
          container: el,
          style: cityStyle(latest.current.day),
          attributionControl: false,
          ...frame.view(latest.current.camera.view),
          minZoom,
          maxZoom,
          renderWorldCopies: false,
          trackResize: false,
          pitchWithRotate: false,
          touchPitch: false,
          transformCameraUpdate: ({ zoom }) => ({ pitch: streetPitch(zoom, base.current) }),
        }));
        resize(current, true);
        current.on("webglcontextlost", fallback);
        current.on("move", () => {
          if (loaded && !disposed) update((n) => n + 1);
        });
        const reveal = () => {
          if (
            disposed ||
            loaded ||
            !current.queryRenderedFeatures({
              layers: ["side", "avenue", "river", "woods", "towers"],
            }).length
          )
            return;
          loaded = true;
          clearTimeout(deadline);
          resize(current, true);
          ready(current);
        };
        current.on("load", reveal);
        current.on("idle", reveal);
      })
      .catch(fallback);
    window.addEventListener("offline", fallback);
    return () => {
      window.removeEventListener("offline", fallback);
      cancel();
    };
  }, [enabled, attempt]);
  useEffect(() => {
    if (!failed) return;
    const again = () => retry((n) => n + 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [failed]);
  useLayoutEffect(() => {
    if (map) resize(map);
  }, [map, camera.w, camera.h]);
  useEffect(() => {
    if (map) lightCity(map, day);
  }, [map, day]);
  const controls =
    map && enabled ? streetControls(map, camera, base.current, offset.current) : undefined;
  return { host, controls, failed, retry: () => retry((n) => n + 1) };
}

function streetControls(
  m: GLMap,
  camera: DistrictCamera,
  base: number,
  offset: { left: number; top: number },
) {
  const zoom = m.getZoom();
  const view = framing(camera).view;
  const fly = (options: Parameters<GLMap["easeTo"]>[0]) =>
    m.easeTo({ duration: duration(), ...options });
  return {
    detail: 2 ** (zoom - base),
    relief: m.getPitch() / 57,
    canZoomIn: zoom < maxZoom,
    canZoomOut: zoom > minZoom,
    pixel: (point: Point): Point => {
      const p = m.project(point);
      return [p.x - offset.left, p.y - offset.top];
    },
    reset: () => fly(view(home)),
    overhead: () => fly({ zoom: base, bearing: view(home).bearing }),
    stop: () => m.stop(),
    zoom: (by: number) =>
      fly({
        zoom: Math.min(maxZoom, Math.max(minZoom, zoom + Math.log2(by))),
        duration: duration() * 0.55,
      }),
    focus: (center: Point, detail = 1) =>
      fly({ center, zoom: Math.min(maxZoom, base + Math.log2(detail)) }),
    block: (center?: Point) => fly({ center: center ?? m.getCenter(), ...blockView }),
    closer: (center: Point) =>
      fly({ center, ...blockView, zoom: Math.min(maxZoom, Math.max(zoom + 0.55, blockView.zoom)) }),
    fit: (points: Point[], ceiling = 1) => fly(view(camera.fit(points, ceiling))),
  };
}
