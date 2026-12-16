import { pizzaMatch, type SpeechStatus } from "./realtime";
import type { Action } from "../src/montreal/session";

// 40 ms PCM frames. Preserve the beginning of quiet words and wait for a
// natural pause. Never keep more than one 20-second utterance.
export class Utterance {
  frames: ArrayBuffer[] = [];
  loud = 0;
  quiet = 0;
  active = false;
  push(frame: ArrayBuffer, rms: number) {
    this.frames.push(frame);
    if (rms > 0.012) {
      this.loud++;
      this.quiet = 0;
    } else this.quiet++;
    if (!this.active) {
      if (this.quiet > 3) this.loud = 0;
      if (this.loud < 3) {
        if (this.frames.length > 9) this.frames.shift();
        return;
      }
      this.active = true;
    }
    if (this.quiet < 21 && this.frames.length < 500) return;
    return new Blob(this.frames, { type: "application/octet-stream" });
  }
}

type DeviceEvents = {
  status: (state: SpeechStatus) => void;
  caption: (text: string) => void;
  report: (text: string) => void;
  level: (n: number) => void;
  act: (action: Action) => object;
  onText: (text: string) => string;
  fail: (reason: string) => void;
  stop: () => void;
};

export function startDeviceVoice(fr: boolean, test: boolean, events: DeviceEvents) {
  const context = new AudioContext({ latencyHint: "interactive" });
  const controller = new AbortController();
  const language = fr && !test ? "fr" : "en";
  const synth = window.speechSynthesis;
  let mic: MediaStream | undefined, worklet: AudioWorkletNode | undefined;
  let closed = false,
    listening = false,
    turn = 0,
    spoken = 0,
    match = "";
  let utterance = new Utterance();
  let timer: ReturnType<typeof setTimeout>;
  let speech: SpeechSynthesisUtterance | undefined;
  const clips: AudioBuffer[] = [];
  function close() {
    if (closed) return;
    closed = true;
    listening = false;
    clearTimeout(timer);
    controller.abort();
    mic?.getTracks().forEach((t) => t.stop());
    worklet?.port.close();
    worklet?.disconnect();
    if (speech) {
      speech.onend = null;
      speech.onerror = null;
      synth.cancel();
    }
    void context.close();
  }
  function listen() {
    if (closed || !worklet) return;
    events.status("listening");
    events.level(0);
    utterance = new Utterance();
    listening = true;
    timer = setTimeout(() => (test ? events.fail("silence") : events.stop()), 30000);
    if (test) {
      events.report(
        turn === 0 ? "1/2 · Listening for a dinner request" : "2/2 · Listening for a follow-up",
      );
      const source = context.createBufferSource();
      source.buffer = clips[turn];
      source.connect(worklet);
      source.start();
    }
  }
  function reply(text: string) {
    events.caption(text);
    let settled = false;
    function finish(ok: boolean) {
      if (settled || closed) return;
      settled = true;
      clearTimeout(timer);
      if (ok) spoken++;
      if (speech) {
        speech.onend = null;
        speech.onerror = null;
        if (!ok) synth.cancel();
        speech = undefined;
      }
      events.level(0);
      if (test && turn === 2) {
        const kept = !!match && pizzaMatch(events.act({})) === match;
        const zoomed = !!document.querySelector('.world[data-pitch="raised"]');
        const passed = kept && zoomed && spoken === 2;
        events.report(
          [
            passed ? "Passed" : "Incomplete",
            "Whisper · 2 transcripts",
            spoken + " spoken replies",
            kept ? "menu matched" : "check filters",
            zoomed ? "3D visible" : "check zoom",
          ].join(" · "),
        );
        events.stop();
        return;
      }
      if (test) match = pizzaMatch(events.act({}));
      timer = setTimeout(listen, 300);
    }
    if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
      timer = setTimeout(() => finish(false), 1700);
      return;
    }
    speech = new SpeechSynthesisUtterance(text);
    speech.lang = language + "-CA";
    const voices = synth.getVoices().filter((v) => v.localService && v.lang.startsWith(language));
    const selected = voices.find((v) => v.lang === speech!.lang) || voices[0];
    if (selected) speech.voice = selected;
    speech.volume = test ? 0 : 1;
    speech.onstart = () => {
      if (!closed) events.status("speaking");
    };
    speech.onboundary = () => {
      if (!closed) events.level(0.84);
    };
    speech.onend = () => finish(true);
    speech.onerror = () => finish(false);
    timer = setTimeout(() => finish(false), 20000);
    synth.speak(speech);
  }
  async function processAudio(audio: Blob) {
    clearTimeout(timer);
    listening = false;
    events.status("connecting");
    events.caption(fr ? "Un instant…" : "One moment…");
    events.level(0.15);
    timer = setTimeout(() => events.fail("decoder"), 22000);
    try {
      const r = await fetch("/api/mtl/transcribe/" + language, {
        method: "POST",
        body: audio,
        signal: controller.signal,
      });
      if (!r.ok) throw Error();
      const { text } = await r.json();
      if (closed) return;
      clearTimeout(timer);
      if (!text) {
        if (test) return events.fail("silence");
        events.caption(fr ? "Pouvez-vous répéter ?" : "Could you say that again?");
        listen();
        return;
      }
      if (!test && /^(stop|stop listening|arrête|arrêter)[.!]?$/i.test(text.trim()))
        return events.stop();
      turn++;
      events.caption(text);
      const result = events.onText(text);
      if (!result) {
        events.stop();
        return;
      }
      timer = setTimeout(() => reply(result), 500);
    } catch {
      if (!closed) events.fail("decoder");
    }
  }
  async function start() {
    await context.resume();
    if (closed) return;
    await context.audioWorklet.addModule("/voice/capture.js");
    if (closed) return;
    const input = (worklet = new AudioWorkletNode(context, "side-table-capture", {
      processorOptions: { rate: 16000 },
      channelCount: 1,
      channelCountMode: "explicit",
    }));
    input.connect(context.destination);
    input.port.onmessage = ({ data }: { data: ArrayBuffer }) => {
      if (closed || !listening) return;
      const samples = new Int16Array(data);
      let energy = 0;
      for (const sample of samples) energy += sample * sample;
      const rms = Math.sqrt(energy / samples.length) / 32768;
      events.level(Math.min(1, rms * 10));
      const wasActive = utterance.active;
      const audio = utterance.push(data, rms);
      if (!wasActive && utterance.active) {
        events.caption("");
        clearTimeout(timer);
      }
      if (audio) void processAudio(audio);
    };
    if (test) {
      clips.push(
        ...(await Promise.all(
          [0, 1].map(async (i) => {
            const r = await fetch("/voice/turn-" + i + ".mp3", { signal: controller.signal });
            if (!r.ok) throw Error();
            return context.decodeAudioData(await r.arrayBuffer());
          }),
        )),
      );
      if (closed) return;
      const pad = context.createConstantSource();
      pad.offset.value = 0;
      pad.connect(input);
      pad.start();
    } else {
      mic = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (closed) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      mic.getAudioTracks()[0].onended = () => {
        if (!closed) events.fail("microphone");
      };
      context.createMediaStreamSource(mic).connect(input);
    }
    clearTimeout(timer);
    listen();
  }
  timer = setTimeout(() => events.fail("microphone"), 30000);
  void start().catch(() => {
    if (!closed) events.fail(test ? "audio" : "microphone");
  });
  return close;
}
