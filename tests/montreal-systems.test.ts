import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync } from "node:fs";
import { components } from "../src/montreal/diagram";
import { SystemDiagram } from "../src/montreal/SystemDiagram";
import {
  bindings,
  componentEndpoints,
  componentLinks,
  endpoints,
  exchanges,
  exchangeIds,
  groups,
  journeys,
  owner,
  systems,
  systemIds,
} from "../src/montreal/systems";

it("assigns each module to a single runtime, with UI and planner in one browser", () => {
  expect(groups.flatMap((g) => g.members).sort()).toEqual([...systemIds].sort());
  expect(groups.find((g) => g.id === "browser")?.members).toEqual(["app", "planner"]);
  expect(groups.find((g) => g.id === "cloud")?.members).toEqual(["inference", "room"]);
  expect(groups.find((g) => g.id === "worker")?.members).toEqual(["agent"]);
  expect(systemIds.flatMap((id) => systems[id].parts).sort()).toEqual(
    Object.keys(components).sort(),
  );
  for (const [id, c] of Object.entries(components)) {
    expect(componentLinks.some((e) => e.from === id || e.to === id)).toBe(true);
    for (const field of [c.contract, c.role, c.why, c.limit]) expect(field.trim()).not.toBe("");
    for (const path of c.file.split(" · ")) expect(existsSync(path), path).toBe(true);
  }
});

it("keeps component pairs aligned with their system arrows and trace directions", () => {
  for (const binding of Object.values(bindings)) {
    const edge = exchanges[binding.edge];
    expect(owner(binding.from)).toBe(edge.from);
    expect(owner(binding.to)).toBe(edge.to);
  }
  const steps = journeys.flatMap((j) => j.steps);
  expect(new Set(steps.map((s) => s.edge))).toEqual(new Set(exchangeIds));
  for (const step of steps) {
    if (step.reverse) expect(exchanges[step.edge].both).toBe(true);
    const { from, to } = componentEndpoints(step);
    expect(endpoints(step)).toEqual({ from: owner(from), to: owner(to) });
    const svg = renderToStaticMarkup(createElement(SystemDiagram, { detailed: true, step }));
    const active = Array.from(
      svg.matchAll(/data-component="([^"]+)" data-active="true"/g),
      (m) => m[1],
    );
    expect(active.sort()).toEqual([from, to].sort());
  }
  const voice = journeys.find((j) => j.name === "Voice")!.steps.map(componentEndpoints);
  expect(voice).toContainEqual({ from: "worker", to: "room" });
  expect(voice).toContainEqual({ from: "room", to: "mic" });
  expect(voice).not.toContainEqual({ from: "worker", to: "planner" });
  const edits = journeys.find((j) => j.name === "Shared state")!.steps.map(componentEndpoints);
  expect(edits).toContainEqual({ from: "ui", to: "sessions" });
  expect(edits.some((s) => s.from === "tokens" || s.to === "tokens")).toBe(false);
});

it.each([false, true])(
  "exports a grouped standalone SVG without controls (details %s)",
  (detailed) => {
    const svg = renderToStaticMarkup(createElement(SystemDiagram, { detailed }));
    expect(svg).toContain('role="img"');
    expect(svg).not.toContain('role="button"');
    expect(svg).not.toContain("animateMotion");
    for (const group of groups) expect(svg).toContain('data-boundary="' + group.id + '"');
    for (const entry of Object.values(detailed ? components : systems))
      expect(svg).toContain(entry.name.replaceAll("&", "&amp;"));
    for (const edge of exchangeIds) expect(svg).toContain('data-edge="' + edge + '"');
  },
);
