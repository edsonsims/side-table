// @vitest-environment happy-dom
import { expect, it, vi, afterAll, beforeAll, beforeEach } from "vitest";
import { knowledge } from "../src/montreal/knowledge";
import { arrival } from "../montreal/live";
const q = (selector: string) => document.querySelector<HTMLElement>(selector);
const count = (selector: string) => document.querySelectorAll(selector).length;
const click = async (selector: string) => {
  await vi.waitFor(() => expect(q(selector)).toBeTruthy());
  const button = q(selector)!;
  if (button instanceof HTMLButtonElement && button.form && button.type === "submit") {
    button.form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  } else button.click();
  await new Promise((resolve) => setTimeout(resolve, 5));
};
const enter = async (selector: string, value: string) => {
  const element = q(selector)!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 5));
};
const close = "dialog[open] .modal-head button";
let unmount: () => void;
afterAll(() => {
  unmount?.();
  vi.unstubAllGlobals();
});
beforeAll(async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
  document.body.innerHTML = '<div id="root"></div>';
  const { root } = await import("../montreal/main");
  unmount = () => root.unmount();
  await vi.waitFor(() => expect(count(".cards .card")).toBe(3));
});
beforeEach(async () => {
  if (q(close)) await click(close);
  if (q(".reset")) {
    await click(".reset");
    await vi.waitFor(() => expect(q(".world:not([data-detail])")).toBeTruthy());
  }
  if (document.documentElement.lang === "fr-CA") await click('button[aria-label="English"]');
});
it("uses Montréal wall time including the next day and seasonal offset", () => {
  expect(arrival("19:30", new Date("2026-07-01T18:30Z"))).toBe("2026-07-01T23:30:00.000Z");
  expect(arrival("19:30", new Date("2026-12-12T03:00Z"))).toBe("2026-12-13T00:30:00.000Z");
});
it("runs the dinner flow including notes, map, saved order, sharing and dish search without remote services", async () => {
  await click(".example");
  expect(count(".roster button")).toBe(3);
  expect(count(".person-pin")).toBe(3);
  expect(count("svg.routes g")).toBe(3);
  await click(".edit");
  await enter('input[aria-label="Guest name2"]', "Max");
  await click("dialog[open] .cta");
  expect(q(".roster")?.textContent).toContain("Max");
  await click('.map-pin[aria-pressed="true"]');
  expect(q("dialog[open] .order")?.textContent).toContain("Max · Tonkotsu Ramen");
  expect(q(".tasting-actions .cta")).toBeNull();
  await click(".pin-course");
  await click(".fill-picks");
  expect(q(".plate-choices")?.textContent).toContain("3 / 3");
  expect(q(".locked")).toBeNull();
  await click(".tasting-actions .cta");
  expect(q(".locked")).toBeTruthy();
  expect(q("dialog")?.getAttribute("aria-label")).toBe("Dinner plan");
  await click("dialog[open] .cta");
  expect((q("dialog textarea") as HTMLTextAreaElement).value).toContain("Max — Tonkotsu Ramen");
  expect(q("dialog")?.textContent).toContain("Standalone preview");
  expect(q("dialog")?.textContent).not.toContain("Create live invite");
  await click(close);
  await click(".reset");
  await click('button[title="Saved"]');
  await click("dialog[open] .menu-row");
  expect(q("dialog[open] .order")?.textContent).toContain("Max · Tonkotsu Ramen");
  await click(close);
  await click(".reset");
  await click(".search");
  await enter('input[aria-label="Dish search"]', "mushroom risotto");
  await click("dialog[open] .menu-row");
  expect(q("dialog h3")?.textContent).toContain("Risotto");
  await click(close);
  await click('button[aria-label="Français"]');
  expect(document.documentElement.lang).toBe("fr-CA");
  await enter(".ask input", "Une allergie aux noix");
  await click(".submit");
  expect(count(".card")).toBe(0);
  expect(q(".prompt")?.textContent).toContain("pause");
}, 12000);
it("finishes a mixed table using only short replies and shared origins", async () => {
  await enter(".ask input", "Dinner for two, one vegetarian and one tonkotsu");
  await click(".submit");
  const select = q(".replies select") as HTMLSelectElement;
  select.value = "McGill";
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => expect(q(".replies")?.textContent).toContain("Same place"));
  await click(".replies button");
  expect(count(".person-pin")).toBe(2);
  expect(q(".replies")?.dataset.question).toBe("time");
  await click(".replies button:nth-child(2)");
  expect(q(".replies")?.dataset.question).toBe("budget");
  await click(".replies button");
  expect(q(".replies")).toBeNull();
  expect(q(".prompt")?.textContent).toContain("Longest trip");
  expect(q(".preferences")?.textContent).toContain("19:30");
  expect(q(".preferences")?.textContent).toContain("$20");
});
it("accepts skipped origins, flexible time and no budget in French", async () => {
  await click('button[aria-label="Français"]');
  await enter(".ask input", "Pizza pour deux");
  await click(".submit");
  for (const key of ["origins", "time", "budget"]) {
    expect(q(".replies")?.dataset.question).toBe(key);
    await click(".replies .skip");
  }
  expect(q(".replies")).toBeNull();
  expect(q(".prompt")?.textContent).toContain("Je choisirais");
  expect(q(".prompt")?.textContent).not.toContain("min.");
  expect(count(".person-pin")).toBe(0);
});

function mockSpeech() {
  const mics: MockRecognition[] = [];
  class MockRecognition {
    lang = "";
    start() {
      mics.push(this);
    }
    abort = vi.fn();
    onresult!: (event: unknown) => void;
    hear(transcript: string) {
      this.onresult({ results: [{ 0: { transcript }, isFinal: true }] });
    }
  }
  class Utterance {
    lang = "";
    onend!: () => void;
    constructor(public text: string) {}
  }
  const spoken: Utterance[] = [];
  vi.stubGlobal("SpeechRecognition", MockRecognition);
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal("speechSynthesis", {
    speak: (speech: Utterance) => spoken.push(speech),
    cancel: vi.fn(),
  });
  return { mics, spoken };
}

it("uses the open restaurant for spoken follow-ups, including after changing the highlighted plate", async () => {
  const { mics, spoken } = mockSpeech();
  await click('.map-pin[aria-label="Tsukuyomi · Goma Vegan Ramen"]');
  await click(".course-ask .voice-orb");
  await click(".tasting-footer input[type=checkbox]");
  mics[0].hear("Only vegan dishes under $19");
  expect(spoken[0].text).toContain("Goma");
  expect(spoken[0].text).not.toContain("matches");
  spoken[0].onend();
  await vi.waitFor(() => expect(mics).toHaveLength(2));
  expect(count(".dish-gallery button")).toBe(2);
  mics[1].hear("Something cheaper");
  expect(spoken[1].text).toContain("17.95");
  await vi.waitFor(() => expect(q(".course-price")?.textContent).toContain("17.95"));
  await click(".course-ask .voice-orb");
  expect(q(".tasting-id h2")?.textContent).toBe("Tsukuyomi");
  expect(q(".gallery-dish:first-child strong")?.textContent).toBe("Vegan Goma Mazemen");
  expect(q(".tasting-footer input[type=checkbox]")).toBeNull();
});

it("opens the mic for follow-up questions only with permission, then stops at a complete plan", async () => {
  const { mics, spoken } = mockSpeech();
  await click(".mic");
  expect(mics).toHaveLength(1);
  mics[0].hear("Ramen for two");
  expect(mics[0].abort).toHaveBeenCalled();
  expect(spoken[0].text).toBe("Where will you start?");
  spoken[0].onend();
  await vi.waitFor(() => expect(q(".mic")?.getAttribute("aria-pressed")).toBe("false"));
  expect(mics).toHaveLength(1);
  await click(".mic");
  await click(".voice-status input");
  mics[1].hear("McGill");
  expect(spoken[1].text).toContain("Guest 2");
  expect(mics).toHaveLength(2);
  spoken[1].onend();
  await vi.waitFor(() => expect(mics.length).toBe(3));
  mics[2].hear("Same place");
  expect(spoken[2].text).toContain("What time");
  spoken[2].onend();
  await vi.waitFor(() => expect(mics.length).toBe(4));
  mics[3].hear("7:30 PM, $30 each");
  expect(spoken[3].text).toContain("I’d go with");
  expect(spoken[3].text).not.toContain("Longest trip");
  spoken[3].onend();
  await vi.waitFor(() => expect(q(".mic")?.getAttribute("aria-pressed")).toBe("false"));
  expect(mics.length).toBe(4);
  await click(".mic");
  expect((q(".voice-status input") as HTMLInputElement).checked).toBe(false);
  window.dispatchEvent(new Event("pagehide"));
  expect(mics[4].abort).toHaveBeenCalled();
}, 8000);

it("tracks the selected guest's dish and separates Instagram from the original menu and photo", async () => {
  await click(".example");
  await click('.person-pin[aria-label="Speak as Lucas"]');
  await vi.waitFor(() =>
    expect(q('.map-pin[aria-pressed="true"] strong')?.textContent).toContain("Tonkotsu Ramen"),
  );
  await click(".reset");
  await click(".search");
  await enter('input[aria-label="Dish search"]', "poutine portugaise");
  await click("dialog[open] .menu-row");
  expect(q(".sources iframe")).toBeNull();
  expect(q(".references")?.textContent).toContain("Alison Slattery");
  expect(q(".references")?.textContent).toContain("$19 CAD");
  expect(q(".references a")?.getAttribute("href")).toBe("https://mapoulemouillee.ca/");
  expect(q(".venue-links a")?.getAttribute("href")).toContain("google.com/maps/search/");
  expect(q(".reel")?.textContent).toContain("foodandfootprints");
});
it("answers a question about an image without losing the notes, then focuses a cheaper option", async () => {
  const ask = async (text: string) => {
    await enter(".ask input", text);
    await click(".submit");
  };
  await ask("Show me photos of vegetarian pizza for two under $25 each");

  await vi.waitFor(() => expect(count(".food-spot")).toBe(3));
  await ask("What does it look like?");
  expect(q(".prompt")?.textContent).toContain("basil");
  await ask("Something cheaper");
  expect(q('.map-pin[aria-pressed="true"]')?.getAttribute("aria-label")).toContain("Il Focolaio");
  expect(q(".prompt")?.textContent).toContain("$37.50");
  await ask("Sources");
  expect(q(".evidence[open]")).toBeTruthy();
  expect(q(".references")?.textContent).toContain("514eats.com");
});

it("groups the photographed gallery by dish and lets a guest choose the other branch", async () => {
  await click(".browse");
  expect(count(".gallery-grid article")).toBe(knowledge().coverage.dishPhotos);
  expect(count(".gallery-grid .branches button")).toBe(knowledge().coverage.photographed);
  await click(".gallery-grid article:first-child .branches button:nth-child(2)");
  expect(q(".address")?.textContent).toContain("Bishop");
  expect(q(".source")?.textContent).toContain("Mile End");
});
it("answers a regular-hours question without changing the map or spending a lookup", async () => {
  const initial = q('.map-pin[aria-pressed="true"]')?.getAttribute("aria-label");
  const calls = vi.mocked(fetch).mock.calls.length;
  await enter(".ask input", "Is it open now?");
  await click(".submit");
  expect(q(".prompt")?.textContent).toMatch(/Tsukuyomi.*Regular hours/);
  expect(q('.map-pin[aria-pressed="true"]')?.getAttribute("aria-label")).toBe(initial);
  expect(vi.mocked(fetch).mock.calls.length).toBe(calls);
  await click('.map-pin[aria-pressed="true"]');
  expect(q(".schedule")?.textContent).toContain("Regular hours");
  expect(q('a[href^="https://www.openstreetmap.org/node/"]')).toBeTruthy();
  await click(close);
});

it("follows a dish to its photo trace and source directory without mixing records or resetting guests", async () => {
  await click(".example");
  const guests = q(".roster")?.textContent;
  await click(".kb-open");
  expect(count(".kb-row")).toBe(knowledge().coverage.entries);
  const search = ".kb input[type=search]";
  await enter(search, "poutine portugaise");
  expect(count(".kb-row")).toBe(1);
  expect(q(".kb-preview")).toBeTruthy();
  expect(q(".kb iframe")).toBeNull();
  await click(".kb-tabs button:nth-child(2)");
  expect(q(".kb-trace")?.textContent).toContain("cntraveler.com");
  await enter(search, "chicken goma");
  await enter(search, "spanako");
  expect(count(".kb-hero")).toBe(1);
  expect(q(".kb-intro h3")?.textContent).toBe("Spanakopizza");
  expect(q(".kb-trace")?.textContent).toContain("Spanakopizza");
  expect(q(".kb-trace")?.textContent).not.toContain("cntraveler.com");
  await click(".kb-tabs button:nth-child(3)");
  const record = JSON.parse(q(".kb-json")!.textContent!);
  expect(record.id).toBe("magpie/Spanakopizza");
  await click(".kb-index button:last-child");
  await enter(search, "tsukuyomi.ca/menu");
  expect(count(".kb-provider")).toBe(1);
  await click(".kb-provider");
  expect(count(".kb-row")).toBe(28);
  await click(".kb-close");
  expect(q(".roster")?.textContent).toBe(guests);
}, 8000);

it("returns to the same dish from the inspector and keeps Instagram opt-in", async () => {
  await click(".search");
  await enter('input[aria-label="Dish search"]', "poutine portugaise");
  await click("dialog[open] .menu-row");
  await click(".kb-inspect");
  expect(q(".kb-hero")?.textContent).toContain("Poutine portugaise");
  expect(q(".kb iframe")).toBeNull();
  await click(".kb-preview");
  expect(q(".kb iframe")?.getAttribute("src")).toMatch(
    /^https:\/\/www\.instagram\.com\/reel\/.+\/embed\/$/,
  );
  await click(".kb-close");
  expect(q(".references")?.textContent).toContain("Alison Slattery");
  expect(q(".sources iframe")).toBeNull();
});

it("keeps the restaurant in view for follow-ups and previews the chosen dish on the map", async () => {
  const ask = async (text: string) => {
    await enter(".course-ask input", text);
    await click(".course-send");
  };
  const pin = ".kitchen.selected .map-pin";
  const side = '.wing-0[aria-label$=" · Tsukuyomi"]';
  const name = q(side)?.getAttribute("aria-label")?.split(" · ")[0];
  expect(name).toBeTruthy();
  await click(side);
  expect(q(".tasting h3")?.textContent).toBe(name);
  expect(count(".satellite-dish")).toBe(4);
  expect(count(".dish-gallery button")).toBe(14);
  await ask("Only vegan dishes under $19");
  expect(count(".dish-gallery button")).toBe(2);
  expect(q(".tasting-footer p")?.textContent).toContain("2 matches");
  await ask("something cheaper");
  const cheaper = q(".tasting h3")?.textContent;
  expect(q(".course-price")?.textContent).toContain("17.95");
  await ask("show me sushi");
  expect(q(".no-course")).toBeTruthy();
  await click(".no-course button");
  expect(count(".dish-gallery button")).toBe(2);
  expect(q(".tasting h3")?.textContent).toBe(cheaper);
  await click(".to-map");
  expect(q(pin)?.getAttribute("aria-label")).toContain(cheaper);
  await click(pin);
  await click(".tasting-actions .cta");
  expect(q("dialog[open] .order")?.textContent).toContain(cheaper);
});

it("keeps the visual menu, selected plate, filters and undo in sync", async () => {
  await click('.map-pin[aria-label="Tsukuyomi · Goma Vegan Ramen"]');
  const first = () => q(".gallery-dish:first-child strong")?.textContent;
  const active = () => q('.gallery-dish[aria-pressed="true"] strong')?.textContent;
  expect(count(".gallery-dish img")).toBe(6);
  expect(count(".gallery-sketch")).toBe(8);
  expect(first()).toBe("Goma Vegan Ramen");
  await click(".course-tools > button:last-child");
  expect(first()).toBe("Chashu Don");
  expect(active()).toBe(first());
  await click(".gallery-dish:nth-child(2)");
  expect(q(".tasting-copy h3")?.textContent).toBe("Kara Age Don");
  expect(first()).toBe("Chashu Don");
  await click(".undo-menu");
  expect(first()).toBe("Goma Vegan Ramen");
  expect(active()).toBe(first());
  await enter(".course-ask input", "Only vegan dishes under $19, cheapest first");
  await click(".course-send");
  expect(count(".gallery-dish")).toBe(2);
  expect(first()).toBe("Vegan Goma Mazemen");
  await click(".course-tools > button:nth-last-child(2)");
  expect(count(".gallery-dish")).toBe(1);
  expect(active()).toBe("Goma Vegan Ramen");
  await click(".undo-menu");
  expect(active()).toBe("Vegan Goma Mazemen");
  await enter(".course-ask input", "show all");
  await click(".course-send");
  expect(count(".gallery-dish")).toBe(2);
  expect(first()).toBe("Goma Vegan Ramen");
  expect(q(".gallery-filters")?.textContent).toContain("Vegan");
});

it("moves a preference to the front without hiding alternatives until asked", async () => {
  await click('.map-pin[aria-label="Tsukuyomi · Goma Vegan Ramen"]');
  const ask = async (text: string) => {
    await enter(".course-ask input", text);
    await click(".course-send");
  };
  await ask("Put salmon first");
  expect(q(".gallery-dish:first-child strong")?.textContent).toBe("Salmon Zuke Don");
  expect(q(".tasting-copy h3")?.textContent).toBe("Salmon Zuke Don");
  expect(count(".gallery-dish")).toBe(14);
  await ask("Ramen first");
  expect(count(".gallery-check")).toBe(4);
  expect(count(".gallery-dish")).toBe(14);
  await ask("Only ramen");
  expect(count(".gallery-dish")).toBe(4);
  expect(q(".tasting-footer p")?.textContent).toContain("4 matches");
  await ask("Sushi first");
  expect(count(".gallery-dish")).toBe(4);
  expect(q(".tasting-footer p")?.textContent).toContain("No matches");
  await ask("Gluten first");
  expect(q(".no-course")?.textContent).toContain("restrictions");
});

it("keeps the menu paused when a guest discloses an allergy", async () => {
  await click(".kitchen.selected .map-pin");
  await enter(".course-ask input", "I have a peanut allergy");
  await click(".course-send");
  expect(q(".no-course")?.textContent).toContain("restrictions");
  expect(count(".dish-gallery button")).toBe(0);
  expect(q(".no-course")?.textContent).not.toContain("Undo");
  await enter(".course-ask input", "show all");
  await click(".course-send");
  expect(q(".no-course")?.textContent).toContain("restrictions");
});

it("opens the full knowledge page and follows a field to the architecture and back to dinner", async () => {
  await click(".example");
  const guests = q(".roster")?.textContent;
  await click(".kb-open");
  expect(q("main.kb")).toBeTruthy();
  expect(count("dialog")).toBe(0);
  await click(".field-explorer summary");
  expect(count(".field-grid button")).toBeGreaterThan(4);
  await click(".field-grid button");
  expect(q(".field-explorer[open]")).toBeNull();
  expect(q(".kb-trace")).toBeTruthy();
  await click(".work-nav button:last-of-type");
  const browser = '.system-map [data-boundary="browser"]';
  expect(count(".system-map [data-boundary]")).toBe(8);
  expect(count(".system-map svg [role=button]")).toBe(10);
  expect(count(browser + " [role=button]")).toBe(2);
  expect(q(browser + ' [aria-label="React UI"]')).toBeTruthy();
  expect(q(browser + ' [aria-label="TypeScript planner"]')).toBeTruthy();
  expect(q(".arch-heading a")?.getAttribute("download")).toBe("side-table-architecture.svg");
  expect(q(".system-details h2")?.textContent).toBe("React UI");
  expect(q(".system-details dl")?.textContent).toContain("Trade-off");
  await click(".system-flows button:nth-child(2)");
  await click('button[aria-label="Next step"]');
  expect(q(".step-direction")?.textContent).toBe("React UI → Express API");
  expect(q(".design-contract")?.textContent).toContain("/api/table/voice");
  await click(".arch-switch button:last-child");
  expect(q(".step-direction")?.textContent).toBe("Voice adapter → JWT issuer");
  expect(count(".system-map [data-component]")).toBe(20);
  expect(count(browser + " [data-component]")).toBe(4);
  expect(q(".arch-heading a")?.getAttribute("download")).toBe("side-table-components.svg");
  await click('button[aria-label="Next step"]');
  expect(q(".step-direction")?.textContent).toBe("JWT issuer → Voice adapter");
  expect(q('[data-edge="session"] text')?.textContent).toBe("JWT");
  expect(q('[data-edge="session"] path')?.hasAttribute("marker-start")).toBe(true);
  expect(q('[data-edge="session"] path')?.hasAttribute("marker-end")).toBe(false);
  await click(".system-flows button:nth-child(3)");
  expect(q('.system-map [data-component="sessions"][data-active=true]')).toBeTruthy();
  expect(q('.system-map [data-component="tokens"][data-active=true]')).toBeNull();
  await click(".system-steps li:nth-child(3) button");
  expect(q(".walkthrough p")?.textContent).toContain("409");
  await click('button[aria-label="Previous step"]');
  expect(q(".step-direction")?.textContent).toBe("Shared table store → Map & menu UI");
  await click(".system-flows button:nth-child(5)");
  expect(q(".step-direction")?.textContent).toBe("Public sources → Menu crawler");
  await click(".system-steps li:nth-child(4) button");
  expect(q(".design-contract")?.textContent).toBe("GET /montreal-updates.json");
  q('.system-map [aria-label="Menu catalog"]')!.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
  );
  await vi.waitFor(() => expect(q(".system-details h2")?.textContent).toBe("Menu catalog"));
  expect(q(".design-source")?.textContent).toContain("src/montreal/catalog.ts");
  await click(".system-back");
  expect(q(".system-details h2")?.textContent).toBe("Catalog snapshots");
  await click(".system-parts button:last-child");
  expect(q(".system-details h2")?.textContent).toBe("Review queue");
  await click(".system-link");
  expect(q(".system-details h2")?.textContent).toBe("Snapshot publisher");
  expect(q(".system-details dl")?.textContent).toContain("Atomicity is per file");
  await click(".arch-switch button:first-child");
  expect(q(".system-details h2")?.textContent).toBe("Menu pipeline");
  await click(".ops-nav button:last-child");
  expect(q(".ops-table")?.textContent).toContain("/montreal-updates.json");
  await click(".kb-close");
  expect(q(".roster")?.textContent).toBe(guests);
});

it("opens flat on downtown, browses food halls, and raises buildings only on approach", async () => {
  await vi.waitFor(() =>
    expect(q('.world[data-pitch="overhead"]:not([data-detail])')).toBeTruthy(),
  );
  expect(q(".district-pan canvas")).toBeTruthy();
  expect(count(".kitchen .lead-plate")).toBeGreaterThan(3);
  expect(count(".kitchen .small-plate")).toBeGreaterThan(2);
  expect(count(".food-spot b")).toBe(0);
  expect(count(".food-spot")).toBeGreaterThan(6);
  expect(q('[title="Zoom −"]')?.hasAttribute("disabled")).toBe(false);
  expect(q(".core-toggle")).toBeNull();
  await click('.food-spot[aria-label^="Explore Time Out Market"]');
  const first = q(".preview-venue")?.textContent;
  expect(first).toBeTruthy();
  expect(q(".preview-title")?.textContent).toBeTruthy();
  await click(".preview-turn.forward");
  expect(q(".preview-venue")?.textContent).not.toBe(first);
  await click(".preview-more");
  expect(count(".cluster-list button")).toBe(15);
  await click('[title="Zoom here"]');
  await vi.waitFor(() => expect(q('.world[data-pitch="raised"]')).toBeTruthy());
  expect(q(".cluster-menu")).toBeNull();
  await click('[title="Recenter"]');
  await vi.waitFor(() => expect(q(".world:not([data-detail])")).toBeTruthy());
  expect(q(".world")?.dataset.pitch).toBe("overhead");
  await click('.food-spot[aria-label^="Explore Le Cathcart"]');
  await click(".preview-more");
  expect(count(".cluster-list button")).toBe(10);
  const name = q(".cluster-list strong")?.textContent;
  await click(".cluster-list button");
  expect(q(".cluster-menu")).toBeNull();
  expect(q("dialog[open]")?.textContent).toContain(name);
});
it("keeps the downtown filter explicit and independent of the camera", async () => {
  await enter(
    ".ask input",
    "Show me photos of vegetarian pizza downtown core for two under $25 each",
  );
  await click(".submit");
  expect(q(".map-scope")?.textContent).toMatch(/Centre-ville · 1$/);
  expect(q(".map-pin")?.getAttribute("aria-label")).toContain("Il Focolaio");
  await click('[title="Zoom −"]');
  expect(q(".map-scope")?.textContent).toMatch(/Centre-ville · 1$/);
  await click('[title="Clear area filter"]');
  await vi.waitFor(() => expect(count(".food-spot")).toBe(3));
  await click(".reset");
  await vi.waitFor(() => expect(q(".world:not([data-detail])")).toBeTruthy());
});

it("previews a point on hover and keeps the preview open when entering it", async () => {
  await vi.waitFor(() => expect(q(".world:not([data-detail])")).toBeTruthy());
  const point = q(".food-spot")!;
  const pointer = (name: string) => new PointerEvent(name, { bubbles: true, pointerType: "mouse" });
  point.dispatchEvent(pointer("pointerover"));
  await vi.waitFor(() => expect(q(".preview-shell")).toBeTruthy());
  point.dispatchEvent(pointer("pointerout"));
  q(".preview-shell")!.dispatchEvent(pointer("pointerover"));
  await new Promise((resolve) => setTimeout(resolve, 280));
  expect(q(".preview-shell")).toBeTruthy();
  await click(".preview-close");
  expect(q(".preview-shell")).toBeNull();
  expect(document.activeElement).toBe(point);
});
it("keeps the offline view navigable in both light modes and when plates are hidden", async () => {
  await click('[title="Day mode"]');
  expect(q(".world")?.dataset.light).toBe("day");
  expect(localStorage.getItem("mtl.map-day")).toBe("true");
  await click('[title="Full map"]');
  expect(q(".world")?.hasAttribute("data-expanded")).toBe(true);
  await click('[title="Hide dishes"]');
  expect(count(".kitchen .lead-plate")).toBe(0);
  await click(".food-spot");
  expect(q(".preview-title")).toBeTruthy();
  await click(".preview-close");
  await click('[title="Show dishes"]');
  await click(".depth-key");
  await vi.waitFor(() => expect(q(".depth-key")?.textContent).toBe("2D"));
  await click('[title="Night mode"]');
  expect(q(".world")?.dataset.light).toBe("night");
  expect(q(".world")?.dataset.pitch).toBe("raised");
  await click('[title="Recenter"]');
  await vi.waitFor(() => expect(q(".world:not([data-detail])")).toBeTruthy());
  await click('[title="Exit full map"]');
  expect(q(".world")?.hasAttribute("data-expanded")).toBe(false);
});

it("lets a group pin dishes one guest at a time and keeps previewing separate from confirming", async () => {
  await click(".example");
  await click('.map-pin[aria-pressed="true"]');
  const first = q(".course-description h3")!.textContent;
  await click(".pin-course");
  expect(q(".course-kicker")?.textContent).toContain("Lucas");
  expect(q(".plate-choices")?.textContent).toContain("1 / 3");
  expect(q(".locked")).toBeNull();
  await click(".pin-course");
  expect(q(".course-kicker")?.textContent).toContain("Sophie");
  await click('.course-guests button[aria-label="Browse for Edson"]');
  expect(q(".course-description h3")?.textContent).toBe(first);
  expect(q(".pin-course")?.getAttribute("aria-pressed")).toBe("true");
  await click(".pin-course");
  expect(q(".plate-choices")?.textContent).toContain("1 / 3");
  await click(".to-map");
  await click('.map-pin[aria-pressed="true"]');
  expect(q(".plate-choices")?.textContent).toContain("0 / 3");
});

it("moves from vegetarian pins to station lines and back without loosening the diet", async () => {
  await enter(".ask input", "Show me places with veggie options");
  await click(".submit");
  expect(q('.world[data-scene="garden"]')).toBeTruthy();
  await enter(".ask input", "Now show only places near a metro station");
  await click(".submit");
  expect(count(".metro-rays line")).toBeGreaterThan(0);
  expect(q(".station-bar")?.textContent).toContain("straight line");
  expect(q(".roster")?.textContent).toContain("Vegetarian");
  await click('button[aria-label="Near McGill"]');
  expect(count('.metro-rays g:not([data-stop="McGill"])')).toBe(0);
  expect(count('.metro-rays g[data-stop="McGill"]')).toBeGreaterThan(0);
  await click(".map-scope");
  expect(q(".station-bar")).toBeNull();
  expect(q(".roster")?.textContent).toContain("Vegetarian");
});
it("brings a shortlist into the center, browses and opens only the chosen menu", async () => {
  await enter(".ask input", "Show me pizza downtown");
  await click(".submit");
  expect(count(".flying-plate")).toBe(3);
  const next = q(".satellite")?.title;
  await click(".taste-step button:last-child");
  expect(q(".principal")?.title).toBe(next);
  await click(".end-tasting");
  expect(q(".plate-showcase")).toBeNull();
  await click(".open-tasting");
  expect(q(".principal")?.title).toBe(next);
  await click(".principal");
  expect(q("dialog h3")?.textContent).toBe(next?.split(" · ")[0]);
  expect(q(".plate-showcase")).toBeNull();
});

it("compares the PR and current paths and opens either inspector at the selected level", async () => {
  await click(".kb-open");
  await click(".work-nav button:last-of-type");
  await click(".version-switch button:nth-child(2)");
  expect(count(".evolution [data-version]")).toBe(2);
  expect(q(".submission-links a")?.getAttribute("href")).toContain("/pull/1");
  expect(q(".arch-heading a")?.getAttribute("download")).toBe(
    "evolution-overview-architecture.svg",
  );
  await click(".comparison-flows button:nth-child(2)");
  expect(count(".evolution [data-boundary]")).toBe(14);
  await click(".comparison-flows button:nth-child(3)");
  await click(".level-switch button:last-child");
  expect(q(".arch-heading a")?.getAttribute("download")).toBe("evolution-filtering-components.svg");
  expect(location.search).toContain("flow=filtering");
  expect(location.search).toContain("level=components");
  const drill = (selector: string) =>
    q(selector)!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  drill('.evolution [data-version="original"] [data-part="parse"]');
  await vi.waitFor(() => expect(q(".system-details h2")?.textContent).toBe("Query parser"));
  expect(q(".design-source a")?.getAttribute("href")).toContain("/blob/e808456");
  expect(count(".system-map [data-component]")).toBe(14);
  expect(q(".arch-heading a")?.getAttribute("download")).toBe("bounty-hunter-components.svg");
  expect(q("#collection")).toBeNull();
  await click(".version-switch button:nth-child(2)");
  expect(q(".comparison-flows [aria-pressed=true]")?.textContent).toBe("Filtering");
  drill('.evolution [data-version="current"] [data-part="planner"]');
  await vi.waitFor(() => expect(q(".system-details h2")?.textContent).toBe("TypeScript planner"));
  expect(q(".arch-heading a")?.getAttribute("download")).toBe("side-table-components.svg");
  await click(".system-flows button:nth-last-child(2)");
  expect(q(".design-contract")?.textContent).toContain("/api/mtl/realtime");
  await click(".level-switch button:first-child");
  expect(q(".step-direction")?.textContent).toBe("React UI → Express API");
  await click(".version-switch button:first-child");
  expect(q(".system-details h2")?.textContent).toBe("Directory API");
  expect(q(".arch-heading a")?.getAttribute("download")).toBe("bounty-hunter-architecture.svg");
  await click(".kb-close");
});

it("saves and reopens all three ramen picks with their combined subtotal", async () => {
  await enter(".ask input", "Ramen for three downtown under $60 total");
  await click(".submit");
  await click(".flying-plate.principal");
  expect(q(".course-description h3")?.textContent).toContain("Goma Vegan Ramen");
  await click(".pin-course");
  await click('.gallery-dish[aria-label^="Miso Ramen"]');
  await click(".pin-course");
  await click('.gallery-dish[aria-label^="Tonkotsu Ramen"]');
  expect(q(".tasting-actions .cta")).toBeNull();
  await click(".pin-course");
  expect(q(".plate-choices")?.textContent).toContain("3 / 3");
  await click('.gallery-dish[aria-label^="Miso Ramen"]');
  expect(q(".tasting-actions .cta")).toBeNull();
  expect(q(".fill-picks")?.textContent).toContain("Back to my pick");
  await click(".fill-picks");
  expect(q(".course-description h3")?.textContent).toContain("Tonkotsu Ramen");
  await click(".tasting-actions .cta");
  expect(q(".locked")).toBeTruthy();
  await click(close);
  await click(".reset");
  await click('button[title="Saved"]');
  const row = q("dialog[open] .menu-row")?.textContent;
  expect(row).toContain("Tsukuyomi");
  expect(row).toContain("3 guests · Subtotal $56.50");
  expect(row).not.toContain("Tonkotsu");
  await click("dialog[open] .menu-row");
  const order = q("dialog[open] .order")?.textContent;
  expect(order).toContain("You · Goma Vegan Ramen");
  expect(order).toContain("Guest 2 · Miso Ramen");
  expect(order).toContain("Guest 3 · Tonkotsu Ramen");
});

it("keeps a manually picked dish when accepting suggestions for the rest of the table", async () => {
  await enter(".ask input", "Ramen for three downtown under $60 total");
  await click(".submit");
  await click(".principal");
  await click('.gallery-dish[aria-label^="Miso Ramen"]');
  await click(".pin-course");
  await click(".fill-picks");
  expect(q(".locked")).toBeNull();
  expect(q(".plate-choices")?.textContent).toContain("3 / 3");
  await click(".tasting-actions .cta");
  expect(q("dialog[open] .order")?.textContent).toContain("You · Miso Ramen");
});

it("opens a place by name from a budget-only request and returns to the original shortlist", async () => {
  await enter(".ask input", "under thirty");
  await click(".submit");
  const before = count(".match-entry");
  expect(before).toBeGreaterThan(4);
  await enter(".ask input", "Open Café Parvis");
  await click(".submit");
  expect(q("dialog[open]")?.getAttribute("aria-label")).toBe("Café Parvis");
  expect(count(".gallery-dish")).toBeGreaterThan(0);
  await click(".to-map");
  expect(count(".match-entry")).toBe(before);
  expect(q(".match-list")?.textContent).toContain("< $30 each");
  const name = q(".match-entry:nth-child(2) .match-copy > span")!.textContent!.split(" · ")[0];
  await enter(".ask input", "The second one, please");
  await click(".submit");
  expect(q("dialog[open]")?.getAttribute("aria-label")).toBe(name);
  await click(".to-map");
});

it("browses the place directory, inspects evidence and opens a dish from the correct branch", async () => {
  await click(".kb-open");
  await click(".kb-index button:nth-child(2)");
  expect(count(".kb-row")).toBe(knowledge().coverage.branches);
  await enter(".kb-filters input", "Tsukuyomi");
  expect(count(".kb-row")).toBe(2);
  await enter(".kb-filters input", "Tsukuyomi Bishop");
  expect(count(".kb-row")).toBe(1);
  await click(".kb-row");
  expect(q(".kb-place-head h3")?.textContent).toBe("Tsukuyomi");
  expect(q(".kb-place-head")?.textContent).toContain("1242 rue Bishop");
  expect(new URLSearchParams(location.search).get("place")).toBe("bishop");
  expect(count(".kb-place-menu button")).toBe(14);
  await click(".kb-tabs button:nth-child(2)");
  expect(q(".kb-citations")?.textContent).toContain("1242 rue Bishop");
  expect(q(".kb-citations")?.textContent).not.toContain("Menu price");
  await click(".kb-tabs button:nth-child(3)");
  expect(q(".kb-trace")?.textContent).toContain("venue.address");
  expect(q(".kb-trace")?.textContent).not.toContain("dish.name");
  await click(".kb-tabs button:nth-child(4)");
  const place = JSON.parse(q(".kb-json")!.textContent!);
  expect(place.id).toBe("bishop");
  expect(place.menu).toHaveLength(14);
  await click(".kb-tabs button:first-child");
  await click(".kb-place-menu button");
  expect(q(".kb-intro h3")?.textContent).toBe(place.menu[0].name);
  expect(location.search).toContain("bishop/");
  await click(".kb-parent");
  expect(q(".kb-place-head")?.textContent).toContain("1242 rue Bishop");
  await click(".kb-locale");
  expect(q(".kb-index")?.textContent).toContain("Lieux");
  await click(".kb-locale");
  await click(".kb-close");
});
