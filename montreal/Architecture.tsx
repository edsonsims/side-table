import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Network,
  Map as MapIcon,
  ArrowUpRight,
  Copy,
  Check,
  Code2,
  Activity,
} from "lucide-react";
import { Systems } from "./Systems";
import type { RoutePage } from "./Pages";
import type { PlaceEntry } from "../src/montreal/knowledge";
import type { Entry } from "../src/montreal/trace";
import "./workbench.css";
import "./systems.css";
import { Collection, useReport } from "./Collection";

export function WorkNav({
  active,
  go,
  fr,
}: {
  active: "knowledge" | "architecture";
  go: (p: RoutePage) => void;
  fr: boolean;
}) {
  return (
    <nav className="work-nav">
      <button
        className="kb-close"
        onClick={() => go({ type: "map" })}
        aria-label={fr ? "Retour à la carte" : "Back to map"}
      >
        <ArrowLeft size={16} />
        <MapIcon size={15} />
        <span>{fr ? "Carte" : "Map"}</span>
      </button>
      <span className="work-sep" />
      <button
        aria-current={active === "knowledge" ? "page" : undefined}
        onClick={() => {
          if (active !== "knowledge") go({ type: "knowledge", record: { id: "" } });
        }}
      >
        <BookOpen size={16} />
        {fr ? "Catalogue" : "Knowledge base"}
      </button>
      <button
        aria-current={active === "architecture" ? "page" : undefined}
        onClick={() => {
          if (active !== "architecture") go({ type: "architecture" });
        }}
      >
        <Network size={16} />
        Architecture
      </button>
      {location.protocol !== "file:" && (
        <a href="/journeys/">
          <Activity size={16} />
          JourneyLab
        </a>
      )}
      <small>
        Side Table <span>/</span> Montréal
      </small>
    </nav>
  );
}
export function Architecture({ go, fr }: { go: (p: RoutePage) => void; fr: boolean }) {
  const report = useReport();
  return (
    <main className="architecture">
      <WorkNav active="architecture" go={go} fr={fr} />
      <div className="architecture-page">
        <Systems>
          <Collection report={report} go={go} />
        </Systems>
      </div>
    </main>
  );
}

export function CopyValue({ value, title }: { value: string; title: string }) {
  const [done, show] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => show(false), 1600);
    return () => clearTimeout(timer);
  }, [done]);
  useEffect(() => show(false), [value]);
  return (
    <button
      title={title}
      aria-label={title}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          show(true);
        } catch {
          window.prompt(title, value);
        }
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}
export function RecordInfo({
  r,
  fr,
  selectField,
}: {
  r: Entry | PlaceEntry;
  fr: boolean;
  selectField: (field: string) => void;
}) {
  const tr = (a: string, b: string) => (fr ? b : a);
  const fields = r.trace.flatMap((e) => e.fields.map((path) => ({ path, e })));
  const count = new Set(r.trace.map((e) => e.source)).size;
  return (
    <section className="record-info">
      <div className="work-record">
        <code>{r.id}</code>
        <CopyValue value={r.id} title={tr("Copy ID", "Copier l’identifiant")} />
      </div>
      <div className="quality">
        <span>{count} sources</span>
        {r.collection && (
          <>
            <span>
              {r.collection.group || r.collection.channel}
              {"method" in r.collection && " · " + r.collection.method}
            </span>
            <span>{r.venue.pointQuality}</span>
          </>
        )}
        {r.collection && "flag" in r.collection && r.collection.flag && (
          <span>{tr("Conflicting ingredients", "Ingrédients contradictoires")}</span>
        )}
        <span>
          {fields.length} {tr("fields", "champs")}
        </span>
        {"menu" in r ? (
          <span>
            {tr("Location checked", "Adresse vérifiée")} {r.venue.checked}
          </span>
        ) : (
          <>
            <span>
              {tr("Menu checked", "Menu vérifié")} {r.dish.checked}
            </span>
            <span>
              {r.photo?.scope === "dish"
                ? r.photo.branchMatch === "other"
                  ? tr("Other branch", "Autre adresse")
                  : tr("Dish photo", "Photo du plat")
                : tr("No dish photo", "Sans photo du plat")}
            </span>
          </>
        )}
      </div>
      <details className="field-explorer">
        <summary>
          <Code2 size={15} /> {tr("Inspect field values", "Explorer les valeurs")}{" "}
          <small>{tr("Type · Value · Origin", "Type · Valeur · Origine")}</small>
        </summary>
        <div className="field-grid">
          {fields.map(({ path, e }) => {
            const x = path
              .split(".")
              .reduce<unknown>((obj, key) => (obj as Record<string, unknown>)?.[key], r);
            const v = typeof x === "string" ? x : JSON.stringify(x);
            return (
              <button
                key={path}
                onClick={(event) => {
                  const details = event.currentTarget.closest("details");
                  if (details) details.open = false;
                  selectField(e.key);
                }}
                title={tr("Trace this field", "Voir la trace")}
              >
                <code>{path}</code>
                <small>{x === null ? "null" : Array.isArray(x) ? "array" : typeof x}</small>
                <span>{v}</span>
                <em>
                  {e.method} <ArrowUpRight size={12} />
                </em>
              </button>
            );
          })}
        </div>
      </details>
    </section>
  );
}

export function CatalogAccess({ version, fr }: { version: number; fr: boolean }) {
  const [api, status] = useState<"checking" | "static" | "verified" | "offline">(
    location.protocol === "file:" ? "offline" : "checking",
  );
  useEffect(() => {
    if (!/^https?:$/.test(location.protocol)) return;
    const ac = new AbortController();
    fetch("/api/mtl/knowledge", { signal: ac.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!ac.signal.aborted)
          status(data?.version === version && Array.isArray(data?.records) ? "verified" : "static");
      })
      .catch(() => {
        if (!ac.signal.aborted) status("static");
      });
    return () => ac.abort();
  }, [version]);
  const url =
    api === "verified"
      ? "/api/mtl/knowledge"
      : api === "offline"
        ? "montreal-catalog.json"
        : "/montreal-catalog.json";
  return (
    <div className="catalog-access">
      <div>
        <span>SCHEMA V{version}</span>
        <small>
          {api === "verified"
            ? "API"
            : api === "offline"
              ? "Offline"
              : api === "checking"
                ? "…"
                : fr
                  ? "Fichier JSON"
                  : "Static JSON"}
        </small>
      </div>
      <div>
        <a href={url} target="_blank" rel="noreferrer">
          <b>GET</b>
          {url}
          <ArrowUpRight size={12} />
        </a>
        <CopyValue
          title={fr ? "Copier l’URL" : "Copy URL"}
          value={url.startsWith("/") ? location.origin + url : url}
        />
      </div>
    </div>
  );
}
