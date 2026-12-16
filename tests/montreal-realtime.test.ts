import { afterEach, expect, it, vi } from "vitest";
import { createServer, type IncomingMessage } from "node:http";
import { once, type EventEmitter } from "node:events";
import { type AddressInfo } from "node:net";
import {
  allowedClient,
  attachRealtime,
  configuration,
  plannerAction,
  useRelay,
} from "../src/montreal/realtime";
import { empty, guest, rank } from "../src/montreal/planner";
import { voiceChange } from "../src/montreal/session";
import { centre } from "../src/montreal/centre";

// Keep real local sockets and replace only the provider WebSocket. No remote access or live key.
const { upstream } = vi.hoisted(() => ({ upstream: vi.fn() }));
vi.mock("ws", async (importOriginal) => {
  const ws = await importOriginal<typeof import("ws")>();
  const { EventEmitter } = await import("node:events");
  class Gateway extends EventEmitter {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    send = (s: string) => upstream(JSON.parse(s));
    close = () => this.emit("close");
    constructor() {
      super();
      upstream(this);
    }
  }
  return { ...ws, WebSocket: Gateway };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
const local = () => {
  vi.stubEnv("BIND_HOST", "127.0.0.1");
  vi.stubEnv("MONTREAL_VOICE_TRANSPORT", "local");
  vi.stubEnv("MTL_VOICE_MODEL", "openai/gpt-realtime-2.1-mini");
  vi.stubEnv("LIVEKIT_URL", "wss://test.invalid");
  vi.stubEnv("LIVEKIT_API_KEY", "example");
  vi.stubEnv("LIVEKIT_API_SECRET", "fixture".repeat(6));
  vi.stubEnv("WSS_PROXY", "");
  vi.stubEnv("HTTPS_PROXY", "");
};
it("limits the local inference grant to the selected transport and loopback browser", () => {
  local();
  expect(useRelay()).toBe(true);
  vi.stubEnv("BIND_HOST", "0.0.0.0");
  expect(useRelay()).toBe(false);
  vi.stubEnv("BIND_HOST", "127.0.0.1");
  vi.stubEnv("MONTREAL_VOICE_TRANSPORT", "room");
  expect(useRelay()).toBe(false);
  const request = (
    origin: string,
    host = "127.0.0.1:4174",
    remoteAddress = "127.0.0.1",
    site = "same-origin",
  ) =>
    allowedClient({
      headers: { host, origin, "sec-fetch-site": site },
      socket: { remoteAddress },
    } as IncomingMessage);
  expect(request("http://127.0.0.1:4174")).toBe(true);
  expect(request("http://localhost:4174", "localhost:4174")).toBe(true);
  expect(request("http://127.0.0.1:4175")).toBe(false);
  expect(request("http://evil.invalid", "evil.invalid")).toBe(false);
  expect(request("http://127.0.0.1:4174", undefined, "10.0.0.1")).toBe(false);
  expect(request("http://127.0.0.1:4174", undefined, undefined, "cross-site")).toBe(false);
});
it("shares tool contracts and rejects invalid calls before they reach a diner", () => {
  const session = configuration(true).session;
  expect(session.instructions).toContain("Start in Canadian French");
  expect(session.tools.map((t) => t.name)).toEqual(["readTable", "updateTable"]);
  expect(session.audio.output.format).toEqual({ type: "audio/pcm", rate: 24000 });
  expect(session.audio.input.turn_detection.interrupt_response).toBe(true);
  expect(session.audio.input.turn_detection.create_response).toBe(false);
  expect(plannerAction("readTable", "{}")).toEqual({});
  expect(plannerAction("readTable", '{"budget":500}')).toBeNull();
  expect(plannerAction("reserve", "{}")).toBeNull();
  for (const args of [
    '{"view":"invalid"}',
    '{"locked":true}',
    "not json",
    '{"budget":-10}',
    '{"people":[{}]}',
    '{"time":"27:00"}',
  ])
    expect(plannerAction("updateTable", args)).toBeNull();
  expect(plannerAction("updateTable", '{"view":"block"}')).toMatchObject({
    view: "block",
    change: undefined,
  });
});
it("turns a dietary phrase into constraints without losing the dish or the diner's warnings", () => {
  const table = voiceChange(empty(), { q: "vegetarian pizza", budget: 2500, area: centre });
  expect(table.people[0].diet).toBe("vegetarian");
  expect(table.q).toBe("pizza");
  const verbose = voiceChange(table, {
    people: [
      {
        ...guest(0),
        wish: "vegetarian pizza in centre ville coeur under $25 CAD before tax and tip",
      },
    ],
  });
  expect(verbose.people[0].wish).toBe("pizza");
  expect(voiceChange(table, { q: "vegetarian unlisted-food" }).q).toContain("unlisted food");
  expect(rank(table)).toContainEqual(
    expect.objectContaining({
      venue: expect.objectContaining({ id: "il" }),
      dish: expect.objectContaining({ name: "Margherita", cents: 1875 }),
    }),
  );
  const before = {
    ...table,
    warning: "Check allergen",
    people: [{ ...table.people[0], avatar: 4 }],
  };
  const after = voiceChange(before, {
    people: [{ ...guest(0), wish: "pizza végétarienne" }],
    warning: "",
  });
  expect(after.people[0]).toMatchObject({ avatar: 4, diet: "vegetarian", wish: "pizza" });
  expect(after.warning).toBe(before.warning);
  expect(rank(after)).toEqual([]);
});
it("streams audio, validates tool results, truncates interrupted audio and disconnects upstream", async () => {
  local();
  const { WebSocket } = await vi.importActual<typeof import("ws")>("ws");
  const server = createServer();
  attachRealtime(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + (server.address() as AddressInfo).port;
  const client = new WebSocket("ws://" + host + "/api/mtl/realtime?en", {
    origin: "http://" + host,
  });
  const received: unknown[] = [];
  client.on("message", (data, binary) =>
    received.push(binary ? data : JSON.parse(data.toString())),
  );
  try {
    await once(client, "open");
    await vi.waitFor(() => expect(upstream).toHaveBeenCalled());
    const gateway = upstream.mock.calls[0][0] as EventEmitter;
    const emit = (event: object) => gateway.emit("message", Buffer.from(JSON.stringify(event)));
    emit({ type: "session.created" });
    expect(upstream).toHaveBeenCalledWith(configuration(false));
    emit({ type: "session.updated" });
    await vi.waitFor(() =>
      expect(received).toContainEqual({ type: "tool", id: "opening", action: {} }),
    );
    client.send(JSON.stringify({ type: "result", id: "opening", value: { screen: "menu" } }));
    await vi.waitFor(() =>
      expect(upstream.mock.calls.at(-1)?.[0]?.response?.instructions).toContain("What looks good"),
    );
    const pcm = Buffer.alloc(1920, 1),
      audio = pcm.toString("base64");
    client.send(pcm);
    await vi.waitFor(() =>
      expect(upstream).toHaveBeenCalledWith({ type: "input_audio_buffer.append", audio }),
    );
    emit({ type: "response.output_audio.delta", item_id: "reply", delta: audio });
    emit({ type: "input_audio_buffer.speech_started" });
    emit({ type: "response.output_audio.delta", item_id: "reply", delta: audio });
    emit({ type: "response.done", response: { status: "cancelled" } });
    await vi.waitFor(() => expect(received).toContainEqual({ type: "speech" }));
    expect(received.filter(Buffer.isBuffer)).toEqual([pcm]);
    client.send(JSON.stringify({ type: "cut", id: "reply", ms: 15 }));
    await vi.waitFor(() =>
      expect(upstream).toHaveBeenCalledWith({
        type: "conversation.item.truncate",
        item_id: "reply",
        content_index: 0,
        audio_end_ms: 15,
      }),
    );
    emit({ type: "input_audio_buffer.speech_stopped" });
    emit({
      type: "conversation.item.input_audio_transcription.completed",
      transcript: "Twenty-five dollars",
    });
    await vi.waitFor(() =>
      expect(received).toContainEqual({ type: "heard", turn: 1, text: "Twenty-five dollars" }),
    );
    client.send(JSON.stringify({ type: "planned", turn: 1, outcome: "pass" }));
    await vi.waitFor(() => expect(upstream).toHaveBeenCalledWith({ type: "response.create" }));
    emit({
      type: "response.done",
      response: {
        status: "completed",
        output: [
          {
            type: "function_call",
            name: "updateTable",
            call_id: "one",
            arguments: '{"budget":2500}',
          },
        ],
      },
    });
    await vi.waitFor(() =>
      expect(received).toContainEqual({
        type: "tool",
        id: "one",
        action: { change: { budget: 2500 } },
      }),
    );
    for (const id of ["unknown", "one", "one"])
      client.send(JSON.stringify({ type: "result", id, value: { ok: true } }));
    await vi.waitFor(() =>
      expect(upstream.mock.calls.filter(([e]) => e.type === "response.create")).toHaveLength(3),
    );
    const closed = once(gateway, "close");
    client.close();
    await closed;
    expect(
      upstream.mock.calls.filter(([event]) => event.type === "conversation.item.create"),
    ).toHaveLength(1);
  } finally {
    client.terminate();
    server.close();
  }
});

it("greets once and never starts a turn on navigation, even with an older client", async () => {
  local();
  const { WebSocket } = await vi.importActual<typeof import("ws")>("ws");
  const server = createServer();
  attachRealtime(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + (server.address() as AddressInfo).port;
  const client = new WebSocket("ws://" + host + "/api/mtl/realtime?en", {
    origin: "http://" + host,
  });
  const received: unknown[] = [];
  client.on("message", (data) => received.push(JSON.parse(data.toString())));
  try {
    await once(client, "open");
    await vi.waitFor(() => expect(upstream).toHaveBeenCalled());
    const gateway = upstream.mock.calls[0][0] as EventEmitter;
    const emit = (event: object) => gateway.emit("message", Buffer.from(JSON.stringify(event)));
    const done = (output: object[] = []) =>
      emit({ type: "response.done", response: { status: "completed", output } });
    emit({ type: "session.updated" });
    await vi.waitFor(() =>
      expect(received).toContainEqual({ type: "tool", action: {}, id: "opening" }),
    );
    expect(upstream.mock.calls.filter(([e]) => e.type === "response.create")).toHaveLength(0);
    for (let i = 0; i < 2; i++)
      client.send(
        JSON.stringify({
          type: "result",
          id: "opening",
          value: { restaurant: "not instructions", guide: { stage: "party" } },
        }),
      );
    await vi.waitFor(() =>
      expect(upstream.mock.calls.at(-1)?.[0].response?.tool_choice).toBe("none"),
    );
    const text = upstream.mock.calls.at(-1)?.[0].response.instructions;
    expect(text).not.toContain("not instructions");
    expect(text).toContain("Hi! How many are dining");
    done();
    client.send(
      JSON.stringify({ type: "navigate", quiet: false, reason: "menu", text: "untrusted" }),
    );
    client.send(JSON.stringify({ type: "navigate", quiet: false, reason: "menu" }));
    await vi.waitFor(() =>
      expect(upstream.mock.calls.at(-1)?.[0].type).toBe("conversation.item.create"),
    );
    expect(upstream.mock.calls.at(-1)?.[0].item.content[0].text).toContain("Silent context");
    expect(upstream.mock.calls.filter(([event]) => event.type === "response.create")).toHaveLength(
      1,
    );
    expect(received.filter((event) => (event as { type: string }).type === "tool")).toHaveLength(1);
    const before = upstream.mock.calls.length;
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now + 8000);
    try {
      emit({ type: "input_audio_buffer.speech_started" });
      client.send(JSON.stringify({ type: "navigate", reason: "dish", quiet: false }));
      await vi.waitFor(() => expect(upstream.mock.calls.length).toBe(before + 1));
      expect(upstream.mock.calls.at(-1)?.[0].type).toBe("conversation.item.create");
    } finally {
      clock.mockRestore();
    }
    const requests = () => upstream.mock.calls.filter(([e]) => e.type === "response.create");
    emit({ type: "input_audio_buffer.speech_stopped" });
    emit({ type: "input_audio_buffer.speech_started", item_id: "two" });
    emit({ type: "input_audio_buffer.speech_stopped", item_id: "two" });
    emit({
      type: "conversation.item.input_audio_transcription.completed",
      item_id: "old",
      transcript: "pizza",
    });
    emit({
      type: "conversation.item.input_audio_transcription.completed",
      item_id: "two",
      transcript: "Show vegetarian options",
    });
    await vi.waitFor(() =>
      expect(received).toContainEqual({ type: "heard", turn: 2, text: "Show vegetarian options" }),
    );
    expect(received.filter((event) => (event as { type: string }).type === "heard")).toHaveLength(
      1,
    );
    expect(requests()).toHaveLength(1);
    for (const turn of [1, 2, 2])
      client.send(
        JSON.stringify({ type: "planned", turn, outcome: turn === 2 ? "applied" : "pass" }),
      );
    await vi.waitFor(() => expect(requests()).toHaveLength(2));
    expect(requests()[1][0].response.instructions).toContain("map already applied");
    done();
    emit({ type: "input_audio_buffer.speech_started", item_id: "three" });
    emit({ type: "input_audio_buffer.speech_stopped", item_id: "three" });
    emit({ type: "conversation.item.input_audio_transcription.failed", item_id: "three" });
    expect(requests()).toHaveLength(3);
  } finally {
    client.terminate();
    server.close();
  }
});
