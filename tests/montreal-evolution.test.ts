import { expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Architecture } from "../src/montreal/architecture";
import { comparisons, topology, projectPath, svgFile, type Hop } from "../src/montreal/evolution";
import { EvolutionDiagram } from "../src/montreal/EvolutionDiagram";
import { original, originalSource } from "../src/montreal/original";
import { OriginalDiagram } from "../src/montreal/SystemDiagram";
import { current } from "../src/montreal/systems";

it("keeps the submitted directory independent of the Montréal runtime", () => {
  const { groups, systems, components, componentLinks, exchanges, owner } = original;
  expect(groups.flatMap((g) => g.members).sort()).toEqual(Object.keys(systems).sort());
  expect(
    Object.values(systems)
      .flatMap((s) => s.parts)
      .sort(),
  ).toEqual(Object.keys(components).sort());
  for (const { from, to, edge } of componentLinks) {
    if (edge) {
      expect(owner(from)).toBe(exchanges[edge].from);
      expect(owner(to)).toBe(exchanges[edge].to);
    } else expect(owner(from)).toBe(owner(to));
  }
  for (const [key, part] of Object.entries(components)) {
    expect(componentLinks.some((l) => l.from === key || l.to === key)).toBe(true);
    expect(part.file).not.toContain("montreal");
    expect(part.why).toBeTruthy();
    expect(part.limit).toBeTruthy();
  }
  expect(originalSource("ARCHITECTURE.md")).toMatch(
    /\/blob\/e808456[0-9a-f]{33}\/code_challenge_bounty_hunter\/ARCHITECTURE.md$/,
  );
  for (const detailed of [false, true]) {
    const svg = renderToStaticMarkup(createElement(OriginalDiagram, { detailed }));
    for (const node of Object.values(detailed ? components : systems))
      expect(svg).toContain(node.name);
    for (const id of Object.keys(exchanges)) expect(svg).toContain('data-edge="' + id + '"');
    expect(svg).not.toMatch(/LiveKit|Montréal|role="button"/);
  }
});

function checkPath<S extends string, C extends string>(model: Architecture<S, C>, path: Hop<C>[]) {
  for (const detailed of [true, false]) {
    const rows = projectPath(model, path, detailed);
    expect(rows.length).toBeGreaterThan(1);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].via).toBeTruthy();
      const from = detailed ? rows[i - 1].part : rows[i - 1].id;
      const to = detailed ? rows[i].part : rows[i].id;
      const links = detailed ? model.componentLinks : Object.values(model.exchanges);
      expect(
        links.some(
          (l) => (l.from === from && l.to === to) || (l.both && l.from === to && l.to === from),
        ),
        from + " → " + to,
      ).toBe(true);
    }
  }
}
it.each(comparisons)("uses connected, directed paths at both levels for $name", (comparison) => {
  checkPath(original, comparison.before);
  checkPath(current, comparison.after);
  for (const detailed of [false, true]) {
    const svg = renderToStaticMarkup(createElement(EvolutionDiagram, { comparison, detailed }));
    expect(svg).toContain('data-version="original"');
    expect(svg).toContain('data-version="current"');
    expect(svg).toContain("e808456");
    expect(svg).not.toMatch(/role="button"|tabindex|NaN|undefined/);
    expect(svgFile("compare", detailed, comparison)).toContain(comparison.id);
  }
});

it.each([true, false])(
  "pairs both full graphs with independent SVG markers (details %s)",
  (detailed) => {
    const svg = renderToStaticMarkup(
      createElement(EvolutionDiagram, { comparison: topology, detailed }),
    );
    expect(svg.match(/data-boundary=/g)).toHaveLength(
      original.groups.length + current.groups.length,
    );
    expect(svg.match(/data-system=/g)).toHaveLength(
      Object.keys(original.systems).length + Object.keys(current.systems).length,
    );
    expect(svg.match(/data-component=/g) ?? []).toHaveLength(
      detailed
        ? Object.keys(original.components).length + Object.keys(current.components).length
        : 0,
    );
    const ids = Array.from(svg.matchAll(/ id="([^"]+)"/g), (m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(ref);
    expect(svg).not.toMatch(/role="button"|tabindex|NaN|undefined/);
  },
);
