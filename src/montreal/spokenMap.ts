import { centre } from "./centre";
import { acrossRestaurants, comparisonRequest, metroRequest, plateDirection } from "./mapRequests";
import { dietary, empty, fold, interpret, rank, type Match, type Table } from "./planner";
import { actionSchema, type Action } from "./session";

type Display = {
  results?: Match[];
  selected?: string;
  plates?: { position: string; id: string }[];
};

const ordinal = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];
const frenchOrder = [
  "premier",
  "deuxieme",
  "troisieme",
  "quatrieme",
  "cinquieme",
  "sixieme",
  "septieme",
  "huitieme",
  "neuvieme",
  "dixieme",
];
const cardinal = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const frenchNumbers = [
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
];
const words = (text: string) =>
  fold(text)
    .replace(/#(?=\d)/g, "number ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Use the actual, route-sorted rows, not the shorter model context or a new
// ranking. A branch name or an explicit ordinal is a selection, not a craving.
export function placeRequest(text: string, display: Display): Action | "ambiguous" | undefined {
  const { results = [], selected, plates = [] } = display;
  const request = words(text)
    .replace(
      /^(?:(?:ok(?:ay)?|please|can you|could you|can i|can we|could i|could we|i d like to|i want to|i would like to|let s|lets|je veux|peux tu) )+/,
      "",
    )
    .replace(
      /^(?:i ll (?:take|pick|go with)|i (?:choose|pick|want|would like)|i d like|go (?:to|with)|do|what about|how about|take me to|see|open|pick|choose|select|show me|show|look at|try|take|voir|ouvre|montre moi|je choisis|je prends) /,
      "",
    )
    .replace(/^(?:the |le )?(?:menu|details|restaurant details) (?:at|of|for|from|de|du|chez) /, "")
    .replace(/ (?:please|thanks|thank you|s il (?:vous|te) plait)$/, "");
  const s = /^(?:their|its|the|le) (menu|details)$/.test(request)
    ? request
    : request.replace(/ (?:s menu|menu|details)$/, "");
  if (!s) return;
  const menu = (id?: string): Action | undefined =>
    id ? { screen: "menu", focus: id } : undefined;
  if (
    /^(?:(?:the |their |its )?(?:menu|details)|(?:this|that) (?:one|place|restaurant)|it|celui ci|celui la|le menu)$/.test(
      s,
    )
  )
    return menu(selected || plates[0]?.id || results[0]?.venue.id);

  const target = s
    .replace(/^(?:the|le|la|l) /, "")
    .replace(/ (?:on the list|in the list|from the list|from the top)$/, "");
  const side = target.match(
    /^(?:(?:one|place|restaurant|plate) (?:on|to|in) (?:the )?|celui (?:a |au )?(?:la )?)?(left|right|center|centre|middle|gauche|droite)(?: one| plate| restaurant)?$/,
  )?.[1];
  if (side) {
    const position = /right|droite/.test(side)
      ? "right"
      : /left|gauche/.test(side)
        ? "left"
        : "center";
    const plate =
      plates.find((p) => p.position === position) ??
      (position === "left" && plates.length === 2 ? plates[0] : undefined);
    return menu(plate?.id);
  }

  const order = target
    .replace(/ (?:one|option|place|restaurant|result|spot|choice|listing|choix)$/, "")
    .replace(/^premiere$/, "premier");
  const number = target.match(
    /^(?:(?:restaurant|place|option|choice|result|choix) (?:number |numero )?|number |numero )(\w+)$/,
  )?.[1];
  const digits = order.match(/^(\d+)(?:st|nd|rd|th|er|eme)$/)?.[1];
  const index = number
    ? /^\d+$/.test(number)
      ? Number(number) - 1
      : Math.max(cardinal.indexOf(number), frenchNumbers.indexOf(number))
    : digits
      ? Number(digits) - 1
      : /^(?:last|dernier|derniere)$/.test(order)
        ? results.length - 1
        : Math.max(ordinal.indexOf(order), frenchOrder.indexOf(order));
  if (index >= 0) return menu(results[index]?.venue.id);

  // Exact listing names win. If two branches share a name, use the
  // displayed neighbourhood, address or street only when it is unique.
  const compact = (x: string) => words(x).replaceAll(" ", "");
  const spoken = compact(s);
  const exact = results.filter(({ venue }) => compact(venue.name) === spoken);
  const candidates = exact.length
    ? exact
    : results.filter(({ venue }) => {
        const name = compact(venue.name.replace(/\s*\([^()]+\)$/, ""));
        if (spoken === name) return true;
        if (!spoken.startsWith(name)) return false;
        const street = words(venue.address).replace(
          /^\d+\w* (?:rue |av |avenue |boul |boulevard )?/,
          "",
        );
        const labels = [venue.address, street, venue.area];
        if (venue.area === "Centre-Ville") labels.push("downtown");
        const suffix = spoken.slice(name.length);
        return labels.some((label) =>
          ["", "in", "on", "a"].some((prep) => prep + compact(label) === suffix),
        );
      });
  if (candidates.length > 1) return "ambiguous";
  return menu(candidates[0]?.venue.id);
}

type Screen = {
  screen?: "map" | "menu";
  locked?: boolean;
  table?: Table;
  speaker?: number;
  map?: Display;
};

// A finalized user transcript can arrive before the model consults its tools.
// Resolve only unambiguous visual requests. Leave open-ended conversation,
// party edits and ambiguous references to the concierge.
export function spokenMap(text: string, screen: Screen): Action | undefined {
  const { table, locked, speaker = 0 } = screen;
  if (!table || locked || table.warning) return;
  const s = fold(text)
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    /^(?:back to (?:the )?map|show (?:me )?(?:the )?map|retour a la carte|voir la carte)$/.test(s)
  )
    return { screen: "map" };
  const onMap = acrossRestaurants(s) || /\b(?:on (?:the |my )?map|sur la carte)\b/.test(s);
  if (screen.screen !== "map" && !onMap) return;
  if (screen.screen === "map" && screen.map) {
    const pick = placeRequest(text, screen.map);
    if (pick) return pick === "ambiguous" ? undefined : pick;
  }
  const remove = s.match(
    /^(?:(?:can you|please|now) )*(?:remove|take off|clear|drop|retire|enleve) (?:the |my |le |mon |filtre )*(vegetarian|vegan|veggie|vegetarien|vegane|burger|dish|food|budget|price|photos?)(?: filter)?(?: please)?$/,
  )?.[1];
  if (remove) {
    const person = table.people[speaker];
    if (/^veg/.test(remove)) {
      if (!person || person.diet === "any" || (person.diet === "vegan") !== /^vegan/.test(remove))
        return;
      return { screen: "map", diner: { index: speaker, diet: "any", dietChecked: true } };
    }
    if (/^(?:budget|price)$/.test(remove))
      return { screen: "map", change: { budget: null, total: false } };
    if (/^photo/.test(remove)) return { screen: "map", change: { photosOnly: false } };
    if (remove === "burger" && !/burger/i.test(person?.wish || table.q)) return;
    return person?.wish
      ? { screen: "map", diner: { index: speaker, wish: "" } }
      : { screen: "map", change: { q: "" } };
  }
  if (comparisonRequest(s)) return { presentation: "tasting" };
  if (/^(?:back to (?:the )?pins|close (?:the )?tasting|show (?:the )?pins)$/.test(s))
    return { presentation: "pins" };
  if (
    /\b(?:zoom (?:in|into|on|to|sur)|zoome sur|show .+ in (?:3d|three d)|voir .+ en 3d)\b/.test(
      s,
    ) &&
    !/\b(?:dont|don t|not|no|pas)\b/.test(s)
  )
    return { view: "block" };
  const side = plateDirection(s);
  if (side) {
    const position = side < 0 ? "left" : "right";
    const plate =
      screen.map?.plates?.find((p) => p.position === position) ??
      screen.map?.plates?.find((p) => p.position === "right");
    if (plate) return { screen: "map", focus: plate.id };
    return;
  }
  if (
    /\b(?:no|not|never|don t|without|except|avoid|instead of|stop|remove|clear|take off|drop|retire|enleve|pas|sans|allerg\w*|can t|cannot|why|how much|which station|which metro|nearest station|closest metro)\b/.test(
      s,
    )
  )
    return;
  const transit = metroRequest(s, table.area);
  const requested =
    /\b(?:show|find|where can|where to|instead|under|less than|below|moins de|up to|jusqu a|photos?|looking for|want|see|craving|options?|recommend|like|highlight|filter|display|looking to eat|in the mood for|anything|how about|what about|montre|affiche|voir|trouve|cherche|envie|veux|voudrais)\b/.test(
      s,
    );
  if (
    !transit &&
    !requested &&
    s
      .replace(/s il vous plait$/, "")
      .trim()
      .split(" ").length > 3
  )
    return;
  if (
    /\b(?:he|she|they|friend|partner|wife|guests?|ami|elle|il(?! vous plait)|husband|everyone|everybody|all of us)\b/.test(
      s,
    )
  )
    return;
  if (
    table.people.some((p) => p.name !== "You" && (" " + s + " ").includes(" " + fold(p.name) + " "))
  )
    return;
  const next = interpret(table, text, speaker);
  if (next.warning || next.people.length !== Math.max(1, table.people.length)) return;
  const change: NonNullable<Action["change"]> = {};
  if (transit) change.area = transit;
  const person = table.people[speaker];
  const diner: NonNullable<Action["diner"]> = { index: speaker };
  const diet = dietary(s);
  const personal = table.people.length > 1 && !/\b(?:we|our|for us|nous|pour tous)\b/.test(s);
  // A request from a guest must change the dish pinned for that seat, even
  // if an older wish would otherwise mask a new shared search.
  const craving =
    next.people[speaker]?.wish !== person?.wish && next.people[speaker]?.wish
      ? next.people[speaker].wish
      : next.q !== table.q
        ? next.q
        : "";
  if (craving && rank({ ...empty(), q: craving }).length) {
    if (personal) diner.wish = craving;
    else {
      change.q = craving;
      if (person?.wish) diner.wish = "";
    }
  }
  if (diet && diet !== "any" && person?.diet !== "vegan" && person?.diet !== diet) {
    diner.diet = diet;
  }
  const patch = Object.keys(diner).length > 1 ? diner : undefined;
  const current = person?.wish || table.q;
  if (
    next.budget !== null &&
    (next.budget !== table.budget ||
      !!next.budgetExclusive !== !!table.budgetExclusive ||
      next.total !== table.total)
  ) {
    change.budget = next.budget;
    change.budgetExclusive = !!next.budgetExclusive;
    change.total = next.total;
  }
  if (next.photosOnly !== table.photosOnly && next.photosOnly) change.photosOnly = true;
  if (!Object.keys(change).length && !patch) {
    if (requested && current && s.includes(fold(current))) return { presentation: "tasting" };
    if (requested && diet && diet !== "any") return { screen: "map", presentation: "pins" };
    return;
  }
  if (!change.area && next.area !== table.area)
    change.area = next.area === "Centre-Ville" ? centre : next.area;
  if (next.time && next.time !== table.time) change.time = next.time;
  const input = actionSchema.safeParse({
    ...(Object.keys(change).length && { change }),
    ...(patch && { diner: patch }),
    screen: "map",
  });
  return input.success ? input.data : undefined;
}
