// Runtime descriptions and component contracts are shared by the inspector and both exports.
export type Design = {
  name: string;
  tech: string;
  contract: string;
  role: string;
  why: string;
  limit: string;
  file: string;
};

export const components = {
  ui: {
    name: "Map & menu UI",
    tech: "React 19 · MapLibre GL",
    contract: "Snapshot + Match[] → venue.id + dish.name",
    role: "MapLibre renders OpenFreeMap vector tiles in WebGL. Each camera move projects venue and guest coordinates into CSS pixels for collision checks against dish photos, labels and controls.",
    why: "Camera state stays local. Panning preserves the shared table and scoring. Branch IDs keep counter menus distinct at one address.",
    limit:
      "Building heights depend on tile data. Lights are illustrative. When tiles or WebGL fail, the local SVG and Canvas map uses the same catalog coordinates.",
    file: "montreal/Map.tsx · montreal/MapShowcase.tsx · montreal/MatchList.tsx · montreal/useStreets.ts · montreal/streets.ts · montreal/districtCamera.ts · montreal/clusters.ts · montreal/Tasting.tsx",
  },
  mic: {
    name: "Voice adapter",
    tech: "Web Audio · LiveKit JS",
    contract: "PCM16 24 kHz · tool or mtl.table → actionSchema.safeParse()",
    role: "Local voice sends audio through a same-origin WebSocket. A final transcript can update filters and return a planner acknowledgement before speech. Room mode publishes a track and accepts RPCs from the agent.",
    why: "Validating the caller and payload at the client keeps malformed tool calls out of table state.",
    limit:
      "The live room requires microphone access and a connected agent. Text entry remains available.",
    file: "montreal/live.ts · montreal/realtime.ts · src/montreal/spokenMap.ts · public/voice/capture.js · src/montreal/session.ts",
  },
  explorer: {
    name: "Knowledge explorer",
    tech: "Record ID · field trace",
    contract: "branch ID + dish name → field → source ID",
    role: "Resolves each displayed field against the local catalog and its source index.",
    why: "A price, photograph and ingredient description can come from three different publishers.",
    limit: "A source link documents a checked claim. Publisher pages can change after collection.",
    file: "montreal/Knowledge.tsx · src/montreal/trace.ts",
  },
  planner: {
    name: "TypeScript planner",
    tech: "rank() · atVenue()",
    contract: "rank(Table, Trips?, selection?) → Match[]",
    role: "Filters per guest by reviewed diets, menu signals, CAD caps and street or station. Scores eligible orders by travel time, proximity and evidence quality.",
    why: "Running one deterministic function locally gives voice, map and menu the same constraints without a network round trip.",
    limit:
      "Ranking scans the loaded catalog on the browser thread. A dish with no price fails a spending cap.",
    file: "src/montreal/planner.ts · src/montreal/insights.ts",
  },
  room: {
    name: "Room SFU",
    tech: "WebRTC",
    contract: "SRTP audio · mtl.table RPC · mtl.voice text",
    role: "The LiveKit selective forwarding unit connects the browser and agent in a room scoped to one voice session.",
    why: "Media and tool calls share participant identity. Express stays out of the audio path.",
    limit: "The room allows two participants. A shared dinner invite uses a separate HTTP session.",
    file: "src/voice.ts · montreal/live.ts",
  },
  inference: {
    name: "Inference",
    tech: "Realtime",
    contract: "WSS /v1/realtime · AgentSession in room mode",
    role: "Defaults to OpenAI GPT Realtime 2.1 mini via LiveKit Inference. Speech turns produce structured readTable and updateTable calls.",
    why: "The agent can change speech models without changing the menu rules or the browser protocol.",
    limit:
      "Model latency and availability depend on the provider. The planner computes prices and eligibility.",
    file: "src/montreal/concierge.ts · src/montreal/realtime.ts · scripts/montreal-agent.mjs",
  },
  worker: {
    name: "Voice agent",
    tech: "LiveKit Agents SDK",
    contract: "readTable() / updateTable() → mtl.table",
    role: "Joins the room, runs the model session and translates tool calls into browser RPCs.",
    why: "Reading the active table on demand keeps the agent aligned with touch edits without maintaining a second copy.",
    limit: "The worker needs the browser participant to answer. Only a guest can confirm the plan.",
    file: "scripts/montreal-agent.mjs · src/montreal/worker.ts",
  },
  router: {
    name: "Express host",
    tech: "HTTP · Zod · static files",
    contract: "GET /api/mtl/knowledge → Catalog v2",
    role: "Serves the browser bundle, reloads snapshots and proxies provider requests. Local mode relays /api/mtl/realtime to LiveKit Inference. WebRTC mode can spawn a voice worker.",
    why: "One origin serves the UI and API while provider credentials remain on the server.",
    limit:
      "Catalog reload depends on local file modification time. Multiple hosts would need coordinated publication.",
    file: "src/server.ts · src/montreal/api.ts · src/montreal/realtime.ts",
  },
  tokens: {
    name: "JWT issuer",
    tech: "Room grants · 5 min TTL",
    contract: "POST /api/table/voice?city=montreal → { url, token }",
    role: "Creates a room ID, signs a microphone-scoped grant and requests agent dispatch.",
    why: "A short-lived room token lets the browser join without the signing secret.",
    limit:
      "Issuance requires a same-origin loopback request. The five-minute TTL governs joining the room.",
    file: "src/voice.ts",
  },
  sessions: {
    name: "Shared table store",
    tech: "Map · revision · SSE",
    contract: "PUT /api/mtl/share/:id ← { revision, snapshot }",
    role: "Checks the expected revision, increments it and streams the accepted snapshot to subscribers. A stale write returns 409 with current state.",
    why: "Optimistic updates prevent silent overwrites. Server-sent events fit one-way notifications while edits stay ordinary HTTP requests.",
    limit:
      "One process holds up to 200 rooms and 12 streams per room. Invitations expire after two hours or a restart.",
    file: "src/montreal/api.ts · montreal/live.ts",
  },
  transit: {
    name: "OpenTripPlanner",
    tech: "GraphQL · planConnection",
    contract: "POST /api/mtl/routes → Trips",
    role: "Express resolves origins and branch IDs and requests one itinerary per guest and destination pair.",
    why: "Shortlisting locally first bounds route requests to six guests × six branches.",
    limit:
      "Each provider call times out after 3.5 seconds. Missing routes keep their estimated durations.",
    file: "src/montreal/api.ts · montreal/main.tsx",
  },
  places: {
    name: "Place lookup",
    tech: "Google Places · SerpApi",
    contract: "GET /api/mtl/places/:venue → PlaceInfo",
    role: "Uses a configured Google place ID or checks a search result against branch identity.",
    why: "Keeping provider results separate preserves the source and check date of each catalog field.",
    limit:
      "Availability depends on configuration. An ambiguous search result can leave the branch unverified.",
    file: "src/montreal/places.ts · src/montreal/api.ts",
  },
  osrm: {
    name: "OSRM",
    tech: "Direct browser request",
    contract: "origin + destination + mode → Route",
    role: "Calculates a manual street trace for the selected guest directly from the browser.",
    why: "An explicit trace can work without deploying an OpenTripPlanner server.",
    limit: "The external router receives the coordinates. Transit planning uses OpenTripPlanner.",
    file: "montreal/streetRoute.ts",
  },
  web: {
    name: "Public sources",
    tech: "HTML · JSON-LD · OSM",
    contract: "HTTPS → pages, listings, links and coordinates",
    role: "Restaurant and food hall pages provide menu evidence. OpenStreetMap supplies candidate locations.",
    why: "Keeping publisher URLs and item locators lets reviewers distinguish a branch menu from delivery listings.",
    limit:
      "A gallery cannot establish dish identity. PDF changes and uncertain matches require review.",
    file: "src/montreal/crawler.ts · src/montreal/downtown.json",
  },
  runner: {
    name: "Batch runner",
    tech: "CLI · exclusive file lock",
    contract: "npm run crawl:montreal [-- --import <file>]",
    role: "Runs an HTTP pass or imports reviewed branches. An exclusive lock prevents overlapping local writers.",
    why: "Collection can be scheduled independently of API uptime and request latency.",
    limit: "The lock is local. A completed command can still have zero successful HTTP checks.",
    file: "scripts/crawl-montreal.cjs",
  },
  crawler: {
    name: "Menu crawler",
    tech: "ETag · Last-Modified",
    contract: "GET /robots.txt → conditional HTTPS GET",
    role: "Queries a Centre-ville polygon via Overpass. Checks approved menu pages, flags PDF changes, diet claims and source-linked feedback for review.",
    why: "Per-host pacing and conditional requests reduce publisher traffic and allow reuse of cached parsing results.",
    limit: "A blocked host can affect multiple menus. The last validated data remains available.",
    file: "src/montreal/crawler.ts · scripts/crawl-montreal.cjs",
  },
  validation: {
    name: "Record validation",
    tech: "Zod · identity checks",
    contract: "candidate + previous branch → update | review",
    role: "Checks branch identity, dish names, field dates and integer-cent prices before publication.",
    why: "Routing ambiguous matches and price changes above 35% to review limits silent data corruption.",
    limit:
      "Schema checks cannot establish whether a menu claim is true. A reviewer must inspect the publisher.",
    file: "src/montreal/collection.ts · src/montreal/crawler.ts",
  },
  publisher: {
    name: "Snapshot publisher",
    tech: "SHA-256 · rename",
    contract: "branches → updates v1 + catalog v2 + report v1",
    role: "Hashes the normalized listings and renames each temporary file into place. The run report is written last.",
    why: "Each reader sees a complete JSON file even during publication.",
    limit:
      "Atomicity is per file. A crash between renames can leave different revisions across artifacts.",
    file: "scripts/crawl-montreal.cjs",
  },
  snapshot: {
    name: "Menu catalog",
    tech: "JSON v1 → catalog v2",
    contract: "GET /montreal-updates.json → applyUpdate()",
    role: "The browser and Express project validated branches into dishes and field-level evidence. The v2 export adds a reverse source index.",
    why: "A static snapshot supports offline seed data and keeps the crawler off the dinner request path.",
    limit:
      "The browser loads once per visit. Express checks file timestamps on API requests, so an open tab can lag a publication.",
    file: "src/montreal/catalog.ts · src/montreal/knowledge.ts",
  },
  report: {
    name: "Review queue",
    tech: "Run log · candidates",
    contract: "GET /montreal-collection.json → checks + history + queue",
    role: "Exposes HTTP outcomes and pending items separately from accepted menu records.",
    why: "Recording reviewed imports and HTTP checks independently prevents a manual update from masking network failures.",
    limit:
      "The public report retains up to 30 runs and 1,000 pending items. It is a bounded operational view.",
    file: "scripts/crawl-montreal.cjs · montreal/Collection.tsx",
  },
} satisfies Record<string, Design>;
export type ComponentId = keyof typeof components;
