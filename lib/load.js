// Читает data/, проверяет целостность и собирает вычисляемые связи (дети, пары, люди в документе).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HIDDEN_PERSON = new Set(["id", "hidden", "gender", "group", "father", "mother", "spouses", "branch", "related"]);
const HIDDEN_DOC = new Set(["id", "hidden"]);
const KINDS = new Set(["sibling", "possible-sibling", "possible-parent", "possible-spouse", "nephew", "possible-same"]);
const CONFIDENCE = new Set(["documented", "indirect", "family", "published"]);

function readDir(name, errors) {
  const dir = path.join(root, "data", name);
  return fs.readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort().map((f) => {
    const item = yaml.load(fs.readFileSync(path.join(dir, f), "utf8"), { schema: yaml.JSON_SCHEMA });
    if (item.id !== path.basename(f, ".yaml")) errors.push(`${name}/${f}: id "${item.id}" не совпадает с именем файла`);
    return item;
  });
}

export function load() {
  const errors = [];
  const people = readDir("people", errors);
  const documents = readDir("documents", errors);
  const mentioned = readDir("mentioned", errors);
  const branches = yaml.load(fs.readFileSync(path.join(root, "data", "branches.yaml"), "utf8"));
  const B = Object.fromEntries(branches.map((b) => [b.id, b]));
  const P = Object.fromEntries(people.map((p) => [p.id, p]));
  const D = Object.fromEntries(documents.map((d) => [d.id, d]));

  for (const p of people) {
    const bad = (m) => errors.push(`${p.id}: ${m}`);
    if (!["M", "F"].includes(p.gender)) bad("gender должен быть M или F");
    if (!["family", "candidate"].includes(p.group)) bad("group должен быть family или candidate");
    if (!B[p.branch]) bad(`неизвестная ветка "${p.branch}"`);
    for (const r of p.related ?? []) {
      if (!P[r.id]) bad(`related: нет человека ${r.id}`);
      if (!KINDS.has(r.kind)) bad(`related: неизвестный kind "${r.kind}"`);
    }
    if (!p.hidden && !p.name) bad("нет name");
    if (p.hidden) for (const k of Object.keys(p)) if (!HIDDEN_PERSON.has(k)) bad(`у скрытого человека не должно быть поля ${k}`);
    for (const [k, sex] of [["father", "M"], ["mother", "F"]]) {
      const r = p[k];
      if (!r) continue;
      if (!P[r.id]) { bad(`${k}: нет человека ${r.id}`); continue; }
      if (P[r.id].gender !== sex) bad(`${k}: у ${r.id} неверный пол`);
      if (!CONFIDENCE.has(r.confidence)) bad(`${k}: неизвестная confidence "${r.confidence}"`);
      if (r.confidence === "documented" && !r.docs?.length) bad(`${k}: documented без документов`);
      const a = P[r.id].birth?.year, b = p.birth?.year;
      if (a && b && b - a < 13) bad(`${k} ${r.id} родился в ${a}, ребёнок в ${b}`);
    }
    for (const s of p.spouses ?? []) if (!P[s.id]) bad(`spouses: нет человека ${s.id}`);
    if (p.birth?.year && p.death?.year && p.death.year < p.birth.year) bad("смерть раньше рождения");
    for (const f of p.photos ?? []) {
      if (!D[f.doc]?.files?.includes(f.file)) bad(`photos: файла ${f.file} нет в files документа ${f.doc}`);
      if (!p.documents?.includes(f.doc)) bad(`photos: документа ${f.doc} нет в documents`);
      if (f.crop && !(Array.isArray(f.crop) && f.crop.length === 4 && f.crop.every((v) => v >= 0 && v <= 100) && f.crop[2] > 0 && f.crop[3] > 0 && f.crop[0] < 100 && f.crop[1] < 100)) bad("photos: crop это четыре числа от 0 до 100: слева, сверху, ширина, высота в процентах");
    }
    const refs = [p.documents, p.birth?.docs, p.death?.docs, p.father?.docs, p.mother?.docs, ...(p.spouses ?? []).map((s) => s.docs)];
    for (const d of refs.flat().filter(Boolean)) if (!D[d]) bad(`нет документа ${d}`);
  }
  for (const d of documents) {
    if (d.hidden) { for (const k of Object.keys(d)) if (!HIDDEN_DOC.has(k)) errors.push(`${d.id}: у скрытого документа не должно быть поля ${k}`); }
    else if (!d.title) errors.push(`${d.id}: нет title`);
    for (const f of d.files ?? []) if (!fs.existsSync(path.join(root, "files", f))) errors.push(`${d.id}: нет файла files/${f}`);
  }
  const C = Object.fromEntries(mentioned.map((c) => [c.id, c]));
  for (const c of mentioned) {
    if (c.hidden) { if (Object.keys(c).length > 2) errors.push(`${c.id}: у скрытой записи допустимы только id и hidden`); continue; }
    if (!c.name) errors.push(`${c.id}: нет name`);
    if (c.same_as && !P[c.same_as]) errors.push(`${c.id}: same_as: нет человека ${c.same_as}`);
    for (const d of c.docs ?? []) if (!D[d]) errors.push(`${c.id}: нет документа ${d}`);
    const s = c.place ?? "";
    c.village = /Хоцун/i.test(s) ? "Хоцунь" : /приход/i.test(s) ? "Любязский приход, село не уточнено" : /Любяз/i.test(s) ? "Любязь" : "Другие места";
  }
  // циклы: человек не может быть собственным предком
  const state = {};
  const visit = (id, trail) => {
    if (state[id] === 2 || !P[id]) return;
    if (state[id] === 1) { errors.push(`цикл в родстве: ${[...trail, id].join(" → ")}`); return; }
    state[id] = 1;
    for (const k of ["father", "mother"]) if (P[id][k]) visit(P[id][k].id, [...trail, id]);
    state[id] = 2;
  };
  people.forEach((p) => visit(p.id, []));
  if (errors.length) throw new Error("Ошибки в данных:\n" + errors.map((e) => " - " + e).join("\n"));

  for (const p of people) Object.assign(p, { children: [], partners: [], display: p.hidden ? "Скрыто" : p.name });
  const pair = (a, b, docs = []) => {
    for (const [x, y] of [[a, b], [b, a]]) {
      const old = P[x].partners.find((q) => q.id === y);
      if (old) old.docs = [...new Set([...old.docs, ...docs])];
      else P[x].partners.push({ id: y, docs });
    }
  };
  for (const p of people) {
    for (const k of ["father", "mother"]) if (p[k]) P[p[k].id].children.push(p.id);
    for (const s of p.spouses ?? []) pair(p.id, s.id, s.docs);
  }
  for (const p of people) {
    if (!p.father || !p.mother) continue;
    const ps = P[p.father.id].partners;
    p.coparents = true;
    if (!ps.some((q) => q.id === p.mother.id)) {
      (P[p.father.id].layoutPartners ??= []).push(p.mother.id);
      (P[p.mother.id].layoutPartners ??= []).push(p.father.id);
    }
  }
  for (const d of documents) { d.people = []; d.mentioned = mentioned.filter((c) => c.docs?.includes(d.id) && !c.same_as).map((c) => c.id); }
  for (const p of people) for (const id of new Set(p.documents ?? [])) D[id].people.push(p.id);

  for (const p of people) p.relatedFrom = [];
  for (const p of people) for (const r of p.related ?? []) P[r.id].relatedFrom.push({ id: p.id, text: r.text });

  for (const p of people) p.photos = p.hidden ? [] : (p.photos ?? []).map((f, i) => ({ file: f.file, doc: f.doc, text: f.text ?? "", crop: f.crop, thumb: `${p.id}-${i + 1}.jpg` }));

  // герб задан у ветки: только роду, которому он принадлежит по документу
  for (const p of people) p.crest = p.hidden ? null : B[p.branch].crest ?? null;

  const tree = people.map((p) => ({
    id: p.id,
    data: {
      group: p.group, branch: p.branch, crest: p.crest, photos: p.photos, role: p.role ?? "",
      gender: p.gender, hidden: !!p.hidden, name: p.display,
      years: p.hidden ? "" : p.death?.year ? `${p.birth?.year ?? "?"} – ${p.death.year}` : p.birth?.year ? `род. ${p.birth.year}` : "",
      docs: (p.documents ?? []).map((id) => ({
        id, title: D[id].title ?? "Запись скрыта", ref: D[id].archive_ref ?? "", url: D[id].urls?.[0] ?? "",
      })),
      proof: p.father?.confidence ?? p.mother?.confidence ?? "",
    },
    rels: {
      parents: [p.father?.id, p.mother?.id].filter(Boolean),
      spouses: [...new Set([...p.partners.map((q) => q.id), ...(p.layoutPartners ?? [])])],
      children: p.children,
    },
  }));
  return { people, documents, mentioned, branches, P, D, C, B, tree };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const r = load();
    console.log(`Данные в порядке: людей ${r.people.length}, документов ${r.documents.length}, упомянутых ${r.mentioned.length}`);
  } catch (e) { console.error(e.message); process.exit(1); }
}
