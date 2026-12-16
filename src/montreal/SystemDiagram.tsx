import type { ComponentId } from "./diagram";
import type { Architecture } from "./architecture";
import {
  original,
  submission,
  type OriginalPart,
  type OriginalSystem,
  type OriginalEdge,
} from "./original";
import {
  current,
  endpoints,
  componentEndpoints,
  direction,
  type SystemId,
  type Step,
  type ExchangeId,
} from "./systems";

const mono = "SFMono-Regular,Consolas,monospace";
const accent = "#ffbf83";
const frames: Record<string, [number, number, number]> = {
  cloud: [12, 0, 304],
  browser: [430, 0, 678],
  worker: [12, 1, 304],
  server: [430, 1, 294],
  providers: [814, 1, 294],
  web: [12, 2, 304],
  batch: [430, 2, 294],
  disk: [814, 2, 294],
};

// The two views use the same process boundaries. Only the modules inside expand.
export function geometry(detailed: boolean) {
  const h = detailed ? 217 : 154;
  const top = 12,
    mid = top + h + 82,
    bottom = mid + h + 82;
  const row = [top, mid, bottom];
  const center = row.map((y) => y + h / 2 + 17);
  const [a, b, c] = center;
  // In the expanded view, align links with the map, parser and publisher rows.
  const rankY = detailed ? a - 55 : a;
  const fetchY = detailed ? c - 21 : c;
  const writeY = detailed ? c + 52 : c;
  const y = mid - 41,
    z = bottom - 41;
  const routes: Record<ExchangeId, [string, number, number]> = {
    speech: [`M425 ${a}H321`, 373, a - 12],
    matching: [`M710 ${rankY}H822`, 766, rankY - 12],
    session: [`M534 ${mid - 77}V${mid - 5}`, 597, y + 6],
    relay: [
      `M462 ${mid - 5}V${y + 9}Q462 ${y} 453 ${y}H340Q331 ${y} 331 ${y - 9}V${y - 10}Q331 ${y - 19} 322 ${y - 19}H239A6 6 0 0 1 227 ${y - 19}H151Q142 ${y - 19} 142 ${y - 28}V${mid - 77}`,
      407,
      y - 10,
    ],
    media: [`M233 ${mid - 77}V${mid - 5}`, 269, y + 6],
    inference: [`M73 ${mid - 5}V${mid - 77}`, 121, y + 6],
    lifecycle: [`M425 ${b}H321`, 373, b - 12],
    lookup: [`M729 ${b}H809`, 769, b - 12],
    trace: [
      `M683 ${mid - 77}V${y - 9}Q683 ${y} 692 ${y}H952Q961 ${y} 961 ${y + 9}V${mid - 5}`,
      822,
      y - 11,
    ],
    pages: [`M321 ${fetchY}H425`, 373, fetchY - 12],
    publish: [`M729 ${writeY}H809`, 769, writeY - 12],
    records: [
      `M961 ${bottom - 5}V${z + 9}Q961 ${z} 952 ${z}H586Q577 ${z} 577 ${z - 9}V${bottom - 77}`,
      769,
      z - 10,
    ],
  };
  return { h, row, routes, height: bottom + h + 12, frames };
}

const extra: Record<string, string> = {
  speech: "mtl.table",
  matching: "Match[]",
  lookup: "GraphQL",
  lifecycle: "optional",
  publish: "SHA-256",
  pages: "ETag",
};
type DiagramProps<S extends string, C extends string> = {
  detailed?: boolean;
  embedded?: boolean;
  selected?: S;
  part?: C;
  onSelect?: (id: S, part?: C) => void;
};
type Layout = {
  h: number;
  row: number[];
  routes: Record<string, [string, number, number]>;
  frames: Record<string, [number, number, number]>;
  height: number;
};

export function originalGeometry(detailed: boolean): Layout {
  const h = detailed ? 246 : 164;
  const row = [12, h + 118];
  const top = row[0] + h / 2 + 17,
    bottom = row[1] + h / 2 + 17;
  const y = h + 65;
  const inputY = detailed ? top - 73 : top,
    adaptersY = detailed ? top - 24 : top;
  const httpY = detailed ? bottom - 65 : bottom;
  const sqlPath = detailed
    ? `M716 ${bottom + 65}H748Q758 ${bottom + 65} 758 ${bottom + 55}V${bottom - 55}Q758 ${bottom - 65} 768 ${bottom - 65}H801`
    : `M716 ${bottom}H801`;
  const routes: Record<OriginalEdge, [string, number, number]> = {
    rows: [`M319 ${inputY}H404`, 361, inputY - 12],
    enrich: [`M716 ${adaptersY}H801`, 758, adaptersY - 12],
    persist: [
      `M560 ${row[0] + h + 5}V${y - 10}Q560 ${y} 570 ${y}H947Q957 ${y} 957 ${y + 10}V${row[1] - 5}`,
      758,
      y - 12,
    ],
    request: [`M319 ${httpY}H404`, 361, httpY - 12],
    query: [sqlPath, detailed ? 737 : 758, bottom - 12],
  };
  return {
    h,
    row,
    routes,
    height: row[1] + h + 12,
    frames: {
      input: [12, 0, 302],
      batch: [409, 0, 302],
      sources: [806, 0, 302],
      browser: [12, 1, 302],
      server: [409, 1, 302],
      store: [806, 1, 302],
    },
  };
}

export function OriginalDiagram(props: DiagramProps<OriginalSystem, OriginalPart>) {
  return (
    <Topology
      {...props}
      model={original}
      layout={originalGeometry(!!props.detailed)}
      label={"Bounty Hunter · PR #1 · " + submission.commit.slice(0, 7)}
      description="A one-shot collector enriches CSV rows via Yelp and SerpApi. Express serves directory queries from PostgreSQL without live provider calls."
    />
  );
}

export function SystemDiagram({
  step,
  ...props
}: DiagramProps<SystemId, ComponentId> & { step?: Step }) {
  const trace = step && {
    focus: endpoints(step),
    pair: componentEndpoints(step),
    edge: step.edge,
    reverse: step.reverse,
    payload: step.payload,
    direction: direction(step, !!props.detailed),
  };
  return (
    <Topology
      {...props}
      model={current}
      layout={geometry(!!props.detailed)}
      step={trace}
      label="Side Table"
      description="React and the planner share a browser. Express relays local voice to Inference or issues room grants for a separate WebRTC agent. An independent batch publishes menu snapshots."
    />
  );
}

function Topology<S extends string, C extends string>({
  model,
  layout,
  label,
  description,
  embedded,
  detailed = false,
  selected,
  part,
  step,
  onSelect,
}: DiagramProps<S, C> & {
  model: Architecture<S, C>;
  layout: Layout;
  label: string;
  description: string;
  step?: {
    focus: { from: S; to: S };
    pair: { from: C; to: C };
    edge: string;
    reverse: boolean;
    payload: string;
    direction: string;
  };
}) {
  const { systems, components, groups, exchanges, componentLinks } = model;
  const { h, row, routes, height, frames } = layout;
  const focus = step?.focus;
  const pair = detailed && step?.pair;
  const title = label + " · " + (detailed ? "Components" : "System architecture");
  const head = onSelect || embedded ? 0 : 74;
  const prefix = label.startsWith("Bounty") ? "pr1" : "sys";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="1120"
      height={height + head}
      viewBox={`0 ${-head} 1120 ${height + head}`}
      role={onSelect ? "group" : "img"}
      aria-label={title}
      fontFamily="Arial,Helvetica,sans-serif"
      fill="#f6f5f0"
    >
      <title>{title}</title>
      <desc>{description}</desc>
      <defs>
        {["#acb5ca", accent].map((color, i) => (
          <marker
            key={color}
            id={prefix + "-tip-" + i}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerUnits="userSpaceOnUse"
            markerWidth="11"
            markerHeight="11"
            orient="auto-start-reverse"
          >
            <path d="M0 0L10 5L0 10L2.8 5Z" fill={color} />
          </marker>
        ))}
        <pattern id={prefix + "-grid"} width="20" height="20" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1" fill="#b4b9ca" opacity=".13" />
        </pattern>
      </defs>
      <rect y={-head} width="1120" height={height + head} rx="18" fill="#10141e" />
      <rect width="1120" height={height} rx="18" fill={"url(#" + prefix + "-grid)"} />
      {!!head && (
        <text x="18" y="-21" fontSize="31" fontWeight="600">
          {title}
        </text>
      )}
      {groups.map(({ id: groupId, name, icon: Icon, color, external, members }) => {
        const [left, r, w] = frames[groupId];
        const active = members.some((id) =>
          focus ? id === focus.from || id === focus.to : id === selected,
        );
        return (
          <g
            key={groupId}
            data-boundary={groupId}
            role="group"
            aria-label={name}
            transform={`translate(${left},${row[r]})`}
            opacity={step && !active ? 0.42 : 1}
          >
            <rect
              width={w}
              height={h}
              rx="16"
              fill={color}
              fillOpacity=".055"
              stroke={color}
              strokeWidth={active ? 2 : 1.4}
              strokeOpacity={active ? 0.9 : 0.51}
              strokeDasharray={external ? "7 5" : undefined}
            />
            <Icon x={15} y={10} size={26} strokeWidth={1.85} color={color} />
            <text x="51" y="30" fontSize="20" fontWeight="600" fill={color}>
              {name}
            </text>
            {members.map((id, i) => {
              const inset =
                members.length > 1 && groupId === "browser"
                  ? [12, 397][i]
                  : groupId === "cloud"
                    ? [12, 157][i]
                    : 12;
              const width =
                members.length > 1 && groupId === "browser"
                  ? 269
                  : groupId === "cloud"
                    ? 135
                    : w - 24;
              const data = systems[id];
              const parts: (C | undefined)[] = detailed ? data.parts : [undefined];
              const size = (h - 57 - (parts.length - 1) * 6) / parts.length;
              const narrow = width < 180;
              const compact = parts.length >= 3;
              return (
                <g key={id} data-system={id}>
                  {parts.map((component, j) => {
                    const entry = component ? components[component] : data;
                    const picked = selected === id && (!detailed || component === part);
                    const lit = pair
                      ? component === pair.from || component === pair.to
                      : focus
                        ? id === focus.from || id === focus.to
                        : picked;
                    const choose = () => onSelect?.(id, component);
                    return (
                      <g
                        key={component || id}
                        data-component={component}
                        data-active={lit || undefined}
                        opacity={step && active && !lit ? 0.47 : 1}
                        transform={`translate(${inset},${45 + j * (size + 6)})`}
                        {...(onSelect
                          ? {
                              role: "button",
                              tabIndex: 0,
                              "aria-label": entry.name,
                              "aria-pressed": picked,
                              onClick: choose,
                              onKeyDown: (e: React.KeyboardEvent) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  choose();
                                }
                              },
                            }
                          : {})}
                      >
                        <rect
                          width={width}
                          height={size}
                          rx="9"
                          fill={lit ? color : "#202735"}
                          fillOpacity={lit ? 0.16 : 0.94}
                          stroke={color}
                          strokeWidth={lit ? 2.4 : 1.1}
                          strokeOpacity={lit ? 1 : 0.28}
                        />
                        <text
                          x={width / 2}
                          y={size / 2 + (compact ? 6 : -5)}
                          textAnchor="middle"
                          fontSize={compact ? 18.5 : narrow || entry.name.length > 21 ? 20 : 22}
                          fontWeight="600"
                          letterSpacing="-.3"
                        >
                          {entry.name}
                        </text>
                        {!compact && (
                          <text
                            x={width / 2}
                            y={size / 2 + 22}
                            textAnchor="middle"
                            fontSize={narrow ? 16 : entry.tech.length > 28 ? 15 : 17}
                            fill="#c9d0df"
                          >
                            {entry.tech}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        );
      })}
      {Object.entries(exchanges).map(([id, edge]) => {
        const { from, to, both, label, data } = edge;
        const [path, x, y] = routes[id];
        const tracing = step?.edge === id;
        const connected = part
          ? componentLinks.some((b) => b.edge === id && (b.from === part || b.to === part))
          : from === selected || to === selected;
        const lit = tracing || (!step && connected);
        const marker = "url(#" + prefix + "-tip-" + (lit ? 1 : 0) + ")";
        const reverse = tracing && step.reverse;
        const subtitle = extra[id];
        return (
          <g key={id} data-edge={id} opacity={step && !tracing ? 0.32 : 1}>
            <title>
              {tracing && focus
                ? `${step.direction} · ${step.payload}`
                : `${systems[from].name} ${both ? "↔" : "→"} ${systems[to].name} · ${data}`}
            </title>
            <path
              d={path}
              fill="none"
              stroke={lit ? accent : "#acb5ca"}
              strokeWidth={lit ? 2.6 : 1.9}
              strokeDasharray={"optional" in edge ? "6 4" : undefined}
              markerStart={reverse || (!tracing && both) ? marker : undefined}
              markerEnd={reverse ? undefined : marker}
            />
            {tracing && (
              <circle key={String(reverse)} r="4.2" fill="#fff6db" className="arch-pulse">
                <animateMotion
                  path={path}
                  dur="1.55s"
                  repeatCount="indefinite"
                  calcMode="linear"
                  keyPoints={reverse ? "1;0" : "0;1"}
                  keyTimes="0;1"
                />
              </circle>
            )}
            <text
              x={x}
              y={y}
              fontFamily={mono}
              textAnchor="middle"
              fontSize="16"
              fontWeight={lit ? 600 : 400}
              fill={lit ? accent : "#d1d7e5"}
            >
              {tracing ? step.payload : label}
              {!tracing && subtitle && (
                <tspan x={x} dy="38" fontSize="15">
                  {subtitle}
                </tspan>
              )}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
