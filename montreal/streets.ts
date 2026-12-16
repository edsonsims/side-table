import type { Map as GLMap, StyleSpecification, LayerSpecification } from "maplibre-gl";

// OpenMapTiles schema. Keep the gold street network visible under the photograph markers.
const ramp = (...stops: unknown[]) => ["interpolate", ["linear"], ["zoom"], ...stops];
const classes = (...values: string[]) => ["in", ["get", "class"], ["literal", values]];
const layer = (id: string, source: string, type: string, paint: object, options: object = {}) =>
  ({
    id,
    source: "city",
    "source-layer": source,
    type,
    paint,
    ...options,
  }) as LayerSpecification;
const road = (
  id: string,
  color: string,
  width: unknown[],
  filter: unknown[],
  opacity: number,
  blur = 0,
) =>
  layer(
    id,
    "transportation",
    "line",
    {
      "line-color": color,
      "line-width": width,
      "line-opacity": opacity,
      "line-blur": blur,
    },
    { filter, layout: { "line-cap": "round", "line-join": "round" } },
  );
const label = (
  day: boolean,
  id: string,
  source: string,
  size: unknown[],
  options: object,
  layout: object,
) =>
  layer(
    id,
    source,
    "symbol",
    {
      "text-color": day ? "#514741" : source === "place" ? "#ffe7b7" : "#e3cebc",
      "text-halo-color": day ? "#fffdf6" : "#111522",
      "text-halo-width": 1.6,
    },
    {
      ...options,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": size,
        ...layout,
      },
    },
  );
const major = classes("trunk", "motorway", "primary", "secondary", "tertiary");
const height = ["coalesce", ["get", "render_height"], 5];
// Tileable façade material for the open map. Use only public building
// footprints and heights from the vector tiles. The lights are illustrative.
function lightWindows(map: GLMap) {
  if (map.hasImage("evening")) return;
  const material = document.createElement("canvas");
  material.width = material.height = 128;
  const ctx = material.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#293250";
  ctx.fillRect(0, 0, 128, 128);
  let seed = 1959;
  for (let y = 0; y < 128; y += 8) {
    ctx.fillStyle = y % 32 === 0 ? "#6b7790" : "#425372";
    ctx.fillRect(0, y, 128, 1);
    for (let x = 0; x < 128; x += 8) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const n = seed / 4294967296;
      ctx.fillStyle =
        n < 0.07
          ? "#fff4ce"
          : n < 0.16
            ? "#ffc084"
            : n < 0.25
              ? "#84a5c9"
              : n < 0.5
                ? "#344763"
                : "#151f39";
      ctx.fillRect(x + 1, y + 2, 5, 4);
    }
  }
  map.addImage("evening", ctx.getImageData(0, 0, 128, 128), { pixelRatio: 2 });
}
export function cityStyle(day: boolean): StyleSpecification {
  return {
    version: 8,
    sources: { city: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    light: day
      ? { anchor: "viewport", position: [1.45, 190, 52], color: "#fff5df", intensity: 0.51 }
      : { anchor: "viewport", position: [1.4, 207, 41], color: "#ffe2c4", intensity: 0.58 },
    layers: [
      {
        id: "ground",
        type: "background",
        paint: { "background-color": day ? "#eee7d9" : "#252337" },
      },
      layer(
        "land",
        "landuse",
        "fill",
        { "fill-color": day ? "#e8decb" : "#302939" },
        { filter: classes("commercial", "retail", "industrial") },
      ),
      layer(
        "woods",
        "landcover",
        "fill",
        { "fill-color": day ? "#a8c697" : "#143333" },
        { filter: classes("wood", "grass", "wetland") },
      ),
      layer("parks", "park", "fill", {
        "fill-color": day ? "#aad4ac" : "#17413c",
        "fill-opacity": 0.69,
      }),
      layer("river", "water", "fill", { "fill-color": day ? "#84c9da" : "#0a182c" }),
      layer("shore", "water", "line", {
        "line-width": 1.6,
        "line-color": day ? "#478ca5" : "#67b4c4",
        "line-opacity": 0.44,
      }),
      road(
        "rail",
        day ? "#988d83" : "#97859c",
        ramp(10, 0.5, 16, 2),
        classes("rail", "transit"),
        0.6,
      ),
      road(
        "paths",
        day ? "#b0997c" : "#98b8a7",
        ramp(12, 0.1, 16, 1.1),
        classes("path", "track"),
        0.45,
      ),
      road(
        "side",
        day ? "#ffffff" : "#ac7880",
        ramp(10, 0.28, 13, 1, 16, 3, 19, 14),
        classes("minor", "service", "residential", "unclassified"),
        day ? 1 : 0.64,
      ),
      road(
        "glow",
        day ? "#c68956" : "#f28151",
        ramp(10, 2, 14, 8, 18, 26),
        major,
        day ? 0.26 : 0.38,
        5,
      ),
      road("avenue", day ? "#fff7db" : "#f3b278", ramp(10, 0.55, 14, 2.3, 18, 12), major, 0.9),
      layer(
        "towers",
        "building",
        "fill-extrusion",
        {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            height,
            0,
            day ? "#d4cfbf" : "#343451",
            17,
            day ? "#dcc5ad" : "#54617d",
            60,
            day ? "#8bbac3" : "#71869a",
            180,
            day ? "#83a6b5" : "#fbd29a",
          ],
          "fill-extrusion-height": ramp(12.3, 0, 14.2, height),
          "fill-extrusion-base": ramp(12.3, 0, 14.2, ["coalesce", ["get", "render_min_height"], 0]),
          "fill-extrusion-vertical-gradient": true,
          "fill-extrusion-opacity": 1,
        },
        { minzoom: 12.3, filter: ["!=", ["get", "hide_3d"], true] },
      ),
      // Keep roof surfaces distinct from the patterned vertical walls.
      layer(
        "rooftops",
        "building",
        "fill-extrusion",
        {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            height,
            0,
            day ? "#eee9dc" : "#34384f",
            25,
            day ? "#fff5df" : "#515f79",
            88,
            day ? "#c7dae0" : "#758eaa",
            180,
            day ? "#fffaf0" : "#e9b680",
          ],
          "fill-extrusion-base": ramp(12.3, 0, 14.2, height),
          "fill-extrusion-height": ramp(12.3, 0, 14.2, ["+", height, 0.65]),
          "fill-extrusion-opacity": 1,
        },
        { minzoom: 12.3, filter: ["!=", ["get", "hide_3d"], true] },
      ),
      label(
        day,
        "street",
        "transportation_name",
        ramp(11, 11, 17, 15),
        { minzoom: 11 },
        {
          "symbol-placement": "line",
          "symbol-spacing": 210,
          "text-max-angle": 25,
        },
      ),
      label(
        day,
        "district",
        "place",
        ramp(10, 11, 15, 16),
        {
          filter: classes("suburb", "neighbourhood", "quarter", "borough", "town"),
        },
        { "text-transform": "uppercase", "text-letter-spacing": 0.16, "text-max-width": 14 },
      ),
    ],
  };
}

// Update lighting in place. Replacing the map would drop the camera, tiles
// and active touch gesture just as the diner is inspecting a building.
export function lightCity(map: GLMap, day: boolean) {
  const style = cityStyle(day);
  if (!day) lightWindows(map);
  map.setLight(style.light!);
  for (const layer of style.layers) {
    if ("paint" in layer && layer.paint) {
      for (const [name, value] of Object.entries(layer.paint)) {
        if (name.endsWith("-color") || name === "line-opacity")
          map.setPaintProperty(layer.id, name, value);
      }
    }
  }
  map.setPaintProperty(
    "towers",
    "fill-extrusion-pattern",
    !day && map.hasImage("evening") ? "evening" : null,
  );
}
