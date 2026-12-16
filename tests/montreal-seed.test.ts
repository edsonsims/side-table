import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { reviewed, updateSchema } from "../src/montreal/collection";
import { knowledge } from "../src/montreal/knowledge";
import report from "../seed/montreal-collection.json";
import snapshot from "../seed/montreal-updates.json";

it("reconstructs the published catalog from the bundled seed without a crawl", () => {
  const update = updateSchema.parse(snapshot);
  expect(update.publishedAt).toBe(report.publishedAt);
  expect(update.listings).toEqual(reviewed);
  expect(
    createHash("sha256").update(JSON.stringify(snapshot.listings)).digest("hex").slice(0, 16),
  ).toBe(update.revision);
  const { places, records, sources, coverage } = knowledge();
  expect(coverage).toEqual(report.coverage);
  expect(places).toHaveLength(80);
  expect(records).toHaveLength(469);
  expect(sources).toHaveLength(182);
  const dishes = places.flatMap((place) => place.menu.map((item) => item.id));
  expect(dishes.sort()).toEqual(records.map((item) => item.id).sort());
});
