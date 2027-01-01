// Картинка связей для описания пул-реквеста: node scripts/pr-image.mjs out.png P014 P122 P006
// Без списка ID берёт людей, которых меняет ветка, и добавляет их ближайшую родню. Новые люди выделены фоном.
import { execSync, spawn } from "node:child_process";
import { createRequire } from "node:module";
import { load } from "../lib/load.js";
import { graph } from "../lib/graph.js";

// playwright не входит в зависимости сайта: npm i --no-save playwright && npx playwright install chromium
const { chromium } = createRequire(import.meta.url)("playwright");
const [out = "pr.png", ...list] = process.argv.slice(2);
const changed = list.length ? list : [...execSync("git diff --name-only origin/main...HEAD -- data/people").toString().matchAll(/P\d{3}/g)].map((m) => m[0]);
const G = graph(load(), {}), known = new Set(G.people.map((p) => p.id)), ids = new Set(changed.filter((id) => known.has(id)));
if (!list.length) for (const id of [...ids]) {
  for (const u of G.unions) { const all = [...u.parents, ...u.children.map((c) => c.id)]; if (all.includes(id)) all.forEach((q) => ids.add(q)); }
  for (const e of G.extra) if (e.a === id || e.b === id) { ids.add(e.a); ids.add(e.b); }
}
if (!ids.size) { console.error("Людей для картинки нет"); process.exit(1); }

const old = new Set(execSync("git ls-tree -r --name-only origin/main data/people").toString().match(/P\d{3}/g));
const fresh = [...ids].filter((id) => !old.has(id)); // новые люди выделены фоном
const site = spawn("npx", ["@11ty/eleventy", "--serve", "--quiet", "--port=8129"], { stdio: "ignore", detached: true });
try {
  const url = `http://localhost:8129/Family-Tree/?only=${[...ids]}&mark=${fresh}`, browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 });
  for (let i = 0; ; i++) { try { await page.goto(url); break; } catch (e) { if (i > 30) throw e; await new Promise((r) => setTimeout(r, 500)); } }
  await page.waitForSelector("#all[data-w]");
  const size = await page.$eval("#all", (e) => [Number(e.dataset.w), Number(e.dataset.h)]);
  const k = Math.min(1, 2000 / size[0]);
  await page.setViewportSize({ width: Math.max(700, Math.round(size[0] * k) + 90), height: Math.round(size[1] * k) + 30 });
  await page.reload(); await page.waitForSelector("#all[data-w]"); await page.waitForTimeout(300);
  await page.screenshot({ path: out });
  await browser.close();
  console.log(`${out}: ${[...ids].join(" ")}`);
} finally { process.kill(-site.pid); }
