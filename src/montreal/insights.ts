import type { Dish, Venue } from "./catalog";

export const vocabulary = {
  vegan: ["Vegan", "Végane"],
  vegetarian: ["Vegetarian", "Végétarien"],
  spicy: ["Spicy", "Épicé"],
  chilli: ["Chilli", "Piment"],
  veggie: ["Veggie in name", "Mention végé"],
  mushrooms: ["Mushrooms", "Champignons"],
  tofu: ["Tofu", "Tofu"],
  crispy: ["Crispy", "Croustillant"],
  creamy: ["Creamy", "Crémeux"],
  grilled: ["Grilled", "Grillé"],
  smoked: ["Smoked", "Fumé"],
} as const;
export type Label = keyof typeof vocabulary;
const rules: [Label, RegExp][] = [
  ["spicy", /\b(spicy|extra hot|epicee?s?|very hot)\b/],
  [
    "chilli",
    /\b(jalapenos?|chill?i(?:es)?|sriracha|harissa|hot peppers?|gochujang|habanero|piments?)\b/,
  ],
  ["mushrooms", /\b(mushrooms?|champignons?|shiitake|maitake)\b/],
  ["tofu", /\btofu\b/],
  ["crispy", /\b(crisp|crispy|crunchy|croustillant\w*)\b/],
  ["creamy", /\b(creamy|cremeu\w*)\b/],
  ["grilled", /\b(grilled|grillee?s?)\b/],
  ["smoked", /\b(smoked|fumee?s?)\b/],
];
const cache = new WeakMap<Dish, ReturnType<typeof classify>>();
function classify(d: Dish) {
  const text = (d.name + " " + (d.collected?.copy.join(" ") ?? d.tags))
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[-’]/g, " ")
    .replace(
      /\b(?:no|not|non|without|sans|pas) (?:very )?(?:spicy|epicee?s?|chill?i|tofu|mushrooms?)\b/g,
      " ",
    );
  const labels: { key: Label; basis: string; method: "reviewed" | "menu-text" }[] = [];
  // Neither a vegetable ingredient, an image nor a diner opinion establishes diet.
  if (!d.collected?.flag && d.diet !== "any")
    labels.push({ key: d.diet, basis: d.diet, method: "reviewed" });
  if (d.diet === "any" && !d.collected?.flag && /\b(veggie|vegetarian|vegan)\b/i.test(d.name))
    labels.push({ key: "veggie", basis: d.name, method: "menu-text" });
  for (const [key, pattern] of rules) {
    const hit = text.match(pattern);
    if (hit) labels.push({ key, basis: hit[0], method: "menu-text" });
  }
  return labels;
}
export function labelsFor(d: Dish) {
  let labels = cache.get(d);
  if (!labels) {
    labels = classify(d);
    cache.set(d, labels);
  }
  return labels;
}
export function flavorMatch(d: Dish, term: string) {
  return labelsFor(d).some(
    ({ key }) =>
      key === term ||
      (term === "mushroom" && key === "mushrooms") ||
      (term === "spicy" && key === "chilli"),
  );
}

// Reviewed paraphrases. Scope stays at the branch unless the exact menu item was named.
const notices: Record<string, { source: string; copy: [string, string]; checked: string }> = {
  "burger-bar": {
    source: "https://www.opentable.ca/r/burger-bar-crescent-montreal",
    checked: "2026-12-14",
    copy: [
      "A diner singled out the choice of burgers and poutines and the generous portions.",
      "Un client souligne le choix de burgers et de poutines et les portions généreuses.",
    ],
  },
  il: {
    source: "https://www.restaurantji.com/qc/montreal/pizza-il-focolaio-/",
    checked: "2026-12-14",
    copy: [
      "Diners mention the wide pizza selection and wood-fired crust.",
      "Des clients apprécient le grand choix de pizzas et la cuisson au feu de bois.",
    ],
  },
};
export function guestNote(venue: Venue, dish?: Dish) {
  if (venue.collected?.group === "Time Out Market Montréal")
    return {
      scope: "hall" as const,
      subject: venue.collected.group,
      checked: "2026-12-14",
      source:
        "https://www.tripadvisor.com/Restaurant_Review-g155032-d19271060-Reviews-Time_Out_Market_Montreal-Montreal_Quebec.html",
      copy: [
        "A group liked mixing orders from different counters but struggled to find three seats together at Friday lunch.",
        "Un groupe a apprécié de pouvoir varier les comptoirs, mais a eu du mal à trouver trois places ensemble un vendredi midi.",
      ] as [string, string],
    };
  if (venue.id === "bishop" && dish?.name === "Tonkotsu Ramen")
    return {
      scope: "dish" as const,
      subject: dish.name,
      checked: "2026-12-14",
      source: "https://www.restaurantji.com/qc/montreal/tsukuyomi-ramen-bishop-/",
      copy: [
        "Diner favourites include tonkotsu with black garlic oil or an extra egg. Check available toppings here.",
        "Parmi les favoris, le tonkotsu à l’huile d’ail noir ou avec un œuf en extra. Garnitures à confirmer sur place.",
      ] as [string, string],
    };
  return Object.hasOwn(notices, venue.id)
    ? { ...notices[venue.id], subject: venue.name, scope: "venue" as const }
    : null;
}

// Known issues with the bundled source, also surfaced in the evidence viewer.
export function menuReview(v: Venue) {
  return v.id === "il" ? "link-changed" : v.name === "Escondite" ? "historical" : null;
}
