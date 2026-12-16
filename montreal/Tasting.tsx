import { nearbyMetro } from "../src/montreal/centre";
import { vocabulary, guestNote } from "../src/montreal/insights";
import {
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  ExternalLink,
  Clock3,
  MapPin,
  ArrowUpNarrowWide,
  Images,
  LayoutGrid,
  Check,
  BookOpen,
  Leaf,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { type Venue, type Dish, money } from "../src/montreal/catalog";
import { budgetLabel, type Table, type Match } from "../src/montreal/planner";
import { provenance } from "../src/montreal/knowledge";
import { serviceHours } from "../src/montreal/hours";
import { Emblem } from "./Emblem";
import { DishGallery, DishSketch } from "./DishGallery";
import { VoiceBar } from "./Conversation";
import type { MenuOrder, PlatePin } from "../src/montreal/selection";
import { Photo } from "./Map";
import { Spirit } from "./Spirit";
import type { useVoice } from "./live";
import { Portrait } from "./Atlas";

type Props = {
  fr: boolean;
  venue: Venue;
  table: Table;
  speaker: number;
  speakAs: (n: number) => void;
  dish?: Dish;
  menu: Dish[];
  menuOrder: MenuOrder;
  preferred: Dish[];
  match?: Match;
  close: () => void;
  select: (dish: Dish) => void;
  send: (value: string) => string;
  prompt: string;
  voice: ReturnType<typeof useVoice>;
  live: boolean;
  order: ReactNode;
  sources: ReactNode;
  save: () => void;
  saved: boolean;
  tour: boolean;
  picked: (PlatePin | undefined)[];
  pinDish: () => void;
  readyToConfirm: boolean;
  fillPicks: () => void;
  confirm: () => void;
  review: () => void;
  directions: string;
  openEvidence: boolean;
  canUndo: boolean;
  reset: () => void;
};
export function Tasting({
  fr,
  venue,
  table,
  speaker,
  speakAs,
  dish,
  menu,
  menuOrder,
  preferred,
  match,
  close,
  select,
  send,
  prompt,
  voice,
  live,
  order,
  sources,
  save,
  saved,
  tour,
  picked,
  pinDish,
  readyToConfirm,
  fillPicks,
  confirm,
  review,
  directions,
  openEvidence,
  canUndo,
  reset,
}: Props) {
  const tr = (a: string, b: string) => (fr ? b : a);
  const dialog = useRef<HTMLDialogElement>(null),
    body = useRef<HTMLDivElement>(null),
    extras = useRef<HTMLDetailsElement>(null),
    feature = useRef<HTMLDivElement>(null),
    board = useRef<HTMLElement>(null);
  const [words, setWords] = useState("");
  const timing = serviceHours(venue.id, fr, table.time);
  const record = dish && provenance(venue, dish);
  const metro = nearbyMetro(venue),
    feedback = guestNote(venue, dish);
  const primary = dish && dish.photo;
  const position = dish ? menu.indexOf(dish) : -1;
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const peers = menu.filter((d) => d !== dish);
  const photos = peers.filter((d) => d.photo);
  const more = photos.length ? photos.slice(0, 4) : peers.slice(0, 2);
  function advance(step: number) {
    if (menu.length) select(menu[(position + step + menu.length) % menu.length]);
  }
  useLayoutEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function choose(d: Dish) {
    select(d);
    body.current?.scrollTo?.({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
    feature.current?.scrollTo?.({ top: 0 });
  }
  useEffect(() => {
    if (feature.current) feature.current.scrollTop = 0;
    if (!dish && body.current) body.current.scrollTop = 0;
  }, [dish]);
  useEffect(() => {
    // Keep the grid in view when a spoken request shortens a long menu on mobile.
    if (
      board.current &&
      body.current &&
      board.current.getBoundingClientRect().top < body.current.getBoundingClientRect().top
    )
      board.current.scrollIntoView?.({ block: "start" });
  }, [menu.length, menuOrder]);
  useEffect(() => {
    if (openEvidence && extras.current) {
      extras.current.open = true;
      extras.current.scrollIntoView?.({ block: "nearest" });
    }
  }, [openEvidence, dish]);
  const moneyLabel = (d: Dish) =>
    d.cents == null ? tr("Price unknown", "Prix à confirmer") : money(d.cents, fr);
  const stamp = record?.photo?.scope === "dish" ? record.photo : null;
  const active = table.people[speaker];
  const previous = menu.find((d) => d.name === picked[speaker]?.dish && d.name !== dish?.name);
  const filters = [
    active?.diet === "vegan" && tr("Vegan", "Végane"),
    active?.diet === "vegetarian" && tr("Vegetarian", "Végétarien"),
    active?.wish || table.q,
    typeof menuOrder === "object" && menuOrder.first + tr(" first", " en premier"),
    budgetLabel(table, fr),
    table.avoid && tr("Without ", "Sans ") + table.avoid,
  ].filter(Boolean);
  return (
    <dialog
      aria-label={venue.name}
      className="tasting"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement) return;
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          advance(e.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="tasting-sky" aria-hidden="true">
        {Array.from({ length: 27 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 67) % 99) + "%",
              top: ((i * i * 17) % 94) + "%",
              animationDelay: -(i % 11) + "s",
            }}
          />
        ))}
      </div>
      <div className="tasting-shell">
        <div className="tasting-top modal-head">
          <button onClick={close} className="to-map">
            <ArrowLeft size={16} />
            {tr("Back to map", "Carte")}
          </button>
          <div className="tasting-id">
            <Emblem venue={venue} />
            <div>
              <small>
                {venue.collected?.group ?? venue.area} · {venue.cuisine}
              </small>
              <h2>{venue.name}</h2>
            </div>
          </div>
          <div className="tasting-tools">
            <a aria-label="Menu" href={venue.url} rel="noreferrer" target="_blank">
              <BookOpen size={15} />
              <span>Menu</span>
            </a>
            <button onClick={save} disabled={!dish} aria-label={tr("Save dish", "Enregistrer")}>
              <Heart size={18} fill={saved ? "currentColor" : "none"} />
            </button>
          </div>
        </div>
        <div className={"tasting-body" + (dish ? "" : " no-results")} ref={body}>
          <div className="venue-facts">
            <a className="address" href={directions} target="_blank" rel="noreferrer">
              <MapPin size={13} />
              {venue.address}{" "}
              {venue.collected?.position === "approximate" &&
                tr(" · Approx. pin", " · Point approx.")}{" "}
              {venue.collected?.position === "building" && tr(" · Building", " · Immeuble")}
              <ArrowUpRight size={13} />
            </a>
            {metro && (
              <a
                className="metro-link"
                target="_blank"
                rel="noreferrer"
                href={metro.source}
                title={tr("Straight-line estimate", "Distance à vol d’oiseau")}
              >
                Métro {metro.name} · ~{metro.metres} m
              </a>
            )}
            <span className="schedule">
              <Clock3 size={13} />
              {timing?.description ?? tr("Hours unconfirmed", "Horaire à confirmer")}
            </span>
            {venue.reservation && (
              <a target="_blank" rel="noreferrer" href={venue.reservation}>
                {tr("Reservations", "Réservations")} <ArrowUpRight size={13} />
              </a>
            )}
          </div>
          <div className="tasting-feature" ref={feature}>
            <div className="tasting-journey">
              {dish && record && match ? (
                <>
                  <div
                    className={"plating" + (!more.length ? " single" : "")}
                    onTouchStart={({ touches }) => {
                      swipe.current =
                        touches.length === 1
                          ? { x: touches[0].clientX, y: touches[0].clientY }
                          : null;
                    }}
                    onTouchEnd={({ changedTouches }) => {
                      const from = swipe.current;
                      swipe.current = null;
                      if (!from || !changedTouches.length) return;
                      const dx = changedTouches[0].clientX - from.x;
                      if (
                        Math.abs(dx) >
                        Math.max(48, 1.5 * Math.abs(changedTouches[0].clientY - from.y))
                      )
                        advance(dx < 0 ? 1 : -1);
                    }}
                  >
                    <div className="stardust" aria-hidden="true">
                      <b />
                      <b />
                      <b />
                    </div>
                    <div className="tasting-plate" key={dish.name}>
                      {primary ? (
                        <Photo fr={fr} dish={dish} venue={venue} />
                      ) : (
                        <span className="plate-sketch">
                          <DishSketch dish={dish} />
                          <small>{tr("No dish photo", "Photo non disponible")}</small>
                        </span>
                      )}
                    </div>
                    {more.map((other, i) => (
                      <button
                        className={"satellite-dish dish-" + i}
                        key={other.name}
                        style={{ "--delay": i * 70 + "ms" } as CSSProperties}
                        onClick={() => select(other)}
                        aria-label={other.name}
                      >
                        {other.photo ? (
                          <Photo fr={fr} dish={other} venue={venue} />
                        ) : (
                          <span className="plate-sketch">
                            <DishSketch dish={other} />
                          </span>
                        )}
                        <span className="wing-name">{other.name}</span>
                      </button>
                    ))}
                    {stamp && (
                      <a className="source" href={stamp.source} rel="noreferrer" target="_blank">
                        {stamp.branchMatch === "other"
                          ? tr("Other branch", "Autre adresse")
                          : stamp.published
                            ? stamp.published.slice(0, 4)
                            : tr("Photo", "Photo")}{" "}
                        · {stamp.picturedAt || stamp.credit} <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                  <div className="tasting-copy">
                    <div className="course-kicker">
                      <Sparkles size={14} />
                      {tr("For ", "Pour ")}
                      {active?.name || tr("you", "vous")}
                    </div>
                    <div className="course-description" key={dish.name} aria-live="polite">
                      <h3>{dish.name}</h3>
                      <div className="course-price">
                        {moneyLabel(dish)}
                        {dish.cents !== null && <small>CAD</small>}
                        {dish.diet !== "any" && (
                          <span>
                            <Leaf size={13} />
                            {dish.diet === "vegan"
                              ? tr("Vegan", "Végane")
                              : tr("Vegetarian", "Végétarien")}
                          </span>
                        )}
                      </div>
                      <p>{record.editorial.copy[Number(fr)]}</p>
                      <div className="dish-signals">
                        {record.dish.labels
                          .filter((l) => l.method === "menu-text")
                          .map((l) => (
                            <span
                              key={l.key}
                              data-tag={l.key}
                              title={tr("Menu wording · ", "Texte du menu · ") + l.basis}
                            >
                              {vocabulary[l.key][Number(fr)]}
                            </span>
                          ))}
                      </div>
                      {record.collection?.channel === "delivery" && (
                        <small>
                          {tr(
                            "Uber Eats price · May differ on site",
                            "Prix Uber Eats · Peut varier sur place",
                          )}
                        </small>
                      )}
                      {record.collection?.flag && (
                        <small>
                          {tr(
                            "Menu lists chicken broth. The photo label conflicts with the ingredients.",
                            "Le menu indique du bouillon de poulet, contrairement à la légende.",
                          )}
                        </small>
                      )}
                      {record.dish.review && (
                        <small>
                          {record.dish.review === "historical"
                            ? tr("2022 menu · Verify before ordering", "Menu de 2022 · À vérifier")
                            : tr(
                                "Menu link changed · Verify the price",
                                "Lien modifié · Vérifier le prix",
                              )}
                        </small>
                      )}
                      {stamp?.servingVariant && (
                        <small>
                          {tr("Serving shown may differ.", "La portion illustrée peut varier.")}
                        </small>
                      )}
                      {table.time && timing && !timing.within && (
                        <small>
                          {tr("Outside regular hours at ", "Hors des heures habituelles à ")}
                          {table.time}
                        </small>
                      )}
                    </div>
                    {table.people.length > 1 && active && (
                      <div className="plate-choices">
                        <button
                          className="pin-course"
                          aria-pressed={picked[speaker]?.dish === dish.name}
                          onClick={pinDish}
                        >
                          <Check size={15} />
                          {picked[speaker]?.dish === dish.name
                            ? tr("Picked for ", "Choisi pour ")
                            : tr("Pick for ", "Choisir pour ")}
                          {active.name === "You"
                            ? tr("me", "moi")
                            : fr
                              ? active.name.replace(/^Guest (\d+)$/, "Invité $1")
                              : active.name}
                        </button>
                        <span role="status">
                          {picked.filter(Boolean).length} / {table.people.length}{" "}
                          {tr("picked", "choisis")}
                        </span>
                      </div>
                    )}
                    <div className="tasting-actions">
                      {readyToConfirm ? (
                        <button className="cta" onClick={confirm}>
                          {tr("Choose this table", "Choisir cette table")}
                          <Check size={16} />
                        </button>
                      ) : (
                        <button
                          className="fill-picks"
                          onClick={() => (previous ? choose(previous) : fillPicks())}
                        >
                          {previous
                            ? tr("Back to my pick", "Revoir mon choix")
                            : tr("Use suggested dishes", "Utiliser les suggestions")}
                        </button>
                      )}
                      {menu.length > 1 && (
                        <>
                          <button
                            onClick={() => advance(-1)}
                            aria-label={tr("Previous dish", "Plat précédent")}
                          >
                            <ChevronLeft size={17} />
                          </button>
                          <button
                            onClick={() => advance(1)}
                            aria-label={tr("Next dish", "Plat suivant")}
                          >
                            <ChevronRight size={17} />
                          </button>
                        </>
                      )}
                    </div>
                    {feedback && (
                      <a
                        className="guest-note"
                        href={feedback.source}
                        rel="noreferrer"
                        target="_blank"
                      >
                        <b>
                          {feedback.scope === "hall"
                            ? feedback.subject + " · "
                            : tr("Diners · ", "Avis · ")}
                          {new URL(feedback.source).hostname.replace(/^www\./, "")}{" "}
                          <ArrowUpRight size={12} />
                        </b>{" "}
                        {feedback.copy[Number(fr)]}
                      </a>
                    )}
                    <div className="course-links">
                      <button
                        className="jump-menu"
                        onClick={() => board.current?.scrollIntoView?.({ block: "start" })}
                      >
                        <LayoutGrid size={14} />
                        {tr("View dishes", "Voir les plats")}
                      </button>
                      <button
                        onClick={() => {
                          if (extras.current) {
                            extras.current.open = true;
                            extras.current.scrollIntoView?.({ block: "start" });
                          }
                        }}
                      >
                        {tr("Sources & table", "Sources et table")} <ArrowUpRight size={13} />
                      </button>
                      <span>{tr("Before tax & tip", "Avant taxes et pourboire")}</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="no-course">
                  <Sparkles />
                  <h3>
                    {table.warning
                      ? tr("Let’s check your restrictions.", "Vérifions vos restrictions.")
                      : tr("No dish here fits yet.", "Aucun plat ne convient.")}
                  </h3>
                  <p>
                    {table.warning
                      ? tr(
                          "Suggestions are paused until you review the notes.",
                          "Les suggestions sont en pause.",
                        )
                      : tr("We’re still at ", "Toujours chez ") +
                        venue.name +
                        ". " +
                        tr(
                          "Try another request or undo the menu filters.",
                          "Essayez une autre demande ou annulez les filtres.",
                        )}
                  </p>
                  <div>
                    {canUndo && !table.warning && (
                      <button onClick={reset}>
                        <RotateCcw size={15} />
                        {tr("Undo last filter", "Annuler les filtres")}
                      </button>
                    )}
                    <button onClick={review}>{tr("Edit notes", "Modifier les notes")}</button>
                    <button onClick={close}>{tr("Other places", "Autres adresses")}</button>
                  </div>
                </div>
              )}
            </div>
            {dish && (
              <details className="tasting-evidence" ref={extras} open={openEvidence || undefined}>
                <summary>
                  {tr("Table, sources & directions", "Table, sources et itinéraires")}
                  <span>{match?.total != null && money(match.total, fr) + " CAD"}</span>
                </summary>
                {order}
                {sources}
                <p className="fine">
                  {tr(
                    "Menu snapshots in CAD. Confirm prices, opening hours and dietary requirements with the restaurant.",
                    "Menus en dollars canadiens. Confirmez prix, horaires et exigences alimentaires avec le restaurant.",
                  )}
                </p>
              </details>
            )}
          </div>
          <section className="menu-board" ref={board} aria-label={tr("Dishes", "Plats")}>
            <div className="course-tools">
              <h3>{tr("On the menu", "Au menu")}</h3>
              {table.people.length > 1 && (
                <div className="course-guests">
                  {table.people.map((p, i) => (
                    <button
                      key={i}
                      onClick={() => speakAs(i)}
                      aria-pressed={speaker === i}
                      aria-label={tr("Browse for ", "Voir pour ") + p.name}
                      title={p.name + (picked[i] ? " · " + picked[i]?.dish : "")}
                    >
                      <Portrait name={p.name} i={p.avatar ?? i} />
                      {picked[i] && <Check size={12} />}
                    </button>
                  ))}
                </div>
              )}
              {!table.warning && (
                <>
                  {canUndo && !!menu.length && (
                    <button
                      className="undo-menu"
                      onClick={reset}
                      aria-label={tr("Undo last filter", "Annuler le dernier filtre")}
                      title={tr("Undo", "Annuler")}
                    >
                      <RotateCcw size={15} />
                    </button>
                  )}
                  {(table.photosOnly ||
                    (venue.menu.some((d) => d.photo) && venue.menu.some((d) => !d.photo))) && (
                    <button
                      aria-pressed={!!table.photosOnly}
                      onClick={() =>
                        send(table.photosOnly ? "include unphotographed" : "photos only")
                      }
                    >
                      <Images size={15} />
                      {tr("Photos only", "Avec photo")}
                    </button>
                  )}
                  {venue.menu.some((d) => d.cents !== null) && (
                    <button
                      aria-pressed={menuOrder === "price"}
                      onClick={() => send(menuOrder === "price" ? "recommended" : "cheapest first")}
                    >
                      <ArrowUpNarrowWide size={15} />
                      {tr("Price", "Prix")}
                    </button>
                  )}
                </>
              )}
            </div>
            {!!filters.length && <div className="gallery-filters">{filters.join(" · ")}</div>}
            {!!menu.length && (
              <DishGallery
                preferred={preferred}
                venue={venue}
                fr={fr}
                menu={menu}
                selected={dish}
                choose={choose}
              />
            )}
          </section>
        </div>
        <div className="tasting-footer">
          {live && voice.state !== "off" ? (
            <VoiceBar voice={voice} fr={fr} menu send={send} tour={tour} />
          ) : (
            <>
              <p role="status">
                {voice.caption ||
                  prompt ||
                  tr("What would you like to try here?", "Qu’aimeriez-vous essayer ici ?")}
              </p>
              <form
                className="course-ask"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (words.trim()) {
                    send(words);
                    setWords("");
                  }
                }}
              >
                <Spirit voice={voice} fr={fr} locked={false} />
                <input
                  aria-label={tr("Ask about this menu", "Question sur le menu")}
                  maxLength={450}
                  placeholder={
                    voice.state !== "off"
                      ? tr("I’m listening…", "Je vous écoute…")
                      : tr("Try “vegetarian under $25”", "Essayez « végétarien à moins de 25 $ »")
                  }
                  value={words}
                  onChange={(e) => setWords(e.target.value)}
                />
                <button
                  className="course-send"
                  aria-label={tr("Send menu request", "Envoyer")}
                  disabled={!words.trim()}
                >
                  <ArrowUp size={18} />
                </button>
              </form>
              {voice.state !== "off" && !live && (
                <label>
                  <input
                    type="checkbox"
                    checked={voice.handsFree}
                    onChange={(e) => voice.enableHandsFree(e.target.checked)}
                  />
                  {tr("Listen for follow-ups", "Écouter mes réponses")}
                </label>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
