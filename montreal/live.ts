import type { NavigationKind } from "../src/montreal/guide";
import { startDeviceVoice } from "./deviceVoice";
import { flushSync } from "react-dom";
import { startRealtime } from "./realtime";
import { useState, useEffect, useRef } from "react";
import { snapshotSchema, type Snapshot, type Action, actionSchema } from "../src/montreal/session";
import { origins } from "../src/montreal/catalog";
import type { Room } from "livekit-client";

export const hosted = location.protocol === "http:" || location.protocol === "https:";
export function useServices() {
  const [config, set] = useState({
    connected: false,
    voice: false,
    conciergeProtocol: 0,
    realtimeTest: false,
    deviceSpeech: false,
    voiceModel: "",
    voiceState: "disabled",
    routes: false,
    map: "",
    posts: {} as Record<string, string>,
    places: [] as string[],
    searchLookup: false,
  });
  useEffect(() => {
    if (!hosted) return;
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async () => {
      clearTimeout(timer);
      controller?.abort();
      const current = new AbortController();
      controller = current;
      if (document.hidden) return;
      let delay = 12000;
      const timeout = setTimeout(() => current.abort(), 4500);
      try {
        const response = await fetch("/api/mtl/config", {
          cache: "no-store",
          signal: current.signal,
        });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (controller !== current) return;
        if (
          typeof data?.routes !== "boolean" ||
          typeof data.voice !== "boolean" ||
          typeof data.map !== "string" ||
          !data.posts
        )
          throw Error();
        const next = {
          ...data,
          places: Array.isArray(data.places) ? data.places : [],
          connected: true,
        };
        set((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
        if (data.voiceState === "starting") delay = 1800;
      } catch {
        if (controller !== current) return;
        set((previous) =>
          previous.voiceState === "offline"
            ? previous
            : {
                ...previous,
                voice: false,
                realtimeTest: false,
                deviceSpeech: false,
                voiceState: "offline",
                connected: false,
                routes: false,
              },
        );
      } finally {
        clearTimeout(timeout);
        if (controller === current && !document.hidden) timer = setTimeout(check, delay);
      }
    };
    void check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      controller?.abort();
      controller = undefined;
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return config;
}
export function localRead<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem("mtl." + key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
export function localWrite(key: string, value: unknown) {
  try {
    localStorage.setItem("mtl." + key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
type State = { revision: number; snapshot: Snapshot };
export function useTable(
  initial: Snapshot,
  onError: (reason: "conflict" | "expired" | "lost") => void,
) {
  const [snapshot, set] = useState(initial);
  const [room, join] = useState(
    hosted ? location.hash.match(/^#table=([a-f0-9]{48})$/)?.[1] || "" : "",
  );
  const [connected, mark] = useState(false);
  const revision = useRef(-1),
    writing = useRef(false),
    latest = useRef<Snapshot | undefined>(undefined);
  const errors = useRef(onError);
  errors.current = onError;
  useEffect(() => {
    if (!room) return;
    revision.current = -1;
    latest.current = undefined;
    writing.current = false;
    const abort = new AbortController();
    const url = "/api/mtl/share/" + room;
    let pending: State | undefined;
    const events = new EventSource(url);
    const accept = (s: State) => {
      if (s.revision <= revision.current || abort.signal.aborted) return;
      revision.current = s.revision;
      set(snapshotSchema.parse(s.snapshot));
      mark(true);
    };
    const expire = () => {
      events.close();
      mark(false);
      join("");
      history.replaceState(null, "", location.pathname);
      errors.current("expired");
    };
    events.onmessage = (e) => {
      const incoming: State = JSON.parse(e.data);
      if (writing.current) pending = incoming;
      else accept(incoming);
      mark(true);
    };
    events.onerror = () => {
      mark(false);
      fetch(url, { signal: abort.signal })
        .then((r) => {
          if (r.status === 404) expire();
        })
        .catch(() => {});
    };
    events.addEventListener("expired", expire);
    const send = async () => {
      if (writing.current || !latest.current || revision.current < 0) return;
      writing.current = true;
      let again = false;
      try {
        const saved = latest.current;
        const r = await fetch(url, {
          signal: abort.signal,
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision: revision.current, snapshot: saved }),
        });
        if (r.status === 404) {
          expire();
          return;
        }
        if (!r.ok && r.status !== 409) throw Error();
        const result: State = await r.json();
        if (abort.signal.aborted) return;
        if (r.status === 409) {
          latest.current = undefined;
          accept(result);
          errors.current("conflict");
        } else {
          revision.current = result.revision;
          if (latest.current === saved) latest.current = undefined;
          else again = true;
          mark(true);
        }
      } catch {
        if (!abort.signal.aborted) {
          mark(false);
          errors.current("lost");
        }
      } finally {
        if (!abort.signal.aborted) writing.current = false;
      }
      if (pending && !abort.signal.aborted && pending.revision > revision.current) {
        if (again) {
          latest.current = undefined;
          again = false;
          errors.current("conflict");
        }
        accept(pending);
      }
      pending = undefined;
      if (again) void send();
    };
    publish.current = send;
    return () => {
      abort.abort();
      events.close();
      publish.current = undefined;
    };
  }, [room]);
  const publish = useRef<(() => Promise<void>) | undefined>(undefined);
  const change = (s: Snapshot) => {
    if (room && revision.current < 0) {
      errors.current("lost");
      return;
    }
    set(s);
    if (room) {
      latest.current = s;
      void publish.current?.();
    }
  };
  const share = async () => {
    if (room) return location.href;
    const r = await fetch("/api/mtl/share", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(snapshot),
    });
    if (!r.ok) throw Error();
    const { id } = await r.json();
    location.hash = "table=" + id;
    join(id);
    return location.href;
  };
  const leave = () => {
    join("");
    mark(false);
    history.replaceState(null, "", location.pathname);
  };
  return { snapshot, change, share, room, connected, leave };
}

export function arrival(time: string, now = new Date()) {
  if (!time) return undefined;
  // Convert the next Montréal wall-clock time, independently of the guest's time zone.
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const local = (d: Date) => {
    const parts = Object.fromEntries(fmt.formatToParts(d).map((p) => [p.type, +p.value]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
  };
  const [hh, mm] = time.split(":").map(Number);
  const today = local(now);
  let target = Math.floor(today / 86400000) * 86400000 + (hh * 60 + mm) * 60000;
  if (target < today) target += 86400000;
  let guess = target;
  for (let i = 0; i < 3; i++) guess += target - local(new Date(guess));
  return local(new Date(guess)) === target ? new Date(guess).toISOString() : undefined;
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  start: () => void;
  abort: () => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  onresult: (e: { results: { isFinal: boolean; 0: { transcript: string } }[] }) => void;
};
type Browser = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
  LivekitClient?: typeof import("livekit-client");
};
export function supportsDictation() {
  const browser = window as Browser;
  return Boolean(browser.SpeechRecognition || browser.webkitSpeechRecognition);
}
export function useVoice(
  enabled: boolean,
  fr: boolean,
  canContinue: boolean,
  onText: (s: string) => string,
  onAction: (action: Action) => object,
  transport: "room" | "local" | "test" | "tour" | "device" | "device-test" = "room",
  intent?: (text: string) => Action | undefined,
) {
  const [state, status] = useState<"off" | "listening" | "connecting" | "speaking">("off");
  // LiveKit supplies normalized audio levels. Browser speech APIs expose events, not raw audio.
  const energy = useRef(0);
  const [caption, say] = useState("");
  const [captions, setCaptions] = useState(false);
  // Keep just the current utterance in memory. Hidden captions never re-render the map.
  const visible = useRef(false);
  const lastCaption = useRef("");
  const liveCaption = (value: string) => {
    lastCaption.current = value;
    if (visible.current) say(value);
  };
  const showCaptions = (value: boolean) => {
    visible.current = value;
    setCaptions(value);
    say(value ? lastCaption.current : "");
  };
  const navigation = useRef<((kind: NavigationKind) => void) | undefined>(undefined);
  const [report, reportTest] = useState("");
  const [handsFree, enableHandsFree] = useState(false);
  const callbacks = useRef({ onText, onAction, handsFree, canContinue, intent });
  callbacks.current = { onText, onAction, handsFree, canContinue, intent };
  const cleanup = useRef<() => void>(() => {});
  const stop = () => {
    cleanup.current();
    navigation.current = undefined;
    cleanup.current = () => {};
    status("off");
    enableHandsFree(false);
    lastCaption.current = "";
    showCaptions(false);
  };
  useEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    window.addEventListener("pagehide", stop);
    document.addEventListener("visibilitychange", hide);
    return () => {
      cleanup.current();
      window.removeEventListener("pagehide", stop);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  useEffect(() => {
    if (state === "off" && caption) {
      const id = setTimeout(() => say(""), 4500);
      return () => clearTimeout(id);
    }
  }, [state, caption]);
  const toggle = async () => {
    if (state !== "off") {
      stop();
      return;
    }
    // Test URLs must never fall back to microphone capture, even while loading configuration.
    if ((transport === "test" || transport === "tour" || transport === "device-test") && !enabled)
      return;
    const win = window as Browser;
    let dead = false,
      room: Room | undefined,
      stt: Recognition | undefined;
    const audio = new Set<HTMLMediaElement>();
    const unavailable = fr
      ? "Micro indisponible. Essayez de taper votre demande."
      : "Microphone unavailable. You can type your request.";
    const connectionIssue = fr
      ? "Le concierge vocal ne répond pas. Essayez la dictée ou écrivez votre demande."
      : "The voice concierge couldn’t connect. Try dictation or type your request.";
    const fail = (message: string) => {
      if (dead) return;
      stop();
      say(message);
    };
    let timer = setTimeout(
      () => fail(enabled ? connectionIssue : unavailable),
      enabled ? 30000 : 18000,
    );
    let resetCaption: ReturnType<typeof setTimeout> | undefined;
    let meter: ReturnType<typeof setInterval> | undefined;
    cleanup.current = () => {
      dead = true;
      clearInterval(meter);
      energy.current = 0;
      clearTimeout(timer);
      clearTimeout(resetCaption);
      stt?.abort();
      void room?.disconnect();
      audio.forEach((a) => a.remove());
      window.speechSynthesis?.cancel();
    };
    status("connecting");
    say("");
    try {
      if (enabled && (transport === "device" || transport === "device-test")) {
        const test = transport === "device-test";
        clearTimeout(timer);
        reportTest(test ? "Starting Whisper…" : "");
        const disconnect = startDeviceVoice(fr, test, {
          status,
          caption: liveCaption,
          report: reportTest,
          level: (n) => (energy.current = n),
          stop,
          onText: (s) => callbacks.current.onText(s),
          act: (a) => callbacks.current.onAction(a),
          fail: (reason) => {
            if (test) reportTest("Incomplete · " + reason);
            fail(
              reason === "microphone"
                ? fr
                  ? "Autorisez le micro pour cette page."
                  : "Allow microphone access for this page."
                : fr
                  ? "La reconnaissance locale a échoué."
                  : "Local speech recognition failed. Try again.",
            );
          },
        });
        cleanup.current = () => {
          dead = true;
          energy.current = 0;
          disconnect();
        };
        return;
      }
      if (enabled && transport !== "room") {
        clearTimeout(timer);
        const tour = transport === "tour";
        const test = transport === "test" || tour;
        reportTest(test ? "Opening Realtime…" : "");
        const disconnect = startRealtime(
          fr,
          !tour && test,
          {
            status,
            caption: liveCaption,
            level: (e) => (energy.current = e),
            stop,
            report: reportTest,
            intent: (text) => callbacks.current.intent?.(text),
            // A second tool can follow a transcript before React's next paint.
            // Commit discrete planner edits before the next readTable.
            act: (a) =>
              Object.keys(a).length
                ? flushSync(() => callbacks.current.onAction(a))
                : callbacks.current.onAction(a),
            fail: (reason) => {
              const message =
                reason === "microphone"
                  ? unavailable
                  : reason === "access"
                    ? fr
                      ? "Accès à LiveKit Inference refusé."
                      : "Check LiveKit Inference access."
                    : reason === "model"
                      ? fr
                        ? "Modèle vocal indisponible."
                        : "Realtime model unavailable. Check the model configuration."
                      : reason === "quota"
                        ? fr
                          ? "Quota vocal atteint."
                          : "Voice quota reached."
                        : reason === "idle" || reason === "limit"
                          ? fr
                            ? "Session terminée."
                            : "Voice session ended."
                          : reason === "audio"
                            ? fr
                              ? "Audio indisponible."
                              : "Browser audio unavailable."
                            : connectionIssue;
              if (test) reportTest("Incomplete · " + reason);
              fail(message);
            },
          },
          tour,
        );
        navigation.current = disconnect.navigate;
        cleanup.current = () => {
          dead = true;
          energy.current = 0;
          disconnect();
        };
        return;
      }
      if (!enabled) {
        const Engine = win.SpeechRecognition || win.webkitSpeechRecognition;
        if (!Engine) throw Error();
        const language = fr ? "fr-CA" : "en-CA";
        meter = setInterval(() => {
          energy.current *= 0.74;
        }, 68);
        const listen = () => {
          if (dead) return;
          clearTimeout(timer);
          timer = setTimeout(stop, 18000);
          const current = (stt = new Engine());
          current.lang = language;
          current.interimResults = true;
          let finished = false;
          current.onresult = (e) => {
            if (dead || finished || current !== stt) return;
            const result = e.results[0];
            if (!result) return;
            energy.current = 0.95;
            const text = result[0].transcript;
            if (!result.isFinal) {
              say(text);
              return;
            }
            finished = true;
            clearTimeout(timer);
            // End capture before playing the answer so the next turn cannot hear it.
            current.abort();
            say("");
            const reply = callbacks.current.onText(text);
            if (!window.speechSynthesis || !reply) {
              stop();
              return;
            }
            const utterance = new SpeechSynthesisUtterance(reply);
            utterance.lang = language;
            utterance.onboundary = () => {
              if (!dead) energy.current = 0.86;
            };
            status("speaking");
            timer = setTimeout(stop, 30000);
            utterance.onerror = () => {
              if (!dead) stop();
            };
            utterance.onend = () => {
              if (dead) return;
              clearTimeout(timer);
              if (!callbacks.current.handsFree) {
                stop();
                return;
              }
              timer = setTimeout(() => {
                if (dead) return;
                if (
                  !callbacks.current.handsFree ||
                  !callbacks.current.canContinue ||
                  document.hidden
                ) {
                  stop();
                  return;
                }
                try {
                  listen();
                } catch {
                  fail(unavailable);
                }
              }, 300);
            };
            window.speechSynthesis.speak(utterance);
          };
          current.onerror = (e) => {
            if (finished || dead || current !== stt) return;
            if (e.error === "no-speech" || e.error === "aborted") stop();
            else fail(unavailable);
          };
          current.onend = () => {
            if (!finished && !dead && current === stt) stop();
          };
          status("listening");
          current.start();
        };
        listen();
        return;
      }
      const [access] = await Promise.all([
        fetch("/api/table/voice?city=montreal", { method: "POST" }).then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        }),
        win.LivekitClient ||
          new Promise<void>((ok, bad) => {
            const tag = document.createElement("script");
            tag.src = "/table/livekit.js";
            tag.onload = () => ok();
            tag.onerror = bad;
            document.head.append(tag);
          }),
      ]);
      if (dead) return;
      const sdk = win.LivekitClient!;
      const active = (room = new sdk.Room());
      meter = setInterval(() => {
        energy.current = Math.min(
          1,
          Math.sqrt(Math.max(0, ...active.activeSpeakers.map((p) => p.audioLevel))),
        );
      }, 55);
      let openedByGuest = false;
      active.registerRpcMethod("mtl.table", async ({ payload, callerIdentity }) => {
        if (dead || !active.remoteParticipants.get(callerIdentity)?.isAgent) throw Error();
        const parsed = actionSchema.safeParse(JSON.parse(payload));
        if (!parsed.success)
          return JSON.stringify({
            error: "Invalid fields. Check location and guest count.",
            origins: Object.keys(origins),
          });
        // A tool call for the same utterance must read the menu already opened
        // by the transcript. A new guest turn or agent reply clears this guard.
        const action = openedByGuest && !parsed.data.change?.warning ? {} : parsed.data;
        const result = flushSync(() => callbacks.current.onAction(action));
        return JSON.stringify({
          ...result,
          language: fr ? "fr-CA" : "en-CA",
          origins: Object.keys(origins),
        });
      });
      active.on(sdk.RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === sdk.Track.Kind.Audio) {
          const a = track.attach();
          document.body.append(a);
          audio.add(a);
        }
      });
      active.on(sdk.RoomEvent.Disconnected, () => fail(connectionIssue));
      active.on(sdk.RoomEvent.ParticipantDisconnected, (p) => {
        if (p.isAgent) fail(connectionIssue);
      });
      active.on(sdk.RoomEvent.ActiveSpeakersChanged, (users) => {
        if (!dead) status(users.some((u) => u.isAgent) ? "speaking" : "listening");
      });
      active.registerTextStreamHandler("mtl.voice", async (reader, sender) => {
        if (!active.remoteParticipants.get(sender.identity)?.isAgent) return;
        const s = await reader.readAll();
        if (dead) return;
        if (s === "ready") {
          clearTimeout(timer);
          status("listening");
        } else if (s === "error") fail(connectionIssue);
        else {
          let data;
          try {
            data = JSON.parse(s);
          } catch {
            return;
          }
          if (!data || !["guest", "concierge"].includes(data.role) || typeof data.text !== "string")
            return;
          openedByGuest = false;
          if (data.role === "guest") {
            const action = callbacks.current.intent?.(data.text);
            if (action) {
              const result = flushSync(() => callbacks.current.onAction(action));
              openedByGuest =
                action.screen === "menu" && "screen" in result && result.screen === "menu";
            }
          }
          say(data.text.slice(0, 750));
          clearTimeout(resetCaption);
          resetCaption = setTimeout(
            () => {
              if (!dead) say("");
            },
            data.role === "guest" ? 2500 : 7000,
          );
        }
      });
      await active.connect(access.url, access.token);
      if (dead) {
        void active.disconnect();
        return;
      }
      await active.startAudio();
      if (dead) return;
      await active.localParticipant.setMicrophoneEnabled(true);
      if (dead) void active.disconnect();
    } catch (error) {
      fail(
        !enabled ||
          (error instanceof Error && ["NotAllowedError", "NotFoundError"].includes(error.name))
          ? unavailable
          : connectionIssue,
      );
    }
  };
  return {
    state,
    toggle,
    caption,
    stop,
    handsFree,
    enableHandsFree,
    energy,
    report,
    navigate: (reason: NavigationKind) => navigation.current?.(reason),
    captions,
    showCaptions,
  };
}
