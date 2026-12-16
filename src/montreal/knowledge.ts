import { labelsFor, guestNote, menuReview } from "./insights";
import { zone, nearbyMetro } from "./centre";
import { brand } from "./brands";
import { menuCopy, type Copy } from "./descriptions";
import { sourceIndex, traceOf } from "./trace";
import { schedule } from "./hours";
import { checked, photos, venues, type Dish, type Venue } from "./catalog";

type PhotoId = keyof typeof photos;
// Visual search terms come only from reviewed photos. Keep them out of ingredient matching.
const palettes: Partial<Record<PhotoId, string>> = {
  goma: "colorful green golden",
  salmon: "colorful orange",
  chashu: "colorful",
  karaage: "golden",
  burger: "golden green",
  magpie: "colorful red green",
  ilpizza: "golden",
  chevre: "golden",
  deesse: "green",
  california: "colorful green",
  coco: "golden",
  fish: "colorful",
  biglov: "golden",
  dragon: "colorful green",
  mezze: "colorful",
  buddha: "green colorful orange",
  butter: "orange",
  saag: "green",
  paneer: "colorful green",
  vindaloo: "red",
};
export function paletteOf(d: Dish) {
  return d.photo ? palettes[d.photo] || "" : "";
}
const descriptions: Record<PhotoId, Copy | null> = {
  gema: null,
  gema1889: [
    "Red tomato, pools of white cheese and basil inside a blistered crust",
    "Tomate rouge, fromage blanc et basilic sur une pizza à la croûte tachetée",
  ],
  gemaYann: [
    "Rounds of pepperoni across a pizza with a thin golden edge",
    "Des rondelles de pepperoni sur une pizza à la croûte fine et dorée",
  ],
  pastor: null,
  chickenMaze: [
    "Sliced chicken, a soft egg and thin dark strips piled in a speckled bowl",
    "Poulet tranché, œuf mollet et fines lanières foncées dans un bol moucheté",
  ],
  spana: [
    "A blistered pizza crust around chopped greens, herbs and white cheese",
    "Une croûte de pizza tachetée autour de verdures, d’herbes et de fromage blanc",
  ],
  dragonSandwich: [
    "A wrap cut in two, with bright orange, purple and green layers",
    "Un roulé coupé en deux avec des couches orange, violettes et vertes",
  ],
  mumbai: [
    "A golden wedge beside shredded carrot, green leaves and a pale drizzle",
    "Un quartier doré à côté de carottes râpées, de feuilles vertes et d’un filet de sauce claire",
  ],
  thaiBowl: [
    "A small cup of tan sauce sits in the bowl beside thin green ribbons",
    "Un petit pot de sauce beige repose dans le bol à côté de fins rubans verts",
  ],
  mexicali: [
    "A burrito plate with shredded greens and little cups of red and green salsa",
    "Une assiette de burrito avec des crudités et deux petits pots de garnitures rouge et verte",
  ],
  mekong: [
    "Two halves of a wrap with a centre of fine orange and white strips",
    "Deux moitiés de roulé au cœur garni de fines lanières orange et blanches",
  ],
  blt: [
    "A soft wrap sliced across layers of red tomato and dark greens",
    "Un roulé souple coupé en travers de couches de tomate rouge et de verdure",
  ],
  alPastor: [
    "Browned pork with golden pineapple and a sprig of cilantro in a folded tortilla",
    "Du porc doré avec de l’ananas et un brin de coriandre dans une tortilla pliée",
  ],
  koreano: [
    "A taco with dark seared edges, pink curls of onion and a green pepper ring",
    "Un taco aux morceaux bien saisis, garni de lamelles d’oignon rose et d’un anneau de piment vert",
  ],
  pollos: [
    "A crisp golden filling under fine shreds of pale and purple cabbage",
    "Une garniture dorée sous de fines lanières de chou blanc et violet",
  ],
  baja: [
    "Vivid magenta slaw and green leaves over golden pieces in soft tacos",
    "Du chou magenta et des feuilles vertes sur des morceaux dorés dans des tacos souples",
  ],
  camarones: [
    "Folded tacos topped with a thick green spoonful above red strips",
    "Des tacos pliés garnis d’une généreuse cuillerée verte sur des lanières rouges",
  ],
  gobi: [
    "Golden strands, diced tomato and green herbs on a dark plate",
    "De fins brins dorés, des dés de tomate et des herbes vertes sur une assiette foncée",
  ],
  kofta: [
    "Toasted flakes and curved orange streaks on a pale, creamy sauce",
    "Des éclats grillés et des traits orangés sur une sauce claire et crémeuse",
  ],
  tonkotsu: [
    "Thin noodles in a black bowl, with slices of pork, egg and a cluster of green onions",
    "De fines nouilles dans un bol noir avec du porc en tranches, un œuf et des oignons verts",
  ],
  salmon: [
    "Orange salmon and green garnish in the centre of a dark bowl",
    "Du saumon orangé et une garniture verte au centre d’un bol foncé",
  ],
  chashu: [
    "A rice bowl with pink ginger on one side and a halved egg on the other",
    "Un bol de riz avec du gingembre rose d’un côté et un œuf coupé de l’autre",
  ],
  karaage: [
    "Golden pieces of fried chicken over rice with a pale drizzle",
    "Du poulet frit doré sur du riz, nappé d’un filet de sauce claire",
  ],
  ravioli: [
    "Folded pasta and fine shavings on a white plate",
    "Des pâtes farcies et de fins copeaux sur une assiette blanche",
  ],
  carbonara: [
    "Ribbons of pasta piled in a shallow white bowl with a dusting of black pepper",
    "Des rubans de pâtes dans une assiette creuse blanche, parsemés de poivre noir",
  ],
  chevre: [
    "A tall burger with a soft golden bun and a side of fries",
    "Un haut burger au pain doré avec des frites en accompagnement",
  ],
  deesse: [
    "A shallow bowl of greens with dark speckles on a pale background",
    "Une assiette creuse de verdure avec des touches foncées sur fond clair",
  ],
  vriso: [
    "A creamy pale risotto topped with browned mushrooms",
    "Un risotto crémeux et clair garni de champignons dorés",
  ],
  california: [
    "A low black bowl with colourful rows of vegetables",
    "Un bol noir peu profond garni de rangées de légumes colorés",
  ],
  coco: [
    "A bowl of golden curry framed by green leaves and sliced vegetables",
    "Un bol de cari doré entouré de feuilles vertes et de légumes tranchés",
  ],
  fish: [
    "Two small folded tacos with bright toppings on a white plate",
    "Deux petits tacos repliés aux garnitures vives sur une assiette blanche",
  ],
  biglov: [
    "A golden bun pinned with a skewer over a layer of melted cheese",
    "Un pain doré piqué d’une brochette au-dessus du fromage fondu",
  ],
  dragon: [
    "Bright pink and green sections with a little cup of dressing",
    "Des touches de rose vif et de vert autour d’un petit pot de sauce",
  ],
  mezze: [
    "Bright dips lined up beside flatbread, viewed from above",
    "Des tartinades colorées alignées à côté d’un pain plat, vues du dessus",
  ],
  buddha: [
    "A green bowl with shredded orange vegetables and a round cup of dressing",
    "Un bol vert avec des légumes orange râpés et un petit pot rond de sauce",
  ],
  butter: [
    "Orange sauce with a pale spiral in a black serving bowl",
    "Une sauce orange avec une spirale claire dans un bol noir",
  ],
  saag: [
    "A dark green curry with pale cubes and thin strips of garnish",
    "Un cari vert foncé, des cubes clairs et une fine garniture en julienne",
  ],
  paneer: [
    "A row of grilled cubes on a long plate with a bright green streak",
    "Une rangée de cubes grillés sur une longue assiette avec un trait vert vif",
  ],
  vindaloo: [
    "Deep red curry with thin strips of garnish in a round bowl",
    "Un cari rouge foncé avec une fine garniture dans un bol rond",
  ],

  ilpizza: [
    "A golden cheese pizza with browned edges and herbs",
    "Une pizza dorée au fromage, aux bords grillés et garnie d’herbes",
  ],
  goma: [
    "Overhead bowl with golden corn, greens, tofu and mushrooms",
    "Bol vu du dessus, maïs doré, légumes verts, tofu et champignons",
  ],
  poutine: [
    "A close view of the chicken poutine with gravy and green garnish",
    "Gros plan sur la poutine au poulet, sauce et garniture verte",
  ],
  risotto: [
    "Pale risotto with browned mushrooms and fine shavings",
    "Risotto clair aux champignons dorés et copeaux fins",
  ],
  burger: [
    "A tall garden burger on a white plate",
    "Un burger végétal généreux sur une assiette blanche",
  ],
  magpie: [
    "Red tomato, white cheese and basil inside a blistered crust",
    "Tomate rouge, fromage blanc et basilic sur une croûte dorée",
  ],
};
export function altFor(id: PhotoId, name: string, fr: boolean) {
  const description = descriptions[id]?.[Number(fr)];
  return description ? name + " — " + description : name;
}

type Feature = {
  path: string;
  author: string;
  published: string;
  scope: "brand" | "dish" | "past-event";
  subject: Copy;
  photo?: PhotoId;
};
const posts: Record<string, Feature[]> = {
  tsukuyomi_ramen: [
    {
      path: "reel/DEu3gXCpXC2",
      author: "tsukuyomi_ramen",
      published: "2025-01-12",
      scope: "brand",
      subject: ["Ramen at Tsukuyomi", "Les ramen de Tsukuyomi"],
    },
  ],
  mapoulemouillee: [
    {
      path: "reel/Df49h_dJ8HK",
      author: "foodandfootprints",
      published: "2026-11-18",
      scope: "dish",
      photo: "poutine",
      subject: ["A closer look at the Portuguese poutine", "La poutine portugaise de près"],
    },
  ],
  lovrestaurant: [
    {
      path: "p/DfnH_8rDpup",
      author: "lovrestaurant",
      published: "2026-11-11",
      scope: "past-event",
      subject: [
        "MTLàTABLE guest kitchen · past event",
        "Cuisine invitée pour MTLàTABLE · événement passé",
      ],
    },
  ],
  auxvivres_: [
    {
      path: "reel/Df8FFydvuLJ",
      author: "auxvivres_",
      published: "2026-11-19",
      scope: "brand",
      subject: [
        "Buffalo seitan sandwich · check availability",
        "Sandwich buffalo au seitan · vérifier la disponibilité",
      ],
    },
  ],
};
const locations: Record<string, string> = {
  union: "https://escondite.ca/",
  paul: "https://escondite.ca/",
  monkland: "https://escondite.ca/",
  drummond: "https://escondite.ca/",
  tsuku: "https://www.tsukuyomi.ca/locations",
  bishop: "https://www.tsukuyomi.ca/locations",
  aux: "https://www.auxvivres.com/",
  west: "https://www.auxvivres.com/",
  lov: "https://lov.ca/fr/restaurants/lov-mcgill/",
  gema: "https://pizzeriagema.com/",
  magpie: "https://www.pizzeriamagpie.com/",
  il: "https://ilfocolaio.ca/",
  poule: "https://mapoulemouillee.ca/",
  rosa: "https://indiarosa.com/",
  wellington: "https://indiarosa.com/",
};
const picturedBranch: Record<string, string> = {
  "Aux Vivres · Le Plateau": "aux",
  "Pizzeria Magpie · Mile End": "magpie",
  "Pizzeria Gema · Petite Italie": "gema",
  "Escondite · Union": "union",
  "Escondite · Drummond": "drummond",
  "Tsukuyomi · Mile End": "tsuku",
  "India Rosa DIX30": "dix30",
};
export function facts(v: Venue, d: Dish) {
  const picture = d.photo || v.gallery;
  const media = picture && photos[picture];
  const c = v.collected,
    item = d.collected;
  const source = item?.source ?? v.url;
  const observed = item?.checked ?? c?.checked ?? checked;
  const picturedAt = media && "picturedAt" in media ? media.picturedAt : null;
  const listing = media && "listing" in media ? media.listing : null;
  const branch = picturedAt ? picturedBranch[picturedAt] : undefined;
  const menuPage = item
    ? (item.page ?? null)
    : source.endsWith(".pdf")
      ? v.name === "Escondite"
        ? 2
        : v.name === "Pizzeria Magpie"
          ? null
          : 1
      : null;
  const id = v.id + "/" + encodeURIComponent(d.name);
  const record = {
    source,
    checked: observed,
    kind: c?.channel ?? "menu",
    year: item ? null : (source.match(/20[12][0-9]/)?.[0] ?? null),
  };
  const post = (posts[v.instagram || ""] || []).find((p) => !p.photo || p.photo === d.photo);
  return {
    id,
    collection: c
      ? {
          channel: c.channel,
          group: c.group ?? null,
          method: item?.method ?? c.method,
          menuUrl: c.menuUrl,
          checked: observed,
          flag: item?.flag ?? null,
          locationHint: c.geoLabel ?? null,
        }
      : null,
    feedback: guestNote(v, d),
    venue: {
      zone: zone(v.point),
      metro: nearbyMetro(v),
      id: v.id,
      brand: brand(v),
      name: v.name,
      cuisine: v.cuisine,
      address: v.address,
      neighbourhood: v.area,
      source: c?.locationUrl ?? locations[v.id] ?? v.url,
      checked: c?.checked ?? checked,
      point: v.point,
      hours: schedule(v.id, locations[v.id] ?? v.url),
      pointQuality: c?.position ?? v.osm?.scope ?? "approximate",
      coordinates: c
        ? {
            source: c.geoSource,
            checked: c.geoChecked ?? c.checked,
            scope: c.position,
            credit: c.geoSource.includes("openstreetmap.org")
              ? "© OpenStreetMap contributors"
              : "Location source",
            license: c.geoSource.includes("openstreetmap.org")
              ? "https://www.openstreetmap.org/copyright"
              : c.geoSource,
          }
        : v.osm
          ? {
              source: "https://www.openstreetmap.org/node/" + v.osm.node,
              credit: "© OpenStreetMap contributors",
              license: "https://www.openstreetmap.org/copyright",
              checked: "2026-12-12",
              scope: v.osm.scope,
            }
          : null,
    },
    dish: {
      ...record,
      name: d.name,
      locator: item?.locator ?? (menuPage ? "p. " + menuPage + " · " : "") + d.name,
      menuPage,
      review: menuReview(v),
      tags: d.tags.split(" "),
      diet: d.diet,
      labels: labelsFor(d),
      classification: "curated" as const,
    },
    price: {
      ...record,
      source: item?.priceSource ?? source,
      checked: item?.priceChecked ?? observed,
      method: item?.priceMethod ?? "reviewed",
      currency: "CAD" as const,
      cents: d.cents,
      status: d.cents === null ? "unknown" : "snapshot",
    },
    photo:
      picture && media
        ? {
            ...media,
            picturedAt: picturedAt ?? null,
            caption: media.caption ?? null,
            published: media.published ?? null,
            listing: listing ?? null,
            branchMatch:
              c && d.photo && picturedAt
                ? "same"
                : branch
                  ? branch === v.id
                    ? "same"
                    : "other"
                  : "unspecified",
            checked: media.checked ?? observed,
            scope: d.photo ? "dish" : "gallery",
            description: descriptions[picture] ?? null,
            servingVariant:
              picture === "salmon" ||
              picture === "mexicali" ||
              picture === "baja" ||
              picture === "koreano",
            visualTags: paletteOf(d).split(" ").filter(Boolean),
            credit: media.credit
              ? media.credit
              : picture === "poutine"
                ? "Alison Slattery · Condé Nast Traveler"
                : new URL(media.source).hostname.replace(/^www\./, ""),
          }
        : null,
    editorial: {
      source,
      checked: observed,
      edited: c ? observed : "2026-12-12",
      languages: ["en-CA", "fr-CA"],
      copy: menuCopy(v, d),
    },
    profile: v.instagram ? "https://www.instagram.com/" + v.instagram + "/" : null,
    instagram: post
      ? { ...post, checked, source: "https://www.instagram.com/" + post.path + "/" }
      : null,
    maps:
      "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(v.name + ", " + v.address + ", Montréal, QC, Canada"),
  };
}
export function provenance(v: Venue, d: Dish) {
  const r = facts(v, d);
  return { ...r, trace: traceOf(r) };
}
// Keep one record per physical listing, including distinct branches and
// food-hall counters. Dish-specific evidence stays on its linked menu entry.
function placeRecords(records: ReturnType<typeof provenance>[]) {
  const groups = new Map<string, typeof records>();
  for (const r of records) {
    const items = groups.get(r.venue.id);
    if (items) items.push(r);
    else groups.set(r.venue.id, [r]);
  }
  return Array.from(groups, ([id, entries]) => {
    const { venue, maps, profile, collection, trace } = entries[0];
    const sharedNote = entries.find((r) => r.feedback && r.feedback.scope !== "dish");
    const fields = trace.filter((e) =>
      ["location", "brand", "coordinates", "metro", "hours", "profile"].includes(e.key),
    );
    const feedback = sharedNote?.trace.find((e) => e.key === "feedback");
    if (feedback) fields.push(feedback);
    return {
      id,
      venue,
      maps,
      profile,
      collection: collection && {
        channel: collection.channel,
        group: collection.group,
        menuUrl: collection.menuUrl,
      },
      feedback: sharedNote?.feedback ?? null,
      trace: fields,
      menu: entries.map(({ id, dish, price }) => ({
        id,
        name: dish.name,
        diet: dish.diet,
        price,
        source: dish.source,
      })),
    };
  });
}
export type PlaceEntry = ReturnType<typeof placeRecords>[number];

export function knowledge() {
  const records = venues.flatMap((v) => v.menu.map((d) => provenance(v, d)));
  const sources = sourceIndex(records);
  const photographed = records.filter((r) => r.photo?.scope === "dish");
  return {
    version: 2,
    coverage: {
      branches: venues.length,
      downtown: venues.filter((v) => v.area === "Centre-Ville").length,
      collected: venues.filter((v) => v.collected).length,
      counters: venues.filter((v) => v.collected?.group).length,
      entries: records.length,
      descriptions: records.filter((r) => r.editorial.copy.every(Boolean)).length,
      photographed: photographed.length,
      dishPhotos: new Set(photographed.map((r) => r.photo?.url)).size,
      galleries: new Set(
        records.filter((r) => r.photo?.scope === "gallery").map((r) => r.photo?.url),
      ).size,
      posts: new Set(records.flatMap((r) => (r.instagram ? [r.instagram.source] : []))).size,
      priced: records.filter((r) => r.price.cents !== null).length,
      sources: sources.length,
    },
    sources,
    places: placeRecords(records),
    records,
  };
}
