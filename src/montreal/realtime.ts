import type { Server, IncomingMessage } from "node:http";
import { AccessToken } from "livekit-server-sdk";
import { HttpsProxyAgent } from "https-proxy-agent";
import { WebSocket, WebSocketServer } from "ws";
import { z } from "zod";
import {
  welcome,
  instructionsFor,
  realtimeDefault,
  toolHelp,
  toAction,
  updateParameters,
} from "./concierge";
import { navigationKinds } from "./guide";
import { voiceConfigured } from "./worker";

export const realtimeModel = () => process.env.MTL_VOICE_MODEL || realtimeDefault;
export function canRelay() {
  return (
    process.env.BIND_HOST === "127.0.0.1" &&
    voiceConfigured() &&
    /^openai\/gpt-realtime(?:-[\d.]+)?(?:-mini)?$/.test(realtimeModel())
  );
}
export function useRelay() {
  return process.env.MONTREAL_VOICE_TRANSPORT === "local" && canRelay();
}

export function allowedClient(req: IncomingMessage) {
  const host = req.headers.host || "";
  return (
    req.socket.remoteAddress === "127.0.0.1" &&
    /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) &&
    req.headers.origin === "http://" + host &&
    (!req.headers["sec-fetch-site"] || req.headers["sec-fetch-site"] === "same-origin")
  );
}

export function configuration(fr: boolean) {
  const format = { type: "audio/pcm", rate: 24000 };
  const parameters = z.toJSONSchema(updateParameters, { target: "draft-7" });
  delete parameters.$schema;
  return {
    type: "session.update",
    session: {
      type: "realtime",
      instructions: instructionsFor(fr),
      output_modalities: ["audio"],
      audio: {
        input: {
          format,
          transcription: { model: "gpt-4o-mini-transcribe" },
          turn_detection: {
            type: "server_vad",
            threshold: 0.5,
            silence_duration_ms: 480,
            prefix_padding_ms: 300,
            interrupt_response: true,
            create_response: false,
          },
        },
        output: { voice: "marin", format },
      },
      tool_choice: "auto",
      tools: [
        {
          type: "function",
          name: "readTable",
          description: toolHelp.readTable,
          parameters: { type: "object", properties: {} },
        },
        { type: "function", name: "updateTable", description: toolHelp.updateTable, parameters },
      ],
    },
  };
}

export function plannerAction(name: string, args: string) {
  if (name === "readTable") {
    try {
      return z.strictObject({}).safeParse(JSON.parse(args)).success ? {} : null;
    } catch {
      return null;
    }
  }
  if (name !== "updateTable") return null;
  try {
    const input = updateParameters.strict().safeParse(JSON.parse(args));
    return input.success ? toAction(input.data) : null;
  } catch {
    return null;
  }
}

// Local one-diner transport. The browser cannot choose the gateway, credentials,
// instructions or tools, and receives no inference grant or provider event stream.
async function connect(client: WebSocket, fr: boolean, test: boolean) {
  const grant = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
    identity: "agent",
    ttl: "60s",
  });
  grant.addInferenceGrant({ perform: true });
  const token = await grant.toJwt();
  if (client.readyState !== WebSocket.OPEN) return;
  const proxy = process.env.WSS_PROXY || process.env.HTTPS_PROXY;
  const url = new URL("wss://agent-gateway.livekit.cloud/v1/realtime");
  url.searchParams.set("model", realtimeModel());
  const ai = new WebSocket(url, {
    agent: proxy ? new HttpsProxyAgent(proxy) : undefined,
    headers: { Authorization: "Bearer " + token },
    handshakeTimeout: 12000,
    perMessageDeflate: false,
  });
  let ready = false,
    closed = false,
    guestTalking = false,
    rounds = 0,
    lastItem = "",
    audioMs = 0;
  const pending = new Set<string>();
  let opening = false;
  let turn = 0,
    awaiting = false,
    inputId = "";
  let fallback: ReturnType<typeof setTimeout> | undefined;
  const planned = z.strictObject({
    type: z.literal("planned"),
    turn: z.number().int(),
    outcome: z.enum(["pass", "applied", "empty"]),
  });
  let lastEdit = 0;
  const navigation = z.strictObject({
    type: z.literal("navigate"),
    reason: z.enum(navigationKinds),
    quiet: z.boolean(),
  });
  const emit = (event: object) => {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify(event));
  };
  const send = (event: object) => {
    if (ai.readyState === WebSocket.OPEN) ai.send(JSON.stringify(event));
  };
  const close = (reason?: string) => {
    if (closed) return;
    closed = true;
    clearTimeout(fallback);
    clearTimeout(startup);
    clearTimeout(limit);
    clearTimeout(idle);
    if (reason) emit({ type: "error", reason });
    client.close();
    if (ai.readyState === WebSocket.CONNECTING) ai.terminate();
    else ai.close();
  };
  const startup = setTimeout(() => close("connection"), 18000);
  const limit = setTimeout(() => close("limit"), test ? 65000 : 15 * 60 * 1000);
  const idle = setTimeout(() => close("idle"), 75000);
  client.on("close", () => close());
  client.on("error", () => close());
  ai.on("error", () => close("connection"));
  ai.on("unexpected-response", (_, res) => {
    res.resume();
    close(
      res.statusCode === 429
        ? "quota"
        : res.statusCode === 401 || res.statusCode === 403
          ? "access"
          : "connection",
    );
  });
  ai.on("close", () => close("connection"));
  // The browser already knows the starting screen. The model's very first
  // generation is the greeting, with no preliminary tool-call audio.
  function greet(stage: "menu" | "party" | "resume") {
    if (!opening) return;
    opening = false;
    clearTimeout(fallback);
    send({
      type: "response.create",
      response: { instructions: welcome(fr, stage), tool_choice: "none" },
    });
  }
  // Let the UI commit an unambiguous request before generating speech.
  // A missing transcript or an older client must never stall a conversation.
  function reply(outcome: "pass" | "applied" | "empty" = "pass") {
    if (!awaiting || guestTalking) return;
    awaiting = false;
    clearTimeout(fallback);
    const cue =
      outcome === "applied"
        ? "The map already applied this request. A restaurant selection opens its menu immediately. Do not repeat the change. For a simple visual request give only a brief acknowledgement. For a question about the results, use readTable first."
        : "The map applied this filter and found zero matches. Say that briefly. Ask before relaxing any filter.";
    send(
      outcome === "pass"
        ? { type: "response.create" }
        : {
            type: "response.create",
            response: { instructions: instructionsFor(fr) + "\n" + cue },
          },
    );
  }
  function result(id: string, value: unknown) {
    if (!pending.delete(id)) return;
    send({
      type: "conversation.item.create",
      item: { type: "function_call_output", call_id: id, output: JSON.stringify(value) },
    });
    if (!pending.size && !guestTalking) send({ type: "response.create" });
  }
  client.on("message", (data, binary) => {
    if (!ready || closed) return;
    if (binary) {
      if (
        !Buffer.isBuffer(data) ||
        !data.length ||
        data.length % 2 ||
        data.length > 8192 ||
        ai.bufferedAmount > 196608
      )
        return close("audio");
      send({ type: "input_audio_buffer.append", audio: data.toString("base64") });
      return;
    }
    try {
      const msg = JSON.parse(data.toString());
      if (msg.type === "result" && msg.id === "opening" && opening) {
        const stage =
          msg.value?.screen === "menu"
            ? "menu"
            : msg.value?.guide?.stage === "party"
              ? "party"
              : "resume";
        greet(stage);
        return;
      }
      if (msg.type === "planned") {
        const plan = planned.safeParse(msg);
        if (plan.success && plan.data.turn === turn) reply(plan.data.outcome);
        return;
      }
      if (msg.type === "navigate" && !test) {
        const event = navigation.safeParse(msg);
        if (!event.success || Date.now() - lastEdit < 350) return;
        lastEdit = Date.now();
        // Invalidate old selections without giving a tap its own turn.
        // Even an older client requesting a spoken hint stays silent.
        send({
          type: "conversation.item.create",
          item: {
            type: "message",
            role: "user",
            content: [
              {
                type: "input_text",
                text:
                  "[Selection changed: " +
                  event.data.reason +
                  ". Silent context only. Check the selection if the diner refers to it.]",
              },
            ],
          },
        });
        return;
      }
      if (msg.type === "result" && pending.has(msg.id))
        result(msg.id, msg.value ?? { error: "Missing result" });
      if (
        msg.type === "cut" &&
        msg.id === lastItem &&
        Number.isInteger(msg.ms) &&
        msg.ms >= 0 &&
        msg.ms < audioMs
      ) {
        send({
          type: "conversation.item.truncate",
          item_id: lastItem,
          content_index: 0,
          audio_end_ms: msg.ms,
        });
      }
    } catch {
      close("protocol");
    }
  });
  ai.on("message", (raw) => {
    if (closed) return;
    try {
      const ev = JSON.parse(raw.toString());
      switch (ev.type) {
        case "session.created":
          send(configuration(fr));
          break;
        case "session.updated":
          if (ready) return;
          ready = true;
          clearTimeout(startup);
          emit({ type: "ready", model: realtimeModel(), direct: true });
          if (!test) {
            opening = true;
            emit({ type: "tool", id: "opening", action: {} });
            fallback = setTimeout(() => greet("party"), 1200);
          }
          break;
        case "input_audio_buffer.speech_started":
          idle.refresh();
          clearTimeout(fallback);
          awaiting = false;
          turn++;
          inputId = ev.item_id || "";
          guestTalking = true;
          opening = false;
          pending.clear();
          rounds = 0;
          emit({ type: "speech" });
          break;
        case "input_audio_buffer.speech_stopped":
          if (inputId && ev.item_id && ev.item_id !== inputId) break;
          guestTalking = false;
          awaiting = true;
          clearTimeout(fallback);
          fallback = setTimeout(() => reply(), 1800);
          break;
        case "conversation.item.input_audio_transcription.failed":
          if (!inputId || inputId === ev.item_id) reply();
          break;
        case "conversation.item.input_audio_transcription.completed":
          if (inputId && ev.item_id !== inputId) break;
          emit({ type: "heard", turn, text: ev.transcript?.slice(0, 750) });
          break;
        case "response.output_audio_transcript.delta":
          emit({ type: "caption", text: ev.delta });
          break;
        case "response.output_audio.delta": {
          if (guestTalking) break;
          if (client.readyState !== WebSocket.OPEN || client.bufferedAmount > 960000)
            return close("audio");
          if (lastItem !== ev.item_id) {
            lastItem = ev.item_id;
            audioMs = 0;
            emit({ type: "audio", id: lastItem });
          }
          const chunk = Buffer.from(ev.delta, "base64");
          audioMs += chunk.length / 48;
          client.send(chunk);
          break;
        }
        case "response.done": {
          if (ev.response.status === "cancelled" || guestTalking) break;
          if (ev.response.status !== "completed") {
            const code = ev.response.status_details?.error?.code || "";
            return close(/quota|rate_limit|billing/i.test(code) ? "quota" : "response");
          }
          const calls = ev.response.output.filter(
            (o: { type: string }) => o.type === "function_call",
          );
          if (!calls.length) {
            opening = false;
            emit({ type: "done" });
            break;
          }
          if (++rounds > 6 || calls.length > 6) return close("tools");
          for (const item of calls) pending.add(item.call_id);
          for (const item of calls) {
            const action = plannerAction(item.name, item.arguments);
            if (action) emit({ type: "tool", id: item.call_id, action });
            else result(item.call_id, { error: "Invalid tool fields. Read the table and retry." });
          }
          break;
        }
        case "error": {
          const code = String(ev.error?.code || "");
          close(/quota|rate_limit|billing/i.test(code) ? "quota" : "model");
          break;
        }
      }
    } catch {
      close("protocol");
    }
  });
}
export function attachRealtime(server: Server) {
  if (!useRelay()) return;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 65536, perMessageDeflate: false });
  let last = 0;
  server.on("upgrade", (req, socket, head) => {
    if (!allowedClient(req) || !/^\/api\/mtl\/realtime\?(en|fr)(&test)?$/.test(req.url || "")) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    if (wss.clients.size || Date.now() - last < 2500) {
      socket.end("HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      last = Date.now();
      ws.on("error", () => ws.terminate());
      void connect(ws, req.url!.includes("?fr"), req.url!.endsWith("&test")).catch(() =>
        ws.close(1011),
      );
    });
  });
  server.on("close", () => {
    for (const ws of wss.clients) ws.terminate();
    wss.close();
  });
}
