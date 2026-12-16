# Side Table · Montréal

## Open the app on a Mac

After running `npm ci`, double-click `Open-Montreal.command` in the project folder. It checks ports 4177, 4175, 4174, 4173, 5173, 5174, 5175 and 8080 for the Montréal page and its API. Among running servers it prefers Realtime, then on-device speech, then a compatible map preview. If none qualify it builds the project, starts a local server and opens the browser after the checks pass. Keep the Terminal window open while using the server. Control-C stops only the server started by that launcher.

When local hosting is unavailable, the launcher opens the built `public/montreal.html` directly and prints a message. You can also open that file yourself. To test the launcher's selection without opening a browser, use `./Open-Montreal.command --check`.

## Downtown collection

Ask for “pizza downtown for two under $35 total”. The knowledge base separates branch menus, food halls and delivery prices. The [collection guide](CRAWLER.md) covers the daily refresh, importing a verified batch, source checks and the review queue.

### Centre-ville

[Side Table](http://127.0.0.1:4173/montreal) starts above the Guy-Concordia to Place-des-Arts corridor. Pan freely. **Montréal** fits the current results to the screen. [All Montréal](http://127.0.0.1:4173/montreal?area=all) opens the full collection. **Recenter** brings the camera back downtown. Only an explicit location request or filter limits the search area.

The opening dishes are editorial picks. Conversation, group preferences and spending caps update the matches. Each restaurant point can show up to three eligible photos, subject to space. Hover, focus or tap a point for a preview. Use the arrows to browse dishes or nearby restaurants. Food halls keep their counters and menus distinct in one preview. The address list opens from the bottom of the preview. Nearby branches separate as you zoom in.

The address strip shows approximate straight-line distances to nearby métro stations for eligible downtown pins. Landmark-only pins are flagged and excluded from station searches. Offscreen arrows preserve each guest’s origin and travel estimate. Routes are clipped to the visible map.

Try “Spicy veggie on Crescent under $25”, “What do diners say?”, “Which métro?” or “Sur Ste-Catherine”. A named station defaults to 650 metres. “From McGill” sets a travel origin. The planner filters diets and monetary constraints before scoring travel time, direct heat mentions, distance, photo evidence and menu or map precision. Duplicate points move behind distinct locations when browsing without travel origins.

**Knowledge base → Places** lists each branch and food-hall counter separately. Search by name, street, cuisine or dish. Open the menu, follow a dish to its record, and select the restaurant name to return. Each place has evidence, a field trace, a shareable link and a JSON record. The catalogue export includes `places` alongside dish `records` and `sources`.

**Knowledge base** includes a field trace for rule-derived menu cues, reviewed diets, station distances and sourced feedback. Guest opinions are scoped to a dish, branch or food hall. A chilli ingredient does not establish a heat level. Missing ingredients or heat warnings cannot certify suitability. Browser text and dictation use local rules. Both voice transports call the same planner through validated tools. Check the server’s [runtime configuration](http://127.0.0.1:4173/api/mtl/config) for transport and configured model before demonstrating live audio.

## Explore the food map

- Ask “Show me places with veggie options”, then “Only near a métro station”. The map connects each matching restaurant to its closest supported stop within 400 metres. Change the distance, tap a station, or ask “within 200 metres”. The current radius carries over. The four stops are Guy-Concordia, Peel, McGill and Place-des-Arts. Lines indicate estimated straight-line distance. Approximate locations are excluded.
- After “under thirty”, say “the second one”, “number six”, or the name of a restaurant in the results. List numbers follow the displayed order. Specify a branch with its street or neighbourhood, for example “Tsukuyomi on Bishop”. The menu keeps your budget and guest preferences.
- Ask “Show me pizza” or “Compare dishes”. The first pick and up to two alternatives fly from their pins. A restaurant mark stands in for an unphotographed dish. Use the arrows or say “next” to browse. Say “the one on the right” to open that plate’s menu. The center plate also opens its menu. Escape or “back to the map” keeps the filters. Reduced motion skips the flight.
- On the local relay, the model can change the map through `updateTable`. A finalized diner transcript can drive clear searches and zooms early through the same planner. Assistant captions never control the map. `readTable` reports the active scene, count, station scope and visible plates. The muted voice check labels actions by source (planner or model).

Each restaurant mark anchors a group of plates. Select the restaurant or any surrounding dish. Swipe the large plate, use the arrow keys or select a dish in the gallery. On a phone, **View dishes** jumps to the gallery. A drawing and a menu note stand in for a missing photo. The guest portraits let you preview each person’s choices. For a group, pick a dish for each guest or use **Use suggested dishes** to fill the remaining places. **Choose this table** saves the dinner after everyone has a dish.

At Tsukuyomi, try “Salmon first” to bring that dish forward and keep the other options visible. “Only ramen” filters the menu. “Show all” restores the default order and clears the dish search and photo filter while keeping dietary restrictions and the budget.

Try “Only vegan dishes under $19”, then “Something cheaper”. **Price** sorts the eligible dishes from lowest to highest, with unknown prices last. **Photos only** filters for linked dish photos. The curved arrow undoes the last change. The menu order stays local to the restaurant and the active guest. A dietary warning pauses suggestions until you review the notes.

- Open **Tonight’s picks** for a gallery of photographed dishes. Choose the neighbourhood under a photo to select a particular branch. **Explore dishes** also includes plates with no picture.
- Try “Show me photos of vegetarian pizza for two under $25 each”, then “What does it look like?”, “Something cheaper” and “Sources”. Try “Something colorful and vegetarian” or “Un plat doré avec photos” at a new table. Visual search uses reviewed descriptions and color tags. A photo cannot establish allergens or ingredients.
- Search **Explore dishes** for **Poutine portugaise**, open the dish and tap the Instagram row to see the reel. View **Sources & dates** for the menu, price, image credit, restaurant and linked post. **Download the Montréal catalog** exports JSON without guest or device data.
- Select a guest on the map to preview their own plate. Glowing dots follow each guest’s path. The side list toggle shows the group subtotal for each option. Map prices are for one dish.
- Select the glowing voice control or mic to speak. The animation follows audio levels from Web Audio or LiveKit. Browser dictation and synthesis use transcript and word-boundary events. Reduced motion suppresses continuous animation.

## Inspect the knowledge base

Open the [knowledge base](http://127.0.0.1:4173/knowledge/) or select **Knowledge base** in the map header or **View in knowledge base** on any dish. The [photo trace for Poutine portugaise](http://127.0.0.1:4173/knowledge/?record=poule/Poutine%20portugaise&trace=photo) is a starting point for the [architecture walkthrough](KNOWLEDGE.md). Expand **Inspect field values** and select a JSON path to trace it. Switch fields to compare the menu, photo credit and public Instagram reel. The chain icon copies the current record and view without the dinner invite. **Sources** works in reverse, from a page to every menu entry it supports.

Open [Compare → Full topology](http://127.0.0.1:4173/architecture/?version=compare&level=systems&flow=topology) to see the submitted Bounty Hunter design beside the current Montréal system. **Systems** shows runtimes. **Components** expands the same boundaries. Select a node in either column to inspect its interfaces, rationale, trade-offs and source files. **Compare** returns to the same topic. **SVG** downloads the selected diagram. If your launcher uses a different port, substitute that port in these links.

## Explore the city in 3D

[Open downtown in 3D](http://127.0.0.1:4173/montreal?area=centre&view=3d) or use **3D** to fly to the visible selection at zoom 16.3, pitch 57° and bearing −32°. **2D** returns overhead. Pinch, scroll or double-click to approach street level gradually. The sun and moon change map lighting without moving the camera. Only the lighting preference persists. **Full map** hides the concierge and **Hide dishes** leaves the points interactive.

The browser renders OpenFreeMap vector tiles with MapLibre GL. Street names, footprints and available heights come from the tiles. Window lights are illustrative, and missing building heights use a low default. The map credits link to the data providers. If WebGL or the tile service is unavailable, **Illustration · Retry streets** identifies the offline drawing and retries the connection. Restaurant and métro positions come from separate records in both modes. The downloadable catalog includes [OpenStreetMap](https://www.openstreetmap.org/copyright) references and distinguishes venue records from street addresses.

Try “Is it open now?” or “Is it open then?” after setting a time. The local answer uses an America/Toronto schedule from the restaurant. The schedule covers 11 branches and excludes holiday exceptions, last seating and kitchen cutoff times. The four Escondite branches have no confirmed regular schedule. View the source from the dish details.

## Try the dinner for three

Open the built `public/montreal.html` in a modern browser and choose **Try a dinner for three**. Edson wants a vegetarian dish, Lucas wants tonkotsu and Sophie is cycling from Rosemont. The sample uses a CA$40 per-person limit at 19:30 Montréal time. The first suggestion pairs two Goma Vegan bowls with one Tonkotsu Ramen at Tsukuyomi in Mile End. The menu subtotal is CA$55.50.

- Tap a diner with a starting point and choose **Trace route** to calculate that person's walk, bike or drive. **All guests** returns to the shared view. Calculated routes use solid lines and estimated durations. Dotted previews approximate both distance and duration. The route is local to the viewer. The scheduled transit service requires OpenTripPlanner.
- Pick **Table notes** to edit names, origins, travel, price limits and individual preferences. Tap a portrait in the editor to switch it.
- Try “Lucas is walking from McGill”, “Everyone wants pizza” or “Next”. Check the notes after a correction.
- Select **Explore dishes**, choose a diner, and search for “mushroom risotto” or “ramen”. Selecting a dish checks the rest of the order too.
- Open a pin to check menu sources and directions. **Choose this table** saves a plan on this device. Reservations require a separate action on the venue website.
- Try a fresh table in French with “Pizza pour deux, 25 $ par personne à 19 h 30”. Answer each follow-up with a starting area such as Mont-Royal or McGill.
- Try “Ramen for two”. Choose a starting area, then **Same place** if you’re travelling together. The suggested budgets reflect the eligible dishes. **Skip travel**, **Flexible** and **Any price** let you move on without filling every field.
- With supported browser dictation, turn on **Listen for follow-ups** during a microphone session for hands-free answers. It waits for playback to finish before listening again. Silence, a completed recommendation, a hidden tab, opening a dialog or pressing stop ends the session. The option resets each time.

## Run locally

Use Node 22.12+ and npm. The seed loads automatically. No database is required.

```sh
npm ci
npm run montreal
```

Open [Side Table](http://127.0.0.1:4173/montreal). This command builds the client and server, reads an optional local `.env`, and defaults to loopback on port 4173. If the default port is busy, use the free local URL printed in Terminal. An explicit `PORT` stays fixed. The regular server also serves Montréal at `/` and `/montreal`.

`npm run build:montreal` generates the standalone HTML. The illustrated map, search, bilingual rules, sample, saved plans and text summary work from the file. Linked photos and outside links require network access. Sharing an editable table, LiveKit and OpenTripPlanner require the HTTP server.

## Local voice on this Mac

[Open the map](http://127.0.0.1:4173/montreal?area=centre&view=3d). **Voice on this Mac** means on-device Whisper recognition, the local restaurant planner and browser speech synthesis. Click the orb, allow microphone access and speak. After a reply the mic resumes until Stop, a hidden tab or 30 seconds of silence. The French switch selects French recognition. The [local test](http://127.0.0.1:4173/montreal?voice=test) runs two recorded requests through the audio worklet, the decoder, the planner, muted speech synthesis and the visible map. Realtime-enabled servers use the same URL for the cloud test, which is labeled with its quota usage.

The audio worklet sends mono 16 kHz audio after a pause, with a maximum of 20 seconds per turn. Only a same-origin loopback request can call `POST /api/mtl/transcribe/en` or `/fr`. One CTranslate2 CPU decoder runs at a time. It receives audio through stdin, returns a transcript and exits. No audio files are written. Recognition and ranking need no inference service. On a cloud-enabled server choose **Use local voice** to use this path. A failed Realtime connection offers local voice on the next mic tap.

The local model and Python environment stay outside source control. For reproduction, use Python 3.12 in `.journey-local/st-voice` with `ctranslate2==4.8.3`, `numpy==2.3.5`, `mlx-whisper==0.4.3` and `tiktoken==0.14.0`. Place an existing, trusted `mlx-community/whisper-large-v3-mlx` snapshot with `weights.npz` in the standard Hugging Face cache. Run `.journey-local/st-voice/bin/python scripts/prepare-whisper.py` once. Conversion writes the int8 CPU model under `.journey-local/whisper-ct2`. To launch only this mode after a build, start the following command in a shell without LiveKit variables. Use an unused port.

```sh
BIND_HOST=127.0.0.1 PORT=4173 MONTREAL_DEVICE_SPEECH=1 node dist/server.js
```

## OpenAI Realtime via LiveKit

Create a dedicated [LiveKit Cloud](https://cloud.livekit.io/) project with Inference access. Store its three server credentials in the ignored file `.journey-local/montreal.env`. Keep that file outside the static public directory. No LiveKit secret belongs in the browser. The local launcher reads the dedicated file before the shared `.env`. Shell variables take precedence. Use the same project for the agent and token server.

```dotenv
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=
LIVEKIT_API_SECRET=
```

Use `./Open-Montreal.command --realtime` to require a Realtime configuration. It skips local-only servers and older relays without the guided menu protocol. It reports an error if it cannot open a Realtime-enabled map. Keep that Terminal window open and use the new tab. **Realtime · Use local voice** means Realtime is selected. Clicking that button switches to on-device speech. To start the same version in Terminal on an unused port, run `PORT=4173 npm run montreal`. Restart after changing credentials. Use the port printed by the server for all links.

With cloud credentials configured on a newly launched server, `MONTREAL_VOICE_TRANSPORT=local` refers to the local WebSocket relay. In that mode audio and tool results go to LiveKit Inference and OpenAI. Use the dedicated project quota. No separate OpenAI key is needed. Loading the map alone starts no inference session.

- Browser audio runs through an AudioWorklet, which sends 24 kHz mono PCM in 40 ms frames to the same-origin loopback socket at `/api/mtl/realtime?en` or `?fr`.
- Node opens a TLS WebSocket to LiveKit Inference using a 60-second join grant. It honors `WSS_PROXY` or `HTTPS_PROXY`. Server-side speech detection drives turn-taking and interruption. The browser stops playback and reports the last played sample time on interruption.
- The same `readTable` and `updateTable` tools serve both transports. The browser validates each action, runs the menu and map planner and returns the result. The server keeps signing credentials and the inference token out of browser responses.
- One local session runs at a time. It ends after 75 seconds without speech, after 15 minutes, on Stop or when the tab is hidden. Side Table does not save raw audio. Typed search stays available. Only a diner can confirm a plan.

### Guided dining

- Run `./Open-Montreal.command --realtime` from the project folder in Terminal. The project runs only while the server is open. There is no login service. The development workspace can use the local app for checks while Terminal owns the connection to LiveKit. No shell commands can be sent through the voice socket.
- On a fresh map, tap the orb for a welcome and a party-size question. Speak or choose one to six seats. A shared preference such as pizza still leaves each guest's dietary question open. Mention names, corrections or a flexible preference at any point. Tap an avatar to direct the next request to a particular person. Voice identity is never inferred. Use the captions control to reveal the last utterance and the keyboard for typed filters. Stop clears captions.
- Say “Show me their menu” to open the selected restaurant. Browse, change guests or pick a dish in silence. The local relay receives one change flag when you next speak. Ask “What’s in this one?” for details on the current selection. The concierge can update the map, filters or menu while you talk. Only you can confirm a plan.
- For groups, use **Pick for me** or the named guest button to tentatively select dishes. Each choice advances to the next guest without a selection. Tap a guest to change their plate. Pins apply to this menu visit and clear on leaving. Eligible dishes must fit the other guests' picks and the table budget. Review the proposed order under **Sources & table** before choosing the table. Saved dinners show the restaurant, neighbourhood, party size and subtotal.
- “Under $60” excludes a $60 order. “Up to $60” includes it. The same distinction applies per person and in French (“moins de” and “jusqu’à”).
- `GET /api/mtl/config` reports `conciergeProtocol: 3` on the updated server. The relay gets the opening screen from the browser and requests one greeting without a model tool call. It waits for the planner to finish each transcript before requesting a reply, with a 1.8 second fallback on missing input. Launch again to select a current server if an older one is still running. Use the port printed by the launcher. The optional room transport reads the current menu on tool calls.

### Verify the connection

1. Open [Voice connection](http://127.0.0.1:4173/montreal-voice.html) and look for **Realtime on demand**. This indicates configuration only.
2. Open the [voice test](http://127.0.0.1:4173/montreal?voice=test) in its own tab. Select **Run voice test** and keep the tab in front. Two generated English recordings go through the real audio and planner pipeline. Replies are decoded and muted. The test has a 65-second session limit, uses inference quota and never opens the microphone. A pass requires two transcripts, two non-silent audio replies, a priced vegetarian pizza within $25 downtown, the same match after the second request and a raised 3D camera. Reload for a clean repeat.
   To test filtering, use [vegetarian options followed by burgers](http://127.0.0.1:4173/montreal?area=centre&voice=test&sample=filters) with the same button on the Realtime server. Check the filtered restaurant list and floating plate as well as the audio turn count. Adjust the port to the URL shown by the launcher.
3. For a muted interactive check, open [the guided test](http://127.0.0.1:4173/montreal?area=centre&voice=tour) and click **Run guided test**. Turn on captions to inspect the greeting. When listening, select a party size, a restaurant and then a dish. Check that the audio reply count stays at one while you browse. This mode uses cloud quota, never opens the microphone and stops after 65 seconds.
4. On the [regular map](http://127.0.0.1:4173/montreal) select the mic and allow microphone access for this origin. Listen for the greeting. Ask “Find vegetarian pizza downtown under $25.” While the reply is playing, interrupt with “Zoom in on that restaurant in 3D.” Check that playback stops promptly, the camera moves and the original filters remain. Try “Montre-moi les options les moins chères” in a restaurant. Stop and verify the microphone indicator clears. Repeat with speakers to check echo.
5. If the connection fails, check the active port, browser permission, outbound WebSocket access and project quota. Only one tab can speak at once. The automated suite uses a provider double and spends no inference quota.

### Optional WebRTC integration

Set `MONTREAL_VOICE_TRANSPORT=room` and restart for an automatically managed LiveKit agent. For a separate worker, build first, launch the server with `MONTREAL_AUTO_VOICE=0` and run `npm run concierge` with the same project. In **Current**, the **Voice** trace follows this WebRTC variant. **Realtime** follows the local relay, transcript and planner acknowledgement. **Test room** joins an empty room using a one-minute receive-disabled token and leaves without publishing audio, sending data or dispatching a model. It uses room quota. A room failure is independent of the local Realtime path.

## Optional services

| Service     | Configuration and behavior                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Voice       | The local launcher uses [GPT Realtime 2.1 mini via LiveKit Inference](https://docs.livekit.io/agents/models/realtime/openai/). Override with `MTL_VOICE_MODEL=openai/gpt-realtime-2.1` for the larger model. The server signs a short-lived inference grant or a room token for WebRTC. The agent caption stream is ephemeral.                                                                                                                                                                                     |
| Map         | MapLibre GL JS is bundled locally. The browser requests vector tiles for the visible area and fonts from [OpenFreeMap](https://openfreemap.org/). No map API key is required. An SVG and Canvas illustration works offline.                                                                                                                                                                                                                                                                                        |
| Routes      | A manual trace sends two public coordinates and a mode to [FOSSGIS OSRM](https://routing.openstreetmap.de/about.html). Requests are logged by the service. The local demo throttles to one lookup per 1.1 seconds per tab. Use your own router before public distribution. Set `OTP_GRAPHQL_URL` to a Montréal OpenTripPlanner GTFS GraphQL endpoint supporting `planConnection` for automatic routing with transit. Google Maps directions remain available separately.                                           |
| Instagram   | Set `MONTREAL_INSTAGRAM_POSTS` to a JSON object mapping venue IDs to approved public `p/shortcode` or `reel/shortcode` paths. An embed loads only on demand. The bundled catalog includes four handpicked public posts and nine brand profiles. Configured paths override the default post for each branch. Embeds depend on Instagram allowing them. No background feed or scraping runs.                                                                                                                         |
| Google Maps | Direct links work without credentials. A server-side `MONTREAL_PLACES_KEY` and JSON `MONTREAL_PLACE_IDS` enable direct Google Places for explicitly configured branches. Without a Places key the local launcher offers a [SerpApi Google Maps](https://serpapi.com/maps-place-results) lookup if `SERPAPI_API_KEY` is present. Each explicit check uses one search. Set `MONTREAL_SERPAPI=0` to disable. Mismatched addresses, names or coordinates are rejected. Neither lookup writes live data to the catalog. |

## What the recommendations mean

- The reviewed seed has 469 menu entries across 80 listings, including 69 downtown. There are 148 distinct dish photos covering 185 entries and 31 additional gallery images. Linked images require network access. Unavailable media falls back to an icon.
- `src/montreal/catalog.ts` holds menu snapshots and venue anchors. `src/montreal/photos.json` stores media URLs and source pages. `src/montreal/descriptions.ts` provides bilingual menu summaries. `src/montreal/knowledge.ts` joins photos, visual notes and posts, and `src/montreal/trace.ts` builds the field references and source index. Each record separates dish, price, venue, media and social evidence. Check current availability with the restaurant.
- `npm run build` generates [montreal-catalog.json](http://127.0.0.1:4173/montreal-catalog.json) alongside the app. On the current server, `GET /api/mtl/knowledge` returns the same schema. Amounts are integer CAD cents or null. IDs combine the branch ID and encoded menu name. Rebuild after editing the source files.
- Some menus are historical, including an Escondite PDF dated 2022. Check current menus, hours, branch availability, coordinates and media rights before public release. A missing price disqualifies an option under a price cap. Subtotals exclude taxes and tip.
- Text input uses English and French rules and a curated vocabulary. Without LiveKit, supported browsers offer dictation and speech synthesis for one turn by default. Browser voice services may process audio externally. With Realtime enabled the concierge can read and edit structured notes through validated tool calls. Only a person can confirm a table.
- Each guest gets one eligible dish. Ranking favors a shorter longest trip, then considers average travel, price completeness and a small editorial preference for the occasion. Dotted trips use distance, a detour factor and typical speeds. Both origins and destinations are approximate. Use directions for navigation.
- Dietary labels and ingredient exclusions are limited to the recorded menu details. Recognized allergy and unsupported dietary notes pause suggestions until the note is cleared. Confirm ingredients and preparation with the restaurant.
- Sharing a live link gives anyone holding the link access to edit the notes and approximate origins. Invite data lives in one server process for two hours or until restart. On loopback, use a second tab on the same computer. Device saves include guest notes and persist until removed. For public deployment, add authentication, rate limits, a shared store, and a reviewed data retention policy.

## Verification

```sh
npm run build
npm run typecheck
npm run lint
npm test -- tests/montreal.test.ts tests/montreal-api.test.ts tests/montreal-knowledge.test.ts tests/montreal-ui.test.ts
```

The tests exercise the planner, marker placement, the React flow in a simulated DOM, in-process HTTP requests, local voice token dispatch, conflict handling and mocked route responses. A live-device review should cover microphone interruption, speaker echo, switching languages, invite edits in two browsers, touch input, real photos and street-level routes. Two WebSocket integration tests open a loopback socket.
