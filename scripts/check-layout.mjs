// Проверка схемы: карточки не накладываются, линии не идут сквозь карточки (вся схема, ветки и родня каждого человека).
// Запускаем после правок layout.js. Сборку сайта не останавливает: новые данные важнее красоты.
import fs from "node:fs";
import { load } from "../lib/load.js";
import { graph } from "../lib/graph.js";

const box = {};
new Function("module", fs.readFileSync(new URL("../src/assets/layout.js", import.meta.url), "utf8"))(box);
const { arrange, W, H } = box.exports, G = graph(load(), {});
let bad = 0;

function test(name, ids) {
  const { pos, links } = arrange(G, ids), P = Object.entries(pos), say = (t) => { bad++; console.error(`${name}: ${t}`); };
  P.forEach(([a, p], i) => P.slice(i + 1).forEach(([b, q]) => { if (Math.abs(p.x - q.x) < W && Math.abs(p.y - q.y) < H) say(`${a} накладывается на ${b}`); }));
  for (const l of links) {
    let x = 0, y = 0;
    for (const s of l.d.match(/[MVH][^MVH]*/g)) {
      const n = s.slice(1).trim().split(" ").map(Number), from = [x, y];
      if (s[0] === "M") { [x, y] = n; continue; }
      if (s[0] === "V") y = n[0]; else x = n[0];
      for (const [id, p] of P) if (Math.max(x, from[0]) > p.x - W / 2 + 1 && Math.min(x, from[0]) < p.x + W / 2 - 1 && Math.max(y, from[1]) > p.y - H / 2 + 1 && Math.min(y, from[1]) < p.y + H / 2 - 1) say(`линия ${l.u ?? l.a + "–" + l.b} идёт сквозь ${id}`);
    }
  }
}
test("все люди", new Set(G.people.map((p) => p.id)));
for (const b of G.branches) test(b.name, new Set(G.people.filter((p) => p.branch === b.id).map((p) => p.id)));
for (const p of G.people) {
  const ids = new Set([p.id]);
  for (const x of ids) for (const u of G.unions) if (u.children.some((c) => c.id === x)) u.parents.forEach((q) => ids.add(q));
  test(`предки ${p.id}`, ids);
}
for (const p of G.people) { // ближний круг: супруги, дети, братья, их супруги
  const ids = new Set([p.id]);
  for (let k = 0; k < 3; k++) for (const u of G.unions) { const all = [...u.parents, ...u.children.map((c) => c.id)]; if (all.some((x) => ids.has(x))) all.forEach((x) => ids.add(x)); }
  test(`родня ${p.id}`, ids);
}
if (bad) process.exit(1);
console.log("Схема в порядке: наложений и линий сквозь карточки нет");
