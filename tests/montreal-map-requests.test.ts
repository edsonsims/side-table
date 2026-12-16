import { describe, expect, it } from "vitest";
import {
  areaMatch,
  centre,
  metres,
  metroFilter,
  nearbyMetro,
  stations,
} from "../src/montreal/centre";
import { metroRequest, unsupportedStop } from "../src/montreal/mapRequests";
import { empty, fold, guest, interpret, rank } from "../src/montreal/planner";
import { spokenMap } from "../src/montreal/spokenMap";
import { applyDinerAction, voiceChange } from "../src/montreal/session";
import { plannerAction } from "../src/montreal/realtime";
import { plateOrder, plateSequence } from "../montreal/MapShowcase";
const core = { ...empty(), area: centre };
describe("Map directions from the concierge", () => {
  it("keeps the meal constraints while moving the search from the core to station catchments", () => {
    const first = interpret(core, "show me places with veggie options under $25");
    const second = interpret(first, "Just the restaurants near a métro station");
    expect(second).toMatchObject({ q: "", area: "Métro", budget: 2500 });
    const hits = rank(second);
    expect(hits.length).toBeGreaterThan(1);
    for (const m of hits) {
      expect(m.dish.diet).not.toBe("any");
      expect(m.venue.collected?.position).not.toBe("approximate");
      expect(m.dish.cents).not.toBeNull();
      expect(m.dish.cents!).toBeLessThanOrEqual(2500);
      const stop = nearbyMetro(m.venue, metroFilter(second.area))!;
      const nearest = Math.min(...stations.map((s) => metres(s.point, m.venue.point)));
      expect(nearest).toBeLessThanOrEqual(400);
      expect(stop.metres).toBe(Math.round(nearest));
    }
    const smaller = interpret(second, "under 200 meters");
    expect(smaller).toMatchObject({ area: "Métro · 200 m", budget: 2500 });
    expect(rank(smaller).length).toBeLessThan(hits.length);
    const wider = spokenMap("400 meters", { screen: "map", table: smaller })!;
    expect(applyDinerAction(smaller, wider)?.area).toBe("Métro");
    const peel = interpret(smaller, "Peel");
    expect(peel.area).toBe("Peel · 200 m");
    expect(peel.people[0].origin).toBe("");
    expect(interpret(peel, "all stations").area).toBe(smaller.area);
    expect(interpret(peel, "clear metro filter").area).toBe(centre);
  });
  it("distinguishes travel, an unsupported station and the named branch, including in French", () => {
    expect(interpret(core, "from McGill by metro").people[0].origin).toBe("McGill");
    expect(interpret(core, "from McGill by metro").area).toBe(centre);
    expect(interpret(core, "near a metro stop").area).toBe("Métro");
    expect(interpret(core, "près du métro").area).toBe("Métro");
    expect(interpret(core, "près de la station Place-des-Arts").area).toBe("Place-des-Arts");
    expect(interpret(core, "montre-moi les plats végétariens près du métro Peel").area).toBe(
      "Peel",
    );
    for (const query of ["near Berri-UQAM metro", "near métro Berri-UQAM"]) {
      expect(metroRequest(fold(query))).toBe(unsupportedStop);
      expect(rank(interpret(core, query))).toEqual([]);
    }
    const peel = interpret(core, "pizza within 375 m of Peel station");
    expect(peel.area).toBe("Peel · 375 m");
    expect(peel.q).toBe("pizza");
    for (const m of rank(peel)) expect(areaMatch(peel.area, m.venue)).toBe(true);
  });
  it("supports current voice tools and keeps a station request out of food terms", () => {
    const first = voiceChange(core, { q: "veggie pizza" });
    const next = voiceChange(first, { q: "places near a metro station" });
    expect(next.q).toBe("pizza");
    expect(next.area).toBe("Métro");
    expect(voiceChange(next, { area: "McGill · 300 m" }).area).toBe("McGill · 300 m");
    expect(next.people[0].diet).toBe("vegetarian");
    expect(plannerAction("updateTable", '{"presentation":"tasting"}')).toMatchObject({
      presentation: "tasting",
    });
    expect(plannerAction("updateTable", '{"presentation":"order"}')).toBeNull();
  });
  it("resolves only clear map requests without touching a menu, locked table or dietary warning", () => {
    const screen = { screen: "map" as const, table: core };
    const action = spokenMap("Show me vegetarian pizza downtown under $25.", screen)!;
    expect(action).toMatchObject({ change: { q: "pizza", budget: 2500 } });
    const first = applyDinerAction(core, action)!;
    expect(first.people[0].diet).toBe("vegetarian");
    const metro = spokenMap("Can you find something close to the métro?", {
      ...screen,
      table: first,
    });
    expect(metro?.change?.area).toBe("Métro");
    expect(spokenMap("Zoom in on that restaurant in 3D!", screen)).toEqual({ view: "block" });
    expect(spokenMap("show me pizza", { ...screen, locked: true })).toBeUndefined();
    expect(spokenMap("show me pizza", { ...screen, screen: "menu" })).toBeUndefined();
    expect(
      spokenMap("show me pizza", { ...screen, table: { ...core, warning: "allergy" } }),
    ).toBeUndefined();
    expect(spokenMap("do not show me pizza", screen)).toBeUndefined();
    expect(spokenMap("I am coming from McGill", screen)).toBeUndefined();
    expect(
      spokenMap("show me the one on the right", {
        ...screen,
        map: { plates: [{ position: "right", id: "il" }] },
      }),
    ).toEqual({ screen: "menu", focus: "il" });
  });
  it("combines natural requests without treating a second guest's meal as a shared filter", () => {
    const first = { ...core, people: [guest(0), guest(1)] };
    const screen = { table: first, speaker: 1, screen: "map" as const };
    for (const words of [
      "Can I see some vegetarian options please?",
      "Vegetarian options.",
      "Montre-moi les options végétariennes.",
      "Where can I get vegetarian food?",
    ]) {
      const action = spokenMap(words, screen)!;
      expect(action.diner).toMatchObject({ index: 1, diet: "vegetarian" });
      const vegetarian = applyDinerAction(first, action)!;
      for (const phrase of [
        "I want hamburguer",
        "Show me hamburgers.",
        "Un hamburger s’il vous plaît.",
        "I want a hamburger. Show me on the map.",
      ]) {
        const burger = spokenMap(phrase, { ...screen, table: vegetarian })!;
        const narrowed = applyDinerAction(vegetarian, burger)!;
        expect(narrowed.people[0]).toEqual(first.people[0]);
        expect(narrowed.people[1]).toMatchObject({ diet: "vegetarian", wish: "burger" });
        const list = rank(narrowed);
        expect(list.length).toBeGreaterThan(0);
        expect(
          list.every((m) => m.order[1].diet !== "any" && /burger/i.test(m.order[1].name)),
        ).toBe(true);
      }
    }
    expect(spokenMap("My wife wants a burger", screen)).toBeUndefined();
    expect(spokenMap("Don't show me vegetarian options.", screen)).toBeUndefined();
    expect(spokenMap("How much is a burger?", screen)).toBeUndefined();
  });
  it("adjusts a single criterion at a time and never drops a stricter diet", () => {
    const table = {
      ...core,
      people: [{ ...guest(0), diet: "vegan" as const }],
      q: "burger",
      budget: 2200,
    };
    const step = (s: string) => spokenMap(s, { screen: "map", table });
    expect(step("Remove the vegetarian filter")).toBeUndefined();
    expect(applyDinerAction(table, step("Only under $15")!)).toMatchObject({
      ...table,
      budget: 1500,
    });
    expect(applyDinerAction(table, step("remove the burger filter")!)).toMatchObject({
      ...table,
      q: "",
    });
    expect(applyDinerAction(table, step("Take off the vegan filter")!)?.people[0].diet).toBe("any");
    expect(applyDinerAction(table, step("Pizza instead please")!)).toMatchObject({
      ...table,
      q: "pizza",
    });
  });
  it("retains individual diets and budgets, without letting a venue name supply the dish", () => {
    const t = {
      ...core,
      people: [
        { ...guest(0), diet: "vegan" as const },
        { ...guest(1), wish: "ramen" },
      ],
      budget: 2500,
    };
    const request = spokenMap("Show me places with veggie options near a metro station", {
      table: t,
      screen: "map",
    })!;
    expect(applyDinerAction(t, request)).toMatchObject({
      people: t.people,
      budget: 2500,
      area: "Métro",
    });
    expect(
      rank(interpret(core, "show me tacos")).every((m) => /taco/i.test(m.dish.name + m.dish.tags)),
    ).toBe(true);
    expect(
      rank(interpret(core, "show me sushi")).every((m) => m.dish.name !== "Salmon bento"),
    ).toBe(true);
    const list = rank(interpret(core, "show me pizza"));
    const order = plateOrder(list, 0);
    expect(order[0]).toBe(list[0]);
    expect(new Set(order)).toEqual(new Set(list));
    expect(
      plateSequence(order, list[0])
        .map((m) => m.dish.photo)
        .filter(Boolean),
    ).toHaveLength(3);
  });
});

it("updates the spoken boundary even when the dollar amount stays the same", () => {
  const table = interpret(empty(), "Burgers under $20");
  const inclusive = spokenMap("up to $20", { screen: "map", table })!;
  expect(inclusive.change).toMatchObject({ budget: 2000, budgetExclusive: false });
  const next = applyDinerAction(table, inclusive)!;
  expect(next.budgetExclusive).toBeFalsy();
  expect(spokenMap("under $20", { screen: "map", table: next })?.change).toMatchObject({
    budget: 2000,
    budgetExclusive: true,
  });
});

it("opens a spoken branch or result in display order without turning names into dish filters", () => {
  const table = interpret(core, "under 30");
  const results = rank(table).reverse();
  const screen = { screen: "map" as const, table, map: { results, selected: results[2].venue.id } };
  for (const [text, id] of [
    ["the first one", results[0].venue.id],
    ["the second place", results[1].venue.id],
    ["Option number two", results[1].venue.id],
    ["Open #3", results[2].venue.id],
    ["Le deuxième, s’il vous plaît.", results[1].venue.id],
    ["The menu", results[2].venue.id],
    ["This one", results[2].venue.id],
    ["Show me the menu at Tsukuyomi", "bishop"],
    ["Tsuku Yomi, please", "bishop"],
    ["I'd like to see Il Focolaio", "il"],
  ])
    expect(spokenMap(text, screen), text).toEqual({ screen: "menu", focus: id });
  expect(spokenMap("Copper Branch", screen)).toBeUndefined();
  expect(spokenMap("Don't open Tsukuyomi", screen)).toBeUndefined();
  expect(spokenMap("option 999", screen)).toBeUndefined();
  expect(spokenMap("I want pizza", screen)?.change?.q).toBe("pizza");
  const side = {
    ...screen,
    map: {
      ...screen.map,
      plates: [
        { position: "center", id: "il" },
        { position: "right", id: "bishop" },
      ],
    },
  };
  expect(spokenMap("the one on the left", side)).toEqual({ screen: "menu", focus: "il" });
  expect(spokenMap("open the right one", side)).toEqual({ screen: "menu", focus: "bishop" });
  expect(spokenMap("next", side)).toEqual({ screen: "map", focus: "bishop" });
});

it("uses the street or neighbourhood to distinguish duplicate listings in a citywide search", () => {
  const table = interpret(empty(), "Under 30");
  const results = rank(table);
  const screen = { screen: "map" as const, table, map: { results } };
  expect(spokenMap("Tsukuyomi", screen)).toBeUndefined();
  for (const text of [
    "Show me Tsukuyomi on Bishop",
    "Tsukuyomi downtown",
    "Open Tsukuyomi Centre-Ville",
    "Tsukuyomi 1242 rue Bishop",
  ])
    expect(spokenMap(text, screen), text).toEqual({ screen: "menu", focus: "bishop" });
  expect(spokenMap("Tsukuyomi in Mile End", screen)).toEqual({ screen: "menu", focus: "tsuku" });
  expect(spokenMap("numéro deux", screen)).toEqual({ screen: "menu", focus: results[1].venue.id });
});
