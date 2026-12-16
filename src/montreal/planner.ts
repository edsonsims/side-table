import {
  centre,
  centralArea,
  zone,
  streetName,
  streets,
  areaMatch,
  metroFilter,
  nearbyMetro,
  stations,
} from "./centre";
import { metroRequest, stripMetro, unsupportedStop } from "./mapRequests";
import { flavorMatch, labelsFor, menuReview } from "./insights";
import {
  revision,
  venues,
  origins,
  money,
  type Dish,
  type Venue,
  type Mode,
  type Diet,
  type Point,
} from "./catalog";
import { paletteOf } from "./knowledge";
export type Guest = {
  name: string;
  avatar?: number;
  origin: string;
  mode: Mode;
  diet: Diet;
  wish: string;
  flexible?: boolean;
  dietChecked?: boolean;
};
export type Question = "origins" | "time" | "budget" | "dish";
export type Table = {
  people: Guest[];
  skipped?: Question[];
  q: string;
  photosOnly?: boolean;
  budget: number | null;
  budgetExclusive?: boolean;
  total: boolean;
  time: string;
  vibe: string;
  warning: string;
  area: string;
  avoid: string;
};
export function branchLabel(venue: Venue, results: Match[]) {
  const others = results.filter(({ venue: v }) => v.name === venue.name && v.id !== venue.id);
  if (!others.length) return venue.name;
  const sameArea = others.some(({ venue: v }) => v.area === venue.area);
  return venue.name + " · " + (sameArea ? venue.address : venue.area);
}

export function budgetLabel(t: Table, fr: boolean) {
  if (t.budget === null) return "";
  const scope = t.total ? (fr ? " au total" : " total") : fr ? " / pers." : " each";
  return (t.budgetExclusive ? "< " : "≤ ") + money(t.budget, fr) + scope;
}
export function copyTable(t: Table): Table {
  const copy = { ...t, people: t.people.map((person) => ({ ...person })) };
  if (t.skipped) copy.skipped = [...t.skipped];
  return copy;
}
export type Route = { minutes: number; path: Point[]; estimated: boolean; source?: "osrm" };
export type Trips = Record<string, Route>;
export type Match = {
  venue: Venue;
  order: Dish[];
  dish: Dish;
  total: number | null;
  trips: (Route | null)[];
  score: number;
};
export const tint = ["#ffab82", "#9cdff2", "#c9aeff", "#f7d777", "#95dbac", "#f6acca"];
export function guest(i: number): Guest {
  return { name: i ? "Guest " + (i + 1) : "You", origin: "", mode: "metro", diet: "any", wish: "" };
}
export const empty = (): Table => ({
  people: [],
  q: "",
  budget: null,
  total: false,
  time: "",
  vibe: "",
  warning: "",
  area: "",
  avoid: "",
});
export const example = (): Table => ({
  ...empty(),
  q: "Japanese",
  time: "19:30",
  budget: 4000,
  people: [
    { ...guest(0), name: "Edson", diet: "vegetarian", origin: "Mont-Royal", mode: "walk" },
    { ...guest(1), name: "Lucas", wish: "Tonkotsu", origin: "Centre-Ville" },
    { ...guest(2), name: "Sophie", origin: "Rosemont", mode: "bike" },
  ],
});
export const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/œ/g, "oe")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[-’']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const words: Record<string, string> = {
  pizza: "pizza",
  pizzas: "pizza",
  colorful: "colorful",
  colourful: "colorful",
  colore: "colorful",
  coloree: "colorful",
  colores: "colorful",
  colorees: "colorful",
  vibrant: "colorful",
  dore: "golden",
  doree: "golden",
  golden: "golden",
  vert: "green",
  verte: "green",
  green: "green",
  orange: "orange",
  rouge: "red",
  red: "red",
  ramen: "ramen",
  japanese: "japanese",
  japonais: "japanese",
  japonaise: "japanese",
  italian: "italian",
  italien: "italian",
  italienne: "italian",
  india: "indian",
  indien: "indian",
  indienne: "indian",
  mexicain: "mexican",
  mexicaine: "mexican",
  portugais: "portuguese",
  taco: "tacos",
  burger: "burger",
  burgers: "burger",
  chilli: "chilli",
  chili: "chilli",
  piment: "chilli",
  pates: "pasta",
  champignon: "mushroom",
  champignons: "mushroom",
  mushrooms: "mushroom",
  cremeux: "creamy",
  cremeuse: "creamy",
  spicy: "spicy",
  piquant: "spicy",
  piquante: "spicy",
  epices: "spicy",
  epicees: "spicy",
  releve: "spicy",
  croustillant: "crispy",
  croustillante: "crispy",
  grille: "grilled",
  grilled: "grilled",
  crispy: "crispy",
  creamy: "creamy",
  fume: "smoked",
  epice: "spicy",
  epicee: "spicy",
  bouillon: "broth",
  sesame: "sesame",
  poulet: "chicken",
  boeuf: "beef",
  porc: "pork",
  saumon: "salmon",
  fromage: "cheese",
  truffe: "truffle",
  riz: "rice",
  nouilles: "noodles",
  aubergine: "eggplant",
  petit: "small",
  sandwiches: "sandwich",
  salade: "salad",
  patate: "potato",
  sushi: "sushi",
  coffee: "coffee",
  cafe: "coffee",
  steak: "steak",
  pho: "pho",
  bagels: "bagel",
  bagel: "bagel",
  glace: "ice cream",
  seafood: "seafood",
  dessert: "dessert",
  fish: "fish",
  poisson: "fish",
  paella: "paella",
  dumplings: "dumplings",
  thai: "thai",
  korean: "korean",
  chinese: "chinese",
  chinois: "chinese",
  noodle: "noodles",
  hamburger: "burger",
  hamburgers: "burger",
  hamburguer: "burger",
  hamburguers: "burger",
  hamburgueres: "burger",
  cocktails: "cocktails",
  wine: "wine",
};
const tokenize = (s: string): string[] => fold(s).match(/[a-z0-9]+/g) ?? [];
const ignored = new Set(
  "la le du de et a d aux au des un en the you any meal food time tonight down and or with from for moi bon are would love have will is do on go your my that at in be of no as want near cafeine please evening bowl something restaurant canada montreal vegan veggie veggies veg you vegetarian i dinner plant meat one two three four five six here table less cheaper choice price whole new today tomorrow group downtown centre ville option options place places spots around take only before after menu under show dishes dish photos photo pictures picture somewhere special starting want try like more some good restaurant restaurants get would make please where can could our party coming choose available old just all each pour diner cherche une avec deux trois nous sans seulement dans veux moi".split(
    " ",
  ),
);
const searchWords = () =>
  new Set([
    ...venues
      .flatMap((v) => [v.name, v.cuisine, ...v.menu.map((d) => d.name + " " + d.tags)])
      .flatMap(tokenize),
    ...Object.keys(words),
    ...Object.values(words),
  ]);
let indexed = revision,
  keywords = searchWords();
function food(text: string) {
  if (indexed !== revision) {
    keywords = searchWords();
    indexed = revision;
  }
  const tokens = tokenize(text).filter(
    (t) =>
      t.length > 2 &&
      !/^(?:vegetari|vegan|vegetalien)/.test(t) &&
      !ignored.has(t) &&
      keywords.has(t),
  );
  return [...new Set(tokens.map((t) => words[t] ?? t))].join(" ");
}
const aliases: Record<string, string> = {
  "mount royal": "Mont-Royal",
  "mount royal park": "Parc du Mont-Royal",
  downtown: "Centre-Ville",
  plateau: "Le Plateau",
  "old montreal": "Vieux-Montréal",
  "old port": "Vieux-Port",
  "little italy": "Petite Italie",
  berri: "Berri-UQAM",
  concordia: "Guy-Concordia",
};
const areas = Object.entries({
  ...aliases,
  ...Object.fromEntries(Object.keys(origins).map((o) => [fold(o), o])),
}).sort(([a], [b]) => b.length - a.length);
export function originOf(s: string) {
  return (
    areas.find(([a]) =>
      (" " + fold(s).replace(/[.,!?]/g, " ") + " ").includes(" " + a + " "),
    )?.[1] || ""
  );
}
const numbers: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  un: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  sept: 7,
  huit: 8,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
};
export function resize(table: Table, n: number) {
  table.people = Array.from(
    { length: Math.min(6, Math.max(1, n)) },
    (_, i) => table.people[i] || guest(i),
  );
  return table;
}
const wantsAll = /(\b(everyone|all of us|we|all|nous|tout le monde|on veut|for us)\b)/;
const modeFrom = (s: string): Mode | undefined =>
  /\b(walk(?:ing|s)?|marche|pied|foot)\b/.test(s)
    ? "walk"
    : /\b(bik(?:es?|ing)|cycle|cycling|bixi|velo)\b/.test(s)
      ? "bike"
      : /\b(driv(?:e|ing|es)|car|auto|voiture|conduis)\b/.test(s)
        ? "drive"
        : /\b(metro|subway|train|transit|bus|commun)\b/.test(s)
          ? "metro"
          : undefined;
export const dietary = (s: string): Diet | undefined =>
  /\b(no longer vegan|no longer vegetarian|any diet|no restrictions|aucune restriction|omnivore)\b/.test(
    s,
  )
    ? "any"
    : /\b(vegan\w*|plant based|vegetalien\w*)\b/.test(s)
      ? "vegan"
      : /\b(vegetari\w*|veggies?|veg|meatless|no meat|sans viande)\b/.test(s)
        ? "vegetarian"
        : undefined;
// Use the same question for the spoken prompt, the reply buttons and short text replies.
export function nextQuestion(t: Table): Question | null {
  if (t.warning || !t.people.length) return null;
  if (t.people.some((p) => !p.origin) && !t.skipped?.includes("origins")) return "origins";
  if (!t.time && !t.skipped?.includes("time")) return "time";
  if (t.budget === null && !t.skipped?.includes("budget")) return "budget";
  if (!t.q && !t.people.some((p) => p.wish) && !t.skipped?.includes("dish")) return "dish";
  return null;
}
function skipQuestion(t: Table, question: Question) {
  t.skipped = [...new Set([...(t.skipped ?? []), question])];
  return t;
}
export function interpret(current: Table, raw: string, index = 0): Table {
  let text = raw.trim().slice(0, 480);
  const question = nextQuestion(current);
  const metro = metroRequest(fold(text), current.area);
  const reply = fold(text).replace(/[.?!]+$/, "");
  if (
    question &&
    /^(skip|skip it|pass|passer|on passe|plus tard|no preference|peu importe|flexible)$/.test(reply)
  )
    return skipQuestion(copyTable(current), question);
  if (
    question === "origins" &&
    /^(same|same place|same as me|same as before|pareil|meme endroit)$/.test(reply)
  ) {
    const next = copyTable(current);
    const start = next.people.find((p) => p.origin)?.origin;
    if (start) next.people.find((p) => !p.origin)!.origin = start;
    return next;
  }
  // A bare answer belongs to the last question. Explicit names and first-person turns take priority.
  const missing = current.people.findIndex((p) => !p.origin);
  if (
    missing >= 0 &&
    originOf(text) &&
    !/^(?:i |i['’]|je |moi |my |we |nous )/i.test(text) &&
    !current.people.some((p) => fold(text).startsWith(fold(p.name) + " "))
  )
    index = missing;
  if (current.people.length && /^\d{1,3}$/.test(text)) {
    const n = Number(text);
    if (question === "time" && n >= 1 && n <= 23) text += ":00";
    else if (question === "budget") text = "$" + text;
  }

  if (/^(start over|reset|recommencer|nouveau depart)$/i.test(text)) return empty();
  const t = copyTable(current);
  index = Math.max(0, index);
  text = text.replace(/\b(st|ste)\.\s*(?=catherine)/gi, "$1 ");
  let s = fold(text)
    .replace(/(\d),(\d\d)\b/g, "$1.$2")
    .replace(/\b[a-z]+\b/g, (m) => (Object.hasOwn(numbers, m) ? String(numbers[m]) : m));
  // "For two $35 total" contains both a head count and a dollar amount.
  s = s.replace(
    /(\b(?:for|pour|party of|group of|we are|nous sommes) [1-6])\s+(?=\$\s*\d)/g,
    "$1, ",
  );
  if (
    /\b(?:(?:with(?: real)?|only|avec|just|show me|show|voir|montre moi|has) (?:a |des |les )?(?:pictures?|photos?|images?|pics?)|(?:pictures?|photos?|images?|pics?) (?:only|seulement|uniquement))\b/.test(
      s,
    )
  )
    t.photosOnly = true;
  if (
    /\b(?:all dishes|show all|include unphotographed|tous les plats|tout voir|without photos too)\b/.test(
      s,
    )
  )
    t.photosOnly = false;
  const party = s.match(
    /(?:\b(?:for|pour|party of|group of|we are|we re|there are|nous sommes|on est)\s+)([1-6])\b(?!\s*(?:\$|dollars|cad))|([1-6])\s*(?:people|guests|persons|personnes|of us|convives|amis|friends)\b/,
  );
  if (party)
    resize(t, Number(party[1] || party[2]) + (/\b[1-5] (?:amis|friends)\b/.test(s) ? 1 : 0));
  if (!t.people.length) resize(t, 1);
  if (
    !party &&
    t.people.length === 1 &&
    /\b(one|un|une)\b.+\b(and|et) (one|the other|un|une|l autre)\b/.test(fold(text))
  )
    resize(t, 2);
  const cash = (metro ? stripMetro(s) : s).match(
    /(?:\b(?:(under|less than|below|moins de)|up to|budget(?: of| de)?|max(?:imum)?|jusqu a)\s+\$?|\$)\s*(\d{1,4}(?:\.\d\d?)?)\b|(\d{1,4}(?:\.\d\d?)?)\s*(?:\$|cad\b|dollars?\b|bucks\b|each\b|per person\b|par personne\b)/,
  );
  if (cash) {
    t.budget = Math.round(Number(cash[2] || cash[3]) * 100);
    t.budgetExclusive = !!cash[1];
  }
  if (
    /\b(total|altogether|for everyone|for the group|tout compris|en tout|pour le groupe)\b/.test(s)
  )
    t.total = true;
  else if (/\b(each|per person|par personne|chacun|a head)\b/.test(s)) t.total = false;
  if (
    /(no budget|any price|sans budget|remove budget|no limit|pas de budget|sans limite)/.test(s)
  ) {
    t.budget = null;
    delete t.budgetExclusive;
    skipQuestion(t, "budget");
  }
  const tm = s
    .replace(/\bjusqu a (?=\d+(?:[.,]\d+)?(?:\s*\$|\b(?![:h])))/g, "")
    .replace(/(\d)\s+h\s*(\d\d)?\b/g, "$1h$2")
    .match(
      /\b([01]?\d|2[0-3])(?:[:h]([0-5]\d))\s*(am|pm)?\b|\b(1[0-2]|[1-9])\s*(am|pm|h)\b|\b(1[3-9]|2[0-3])h\b|\b(?:at|around|a|vers)\s+([01]?\d|2[0-3])\b(?!\s*(?:[:h]|\$|am|pm|dollars|cad|people|personnes))/,
    );
  if (tm) {
    let h = Number(tm[1] || tm[4] || tm[6] || tm[7]);
    const period = tm[3] || tm[5];
    if (period === "pm" && h < 12) h += 12;
    if (period === "am" && h === 12) h = 0;
    if (!period && h >= 5 && h <= 10) h += 12;
    t.time = String(h).padStart(2, "0") + ":" + (tm[2] || "00");
  }
  const vibe = s.match(
    /\b(romantic|romantique|intimate|intime|quiet|calme|lively|anime|festif|birthday|anniversaire|date night|cozy|cosy|casual)\b/,
  );
  if (vibe) t.vibe = vibe[0];
  if (
    /\b(allerg\w*|nut free|sans noix|celiac|coeliaque|gluten|halal|kosher|casher|dairy free|lactose|sans lait|intoleran\w*|anaphyla\w*|no nuts|no peanuts|no shellfish|sans arachides)\b/.test(
      s,
    )
  )
    t.warning = text;
  if (
    /\b(anything|all dishes|surprise me|show all|surprends moi|tous les plats|peu importe)\b/.test(
      s,
    )
  ) {
    t.q = "";
    skipQuestion(t, "dish");
    t.area = "";
    for (const p of t.people) p.wish = "";
  }
  if (/\b(anywhere|all areas|partout)\b/.test(s)) t.area = "";
  if (/\b(clear exclusions|no exclusions|aucune exclusion)\b/.test(s)) t.avoid = "";
  const negative =
    /\b(?:no|not|nothing|non|without|avoid|skip|anything but|sans|pas de|pas|rien de|evite)\s+(?:(?:the|too|very|trop) )?([a-z]+)/g;
  for (const hit of s.matchAll(negative)) {
    const excluded = food(hit[1]);
    if (!excluded) continue;
    t.avoid = [...new Set([...t.avoid.split(" "), excluded])].join(" ").trim();
    const drop = (q: string) =>
      q
        .split(" ")
        .filter((x) => x !== excluded)
        .join(" ");
    t.q = drop(t.q);
    for (const guest of t.people) guest.wish = drop(guest.wish);
  }
  const street = streetName(s);
  const core =
    /\b(downtown core|central downtown|central montreal|coeur du centre ville|centre ville central)\b/.test(
      s,
    );
  let at = Math.min(index, t.people.length - 1);
  let personal = false,
    portion = 0,
    groupFood = false;
  const from =
    /\b(?:from|starting at|leaving|coming from|depart de|pars de|part de|viens de|a partir de|je suis a|i m at|i am at|i m in|i live in|we are in|we re in|on est a|nous sommes a|au metro|de chez)\b/;
  for (const part of text.split(/(?:[,;.!?]\s*|\s+(?:and|et|but|mais)\s+)(?=[^\d])/i)) {
    const x = fold(part);
    if (!x) continue;
    const origin = originOf(metro ? stripMetro(x) : x);
    const nearStop =
      origin &&
      stations.some((s) => s.name === origin) &&
      /\b(near|by|around|close to|next to|pres de|pres du|autour de|proche de)\b/.test(x);
    const mode = modeFrom(
      metro ? stripMetro(x) : nearStop ? x.replace(/\b(metro|station|subway)\b/g, " ") : x,
    );
    const name = part
      .trim()
      .match(
        /^(?:(?:actually|finalement)\s+)?(?:i['’]m |i am |my name is |je m['’]appelle |moi c['’]est |this is )?([\p{Lu}][\p{L}'’-]{1,24})\b/iu,
      )?.[1];
    const intro = /^(?:i m|i am|my name is|je m appelle|moi c est|this is)\s/.test(x);
    const named =
      name &&
      !/^(?:we|i|je|my|myself|nous|i'm|i’m|on|at|no|near|from|a|le|la|party|pour|and|et|for|actually|finalement|in|want|vegan|vegetarian|walking|going|taking|hungry|allergic|craving|looking|coming|driving|leaving|the|what|show|just|something|one|two|three|four|five|six|everyone|there|now)$/i.test(
        name,
      ) &&
      !originOf(name) &&
      !food(name) &&
      !dietary(fold(name)) &&
      (intro ||
        t.people.some((p) => fold(p.name) === fold(name)) ||
        /^[\p{L}'’-]+\s+(?:is|will|from|wants|loves|comes|likes|walks|takes|drives|bikes|prefers|est|vient|prend|aime|part|veut|prefere)\b/iu.test(
          part.trim(),
        ));
    const companion =
      /^(?:(?:my |mon |ma )(?:friend|partner|wife|husband|boyfriend|girlfriend|ami|amie|conjoint|conjointe|femme|mari))\b/.test(
        x,
      );
    const servings = x.match(
      /^(one|un|une|the other|l autre|two|deux|three|trois|four|quatre|five|cinq|six|[1-6])\b/,
    );
    // A single French article is not a seat number. “Un hamburger, s'il
    // vous plaît” belongs to the speaker. Keep explicit group splits intact.
    const article =
      servings &&
      /^une?$/.test(servings[1]) &&
      !/\b(?:et|and|l autre|the other|mais|but)\b|[,;]\s*[1-6]\b/.test(s);
    const count =
      servings && t.people.length > 1 && (dietary(x) || food(x))
        ? numbers[servings[1]] || Number(servings[1]) || 1
        : 0;
    if (companion) {
      if (t.people.length < 2) resize(t, 2);
      at = index === 0 ? 1 : 0;
      personal = true;
    } else if (count) {
      at = Math.min(article ? index : portion, t.people.length - 1);
      portion += count;
      personal = true;
    } else if (named) {
      let n = t.people.findIndex((p) => fold(p.name) === fold(name));
      if (n < 0)
        n = intro
          ? at
          : t.people.findIndex(
              (p) => /^(Guest \d|You)$/.test(p.name) && !p.origin && !p.wish && p.diet === "any",
            );
      if (n < 0 && t.people.length < 6) {
        n = t.people.length;
        t.people.push(guest(n));
      }
      if (n >= 0) {
        at = n;
        t.people[at].name = name.charAt(0).toUpperCase() + name.slice(1);
        personal = true;
      }
    } else if (/^(i |my |je |moi )/.test(x)) {
      at = Math.min(index, t.people.length - 1);
      personal = false;
    }
    const p = t.people[at];
    const assignAll = wantsAll.test(x) && !count;
    const selected = assignAll ? t.people : t.people.slice(at, at + (count || 1));
    if (origin) {
      const target =
        (nearStop ||
          /\b(in|dans|autour de|pres du|pres de|a|au|near)\b/.test(x) ||
          (origin === "Centre-Ville" &&
            (question !== "origins" || !!food(x) || !current.people.length) &&
            !named &&
            !/^(i am|i m|je suis)\b/.test(x))) &&
        !from.test(x) &&
        !mode;
      if (target) {
        t.area = origin;
      } else if (from.test(x) || mode || fold(origin) === x || named || !food(x)) p.origin = origin;
    }
    const diet = dietary(x);
    for (const person of selected) {
      if (
        diet &&
        !(
          diet === "vegetarian" &&
          person.diet === "vegan" &&
          /\b(options?|places|restaurants|choices)\b/.test(x)
        )
      )
        person.diet = diet;
      if (mode) person.mode = mode;
    }
    let clean = (metro ? stripMetro(x) : x)
      .replace(/\b(?:(?:mon|notre|my|our) )?budget(?: est| is)?(?: de| of)?\b/g, " ")
      .replace(negative, " ")
      .replace(/\b(date night|no meat|sans viande)\b/g, " ")
      .replace(/\b(no longer vegan|no longer vegetarian|no restrictions|any diet)\b/g, " ");
    if (origin)
      for (const [label, key] of areas) if (key === origin) clean = clean.replace(label, " ");
    if (nearStop) clean = clean.replace(/\b(close to|near|metro|station|around|subway)\b/g, " ");
    if (street)
      clean = clean
        .replace(streets.find(([name]) => name === street)![1], " ")
        .replace(/\b(sur|rue|street|boulevard)\b/g, " ");
    if (core) clean = clean.replace(/\b(core|central|coeur)\b/g, " ");
    let craving = food(clean);
    if (craving) {
      if (craving.split(" ").includes("spicy") && /\b(?:actually|instead|finalement)\b/.test(x))
        t.avoid = t.avoid
          .split(" ")
          .filter((x) => x !== "spicy")
          .join(" ");
      if (
        (personal || (!party && /^(i want|i like|i love|je veux|je prefere)/.test(x))) &&
        !assignAll &&
        t.people.length > 1
      ) {
        for (const person of selected) person.wish = craving;
      } else {
        t.q =
          groupFood && !(assignAll || /instead|actually|finalement/.test(x))
            ? t.q + " " + craving
            : craving;
        groupFood = true;
        if (t.people.length === 1 || assignAll || /actually|finalement|instead/.test(s))
          for (const person of t.people) person.wish = "";
      }
    }
  }
  if (core) t.area = centre;
  if (street && !from.test(s)) t.area = street;
  if (metro) t.area = metro;
  // An unrecognized request must not accidentally look like a positive match.
  if (
    JSON.stringify(t) === JSON.stringify(current.people.length ? current : resize(empty(), 1)) &&
    !food(s) &&
    !(/\b(photos?|pictures?|images?|pics?)\b/.test(s) && t.photosOnly) &&
    !cash &&
    !party &&
    !modeFrom(s) &&
    !dietary(s) &&
    !originOf(s) &&
    !street &&
    !metro &&
    !core &&
    !tm &&
    !vibe &&
    !/^(hi|hello|bonjour|salut|hey|bonsoir|i am hungry|i m hungry|j ai faim|surprise me|anything|show all|what else|anywhere|no budget|any price|sans budget|remove budget|no limit|pas de budget|sans limite)\b/.test(
      s,
    )
  )
    t.q = text;
  return t;
}
export const routeKey = (g: Pick<Guest, "origin" | "mode">, v: Venue, time: string) =>
  g.origin + "|" + g.mode + "|" + v.id + "|" + time;
function estimate(g: Guest, v: Venue): Route | null {
  const a = origins[g.origin];
  if (!a) return null;
  const km = Math.hypot((a[0] - v.point[0]) * 78, (a[1] - v.point[1]) * 111);
  const [speed, wait] = { walk: [4.7, 0], metro: [20, 9], drive: [24, 5], bike: [15, 2] }[g.mode];
  return {
    minutes: Math.max(1, Math.ceil((km * 1.28 * 60) / speed + wait)),
    path: [a, v.point],
    estimated: true,
  };
}
const fits = (d: Dish, diet: Diet) =>
  diet === "any" || d.diet === diet || (diet === "vegetarian" && d.diet === "vegan");
const terms = (text: string) => tokenize(text).map((t) => words[t] ?? t);
function includes(hay: string, word: string) {
  return word.length < 4 ? tokenize(hay).includes(word) : hay.includes(word);
}
// A preference changes presentation only after rank() has enforced the whole table.
export function preferredDish(dish: Dish, keyword: string) {
  const diet = dietary(fold(keyword));
  if (diet && diet !== "any") return fits(dish, diet);
  const hay = fold(dish.name + " " + dish.tags);
  const visual = paletteOf(dish).split(" ");
  const query = terms(keyword);
  return query.length > 0 && query.every((term) => matchesTerm(dish, term, hay, visual));
}
function matchesTerm(d: Dish, term: string, hay: string, visual: string[]) {
  if (term === "spicy" || term === "chilli") return flavorMatch(d, term);
  // The restaurant name or cuisine alone cannot establish a burger order.
  if (term === "sushi")
    return /\b(?:sushis?|nigiri|maki|sashimi)\b/.test(fold(d.name + " " + d.tags));
  if (term === "tacos") return /\btacos?\b/.test(fold(d.name + " " + d.tags));
  if (term === "burger")
    return /\b(?:burgers?|hamburgers?|double smash)\b/.test(fold(d.name + " " + d.tags));
  return includes(hay, term) || visual.includes(term) || flavorMatch(d, term);
}
export function rank(
  t: Table,
  routes: Trips = {},
  selection?: { person: number; dish: Dish },
): Match[] {
  const people = t.people.length ? t.people : [guest(0)];
  // Use integer cents for comparisons but retain the spoken amount in the UI and saved plan.
  const limit = t.budget === null ? Infinity : t.budget - (t.budgetExclusive ? 1 : 0);
  const perGuest = t.total ? limit / people.length : limit;
  const results: Match[] = [];
  if (t.warning) return results;
  const metro = metroFilter(t.area);
  for (const venue of venues) {
    if (selection && !venue.menu.includes(selection.dish)) continue;
    const area = t.area ? areaMatch(t.area, venue) : undefined;
    if (area === false) continue;
    if (area === undefined && t.area && venue.area !== t.area) {
      if (venues.some((v) => v.area === t.area) || !Object.hasOwn(origins, t.area)) continue;
      const [lon, lat] = origins[t.area];
      if (Math.hypot((venue.point[0] - lon) * 78, (venue.point[1] - lat) * 111) > 1.5) continue;
    }
    const wishes = people.map((g) => g.wish || t.q);
    let order: Dish[] = [];
    const cheapest: Dish[] = [];
    for (const [i, p] of people.entries()) {
      const query = terms(wishes[i]);
      const exact = venue.menu.find((d) => fold(d.name) === fold(wishes[i]));
      const avoid = terms(t.avoid).flatMap((term) =>
        term === "pork"
          ? [
              term,
              "pepperoni",
              "salami",
              "sausage",
              "soppressata",
              "chourico",
              "mortadella",
              "ham",
              "prosciutto",
              "lardo",
              "chashu",
            ]
          : term,
      );

      const eligible = venue.menu.filter((d) => {
        if (
          (t.photosOnly && !d.photo) ||
          (selection?.person === i && d !== selection.dish) ||
          (exact && d !== exact) ||
          !fits(d, p.diet)
        )
          return false;
        const hay = fold([venue.name, venue.cuisine, d.name, d.tags].join(" "));
        if (avoid.some((term) => matchesTerm(d, term, fold(d.name + " " + d.tags), [])))
          return false;
        if (t.time && t.time < "17:00" && d.tags.includes("dinner")) return false;
        const visual = paletteOf(d).split(" ");
        return !!exact || query.every((x) => matchesTerm(d, x, hay, visual));
      });
      const matches = eligible.filter((d) => d.cents !== null && d.cents <= perGuest);
      const low =
        t.total && t.budget !== null
          ? eligible.filter((d) => d.cents !== null).sort((a, b) => a.cents! - b.cents!)[0]
          : undefined;
      const pick =
        (query.includes("spicy")
          ? matches.find((d) => labelsFor(d).some((l) => l.key === "spicy"))
          : undefined) ??
        (t.area === centre ? matches.find((d) => d.photo) : undefined) ??
        matches[0] ??
        low ??
        (t.budget === null ? eligible[0] : undefined);
      if (low) cheapest.push(low);
      if (!pick) break;
      order.push(pick);
    }
    if (order.length !== people.length) continue;
    if (
      t.total &&
      t.budget !== null &&
      cheapest.length === order.length &&
      order.reduce((n, d) => n + d.cents!, 0) > limit
    )
      order = cheapest;
    const total = order.some((d) => d.cents == null)
      ? null
      : order.reduce((n, d) => n + d.cents!, 0);
    if (t.budget !== null && (total === null || (t.total && total > limit))) continue;
    const trips = people.map((p) => routes[routeKey(p, venue, t.time)] || estimate(p, venue));
    const times = trips.map((t) => t?.minutes ?? 0);
    // Small editorial preference. A long commute still outweighs an occasion match.
    const style = fold(t.vibe);
    const suited = /date night|romanti|intim|calme|quiet/.test(style)
      ? ["lov", "gema"]
      : /lively|anime|festif|birthday|anniversaire/.test(style)
        ? ["union", "paul", "drummond", "monkland", "rosa", "wellington"]
        : /cozy|cosy|casual/.test(style)
          ? ["tsuku", "bishop", "magpie", "aux"]
          : [];
    const score =
      (centralArea(t.area) && menuReview(venue) ? 1.1 : 0) +
      (order.some(
        (dish, i) =>
          terms(wishes[i]).includes("spicy") && labelsFor(dish).some((l) => l.key === "spicy"),
      )
        ? -2
        : 0) +
      (metro ? nearbyMetro(venue, metro)!.metres / 115 : 0) +
      (centralArea(t.area) && t.q && order[0].photo && preferredDish(order[0], t.q) ? -1.5 : 0) +
      (t.area === "Centre-Ville" && zone(venue.point) === "core" ? -1 : 0) +
      (t.area === "Centre-Ville" || area
        ? (venue.collected?.position === "approximate" ? 1.85 : 0) +
          (order[0].photo ? -1 : 0) +
          (venue.collected && venue.collected.channel !== "delivery" ? -0.5 : 0) +
          (venue.collected?.channel === "delivery" ? 0.25 : 0)
        : 0) +
      (suited.includes(venue.id) ? -3 : 0) +
      Math.max(...times) +
      (times.reduce((a, b) => a + b, 0) / people.length) * 0.12 +
      (total === null ? 25 : 0);
    results.push({ venue, order, total, dish: order[0], trips, score });
  }
  results.sort((a, b) => a.score - b.score);
  if ((t.area === "Centre-Ville" || centralArea(t.area)) && !people.some((p) => p.origin)) {
    const seen = new Set<string>();
    const repeat = results.filter(({ venue: v }) => {
      const address = v.collected?.position === "approximate" ? v.address : v.point.join();
      if (seen.has(address)) return true;
      seen.add(address);
      return false;
    });
    return [...results.filter((r) => !repeat.includes(r)), ...repeat];
  }
  return results;
}
// Return every eligible dish for the active diner. Reuse the whole table's price and diet checks.
export function searchMenu(table: Table, person: number) {
  const menu = [...new Set(venues.flatMap((v) => v.menu))];
  const rows = menu.flatMap((dish) =>
    rank(table, {}, { person, dish }).map((m) => ({ match: m, dish })),
  );
  return rows.sort(
    (a, b) => a.match.score - b.match.score || Number(!!b.dish.photo) - Number(!!a.dish.photo),
  );
}
export function answer(t: Table, m: Match | undefined, fr: boolean, brief = false) {
  const msg = (a: string, b: string) => (fr ? b : a);
  if (t.warning)
    return msg(
      "I can’t verify this restriction from the menus. Please confirm with the restaurant. I’ve paused suggestions.",
      "Je ne peux pas confirmer cette restriction. Vérifiez auprès du restaurant. Les suggestions sont en pause.",
    );
  if (t.area === unsupportedStop)
    return msg(
      "I can check Guy-Concordia, Peel, McGill or Place-des-Arts. Which works for you?",
      "Je peux vérifier Guy-Concordia, Peel, McGill ou Place-des-Arts. Quelle station vous convient ?",
    );
  if (!t.people.length)
    return msg(
      "What would make dinner feel just right tonight?",
      "De quoi avez-vous envie ce soir ?",
    );
  if (!m) {
    const other = t.people.find(
      (p, i) =>
        p.wish &&
        rank({
          ...t,
          people: t.people.map((person, n) => (i === n ? { ...person, wish: "" } : person)),
        }).length > 0,
    );
    if (other)
      return msg(
        "I can fit the rest of the table if we swap " +
          other.wish +
          " for " +
          other.name +
          ". What else would work?",
        "Je peux réunir tout le monde si on change le plat de " +
          other.name +
          " (" +
          other.wish +
          "). Une autre envie ?",
      );
    if (t.photosOnly && rank({ ...t, photosOnly: false }).length)
      return msg(
        "I have a menu match without a dish photo. Include it?",
        "Un plat correspond, mais sans photo. L’inclure ?",
      );
    if (t.budget !== null && rank({ ...t, budget: null }).length)
      return msg(
        "I found a menu match, but can’t confirm it within budget. Can we adjust the price or dish?",
        "Un menu convient, mais je ne peux pas confirmer ce prix. On ajuste le budget ou le plat ?",
      );
    const transit = metroFilter(t.area);
    if (
      transit &&
      transit.radius < 650 &&
      rank({ ...t, area: transit.station || "Métro · 650 m" }).length
    )
      return msg(
        "Nothing that close fits your table. Shall we try 650 metres?",
        "Aucun choix aussi proche pour votre table. On essaie 650 mètres ?",
      );
    if (t.area && rank({ ...t, area: "" }).length)
      return msg(
        "I found a match outside " + t.area + ". Say “anywhere” to widen the search.",
        "Il y a une option hors du secteur. Dites « partout » pour élargir la recherche.",
      );
  }
  if (!m)
    return msg(
      "I couldn’t match every request. Shall we change the dish, area or budget?",
      "Aucun résultat vérifié. On change de plat, de quartier ou de budget ?",
    );
  const question = nextQuestion(t);
  const cue = m.order.some(
    (d, i) =>
      terms(t.people[i]?.wish || t.q).includes("spicy") &&
      !labelsFor(d).some((l) => l.key === "spicy"),
  )
    ? msg("Chilli listed, heat unconfirmed. ", "Piment indiqué, intensité à confirmer. ")
    : "";
  const subtitle =
    cue +
    (m.total === null
      ? msg("Price unconfirmed.", "Prix à confirmer.")
      : money(m.total, fr) +
        (m.venue.collected?.channel === "delivery"
          ? msg(
              " on Uber Eats. In-house prices may vary.",
              " sur Uber Eats. Le prix sur place peut varier.",
            )
          : msg(" before tax & tip.", " avant taxes et pourboire.")));
  if (question) {
    const missing = t.people.find((p) => !p.origin);
    const name = fr ? missing?.name.replace(/^Guest /, "Invité ") : missing?.name;
    const prompt = {
      origins:
        missing?.name === "You"
          ? msg("Where will you start?", "Vous partez d’où ?")
          : msg(
              "Where is " + name + " starting from?",
              "Quel est le point de départ de " + name + " ?",
            ),
      time: msg("What time should everyone arrive?", "Pour quelle heure ?"),
      budget: t.total
        ? msg("What’s the budget for the table?", "Quel budget pour la table ?")
        : msg("How much per person?", "Quel budget par personne ?"),
      dish: msg("What would you love to eat?", "Qu’aimeriez-vous manger ?"),
    }[question];
    if (brief) return prompt;
    const focus = [...new Set(m.order.map((d) => d.name))];
    const subject =
      focus.length === 1
        ? (m.order.length > 1 ? m.order.length + " × " : "") + focus[0]
        : focus.slice(0, 2).join(msg(" and ", " et ")) +
          (focus.length > 2 ? " +" + (focus.length - 2) : "");
    return subject + msg(" at ", " chez ") + m.venue.name + " · " + subtitle + " " + prompt;
  }
  const highlights = [...new Set(m.order.map((d) => d.name))]
    .slice(0, 2)
    .join(msg(" and ", " et "));
  if (brief)
    return (
      msg("I’d go with ", "Je choisirais ") +
      highlights +
      msg(" at ", " chez ") +
      m.venue.name +
      "."
    );
  const recommendation =
    msg("I’d pick ", "Je choisirais ") +
    m.venue.name +
    " · " +
    m.venue.area +
    ". " +
    highlights +
    ". " +
    subtitle;
  if (!m.trips.every((r) => !!r)) return recommendation;
  const max = Math.max(...m.trips.map((r) => r!.minutes));
  const lead = t.people.find((_, i) => m.trips[i]!.minutes === max)!;
  const who =
    lead.name === "You"
      ? msg("you", "vous")
      : fr
        ? lead.name.replace(/^Guest /, "Invité ")
        : lead.name;
  return (
    recommendation +
    " " +
    msg("Longest trip", "Trajet le plus long") +
    " · " +
    who +
    " ≈ " +
    max +
    " min."
  );
}
