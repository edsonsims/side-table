import { ArrowUpRight, ChevronLeft, ChevronRight, Leaf, TrainFront, X } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import { money, type Point } from "../src/montreal/catalog";
import { metroArea, nearbyMetro, stations, type MetroFilter } from "../src/montreal/centre";
import { branchLabel, type Match } from "../src/montreal/planner";
import { Photo } from "./Photo";

type Projection = { pixel: (p: Point) => Point; w: number; h: number };
type Choices = { results: Match[]; chosen?: Match; fr: boolean };

export function MetroConnections({
  results,
  chosen,
  pixel,
  filter,
}: Pick<Choices, "results" | "chosen"> & { pixel: Projection["pixel"]; filter: MetroFilter }) {
  return (
    <svg className="metro-rays" width="100%" height="100%" aria-hidden="true">
      {results.map((m) => {
        const stop = nearbyMetro(m.venue, filter);
        if (!stop) return null;
        const [x, y] = pixel(stop.point),
          [a, b] = pixel(m.venue.point);
        return (
          <g
            key={m.venue.id}
            data-place={m.venue.id}
            data-stop={stop.name}
            data-active={m === chosen || undefined}
          >
            <line x1={x} y1={y} x2={a} y2={b} pathLength="1" />
            <circle cx={a} cy={b} r={m === chosen ? 5 : 3} />
          </g>
        );
      })}
    </svg>
  );
}

export function MetroBar({
  filter,
  fr,
  chosen,
  change,
}: {
  filter: MetroFilter;
  fr: boolean;
  chosen?: Match;
  change: (area: string) => void;
}) {
  const stop = chosen && nearbyMetro(chosen.venue, filter);
  const options = [...new Set([200, 400, 650, filter.radius])].sort((a, b) => a - b);
  return (
    <div className="station-bar">
      <div className="station-picker">
        <TrainFront size={16} />
        <select
          aria-label={fr ? "Station de métro" : "Métro station"}
          value={filter.station ?? ""}
          onChange={(e) => change(metroArea({ ...filter, station: e.target.value || undefined }))}
        >
          <option value="">{fr ? "4 stations" : "All 4 stations"}</option>
          {stations.map((s) => (
            <option key={s.name}>{s.name}</option>
          ))}
        </select>
        <i />
        <select
          aria-label={fr ? "Rayon" : "Search radius"}
          value={filter.radius}
          onChange={(e) => change(metroArea({ ...filter, radius: Number(e.target.value) }))}
        >
          {options.map((n) => (
            <option key={n} value={n}>
              {n} m
            </option>
          ))}
        </select>
      </div>
      <span aria-live="polite">
        {stop && stop.name + " · ~" + stop.metres + " m "}
        {fr ? "à vol d’oiseau" : "straight line"}
      </span>
    </div>
  );
}

// Preserve the planner’s first pick. Place two distinct photographed
// alternatives on its flanks. All remaining matches stay in the rotation.
export function plateOrder(results: Match[], speaker: number) {
  if (results.length < 3) return results;
  const [lead, ...rest] = results;
  const photo = (m: Match) => (m.order[speaker] ?? m.dish).photo;
  const seen = new Set([photo(lead)]);
  const sides = rest
    .filter((m) => {
      const id = photo(m);
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, 2);
  if (!sides.length) return results;
  return [lead, sides[0], ...rest.filter((m) => !sides.includes(m)), ...sides.slice(1)];
}

export function plateSequence(order: Match[], chosen: Match) {
  const index = Math.max(0, order.indexOf(chosen));
  return [
    chosen,
    ...(order.length > 1 ? [order[(index + 1) % order.length]] : []),
    ...(order.length > 2 ? [order[(index + order.length - 1) % order.length]] : []),
  ];
}
export function PlateShowcase({
  results,
  chosen,
  fr,
  pixel,
  w,
  h,
  speaker,
  preview,
  open,
  close,
  metro,
}: Choices &
  Projection & {
    chosen: Match;
    speaker: number;
    preview: (m: Match) => void;
    open: (m: Match, dish: string) => void;
    close: () => void;
    metro?: MetroFilter;
  }) {
  const order = plateOrder(results, speaker);
  const index = order.indexOf(chosen);
  const matches = plateSequence(order, chosen);
  const first = useRef(chosen.venue.id);
  useEffect(() => {
    if (first.current !== chosen.venue.id) first.current = "";
  }, [chosen.venue.id]);
  const root = useRef<HTMLDivElement>(null);
  const step = (delta: number) => preview(order[(index + delta + order.length) % order.length]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (document.querySelector("dialog[open]") || e.defaultPrevented) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
      if (!root.current?.contains(e.target as Node)) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        step(e.key === "ArrowLeft" ? -1 : 1);
      }
    }
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  });
  const compact = w < 540 || h < 370;
  const size = Math.max(66, Math.min(w * 0.36, (h - 88) * 0.58, 244));
  const offset = Math.min(w * 0.303, Math.max(size * 1.17, w * 0.245));
  const cx = w / 2,
    cy = Math.max(47 + size / 2, h / 2 - (compact ? 19 : 30));
  const pair = matches.length === 2;
  const position = (i: number) => [
    cx + (i === 0 ? (pair ? -offset * 0.36 : 0) : i === 1 ? offset : -offset),
    cy + (i ? size * 0.035 : 0),
  ];
  return (
    <div
      ref={root}
      data-browsing={first.current !== chosen.venue.id || undefined}
      className={"plate-showcase" + (compact ? " petite" : "")}
      role="region"
      aria-label={fr ? "Dégustation sur la carte" : "Dish tasting on the map"}
      style={{ "--dish-size": size + "px" } as CSSProperties}
    >
      <button
        className="veil"
        onClick={close}
        aria-label={fr ? "Revenir à la carte" : "Back to pins"}
        tabIndex={-1}
      />
      <div className="plate-orbit" style={{ left: cx, top: cy }} />
      <svg className="plate-trails" width="100%" height="100%" aria-hidden="true">
        {matches.map((m, i) => {
          const [x, y] = pixel(m.venue.point),
            [tx, ty] = position(i);
          return (
            <g key={m.venue.id}>
              <circle cx={x} cy={y} r="4" />
              <path
                pathLength="1"
                d={`M${x},${y} Q${(x + tx) / 2},${(y + ty) / 2 - size * 0.5} ${tx},${ty}`}
              />
            </g>
          );
        })}
      </svg>
      <button
        className="end-tasting"
        onClick={close}
        aria-label={fr ? "Fermer la dégustation" : "Close tasting"}
      >
        <X size={16} />
      </button>
      {matches.map((m, i) => {
        const { venue } = m,
          dish = m.order[speaker] ?? m.dish;
        const [x, y] = pixel(venue.point),
          [tx, ty] = position(i);
        const cost =
          dish.cents === null
            ? ""
            : (venue.collected?.channel === "delivery" ? "Uber Eats " : "") + money(dish.cents, fr);
        const stop = metro && nearbyMetro(venue, metro);
        const branch = branchLabel(venue, results);
        const label = [dish.name, branch, cost].filter(Boolean).join(" · ");
        return (
          <button
            key={venue.id}
            className={"flying-plate " + (i ? "satellite" : "principal")}
            style={
              {
                left: tx,
                top: ty,
                "--dx": x - tx + "px",
                "--dy": y - ty + "px",
                "--lag": i * 85 + "ms",
              } as CSSProperties
            }
            aria-label={
              (i ? (fr ? "Voir " : "Preview ") : fr ? "Ouvrir le menu de " : "Open menu for ") +
              label
            }
            title={label}
            onClick={() => (i ? preview(m) : open(m, dish.name))}
          >
            <span className="plate-rim">
              <Photo dish={dish} venue={venue} fr={fr} exact />
            </span>
            {i ? (
              <span className="satellite-label">
                <b>{branch.replace(/ \(.+\)$/, "")}</b>
                <small>{cost || dish.name}</small>
              </span>
            ) : (
              <span className="tasting-caption" aria-live="polite">
                <span>
                  {dish.diet !== "any" && <Leaf size={13} />} {branch}{" "}
                  {cost && <strong>{cost}</strong>}
                </span>
                <b>
                  {dish.name} <ArrowUpRight size={18} />
                </b>
                {stop && (
                  <small>
                    {stop.name} · ~{stop.metres} m {fr ? "à vol d’oiseau" : "straight line"}
                  </small>
                )}
              </span>
            )}
          </button>
        );
      })}
      {results.length > 1 && (
        <div className="taste-step">
          <button onClick={() => step(-1)} aria-label={fr ? "Plat précédent" : "Previous dish"}>
            <ChevronLeft size={18} />
          </button>
          <span>
            {index + 1} / {results.length}
          </span>
          <button onClick={() => step(1)} aria-label={fr ? "Plat suivant" : "Next dish"}>
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
