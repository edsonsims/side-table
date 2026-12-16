import { spawn } from "node:child_process";
import path from "node:path";
import { createServer } from "node:net";
import type { Server } from "node:http";

export function voiceConfigured(env = process.env) {
  return Boolean(env.LIVEKIT_URL && env.LIVEKIT_API_KEY && env.LIVEKIT_API_SECRET);
}
type ManagedState = "starting" | "online" | "unavailable";
let managed: ManagedState | undefined;
export function voiceState() {
  if (!voiceConfigured()) return "disabled";
  return managed ?? "external";
}

// The SDK's production CLI maps port 0 to 8081. Allocate a local port for this
// worker so a different LiveKit project cannot be mistaken for our concierge.
function healthPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => {
        if (!address || typeof address === "string") reject(Error("No local health port"));
        else resolve(address.port);
      });
    });
  });
}

// Local launch only. Docker and separately deployed agents use external mode.
export async function startLocalConcierge(server: Server) {
  if (process.env.MONTREAL_AUTO_VOICE !== "1" || !voiceConfigured()) return;
  managed = "starting";
  let port: number;
  try {
    port = await healthPort();
  } catch {
    managed = "unavailable";
    console.warn("Could not start local voice health checks. Browser dictation is available.");
    return;
  }
  if (!server.listening) return;
  const env: NodeJS.ProcessEnv = { MONTREAL_HEALTH_PORT: String(port) };
  for (const key of [
    "HOME",
    "PATH",
    "TMPDIR",
    "TEMP",
    "TMP",
    "SystemRoot",
    "LANG",
    "LIVEKIT_URL",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "MTL_VOICE_MODEL",
  ])
    if (process.env[key]) env[key] = process.env[key];
  const child = spawn(
    process.execPath,
    [path.resolve(__dirname, "../../scripts/montreal-agent.mjs"), "start", "--log-level", "warn"],
    { env, stdio: "inherit" },
  );
  console.log("Starting the Montréal voice concierge…");
  let stopping = false;
  const started = Date.now();
  let timer: NodeJS.Timeout;
  const check = async () => {
    const ok = await fetch("http://127.0.0.1:" + port + "/", {
      signal: AbortSignal.timeout(1500),
      redirect: "error",
    })
      .then(async (r) => r.ok && (await r.text()) === "OK")
      .catch(() => false);
    if (stopping) return;
    const next = ok
      ? "online"
      : managed === "starting" && Date.now() - started < 25000
        ? "starting"
        : "unavailable";
    if (next === "online" && managed !== next)
      console.log("Montréal concierge connected to LiveKit.");
    if (next === "unavailable" && managed !== next)
      console.warn(
        "LiveKit is unreachable. Browser dictation is available while the worker reconnects.",
      );
    managed = next;
    timer = setTimeout(check, ok ? 10000 : 2000).unref();
  };
  timer = setTimeout(check, 1000).unref();
  const stop = () => {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    child.kill("SIGTERM");
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }, 7000).unref();
  };
  const shutdown = () => {
    stop();
    server.close();
    server.closeAllConnections();
  };
  server.once("close", stop);
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
  const failed = () => {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    managed = "unavailable";
    console.warn("Voice worker unavailable. Browser dictation is still available.");
  };
  child.once("error", failed);
  child.once("exit", failed);
}
