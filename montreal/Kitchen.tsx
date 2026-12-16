import type { CSSProperties } from "react";

import { money } from "../src/montreal/catalog";
import { type Match } from "../src/montreal/planner";
import { marketOf, regional, spotName, type Preview, type Spot, type Disc } from "./clusters";
import { Emblem } from "./Emblem";
import { Photo } from "./Photo";

export function Kitchen({
  spot: g,
  previews,
  selected,
  active,
  show,
  leave,
  select,
  fr,
  index,
  w,
  h,
}: {
  spot: Spot;
  previews: Preview[];
  selected: boolean;
  active: boolean;
  show: (el: HTMLButtonElement, pin: boolean) => void;
  leave: () => void;
  select: (m: Match, dish?: string) => void;
  fr: boolean;
  index: number;
  w: number;
  h: number;
}) {
  const [{ m, dish }] = previews;
  const { venue } = m;
  const hall = marketOf(g);
  const many = g.items.length > 1;
  const area = regional(g);
  const name = spotName(g);
  const approximate = venue.collected?.position === "approximate";
  const delivery = venue.collected?.channel === "delivery";
  const groupLabel =
    (fr ? "Explorer " : "Explore ") +
    (hall || area
      ? (hall ?? name) + " · " + g.items.length + (fr ? " adresses" : " places")
      : name + " + " + (g.items.length - 1) + (fr ? " à proximité" : " nearby"));
  const c = g.caption;
  const center = { x: g.left, y: g.top, r: g.size / 2 };
  const primary = g.plate ?? center;
  const at = (d: Disc) => ({
    left: d.x - g.left - d.r,
    top: d.y - g.top - d.r,
    width: 2 * d.r,
    height: 2 * d.r,
  });
  const detail = (p: Preview) =>
    p.dish.name +
    " · " +
    p.m.venue.name +
    (p.dish.cents != null
      ? " · " +
        (p.m.venue.collected?.channel === "delivery" ? "Uber Eats " : "") +
        money(p.dish.cents, fr)
      : "");
  const tip = (p: Preview, d: Disc) => (
    <span
      className="wing-name"
      style={{
        left: "calc(50% + " + (Math.max(74, Math.min(w - 74, d.x)) - d.x) + "px)",
        ...(d.y < d.r + 65 ? { top: "105%", bottom: "auto" } : {}),
      }}
    >
      {detail(p)}
    </span>
  );
  const plateStyle = (d: Disc) =>
    ({
      ...at(d),
      "--from-x": g.left - d.x + "px",
      "--from-y": g.top - d.y + "px",
    }) as CSSProperties;

  return (
    <div
      className={
        "kitchen" +
        (active ? " luminous" : "") +
        (selected ? " selected" : "") +
        (w < 540 ? " petite" : "")
      }
      style={
        {
          left: g.left,
          top: g.top,
          "--size": g.size + "px",
          "--stagger": Math.min(index, 9) * 38 + "ms",
          "--phase": -((index * 1.37) % 6) + "s",
        } as CSSProperties
      }
    >
      {g.wings.map((d, n) => {
        const p = previews[n + 1];
        return (
          <button
            type="button"
            className={"small-plate wing-" + n}
            key={p.m.venue.id + p.dish.name}
            aria-label={p.dish.name + " · " + p.m.venue.name}
            style={plateStyle(d)}
            onClick={() => select(p.m, p.dish.name)}
          >
            <Photo dish={p.dish} venue={p.m.venue} fr={fr} />
            {tip(p, d)}
          </button>
        );
      })}
      {(g.plate || c) && (
        <button
          type="button"
          className="map-pin"
          aria-label={venue.name + " · " + dish.name}
          aria-pressed={selected}
          title={
            detail(previews[0]) +
            " · " +
            venue.address +
            (approximate ? (fr ? " · Point approx." : " · Approx. pin") : "")
          }
          onClick={() => select(m, dish.name)}
          style={plateStyle(primary)}
        >
          {g.plate && (
            <span className="lead-plate" key={dish.name}>
              <Photo dish={dish} venue={venue} fr={fr} />
              {!selected && tip(previews[0], primary)}
            </span>
          )}
          {c && (
            <span
              className={"place-label" + (selected ? "" : " short")}
              style={{
                left: c.x - primary.x + primary.r,
                top: c.y - primary.y + primary.r,
                maxWidth: c.width,
              }}
            >
              {selected && <strong>{dish.name}</strong>}
              <span>
                <i>
                  {approximate ? "≈ " : ""}
                  {selected ? venue.name : hall ? name : venue.name.replace(/ \(.+\)$/, "")}
                </i>
                {dish.cents != null && (selected || (!hall && !delivery && g.plate)) && (
                  <>
                    {delivery && <small>Uber Eats</small>}
                    <b>{money(dish.cents, fr)}</b>
                  </>
                )}
              </span>
            </span>
          )}
        </button>
      )}
      <button
        type="button"
        className={"map-brand food-spot" + (hall ? " hall" : "") + (many ? " shared" : "")}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") show(e.currentTarget, false);
        }}
        onPointerLeave={leave}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget, false);
        }}
        onBlur={leave}
        onClick={(e) => show(e.currentTarget, true)}
        aria-label={
          many ? groupLabel : (fr ? "Aperçu de " : "Preview ") + venue.name + " · " + dish.name
        }
        aria-expanded={active}
        aria-haspopup="dialog"
      >
        {selected ? (
          <Emblem venue={venue} />
        ) : (
          <span className="glint" aria-hidden="true">
            <i />
          </span>
        )}
      </button>
    </div>
  );
}
