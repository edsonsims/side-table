import { useState } from "react";
import { ArrowUpRight, ArrowRight, ChevronLeft, ChevronRight, MapPin, X } from "lucide-react";
import { menuCopy } from "../src/montreal/descriptions";
import { photos, money } from "../src/montreal/catalog";
import { marketOf, type Spot, type Preview } from "./clusters";
import { Emblem } from "./Emblem";
import { Photo } from "./Photo";

export function MapPreview({
  spot,
  plates,
  fr,
  speaker,
  close,
  all,
  choose,
}: {
  spot: Spot;
  plates: Preview[];
  fr: boolean;
  speaker: number;
  close: () => void;
  all: () => void;
  choose: (p: Preview) => void;
}) {
  const [index, turn] = useState(0);
  const many = spot.items.length > 1;
  const items = many
    ? [spot.lead, ...spot.items.filter((m) => m !== spot.lead)].map((m) => ({
        m,
        dish: m.order[speaker] || m.dish,
      }))
    : plates;
  const current = items[index] ?? items[0];
  const {
    dish,
    m: { venue },
  } = current;
  const move = (by: number) => turn((index + items.length + by) % items.length);
  const hall = marketOf(spot);
  const label = hall?.replace(/ Montréal$/, "") ?? (fr ? "À proximité" : "Nearby");
  const image = dish.photo ? photos[dish.photo].url : undefined;
  const approx = venue.collected?.position === "approximate";
  return (
    <div
      className="map-preview"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          e.stopPropagation();
          move(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="preview-art" key={venue.id + dish.name}>
        {image && <img alt="" className="preview-wash" src={image} referrerPolicy="no-referrer" />}
        <i className="porcelain" aria-hidden="true" />
        {image ? (
          <div className="preview-dish">
            <Photo dish={dish} venue={venue} fr={fr} />
          </div>
        ) : (
          <Emblem venue={venue} />
        )}
      </div>
      <button
        type="button"
        className="preview-close"
        onClick={close}
        aria-label={fr ? "Fermer l’aperçu" : "Close preview"}
      >
        <X size={16} />
      </button>
      {items.length > 1 && (
        <>
          <button
            type="button"
            aria-label={fr ? "Précédent" : "Previous preview"}
            className="preview-turn"
            onClick={() => move(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label={fr ? "Suivant" : "Next preview"}
            className="preview-turn forward"
            onClick={() => move(1)}
          >
            <ChevronRight size={18} />
          </button>
        </>
      )}
      <button
        type="button"
        className="preview-body"
        onClick={() => choose(current)}
        aria-label={(fr ? "Voir " : "Open ") + venue.name + " · " + dish.name}
      >
        <span className="preview-venue">
          {venue.name} <ArrowUpRight size={13} />
        </span>
        <span className="preview-title">
          <strong>{dish.name}</strong>
          {dish.cents != null && (
            <b>
              {money(dish.cents, fr)}
              {venue.collected?.channel === "delivery" && <small>Uber Eats</small>}
            </b>
          )}
        </span>
        <span className="preview-copy">{menuCopy(venue, dish)[Number(fr)]}</span>
        <span className="preview-address">
          <MapPin size={12} />
          {approx ? (fr ? "Point approx. · " : "Approx. pin · ") : ""}
          {venue.address.split(",")[0]}
        </span>
      </button>
      {many && (
        <button type="button" className="preview-more" onClick={all}>
          <span>{label}</span>
          <span>
            {items.length} {fr ? "adresses" : "places"} <ArrowRight size={14} />
          </span>
        </button>
      )}
    </div>
  );
}
