# Side Table · Montréal

Find a restaurant, compare dishes, and plan a meal together in English or French. Talk to the concierge or type a request. The map and the menu use the same filters for price, location, and each guest’s preferences.

![Side Table showing the two downtown ramen results under $30](docs/side-table.jpg)

## Run locally

Use Node.js 22.12 or later and npm.

```sh
npm ci
npm run montreal
```

Open [Side Table](http://127.0.0.1:4173/montreal) or the URL printed in the terminal. The build initializes the reviewed catalog automatically. No database, crawl, or API key is needed to explore it. For a subsequent launch, use `npm start`.

Try “Ramen downtown for one”, then “Under $30” and “Open the first one”. Ask for a different dish from the menu, or select one directly. For the live voice concierge, follow the [LiveKit setup](MONTREAL.md#openai-realtime-via-livekit). Keep credentials in an ignored local file.

## Explore the seed data

The December 14, 2026 snapshot covers **80 places**, including individual food hall counters. It contains **469 menu entries**, 369 recorded prices, and 182 source pages.

| Browse on GitHub                                   | Contents                                                                               |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [Places](seed/places.csv)                          | Branch IDs, names, addresses, cuisine, coordinates, location precision, and menu sizes |
| [Dishes](seed/dishes.csv)                          | Menu entries joined by place ID, CAD cents, price evidence, and dish photo links       |
| [Reviewed updates](seed/montreal-updates.json)     | The 65 collected listings with their original item details and source references       |
| [Collection report](seed/montreal-collection.json) | Crawl checks, run history, and review queue                                            |

The [core catalog](src/montreal/catalog.ts) supplies 15 additional branches. The [offline listings](src/montreal/downtown.json) match the reviewed updates. The build exports all 80 places, their menus, and the source index to `public/montreal-catalog.json`. Open the [knowledge base](http://127.0.0.1:4173/knowledge/) to trace a dish or restaurant back to its sources.

Prices are snapshots before tax and tip. A blank amount means unknown. Delivery and restaurant prices can differ. Photos load from publisher sites. Location data includes [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

## Development

| Command                  | Purpose                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `npm run build`          | Compile the server, initialize missing seed files, and build the app and catalog                      |
| `npm run seed`           | Validate the bundled snapshot and restore missing local snapshot files without overwriting newer data |
| `npm run seed:index`     | Regenerate both CSVs from the bundled catalog                                                         |
| `npm run typecheck`      | Check the server, client, and tests                                                                   |
| `npm run lint`           | Check formatting                                                                                      |
| `npm test`               | Exercise the planner, UI, data, and APIs. Two WebSocket tests use a loopback listener                 |
| `npm run crawl:montreal` | Run a separate collection pass against the configured public sources                                  |

Read the [app and voice guide](MONTREAL.md), [knowledge base and architecture notes](KNOWLEDGE.md), or [collection and review guide](CRAWLER.md). The local app also includes the [architecture explorer](http://127.0.0.1:4173/architecture/) and a [Journey Lab study](http://127.0.0.1:4173/journeys/).
