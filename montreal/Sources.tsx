import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Clapperboard,
  MapPin,
  Play,
  ChevronDown,
  Download,
} from "lucide-react";
import { knowledge, provenance } from "../src/montreal/knowledge";
import { money } from "../src/montreal/catalog";
import type { PlaceInfo } from "../src/montreal/places";

type Record = ReturnType<typeof provenance>;
export function exportCatalog() {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(
    new Blob([JSON.stringify(knowledge(), null, 2)], { type: "application/json" }),
  );
  anchor.download = "side-table-montreal.json";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 10000);
}
export function Sources({
  data,
  inspect,
  fr,
  place,
  searchLookup,
  post,
  expanded,
}: {
  data: Record;
  inspect: () => void;
  fr: boolean;
  place: boolean;
  searchLookup: boolean;
  post?: string;
  expanded: boolean;
}) {
  const tr = (en: string, french: string) => (fr ? french : en);
  const [watch, setWatch] = useState(false);
  const [info, setInfo] = useState<PlaceInfo | "loading" | "error">();
  const { price, photo, dish, venue, instagram, profile } = data;
  const clip = post || instagram?.path;
  const url = "https://www.instagram.com/" + clip + "/";
  const showPlace = async () => {
    setInfo("loading");
    try {
      const r = await fetch("/api/mtl/places/" + venue.id + "?lang=" + (fr ? "fr" : "en"), {
        cache: "no-store",
      });
      if (!r.ok) throw Error();
      setInfo(await r.json());
    } catch {
      setInfo("error");
    }
  };
  const attribution = (title: string, subtitle: string, href: string) => (
    <a className="reference" href={href} target="_blank" rel="noreferrer">
      <span>
        {title}
        <small>{subtitle}</small>
      </span>
      <ArrowUpRight size={16} />
    </a>
  );
  const openNow = typeof info === "object" ? info.currentOpeningHours?.openNow : undefined;
  return (
    <div className="sources">
      {clip && (
        <>
          <button className="reel" onClick={() => setWatch(!watch)} aria-expanded={watch}>
            <span className="reel-icon">
              <Clapperboard size={18} />
            </span>
            <span>
              <small>Instagram {instagram && !post && " · @" + instagram.author}</small>
              {post
                ? tr("Restaurant post", "Publication du restaurant")
                : instagram?.subject[Number(fr)]}
            </span>
            {watch ? <ChevronDown size={17} /> : <Play size={16} />}
          </button>
          {watch && (
            <div className="watch">
              <a href={url} target="_blank" rel="noreferrer">
                {tr("Open on Instagram", "Ouvrir sur Instagram")} ↗
              </a>
              <iframe
                title="Instagram"
                width="100%"
                height="460"
                loading="lazy"
                src={url + "embed/"}
              />
            </div>
          )}
        </>
      )}
      <button className="kb-inspect" onClick={inspect}>
        <BookOpen size={16} />
        {tr("View in knowledge base", "Voir dans la base de connaissances")}
        <ArrowUpRight size={15} />
      </button>
      <details className="evidence" open={expanded || undefined}>
        <summary>
          <BookOpen size={16} />
          {tr("Sources & dates", "Sources et dates")} <ChevronDown size={15} />
        </summary>
        <div className="references">
          <small>
            {tr("Catalog checked", "Catalogue consulté le")} {dish.checked}
          </small>
          {attribution(
            tr("Dish & menu", "Plat et menu"),
            venue.name + (dish.year ? " · " + dish.year : ""),
            dish.source,
          )}
          {attribution(
            tr("Price", "Prix") +
              " · " +
              (price.cents === null
                ? tr("Unconfirmed", "Non confirmé")
                : money(price.cents, fr) + " CAD"),
            data.collection?.channel === "delivery"
              ? tr("Uber Eats · May differ on site", "Uber Eats · Peut varier sur place")
              : tr("Restaurant menu snapshot", "Extrait du menu du restaurant"),
            price.source,
          )}
          {photo &&
            attribution(
              photo.scope === "dish"
                ? tr("Dish photo", "Photo du plat")
                : tr("Restaurant gallery", "Galerie du restaurant"),
              [
                photo.credit,
                photo.listing || photo.caption,
                photo.published,
                photo.picturedAt,
                photo.checked,
              ]
                .filter(Boolean)
                .join(" · "),
              photo.source,
            )}
          {attribution(tr("Restaurant", "Restaurant"), venue.address, venue.source)}
          {venue.hours &&
            attribution(
              tr("Regular hours", "Horaire habituel"),
              venue.hours.checked,
              venue.hours.source,
            )}
          {venue.coordinates &&
            attribution(
              venue.coordinates.scope === "approximate"
                ? tr("Nearby landmark", "Repère à proximité")
                : venue.coordinates.scope === "building"
                  ? tr("Shared building", "Immeuble partagé")
                  : venue.coordinates.scope === "address"
                    ? tr("Street address", "Adresse")
                    : tr("Map pin", "Point sur la carte"),
              venue.coordinates.credit + " · " + venue.coordinates.checked,
              venue.coordinates.source,
            )}
          {clip &&
            attribution(
              "Instagram",
              post ? venue.name : "@" + instagram?.author + " · " + instagram?.published,
              url,
            )}
          <button className="export" onClick={exportCatalog}>
            <Download size={14} />
            {tr("Download the Montréal catalog", "Télécharger le catalogue de Montréal")}
          </button>
        </div>
      </details>
      <div className="venue-links">
        <a href={data.maps} target="_blank" rel="noreferrer">
          <MapPin size={14} /> Google Maps ↗
        </a>
        {profile && (
          <a href={profile} target="_blank" rel="noreferrer">
            Instagram ↗
          </a>
        )}
        {place && (!info || info === "error") && (
          <button onClick={showPlace}>
            {info === "error"
              ? tr("Retry", "Réessayer")
              : tr("Check live hours & rating", "Vérifier horaires et note")}
            {searchLookup && tr(" · 1 SerpApi search", " · 1 recherche SerpApi")}
          </button>
        )}
      </div>
      {info === "loading" && (
        <p role="status">{tr("Checking Google Maps…", "Consultation de Google Maps…")}</p>
      )}
      {info === "error" && (
        <small>{tr("Live information unavailable.", "Données en direct indisponibles.")}</small>
      )}
      {typeof info === "object" && (
        <div className="google-place">
          <a href={info.googleMapsUri} target="_blank" rel="noreferrer">
            {info.displayName.text} ↗
          </a>
          <p>
            {[
              info.rating &&
                "★ " +
                  info.rating +
                  (info.userRatingCount !== undefined ? " (" + info.userRatingCount + ")" : ""),
              info.statusText,
              openNow === undefined
                ? ""
                : openNow
                  ? tr("Open now", "Ouvert")
                  : tr("Closed", "Fermé"),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {info.currentOpeningHours?.weekdayDescriptions?.map((line) => (
            <small key={line}>{line}</small>
          ))}
          {info.attributions.map((p, i) => (
            <a key={i} href={p.providerUri} target="_blank" rel="noreferrer">
              {p.provider}
            </a>
          ))}
          <span translate="no">Google Maps</span>
        </div>
      )}
    </div>
  );
}
