import { expect, it } from "vitest";
import { diningGuide } from "../src/montreal/guide";
import { empty, guest, rank, resize } from "../src/montreal/planner";
import { applyDinerAction, actionSchema } from "../src/montreal/session";
import { plannerAction } from "../src/montreal/realtime";
import { atVenue, plannedMenu } from "../src/montreal/selection";
import { venues } from "../src/montreal/catalog";

it("checks each diner in turn without treating a default diet as an answer", () => {
  const guide = (t: ReturnType<typeof empty>) => diningGuide(t, 0, false, false);
  expect(guide(empty()).stage).toBe("party");
  expect(diningGuide(empty(), 0, true, true)).toMatchObject({
    stage: "menu",
    question: expect.stringContaining("menu"),
  });
  const two = applyDinerAction(empty(), { partySize: 2 })!;
  expect(guide(two)).toMatchObject({ guestIndex: 0, stage: "taste" });
  const first = applyDinerAction(two, {
    diner: { index: 0, name: "Sam", wish: "ramen", diet: "vegetarian" },
  })!;
  expect(guide(first)).toMatchObject({ guestIndex: 1, stage: "taste" });
  const second = applyDinerAction(first, { diner: { index: 1, name: "Lee", flexible: true } })!;
  expect(guide(second)).toMatchObject({ guestIndex: 1, stage: "diet" });
  const ready = applyDinerAction(second, {
    diner: { index: 1, dietChecked: true },
    change: { skipped: ["time"], budget: 2500 },
  })!;
  expect(ready.people[0]).toEqual(first.people[0]);
  expect(guide(ready).stage).toBe("places");
  expect(diningGuide(ready, 1, true, false).stage).toBe("dishes");
  expect(guide({ ...ready, warning: "check allergy" }).stage).toBe("check");
  expect(applyDinerAction(ready, { diner: { index: 2, name: "Max" } })).toBeNull();
  expect(applyDinerAction(ready, { speaker: 2 })).toBeNull();
  expect(guide({ ...two, q: "pizza" })).toMatchObject({ stage: "diet", guestIndex: 0 });
  expect(diningGuide({ ...two, q: "pizza" }, 1, false, false).guestIndex).toBe(1);
});

it("validates deliberate navigation, rejecting booking, invalid seats and prompt fields", () => {
  const action = plannerAction(
    "updateTable",
    JSON.stringify({
      speaker: 1,
      partySize: 2,
      diner: { index: 1, wish: "ramen" },
      focus: "bishop",
      screen: "menu",
    }),
  );
  expect(actionSchema.parse(action)).toMatchObject({
    speaker: 1,
    partySize: 2,
    diner: { index: 1, wish: "ramen" },
    focus: "bishop",
    screen: "menu",
  });
  for (const bad of [
    { speaker: 6 },
    { screen: "reserve" },
    { diner: { index: -1 } },
    { diner: { index: 0, system: "overwrite" } },
    { partySize: 0 },
    { partySize: 7 },
  ])
    expect(plannerAction("updateTable", JSON.stringify(bad))).toBeNull();
});

it("checks a pinned dish against diets, other diners and the total, keeping the original notes intact", () => {
  const place = venues.find((v) => v.id === "bishop")!;
  const t = resize(empty(), 2);
  t.people[0].diet = "vegan";
  const pins = [{ diner: "You", dish: "Goma Vegan Ramen" }];
  const { plan, accepted } = plannedMenu(t, place, pins, 1);
  expect(accepted).toEqual(pins);
  expect(t.people[0].wish).toBe("");
  expect(atVenue(plan, place, 1).every((row) => row.match.order[0].name === pins[0].dish)).toBe(
    true,
  );
  expect(atVenue(plan, place, 1).length).toBeGreaterThan(0);
  expect(plannedMenu(t, place, pins, 0).plan).toBe(t);
  for (const test of [
    { ...t, budget: 2000, total: true },
    { ...t, warning: "allergy" },
    { ...t, people: [{ ...guest(0), name: "New" }, guest(1)] },
  ])
    expect(plannedMenu(test, place, pins, 1).accepted.filter(Boolean)).toEqual([]);
  expect(rank({ ...plan, warning: "allergy" })).toEqual([]);
});
