import type { Venue } from "./catalog";

// Public artwork referenced by the restaurant's own site. A typographic
// fallback works offline and for sites whose wordmarks are inline artwork.
type Mark = { asset: string | null; color: string; text: string; site: string };
const marks: Record<string, Mark> = {
  Tsukuyomi: {
    asset: null,
    color: "#36635b",
    text: "Tsukuyomi",
    site: "https://www.tsukuyomi.ca/locations",
  },
  "LOV McGill": {
    asset: null,
    color: "#f0e3c9",
    text: "LOV",
    site: "https://lov.ca/fr/restaurants/lov-mcgill/",
  },
  "Pizzeria Magpie": {
    asset:
      "https://images.squarespace-cdn.com/content/v1/5b1984b455b02c20b56ace00/b5f2bebe-7cfd-4299-b9ad-fb291cf031a2/new+magpie+logo%2B1BLANC.png?format=1500w",
    color: "#803826",
    text: "Magpie",
    site: "https://www.pizzeriamagpie.com/",
  },
  "Aux Vivres": {
    asset:
      "https://images.squarespace-cdn.com/content/v1/5bf1ede5365f02bd2bfbfe3e/1542582044424-J7KZMTBEUL2O6LNX0IJZ/AV-logo-white.png?format=750w",
    color: "#2e6042",
    text: "AV",
    site: "https://www.auxvivres.com/",
  },
  "India Rosa": {
    asset:
      "https://cdn.prod.website-files.com/6942d4c84c800f126f9b3c6e/6993f0368a6f965e89b5c20f_Group%201000001080.svg",
    color: "#213c30",
    text: "IR",
    site: "https://indiarosa.com/",
  },
  Escondite: {
    asset: "https://escondite.ca/wp-content/uploads/2022/06/Econdite_Logo-Escondite.png",
    color: "#191b21",
    text: "E",
    site: "https://escondite.ca/",
  },
  "Il Focolaio": {
    asset:
      "https://ilfocolaio.ca/wp-content/themes/ci-ilfocolaio/assets/svgs/logo_text_no_emblem.svg",
    color: "#fff4db",
    text: "IF",
    site: "https://ilfocolaio.ca/",
  },
  "Pizzeria Gema": {
    asset: "https://pizzeriagema.com/wp-content/uploads/2024/03/logo-gema.png",
    color: "#252cc7",
    text: "G",
    site: "https://pizzeriagema.com/",
  },
  "Ma Poule Mouillée": {
    asset: "https://mapoulemouillee.ca/wp-content/uploads/2017/09/Main_Page_Logo.png",
    color: "#fff5db",
    text: "MP",
    site: "https://mapoulemouillee.ca/",
  },
};
export function brand(v: Venue) {
  if (v.collected)
    return {
      asset: v.collected.logo ?? null,
      site: v.collected.locationUrl,
      checked: v.collected.checked,
      color: v.collected.logo
        ? "#f3e6cb"
        : ["#6e3740", "#385d55", "#875234", "#474759"][v.name.length % 4],
      text:
        v.name
          .split(/\s+/)
          .filter((s) => /^[a-z0-9]/i.test(s))
          .slice(0, 2)
          .map((s) => s[0])
          .join("")
          .toUpperCase() || v.name[0],
    };
  const m = marks[v.name];
  return { ...m, checked: "2026-12-12" };
}
