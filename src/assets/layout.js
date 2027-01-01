// Расставляет выбранных людей: связанные группы раскладывает dagre, одиночки идут рядами по веткам.
const W = 138, H = 92, GAP = 16;

function arrange(G, visible) {
  const people = G.people.filter((p) => visible.has(p.id));
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const branches = G.branches;
  const unions = G.unions.map((u) => ({ ...u, parents: u.parents.filter((id) => byId[id]), children: u.children.filter((c) => byId[c.id]) }))
    .filter((u) => u.parents.length + u.children.length > 1);
  const extra = G.extra.filter((e) => byId[e.a] && byId[e.b]);

  // связные группы
  const near = Object.fromEntries(people.map((p) => [p.id, new Set()]));
  const tie = (ids) => ids.forEach((a) => ids.forEach((b) => a !== b && near[a].add(b)));
  for (const u of unions) tie([...u.parents, ...u.children.map((c) => c.id)]);
  extra.forEach((e) => tie([e.a, e.b]));
  const seen = new Set(), groups = [];
  for (const p of people) {
    if (seen.has(p.id)) continue;
    const stack = [p.id], ids = []; seen.add(p.id);
    while (stack.length) { const id = stack.pop(); ids.push(id); for (const n of near[id]) if (!seen.has(n)) { seen.add(n); stack.push(n); } }
    groups.push(ids);
  }
  groups.sort((a, b) => b.length - a.length);

  const pos = {}, at = {}, blocks = [];
  for (const ids of groups.filter((g) => g.length > 1)) {
    const g = new dagre.graphlib.Graph().setGraph({ rankdir: "TB", nodesep: GAP, ranksep: 42, ranker: "network-simplex" }).setDefaultEdgeLabel(() => ({}));
    const set = new Set(ids);
    ids.forEach((id) => g.setNode(id, { width: W, height: H }));
    for (const u of unions) {
      if (![...u.parents, ...u.children.map((c) => c.id)].some((id) => set.has(id))) continue;
      g.setNode(u.key, { width: 4, height: 4 });
      u.parents.forEach((id) => g.setEdge(id, u.key, { weight: 4 }));
      u.children.forEach((c) => g.setEdge(u.key, c.id, { weight: 2 }));
    }
    for (const e of extra) if (set.has(e.a)) {
      if (e.kind === "nephew") g.setEdge(e.a, e.b, { minlen: 2 });
      else { const k = `same:${e.a}:${e.b}`; g.setNode(k, { width: 1, height: 1 }); g.setEdge(k, e.a); g.setEdge(k, e.b); }
    }
    dagre.layout(g);
    blocks.push({ ids, w: g.graph().width, h: g.graph().height, place(x, y) {
      for (const n of g.nodes()) { const v = g.node(n); (set.has(n) ? pos : at)[n] = { x: v.x + x, y: v.y + y }; }
    } });
  }
  for (const b of branches) {
    const ids = groups.filter((g) => g.length === 1 && byId[g[0]].branch === b.id).map((g) => g[0]);
    if (!ids.length) continue;
    const cols = Math.min(4, ids.length);
    blocks.push({ ids, w: cols * (W + GAP) - GAP, h: Math.ceil(ids.length / cols) * (H + GAP) - GAP, place(x, y) {
      ids.forEach((id, i) => { pos[id] = { x: x + W / 2 + (i % cols) * (W + GAP), y: y + H / 2 + Math.floor(i / cols) * (H + GAP) }; });
    } });
  }
  const PAD = 90, maxW = Math.max(blocks[0].w, 900);
  let x = 0, y = 0, row = 0;
  for (const b of blocks) {
    if (x > 0 && x + b.w > maxW) { x = 0; y += row + PAD; row = 0; }
    b.place(x, y); x += b.w + PAD; row = Math.max(row, b.h);
  }

  const links = [], r1 = (n) => Math.round(n);
  let i = 0;
  for (const u of unions) {
    const c = at[u.key], uy = c.y + ((i++ % 5) - 2) * 6;
    for (const id of u.parents) links.push({ u: u.key, p: id, kind: u.kind, d: `M${r1(pos[id].x)} ${r1(pos[id].y + H / 2)}V${r1(uy)}H${r1(c.x)}` });
    for (const ch of u.children) links.push({ u: u.key, c: ch.id, kind: u.kind, proof: ch.proof, d: `M${r1(c.x)} ${r1(uy)}H${r1(pos[ch.id].x)}V${r1(pos[ch.id].y - H / 2)}` });
  }
  for (const e of extra) {
    const a = pos[e.a], b = pos[e.b];
const same = e.kind === "possible-same", ay = a.y + (same ? -H / 2 : H / 2), by = b.y - H / 2, top = Math.min(ay, by) - 44;
    links.push({ a: e.a, b: e.b, kind: e.kind, d: same
      ? `M${r1(a.x)} ${r1(ay)}C${r1(a.x)} ${r1(top)} ${r1(b.x)} ${r1(top)} ${r1(b.x)} ${r1(by)}`
      : `M${r1(a.x)} ${r1(ay)}C${r1(a.x)} ${r1(ay + 60)} ${r1(b.x)} ${r1(by - 60)} ${r1(b.x)} ${r1(by)}` });
  }
  return { pos, links };
}
