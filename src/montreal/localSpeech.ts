import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import express, { type Router } from "express";
import { allowedClient } from "./realtime";

const python = resolve(".journey-local/st-voice/bin/python");
const decoder = resolve("scripts/local-whisper.py");
export function deviceSpeechAvailable() {
  return (
    process.env.BIND_HOST === "127.0.0.1" &&
    process.env.MONTREAL_DEVICE_SPEECH === "1" &&
    [
      python,
      decoder,
      ...[
        "model.bin",
        "config.json",
        "tokens.json",
        "prompts.json",
        "mel.npy",
        "vocabulary.json",
      ].map((f) => resolve(".journey-local/whisper-ct2", f)),
    ].every((f) => existsSync(f))
  );
}

// One short utterance per process. The model is unloaded and buffers are released even
// if a tab disappears. No project secrets, command strings or file paths from the client.
export function addDeviceSpeech(api: Router) {
  if (!deviceSpeechAvailable()) return;
  let busy = false;
  const pcm = express.raw({ type: "application/octet-stream", limit: 640000, inflate: false });
  api.post("/transcribe/:language", (req, res) => {
    const lang = req.params.language;
    if (!allowedClient(req)) return res.sendStatus(403);
    if (lang !== "en" && lang !== "fr") return res.sendStatus(400);
    if (busy) return res.sendStatus(429);
    pcm(req, res, (error) => {
      if (
        error ||
        !Buffer.isBuffer(req.body) ||
        req.body.length < 6400 ||
        req.body.length % 2 !== 0
      )
        return res.sendStatus(400);
      if (busy) return res.sendStatus(429);
      busy = true;
      const child = spawn(python, ["-IB", decoder, lang], {
        env: { PATH: "/usr/bin:/bin", OMP_NUM_THREADS: "4", VECLIB_MAXIMUM_THREADS: "4" },
        stdio: ["pipe", "pipe", "ignore"],
        timeout: 18000,
      });
      let output = "";
      const finish = (text?: string) => {
        if (finished) return;
        finished = true;
        busy = false;
        if (res.destroyed) return;
        if (typeof text !== "string") res.sendStatus(503);
        else res.json({ text: text.slice(0, 480) });
      };
      let finished = false;
      res.once("close", () => {
        if (!finished) child.kill();
      });
      child.stdout.on("data", (chunk) => {
        output += chunk.toString();
        if (output.length > 16384) child.kill();
      });
      child.on("error", () => finish());
      child.stdin.on("error", () => child.kill());
      child.on("close", (code) => {
        try {
          finish(code === 0 ? JSON.parse(output).text : undefined);
        } catch {
          finish();
        }
      });
      child.stdin.end(req.body);
    });
  });
}
