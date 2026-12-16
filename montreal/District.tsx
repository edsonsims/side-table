import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { home, closePitch, type DistrictCamera } from "./districtCamera";
import { Atlas, project } from "./Atlas";
import { cityPoint } from "../src/montreal/centre";

// An illustrated miniature. Only restaurant and métro anchors use location
// records. The block masses, trees and lighting are scenery, never POI data.
const mainGrid = [
  -1000, -790, -620, -465, -319, -160, 0, 110, 196, 281, 380, 469, 561, 681, 770, 914, 1035, 1200,
  1280, 1410, 1525, 1640, 1790, 1950, 2085, 2210, 2390, 2560, 2800,
];
const crossGrid = [
  -1300, -1100, -930, -775, -610, -462, -320, -205, -100, 0, 92, 190, 325, 460, 620, 780, 955, 1100,
  1320, 1510,
];
const boulevards = [-205, 0, 190];
const mainStreets = [0, 380, 770, 1200, 1410, 1640];
// Façade shade, sunward face, roof, trim. Geometry and seeds are shared.
const daylight = [
  ["#7996a6", "#c5d7d9", "#dddcd2", "#fff8db"],
  ["#948c96", "#dbb9a6", "#efd1b9", "#fff5d5"],
  ["#58878a", "#93c6c1", "#cee2d5", "#f2fff3"],
  ["#9c8684", "#caa18a", "#e8c9ac", "#ffefd3"],
];
const night = [
  ["#213046", "#303f5e", "#596884", "#adc8e0"],
  ["#1c263f", "#403954", "#756782", "#febd91"],
  ["#172c3c", "#244254", "#497380", "#9cdddb"],
  ["#272337", "#473344", "#82636b", "#ffd3a0"],
];
function paint(
  canvas: HTMLCanvasElement,
  u: number,
  v: number,
  c: number,
  s: number,
  flat: number,
  lift: number,
  res: number,
  day: boolean,
) {
  const glass = day ? daylight : night;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const g = ctx;
  g.resetTransform();
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.setLineDash([]);

  const ox = canvas.width / 2 - (u * c + v * s) * res,
    oy = canvas.height / 2 - (v * c - u * s) * flat * res;
  let seed = 1104;
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  function ground(z = 0) {
    g.setTransform(c * res, -s * flat * res, s * res, c * flat * res, ox, oy - z * lift * res);
  }
  function rect(color: string, x: number, y: number, w: number, h: number) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }
  function glow(x: number, y: number, r: number, color: string) {
    const light = g.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color);
    light.addColorStop(1, color.slice(0, 7) + "00");
    g.fillStyle = light;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ground();
  // Generate nearby blocks deterministically as we move around Montréal.
  // There is no clipped polygon or raster edge around the catalogue.
  const span = 2550;
  function grid(lines: number[], position: number) {
    const a = lines[0],
      b = lines[lines.length - 1],
      step = 145;
    const out = lines.filter((x) => Math.abs(x - position) < span);
    for (
      let x = a - step * Math.max(1, Math.ceil((a - position - span) / step));
      x > position - span;
      x -= step
    )
      out.unshift(x);
    for (
      let x = b + step * Math.max(1, Math.ceil((position - span - b) / step));
      x < position + span;
      x += step
    )
      out.push(x);
    return out;
  }
  const streets = grid(mainGrid, u),
    avenues = grid(crossGrid, v);
  rect(day ? "#e7d7bd" : "#101627", u - span, v - span, 2 * span, 2 * span);
  glow(470, 160, 1250, day ? "#ffdb9a7a" : "#70375062");
  glow(1510, -190, 1170, day ? "#cff0e2a0" : "#17557570");
  type Plot = {
    x: number;
    y: number;
    w: number;
    d: number;
    z: number;
    tone: number;
    tree?: boolean;
  };
  const plots: Plot[] = [];
  for (let i = 1; i < streets.length; i++)
    for (let j = 1; j < avenues.length; j++) {
      const x = streets[i - 1],
        y = avenues[j - 1],
        w = streets[i] - x,
        d = avenues[j] - y;
      seed = (Math.imul(x + 8477, 91967) ^ Math.imul(y - 451, 129137)) >>> 0;
      const central = Math.hypot((x - 825) / 1450, y / 740) < 1;
      if (
        Math.abs((x - u) * c + (y - v) * s) > canvas.width / (2 * res) + 390 ||
        Math.abs(((y - v) * c - (x - u) * s) * flat) > canvas.height / (2 * res) + 470
      )
        continue;
      const park =
        (x >= 770 && x < 1200 && y < -205 && y > -776) ||
        (x === 1280 && y === 190) ||
        (x === 1640 && y === 92) ||
        Math.hypot((x - 100) / 870, (y + 1190) / 660) < 1 ||
        (!central && rnd() < 0.048);
      rect(
        day ? (park ? "#9eba8f" : "#f6ead2") : park ? "#163c43" : central ? "#343043" : "#1b2236",
        x + 7,
        y + 7,
        w - 14,
        d - 14,
      );
      rect(
        day ? (park ? "#b0c99d" : "#cec6bb") : park ? "#15403e" : "#121a2b",
        x + 11,
        y + 11,
        w - 22,
        d - 22,
      );
      const treeCount = park ? Math.round((w * d) / 270) : Math.floor(1 + rnd() * 4);
      for (let t = 0; t < treeCount; t++) {
        const tx = x + 11 + rnd() * (w - 22),
          ty = y + 10 + (park ? rnd() * (d - 20) : 0);
        plots.push({ x: tx, y: ty, w: 4 + rnd() * 5, d: 0, z: 6 + rnd() * 6, tone: 0, tree: true });
      }
      if (park) {
        g.strokeStyle = day ? "#faf0c4b3" : "#84aba451";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x + 7, y + 7);
        g.lineTo(x + w - 7, y + d - 7);
        g.moveTo(x + w - 7, y + 7);
        g.lineTo(x + 7, y + d - 7);
        g.stroke();
        continue;
      }
      const tower = rnd() < (central ? 0.34 : 0.09);
      const cols = tower ? 1 : central && w > 84 ? 2 : 1;
      const rows = tower ? 1 : d > 141 || central ? 2 : 1;
      for (let a = 0; a < cols; a++)
        for (let b = 0; b < rows; b++) {
          const sx = (w - 24) / cols,
            sy = (d - 24) / rows;
          const px = x + 13 + a * sx,
            py = y + 13 + b * sy;
          const z = tower
            ? 87 + Math.floor(rnd() * 101)
            : 13 + Math.floor(rnd() ** 2 * (central ? 49 : 58));
          const pw = sx * (0.71 + rnd() * 0.24),
            pd = sy * (0.7 + rnd() * 0.25);
          plots.push({ x: px, y: py, w: pw, d: pd, z, tone: Math.floor(rnd() * glass.length) });
          rect(day ? "#4c60794d" : "#0409159c", px - z * 0.22, py + z * 0.18, pw + 4, pd + 5);
        }
    }
  function road(at: number, cross: boolean, main: boolean) {
    g.save();
    if (cross) {
      g.translate(at, 0);
      g.rotate(Math.PI / 2);
    } else g.translate(0, at);
    const primary = !cross && main;
    const start = (cross ? v : u) - span;
    seed = (at * 4339) >>> 0;
    const color = day
      ? primary
        ? "#e59d66"
        : main
          ? "#fff5d5"
          : "#f7f3e8"
      : primary
        ? "#ffb260"
        : main
          ? "#e1af97"
          : "#9e8799";
    for (const [width, alpha] of (main
      ? [
          [50, "0f"],
          [32, "20"],
          [16, "3b"],
          [8, "68"],
          [3, "fa"],
        ]
      : [
          [8, "24"],
          [2, "66"],
        ]) as [number, string][])
      rect(color + alpha, start, -width / 2, span * 2, width);
    if (main) {
      for (let t = -1000; t < 2700; t += 10) rect("#ffefd6ae", t, -0.4, 4, 0.8);
      for (let t = -620; t < 2300; t += 21 + rnd() * 49) {
        const dir = rnd() > 0.5 ? 1 : -1;
        rect(
          day ? (dir > 0 ? "#b16043" : "#337781") : dir > 0 ? "#ffeece" : "#ff885e",
          t,
          dir * 3,
          5,
          1.6,
        );
      }
    }
    g.restore();
  }
  for (const x of streets) road(x, true, mainStreets.includes(x));
  for (const y of avenues) road(y, false, boulevards.includes(y));
  for (const x of mainStreets)
    for (const y of boulevards) {
      if (!day) glow(x, y, 66, "#ff914680");
      if (!day) glow(x, y, 20, "#ffc27ac9");
      for (const off of [-10, 8])
        for (let i = -5; i <= 5; i += 2.5) rect("#fff1cfaa", x + i, y + off, 1.2, 3);
    }
  if (day) {
    // Cast a single cool shadow from each footprint along the ground plane.
    ground();
    g.fillStyle = "#2949632e";
    for (const { x, y, w, d, z, tree } of plots) {
      if (tree) continue;
      const dx = z * 0.46,
        dy = z * 0.28;
      g.beginPath();
      g.moveTo(x, y + d);
      g.lineTo(x + w, y);
      g.lineTo(x + w + dx, y + dy);
      g.lineTo(x + w + dx, y + d + dy);
      g.lineTo(x + dx, y + d + dy);
      g.closePath();
      g.fill();
    }
  }
  // Paint each façade in local (distance, altitude) coordinates. Horizontal
  // strokes and window rows then follow the same projection as the street.
  function wall(
    x: number,
    y: number,
    z: number,
    len: number,
    height: number,
    left: boolean,
    tone: number,
  ) {
    const [shade, lit, , edge] = glass[tone];
    g.setTransform(
      (left ? s : c) * res,
      (left ? c : -s) * flat * res,
      0,
      -lift * res,
      ox + (x * c + y * s) * res,
      oy + ((y * c - x * s) * flat - z * lift) * res,
    );
    rect(left ? shade : lit, 0, 0, len, height);
    const shadow = g.createLinearGradient(0, 0, 0, height);
    shadow.addColorStop(0, day ? "#35435c82" : "#05081ac2");
    shadow.addColorStop(0.9, day ? "#ffe1b519" : "#03092200");
    g.fillStyle = shadow;
    g.fillRect(0, 0, len, height);
    const tall = height > 42;
    const span = tall ? 5.5 : 6;
    for (let i = 2; i < len - 2; i += span) {
      rect(day ? (left ? "#38577282" : "#516d8359") : "#0f142f6b", i, 2, span * 0.58, height - 4);
      for (let j = 3; j < height - 3; j += 5) {
        const chance = rnd();
        if (chance < (day ? 0.74 : left ? 0.24 : 0.38))
          rect(
            day
              ? chance < 0.36
                ? "#d8f1ec84"
                : "#435e774d"
              : chance < 0.13
                ? "#ffd38c"
                : chance < 0.18
                  ? "#fff5c5"
                  : "#92ccebaf",
            i,
            j,
            span * 0.64,
            tall ? 2.4 : 2.9,
          );
      }
    }
    if (tall)
      for (let j = 7; j < height - 3; j += 10)
        rect(day ? "#fafffb63" : "#caedff2e", 0, j, len, 0.8);
    if (tall) {
      rect(edge + "c9", 0, height - 2, len, 2);
      rect(edge + "73", 0.3, 0, 1.4, height);
      for (let floor = 24; floor < height - 18; floor += 35) rect(edge + "61", 0, floor, len, 1.4);
    } else rect(edge + "80", 0, height - 1, len, 1);
    if (z === 0 && rnd() < 0.43) rect(day ? "#ba5e3a" : "#ff9863b8", 1, 1, len * 0.65, 1.7);
  }
  function box(x: number, y: number, w: number, d: number, z: number, h: number, tone: number) {
    if (lift) {
      wall(x, y, z, d, h, true, tone);
      wall(x, y + d, z, w, h, false, tone);
    }
    ground(z + h);
    if (!lift) {
      rect(day ? glass[tone][2] : ["#293148", "#383049", "#21394a", "#403243"][tone], x, y, w, d);
      rect(day ? "#fff3d737" : "#14182c74", x + 3, y + 3, w - 6, d - 6);
      rect(glass[tone][3] + "5a", x, y, w, 1.7);
      if (rnd() < 0.65) rect(day ? "#ffffffa1" : "#ecad7791", x + 1, y + d - 1, w * 0.68, 1.7);
      return;
    }
    rect(glass[tone][2], x, y, w, d);
    rect(day ? "#baada22b" : "#10172c5e", x + 2, y + 2, w - 4, d - 4);
    rect(glass[tone][3] + "a6", x, y, w, 1.4);
    rect("#d3d2ef5c", x, y, 1.4, d);
  }
  plots.sort((a, b) => (a.y + a.d) * c - a.x * s - ((b.y + b.d) * c - b.x * s));
  for (const { x, y, w, d, z, tone, tree } of plots) {
    seed = (Math.floor(x * 27227) ^ Math.floor(y * 38153)) >>> 0;
    if (tree) {
      ground(z);
      g.fillStyle = day ? "#538874" : "#0c242b";
      g.beginPath();
      g.arc(x, y, w, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = day
        ? rnd() < 0.4
          ? "#92bd75"
          : "#69a581"
        : rnd() < 0.4
          ? "#316366"
          : "#23605a";
      g.beginPath();
      g.arc(x + 1, y - 1, w * 0.79, 0, Math.PI * 2);
      g.fill();
      rect(day ? "#eff8ac9b" : "#76c6a475", x, y - w * 0.66, w * 0.5, 1.8);
      continue;
    }
    if (z > 67) {
      box(x, y, w, d, 0, 14, tone);
      box(x + w * 0.16, y + d * 0.12, w * 0.63, d * 0.66, 14, z - 20, tone);
      box(x + w * 0.21, y + d * 0.18, w * 0.52, d * 0.54, z - 6, 6, tone);
      if (lift) {
        rect(day ? "#fff1cb" : "#ffcf91", x + w * 0.21, y + d * 0.18, w * 0.52, 1.9);
        if (!day) glow(x + w * 0.48, y + d * 0.16, 18, "#ffbe6c77");
      }
    } else box(x, y, w, d, 0, z, tone);
    if (!lift) continue;
    rect(day ? "#59677670" : "#111c3490", x + w * 0.39, y + d * 0.36, w * 0.26, d * 0.25);
    rect(day ? "#fff6dc" : "#9dabb784", x + w * 0.41, y + d * 0.34, w * 0.26, d * 0.23);
    if (z > 78 && tone === 2) {
      rect(day ? "#589981" : "#203c43", x + w * 0.25, y + d * 0.4, w * 0.16, d * 0.23);
      rect(day ? "#7fc2c6" : "#5ba7b6", x + w * 0.27, y + d * 0.43, w * 0.12, d * 0.1);
    }
    if (z > 108 && lift) {
      const px = x + w * 0.5,
        py = y + d * 0.45;
      g.setTransform(
        res,
        0,
        0,
        res,
        ox + (px * c + py * s) * res,
        oy + ((py * c - px * s) * flat - z * lift) * res,
      );
      rect("#8e93a4", 0, -10, 1, 10);
      if (!day) glow(0, -10, 8, "#ff657da1");
      rect("#ff998c", -1, -11, 2, 2);
    }
  }

  ground();
  if (!lift && !day) {
    // Small pools of lamplight give the overview depth before the skyline rises.
    for (const x of streets)
      for (const y of avenues) {
        if (!boulevards.includes(y) && !mainStreets.includes(x)) continue;
        glow(x, y, 48, "#ff925048");
        rect("#ffe4aaed", x - 2, y - 2, 4, 4);
      }
  }
}

// Align the broad illustrated shoreline and mountain to the metre grid. The
// downtown artwork fades into that continuous landscape at its outer edges.
const [px, py] = project(cityPoint(0, 0)),
  [ux, uy] = project(cityPoint(1, 0)),
  [vx, vy] = project(cityPoint(0, 1));
const det = (ux - px) * (vy - py) - (uy - py) * (vx - px);
function atlasMatrix({ c, s, flat, k, xyz }: DistrictCamera) {
  const a = ((c * (vy - py) - s * (uy - py)) * k) / det;
  const b = ((-s * (vy - py) - c * (uy - py)) * k * flat) / det;
  const d = ((s * (ux - px) - c * (vx - px)) * k) / det;
  const e = ((c * (ux - px) + s * (vx - px)) * k * flat) / det;
  const [x, y] = xyz(0, 0);
  return "matrix(" + [a, b, d, e, x - px * a - py * d, y - px * b - py * e].join(",") + ")";
}
function Layer({ camera, raised, day }: { camera: DistrictCamera; raised: boolean; day: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { c, s, flat, k, xyz, view, relief } = camera;
  const projection = raised ? Math.cos(closePitch) : 1;
  const lift = raised ? Math.sin(closePitch) * 1.31 : 0;
  const res = raised ? 1.04 : 0.53;
  const width = raised ? 3300 : 2220,
    height = raised ? 2630 : 2100;
  const [anchor, setAnchor] = useState(home);
  // Keep a generous overscan, independent of the zoom interpolation. Pan and
  // pinch normally composite cached layers without repainting the buildings.
  const center = view.zoom < 0.63 ? home : raised && relief === 0 ? anchor : view;
  if (Math.hypot(center.u - anchor.u, center.v - anchor.v) > 850) {
    setAnchor({
      ...center,
      u: Math.round(center.u / 250) * 250,
      v: Math.round(center.v / 250) * 250,
    });
  }
  const { u, v } = anchor;
  useLayoutEffect(() => {
    if (ref.current) paint(ref.current, u, v, c, s, projection, lift, res, day);
  }, [u, v, c, s, projection, lift, res, day]);
  const [x, y] = xyz(u, v);
  return (
    <canvas
      className={raised ? "district relief" : "district"}
      aria-hidden="true"
      width={width}
      height={height}
      ref={ref}
      style={{
        opacity: raised ? relief : Math.min(1, view.zoom * 2.5),
        transform:
          "translate(" +
          x +
          "px," +
          y +
          "px) scale(" +
          k / res +
          "," +
          ((k / res) * flat) / projection +
          ") translate(-50%,-50%)",
      }}
    />
  );
}
export const District = memo(function District({
  camera,
  day,
}: {
  camera: DistrictCamera;
  day: boolean;
}) {
  // Prepare the close-up on idle so the first zoom doesn't have to draw the
  // skyline mid-flight. Browsers without idle callbacks render on demand.
  const [ready, prepaint] = useState(false);
  useEffect(() => {
    if (typeof requestIdleCallback !== "function") return;
    const id = requestIdleCallback(() => prepaint(true));
    return () => cancelIdleCallback(id);
  }, []);
  return (
    <>
      {camera.relief < 1 && (
        <div
          className="city-ground"
          style={{ transform: atlasMatrix(camera), opacity: 0.72 * (1 - camera.relief) }}
        >
          <Atlas tilt={false} day={day} />
        </div>
      )}
      <Layer camera={camera} day={day} raised={false} />
      {(ready || camera.relief > 0) && <Layer camera={camera} day={day} raised />}
    </>
  );
});
