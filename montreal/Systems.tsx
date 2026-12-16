import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Code2,
  Download,
  ArrowUpRight,
  GitCompareArrows,
  GitPullRequest,
} from "lucide-react";
import type { ComponentId } from "../src/montreal/diagram";
import type { Architecture } from "../src/montreal/architecture";
import { OriginalDiagram, SystemDiagram } from "../src/montreal/SystemDiagram";
import { EvolutionDiagram } from "../src/montreal/EvolutionDiagram";
import { topics, svgFile } from "../src/montreal/evolution";
import { current, journeys, direction, type SystemId } from "../src/montreal/systems";
import {
  original,
  originalSource,
  submission,
  type OriginalSystem,
  type OriginalPart,
} from "../src/montreal/original";

type Selection<S extends string, C extends string> = {
  model: Architecture<S, C>;
  id: S;
  part?: C;
  select: (id: S, part?: C) => void;
};

function Inspector<S extends string, C extends string>({
  model,
  id,
  part,
  select,
  submitted,
}: Selection<S, C> & { submitted?: boolean }) {
  const { systems, groups, components, componentLinks, owner, exchanges } = model;
  const system = systems[id];
  const boundary = groups.find((g) => g.members.includes(id))!;
  const item = part ? components[part] : system;
  const { icon: Icon } = boundary;
  const interfaces = part
    ? componentLinks
        .filter((link) => link.from === part || link.to === part)
        .map(({ from, to, both, data }) => {
          const peer = from === part ? to : from;
          return {
            name: components[peer].name,
            both,
            outgoing: from === part,
            data,
            open: () => select(owner(peer), peer),
          };
        })
    : Object.values(exchanges)
        .filter((link) => link.from === id || link.to === id)
        .map(({ from, to, both, data }) => {
          const peer = from === id ? to : from;
          return {
            name: systems[peer].name,
            both,
            outgoing: from === id,
            data,
            open: () => select(peer),
          };
        });
  return (
    <aside className="system-details" aria-label="Design decisions">
      <div aria-live="polite">
        <small style={{ color: boundary.color }}>
          <Icon size={16} />
          {boundary.name}
        </small>
        <h2 tabIndex={-1}>{item.name}</h2>
        <code className="design-contract">{item.contract}</code>
        <p>{item.role}</p>
        <dl>
          <dt>Rationale</dt>
          <dd>{item.why}</dd>
          <dt>Trade-off</dt>
          <dd>{item.limit}</dd>
        </dl>
      </div>
      <div>
        {part ? (
          <button className="system-back" onClick={() => select(id)}>
            <ArrowLeft size={14} />
            {system.name}
          </button>
        ) : system.parts.length > 1 ? (
          <>
            <h3>Components</h3>
            <div className="system-parts">
              {system.parts.map((key) => (
                <button key={key} onClick={() => select(id, key)}>
                  <Code2 size={14} />
                  {components[key].name}
                </button>
              ))}
            </div>
          </>
        ) : null}
        <h3>Interfaces</h3>
        {interfaces.map(({ name, both, outgoing, data, open }) => {
          const Arrow = both ? ArrowLeftRight : outgoing ? ArrowRight : ArrowLeft;
          return (
            <button key={name + data} className="system-link" onClick={open}>
              <Arrow
                size={16}
                aria-label={both ? "Exchanges with" : outgoing ? "Sends to" : "Receives from"}
              />
              <span>
                <b>{name}</b>
                {data}
              </span>
              <ChevronRight size={14} />
            </button>
          );
        })}
        <code className="design-source">
          {submitted
            ? item.file.split(" · ").map((file) => (
                <a key={file} href={originalSource(file)} target="_blank" rel="noreferrer">
                  {file}
                  <ArrowUpRight size={12} />
                </a>
              ))
            : item.file}
        </code>
      </div>
    </aside>
  );
}

function Walkthrough({
  journey,
  detailed,
  index,
  move,
}: {
  journey: (typeof journeys)[number];
  detailed: boolean;
  index: number;
  move: (n: number) => void;
}) {
  const { steps } = journey;
  const current = steps[index];

  return (
    <aside className="system-details walkthrough" aria-label={journey.name}>
      <div>
        <div className="step-controls">
          <small>
            {journey.name} · {index + 1} / {steps.length}
          </small>
          <button aria-label="Previous step" disabled={index === 0} onClick={() => move(index - 1)}>
            <ChevronLeft size={18} />
          </button>
          <button
            aria-label="Next step"
            disabled={index === steps.length - 1}
            onClick={() => move(index + 1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <h2>{current.title}</h2>
          <b className="step-direction">{direction(current, detailed)}</b>
          <code className="design-contract">{current.via}</code>
          <p>{current.detail}</p>
        </div>
      </div>
      <ol className="system-steps">
        {steps.map((s, i) => (
          <li key={s.title}>
            <button aria-current={i === index ? "step" : undefined} onClick={() => move(i)}>
              <span>{String(i + 1).padStart(2, "0")}</span>
              {s.title}
            </button>
          </li>
        ))}
      </ol>
    </aside>
  );
}

function Directory<S extends string, C extends string>({
  model,
  id,
  part,
  select,
}: Selection<S, C>) {
  const { groups, systems, components } = model;
  const detailed = !!part;
  return (
    <div className="system-directory">
      {groups.map(({ id: key, name, icon: Icon, color, members }) => (
        <section key={key}>
          <h2 style={{ color }}>
            <Icon size={15} />
            {name}
          </h2>
          {members.map((member) =>
            detailed ? (
              systems[member].parts.map((c) => (
                <button key={c} aria-pressed={part === c} onClick={() => select(member, c)}>
                  {components[c].name}
                </button>
              ))
            ) : (
              <button key={member} aria-pressed={member === id} onClick={() => select(member)}>
                {systems[member].name}
              </button>
            ),
          )}
        </section>
      ))}
    </div>
  );
}

type Version = "original" | "compare" | "current";
function readView() {
  const params = new URLSearchParams(location.search);
  const version = params.get("version");
  return {
    version: (version === "original" || version === "compare" ? version : "current") as Version,
    detailed: params.get("level") === "components",
    comparison: topics.find((c) => c.id === params.get("flow")) ?? topics[0],
  };
}

function SubmissionLinks({ full = false }: { full?: boolean }) {
  return (
    <div className="submission-links">
      <a href={submission.pr} target="_blank" rel="noreferrer">
        <GitPullRequest size={14} />
        PR #1
        <ArrowUpRight size={13} />
      </a>
      <a href={originalSource("ARCHITECTURE.md")} target="_blank" rel="noreferrer">
        {full && "ARCHITECTURE.md · "}
        {submission.commit.slice(0, 7)}
        <ArrowUpRight size={13} />
      </a>
    </div>
  );
}

export function Systems({ children }: { children?: ReactNode }) {
  const [view, setView] = useState(readView);
  const { version, detailed, comparison } = view;
  const [selected, setSelected] = useState<ComponentId>("ui");
  const [initial, setInitial] = useState<OriginalPart>("collect");
  const [route, follow] = useState<number | null>(null);
  const [index, move] = useState(0);
  const journey = route === null ? undefined : journeys[route];
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    const back = () => {
      setView(readView());
      follow(null);
    };
    window.addEventListener("resize", resize);
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("resize", resize);
      window.removeEventListener("popstate", back);
    };
  }, []);
  function change(patch: Partial<typeof view>, drill = false) {
    const next = { ...view, ...patch };
    if (next.version !== version) follow(null);
    setView(next);
    if (/^https?:$/.test(location.protocol)) {
      const url = new URL(location.href);
      url.searchParams.set("version", next.version);
      url.searchParams.set("level", next.detailed ? "components" : "systems");
      if (next.comparison !== topics[0]) url.searchParams.set("flow", next.comparison.id);
      else url.searchParams.delete("flow");
      if (drill) history.pushState(null, "", url);
      else history.replaceState(null, "", url);
    }
    if (drill) {
      const page = document.querySelector("main.architecture");
      if (page) page.scrollTop = 0;
      requestAnimationFrame(() => {
        const panel = document.querySelector<HTMLElement>(".system-details");
        if (width < 1180) panel?.scrollIntoView({ block: "start" });
        panel?.querySelector("h2")?.focus({ preventScroll: true });
      });
    }
  }
  function select(id: SystemId, part?: ComponentId) {
    follow(null);
    setSelected(part ?? current.systems[id].parts[0]);
    if (detailed !== !!part) change({ detailed: !!part });
  }
  function selectInitial(id: OriginalSystem, part?: OriginalPart) {
    setInitial(part ?? original.systems[id].parts[0]);
    if (detailed !== !!part) change({ detailed: !!part });
  }
  const active = {
    model: current,
    id: current.owner(selected),
    part: detailed ? selected : undefined,
    select,
  };
  const prior = {
    model: original,
    id: original.owner(initial),
    part: detailed ? initial : undefined,
    select: selectInitial,
  };
  const { id, part } = active;
  const filename = svgFile(version, detailed, comparison);
  return (
    <>
      <div className="arch-heading">
        <h1>System architecture</h1>
        <div className="version-switch" role="group" aria-label="Architecture version">
          <button
            aria-pressed={version === "original"}
            onClick={() => change({ version: "original" })}
          >
            Original PR
          </button>
          <button
            aria-pressed={version === "compare"}
            onClick={() => change({ version: "compare" })}
          >
            <GitCompareArrows size={16} /> Compare
          </button>
          <button
            aria-pressed={version === "current"}
            onClick={() => change({ version: "current" })}
          >
            Current
          </button>
        </div>
        <div className="arch-switch level-switch" role="group" aria-label="Architecture level">
          <button aria-pressed={!detailed} onClick={() => change({ detailed: false })}>
            Systems
          </button>
          <button aria-pressed={detailed} onClick={() => change({ detailed: true })}>
            Components
          </button>
        </div>
        <a
          href={(location.protocol === "file:" ? "" : "/") + filename}
          download={filename.split("/").pop()}
          aria-label={"Download " + (detailed ? "components" : "systems") + " SVG"}
        >
          <Download size={15} /> SVG
        </a>
      </div>
      {version === "compare" ? (
        <>
          <div className="system-flows comparison-flows" role="group" aria-label="Comparison paths">
            {topics.map((c) => (
              <button
                key={c.id}
                aria-pressed={c === comparison}
                onClick={() => change({ comparison: c })}
              >
                {c.name}
              </button>
            ))}
            <SubmissionLinks />
          </div>
          <section
            className="evolution"
            data-topic={comparison.id}
            aria-label="Architecture comparison"
          >
            <div className="change-summary" aria-live="polite">
              <h2>{comparison.change}</h2>
              <p>{comparison.why}</p>
            </div>
            <div className="system-map">
              <EvolutionDiagram
                detailed={detailed}
                comparison={comparison}
                stacked={width <= (comparison.id === "topology" ? 1250 : 940)}
                compact={width <= 590}
                openOriginal={(part) => {
                  setInitial(part);
                  change({ version: "original" }, true);
                }}
                openCurrent={(part) => {
                  setSelected(part);
                  change({ version: "current" }, true);
                }}
              />
            </div>
          </section>
        </>
      ) : version === "original" ? (
        <>
          <div className="submission-heading">
            <h2>Bounty Hunter · Business knowledge base</h2>
            <SubmissionLinks full />
          </div>
          <div className="systems-layout">
            <div className="system-map">
              <OriginalDiagram
                detailed={detailed}
                selected={prior.id}
                part={prior.part}
                onSelect={selectInitial}
              />
            </div>
            <Directory {...prior} />
            <Inspector {...prior} submitted />
          </div>
        </>
      ) : (
        <>
          <div className="flow-buttons system-flows" role="group" aria-label="Interaction traces">
            <button aria-pressed={!journey} onClick={() => follow(null)}>
              Topology
            </button>
            {journeys.map((j, i) => (
              <button
                key={j.name}
                aria-pressed={route === i}
                onClick={() => {
                  follow(i);
                  move(0);
                }}
              >
                {j.name}
              </button>
            ))}
            <button
              className="ops-jump"
              onClick={() =>
                document.getElementById("collection")?.scrollIntoView({ block: "start" })
              }
            >
              Collection runs ↓
            </button>
          </div>

          <div className="systems-layout">
            <div className="system-map">
              <SystemDiagram
                detailed={detailed}
                selected={journey ? undefined : id}
                part={part}
                onSelect={select}
                step={journey?.steps[index]}
              />
            </div>
            {!journey && <Directory {...active} />}
            {journey ? (
              <Walkthrough detailed={detailed} journey={journey} index={index} move={move} />
            ) : (
              <Inspector {...active} />
            )}
          </div>
          {children}
        </>
      )}
    </>
  );
}
