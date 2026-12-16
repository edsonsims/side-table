import originalPhotos from "./photos.json";
import { reviewed, updateSchema, type Listing } from "./collection";
type Media = {
  url: string;
  source: string;
  picturedAt?: string;
  caption?: string;
  published?: string;
  listing?: string;
  checked?: string;
  credit?: string;
};
const photos: Record<string, Media> = { ...originalPhotos };
export type Point = [number, number]; // longitude, latitude
export type Diet = "any" | "vegetarian" | "vegan";
export type Mode = "walk" | "metro" | "bike" | "drive";
export interface Dish {
  collected?: Listing["menu"][number];
  name: string;
  cents: number | null;
  diet: Diet;
  tags: string;
  photo?: keyof typeof photos;
}
export interface Venue {
  collected?: Listing;
  id: string;
  name: string;
  area: string;
  address: string;
  point: Point;
  osm?: { node: number; scope: "address" | "restaurant" };
  cuisine: string;
  menu: Dish[];
  url: string;
  instagram?: string;
  reservation?: string;
  gallery?: keyof typeof photos;
}
export const checked = "2026-12-11";
export const money = (cents: number, fr = false) =>
  new Intl.NumberFormat(fr ? "fr-CA" : "en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: cents % 100 ? 2 : 0,
  }).format(cents / 100);
const item = (
  name: string,
  price: number | null,
  tags: string,
  diet: Diet = "any",
  photo?: Dish["photo"],
): Dish => ({ name, cents: price == null ? null : Math.round(price * 100), diet, tags, photo });
const v = "vegetarian",
  ve = "vegan";
const tsuku = {
  instagram: "tsukuyomi_ramen",
  cuisine: "Japanese",
  url: "https://www.tsukuyomi.ca/menu",
  menu: [
    item(
      "Goma Vegan Ramen",
      18.5,
      "creamy sesame tofu shiitake mushroom corn noodles wakame",
      ve,
      "goma",
    ),
    item("Tonkotsu Ramen", 18.5, "creamy pork broth chashu egg", "any", "tonkotsu"),
    item("Miso Ramen", 19.5, "pork miso broth egg corn"),
    item("Asari Shio Ramen", 19.5, "chicken clam broth egg"),
    item("Vegan Goma Mazemen", 17.95, "noodles sesame tofu shiitake mushroom", ve),
    item("Chashu Goma Mazemen", 17.95, "noodles pork egg sesame"),
    item("Chicken Goma Mazemen", 17.95, "noodles chicken egg sesame", "any", "chickenMaze"),
    item("Beef Sukiyaki Mazemen", 19.5, "noodles beef egg"),
    item("Salmon Zuke Don", 19.5, "salmon rice raw sesame nori soy", "any", "salmon"),
    item("Kara Age Don", 10.5, "fried chicken rice"),
    item("Gyu Don", 19.5, "rice beef onion"),
    item("Chashu Don", 8.95, "rice pork ginger egg sesame"),
    item("Large Chashu Don", 17.5, "rice pork ginger egg sesame", "any", "chashu"),
    item("Large Kara Age Don", 18.95, "fried chicken rice lettuce sesame mayo", "any", "karaage"),
  ],
};
const aux = {
  instagram: "auxvivres_",
  cuisine: "Vegan",
  url: "https://en.auxvivres.com/s/2025-menu-AV-12x18-ENG_v2-xn8g.pdf",
  menu: [
    item("Aux Vivres Burger", 20, "burger tomato chipotle onion lettuce pickle", ve, "burger"),
    item("Dragon Bowl", 20, "rice tempeh tofu beet sesame", ve, "dragon"),
    item("Mezze & Chapati", 18, "mezze avocado tzatziki bread", ve, "mezze"),
    item("Buddha Bowl", 20, "rice broccoli tofu tempeh", ve, "buddha"),
    item("Malai Kofta Thali", 19, "indian curry coconut chickpea", ve),
    item("Thai Tacos", 18, "thai tacos peanut tempeh", ve),
    item("Mexicali Burrito", 22, "mexican chili guacamole rice", ve, "mexicali"),
    item("Mumbai Bowl", 22, "indian curry pakora", ve, "mumbai"),
    item("Thai Bowl", 20, "peanut rice tofu", ve, "thaiBowl"),
    item("Dragon Sandwich", 17, "tempeh beet cabbage", ve, "dragonSandwich"),
    item("Mekong Sandwich", 17, "tofu peanut mint", ve, "mekong"),
    item("BLT", 17, "sandwich coconut tomato", ve, "blt"),
  ],
};
const india = {
  instagram: "indiarosa_restaurant",
  cuisine: "Indian",
  url: "https://indiarosa.com/en/cuisine-indienne",
  reservation: "https://indiarosa.com/en/contact",
  menu: [
    item("Signature Butter Chicken", null, "creamy chicken curry cashew", "any", "butter"),
    item("Saag Paneer", null, "spinach cheese creamy curry", v, "saag"),
    item("Aloo Gobi", null, "spicy cauliflower curry potato", v, "gobi"),
    item("Dal Makhani", null, "creamy lentil curry butter", v),
    item("Methi Matar Mushroom", null, "mushrooms curry yogurt", v),
    item("Paneer Tikka", null, "peppers cheese onion", v, "paneer"),
    item("Malai Kofta", null, "cashew creamy curry cheese", v, "kofta"),
    item("Tikka Masala Chicken", null, "chicken curry cashew"),
    item("Vindaloo Lamb", null, "spicy lamb curry", "any", "vindaloo"),
    item("Madras Chicken", null, "chicken coconut curry"),
  ],
};
const tacos = {
  cuisine: "Mexican",
  url: "https://escondite.ca/wp-content/uploads/2022/08/food.pdf",
  reservation: "https://escondite.ca/",
  instagram: "escondite_mtl",
  menu: [
    item("Baja 2.0", 10.95, "fish cod tacos", "any", "baja"),
    item("Coliflor", 10.95, "cauliflower tacos beans", v),
    item("Al Pastor", 10.95, "pork pineapple tacos", "any", "alPastor"),
    item("Pollos Hermanos", 10.95, "fried chicken tacos", "any", "pollos"),
    item("Camarones y Queso", 12.9, "shrimp cheese tacos", "any", "camarones"),
    item("E’Steak Koreano", 12.9, "beef steak tacos", "any", "koreano"),
    item("Cochinita Pibil", 10.95, "pork tacos"),
  ],
};
const love = {
  instagram: "lovrestaurant",
  cuisine: "Bistro",
  url: "https://lov.ca/fr/restaurants/lov-mcgill/Menuprincipal-2024/",
  reservation: "https://lov.ca/fr/restaurants/lov-mcgill/",
  menu: [
    item(
      "Risotto truffé",
      26,
      "italian creamy truffle mushroom asparagus parmesan arborio dinner",
      v,
      "risotto",
    ),
    item("Ravioli fondants", 24, "italian pasta squash sage butter", v, "ravioli"),
    item("Fettuccine façon carbonara", 25, "italian pasta creamy parmesan egg", v, "carbonara"),
    item("Burger au chèvre", 24, "burger cheese date arugula", v, "chevre"),
    item("Salade Déesse", 24, "salad lentils apple tahini rice", v, "deesse"),
    item(
      "Risotto • parmesan végétal",
      26,
      "italian creamy truffle mushroom asparagus dinner",
      v,
      "vriso",
    ),
    item("Bol Californien", 25, "rice avocado sweet potato", v, "california"),
    item("Cari coco", 24, "coconut squash curry cashews rice", v, "coco"),
    item("Tacos de poisson croustillant", 16, "tacos soy avocado lime", v, "fish"),
    item("Cheeseburger BIG LOV", 22, "burger plant patty cheddar fries", v, "biglov"),
  ],
};
const magpie = {
  cuisine: "Italian",
  url: "https://www.pizzeriamagpie.com/s/magpie_menus_OCT_2025_PROOF-4.pdf",
  instagram: "pizzeriamagpie",
  reservation: "https://www.pizzeriamagpie.com/",
  menu: [
    item("Magpie Margherita", 21, "pizza basil tomato bocconcini", v, "magpie"),
    item("Spanakopizza", 23, "pizza feta spinach lemon", v, "spana"),
    item("Pepperoni", 24, "pizza pepperoni mozzarella"),
    item("Amandine", 24, "pizza ricotta almond honey", v),
    item("Végétarienne", 24, "vegetable pizza tomato mozzarella", v),
    item("Diavola", 24, "spicy pizza soppressata basil"),
    item("Mortadella", 27, "pizza pistachio pesto"),
  ],
};
const gema = {
  instagram: "pizzeriagema",
  cuisine: "Italian",
  url: "https://pizzeriagema.com/wp-content/uploads/2026/04/EBAUCHE-NOUVEAU-MENU2026_FRANCAIS-1.pdf",
  reservation: "https://pizzeriagema.com/",
  menu: [
    item("1889", 19, "margherita pizza tomato basil cheese", v, "gema1889"),
    item("Yann", 24, "pizza pepperoni", "any", "gemaYann"),
    item("Ruliano", 25, "pizza prosciutto mozzarella"),
    item("Diavola", 26, "spicy pizza salami sausage"),
    item("Affumicata", 24, "pizza smoked cheese basil", v),
    item("Emilia", 24, "pizza lardo mushroom"),
    item("Crudo", 28, "pizza prosciutto arugula"),
    item("Vetri", 24, "pizza mortadella pesto"),
    item("Capricciosa", 25, "pizza ham mushroom artichoke"),
  ],
};
const il = {
  cuisine: "Italian",
  url: "https://ilfocolaio.ca/en/menu-english/",
  instagram: "ilfocolaio",
  menu: [
    item("Margherita", 18.75, "pizza tomato basil mozzarella", v, "ilpizza"),
    item("Parisienne", 20.5, "pizza mushroom mozzarella", v),
    item("Napoletana", 22.25, "pizza anchovy olive caper"),
    item("Alle Vongole", 22.25, "pizza clam garlic"),
    item("Sicilienne", 21.75, "pizza ham mushroom pepper"),
    item("Di carciofi", 22, "pizza mushroom artichoke olive", v),
    item("Alle Zucchine", 21.25, "pizza zucchini garlic mushroom olive", v),
    item("St-Denis", 22.25, "pizza spicy ham sausage"),
    item("Broccoli", 21.5, "pizza broccoli mushroom olive", v),
    item("Cipollite", 21, "pizza onion olive", v),
  ],
};
const poule = {
  instagram: "mapoulemouillee",
  cuisine: "Portuguese",
  url: "https://mapoulemouillee.ca/",
  menu: [
    item("Poutine portugaise", 19, "poutine grilled chicken cheese chourico", "any", "poutine"),
    item("Petite poutine", 15, "poutine grilled chicken cheese chourico"),
    item("Le Louis Cyr", 18, "chicken fries salad"),
    item("Le Tremblay", 17, "chicken fries salad"),
    item("Le Victor Medina", 16, "chicken fries salad"),
    item("Combo Véronique", 18, "grilled chicken chourico fries salad"),
    item("Le Mike Alves", 21, "chicken pork chourico fries salad"),
  ],
};
// Approximate venue anchors. Navigation always uses the restaurant's full published address.
export const venues: Venue[] = [
  {
    ...tsuku,
    id: "tsuku",
    name: "Tsukuyomi",
    area: "Mile End",
    address: "5207 boul. Saint-Laurent",
    point: [-73.5948374, 45.5241066],
    osm: { node: 4075463225, scope: "restaurant" },
  },
  {
    ...love,
    id: "lov",
    name: "LOV McGill",
    area: "Vieux-Montréal",
    address: "464 rue McGill",
    point: [-73.5590248, 45.5006566],
    osm: { node: 5016542021, scope: "restaurant" },
  },
  {
    ...magpie,
    id: "magpie",
    name: "Pizzeria Magpie",
    area: "Mile End",
    address: "16 rue Maguire",
    point: [-73.5954835, 45.5247049],
    osm: { node: 1743949212, scope: "restaurant" },
  },
  {
    ...aux,
    id: "aux",
    name: "Aux Vivres",
    area: "Le Plateau",
    address: "4631 boul. Saint-Laurent",
    point: [-73.58839, 45.521233],
    osm: { node: 2084778310, scope: "restaurant" },
  },
  {
    ...india,
    id: "rosa",
    name: "India Rosa",
    area: "Le Plateau",
    address: "1241 av. du Mont-Royal E",
    point: [-73.5782208, 45.5292286],
    osm: { node: 514593512, scope: "restaurant" },
  },
  {
    ...tacos,
    id: "union",
    name: "Escondite",
    area: "Centre-Ville",
    address: "1206 av. Union",
    point: [-73.5683505, 45.5032247],
    osm: { node: 11972619804, scope: "address" },
    gallery: "pastor",
  },
  {
    ...tsuku,
    id: "bishop",
    name: "Tsukuyomi",
    area: "Centre-Ville",
    address: "1242 rue Bishop",
    point: [-73.5757373, 45.4961272],
    osm: { node: 4711820251, scope: "address" },
    reservation: "https://www.tsukuyomi.ca/locations",
  },
  {
    ...il,
    id: "il",
    name: "Il Focolaio",
    area: "Centre-Ville",
    address: "1223 place Phillips",
    point: [-73.5681385, 45.5039971],
    osm: { node: 870940088, scope: "restaurant" },
  },
  {
    ...gema,
    id: "gema",
    name: "Pizzeria Gema",
    area: "Petite Italie",
    address: "6827 rue Saint-Dominique",
    point: [-73.6129693, 45.5333387],
    osm: { node: 4072563378, scope: "restaurant" },
    gallery: "gema",
  },
  {
    ...poule,
    id: "poule",
    name: "Ma Poule Mouillée",
    area: "Le Plateau",
    address: "969 rue Rachel E",
    point: [-73.5752469, 45.5251559],
    osm: { node: 4211486089, scope: "restaurant" },
  },
  {
    ...aux,
    id: "west",
    name: "Aux Vivres",
    area: "Westmount",
    address: "4896 rue Sherbrooke O",
    point: [-73.6037488, 45.4783844],
    osm: { node: 11972825382, scope: "address" },
  },
  {
    ...india,
    id: "wellington",
    name: "India Rosa",
    area: "Griffintown",
    address: "1050 rue Wellington",
    point: [-73.557142, 45.4933952],
    osm: { node: 11783257392, scope: "restaurant" },
  },
  {
    ...tacos,
    id: "paul",
    name: "Escondite",
    area: "Vieux-Port",
    address: "12 rue Saint-Paul O",
    point: [-73.5538397, 45.505309],
    osm: { node: 11973448634, scope: "restaurant" },
    gallery: "pastor",
  },
  {
    ...tacos,
    id: "drummond",
    name: "Escondite",
    area: "Centre-Ville",
    address: "1224 rue Drummond",
    point: [-73.5732256, 45.4980056],
    osm: { node: 10681843542, scope: "restaurant" },
    gallery: "pastor",
  },
  {
    ...tacos,
    id: "monkland",
    name: "Escondite",
    area: "NDG",
    address: "5626 av. Monkland",
    point: [-73.6229519, 45.4752489],
    osm: { node: 5530687805, scope: "address" },
    gallery: "pastor",
  },
];
export { photos };
const core = [...venues];
export let revision = "reviewed";
export function applyUpdate(input?: unknown) {
  const patch = input === undefined ? undefined : updateSchema.parse(input);

  const byId = new Map(reviewed.map((v) => [v.id, v]));
  for (const v of patch?.listings || []) {
    if (core.some((c) => c.id === v.id || (v.name === c.name && v.address === c.address)))
      throw Error("Cannot overwrite a core branch");
    byId.set(v.id, v);
  }
  const media: Record<string, Media> = {};
  const extra: Venue[] = [];
  for (const v of byId.values()) {
    const gallery = v.gallery ? v.id + "-gallery" : undefined;
    if (gallery && v.gallery)
      media[gallery] = { ...v.gallery, checked: v.gallery.checked ?? v.checked };
    const menu = v.menu.map((d): Dish => {
      const photo = d.photo ? v.id + "/" + d.name : undefined;
      if (photo && d.photo)
        media[photo] = {
          ...d.photo,
          checked: d.photo.checked ?? d.checked ?? v.checked,
          // A brand menu can verify the dish without establishing the branch photographed.
          picturedAt: v.channel === "delivery" && d.photo.source !== v.menuUrl ? undefined : v.name,
          ...(v.channel === "delivery"
            ? { listing: d.locator?.replace(/^Uber Eats · /, "") ?? d.name }
            : {}),
        };
      const tags = [d.copy[0], d.locator?.replace("Uber Eats · ", ""), v.group]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .replace(/[^a-z0-9À-ž]+/gi, " ")
        .trim();
      return { name: d.name, cents: d.cents, diet: d.diet ?? "any", tags, photo, collected: d };
    });
    extra.push({
      id: v.id,
      name: v.name,
      address: v.address,
      point: v.point,
      cuisine: v.cuisine,
      area: "Centre-Ville",
      menu,
      url: v.menuUrl,
      gallery,
      collected: v,
    });
  }
  for (const id of Object.keys(photos)) if (!Object.hasOwn(originalPhotos, id)) delete photos[id];
  Object.assign(photos, media);
  venues.splice(core.length, venues.length - core.length, ...extra);
  revision = patch?.revision ?? "reviewed";
}
applyUpdate();
export const origins: Record<string, Point> = {
  "Mont-Royal": [-73.5824, 45.5247],
  "Centre-Ville": [-73.5712, 45.5035],
  Rosemont: [-73.5973, 45.5314],
  "Mile End": [-73.598, 45.5245],
  Laurier: [-73.5868, 45.528],
  "Guy-Concordia": [-73.58, 45.4953],
  "Le Plateau": [-73.577, 45.527],
  "Vieux-Montréal": [-73.5538, 45.5065],
  "Vieux-Port": [-73.5506, 45.506],
  "Saint-Henri": [-73.586, 45.4773],
  "Petite Italie": [-73.6132, 45.533],
  "Jean-Talon": [-73.6148, 45.539],
  "Berri-UQAM": [-73.561, 45.515],
  "Place-des-Arts": [-73.5683, 45.508],
  Atwater: [-73.5858, 45.4899],
  McGill: [-73.5715, 45.504],
  Griffintown: [-73.564, 45.4925],
  Beaubien: [-73.6046, 45.5353],
  Verdun: [-73.571, 45.4597],
  Westmount: [-73.596, 45.483],
  "Côte-des-Neiges": [-73.633, 45.497],
  "Parc du Mont-Royal": [-73.59, 45.504],
  Outremont: [-73.615, 45.52],
  "Saint-Laurent": [-73.5647, 45.51],
  NDG: [-73.627, 45.469],
  Hochelaga: [-73.546, 45.546],
  "Parc La Fontaine": [-73.569, 45.527],
  Peel: [-73.5747, 45.5],
  "Lionel-Groulx": [-73.58, 45.4828],
  Snowdon: [-73.627, 45.485],
};
