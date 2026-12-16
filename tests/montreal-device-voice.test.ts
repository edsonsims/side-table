// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { startDeviceVoice, Utterance } from "../montreal/deviceVoice";

afterEach(() => vi.unstubAllGlobals());

it("keeps quiet lead-in, ignores short noise and waits through brief pauses", () => {
  const part = new Utterance();
  const frame = new ArrayBuffer(1280);
  for (let i = 0; i < 200; i++) expect(part.push(frame, 0)).toBeUndefined();
  expect(part.frames.length).toBe(9);
  part.push(frame, 0.04);
  for (let i = 0; i < 10; i++) part.push(frame, 0);
  expect(part.active).toBe(false);
  for (let i = 0; i < 8; i++) part.push(frame, 0.05);
  expect(part.active).toBe(true);
  for (let i = 0; i < 20; i++) expect(part.push(frame, 0)).toBeUndefined();
  part.push(frame, 0.08);
  for (let i = 0; i < 20; i++) expect(part.push(frame, 0)).toBeUndefined();
  expect(part.push(frame, 0)?.type).toBe("application/octet-stream");
});
it("bounds a single recording to twenty seconds even in a noisy environment", () => {
  const part = new Utterance();
  const frame = new ArrayBuffer(1280);
  for (let i = 0; i < 499; i++) expect(part.push(frame, 0.05)).toBeUndefined();
  expect(part.push(frame, 0.05)?.size).toBe(640000);
});
it("sends speech only to loopback after a pause, then cancels a pending answer on stop", async () => {
  const track = { stop: vi.fn(), onended: null };
  const input = {
    onmessage: undefined as undefined | ((e: { data: ArrayBuffer }) => void),
    close: vi.fn(),
  };
  const audio = {
    resume: vi.fn(),
    close: vi.fn(),
    audioWorklet: { addModule: vi.fn() },
    createMediaStreamSource: () => ({ connect: vi.fn() }),
  };
  const getUserMedia = vi.fn(async () => ({
    getTracks: () => [track],
    getAudioTracks: () => [track],
  }));
  const request = vi.fn((_url: string, _init: RequestInit) => new Promise<Response>(() => {}));
  vi.stubGlobal("fetch", request);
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
      port = input;
      connect = vi.fn();
      disconnect = vi.fn();
    },
  );
  const fail = vi.fn(),
    status = vi.fn();
  const close = startDeviceVoice(true, false, {
    status,
    fail,
    act: vi.fn(),
    level: vi.fn(),
    onText: vi.fn(),
    stop: vi.fn(),
    caption: vi.fn(),
    report: vi.fn(),
  });
  try {
    await vi.waitFor(() => expect(status).toHaveBeenCalledWith("listening"));
    expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ video: false }));
    const send = (n: number) => input.onmessage!({ data: new Int16Array(640).fill(n).buffer });
    for (let i = 0; i < 10; i++) send(0);
    for (let i = 0; i < 6; i++) send(1500);
    expect(request).not.toHaveBeenCalled();
    for (let i = 0; i < 21; i++) send(0);
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0][0]).toBe("/api/mtl/transcribe/fr");
    expect(request.mock.calls[0][1].method).toBe("POST");
    close();
    expect(request.mock.calls[0][1].signal?.aborted).toBe(true);
    expect(track.stop).toHaveBeenCalledOnce();
    expect(audio.close).toHaveBeenCalledOnce();
    expect(input.close).toHaveBeenCalledOnce();
    expect(fail).not.toHaveBeenCalled();
  } finally {
    close();
  }
});
