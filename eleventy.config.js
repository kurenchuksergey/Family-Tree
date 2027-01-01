import { load } from "./lib/load.js";
import { graph } from "./lib/graph.js";
import { thumbs } from "./lib/thumbs.js";

const confidence = {
  documented: "подтверждено документом",
  indirect: "косвенно: отчество или совпадение данных",
  family: "семейное свидетельство",
  published: "по опубликованной родословной",
};

export default function (config) {
  config.addGlobalData("db", () => { const db = load(); db.graph = graph(db, confidence); return db; });
  config.on("eleventy.after", () => thumbs(load().people, "files", "_site/thumbs"));
  config.addGlobalData("confidence", confidence);
  // текст со ссылками на P, D и C; ссылки ведут только на существующие открытые записи
  config.addFilter("refs", (text, db) => {
    const url = (u) => (process.env.PATH_PREFIX ?? "/Family-Tree/").replace(/\/$/, "") + u;
    const safe = String(text ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    return safe.replace(/\b([PDC])\d{3}\b/g, (id, k) => {
      const c = k === "C" && db.C[id];
      if (c?.same_as) return `<a href="${url(`/people/${c.same_as}/`)}">${id}</a>`;
      if (c && !c.hidden) return `<a href="${url("/mentioned/")}#${id}">${id}</a>`;
      if (k === "P" && db.P[id]) return `<a href="${url(`/people/${id}/`)}">${id}</a>`;
      if (k === "D" && db.D[id]) return `<a href="${url(`/documents/${id}/`)}">${id}</a>`;
      return id;
    });
  });
  config.addFilter("json", (v) => JSON.stringify(v));
  config.addPassthroughCopy({
    "src/assets": "assets",
    files: "files",
    "node_modules/d3/dist/d3.min.js": "assets/vendor/d3.min.js",
    "node_modules/@dagrejs/dagre/dist/dagre.min.js": "assets/vendor/dagre.min.js",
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
