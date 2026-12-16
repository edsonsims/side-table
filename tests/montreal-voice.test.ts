// @vitest-environment happy-dom
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vitest";
import { useVoice } from "../montreal/live";

it("a LiveKit call authenticates the agent, updates the camera and captions, and stops on disconnect", async () => {
  const mic = vi.fn();
  const disconnect = vi.fn();
  const onAction = vi.fn().mockReturnValue({ advice: "Try a bowl." });
  const rpc = vi.fn(),
    stream = vi.fn(),
    events = vi.fn();
  class Room {
    activeSpeakers = [{ audioLevel: 0.64 }];
    remoteParticipants = new Map([
      ["host", { isAgent: true }],
      ["stranger", { isAgent: false }],
    ]);
    localParticipant = { setMicrophoneEnabled: mic };
    connect = vi.fn();
    startAudio = vi.fn();
    disconnect = disconnect;
    registerRpcMethod = rpc;
    registerTextStreamHandler = stream;
    on = events;
  }
  const guest = { identity: "stranger" },
    host = { identity: "host" };
  vi.stubGlobal("LivekitClient", {
    Room,
    RoomEvent: {
      TrackSubscribed: "audio",
      ParticipantDisconnected: "left",
      Disconnected: "offline",
      ActiveSpeakersChanged: "speaking",
    },
    Track: { Kind: { Audio: "audio" } },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ url: "wss://example.invalid", token: "local-test" }),
    }),
  );
  let api: ReturnType<typeof useVoice>;
  function Test() {
    api = useVoice(
      true,
      false,
      true,
      () => "",
      onAction,
      "room",
      (text) => (text === "second one" ? { screen: "menu", focus: "bishop" } : undefined),
    );
    return createElement("p", {}, api.state + " " + api.caption);
  }
  const element = document.createElement("div");
  const root = createRoot(element);
  try {
    root.render(createElement(Test));
    await vi.waitFor(() => expect(element.textContent).toContain("off"));
    await api!.toggle();
    expect(mic).toHaveBeenCalledWith(true);
    const input = stream.mock.calls[0][1],
      tool = rpc.mock.calls[0][1];
    const send = (s: string, sender = host) => input({ readAll: async () => s }, sender);
    await send("ready");
    await vi.waitFor(() => expect(element.textContent).toContain("listening"));
    await send("error", guest);
    await expect(tool({ callerIdentity: guest.identity, payload: "{}" })).rejects.toThrow();
    expect(onAction).not.toHaveBeenCalled();
    const data = JSON.parse(
      await tool({ callerIdentity: host.identity, payload: '{"view":"block"}' }),
    );
    expect(data.language).toBe("en-CA");
    expect(onAction).toHaveBeenCalledWith({ view: "block" });
    await tool({
      callerIdentity: host.identity,
      payload: '{"menuOrder":"price","change":{"photosOnly":true}}',
    });
    expect(onAction).toHaveBeenLastCalledWith({ menuOrder: "price", change: { photosOnly: true } });
    const invalid = JSON.parse(
      await tool({ callerIdentity: host.identity, payload: '{"menuOrder":"other"}' }),
    );
    expect(invalid.error).toBeTruthy();
    expect(onAction).toHaveBeenCalledTimes(2);
    onAction.mockReturnValueOnce({ screen: "menu", restaurant: "Tsukuyomi" });
    await send(JSON.stringify({ role: "guest", text: "second one" }));
    expect(onAction).toHaveBeenLastCalledWith({ screen: "menu", focus: "bishop" });
    await tool({ callerIdentity: host.identity, payload: '{"screen":"map","focus":"il"}' });
    expect(onAction).toHaveBeenLastCalledWith({});
    await send(JSON.stringify({ role: "guest", text: "error" }));
    await tool({ callerIdentity: host.identity, payload: '{"screen":"map"}' });
    expect(onAction).toHaveBeenLastCalledWith({ screen: "map" });
    await vi.waitFor(() => expect(element.textContent).toBe("listening error"));
    events.mock.calls.find(([name]) => name === "speaking")![1]([{ isAgent: true }]);
    await send(JSON.stringify({ role: "concierge", text: "Try a bowl." }));
    await vi.waitFor(() => expect(element.textContent).toBe("speaking Try a bowl."));
    await vi.waitFor(() => expect(api.energy.current).toBeCloseTo(0.8));
    events.mock.calls.find(([name]) => name === "left")![1]({ isAgent: true });
    await vi.waitFor(() => expect(element.textContent).toContain("off"));
    expect(disconnect).toHaveBeenCalledOnce();
    expect(api!.energy.current).toBe(0);
    await send("ready");
    expect(element.textContent).toContain("off");
  } finally {
    root.unmount();
    vi.unstubAllGlobals();
  }
});

it("never starts dictation or the microphone for a test while configuration is unavailable", async () => {
  const dictation = vi.fn();
  vi.stubGlobal("SpeechRecognition", dictation);
  const root = createRoot(document.createElement("div"));
  let control: ReturnType<typeof useVoice> | undefined;
  function Test() {
    control = useVoice(
      false,
      false,
      false,
      () => "",
      () => ({}),
      "test",
    );
    return null;
  }
  try {
    root.render(createElement(Test));
    await vi.waitFor(() => expect(control).toBeDefined());
    await control!.toggle();
    expect(dictation).not.toHaveBeenCalled();
    expect(control!.state).toBe("off");
  } finally {
    root.unmount();
    vi.unstubAllGlobals();
  }
});

it("gates mic frames until ready, plays responses, interrupts audio and releases the device", async () => {
  const { startRealtime } = await import("../montreal/realtime");
  const track = { stop: vi.fn(), onended: null };
  const getUserMedia = vi.fn(async () => ({
    getTracks: () => [track],
    getAudioTracks: () => [track],
  }));
  const output = { connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  const speaker = { gain: { value: 0 }, connect: vi.fn() };
  const audio = {
    currentTime: 1,
    resume: vi.fn(),
    close: vi.fn(),
    audioWorklet: { addModule: vi.fn() },
    createGain: () => speaker,
    createMediaStreamSource: () => ({ connect: vi.fn() }),
    createBuffer: (_: number, size: number) => ({
      getChannelData: () => new Float32Array(size),
      duration: size / 24000,
    }),
    createBufferSource: () => output,
  };
  const port = {
    onmessage: undefined as undefined | ((e: { data: ArrayBuffer }) => void),
    close: vi.fn(),
  };
  const socket = {
    readyState: 1,
    send: vi.fn(),
    close: vi.fn(),
    onmessage: undefined as undefined | ((e: { data: unknown }) => void),
  };
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal(
    "AudioContext",
    class {
      constructor() {
        return audio;
      }
    },
  );
  vi.stubGlobal(
    "AudioWorkletNode",
    class {
      connect = vi.fn();
      disconnect = vi.fn();
      port = port;
    },
  );
  vi.stubGlobal(
    "WebSocket",
    class {
      static OPEN = 1;
      constructor() {
        return socket;
      }
    },
  );
  const fail = vi.fn(),
    status = vi.fn();
  const act = vi.fn().mockReturnValue({});
  let close: undefined | ReturnType<typeof startRealtime>;
  try {
    close = startRealtime(false, false, {
      status,
      caption: vi.fn(),
      level: vi.fn(),
      act,
      fail,
      report: vi.fn(),
      stop: vi.fn(),
    });
    await vi.waitFor(() => expect(socket.onmessage).toBeDefined());
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        video: false,
        audio: expect.objectContaining({ echoCancellation: true }),
      }),
    );
    const frame = new ArrayBuffer(1920);
    port.onmessage!({ data: frame });
    expect(socket.send).not.toHaveBeenCalled();
    const event = (e: object) => socket.onmessage!({ data: JSON.stringify(e) });
    event({ type: "ready", model: "v2" });
    event({ type: "audio", id: "preamble" });
    socket.onmessage!({ data: frame });
    expect(output.start).not.toHaveBeenCalled();
    event({ type: "tool", action: {}, id: "hello" });
    socket.send.mockClear();
    act.mockClear();
    close.navigate("menu");
    close.navigate("dish");
    close.navigate("guest");
    // Wait beyond the old navigation debounce. Browsing alone must be silent.
    await new Promise((resolve) => setTimeout(resolve, 550));
    expect(socket.send).not.toHaveBeenCalled();
    event({ type: "speech" });
    expect(socket.send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(socket.send.mock.calls[0][0])).toEqual({
      type: "navigate",
      reason: "guest",
      quiet: true,
    });
    event({ type: "heard", text: "Thanks!" });
    expect(act).not.toHaveBeenCalled();
    port.onmessage!({ data: frame });
    expect(socket.send).toHaveBeenCalledWith(frame);
    event({ type: "audio", id: "a" });
    socket.onmessage!({ data: frame });
    expect(speaker.gain.value).toBe(1);
    expect(output.start).toHaveBeenCalled();
    expect(status).toHaveBeenLastCalledWith("speaking");
    audio.currentTime = 1.045;
    event({ type: "speech" });
    expect(output.stop).toHaveBeenCalled();
    expect(JSON.parse(socket.send.mock.calls.at(-1)![0])).toMatchObject({
      type: "cut",
      id: "a",
      ms: expect.any(Number),
    });
    expect(status).toHaveBeenLastCalledWith("listening");
    close();
    expect(track.stop).toHaveBeenCalledOnce();
    expect(port.close).toHaveBeenCalledOnce();
    expect(socket.close).toHaveBeenCalledOnce();
    expect(audio.close).toHaveBeenCalledOnce();
    expect(fail).not.toHaveBeenCalled();
  } finally {
    close?.();
    vi.unstubAllGlobals();
  }
});

it("clears stale voice state when the server disappears and restores it on return", async () => {
  const { useServices } = await import("../montreal/live");
  const config = {
    routes: false,
    map: "",
    posts: {},
    voice: true,
    realtimeTest: true,
    voiceState: "local",
  };
  const fetchConfig = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => config })
    .mockRejectedValueOnce(Error("server stopped"))
    .mockResolvedValue({ ok: true, json: async () => config });
  vi.stubGlobal("fetch", fetchConfig);
  const element = document.createElement("div");
  const root = createRoot(element);
  function Services() {
    const services = useServices();
    return createElement(
      "p",
      {},
      [services.voiceState, services.connected, services.voice, services.realtimeTest].join(" "),
    );
  }
  try {
    root.render(createElement(Services));
    await vi.waitFor(() => expect(element.textContent).toBe("local true true true"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(element.textContent).toBe("offline false false false"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(element.textContent).toBe("local true true true"));
  } finally {
    root.unmount();
    vi.unstubAllGlobals();
  }
});
