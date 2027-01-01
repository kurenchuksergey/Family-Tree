(async () => {
  const G = await (await fetch(SITE.graph)).json();
  const P = Object.fromEntries(G.people.map((p) => [p.id, p]));
  const color = Object.fromEntries(G.branches.map((b) => [b.id, b.color]));
  const w = W, h = H;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const safe = (u) => (/^https?:\/\//.test(u) ? esc(u) : "");
  const svg = d3.select("#all"), root = svg.append("g");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const zoom = d3.zoom().scaleExtent([0.05, 2.5]).on("zoom", (e) => { root.attr("transform", e.transform); axis(e.transform); });
  svg.call(zoom).on("dblclick.zoom", null);

  // полосы десятилетий: фон едет вместе со схемой, подписи держатся у левого края
  const bandLayer = root.append("g"), axisLayer = svg.append("g").attr("class", "axis");
  let bands = [];
  function axis(t) {
    let free = -Infinity;
    axisLayer.selectAll("text").data(bands.filter((b) => b.label)).join("text").attr("x", 10).text((b) => b.label)
      .attr("y", (b) => t.y + t.k * (b.y + b.h / 2) + 5)
      .style("display", (b) => { const y = t.y + t.k * (b.y + b.h / 2); if (y - free < 17) return "none"; free = y; return null; });
  }

  // контуры веток: увеличенные карточки одного цвета сливаются в пятно
  const halo = root.append("g").selectAll("g").data(G.branches).join("g").attr("class", "halo").attr("fill", (b) => b.color);
  const haloRect = halo.selectAll("rect").data((b) => G.people.filter((p) => p.branch === b.id)).join("rect")
    .attr("x", -w / 2 - 12).attr("y", -h / 2 - 12).attr("width", w + 24).attr("height", h + 24).attr("rx", 16);
  const guess = (k) => !["family", "sibling", "nephew"].includes(k);
  const linkLayer = root.append("g"), wedLayer = root.append("g");
  const node = root.append("g").selectAll("g").data(G.people).join("g").attr("class", (p) => `nd ${p.group}`)
    .attr("tabindex", 0).attr("role", "button").attr("aria-label", (p) => p.name);
  node.append("rect").attr("x", -w / 2).attr("y", -h / 2).attr("width", w).attr("height", h).attr("rx", 4).attr("stroke", (p) => color[p.branch]);
  node.append("foreignObject").attr("x", -w / 2).attr("y", -h / 2).attr("width", w).attr("height", h)
    .html((p) => `<div xmlns="http://www.w3.org/1999/xhtml" class="nt"><b>${esc(p.name)}</b><span>${esc([p.years || (p.y && !p.exact ? `≈ ${Math.floor(p.y / 10) * 10}-е` : ""), p.docs.length ? "док. " + p.docs.length : ""].filter(Boolean).join(" · "))}</span></div>`);

  // герб рода справа на карточке, во всю её высоту
  node.filter((p) => p.crest).insert("image", "foreignObject").attr("class", "arms").attr("href", (p) => SITE.assets + p.crest.file)
    .attr("x", w / 2 - 50).attr("y", -h / 2 + 8).attr("width", 46).attr("height", 76)
    .append("title").text((p) => `Герб ${p.crest.name}. ${p.crest.note}`);

  node.filter((p) => p.crest).select(".nt").classed("with-arms", true);

  // фотография человека на том же месте; она важнее герба
  const shot = node.filter((p) => p.photos.length);
  shot.select(".arms").remove();
  shot.select(".nt").classed("with-arms", false).classed("with-photo", true).append("xhtml:img").attr("class", "ph").attr("alt", "").attr("loading", "lazy")
    .attr("src", (p) => Photos.thumb(p.photos[0])).each(function (p) { Photos.bind(this, p.photos, p.name); });

  const everyone = new Set(G.people.map((p) => p.id));
  let shown = new Set();
  function draw(ids, animate = true) {
    const { pos, links, bands: rows } = arrange(G, ids), before = shown;
    shown = ids; bands = rows;
    bandLayer.selectAll("rect").data(rows).join("rect").attr("x", -50000).attr("width", 100000).attr("y", (b) => b.y).attr("height", (b) => b.h)
      .attr("class", (b, i) => `band ${b.undated ? "undated" : i % 2 ? "odd" : ""}`);
    const low = rows.find((b) => b.undated), x0 = d3.min([...ids], (i) => pos[i].x);
    bandLayer.selectAll("text").data(low ? [low] : []).join("text").attr("class", "bandname").attr("x", x0 - w / 2).attr("y", (b) => b.y + 2).text("Годы жизни неизвестны");
    const move = (sel) => {
      sel.style("display", (p) => (ids.has(p.id) ? null : "none"));
      const on = sel.filter((p) => ids.has(p.id)), at = (p) => `translate(${pos[p.id].x},${pos[p.id].y})`;
      if (!animate || calm) return on.interrupt().attr("transform", at);
      on.filter((p) => !before.has(p.id)).interrupt().attr("transform", at);
      on.filter((p) => before.has(p.id)).transition().duration(450).attr("transform", at);
    };
    move(node); move(haloRect);
    const path = linkLayer.selectAll("path").data(links).join("path").attr("class", (l) => `lk ${guess(l.kind) ? "guess" : l.proof ?? ""}`).attr("d", (l) => l.d);
    path.interrupt().style("opacity", 1);
    if (animate && !calm) path.style("opacity", 0).transition().delay(350).duration(200).style("opacity", 1);
    wedLayer.selectAll("circle").data(links.filter((l) => l.wed)).join("circle").attr("class", (l) => `wed ${guess(l.kind) ? "guess" : ""}`).attr("r", 5).attr("cx", (l) => l.wed[0]).attr("cy", (l) => l.wed[1]);
    node.classed("me", (p) => p.id === current);
    lineButton.classList.toggle("on", line); lineButton.setAttribute("aria-pressed", line);
    chips.classed("on", (b) => b.id === branch).attr("aria-pressed", (b) => b.id === branch);
    fit([...ids].map((i) => pos[i]), animate, pos[current]);
  }

  function lineage(id) {
    const ids = new Set([id]);
    const U = G.unions.map((u) => ({ parents: u.parents, children: u.children.map((c) => c.id) }));
    const walk = (start, up) => {
      const q = [start], done = new Set(q);
      while (q.length) {
        const x = q.pop();
        for (const u of U) {
          if (!(up ? u.children : u.parents).includes(x)) continue;
          if (!up || x === id) u.children.forEach((c) => ids.add(c));
          u.parents.forEach((c) => ids.add(c));
          for (const n of up ? u.parents : u.children) if (!done.has(n)) { done.add(n); q.push(n); }
        }
      }
    };
    walk(id, true); walk(id, false);
    for (const e of G.extra) if (e.a === id || e.b === id) { ids.add(e.a); ids.add(e.b); }
    return ids;
  }
  // прямые предки: родители, их родители и так далее, включая предполагаемых
  function direct(id) {
    const ids = new Set([id]);
    for (const x of ids) for (const u of G.unions) if (u.children.some((c) => c.id === x)) u.parents.forEach((q) => ids.add(q));
    return ids;
  }
  const panel = document.getElementById("panel"), find = document.getElementById("find");
  const size = () => svg.node().getBoundingClientRect();
  function fit(list, animate = true, focus = null) {
    const s = size(), r = panel.getBoundingClientRect(), side = !panel.hidden && innerWidth > 640;
    const pw = side ? r.width : 0, H0 = panel.hidden || side ? s.height : Math.max(140, r.top - s.top);
    const [x0, x1] = d3.extent(list, (p) => p.x), [y0, y1] = d3.extent(list, (p) => p.y);
    const LEFT = 84, free = s.width - pw - LEFT - 16; // слева место для подписей десятилетий
    const whole = Math.min(1.1, free / (x1 - x0 + w + 30), H0 / (y1 - y0 + h + 60)), k = focus ? Math.max(whole, 0.5) : whole;
    // если всё не помещается читаемо, в центре остаётся выбранный человек
    const [mx, my] = k > whole ? [focus.x, focus.y] : [(x0 + x1) / 2, (y0 + y1) / 2];
    const t = d3.zoomIdentity.translate(LEFT + free / 2 - k * mx, H0 / 2 - k * my).scale(k);
    (animate && !calm ? svg.transition().duration(500) : svg).call(zoom.transform, t);
  }
  let current = null, branch = null, line = false;
  const lineButton = document.getElementById("line");
  function setUrl() { history.replaceState(null, "", current ? `?person=${current}${line ? "&line" : ""}` : line ? "?line" : location.pathname); }
  // «Прямые предки»: выбранного человека или, если никто не выбран, Анны и Сергея
  function showLine(on, animate = true) {
    line = on; branch = null; panel.hidden = !current; setUrl();
    if (!on && !current) return draw(everyone, animate);
    draw(on ? new Set(current ? direct(current) : ["P001", "P114"].flatMap((i) => (P[i] ? [...direct(i)] : []))) : lineage(current), animate);
  }
  lineButton.onclick = () => showLine(!line);
  function select(id, animate = true) {
    current = id; branch = null; line = false; show(P[id]); setUrl(); draw(lineage(id), animate);
  }
  function reset(animate = true) {
    current = branch = null; line = false; panel.hidden = true; find.value = ""; setUrl(); draw(everyone, animate);
  }
  function show(p) {
    const doc = (id) => `<a class="doc" href="${SITE.documents}${encodeURIComponent(id)}/">${esc(id)}</a>`;
    const event = (name, e) => (e && (e.text || e.place) ? `<dt>${name}</dt><dd>${[e.text, e.place].filter(Boolean).map(esc).join("<br>")} ${e.docs.map(doc).join(" ")}</dd>` : "");
    const kin = d3.groups(p.kin, (k) => k.label).map(([label, list]) => `<dt>${esc({ Брат: "Братья", Сестра: "Сёстры", Сын: "Сыновья", Дочь: "Дочери", Связь: "Другие связи" }[list.length > 1 || label === "Связь" ? label : ""] ?? label)}</dt><dd>${list.map((k) =>
      `<div><button type="button" class="kin" data-id="${esc(k.id)}">${esc(P[k.id].name)}</button> ${k.docs.map(doc).join(" ")}${k.note ? `<small>${esc(k.note)}</small>` : ""}</div>`).join("")}</dd>`).join("");
    const seen = [...p.seen.documents.map((x) => `<li>${doc(x.id)} ${esc(x.title)}</li>`),
      ...p.seen.records.map((x) => `<li><span class="mid">${esc(x.id)}</span> ${x.same ? esc(x.name) + " (запись об этом человеке)" : `<a href="${SITE.mentioned}#${encodeURIComponent(x.id)}">${esc(x.name)}</a>`}</li>`)];
    panel.innerHTML = `<button type="button" class="close" aria-label="Закрыть">×</button><p class="id">${esc(p.id)}</p><h2>${esc(p.name)}</h2>
      ${p.crest ? `<p class="crest"><img src="${SITE.assets}${esc(p.crest.file)}" alt="Герб ${esc(p.crest.name)}" width="64"><span>Герб «${esc(p.crest.name)}». ${esc(p.crest.note)} ${doc(p.crest.doc)}</span></p>` : ""}
      ${p.role ? `<p>${esc(p.role)}</p>` : ""}${p.group === "candidate" ? '<p class="note warn">Родство с семьёй не доказано.</p>' : ""}
      <dl>${event("Рождение", p.birth)}${!p.exact && p.y && !p.hidden ? `<dt>На схеме</dt><dd class="note">Год рождения неизвестен, место выбрано по родне: примерно ${Math.floor(p.y / 10) * 10}-е.</dd>` : ""}${event("Смерть", p.death)}${kin}</dl>
      <h3>Документы</h3>${p.docs.length ? `<ul class="docs">${p.docs.map((x) => `<li>${doc(x.id)} ${esc(x.title)}<small>${esc(x.ref)}</small>${x.notes ? `<details><summary>Что в документе</summary><p>${esc(x.notes)}</p></details>` : ""}${safe(x.url) ? `<a href="${safe(x.url)}" target="_blank" rel="noopener">Открыть в архиве ↗</a>` : ""}</li>`).join("")}</ul>` : '<p class="note">Документов пока нет.</p>'}
      ${seen.length ? `<h3>Где ещё упоминается</h3><ul class="docs">${seen.join("")}</ul>` : ""}
      <p><a href="${SITE.people}${encodeURIComponent(p.id)}/">Отдельная страница</a></p>`;
    if (p.photos.length) panel.querySelector("h2").after(Photos.gallery(p.photos, p.name));
    panel.hidden = false; panel.scrollTop = 0;
    panel.querySelector(".close").onclick = () => { panel.hidden = true; };
    panel.querySelectorAll(".kin").forEach((b) => { b.onclick = () => select(b.dataset.id); });
  }
  const chips = d3.select("#branches").selectAll("button").data(G.branches).join("button").attr("type", "button")
    .html((b) => `<i style="background:${esc(b.color)}"></i>${esc(b.name)}`)
    .on("click", (e, b) => {
      if (branch === b.id) return reset();
      current = null; line = false; branch = b.id; panel.hidden = true; setUrl();
      draw(new Set(G.people.filter((p) => p.branch === b.id).map((p) => p.id)));
    });
  node.on("click", (e, p) => { e.stopPropagation(); select(p.id); })
    .on("keydown", (e, p) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(p.id); } });
  svg.on("click", () => current || branch || line ? reset() : null);
  document.getElementById("reset").onclick = () => reset();
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") current || branch || line ? reset() : null; });

  const label = (p) => `${p.name} (${p.id})`;
  document.getElementById("names").innerHTML = G.people.map((p) => `<option value="${esc(label(p))}">`).join("");
  find.onchange = () => {
    const q = find.value.trim().toLowerCase(); if (!q) return;
    const hit = G.people.find((p) => label(p).toLowerCase() === q) ?? G.people.find((p) => label(p).toLowerCase().includes(q));
    find.setCustomValidity(hit ? "" : "Такого человека нет в списке"); find.reportValidity();
    if (hit) select(hit.id);
  };
  find.oninput = () => find.setCustomValidity("");
  const query = new URLSearchParams(location.search), asked = query.get("person");
  // ?only=P014,P122&mark=P122: чистая схема без кнопок, для картинок в пул-реквестах
  const only = (query.get("only") ?? "").split(",").filter((i) => P[i]), mark = (query.get("mark") ?? "").split(",");
  if (only.length) {
    document.body.classList.add("bare");
    draw(new Set(only), false); node.classed("new", (p) => mark.includes(p.id));
    const { pos } = arrange(G, shown), [a, b] = d3.extent(only, (i) => pos[i].x);
    Object.assign(svg.node().dataset, { w: b - a + w + 130, h: bands.at(-1).y + bands.at(-1).h });
  } else if (P[asked]) select(asked, false); else reset(false);
  if (query.has("line")) showLine(true, false);
})();
