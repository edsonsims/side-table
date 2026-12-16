const fs = require("node:fs");
const { createHash } = require("node:crypto");
const { setTimeout: sleep } = require("node:timers/promises");
const { batch, reviewed, updateSchema } = require("../dist/montreal/collection");
const {
  endpoint,
  targets,
  focusAudit,
  overpass,
  policy,
  permitted,
  extract,
  prospects,
  merge,
  refresh,
} = require("../dist/montreal/crawler");
const { applyUpdate, venues } = require("../dist/montreal/catalog");
const { knowledge } = require("../dist/montreal/knowledge");
const root = ".journey-local/crawl",
  output = "public/montreal-updates.json",
  report = "public/montreal-collection.json",
  state = root + "/state.json";
function read(path, fallback) {
  return fs.existsSync(path) ? JSON.parse(fs.readFileSync(path, "utf8")) : fallback;
}
function save(path, data) {
  const tmp = path + "." + process.pid + ".tmp";
  try {
    fs.writeFileSync(tmp, JSON.stringify(data) + "\n", { flag: "wx" });
    fs.renameSync(tmp, path);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
const hash = (data) => createHash("sha256").update(JSON.stringify(data)).digest("hex").slice(0, 16);
const reason = (e) =>
  String(
    e.cause?.code || (e.name === "TimeoutError" && "Timeout") || e.message || "Unavailable",
  ).slice(0, 90);
async function request(url, headers = {}) {
  if (!permitted(url)) throw Error("Out of scope");
  const response = await fetch(url, {
    headers: {
      "User-Agent": "SideTableBot/1.0 (Montreal public menu index)",
      Accept: "text/html, text/plain, application/json",
      ...headers,
    },
    redirect: "manual",
    signal: AbortSignal.timeout(url === overpass ? 27000 : 10000),
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    return { status: response.status, location: response.headers.get("location") };
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > (url.endsWith("robots.txt") ? 512000 : 4000000)) throw Error("Response too large");
    chunks.push(chunk);
  }
  return {
    status: 200,
    text: Buffer.concat(chunks).toString("utf8"),
    etag: response.headers.get("etag"),
    modified: response.headers.get("last-modified"),
  };
}
function client(cache, logs) {
  const hosts = new Map();
  return async function load(url, parse) {
    let current = url;
    const log = {
      url: url === overpass ? "https://overpass-api.de/api/interpreter" : url,
      status: "",
      found: 0,
    };
    logs.push(log);
    try {
      for (let n = 0; n < 3; n++) {
        if (!permitted(current)) throw Error("Out of scope");
        const { origin, pathname, search } = new URL(current);
        if (!hosts.has(origin)) {
          const host = {};
          hosts.set(origin, host);
          try {
            const rules = await request(origin + "/robots.txt");
            if (![200, 404, 410].includes(rules.status))
              throw Error("robots.txt HTTP " + rules.status);
            host.robots = rules.text || "";
            host.time = Date.now();
          } catch (e) {
            host.blocked = reason(e);
          }
        }
        const host = hosts.get(origin);
        if (host.blocked) {
          log.status = host.blocked;
          return;
        }
        const rule = policy(host.robots, pathname + search);
        if (!rule.allowed || rule.delay > 15000) throw Error("Robots policy");
        await sleep(Math.max(0, host.time + rule.delay - Date.now()));
        const last = cache[current];
        const res = await request(current, {
          ...(last?.etag ? { "If-None-Match": last.etag } : {}),
          ...(last?.modified ? { "If-Modified-Since": last.modified } : {}),
        });
        host.time = Date.now();
        if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
          const target = new URL(res.location, current);
          if (
            target.origin !== origin ||
            target.pathname.replace(/\/$/, "") !== pathname.replace(/\/$/, "")
          )
            throw Error("Redirect needs review");
          current = target.href;
          continue;
        }
        log.status = "HTTP " + res.status;
        if ([429, 403, 503].includes(res.status)) host.blocked = "Paused after " + res.status;
        if (res.status === 304 && last) return last.parsed;
        if (res.status !== 200) return;
        const parsed = parse(res.text, url);
        cache[current] = { etag: res.etag, modified: res.modified, parsed };
        log.found = Array.isArray(parsed)
          ? parsed.length
          : parsed.products.length +
            parsed.pages.length +
            parsed.photos.length +
            parsed.pdfs.length;
        return parsed;
      }
      throw Error("Too many redirects");
    } catch (e) {
      log.status = reason(e);
      return;
    }
  };
}
async function crawl() {
  const args = process.argv.slice(2);
  if (![0, 2].includes(args.length) || (args.length && args[0] !== "--import"))
    throw Error("Expected --import path/to/reviewed.json or no options");
  const stamp = new Date().toISOString(),
    date = stamp.slice(0, 10);
  const memory = read(state, { cache: {}, history: [], pending: [] });
  const last = read(output, null);
  const baseline = last ? updateSchema.parse(last).listings : reviewed;
  if (last && hash(baseline) !== last.revision) throw Error("Unexpected snapshot checksum");
  let listings = baseline;
  const logs = [],
    queue = [];
  let imported = 0;
  if (args.length) {
    const data = read(args[1], null);
    listings = merge(baseline, data);
    imported = data.length;
  } else {
    const load = client(memory.cache, logs);
    const urls = targets(listings);
    const known = new Set(urls.map((l) => l.replace(/\/$/, "")));
    const byId = new Map(listings.map((v) => [v.id, v]));
    for (const url of urls) {
      const doc = await load(url, extract);
      if (!doc) continue;
      for (const detail of doc.signals ?? [])
        queue.push({ kind: "Review feedback", name: new URL(url).hostname, detail, url });
      for (const page of doc.pages)
        if (!known.has(page.replace(/\/$/, "")))
          queue.push({
            kind: "New counter",
            name: new URL(page).pathname.split("/").filter(Boolean).pop(),
            url: page,
            detail: "Check the address and menu before publication",
          });
      const branches = listings.filter((v) => v.channel !== "delivery" && endpoint(v) === url);
      if (branches.length === 1) {
        const [venue] = branches;
        byId.set(venue.id, refresh(venue, doc, date, queue));
      } else if (branches.length > 1)
        queue.push({
          kind: "Shared menu",
          url,
          name: branches[0].name,
          detail: "Verify branch-specific items before import",
        });
    }
    listings = listings.map((v) => byId.get(v.id));
    const leads = await load(overpass, (html) => prospects(JSON.parse(html), listings));
    if (leads) queue.push(...leads);
  }
  listings = batch.parse(listings);
  const revision = hash(listings);
  const update = updateSchema.parse({
    version: 1,
    revision,
    publishedAt: revision === last?.revision ? last.publishedAt : stamp,
    listings,
  });
  if (hash(update.listings) !== revision)
    throw Error("Snapshot must be normalized before publication");
  applyUpdate(update);
  const catalog = knowledge();
  if (new Set(catalog.records.map((r) => r.id)).size !== catalog.records.length)
    throw Error("Overlapping records");
  const changes = listings.flatMap((v) => {
    const prev = baseline.find((b) => b.id === v.id);
    if (!prev) return [{ id: v.id, field: "listing", after: v.menu.length }];
    const fields = ["point", "position", "geoSource", "menuUrl", "address"].flatMap((field) =>
      JSON.stringify(prev[field]) === JSON.stringify(v[field])
        ? []
        : [{ id: v.id, field, before: prev[field], after: v[field] }],
    );
    return fields.concat(
      v.menu.flatMap((d) => {
        const old = prev.menu.find((o) => o.name === d.name);
        if (!old) return [{ id: v.id, dish: d.name, field: "dish", after: d.name }];
        return ["cents", "photo", "copy", "diet"].flatMap((field) =>
          (
            field === "photo"
              ? old.photo?.url !== d.photo?.url
              : JSON.stringify(old[field]) !== JSON.stringify(d[field])
          )
            ? [{ id: v.id, dish: d.name, field, before: old?.[field], after: d[field] }]
            : [],
        );
      }),
    );
  });
  const { focus, gaps } = focusAudit(venues, date);
  const review = listings.flatMap((v) =>
    v.menu
      .filter((d) => d.flag)
      .map((d) => ({
        kind: "Diet conflict",
        name: v.name,
        url: d.source || v.menuUrl,
        detail: d.name + " · Menu lists chicken broth. Vegetarian tag withheld.",
      })),
  );
  const pending = new Map(
    [...review, ...queue, ...memory.pending]
      .filter((item) =>
        item.kind === "Diet conflict"
          ? review.some((r) => r.url === item.url)
          : !listings.some(
              (v) =>
                (item.kind === "New counter" && v.locationUrl === item.url) ||
                (item.kind === "Menu link" && v.menuUrl === item.url) ||
                (item.kind === "OSM candidate" &&
                  v.position === "restaurant" &&
                  v.geoSource === item.url) ||
                (item.kind === "New dish" &&
                  endpoint(v) === item.url &&
                  v.menu.some((d) => d.name === item.detail)),
            ),
      )
      .map((item) => [hash(item), item]),
  );
  memory.pending = [...pending.values()].slice(0, 1000);
  // Reserve space for both discovery and repair even in a dense OSM response.
  const leads = memory.pending.filter((r) => r.kind === "OSM candidate");
  const work = [
    ...memory.pending.filter((r) => r.kind !== "OSM candidate"),
    ...gaps.filter((g) => g.kind === "Verify pin"),
    ...leads.slice(0, 15),
    ...gaps.filter((g) => g.kind !== "Verify pin"),
    ...leads.slice(15),
  ].slice(0, 1000);
  const success = logs.filter((r) => ["HTTP 200", "HTTP 304"].includes(r.status)).length;
  const run = {
    at: stamp,
    revision,
    mode: args.length ? "Reviewed import" : "HTTP crawl",
    requests: logs.length,
    success,
    imported,
    changes: changes.length,
    queued: work.length,
  };
  memory.history = [run, ...memory.history].slice(0, 30);
  if (last && revision !== last.revision) save(root + "/previous.json", last);
  if (changes.length)
    fs.appendFileSync(
      root + "/changes.ndjson",
      JSON.stringify({ at: stamp, revision, changes }) + "\n",
    );
  save(output, update);
  save("public/montreal-catalog.json", catalog);
  save(state, memory);
  save(report, {
    version: 1,
    publishedAt: update.publishedAt,
    coverage: catalog.coverage,
    history: memory.history,
    checks: logs.length ? logs : read(report, { checks: [] }).checks,
    focus,
    queue: work,
  });
  console.log(
    JSON.stringify({
      run,
      coverage: catalog.coverage,
      statuses: [...new Set(logs.map((l) => l.status))],
    }),
  );
}
fs.mkdirSync(root, { recursive: true, mode: 0o700 });
const lock = root + "/running";
if (fs.existsSync(lock) && Date.now() - fs.statSync(lock).mtimeMs > 45 * 60 * 1000)
  fs.unlinkSync(lock);
fs.writeFileSync(lock, String(process.pid), { flag: "wx" });
crawl()
  .catch((e) => {
    console.error(e.issues?.slice(0, 3) || e.message);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(lock, { force: true }));
