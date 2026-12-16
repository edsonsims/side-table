// PR #1 as submitted. The live server also mounts other routes, which did not exist here.
import { AppWindow, Database, FileSpreadsheet, Network, Server, Workflow } from "lucide-react";
import type { Architecture, Boundary, Link } from "./architecture";
import type { Design } from "./diagram";

const repo = "https://github.com/numa-interviews/code_challenge_edsonsims";
export const submission = {
  pr: repo + "/pull/1",
  commit: "e80845630e5cf55830b6c98bfc94c0d5df1ec6ca",
};
export const originalSource = (path: string) =>
  repo + "/blob/" + submission.commit + "/code_challenge_bounty_hunter/" + path;

const components = {
  csv: {
    name: "Business CSV",
    tech: "98 rows · name, phone, ZIP",
    contract: "business_list.csv → CsvRow[]",
    role: "Supplies the 98 registered businesses. The registered ZIP remains separate from the provider’s location.",
    why: "The directory must count every supplied business even if a listing has moved or cannot be matched.",
    limit: "A phone number may have been reassigned. It needs a second identity signal.",
    file: "business_list.csv",
  },
  client: {
    name: "Filter form",
    tech: "HTML · JavaScript · fetch",
    contract: "GET /businesses?zip=94608&alcohol=yes",
    role: "Serializes filters and renders the returned page, total and WiFi and alcohol summaries.",
    why: "Browser and command-line clients can ask all four questions through one endpoint.",
    limit: "Every new filter combination needs a server request. No shared session or voice input.",
    file: "public/index.html",
  },
  yelp: {
    name: "Yelp Places",
    tech: "Phone · name · details",
    contract: "YelpProvider → Place[]",
    role: "The first configured provider supplies business identity, address, categories and any available attributes.",
    why: "An exact phone can narrow the candidate set before name comparison.",
    limit: "Missing plan-dependent attributes leave gaps in WiFi and alcohol coverage.",
    file: "src/providers/yelp.ts",
  },
  serp: {
    name: "Google Maps via SerpApi",
    tech: "Name + ZIP · local results",
    contract: "SerpApiProvider → Place[]",
    role: "The second provider looks up rows that still lack an address or a fact. Types and amenities can supply positive evidence.",
    why: "A second source increases coverage without changing the matching policy.",
    limit: "Requests are quota-limited. A missing amenity cannot prove a negative.",
    file: "src/providers/serpapi.ts",
  },
  collect: {
    name: "Collector CLI",
    tech: "Node.js · one-shot",
    contract: "parseBusinessCsv() → enrichRow() → upsertBusiness()",
    role: "Starts a run, parses rows and wires Yelp before SerpApi. With no provider keys it imports the CSV alone.",
    why: "Batch collection keeps credentialed requests and provider latency out of interactive queries.",
    limit:
      "Rows run sequentially. If a lookup errors, ensureRow() protects a previous result from a partial overwrite.",
    file: "src/collect.ts · src/core/normalize.ts",
  },
  match: {
    name: "Identity matcher",
    tech: "Phone + name · ZIP fallback",
    contract: "findPlace(row, provider) → PlaceMatch | null",
    role: "Requires name agreement of at least 0.5 with a matching phone. Name and ZIP search without phone agreement requires 0.85.",
    why: "Shared thresholds stop adapters from silently applying different identity rules.",
    limit: "These are heuristics. Provider precedence determines the first matched identity.",
    file: "src/core/enrich.ts · src/core/normalize.ts",
  },
  adapters: {
    name: "Provider adapters",
    tech: "PlaceProvider · ResponseCache",
    contract: "searchByPhone() · searchByName() · details()",
    role: "Yelp and SerpApi adapters implement PlaceProvider. They translate raw responses into a common Place and reuse cached responses.",
    why: "A source can change its payload without leaking its schema into core rules.",
    limit: "Each adapter owns its extraction rules and must track provider changes.",
    file: "src/core/ports.ts · src/providers/yelp.ts · src/providers/serpapi.ts",
  },
  resolve: {
    name: "Fact resolver",
    tech: "yes | no | unknown",
    contract: "observe() → Observation[] → resolve()",
    role: "Multiplies signal reliability by identity confidence. Agreement reinforces support and disagreement discounts the winning value.",
    why: "Missing evidence stays unknown. Every resolved fact keeps its source and observation time.",
    limit:
      "Confidence combines observations from this run. Correlated sources can overstate support.",
    file: "src/core/facts.ts · src/core/enrich.ts",
  },
  handler: {
    name: "Express routes",
    tech: "Express 5 · HTTP",
    contract: "GET /health · GET /businesses",
    role: "Serves the static browser client and handles query responses. Invalid filters return HTTP 400.",
    why: "All four questions share one JSON representation.",
    limit: "The health check confirms the process responds. It does not measure data freshness.",
    file: "src/server.ts",
  },
  parse: {
    name: "Query parser",
    tech: "Filters · pagination",
    contract: "parseQuery(params) → BusinessQuery | { error }",
    role: "Validates parameters. Values within a filter combine with OR and different filters combine with AND.",
    why: "Rejecting unknown parameters prevents silent overcounts from mistyped filters.",
    limit: "The query vocabulary is limited to the fields in BusinessQuery.",
    file: "src/core/query.ts · src/core/ports.ts",
  },
  read: {
    name: "Prisma repository",
    tech: "Repository.query()",
    contract: "count + groupBy + findMany → QueryResult",
    role: "Builds one predicate and runs three reads in parallel. Summaries cover every match and pagination applies to rows only.",
    why: "Filtering and aggregation run near the stored data. No provider calls block the read.",
    limit: "The reads share a predicate but do not run inside a single snapshot transaction.",
    file: "src/storage/prisma.ts · src/core/query.ts",
  },
  facts: {
    name: "Current facts",
    tech: "Business · BusinessAttribute",
    contract: "UNIQUE(name, zipCode) · (businessId, name)",
    role: "Upserts identity and the current answer for each attribute. Unknown observations preserve earlier known values.",
    why: "A stable key lets collection repeat without duplicating directory rows.",
    limit: "An old answer can persist. The API flags evidence older than 30 days as stale.",
    file: "prisma/schema.prisma · src/storage/prisma.ts",
  },
  history: {
    name: "Observation history",
    tech: "CollectionRun · FactObservation",
    contract: "runId + businessId + provider + observedAt",
    role: "Appends source observations alongside current fact writes and keeps run statistics.",
    why: "Evidence remains auditable even when the current answer changes.",
    limit: "Historical observations require SQL access. The directory returns current facts.",
    file: "prisma/schema.prisma · src/storage/prisma.ts",
  },
  cache: {
    name: "Response cache",
    tech: "ApiCache · 30 days",
    contract: "key → { status, payload, fetchedAt }",
    role: "Stores provider responses by request key. Adapters can reuse fresh data on subsequent runs.",
    why: "Repeated collection avoids unnecessary API usage and preserves the original fetch time.",
    limit: "Age is evaluated during collection. A stale read alone does not refresh the response.",
    file: "src/storage/prisma.ts · src/core/facts.ts",
  },
} satisfies Record<string, Design>;

export type OriginalPart = keyof typeof components;
function group(parts: OriginalPart[], design: Design = components[parts[0]]) {
  return { ...design, parts };
}

const systems = {
  input: group(["csv"]),
  browser: group(["client"], {
    ...components.client,
    name: "Directory UI",
    tech: "HTML form · JSON results",
  }),
  sources: group(["yelp", "serp"], {
    ...components.adapters,
    name: "Places APIs",
    tech: "Yelp · SerpApi",
    contract: "HTTPS → provider JSON",
    role: "Yelp supplies the first lookup. Google Maps via SerpApi can fill remaining gaps.",
    why: "Complementary business listings can support a fact missing from one source.",
    limit: "Plan and quota constraints can leave both providers without evidence.",
  }),
  batch: group(["collect", "adapters", "match", "resolve"], {
    ...components.collect,
    name: "Batch collector",
    tech: "Match · resolve · upsert",
    file: "src/collect.ts · src/core/enrich.ts · src/core/facts.ts",
  }),
  server: group(["handler", "parse", "read"], {
    ...components.handler,
    name: "Directory API",
    tech: "Express · Prisma · :3000",
    contract: "GET /businesses → { query, count, summary, businesses }",
    role: "Validates a filter set and queries Postgres for counts, summaries and a page of business records.",
    why: "Serving stored answers isolates the API from provider errors and quota limits.",
    limit: "Results can only be as fresh as the last successful collection.",
    file: "src/server.ts · src/core/query.ts · src/storage/prisma.ts",
  }),
  store: group(["facts", "history", "cache"], {
    ...components.facts,
    name: "Business directory",
    tech: "Facts · history · cache",
    contract: "prisma db push → PostgreSQL 16",
    role: "The Compose schema job prepares five tables. Collector transactions upsert current facts and append observations. The API reads current answers.",
    why: "Transactions tie each fact update to the underlying evidence.",
    limit: "The proof of concept applies the schema directly without a migration history.",
    file: "prisma/schema.prisma · docker-compose.yml · src/storage/prisma.ts",
  }),
};
export type OriginalSystem = keyof typeof systems;
const groups: Boundary<OriginalSystem>[] = [
  { id: "input", name: "Input file", icon: FileSpreadsheet, members: ["input"], color: "#efbc95" },
  { id: "batch", name: "Node.js batch", icon: Workflow, members: ["batch"], color: "#ffbf86" },
  {
    id: "sources",
    name: "External APIs",
    icon: Network,
    members: ["sources"],
    color: "#a8cced",
    external: true,
  },
  {
    id: "browser",
    name: "Client browser",
    icon: AppWindow,
    members: ["browser"],
    color: "#88e4cc",
  },
  { id: "server", name: "Node.js server", icon: Server, members: ["server"], color: "#b6bfff" },
  { id: "store", name: "PostgreSQL 16", icon: Database, members: ["store"], color: "#ffbf86" },
];

const exchanges = {
  rows: {
    from: "input",
    to: "batch",
    both: false,
    label: "CSV",
    data: "name · phone · registered ZIP",
  },
  enrich: {
    from: "batch",
    to: "sources",
    both: true,
    label: "HTTPS",
    data: "Yelp first · SerpApi for gaps",
  },
  persist: {
    from: "batch",
    to: "store",
    both: true,
    label: "Prisma · write + cache",
    data: "Upsert facts · append observations · read/write cache",
  },
  request: {
    from: "browser",
    to: "server",
    both: true,
    label: "HTTP",
    data: "GET /businesses · JSON",
  },
  query: {
    from: "server",
    to: "store",
    both: true,
    label: "SQL",
    data: "count · groupBy · findMany",
  },
} as const;

export type OriginalEdge = keyof typeof exchanges;
const componentLinks: (Link<OriginalPart> & { edge?: OriginalEdge })[] = [
  { edge: "rows", from: "csv", to: "collect", both: false, data: "parseBusinessCsv()" },
  { from: "collect", to: "match", both: false, data: "enrichRow()" },
  { from: "match", to: "adapters", both: true, data: "PlaceProvider · normalized Place" },
  { edge: "enrich", from: "adapters", to: "yelp", both: true, data: "Search + details" },
  { edge: "enrich", from: "adapters", to: "serp", both: true, data: "Name + ZIP" },
  { edge: "persist", from: "adapters", to: "cache", both: true, data: "ResponseCache.get / set" },
  { from: "match", to: "resolve", both: false, data: "PlaceMatch · confidence" },
  { from: "resolve", to: "collect", both: false, data: "EnrichedBusiness" },
  {
    edge: "persist",
    from: "collect",
    to: "facts",
    both: false,
    data: "PrismaRepository.upsertBusiness",
  },
  {
    edge: "persist",
    from: "collect",
    to: "history",
    both: false,
    data: "Run statistics · observations",
  },
  {
    edge: "request",
    from: "client",
    to: "handler",
    both: true,
    data: "GET /businesses · QueryResult",
  },
  { from: "handler", to: "parse", both: true, data: "parseQuery()" },
  { from: "handler", to: "read", both: true, data: "Repository.query()" },
  { edge: "query", from: "read", to: "facts", both: true, data: "WHERE · GROUP BY · LIMIT" },
];
const ids = Object.keys(systems) as OriginalSystem[];
export const original: Architecture<OriginalSystem, OriginalPart> = {
  components,
  systems,
  groups,
  exchanges,
  componentLinks,
  owner: (part) => ids.find((id) => systems[id].parts.includes(part))!,
};
