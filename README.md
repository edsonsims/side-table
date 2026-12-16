# Side Table · Montréal

Find a restaurant, compare dishes, and plan a meal together in English or French. Talk to the concierge or type a request. The map and the menu use the same filters for price, location, and each guest’s preferences.

[Voice demo](#voice-demo) · [Screenshots](#screenshots) · [Run locally](#run-locally) · [Seed data](#explore-the-seed-data) · [Architecture](#architecture)

## Voice demo

A diner asks for ramen downtown under $30. Two places appear on the map. “Can you open the first one?” brings up Tsukuyomi’s menu, where the diner asks about the price of a specific bowl.

https://github.com/user-attachments/assets/565c28d2-5549-452b-9417-bd420d3ed0e3

[Download the 45-second demo](https://github.com/edsonsims/side-table/raw/refs/heads/main/docs/Side-Table-Voice-Demo.mp4) · MP4 · 720p · 9 MB

<details>
<summary>Read the dialogue and recording notes</summary>

The guest uses a synthesized voice. The concierge replies come from a live Side Table session using LiveKit Inference. The video pairs the conversation with a replay of the app, with pauses shortened and captions added.

| Time | Speaker   | Dialogue                                                                       |
| ---- | --------- | ------------------------------------------------------------------------------ |
| 0:03 | Concierge | Welcome to Side Table in Montréal! How many of you are dining?                 |
| 0:07 | Guest     | Hey, I’m craving ramen downtown. Just for me.                                  |
| 0:12 | Concierge | Nice choice. I found a ramen option downtown for you. Tsukuyomi.               |
| 0:18 | Guest     | Let’s keep it under $30.                                                       |
| 0:21 | Concierge | All set.                                                                       |
| 0:23 | Guest     | Can you open the first one?                                                    |
| 0:26 | Concierge | Here we go. Tsukuyomi’s menu is open, and the Goma Vegan Ramen is highlighted. |
| 0:31 | Guest     | Show me the Tonkotsu Ramen.                                                    |
| 0:34 | Concierge | Done! Tonkotsu Ramen is now highlighted.                                       |
| 0:37 | Guest     | How much is it?                                                                |
| 0:39 | Concierge | It’s about $18.50 before tax and tip.                                          |

</details>

## Screenshots

| Explore downtown Montréal in 3D                                                               | Find ramen under $30                                                                                               |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| ![Map with dish photos above downtown Montréal streets](docs/screenshots/montreal.jpg)        | ![The voice concierge shows two matching places in Centre-Ville](docs/side-table.jpg)                              |
| **Open the first restaurant**                                                                 | **Ask for a specific dish**                                                                                        |
| ![Tsukuyomi’s menu opens with Goma Vegan Ramen highlighted](docs/screenshots/menu.jpg)        | ![The highlight moves to Tonkotsu Ramen at $18.50](docs/screenshots/tonkotsu.jpg)                                  |
| **Choose a dish for each guest**                                                              | **Share the dinner plan**                                                                                          |
| ![Three guests choose different bowls for a $56.50 subtotal](docs/screenshots/price.jpg)      | ![Dinner plan with three dishes, directions and sharing options](docs/screenshots/dinner-plan.jpg)                 |
| **Places · Browse a branch’s menu**                                                           | **Dishes · Check the price and source**                                                                            |
| ![The knowledge base shows 14 dishes at Tsukuyomi on rue Bishop](docs/screenshots/places.jpg) | ![Tonkotsu Ramen record with its photo, ingredients, recorded price and source links](docs/screenshots/dishes.jpg) |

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

## Architecture

The browser ranks dishes against the table’s preferences. The server provides the catalog, shared plans and voice connections. A separate collection job checks menu data and publishes snapshots, so a search can use the last reviewed menu even when a source is unavailable.

![Side Table systems and connections across the browser, Node.js server, voice worker, LiveKit Cloud, routing providers and catalog pipeline](public/side-table-architecture.svg)

[Full system diagram](public/side-table-architecture.svg) · [Component diagram](public/side-table-components.svg) · [Original and current designs](KNOWLEDGE.md#architecture-evolution)

### How “open the first one” works

1. The [planner](src/montreal/planner.ts) ranks eligible dishes and restaurants for the current budget, area and guest preferences.
2. The [voice handler](src/montreal/spokenMap.ts) resolves a name or position against the **visible results**. “The first one” refers to the first restaurant in that list.
3. The [app](montreal/main.tsx) opens the matching branch’s menu. A follow-up question about price uses the selected dish at that address.

[Follow a voice turn through the components](public/architecture/evolution-voice-components.svg) · [Read the selection tests](tests/montreal-map-requests.test.ts)

<details>
<summary>Explore the components and data flows</summary>

![Browser, voice, API, routing and menu collection components with their interfaces](public/side-table-components.svg)

The [Realtime relay](src/montreal/realtime.ts) passes audio and transcripts between the browser and LiveKit Inference. The optional [room transport](scripts/montreal-agent.mjs) runs a separate voice agent. Both use the browser’s planner.

[Compare the systems and components by feature](KNOWLEDGE.md#architecture-evolution) or open the [interactive explorer](http://127.0.0.1:4173/architecture/) after starting the app.

</details>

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
