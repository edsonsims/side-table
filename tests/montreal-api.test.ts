import { describe, it, expect, vi, afterEach } from "vitest";
import { IncomingMessage, ServerResponse } from "node:http";
import type { Socket } from "node:net";
import { Duplex } from "node:stream";
import type { Express } from "express";
import { buildApp } from "../src/server";
import { fresh } from "../src/montreal/session";
import { empty, example } from "../src/montreal/planner";

// Exercise real Express middleware and HTTP status lines without a network listener.
function request(
  app: Express,
  url: string,
  method = "GET",
  body?: object,
  headers: Record<string, string> = {},
) {
  return new Promise<{ status: number; body: Record<string, unknown> }>((resolve, reject) => {
    const bytes: Buffer[] = [];
    const socket = new Duplex({
      read() {},
      write(chunk, _encoding, done) {
        bytes.push(Buffer.from(chunk));
        done();
      },
    }) as Socket;
    const req = new IncomingMessage(socket);
    req.url = url;
    req.method = method;
    req.httpVersion = "1.1";
    req.httpVersionMajor = 1;
    req.httpVersionMinor = 1;
    const payload = Buffer.from(body ? JSON.stringify(body) : "");
    req.headers = {
      host: "localhost:3000",
      "content-type": "application/json",
      "content-length": String(payload.length),
      ...headers,
    };
    const res = new ServerResponse(req);
    res.assignSocket(socket);
    res.once("error", reject);
    res.once("finish", () => {
      const raw = Buffer.concat(bytes).toString("utf8").split("\r\n\r\n").slice(1).join("\r\n\r\n");
      try {
        resolve({
          status: res.statusCode,
          body: String(res.getHeader("Content-Type")).includes("application/json")
            ? JSON.parse(raw)
            : { raw },
        });
      } catch (e) {
        reject(e);
      }
      socket.destroy();
    });
    app(req, res);
    if (payload.length) req.push(payload);
    // Node marks the parsed message complete before EOF. Otherwise it destroys
    // the mock socket as an aborted request while async handlers await I/O.
    req.complete = true;
    req.push(null);
  });
}
afterEach(() => vi.unstubAllEnvs());
const app = () => buildApp();
describe("Montréal Express integration", () => {
  it("serves the original health endpoint without a database", async () => {
    expect(await request(app(), "/health")).toEqual({ status: 200, body: { ok: true } });
  });
  it("never serves server credentials as configuration", async () => {
    vi.stubEnv("MAPBOX_PUBLIC_TOKEN", "sk.private").stubEnv(
      "OTP_GRAPHQL_URL",
      "https://example.org/private",
    );
    vi.stubEnv("LIVEKIT_API_KEY", "private")
      .stubEnv("LIVEKIT_URL", "wss://private")
      .stubEnv("LIVEKIT_API_SECRET", "private");
    const r = await request(app(), "/api/mtl/config");
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ map: "", voice: true, routes: true });
    expect(JSON.stringify(r.body)).not.toContain("private");
  });
  it("round trips a table and returns current notes to a conflicting editor", async () => {
    const api = app();
    const create = await request(api, "/api/mtl/share", "POST", fresh(empty()));
    expect(create.status).toBe(201);
    expect(create.body.id).toMatch(/^[a-f0-9]{48}$/);
    const url = "/api/mtl/share/" + create.body.id;
    const snapshot = fresh(example());
    const put = await request(api, url, "PUT", { snapshot, revision: 0 });
    expect(put.status).toBe(200);
    const stale = await request(api, url, "PUT", { snapshot: fresh(empty()), revision: 0 });
    expect(stale).toEqual({ status: 409, body: { revision: 1, snapshot } });
    expect((await request(api, url)).body).toEqual(stale.body);
  });
  it("validates shared state, blocks cross-site writes and reports missing routing", async () => {
    vi.stubEnv("OTP_GRAPHQL_URL", "");
    const api = app();
    expect((await request(api, "/api/mtl/share", "POST", { people: [] })).status).toBe(400);
    expect(
      (
        await request(api, "/api/mtl/share", "POST", fresh(example()), {
          "sec-fetch-site": "cross-site",
        })
      ).status,
    ).toBe(403);
    expect((await request(api, "/api/mtl/share/missing")).status).toBe(404);
    expect(
      (await request(api, "/api/mtl/routes", "POST", { guests: [], ids: [], time: "" })).status,
    ).toBe(503);
  });
  it("can check room connectivity without dispatching an agent or allowing media", async () => {
    vi.stubEnv("LIVEKIT_API_KEY", "local-test")
      .stubEnv("LIVEKIT_URL", "wss://example.org")
      .stubEnv("LIVEKIT_API_SECRET", "local-test-secret-for-development-only");
    const api = app();
    const path = "/api/table/voice?city=montreal&probe=1";
    expect((await request(api, path, "POST")).status).toBe(403);
    const { body, status } = await request(
      api,
      path,
      "POST",
      {},
      { "sec-fetch-site": "same-origin", origin: "http://localhost:3000" },
    );
    expect(status).toBe(200);
    const jwt = JSON.parse(Buffer.from(String(body.token).split(".")[1], "base64url").toString());
    expect(jwt.video).toMatchObject({
      roomJoin: true,
      canPublish: false,
      canSubscribe: false,
      canPublishData: false,
    });
    expect(jwt.roomConfig.agents ?? []).toHaveLength(0);
    expect(jwt.sub).toEqual("connection-check");
  });
  it("dispatches the Montréal worker only for the local Montréal client", async () => {
    vi.stubEnv("LIVEKIT_API_KEY", "local-test")
      .stubEnv("LIVEKIT_URL", "wss://example.org")
      .stubEnv("LIVEKIT_API_SECRET", "local-test-secret-for-development-only");
    const service = app(),
      path = "/api/table/voice?city=montreal";
    expect((await request(service, path, "POST")).status).toBe(403);
    const { body, status } = await request(
      service,
      path,
      "POST",
      {},
      { "sec-fetch-site": "same-origin", origin: "http://localhost:3000" },
    );
    expect(status).toBe(200);
    const jwt = JSON.parse(Buffer.from(String(body.token).split(".")[1], "base64url").toString());
    expect(jwt.video.canPublishData).toBe(true);
    expect(jwt.roomConfig.agents[0].agentName).toBe("montreal-concierge");
  });
});

describe("Dish knowledge and live places", () => {
  it("returns dated, attributable entries and never converts a venue gallery into dish evidence", async () => {
    const { body, status } = await request(app(), "/api/mtl/knowledge");
    expect(status).toBe(200);
    expect(body.version).toBe(2);
    const coverage = body.coverage as ReturnType<
      typeof import("../src/montreal/knowledge").knowledge
    >["coverage"];
    expect(coverage.entries).toBeGreaterThanOrEqual(448);
    expect(coverage.descriptions).toBe(coverage.entries);
    expect(coverage.photographed).toBeGreaterThanOrEqual(182);
    expect(coverage.dishPhotos).toBeGreaterThanOrEqual(145);
    expect(coverage.sources).toBeGreaterThanOrEqual(168);
    expect(coverage.downtown).toBeGreaterThanOrEqual(67);
    const rows = body.records as ReturnType<
      typeof import("../src/montreal/knowledge").provenance
    >[];
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    expect(rows.length).toBeGreaterThanOrEqual(139);
    for (const r of rows) {
      expect(r.price.source).toMatch(/^https:/);
      expect(r.price.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.price.status).toBe(r.price.cents === null ? "unknown" : "snapshot");
      if (r.photo) expect(r.photo.source).toMatch(/^https:/);
    }
    expect(
      rows.find((r) => r.venue.id === "union" && r.dish.name === "Coliflor")?.photo?.scope,
    ).toBe("gallery");
    expect(rows.find((r) => r.dish.name === "Goma Vegan Ramen")?.photo?.description?.[0]).toContain(
      "tofu",
    );
  });
  it("allows only configured Google branches, requests attribution and keeps credentials server-side", async () => {
    vi.stubEnv("MONTREAL_PLACES_KEY", "local-test-key").stubEnv(
      "MONTREAL_PLACE_IDS",
      '{"tsuku":"valid-id","lov":"../other","other":"another-id"}',
    );
    const api = app();
    const cfg = (await request(api, "/api/mtl/config")).body;
    expect(cfg.places).toEqual(["tsuku"]);
    expect(JSON.stringify(cfg)).not.toContain("local-test-key");
    const stub = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        displayName: { text: "Tsukuyomi" },
        rating: 4.4,
        googleMapsUri: "https://maps.google.com/example",
        attributions: [{ provider: "Example" }],
        currentOpeningHours: { openNow: true },
      }),
    });
    vi.stubGlobal("fetch", stub);
    try {
      expect((await request(api, "/api/mtl/places/lov")).status).toBe(404);
      expect(stub).not.toHaveBeenCalled();
      const r = await request(api, "/api/mtl/places/tsuku?lang=fr");
      expect(r.status).toBe(200);
      expect(r.body.attributions).toEqual([{ provider: "Example" }]);
      expect(stub.mock.calls[0][0]).toBe(
        "https://places.googleapis.com/v1/places/valid-id?languageCode=fr",
      );
      expect(stub.mock.calls[0][1].headers["X-Goog-FieldMask"]).toContain("attributions");
      expect(stub.mock.calls[0][1].cache).toBe("no-store");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
