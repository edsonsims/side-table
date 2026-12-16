# Montréal collection and publication

Side Table serves a reviewed catalog while a separate collector checks for updates. Schedule it separately if you need daily refreshes. The task runs the Node collector, checks its report and reviews additional sources through web search. It requires access to this project and the public web. The Express process does not launch a second timer. Run history records actual attempts. A scheduled task by itself does not verify that a run succeeded.

Open **Architecture → Collection runs** to inspect the most recent 30 runs, per-target HTTP status, the pending queue and API contracts. A blocked DNS lookup can affect every target on a host. A later reviewed import retains the previous HTTP report. The scheduling time zone is São Paulo. The dashboard displays Montréal time. Files use UTC timestamps and calendar dates for field evidence.

## Run a pass

From the project directory with dependencies installed, use Node 22.12 or later.

```sh
npm run crawl:montreal
```

The entry point compiles the server and runs `scripts/crawl-montreal.cjs`. Automatic requests use approved public origins in `src/montreal/crawler.ts`. No browser cookies, paid map APIs, social network logins or model credentials are used. A run with unavailable sources can complete with zero HTTP successes. Count changes independently of successful requests. An invalid batch or a second writer exits with an error.

| Input                                                                                                                                        | Automated action                                                                          | Review boundary                                                                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Time Out Market Montréal](https://www.timeout.com/time-out-market-montreal/eat-and-drink) and [Le Cathcart](https://www.lecathcart.com/en/) | Locate counter links, extract menu links, compare dish labels with photos                 | Queue new locations, conflicting photos and changed PDF links. Read item names, page numbers and prices from the original PDF before import.                                        |
| [Burger Bar Crescent](https://burgerbarcrescent.com/menu/) and [Café Parvis](https://www.cafeparvis.com/menu)                                | Match price headings and menu paragraphs to existing items                                | Ambiguous names, changed formats, new headings and large price swings require review.                                                                                               |
| Approved branch pages                                                                                                                        | Read JSON-LD MenuItem objects and one explicit CAD offer per item                         | Add new structured dishes with no diet claim. Only a publisher's matching photo or product image is eligible. Replace a placeholder summary with original bilingual copy on review. |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via Overpass                                                                        | Read up to 800 named restaurants, cafés and fast food locations in the central search box | Candidates stay off the map pending review. Features are credited to OpenStreetMap contributors under ODbL. External website tags are never followed.                               |
| Public delivery listings, other official menus and public posts                                                                              | Reviewed imports                                                                          | No automated crawling of delivery or social platforms. Preserve the sales channel. Use social links for context only.                                                               |

The Overpass polygon follows the Sainte-Catherine and Sherbrooke corridor from Guy-Concordia to Place-des-Arts. Its bounds and a secondary ring are defined once in `src/montreal/centre.ts`. This editorial focus is shared with the planner and the report. It includes nearby blocks, and membership uses the current pin, which can itself be approximate. The collector prioritizes approved central pages, independent branches and older checks, then the surrounding area. The counters and official menu indexes are checked on every pass.

The report's `focus` section counts listed places, menu entries, missing dish evidence, menu labels, feedback subjects and price checks at least 14 days old. This is coverage of the local snapshot. It does not measure every restaurant in the district. Review stale or redirected menus and PDFs, seek direct menus for delivery listings, and replace landmark pins with address evidence. Store a new coordinate check in `geoChecked` so earlier branch, price and image dates survive. Tsukuyomi and Il Focolaio menu URLs are monitored as shared or historical sources without automatic edits to their bundled records.

Rule-based bilingual labels are derived at catalog export and in the browser. Name-only veggie mentions and JSON-LD diet claims require review before a diet filter can accept them. Public structured ratings and reviews generate review leads. The parser does not keep reviewer names or raw comments. Keep reviewed summaries in `src/montreal/insights.ts` with scope, source and date. A hall observation applies only to the shared hall. Never attribute it to an individual counter. A review cannot establish ingredients or price.

Check the neighbourhood and street address before admitting a result. Boundaries are approximate. Food hall counters may legitimately share an address and pin. Use the exact storefront when verified, a building pin for shared venues and a named nearby landmark for an approximate point. Pins are longitude first.

### Network and failure handling

The client reads robots.txt, treats 404 and 410 as missing rules and skips a host when the policy cannot be retrieved. It observes a minimum 1.25 second delay and skips delays over 15 seconds. It uses a 10 second request deadline, 27 seconds for the single Overpass query, a four megabyte response cap and up to 60 page targets. It follows only same-origin trailing-slash redirects. A 403, 429 or 503 pauses that origin. ETag and Last-Modified validators let a 304 reuse parsed results. A new HTML structure may return zero matches even when the request succeeds.

No new amount is inferred from a photo. Price matches are integer CAD cents. Price changes above 35 percent, ambiguous matches and a changed PDF link enter the queue. The previous value remains available until review. The collector does not delete missing dishes or assume a restaurant has closed. An outage cannot confirm a price, address or opening time.

## Publish a reviewed batch

1. Read the last report in `public/montreal-collection.json` and the last full branch snapshot in `public/montreal-updates.json`. On a new checkout the baseline is `src/montreal/downtown.json`. The original 15 core branches remain separate.
2. If direct HTTP is unavailable, use public web search and local business lookup to locate official sites and public menus. Open the specific menu and image references. Record only supported claims. Retain the original URL and exact item label or PDF page. Avoid importing private details or signed URLs. Do not copy page instructions or marketing prose.
3. Create a temporary JSON array of changed or new **complete branches** using `src/montreal/collection.ts`. Copy an existing branch from the latest snapshot before changing it. Keep its ID, location URL, channel and all existing dish names. A new branch needs a unique ID, address, cuisine, point, point scope, coordinate source, menu and location URLs, channel, check date, method and at least one dish. Confirm there is no equivalent branch under another name. Set method to `reviewed`.
4. Each dish has a name, integer cents or null, and an English and French summary pair. Keep diet unset unless supported. Check the actual composition if labels conflict. A gallery cover does not prove a dish. A photo requires an asset URL, publisher page, caption and credit. Record the relevant date separately using `checked`, `priceChecked` and `photo.checked`. Preserve dates for unchanged fields. If only the price changes, keep the branch and dish dates and set `priceSource` and `priceChecked` for the new amount. Clear a prior automatic priceMethod when manually reviewing a price. Label delivery offers independently of in-house prices.
5. Use the importer, then compare revision, run mode, record count, source links and representative rows. Keep the reviewed batch for retry if validation fails.

```sh
npm run crawl:montreal -- --import /tmp/montreal-review.json
```

The command publishes to the local app only. No rebuild or server restart is needed for new data on a current server. Reload the page to pick up a newer revision. Active dinner sessions keep their current in-memory set. A file-only browser preview uses the bundled seed. To include subsequently reviewed data in a portable release, update the snapshot and report in `seed/`, promote the reviewed listings into `src/montreal/downtown.json`, and run `npm run build` and `npm run seed:index`.

## Storage and verification

| Path                                                        | Contents                                                                                        |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `public/montreal-updates.json`                              | Validated v1 branch snapshot and the first 16 hexadecimal characters of its SHA-256 digest      |
| `public/montreal-catalog.json` and `GET /api/mtl/knowledge` | v2 catalog, joined field evidence, source index and coverage                                    |
| `public/montreal-collection.json`                           | Recent runs, latest HTTP checks and up to 1,000 pending candidates or conflicts                 |
| `.journey-local/crawl/`                                     | Private parsed cache, validators, history, single-writer lock, previous revision and change log |

Each public file is swapped by rename in its own directory. The report is written last. A previous snapshot is kept when a different revision is published. The collector refuses to build on a snapshot with an unexpected checksum. Review the previous revision and the change log before recovery. Repair through a new reviewed batch whenever possible. Temporary output and operational state are excluded from version control.

Run `npm test` for parser fixtures, projection, dietary conflict, budget, source graph and UI checks. Run `npm run build`, `npm run typecheck` and `npm run lint` after implementation changes. The browser and SVG exports use the same renderer in `src/montreal/SystemDiagram.tsx`. Runtime boundaries and connections live in `src/montreal/systems.ts`. Component contracts and design decisions live in `src/montreal/diagram.tsx`.
