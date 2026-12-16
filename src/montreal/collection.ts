import { z } from "zod";
import initial from "./downtown.json";

// This schema is used by the publisher, Express and the browser. A bad batch
// must not replace any part of the last good catalog.
const web = z
  .string()
  .max(1024)
  .url()
  .refine((s) => {
    if (!URL.canParse(s)) return false;
    const u = new URL(s);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      /^[a-z0-9.-]+\.[a-z]{2,}$/.test(u.hostname) &&
      !/^(localhost|.*\.local)$/.test(u.hostname)
    );
  });
const label = z.string().trim().min(1).max(160);
const date = z.iso.date();
const photo = z.strictObject({
  url: web,
  source: web,
  credit: label,
  caption: label,
  checked: date.optional(),
});
const course = z
  .strictObject({
    priceSource: web.optional(),
    priceChecked: date.optional(),
    priceMethod: z.enum(["jsonld", "html"]).optional(),
    name: label.max(80),
    cents: z.number().int().positive().max(99999).nullable(),
    copy: z.tuple([label, label]),
    diet: z.enum(["vegetarian", "vegan"]).optional(),
    locator: label.optional(),
    page: z.number().int().min(1).max(500).optional(),
    photo: photo.optional(),
    source: web.optional(),
    flag: z.literal("broth").optional(),
    checked: date.optional(),
    method: z.enum(["html", "jsonld", "caption", "reviewed"]).optional(),
  })
  .refine((d) => !d.flag || !d.diet, "Conflicting evidence cannot have a dietary label");
export const listing = z
  .strictObject({
    id: z.string().regex(/^[a-z][a-z0-9-]{1,29}$/),
    name: label,
    address: label,
    cuisine: label,
    group: label.optional(),
    geoLabel: label.optional(),
    geoChecked: date.optional(),
    position: z.enum(["building", "approximate", "restaurant"]),
    point: z.tuple([z.number().min(-73.595).max(-73.545), z.number().min(45.48).max(45.525)]),
    geoSource: web,
    locationUrl: web,
    menuUrl: web,
    channel: z.enum(["delivery", "market", "restaurant"]),
    checked: date,
    method: z.enum(["reviewed", "crawler"]),
    logo: web.optional(),
    gallery: photo.optional(),
    menu: z.array(course).min(1).max(160),
  })
  .refine(
    (v) => new Set(v.menu.map((d) => d.name.toLowerCase())).size === v.menu.length,
    "Duplicate dish",
  );
export type Listing = z.infer<typeof listing>;
export const batch = z
  .array(listing)
  .max(750)
  .refine((v) => new Set(v.map((b) => b.id)).size === v.length, "Duplicate branch");
export const reviewed = batch.parse(initial);
export const updateSchema = z.strictObject({
  version: z.literal(1),
  publishedAt: z.iso.datetime(),
  revision: z.string().regex(/^[a-f0-9]{16}$/),
  listings: batch,
});
export type Update = z.infer<typeof updateSchema>;
