import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { ArrowUpRight, Database, History, Layers3, Radio, ScanSearch } from "lucide-react";
import type { RoutePage } from "./Pages";
import { revision } from "../src/montreal/catalog";
import { knowledge } from "../src/montreal/knowledge";

const url = z.string().url().startsWith("https://");
const schema = z.object({
  version: z.literal(1),
  focus: z
    .object({
      name: z.string(),
      branches: z.number(),
      entries: z.number(),
      tagged: z.number().optional(),
      feedbackSubjects: z.number().optional(),
      approximate: z.number(),
      building: z.number(),
      delivery: z.number(),
      missingPrice: z.number(),
      missingPhoto: z.number(),
      stale: z.number(),
    })
    .optional(),
  publishedAt: z.iso.datetime(),
  history: z
    .array(
      z.object({
        at: z.iso.datetime(),
        mode: z.string(),
        revision: z.string(),
        requests: z.number(),
        success: z.number(),
        imported: z.number(),
        changes: z.number(),
        queued: z.number(),
      }),
    )
    .min(1),
  checks: z.array(z.object({ url, status: z.string(), found: z.number() })),
  queue: z.array(z.object({ url, kind: z.string(), name: z.string(), detail: z.string() })),
});
type Report = z.infer<typeof schema>;
const timestamp = (date: string) =>
  new Intl.DateTimeFormat("en-CA", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Toronto",
    hour12: false,
  }).format(new Date(date));
const contracts = [
  [
    "GET",
    "/api/mtl/config",
    "voiceState reports the worker health check. voiceModel identifies the configured model. An online worker does not confirm a completed inference turn.",
  ],
  [
    "POST",
    "/api/table/voice",
    "A scoped JWT joins a LiveKit room. The browser accepts mtl.table calls from the agent and validates them before updating the planner.",
  ],
  [
    "POST",
    "/api/mtl/routes",
    "Up to six guests and six branches. OpenTripPlanner supplies travel times when configured. The map labels estimates separately.",
  ],
  [
    "GET / PUT",
    "/api/mtl/share/:id",
    "SSE streams snapshots to the group. A revision mismatch returns 409. The server holds shared tables in memory for up to two hours.",
  ],
  [
    "GET",
    "/montreal-updates.json",
    "The v1 snapshot contains validated branches, item prices in CAD cents, bilingual copy and original URLs. A missing file falls back to the bundled catalog.",
  ],
  [
    "GET",
    "/api/mtl/knowledge",
    "Schema v2 joins each branch and dish to its sources. Trace fields link back to a locator and check date. A null price cannot pass a budget cap.",
  ],
  [
    "GET",
    "/montreal-collection.json",
    "The last 30 runs, latest HTTP checks and review queue. SHA-256 prefixes identify data revisions. No guest notes, room tokens or raw web pages.",
  ],
];
export function useReport() {
  const [report, set] = useState<Report>();
  useEffect(() => {
    if (!/^https?:$/.test(location.protocol)) return;
    const ac = new AbortController();
    const poll = () =>
      fetch("/montreal-collection.json", { cache: "no-store", signal: ac.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          const result = schema.safeParse(data);
          if (!ac.signal.aborted && result.success) set(result.data);
        })
        .catch(() => {});
    void poll();
    const timer = setInterval(poll, 60000);
    return () => {
      ac.abort();
      clearInterval(timer);
    };
  }, []);
  return report;
}
export function Collection({ report, go }: { report?: Report; go: (page: RoutePage) => void }) {
  const [tab, select] = useState(0),
    [limit, more] = useState(15);
  const {
    coverage: c,
    flags,
    findRecord,
    approx,
    delivery,
  } = useMemo(() => {
    const { coverage, records } = knowledge();
    return {
      coverage,
      findRecord: (entry: Report["queue"][number]) =>
        records.find(
          (r) =>
            r.venue.name === entry.name &&
            ((entry.kind === "Diet conflict" &&
              r.collection?.flag &&
              r.dish.source === entry.url &&
              entry.detail.startsWith(r.dish.name + " · ")) ||
              (["Check price", "Check photo"].includes(entry.kind) &&
                r.dish.name === entry.detail)),
        ),
      flags: records.filter((r) => r.collection?.flag).length,
      approx: new Set(
        records.filter((r) => r.venue.pointQuality === "approximate").map((r) => r.venue.id),
      ).size,
      delivery: records.filter((r) => r.collection?.channel === "delivery").length,
    };
  }, []);
  const current = report?.history[0];
  const http = report?.history.find((r) => r.mode === "HTTP crawl");
  const failed = http && http.success < http.requests;
  return (
    <section id="collection" className="collection" aria-label="Collection operations">
      <div className="ops-title">
        <div>
          <small>DATA OPERATIONS / MONTRÉAL TIME</small>
          <h2>Collection pipeline</h2>
        </div>
        <div>
          <code>{revision}</code>
          <span>{report ? "Published " + timestamp(report.publishedAt) : "Bundled catalog"}</span>
        </div>
      </div>
      {current && current.revision !== revision && (
        <p className="ops-status">
          A newer catalog is available.{" "}
          <button onClick={() => location.reload()}>Reload data</button>
        </p>
      )}
      <div className="ops-metrics">
        {[
          [c.branches, "Listings", c.downtown + " downtown · " + c.counters + " counters"],
          [c.entries, "Menu items", delivery + " delivery listings"],
          [c.dishPhotos, "Dish photos", c.photographed + " items pictured"],
          [c.priced, "Known prices", c.entries - c.priced + " unconfirmed"],
          [c.sources, "Source pages", approx + " approximate pins"],
        ].map(([n, label, sub]) => (
          <div key={label}>
            <strong>{n}</strong>
            <span>{label}</span>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      {report?.focus && (
        <div className="ops-status">
          <ScanSearch size={17} />
          <span>
            <b>{report.focus.name}</b> · {report.focus.branches} listings · {report.focus.entries}{" "}
            dishes · {report.focus.approximate} approximate pins · {report.focus.building} building
            pins · {report.focus.delivery} delivery menus · {report.focus.missingPhoto} missing
            photos · {report.focus.missingPrice} unpriced · {report.focus.stale} items due
            {report.focus.tagged !== undefined && " · " + report.focus.tagged + " tagged dishes"}
            {report.focus.feedbackSubjects !== undefined &&
              " · " + report.focus.feedbackSubjects + " feedback sources"}
          </span>
        </div>
      )}
      <div className={"ops-status" + (failed ? " warning" : "")}>
        <Radio size={17} />
        {http ? (
          <span>
            <b>
              {http.success} / {http.requests} HTTP targets checked
            </b>{" "}
            · {timestamp(http.at)} ·{" "}
            {failed
              ? report?.checks.some((r) => r.status === "ENOTFOUND")
                ? "Publisher DNS lookup failed. Last validated data retained."
                : "Partial coverage. Unavailable sources retain their previous data."
              : "All endpoints responded."}
          </span>
        ) : (
          <span>HTTP run history unavailable. Showing the loaded catalog.</span>
        )}
        {report && (
          <a href="/montreal-collection.json" target="_blank" rel="noreferrer">
            Run JSON <ArrowUpRight size={14} />
          </a>
        )}
      </div>
      <div className="ops-nav">
        {[
          ["Run history", History],
          ["HTTP checks", Radio],
          ["Review queue · " + (report?.queue.length ?? flags), ScanSearch],
          ["API contracts", Layers3],
        ].map(([name, Icon], i) => (
          <button
            key={i}
            aria-pressed={tab === i}
            onClick={() => {
              select(i);
              more(15);
            }}
          >
            <Icon size={15} />
            {String(name)}
          </button>
        ))}
      </div>
      <div className="ops-table">
        {tab === 3 ? (
          <table>
            <thead>
              <tr>
                <th>Method</th>
                <th>Path</th>
                <th>Contract</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map(([method, path, note]) => (
                <tr key={path}>
                  <td>{method}</td>
                  <td>
                    <code>{path}</code>
                  </td>
                  <td>{note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : !report ? (
          <p>No run log available. The catalog works offline.</p>
        ) : tab === 0 ? (
          <table>
            <thead>
              <tr>
                {["Run · ET", "Input", "HTTP", "Imported", "Changes", "Pending", "Revision"].map(
                  (h) => (
                    <th key={h}>{h}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {report.history.map((r) => (
                <tr key={r.at}>
                  <td>{timestamp(r.at)}</td>
                  <td>{r.mode}</td>
                  <td>{r.requests ? r.success + " / " + r.requests : "—"}</td>
                  <td>{r.imported || "—"}</td>
                  <td>{r.changes}</td>
                  <td>{r.queued}</td>
                  <td>
                    <code>{r.revision}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : tab === 1 ? (
          <table>
            <thead>
              <tr>
                <th>HTTP target</th>
                <th>State</th>
                <th>Matches</th>
              </tr>
            </thead>
            <tbody>
              {report.checks.map((r) => (
                <tr key={r.url}>
                  <td>
                    <a href={r.url} target="_blank" rel="noreferrer">
                      {r.url.slice(8)}
                    </a>
                  </td>
                  <td>
                    <code>{r.status}</code>
                  </td>
                  <td>{r.found}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Reason</th>
                <th>Source</th>
                <th>Review notes</th>
              </tr>
            </thead>
            <tbody>
              {report.queue.slice(0, limit).map((r, i) => {
                const record = findRecord(r);
                return (
                  <tr key={i}>
                    <td>{r.kind}</td>
                    <td>
                      <a href={r.url} target="_blank" rel="noreferrer">
                        {r.name} ↗
                      </a>
                    </td>
                    <td>
                      {r.detail}{" "}
                      {record && (
                        <button
                          className="trace-jump"
                          onClick={() =>
                            go({
                              type: "knowledge",
                              record: {
                                id: record.id,
                                trace:
                                  r.kind === "Check price"
                                    ? "price"
                                    : r.kind === "Check photo"
                                      ? "photo"
                                      : "menu",
                              },
                            })
                          }
                        >
                          Inspect evidence →
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {tab === 2 && report && report.queue.length > limit && (
          <button onClick={() => more(limit + 25)}>Show more</button>
        )}
      </div>
      <p className="ops-foot">
        <Database size={14} /> Reviewed imports record published sources separately from HTTP
        attempts. A blocked host can affect multiple targets. OSM candidates{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap contributors
        </a>
        .
      </p>
    </section>
  );
}
