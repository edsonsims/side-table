// @vitest-environment happy-dom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { MatchList, matchPricing } from "../montreal/MatchList";
import { centre } from "../src/montreal/centre";
import { empty, interpret, rank } from "../src/montreal/planner";
import { money } from "../src/montreal/catalog";
const table = interpret({ ...empty(), area: centre }, "Burgers for three under $60 total");
const results = rank(table);
const first = results.find((m) => m.venue.id === "burger-bar")!;
const second = results.find((m) => m.venue.id === "brasseurs")!;
it("shows both table subtotals before switching selections and names the price channel", () => {
  const noop = vi.fn();
  const html = renderToStaticMarkup(
    createElement(MatchList, {
      table,
      results,
      fr: false,
      chosen: first,
      speaker: 0,
      update: noop,
      preview: noop,
      open: noop,
      search: noop,
      review: noop,
    }),
  );
  expect(html).toContain("$18 each · Subtotal $54 for 3 · Restaurant menu");
  expect(html).toContain("$19.25 each · Subtotal $57.75 for 3 · Uber Eats");
  expect(html).toContain("Before tax, tip &amp; fees");
  expect(html.match(/class="match-price"/g)).toHaveLength(results.length);
  expect(noop).not.toHaveBeenCalled();
});
it("uses the actual order for mixed dishes, including the selected guest and French locale", () => {
  const dish = { ...first.dish, name: "Another burger", cents: 1900 };
  const mixed = { ...first, order: [first.dish, dish, first.dish], total: 5500 };
  expect(matchPricing(mixed, 1, false)).toMatchObject({ unit: "$19 item", subtotal: "$55 for 3" });
  expect(matchPricing(mixed, 0, true)).toEqual({
    unit: money(1800, true) + " le plat",
    subtotal: money(5500, true) + " pour 3",
    source: "Menu du restaurant",
  });
  expect(matchPricing({ ...first, order: [first.dish], total: 1800 }, 0, false)).toMatchObject({
    unit: "$18",
    subtotal: "",
  });
});
it("keeps missing item prices and partial group totals unconfirmed and honors a distinct price citation", () => {
  const unknown = { ...first.dish, cents: null };
  const partial = { ...first, order: [first.dish, unknown], total: null };
  expect(matchPricing(partial, 0, false).subtotal).toBe("");
  expect(matchPricing(partial, 1, false)).toEqual({
    unit: "",
    subtotal: "",
    source: "Price unconfirmed",
  });
  const delivery = {
    ...first.dish,
    collected: { ...first.dish.collected!, priceSource: second.venue.url },
  };
  expect(matchPricing({ ...first, order: [delivery] }, 0, false).source).toBe("Uber Eats");
});

it("distinguishes branches in the visible results and accessible menu buttons", () => {
  const table = interpret(empty(), "Burgers for three up to $60 total");
  const results = rank(table);
  const noop = vi.fn();
  const html = renderToStaticMarkup(
    createElement(MatchList, {
      table,
      results,
      fr: false,
      chosen: results[0],
      speaker: 0,
      update: noop,
      preview: noop,
      open: noop,
      search: noop,
      review: noop,
    }),
  );
  for (const area of ["Le Plateau", "Westmount"]) {
    expect(html).toContain("View menu at Aux Vivres · " + area);
    expect(html).toContain(">Aux Vivres · " + area + "<");
  }
});
