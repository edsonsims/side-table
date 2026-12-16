// Server-side extractors. Only the reviewed publication contract reaches the app.
import { coreCorners, zone } from "./centre";
import { checked, type Venue } from "./catalog";
import { labelsFor, menuReview, guestNote } from "./insights";
import { batch, type Listing } from "./collection";
export const indexes = [
  "https://www.timeout.com/time-out-market-montreal/eat-and-drink",
  "https://www.lecathcart.com/en/",
  "https://burgerbarcrescent.com/menu/",
  "https://www.cafeparvis.com/menu",
  "https://www.tsukuyomi.ca/menu",
  "https://ilfocolaio.ca/en/menu-english/",
];
const poly = coreCorners.map(([lng, lat]) => lat.toFixed(6) + " " + lng.toFixed(6)).join(" ");
export const overpass =
  "https://overpass-api.de/api/interpreter?data=" +
  encodeURIComponent(
    '[out:json][timeout:20];nwr["amenity"~"^(restaurant|cafe|fast_food)$"]["name"](poly:"' +
      poly +
      '");out center 800;',
  );
const paths: Record<string, RegExp> = {
  "www.tsukuyomi.ca": /^\/menu\/?$/,
  "ilfocolaio.ca": /^\/en\/menu-english\/?$/,
  "www.timeout.com": /^\/time-out-market-montreal\/(?:eat-and-drink|restaurants\/[a-z0-9_-]+)\/?$/i,
  "www.lecathcart.com": /^\/en\/(?:restaurant\/[a-z0-9_-]+\/?)?$/i,
  "www.cafeparvis.com": /^\/menu\/?$/,
  "burgerbarcrescent.com": /^\/menu\/?$/,
};
export function permitted(link: string) {
  try {
    const u = new URL(link);
    return (
      link === overpass ||
      (u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        !u.port &&
        !u.search &&
        !u.hash &&
        (u.pathname === "/robots.txt"
          ? [...Object.keys(paths), "overpass-api.de"].includes(u.hostname)
          : !!paths[u.hostname]?.test(u.pathname)))
    );
  } catch {
    return false;
  }
}
export function policy(robots: string, path: string) {
  const groups: { agents: string[]; rules: string[][] }[] = [];
  let group: (typeof groups)[number] | undefined;
  for (const raw of robots.split(/\r?\n/)) {
    const m = raw.split("#")[0].match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const key = m[1].toLowerCase(),
      v = m[2];
    if (key === "user-agent") {
      if (!group || group.rules.length) {
        group = { agents: [], rules: [] };
        groups.push(group);
      }
      group.agents.push(v.toLowerCase());
    } else if (group && ["allow", "disallow", "crawl-delay"].includes(key))
      group.rules.push([key, v]);
  }
  const own = groups.filter((g) => g.agents.includes("sidetablebot"));
  const rules = (own.length ? own : groups.filter((g) => g.agents.includes("*"))).flatMap(
    (g) => g.rules,
  );
  let allowed = true,
    size = -1,
    delay = 1250;
  for (const [k, v] of rules) {
    if (k === "crawl-delay") {
      if (Number(v) > 0) delay = Math.max(delay, Number(v) * 1000);
      continue;
    }
    if (!v) continue;
    if (v.length > 1000 || v.split("*").length > 5) return { allowed: false, delay };
    const pattern = v
      .replace(/\$$/, "")
      .split("*")
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    if (
      new RegExp("^" + pattern + (v.endsWith("$") ? "$" : "")).test(path) &&
      (v.length > size || (v.length === size && k === "allow"))
    ) {
      size = v.length;
      allowed = k === "allow";
    }
  }
  return { allowed, delay };
}
export type Lead = { kind: string; name: string; url: string; detail: string };
const decode = (v: string) =>
  v
    .replace(
      /&(?:amp|quot|apos|nbsp|#39|#8217|rsquo|eacute|#038);/gi,
      (x) =>
        ({
          "&amp;": "&",
          "&quot;": '"',
          "&apos;": "'",
          "&nbsp;": " ",
          "&#39;": "'",
          "&#8217;": "’",
          "&rsquo;": "’",
          "&eacute;": "é",
          "&#038;": "&",
        })[x.toLowerCase()] ?? x,
    )
    .replace(/\s+/g, " ")
    .trim();
const text = (v: string) => decode(v.replace(/<[^>]+>/g, " "));
const key = (v: string) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const attr = (tag: string, field: string) =>
  decode(
    tag.match(new RegExp("(?:^|\\s)" + field + "\\s*=\\s*[\"']([^\"']+)[\"']", "i"))?.[1] ?? "",
  );
function href(input: string, url: string) {
  if (!input) return "";
  try {
    const u = new URL(input, url);
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.href.length > 1024)
      return "";
    u.hash = "";
    u.search = "";
    return u.href;
  } catch {
    return "";
  }
}
function dishImage(url: string, source: string) {
  if (!url) return false;
  const host = new URL(url).hostname;
  return (
    (host === new URL(source).hostname ||
      (host === "media.timeout.com" && new URL(source).hostname === "www.timeout.com")) &&
    /\.(jpe?g|webp|png)$/i.test(new URL(url).pathname)
  );
}
const price = (v: unknown) =>
  /^\d{1,3}([.,]\d{1,2})?$/.test(String(v))
    ? Math.round(Number(String(v).replace(",", ".")) * 100)
    : 0;
type Product = {
  dietary?: string;
  name: string;
  cents: number;
  image: string;
  method: "jsonld" | "html";
};
export function extract(html: string, url: string) {
  const products: Product[] = [],
    photos: { caption: string; url: string }[] = [],
    pages = new Set<string>(),
    pdfs = new Set<string>(),
    signals = new Set<string>();
  const visit = (node: unknown, depth = 0) => {
    if (!node || typeof node !== "object" || depth > 20) return;
    const obj = node as Record<string, unknown>;
    // Keep public feedback as a review lead. Do not copy reviewer names,
    // free-form comments or external links, or treat a rating as a food fact.
    if (
      (obj["@type"] === "MenuItem" || obj["@type"] === "Restaurant") &&
      typeof obj.name === "string" &&
      obj.name.length <= 80 &&
      !/[<>]/.test(obj.name)
    ) {
      const rating = obj.aggregateRating as Record<string, unknown> | undefined;
      const count = Number(rating?.ratingCount ?? rating?.reviewCount),
        value = Number(rating?.ratingValue);
      const valid =
        Number.isSafeInteger(count) &&
        count > 0 &&
        value >= 1 &&
        value <= 5 &&
        Number(rating?.bestRating ?? 5) === 5;
      if (
        valid ||
        (obj.review &&
          typeof obj.review === "object" &&
          [obj.review]
            .flat()
            .some((r) => r && typeof r === "object" && "@type" in r && r["@type"] === "Review"))
      )
        signals.add(
          obj["@type"] +
            " · " +
            decode(obj.name) +
            (valid ? " · " + value + "/5 (" + count + ")" : " · review"),
        );
    }
    if (obj["@type"] === "MenuItem" && typeof obj.name === "string") {
      const o = (
        Array.isArray(obj.offers)
          ? obj.offers.length === 1
            ? obj.offers[0]
            : undefined
          : obj.offers
      ) as Record<string, unknown> | undefined;
      const image = Array.isArray(obj.image) ? obj.image[0] : obj.image;
      const asset = href(typeof image === "string" ? image : image?.url, url);
      products.push({
        name: decode(obj.name),
        dietary: [obj.suitableForDiet]
          .flat()
          .find(
            (v): v is string =>
              typeof v === "string" && /^https?:\/\/schema\.org\/(Vegan|Vegetarian)Diet$/.test(v),
          )
          ?.split("/")
          .pop(),
        cents: o?.priceCurrency === "CAD" ? price(o.price) : 0,
        image: dishImage(asset, url) ? asset : "",
        method: "jsonld",
      });
    }
    for (const v of Object.values(node)) visit(v, depth + 1);
  };
  for (const [, tag, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (attr(tag, "type") !== "application/ld+json") continue;
    try {
      visit(JSON.parse(body));
    } catch {
      continue;
    }
  }
  if (new URL(url).hostname === "burgerbarcrescent.com") {
    for (const [, body] of html.matchAll(/<h4\b[^>]*>([\s\S]*?)<\/h4>/gi)) {
      const m = text(body).match(/^(.{3,80}?)\s+\$?(\d{1,3}(?:[.,]\d{2})?)\s*\$?$/);
      if (m) products.push({ name: m[1], cents: price(m[2]), method: "html", image: "" });
    }
  }
  if (new URL(url).hostname === "www.cafeparvis.com") {
    for (const [, body] of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const m = text(body)
        .replace(/&mdash;|&#8212;/g, "—")
        .match(/^(.{3,80}?)\s+—\s+\$?(\d{1,3}(?:[.,]\d{2})?)$/);
      if (m) products.push({ name: m[1], cents: price(m[2]), method: "html", image: "" });
    }
  }
  for (const [tag] of html.matchAll(/<a\s[^>]*>/gi)) {
    const link = href(attr(tag, "href"), url);
    if (!link) continue;
    const u = new URL(link);
    if (permitted(link) && u.origin === new URL(url).origin && /\/restaurants?\//.test(u.pathname))
      pages.add(link);
    if (
      /\.pdf$/i.test(u.pathname) &&
      ["assets.timeout.com", "www.lecathcart.com", "burgerbarcrescent.com"].includes(u.hostname)
    )
      pdfs.add(link);
  }
  for (const [tag] of html.matchAll(/<img\s[^>]*>/gi)) {
    const caption = attr(tag, "alt"),
      asset = href(attr(tag, "data-src") || attr(tag, "src"), url);
    if (caption && dishImage(asset, url)) photos.push({ caption, url: asset });
  }
  return {
    photos,
    products,
    signals: [...signals].slice(0, 40),
    pages: [...pages],
    pdfs: [...pdfs],
  };
}
export const endpoint = (v: Listing) =>
  v.channel === "restaurant" && permitted(v.menuUrl) ? v.menuUrl : v.locationUrl;
export function refresh(
  v: Listing,
  parsed: ReturnType<typeof extract>,
  date: string,
  queue: Lead[],
) {
  const result = structuredClone(v),
    source = endpoint(v);
  const flag = (kind: string, detail: string, url = source) =>
    queue.push({ kind, name: v.name, url, detail: detail.slice(0, 180) });
  if (parsed.pdfs.length && !parsed.pdfs.includes(v.menuUrl))
    for (const link of parsed.pdfs) flag("Menu link", v.menuUrl, link);
  const matches = new Map<string, Product[]>();
  for (const p of parsed.products) {
    const k = key(p.name);
    if (k.length < 3 || p.name.length > 80 || /[<>]/.test(p.name)) continue;
    matches.set(k, [...(matches.get(k) || []), p]);
  }
  for (const [k, items] of matches) {
    const p = items[0],
      d = result.menu.find((d) => key(d.name) === k);
    if (p.dietary && !d?.diet)
      flag("Review diet", p.name + " · " + p.dietary + " · verify ingredients");

    if (
      items.length !== 1 ||
      !p.cents ||
      (d?.cents && Math.abs(p.cents - d.cents) * 100 > 35 * d.cents)
    ) {
      flag("Check price", d?.name ?? p.name);
      continue;
    }
    if (!d && (p.method !== "jsonld" || result.menu.length >= 160)) {
      flag("New dish", p.name);
      continue;
    }
    const record = d ?? {
      name: p.name,
      cents: p.cents,
      copy: ["Listed on the restaurant menu.", "À la carte du restaurant."] as [string, string],
    };
    if (!d) result.menu.push(record);
    record.cents = p.cents;
    record.priceChecked = date;
    record.priceSource = source;
    record.priceMethod = p.method;
    if (!d) {
      record.checked = date;
      record.method = p.method;
      record.source = source;
    }
    if (p.image && record.photo && p.image !== record.photo.url)
      flag("Check photo", record.name, p.image);
    if (p.image && !record.photo)
      record.photo = { url: p.image, source, caption: p.name, credit: v.name, checked: date };
  }
  for (const p of parsed.photos) {
    const d = result.menu.find((d) => key(d.name) === key(p.caption));
    if (!d || key(p.caption).length < 4) continue;
    if (d.photo && d.photo.url !== p.url) {
      flag("Check photo", d.name, p.url);
      continue;
    }
    d.photo = {
      url: p.url,
      source,
      caption: p.caption,
      credit: d.photo?.credit ?? v.name,
      checked: date,
    };
  }
  return result;
}
export function prospects(input: unknown, known: Listing[]) {
  const leads: Lead[] = [];
  if (
    !input ||
    typeof input !== "object" ||
    !("elements" in input) ||
    !Array.isArray(input.elements)
  )
    throw Error("Invalid OSM response");
  for (const e of input.elements.slice(0, 800)) {
    const t = e?.tags,
      p = e?.center ?? e;
    if (
      !t ||
      typeof t.name !== "string" ||
      !["node", "way", "relation"].includes(e.type) ||
      !Number.isSafeInteger(e.id) ||
      !Number.isFinite(p.lat) ||
      !Number.isFinite(p.lon) ||
      zone([p.lon, p.lat]) === "outside"
    )
      continue;
    const url = "https://www.openstreetmap.org/" + e.type + "/" + e.id;
    if (
      known.some((v) => v.geoSource === url && v.position === "restaurant") ||
      leads.some((l) => l.url === url)
    )
      continue;
    const address = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
    if (
      known.some(
        (v) =>
          v.position !== "approximate" &&
          key(v.name) === key(t.name) &&
          (!address || key(v.address) === key(address)),
      )
    )
      continue;
    leads.push({
      kind: "OSM candidate",
      name: t.name.slice(0, 120),
      url,
      detail: [address, t.cuisine, p.lat + ", " + p.lon].filter(Boolean).join(" · ").slice(0, 180),
    });
  }
  return leads;
}
export function merge(old: Listing[], raw: unknown) {
  const incoming = batch.parse(raw);
  const all = new Map(old.map((v) => [v.id, v]));
  for (const v of incoming) {
    const prev = all.get(v.id);
    if (prev)
      for (const oldItem of prev.menu) {
        const next = v.menu.find((d) => d.name === oldItem.name);
        if (!next) throw Error("Incomplete menu: " + v.id);
        const oldDate = oldItem.checked ?? prev.checked;
        const nextDate = next.checked ?? v.checked;
        if (
          nextDate < oldDate ||
          (next.priceChecked ?? nextDate) < (oldItem.priceChecked ?? oldDate) ||
          (oldItem.photo &&
            (!next.photo || (next.photo.checked ?? nextDate) < (oldItem.photo.checked ?? oldDate)))
        )
          throw Error("Stale or incomplete dish: " + v.id);
      }
    if (
      prev &&
      (prev.channel !== v.channel ||
        prev.locationUrl !== v.locationUrl ||
        v.checked < prev.checked ||
        (v.geoChecked ?? v.checked) < (prev.geoChecked ?? prev.checked))
    )
      throw Error("Branch mismatch, stale or incomplete import: " + v.id);
    if (
      [...all.values()].some(
        (b) =>
          b.id !== v.id &&
          (v.locationUrl === b.locationUrl ||
            (key(v.address) === key(b.address) && key(v.name) === key(b.name))),
      )
    )
      throw Error("Duplicate location: " + v.id);
    all.set(v.id, v);
  }
  return batch.parse([...all.values()]);
}

// Run the same geographic and evidence checks for the bundled restaurants and imported counters.
export function focusAudit(venues: Venue[], date: string) {
  const core = venues.filter((v) => zone(v.point) === "core");
  const gaps: Lead[] = [];
  let tagged = 0,
    feedbackSubjects = new Set<string>();
  let approximate = 0,
    building = 0,
    missingPrice = 0,
    missingPhoto = 0,
    entries = 0,
    delivery = 0,
    stale = 0;
  for (const v of core) {
    const c = v.collected;
    const flag = (kind: string, detail: string, url = v.url) =>
      gaps.push({ kind, name: v.name, detail, url });
    if (c?.position === "approximate") {
      approximate++;
      flag(
        "Verify pin",
        v.address + " · replace nearby landmark with address evidence",
        c.locationUrl,
      );
    }
    if (c?.position === "building") building++;
    if (menuReview(v) === "link-changed")
      flag("Verify menu URL", v.address + " · prior menu URL now redirects");
    for (const d of v.menu) {
      if (labelsFor(d).length) tagged++;
      const note = guestNote(v, d);
      if (note) feedbackSubjects.add(note.source + "|" + note.subject);
      if (labelsFor(d).some((l) => l.key === "veggie"))
        flag("Review diet", d.name + " · check ingredients before labelling");
    }
    if (c?.channel === "delivery") {
      delivery++;
      flag("Find official menu", v.address + " · delivery prices only", c.locationUrl);
    }
    const noPrice = v.menu.filter((d) => d.cents === null),
      noPhoto = v.menu.filter((d) => !d.photo);
    entries += v.menu.length;
    missingPhoto += noPhoto.length;
    missingPrice += noPrice.length;
    if (noPrice.length) flag("Missing prices", noPrice.length + " · " + noPrice[0].name);
    if (noPhoto.length) flag("Missing dish photos", noPhoto.length + " · " + noPhoto[0].name);
    const old = v.menu.filter(
      (d) =>
        Date.parse(date) -
          Date.parse(d.collected?.priceChecked ?? d.collected?.checked ?? c?.checked ?? checked) >=
        14 * 86400000,
    );
    stale += old.length;
    if (old.length) flag("Recheck menu", old.length + " items at least 14 days old");
    for (const url of new Set([v.url, ...v.menu.map((d) => d.collected?.source || "")]))
      if (/\.pdf(?:$|[?#])/i.test(url))
        flag("Review PDF", v.address + " · check page and serving size", url);
  }
  const kinds = [
    "Verify pin",
    "Review PDF",
    "Verify menu URL",
    "Review diet",
    "Missing prices",
    "Recheck menu",
    "Find official menu",
    "Missing dish photos",
  ];
  gaps.sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
  return {
    focus: {
      name: "Sainte-Catherine – Sherbrooke",
      corners: coreCorners,
      branches: core.length,
      entries,
      tagged,
      feedbackSubjects: feedbackSubjects.size,
      approximate,
      building,
      delivery,
      missingPrice,
      missingPhoto,
      stale,
    },
    gaps,
  };
}
export function targets(venues: Listing[]) {
  const weight = { core: 0, ring: 1, outside: 2 };
  const pages = venues
    .filter(
      (v) =>
        v.channel !== "delivery" &&
        permitted(endpoint(v)) &&
        endpoint(v) !== overpass &&
        !endpoint(v).endsWith("robots.txt"),
    )
    .sort(
      (a, b) =>
        weight[zone(a.point)] - weight[zone(b.point)] ||
        Number(!!a.group) - Number(!!b.group) ||
        a.checked.localeCompare(b.checked),
    );
  return [...new Set([...indexes, ...pages.map(endpoint)])].slice(0, 60);
}
