import { randomUUID } from "node:crypto";
import path from "node:path";
import { AccessToken, RoomConfiguration, RoomAgentDispatch, TrackSource } from "livekit-server-sdk";
import type { Express } from "express";

export function addVoiceRoutes(app: Express) {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  const enabled = Boolean(LIVEKIT_URL && LIVEKIT_API_KEY && LIVEKIT_API_SECRET);
  app.get("/api/table/voice", (_req, res) => res.json({ enabled }));
  app.get("/table/livekit.js", (_req, res) => {
    const entry = require.resolve("livekit-client");
    res.sendFile(path.join(path.dirname(entry), "livekit-client.umd.js"));
  });

  let lastIssued = 0;
  app.post("/api/table/voice", async (req, res) => {
    // This is a single-laptop mode. Limit credential issuance to the local browser.
    const host = req.get("host") || "";
    if (
      !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) ||
      req.get("sec-fetch-site") !== "same-origin" ||
      req.get("origin") !== `http://${host}`
    ) {
      res
        .status(403)
        .json({ error: "Open this local Side Table instance directly to start the mic." });
      return;
    }
    if (!enabled) {
      res
        .status(503)
        .json({ error: "LiveKit voice isn’t connected. You can still type at the table." });
      return;
    }
    if (Date.now() - lastIssued < 3000) {
      res.status(429).json({ error: "Wait a moment, then try again." });
      return;
    }
    lastIssued = Date.now();
    // The connectivity check joins an empty room with no media or agent privileges.
    const probe = req.query.probe === "1";
    const room = `side-table-${randomUUID()}`;
    const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: probe ? "connection-check" : "table-laptop",
      ttl: probe ? "60s" : "5m",
    });
    token.addGrant({
      room,
      roomJoin: true,
      canPublish: !probe,
      canPublishSources: probe ? [] : [TrackSource.MICROPHONE],
      canSubscribe: !probe,
      canPublishData: !probe,
    });
    token.roomConfig = new RoomConfiguration({
      emptyTimeout: 30,
      departureTimeout: 15,
      maxParticipants: 2,
      agents: probe ? [] : [new RoomAgentDispatch({ agentName: "montreal-concierge" })],
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({ url: LIVEKIT_URL, token: await token.toJwt() });
  });
}
