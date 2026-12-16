const { createHash } = require("node:crypto");
const { constants, copyFileSync, mkdirSync } = require("node:fs");
const { deepStrictEqual, strictEqual } = require("node:assert");
const snapshot = require("../seed/montreal-updates.json");
const report = require("../seed/montreal-collection.json");
const baseline = require("../src/montreal/downtown.json");

const digest = createHash("sha256")
  .update(JSON.stringify(snapshot.listings))
  .digest("hex")
  .slice(0, 16);
strictEqual(snapshot.revision, digest, "Invalid seed revision");
strictEqual(snapshot.publishedAt, report.publishedAt, "Mismatched collection report");
deepStrictEqual(snapshot.listings, baseline, "Bundled downtown menus differ from the seed");

// A local crawl can be newer than this snapshot. Never replace it during builds.
mkdirSync("public", { recursive: true });
for (const name of ["montreal-updates.json", "montreal-collection.json"]) {
  try {
    copyFileSync("seed/" + name, "public/" + name, constants.COPYFILE_EXCL);
    console.log("Seeded public/" + name);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    console.log("Kept local public/" + name);
  }
}
