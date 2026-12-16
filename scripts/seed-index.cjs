// Recreate the two browsable GitHub tables from the same records the app displays.
const { writeFileSync } = require("node:fs");
const { deepStrictEqual } = require("node:assert");
const { knowledge } = require("../dist/montreal/knowledge");
const { places, records, coverage } = knowledge();
deepStrictEqual(coverage, require("../seed/montreal-collection.json").coverage);

function write(name, rows) {
  const values = [Object.keys(rows[0]), ...rows.map(Object.values)];
  const cell = (value) => '"' + String(value ?? "").replaceAll('"', '""') + '"';
  writeFileSync(
    "seed/" + name + ".csv",
    values.map((row) => row.map(cell).join(",")).join("\n") + "\n",
  );
}
write(
  "places",
  places.map(({ id, venue, menu, collection }) => ({
    place_id: id,
    name: venue.name,
    address: venue.address,
    neighbourhood: venue.neighbourhood,
    cuisine: venue.cuisine,
    channel: collection?.channel ?? "restaurant",
    menu_items: menu.length,
    longitude: venue.point[0],
    latitude: venue.point[1],
    precision: venue.pointQuality,
    source: venue.source,
  })),
);
write(
  "dishes",
  records.map(({ id, venue, dish, price, photo }) => ({
    dish_id: id,
    place_id: venue.id,
    place: venue.name,
    dish: dish.name,
    diet: dish.diet,
    cents_cad: price.cents,
    price_kind: price.kind,
    price_checked: price.checked,
    price_source: price.source,
    menu_source: dish.source,
    photo: photo?.scope === "dish" ? photo.url : null,
    photo_scope: photo?.scope === "dish" ? photo.branchMatch : null,
  })),
);
