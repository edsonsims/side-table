// Verify the saved study against both local servers without changing the workspace.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lab, target, projectId, profiles, request } from "./setup-montreal-journey.mjs";
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function get(base, path) {
  const url = new URL(path, base);
  assert.equal(url.origin, new URL(base).origin);
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(8000) });
  assert(response.ok, "Could not read " + path);
  return response;
}
const workspace = async (path) =>
  (await get(lab, "/api/workspace/" + path + "?projectId=" + projectId)).json();
const study = await (await get(target, "/journeys/study.json")).json();
assert.equal(study.projectId, projectId);
assert.equal(study.request, request);
assert.equal(study.before.catalog, study.after.catalog);
assert.notEqual(study.before.bundle, study.after.bundle);
const insights = await workspace("insights/experience");
const used = new Set();
for (const phase of ["before", "after"]) {
  const round = study[phase];
  let screens = 0;
  for (const p of profiles) {
    const entry = round.entries.find((e) => e.id === p.id);
    assert(entry && !used.has(entry.run));
    used.add(entry.run);
    const run = await workspace("runs/" + encodeURIComponent(entry.run));
    assert.equal(run.status, "finished");
    assert.equal(run.personaId, projectId + "-" + p.id);
    assert.deepEqual(
      [run.charterVersionId, run.personaVersionId, run.environmentVersionId, run.deviceVersionId],
      study.before.entries.find((e) => e.id === p.id).versions,
    );
    assert.equal(run.productFingerprint["public/montreal.html"], round.bundle);
    assert.equal(run.productFingerprint["public/montreal-updates.json"], round.catalog);
    assert.equal(run.events.find((e) => e.action?.type === "type").action.text, study.request);
    assert.equal(run.findings[0].provenance, "guided-browser");
    assert(insights.sourceRuns.some((r) => r.id === run.id));
    const shots = run.events.filter((e) => e.type === "screenshot");
    assert.equal(shots.length, entry.steps.length);
    for (const [i, shot] of shots.entries()) {
      const step = entry.steps[i];
      const screen = insights.screens.find((s) => s.state === shot.screenState);
      assert(
        screen?.inInventory &&
          screen.moments.some((m) => m.runId === run.id && m.eventIndex === shot.index),
        "Missing insight for " + step.image,
      );
      assert.equal(run.experience[i].reaction, step.reaction);
      const picture = await get(target, "/journeys/evidence/" + encodeURIComponent(step.image));
      assert.equal(hash(Buffer.from(await picture.arrayBuffer())), step.sha);
      const native = await get(lab, shot.screenshot);
      assert(native.headers.get("content-type")?.startsWith("image/"));
      await native.arrayBuffer();
      screens++;
    }
    const movie = await get(lab, run.video);
    assert(movie.headers.get("content-type")?.startsWith("video/"));
    await movie.arrayBuffer();
  }
  console.log(
    phase,
    profiles.length,
    "journeys,",
    screens,
    "screens,",
    insights.lowMoments.filter((m) => round.entries.some((e) => e.run === m.runId)).length,
    "simulated low moments",
  );
}
const current = hash(Buffer.from(await (await get(target, target)).arrayBuffer()));
console.log(
  current === study.after.bundle
    ? "Current UI matches the retest."
    : "The current UI differs from the saved retest.",
);
