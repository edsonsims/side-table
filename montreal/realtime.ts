import { actionSchema, type Action } from "../src/montreal/session";
import type { NavigationKind } from "../src/montreal/guide";
import { origins, type Diet } from "../src/montreal/catalog";
import type { Table } from "../src/montreal/planner";

export type SpeechStatus = "off" | "listening" | "speaking" | "connecting";
type Events = {
  status: (state: SpeechStatus) => void;
  caption: (s: string) => void;
  level: (value: number) => void;
  act: (action: Action) => object;
  intent?: (text: string) => Action | undefined;
  fail: (reason: string) => void;
  report: (message: string) => void;
  stop: () => void;
};

// Audio travels only after an explicit click. The sample uses the same audio
// graph and planner as the microphone, with generated speech as the source.
export function startRealtime(fr: boolean, test: boolean, events: Events, tour = false) {
  const context = new AudioContext({ latencyHint: "interactive" });
  const controller = new AbortController();
  let socket: WebSocket | undefined,
    mic: MediaStream | undefined,
    worklet: AudioWorkletNode | undefined;
  let stopped = false,
    ready = false,
    speaking = false,
    playAt = 0,
    firstAt = 0,
    item = "",
    caption = "";
  let step = 0,
    heard = 0,
    replies = 0,
    peak = 0,
    match = "",
    zoomed = false;
  let checking: ReturnType<typeof setTimeout> | undefined;

  // Browsing never starts a turn. Only flag the last change when the
  // diner next speaks, so a reference like “this one” stays grounded.
  let pendingSelection: NavigationKind | undefined;
  const tourLimit = tour ? setTimeout(() => events.stop(), 65000) : undefined;
  function navigate(reason: NavigationKind) {
    if (!test && ready && !stopped) pendingSelection = reason;
  }
  const playing = new Set<AudioBufferSourceNode>();
  const timeout = setTimeout(() => events.fail("connection"), 24000);
  function silence() {
    for (const node of playing) {
      node.onended = null;
      node.stop();
    }
    playing.clear();
    playAt = 0;
    speaking = false;
    events.level(0);
  }
  function close() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    clearTimeout(checking);
    clearTimeout(tourLimit);
    silence();
    controller.abort();
    socket?.close();
    mic?.getTracks().forEach((track) => track.stop());
    worklet?.disconnect();
    worklet?.port.close();
    void context.close();
  }
  function send(data: object) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
  }
  const speaker = context.createGain();
  speaker.gain.value = test || tour ? 0 : 1;
  speaker.connect(context.destination);
  function play(bytes: ArrayBuffer) {
    const samples = new Int16Array(bytes);
    if (!samples.length) return;
    const buffer = context.createBuffer(1, samples.length, 24000);
    const out = buffer.getChannelData(0);
    let amplitude = 0;
    for (let i = 0; i < samples.length; i++) {
      out[i] = samples[i] / 32768;
      amplitude = Math.max(amplitude, Math.abs(out[i]));
    }
    peak = Math.max(peak, amplitude);
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.connect(speaker);
    const start = Math.max(playAt, context.currentTime + 0.025);
    if (!firstAt) firstAt = start;
    playAt = start + buffer.duration;
    playing.add(node);
    node.onended = () => {
      playing.delete(node);
      if (!playing.size && !stopped) {
        speaking = false;
        events.status("listening");
        events.level(0);
      }
    };
    node.start(start);
    if (!speaking) {
      speaking = true;
      events.status("speaking");
    }
    events.level(Math.min(1, amplitude * 2));
  }
  const filterTest = test && new URLSearchParams(location.search).get("sample") === "filters";
  let vegetarianPins = false;
  const samples: AudioBuffer[] = [];
  function sample() {
    if (stopped || !worklet) return;
    const node = context.createBufferSource();
    node.buffer = samples[step];
    node.connect(worklet);
    node.start();
    events.report(
      filterTest
        ? step === 0
          ? "1/2 · Vegetarian options"
          : "2/2 · Show me a hamburger"
        : step === 0
          ? "1/2 · Vegetarian pizza, $25 downtown"
          : "2/2 · Zoom to the restaurant",
    );
  }
  function verify(attempts = 12) {
    if (stopped) return;
    // Check the rendered camera and read back the final planner state after React commits.
    if (filterTest) {
      const rows = [...document.querySelectorAll(".match-entry .match-glance")];
      const burgers =
        rows.length > 0 &&
        rows.every((row) => /burger/i.test(row.textContent || "")) &&
        !!document.querySelector('.world[data-diet="vegetarian"] .principal');
      const ok = heard >= 2 && replies >= 2 && vegetarianPins && burgers;
      events.report(
        (ok ? "Passed" : "Incomplete") +
          " · " +
          heard +
          " transcripts · " +
          replies +
          " audio replies · " +
          (vegetarianPins ? "vegetarian pins" : "check vegetarian filter") +
          " · " +
          (burgers ? rows.length + " burger places" : "check burger plates") +
          (ok ? "" : " · " + samplesHeard.join(" / ")),
      );
      events.stop();
      return;
    }
    const raised = zoomed && !!document.querySelector('.world[data-pitch="raised"]');
    const kept = !!match && pizzaMatch(events.act({})) === match;
    if (attempts > 0 && (!raised || !kept || heard < 2)) {
      checking = setTimeout(() => verify(attempts - 1), 250);
      return;
    }
    const ok = heard >= 2 && replies >= 2 && kept && raised;
    events.report(
      (ok ? "Passed" : "Incomplete") +
        " · " +
        heard +
        " transcripts · " +
        replies +
        " audio replies · " +
        (kept ? "menu matched" : "check filters") +
        " · " +
        (raised ? "3D visible" : "check zoom") +
        " · " +
        [...sources].join(", ") +
        (ok ? "" : " · " + samplesHeard.join(" / ")),
    );
    events.stop();
  }
  function finishTurn() {
    if (peak > 0.01) replies++;
    peak = 0;
    if (tour) {
      events.report(
        "Guided test · " +
          replies +
          (replies === 1 ? " audio reply" : " audio replies") +
          " · no microphone",
      );
      return;
    }
    if (!test || step > 1) return;
    if (step === 0) {
      if (filterTest)
        vegetarianPins =
          !!document.querySelector('.world[data-diet="vegetarian"]') &&
          !!document.querySelector(".match-list .match-entry");
      step = 1;
      // Muted test playback never feeds back into the next turn.
      silence();
      sample();
    } else {
      step = 2;
      verify();
    }
  }
  // Recognize a clear request once, regardless of whether the model tool
  // or the finalized input transcript arrives first. Never read assistant words.
  let waitingForGreeting = false;
  let local: Action | undefined;
  let appliedDiets: Diet[] = [];
  const sources = new Set<string>();
  const samplesHeard: string[] = [];
  function apply(action: Action, via: "planner" | "model") {
    const result = events.act(action);
    if (Object.keys(action).length && !("error" in result && result.error)) {
      if (test) {
        const id = pizzaMatch(result);
        if (step === 0 && action.change && id) {
          match = id;
          sources.add("filter " + via);
        }
        if (step === 1 && action.view === "block") {
          zoomed = true;
          sources.add("zoom " + via);
        }
      }
    }
    return result;
  }
  function tool(id: string, action: unknown) {
    const input = actionSchema.safeParse(action);
    if (!input.success) {
      send({
        type: "result",
        id,
        value: {
          error: "Invalid fields. Check the guest, budget and location.",
          origins: Object.keys(origins),
        },
      });
      return;
    }
    const data = input.data;
    // A second tool call can refine the current request, but a stale
    // suggestion must not undo filters that the guest just asked to see.
    if (local && Object.keys(data).length && !data.change?.warning) {
      // Preserve known restrictions across a follow-up (e.g. "a burger"
      // after "vegetarian"). Only an explicit request can remove a diet.
      const preserve = (guest: { diet?: Diet }, index: number) => {
        const diet = appliedDiets[index];
        if (diet === "vegan" || (diet === "vegetarian" && guest.diet === "any")) guest.diet = diet;
      };
      if (data.diner) preserve(data.diner, data.diner.index);
      data.change?.people?.forEach(preserve);
      if (local.change && data.change) Object.assign(data.change, local.change);
      if (local.diner) {
        const { index, ...seat } = local.diner;
        if (data.diner?.index === index) Object.assign(data.diner, seat);
        if (data.change?.people?.[index]) Object.assign(data.change.people[index], seat);
      }
      if (local.screen === "map" && !data.view && !data.dish) data.screen = "map";
    }
    // A late model response to an already resolved pick must not send the
    // diner back to the map or reinterpret the restaurant as a dish filter.
    const picked = local?.screen === "menu" && local.focus && !data.change?.warning;
    const repeatZoom = data.view && data.view === local?.view && Object.keys(data).length === 1;
    const result = picked || repeatZoom ? events.act({}) : apply(data, "model");
    const value =
      id === "opening"
        ? {
            screen: "screen" in result ? result.screen : "map",
            guide: "guide" in result ? result.guide : undefined,
          }
        : { ...result, language: fr ? "fr-CA" : "en-CA", origins: Object.keys(origins) };
    send({ type: "result", id, value });
  }
  async function begin() {
    await context.resume();
    if (stopped) return;
    await context.audioWorklet.addModule("/voice/capture.js");
    if (stopped) return;
    worklet = new AudioWorkletNode(context, "side-table-capture", {
      channelCount: 1,
      channelCountMode: "explicit",
    });
    worklet.connect(context.destination);
    worklet.port.onmessage = ({ data }: { data: ArrayBuffer }) => {
      if (!ready || stopped || socket?.readyState !== WebSocket.OPEN) return;
      if (socket.bufferedAmount > 192000) {
        events.fail("connection");
        return;
      }
      socket.send(data);
      if (!speaking) {
        const chunk = new Int16Array(data);
        let max = 0;
        for (let i = 0; i < chunk.length; i += 4) max = Math.max(max, Math.abs(chunk[i]));
        events.level(Math.min(1, max / 15000));
      }
    };
    if (test) {
      samples.push(
        ...(await Promise.all(
          [0, 1].map(async (i) => {
            const r = await fetch("/voice/" + (filterTest ? "filters-" : "turn-") + i + ".mp3", {
              signal: controller.signal,
            });
            if (!r.ok) throw Error();
            return context.decodeAudioData(await r.arrayBuffer());
          }),
        )),
      );
      // Keep emitting silence between the two samples for server VAD.
      const silence = context.createConstantSource();
      silence.offset.value = 0;
      silence.connect(worklet);
      silence.start();
    } else if (!tour) {
      mic = await navigator.mediaDevices.getUserMedia({
        video: false,
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (stopped) {
        mic.getTracks().forEach((t) => t.stop());
        return;
      }
      mic.getAudioTracks()[0].onended = () => {
        if (!stopped) events.fail("microphone");
      };
      context.createMediaStreamSource(mic).connect(worklet);
    }
    if (stopped) return;
    socket = new WebSocket(
      "ws://" + location.host + "/api/mtl/realtime?" + (fr ? "fr" : "en") + (test ? "&test" : ""),
    );
    socket.binaryType = "arraybuffer";
    socket.onerror = socket.onclose = () => {
      if (!stopped) events.fail("connection");
    };
    socket.onmessage = ({ data }) => {
      if (stopped) return;
      try {
        if (data instanceof ArrayBuffer) {
          if (!waitingForGreeting) play(data);
          return;
        }
        const ev = JSON.parse(data);
        switch (ev.type) {
          case "ready":
            clearTimeout(timeout);
            ready = true;
            // v2 relays ask the model to call readTable before greeting.
            // Suppress any speech or captions it emits during that lookup.
            waitingForGreeting = !!ev.model && !test && !ev.direct;
            events.status("listening");
            if (test) sample();
            break;
          case "speech":
            waitingForGreeting = false;
            local = undefined;
            appliedDiets = [];
            if (pendingSelection) {
              send({ type: "navigate", reason: pendingSelection, quiet: true });
              pendingSelection = undefined;
            }
            events.caption("");
            if (playing.size && item)
              send({
                type: "cut",
                id: item,
                ms: Math.max(0, Math.floor((context.currentTime - firstAt) * 1000)),
              });
            silence();
            caption = "";
            events.status("listening");
            break;
          case "heard": {
            let outcome = "pass";
            if (ev.text) {
              heard++;
              if (test) samplesHeard.push(ev.text.slice(0, 150));
              // A previous read, focus change or partial tool write does not
              // establish that the requested filters actually landed.
              local = events.intent?.(ev.text);
              if (local) {
                const result = apply(local, "planner");
                if ("table" in result)
                  appliedDiets = (result.table as Table).people.map((p) => p.diet);
                if (("error" in result && result.error) || ("locked" in result && result.locked))
                  local = undefined;
                else
                  outcome =
                    "map" in result && (result.map as { count: number }).count === 0
                      ? "empty"
                      : "applied";
              }
              if (!speaking) events.caption(ev.text);
            }
            if (Number.isInteger(ev.turn)) send({ type: "planned", turn: ev.turn, outcome });
            break;
          }
          case "caption":
            if (waitingForGreeting) break;
            caption = (caption + ev.text).slice(-750);
            events.caption(caption);
            break;
          case "audio":
            item = ev.id;
            firstAt = 0;
            break;
          case "tool":
            waitingForGreeting = false;
            caption = "";
            tool(ev.id, ev.action);
            break;
          case "done":
            local = undefined;
            caption = "";
            finishTurn();
            break;
          case "error":
            events.fail(ev.reason);
            break;
        }
      } catch {
        events.fail("protocol");
      }
    };
  }
  void begin().catch((err) => {
    if (!stopped)
      events.fail(
        err?.name === "NotAllowedError" || err?.name === "NotFoundError" ? "microphone" : "audio",
      );
  });
  return Object.assign(close, { navigate });
}

export function pizzaMatch(result: object) {
  const { table: t, matches } = result as {
    table?: { people: { diet: string; wish: string }[]; q: string; budget: number; area: string };
    matches?: {
      id: string;
      dishes: { diet: string; cents: number | null; tags: string; name: string }[];
    }[];
  };
  const g = t?.people[0],
    venue = matches?.[0];
  return t &&
    g &&
    venue &&
    g.diet === "vegetarian" &&
    t.budget === 2500 &&
    /centre-ville/i.test(t.area) &&
    /pizza/i.test(g.wish + " " + t.q) &&
    venue.dishes.some(
      (d) =>
        ["vegetarian", "vegan"].includes(d.diet) &&
        d.cents != null &&
        d.cents <= 2500 &&
        /pizza/i.test(d.name + " " + d.tags),
    )
    ? venue.id
    : "";
}
