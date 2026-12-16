import { useEffect, useMemo, useRef, useState } from "react";
import { CatalogAccess, WorkNav, RecordInfo, CopyValue } from "./Architecture";
import { pageURL, type RoutePage, type Inspection } from "./Pages";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  CheckCircle2,
  CircleHelp,
  Clapperboard,
  Code2,
  Database,
  Download,
  FileText,
  GitFork,
  Globe,
  ImageOff,
  Link2,
  ListFilter,
  MapPin,
  Search,
  Utensils,
  X,
} from "lucide-react";
import { Emblem } from "./Emblem";
import { knowledge, type PlaceEntry } from "../src/montreal/knowledge";
import { money, venues } from "../src/montreal/catalog";
import { fold } from "../src/montreal/planner";
import type { Entry, Evidence } from "../src/montreal/trace";
import { exportCatalog } from "./Sources";
import "./knowledge.css";

const labels = {
  menu: ["Menu item", "Plat à la carte"],
  price: ["Menu price", "Prix au menu"],
  description: ["Description", "Description"],
  classification: ["Menu labels", "Étiquettes"],
  feedback: ["Diner feedback", "Avis clients"],
  metro: ["Métro reference", "Repère métro"],
  photo: ["Photo", "Photo"],
  visual: ["Visual notes", "Notes visuelles"],
  location: ["Location", "Restaurant"],
  hours: ["Regular hours", "Horaire habituel"],
  coordinates: ["Map pin", "Point sur la carte"],
  instagram: ["Instagram post", "Publication Instagram"],
  brand: ["Logo", "Logo"],
  profile: ["Instagram profile", "Profil Instagram"],
};
const techniques: Record<Evidence["method"], string[]> = {
  nearby: [
    "Shared building or nearby landmark, approximate entrance",
    "Immeuble ou repère à proximité, entrée approximative",
  ],
  catalogue: ["Identified in the publisher’s gallery", "Identifié dans la galerie de l’éditeur"],
  delivery: ["Branch-specific Uber Eats listing", "Fiche Uber Eats de cette succursale"],
  productPrice: ["Uber Eats price, may differ on site", "Prix Uber Eats, peut différer sur place"],
  pdf: ["Transcribed from a menu PDF", "Relevé sur un menu PDF"],
  menu: ["Recorded from the restaurant menu", "Relevé sur le menu du restaurant"],
  normalized: ["Menu amount converted to CAD cents", "Montant converti en cents canadiens"],
  unknown: [
    "No confirmed menu price. Excluded under a budget cap.",
    "Prix non confirmé. Exclu si un budget est fixé.",
  ],
  editorial: ["Bilingual summary written from the menu", "Résumé bilingue rédigé à partir du menu"],
  feedback: [
    "Public diner opinions, paraphrased for the stated subject",
    "Synthèse des commentaires publics sur le sujet indiqué",
  ],
  metro: [
    "Straight-line distance to a nearby station, rounded to 10 m",
    "Distance à vol d’oiseau, arrondie à 10 m",
  ],
  curated: [
    "Reviewed diet and keyword matches from menu text",
    "Régime vérifié et mots-clés extraits du menu",
  ],
  product: ["Matched by the published product label", "Photo associée au libellé du produit"],
  gallery: ["Illustrative gallery image only", "Image de la galerie à titre indicatif"],
  caption: ["Matched by the original photo caption", "Photo associée par sa légende originale"],
  linked: ["Photo linked to the dish by editorial review", "Photo associée au plat après examen"],
  visual: ["Visual description from the photo", "Description visuelle tirée de la photo"],
  official: [
    "Restaurant address used to build a Maps search link",
    "Lien de recherche Maps créé à partir de l’adresse du restaurant",
  ],
  schedule: ["Weekly service periods in Montréal time", "Plages horaires à l’heure de Montréal"],
  osm: [
    "OpenStreetMap coordinates linked to this address",
    "Coordonnées OpenStreetMap associées à cette adresse",
  ],
  post: ["Public post selected for context", "Publication publique choisie pour le contexte"],
  lettering: [
    "Side Table lettering based on the restaurant name",
    "Lettrage Side Table basé sur le nom du restaurant",
  ],
  brand: ["Logo linked from the restaurant site", "Logo du site du restaurant"],
  profile: ["Account listed for this restaurant", "Compte associé au restaurant"],
};
const site = (url: string) => new URL(url).hostname.replace(/^www\./, "");
const titleOf = (entry: Entry, fr: boolean) =>
  entry.price.cents === null
    ? fr
      ? "Prix à confirmer"
      : "Price unknown"
    : money(entry.price.cents, fr) + " CAD";
const isDish = (r: Entry) => r.photo?.scope === "dish";
const filters: Record<string, (r: Entry) => boolean> = {
  core: (r) => r.venue.zone === "core",
  downtown: (r) => r.venue.neighbourhood === "Centre-Ville",
  market: (r) => r.collection?.channel === "market",
  delivery: (r) => r.collection?.channel === "delivery",
  approximate: (r) => r.venue.pointQuality === "approximate",
  feedback: (r) => !!r.feedback,
  diet: (r) => r.dish.diet !== "any",
  text: (r) => r.dish.labels.some((l) => l.method === "menu-text"),
  spicy: (r) => r.dish.labels.some((l) => l.key === "spicy"),
  photos: isDish,
  missing: (r) => !isDish(r),
  cross: (r) => r.photo?.branchMatch === "other",
  instagram: (r) => !!r.instagram,
  unknown: (r) => r.price.cents === null,
  review: (r) =>
    !!r.dish.review || !!r.collection?.flag || r.dish.labels.some((l) => l.key === "veggie"),
};
const searchText = (r: Entry) =>
  fold(
    [
      r.venue.name,
      r.venue.neighbourhood,
      r.venue.address,
      r.venue.cuisine,
      r.collection?.group,
      r.dish.name,
      ...r.editorial.copy,
      ...r.dish.tags,
      r.dish.diet,
      ...r.dish.labels.map((l) => l.key),
      r.venue.metro?.name,
      r.venue.zone,
      ...(r.feedback?.copy || []),
      ...(r.photo?.visualTags || []),
      ...(r.photo?.description || []),
      r.photo?.credit,
      r.photo?.picturedAt,
      r.photo?.listing,
      r.instagram?.author,
      ...r.trace.map((e) => site(e.source)),
    ].join(" "),
  );
function FoodImage({ r, fr, large = false }: { r: Entry; fr: boolean; large?: boolean }) {
  const [failed, fail] = useState("");
  const { photo } = r;
  if (!photo || photo.url === failed)
    return (
      <span className="kb-placeholder">
        {photo ? <ImageOff /> : <Utensils />}
        {large &&
          (photo
            ? fr
              ? "Photo indisponible"
              : "Photo unavailable"
            : fr
              ? "Aucune photo du plat"
              : "No dish photo")}
      </span>
    );
  return (
    <img
      loading={large ? "eager" : "lazy"}
      referrerPolicy="no-referrer"
      decoding="async"
      src={photo.url}
      alt={
        large ? (photo.description?.[Number(fr)] ?? (isDish(r) ? r.dish.name : r.venue.name)) : ""
      }
      onError={() => fail(photo.url)}
    />
  );
}
type CatalogEntry = Entry | PlaceEntry;

function PlaceHeader({ place, fr }: { place: PlaceEntry; fr: boolean }) {
  const tr = (en: string, french: string) => (fr ? french : en);
  const v = place.venue;
  const prices = place.menu.flatMap((item) =>
    item.price.cents === null ? [] : [item.price.cents],
  );
  const low = Math.min(...prices),
    high = Math.max(...prices);
  const delivery = place.collection?.channel === "delivery";
  return (
    <div className="kb-place-head">
      <Emblem venue={venues.find((x) => x.id === v.id)!} />
      <div>
        <small>
          {[v.neighbourhood, place.collection?.group, v.cuisine].filter(Boolean).join(" · ")}
        </small>
        <h3>{v.name}</h3>
        <a target="_blank" rel="noreferrer" href={place.maps}>
          <MapPin size={15} />
          {v.address}
          <ArrowUpRight size={13} />
        </a>
        <div className="kb-place-stats">
          {v.metro && (
            <span>
              Métro · {v.metro.name} ~{v.metro.metres} m
            </span>
          )}
          <span>
            {prices.length
              ? money(low, fr) + (low === high ? "" : " – " + money(high, fr)) + " CAD"
              : tr("Prices unconfirmed", "Prix à confirmer")}
            {delivery ? " · Uber Eats" : ""}
          </span>
          {v.pointQuality === "approximate" && (
            <span>{tr("Approximate pin", "Position approximative")}</span>
          )}
        </div>
      </div>
    </div>
  );
}

function PlaceMenu({
  place,
  entries,
  fr,
  inspect,
}: {
  place: PlaceEntry;
  entries: Map<string, Entry>;
  fr: boolean;
  inspect: (item: Entry) => void;
}) {
  const tr = (en: string, french: string) => (fr ? french : en);
  return (
    <div className="kb-place-menu">
      <p>
        {place.collection?.channel === "delivery"
          ? tr(
              "Uber Eats prices may differ from prices on site.",
              "Les prix Uber Eats peuvent différer des prix sur place.",
            )
          : tr(
              "Recorded menu prices before tax and tip.",
              "Prix relevés avant taxes et pourboire.",
            )}
      </p>
      <div>
        {place.menu.map((item) => {
          const dish = entries.get(item.id)!;
          const diet = dish.dish.diet;
          return (
            <button key={item.id} onClick={() => inspect(dish)}>
              <span className="kb-thumb">
                {isDish(dish) ? <FoodImage r={dish} fr={fr} /> : <Utensils size={18} />}
              </span>
              <span>
                <b>{item.name}</b>
                <small>
                  {diet === "vegan"
                    ? tr("Vegan", "Végane")
                    : diet === "vegetarian"
                      ? tr("Vegetarian", "Végétarien")
                      : site(item.source)}
                  {dish.photo?.branchMatch === "other" &&
                    tr(" · Photo from another branch", " · Photo d’une autre adresse")}
                </small>
              </span>
              <strong>
                {item.price.cents == null
                  ? tr("Unknown", "À confirmer")
                  : money(item.price.cents, fr)}
              </strong>
              <ChevronRight size={15} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function valueOf(e: Evidence, r: CatalogEntry, fr: boolean) {
  const tr = (en: string, f: string) => (fr ? f : en);
  const v = r.venue;
  switch (e.key) {
    case "feedback":
      return r.feedback?.subject + " · " + r.feedback?.copy[Number(fr)];
    case "metro":
      return v.metro?.name + " · ~" + v.metro?.metres + " m";
    case "location":
      return v.name + " · " + v.address + ", " + v.neighbourhood;
    case "hours":
      return (
        <span className="kb-hours">
          {Object.entries(v.hours!.weekly).map(([day, slots], i) => (
            <span key={day}>
              <strong>{fr ? ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"][i] : day}</strong>
              {slots.join(" / ") || tr("Closed", "Fermé")}
            </span>
          ))}
        </span>
      );
    case "coordinates":
      return (
        v.point[1] +
        ", " +
        v.point[0] +
        " · " +
        (v.pointQuality === "approximate"
          ? tr("Nearby landmark", "Repère à proximité")
          : v.pointQuality === "building"
            ? tr("Shared building", "Immeuble partagé")
            : v.pointQuality === "address"
              ? tr("Street address", "Adresse")
              : tr("Restaurant pin", "Restaurant")) +
        " · " +
        v.coordinates?.credit
      );
    case "brand":
      if (!v.brand.asset)
        return v.brand.text + tr(" · Custom lettering", " · Lettrage personnalisé");
      return (
        <a href={v.brand.asset} target="_blank" rel="noreferrer">
          {v.name} <ArrowUpRight size={13} />
        </a>
      );
    case "profile":
      return e.locator;
  }
  if (!("dish" in r)) return null;
  const { dish: d, photo: p, instagram: ig } = r;
  switch (e.key) {
    case "menu":
      return (
        e.locator +
        (r.collection?.flag
          ? tr(
              " · Menu lists chicken broth. Vegetarian claim withheld.",
              " · Bouillon de poulet au menu. Mention végétarienne écartée.",
            )
          : "") +
        (d.year ? " · " + tr("Menu URL", "URL du menu") + " " + d.year : "")
      );
    case "price":
      return (
        titleOf(r, fr) +
        (r.price.cents === null ? "" : tr(" · before tax and tip", " · avant taxes et pourboire"))
      );
    case "description":
      return r.editorial.copy[Number(fr)];
    case "classification":
      return [
        d.diet === "any" ? tr("No diet label", "Sans régime indiqué") : d.diet,
        ...d.labels
          .filter((l) => l.method === "menu-text")
          .map((l) => l.key + " (" + l.basis + ")"),
      ].join(" · ");
    case "instagram":
      return (
        "@" +
        ig!.author +
        " · " +
        ig!.published +
        " · " +
        ig!.subject[Number(fr)] +
        " · " +
        (ig!.scope === "dish"
          ? tr("Dish", "Plat")
          : ig!.scope === "brand"
            ? tr("Brand only", "Marque")
            : tr("Past event", "Événement passé"))
      );
    case "photo":
      return [
        p?.listing,
        p?.caption,
        p?.published,
        p?.credit,
        p?.servingVariant &&
          tr("Serving or recipe may differ", "Portion ou recette possiblement différente"),
        p?.picturedAt,
        p?.branchMatch === "other" && tr("Different branch", "Autre adresse"),
      ]
        .filter(Boolean)
        .join(" · ");
    case "visual":
      return [p?.description?.[Number(fr)], ...(p?.visualTags || [])].filter(Boolean).join(" · ");
  }
}
function Citations({
  r,
  fr,
  filter,
}: {
  r: CatalogEntry;
  fr: boolean;
  filter: (url: string) => void;
}) {
  const tr = (en: string, f: string) => (fr ? f : en);
  const [watch, setWatch] = useState(false);
  const groups: [string, Evidence["key"][]][] =
    "menu" in r
      ? [
          [
            tr("Place & hours", "Lieu et horaires"),
            ["location", "hours", "coordinates", "metro", "feedback", "brand", "profile"],
          ],
        ]
      : [
          [tr("Dish & price", "Plat et prix"), ["menu", "price", "description", "classification"]],
          [
            tr("Photography & social", "Photos et réseaux"),
            ["photo", "visual", "instagram", "profile"],
          ],
          [
            tr("Place & hours", "Lieu et horaires"),
            ["location", "hours", "coordinates", "metro", "feedback", "brand"],
          ],
        ];
  return (
    <div className="kb-citations">
      {groups.map(([name, fields]) => (
        <section key={name}>
          <h3>{name}</h3>
          {fields.map((field) => {
            const e = r.trace.find((x) => x.key === field);
            if (!e)
              return field === "photo" || field === "hours" ? (
                <div className="kb-gap" key={field}>
                  <CircleHelp size={14} />
                  {field === "photo"
                    ? tr("No dish photo on file", "Aucune photo du plat")
                    : tr("No published hours recorded", "Aucun horaire consigné")}
                </div>
              ) : null;
            const link =
              e.source +
              (e.key === "menu" && "dish" in r && r.dish.menuPage
                ? "#page=" + r.dish.menuPage
                : "");
            return (
              <div className="kb-cite" key={field}>
                <div className="kb-field">
                  {labels[field][Number(fr)]}
                  <small>{e.checked}</small>
                </div>
                <div className="kb-value">
                  {valueOf(e, r, fr)}
                  <small>
                    {techniques[e.method][Number(fr)]}
                    {e.edited && " · " + e.edited}
                  </small>
                  {field === "photo" && "photo" in r && (
                    <a target="_blank" rel="noreferrer" href={r.photo!.url}>
                      {tr("Original image", "Image originale")} <ArrowUpRight size={13} />
                    </a>
                  )}
                  {field === "instagram" && (
                    <button
                      className="kb-preview"
                      aria-expanded={watch}
                      onClick={() => setWatch(!watch)}
                    >
                      <Clapperboard size={15} />
                      {watch
                        ? tr("Hide post", "Masquer la publication")
                        : tr("Load Instagram post", "Afficher la publication Instagram")}
                    </button>
                  )}
                  {field === "location" && (
                    <a target="_blank" rel="noreferrer" href={r.maps}>
                      {tr(
                        "Search this address on Google Maps",
                        "Chercher cette adresse sur Google Maps",
                      )}{" "}
                      <ArrowUpRight size={13} />
                    </a>
                  )}
                  {field === "coordinates" && (
                    <a target="_blank" rel="noreferrer" href={r.venue.coordinates!.license}>
                      OpenStreetMap © <ArrowUpRight size={13} />
                    </a>
                  )}
                </div>
                <div className="kb-links">
                  <a href={link} target="_blank" rel="noreferrer">
                    {site(e.source)} <ArrowUpRight size={13} />
                  </a>
                  <button
                    title={tr("Filter by this source", "Filtrer par cette source")}
                    aria-label={tr("Records using ", "Fiches utilisant ") + e.source}
                    onClick={() => filter(e.source)}
                  >
                    <ListFilter size={15} />
                  </button>
                </div>
                {field === "instagram" && watch && (
                  <iframe
                    className="kb-embed"
                    title="Instagram"
                    referrerPolicy="no-referrer"
                    src={e.source + "embed/"}
                    height={460}
                  />
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function CollectionTrace({
  r,
  fr,
  e,
  pick,
}: {
  r: CatalogEntry;
  fr: boolean;
  e: Evidence;
  pick: (field: string) => void;
}) {
  const t = (en: string, f: string) => (fr ? f : en);
  const parent = r.trace.find((x) => x.key === e.derivedFrom);
  return (
    <div className="kb-trace">
      <div className="kb-switch">
        {r.trace.map((a) => (
          <button key={a.key} aria-pressed={a === e} onClick={() => pick(a.key)}>
            {labels[a.key][Number(fr)]}
          </button>
        ))}
      </div>
      <ol>
        <li>
          <Globe />
          <div>
            <small>
              01 · {t("Source page", "Page source")} · {e.checked}
            </small>
            <a target="_blank" rel="noreferrer" href={e.source}>
              {e.source} <ArrowUpRight size={13} />
            </a>
            <p>{e.locator}</p>
          </div>
        </li>
        <li>
          <GitFork />
          <div>
            <small>
              02 · {t("Collection & review", "Collecte et révision")}
              {e.edited ? " · " + e.edited : ""}
            </small>
            {techniques[e.method][Number(fr)]}
            {parent && (
              <button onClick={() => pick(parent.key)}>
                {t("Based on", "D’après")} « {labels[parent.key][Number(fr)]} »{" "}
                <ChevronRight size={13} />
              </button>
            )}
            {e.key === "photo" && "photo" in r && (
              <p>
                {r.photo?.scope === "gallery"
                  ? t(
                      "Excluded from dish photo searches.",
                      "Exclue de la recherche de plats en photo.",
                    )
                  : r.photo?.branchMatch === "other"
                    ? t(
                        "The photo comes from a different branch.",
                        "La photo vient d’une autre adresse.",
                      )
                    : r.collection?.channel === "delivery"
                      ? t(
                          "Uber Eats supplied this price. On-site prices can differ.",
                          "Le prix provient d’Uber Eats. Le prix sur place peut varier.",
                        )
                      : t(
                          "The restaurant menu remains the source for prices.",
                          "Le prix vient du menu du restaurant.",
                        )}
              </p>
            )}
          </div>
        </li>
        <li>
          <Database />
          <div>
            <small>03 · {t("Catalog record", "Fiche du catalogue")}</small>
            <code>{r.id}</code>
            <div className="kb-paths">
              {e.fields.map((f) => (
                <code key={f}>{f}</code>
              ))}
            </div>
            <p>{valueOf(e, r, fr)}</p>
            {e.key === "photo" && "photo" in r && (
              <a href={r.photo!.url} target="_blank" rel="noreferrer">
                {t("Open image file", "Ouvrir la photo")} <ArrowUpRight size={14} />
              </a>
            )}
          </div>
        </li>
        <li>
          <CheckCircle2 />
          <div>
            <small>04 · {t("Used in Side Table", "Dans Side Table")}</small>
            {e.key === "brand"
              ? t(
                  "Restaurant emblem on the map and menu.",
                  "Logo du restaurant sur la carte et le menu.",
                )
              : e.key === "price"
                ? t(
                    "Budget checks and menu subtotals use known prices only.",
                    "Seuls les prix connus entrent dans les calculs du budget.",
                  )
                : e.key === "coordinates"
                  ? t(
                      "Approximate restaurant pin and route destination.",
                      "Position approximative du restaurant et destination de l’itinéraire.",
                    )
                  : e.key === "instagram" || e.key === "profile"
                    ? t(
                        "Optional context on the venue page. Social posts never set prices or ingredients.",
                        "Contexte facultatif. Les réseaux sociaux ne déterminent ni les prix ni les ingrédients.",
                      )
                    : e.key === "visual"
                      ? t(
                          "Visual search and image descriptions.",
                          "Recherche visuelle et description de la photo.",
                        )
                      : e.key === "photo"
                        ? t(
                            "Map, gallery and dish details. Images load from the original host.",
                            "Carte, galerie et fiche du plat. Images chargées depuis le site source.",
                          )
                        : e.key === "hours"
                          ? t(
                              "Montréal service hours, excluding exceptions.",
                              "Heures habituelles de Montréal, sauf exceptions.",
                            )
                          : e.key === "description"
                            ? t(
                                "Dish details and concierge answers.",
                                "Fiche du plat et réponses de la conciergerie.",
                              )
                            : t(
                                "Search, recommendations and dish details.",
                                "Recherche, recommandations et fiche du plat.",
                              )}
          </div>
        </li>
      </ol>
      <p className="kb-fine">
        {t(
          "Dates mark catalog checks or edits. This trace describes the curated snapshot. It contains no archive of the original page or request logs.",
          "Les dates indiquent les consultations ou modifications. Cette trace décrit le catalogue sans archiver les pages ni les journaux de requêtes.",
        )}
      </p>
    </div>
  );
}
export function Knowledge({
  initial,
  go,
  fr,
  toggleLanguage,
}: {
  initial: Inspection;
  go: (p: RoutePage) => void;
  fr: boolean;
  toggleLanguage: () => void;
}) {
  const tr = (en: string, f: string) => (fr ? f : en);
  const catalog = useMemo(knowledge, []);
  const { records, places, sources, coverage: c } = catalog;
  const entries = useMemo(() => new Map(records.map((r) => [r.id, r])), [records]);
  const [byPlace, groupByPlace] = useState(!!initial.place);
  const sorted = useMemo(
    () =>
      records
        .map((r) => ({ r, text: searchText(r) }))
        .sort((a, b) => Number(isDish(b.r)) - Number(isDish(a.r))),
    [records],
  );
  const [active, select] = useState(initial.id);
  const [branch, changeBranch] = useState(""),
    [query, search] = useState(""),
    [scope, narrow] = useState(""),
    [source, filter] = useState("");
  const [view, show] = useState<"menu" | "sources" | "trace" | "json">(
    initial.trace !== undefined
      ? "trace"
      : initial.json
        ? "json"
        : initial.place && !initial.evidence
          ? "menu"
          : "sources",
  );
  const [field, pick] = useState(initial.trace || (initial.place ? "location" : "photo"));
  const [directory, showSources] = useState(false),
    [list, showList] = useState(!initial.id && initial.trace === undefined && !initial.json),
    [copied, mark] = useState("");
  const [sourceQuery, searchSources] = useState("");
  const detail = useRef<HTMLElement>(null),
    scroll = useRef<HTMLDivElement>(null);
  const dishMatches = useMemo(() => {
    const tokens = fold(query).split(" ");
    return sorted
      .filter(
        ({ r, text }) =>
          (!branch || r.venue.id === branch) &&
          (!source || r.trace.some((e) => e.source === source)) &&
          (!scope || (filters[scope]?.(r) ?? false)) &&
          tokens.every((w) => text.includes(w)),
      )
      .map(({ r }) => r);
  }, [query, branch, source, scope, sorted]);
  const matches: CatalogEntry[] = useMemo(() => {
    if (!byPlace) return dishMatches;
    const ids = new Set(dishMatches.map((r) => r.venue.id));
    return places
      .filter((p) => ids.has(p.id))
      .sort(
        (a, b) =>
          a.venue.name.localeCompare(b.venue.name, "fr-CA") ||
          a.venue.address.localeCompare(b.venue.address),
      );
  }, [dishMatches, places, byPlace]);
  const missingLink =
    !!active &&
    active === initial.id &&
    !(byPlace ? places : records).some((item) => item.id === active);
  const r: CatalogEntry | undefined = matches.find((item) => item.id === active) ?? matches[0];
  const evidence = r?.trace.find((e) => e.key === field) ?? r?.trace[0];
  const directoryRows = sources.filter((s) =>
    fold(s.url + " " + s.fields.map((f) => labels[f][Number(fr)]).join(" ")).includes(
      fold(sourceQuery),
    ),
  );
  const reset = (url = "") => {
    filter(url);
    search("");
    changeBranch("");
    narrow("");
    select("");
    showSources(false);
    searchSources("");
    showList(true);
  };
  const choose = (item: CatalogEntry) => {
    select(item.id);
    showList(false);
  };
  const switchIndex = (place: boolean, target?: string) => {
    showSources(false);
    if (place !== byPlace) {
      groupByPlace(place);
      show(place ? "menu" : "sources");
      pick(place ? "location" : "photo");
      const related = place ? r?.venue.id : dishMatches.find((d) => d.venue.id === r?.venue.id)?.id;
      select(target ?? (active ? related : "") ?? "");
    }
    showList(!target);
  };
  const inspectDish = (item: Entry) => {
    // Filters select branches, but the place menu includes every recorded dish.
    if (!dishMatches.includes(item)) reset();
    switchIndex(false, item.id);
  };
  const recordUrl = () =>
    pageURL({
      type: "knowledge",
      record: {
        id: r.id,
        place: byPlace,
        evidence: view === "sources",
        trace: view === "trace" ? evidence.key : undefined,
        json: view === "json",
      },
    });
  const copyLink = async () => {
    const url = recordUrl();
    try {
      await navigator.clipboard.writeText(url.href);
      mark(r.id);
    } catch {
      window.prompt(tr("Copy record link", "Copier le lien"), url.href);
    }
  };
  useEffect(() => {
    if (missingLink || !/^https?:$/.test(location.protocol)) return;
    const url =
      r && (active || view !== (byPlace ? "menu" : "sources"))
        ? recordUrl()
        : pageURL({ type: "knowledge", record: { id: "", place: byPlace } });
    url.hash = location.hash;
    history.replaceState(history.state, "", url.href);
  }, [r?.id, field, view, active, byPlace, missingLink]);
  useEffect(() => {
    if (detail.current) detail.current.scrollTop = 0;
  }, [r?.id, view]);
  useEffect(() => {
    mark("");
  }, [r?.id, view, field]);
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0;
  }, [query, branch, source, scope, directory, sourceQuery, byPlace]);
  useEffect(() => {
    if (active && !list && !directory)
      scroll.current
        ?.querySelector<HTMLElement>('[aria-pressed="true"]')
        ?.scrollIntoView?.({ block: "nearest" });
  }, [active, list, directory, byPlace]);
  useEffect(() => {
    if (!copied) return;
    const id = setTimeout(() => mark(""), 1800);
    return () => clearTimeout(id);
  }, [copied]);
  const rowLabel = (x: Entry) =>
    x.venue.name +
    " · " +
    (x.venue.id === "union"
      ? "Union"
      : x.venue.id === "drummond"
        ? "Drummond"
        : x.venue.neighbourhood);
  const title = tr("Knowledge base", "Base de connaissances");
  const summary = byPlace
    ? matches.length === 1
      ? tr("Place", "Lieu")
      : tr("Places", "Lieux")
    : matches.length === 1
      ? tr("Menu record", "Fiche du menu")
      : tr("Menu records", "Fiches du menu");
  return (
    <main className={"kb" + (list || missingLink || !r ? " kb-listing" : "")} aria-label={title}>
      <WorkNav active="knowledge" go={go} fr={fr} />
      <div className="kb-top">
        <div className="kb-title">
          <span>
            <BookOpen size={22} />
          </span>
          <div>
            <small>SIDE TABLE · MONTRÉAL</small>
            <h2>{title}</h2>
          </div>
        </div>
        <div className="kb-totals">
          {[
            [c.branches, tr("Listings", "Lieux")],
            [c.entries, tr("Menu entries", "Fiches")],
            [c.dishPhotos, tr("Dish photos", "Photos de plats")],
            [c.sources, tr("Source pages", "Pages sources")],
          ].map(([n, l]) => (
            <span key={l}>
              <b>{n}</b>
              {l}
            </span>
          ))}
        </div>
        <button className="kb-locale" onClick={toggleLanguage}>
          {fr ? "EN" : "FR"}
        </button>
        <button
          className="kb-export"
          onClick={exportCatalog}
          title={tr("Export catalog", "Exporter le catalogue")}
        >
          <Download size={16} />
          <span>{tr("Export JSON", "Exporter JSON")}</span>
        </button>
      </div>
      <div className="kb-body">
        <div className="kb-aside">
          <div className="kb-index">
            <button aria-pressed={!directory && !byPlace} onClick={() => switchIndex(false)}>
              <Utensils size={15} />
              {tr("Dishes", "Plats")}
            </button>
            <button aria-pressed={!directory && byPlace} onClick={() => switchIndex(true)}>
              <MapPin size={15} />
              {tr("Places", "Lieux")}
            </button>
            <button aria-pressed={directory} onClick={() => showSources(true)}>
              <Globe size={15} />
              {tr("Sources", "Sources")}
            </button>
          </div>
          <div className="kb-filters">
            <label>
              <Search size={16} />
              <input
                type="search"
                aria-label={
                  directory
                    ? tr("Search sources", "Chercher une source")
                    : byPlace
                      ? tr("Search places", "Chercher un lieu")
                      : tr("Search catalog", "Chercher dans le catalogue")
                }
                placeholder={
                  directory
                    ? tr("Domain or field…", "Site ou champ…")
                    : byPlace
                      ? tr("Place, street, cuisine, dish…", "Lieu, rue, cuisine, plat…")
                      : tr("Dish, restaurant, ingredient…", "Plat, restaurant, ingrédient…")
                }
                value={directory ? sourceQuery : query}
                onChange={(e) =>
                  directory ? searchSources(e.target.value) : search(e.target.value)
                }
              />
            </label>
            {!directory && (
              <>
                <div className="kb-dropdowns">
                  <select
                    value={branch}
                    aria-label={tr("Filter location", "Filtrer par adresse")}
                    onChange={(e) => changeBranch(e.target.value)}
                  >
                    <option value="">{tr("All locations", "Toutes les adresses")}</option>
                    {[...venues]
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} · {v.area} · {v.address}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label={tr("Filter evidence", "Filtrer les sources")}
                    value={scope}
                    onChange={(e) => narrow(e.target.value)}
                  >
                    <option value="">{tr("All records", "Toutes les fiches")}</option>
                    <option value="core">{tr("Downtown core", "Cœur du centre-ville")}</option>
                    <option value="feedback">{tr("Diner feedback", "Avis clients")}</option>
                    <option value="diet">
                      {tr("Vegetarian or vegan", "Végétarien ou végane")}
                    </option>
                    <option value="text">
                      {tr("Automatic menu labels", "Étiquettes automatiques")}
                    </option>
                    <option value="spicy">{tr("Spicy on menu", "Épicé au menu")}</option>
                    <option value="downtown">{tr("Downtown", "Centre-ville")}</option>
                    <option value="market">{tr("Food halls", "Halles gourmandes")}</option>
                    <option value="delivery">{tr("Delivery listings", "Livraison")}</option>
                    <option value="approximate">
                      {tr("Approximate pins", "Emplacements approximatifs")}
                    </option>
                    <option value="photos">{tr("Dish photos", "Photos de plats")}</option>
                    <option value="missing">{tr("No dish photo", "Sans photo du plat")}</option>
                    <option value="cross">{tr("Other branch", "Autre adresse")}</option>
                    <option value="instagram">
                      {tr("Instagram posts", "Publications Instagram")}
                    </option>
                    <option value="unknown">{tr("Unknown price", "Prix inconnu")}</option>
                    <option value="review">{tr("Needs review", "À vérifier")}</option>
                  </select>
                </div>
                {source && (
                  <button className="kb-source-chip" onClick={() => filter("")} title={source}>
                    <span>
                      {site(source)} · {source.split("/").filter(Boolean).pop()}
                    </span>
                    <X size={13} />
                  </button>
                )}
              </>
            )}
          </div>
          {missingLink && (
            <p className="kb-flag" role="status">
              <CircleHelp size={14} />
              {tr(
                "Linked record unavailable. Choose another record.",
                "Fiche introuvable. Choisissez une autre fiche.",
              )}
            </p>
          )}
          <div className="kb-count">
            <span aria-live="polite">
              {directory
                ? directoryRows.length +
                  " " +
                  (directoryRows.length === 1
                    ? tr("source page", "page source")
                    : tr("source pages", "pages sources"))
                : matches.length + " " + summary}
            </span>
            {!directory && (branch || query || scope || source) ? (
              <button onClick={() => reset()}>{tr("Clear filters", "Effacer")}</button>
            ) : (
              <span>
                {!directory && !byPlace && (
                  <>
                    <Camera size={13} /> {c.photographed}
                  </>
                )}
              </span>
            )}
          </div>
          <div className="kb-scroll" ref={scroll}>
            {directory
              ? directoryRows.map((s) => (
                  <button
                    className="kb-provider"
                    key={s.url}
                    onClick={() => {
                      switchIndex(false);
                      reset(s.url);
                    }}
                  >
                    <Globe size={17} />
                    <span>
                      <b>{s.domain}</b>
                      <small>{decodeURI(new URL(s.url).pathname)}</small>
                      <em>
                        {s.records.length} · {s.fields.map((f) => labels[f][Number(fr)]).join(", ")}
                      </em>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))
              : matches.map((item) => (
                  <button
                    key={item.id}
                    aria-pressed={r === item}
                    className="kb-row"
                    onClick={() => choose(item)}
                  >
                    {"menu" in item ? (
                      <>
                        <Emblem venue={venues.find((v) => v.id === item.id)!} />
                        <span>
                          <b>{item.venue.name}</b>
                          <small title={item.venue.address}>{item.venue.address}</small>
                          <small>
                            {item.venue.neighbourhood} · {item.menu.length}{" "}
                            {item.menu.length === 1 ? tr("dish", "plat") : tr("dishes", "plats")}
                          </small>
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="kb-thumb">
                          {isDish(item) ? <FoodImage r={item} fr={fr} /> : <ImageOff size={17} />}
                        </span>
                        <span>
                          <b>{item.dish.name}</b>
                          <small>{rowLabel(item)}</small>
                        </span>
                      </>
                    )}
                    <ChevronRight size={15} />
                  </button>
                ))}
            {(directory ? !directoryRows.length : !matches.length) && (
              <div className="kb-empty">
                {tr("No matching records.", "Aucune fiche trouvée.")}
                <button onClick={() => reset()}>
                  {byPlace
                    ? tr("Show all places", "Afficher tous les lieux")
                    : tr("Show all dishes", "Afficher tous les plats")}
                </button>
              </div>
            )}
          </div>
          <CatalogAccess version={catalog.version} fr={fr} />
        </div>
        {r && !missingLink ? (
          <section className="kb-detail" ref={detail}>
            <button className="kb-compact" onClick={() => showList(true)}>
              <ArrowLeft size={16} />
              {tr("Browse records", "Parcourir les fiches")}
            </button>
            {"menu" in r ? (
              <PlaceHeader place={r} fr={fr} />
            ) : (
              <>
                <div className="kb-hero" key={"hero-" + r.id}>
                  <div className="kb-image">
                    <FoodImage r={r} fr={fr} large />
                    {r.photo && (
                      <a target="_blank" rel="noreferrer" href={r.photo.source}>
                        <Camera size={13} />
                        {!isDish(r)
                          ? tr("Gallery only", "Galerie")
                          : r.photo.branchMatch === "other"
                            ? tr("Other branch", "Autre adresse")
                            : tr("Dish photo", "Photo du plat")}{" "}
                        · {r.photo.picturedAt || r.photo.credit} <ArrowUpRight size={12} />
                      </a>
                    )}
                  </div>
                  <div className="kb-intro">
                    <button
                      className="kb-parent"
                      onClick={() => switchIndex(true, r.venue.id)}
                      title={tr("View place record", "Voir la fiche du lieu")}
                    >
                      <MapPin size={13} />
                      {rowLabel(r)}
                      <ChevronRight size={14} />
                    </button>
                    <h3>{r.dish.name}</h3>
                    <p>{r.editorial.copy[Number(fr)]}</p>
                    <div>
                      <strong>{titleOf(r, fr)}</strong>
                      <span>{r.venue.cuisine}</span>
                      {r.dish.diet !== "any" && (
                        <span>
                          {r.dish.diet === "vegan"
                            ? tr("Vegan", "Végane")
                            : tr("Vegetarian", "Végétarien")}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                {r.photo?.published && (
                  <p className="kb-flag">
                    <Camera size={15} />
                    {tr("Archive photo", "Photo d’archives")} · {r.photo.credit} ·{" "}
                    {r.photo.published}
                  </p>
                )}
                {r.photo?.servingVariant && (
                  <p className="kb-flag">
                    <Camera size={15} />
                    {tr("Pictured as", "Photo publiée sous le nom")} « {r.photo.listing} ».{" "}
                    {tr("Serving or recipe may differ.", "La portion ou la recette peut varier.")}
                  </p>
                )}
                {r.dish.review && (
                  <p className="kb-flag">
                    <CircleHelp size={15} />
                    {r.dish.review === "historical"
                      ? tr(
                          "Historical menu from 2022. Confirm prices and branch availability.",
                          "Menu de 2022. Vérifiez les prix et la disponibilité à cette adresse.",
                        )
                      : tr(
                          "The saved menu link now leads to a general page. Recheck prices with the restaurant.",
                          "Le lien du menu mène à une page générale. Vérifiez les prix auprès du restaurant.",
                        )}
                  </p>
                )}
              </>
            )}
            <RecordInfo
              key={r.id}
              r={r}
              fr={fr}
              selectField={(field) => {
                pick(field);
                show("trace");
                requestAnimationFrame(() =>
                  detail.current?.querySelector(".kb-tabs")?.scrollIntoView?.({ block: "start" }),
                );
              }}
            />
            <div className="kb-tabs">
              {"menu" in r && (
                <button aria-pressed={view === "menu"} onClick={() => show("menu")}>
                  <Utensils size={15} />
                  {tr("Menu", "Menu")} <b>{r.menu.length}</b>
                </button>
              )}
              <button aria-pressed={view === "sources"} onClick={() => show("sources")}>
                <FileText size={15} />
                {tr("Evidence", "Preuves")} <b>{r.trace.length}</b>
              </button>
              <button aria-pressed={view === "trace"} onClick={() => show("trace")}>
                <GitFork size={16} />
                {tr("Collection trace", "Traçabilité")}
              </button>
              <button aria-pressed={view === "json"} onClick={() => show("json")}>
                <Code2 size={16} />
                JSON
              </button>
              <button
                onClick={copyLink}
                title={tr("Copy record link", "Copier le lien")}
                aria-label={tr("Copy record link", "Copier le lien")}
              >
                {copied === r.id ? <Check size={16} /> : <Link2 size={16} />}
              </button>
            </div>
            {view === "menu" && "menu" in r ? (
              <PlaceMenu place={r} fr={fr} entries={entries} inspect={inspectDish} />
            ) : view === "json" ? (
              <>
                <div className="json-copy">
                  application/json{" "}
                  <CopyValue
                    value={JSON.stringify(r, null, 2)}
                    title={tr("Copy JSON", "Copier JSON")}
                  />
                </div>
                <pre className="kb-json">{JSON.stringify(r, null, 2)}</pre>
              </>
            ) : view === "trace" ? (
              <CollectionTrace r={r} fr={fr} e={evidence} pick={pick} />
            ) : (
              <Citations key={"citations-" + r.id} r={r} fr={fr} filter={reset} />
            )}
          </section>
        ) : (
          <div className="kb-empty">
            <Search size={33} />
            {missingLink
              ? tr(
                  "Choose a record to view its evidence.",
                  "Choisissez une fiche pour consulter ses sources.",
                )
              : tr("No results for this combination.", "Aucun résultat pour cette sélection.")}
          </div>
        )}
      </div>
    </main>
  );
}
