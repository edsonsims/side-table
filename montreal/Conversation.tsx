import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, Captions, Check, ChevronRight, Keyboard, X } from "lucide-react";
import { diningGuide } from "../src/montreal/guide";
import { money } from "../src/montreal/catalog";
import { budgetLabel, type Table, type Match } from "../src/montreal/planner";
import type { useVoice } from "./live";
import { Spirit } from "./Spirit";
import { Portrait } from "./Atlas";
import "./conversation.css";

type VoiceProps = {
  voice: ReturnType<typeof useVoice>;
  fr: boolean;
  send: (text: string) => void;
  tour?: boolean;
  local?: boolean;
};

export function VoiceBar({ voice, fr, send, menu = false, tour }: VoiceProps & { menu?: boolean }) {
  const tr = (en: string, french: string) => (fr ? french : en);
  const [typing, type] = useState(false);
  const [words, edit] = useState("");
  const line = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (line.current) line.current.scrollTop = line.current.scrollHeight;
  }, [voice.caption, voice.captions]);
  const status = {
    connecting: tr("Connecting", "Connexion"),
    speaking: tr("Speaking", "Réponse"),
    listening: tr("Listening", "À l’écoute"),
    off: "",
  }[voice.state];
  return (
    <div className={"voice-bar" + (menu ? " in-menu" : "")} data-state={voice.state}>
      {voice.captions && (
        <div className="voice-line" ref={line} role="log">
          {voice.caption}
        </div>
      )}
      <div className="voice-controls">
        {menu && <Spirit voice={voice} fr={fr} locked={false} />}
        {typing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!words.trim()) return;
              send(words);
              edit("");
              type(false);
            }}
          >
            <input
              autoFocus
              aria-label={tr("Type a request", "Écrire une demande")}
              placeholder={tr("Add a note…", "Ajouter une note…")}
              value={words}
              maxLength={450}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  type(false);
                }
              }}
            />
            <button type="submit" disabled={!words.trim()} aria-label={tr("Send", "Envoyer")}>
              <ArrowUp size={17} />
            </button>
          </form>
        ) : (
          <span className="ear" role="status">
            <i aria-hidden="true">
              {Array.from({ length: 7 }, (_, i) => (
                <b key={i} style={{ animationDelay: -i * 0.16 + "s" }} />
              ))}
            </i>
            {status}
          </span>
        )}
        <button
          className="bar-toggle"
          title={tr("Live captions", "Sous-titres")}
          aria-pressed={voice.captions}
          onClick={() => voice.showCaptions(!voice.captions)}
        >
          <Captions size={19} />
        </button>
        <button
          className="bar-toggle"
          title={tr("Type a request", "Écrire une demande")}
          aria-pressed={typing}
          onClick={() => type(!typing)}
        >
          {typing ? <X size={18} /> : <Keyboard size={18} />}
        </button>
      </div>
      {tour && <small>{voice.report}</small>}
    </div>
  );
}

export function Conversation({
  voice,
  fr,
  send,
  table,
  speaker,
  speakAs,
  size,
  match,
  open,
  tour,
  local,
  review,
}: VoiceProps & {
  table: Table;
  speaker: number;
  speakAs: (i: number) => void;
  size: (n: number) => void;
  match?: Match;
  open: () => void;
  review: () => void;
}) {
  const tr = (en: string, french: string) => (fr ? french : en);
  const guide = diningGuide(table, speaker, false, fr);
  const active = guide.guestIndex ?? speaker;
  const seats = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = seats.current?.children[active];
    if (
      el &&
      seats.current &&
      (seats.current.scrollWidth > seats.current.clientWidth ||
        seats.current.scrollHeight > seats.current.clientHeight)
    )
      el.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [active, table.people.length]);
  const name = (s: string) => (fr ? s.replace(/^Guest /, "Invité ").replace(/^You$/, "Vous") : s);
  const dish = match?.order[speaker] || match?.dish;
  const facts = [table.q, budgetLabel(table, fr), table.time, table.vibe].filter(Boolean);
  const party = !table.people.length;
  return (
    <div className="conversation" data-step={guide.stage}>
      <div className="talking">
        <Spirit voice={voice} locked={false} fr={fr} />
        <div className="host-copy">
          <small>
            {local ? tr("On-device voice", "Voix locale") : tr("Live concierge", "Concierge vocal")}
          </small>
          <h1>{party ? tr("Table for…", "Table pour…") : tr("Our table", "Notre table")}</h1>
          {party ? (
            <div
              className="seat-count"
              role="group"
              aria-label={tr("Party size", "Nombre de personnes")}
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <button
                  key={n}
                  aria-label={tr("Table for ", "Table pour ") + n}
                  onClick={() => size(n)}
                >
                  {n}
                </button>
              ))}
            </div>
          ) : (
            <button className="edit-plan" onClick={review}>
              {facts.join(" · ") || tr("Table notes", "Notes de table")}
              <ChevronRight size={13} />
            </button>
          )}
        </div>
      </div>
      <VoiceBar {...{ voice, fr, send, tour }} />
      {!party && (
        <>
          <div className="live-seats" ref={seats}>
            {table.people.map((person, i) => {
              const detail = [
                person.diet === "any"
                  ? ""
                  : person.diet === "vegan"
                    ? tr("Vegan", "Végane")
                    : tr("Vegetarian", "Végétarien"),
                person.wish || (person.flexible && tr("Flexible", "Flexible")),
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <button
                  key={i}
                  aria-label={tr("Speak as ", "Parler comme ") + name(person.name)}
                  aria-pressed={i === speaker}
                  data-next={i === active || undefined}
                  onClick={() => speakAs(i)}
                >
                  <Portrait name={person.name} i={person.avatar ?? i} />
                  <span>
                    {name(person.name)}
                    <small>
                      {detail ||
                        (i === active
                          ? guide.label === name(person.name)
                            ? tr("Your turn", "À vous")
                            : guide.label
                          : "…")}
                    </small>
                  </span>
                  {i === active && <i />}
                  {i !== active &&
                    (person.wish || table.q || person.flexible) &&
                    (person.diet !== "any" || person.dietChecked) && <Check size={13} />}
                </button>
              );
            })}
          </div>
          {!match ? (
            <button className="live-pick" onClick={review}>
              {table.warning
                ? tr("Check dietary notes", "Vérifier les restrictions")
                : tr("Adjust your notes", "Modifier les notes")}
              <ChevronRight size={15} />
            </button>
          ) : (
            (table.q ||
              table.people.some((p) => p.wish || p.diet !== "any") ||
              guide.stage === "places") && (
              <button className="live-pick" onClick={open}>
                <span>
                  {match.venue.name}
                  <small>
                    {dish?.name}
                    {dish?.cents != null && " · " + money(dish.cents, fr)}
                    {match.venue.collected?.channel === "delivery" && " · Uber Eats"}
                  </small>
                </span>
                <ArrowUpRight size={18} />
              </button>
            )
          )}
        </>
      )}
    </div>
  );
}
