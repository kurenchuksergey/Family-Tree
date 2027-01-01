import { load } from "./lib/load.js";

export default function (config) {
  config.addGlobalData("db", () => load());
  config.addGlobalData("confidence", {
    documented: "подтверждено документом",
    indirect: "косвенно: отчество или совпадение данных",
    family: "семейное свидетельство",
    published: "по опубликованной родословной",
  });
  config.addFilter("json", (v) => JSON.stringify(v));
  config.addPassthroughCopy({
    "src/assets": "assets",
    files: "files",
    "node_modules/d3/dist/d3.min.js": "assets/vendor/d3.min.js",
    "node_modules/family-chart/dist/family-chart.min.js": "assets/vendor/family-chart.min.js",
    "node_modules/family-chart/dist/styles/family-chart.css": "assets/vendor/family-chart.css",
  });
  config.addWatchTarget("./data/");
  config.addWatchTarget("./lib/");
  return {
    dir: { input: "src", output: "_site" },
    // адрес проекта на GitHub Pages: https://<user>.github.io/Family-Tree/
    pathPrefix: process.env.PATH_PREFIX ?? "/Family-Tree/",
    htmlTemplateEngine: "njk",
  };
}
