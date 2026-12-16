import { z } from "zod";
import { copyTable, dietary, fold, resize, type Table } from "./planner";
import { metroRequest, stripMetro, unsupportedStop } from "./mapRequests";
import { metroFilter } from "./centre";
import { origins, venues } from "./catalog";
const short = z.string().max(80);
export const guestSchema = z.object({
  avatar: z.number().int().min(0).max(5).optional(),
  name: z.string().trim().min(1).max(35),
  origin: short.refine((s) => !s || Object.hasOwn(origins, s)),
  mode: z.enum(["walk", "drive", "metro", "bike"]),
  diet: z.enum(["any", "vegetarian", "vegan"]),
  wish: short,
  flexible: z.boolean().optional(),
  dietChecked: z.boolean().optional(),
});
export const tableSchema = z.object({
  people: z.array(guestSchema).max(6),
  skipped: z
    .array(z.enum(["origins", "time", "budget", "dish"]))
    .max(4)
    .optional(),
  q: z.string().max(480),
  photosOnly: z.boolean().optional(),
  budget: z.number().int().nonnegative().max(999999).nullable(),
  budgetExclusive: z.boolean().optional(),
  total: z.boolean(),
  time: z.string().regex(/^(?:([01]\d|2[0-3]):[0-5]\d)?$/),
  vibe: short,
  warning: z.string().max(480),
  area: short,
  avoid: z.string().max(240),
});
export const snapshotSchema = z.object({
  table: tableSchema,
  choice: short.refine((s) => !s || venues.some((v) => v.id === s)),
  locked: z.boolean(),
  dish: short,
});
export type Snapshot = z.infer<typeof snapshotSchema>;
export const fresh = (table: z.infer<typeof tableSchema>): Snapshot => ({
  table,
  choice: "",
  dish: "",
  locked: false,
});
export const actionSchema = z.object({
  partySize: z.number().int().min(1).max(6).optional(),
  speaker: z.number().int().min(0).max(5).optional(),
  screen: z.enum(["map", "menu"]).optional(),
  presentation: z.enum(["pins", "tasting"]).optional(),
  diner: guestSchema
    .omit({ avatar: true })
    .partial()
    .extend({ index: z.number().int().min(0).max(5) })
    .optional(),
  change: tableSchema.partial().optional(),
  menuOrder: z
    .union([z.enum(["recommended", "price"]), z.object({ first: short.trim().min(1) })])
    .optional(),
  focus: short.optional(),
  view: z.enum(["street", "block", "reset", "atlas"]).optional(),
  dish: short.optional(),
});
export type Action = z.infer<typeof actionSchema>;

// Preserve warnings and the diners' avatars when the model edits the group.
// The planner treats diet words as constraints, not dish keywords.
export function voiceChange(table: Table, change: NonNullable<Action["change"]>): Table {
  let next: Table = { ...table, ...change, warning: table.warning || change.warning || "" };
  if (change.budget !== undefined && (change.budget === null || !change.budgetExclusive))
    delete next.budgetExclusive;
  const metro =
    (change.area &&
      (metroFilter(change.area)
        ? change.area
        : metroRequest(fold(change.area), table.area, true))) ||
    (change.q && metroRequest(fold(change.q), table.area));
  if (metro) next.area = change.area === unsupportedStop ? unsupportedStop : metro;
  if (change.people)
    next.people = change.people.map((p, i) => ({
      ...p,
      avatar: table.people.find((g) => g.name === p.name)?.avatar ?? table.people[i]?.avatar,
    }));
  if (!next.people.length) next = resize(next, 1);
  // Keep unknown food words, but remove location, diet and price phrases
  // that would otherwise become mandatory dish-name tokens.
  const dish = (s: string) => {
    let words = fold(s);
    if (metroFilter(next.area))
      words = stripMetro(words).replace(
        /\b(?:of|a|the|any|de|du|la|des|une|un|show|me|only|with)\b/g,
        " ",
      );
    if (next.area) {
      const location = fold(next.area)
        .replace(/[^a-z0-9 ]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (location)
        words = (" " + words.replace(/·/g, " ").replace(/\s+/g, " ") + " ")
          .replace(" " + location + " ", " ")
          .trim();
      if (location.startsWith("centre ville"))
        words = words.replace(/\b(downtown|centre ville)( montreal)?\b/g, " ");
    }
    if (next.budget != null)
      words = words.replace(
        /(?:\b(?:under|below|up to|less than|max|moins de)\s+|\$)\$?\d+(?:[.,]\d{1,2})?\s*(?:cad|dollars?|\$)?(?:\s+(?:before tax(?:es)?(?: and tip)?|each|per person))?/g,
        " ",
      );
    return words
      .replace(
        /\b(?:places?|restaurants?|options?|vegetari\w*|vegans?|veganes?|plant based|vegetalien\w*|meatless|no meat|sans viande|veggies?|veg)\b/g,
        " ",
      )
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\s+\b(?:in|near|at|for|dans|a)$/, "")
      .trim();
  };
  if (change.q) next.q = dish(change.q) || (metro ? table.q : "");
  next.people = next.people.map((person, index) => {
    const wish = change.people?.[index]?.wish;
    const diet = dietary(fold([change.q, wish].filter(Boolean).join(" ")));
    return {
      ...person,
      diet: person.diet === "vegan" || !diet || diet === "any" ? person.diet : diet,
      wish: wish ? dish(wish) : person.wish,
    };
  });
  return next;
}

// A single diner correction must not re-create the entire party or lose another guest's notes.
export function applyDinerAction(table: Table, action: Action) {
  const { partySize, diner, change } = action;
  const base = partySize ? resize(copyTable(table), partySize) : table;
  let next = change ? voiceChange(base, change) : base;
  if (diner) {
    const { index, ...fields } = diner;
    if (index >= Math.max(1, next.people.length)) return null;
    const people = resize(copyTable(next), Math.max(next.people.length, 1)).people;
    people[index] = { ...people[index], ...fields };
    next = voiceChange(next, { people });
  }
  if (action.speaker !== undefined && !next.people[action.speaker]) return null;
  return tableSchema.safeParse(next).success ? next : null;
}
