import { AppWindow, Cloud, Cpu, FileStack, Globe2, Server, Workflow, Network } from "lucide-react";
import type { Architecture, Boundary } from "./architecture";
import { components, type ComponentId, type Design } from "./diagram";

function moduleGroup(parts: ComponentId[], design: Design = components[parts[0]]) {
  return { ...design, parts };
}

export const systems = {
  inference: moduleGroup(["inference"]),
  room: moduleGroup(["room"]),
  app: moduleGroup(["ui", "mic", "explorer"], {
    name: "React UI",
    tech: "State · map · voice RPC",
    contract: "Snapshot = { table, choice, dish, locked }",
    role: "Owns the active table and renders planner results. Map, text and validated voice edits update the same state.",
    why: "Computing the view from one snapshot keeps the map, dish list and voice response consistent.",
    limit: "Saved plans are device-local. Cross-device edits require a shared session.",
    file: "montreal/main.tsx · montreal/live.ts",
  }),
  planner: moduleGroup(["planner"]),
  agent: moduleGroup(["worker"]),
  api: moduleGroup(["tokens", "router", "sessions"], {
    name: "Express API",
    tech: "WS · JWT · REST · SSE",
    contract: "/api/mtl/* · POST /api/table/voice",
    role: "Serves the app, synchronizes tables and relays local voice directly to Inference. Room mode signs WebRTC grants.",
    why: "One HTTP process isolates signing keys and provider credentials from the browser.",
    limit:
      "Table state is process-local. Multiple replicas would need shared state and event distribution.",
    file: "src/server.ts · src/montreal/api.ts · src/voice.ts · src/montreal/realtime.ts",
  }),
  providers: moduleGroup(["osrm", "transit", "places"], {
    name: "Routes & places",
    tech: "OTP · Places · OSRM",
    contract: "POST /api/mtl/routes · GET /api/mtl/places/:venue",
    role: "Express queries OpenTripPlanner and place providers. Manual OSRM traces go directly from the browser.",
    why: "Optional lookups improve travel estimates and branch verification without writing transient data into the catalog.",
    limit:
      "Provider timeouts leave estimated trips. Manual street traces share coordinates with OSRM.",
    file: "src/montreal/api.ts · src/montreal/places.ts · montreal/streetRoute.ts",
  }),
  sources: moduleGroup(["web"]),
  collection: moduleGroup(["runner", "crawler", "validation", "publisher"], {
    name: "Menu pipeline",
    tech: "Fetch · validate · publish",
    contract: "npm run crawl:montreal [-- --import <file>]",
    role: "Runs independently of Express. Checks approved sources, flags ambiguous records and publishes validated batches.",
    why: "Publisher outages and manual reviews stay outside interactive requests.",
    limit:
      "Freshness depends on successful collection and review. Each JSON file is replaced independently.",
    file: "scripts/crawl-montreal.cjs · src/montreal/crawler.ts",
  }),
  catalog: moduleGroup(["snapshot", "report"], {
    ...components.snapshot,
    name: "Catalog snapshots",
    tech: "JSON v1 · v2 · run log",
  }),
};
export type SystemId = keyof typeof systems;
export const systemIds = Object.keys(systems) as SystemId[];
export const groups: Boundary<SystemId>[] = [
  {
    id: "cloud",
    name: "LiveKit Cloud",
    icon: Cloud,
    members: ["inference", "room"],
    color: "#c3b8ff",
    external: true,
  },
  {
    id: "browser",
    name: "Client browser",
    icon: AppWindow,
    members: ["app", "planner"],
    color: "#88e4cc",
  },
  { id: "worker", name: "Node.js worker", icon: Cpu, members: ["agent"], color: "#b6bfff" },
  { id: "server", name: "Node.js server", icon: Server, members: ["api"], color: "#b6bfff" },
  {
    id: "providers",
    name: "External APIs",
    icon: Network,
    members: ["providers"],
    color: "#a8cced",
    external: true,
  },
  {
    id: "web",
    name: "Public web",
    icon: Globe2,
    members: ["sources"],
    color: "#efbc95",
    external: true,
  },
  { id: "batch", name: "Node.js batch", icon: Workflow, members: ["collection"], color: "#ffbf86" },
  { id: "disk", name: "File system", icon: FileStack, members: ["catalog"], color: "#ffbf86" },
];
export function owner(part: ComponentId): SystemId {
  return systemIds.find((id) => systems[id].parts.includes(part))!;
}

type Exchange = {
  from: SystemId;
  to: SystemId;
  both: boolean;
  label: string;
  data: string;
  optional?: boolean;
};
export const exchanges = {
  speech: {
    from: "app",
    to: "room",
    both: true,
    label: "WebRTC",
    data: "SRTP audio · mtl.table RPC",
  },
  matching: {
    from: "app",
    to: "planner",
    both: true,
    label: "rank()",
    data: "Table + Trips ⇄ Match[]",
  },
  session: {
    from: "app",
    to: "api",
    both: true,
    label: "HTTP·WS·SSE",
    data: "JSON · JWT · snapshot events · PCM16 + planner events",
  },
  relay: {
    from: "api",
    to: "inference",
    both: true,
    label: "WSS",
    data: "Local mode · Realtime audio, transcripts and tools",
    optional: true,
  },
  media: { from: "room", to: "agent", both: true, label: "RTC", data: "Audio tracks · RPC" },
  inference: {
    from: "agent",
    to: "inference",
    both: true,
    label: "Stream",
    data: "Speech turns · tool calls",
  },
  lifecycle: {
    from: "api",
    to: "agent",
    both: false,
    label: "spawn()",
    data: "Optional local process · health probe",
    optional: true,
  },
  lookup: {
    from: "api",
    to: "providers",
    both: true,
    label: "HTTPS",
    data: "GraphQL · Google Places / SerpApi",
  },
  trace: {
    from: "app",
    to: "providers",
    both: true,
    label: "OSRM",
    data: "Direct street trace · coordinates",
    optional: true,
  },
  pages: {
    from: "sources",
    to: "collection",
    both: false,
    label: "HTTPS",
    data: "Conditional GET · HTML / JSON-LD",
  },
  publish: {
    from: "collection",
    to: "catalog",
    both: false,
    label: "rename",
    data: "SHA-256 revision · file swap",
  },
  records: {
    from: "catalog",
    to: "api",
    both: false,
    label: "mtime · readFile",
    data: "Static JSON · API projection",
  },
} satisfies Record<string, Exchange>;
export type ExchangeId = keyof typeof exchanges;
export const exchangeIds = Object.keys(exchanges) as ExchangeId[];

// HTTP multiplexes several operations. Each trace binds the shared process
// edge to the two modules that actually participate in that call.
function binding(
  edge: ExchangeId,
  from: ComponentId,
  to: ComponentId,
  data: string = exchanges[edge].data,
) {
  return { edge, from, to, data, both: exchanges[edge].both };
}
export const bindings = {
  lifecycle: binding("lifecycle", "router", "worker"),
  speech: binding("speech", "mic", "room"),
  media: binding("media", "room", "worker"),
  inference: binding("inference", "worker", "inference"),
  matching: binding("matching", "ui", "planner"),
  local: binding("session", "mic", "router", "WS /api/mtl/realtime · PCM16 + planner events"),
  relay: binding("relay", "router", "inference"),
  grant: binding("session", "mic", "tokens", "POST /api/table/voice"),
  share: binding("session", "ui", "sessions", "PUT revision · GET event stream"),
  route: binding("session", "ui", "router", "POST /api/mtl/routes"),
  load: binding("session", "ui", "router", "GET /montreal-updates.json"),
  evidence: binding("session", "explorer", "router", "GET /api/mtl/knowledge"),
  lookup: binding("lookup", "router", "transit", "GraphQL · planConnection"),
  places: binding("lookup", "router", "places", "Google Places or SerpApi · HTTPS"),
  trace: binding("trace", "ui", "osrm"),
  pages: binding("pages", "web", "crawler"),
  publish: binding("publish", "publisher", "snapshot"),
  runLog: binding("publish", "publisher", "report", "Checks · history · pending items"),
  records: binding("records", "snapshot", "router"),
  report: binding("records", "report", "router", "GET /montreal-collection.json"),
};

type LocalLink = { from: ComponentId; to: ComponentId; data: string; both: boolean };
const internal: LocalLink[] = [
  { from: "mic", to: "ui", data: "Validated action · eligible dishes", both: true },
  { from: "ui", to: "explorer", data: "Branch ID + dish name", both: false },
  { from: "runner", to: "crawler", data: "HTTP pass", both: false },
  { from: "runner", to: "validation", data: "Reviewed import", both: false },
  { from: "crawler", to: "validation", data: "Parsed items · source locators", both: false },
  { from: "validation", to: "publisher", data: "Validated listings · review flags", both: false },
];
export const componentLinks: LocalLink[] = [...Object.values(bindings), ...internal];

export const current: Architecture<SystemId, ComponentId> = {
  systems,
  groups,
  components,
  exchanges,
  componentLinks,
  owner,
};

export type Step = {
  link: keyof typeof bindings;
  edge: ExchangeId;
  reverse: boolean;
  payload: string;
  title: string;
  detail: string;
  via: string;
};
export function endpoints({ edge, reverse }: Step) {
  const { from, to } = exchanges[edge];
  return reverse ? { from: to, to: from } : { from, to };
}
export function componentEndpoints({ link, reverse }: Step) {
  const { from, to } = bindings[link];
  return reverse ? { from: to, to: from } : { from, to };
}
export function direction(s: Step, detailed: boolean) {
  const a = endpoints(s),
    b = componentEndpoints(s);
  return detailed
    ? components[b.from].name + " → " + components[b.to].name
    : systems[a.from].name + " → " + systems[a.to].name;
}

function step(
  link: keyof typeof bindings,
  payload: string,
  title: string,
  via: string,
  detail: string,
  reverse = false,
): Step {
  return { link, edge: bindings[link].edge, payload, title, via, detail, reverse };
}
export const journeys = [
  {
    name: "Voice",
    steps: [
      step(
        "lifecycle",
        "spawn()",
        "WebRTC worker startup",
        "MONTREAL_AUTO_VOICE=1 · startLocalConcierge()",
        "This sequence covers room mode. Local voice uses Browser → Node WebSocket → LiveKit Inference and skips the room and worker.",
      ),
      step(
        "grant",
        "POST",
        "Request room access",
        "POST /api/table/voice?city=montreal",
        "Express checks the loopback origin, creates a room ID and requests agent dispatch.",
      ),
      step(
        "grant",
        "JWT",
        "Issue room grant",
        "{ url, token } · 5 min join TTL",
        "The token grants microphone publication and data access in one room.",
        true,
      ),
      step(
        "speech",
        "Audio",
        "Join the room",
        "WebRTC · microphone track",
        "LiveKit transports audio directly between room participants.",
      ),
      step(
        "media",
        "Track",
        "Subscribe to audio",
        "ctx.connect() · waitForParticipant()",
        "The worker waits for the browser participant before starting the conversation.",
      ),
      step(
        "inference",
        "Audio",
        "Stream the turn",
        "AgentSession · RealtimeModel | DuplexModel",
        "The agent supplies instructions and the readTable and updateTable tools.",
      ),
      step(
        "inference",
        "Tool call",
        "Propose a change",
        "updateTable({ budget: 6000, total: true })",
        "A $60 group cap is represented in integer CAD cents.",
        true,
      ),
      step(
        "media",
        "RPC",
        "Invoke the client tool",
        "performRpc({ method: 'mtl.table', payload })",
        "The agent addresses the browser participant in the room.",
        true,
      ),
      step(
        "speech",
        "Action",
        "Validate the edit",
        "isAgent · actionSchema.safeParse()",
        "The browser checks the participant and rejects invalid fields before changing state.",
        true,
      ),
      step(
        "matching",
        "Table",
        "Recompute eligibility",
        "rank(table, trips)",
        "Every guest needs a valid dish. An unknown price cannot satisfy the cap.",
      ),
      step(
        "matching",
        "Match[]",
        "Render the shortlist",
        "Match[] → venue + order + total",
        "The map renders eligible results from the same planner used for typed requests.",
        true,
      ),
      step(
        "speech",
        "Result",
        "Return the RPC result",
        "mtl.table → JSON",
        "The response carries eligible dishes and prices through the room.",
      ),
      step(
        "media",
        "Result",
        "Resume the agent",
        "performRpc() → JSON.parse()",
        "The worker receives the tool result. The guest retains control of confirmation.",
      ),
    ],
  },
  {
    name: "Shared state",
    steps: [
      step(
        "share",
        "POST",
        "Allocate a table",
        "POST /api/mtl/share → 201 { id }",
        "Validate Snapshot and create a revision-zero entry in the server Map. Capacity is 200 rooms.",
      ),
      step(
        "share",
        "SSE",
        "Stream initial state",
        "GET /api/mtl/share/:id · text/event-stream",
        "Each subscriber receives the current snapshot and revision. The server accepts up to 12 streams per room.",
        true,
      ),
      step(
        "share",
        "PUT",
        "Compare revisions",
        "PUT /api/mtl/share/:id ← { revision, snapshot }",
        "A stale revision returns HTTP 409 with authoritative state. A matching revision increments the counter.",
      ),
      step(
        "share",
        "SSE",
        "Broadcast commit",
        "data: { snapshot, revision }",
        "Only accepted edits fan out. The client ignores older revisions and buffers events during a write.",
        true,
      ),
      step(
        "matching",
        "Table",
        "Recompute locally",
        "rank(table)",
        "Each client derives a shortlist from its loaded menu. The shared snapshot excludes computed rankings.",
      ),
    ],
  },
  {
    name: "Routing",
    steps: [
      step(
        "matching",
        "IDs",
        "Shortlist branches",
        "rank(table) → Match[]",
        "Start with estimated travel times. Select at most six candidate branches.",
        true,
      ),
      step(
        "route",
        "JSON",
        "Request routes",
        "POST /api/mtl/routes",
        "The client debounces changes for 300 ms and sends origins, modes, branch IDs and arrival time.",
      ),
      step(
        "lookup",
        "GraphQL",
        "Request itineraries",
        "planConnection(first: 1) · 3.5 s timeout",
        "The server resolves coordinates and fans out up to 36 guest and branch pairs.",
      ),
      step(
        "lookup",
        "Path",
        "Decode geometry",
        "legs[].legGeometry.points → Point[]",
        "Successful responses supply trip duration and encoded geometry.",
        true,
      ),
      step(
        "route",
        "Trips",
        "Return partial results",
        "Promise.allSettled() → Trips",
        "Failed pairs keep estimates. Completed pairs replace them with calculated minutes and paths.",
        true,
      ),
      step(
        "matching",
        "Trips",
        "Re-rank",
        "rank(table, trips)",
        "The travel term is the longest trip plus 0.12 times the mean trip. Other weights cover preferences and catalog quality.",
      ),
      step(
        "trace",
        "OSRM",
        "Manual trace",
        "Browser → OSRM · HTTPS",
        "A separate guest action sends two coordinates and a mode directly to the street router.",
      ),
    ],
  },
  {
    name: "Ingestion",
    steps: [
      step(
        "pages",
        "HTML",
        "Fetch candidate data",
        "robots.txt · ETag · Last-Modified",
        "Approved pages feed the parser. New branches, changed PDFs and ambiguous price matches enter review.",
      ),
      step(
        "publish",
        "JSON",
        "Publish validated files",
        "Zod → SHA-256 → rename()",
        "A single writer swaps the update, catalog and report files separately. The report is written last.",
      ),
      step(
        "records",
        "readFile",
        "Reload on API access",
        "statSync().mtimeMs → applyUpdate()",
        "Express detects a changed file on the next API request. An invalid update leaves the previous catalog in memory.",
      ),
      step(
        "load",
        "JSON v1",
        "Load a browser snapshot",
        "GET /montreal-updates.json",
        "A new visit fetches the static file independently of the API projection. A rejected snapshot falls back to the bundled menu.",
        true,
      ),
      step(
        "matching",
        "Table",
        "Use the loaded menu",
        "rank(table)",
        "A visit uses one loaded menu until the page reloads.",
      ),
    ],
  },
  {
    name: "Evidence",
    steps: [
      step(
        "pages",
        "Source",
        "Capture evidence",
        "URL + locator + checked date",
        "A price and photo can have different publishers, branches and check dates.",
      ),
      step(
        "publish",
        "JSON",
        "Persist field evidence",
        "montreal-updates.json · v1",
        "The publisher preserves existing field dates and stores separate price and photo references.",
      ),
      step(
        "records",
        "readFile",
        "Project records",
        "knowledge() → Catalog v2",
        "The server joins branch and dish records to an index of sources.",
      ),
      step(
        "evidence",
        "JSON v2",
        "Expose the catalog",
        "GET /api/mtl/knowledge",
        "The knowledge explorer checks the API export and renders the local projection. Each field links back to its evidence.",
        true,
      ),
    ],
  },
  {
    name: "Realtime",
    steps: [
      step(
        "local",
        "PCM16",
        "Open the local voice channel",
        "WS /api/mtl/realtime?en · 24 kHz",
        "The browser connects to the same loopback origin. Local mode bypasses the WebRTC room and agent process.",
      ),
      step(
        "relay",
        "Audio",
        "Stream to Inference",
        "WSS /v1/realtime · create_response = false",
        "Node signs the inference grant and supplies the session instructions. The opening greeting disables tool calls.",
      ),
      step(
        "relay",
        "Text",
        "Receive the transcript",
        "input_audio_transcription.completed",
        "The relay associates the final transcript with the active speech turn.",
        true,
      ),
      step(
        "local",
        "heard",
        "Interpret a map request",
        "spokenMap(text, screen) → Action | undefined",
        "Unambiguous requests update the map locally. Open questions pass to the model.",
        true,
      ),
      step(
        "matching",
        "Table",
        "Apply dinner constraints",
        "rank(table, trips) → Match[]",
        "The same planner drives the highlighted map dishes and results list.",
      ),
      step(
        "local",
        "planned",
        "Acknowledge the turn",
        "planned { turn, outcome }",
        "The browser reports applied, empty or pass. The relay ignores acknowledgements for older turns.",
      ),
      step(
        "relay",
        "Reply",
        "Request speech",
        "response.create · fallback 1.8 s",
        "The model can acknowledge a filter briefly. A missing transcript or acknowledgement cannot stall the turn indefinitely.",
      ),
    ],
  },
];
