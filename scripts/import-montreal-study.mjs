// Import guided evidence into Journey Lab's local store without invoking a model.
// Only run this on the reviewed Montréal study frames, never on new trials.
import { randomUUID, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  profiles,
  projectId,
  environmentId,
  charterId,
  target,
  request,
  lab,
} from "./setup-montreal-journey.mjs";
import * as notes from "./montreal-study-notes.mjs";

const phase = process.argv[2],
  engine = process.env.JOURNEY_ENGINE_DIR;
if (!engine || !["before", "after"].includes(phase) || !notes[phase])
  throw Error("Set JOURNEY_ENGINE_DIR and choose a reviewed round.");
const root = resolve(".journey-local"),
  captures = join(root, "mtl-study"),
  runsDir = join(root, "secure-runs"),
  output = resolve("public/journeys");
const read = (file) => JSON.parse(readFileSync(file, "utf8"));
const hash = (data) => createHash("sha256").update(data).digest("hex");
const write = (file, data) =>
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
const stateFile = join(captures, phase + "-runs.json");
if (existsSync(stateFile))
  throw Error("Already indexed this round. Use a new study for new captures.");
const previous = phase === "after" ? read(join(captures, "before-runs.json")) : null;
const batchId = randomUUID(),
  lock = {
    bundle: hash(readFileSync("public/montreal.html")),
    catalog: hash(readFileSync("public/montreal-updates.json")),
  };
if (previous && (previous.bundle === lock.bundle || previous.catalog !== lock.catalog))
  throw Error("Expected a changed UI and stable catalog.");
const entries = profiles.map((p) => {
  const finding = notes[phase][p.id],
    { intro, goal } = notes.people[p.id];
  const steps = [...intro, ...finding.steps].map((s) => {
    const key = [phase, p.id, s.frame].join("-"),
      file = join(captures, key);
    const { sha, at, bundle, catalog } = read(file + ".json"),
      bytes = readFileSync(file + ".img");
    if (
      hash(bytes) !== sha ||
      catalog !== lock.catalog ||
      bundle !== lock.bundle ||
      bytes[0] !== 255
    )
      throw Error("Capture mismatch for " + key);
    return { ...s, at, sha, image: key + ".jpg" };
  });
  return {
    id: p.id,
    name: p.name,
    segment: p.segment,
    goal,
    title: finding.title,
    interpretation: finding.interpretation,
    steps,
  };
});
const { createWorkspaceStore } = await import(pathToFileURL(join(engine, "workspace-store.mjs")));
const store = createWorkspaceStore({
  root: join(runsDir, "workspace-data"),
  runsDir,
  productDirectory: resolve(engine, "../little-steps"),
});
const limitations =
  "Guided Chrome study by Codex. Imported screenshots replay at 3 seconds per frame. Reactions are illustrative. No Muse execution, measured emotions or live price checks.";
const round = { ...lock, request, batchId, entries };
try {
  for (const entry of entries) {
    const { steps, id, name } = entry;
    const run = store.buildRun({
      projectId,
      environmentId,
      charterId,
      personaId: projectId + "-" + id,
      name: "Guided · " + phase + " · " + name + " · Frame replay",
      batchId,
    });
    const prior = previous?.entries.find((e) => e.id === id);
    const versions = [
      run.charterVersionId,
      run.personaVersionId,
      run.environmentVersionId,
      run.deviceVersionId,
    ];
    if (
      run.target !== target ||
      run.viewport.width !== 1360 ||
      run.viewport.height !== 850 ||
      (prior && String(prior.versions) !== String(versions))
    )
      throw Error(
        "Check study configuration " + JSON.stringify([run.viewport, run.target, versions]),
      );
    entry.versions = versions;
    entry.run = run.id;
    const dir = join(runsDir, run.id);
    mkdirSync(dir);
    Object.assign(run, {
      status: "finished",
      createdAt: steps[0].at,
      startedAt: steps[0].at,
      completedAt: steps.at(-1).at,
      model: "Codex · guided Chrome",
      limitations,
      productFingerprint: {
        "public/montreal.html": lock.bundle,
        "public/montreal-updates.json": lock.catalog,
      },
      video: "/runs/" + run.id + "/journey.webm",
      captureMethod: "guided-screenshots",
      browserExecution: {
        engine: "chromium",
        browser: "Chrome",
        viewport: run.viewport,
        guided: true,
      },
    });
    const evidence = [];
    const ff = (...args) => execFileSync("ffmpeg", ["-v", "error", ...args], { cwd: dir });
    for (const [i, s] of steps.entries()) {
      const index = run.events.length,
        file = "screen-" + String(index).padStart(3, "0") + ".png";
      const jpg = join(output, "evidence", s.image);
      copyFileSync(join(captures, s.image.replace(".jpg", ".img")), jpg);
      ff("-i", jpg, "-frames:v", "1", file);
      const screenshot = "/runs/" + run.id + "/" + file,
        videoMs = i * 3000 + 125;
      run.events.push({
        index,
        at: s.at,
        type: "screenshot",
        url: target,
        label: s.label,
        screenState: s.label,
        videoMs,
        screenshot,
      });
      if (i >= 2) evidence.push({ index, screenshot });
      const actions = s.actions ?? (s.action ? [s.action] : []);
      for (const [n, action] of actions.entries())
        run.events.push({
          type: "action",
          index: run.events.length,
          at: steps[i + 1].at,
          url: target,
          action,
          videoMs: videoMs + 1900 + n * 500,
        });
      run.experience.push({
        eventIndex: index,
        actionEventIndex: actions.length ? index + 1 : null,
        at: s.at,
        videoMs,
        observation: s.observation,
        reaction: s.reaction,
        track: "experience",
        valence: ["very_negative", "negative", "neutral", "positive", "very_positive"][2 + s.score],
        friction: Math.max(0, -s.score),
        confidence: "high",
        feedback: {
          kind: i < 2 ? "routine" : s.score < 0 ? "friction" : "benefit",
          summary: i < 2 ? "" : s.observation,
          why: i < 2 ? "" : entry.goal,
        },
      });
    }
    ff(
      "-framerate",
      "1/3",
      "-pattern_type",
      "glob",
      "-i",
      "screen-*.png",
      "-vf",
      "tpad=stop_mode=clone:stop_duration=3,fps=6",
      "-t",
      String(3 * steps.length),
      "-c:v",
      "libvpx-vp9",
      "-speed",
      "5",
      "-threads",
      "3",
      "-crf",
      "23",
      "-b:v",
      "0",
      "-pix_fmt",
      "yuv420p",
      "journey.webm",
    );
    const finding = {
      title: entry.title,
      observation: steps
        .slice(2)
        .map((s) => s.observation)
        .join(" "),
      expected: entry.goal,
      expectedSource: "Guided persona criterion",
      interpretation: entry.interpretation,
      personaComment: "Simulated · " + steps[2].reaction,
      type: "experience",
      impact: steps.length > 3 ? "medium" : "low",
      evidence,
      evidence_indices: evidence.map((e) => e.index),
      provenance: "guided-browser",
      uncertainty: limitations,
      outcome: "goal_reached",
    };
    run.findings = [finding];
    run.finding = { ...finding, findings: run.findings };
    run.finalMessage = entry.title + ". " + entry.interpretation + " " + limitations;
    const path = join(dir, "run.json");
    write(path, run);
    store.syncRun(run, { imported: true, sourcePath: path, sourceHash: hash(readFileSync(path)) });
    console.log(name, run.id, run.events.length, "events", steps.length, "frames");
  }
  write(stateFile, round);
  if (previous)
    write(join(output, "study.json"), { projectId, request, before: previous, after: round });
} finally {
  store.close();
}
const res = await fetch(lab + "/api/workspace/insights/experience?projectId=" + projectId);
if (!res.ok) throw Error("Inspect Journey Lab experience API");
const report = await res.json();
console.log(Object.keys(report), JSON.stringify(report.summary).slice(0, 420));
