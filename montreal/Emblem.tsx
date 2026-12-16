import { useState, type CSSProperties } from "react";
import { brand } from "../src/montreal/brands";
import type { Venue } from "../src/montreal/catalog";

export function Emblem({ venue }: { venue: Venue }) {
  const m = brand(venue);
  const [failed, setFailed] = useState("");
  return (
    <span
      className={"emblem emblem-" + venue.id}
      aria-hidden="true"
      style={{ "--glaze": m.color } as CSSProperties}
    >
      {m.asset && failed !== m.asset ? (
        <img
          alt=""
          draggable={false}
          src={m.asset}
          referrerPolicy="no-referrer"
          onError={() => setFailed(m.asset!)}
        />
      ) : m.text === "Tsukuyomi" ? (
        <span className="moon-mark">
          <i />
          Tsukuyomi
        </span>
      ) : (
        <i>{m.text}</i>
      )}
    </span>
  );
}
