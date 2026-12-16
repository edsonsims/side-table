import { voiceGuide } from "../src/montreal/guide";
import { placeRequest, spokenMap } from "../src/montreal/spokenMap";
import { applyDinerAction } from "../src/montreal/session";
import {
  centre,
  stations,
  streets as downtownStreets,
  nearbyMetro,
  metroFilter,
  centralArea,
} from "../src/montreal/centre";
import {
  acrossRestaurants,
  comparisonRequest,
  metroRequest,
  plateDirection,
  unsupportedStop,
} from "../src/montreal/mapRequests";
import { guestNote, labelsFor } from "../src/montreal/insights";
import { useEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  List,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  MapPin,
  Mic,
  Minus,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  UsersRound,
  X,
  Share2,
  NotebookPen,
  Leaf,
  Heart,
  Utensils,
  Navigation,
  Link2,
} from "lucide-react";
import {
  origins,
  applyUpdate,
  venues,
  money,
  photos,
  type Dish,
  type Mode,
  type Diet,
} from "../src/montreal/catalog";
import {
  budgetLabel,
  empty,
  example,
  guest,
  interpret,
  rank,
  routeKey,
  answer,
  nextQuestion,
  copyTable,
  resize,
  tint,
  searchMenu,
  fold,
  type Table,
  type Trips,
  type Match,
} from "../src/montreal/planner";
import { fresh, snapshotSchema, type Snapshot, type Action } from "../src/montreal/session";
import {
  supportsDictation,
  useServices,
  useVoice,
  useTable,
  localWrite,
  localRead,
  arrival,
} from "./live";
import { Portrait } from "./Atlas";
import { CityMap, Photo, modes } from "./Map";
import { Sources } from "./Sources";
import { serviceHours } from "../src/montreal/hours";
import { provenance } from "../src/montreal/knowledge";
import { Spirit } from "./Spirit";
import "./theme.css";
import "./night.css";
import { Knowledge } from "./Knowledge";
import { usePages, type Inspection } from "./Pages";
import { Architecture } from "./Architecture";
import { Tasting } from "./Tasting";
import {
  atVenue,
  withDish,
  plannedMenu,
  type PlatePin,
  refineMenu,
  menuRequest,
  continuedOrder,
  type MenuOrder,
} from "../src/montreal/selection";
import "./tasting.css";
import "./showcase.css";
import { MatchList } from "./MatchList";
import { plateSequence, plateOrder } from "./MapShowcase";
import { Conversation } from "./Conversation";

type Sheet = "notes" | "details" | "saved" | "share" | "review" | "search" | null;
const labels = {
  walk: ["Walk", "Marche"],
  bike: ["Bike", "Vélo"],
  drive: ["Drive", "Auto"],
  metro: ["Transit", "Transport"],
};
const initial = () =>
  fresh({
    ...empty(),
    area: new URLSearchParams(location.search).get("area") === "centre" ? centre : "",
  });

function clock() {
  return new Intl.DateTimeFormat("fr-CA", {
    timeZone: "America/Toronto",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(new Date())
    .filter((p) => p.type !== "literal")
    .map((p) => p.value)
    .join(":");
}
function useClock() {
  const [time, set] = useState(clock);
  useEffect(() => {
    const id = setInterval(() => set(clock()), 20000);
    return () => clearInterval(id);
  }, []);
  return time;
}
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="modal-content">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="round" title="Close / Fermer" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
function directions(m: Match, origin = "", mode?: Mode) {
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("destination", m.venue.address + ", Montréal, QC, Canada");
  if (origin) url.searchParams.set("origin", origin + ", Montréal, QC, Canada");
  if (mode)
    url.searchParams.set(
      "travelmode",
      { metro: "transit", walk: "walking", drive: "driving", bike: "bicycling" }[mode],
    );
  return url.href;
}
function getSaved() {
  const saved = localRead<unknown>("saved", []);
  return Array.isArray(saved)
    ? saved.flatMap((x) => {
        const s = snapshotSchema.safeParse(x);
        return s.success ? [s.data] : [];
      })
    : [];
}
function titlePrice(m: Match, fr: boolean) {
  return m.total === null
    ? fr
      ? "Prix à confirmer"
      : "Price unconfirmed"
    : money(m.total, fr) + (m.venue.collected?.channel === "delivery" ? " · Uber Eats" : "");
}
function Replies({
  table,
  results,
  fr,
  send,
}: {
  table: Table;
  results: Match[];
  fr: boolean;
  send: (words: string) => void;
}) {
  const question = nextQuestion(table);
  if (!question || !results.length) return null;
  const tr = (en: string, french: string) => (fr ? french : en);
  const shared = table.people.find((p) => p.origin);
  const choices: { label: string; words: string }[] = [];
  let skip = tr("Skip", "Passer");
  if (question === "origins") {
    if (shared)
      choices.push({
        label: tr("Same place", "Même endroit"),
        words: tr("Same place", "Même endroit"),
      });
    skip = tr("Skip travel", "Sans trajet");
  } else if (question === "time") {
    for (const time of ["18:30", "19:30", "20:30"]) choices.push({ label: time, words: time });
    skip = tr("Flexible", "Flexible");
  } else if (question === "budget") {
    // A shortcut must leave at least one complete order within budget.
    const priced = results.filter((m) => m.total !== null);
    if (priced.length) {
      const low = Math.min(
        ...priced.map((m) => (table.total ? m.total! : Math.max(...m.order.map((d) => d.cents!)))),
      );
      const base = Math.ceil(low / 500) * 5;
      for (const n of [base, base + 10, base + 20]) {
        choices.push({
          label: money(n * 100, fr),
          words: "$" + n + (table.total ? " total" : tr(" each", " par personne")),
        });
      }
    }
    skip = tr("Any price", "Sans limite");
  } else {
    for (const name of ["Ramen", "Pizza", "Tacos", "Risotto", "Curry", "Poutine", "Burger"]) {
      if (rank({ ...table, q: name }).length) choices.push({ label: name, words: name });
      if (choices.length === 3) break;
    }
    skip = tr("Surprise me", "Surprends-moi");
  }
  return (
    <div
      key={question}
      data-question={question}
      className="replies"
      role="group"
      aria-label={tr("Quick replies", "Réponses rapides")}
    >
      {question === "origins" && (
        <label>
          <MapPin size={13} />
          <select
            aria-label={tr("Starting area", "Point de départ")}
            value=""
            onChange={(event) => send(event.target.value)}
          >
            <option value="" disabled>
              {tr("Area or métro", "Quartier ou métro")}
            </option>
            {Object.keys(origins)
              .sort()
              .map((name) => (
                <option key={name}>{name}</option>
              ))}
          </select>
        </label>
      )}
      {choices.map(({ label, words }) => (
        <button key={words} onClick={() => send(words)}>
          {label}
        </button>
      ))}
      <button className="skip" onClick={() => send(tr("Skip", "Passer"))}>
        {skip}
      </button>
    </div>
  );
}
function App() {
  const [fr, language] = useState(localRead("fr", false)),
    tr = (a: string, b: string) => (fr ? b : a);
  const { page: surface, go } = usePages();
  const inspect = (record: Inspection) => go({ type: "knowledge", record });
  const time = useClock();
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = panel.current;
    if (!node) return;
    const observer = new ResizeObserver(() => {
      if (node.offsetHeight)
        node.parentElement?.style.setProperty("--panel-height", node.offsetHeight + "px");
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [surface.type]);
  const [presenting, showPlates] = useState(false);
  const [camera, moveCamera] = useState<{ view: "street" | "block" | "atlas" | "reset" }>();
  const [cardsOpen, showCards] = useState(false);
  const [message, toast] = useState(""),
    [sheet, open] = useState<Sheet>(null),
    [input, type] = useState(""),
    [search, find] = useState("");
  const [saved, save] = useState(getSaved),
    [page, turn] = useState(0),
    [speaker, who] = useState(0);
  const draftBase = useRef<Table | undefined>(undefined);
  const [explanation, explain] = useState("");
  const [menuNote, respond] = useState("");
  const [last, transcribe] = useState(""),
    [invite, inviteLink] = useState(""),
    [draft, edit] = useState(empty),
    [evidence, viewSources] = useState(false);
  const opening = useMemo(initial, []);
  const { snapshot, change, room, share, connected, leave } = useTable(opening, (r) =>
    toast(
      r === "conflict"
        ? tr(
            "A friend edited first. Review their changes and try again.",
            "Un ami a modifié le plan. Veuillez réessayer.",
          )
        : r === "expired"
          ? tr("This table has expired.", "Lien expiré.")
          : tr("Could not sync. Check the connection.", "Synchronisation impossible."),
    ),
  );
  const { table: t, locked } = snapshot;
  useEffect(() => {
    if (speaker >= t.people.length) who(0);
  }, [t.people.length, speaker]);
  const services = useServices();
  useEffect(() => {
    document.documentElement.lang = fr ? "fr-CA" : "en-CA";
  }, [fr]);
  useEffect(() => {
    if (message) {
      const timer = setTimeout(() => toast(""), 4200);
      return () => clearTimeout(timer);
    }
  }, [message]);
  const [routed, apply] = useState<{ key: string; trips: Trips }>({ key: "", trips: {} });
  const [streets, trace] = useState<Trips>({});
  const candidates = useMemo(() => rank(t), [t]);
  const ids = candidates.slice(0, 6).map((m) => m.venue.id);
  if (snapshot.choice && !ids.includes(snapshot.choice)) ids.splice(5, 1, snapshot.choice);
  const key = JSON.stringify({
    guests: t.people.filter((p) => p.origin).map(({ mode, origin }) => ({ mode, origin })),
    ids,
    time: t.time,
  });
  useEffect(() => {
    const data = JSON.parse(key);
    if (!services.routes || !data.guests.length || !data.ids.length) return;
    const ac = new AbortController();
    const id = setTimeout(
      () =>
        void fetch("/api/mtl/routes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ac.signal,
          body: JSON.stringify({ ...data, arrival: arrival(data.time) }),
        })
          .then((res) => {
            if (!res.ok) throw Error();
            return res.json();
          })
          .then((trips) => {
            if (!ac.signal.aborted) apply({ key, trips });
          })
          .catch(() => {}),
      300,
    );
    return () => {
      clearTimeout(id);
      ac.abort();
    };
  }, [key, services.routes]);
  const trips = useMemo(
    () => ({ ...streets, ...(routed.key === key ? routed.trips : {}) }),
    [streets, routed, key],
  );
  const results = useMemo(() => {
    const list =
      routed.key === key || Object.keys(streets).length ? rank(t, trips) : [...candidates];
    // Preview a plate across map, cards and sources without locking the guest's wish.
    if (!locked && snapshot.dish && snapshot.choice) {
      const i = list.findIndex((m) => m.venue.id === snapshot.choice);
      const dish = list[i]?.venue.menu.find((d) => d.name === snapshot.dish);
      if (dish) {
        const preview = rank(t, trips, { person: speaker, dish }).find(
          (m) => m.venue.id === snapshot.choice,
        );
        if (preview) list[i] = preview;
      }
    }
    if (!t.people.length && !t.q && (!t.area || t.area === centre)) {
      const feature = [
        "bishop",
        "il",
        "reubens",
        "tom-le-red-tiger",
        "burger-bar",
        "brasseurs",
        "cafe-parvis",
        "poule",
        "lov",
        "magpie",
      ];
      return [
        ...feature.flatMap((id) => list.filter((m) => m.venue.id === id)),
        ...list.filter((m) => !feature.includes(m.venue.id)),
      ];
    }
    return list;
  }, [t, candidates, routed, key, streets, trips, locked, snapshot.choice, snapshot.dish, speaker]);
  const index = Math.max(
    0,
    results.findIndex((m) => m.venue.id === snapshot.choice),
  );
  const chosen: Match | undefined = results[index];
  const tasting = sheet === "details" && !locked;
  const anchor = tasting
    ? (venues.find((v) => v.id === snapshot.choice) ?? chosen?.venue)
    : undefined;
  const [menuOrder, setMenuOrder] = useState<MenuOrder>("recommended");
  const beforeFilters = useRef<{
    table: Table;
    dish: string;
    order: MenuOrder;
    applied: string;
  } | null>(null);
  const filterKey = (table: Table, order: MenuOrder) => JSON.stringify([table, order]);
  const undo =
    beforeFilters.current?.applied === filterKey(t, menuOrder) ? beforeFilters.current : null;
  const voiceOrder = useRef<MenuOrder | undefined>(undefined);
  useEffect(() => {
    setMenuOrder(voiceOrder.current ?? "recommended");
    voiceOrder.current = undefined;
    beforeFilters.current = null;
  }, [anchor?.id, speaker]);
  const [platePins, pinPlates] = useState<(PlatePin | undefined)[]>([]);
  useEffect(() => pinPlates([]), [anchor?.id]);
  const { plan: menuTable, accepted: picked } = useMemo(
    () => (anchor ? plannedMenu(t, anchor, platePins, speaker) : { plan: t, accepted: [] }),
    [anchor, t, platePins, speaker],
  );
  const speakAs = (n: number) => {
    if (n !== speaker) voice.navigate("guest");
    who(n);
    if (!locked && snapshot.dish && speaker !== n) change({ ...snapshot, dish: "" });
  };
  const courses = useMemo(
    () => (anchor ? atVenue(menuTable, anchor, speaker, trips, menuOrder) : []),
    [anchor, menuTable, speaker, trips, menuOrder],
  );
  const featured =
    courses.find((c) => c.dish.name === snapshot.dish) ??
    courses.find((c) => c.dish.name === picked[speaker]?.dish) ??
    courses.find((c) => c.dish === chosen?.order[speaker]) ??
    courses[0];
  const displayed = tasting ? featured?.dish : chosen?.order[speaker] || chosen?.dish;
  const changeCourse = (dish: Dish) => {
    if (!anchor) return;
    explain("");
    respond("");
    voice.navigate("dish");
    change({ ...snapshot, choice: anchor.id, dish: dish.name });
    viewSources(false);
  };
  useEffect(() => {
    respond("");
    if (sheet === "details" && locked) open("review");
  }, [sheet, locked, speaker, fr]);
  const menuReply = (
    next: Table,
    dishName?: string,
    order = menuOrder,
    person = speaker,
    brief = false,
  ) => {
    if (!anchor) return "";
    const valid = snapshotSchema.safeParse({
      ...fresh(next),
      choice: anchor.id,
      dish: dishName || "",
    });
    if (!valid.success)
      return tr("Please shorten that request.", "Essayez une demande plus courte.");
    const rows = atVenue(
      plannedMenu(next, anchor, picked, person).plan,
      anchor,
      person,
      trips,
      order,
    );
    const pick = rows.find((x) => x.dish.name === dishName) ?? rows[0];
    const applied = filterKey(valid.data.table, order);
    if (applied !== filterKey(t, menuOrder))
      beforeFilters.current = {
        table: t,
        dish: featured?.dish.name ?? "",
        order: menuOrder,
        applied,
      };
    explain("");
    setMenuOrder(order);
    change({ ...valid.data, dish: pick?.dish.name ?? "" });
    viewSources(false);
    if (next.warning)
      return tr(
        "I’ve paused suggestions for a dietary check.",
        "Suggestions en pause. Vérifions vos restrictions.",
      );
    if (!pick)
      return tr(
        "I couldn’t match that here. Shall we adjust the filters?",
        "Aucun résultat ici. On ajuste les filtres ?",
      );
    if (order === "price" && rows.every(({ dish }) => dish.cents === null))
      return tr("I don’t have confirmed prices here.", "Prix non confirmés.");
    const suggestion =
      tr("I’d try ", "Je suggère ") +
      pick.dish.name +
      (pick.dish.cents == null ? "" : " · " + money(pick.dish.cents, fr));
    if (typeof order === "object") {
      if (rows.some((row) => row.preferred)) return suggestion;
      return (
        tr("No matches for “", "Aucun résultat pour « ") +
        order.first +
        tr("”. I’ve kept the other dishes visible.", " ». Les autres plats restent visibles.")
      );
    }
    if (brief) return suggestion;
    return (
      (rows.length === 1
        ? tr("One match. ", "Un résultat. ")
        : rows.length + tr(" matches. ", " résultats. ")) + suggestion
    );
  };
  const pageStart = page >= results.length ? 0 : page;
  const list = locked && chosen ? [chosen] : results.slice(pageStart, pageStart + 3);
  const pins = chosen && !list.includes(chosen) ? [...list, chosen] : list;
  const prompt =
    explanation ||
    (!t.people.length && (!t.area || t.area === centre)
      ? tr(
          "What are you craving between Guy and Place-des-Arts?",
          "De Guy à Place-des-Arts, de quoi avez-vous envie ?",
        )
      : answer(t, chosen, fr));
  useEffect(() => explain(""), [snapshot, speaker, fr]);
  const review = () => {
    draftBase.current = t;
    const d = copyTable(t);
    if (!d.people.length) d.people.push(guest(0));
    edit(d);
    open("notes");
  };
  const set = (next: Snapshot) => {
    const valid = snapshotSchema.safeParse(next);
    if (!valid.success) {
      toast(tr("Please check the guest names and amounts.", "Vérifiez les noms et les prix."));
      return;
    }
    change(valid.data);
    turn(0);
    showCards(false);
    who(Math.min(speaker, Math.max(0, next.table.people.length - 1)));
    open(null);
    viewSources(false);
  };
  const update = (next: Table) => {
    showPlates(false);
    set(fresh(next));
    transcribe("");
  };
  const visiblePlaces = () => ({
    results,
    selected: chosen?.venue.id,
    plates:
      presenting && chosen
        ? plateSequence(plateOrder(results, speaker), chosen).map((m, i) => ({
            position: ["center", "right", "left"][i],
            id: m.venue.id,
          }))
        : undefined,
  });
  const send = (text: string, brief = false) => {
    if (!text.trim() || locked) return "";
    explain("");
    const command = fold(text).replace(/[?.!]/g, "");
    if (/^(?:(?:show|open|voir|ouvrir) )?(?:system )?architecture$/.test(command)) {
      type("");
      go({ type: "architecture" });
      return "";
    }
    if (
      /^(?:(?:show|open|voir|ouvrir) (?:the |la )?)?(?:knowledge base|collection trace|base de connaissances|tracabilite)$/.test(
        command,
      )
    ) {
      type("");
      inspect({
        id: evidenceRecord?.id ?? "",
        trace: /trace|tracabilite/.test(command) ? "photo" : undefined,
      });
      return "";
    }
    if (!anchor && !t.warning && (t.people.length || presenting || snapshot.choice)) {
      const pick = placeRequest(text, visiblePlaces());
      if (pick === "ambiguous") {
        const question = tr(
          "Which branch? Say its neighbourhood or list number.",
          "Quelle succursale ? Indiquez le quartier ou le numéro dans la liste.",
        );
        type("");
        explain(question);
        return question;
      }
      if (pick) {
        const match = results.find((m) => m.venue.id === pick.focus);
        if (match) {
          type("");
          choose(match, true, (match.order[speaker] ?? match.dish).name);
          return match.venue.name + " · " + match.venue.address;
        }
      }
    }
    const transit = metroRequest(command, t.area);
    if (transit || (anchor && acrossRestaurants(command))) {
      const next = interpret(t, text, speaker);
      if (transit === unsupportedStop && !next.warning) {
        const message = answer(next, undefined, fr);
        type("");
        explain(message);
        return message;
      }
      update(next);
      type("");
      transcribe(text);
      const first = rank(next, trips)[0];
      const stop = transit && first && nearbyMetro(first.venue, metroFilter(next.area));
      return stop
        ? first.venue.name +
            " · " +
            stop.name +
            " ~" +
            stop.metres +
            tr(" m straight line", " m à vol d’oiseau")
        : answer(next, first, fr);
    }
    if (
      !anchor &&
      /^(?:back to (?:the )?map|show (?:me )?(?:the )?(?:pins|map)|close (?:the )?(?:tasting|dishes)|retour a la carte|voir la carte)$/.test(
        command,
      )
    ) {
      type("");
      showPlates(false);
      return tr("Back on the map.", "Retour à la carte.");
    }
    if (!anchor && chosen && comparisonRequest(command)) {
      type("");
      showPlates(true);
      return (chosen.order[speaker] || chosen.dish).name;
    }
    const currentVenue = anchor ?? chosen?.venue;
    if (
      currentVenue &&
      /^(?:where is (?:it|this|that)|where exactly|what street|which street|address|metro|(?:which|what|closest|nearest) (?:metro|station)|adresse|quel metro|quelle rue|ou exactement)\b/.test(
        command,
      )
    ) {
      const stop = nearbyMetro(currentVenue, metroFilter(t.area));
      const note =
        currentVenue.collected?.position === "approximate"
          ? tr("Approximate pin", "Point approximatif")
          : currentVenue.collected?.position === "building"
            ? tr("Building pin", "Immeuble")
            : "";
      const answer = [
        currentVenue.name,
        currentVenue.address,
        note,
        stop &&
          "Métro " + stop.name + " ~" + stop.metres + tr(" m straight-line", " m à vol d’oiseau"),
      ]
        .filter(Boolean)
        .join(" · ");
      type("");
      explain(answer);
      return answer;
    }
    if (
      currentVenue &&
      /^(?:reviews?|ratings?|what do (?:people|diners|guests) (?:say|think)|avis|les avis|qu en pensent les clients)\b/.test(
        command,
      )
    ) {
      const note = guestNote(currentVenue, anchor ? featured?.dish : chosen?.dish);
      const answer = note
        ? note.subject + " · " + note.copy[Number(fr)] + " (" + new URL(note.source).hostname + ")"
        : tr("No sourced diner feedback here yet.", "Aucun avis vérifié ici pour le moment.");
      type("");
      explain(answer);
      return answer;
    }
    if (anchor) {
      type("");
      const reply = (str: string) => {
        explain(str);
        return str;
      };
      if (
        /^(back|back to (the )?map|other places|retour|carte|autres restaurants)$/.test(command)
      ) {
        open(null);
        return anchor.name;
      }
      if (/^(?:hours|horaires?|is it open.*|is this open.*|opening hours|ouvert.*)$/.test(command))
        return reply(
          serviceHours(anchor.id, fr, t.time)?.description ??
            tr("Please check the restaurant’s hours.", "Vérifiez les horaires du restaurant."),
        );
      if (featured) {
        const d = featured.dish;
        if (
          /^(?:next|next dish|what else|another one|suivant|autre chose|previous|precedent)$/.test(
            command,
          )
        ) {
          const step = /previous|precedent/.test(command) ? -1 : 1;
          const other =
            courses[(courses.indexOf(featured) + step + courses.length) % courses.length].dish;
          changeCourse(other);
          return other.name;
        }
        if (
          /^(?:sources?|instagram|reels?|show sources|show me the sources|voir les sources)$/.test(
            command,
          )
        ) {
          viewSources(true);
          return tr(
            "I’ve opened the menu and photo credits.",
            "Voici les sources du menu et des photos.",
          );
        }
        if (/^(?:how much.*|price|prix|combien.*)$/.test(command))
          return reply(
            d.name +
              " · " +
              (d.cents === null ? tr("Price unconfirmed", "Prix à confirmer") : money(d.cents, fr)),
          );
        if (
          /^(?:what does it look like|what.s in it|what is in it|describe (?:the |this )?(?:photo|dish)|tell me more|why this one|decris le plat|a quoi ca ressemble|pourquoi)$/.test(
            command,
          )
        ) {
          const r = provenance(anchor, d);
          return reply(
            /look like|ressemble|photo/.test(command)
              ? (r.photo?.description?.[Number(fr)] ??
                  tr("No photo for this dish.", "Pas de photo pour ce plat."))
              : r.editorial.copy[Number(fr)],
          );
        }
        const named = courses.find(
          (c) => fold(c.dish.name) === command.replace(/^(show me |show |voir |montre moi )/, ""),
        );
        if (named) {
          changeCourse(named.dish);
          return named.dish.name;
        }
      }
      const request = menuRequest(t, speaker, text, menuOrder);
      return menuReply(request.table, undefined, request.order, speaker, brief);
    }
    if (
      chosen &&
      /^(?:is (?:it|that|this|the restaurant) (?:still )?open(?: now| then| tonight)?|opening hours|what (?:time does it (?:open|close)|are (?:the|their) hours)|hours|horaires?|c.est ouvert|est.ce ouvert|est.ce que c.est ouvert|ouvert maintenant)$/.test(
        command,
      )
    ) {
      type("");
      const when = /then|tonight/.test(command) ? t.time : "";
      const timing = serviceHours(chosen.venue.id, fr, when);
      const reply =
        chosen.venue.name +
        " · " +
        (timing
          ? timing.description +
            (/then|tonight/.test(command) && !when
              ? tr(". What time were you thinking?", ". À quelle heure ?")
              : ". " +
                (timing.within
                  ? tr(
                      "That falls within published hours. Confirm with the restaurant.",
                      "Dans la plage publiée. À confirmer avec le restaurant.",
                    )
                  : tr(
                      "Outside published hours. Try another time?",
                      "Hors des heures publiées. Une autre heure ?",
                    )))
          : tr(
              "I don’t have confirmed hours. Check the branch on Google Maps.",
              "Horaire inconnu. Vérifiez la succursale sur Google Maps.",
            ));
      explain(reply);
      return reply;
    }
    if (
      /^(?:(?:now|please|can you|could you|maintenant|merci) *,? *)*(?:zoom(?: in)?(?:to| on| to| sur)?|zoome sur) (?:that|this|the|it|le|ce|cet|la)(?: restaurant| place| spot| endroit)?(?: in (?:3d|three d)| en 3d)?$/.test(
        command,
      ) ||
      /^(?:(?:show me|show|open|voir|montre moi) )?(?:the |la )?(?:3d|3d streets|street map|carte 3d|zoom in|explore this block|zoom|illustrated map|illustration|recenter|recentrer)$/.test(
        command,
      )
    ) {
      type("");
      showPlates(false);
      moveCamera({
        view: /illustr/.test(command)
          ? "atlas"
          : /zoom|block/.test(command)
            ? "block"
            : /recent/.test(command)
              ? "reset"
              : "street",
      });
      if (brief && chosen) return chosen.venue.name;
      return chosen
        ? chosen.venue.name + ", " + chosen.venue.address
        : tr("Montréal map", "Carte de Montréal");
    }
    if (
      chosen &&
      ((presenting && plateDirection(command)) ||
        /^(?:next|next dish|next one|what else|show another|another one|previous|previous dish|suivant|precedent|autre chose|comparer)$/.test(
          command,
        ))
    ) {
      const order = presenting ? plateOrder(results, speaker) : results;
      const pos =
        (order.indexOf(chosen) + order.length + (plateDirection(command) ?? 1)) % order.length;
      const next = order[pos];
      turn(Math.floor(results.indexOf(next) / 3) * 3);
      choose(next, false);
      type("");
      transcribe(text);
      if (brief)
        return (next.order[speaker] ?? next.dish).name + tr(" at ", " chez ") + next.venue.name;
      return answer(t, next, fr);
    }
    if (
      chosen &&
      /^(?:anything cheaper|cheaper|less expensive|something cheaper|cheapest|moins cher|moins chere|le moins cher)$/.test(
        command,
      )
    ) {
      const low = results.filter((m) => m.total !== null).sort((a, b) => a.total! - b.total!)[0];
      type("");
      if (!low || (chosen.total !== null && low.total! >= chosen.total)) {
        const reply = low
          ? tr(
              "That’s already the lowest subtotal I found for your table.",
              "C’est déjà le prix le plus bas trouvé pour votre table.",
            )
          : tr(
              "I couldn’t confirm a price for these dishes.",
              "Je ne peux pas confirmer le prix de ces plats.",
            );
        explain(reply);
        return reply;
      }
      turn(Math.floor(results.indexOf(low) / 3) * 3);
      choose(low, false);
      transcribe(text);
      return answer(t, low, fr);
    }
    if (
      chosen &&
      /^(?:what does it look like|a quoi ca ressemble|a quoi ressemble le plat|describe (?:the |this )?(?:photo|dish)|what.s in it|what is in it|tell me more|why this one|pourquoi|decris (?:la photo|le plat))$/.test(
        command,
      )
    ) {
      const d = chosen.order[speaker] || chosen.dish;
      const record = provenance(chosen.venue, d);
      const visual = /look like|ressemble|photo/.test(command);
      const detail = visual
        ? (record.photo?.scope === "dish" && record.photo.description?.[Number(fr)]) ||
          tr(
            "I don’t have a visual description for this dish.",
            "Je n’ai pas de description visuelle pour ce plat.",
          )
        : record.editorial?.copy[Number(fr)] || d.tags.split(" ").join(", ");
      const reply = d.name + " · " + detail;
      type("");
      explain(reply);
      return reply;
    }
    if (
      chosen &&
      /^(?:(?:show me|show|see|open|voir|montre moi) )?(?:the |their |les |la )?(?:prices?|sources?|menu|instagram|reels?|more info|where is that from|how much|prix|details)$/i.test(
        command,
      )
    ) {
      const d = chosen.order[speaker] || chosen.dish;
      choose(chosen);
      type("");
      viewSources(/source|price|prix|how much|where/.test(command));
      return [d.name, d.cents !== null && money(d.cents, fr)].filter(Boolean).join(". ");
    }
    const activeStop = metroFilter(t.area);
    if (!chosen && activeStop && activeStop.radius < 650 && /^(yes|oui|sure)$/.test(command)) {
      const wider = { ...t, area: activeStop.station || "Métro · 650 m" };
      const first = rank(wider, trips)[0];
      if (first) {
        update(wider);
        type("");
        return answer(wider, first, fr);
      }
    }
    if (!chosen && t.photosOnly && /^(?:yes|oui|include it|sure)$/.test(command)) {
      const next = { ...t, photosOnly: false };
      update(next);
      type("");
      return answer(next, rank(next)[0], fr);
    }
    if (chosen && /^(?:yes|oui|details|show me|montre moi)$/.test(command)) {
      choose(chosen);
      type("");
      return chosen.order.map((d) => d.name).join(", ");
    }
    const next = interpret(t, text, speaker);
    update(next);
    const query = next.people[speaker]?.wish || next.q;
    if (
      query &&
      (query !== (t.people[speaker]?.wish || t.q) ||
        presenting ||
        /\b(show|compare|voir|montre)\b/.test(command))
    )
      showPlates(true);
    transcribe(text);
    type("");
    return answer(next, rank(next, trips)[0], fr, brief);
  };
  const [dictation, useDictation] = useState(false);
  const voiceMode = new URLSearchParams(location.search).get("voice");
  const tour = voiceMode === "tour";
  const voiceCheck = voiceMode === "test" || tour;
  const cloudVoice = voiceCheck ? !!services.realtimeTest && !room : services.voice && !dictation;
  const deviceVoice = !tour && !!services.deviceSpeech && !cloudVoice && (!voiceCheck || !room);
  const liveVoice = cloudVoice || deviceVoice;
  const askMenu = (text: string, brief = false) => {
    const reply = send(text, brief);
    if (anchor) respond(reply);
    return reply;
  };
  const voice = useVoice(
    liveVoice,
    fr,
    !locked && (tasting || (!!chosen && !!nextQuestion(t) && !sheet)),
    (text) => askMenu(text, true),
    (data: Action) => {
      if (locked) return { locked: true };
      const next = applyDinerAction(t, data);
      if (!next) return { error: "Check the guest index and notes. Read the table and retry." };
      const person = data.speaker ?? Math.min(speaker, Math.max(0, next.people.length - 1));
      const matches = next === t ? results : rank(next, trips);
      const focus =
        matches.find((m) => m.venue.id === (data.focus || (next === t ? snapshot.choice : ""))) ||
        matches[0];
      if (
        data.focus &&
        data.focus !== anchor?.id &&
        data.focus !== focus?.venue.id &&
        !next.warning
      )
        return {
          error: "This restaurant isn't in the current matches. Read the table and try another.",
          table: t,
        };
      const stay = anchor && (!data.focus || data.focus === anchor.id);
      const target =
        data.screen === "map" || data.view || data.presentation
          ? undefined
          : stay
            ? anchor
            : data.screen === "menu" ||
                data.dish ||
                data.menuOrder ||
                (data.focus && !data.change && !data.diner)
              ? focus?.venue
              : undefined;
      if (data.view || (target && Object.keys(data).length)) showPlates(false);
      if (data.view) moveCamera({ view: data.view });
      if (target) {
        const anchor = target;
        const order =
          data.menuOrder ??
          (stay && person === speaker ? continuedOrder(t, next, person, menuOrder) : "recommended");
        const { plan, accepted } = plannedMenu(next, anchor, stay ? picked : [], person);
        const menu = atVenue(plan, anchor, person, trips, order);
        const requested = menu.find((c) => fold(c.dish.name) === fold(data.dish || ""));
        const focused =
          requested ??
          (!data.menuOrder && next === t
            ? (menu.find(
                (c) =>
                  c.dish.name ===
                  ((person === speaker && anchor.id === snapshot.choice && snapshot.dish) ||
                    accepted[person]?.dish),
              ) ?? menu.find((c) => c.dish === focus?.order[person]))
            : undefined) ??
          menu[0];
        if (!stay || person !== speaker) voiceOrder.current = order;
        if (!stay) {
          change({ ...fresh(next), choice: anchor.id, dish: focused?.dish.name ?? "" });
          open("details");
          viewSources(false);
          setMenuOrder(order);
          who(person);
        } else if (next !== t || data.dish || data.menuOrder || person !== speaker) {
          who(person);
          respond(menuReply(next, focused?.dish.name, order, person));
        }
        const notes = focused ? provenance(anchor, focused.dish) : undefined;
        return {
          table: next,
          locked,
          screen: "menu",
          guide: voiceGuide(next, person, true, fr),
          speaker: person,
          picked: accepted,
          error:
            data.dish && !requested
              ? "That dish is not eligible. Use the exact eligibleMenu names."
              : undefined,
          restaurant: anchor.name,
          address: anchor.address,
          metro: nearbyMetro(anchor, metroFilter(next.area)),
          feedback: guestNote(anchor, focused?.dish),
          venueId: anchor.id,
          priceChannel: anchor.collected?.channel ?? "restaurant",
          mapPrecision: anchor.collected?.position ?? anchor.osm?.scope,
          menuSource: anchor.url,
          regularHours: serviceHours(anchor.id, fr, next.time),
          highlighted: focused?.dish.name,
          description: notes?.editorial.copy[Number(fr)],
          appearance: notes?.photo?.description?.[Number(fr)],
          menuOrder: order,
          eligibleMenu: menu.map(({ dish, preferred }) => ({
            preferred: typeof order === "object" ? preferred : undefined,
            name: dish.name,
            cents: dish.cents,
            diet: dish.diet,
            tags: dish.tags,
            labels: labelsFor(dish).map((l) => l.key),
            photo: !!dish.photo,
          })),
          subtotalCAD: focused?.match.total == null ? null : focused.match.total / 100,
          advice: !menu.length
            ? tr(
                "No matching dishes here. Review the guest notes.",
                "Aucune correspondance. Vérifier les notes.",
              )
            : undefined,
        };
      }
      const transit = metroFilter(next.area);
      const request = next.people[person]?.wish || next.q;
      const newDish = !!request && request !== (t.people[speaker]?.wish || t.q);
      const browsing = data.screen === "map" && !data.focus && !data.change && !data.diner;
      const presentingNow =
        !!matches.length &&
        !data.view &&
        data.presentation !== "pins" &&
        (data.presentation === "tasting" ||
          newDish ||
          (presenting &&
            !browsing &&
            next.area === t.area &&
            !anchor &&
            (!!request || (!t.q && !t.people[speaker]?.wish))));
      if (Object.keys(data).length) showPlates(presentingNow);
      const explicit = data.focus || (next === t ? snapshot.choice : "");
      const choice = matches.find((m) => m.venue.id === explicit)?.venue.id ?? "";
      if (next !== t || data.focus || anchor || person !== speaker) {
        set({
          ...fresh(next),
          choice,
          dish:
            next === t && person === speaker && choice && choice === snapshot.choice
              ? snapshot.dish
              : "",
        });
        who(person);
      }
      const nearby = focus ? [focus, ...matches.filter((m) => m !== focus)] : [];
      const guide = voiceGuide(next, person, false, fr);
      // At a blank table the map's initial hero is scenery, not a request for a recommendation.
      const map = {
        scene: presentingNow
          ? "tasting"
          : transit
            ? "metro"
            : next.people[person] && next.people[person].diet !== "any"
              ? "garden"
              : "pins",
        count: matches.length,
        metroStations: stations.map((s) => s.name),
        metroArea: "Métro",
        straightLineRadiusMetres: transit?.radius,
        plates:
          presentingNow && focus
            ? plateSequence(plateOrder(matches, person), focus).map((m, i) => ({
                position: ["center", "right", "left"][i],
                id: m.venue.id,
                name: m.venue.name,
                dish: (m.order[person] || m.dish).name,
                cents: (m.order[person] || m.dish).cents,
                priceChannel: m.venue.collected?.channel ?? "restaurant",
              }))
            : undefined,
      };
      if (guide.stage === "party" && !choice && !data.view && !data.screen && !presentingNow)
        return {
          table: next,
          locked,
          screen: "map",
          map,
          guide,
          speaker: person,
        };
      return {
        table: next,
        locked,
        screen: "map",
        map,
        guide,
        speaker: person,
        selected: choice || undefined,
        highlighted: focus?.order[person]?.name ?? focus?.dish.name,
        advice: focus ? undefined : answer(next, focus, fr),
        matches: nearby.slice(0, 4).map((m) => ({
          listNumber: matches.indexOf(m) + 1,
          otherBranches: matches.flatMap(({ venue }, i) =>
            venue.name === m.venue.name && venue.id !== m.venue.id
              ? [{ id: venue.id, area: venue.area, address: venue.address, listNumber: i + 1 }]
              : [],
          ),
          id: m.venue.id,
          name: m.venue.name,
          area: m.venue.area,
          address: m.venue.address,
          metro: nearbyMetro(m.venue, transit),
          feedback: guestNote(m.venue, m.order[person] ?? m.dish),
          regularHours: serviceHours(m.venue.id, fr, next.time),
          dishes: m.order.map((d) => {
            const facts = provenance(m.venue, d);
            return {
              name: d.name,
              tags: d.tags,
              diet: d.diet,
              labels: labelsFor(d).map((l) => l.key),
              cents: d.cents,
              photo: facts.photo?.scope || "none",
              appearance: facts.photo?.description?.[Number(fr)],
              note: facts.editorial?.copy[Number(fr)],
            };
          }),
          priceChannel: m.venue.collected?.channel ?? "restaurant",
          mapPrecision: m.venue.collected?.position ?? m.venue.osm?.scope,
          menuSource: m.venue.url,
          instagram: m.venue.instagram,
          subtotalCAD: m.total == null ? null : m.total / 100,
          minutes: m.trips.map((r) => r?.minutes ?? null),
          estimates: m.trips.some((r) => r?.estimated),
        })),
      };
    },
    deviceVoice
      ? voiceCheck
        ? "device-test"
        : "device"
      : tour
        ? "tour"
        : voiceCheck
          ? "test"
          : services.voiceState === "local"
            ? "local"
            : "room",
    (text) =>
      spokenMap(text, {
        table: t,
        locked,
        speaker,
        screen: anchor ? "menu" : "map",
        map: t.people.length || presenting || snapshot.choice ? visiblePlaces() : undefined,
      }),
  );
  useEffect(() => {
    if (locked || (sheet && sheet !== "details") || surface.type !== "map" || (voiceCheck && room))
      voice.stop();
  }, [locked, sheet, surface.type, voiceCheck, room]);
  function choose(m: Match, show = true, dish = "") {
    if (locked) {
      open("review");
      return;
    }
    change({ ...snapshot, choice: m.venue.id, dish });
    viewSources(false);
    if (show) {
      showPlates(false);
      open("details");
    }
    voice.navigate(show ? "menu" : "map");
  }
  const record = (s: Snapshot) => {
    const duplicate = (x: Snapshot) =>
      x.choice === s.choice &&
      x.locked === s.locked &&
      (s.locked ? JSON.stringify(x.table) === JSON.stringify(s.table) : x.dish === s.dish);
    const list = [s, ...saved.filter((x) => !duplicate(x))].slice(0, 40);
    if (!localWrite("saved", list)) {
      toast(tr("Could not save on this device.", "Enregistrement impossible."));
      return;
    }
    save(list);
    toast(tr("Saved on this device", "Enregistré sur cet appareil"));
  };
  const savePick = () => {
    if (chosen) record({ ...snapshot, choice: chosen.venue.id, dish: displayed?.name || "" });
  };
  const pinDish = () => {
    if (!anchor || !featured || !t.people[speaker]) return;
    const pins = [...picked];
    const remove = pins[speaker]?.dish === featured.dish.name;
    pins[speaker] = remove
      ? undefined
      : { diner: t.people[speaker].name, dish: featured.dish.name };
    pinPlates(pins);
    const next = t.people.findIndex((_, i) => !pins[i]);
    if (!remove && next >= 0) speakAs(next);
    voice.navigate("pick");
  };
  const picksMatch = (match: Match) =>
    t.people.length < 2 || t.people.every((_, i) => picked[i]?.dish === match.order[i]?.name);
  const readyToConfirm = !!featured && picksMatch(featured.match);
  const fillPicks = () => {
    if (!featured) return;
    pinPlates(
      featured.match.order.map(
        (dish, i) => picked[i] ?? { diner: t.people[i].name, dish: dish.name },
      ),
    );
    voice.navigate("pick");
  };
  const confirm = () => {
    if (!featured || !anchor || !readyToConfirm) return;
    const table = withDish(menuTable, speaker, featured.dish);
    const valid = rank(table).find((m) => m.venue.id === anchor.id);
    if (!valid || valid.order[speaker] !== featured.dish || !picksMatch(valid)) {
      toast(tr("Review the table notes.", "Vérifiez les notes."));
      return;
    }
    const next = { ...snapshot, table, locked: true, choice: anchor.id, dish: featured.dish.name };
    set(next);
    record(next);
    open("review");
  };
  const summary = chosen
    ? [
        chosen.venue.name + " · " + chosen.venue.address + ", Montréal",
        t.time,
        t.people.length
          ? chosen.order.map((d, i) => t.people[i].name + " — " + d.name).join("\n")
          : chosen.dish.name,
        titlePrice(chosen, fr) + " CAD · " + tr("before tax & tip", "avant taxes et pourboire"),
        directions(chosen),
      ]
        .filter(Boolean)
        .join("\n")
    : "";
  const copy = async (s: string) => {
    try {
      await navigator.clipboard.writeText(s);
      toast(tr("Copied", "Copié"));
    } catch {
      toast(tr("Select the text to copy it.", "Sélectionnez le texte à copier."));
    }
  };
  const reset = () => {
    voice.stop();
    trace({});
    showPlates(false);
    set(initial());
    moveCamera({ view: "reset" });
    transcribe("");
    type("");
  };
  const inSession = !!t.people.length || locked;
  const conversing = voice.state !== "off" && liveVoice && (!voiceCheck || tour);
  function seatParty(n: number) {
    if (locked) return;
    update(resize(copyTable(t), n));
    voice.navigate("party");
  }
  const hero = locked
    ? tr("Dinner is set.", "À table !")
    : inSession
      ? tr("Our table", "Notre table")
      : tr("Where shall", "Où allons-nous");
  const [gallery, setGallery] = useState(false);
  const more = () => {
    if (locked) {
      open("review");
      return;
    }
    find("");
    setGallery(!!t.photosOnly);
    open("search");
  };
  const searcher = Math.min(speaker, Math.max(0, t.people.length - 1));
  const searchTable = useMemo(() => {
    const base = copyTable(t);
    base.photosOnly = gallery;
    if (!search.trim()) return base;
    if (base.people.length <= 1) {
      if (base.people[0]) base.people[0].wish = "";
      return interpret({ ...base, q: "" }, search);
    }
    const intent = interpret(empty(), search);
    const diner = base.people[searcher];
    diner.wish = intent.q || intent.people[0]?.wish || "";
    if (intent.people[0]?.diet && intent.people[0].diet !== "any")
      diner.diet = intent.people[0].diet;
    if (intent.warning) base.warning = intent.warning;
    if (intent.area) base.area = intent.area;
    if (intent.avoid) base.avoid = [base.avoid, intent.avoid].join(" ").trim();
    return base;
  }, [t, search, searcher, gallery]);
  const searchList = useMemo(
    () => (sheet === "search" ? searchMenu(searchTable, searcher) : []),
    [sheet, searchTable, searcher],
  );
  const pickFromMenu = (m: Match, dish: Dish) => {
    const table = resize(copyTable(searchTable), Math.max(1, searchTable.people.length));
    set({ ...fresh(table), choice: m.venue.id, dish: dish.name });
    find("");
    open("details");
  };
  const groups = useMemo(() => {
    const map = new Map<Dish, Match[]>();
    for (const { match, dish } of searchList) {
      if (!map.has(dish)) map.set(dish, []);
      map.get(dish)!.push(match);
    }
    // Give each kitchen a place on the first page, preserving rank within each round.
    const seen = new Map<string, number>();
    return [...map]
      .map((entry) => {
        const kitchen = entry[1][0].venue.name;
        const round = seen.get(kitchen) ?? 0;
        seen.set(kitchen, round + 1);
        return { entry, round };
      })
      .sort((a, b) => a.round - b.round)
      .map(({ entry }) => entry);
  }, [searchList]);
  const warning = tr(
    "Menu snapshots in CAD, before tax and tip. Confirm prices, hours and dietary needs with the restaurant.",
    "Prix indicatifs en dollars canadiens, avant taxes et pourboire. Vérifiez les prix, les heures et les restrictions auprès du restaurant.",
  );
  const summaryNote = tr(
    "Estimates use approximate distances. Dotted lines are previews.",
    "Estimations selon la distance approximative. Pointillés indicatifs.",
  );
  const sharePlan = () => {
    inviteLink(room ? location.href : "");
    open("share");
  };
  const guestFilter = t.people[speaker];
  const liveResults =
    !locked &&
    !t.warning &&
    !!(
      guestFilter?.wish ||
      t.q ||
      (guestFilter && guestFilter.diet !== "any") ||
      metroFilter(t.area) ||
      t.photosOnly ||
      t.budget !== null
    );
  const previewMatch = (m: Match) => {
    turn(Math.floor(results.indexOf(m) / 3) * 3);
    change({ ...snapshot, choice: m.venue.id, dish: "" });
    voice.navigate("dish");
  };
  const adjustFilter = (next: Table) => {
    update(next);
    if (presenting && (next.people[speaker]?.wish || next.q)) showPlates(true);
    voice.navigate("filters");
  };
  const venue = chosen?.venue;
  const inspectedVenue = anchor ?? venue;
  const evidenceRecord =
    inspectedVenue && displayed ? provenance(inspectedVenue, displayed) : undefined;
  const locNames = [
    ...new Set([
      centre,
      "Métro",
      ...(metroFilter(draft.area) ? [draft.area] : []),
      ...stations.map((s) => s.name),
      ...downtownStreets.map(([name]) => name),
      ...Object.keys(origins).sort(),
    ]),
  ];
  const personName = (name: string) =>
    fr ? name.replace(/^Guest /, "Invité ").replace(/^You$/, "Vous") : name;
  if (surface.type === "architecture") return <Architecture go={go} fr={fr} />;
  if (surface.type === "knowledge")
    return (
      <Knowledge
        initial={surface.record}
        fr={fr}
        go={go}
        toggleLanguage={() => {
          language(!fr);
          localWrite("fr", !fr);
        }}
      />
    );
  return (
    <main
      className={
        "app" +
        (inSession ? " active" : "") +
        (locked ? " locked" : "") +
        (!liveResults && (cardsOpen || !list.length) ? " showing-cards" : "")
      }
    >
      <CityMap
        table={t}
        picks={pins}
        results={results}
        clearArea={
          locked
            ? undefined
            : () => {
                update({ ...t, area: metroFilter(t.area) ? centre : "" });
                voice.navigate("filters");
              }
        }
        scene={{
          presenting: presenting && !sheet,
          show: (active) => {
            showPlates(active);
            voice.navigate(active ? "dish" : "map");
          },
          preview: previewMatch,
          changeArea: (area) => {
            update({ ...t, area });
            voice.navigate("filters");
          },
        }}
        chosen={chosen}
        fr={fr}
        select={(m, dish) => choose(m, true, dish)}
        speaker={speaker}
        speakAs={speakAs}
        camera={camera}
        notify={toast}
        onRoute={(route) => {
          if (!chosen || !t.people[speaker]) return;
          const id = routeKey(t.people[speaker], chosen.venue, t.time);
          trace((previous) => ({
            ...Object.fromEntries(Object.entries(previous).slice(-23)),
            [id]: route,
          }));
          if (!locked && !snapshot.choice) choose(chosen, false);
        }}
      />
      <header>
        <div className="logo">
          <svg
            width="39"
            height="35"
            viewBox="0 0 44 38"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
          >
            <path d="M4 27h36M8 32h28M6 23a16 16 0 0 1 32 0M22 7V4m-3 0h6" />
            <path d="M12 21q1-5 6-7" strokeWidth="1.7" />
          </svg>
          side table<i>.</i>
        </div>
        <button className="location" onClick={more}>
          <MapPin size={16} /> Montréal <small>·</small> {time}
          <ChevronDown size={15} />
        </button>
        <nav>
          {room && (
            <button className="sync" onClick={sharePlan}>
              <i />
              {connected ? tr("Live", "Direct") : "…"}
            </button>
          )}
          <button
            aria-label={tr("Français", "English")}
            onClick={() => {
              voice.stop();
              language(!fr);
              localWrite("fr", !fr);
            }}
          >
            {fr ? "EN" : "FR"}
          </button>
          <button
            className="kb-open"
            aria-label={tr("Knowledge base", "Base de connaissances")}
            title={tr("Knowledge base", "Base de connaissances")}
            onClick={() => inspect({ id: "" })}
          >
            <BookOpen size={17} />
            <span>{tr("Knowledge base", "Base de connaissances")}</span>
          </button>
          <button title={tr("Saved", "Favoris")} onClick={() => open("saved")}>
            <Bookmark size={18} fill={saved.length ? "currentColor" : "none"} />
            <span>
              {tr("Saved", "Favoris")}
              {saved.length ? " · " + saved.length : ""}
            </span>
          </button>
          <button className="share" title={tr("Share table", "Partager")} onClick={sharePlan}>
            <Share2 size={16} />
            <span>{tr("Share", "Partager")}</span>
          </button>
        </nav>
      </header>
      <aside ref={panel} className="concierge">
        {conversing && !tasting ? (
          <Conversation
            voice={voice}
            fr={fr}
            table={t}
            speaker={speaker}
            speakAs={speakAs}
            size={seatParty}
            match={chosen}
            review={review}
            open={() => chosen && choose(chosen)}
            tour={tour}
            local={deviceVoice}
            send={(text) => {
              send(text);
              voice.navigate("filters");
            }}
          />
        ) : (
          <>
            <div className="intro">
              <div className="pre">
                <span
                  className="spark"
                  title={
                    liveVoice
                      ? deviceVoice
                        ? "Whisper · Montréal planner"
                        : services.voiceModel + " · LiveKit"
                      : tr(
                          "Local planner · Browser dictation",
                          "Planificateur local · Dictée du navigateur",
                        )
                  }
                >
                  <Sparkles size={15} />{" "}
                  {liveVoice && (voice.state === "listening" || voice.state === "speaking")
                    ? deviceVoice
                      ? tr("On-device voice", "Voix locale")
                      : tr("Live concierge", "Concierge vocal")
                    : tr("Your concierge", "Conciergerie")}
                </span>
                {inSession && (
                  <button
                    className="ghost reset"
                    title={tr("Start over", "Recommencer")}
                    onClick={reset}
                  >
                    <RotateCcw size={16} />
                  </button>
                )}
              </div>
              {!tasting && <Spirit voice={voice} locked={locked} fr={fr} />}
              <h1>
                {hero}
                {!inSession && " "}
                {!inSession && <em>{tr("we eat?", "manger ?")}</em>}
              </h1>
              <p
                className={
                  (!conversing && voice.caption) || explanation ? "prompt important" : "prompt"
                }
                aria-live="polite"
              >
                {locked && venue
                  ? venue.name + " · " + venue.area
                  : (!conversing && voice.caption) || prompt}
              </p>
            </div>
            {!locked && (
              <>
                <form
                  className="ask"
                  onSubmit={(e) => {
                    e.preventDefault();
                    voice.stop();
                    send(input);
                  }}
                >
                  <button
                    type="button"
                    onClick={voice.toggle}
                    title={
                      voice.state === "off"
                        ? liveVoice
                          ? deviceVoice
                            ? "Whisper"
                            : "LiveKit"
                          : tr("Voice input", "Dictée")
                        : tr("Stop", "Arrêter")
                    }
                    aria-label={tr("Microphone", "Micro")}
                    aria-pressed={voice.state !== "off"}
                    className="mic"
                  >
                    {voice.state === "off" ? <Mic /> : <Square size={15} fill="currentColor" />}
                  </button>
                  <input
                    aria-label={tr("Ask the concierge", "Votre demande")}
                    value={input}
                    onChange={(e) => type(e.target.value)}
                    placeholder={
                      voice.state === "listening"
                        ? tr("Listening…", "À l’écoute…")
                        : voice.state === "connecting"
                          ? tr("Connecting…", "Connexion…")
                          : voice.state === "speaking"
                            ? tr("Speaking…", "Réponse…")
                            : t.people.length > 1
                              ? personName(t.people[speaker]?.name || "You") +
                                " · " +
                                tr("Add a note…", "Ajoutez une note…")
                              : tr("Tell me what you’re craving…", "De quoi avez-vous envie ?")
                    }
                    maxLength={450}
                  />
                  <button className="submit" title={tr("Send", "Envoyer")} disabled={!input.trim()}>
                    <ArrowUp size={18} />
                  </button>
                </form>
                {voiceCheck && (
                  <div className="voice-status voice-check" role="status">
                    {liveVoice && voice.state === "off" && (
                      <button type="button" className="voice-mode" onClick={voice.toggle}>
                        {tour ? "Run guided test" : "Run voice test"}
                      </button>
                    )}
                    <small>
                      {!liveVoice
                        ? room
                          ? "Open a private map to test voice."
                          : "Double-click Open-Montreal.command in Finder. Use the new tab to test Realtime."
                        : voice.report ||
                          (tour
                            ? "Greeting and menu · no microphone · uses LiveKit quota"
                            : deviceVoice
                              ? "Two local requests · Whisper · no microphone"
                              : "Two generated requests · no microphone · uses LiveKit quota")}
                    </small>
                  </div>
                )}
                {!voiceCheck &&
                  !services.voice &&
                  !deviceVoice &&
                  voice.state === "off" &&
                  (services.connected || services.voiceState === "offline") && (
                    <div className="voice-status" role="status">
                      {services.voiceState === "offline" ? (
                        tr(
                          "Server offline · Reopen Side Table",
                          "Serveur hors ligne · Rouvrez Side Table",
                        )
                      ) : (
                        <a
                          className="voice-mode"
                          href="/montreal-voice.html"
                          target="_blank"
                          rel="noreferrer"
                        >
                          {supportsDictation()
                            ? tr(
                                "Browser dictation · Voice setup",
                                "Dictée du navigateur · Configuration",
                              )
                            : tr("Voice unavailable · Setup", "Voix indisponible · Configuration")}
                        </a>
                      )}
                    </div>
                  )}
                {deviceVoice && !voiceCheck && !services.voice && voice.state === "off" && (
                  <div className="voice-status">
                    <span>{tr("Voice on this Mac", "Voix sur ce Mac")}</span>
                    <a
                      className="voice-mode"
                      href="/montreal?voice=test"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {tr("Test voice", "Tester la voix")}
                    </a>
                  </div>
                )}
                {services.voice && !voiceCheck && voice.state === "off" && (
                  <div className="voice-status">
                    <button className="voice-mode" onClick={() => useDictation(!dictation)}>
                      {services.deviceSpeech
                        ? cloudVoice
                          ? tr("Realtime · Use local voice", "Realtime · Voix locale")
                          : tr("Local voice · Use Realtime", "Voix locale · Realtime")
                        : liveVoice
                          ? tr("Realtime · Switch to dictation", "Realtime · Passer à la dictée")
                          : tr(
                              "Dictation · Switch to live voice",
                              "Dictée · Passer à la conversation",
                            )}
                    </button>
                  </div>
                )}
                {voice.state !== "off" && (
                  <div className="voice-status" role="status">
                    <span>
                      {voice.state === "listening"
                        ? tr("Listening", "À l’écoute")
                        : voice.state === "speaking"
                          ? tr("Speaking", "Réponse")
                          : tr("Connecting…", "Connexion…")}
                    </span>
                    {!liveVoice && (
                      <label>
                        <input
                          type="checkbox"
                          checked={voice.handsFree}
                          onChange={(e) => voice.enableHandsFree(e.target.checked)}
                        />
                        {tr("Listen for follow-ups", "Écouter mes réponses")}
                      </label>
                    )}
                  </div>
                )}
                {inSession && voice.state === "off" && (
                  <Replies table={t} results={results} fr={fr} send={send} />
                )}
                {!inSession ? (
                  <div className="first">
                    <div className="chips">
                      {[
                        tr("Vegetarian", "Végétarien"),
                        tr("Pizza for two", "Pizza pour deux"),
                        t.area === centre
                          ? tr("Something crispy", "Du croustillant")
                          : tr("Downtown", "Centre-ville"),
                      ].map((x, i) => (
                        <button
                          key={x}
                          onClick={() =>
                            send(i === 2 ? (t.area === centre ? "crispy" : "downtown core") : x)
                          }
                        >
                          {x}
                        </button>
                      ))}
                    </div>
                    <div className="line" />
                    <button
                      className="example"
                      onClick={() =>
                        update({ ...example(), area: t.area === centre ? centre : "" })
                      }
                    >
                      <span className="faces">
                        {["Edson", "Lucas", "Sophie"].map((n, i) => (
                          <Portrait key={n} i={i} name={n} />
                        ))}
                      </span>
                      <span>
                        {tr("Try a dinner for three", "Essayer un dîner à trois")}
                        <small>{tr("Explore a sample plan", "Explorer un exemple")}</small>
                      </span>
                      <ArrowRight size={17} />
                    </button>
                    <button className="setup" onClick={review}>
                      <UsersRound size={16} />
                      {tr("Set up my table", "Créer ma table")}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="line" />
                    <div className="notes-title">
                      <button onClick={review}>
                        <NotebookPen size={15} />
                        {tr("Table notes", "Notes")} <ChevronRight size={14} />
                      </button>
                      <div className="compact-guests">
                        {t.people.map((p, i) => (
                          <button
                            key={i}
                            title={tr("Speak as ", "Parler comme ") + p.name}
                            aria-pressed={speaker === i}
                            onClick={() => speakAs(i)}
                          >
                            <Portrait i={p.avatar ?? i} name={p.name} />
                          </button>
                        ))}
                      </div>
                      <button className="edit" onClick={review}>
                        <SlidersHorizontal size={15} />
                        {tr("Edit", "Modifier")}
                      </button>
                    </div>
                    <div className="roster">
                      {t.people.map((p, i) => {
                        const M = modes[p.mode],
                          trip = chosen?.trips[i];
                        return (
                          <button
                            title={tr("Speak as ", "Parler comme ") + p.name}
                            onClick={() => speakAs(i)}
                            aria-pressed={speaker === i}
                            key={i}
                            style={{ "--guest": tint[i] } as CSSProperties}
                          >
                            <Portrait i={p.avatar ?? i} name={p.name} />
                            <span>
                              {personName(p.name)}{" "}
                              <small>
                                {[
                                  p.wish,
                                  p.diet === "vegan"
                                    ? "Vegan"
                                    : p.diet === "vegetarian"
                                      ? tr("Vegetarian", "Végé")
                                      : "",
                                  p.origin || tr("Add origin", "Départ ?"),
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </small>
                            </span>
                            <M size={16} />
                            {trip && (
                              <b>
                                {trip.estimated ? "~" : ""}
                                {trip.minutes} min
                              </b>
                            )}
                          </button>
                        );
                      })}
                    </div>
                    <button className="preferences" onClick={review}>
                      {[
                        t.q,
                        t.photosOnly && tr("With photos", "Avec photos"),
                        t.vibe,
                        t.area,
                        t.time,
                        budgetLabel(t, fr),
                        t.avoid && "− " + t.avoid,
                        t.warning && "⚠",
                      ]
                        .filter(Boolean)
                        .join("  ·  ") || tr("+ Add preferences", "+ Préférences")}
                    </button>
                    {t.photosOnly && (
                      <button
                        className="filter-clear"
                        onClick={() => update({ ...t, photosOnly: false })}
                      >
                        {tr("With photos", "Avec photos")}
                        <X size={12} />
                      </button>
                    )}
                    {last && (
                      <small className="last" title={last}>
                        “{last}”
                      </small>
                    )}
                    {chosen && t.people.length > 0 && (
                      <div className="next-steps">
                        <button onClick={() => choose(chosen)}>
                          {tr("See your dishes", "Voir les plats")}
                          <ArrowUpRight size={14} />
                        </button>
                        {results.length > 1 && (
                          <button onClick={() => send(fr ? "Suivant" : "Next")}>
                            {tr("Another option", "Autre choix")}
                            <ChevronRight size={14} />
                          </button>
                        )}
                      </div>
                    )}
                    {chosen?.trips.some((r) => r?.estimated) && (
                      <small className="fine">{summaryNote}</small>
                    )}
                    {!chosen && (
                      <button className="cta" onClick={review}>
                        {tr("Adjust my notes", "Modifier mes notes")}
                      </button>
                    )}
                  </>
                )}
              </>
            )}
            {locked && chosen && (
              <>
                <Order t={t} match={chosen} fr={fr} />
                <button className="cta" onClick={() => open("review")}>
                  {tr("View plan", "Voir le plan")}
                  <ArrowRight />
                </button>
                <button className="plain" onClick={() => change({ ...snapshot, locked: false })}>
                  {tr("Change plan", "Modifier le plan")}
                </button>
              </>
            )}
          </>
        )}
      </aside>
      {liveResults && (
        <MatchList
          key={JSON.stringify([
            speaker,
            t.q,
            guestFilter?.wish,
            guestFilter?.diet,
            t.area,
            t.photosOnly,
            t.budget,
            t.budgetExclusive,
            t.total,
          ])}
          table={t}
          results={results}
          chosen={chosen}
          speaker={speaker}
          fr={fr}
          update={adjustFilter}
          preview={previewMatch}
          open={(m, dish) => choose(m, true, dish)}
          search={more}
          review={review}
        />
      )}
      <section className="deck">
        <div className="deckbar">
          <button
            className="browse"
            onClick={() => {
              more();
              if (!inSession) setGallery(true);
            }}
          >
            {locked
              ? tr("Your destination", "Votre destination")
              : inSession
                ? tr("For your table", "Pour votre table")
                : tr("Tonight’s picks", "Choix du soir")}
            {!locked && <ChevronRight size={17} />}
          </button>
          {!locked && (
            <>
              {!!list.length && (
                <button
                  title={tr("Toggle list", "Afficher la liste")}
                  aria-pressed={cardsOpen}
                  className="round list-switch"
                  onClick={() => showCards(!cardsOpen)}
                >
                  <List size={16} />
                </button>
              )}
              <button className="search" title={tr("Explore dishes", "Explorer")} onClick={more}>
                <Search size={15} />
                <span>{tr("Explore dishes", "Explorer les plats")}</span>
              </button>
              {results.length > 3 && (
                <>
                  <button
                    className="round"
                    title={tr("Previous", "Retour")}
                    onClick={() => {
                      const start = pageStart
                        ? pageStart - 3
                        : Math.floor((results.length - 1) / 3) * 3;
                      turn(start);
                      choose(results[start], false);
                    }}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className="round"
                    title={tr("Next", "Suivant")}
                    onClick={() => {
                      const start = pageStart + 3 >= results.length ? 0 : pageStart + 3;
                      turn(start);
                      choose(results[start], false);
                    }}
                  >
                    <ChevronRight />
                  </button>
                </>
              )}
            </>
          )}
        </div>
        <div className="cards">
          {list.map((m) => (
            <button
              className="card"
              key={m.venue.id}
              aria-pressed={m === chosen}
              onClick={() => choose(m)}
            >
              <Photo fr={fr} dish={m.order[speaker] || m.dish} venue={m.venue} />
              <span className="cardtext">
                <span className="neighborhood" title={m.venue.address}>
                  {centralArea(t.area) || t.area === "Centre-Ville"
                    ? m.venue.address.split(",")[0]
                    : m.venue.area}
                </span>
                <strong>{(m.order[speaker] || m.dish).name}</strong>
                <small>{m.venue.name}</small>
                <b>
                  {titlePrice(m, fr)}{" "}
                  {m.total !== null && m.order.length > 1 && (
                    <small>
                      · {m.order.length} {tr("guests", "pers.")}
                    </small>
                  )}
                </b>
              </span>
              <ArrowUpRight className="corner" size={15} />
            </button>
          ))}
          {!list.length && (
            <button
              className="no-results"
              onClick={
                t.photosOnly && !t.warning ? () => update({ ...t, photosOnly: false }) : review
              }
            >
              {t.photosOnly && !t.warning
                ? tr("Include dishes without photos", "Inclure les plats sans photo")
                : t.warning
                  ? tr("Check dietary notes", "Vérifier les restrictions")
                  : tr("No exact match. Edit your table", "Aucun résultat. Modifier les critères")}
              <ArrowRight size={18} />
            </button>
          )}
        </div>
      </section>

      {sheet === "notes" && (
        <Modal title={tr("Table notes", "Notes de table")} close={() => open(null)}>
          <form
            className="editor"
            onSubmit={(e) => {
              e.preventDefault();
              if (room && JSON.stringify(t) !== JSON.stringify(draftBase.current)) {
                review();
                toast(
                  tr(
                    "The table changed. Please review the latest notes.",
                    "La table a changé. Vérifiez les dernières notes.",
                  ),
                );
                return;
              }
              update(draft);
            }}
          >
            <div className="row">
              <h3>{tr("Guests", "Invités")}</h3>
              <button
                type="button"
                disabled={draft.people.length === 6}
                onClick={() => edit(resize(copyTable(draft), draft.people.length + 1))}
              >
                <Plus size={16} />
                {tr("Add guest", "Ajouter")}
              </button>
            </div>
            {draft.people.map((p, i) => {
              const patch = (delta: Partial<typeof p>) =>
                edit({
                  ...draft,
                  people: draft.people.map((old, n) => (n === i ? { ...old, ...delta } : old)),
                });
              return (
                <div key={i} className="editperson">
                  <div className="row">
                    <button
                      className="pick-face"
                      type="button"
                      title={tr("Change portrait", "Changer de portrait")}
                      onClick={() => patch({ avatar: ((p.avatar ?? i) + 1) % 6 })}
                    >
                      <Portrait i={p.avatar ?? i} name={p.name} />
                      <RotateCcw size={12} />
                    </button>
                    <input
                      required
                      maxLength={35}
                      aria-label={tr("Guest name", "Nom") + (i + 1)}
                      value={p.name}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                    <button
                      title={tr("Remove", "Supprimer")}
                      type="button"
                      disabled={draft.people.length === 1}
                      onClick={() =>
                        edit({ ...draft, people: draft.people.filter((_, n) => i !== n) })
                      }
                    >
                      <Minus size={16} />
                    </button>
                  </div>
                  <div className="fields">
                    <label>
                      {tr("From", "Départ")}
                      <select value={p.origin} onChange={(e) => patch({ origin: e.target.value })}>
                        <option value="">{tr("Area or métro", "Quartier ou métro")}</option>
                        {Object.keys(origins)
                          .sort()
                          .map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                      </select>
                    </label>
                    <label>
                      {tr("Travel", "Transport")}
                      <select
                        value={p.mode}
                        onChange={(e) => patch({ mode: e.target.value as Mode })}
                      >
                        {Object.entries(labels).map(([value, label]) => (
                          <option value={value} key={value}>
                            {label[Number(fr)]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {tr("Diet", "Régime")}
                      <select
                        value={p.diet}
                        onChange={(e) => patch({ diet: e.target.value as Diet })}
                      >
                        <option value="any">{tr("Any", "Tous")}</option>
                        <option value="vegetarian">{tr("Vegetarian", "Végétarien")}</option>
                        <option value="vegan">Vegan</option>
                      </select>
                    </label>
                    <label>
                      {tr("Craving", "Envie")}
                      <input
                        value={p.wish}
                        maxLength={80}
                        onChange={(e) => patch({ wish: e.target.value })}
                        placeholder={tr("Group choice", "Choix commun")}
                      />
                    </label>
                  </div>
                </div>
              );
            })}
            <h3>{tr("For everyone", "Pour tous")}</h3>
            <div className="fields">
              <label>
                {tr("Dish or cuisine", "Plat ou cuisine")}
                <input
                  value={draft.q}
                  onChange={(e) => edit({ ...draft, q: e.target.value })}
                  placeholder="Ramen, pizza…"
                />
              </label>
              <label>
                {tr("Montréal time", "Heure de Montréal")}
                <input
                  type="time"
                  value={draft.time}
                  onChange={(e) => edit({ ...draft, time: e.target.value })}
                />
              </label>
              <label>
                {draft.budgetExclusive
                  ? tr("Under (CA$)", "Moins de ($ CA)")
                  : tr("Up to (CA$)", "Jusqu’à ($ CA)")}
                <input
                  placeholder={tr("Any amount", "Libre")}
                  type="number"
                  min="0"
                  step=".01"
                  max="9999"
                  value={draft.budget === null ? "" : draft.budget / 100}
                  onChange={(e) =>
                    edit({
                      ...draft,
                      budgetExclusive: e.target.value === "" ? undefined : draft.budgetExclusive,
                      budget: e.target.value === "" ? null : Math.round(+e.target.value * 100),
                    })
                  }
                />
              </label>
              <label>
                {tr("Applies to", "Pour")}
                <select
                  value={draft.total ? "total" : "each"}
                  onChange={(e) => edit({ ...draft, total: e.target.value === "total" })}
                >
                  <option value="each">{tr("Per guest", "Par personne")}</option>
                  <option value="total">{tr("Whole table", "Toute la table")}</option>
                </select>
              </label>
              <label>
                {tr("Area", "Quartier")}
                <select
                  value={draft.area}
                  onChange={(e) => edit({ ...draft, area: e.target.value })}
                >
                  <option value="">{tr("Anywhere", "Partout")}</option>
                  {locNames.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Occasion / vibe", "Occasion / ambiance")}
                <input
                  value={draft.vibe}
                  maxLength={80}
                  onChange={(e) => edit({ ...draft, vibe: e.target.value })}
                />
              </label>
              <label>
                {tr("Avoid", "Éviter")}
                <input
                  value={draft.avoid}
                  maxLength={200}
                  onChange={(e) => edit({ ...draft, avoid: e.target.value })}
                />
              </label>
              <label>
                {tr("Allergy / restriction", "Allergie / restriction")}
                <input
                  value={draft.warning}
                  maxLength={450}
                  onChange={(e) => edit({ ...draft, warning: e.target.value })}
                />
              </label>
            </div>
            <p className="fine">
              {tr(
                "Use the nearest listed stop or area. Allergy notes pause recommendations until cleared.",
                "Choisissez un point de départ proche. Toute note d’allergie met les suggestions en pause.",
              )}
            </p>
            <button className="cta">
              {tr("Update table", "Mettre à jour")}
              <ArrowRight />
            </button>
          </form>
        </Modal>
      )}
      {anchor && (
        <Tasting
          fr={fr}
          venue={anchor}
          table={t}
          speaker={speaker}
          speakAs={speakAs}
          preferred={courses.filter((c) => c.preferred).map((c) => c.dish)}
          menuOrder={menuOrder}
          menu={courses.map((c) => c.dish)}
          match={featured?.match}
          dish={displayed}
          picked={picked}
          pinDish={pinDish}
          readyToConfirm={readyToConfirm}
          fillPicks={fillPicks}
          close={() => {
            voice.navigate("map");
            open(null);
            viewSources(false);
            explain("");
          }}
          select={changeCourse}
          send={(text) => {
            voice.navigate("filters");
            return askMenu(text);
          }}
          prompt={explanation || menuNote}
          canUndo={!!(undo || t.q || t.people[speaker]?.wish || t.photosOnly)}
          voice={voice}
          tour={tour}
          live={liveVoice}
          order={featured && <Order t={t} match={featured.match} fr={fr} />}
          sources={
            evidenceRecord && (
              <Sources
                key={evidenceRecord.id}
                data={evidenceRecord}
                inspect={() => inspect({ id: evidenceRecord.id })}
                expanded={evidence}
                fr={fr}
                place={services.places.includes(anchor.id)}
                searchLookup={services.searchLookup}
                post={services.posts[anchor.id]}
              />
            )
          }
          save={savePick}
          saved={saved.some(
            (s) => !s.locked && s.choice === anchor.id && s.dish === displayed?.name,
          )}
          confirm={confirm}
          review={review}
          directions={
            featured
              ? directions(featured.match)
              : "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(anchor.address + ", Montréal")
          }
          openEvidence={evidence}
          reset={() => {
            voice.navigate("filters");
            explain("");
            respond(
              menuReply(
                undo?.table ?? refineMenu(t, speaker, "show all"),
                undo?.dish,
                undo?.order ?? "recommended",
              ),
            );
            beforeFilters.current = null;
          }}
        />
      )}
      {sheet === "search" && (
        <Modal title={tr("Explore dishes", "Explorer les plats")} close={() => open(null)}>
          <form
            className="find"
            onSubmit={(e) => {
              e.preventDefault();
              if (search.trim() || gallery !== !!t.photosOnly) {
                update(searchTable);
                find("");
              }
            }}
          >
            <Search size={19} />
            <input
              aria-label={tr("Dish search", "Recherche")}
              autoFocus
              placeholder={tr("Try mushroom risotto…", "Risotto aux champignons…")}
              value={search}
              maxLength={200}
              onChange={(e) => find(e.target.value)}
            />
            <button title={tr("Show on map", "Voir sur la carte")}>
              <ArrowRight size={20} />
            </button>
          </form>
          <div className="chips">
            <button aria-pressed={gallery} onClick={() => setGallery(!gallery)}>
              {tr("With photos", "Avec photos")}
            </button>
            {["Ramen", "Pizza", "Risotto", "Tacos", "Poutine", "Curry"].map((k) => (
              <button key={k} onClick={() => find(k)}>
                {k}
              </button>
            ))}
          </div>
          {t.people.length > 1 && (
            <div className="role-picker">
              <span>{tr("Pick for", "Pour")}</span>
              {t.people.map((p, i) => (
                <button aria-pressed={searcher === i} key={i} onClick={() => who(i)}>
                  <Portrait i={p.avatar ?? i} name={p.name} />
                  {personName(p.name)}
                </button>
              ))}
            </div>
          )}
          <p className="fine">
            {tr(
              "Dish prices in CAD before tax and tip",
              "Prix par plat en dollars canadiens avant taxes et pourboire",
            )}
          </p>
          {gallery ? (
            <div className="gallery-grid">
              {groups.map(([dish, matches]) => {
                const first = matches[0];
                return (
                  <article key={first.venue.id + dish.name}>
                    <button className="plate" onClick={() => pickFromMenu(first, dish)}>
                      <Photo fr={fr} dish={dish} venue={first.venue} />
                      {dish.cents !== null && <b>{money(dish.cents, fr)}</b>}
                      <span>{first.venue.name}</span>
                      <strong>{dish.name}</strong>
                    </button>
                    <div className="branches">
                      {matches.map((m) => (
                        <button key={m.venue.id} onClick={() => pickFromMenu(m, dish)}>
                          <MapPin size={11} />
                          {m.venue.area}
                        </button>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            searchList.map(({ match: m, dish }) => (
              <button
                className="menu-row"
                key={m.venue.id + ":" + dish.name}
                onClick={() => pickFromMenu(m, dish)}
              >
                <Photo fr={fr} dish={dish} venue={m.venue} />
                <span>
                  {dish.name}
                  <small>
                    {m.venue.name} · {m.venue.area}
                  </small>
                </span>
                <b>{dish.cents == null ? "—" : money(dish.cents, fr)}</b>
              </button>
            ))
          )}
          {!searchList.length && (
            <button className="plain" onClick={review}>
              {tr("No match. Adjust notes", "Aucun résultat. Modifier les notes")}
            </button>
          )}
        </Modal>
      )}
      {sheet === "saved" && (
        <Modal title={tr("Saved tables", "Tables enregistrées")} close={() => open(null)}>
          {!saved.length && (
            <p>
              {tr(
                "Tap the heart on a dish to save it here.",
                "Appuyez sur le cœur pour enregistrer un plat.",
              )}
            </p>
          )}
          {saved.map((s, i) => {
            const v = venues.find((v) => v.id === s.choice);
            const plan = s.locked
              ? rank(s.table).find((match) => match.venue.id === s.choice)
              : undefined;
            const count = s.table.people.length || 1;
            const guests =
              count + (count === 1 ? tr(" guest", " personne") : tr(" guests", " personnes"));
            return (
              v && (
                <div className="row" key={i}>
                  <button
                    className="menu-row"
                    disabled={s.locked && !plan}
                    onClick={() => {
                      set(s);
                      open(s.locked ? "review" : "details");
                    }}
                  >
                    <span>
                      {s.locked ? v.name + " · " + v.area : s.dish}
                      <small>
                        {s.locked
                          ? guests +
                            " · " +
                            (plan
                              ? (plan.total === null ? "" : tr("Subtotal ", "Sous-total ")) +
                                titlePrice(plan, fr)
                              : tr("No longer available", "Ce choix n’est plus disponible"))
                          : v.name + " · " + v.area}
                      </small>
                    </span>
                  </button>
                  <button
                    title={tr("Remove", "Supprimer")}
                    onClick={() => {
                      const a = saved.filter((_, j) => j !== i);
                      if (localWrite("saved", a)) save(a);
                    }}
                  >
                    <X size={17} />
                  </button>
                </div>
              )
            );
          })}
          <p className="fine">
            {tr(
              "Saved on this device, including guest notes.",
              "Les notes sont enregistrées sur cet appareil.",
            )}
          </p>
        </Modal>
      )}
      {sheet === "review" && chosen && venue && (
        <Modal title={tr("Dinner plan", "Votre plan")} close={() => open(null)}>
          <h3>
            {venue.name} · {venue.area}
          </h3>
          <p>
            {venue.address} {t.time && " · " + t.time}
          </p>
          <Order t={t} match={chosen} fr={fr} />
          <p className="fine">
            {warning} {tr("No reservation has been made.", "Aucune réservation effectuée.")}
          </p>
          <div className="links">
            <a href={directions(chosen)} target="_blank" rel="noreferrer">
              <Navigation size={15} />
              {tr("Directions", "Itinéraire")}
            </a>
            {venue.reservation && (
              <a href={venue.reservation} target="_blank" rel="noreferrer">
                {tr("Reserve", "Réserver")} ↗
              </a>
            )}
          </div>
          <button className="cta" onClick={sharePlan}>
            <Share2 />
            {tr("Share plan", "Partager")}
          </button>
        </Modal>
      )}
      {sheet === "share" && (
        <Modal title={tr("Share a table", "Partager une table")} close={() => open(null)}>
          {summary && (
            <>
              <textarea
                aria-label="Plan"
                value={summary}
                readOnly
                onFocus={(e) => e.target.select()}
              />
              <button className="cta" onClick={() => void copy(summary)}>
                <Copy />
                {tr("Copy dinner plan", "Copier le plan")}
              </button>
            </>
          )}
          {!services.connected && (
            <p className="fine">
              {tr(
                "Standalone preview. You can copy your plan. Live invitations require the local server.",
                "Aperçu autonome. Vous pouvez copier le plan. Les invitations en direct nécessitent le serveur local.",
              )}
            </p>
          )}
          {services.connected && (
            <>
              <p className="fine">
                {tr(
                  "Anyone with this link can see and edit guest notes and starting areas for two hours. On localhost, only this computer can open it.",
                  "Toute personne ayant le lien peut voir et modifier les notes et départs pendant deux heures. Sur localhost, seul cet ordinateur y a accès.",
                )}
              </p>
              {invite && <input readOnly value={invite} onFocus={(e) => e.target.select()} />}
              <button
                className="plain"
                onClick={async () => {
                  try {
                    const url = await share();
                    inviteLink(url);
                    await copy(url);
                  } catch {
                    toast(tr("Could not share this table", "Partage impossible"));
                  }
                }}
              >
                <Link2 size={16} />
                {invite
                  ? tr("Copy invite", "Copier le lien")
                  : tr("Create live invite", "Créer un lien")}
              </button>
              {room && (
                <button
                  className="plain"
                  onClick={() => {
                    leave();
                    open(null);
                  }}
                >
                  {tr("Leave shared table", "Quitter la table")}
                </button>
              )}
            </>
          )}
        </Modal>
      )}
      {message && <Feedback message={message} modal={!!sheet} />}
    </main>
  );
}
function Feedback({ message, modal }: { message: string; modal: boolean }) {
  const [host, attach] = useState<Element | null>(null);
  useEffect(() => attach(modal ? document.querySelector("dialog") : null), [modal, message]);
  const note = (
    <div className="toast" role="status">
      {message}
    </div>
  );
  return host && host.isConnected ? createPortal(note, host) : note;
}
function Order({ t, match: m, fr }: { t: Table; match: Match; fr: boolean }) {
  return (
    <div className="order">
      {m.order.map((dish, i) => {
        const p = t.people[i] || guest(i),
          r = m.trips[i],
          M = modes[p.mode];
        return (
          <div className="row" key={i}>
            <Portrait i={p.avatar ?? i} name={p.name} />
            <span>
              {p.name} · {dish.name}
              <small>
                {p.origin || m.venue.area}
                {r ? " · " + (r.estimated ? "~" : "") + r.minutes + " min" : ""}
              </small>
            </span>
            <b>{dish.cents != null ? money(dish.cents, fr) : "—"}</b>
            <a
              title={fr ? "Itinéraire" : "Directions"}
              href={directions(m, p.origin, p.mode)}
              target="_blank"
              rel="noreferrer"
            >
              <M size={17} />
            </a>
          </div>
        );
      })}
      <div className="row total">
        <span>{fr ? "Sous-total" : "Subtotal"} · CAD</span>
        <strong>{titlePrice(m, fr)}</strong>
      </div>
    </div>
  );
}
export const root = createRoot(document.getElementById("root")!);
const render = () => root.render(<App />);
if (/^https?:$/.test(location.protocol)) {
  fetch("/montreal-updates.json", { cache: "no-store", signal: AbortSignal.timeout(1800) })
    .then((r) => (r.ok ? r.json() : null))
    .then((snapshot) => {
      if (snapshot) applyUpdate(snapshot);
    })
    .catch(() => {})
    .finally(render);
} else render();
