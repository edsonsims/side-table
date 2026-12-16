// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";

it("carries an opt-in, microphone-free conversation from the map to the actual guest menu and back", async () => {
  const config = {
    connected: true,
    voiceState: "local",
    voiceModel: "test",
    realtimeTest: true,
    voice: true,
    conciergeProtocol: 3,
    places: [],
    posts: {},
    routes: false,
    map: "",
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (resource: string) => ({
      ok: resource.endsWith("config"),
      json: async () => config,
    })),
  );
  const getUserMedia = vi.fn();
  vi.stubGlobal("navigator", { userAgent: "happy-dom", mediaDevices: { getUserMedia } });
  const gain = { value: 1 };
  vi.stubGlobal(
    "AudioContext",
    class {
      resume = vi.fn();
      close = vi.fn();
      audioWorklet = { addModule: vi.fn() };
      createGain = () => ({ gain, connect: vi.fn() });
    },
  );
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      connect = vi.fn();
      disconnect = vi.fn();
      port = { close: vi.fn() };
    },
  );
  const send = vi.fn(),
    close = vi.fn();
  let socket: { onmessage: (event: { data: string }) => void };
  vi.stubGlobal(
    "WebSocket",
    class {
      readyState = 1;
      static OPEN = 1;
      send = send;
      close = close;
      onmessage!: (event: { data: string }) => void;
      constructor() {
        socket = this;
      }
    },
  );
  const emit = (event: object) => socket.onmessage({ data: JSON.stringify(event) });
  const tool = (action: object) => {
    emit({ type: "tool", action, id: "test" });
    return JSON.parse(send.mock.calls.at(-1)![0]).value;
  };
  const el = (q: string) => document.querySelector<HTMLElement>(q);
  const click = async (q: string) => {
    await vi.waitFor(() => expect(el(q)).toBeTruthy());
    el(q)!.click();
    await new Promise((resolve) => setTimeout(resolve, 15));
  };
  let unmount: (() => void) | undefined;
  try {
    history.replaceState(null, "", "/montreal?area=centre&voice=tour");
    document.body.innerHTML = '<div id="root"></div>';
    const { root } = await import("../montreal/main");
    unmount = () => root.unmount();
    await click(".voice-check button");
    await vi.waitFor(() => expect(socket?.onmessage).toBeDefined());
    emit({ type: "ready", direct: true, model: "test" });
    expect(gain.value).toBe(0);
    expect(tool({}).guide.stage).toBe("party");
    emit({ type: "caption", text: "Welcome to Side Table" });
    expect(el(".voice-line")).toBeNull();
    await click(".bar-toggle");
    expect(el(".voice-line")?.textContent).toContain("Welcome");
    await click(".bar-toggle");
    await click(".seat-count button:nth-child(2)");
    expect(tool({}).table.people).toHaveLength(2);
    // A budget is enough to browse. Numbering follows the rendered shortlist,
    // even when the chosen restaurant was outside the model's first four results.
    emit({ type: "speech" });
    emit({ type: "heard", turn: 10, text: "Under thirty." });
    const budget = tool({});
    expect(budget.table).toMatchObject({ budget: 3000, budgetExclusive: true, total: false });
    const rows = [...document.querySelectorAll(".match-entry .match-copy > span")];
    expect(rows.length).toBeGreaterThan(6);
    const name = rows[5].textContent!.split(" · ")[0];
    emit({ type: "done" });
    for (const words of ["Let's go with the sixth one.", name + ", please."]) {
      emit({ type: "speech" });
      emit({ type: "heard", turn: 11, text: words });
      expect(el("dialog[open]")?.getAttribute("aria-label")).toBe(name);
      expect(el("dialog[open] .gallery-dish")).toBeTruthy();
      const menu = tool({});
      expect(menu.screen).toBe("menu");
      expect(menu.restaurant).toBe(name);
      expect(menu.table).toEqual(budget.table);
      expect(
        menu.eligibleMenu.every(
          (dish: { cents: number }) => dish.cents != null && dish.cents < 3000,
        ),
      ).toBe(true);
      // A second model action for this turn must not undo the spoken pick.
      expect(tool({ screen: "map", focus: budget.matches[0].id }).restaurant).toBe(name);
      emit({ type: "done" });
      await click(".to-map");
      expect(el("dialog[open]")).toBeNull();
    }
    tool({ change: { budget: null } });
    // Even an early, incomplete model edit must not suppress a clear visual request.
    emit({ type: "speech" });
    tool({ screen: "map" });
    emit({ type: "heard", turn: 1, text: "I'd like to see vegetarian options." });
    expect(JSON.parse(send.mock.calls.at(-1)![0])).toEqual({
      type: "planned",
      turn: 1,
      outcome: "applied",
    });
    expect(el('.world[data-scene="garden"]')).toBeTruthy();
    expect(el(".match-list")?.textContent).toContain("Vegetarian");
    const veggie = tool({});
    expect(veggie.table.people[1].diet).toBe("any");
    expect(veggie.table.people[0].diet).toBe("vegetarian");
    expect(document.querySelectorAll(".match-entry").length).toBe(veggie.map.count);
    expect(
      veggie.matches.every((r: { dishes: { diet: string }[] }) => r.dishes[0].diet !== "any"),
    ).toBe(true);
    emit({ type: "done" });
    emit({ type: "speech" });
    emit({ type: "heard", turn: 2, text: "I want hamburgers." });
    expect(el('.world[data-scene="tasting"]')).toBeTruthy();
    expect(el(".principal")?.textContent).toMatch(/burger/i);
    expect(document.querySelectorAll(".match-entry").length).toBe(2);
    expect(document.querySelectorAll(".match-entry .photo img").length).toBe(2);
    const constrained = tool({ diner: { index: 0, wish: "hamburgers", diet: "any" } });
    expect(constrained.table.people[0].wish).toBe("burger");
    expect(constrained.table.people[0].diet).toBe("vegetarian");
    expect(constrained.map.plates.every((p: { dish: string }) => /burger/i.test(p.dish))).toBe(
      true,
    );
    emit({ type: "done" });
    await click(".match-entry:last-child .match-glance");
    expect(el(".match-entry:last-child")?.hasAttribute("data-current")).toBe(true);
    emit({ type: "speech" });
    emit({ type: "heard", turn: 3, text: "Only under $5" });
    expect(JSON.parse(send.mock.calls.at(-1)![0])).toMatchObject({ turn: 3, outcome: "empty" });
    expect(el(".match-empty")).toBeTruthy();
    expect(el(".match-entry")).toBeNull();
    expect(el(".principal")).toBeNull();
    emit({ type: "done" });
    await click('.match-filter[aria-label="Remove < $5 each"]');
    expect(el(".match-empty")).toBeNull();
    expect(el(".match-entry")).toBeTruthy();
    await click('.match-filter[aria-label="Remove burger"]');
    expect(el(".plate-showcase")).toBeNull();
    expect(el(".match-list")?.textContent).toContain("Vegetarian");
    expect(document.querySelectorAll(".match-entry").length).toBe(veggie.map.count);
    emit({ type: "speech" });
    emit({ type: "done" });
    send.mockClear();
    expect(
      tool({ diner: { index: 0, name: "Mai", diet: "vegan", wish: "ramen" } }).guide.guestIndex,
    ).toBe(1);
    await vi.waitFor(() => expect(el(".live-seats")?.textContent).toContain("Mai"));
    const next = tool({
      diner: { index: 1, name: "Jo", dietChecked: true, wish: "ramen" },
      change: { budget: 2300, time: "19:30" },
    });
    expect(next.guide.stage).toBe("places");
    expect(next.advice).toBeUndefined();
    expect(next.guide.question).toBeUndefined();
    await vi.waitFor(() => expect(el(".live-seats")?.textContent).toContain("Jo"));
    const menu = tool({ focus: "bishop", screen: "menu", speaker: 1, menuOrder: "price" });
    expect(menu.restaurant).toBe("Tsukuyomi");
    expect(menu.speaker).toBe(1);
    await vi.waitFor(() => expect(el("dialog[open] .course-kicker")?.textContent).toContain("Jo"));
    expect(tool({}).menuOrder).toBe("price");
    expect(el("dialog .voice-line")).toBeNull();
    await click('.course-guests button[aria-label="Browse for Mai"]');
    expect(tool({}).eligibleMenu.every((d: { diet: string }) => d.diet === "vegan")).toBe(true);
    const edits = () =>
      send.mock.calls.map(([data]) => JSON.parse(data)).filter((m) => m.type === "navigate");
    expect(edits()).toEqual([]);
    emit({ type: "speech" });
    expect(edits()).toEqual([{ type: "navigate", reason: "guest", quiet: true }]);
    emit({ type: "done" });
    emit({ type: "speech" });
    expect(edits()).toHaveLength(1);
    expect(tool({ dish: "Goma Vegan Ramen" }).highlighted).toBe("Goma Vegan Ramen");
    await vi.waitFor(() => expect(el("dialog h3")?.textContent).toBe("Goma Vegan Ramen"));
    await click(".pin-course");
    expect(tool({}).speaker).toBe(1);
    expect(tool({}).picked[0].dish).toBe("Goma Vegan Ramen");
    expect(tool({ screen: "map" }).screen).toBe("map");
    await vi.waitFor(() => expect(el("dialog[open]")).toBeNull());
    // A guest's final transcript can move the map before the model reads it.
    // A caption from the assistant must never do so.
    emit({ type: "speech" });
    emit({ type: "caption", text: "Show me places by Peel" });
    expect(tool({}).table.area).not.toBe("Peel");
    emit({ type: "heard", text: "Show me places near a métro station." });
    await vi.waitFor(() => expect(el(".station-bar")).toBeTruthy());
    const transit = tool({});
    expect(transit.map.scene).toBe("metro");
    expect(transit.map.straightLineRadiusMetres).toBe(400);
    expect(document.querySelectorAll(".metro-rays line").length).toBe(transit.map.count);
    expect(transit.table.people[0].diet).toBe("vegan");
    expect(transit.table.budget).toBe(2300);
    emit({ type: "done" });
    const browse = tool({ presentation: "tasting" });
    expect(browse.map.plates[0].dish).toBe(browse.highlighted);
    await vi.waitFor(() => expect(el(".principal")?.textContent).toContain(browse.highlighted));
    expect(tool({}).map.scene).toBe("tasting");
    tool({ view: "block" });
    await vi.waitFor(() => expect(el(".plate-showcase")).toBeNull());
    await click(".conversation .voice-orb");
    expect(close).toHaveBeenCalledOnce();
    expect(getUserMedia).not.toHaveBeenCalled();
  } finally {
    window.dispatchEvent(new Event("pagehide"));
    unmount?.();
    vi.unstubAllGlobals();
  }
}, 20000);
