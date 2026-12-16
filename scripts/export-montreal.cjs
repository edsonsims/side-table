const { writeFileSync } = require("node:fs");
const { knowledge } = require("../dist/montreal/knowledge");
const path = "public/montreal-updates.json";
if (require("node:fs").existsSync(path))
  require("../dist/montreal/catalog").applyUpdate(
    JSON.parse(require("node:fs").readFileSync(path, "utf8")),
  );
const catalog = knowledge();
writeFileSync("public/montreal-catalog.json", JSON.stringify(catalog, null, 2) + "\n");
console.log("Exported " + catalog.records.length + " Montréal menu records");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { SystemDiagram, OriginalDiagram } = require("../dist/montreal/SystemDiagram");
const { EvolutionDiagram } = require("../dist/montreal/EvolutionDiagram");
const { topics, svgFile } = require("../dist/montreal/evolution");
for (const detailed of [false, true]) {
  function save(version, Diagram, comparison = topics[0]) {
    writeFileSync(
      "public/" + svgFile(version, detailed, comparison),
      renderToStaticMarkup(createElement(Diagram, { detailed, comparison })) + "\n",
    );
  }
  save("original", OriginalDiagram);
  save("current", SystemDiagram);
  for (const comparison of topics) save("compare", EvolutionDiagram, comparison);
}
