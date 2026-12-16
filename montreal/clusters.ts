import type { Point, Dish } from "../src/montreal/catalog";
import type { Match } from "../src/montreal/planner";

// Editorial recognisability affects the label in a crowded space only. The
// dishes and order inside a group still come from the current planner results.
const highlights = [
  "reubens",
  "il",
  "mandys-crescent",
  "brasseurs",
  "cafe-parvis",
  "burger-bar",
  "boustan",
  "lov",
  "aux",
  "poule",
  "magpie",
  "aunja",
  "lola-rosa",
  "union",
  "japote",
  "mon-nan",
];
export function prominence(m: Match) {
  if (m.venue.collected?.group) return 100;
  const idx = highlights.indexOf(m.venue.id);
  return idx < 0 ? (m.dish.photo ? 8 : 0) : 70 - idx;
}
export type Group = { x: number; y: number; items: Match[]; lead: Match };
export type Reserved = [number, number, number, number];
export type Disc = { x: number; y: number; r: number };
export type Caption = { x: number; y: number; width: number; height: number };
export type Preview = { m: Match; dish: Dish };
export type Spot = Group & {
  left: number;
  top: number;
  size: number;
  plate?: Disc;
  wings: Disc[];
  caption?: Caption;
};
export const marketOf = (g: Group) => {
  const name = g.lead.venue.collected?.group;
  return name && g.items.every((m) => m.venue.collected?.group === name) ? name : undefined;
};
// At city scale a large count describes the neighbourhood, not the lead restaurant.
export const regional = (g: Group) => !marketOf(g) && g.items.length >= 7;
export function spotName(g: Group) {
  if (regional(g)) {
    const area = g.lead.venue.area;
    return g.items.every((m) => m.venue.area === area)
      ? area.replace("Centre-Ville", "Centre-ville")
      : "Montréal";
  }
  return (marketOf(g) ?? g.lead.venue.name).replace(/ Montréal$/, "").replace(/ \(.+\)$/, "");
}
export function groupMatches(
  results: Match[],
  featured: Set<string>,
  pixel: (p: Point) => Point,
  w: number,
  h: number,
  zoom: number,
  priority: Match[] = [],
  speaker = 0,
) {
  const groups: Group[] = [];
  const radius = zoom < 0.6 ? 34 : w < 520 ? 30 : 26;
  const score = (m: Match) => {
    const i = priority.indexOf(m);
    if (i === 0) return 2000;
    return (
      (i >= 0 ? 500 - i * 50 : 0) + ((m.order[speaker] || m.dish).photo ? 160 : 0) + prominence(m)
    );
  };
  const entries = results.filter((m) => !featured.has(m.venue.id));
  for (const m of entries.sort((a, b) => score(b) - score(a))) {
    const [x, y] = pixel(m.venue.point);
    if (x < 0 || x > w || y < 0 || y > h) continue;
    const hall = m.venue.collected?.group;
    const near = groups.find((g) => {
      const other = g.lead.venue.collected?.group;
      if (zoom < 0.55 && m.venue.area !== g.lead.venue.area) return false;
      // Do not infer a shared business or market just from a rounded address.
      if ((hall || other) && hall !== other && zoom >= 0.55) return false;
      return Math.hypot(g.x - x, g.y - y) < radius;
    });
    if (near) near.items.push(m);
    else groups.push({ x, y, items: [m], lead: m });
  }
  const order = new Map(results.map((m, i) => [m, i]));
  for (const g of groups) g.items.sort((a, b) => order.get(a)! - order.get(b)!);
  return groups;
}

// Every candidate is measured from its own restaurant. A nearby restaurant
// can reduce the number or size of dishes, never push the pin across a block.
const directions = Array.from({ length: 24 }, (_, i) => {
  const a = (i * Math.PI) / 12;
  return { x: Math.cos(a), y: Math.sin(a) };
});
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
const box = (d: Disc, pad = 0): Reserved => [
  d.x - d.r - pad,
  d.y - d.r - pad,
  d.x + d.r + pad,
  d.y + d.r + pad,
];
const overlaps = (a: Reserved, b: Reserved) =>
  a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const touches = ({ x, y, r }: Disc, [l, t, right, bottom]: Reserved) =>
  (x - clamp(x, l, right)) ** 2 + (y - clamp(y, t, bottom)) ** 2 < (r + 3) ** 2;
const collide = (a: Disc, b: Disc, gap: number) =>
  (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.r + b.r + gap) ** 2;

export function pack(
  groups: Group[],
  taken: Reserved[],
  w: number,
  h: number,
  previews: Preview[][] = groups.map((g) => [{ m: g.lead, dish: g.lead.dish }]),
  selected?: Match,
  zoom = 1,
  quiet = false,
) {
  const compact = w < 540 || h < 425;
  const scale = Math.max(0.64, Math.min(w / 800, h / 610, 1.12)) * (zoom < 0.7 ? 0.84 : 1);
  const bounds = taken.slice();
  const markers: Disc[] = [];
  const photos: Disc[] = [];
  const spots: Spot[] = groups.map((g) => {
    const focus = g.lead === selected;
    const size = focus ? (compact ? 29 : 36) : compact ? 28 : 26;
    const r = size / 2;
    const left = clamp(g.x, r + 1, w - r - 1),
      top = clamp(g.y, r + 1, h - r - 1);
    markers.push({ x: left, y: top, r: focus ? r : 10 });
    return { ...g, left, top, size, wings: [] };
  });
  // Market counters and adjacent restaurants are separate targets even when
  // far zoom places their anchors only a few pixels apart.
  for (const [i, g] of spots.entries()) {
    const d = markers[i];
    const blocked = (p: Disc) =>
      markers.some((m, k) => k < i && collide(p, m, 1)) || taken.some((b) => touches(p, b));
    if (blocked(d)) {
      search: for (const distance of [8, 16, 24, 32, 40, 48]) {
        for (const dir of directions) {
          const p = { x: g.x + dir.x * distance, y: g.y + dir.y * distance, r: d.r };
          if (
            p.x < p.r + 2 ||
            p.x > w - p.r - 2 ||
            p.y < p.r + 2 ||
            p.y > h - p.r - 2 ||
            blocked(p)
          )
            continue;
          g.left = d.x = p.x;
          g.top = d.y = p.y;
          break search;
        }
      }
    }
  }
  const clear = (d: Disc, self: number) =>
    d.x > d.r + 4 &&
    d.x < w - d.r - 4 &&
    d.y > d.r + 5 &&
    d.y < h - d.r - 4 &&
    !bounds.some((b) => touches(d, b)) &&
    !markers.some((p, j) => j !== self && collide(p, d, 3)) &&
    !photos.some((p) => p !== spots[self].plate && collide(p, d, 6));
  // Give all branches a main photo first. Each side dish touches only its
  // own lead rim, and the complete arrangement stays local to the pin.
  function place(i: number, main: boolean) {
    const g = spots[i],
      pin = markers[i],
      lead = g.plate;
    const chosen = g.lead === selected;
    const perspective = chosen ? 1 : 1 - 0.33 * clamp((zoom - 1.35) / 1.2, 0, 1);
    const max = main
      ? Math.round(scale * perspective * (chosen ? 58 : i < 3 ? 49 : 43))
      : Math.round(lead!.r * 0.68);
    const min = main ? (chosen ? 23 : compact ? 16 : 22) : compact ? 14 : 18;
    const headingX = (pin.x - w / 2) / w,
      headingY = (pin.y - h * 0.5) / h;
    for (let r = Math.max(max, min); ; r = Math.max(min, r - 5)) {
      let best = -Infinity,
        position: Disc | undefined;
      for (const dir of directions) {
        const origin = lead ?? pin;
        const dist = lead ? lead.r + r * 0.61 : r + pin.r * (chosen ? 0.5 : 1.12);
        const d = { x: origin.x + dir.x * dist, y: origin.y + dir.y * dist, r };
        if (!clear(d, i)) continue;
        let score = (dir.x * headingX + dir.y * headingY) * 12;
        if (lead) {
          const offset = Math.hypot(d.x - pin.x, d.y - pin.y);
          if (offset > lead.r * 2.12 + pin.r * 0.6 || offset < r + pin.r * 0.65) continue;
          score -= Math.abs(offset - (lead.r * 1.75 + pin.r * 0.5)) * 0.35;
        }
        for (const other of markers) {
          if (other !== pin)
            score -=
              Math.max(0, r + other.r + 65 - Math.hypot(other.x - d.x, other.y - d.y)) * 0.23;
        }
        if (score > best) {
          best = score;
          position = d;
        }
      }
      if (position) {
        if (main) g.plate = position;
        else g.wings.push(position);
        photos.push(position);
        return;
      }
      if (r === min) break;
    }
  }
  function caption(i: number) {
    const g = spots[i],
      p = g.plate ?? markers[i],
      first = g.lead === selected;
    const text = marketOf(g) ?? g.lead.venue.name;
    if (!first && (!g.plate || g.plate.r < 25)) return;
    const price = g.plate && !marketOf(g) && g.lead.venue.collected?.channel !== "delivery";
    const width = first
      ? Math.min(w - 12, compact ? 149 : 202)
      : Math.min(compact ? 132 : 175, Math.max(73, text.length * 6.35 + (price ? 64 : 27)));
    const height = first ? (compact ? 43 : 49) : 26;
    const offsets = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    const discs = [...markers, ...photos];
    let best = Infinity;
    for (const d of [p, markers[i]])
      for (const [a, b] of offsets)
        for (const shift of [0, -0.23, 0.23, -0.42, 0.42]) {
          const x = clamp(
            d.x + a * (d.r + width / 2 + 7) + b * shift * width,
            5 + width / 2,
            w - width / 2 - 5,
          );
          const y = d.y + b * (d.r + height / 2 + 7) + a * shift * height * 2;
          const rect: Reserved = [
            x - width / 2 - 2,
            y - height / 2 - 2,
            x + width / 2 + 2,
            y + height / 2 + 2,
          ];
          if (
            rect[1] < 0 ||
            rect[3] > h ||
            bounds.some((t) => overlaps(t, rect)) ||
            discs.some((c) => touches(c, rect))
          )
            continue;
          const cost = Math.hypot(x - p.x, y - p.y) + Math.abs(shift) * 25;
          if (cost < best) {
            best = cost;
            g.caption = { x, y, width, height };
          }
        }
    // A selected dish may be surrounded by other pins. First try smaller
    // clearances further around the photo, keeping the other pins tappable.
    if (first && !g.caption) {
      for (let angle = 0; angle < 24; angle++) {
        const dir = directions[angle];
        const x = clamp(p.x + dir.x * (p.r + width * 0.68), width / 2 + 5, w - width / 2 - 5);
        const y = clamp(p.y + dir.y * (p.r + height * 0.95), height / 2 + 4, h - height / 2 - 4);
        const rect: Reserved = [x - width / 2, y - height / 2, x + width / 2, y + height / 2];
        if (bounds.some((t) => overlaps(t, rect)) || discs.some((c) => touches(c, rect))) continue;
        g.caption = { x, y, width, height };
        break;
      }
    }
    if (g.caption) {
      const { x, y } = g.caption;
      const rect: Reserved = [
        x - width / 2 - 3,
        y - height / 2 - 3,
        x + width / 2 + 3,
        y + height / 2 + 3,
      ];
      bounds.push(rect);
      taken.push(rect);
    }
  }
  if (!quiet) {
    for (const [i, list] of previews.entries()) {
      if (list[0]?.dish.photo) place(i, true);
      if (spots[i].lead === selected) caption(i);
    }
    for (let n = 1; n <= 2; n++)
      for (const [i, list] of previews.entries()) {
        if (spots[i].plate && list[n]?.dish.photo && (spots[i].lead === selected || zoom < 2.1))
          place(i, false);
      }
    for (const [i, g] of spots.entries()) if (g.lead !== selected && zoom < 2.1) caption(i);
  }
  taken.push(...[...markers, ...photos].map((d) => box(d, 3)));
  return spots;
}
