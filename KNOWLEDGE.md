# Side Table · Where a recommendation comes from

A menu entry represents **one dish at one restaurant address**. The same dish at another branch gets its own record. A menu, product listing or photograph can support several records. The catalog keeps those relationships in both directions.

[Open the knowledge base](http://127.0.0.1:4173/knowledge/) · [Explore the architecture](http://127.0.0.1:4173/architecture/) · [Inspect the JSON snapshot](http://127.0.0.1:4173/montreal-catalog.json)

## Architecture evolution

[PR #1](https://github.com/numa-interviews/code_challenge_edsonsims/pull/1) submitted the [Bounty Hunter design at e808456](https://github.com/numa-interviews/code_challenge_edsonsims/blob/e80845630e5cf55830b6c98bfc94c0d5df1ec6ca/code_challenge_bounty_hunter/ARCHITECTURE.md). The original collector enriches 98 businesses. The comparison diagrams preserve that history. This repository runs the Montréal catalog and ranks meals in the browser. Links into the original submission require access to that separate repository.

| Level      | Submitted PR                                                 | Side by side                                                                                                                                       | Montréal                                                 |
| ---------- | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Systems    | [Original boundaries](public/bounty-hunter-architecture.svg) | [Both topologies](public/architecture/evolution-topology-architecture.svg) · [Data paths](public/architecture/evolution-overview-architecture.svg) | [Current boundaries](public/side-table-architecture.svg) |
| Components | [Original modules](public/bounty-hunter-components.svg)      | [Both topologies](public/architecture/evolution-topology-components.svg) · [Data paths](public/architecture/evolution-overview-components.svg)     | [Current modules](public/side-table-components.svg)      |

For a walkthrough, start with [Full topology](http://127.0.0.1:4173/architecture/?version=compare&flow=topology). **Filtering** follows one ZIP query down to SQL and a vegetarian burger request through `rank()`. Switch to **Components** to see the actual modules. **Evidence** compares the original confidence and freshness model with field-specific sources for prices and photos. **Voice** shows how a transcript becomes a map edit. Select any node to inspect the corresponding version. The PR inspector links to files at the submitted commit.

### Compare a feature across both designs

Each diagram shows the original directory on the left and Side Table on the right. The systems view follows requests across services. The component view follows the code that handles each step.

| Feature      | Systems                                                             | Components                                                           | Follow the changes                               |
| ------------ | ------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------ |
| Filtering    | [Systems](public/architecture/evolution-filtering-architecture.svg) | [Components](public/architecture/evolution-filtering-components.svg) | How a budget or cuisine changes the map          |
| Voice        | [Systems](public/architecture/evolution-voice-architecture.svg)     | [Components](public/architecture/evolution-voice-components.svg)     | How a spoken request changes the visible results |
| Shared plans | [Systems](public/architecture/evolution-sharing-architecture.svg)   | [Components](public/architecture/evolution-sharing-components.svg)   | How two guests edit the same dinner plan         |
| Routing      | [Systems](public/architecture/evolution-routing-architecture.svg)   | [Components](public/architecture/evolution-routing-components.svg)   | How travel times affect a shortlist              |
| Collection   | [Systems](public/architecture/evolution-ingestion-architecture.svg) | [Components](public/architecture/evolution-ingestion-components.svg) | How the crawler checks and publishes a menu      |
| Evidence     | [Systems](public/architecture/evolution-evidence-architecture.svg)  | [Components](public/architecture/evolution-evidence-components.svg)  | How to trace a price or photograph to its source |

## System architecture

The browser owns the active dinner state and computes meal eligibility. Express coordinates access and shared edits. Local voice connects to LiveKit Inference through a WebSocket relay in Node. Room mode uses a separate agent worker. A batch job publishes menu snapshots independently, so a dinner can continue when a publisher is unavailable.

![Side Table runtimes and interfaces](public/side-table-architecture.svg)

**Systems** groups code by execution environment. **Components** expands those boundaries into [20 components](public/side-table-components.svg). Selecting a component shows its contract, purpose, rationale, trade-off, neighboring components and source files. Switch levels during a trace to keep the same operation in view. The traces are worked examples. **Collection runs** reports observed checks and pending reviews.

### Design decisions

| Boundary       | Decision and rationale                                                                                                                                       | Cost or failure behavior                                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Client browser | React owns a single table snapshot. The TypeScript planner runs in the same JavaScript context, so both a click and an agent edit call the same local rules. | Ranking scans the loaded menu. Larger catalogs could justify an index or a Web Worker.                                                |
| LiveKit Cloud  | A room transports microphone tracks and table RPCs between two participants. The worker uses LiveKit Inference for speech turns.                             | Media depends on the network. If voice fails, the guest can still edit the table directly.                                            |
| Node.js worker | The agent reads the browser’s current table on demand. A local launch can spawn the worker, or it can run separately.                                        | Tool calls need a connected browser. The agent cannot confirm the dinner on the guest’s behalf.                                       |
| Node.js server | Express issues a short-lived room grant, proxies protected lookups and accepts revision-checked edits. SSE broadcasts each accepted snapshot.                | Shared state lives in one process. Restarting it drops invitations. Each room has a two-hour lifetime.                                |
| External APIs  | OpenTripPlanner checks shortlisted journeys. Place checks use configured IDs or branch matching. A manual street trace goes directly to OSRM.                | Missing trips retain estimates. A manual request sends coordinates to the router. Live results stay separate from published evidence. |
| Public web     | Publisher URLs and item locators preserve a separate evidence trail for descriptions, prices and photography.                                                | A changed PDF or uncertain match must wait for review.                                                                                |
| Node.js batch  | A single writer validates crawls and reviewed imports using the same branch schema.                                                                          | New records depend on successful checks. HTTP failures and reviewed changes have separate counters.                                   |
| File system    | File replacement lets the browser load a complete v1 snapshot and Express project the v2 catalog without a database round trip.                              | Each rename is atomic independently. The browser pins a menu per visit. Express checks file modification time on API requests.        |

### System design walkthrough

1. **Realtime** follows a local turn. Node relays the final transcript to the client. For a clear map request, the browser applies the filter and replies with a turn ID and an outcome. The relay then requests speech. A 1.8-second fallback prevents a missing acknowledgement from blocking the turn.
2. **Voice** covers room mode and starts with optional worker startup and room authorization. The browser exchanges audio with the LiveKit room. The worker calls `mtl.table` through the room. The browser checks the caller and validates the edit before `rank()` computes the result. A $60 cap travels as 6,000 CAD cents. The model never calculates the subtotal.
3. **Shared state** shows the write path. Two guests read revision 4. The first valid edit advances the room to revision 5 and generates an SSE event. The second write at revision 4 returns HTTP 409 with the current snapshot. There is no implicit merge.
4. **Routing** starts with estimated trips, then queries at most six guests × six shortlisted branches. The server settles requests independently with a 3.5-second timeout per provider call. The travel term combines the longest journey with 12% of the mean journey time.
5. **Ingestion** follows conditional requests, validation, publication and the two independent read paths. A failed fetch preserves prior menu data. See [collection and publication](CRAWLER.md) for the review procedure.
6. **Evidence** follows a published field through the source index to the knowledge explorer. A dish photo, menu price and delivery listing can have different origins and dates.

### Scaling constraints

The current server accepts up to 200 shared rooms and 12 SSE subscribers per room. Before adding replicas, move the authoritative snapshot, revision check and expiration to a shared store with atomic conditional writes. Distribute accepted revisions to the replicas holding subscriber connections. A reconnect should read the latest snapshot before consuming later events. For multi-host publication, store immutable artifacts under a revision and advance a single manifest only once every file is present. These are proposed changes.

Menu eligibility is computed in the browser. Both typing and browser dictation go through the active restaurant’s request handler. The LiveKit agent can request a menu change or highlight a dish through a validated table call. `atVenue` checks every alternative with the shared planner, including the other guests’ meals and any group cap. A highlighted dish stays a preview until confirmation.

Restaurant artwork is attributed separately from food photography. Tsukuyomi and LOV use local lettering. All marks fall back to lettering when an asset is unavailable. The brand evidence and dish photo evidence have separate fields. A plate without a matched photo uses a type or utensil treatment.

## A one-minute architecture demo

1. Start with [Poutine portugaise](http://127.0.0.1:4173/knowledge/?record=poule/Poutine%20portugaise&trace=photo). **Photo** leads to the article and credited image. **Menu price** leads to Ma Poule Mouillée and the stored amount in CAD cents. **Instagram post** identifies the reel and its author. These three pieces of evidence answer different questions.
2. Open [Dragon Sandwich](http://127.0.0.1:4173/knowledge/?record=aux/Dragon%20Sandwich&trace=photo). Compare the bilingual product listing with **Menu item**. The delivery platform supplied the image. The restaurant PDF supplied the menu information.
3. Open [Aloo Gobi](http://127.0.0.1:4173/knowledge/?record=rosa/Aloo%20Gobi&trace=price). The price is unknown and the image comes from another branch. A budget cap excludes the dish. The app can still show the photo and identify the pictured location.
4. In **Sources**, search for `tsukuyomi.ca/menu` and select it. You now have the 28 records across two locations that depend on this menu. Pick a dish and open **JSON** to see the underlying fields.

5. In **Architecture → Collection runs → Review queue**, choose **Inspect evidence** for Ibéricos. Compare the photographed label with page three of the linked menu. The original claim remains traceable even when the planner withholds a dietary tag.

Expand **Inspect field values** to see types, values and collection methods. Select any row to trace its origin. The chain icon copies the selected record and trace field. **Export JSON** downloads the whole catalog. The catalog excludes guest notes, account credentials, table invitations and voice transcripts. The Map button returns to the dinner plan. Older links using `/montreal?knowledge=…` still open the full page.

## Data flow

```mermaid
flowchart TD
  A["Restaurant pages, PDFs and hours"] --> D["Curated menu and location data"]
  B["Product listings and credited photos"] --> E["Image URL, original page and scope"]
  C["Public Instagram profiles and posts"] --> F["Author, date and subject"]
  D --> G["Branch and dish record"]
  E --> G
  F --> G
  G --> H["Field evidence and parent references"]
  H --> I["Source index and coverage"]
  I --> J["Knowledge base and JSON export"]
  G --> K["Map, planner and concierge"]
```

The build joins curated inputs. The browser can reconstruct the same records offline. External photos, embeds and source pages require a network connection. Server-side place lookups are optional and stay separate from the dated snapshot. A generated Google Maps link searches a recorded address. Its presence does not establish a Google verification.

## How to read a trace

| Step                  | Data                                   | What it establishes                                                                                   |
| --------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Source page           | `source`, `locator`, `checked`         | Page URL, item or caption, PDF page where known and the date recorded for that source.                |
| Collection and review | `method`, `derivedFrom`, `edited`      | How a field was assembled. A menu summary depends on a menu entry. A visual note depends on an image. |
| Catalog record        | `id`, `fields`                         | Branch ID and encoded dish name, followed by the JSON paths supported by this evidence.               |
| Use in the app        | Field selected in Collection trace     | Explains how the app uses the value, including what happens when it is missing.                       |
| Reverse lookup        | `sources[].records`, `fields`, `dates` | All records, field groups and recorded check dates associated with a URL.                             |

The dates describe the curated snapshot. A publication date belongs to the source, a check date belongs to the catalog, and an edit date belongs to the written summary. The trace does not retain raw HTML, historical screenshots, downloaded media or request logs. Page contents and image availability can change.

## Reviewed seed · December 14, 2026

| Restaurant                 | Locations | Entries with descriptions | Entries with a price | Entries with a dish photo | Distinct dish photos |
| -------------------------- | --------: | ------------------------: | -------------------: | ------------------------: | -------------------: |
| Aux Vivres                 |         2 |                        24 |                   24 |                        20 |                   10 |
| Escondite                  |         4 |                        28 |                   28 |                        20 |                    5 |
| Il Focolaio                |         1 |                        10 |                   10 |                         1 |                    1 |
| India Rosa                 |         2 |                        20 |                    0 |                        12 |                    6 |
| LOV McGill                 |         1 |                        10 |                   10 |                        10 |                   10 |
| Ma Poule Mouillée          |         1 |                         7 |                    7 |                         1 |                    1 |
| Pizzeria Gema              |         1 |                         9 |                    9 |                         2 |                    2 |
| Pizzeria Magpie            |         1 |                         7 |                    7 |                         2 |                    2 |
| Tsukuyomi                  |         2 |                        28 |                   28 |                        12 |                    6 |
| Food halls                 |        25 |                       108 |                   28 |                        46 |                   46 |
| Downtown delivery listings |        38 |                       198 |                  198 |                        54 |                   54 |
| Other new restaurant menus |         2 |                        20 |                   20 |                         5 |                    5 |
| **Total**                  |    **80** |                   **469** |              **369** |                   **185** |              **148** |

The reviewed seed includes 69 downtown listings. Across Montréal, 80 listings share 57 distinct address strings. The two downtown food halls account for 25 counters. Filters separate the delivery channel, shared food halls, approximate locations and flagged records.

The 182 source pages include four public posts. Instagram embeds load on request. Photos remain on publisher hosts. The 148 distinct dish photos illustrate 185 menu records. Another 31 distinct gallery images provide context only. Caption matches do not imply independent visual analysis.

The Escondite PDF is historical. Il Focolaio’s link changed. The Ibéricos paella photo conflicts with the chicken broth on the menu, so the dish carries no vegetarian label. Prices are snapshots before tax and tip. An unknown amount stays null and is excluded from budgeted orders. Delivery prices may differ on site.

## Implementation and verification

| Responsibility                                                 | Project files                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Reviewed downtown data and collector                           | `src/montreal/downtown.json`, `src/montreal/crawler.ts`, `scripts/crawl-montreal.cjs` |
| Menu data, branch coordinates and weekly schedules             | `src/montreal/catalog.ts`, `src/montreal/hours.ts`                                    |
| Bilingual editorial summaries and media metadata               | `src/montreal/descriptions.ts`, `src/montreal/photos.json`                            |
| Joining records, visual captions, source indexing and coverage | `src/montreal/knowledge.ts`, `src/montreal/trace.ts`                                  |
| Inspector, restaurant detail and layout                        | `montreal/Knowledge.tsx`, `montreal/Sources.tsx`, `montreal/knowledge.css`            |
| Standalone browser build, JSON and API                         | `scripts/build-montreal.mjs`, `scripts/export-montreal.cjs`, `src/montreal/api.ts`    |

Run `npm run build` to regenerate the page and version 2 catalog. A server started with the current build also serves `GET /api/mtl/knowledge`. An older running process can serve the new static JSON before its API has been restarted. Run `npm test` to check reference integrity, parent relationships, media scope, filters, navigation and API responses.
