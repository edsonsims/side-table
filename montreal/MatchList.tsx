import { ArrowUpRight, ChevronDown, ChevronUp, Leaf, Search, X } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { money, type Dish, type Venue } from "../src/montreal/catalog";
import { centre, metroFilter, nearbyMetro } from "../src/montreal/centre";
import {
  budgetLabel,
  branchLabel,
  copyTable,
  type Match,
  type Table,
} from "../src/montreal/planner";
import { Photo } from "./Photo";
import "./matches.css";

type Props = {
  table: Table;
  results: Match[];
  chosen?: Match;
  speaker: number;
  fr: boolean;
  update: (table: Table) => void;
  preview: (m: Match) => void;
  open: (m: Match, dish: string) => void;
  search: () => void;
  review: () => void;
};

// Match the price citation in facts(), even if the item and its photo
// were collected elsewhere. A menu snapshot is not a live quote.
function priceLabel(venue: Venue, dish: Dish, fr: boolean) {
  if (dish.cents === null) return fr ? "Prix à confirmer" : "Price unconfirmed";
  const source = dish.collected?.priceSource ?? dish.collected?.source ?? venue.url;
  const host = new URL(source).hostname.replace(/^www\./, "");
  if (host === "ubereats.com" || host.endsWith(".ubereats.com")) return "Uber Eats";
  if (venue.collected?.channel === "delivery") return fr ? "Livraison" : "Delivery";
  if (venue.collected?.channel === "market") return fr ? "Menu du marché" : "Market menu";
  if (source !== venue.url) return host;
  return fr ? "Menu du restaurant" : "Restaurant menu";
}

export function matchPricing(m: Match, speaker: number, fr: boolean) {
  const dish = m.order[speaker] ?? m.dish;
  const size = m.order.length;
  const same = m.order.every((d) => d.name === dish.name && d.cents === dish.cents);
  const source = priceLabel(m.venue, dish, fr);
  const unit =
    dish.cents === null
      ? ""
      : money(dish.cents, fr) +
        (size < 2 ? "" : same ? (fr ? " ch." : " each") : fr ? " le plat" : " item");
  const subtotal =
    size < 2 || m.total === null ? "" : money(m.total, fr) + (fr ? " pour " : " for ") + size;
  return { unit, subtotal, source };
}

// One row per branch. All picks, including each guest’s dish and any
// budget substitutions, come from the same ranking used by the pins.
export function MatchList({
  table,
  results,
  chosen,
  speaker,
  fr,
  update,
  preview,
  open,
  search,
  review,
}: Props) {
  const [collapsed, collapse] = useState(
    () => matchMedia("(max-height:650px) and (max-width:900px)").matches,
  );
  const selected = useRef<HTMLButtonElement>(null);
  const tr = (en: string, frText: string) => (fr ? frText : en);
  const guest = table.people[speaker];
  const query = guest?.wish || table.q;
  const transit = metroFilter(table.area);
  const diet =
    guest?.diet === "vegan"
      ? tr("Vegan", "Végane")
      : guest?.diet === "vegetarian"
        ? tr("Vegetarian", "Végétarien")
        : "";
  useLayoutEffect(() => {
    selected.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [chosen?.venue.id, collapsed]);
  const filter = (text: string, remove: (t: Table) => void, leaf = false) => (
    <button
      className="match-filter"
      data-leaf={leaf || undefined}
      aria-label={tr("Remove ", "Retirer ") + text}
      onClick={() => {
        const next = copyTable(table);
        remove(next);
        update(next);
      }}
    >
      {leaf && <Leaf size={13} />} <span>{text}</span>
      <X size={12} />
    </button>
  );
  return (
    <aside
      className="match-list"
      aria-label={tr("Matching places", "Adresses trouvées")}
      data-open={!collapsed || undefined}
    >
      <div className="match-head">
        <button
          className="match-count"
          aria-expanded={!collapsed}
          onClick={() => collapse(!collapsed)}
        >
          <span aria-live="polite" aria-atomic>
            {results.length}{" "}
            {results.length === 1 ? tr("place", "adresse") : tr("places", "adresses")}
          </span>
          {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        <div className="match-filters">
          {diet &&
            filter(
              diet,
              (t) => {
                t.people[speaker].diet = "any";
                t.people[speaker].dietChecked = true;
              },
              true,
            )}
          {query &&
            filter(query, (t) => {
              if (guest?.wish) t.people[speaker].wish = "";
              else t.q = "";
            })}
          {transit &&
            filter(transit.station || "Métro", (t) => {
              t.area = centre;
            })}
          {table.photosOnly &&
            filter("Photos", (t) => {
              t.photosOnly = false;
            })}
          {table.budget !== null &&
            filter(budgetLabel(table, fr), (t) => {
              t.budget = null;
              delete t.budgetExclusive;
              t.total = false;
            })}
        </div>
        <button
          className="match-search"
          aria-label={tr("Explore dishes", "Explorer les plats")}
          onClick={search}
        >
          <Search size={16} />
        </button>
      </div>
      {!collapsed && (
        <div className="match-scroll">
          {!results.length && (
            <button className="match-empty" onClick={review}>
              {tr("No exact match. Edit filters", "Aucun résultat. Modifier les critères")}{" "}
              <ArrowUpRight size={15} />
            </button>
          )}
          {results.map((m, i) => {
            const { venue } = m,
              dish = m.order[speaker] ?? m.dish;
            const stop = transit && nearbyMetro(venue, transit);
            const { unit, subtotal, source } = matchPricing(m, speaker, fr);
            const stopLabel = stop ? stop.name + " ~" + stop.metres + " m" : "";
            const description = [
              unit,
              subtotal && tr("Subtotal ", "Sous-total ") + subtotal,
              source,
              stopLabel,
            ]
              .filter(Boolean)
              .join(" · ");
            const branch = branchLabel(venue, results);
            const name = dish.name + " · " + branch;
            return (
              <div
                key={venue.id + "/" + dish.name}
                className="match-entry"
                data-current={m === chosen || undefined}
                style={{ "--delay": Math.min(6, i) * 38 + "ms" } as CSSProperties}
              >
                <button
                  className="match-glance"
                  ref={m === chosen ? selected : undefined}
                  aria-pressed={m === chosen}
                  title={name + " · " + description}
                  aria-description={tr("Option ", "Choix ") + (i + 1) + " · " + description}
                  aria-label={tr("Highlight ", "Repérer ") + name}
                  onClick={() => preview(m)}
                >
                  <span className="match-position" aria-hidden="true">
                    {i + 1}
                  </span>
                  <Photo fr={fr} dish={dish} venue={venue} exact />
                  <span className="match-copy">
                    <strong>{dish.name}</strong>
                    <span title={branch}>{branch}</span>
                    {unit && (
                      <small className="match-price">
                        {unit}
                        {subtotal && <b>{subtotal}</b>}
                      </small>
                    )}
                    <small className="match-source">
                      {[source, stopLabel].filter(Boolean).join(" · ")}
                    </small>
                  </span>
                </button>
                <button
                  className="match-open"
                  aria-label={tr("View menu at ", "Voir le menu de ") + branch}
                  onClick={() => open(m, dish.name)}
                >
                  <ArrowUpRight size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {!collapsed && results.some((m) => m.total !== null && m.order.length > 1) && (
        <small className="match-note">
          {tr(
            "Food subtotals · Before tax, tip & fees",
            "Sous-totaux · Hors taxes, pourboire et frais",
          )}
        </small>
      )}
    </aside>
  );
}
