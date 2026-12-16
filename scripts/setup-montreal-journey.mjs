// Separate from the East Bay workspace. The same party and search are used
// across profiles so differences reflect their evidence requirements.
import { fileURLToPath } from "node:url";

export const projectId = "side-table-montreal";
export const environmentId = "side-table-mtl-map";
export const charterId = "side-table-mtl-price-check";
export const target = process.env.SIDE_TABLE_URL || "http://127.0.0.1:5173/montreal?area=centre";
export const lab = process.env.JOURNEY_LAB_URL || "http://127.0.0.1:4321";
export const request = "Burgers for three under $60 total";
export const profiles = [
  {
    id: "lea",
    name: "Léa",
    segment: "Quick decision",
    context:
      "Meeting two friends downtown between classes. You have a minute to send them one dish and a price each. A listed item price is enough.",
    test: "Identify one burger, its restaurant and the listed price for one portion, without opening a menu.",
  },
  {
    id: "marc",
    name: "Marc",
    segment: "Group budget",
    context:
      "You’re covering lunch for all three. You need an explicit group subtotal on the shortlist because a single item may have multiple portions. You can open a menu to recover.",
    test: "Check the displayed food subtotal for three against the $60 group cap. Do not infer it from a single item price.",
  },
  {
    id: "ines",
    name: "Inès",
    segment: "Dine-in evidence",
    context:
      "You are choosing a sit-down lunch. App delivery estimates are poor evidence for an in-house price. You need to know where a quoted amount came from.",
    test: "Distinguish a restaurant-sourced price from a delivery listing. Identify a candidate supported by the restaurant menu without promising today’s price.",
  },
];
for (const href of [target, lab]) {
  const u = new URL(href);
  if (
    u.protocol !== "http:" ||
    !["127.0.0.1", "localhost"].includes(u.hostname) ||
    u.username ||
    u.password
  )
    throw Error("Local addresses only");
}
async function api(resource, body) {
  const url = new URL("/api/workspace/" + resource, lab);
  if (resource !== "projects") url.searchParams.set("projectId", projectId);
  const res = await fetch(
    url,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(resource === "projects" ? body : { ...body, projectId }),
        },
  );
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Workspace request failed");
  return data;
}
export async function setup() {
  const page = await fetch(target);
  if (!page.ok || !(await page.text()).includes("Side Table"))
    throw Error("Start Side Table at the target URL.");
  if (!(await api("projects")).projects.some((p) => p.id === projectId))
    await api("projects", {
      id: projectId,
      name: "Side Table · Montréal",
      description:
        "One downtown lunch request. Three definitions of enough price evidence. Guided browser studies are marked separately from model runs.",
    });
  const ensure = async (resource, entities) => {
    const existing = (await api(resource))[resource];
    for (const entity of entities) {
      const row = existing.find((x) => x.id === entity.id);
      if (!row) await api(resource, entity);
      else if (resource === "environments" && row.url !== target)
        throw Error("This study is pinned to " + row.url);
    }
  };
  await ensure("environments", [
    {
      id: environmentId,
      name: "Montréal · Centre-ville",
      url: target,
      healthPath: "/health",
      repositoryPath: fileURLToPath(new URL("../", import.meta.url)),
      buildCommand: "npm run build",
      testCommand: "npm test",
      dataPolicy:
        "Synthetic lunch query only. Same site, no microphone, external navigation, orders, sign-ins or writes.",
      isolation: "independent-session",
      allowMutations: false,
      captureBodies: false,
      maxSteps: 12,
      maxDurationMs: 180000,
      maxTokens: 75000,
    },
  ]);
  const personas = profiles.map((p) => ({
    id: projectId + "-" + p.id,
    name: p.name + " · " + p.segment,
    context: p.context,
    viewport: { width: 1360, height: 850 },
    mission: p.test,
    constraints:
      "Use the same query as the mission. Report unknowns explicitly. Stop before booking or saving.",
    continuity: "first-time",
  }));
  await ensure("personas", personas);
  await ensure("charters", [
    {
      id: charterId,
      name: "Can I trust the price on the map?",
      personaIds: personas.map((p) => p.id),
      defaultEnvironmentId: environmentId,
      mission:
        "Type “" +
        request +
        "” into the concierge. Check the shortlist before opening a menu. Follow the persona’s decision rule.",
      successCriteria:
        "Find the specific price evidence requested by the persona. Record whether it was visible directly on the shortlist, only after opening details or still unknown.",
      startingState: "New visit to the downtown map. No active plan.",
      stopCriteria:
        "Stop when the required evidence is visible or after checking one relevant menu and its details.",
      scope: "Map, typed concierge, match list and one restaurant menu.",
      goals:
        "Separate observed amounts and sources from simulated reactions. Identify the exact screen that changes confidence.",
      allowedActions:
        "Type the lunch request and inspect on-site results. No external links, microphone, contact, sharing or reservations.",
    },
  ]);
  // The map, selection, menu and citations share a single URL.
  // Split them by their recorded UI state for the Experience and Coverage views.
  if (!(await api("insights/inventory")).inventory) {
    const states = {
      Map: "Downtown map",
      Ask: "Lunch request",
      Shortlist: "Burger shortlist",
      Select: "Alternative selection",
      Menu: "Burger Bar menu",
      Sources: "Source panel",
      Verify: "Price citation",
    };
    await api("insights/inventory", {
      name: "Montréal lunch study",
      expectedVersion: 0,
      scope: "Guided desktop lunch study on /montreal",
      completeness: "partial",
      source: { kind: "curated", reference: "Guided Chrome screenshots and persona criteria" },
      flows: [{ id: "price", name: "Compare lunch prices" }],
      screens: Object.entries(states).map(([state, name]) => ({
        id: state.toLowerCase(),
        state,
        name,
        routePattern: "/montreal",
        environmentIds: [environmentId],
        flowIds: ["price"],
        criteria:
          state === "Shortlist"
            ? profiles.map((p) => ({ id: p.id, text: p.test, source: p.name + " · " + p.segment }))
            : [],
      })),
    });
  }
  const check = await api("environments/" + environmentId + "/check", {});
  if (check.status !== "reachable") throw Error("Journey Lab cannot reach the map.");
  const state = await api("bootstrap");
  console.log({
    target,
    workspace: lab + "/projects/" + projectId,
    profiles: state.personas.map((p) => p.name),
    mission: state.charters.find((c) => c.id === charterId)?.name,
    meta: state.health.modelConfigured,
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await setup();
