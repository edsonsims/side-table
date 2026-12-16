import { centre, metroArea, metroFilter, stations } from "./centre";

// Inputs use the planner's accent and punctuation folding.
const transit = /\b(?:metro|subway|stations?)\b/;
const proximity =
  /\b(?:near(?:by)?|close to|next to|around|by|within|steps from|pres (?:de|du|d)|proche (?:de|du|d)|a cote (?:de|du|d)|autour (?:de|du|d))\b/;
const distance = /\b(\d{1,4})\s*(?:m|metres?|meters?)\b/;
const stopNames = stations.map((s) => [s.name, s.name.toLowerCase().replace(/-/g, " ")] as const);
export const acrossRestaurants = (s: string) =>
  /\b(?:show|find|see|which|montre|trouve|quels)\b.*\b(?:places|spots|restaurants|kitchens|restos|adresses)\b/.test(
    s,
  );
export const comparisonRequest = (s: string) =>
  /^(?:compare|compare (?:the )?(?:plates|dishes|options)|show (?:me )?(?:the )?(?:plates|dishes|options)|voir les plats|compare les plats)$/.test(
    s,
  );
export function plateDirection(s: string) {
  const side = s.match(
    /^(?:please |now |show me |the |one |on |my |to |your |montre moi |celui |celle |a |de |la |le )*(left|right|next|previous|gauche|droite|suivant|precedent)(?: one| dish| plate)?$/,
  )?.[1];
  if (side) return /left|previous|gauche|precedent/.test(side) ? -1 : 1;
}
export const unsupportedStop = "Métro · hors zone";

export function metroRequest(text: string, area = "", areaField = false) {
  const s = text.replace(/[?!.,]/g, " ").trim();
  const current = metroFilter(area);
  const named = stopNames.find(([, label]) => (" " + s + " ").includes(" " + label + " "));
  const radius = s.match(distance)?.[1];
  // Travelling by métro, asking about an address and specifying an origin
  // should never turn into a destination filter.
  if (
    !areaField &&
    /\b(?:i am at|i m at|starting (?:at|from)|leaving from|coming from|je suis a|je pars de|by metro|by subway|en metro|au metro|train station|bus station|not near|not close|away from)\b/.test(
      s,
    )
  )
    return;
  if (
    current &&
    /^(?:(?:remove|clear|drop|without|retire|enleve) (?:the |le )?(?:metro|subway|station)(?: filter)?|back to downtown|retour au centre ville)$/.test(
      s,
    )
  )
    return centre;
  if (current && /^(?:any station|all stations|all stops|toutes les stations)$/.test(s))
    return metroArea({ radius: current.radius });
  const shortReply = current && (named?.[1] === s || (radius && !transit.test(s)));
  if (
    !shortReply &&
    !areaField &&
    !proximity.test(s) &&
    !radius &&
    !/\b(?:places|restaurants|spots|options|food) .*(?:metro|subway|stations?)\b/.test(s)
  )
    return;
  if (!shortReply && !named && !transit.test(s)) return;
  if (!named) {
    // Reject an unknown station on either side of “métro”, e.g. Berri-UQAM.
    const after =
      /\b(?:metro|station|subway) (?!stations?\b|stops?\b|please\b|for\b|in\b|with\b|downtown\b|under\b|within\b|near\b|and\b|de\b|du\b|au\b|avec\b|a\b)[a-z]+/;
    const before = s.split(proximity).at(-1)?.split(transit)[0].trim() ?? "";
    if (
      after.test(s) ||
      (proximity.test(s) &&
        !radius &&
        !/^(?:a|the|any|an|un|une|la|le|l|d une|downtown|a downtown)?$/.test(before))
    )
      return unsupportedStop;
  }
  const station = named?.[0] ?? (shortReply ? current?.station : undefined);
  return metroArea({
    station,
    radius: radius ? Number(radius) : (current?.radius ?? (station ? 650 : 400)),
  });
}

export function stripMetro(text: string) {
  let s = text.replace(
    /\b(?:(?:under|within|less than|moins de|a) )?\d{1,4}\s*(?:m|metres?|meters?)\b/g,
    " ",
  );
  for (const [, label] of stopNames) s = (" " + s + " ").replace(" " + label + " ", " ");
  return s
    .replace(
      /\b(?:close to|next to|around|steps from|proche|pres|cote|autour|within|nearby|near|nearest|metro|stations?|subway|stops?)\b/g,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}
