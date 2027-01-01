// Данные схемы «Все люди»: семьи (unions), прочие связи (extra), год для расстановки и карточка человека.
// Сама расстановка считается в браузере: src/assets/layout.js
const GEN = 28; // средняя разница поколений, только для расстановки людей без даты рождения

// Год, по которому человек стоит на шкале. Известный год не меняется; неизвестный считается по родне.
// Возвращает { id: год }; кого не с чем связать, того в ответе нет.
export function placeYears(people, unions, extra) {
  const known = Object.fromEntries(people.filter((p) => !p.hidden && p.birth?.year).map((p) => [p.id, p.birth.year]));
  const near = Object.fromEntries(people.map((p) => [p.id, []]));
  const tie = (a, b, d) => { near[a].push([b, d]); near[b].push([a, -d]); }; // год(a) ≈ год(b) + d
  for (const u of unions) {
    const kids = u.children.map((c) => c.id);
    u.parents.forEach((p) => kids.forEach((c) => tie(c, p, GEN)));
    if (u.parents.length === 2) tie(u.parents[0], u.parents[1], 0);
    kids.forEach((a, i) => kids.slice(i + 1).forEach((b) => tie(a, b, 0)));
  }
  for (const e of extra) tie(e.b, e.a, e.kind === "nephew" ? GEN : 0);

  const year = { ...known }, queue = Object.keys(known);
  for (let i = 0; i < queue.length; i++) for (const [n, d] of near[queue[i]]) if (!(n in year)) { year[n] = year[queue[i]] - d; queue.push(n); }
  const free = people.map((p) => p.id).filter((id) => id in year && !(id in known));
  for (let k = 0; k < 300; k++) for (const id of free) year[id] = near[id].reduce((s, [n, d]) => s + year[n] + d, 0) / near[id].length;
  // родитель стоит хотя бы на одну полосу выше ребёнка
  const row = (y) => Math.floor(y / 10);
  for (let k = 0, moved = true; moved && k < 50; k++) {
    moved = false;
    for (const u of unions) for (const p of u.parents) for (const { id: c } of u.children) {
      if (!(p in year) || row(year[p]) < row(year[c])) continue;
      if (!(p in known)) { year[p] = row(year[c]) * 10 - 5; moved = true; }
      else if (!(c in known)) { year[c] = row(year[p]) * 10 + 15; moved = true; }
    }
  }
  return Object.fromEntries(Object.entries(year).map(([id, y]) => [id, Math.round(y)]));
}

export function graph({ people, P, D, mentioned, documents, branches, tree }, confidence) {
  const unions = new Map();
  const union = (key, parents, kind) => {
    if (!unions.has(key)) unions.set(key, { key, parents, kind, children: [] });
    return unions.get(key);
  };
  for (const p of people) {
    const par = [p.father?.id, p.mother?.id].filter(Boolean);
    if (par.length) union("u:" + par.join("+"), par, "family").children.push({ id: p.id, proof: (p.father ?? p.mother).confidence });
  }
  for (const p of people) for (const q of p.partners) {
    if (!unions.has(`u:${p.id}+${q.id}`) && !unions.has(`u:${q.id}+${p.id}`)) union(`u:${p.id}+${q.id}`, [p.id, q.id], "family");
  }
  const extra = [];
  for (const p of people) for (const r of p.related ?? []) {
    if (r.kind === "sibling" || r.kind === "possible-sibling") {
      const u = union(`sib:${r.id}:${r.kind}`, [], r.kind);
      if (!u.children.length) u.children.push({ id: r.id, proof: "family" });
      u.children.push({ id: p.id, proof: "family" });
    } else if (r.kind === "possible-parent") {
      // возможные отец и мать, которые уже записаны парой, дают одну семью
      const mate = p.partners.map((q) => q.id).find((q) => (P[q].related ?? []).some((x) => x.kind === r.kind && x.id === r.id));
      const pair = mate ? [p.id, mate].sort() : [p.id];
      const u = union(`${pair.join("+")}>${r.id}`, pair, r.kind);
      if (!u.children.length) u.children.push({ id: r.id, proof: "family" });
    } else if (r.kind === "possible-spouse") union(`${p.id}~${r.id}`, [r.id, p.id], r.kind);
    else extra.push({ a: r.id, b: p.id, kind: r.kind });
  }

  // брак известен, а общий ребёнок предположительный: рисуем одну семью, линия брака сплошная
  for (const u of unions.values()) if (u.kind === "possible-parent" && u.parents.length === 2) {
    u.couple = "family";
    for (const [key, v] of unions) if (v !== u && !v.children.length && v.kind === "family" && u.parents.every((q) => v.parents.includes(q))) unions.delete(key);
  }
  const list = [...unions.values()], years = placeYears(people, list, extra);
  const cite = (text, id) => new RegExp(`\\b${id}\\b`).test(text ?? "");
  for (const p of people) {
    p.siblings = people.filter((q) => q !== p && ((p.father && q.father?.id === p.father.id) || (p.mother && q.mother?.id === p.mother.id))).map((q) => q.id);
    // где ещё назван человек: записи «Упомянутых» и документы, которых нет в его списке
    p.seen = {
      records: mentioned.filter((c) => !c.hidden && (c.same_as === p.id || (!p.hidden && cite(`${c.info} ${c.status}`, p.id)))).map((c) => c.id),
      documents: p.hidden ? [] : documents.filter((d) => !d.hidden && !(p.documents ?? []).includes(d.id) && cite(d.notes, p.id)).map((d) => d.id),
    };
  }
  const event = (e) => e && { text: e.text ?? "", place: e.place ?? "", docs: e.docs ?? [] };
  const kin = (p) => [
    ...[["Отец", p.father], ["Мать", p.mother]].filter(([, r]) => r).map(([label, r]) => ({ label, id: r.id, note: confidence[r.confidence], docs: r.docs ?? [] })),
    ...p.partners.map((q) => ({ label: P[q.id].gender === "F" ? "Жена" : "Муж", id: q.id, docs: q.docs })),
    ...p.siblings.map((id) => ({ label: P[id].gender === "F" ? "Сестра" : "Брат", id, docs: [] })),
    ...p.children.map((id) => ({ label: P[id].gender === "F" ? "Дочь" : "Сын", id, docs: [] })),
    ...(p.related ?? []).map((r) => ({ label: "Связь", id: r.id, note: r.text, docs: [] })),
    ...p.relatedFrom.map((r) => ({ label: "Связь", id: r.id, note: r.text, docs: [] })),
  ];

  return {
    branches, extra, unions: list,
    people: tree.map((t) => {
      const p = P[t.id];
      return { id: t.id, ...t.data, y: years[t.id] ?? null, exact: !p.hidden && !!p.birth?.year, by: p.hidden ? null : p.birth?.year ?? null,
        birth: p.hidden ? null : event(p.birth), death: p.hidden ? null : event(p.death), kin: kin(p),
        docs: t.data.docs.map((x) => ({ ...x, notes: D[x.id].notes ?? "" })),
        seen: { documents: p.seen.documents.map((id) => ({ id, title: D[id].title })), records: p.seen.records.map((id) => ({ id, name: mentioned.find((c) => c.id === id).name, same: mentioned.find((c) => c.id === id).same_as === p.id })) } };
    }),
  };
}
