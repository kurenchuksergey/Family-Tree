(async () => {
  const G = await (await fetch(SITE.graph)).json();
  const P = Object.fromEntries(G.people.map((p) => [p.id, p]));
  const color = Object.fromEntries(G.branches.map((b) => [b.id, b.color]));
  const w = W, h = H;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const safe = (u) => (/^https?:\/\//.test(u) ? esc(u) : "");
  const svg = d3.select("#all"), root = svg.append("g");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const zoom = d3.zoom().scaleExtent([0.05, 2.5]).on("zoom", (e) => root.attr("transform", e.transform));
  svg.call(zoom).on("dblclick.zoom", null);

  // контуры веток: увеличенные карточки одного цвета сливаются в пятно
  const halo = root.append("g").selectAll("g").data(G.branches).join("g").attr("class", "halo").attr("fill", (b) => b.color);
  const haloRect = halo.selectAll("rect").data((b) => G.people.filter((p) => p.branch === b.id)).join("rect")
    .attr("x", -w / 2 - 12).attr("y", -h / 2 - 12).attr("width", w + 24).attr("height", h + 24).attr("rx", 16);
  const guess = (k) => !["family", "sibling", "nephew"].includes(k);
  const linkLayer = root.append("g");
  const node = root.append("g").selectAll("g").data(G.people).join("g").attr("class", (p) => `nd ${p.group}`)
    .attr("tabindex", 0).attr("role", "button").attr("aria-label", (p) => p.name);
  node.append("rect").attr("x", -w / 2).attr("y", -h / 2).attr("width", w).attr("height", h).attr("rx", 4).attr("stroke", (p) => color[p.branch]);
  node.append("foreignObject").attr("x", -w / 2).attr("y", -h / 2).attr("width", w).attr("height", h)
    .html((p) => `<div xmlns="http://www.w3.org/1999/xhtml" class="nt"><b>${esc(p.name)}</b><span>${esc([p.years, p.docs.length ? "док. " + p.docs.length : ""].filter(Boolean).join(" · "))}</span></div>`);

  const everyone = new Set(G.people.map((p) => p.id));
  let shown = new Set();
  function draw(ids, animate = true) {
    const { pos, links } = arrange(G, ids), before = shown;
    shown = ids;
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
    node.classed("me", (p) => p.id === current);
    chips.classed("on", (b) => b.id === branch).attr("aria-pressed", (b) => b.id === branch);
    fit([...ids].map((i) => pos[i]), animate);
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
  const panel = document.getElementById("panel"), find = document.getElementById("find");
  const size = () => svg.node().getBoundingClientRect();
  function fit(list, animate = true) {
    const s = size(), r = panel.getBoundingClientRect(), side = !panel.hidden && innerWidth > 640;
    const pw = side ? r.width : 0, H0 = panel.hidden || side ? s.height : Math.max(140, r.top - s.top);
    const [x0, x1] = d3.extent(list, (p) => p.x), [y0, y1] = d3.extent(list, (p) => p.y);
    const bw = x1 - x0 + w + 70, bh = y1 - y0 + h + 70;
    const k = Math.min(1.1, (s.width - pw) / bw, H0 / bh);
    const t = d3.zoomIdentity.translate((s.width - pw) / 2 - k * (x0 + x1) / 2, H0 / 2 - k * (y0 + y1) / 2).scale(k);
    (animate && !calm ? svg.transition().duration(500) : svg).call(zoom.transform, t);
  }
  let current = null, branch = null;
  function setUrl() { history.replaceState(null, "", current ? "?person=" + current : location.pathname); }
  function select(id, animate = true) {
    current = id; branch = null; show(P[id]); setUrl(); draw(lineage(id), animate);
  }
  function reset(animate = true) {
    current = branch = null; panel.hidden = true; find.value = ""; setUrl(); draw(everyone, animate);
  }
  function show(p) {
    panel.innerHTML = `<button type="button" aria-label="Закрыть">×</button><h2>${esc(p.name)}</h2>
      <p>${esc([p.role, p.years].filter(Boolean).join(" · "))}</p>${p.group === "candidate" ? '<p class="note warn">Родство с семьёй не доказано.</p>' : ""}
      <p><a href="${SITE.people}${encodeURIComponent(p.id)}/">Страница человека</a></p>
      ${p.related.length ? `<ul>${p.related.map((r) => `<li>${esc(r.text)}</li>`).join("")}</ul>` : ""}
      ${p.docs.length ? `<ul class="docs">${p.docs.map((x) => `<li><a class="doc" href="${SITE.documents}${encodeURIComponent(x.id)}/">${esc(x.id)}</a> ${esc(x.title)}<small>${esc(x.ref)}</small>${safe(x.url) ? `<a href="${safe(x.url)}" target="_blank" rel="noopener">Открыть в архиве ↗</a>` : ""}</li>`).join("")}</ul>` : '<p class="note">Документов пока нет.</p>'}`;
    panel.hidden = false; panel.scrollTop = 0;
    panel.querySelector("button").onclick = () => { panel.hidden = true; };
  }
  const chips = d3.select("#branches").selectAll("button").data(G.branches).join("button").attr("type", "button")
    .html((b) => `<i style="background:${esc(b.color)}"></i>${esc(b.name)}`)
    .on("click", (e, b) => {
      if (branch === b.id) return reset();
      current = null; branch = b.id; panel.hidden = true; setUrl();
      draw(new Set(G.people.filter((p) => p.branch === b.id).map((p) => p.id)));
    });
  node.on("click", (e, p) => { e.stopPropagation(); select(p.id); })
    .on("keydown", (e, p) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(p.id); } });
  svg.on("click", () => current || branch ? reset() : null);
  document.getElementById("reset").onclick = () => reset();
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") current || branch ? reset() : null; });

  const label = (p) => `${p.name} (${p.id})`;
  document.getElementById("names").innerHTML = G.people.map((p) => `<option value="${esc(label(p))}">`).join("");
  find.onchange = () => {
    const q = find.value.trim().toLowerCase(); if (!q) return;
    const hit = G.people.find((p) => label(p).toLowerCase() === q) ?? G.people.find((p) => label(p).toLowerCase().includes(q));
    find.setCustomValidity(hit ? "" : "Такого человека нет в списке"); find.reportValidity();
    if (hit) select(hit.id);
  };
  find.oninput = () => find.setCustomValidity("");
  const asked = new URLSearchParams(location.search).get("person");
  if (P[asked]) select(asked, false); else reset(false);
})();
