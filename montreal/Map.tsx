import { labelsFor, vocabulary } from "../src/montreal/insights";
import { minDetail, maxDetail } from "./districtCamera";
import { District } from "./District";
import { useStreets } from "./useStreets";
import { useDistrict } from "./useDistrict";
import { localRead, localWrite } from "./live";
import { Wayfinding } from "./Wayfinding";
import { MetroBar, MetroConnections, PlateShowcase } from "./MapShowcase";
import { nearbyMetro, centre, metroFilter, metroArea, stations } from "../src/montreal/centre";
import { groupMatches, marketOf, type Preview } from "./clusters";
import { atVenue } from "../src/montreal/selection";
import { useState, useMemo, useRef, useEffect, useLayoutEffect, type CSSProperties } from "react";
import {
  Expand,
  X,
  Plus,
  Minus,
  LocateFixed,
  ArrowRight,
  Navigation,
  Box,
  Layers,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  Sun,
  Moon,
  LoaderCircle,
  Bike,
  TrainFront,
  Leaf,
  Utensils,
  Footprints,
  Car,
} from "lucide-react";

import { streetRoute } from "./streetRoute";
import type { Route } from "../src/montreal/planner";
import { placer } from "./markers";
import { Portrait } from "./Atlas";
import { origins, type Dish, type Point } from "../src/montreal/catalog";
import { tint, type Match, type Table } from "../src/montreal/planner";
export const modes = { bike: Bike, metro: TrainFront, drive: Car, walk: Footprints };
export { Photo } from "./Photo";
export function CityMap({
  table,
  picks,
  results,
  clearArea,
  scene,
  chosen,
  select,
  speaker,
  speakAs,
  fr,
  onRoute,
  notify,
  camera,
}: {
  table: Table;
  picks: Match[];
  results: Match[];
  clearArea?: () => void;
  scene: {
    presenting: boolean;
    show: (value: boolean) => void;
    preview: (m: Match) => void;
    changeArea: (area: string) => void;
  };
  chosen?: Match;
  select: (v: Match, dish?: string) => void;
  speaker: number;
  speakAs: (i: number) => void;
  fr: boolean;
  onRoute: (trip: Route) => void;
  notify: (text: string) => void;
  camera?: { view: "street" | "block" | "atlas" | "reset" };
}) {
  const host = useRef<HTMLDivElement>(null);
  const [[w, h], setSize] = useState([800, 600]);
  const district = useDistrict(w, h);
  const [day, setDay] = useState(() => localRead<boolean>("map-day", false) === true);
  const [illustrated, illustrate] = useState(false);
  const streets = useStreets(district.camera, day, !illustrated);
  const geo = streets.controls;
  const controls = geo ?? district;
  const { pixel, relief } = geo ?? district.camera;
  const detail = geo?.detail ?? district.camera.view.zoom;
  const [expanded, expand] = useState(false);
  const [quiet, hide] = useState(false);
  const streetScale = w < 570 ? 4.55 : 3.4;
  useEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) expand(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [expanded]);
  const guest = table.people[speaker];
  const trip = chosen?.trips[speaker];
  const [routing, setRouting] = useState(false);
  const request = useRef<AbortController | null>(null);
  const [highlight, focusRoute] = useState<Route | null>(null);
  useEffect(() => {
    setRouting(false);
    return () => request.current?.abort();
  }, [guest?.origin, guest?.mode, speaker, chosen?.venue.id, table.time]);
  async function trace() {
    if (!chosen || !guest?.origin || routing) return;
    const controller = new AbortController();
    request.current = controller;
    const timeout = setTimeout(() => controller.abort("timeout"), 10000);
    setRouting(true);
    try {
      const route = await streetRoute(
        origins[guest.origin],
        chosen.venue.point,
        guest.mode,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        focusRoute(route);
        onRoute(route);
      }
    } catch {
      if (!controller.signal.aborted || controller.signal.reason === "timeout")
        notify(
          fr
            ? "Trajet indisponible. Durée estimée conservée."
            : "Couldn’t trace this route. Kept the travel estimate.",
        );
    } finally {
      clearTimeout(timeout);
      if (request.current === controller) setRouting(false);
    }
  }
  const stamp = chosen && (chosen.order[speaker] || chosen.dish);
  const context =
    stamp &&
    labelsFor(stamp)
      .slice(0, 2)
      .map((l) => vocabulary[l.key][Number(fr)]);
  const transit = clearArea ? metroFilter(table.area) : undefined;
  const metro = chosen && nearbyMetro(chosen.venue, transit);
  const presenting = scene.presenting && !!chosen && !quiet && !!clearArea;
  const veggie = guest && guest.diet !== "any" ? guest.diet : undefined;
  const query = guest?.wish || table.q;
  const lens =
    !!clearArea && !!(veggie || query || transit || table.photosOnly || table.budget !== null);
  const framingKey = lens
    ? JSON.stringify([
        table.area,
        table.q,
        table.photosOnly,
        table.budget,
        table.avoid,
        table.people.map((p) => [p.wish, p.diet]),
        speaker,
      ])
    : "";

  useLayoutEffect(() => {
    const node = host.current!;
    const ro = new ResizeObserver(() => setSize([node.clientWidth, node.clientHeight]));
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  const hasRoute = chosen?.trips.some((t) => t?.source === "osrm");
  const reset = () => {
    focusRoute(null);
    controls.reset();
    hide(false);
  };
  const block = () => {
    const point = chosen && inView(chosen) ? chosen.venue.point : undefined;
    if (geo) {
      geo.block(point);
      return;
    }
    if (illustrated) illustrate(false);
    else if (streets.failed) streets.retry();
    if (point) district.focus(point, streetScale);
    else district.zoom(streetScale / detail);
  };
  const all = () => controls.fit(results.map((m) => m.venue.point));
  const start3D = useRef(new URLSearchParams(location.search).get("view") === "3d");
  useEffect(() => {
    if (lens) start3D.current = false;
    if (!start3D.current || (!geo && !streets.failed)) return;
    start3D.current = false;
    if (geo) geo.block(chosen?.venue.point);
    else if (chosen) district.focus(chosen.venue.point, streetScale);
  }, [!!geo, streets.failed]);
  const showCity = useRef(new URLSearchParams(location.search).get("area") === "all");
  useEffect(() => {
    if (showCity.current) {
      // Wait for the real map size before fitting the whole collection.
      if (host.current?.clientWidth !== w || host.current.clientHeight !== h) return;
      showCity.current = false;
      all();
    }
  }, [w, h]);
  useEffect(() => {
    if (highlight && highlight === trip) controls.fit(highlight.path, 2.85);
  }, [highlight, trip]);
  function inView(m: Match) {
    const [x, y] = pixel(m.venue.point);
    return x >= 0 && x <= w && y >= 0 && y <= h;
  }
  // Reframe on a new search even if the first match stays the same. Panning,
  // route updates, a follow-up question and cycling through dishes stay free.
  const selection = useRef<{ id?: string } | null>(null);
  useEffect(() => {
    const previous = selection.current;
    selection.current = { id: chosen?.venue.id };
    if (previous && previous.id === chosen?.venue.id) return;
    if (!previous && (!chosen || inView(chosen) || showCity.current)) return;
    if (presenting) return;
    controls.stop();
    if (!chosen) return;
    if (table.people.length && picks.length > 1 && !picks.every(inView))
      controls.fit(picks.map((m) => m.venue.point));
    else if (!inView(chosen)) controls.focus(chosen.venue.point, Math.max(detail, 1));
  }, [chosen?.venue.id]);
  useEffect(() => {
    if (!framingKey) return;
    showCity.current = false;
    start3D.current = false;
    hide(false);
    focusRoute(null);
    const points = results.map((m) => m.venue.point);
    if (transit)
      for (const stop of stations)
        if (!transit.station || stop.name === transit.station) points.push(stop.point);
    if (points.length) controls.fit(points, transit?.station ? 1.55 : 1);
  }, [framingKey, !!geo, w, h]);
  useEffect(() => {
    if (camera?.view === "atlas") illustrate(true);
    if (camera?.view === "block" || camera?.view === "street") block();
    else if (camera) reset();
  }, [camera]);

  const wide = detail < 0.72;
  const options = clearArea ? results : picks;
  const groups = groupMatches(
    options,
    new Set(),
    pixel,
    w,
    h,
    detail,
    chosen ? [chosen, ...picks] : picks,
    speaker,
  );
  const previews = useMemo(() => {
    // Only request eligible alternatives once per branch and preference change.
    const menus = new Map<string, Dish[]>();
    return (m: Match) => {
      const v = m.venue;
      if (!menus.has(v.id))
        menus.set(
          v.id,
          atVenue(table, v, speaker)
            .map((r) => r.dish)
            .filter((d) => !!d.photo),
        );
      return menus.get(v.id)!;
    };
  }, [table, speaker]);
  const plates = groups.map((group): Preview[] => {
    const m = group.lead;
    const dish = m.order[speaker] || m.dish;
    const list: Preview[] = [{ m, dish }];
    const add = (m: Match, dish: Dish) => {
      if (list.length < 3 && dish.photo && !list.some((p) => p.dish.photo === dish.photo))
        list.push({ m, dish });
    };
    // An individual fan always belongs to one branch. At a food hall each
    // additional photo opens its own counter, with the counter name on hover.
    if (marketOf(group) && m !== chosen)
      for (const other of group.items) add(other, other.order[speaker] || other.dish);
    if (
      list.length < 3 &&
      dish.photo &&
      m.venue.menu.some((d) => d.photo && d.photo !== dish.photo)
    )
      for (const other of previews(m)) add(m, other);
    return list;
  });
  // If the diner drags past the results, offer a way back without moving the camera.
  const returnTo = groups.length === 0 && chosen ? chosen : undefined;
  const [returnX, returnY] = returnTo ? pixel(returnTo.venue.point) : [0, 0];
  const direction = Math.atan2(returnY - h / 2, returnX - w / 2);
  const position = (x: number, y: number) => ({ left: x, top: y });
  const mobile = matchMedia("(max-width:900px)").matches;
  const showContext = chosen && inView(chosen) && !trip && h > 370;
  const place = placer(
    w,
    h,
    mobile,
    true,
    hasRoute,
    groups.map((g) => [g.x, g.y, g.lead === chosen ? Math.min(93, w * 0.17, h * 0.19) : 7]),
    showContext ? (w <= 680 ? w : Math.min(w - 40, 510)) : 0,
  );
  const shift = (point: Point, r: number, text: string) => {
    const [x, y] = pixel(point);
    const dx = x - w / 2,
      dy = y - h / 2;
    const ratio = Math.max(
      1,
      Math.abs(dx) / Math.max(1, w / 2 - 35),
      Math.abs(dy) / Math.max(1, h / 2 - 56),
    );
    const pos = place(w / 2 + dx / ratio, h / 2 + dy / ratio, r, text);
    // A guest can start outside the district. Leave the actual route clipped
    // at the edge and point back to the origin instead of changing the zoom.
    const offscreen = x < 0 || x > w || y < 0 || y > h;
    return {
      ...pos,
      sx: x,
      sy: y,
      heading: offscreen ? Math.atan2(y - pos.y, x - pos.x) : undefined,
    };
  };
  const people = table.people.map((p, i) =>
    p.origin
      ? {
          p,
          i,
          ...shift(
            origins[p.origin],
            mobile ? 20 : 25,
            p.name + (chosen?.trips[i] ? " · ~00 min" : ""),
          ),
        }
      : null,
  );

  return (
    <section
      className={"world core" + (district.moving ? " dragging" : "")}
      ref={host}
      data-scene={presenting ? "tasting" : transit ? "metro" : veggie ? "garden" : undefined}
      data-diet={veggie}
      data-light={day ? "day" : "night"}
      data-expanded={expanded || undefined}
      data-quiet={quiet || undefined}
      data-map={geo ? "streets" : illustrated || streets.failed ? "illustrated" : "loading"}
      data-detail={(geo ? Math.abs(detail - 1) > 0.000001 : detail !== 1) || undefined}
      data-pitch={relief > 0 ? "raised" : "overhead"}
      aria-label={fr ? "Carte de Montréal" : "Montréal map"}
    >
      <div
        ref={streets.host}
        className={"street-scene" + (geo ? " active" : "")}
        aria-hidden={!geo}
      />
      {!geo && (
        <div ref={district.target} className="pan district-pan" {...district.gestures}>
          <District camera={district.camera} day={day} />
        </div>
      )}
      <div className="atmo" />
      <div className="motes" aria-hidden="true">
        {Array.from({ length: 34 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 47.71) % 100) + "%",
              top: ((i * 67.31) % 104) + "%",
              animationDelay: -(i * 0.72) + "s",
              animationDuration: 6 + (i % 8) + "s",
            }}
          />
        ))}
      </div>
      {transit && !quiet && (
        <MetroConnections results={results} chosen={chosen} pixel={pixel} filter={transit} />
      )}
      <Wayfinding
        covered={presenting}
        metro={
          transit && !quiet
            ? {
                station: transit.station,
                change: (station) => scene.changeArea(metroArea({ ...transit, station })),
              }
            : undefined
        }
        geographic={!!geo}
        quiet={quiet}
        w={w}
        h={h}
        pixel={pixel}
        onFocus={
          geo?.closer ??
          ((p) => district.focus(p, Math.min(maxDetail, Math.max(detail * 1.45, streetScale))))
        }
        zoom={detail}
        speaker={speaker}
        groups={groups}
        chosen={chosen}
        plates={plates}
        people={people}
        results={options}
        select={(m, dish) => {
          expand(false);
          hide(false);
          select(m, dish);
        }}
        fr={fr}
      />
      <svg className="routes" width="100%" height="100%" aria-hidden="true">
        {chosen?.trips.map((trip, i) => {
          if (!trip) return null;
          const coords = trip.path.map(pixel);
          const [x, y] = coords[0],
            [a, b] = coords[coords.length - 1];
          const d = trip.estimated
            ? `M${x},${y}Q${(a + x) / 2 + (b - y) * 0.13},${(b + y) / 2 - (a - x) * 0.13} ${a},${b}`
            : "M" + coords.map((p) => p.join(",")).join("L");
          return (
            <g
              key={chosen.venue.id + i + table.people[i]?.origin + table.people[i]?.mode}
              stroke={tint[i]}
              fill="none"
            >
              <path
                d={d}
                strokeWidth={trip.estimated ? 7 : 9}
                stroke="#151422"
                opacity={trip.estimated ? 0.45 : 0.94}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {!trip.estimated && (
                <path
                  d={d}
                  strokeWidth="7"
                  opacity=".58"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              <path
                d={d}
                strokeWidth={trip.estimated ? 2.5 : 4}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={trip.estimated ? "4 7" : undefined}
                className="travel"
              />
              <circle className="journey-light" r="3.7" strokeWidth="1.8" fill="#fff9db">
                <animateMotion dur={4 + i * 0.7 + "s"} repeatCount="indefinite" path={d} />
              </circle>
            </g>
          );
        })}
        {people.map(
          (o, i) =>
            o &&
            !o.outside &&
            (o.x !== o.sx || o.y !== o.sy) && (
              <path
                key={i}
                d={`M${o.x},${o.y} L${o.sx},${o.sy}`}
                stroke="#ffe1ae"
                className="leader"
                opacity=".87"
                strokeDasharray="3 3"
                strokeWidth="1.8"
              />
            ),
        )}
      </svg>
      {people.map((o) => {
        if (!o || o.outside) return null;
        const { p, i, x, y, caption } = o,
          M = modes[p.mode],
          trip = chosen?.trips[i];
        return (
          <button
            key={i}
            aria-label={(fr ? "Parler comme " : "Speak as ") + p.name}
            aria-pressed={speaker === i}
            onClick={() => speakAs(i)}
            className="person-pin"
            title={
              p.name +
              " · " +
              p.origin +
              (o.heading !== undefined ? (fr ? " · Hors carte" : " · Off map") : "")
            }
            style={{ ...position(x, y), "--guest": tint[i] } as CSSProperties}
          >
            {o.heading !== undefined && (
              <i
                className="off-map"
                aria-hidden="true"
                style={{ transform: "rotate(" + o.heading + "rad)" }}
              />
            )}
            <Portrait i={p.avatar ?? i} name={p.name} />
            <small>
              <M size={13} />
            </small>
            {caption && (
              <span>
                {p.name}
                {trip && " · " + (trip.estimated ? "~" : "") + trip.minutes + " min"}
              </span>
            )}
          </button>
        );
      })}
      {presenting && chosen && (
        <PlateShowcase
          key={framingKey}
          {...{ w, h, pixel, fr, results, chosen, speaker }}
          metro={transit}
          open={(m, dish) => {
            expand(false);
            select(m, dish);
          }}
          preview={scene.preview}
          close={() => scene.show(false)}
        />
      )}
      {!quiet && !presenting && transit && (
        <MetroBar filter={transit} fr={fr} chosen={chosen} change={scene.changeArea} />
      )}
      {!quiet && !presenting && !transit && showContext && chosen && (
        <div className="core-context" key={chosen.venue.id} title={chosen.venue.address}>
          <strong>{chosen.venue.address.split(",")[0]}</strong>
          {chosen.venue.collected?.position === "approximate" ? (
            <span>{fr ? "Point approx." : "Approx. pin"}</span>
          ) : (
            metro && (
              <span title={fr ? "À vol d’oiseau" : "Straight-line estimate"}>
                M · {metro.name} ~{metro.metres} m
              </span>
            )
          )}
          {context?.length ? <em>{context.join(" · ")}</em> : null}
        </div>
      )}
      {returnTo && (
        <button
          type="button"
          className="off-map-restaurant"
          title={(fr ? "Revenir à " : "Return to ") + returnTo.venue.name}
          onClick={() => controls.focus(returnTo.venue.point, Math.max(detail, 1))}
          style={{
            left: w / 2 + Math.cos(direction) * Math.max(0, w / 2 - 145),
            top: h / 2 + Math.sin(direction) * Math.max(0, h / 2 - 95),
          }}
        >
          <ArrowRight size={17} style={{ transform: "rotate(" + direction + "rad)" }} />
          <span>{returnTo.venue.name}</span>
        </button>
      )}
      <div className="map-actions">
        {clearArea && (
          <button
            className="map-scope"
            onClick={table.area ? clearArea : wide ? reset : all}
            title={
              table.area
                ? fr
                  ? "Retirer le filtre de quartier"
                  : "Clear area filter"
                : wide
                  ? fr
                    ? "Revenir au centre-ville"
                    : "Back to downtown"
                  : fr
                    ? "Voir tous les résultats"
                    : "Show all matches"
            }
          >
            {table.area ? <X size={14} /> : <Expand size={14} />}
            {table.area
              ? transit
                ? transit.station || "Métro"
                : table.area === centre
                  ? "Centre-ville"
                  : table.area
              : wide
                ? "Centre-ville"
                : "Montréal"}
            {(!wide || table.area) && " · " + results.length}
          </button>
        )}
        {!quiet && !presenting && lens && chosen && (
          <button
            className="open-tasting"
            onClick={() => scene.show(true)}
            title={fr ? "Comparer les plats" : "Compare dishes"}
            aria-label={fr ? "Comparer les plats" : "Compare dishes"}
          >
            {veggie ? <Leaf size={15} /> : <Utensils size={14} />}
            <span>
              {veggie === "vegan"
                ? fr
                  ? "Végane"
                  : "Vegan"
                : veggie
                  ? fr
                    ? "Végé"
                    : "Veggie"
                  : query || (fr ? "Plats" : "Dishes")}
            </span>
          </button>
        )}
        {guest?.origin && trip?.estimated && guest.mode !== "metro" && (
          <button
            className="route-action"
            onClick={trace}
            disabled={routing}
            title={guest.origin + " → " + chosen?.venue.name + " · OSRM"}
          >
            {routing ? <LoaderCircle className="spin" size={14} /> : <Navigation size={14} />}
            <span>{fr ? "Tracer" : "Trace route"}</span>
          </button>
        )}
        {trip && !trip.estimated && (
          <button
            className="route-action"
            onClick={() => {
              if (highlight === trip) reset();
              else focusRoute(trip);
            }}
          >
            <Navigation size={14} />
            <span>
              {highlight === trip ? (fr ? "Groupe" : "All guests") : fr ? "Trajet" : "View route"}
            </span>
          </button>
        )}
        <button
          className="depth-key"
          title={
            relief >= 0.5
              ? fr
                ? "Vue de dessus"
                : "Overhead view"
              : fr
                ? "Voir le quartier"
                : "Explore this block"
          }
          onClick={relief >= 0.5 ? (geo?.overhead ?? (() => district.zoom(1 / detail))) : block}
        >
          {relief >= 0.5 ? <Layers size={15} /> : <Box size={16} />}
          {relief >= 0.5 ? "2D" : "3D"}
        </button>
        <div className="light-key">
          <button
            aria-pressed={day}
            title={fr ? "Mode jour" : "Day mode"}
            onClick={() => {
              setDay(true);
              localWrite("map-day", true);
            }}
          >
            <Sun size={16} />
          </button>
          <button
            aria-pressed={!day}
            title={fr ? "Mode nuit" : "Night mode"}
            onClick={() => {
              setDay(false);
              localWrite("map-day", false);
            }}
          >
            <Moon size={15} />
          </button>
        </div>
      </div>
      <div className={"street-credits" + (!hasRoute ? " simple" : "")}>
        {geo && (
          <>
            <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
              OpenFreeMap
            </a>{" "}
            ·{" "}
            <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
              © OpenMapTiles
            </a>{" "}
            ·{" "}
          </>
        )}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap contributors
        </a>
        {hasRoute && (
          <>
            {" "}
            ·{" "}
            <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">
              OSRM
            </a>{" "}
            ·{" "}
            <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">
              {fr ? "Corriger" : "Fix the map"}
            </a>
          </>
        )}
      </div>
      <nav className="maptools" aria-label={fr ? "Carte" : "Map controls"}>
        <button
          title={
            expanded
              ? fr
                ? "Réduire la carte"
                : "Exit full map"
              : fr
                ? "Agrandir la carte"
                : "Full map"
          }
          onClick={() => expand(!expanded)}
        >
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button
          title={
            quiet
              ? fr
                ? "Afficher les plats"
                : "Show dishes"
              : fr
                ? "Masquer les plats"
                : "Hide dishes"
          }
          onClick={() => hide(!quiet)}
        >
          {quiet ? <EyeOff /> : <Eye />}
        </button>
        <button title={fr ? "Recentrer" : "Recenter"} onClick={reset}>
          <LocateFixed />
        </button>
        <button
          disabled={geo ? !geo.canZoomIn : detail >= maxDetail}
          title="Zoom +"
          onClick={() => controls.zoom(1.6)}
        >
          <Plus />
        </button>
        <button
          disabled={geo ? !geo.canZoomOut : detail <= minDetail}
          title="Zoom −"
          onClick={() => controls.zoom(1 / 1.6)}
        >
          <Minus />
        </button>
      </nav>
      {!geo && (
        <button
          className="credit street-status"
          disabled={!illustrated && !streets.failed}
          onClick={() => (illustrated ? illustrate(false) : streets.retry())}
        >
          {illustrated
            ? fr
              ? "Carte réelle"
              : "Street map"
            : streets.failed
              ? fr
                ? "Illustration · Réessayer"
                : "Illustration · Retry streets"
              : fr
                ? "Chargement…"
                : "Loading streets…"}
        </button>
      )}
    </section>
  );
}
