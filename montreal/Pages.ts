import { useEffect, useState } from "react";
export type Inspection = {
  id: string;
  place?: boolean;
  evidence?: boolean;
  trace?: string;
  json?: boolean;
};
export type RoutePage =
  { type: "map" } | { type: "knowledge"; record: Inspection } | { type: "architecture" };
const hosted = () => /^https?:$/.test(location.protocol);
function read(): RoutePage {
  const params = new URLSearchParams(location.search);
  if (location.pathname.startsWith("/architecture/") || params.has("architecture"))
    return { type: "architecture" };
  if (!location.pathname.startsWith("/knowledge/") && !params.has("knowledge"))
    return { type: "map" };
  const id = params.get("place") || params.get("knowledge") || params.get("record") || "",
    slash = id.indexOf("/");
  return {
    type: "knowledge",
    record: {
      id: slash < 0 ? id : id.slice(0, slash + 1) + encodeURIComponent(id.slice(slash + 1)),
      place: params.has("place"),
      evidence: params.get("view") === "evidence",
      trace: params.get("trace") ?? undefined,
      json: params.get("view") === "json",
    },
  };
}
export function pageURL(page: RoutePage) {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  if (hosted()) url.pathname = page.type === "map" ? "/montreal" : "/" + page.type + "/";
  if (page.type === "architecture" && !hosted()) url.search = "?architecture";
  if (page.type === "knowledge") {
    const { id, trace, json } = page.record;
    if (page.record.place) {
      if (!hosted()) url.searchParams.set("knowledge", "");
      url.searchParams.set("place", id);
    } else if (id || !hosted()) url.search = "?" + (hosted() ? "record" : "knowledge") + "=" + id;
    if (trace !== undefined) url.searchParams.set("trace", trace);
    else if (json) url.searchParams.set("view", "json");
    else if (page.record.place && page.record.evidence) url.searchParams.set("view", "evidence");
  }
  return url;
}
export function usePages() {
  const [page, set] = useState<RoutePage>(read);
  useEffect(() => {
    const back = () => set(read());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    document.title =
      page.type === "map"
        ? "Side Table · Montréal"
        : (page.type === "architecture" ? "System architecture" : "Knowledge base") +
          " · Side Table";
  }, [page.type]);
  const go = (next: RoutePage) => {
    if (hosted()) {
      const url = pageURL(next);
      url.hash = location.hash;
      history.pushState(null, "", url.href);
    }
    set(next);
  };
  return { page, go };
}
