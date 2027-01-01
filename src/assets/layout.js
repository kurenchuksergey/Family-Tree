// Расставляет людей по десятилетиям рождения. Полоса = десятилетие, внутри неё все карточки на одной высоте.
// По горизонтали каждая семья собирается снизу вверх: дети ровно под линией, которая соединяет родителей,
// братья и сёстры рядом, их семьи не пересекаются (сравниваем занятые места в каждой полосе).
const W = 172, H = 92, GAP = 18, LANE = 8;

function arrange(G, visible) {
  const people = G.people.filter((p) => visible.has(p.id));
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const unions = G.unions.map((u) => ({ ...u, parents: u.parents.filter((id) => byId[id]), children: u.children.filter((c) => byId[c.id]) }))
    .filter((u) => u.parents.length + u.children.length > 1);
  const extra = G.extra.filter((e) => byId[e.a] && byId[e.b]);
  const of = Object.fromEntries(people.map((p) => [p.id, { up: [], own: [], ex: [] }]));
  for (const u of unions) { u.parents.forEach((id) => of[id].own.push(u)); u.children.forEach((c) => of[c.id].up.push(u)); }
  for (const e of extra) { of[e.a].ex.push(e.b); of[e.b].ex.push(e.a); }

  // полосы: десятилетие, а для групп без единой даты номер поколения ниже шкалы
  const row = {};
  for (const p of people) if (p.y !== null) row[p.id] = Math.floor(p.y / 10);
  const dated = Object.values(row), last = dated.length ? Math.max(...dated) : 0, first = dated.length ? Math.min(...dated) : 0;
  const undated = people.filter((p) => p.y === null);
  for (const p of undated) row[p.id] = last + 1;
  for (let k = 0, moved = true; moved && k < 50; k++) {
    moved = false;
    for (const u of unions) if (u.parents.length && byId[u.parents[0]].y === null) {
      const r = Math.max(...u.parents.map((id) => row[id]));
      for (const id of u.parents) if (row[id] < r) { row[id] = r; moved = true; }
      for (const c of u.children) if (row[c.id] <= r) { row[c.id] = r + 1; moved = true; }
    }
  }

  // фигура: где стоят люди (x) и какой отрезок занят в каждой полосе
  const take = (s, r, a, b) => { const q = s.rows[r]; s.rows[r] = q ? [Math.min(q[0], a), Math.max(q[1], b)] : [a, b]; };
  const join = (s, t, dx) => {
    for (const id in t.x) s.x[id] = t.x[id] + dx;
    for (const r in t.rows) take(s, r, t.rows[r][0] + dx, t.rows[r][1] + dx);
    return s;
  };
  const clear = (a, b) => { // на сколько сдвинуть b вправо, чтобы он не задел a
    let d = -Infinity;
    for (const r in a.rows) if (b.rows[r]) d = Math.max(d, a.rows[r][1] - b.rows[r][0] + GAP);
    return d;
  };
  const used = new Set(), done = new Set(); // размещённые люди и семьи
  const single = (id) => { used.add(id); const s = { x: { [id]: 0 }, rows: {} }; take(s, row[id], -W / 2, W / 2); return s; };
  const pack = (shapes) => shapes.reduce((s, t) => { const d = clear(s, t); return join(s, t, Number.isFinite(d) ? d : 0); }, { x: {}, rows: {} });
  // линии тоже занимают место: от родителей к детям через пустые полосы
  const corridor = (s, x, from, to) => { for (let r = from + 1; r < to; r++) take(s, r, x - 5, x + 5); };
  const year = (id) => byId[id].y ?? 0;

  // линия к младшему не должна идти сквозь карточку старшего: держим над ним место
  const hang = (s, id, high) => { corridor(s, s.x[id], high - 1, row[id]); return s; };

  function kidsBlock(ids, from) { // дети; x = 0 посередине
    const high = Math.min(...ids.map((id) => row[id]));
    const s = pack(ids.map((id) => hang(down(id), id, high))), xs = ids.map((id) => s.x[id]), mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const t = join({ x: {}, rows: {} }, s, -mid), top = Math.min(...ids.map((id) => row[id]));
    corridor(t, 0, from, top);
    for (const id of ids) corridor(t, t.x[id], top, row[id]);
    return t;
  }
  function down(id) { // человек, его супруги и потомки
    let s = single(id), side = byId[id].gender === "F" ? -1 : 1;
    for (const u of of[id].own) {
      if (done.has(u)) continue;
      done.add(u);
      const mate = u.parents.find((q) => q !== id && !used.has(q)), kids = u.children.map((c) => c.id).filter((c) => !used.has(c)).sort((a, b) => year(a) - year(b));
      const low = Math.max(...u.parents.map((q) => row[q]));
      if (mate) corridor(s, 0, row[id], low + 1);
      const q = mate && full(mate), c = kids.length ? kidsBlock(kids, low) : null;
      const gap = (a, b) => (side > 0 ? clear(a, b) : clear(b, a));
      if (q) {
        corridor(q, q.x[mate], row[mate], low + 1);
        const o = Math.max(W / 2 + GAP, c ? gap(s, c) : 0), d = Math.max(o + W / 2 + GAP, gap(s, q), c ? o + gap(c, q) : 0);
        if (c) join(s, c, side * o);
        join(s, q, side * d); s.x["@" + u.key] = side * o;
      } else if (c) join(s, c, side * Math.max(0, gap(s, c)));
      side = -side;
    }
    return s;
  }
  function full(id) { // то же плюс братья, сёстры и предки
    const sibs = [id];
    const add = (u) => u.children.forEach((c) => { if (!sibs.includes(c.id) && !used.has(c.id)) sibs.push(c.id); });
    for (let i = 0; i < sibs.length; i++) for (const u of of[sibs[i]].up) {
      add(u); // у кого записан только один из родителей, стоят вместе с остальными детьми этого родителя
      for (const q of u.parents) for (const v of of[q].own) if (v.kind === u.kind && (v.parents.length === 1 || u.parents.length === 1)) add(v);
    }
    const ups = [...new Set(sibs.flatMap((q) => of[q].up))].filter((u) => u.parents.some((q) => !used.has(q))).sort((a, b) => b.parents.length - a.parents.length);
    const left = byId[id].gender !== "F"; // братья и сёстры отца слева, матери справа
    sibs.forEach((q) => used.add(q)); ups.forEach((u) => done.add(u));
    const rest = sibs.slice(1).sort((a, b) => year(a) - year(b));
    const high = Math.min(...sibs.map((q) => row[q]));
    const near = (q) => [hang(down(q), q, high), ...of[q].ex.filter((e) => !used.has(e)).map(full)];
    const order = left ? [...rest.flatMap((q) => near(q).reverse()), ...near(id).reverse()] : [...near(id), ...rest.flatMap(near)];
    let s = pack(order);
    for (const u of ups) {
      const kids = u.children.map((c) => c.id).filter((c) => c in s.x);
      const pars = u.parents.filter((q) => !used.has(q)); if (!kids.length) continue;
      if (!pars.length) { const q = u.parents[0]; corridor(s, s.x[q], row[q], Math.min(...kids.map((c) => row[c]))); continue; }
      const mid = (Math.min(...kids.map((c) => s.x[c])) + Math.max(...kids.map((c) => s.x[c]))) / 2;
      const top = Math.min(...kids.map((c) => row[c])), low = Math.max(...u.parents.map((q) => row[q]));
      corridor(s, mid, low, top); kids.forEach((c) => corridor(s, s.x[c], top, row[c]));
      const c = join({ x: {}, rows: {} }, s, -mid);
      if (pars.length === 1) {
        const a = full(pars[0]), dx = -a.x[pars[0]];
        const hit = Object.keys(a.rows).some((r) => c.rows[r] && a.rows[r][0] + dx < c.rows[r][1] + GAP && a.rows[r][1] + dx > c.rows[r][0] - GAP);
        if (hit) corridor(a, a.x[pars[0]], row[pars[0]], top);
        join(c, a, hit ? clear(c, a) : dx); s = c; // ровно над детьми, а если занято, то сбоку
      }
      else {
        const [f, m] = pars.sort((a, b) => (byId[a].gender === "F") - (byId[b].gender === "F"));
        const zero = (q) => { const t = full(q); corridor(t, t.x[q], row[q], low + 1); return join({ x: {}, rows: {} }, t, -t.x[q]); };
        const L = zero(f), R = zero(m);
        let l = Math.max(W / 2 + GAP, clear(L, c)), rr = Math.max(W / 2 + GAP, clear(c, R));
        const more = Math.max(0, clear(L, R) - l - rr) / 2;
        join(c, L, -l - more); join(c, R, rr + more); c.x["@" + u.key] = 0; s = c;
      }
    }
    return s;
  }

  // связанные группы: сначала те, что больше
  const near = Object.fromEntries(people.map((p) => [p.id, new Set()]));
  const tie = (ids) => ids.forEach((a) => ids.forEach((b) => a !== b && near[a].add(b)));
  for (const u of unions) tie([...u.parents, ...u.children.map((c) => c.id)]);
  extra.forEach((e) => tie([e.a, e.b]));
  const seen = new Set(), groups = [];
  for (const p of people) {
    if (seen.has(p.id)) continue;
    const ids = [p.id]; seen.add(p.id);
    for (let i = 0; i < ids.length; i++) for (const n of near[ids[i]]) if (!seen.has(n)) { seen.add(n); ids.push(n); }
    groups.push(ids);
  }
  groups.sort((a, b) => b.length - a.length || year(a[0]) - year(b[0]));
  const shapes = [];
  for (const ids of groups) for (const id of ids) if (!used.has(id)) shapes.push(full(id));
  // одиночки встают в ближайшее свободное место справа, внизу свои полосы
  const all = pack(shapes);
  // люди без даты стоят ниже шкалы, поэтому их можно прижать к левому краю
  const xs0 = people.filter((p) => p.y !== null).map((p) => all.x[p.id]), xs1 = undated.map((p) => all.x[p.id]);
  if (xs0.length && xs1.length) { const d = Math.min(...xs0) - Math.min(...xs1); undated.forEach((p) => { all.x[p.id] += d; });
    for (const u of unions) if (u.parents.length && byId[u.parents[0]].y === null && "@" + u.key in all.x) all.x["@" + u.key] += d; }

  // горизонтальные линии идут в промежутках между полосами, каждая по своей дорожке
  const lanes = {}, jobs = [];
  const lane = (r, a, b, draw) => jobs.push({ r, a: Math.min(a, b), b: Math.max(a, b), draw });
  const X = (id) => Math.round(all.x[id]);
  const at = (r) => people.filter((p) => row[p.id] === r);
  const plans = [];
  for (const u of unions) {
    const par = u.parents, kids = u.children.map((c) => c.id), low = par.length ? Math.max(...par.map((q) => row[q])) : null;
    const plan = { u, seg: [] }; plans.push(plan);
    const cx = par.length ? X("@" + u.key in all.x ? "@" + u.key : par[0]) : null;
    const [a, b] = par.map(X).sort((p, q) => p - q);
    plan.direct = par.length === 2 && row[par[0]] === row[par[1]] && !at(row[par[0]]).some((p) => X(p.id) > a && X(p.id) < b);
    plan.cx = cx; plan.low = low;
    if (par.length === 2 && !plan.direct) lane(low, a, b, (y) => { plan.wed = y; });
    if (kids.length) {
      const kin = par.length ? of[par[0]].own.concat(par[1] ? of[par[1]].own : []).filter((v) => v.kind === u.kind && (v.parents.length === 1 || par.length === 1)) : [];
      const top = Math.min(...[u, ...kin].flatMap((v) => v.children).map((c) => row[c.id])), ks = kids.map(X), from = cx ?? ks[0];
      plan.top = top;
      if (ks.every((k) => k === from)) plan.straight = true;
      else lane(top - 1, Math.min(from, ...ks), Math.max(from, ...ks), (y) => { plan.bus = y; });
    }
  }
  for (const e of extra) {
    const plan = { e }; plans.push(plan);
    const same = e.kind === "possible-same", r = Math.max(row[e.a], row[e.b]) - 1;
    if (X(e.a) !== X(e.b)) lane(same ? Math.min(row[e.a], row[e.b]) - 1 : r, X(e.a), X(e.b), (y) => { plan.bus = y; });
  }
  jobs.sort((p, q) => (p.b - p.a) - (q.b - q.a));
  for (const j of jobs) { const L = (lanes[j.r] ??= []); j.n = L.findIndex((t) => t.every((k) => k.b + 10 < j.a || k.a - 10 > j.b)); if (j.n < 0) { j.n = L.length; L.push([]); } L[j.n].push(j); }

  // высота полос: пустые десятилетия узкие
  const rows = [...new Set(people.map((p) => row[p.id]))], end = Math.max(...rows), bands = [], cy = {}, mid = {};
  let y = 0;
  for (let r = dated.length ? first : last + 1; r <= end; r++) {
    const full = rows.includes(r), n = lanes[r]?.length ?? 0, above = r === (dated.length ? first : last + 1) ? 14 + LANE * (lanes[r - 1]?.length ?? 0) : 0;
    const pad = 12, h = above + (full ? H + pad : 14) + Math.max(full ? 18 : 12, 12 + n * LANE);
    if (above) mid[r - 1] = y + 8;
    cy[r] = y + above + pad + (full ? H / 2 : 0);
    mid[r] = y + above + pad + (full ? H : 0) + 10;
    bands.push({ label: r <= last && dated.length ? `${r * 10}-е` : "", y, h, full, undated: !dated.length || r > last });
    y += h;
  }
  for (const j of jobs) j.draw(Math.round(mid[j.r] + j.n * LANE));
  const pos = Object.fromEntries(people.map((p) => [p.id, { x: X(p.id), y: cy[row[p.id]] }]));

  const links = [], top = (id) => pos[id].y - H / 2, bottom = (id) => pos[id].y + H / 2;
  for (const p of plans) {
    if (p.e) {
      const { a, b, kind } = p.e, same = kind === "possible-same", [s, t] = row[a] <= row[b] ? [a, b] : [b, a];
      const bus = p.bus ?? (bottom(s) + top(t)) / 2;
      const k = same ? 16 : 0; // сдвиг, чтобы не слиться с линией от родителей
      links.push({ a, b, kind, d: `M${pos[s].x + k} ${same && p.bus !== undefined ? top(s) : bottom(s)}V${bus}H${pos[t].x + k}V${top(t)}` });
      continue;
    }
    const { u, cx } = p; let start = null;
    if (u.parents.length === 1) start = bottom(u.parents[0]);
    else if (p.direct) {
      start = pos[u.parents[0]].y;
      const [a, b] = [...u.parents].sort((s, t) => pos[s].x - pos[t].x);
      links.push({ u: u.key, p: a, kind: u.couple ?? u.kind, wed: [cx, start], d: `M${pos[a].x + W / 2} ${start}H${pos[b].x - W / 2}` });
    } else if (u.parents.length === 2) {
      start = p.wed;
      u.parents.forEach((q, i) => links.push({ u: u.key, p: q, kind: u.couple ?? u.kind, wed: i ? null : [cx, start], d: `M${pos[q].x} ${bottom(q)}V${start}H${cx}` }));
    }
    for (const c of u.children) {
      const d = start === null ? `M${pos[u.children[0].id].x} ${p.bus}H${pos[c.id].x}V${top(c.id)}`
        : p.straight ? `M${cx} ${start}V${top(c.id)}` : `M${cx} ${start}V${p.bus}H${pos[c.id].x}V${top(c.id)}`;
      links.push({ u: u.key, c: c.id, kind: u.kind, proof: c.proof, d });
    }
  }
  return { pos, links, bands };
}
if (typeof module !== "undefined") module.exports = { arrange, W, H };
