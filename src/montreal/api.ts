import { addDeviceSpeech, deviceSpeechAvailable } from "./localSpeech";
import { useRelay, realtimeModel } from "./realtime";
import { voiceState } from "./worker";
import { knowledge } from "./knowledge";
import { liveMapSearch, livePlace, placeIds } from "./places";
import { randomBytes } from "node:crypto";
import express, { type Express, type Response } from "express";
import { z } from "zod";
import { snapshotSchema, type Snapshot } from "./session";
import { statSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { applyUpdate, venues, origins, type Point } from "./catalog";
import { guestSchema, tableSchema } from "./session";
import { routeKey, type Trips } from "./planner";

export function decodeShape(encoded: string): Point[] {
  let i = 0,
    x = 0,
    y = 0;
  const next = () => {
    let value = 0,
      n = 0,
      b;
    do {
      if (i >= encoded.length || n > 30) throw Error("Invalid polyline");
      b = encoded.charCodeAt(i++) - 63;
      value |= (b & 31) << n;
      n += 5;
    } while (b >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  const points: Point[] = [];
  while (i < encoded.length) {
    y += next();
    x += next();
    points.push([x / 1e5, y / 1e5]);
  }
  return points;
}
const routeRequest = z.object({
  guests: z.array(guestSchema.pick({ origin: true, mode: true })).max(6),
  ids: z.array(z.string().max(30)).max(6),
  time: tableSchema.shape.time,
  arrival: z.string().datetime().optional(),
});
const query = `query Dinner($origin:PlanLabeledLocationInput!,$destination:PlanLabeledLocationInput!,$modes:PlanModesInput!,$dateTime:PlanDateTimeInput){
 planConnection(origin:$origin,destination:$destination,modes:$modes,dateTime:$dateTime,first:1){
 edges{node{duration legs{legGeometry{points}}}}}
}`;
const place = ([longitude, latitude]: Point) => ({
  location: { coordinate: { latitude, longitude } },
});
export async function tripBatch(endpoint: string, data: z.infer<typeof routeRequest>) {
  const output: Trips = {};
  const tasks = Array.from(new Set(data.ids)).flatMap((id) => {
    const venue = venues.find((v) => v.id === id);
    if (!venue) return [];
    return data.guests
      .filter((g) => g.origin)
      .map((g) => async () => {
        const modes =
          g.mode === "metro"
            ? { transitOnly: true }
            : {
                directOnly: true,
                direct: [{ drive: "CAR", bike: "BICYCLE", walk: "WALK" }[g.mode]],
              };
        const variables = {
          origin: place(origins[g.origin]),
          destination: place(venue.point),
          modes,
          dateTime: data.arrival ? { latestArrival: data.arrival } : {},
        };
        const r = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, variables }),
          signal: AbortSignal.timeout(3500),
        });
        if (!r.ok) return;
        const it = (await r.json()).data?.planConnection?.edges?.[0]?.node;
        if (!it || !Number.isFinite(it.duration) || it.duration <= 0) return;
        const path: Point[] = it.legs.flatMap((l: { legGeometry?: { points: string } }) =>
          decodeShape(l.legGeometry?.points || ""),
        );
        if (path.length >= 2)
          output[routeKey(g, venue, data.time)] = {
            path,
            minutes: Math.ceil(it.duration / 60),
            estimated: false,
          };
      });
  });
  await Promise.allSettled(tasks.map((f) => f()));
  return output;
}
type Room = { revision: number; snapshot: Snapshot; expires: number; clients: Set<Response> };
export class Tables {
  readonly rooms = new Map<string, Room>();
  constructor(private now = Date.now) {}
  sweep() {
    for (const [id, room] of this.rooms)
      if (room.expires <= this.now()) {
        this.rooms.delete(id);
        for (const client of room.clients) {
          client.write("event: expired\ndata: {}\n\n");
          client.end();
        }
      }
  }
  create(snapshot: Snapshot) {
    this.sweep();
    if (this.rooms.size >= 200) return null;
    const id = randomBytes(24).toString("hex");
    this.rooms.set(id, {
      revision: 0,
      snapshot,
      expires: this.now() + 2 * 3600000,
      clients: new Set(),
    });
    setTimeout(() => this.sweep(), 2 * 3600000 + 1).unref();
    return id;
  }
  get(id: string) {
    this.sweep();
    return this.rooms.get(id);
  }
  update(room: Room, revision: number, snapshot: Snapshot) {
    if (room.revision !== revision) return false;
    room.revision++;
    room.snapshot = snapshot;
    for (const client of room.clients) client.write(event(room));
    return true;
  }
}
const state = ({ snapshot, revision }: Room) => ({ snapshot, revision });
const event = (room: Room) => "data: " + JSON.stringify(state(room)) + "\n\n";
export function addMontreal(app: Express) {
  const tables = new Tables();
  const api = express.Router();
  const path = resolve(process.cwd(), "public/montreal-updates.json");
  let loaded = -1;
  api.use((_req, _res, next) => {
    try {
      const stat = statSync(path, { throwIfNoEntry: false });
      if (stat && stat.mtimeMs !== loaded) {
        applyUpdate(JSON.parse(readFileSync(path, "utf8")));
        loaded = stat.mtimeMs;
      }
    } catch {
      /* Invalid or incomplete update. Keep the previous validated snapshot. */
    }
    next();
  });
  api.use(express.json({ limit: "16kb" }));
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.get("sec-fetch-site") === "cross-site") {
      res.sendStatus(403);
      return;
    }
    next();
  });
  addDeviceSpeech(api);
  const useSearch = (req: express.Request) =>
    !!process.env.SERPAPI_API_KEY &&
    !process.env.MONTREAL_PLACES_KEY &&
    process.env.MONTREAL_SERPAPI === "1" &&
    req.get("sec-fetch-site") === "same-origin" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.get("host") ?? "") &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "");
  api.get("/config", (req, res) => {
    const token = process.env.MAPBOX_PUBLIC_TOKEN;
    const state = useRelay() ? "local" : voiceState();
    res.json({
      map: token?.startsWith("pk.") ? token : "",
      catalogVersion: 2,
      routes: !!process.env.OTP_GRAPHQL_URL,
      voice: state === "local" || state === "external" || state === "online",
      realtimeTest: state === "local",
      conciergeProtocol: 3,
      deviceSpeech: deviceSpeechAvailable(),
      voiceState: state,
      voiceModel:
        state === "disabled"
          ? null
          : process.env.MTL_VOICE_MODEL
            ? /^openai\/gpt-realtime[-.\d]*(?:-mini)?$/.test(process.env.MTL_VOICE_MODEL)
              ? process.env.MTL_VOICE_MODEL
              : "custom"
            : realtimeModel(),
      places: useSearch(req) ? venues.map((v) => v.id) : Object.keys(placeIds()),
      searchLookup: useSearch(req),
      posts: readPosts(process.env.MONTREAL_INSTAGRAM_POSTS),
    });
  });
  api.get("/knowledge", (_req, res) => {
    res.json(knowledge());
  });
  // Never copy live Google content into the permanent catalog or illustrated map.
  let lookups = 0,
    since = 0;
  api.get("/places/:venue", async (req, res) => {
    const ids = placeIds();
    const search = useSearch(req);
    if (
      search
        ? !venues.some((v) => v.id === req.params.venue)
        : !Object.hasOwn(ids, req.params.venue)
    ) {
      res.sendStatus(404);
      return;
    }
    if (Date.now() - since > 60000) {
      since = Date.now();
      lookups = 0;
    }
    if (++lookups > 20) {
      res.sendStatus(429);
      return;
    }
    try {
      const language = req.query.lang === "fr" ? "fr" : "en";
      res.json(
        search
          ? await liveMapSearch(req.params.venue, language)
          : await livePlace(ids[req.params.venue], language),
      );
    } catch {
      res.sendStatus(503);
    }
  });
  api.post("/routes", async (req, res) => {
    const parsed = routeRequest.safeParse(req.body);
    if (!parsed.success) {
      res.sendStatus(400);
      return;
    }
    const url = process.env.OTP_GRAPHQL_URL;
    if (!url) {
      res.sendStatus(503);
      return;
    }
    res.json(await tripBatch(url, parsed.data));
  });
  api.post("/share", (req, res) => {
    const snapshot = snapshotSchema.safeParse(req.body);
    if (!snapshot.success) {
      res.sendStatus(400);
      return;
    }
    const id = tables.create(snapshot.data);
    if (!id) {
      res.sendStatus(429);
      return;
    }
    res.status(201).json({ id });
  });
  api.get("/share/:id", (req, res) => {
    const room = tables.get(req.params.id);
    if (!room) {
      res.sendStatus(404);
      return;
    }
    if (!req.get("accept")?.includes("text/event-stream")) {
      res.json(state(room));
      return;
    }
    if (room.clients.size >= 12) {
      res.sendStatus(429);
      return;
    }
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    room.clients.add(res);
    res.write(event(room));
    const keepAlive = setInterval(() => {
      tables.sweep();
      if (!res.writableEnded) res.write(": ping\n\n");
    }, 20000);
    keepAlive.unref();
    res.on("close", () => {
      clearInterval(keepAlive);
      room.clients.delete(res);
    });
  });
  api.put("/share/:id", (req, res) => {
    const room = tables.get(req.params.id);
    if (!room) {
      res.sendStatus(404);
      return;
    }
    const parsed = snapshotSchema.safeParse(req.body?.snapshot);
    if (!parsed.success) {
      res.sendStatus(400);
      return;
    }
    const ok = tables.update(room, req.body.revision, parsed.data);
    res.status(ok ? 200 : 409).json(state(room));
  });
  app.use("/api/mtl", api);
}
export function readPosts(raw?: string) {
  const posts: Record<string, string> = {};
  try {
    const values = JSON.parse(raw || "{}");
    for (const { id } of venues)
      if (typeof values[id] === "string" && /^(p|reel)\/[a-zA-Z0-9_-]{4,60}$/.test(values[id]))
        posts[id] = values[id];
  } catch {}
  return posts;
}
