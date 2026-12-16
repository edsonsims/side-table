import { useState } from "react";
import { Utensils, Soup, Pizza, Leaf, Beef } from "lucide-react";
import { photos, type Dish, type Venue } from "../src/montreal/catalog";
import { Emblem } from "./Emblem";
import { altFor } from "../src/montreal/knowledge";
export function Photo({
  dish,
  venue,
  fr,
  exact,
}: {
  dish: Dish;
  venue: Venue;
  fr: boolean;
  exact?: boolean;
}) {
  const photo = dish.photo || (!exact && venue.gallery);
  const [missing, fail] = useState("");
  if (exact && (!photo || missing === photo)) return <Emblem venue={venue} />;
  const Pic =
    venue.cuisine === "Japanese"
      ? Soup
      : venue.cuisine === "Italian"
        ? Pizza
        : venue.cuisine === "Portuguese"
          ? Beef
          : dish.diet !== "any"
            ? Leaf
            : Utensils;
  return (
    <span className={"photo pic-" + venue.cuisine}>
      <Pic strokeWidth={1.4} />
      {photo && missing !== photo && (
        <img
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          key={photo}
          onError={() => fail(photo)}
          alt={altFor(photo, dish.photo ? dish.name : venue.name, fr)}
          src={photos[photo].url}
        />
      )}
    </span>
  );
}
