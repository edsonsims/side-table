import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";

// Local development can run alongside an existing Docker instance on port 3000.
if (existsSync(".journey-local/montreal.env")) loadEnvFile(".journey-local/montreal.env");
if (existsSync(".env")) loadEnvFile(".env");
process.env.MONTREAL_AUTO_VOICE ??= "1";
process.env.MONTREAL_DEVICE_SPEECH ??= "1";
if (process.env.MONTREAL_AUTO_VOICE === "1") process.env.MONTREAL_VOICE_TRANSPORT ??= "local";
if (!process.env.PORT) {
  process.env.PORT = "4173";
  process.env.MONTREAL_AUTO_PORT = "1";
}
// Only the local launcher offers the user-triggered, quota-labelled fallback.
process.env.MONTREAL_SERPAPI ??= "1";
process.env.BIND_HOST ??= "127.0.0.1";
