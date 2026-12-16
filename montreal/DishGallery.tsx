import { vocabulary } from "../src/montreal/insights";
import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import {
  Check,
  Sparkles,
  ChefHat,
  Dessert,
  Fish,
  Leaf,
  Pizza,
  Salad,
  Sandwich,
  Soup,
} from "lucide-react";
import { type Dish, type Venue, money } from "../src/montreal/catalog";
import { facts } from "../src/montreal/knowledge";
import { Photo } from "./Map";

type Props = {
  menu: Dish[];
  preferred: Dish[];
  selected?: Dish;
  venue: Venue;
  fr: boolean;
  choose: (dish: Dish) => void;
};

export function DishSketch({ dish }: { dish: Dish }) {
  const name = dish.name.toLowerCase();
  const Icon = /ramen|soup|mazemen|pho\b|udon/.test(name)
    ? Soup
    : /pizza|margherita/.test(name)
      ? Pizza
      : /salad|bowl|bol\b/.test(name)
        ? Salad
        : /burger|sandwich|wrap/.test(name)
          ? Sandwich
          : /salmon|saumon|sushi|fish|poisson/.test(name)
            ? Fish
            : /dessert|cake|tarte|chocolat|gelato/.test(name)
              ? Dessert
              : dish.diet !== "any"
                ? Leaf
                : ChefHat;
  return <Icon strokeWidth={1.2} aria-hidden="true" />;
}

function positions(el: HTMLDivElement) {
  return new Map(
    Array.from(
      el.querySelectorAll("button"),
      (tile) => [tile, { x: tile.offsetLeft, y: tile.offsetTop }] as const,
    ),
  );
}

export function DishGallery({ menu, preferred, selected, venue, fr, choose }: Props) {
  const grid = useRef<HTMLDivElement>(null);
  const previous = useRef<ReturnType<typeof positions>>(new Map());
  const sequence = JSON.stringify(menu.map((d) => d.name));

  // The dialog opens after its children mount. Measure the visible grid and
  // refresh these coordinates whenever its columns resize.
  useEffect(() => {
    const el = grid.current!;
    const measure = () => {
      previous.current = positions(el);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = grid.current!;
    const next = positions(el);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const [tile, { x, y }] of next) {
        const old = previous.current.get(tile);
        if (!old || (x === old.x && y === old.y)) continue;
        tile.animate?.(
          [{ transform: `translate(${old.x - x}px, ${old.y - y}px)` }, { transform: "none" }],
          { duration: 430, easing: "cubic-bezier(.21,.78,.24,1)" },
        );
      }
    }
    previous.current = next;
    el.scrollTop = 0;
  }, [sequence]);
  useEffect(() => {
    const el = grid.current!;
    const tile = el.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!tile || el.scrollHeight <= el.clientHeight) return;
    if (
      tile.offsetTop < el.scrollTop ||
      tile.offsetTop + tile.offsetHeight > el.scrollTop + el.clientHeight
    )
      el.scrollTop = Math.max(0, tile.offsetTop - (el.clientHeight - tile.offsetHeight) / 2);
  }, [selected, sequence]);

  return (
    <div className="dish-gallery" ref={grid}>
      {menu.map((dish, i) => {
        const record = facts(venue, dish);
        const hint = record.dish.labels.find((l) => l.method === "menu-text");
        const cue = hint ? vocabulary[hint.key][Number(fr)] : "";
        const price =
          dish.cents === null ? (fr ? "Prix à confirmer" : "Price unknown") : money(dish.cents, fr);
        const credit =
          dish.photo && record.photo?.branchMatch === "other"
            ? fr
              ? "Autre adresse"
              : "Other branch"
            : "";
        const diet =
          dish.diet === "any"
            ? ""
            : dish.diet === "vegan"
              ? fr
                ? "Végane"
                : "Vegan"
              : fr
                ? "Végétarien"
                : "Vegetarian";
        return (
          <button
            key={dish.name}
            className={"gallery-dish" + (dish.photo ? "" : " illustrated")}
            style={{ "--delay": Math.min(i, 8) * 38 + "ms" } as CSSProperties}
            aria-label={[dish.name, price, diet, cue, credit].filter(Boolean).join(" · ")}
            aria-pressed={selected === dish}
            onClick={() => choose(dish)}
          >
            {dish.photo ? (
              <Photo dish={dish} venue={venue} fr={fr} />
            ) : (
              <span className="gallery-sketch">
                <DishSketch dish={dish} />
              </span>
            )}
            {preferred.includes(dish) && selected !== dish && (
              <span className="gallery-check">
                <Sparkles size={14} />
              </span>
            )}
            {selected === dish && (
              <span className="gallery-check">
                <Check size={14} strokeWidth={2.6} />
              </span>
            )}
            {(credit || cue) && (
              <small className="gallery-credit" data-tag={credit ? "" : hint?.key}>
                {credit || cue}
              </small>
            )}
            <span className="gallery-caption">
              <strong>{dish.name}</strong>
              {!dish.photo && <span>{record.editorial.copy[Number(fr)]}</span>}
              <small>
                {price}
                {diet && <Leaf size={12} />}
              </small>
            </span>
          </button>
        );
      })}
    </div>
  );
}
