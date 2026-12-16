import { useEffect, useLayoutEffect, useState, useRef } from "react";
import { ScanSearch, X } from "lucide-react";
import { MapPreview } from "./MapPreview";
import { Kitchen } from "./Kitchen";
import { pack, marketOf, type Group, type Preview } from "./clusters";
import { brand } from "../src/montreal/brands";
import { money, photos, origins, type Venue, type Dish, type Point } from "../src/montreal/catalog";
import { cityPoint, stations } from "../src/montreal/centre";
import type { Match } from "../src/montreal/planner";

type Pin = { x: number; y: number; caption: boolean; outside: boolean };
type Box = [number, number, number, number];

// Schematic street guides. Métro stops use geographic coordinates.
const axes: [string, number, boolean][] = [
  ["Rue Sainte-Catherine O.", 190, false],
  ["Rue Sherbrooke O.", -205, false],
  ["Boul. De Maisonneuve O.", 0, false],
  ["Rue Peel", 770, true],
  ["Rue Crescent", 380, true],
  ["Rue Guy", 0, true],
  ["Boul. Robert-Bourassa", 1200, true],
  ["Av. Union", 1280, true],
  ["Rue Bishop", 281, true],
  ["Rue Drummond", 561, true],
  ["Rue Mackay", 196, true],
  ["Rue Stanley", 681, true],
];
export function Wayfinding({
  w,
  h,
  pixel,
  zoom,
  speaker,
  onFocus,
  groups,
  plates,
  chosen,
  quiet,
  geographic,
  covered,
  metro,
  people,
  results,
  select,
  fr,
}: {
  w: number;
  h: number;
  pixel: (point: Point) => Point;
  zoom: number;
  speaker: number;
  onFocus: (p: Point) => void;
  geographic: boolean;
  covered?: boolean;
  metro?: { station?: string; change: (name: string) => void };
  quiet: boolean;
  groups: Group[];
  plates: Preview[][];
  chosen?: Match;
  people: (Pin | null)[];
  results: Match[];
  select: (m: Match, dish?: string) => void;
  fr: boolean;
}) {
  const taken: Box[] = [
    [0, 0, w, 48],
    [0, h - 60, w, h],
    [
      w - 46,
      matchMedia("(max-width:900px)").matches ? 0 : h / 2 - 119,
      w,
      matchMedia("(max-width:900px)").matches ? 198 : h / 2 + 119,
    ],
  ];
  for (const p of people) if (p && !p.outside) taken.push([p.x - 61, p.y - 28, p.x + 61, p.y + 57]);
  const metroStops = metro
    ? stations.filter((s) => !metro.station || s.name === metro.station)
    : [];
  for (const stop of metroStops) {
    const [x, y] = pixel(stop.point);
    taken.push([x - 18, y - 18, x + 18, y + 18]);
    const half = stop.name.length * 3.6 + 9;
    taken.push([x - half, y - 44, x + half, y - 16]);
  }
  if (metro) taken.push([w / 2 - 145, h - 89, w / 2 + 145, h]);
  const spots = pack(groups, taken, w, h, plates, chosen, zoom, quiet);
  function reserve(x: number, y: number, dx: number, dy: number) {
    if (
      x - dx < 4 ||
      x + dx > w - 4 ||
      y - dy < 0 ||
      y + dy > h ||
      taken.some(([l, t, r, b]) => x + dx > l && x - dx < r && y + dy > t && y - dy < b)
    )
      return false;
    taken.push([x - dx, y - dy, x + dx, y + dy]);
    return true;
  }
  const rail = stations.map((station) => pixel(station.point).join(",")).join(" ");
  const links: { name: string; point: Point; x: number; y: number }[] = [];
  const stops =
    !metro &&
    zoom > 0.64 &&
    stations.map(({ name, point }) => {
      const [x, y] = pixel(point);
      if (x < 10 || x > w - 10) return null;
      const width = name.length * 6.2;
      const side = [-1, 1].find((d) => reserve(x + d * (width / 2 + 2), y, width / 2 + 13, 13));
      if (!side && !reserve(x, y, 11, 11)) return null;
      links.push({ name, point, x, y });
      return (
        <g key={name} transform={"translate(" + x + " " + y + ")"} className="metro-dot">
          <circle r="8.5" />
          <text y="3.5" textAnchor="middle">
            M
          </text>
          {side && (
            <text className="stop-name" x={side * 14} y="4" textAnchor={side > 0 ? "start" : "end"}>
              {name}
            </text>
          )}
        </g>
      );
    });
  const streets = (rows: typeof axes) =>
    zoom > 0.57 &&
    rows.map(([name, value, cross]) => {
      const at = (v: number) => pixel(cross ? cityPoint(value, v) : cityPoint(v, value));
      const [x, y] = at(cross ? -950 : -920),
        [endX, endY] = at(cross ? 1150 : 2870);
      const angle = Math.atan2(endY - y, endX - x);
      const length = Math.hypot(endX - x, endY - y);
      if (
        length < (cross ? 510 : 275) ||
        (cross && length < 850 && [281, 196, 561, 681].includes(value))
      )
        return null;
      const title = w < 520 ? name.replace(/^(Rue|Boul\.) /, "").replace(" O.", "") : name;
      const width = title.length * (w < 520 ? 2.85 : 3.13);
      const pos = (
        cross
          ? [-265, 275, -160, 150, -460, 490, -630, 680, 0]
          : [790, 1550, 100, 2010, -240, 1140, 450, 2360, -550, 240, 660, 1740]
      )
        .map(at)
        .find(([x, y]) =>
          reserve(
            x,
            y,
            Math.abs(Math.cos(angle)) * width + 5,
            Math.abs(Math.sin(angle)) * width + 7,
          ),
        );
      return (
        <g key={name} className={cross ? "cross-street" : "avenue"}>
          {!cross && <line className="traffic" x1={x} y1={y} x2={endX} y2={endY} />}
          {pos && (
            <text
              transform={
                "translate(" + pos[0] + " " + pos[1] + ") rotate(" + (angle * 180) / Math.PI + ")"
              }
              textAnchor="middle"
              y="4"
            >
              {title}
            </text>
          )}
        </g>
      );
    });

  const roads = !geographic && streets(axes);
  const areas =
    !geographic &&
    zoom < 0.72 &&
    [
      "Mile End",
      "Vieux-Montréal",
      "Le Plateau",
      "Westmount",
      "Griffintown",
      "Rosemont",
      "Petite Italie",
      "Parc du Mont-Royal",
      "Verdun",
      "NDG",
    ].map((area) => {
      const [x, y] = pixel(origins[area]);
      const half = area.length * 4.4 + 5;
      const offset = [0, 32, -32, 48, -48].find((d) => reserve(x, y + d, half, 10));
      return (
        offset !== undefined && (
          <text key={area} className="area-name" textAnchor="middle" x={x} y={y + offset + 4}>
            {area}
          </text>
        )
      );
    });
  const [open, set] = useState<{ id: string; mode: "hover" | "pinned" | "list" }>();
  const active = spots.find((g) => g.lead.venue.id === open?.id);
  const menu = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLButtonElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const returning = useRef(false);
  const stopTimer = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  function close(restore = false) {
    stopTimer();
    set(undefined);
    if (restore && origin.current) {
      returning.current = true;
      origin.current.focus({ preventScroll: true });
      returning.current = false;
    }
  }
  function show(id: string, el: HTMLButtonElement, pin: boolean) {
    if (returning.current) return;
    if (!pin && open && open.mode !== "hover" && menu.current?.contains(document.activeElement))
      return;
    stopTimer();
    if (pin && open?.id === id && open.mode !== "hover") {
      close();
      return;
    }
    function reveal() {
      origin.current = el;
      set({ id, mode: pin ? "pinned" : "hover" });
    }
    if (pin || el === document.activeElement) reveal();
    else if (!open || open.id !== id) timer.current = setTimeout(reveal, 115);
  }
  function leave() {
    stopTimer();
    if (open?.mode === "hover")
      timer.current = setTimeout(() => {
        if (!menu.current?.contains(document.activeElement) && !menu.current?.matches(":hover"))
          close();
      }, 230);
  }
  useEffect(() => {
    if (!open) return;
    if (!active) {
      close();
      return;
    }
    if (open.mode !== "hover")
      menu.current
        ?.querySelector<HTMLButtonElement>(".preview-body,button[title]")
        ?.focus({ preventScroll: true });
    const dismiss = (event: Event) => {
      const target = event.target as Node;
      if (!menu.current?.contains(target) && !origin.current?.contains(target)) close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close(true);
      }
    };
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    document.addEventListener("keydown", key, true);
    document.addEventListener("wheel", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("wheel", dismiss, true);
    };
  }, [open, !!active]);
  // Retire the old camera's timer before a pointer can enter a newly painted pin.
  useLayoutEffect(() => {
    if (open) close();
    return stopTimer;
  }, [results, zoom, speaker, w, h, quiet, geographic]);
  function pick(m: Match, dish?: string) {
    close();
    select(m, dish);
  }
  const list = open?.mode === "list";
  const panelWidth = Math.min(w - 12, list ? 326 : 282);
  const panelHeight = Math.min(h - 12, list ? 380 : active && active.items.length > 1 ? 314 : 272);
  function position(g: (typeof spots)[number]) {
    const toSide = Math.max(w - g.left, g.left) > panelWidth + 28;
    const x = toSide
      ? g.left > w / 2
        ? g.left - panelWidth - 20
        : g.left + 20
      : g.left - panelWidth / 2;
    const y = toSide
      ? g.top - panelHeight / 2
      : g.top > h / 2
        ? g.top - panelHeight - 20
        : g.top + 20;
    const left = Math.max(6, Math.min(w - panelWidth - 6, x));
    const top = Math.max(6, Math.min(h - panelHeight - 6, y));
    return {
      left,
      top,
      width: panelWidth,
      maxHeight: h - 12,
      transformOrigin: g.left - left + "px " + (g.top - top) + "px",
    };
  }
  const dish = (m: Match) => m.order[speaker] || m.dish;
  const isApprox = (m: Match) => m.venue.collected?.position === "approximate";
  return (
    <>
      <div className="wayfinding" inert={covered}>
        <svg width="100%" height="100%" aria-hidden="true">
          {!geographic && zoom > 0.54 && (
            <g className="green-line">
              <polyline points={rail} />
              <polyline points={rail} className="train" />
            </g>
          )}
          {areas}
          {roads}
          {spots.map((g) => (
            <g key={g.lead.venue.id} className="spot-thread">
              {Math.hypot(g.left - g.x, g.top - g.y) > g.size * 0.6 && (
                <path d={"M" + g.x + " " + g.y + "L" + g.left + " " + g.top} />
              )}
              {g.plate && <path d={`M${g.left} ${g.top} L${g.plate.x} ${g.plate.y}`} />}
            </g>
          ))}
          {stops}
        </svg>
        {metroStops.map(({ name, point }) => {
          const [x, y] = pixel(point);
          if (x < 0 || x > w || y < 0 || y > h) return null;
          return (
            <button
              type="button"
              key={name}
              className="focus-station"
              style={{ left: x, top: y }}
              title={name}
              aria-label={
                metro?.station
                  ? fr
                    ? "Toutes les stations"
                    : "All métro stations"
                  : (fr ? "Près de " : "Near ") + name
              }
              onClick={() => metro?.change(metro.station ? "" : name)}
            >
              M<span>{name}</span>
            </button>
          );
        })}
        {links.map(({ name, x, y, point }) => (
          <button
            key={name}
            type="button"
            className="station-link"
            title={(fr ? "Explorer près de " : "Zoom to ") + name}
            style={{ left: x, top: y }}
            onClick={() => onFocus(point)}
          />
        ))}
        {spots.map((g, i) => (
          <Kitchen
            key={g.lead.venue.id}
            spot={g}
            selected={g.lead === chosen}
            previews={plates[i]}
            active={active === g}
            select={pick}
            show={(el, pin) => show(g.lead.venue.id, el, pin)}
            leave={leave}
            fr={fr}
            index={i}
            w={w}
            h={h}
          />
        ))}
      </div>
      {active && (
        <div
          ref={menu}
          role="dialog"
          className={"cluster-menu" + (list ? "" : " preview-shell")}
          onPointerEnter={stopTimer}
          onPointerLeave={leave}
          aria-label={
            marketOf(active) ??
            (list ? (fr ? "Adresses à proximité" : "Nearby places") : active.lead.venue.name)
          }
          style={position(active)}
        >
          {!list ? (
            <MapPreview
              key={active.lead.venue.id}
              spot={active}
              plates={plates[spots.indexOf(active)]}
              fr={fr}
              speaker={speaker}
              close={() => close(true)}
              all={() => set({ id: active.lead.venue.id, mode: "list" })}
              choose={(p) => pick(p.m, p.dish.name)}
            />
          ) : (
            <>
              <div className="cluster-heading">
                <div>
                  <strong>{marketOf(active) ?? (fr ? "À proximité" : "Nearby places")}</strong>
                  <small>
                    {active.items.length} {fr ? "adresses" : "places"}
                    {marketOf(active) ? " · " + active.lead.venue.address.split(",")[0] : ""}
                  </small>
                </div>
                <button
                  type="button"
                  title={fr ? "Rapprocher" : "Zoom here"}
                  onClick={() => {
                    close();
                    onFocus(active.lead.venue.point);
                  }}
                >
                  <ScanSearch size={17} />
                </button>
                <button
                  type="button"
                  title={fr ? "Fermer" : "Close places"}
                  onClick={() => {
                    close(true);
                  }}
                >
                  <X size={17} />
                </button>
              </div>
              <div className="cluster-list">
                {active.items.map((m) => (
                  <button type="button" key={m.venue.id} onClick={() => pick(m)}>
                    <span className="spot-image">
                      <SmallPhoto dish={dish(m)} venue={m.venue} />
                    </span>
                    <span>
                      <strong>{m.venue.name}</strong>
                      <small>{dish(m).name}</small>
                      {(isApprox(m) || m.venue.collected?.channel === "delivery") && (
                        <em>
                          {[
                            isApprox(m) ? (fr ? "Point approx." : "Approx. pin") : "",
                            m.venue.collected?.channel === "delivery" ? "Uber Eats" : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </em>
                      )}
                    </span>
                    {dish(m).cents != null && <b>{money(dish(m).cents!, fr)}</b>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
function SmallPhoto({ dish, venue }: { dish: Dish; venue: Venue }) {
  const mark = brand(venue);
  const [failed, fail] = useState("");
  return dish.photo && failed !== dish.photo ? (
    <img
      src={photos[dish.photo].url}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => fail(dish.photo!)}
    />
  ) : (
    <span
      className="small-mark"
      style={{
        backgroundColor: mark.color,
        color: mark.color.startsWith("#f") ? "#472932" : "#fff3da",
      }}
    >
      {mark.text.slice(0, 2)}
    </span>
  );
}
