// Связи для схемы «Все люди»: семьи (unions) и непрямые связи (extra). Расстановка считается в браузере: src/assets/layout.js
export function graph({ people, P, branches, tree }) {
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
    } else if (r.kind === "possible-parent") union(`${p.id}>${r.id}`, [p.id], r.kind).children.push({ id: r.id, proof: "family" });
    else if (r.kind === "possible-spouse") union(`${p.id}~${r.id}`, [r.id, p.id], r.kind);
    else extra.push({ a: r.id, b: p.id, kind: r.kind });
  }

  return {
    branches, extra, unions: [...unions.values()],
    people: tree.map((t) => ({ id: t.id, ...t.data,
      related: [...(P[t.id].related ?? []).map((r) => ({ id: r.id, text: `${P[t.id].display}: ${r.text}` })), ...P[t.id].relatedFrom.map((r) => ({ id: r.id, text: `${P[r.id].display}: ${r.text}` }))] })),
  };
}
