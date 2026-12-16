import type { facts, provenance } from "./knowledge";

export type Entry = ReturnType<typeof provenance>;
export type Evidence = {
  key:
    | "menu"
    | "price"
    | "description"
    | "classification"
    | "photo"
    | "visual"
    | "location"
    | "hours"
    | "coordinates"
    | "instagram"
    | "brand"
    | "feedback"
    | "metro"
    | "profile";
  source: string;
  checked: string;
  method:
    | "menu"
    | "delivery"
    | "catalogue"
    | "nearby"
    | "productPrice"
    | "pdf"
    | "normalized"
    | "unknown"
    | "editorial"
    | "curated"
    | "product"
    | "gallery"
    | "caption"
    | "linked"
    | "visual"
    | "official"
    | "schedule"
    | "osm"
    | "post"
    | "brand"
    | "lettering"
    | "feedback"
    | "metro"
    | "profile";
  locator: string;
  fields: string[];
  derivedFrom?: Evidence["key"];
  edited?: string;
};

// The trace describes the evidence we have. A catalog date is not a
// network request timestamp. Keep unknown fields and historical URLs explicit.
type Base = ReturnType<typeof facts>;
export function traceOf(r: Base): Evidence[] {
  const { dish, price, venue, photo, profile, instagram, editorial } = r;
  const item = { source: dish.source, checked: dish.checked, locator: dish.locator };
  const branch = { source: venue.source, checked: venue.checked, locator: venue.address };
  const delivery = r.collection?.channel === "delivery";
  const events: Evidence[] = [
    {
      ...item,
      key: "menu",
      method: delivery
        ? "delivery"
        : r.collection && dish.locator.startsWith("Gallery")
          ? "catalogue"
          : dish.source.endsWith(".pdf")
            ? "pdf"
            : "menu",
      fields: [
        "dish.name",
        "dish.menuPage",
        "dish.review",
        ...(r.collection
          ? ["collection.method", "collection.channel", "collection.menuUrl", "collection.flag"]
          : []),
      ],
    },
    {
      ...item,
      key: "price",
      source: price.source,
      checked: price.checked,
      locator: price.method === "reviewed" ? dish.locator : price.method + " · " + dish.name,
      method: price.cents === null ? "unknown" : delivery ? "productPrice" : "normalized",
      fields: ["price.cents", "price.currency", "price.status", "price.method"],
      derivedFrom: "menu",
    },
    {
      ...item,
      key: "description",
      method: "editorial",
      fields: ["editorial.copy"],
      derivedFrom: "menu",
      edited: editorial.edited,
    },
    {
      ...item,
      key: "classification",
      method: "curated",
      fields: ["dish.tags", "dish.diet", "dish.labels", "venue.cuisine"],
      derivedFrom: "menu",
    },
  ];
  if (photo) {
    const asset = {
      source: photo.source,
      checked: photo.checked,
      locator:
        photo.caption ?? photo.listing ?? (photo.scope === "gallery" ? venue.name : dish.name),
    };
    events.push({
      ...asset,
      key: "photo",
      method:
        photo.scope === "gallery"
          ? "gallery"
          : photo.listing
            ? "product"
            : photo.caption
              ? "caption"
              : "linked",
      fields: [
        "photo.url",
        "photo.scope",
        "photo.credit",
        "photo.picturedAt",
        "photo.branchMatch",
        "photo.listing",
        "photo.caption",
        "photo.published",
        "photo.servingVariant",
      ],
    });
    if (photo.description || photo.visualTags.length)
      events.push({
        ...asset,
        key: "visual",
        method: "visual",
        fields: ["photo.description", "photo.visualTags"],
        derivedFrom: "photo",
      });
  }
  events.push({
    ...branch,
    key: "location",
    method: delivery ? "delivery" : "official",
    fields: ["venue.name", "venue.address", "venue.neighbourhood", "maps"],
  });
  events.push({
    key: "brand",
    method: venue.brand.asset ? "brand" : "lettering",
    ...(!venue.brand.asset && { derivedFrom: "location" as const }),
    source: venue.brand.site,
    checked: venue.brand.checked,
    locator: venue.name,
    fields: ["venue.brand.asset", "venue.brand.site", "venue.brand.text"],
  });
  if (venue.hours)
    events.push({
      key: "hours",
      method: "schedule",
      source: venue.hours.source,
      checked: venue.hours.checked,
      locator: venue.address,
      fields: ["venue.hours.weekly", "venue.hours.timeZone"],
    });
  if (venue.coordinates)
    events.push({
      key: "coordinates",
      method:
        venue.pointQuality === "approximate" || venue.pointQuality === "building"
          ? "nearby"
          : "osm",
      source: venue.coordinates.source,
      checked: venue.coordinates.checked,
      locator:
        r.collection?.locationHint ??
        "OSM " + venue.coordinates.source.split("/").slice(-2).join(" "),
      fields: [
        "venue.zone",
        "venue.point",
        "venue.pointQuality",
        "venue.coordinates.credit",
        "venue.coordinates.license",
      ],
    });
  if (venue.metro)
    events.push({
      key: "metro",
      method: "metro",
      source: venue.metro.source,
      checked: "2026-12-14",
      locator: venue.metro.name,
      fields: ["venue.metro"],
      derivedFrom: "coordinates",
    });
  if (r.feedback)
    events.push({
      key: "feedback",
      method: "feedback",
      source: r.feedback.source,
      checked: r.feedback.checked,
      locator: r.feedback.subject + " · " + venue.address,
      fields: ["feedback.copy", "feedback.scope", "feedback.subject"],
    });
  if (profile)
    events.push({
      key: "profile",
      method: "profile",
      source: profile,
      locator: "@" + profile.split("/")[3],
      checked: venue.checked,
      fields: ["profile"],
    });
  if (instagram)
    events.push({
      key: "instagram",
      method: "post",
      source: instagram.source,
      checked: instagram.checked,
      locator: "@" + instagram.author + " · " + instagram.path,
      fields: [
        "instagram.author",
        "instagram.path",
        "instagram.published",
        "instagram.subject",
        "instagram.scope",
      ],
    });
  return events;
}

export function sourceIndex(records: Entry[]) {
  const index = new Map<
    string,
    { url: string; domain: string; records: string[]; fields: Evidence["key"][]; dates: string[] }
  >();
  for (const r of records)
    for (const e of r.trace) {
      const source = index.get(e.source) ?? {
        url: e.source,
        domain: new URL(e.source).hostname.replace(/^www\./, ""),
        records: [],
        fields: [],
        dates: [],
      };
      if (!source.records.includes(r.id)) source.records.push(r.id);
      if (!source.fields.includes(e.key)) source.fields.push(e.key);
      if (!source.dates.includes(e.checked)) source.dates.push(e.checked);
      index.set(e.source, source);
    }
  return [...index.values()].sort(
    (a, b) => a.domain.localeCompare(b.domain) || a.url.localeCompare(b.url),
  );
}
