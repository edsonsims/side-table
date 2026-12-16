import { ChevronRight, GitPullRequest, Layers3 } from "lucide-react";
import { topics, projectPath } from "./evolution";
import { original, submission, type OriginalPart } from "./original";
import { geometry, originalGeometry, OriginalDiagram, SystemDiagram } from "./SystemDiagram";
import { current } from "./systems";
import type { ComponentId } from "./diagram";

const mono = "SFMono-Regular,Consolas,monospace";
const gap = 16,
  header = 76;
type Props = {
  comparison: (typeof topics)[number];
  detailed: boolean;
  openOriginal?: (id: OriginalPart) => void;
  openCurrent?: (id: ComponentId) => void;
  stacked?: boolean;
  compact?: boolean;
};
type Row = ReturnType<typeof projectPath>[number];

// The two lanes use the same node names, ownership and runtime colors as the
// full diagrams. An export has no interactive targets or external resources.
function Lane<C extends string>({
  rows,
  before,
  x,
  y,
  open,
  lane,
  pitch,
  compact,
}: {
  lane: number;
  pitch: number;
  compact: boolean;
  rows: (Row & { part: C })[];
  before: boolean;
  x: number;
  y: number;
  open?: (id: C) => void;
}) {
  const color = before ? "#ffbf8b" : "#88e4cc";
  const Mark = before ? GitPullRequest : Layers3;
  const name = before ? "Bounty Hunter" : "Side Table";
  const h = header + pitch * rows.length - 14;
  return (
    <g
      transform={`translate(${x} ${y})`}
      role="group"
      aria-label={name}
      data-version={before ? "original" : "current"}
    >
      <rect width={lane} height={h} rx="17" fill="#151b28" stroke="#323949" />
      <Mark x={21} y={23} size={26} color={color} />
      <text x="61" y="32" fontSize="21" fontWeight="600">
        {name}
      </text>
      <text x="61" y="53" fill={color} fontSize="13.5" fontFamily={mono}>
        {before ? "PR #1 · " + submission.commit.slice(0, 7) : "Montréal"}
      </text>
      <text
        x={lane - 24}
        y="43"
        textAnchor="end"
        fontFamily={mono}
        fontSize="13"
        letterSpacing="1.6"
        fill={color}
      >
        {before ? "ORIGINAL" : "CURRENT"}
      </text>
      {rows.map(({ id, part, operation, via, boundary, entry }, i) => {
        const { icon: Icon, color: tint } = boundary;
        const choose = () => open?.(part);
        return (
          <g key={part + i} transform={`translate(16 ${header + pitch * i})`}>
            {via && (
              <g>
                <path
                  d={compact ? "M6 -31 V-6 m-4 -4 4 5 4 -5" : "M29 -31 V-6 m-5 -5 5 6 5 -6"}
                  stroke={color}
                  fill="none"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
                <text
                  x={compact ? 16 : 56}
                  y="-11"
                  fontSize={compact ? 12 : 14}
                  fontFamily={mono}
                  fill="#bdc9df"
                >
                  {via}
                </text>
              </g>
            )}
            <g
              data-system={id}
              data-part={part}
              {...(open
                ? {
                    role: "button",
                    tabIndex: 0,
                    "aria-label": name + " · " + entry.name,
                    onClick: choose,
                    onKeyDown: (event: React.KeyboardEvent) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        choose();
                      }
                    },
                  }
                : {})}
            >
              <title>{entry.name + " · " + entry.contract}</title>
              <rect
                width={lane - 32}
                height={pitch - 32}
                rx="10"
                fill="#202838"
                stroke={tint}
                strokeOpacity=".31"
              />
              <rect x="11" y="13" width="36" height="36" rx="10" fill={tint} fillOpacity=".09" />
              <Icon x={18} y={20} size={22} color={tint} />
              <text x="58" y={compact ? 41 : 25} fontSize={compact ? 16 : 17.5} fontWeight="600">
                {entry.name}
              </text>
              <text
                x={compact ? 12 : 58}
                y={compact ? 68 : 47}
                fontSize={compact ? 13 : 15}
                fill="#d0d6e4"
              >
                {operation}
              </text>
              <text
                x={compact ? 58 : lane - 68}
                y={compact ? 20 : 24}
                textAnchor={compact ? "start" : "end"}
                fontSize={compact ? 12 : 13.5}
                fill={tint}
              >
                {boundary.name}
              </text>
              {open && <ChevronRight x={lane - 60} y={22} size={18} color="#a3aec4" />}
            </g>
          </g>
        );
      })}
    </g>
  );
}

export function EvolutionDiagram({
  comparison,
  detailed,
  openOriginal,
  openCurrent,
  stacked = false,
  compact = false,
}: Props) {
  if (!comparison.before)
    return <BothTopologies {...{ detailed, stacked, openCurrent, openOriginal }} />;
  const lane = compact ? 396 : 580,
    pitch = compact ? 114 : 94;
  const left = projectPath(original, comparison.before, detailed);
  const right = projectPath(current, comparison.after, detailed);
  const width = (stacked ? lane : 2 * lane + gap) + 24;
  const span = (n: number) => header + pitch * n - 14;
  const banner = openOriginal ? 0 : 96;
  const height =
    banner +
    24 +
    (stacked
      ? span(left.length) + gap + span(right.length)
      : span(Math.max(left.length, right.length)));
  const title =
    "Bounty Hunter → Side Table · " +
    (detailed ? "Components" : "Systems") +
    " · " +
    comparison.name;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fontFamily="Arial,Helvetica,sans-serif"
      fill="#f6f5f0"
      role={openOriginal ? "group" : "img"}
      aria-label={title}
    >
      <title>{title}</title>
      <desc>{comparison.change + ". " + comparison.why}</desc>
      <rect width={width} height={height} rx="18" fill="#10141e" />
      {!openOriginal && (
        <g>
          <text x="24" y="32" fontSize="15" fontFamily={mono} fill="#97ddcb">
            {(detailed ? "COMPONENTS" : "SYSTEMS") + "   /   " + comparison.name.toUpperCase()}
          </text>
          <text x="24" y="66" fontSize="25" fontWeight="600">
            {comparison.change}
          </text>
          <text x="24" y="91" fontSize="14.5" fill="#d1d6e0">
            {comparison.why}
          </text>
        </g>
      )}
      <g transform={`translate(0 ${banner})`}>
        <Lane {...{ lane, pitch, compact }} rows={left} before x={12} y={12} open={openOriginal} />
        <Lane
          {...{ lane, pitch, compact }}
          rows={right}
          before={false}
          x={stacked ? 12 : 12 + lane + gap}
          y={stacked ? 12 + span(left.length) + gap : 12}
          open={openCurrent}
        />
      </g>
    </svg>
  );
}

// Keep both diagrams at their native scale and place the design delta in the
// space below the original's two runtime rows. The same SVG works offline.
function BothTopologies({
  detailed,
  stacked,
  openOriginal,
  openCurrent,
}: Omit<Props, "comparison">) {
  const oldHeight = originalGeometry(detailed).height;
  const newHeight = geometry(detailed).height;
  const shift = stacked ? newHeight + 108 : 0;
  const width = stacked ? 1160 : 2304;
  const height = shift + newHeight + 106;
  const level = detailed ? "Components" : "Systems";
  const title = "Bounty Hunter → Side Table · " + level;
  const changes = detailed
    ? [
        ["Retained", "parseQuery() → PrismaRepository.query() → PostgreSQL"],
        ["New input", "spokenMap() → Action → rank() → map + results list"],
        ["New catalog", "applyUpdate() → knowledge() → field-level evidence"],
      ]
    : [
        ["Retained", "GET /businesses still reads the directory through Prisma."],
        ["Added", "A separate menu pipeline publishes JSON for local ranking."],
        ["Voice", "Node relays Realtime or connects a worker to a LiveKit room."],
      ];
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role={openOriginal ? "group" : "img"}
      aria-label={title}
      fontFamily="Arial,Helvetica,sans-serif"
      fill="#f6f5f0"
    >
      <title>{title}</title>
      <rect width={width} height={height} rx="20" fill="#10141e" />
      <g transform="translate(20 0)" data-version="original">
        <text x="12" y="52" fontSize="34" fontWeight="600" fill="#ffbf8b">
          Bounty Hunter
        </text>
        <text x="1108" y="51" textAnchor="end" fontSize="23" fontFamily={mono} fill="#ffcfab">
          PR #1 · {submission.commit.slice(0, 7)} · {level}
        </text>
        <g transform="translate(0 76)">
          <OriginalDiagram
            embedded
            detailed={detailed}
            onSelect={
              openOriginal
                ? (id, part) => openOriginal(part ?? original.systems[id].parts[0])
                : undefined
            }
          />
        </g>
        <g transform={`translate(12 ${oldHeight + 86})`}>
          <rect
            width="1096"
            height={newHeight - oldHeight - 22}
            fill="#191f2c"
            rx="14"
            stroke="#343c4b"
          />
          {changes.map(([key, value], i) => (
            <g
              key={key}
              transform={`translate(27 ${((newHeight - oldHeight - 22) * (i + 0.5)) / 3 + 8})`}
            >
              <text fill="#ffca9b" fontSize="19" fontFamily={mono} letterSpacing="1.3">
                {key.toUpperCase()}
              </text>
              <text x="207" fontSize="23" fill="#e3e9f5">
                {value}
              </text>
            </g>
          ))}
        </g>
      </g>
      <g transform={`translate(${stacked ? 20 : 1164} ${shift})`} data-version="current">
        <text x="12" y="52" fontSize="34" fontWeight="600" fill="#88e4cc">
          Side Table
        </text>
        <text x="1108" y="51" textAnchor="end" fontSize="23" fontFamily={mono} fill="#a2e7d5">
          Montréal · Current · {level}
        </text>
        <g transform="translate(0 76)">
          <SystemDiagram
            embedded
            detailed={detailed}
            onSelect={
              openCurrent
                ? (id, part) => openCurrent(part ?? current.systems[id].parts[0])
                : undefined
            }
          />
        </g>
      </g>
    </svg>
  );
}
