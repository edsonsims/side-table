import { labelsFor } from "./insights";
import type { Venue, Dish } from "./catalog";
import {
  rank,
  copyTable,
  resize,
  fold,
  interpret,
  preferredDish,
  type Table,
  type Trips,
} from "./planner";
import type { Action } from "./session";

export type MenuOrder = NonNullable<Action["menuOrder"]>;

// The same constrained planner supplies the pin, focused menu, voice context
// and final guest order. A dish must still leave a valid meal for everyone.
export function atVenue(
  t: Table,
  venue: Venue,
  person: number,
  trips: Trips = {},
  order: MenuOrder = "recommended",
) {
  const who = Math.min(person, Math.max(0, t.people.length - 1));
  const heat = /\bspicy\b/.test(
    typeof order === "object" ? order.first : t.people[who]?.wish || t.q,
  );
  const explicit = (d: Dish) => Number(labelsFor(d).some((l) => l.key === "spicy"));
  return venue.menu
    .flatMap((dish) => {
      const match = rank(t, trips, { person: who, dish }).find((m) => m.venue.id === venue.id);
      if (!match) return [];
      const preferred = typeof order === "object" && preferredDish(dish, order.first);
      return [{ match, dish, preferred }];
    })
    .sort((a, b) => {
      if (a.preferred !== b.preferred) return a.preferred ? -1 : 1;
      if (order === "price" && a.dish.cents !== b.dish.cents)
        return (a.dish.cents ?? Infinity) - (b.dish.cents ?? Infinity);
      if (heat && explicit(b.dish) !== explicit(a.dish)) return explicit(b.dish) - explicit(a.dish);
      return Number(!!b.dish.photo) - Number(!!a.dish.photo);
    });
}
export function withDish(t: Table, person: number, dish: Dish) {
  const next = resize(copyTable(t), Math.max(1, t.people.length));
  next.people[Math.min(person, next.people.length - 1)].wish = dish.name;
  return next;
}
export function continuedOrder(t: Table, next: Table, person: number, order: MenuOrder): MenuOrder {
  const craving = (table: Table) => table.people[person]?.wish || table.q;
  return typeof order === "object" && craving(t) !== craving(next) ? "recommended" : order;
}
const fullMenu =
  /^(show (me )?(everything|all|the (full )?menu|all dishes)|full menu|clear (dish )?search|tout voir|tous les plats|voir le menu)$/;
// Order is local to this menu. Only the remaining preferences belong in the shared plan.
export function menuRequest(
  t: Table,
  person: number,
  text: string,
  order: MenuOrder,
): { table: Table; order: MenuOrder } {
  const cmd = fold(text).replace(/[?.!]+$/, "");
  if (fullMenu.test(cmd)) return { table: refineMenu(t, person, text), order: "recommended" };
  if (
    /^(recommended|recommended first|photos first|photos en premier|your picks|vos suggestions|ordre recommande)$/.test(
      cmd,
    )
  )
    return { table: t, order: "recommended" };
  if (cmd === "include unphotographed" || cmd === "avec ou sans photo")
    return { table: { ...t, photosOnly: false }, order };
  const byPrice =
    /\b(?:(?:sort|order|rank)(?: (?:the )?(?:menu|dishes|them))? by price(?: low to high)?|(?:lowest price|least expensive|cheapest)(?: first)?|(?:anything |something )?cheaper|less expensive|(?:trie[rz]? )?par prix(?: croissant)?|prix croissant|(?:(?:le|les|la) )?moins ch[eè]re?s?(?: d['’ ]abord)?)\b/i;
  if (!byPrice.test(text)) {
    // Only an explicit, single preference may bypass filtering. Forward complex
    // requests, exclusions and dietary warnings to the normal interpreter.
    const first = cmd.match(
      /^(?:put |show (?:me )?|montre moi )?(?:the |les (?:plats )?)?([a-z]+)(?: options| dishes)? (?:first|en premier|d abord)$/,
    );
    const table = refineMenu(t, person, text);
    if (first && first[1].length <= 80 && !table.warning)
      return { table: t, order: { first: first[1] } };
    return { table, order: continuedOrder(t, table, person, order) };
  }
  const rest = text
    .replace(byPrice, "")
    .replace(/^[,\s]+|[,\s.!?]+$/g, "")
    .replace(/^(?:and |et )|(?: and| et)$/i, "")
    .trim();
  const sortOnly =
    /^(?:(?:please|show me|show|the|one|ones|dishes|first|options|plats|montre moi|en premier) *)*$/.test(
      fold(rest),
    );
  return { table: sortOnly ? t : refineMenu(t, person, rest), order: "price" };
}
export function refineMenu(t: Table, person: number, text: string) {
  const cmd = fold(text).replace(/[?.!]+$/, "");
  if (fullMenu.test(cmd)) {
    const next = copyTable(t);
    const g = next.people[person];
    if (g) g.wish = "";
    if (next.q)
      for (const [i, p] of next.people.entries()) if (i !== person && !p.wish) p.wish = next.q;
    next.q = "";
    next.photosOnly = false;
    return next;
  }
  const next = interpret(t, text, person);
  // A follow-up at a restaurant changes the speaking guest's craving only.
  if (
    t.people.length > 1 &&
    next.q !== t.q &&
    next.people[person] &&
    !/\b(everyone|all of us|everybody|tout le monde|tous)\b/.test(cmd)
  ) {
    next.people[person].wish = next.q;
    next.q = t.q;
  }
  return next;
}

// Pins are a preview for this restaurant only. Never replace a shared craving
// with one restaurant's exact dish until the diner confirms the whole table.
export type PlatePin = { diner: string; dish: string };
export function plannedMenu(
  table: Table,
  venue: Venue,
  pins: (PlatePin | undefined)[],
  speaker: number,
) {
  let plan = table;
  const accepted = pins.map((pin, index) => {
    if (!pin || pin.diner !== table.people[index]?.name) return;
    const dish = venue.menu.find((d) => d.name === pin.dish);
    if (!dish || !rank(plan, {}, { person: index, dish }).some((m) => m.venue.id === venue.id))
      return;
    if (index !== speaker) plan = withDish(plan, index, dish);
    return pin;
  });
  return { plan, accepted };
}
