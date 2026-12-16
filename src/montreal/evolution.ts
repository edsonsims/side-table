import type { Architecture } from "./architecture";
import type { OriginalPart } from "./original";
import type { ComponentId } from "./diagram";

// Each path follows actual component links. The systems projection collapses
// only adjacent steps inside one system, preserving returns across boundaries.
export type Hop<C extends string> = [part: C, operation: string, incoming?: string];
type Comparison = {
  id: string;
  name: string;
  change: string;
  why: string;
  before: Hop<OriginalPart>[];
  after: Hop<ComponentId>[];
};

export const comparisons: Comparison[] = [
  {
    id: "overview",
    name: "Overview",
    change: "From directory to dining planner",
    why: "The original /businesses route still queries Postgres. Montréal serves a separate menu snapshot so the browser can rank meals locally.",
    before: [
      ["csv", "98 registered businesses"],
      ["collect", "Match listings and resolve WiFi and alcohol", "parseBusinessCsv()"],
      ["facts", "Store the latest answer per business", "upsertBusiness()"],
      ["read", "Read matching rows and aggregate counts", "SQL · count + groupBy + findMany"],
      ["handler", "Return a page and the full summary", "QueryResult"],
      ["client", "Render the filtered business directory", "GET /businesses · JSON"],
    ],
    after: [
      ["web", "Restaurant menus and food hall listings"],
      ["crawler", "Collect and validate branch menus", "HTTPS · HTML / JSON-LD"],
      ["validation", "Check identity, prices and sources", "Candidate records"],
      ["publisher", "Write versioned files", "Validated branches"],
      ["snapshot", "Keep a menu snapshot and source index", "SHA-256 · rename()"],
      ["router", "Serve the latest complete file", "Static file read"],
      ["ui", "Render the map and matching dishes", "GET /montreal-updates.json"],
    ],
  },
  {
    id: "filtering",
    name: "Filtering",
    change: "Filtering moves into the browser",
    why: "The directory sends each search to Postgres. Side Table reuses the loaded menu for voice, text and map input. An open tab keeps that menu until reload.",
    before: [
      ["client", "Select ZIP and alcohol availability"],
      [
        "handler",
        "Validate the request and query the directory",
        "GET /businesses?zip=94608&alcohol=yes",
      ],
      ["parse", "Combine filters and validate pagination", "parseQuery()"],
      ["handler", "Pass the normalized query to storage", "BusinessQuery"],
      ["read", "Use one predicate for rows and totals", "Repository.query()"],
      ["facts", "Filter business rows and current attributes", "WHERE · GROUP BY · LIMIT"],
    ],
    after: [
      ["ui", "Select vegetarian options and a burger"],
      ["planner", "Require an eligible order for every guest", "rank(table, trips)"],
      ["ui", "Highlight dishes in the map and results list", "Match[]"],
    ],
  },
  {
    id: "ingestion",
    name: "Collection",
    change: "A batch job still isolates provider failures",
    why: "The collector preserves existing rows on errors. The menu pipeline adds review for uncertain branches, PDFs and price changes before publishing each file.",
    before: [
      ["yelp", "Look up the business with Yelp first"],
      ["adapters", "Normalize the listing and consult the cache", "HTTPS · provider JSON"],
      ["match", "Check phone and name, then try name + ZIP", "PlaceProvider → Place[]"],
      ["resolve", "Resolve yes, no or unknown by confidence", "PlaceMatch"],
      ["collect", "Write the business and observations together", "EnrichedBusiness"],
      ["history", "Append evidence for this collection run", "Prisma · $transaction"],
    ],
    after: [
      ["web", "Read approved publisher pages"],
      ["crawler", "Fetch only changed pages where possible", "ETag · Last-Modified"],
      ["validation", "Check branch, item, price and field dates", "Parsed listings"],
      [
        "publisher",
        "Publish accepted records and flag ambiguities",
        "Validated listings + review flags",
      ],
      ["report", "Expose the run log and pending reviews", "montreal-collection.json"],
    ],
  },
  {
    id: "evidence",
    name: "Evidence",
    change: "Evidence narrows from a business fact to a dish field",
    why: "A price and a photo can come from different publishers. The explorer keeps their URLs and dates separate. The original API exposes the winning observation.",
    before: [
      ["facts", "Store source, strength and observation time"],
      ["read", "Compute staleness against the 30-day limit", "BusinessAttribute"],
      ["handler", "Serialize the current fact and evidence", "FactView"],
      ["client", "Show what supports a WiFi or alcohol claim", "GET /businesses"],
    ],
    after: [
      ["snapshot", "Keep independent price and photo references"],
      ["router", "Project the catalog with its source index", "applyUpdate() · knowledge()"],
      ["explorer", "Check the API and inspect a field locally", "GET /api/mtl/knowledge"],
    ],
  },
  {
    id: "voice",
    name: "Voice",
    change: "Speech becomes a map action",
    why: "PR #1 had a form only. Local Realtime sends the final transcript to the browser. The planner can apply a filter before the relay requests speech.",
    before: [
      ["client", "Enter a query in the browser form"],
      ["handler", "Validate the request and return stored data", "HTTP · GET /businesses"],
      ["client", "Display a page of results", "JSON · businesses + summary"],
    ],
    after: [
      ["inference", "Transcribe the guest’s request"],
      ["router", "Relay the final transcript for this turn", "WSS · /v1/realtime"],
      ["mic", "Recognize an unambiguous visual request", "WS · heard { turn, text }"],
      ["ui", "Apply the validated action to table state", "spokenMap() → Action"],
      ["planner", "Recompute eligible dishes", "rank(table, trips)"],
      ["ui", "Update matching pins and the results list", "Match[]"],
    ],
  },
  {
    id: "sharing",
    name: "Shared state",
    change: "A query becomes a shared dinner plan",
    why: "The original form had no shared state. Side Table rejects stale revisions with HTTP 409 and streams accepted edits. A server restart drops the in-memory invitations.",
    before: [
      ["client", "Choose filters for one request"],
      ["handler", "Read a stateless query", "GET /businesses"],
      ["client", "Display the result in the requesting tab", "QueryResult"],
    ],
    after: [
      ["ui", "Submit a guest’s edits and expected revision"],
      ["sessions", "Accept a matching revision and increment it", "PUT /api/mtl/share/:id"],
      ["ui", "Receive the committed snapshot in each tab", "SSE · revision + snapshot"],
      ["planner", "Rank again against each client’s menu", "rank(table)"],
    ],
  },
  {
    id: "routing",
    name: "Routing",
    change: "From ZIP counts to travel times",
    why: "The directory counts registrations by ZIP. Montréal scores travel from each guest to a branch. Failed route lookups leave the original estimates in place.",
    before: [
      ["csv", "Read the registered ZIP, even if a listing moved"],
      ["collect", "Keep the provider ZIP in a separate field", "parseBusinessCsv()"],
      ["facts", "Index the business by name and registered ZIP", "upsertBusiness()"],
      ["read", "Count matches within the requested ZIP", "WHERE zipCode IN (…)"],
    ],
    after: [
      ["planner", "Shortlist up to six destinations"],
      ["ui", "Pair each guest’s origin with each branch", "Match[]"],
      ["router", "Resolve coordinates and fan out requests", "POST /api/mtl/routes"],
      ["transit", "Calculate one itinerary per pair", "GraphQL · planConnection"],
      ["router", "Keep successful times and paths", "legGeometry · duration"],
      ["ui", "Merge calculated trips with estimates", "Trips"],
      ["planner", "Re-rank against the longest and mean trip", "rank(table, trips)"],
    ],
  },
];

export function projectPath<S extends string, C extends string>(
  model: Architecture<S, C>,
  path: Hop<C>[],
  detailed: boolean,
) {
  return path.flatMap(([part, operation, via], i) => {
    const id = model.owner(part);
    if (!detailed && i > 0 && model.owner(path[i - 1][0]) === id) return [];
    const boundary = model.groups.find((group) => group.members.includes(id))!;
    const entry = detailed ? model.components[part] : model.systems[id];
    return [{ id, part, operation, via, boundary, entry }];
  });
}

export const topology = {
  id: "topology",
  name: "Full topology",
  before: null,
  after: null,
  change: "Runtime boundaries",
  why: "The original directory and Montréal share the Express process. The Montréal map ranks dishes in the client. LiveKit and routing are optional.",
};
export const topics = [comparisons[0], topology, ...comparisons.slice(1)];

export function svgFile(
  version: "original" | "current" | "compare",
  detailed: boolean,
  flow: Comparison | typeof topology,
) {
  const suffix = detailed ? "components" : "architecture";
  if (version === "compare") return "architecture/evolution-" + flow.id + "-" + suffix + ".svg";
  return (version === "original" ? "bounty-hunter-" : "side-table-") + suffix + ".svg";
}
