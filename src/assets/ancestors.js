(async () => {
  const people = (await (await fetch(SITE.tree)).json()).filter((p) => p.data.group === "family");
  const byId = Object.fromEntries(people.map((p) => [p.id, p]));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const asked = new URLSearchParams(location.search).get("root");
  const start = byId[asked] ? asked : "P001";

  const select = document.getElementById("root");
  select.add(new Option("Всё дерево предков", "P001"));
  people.filter((p) => !p.data.hidden).sort((a, b) => a.data.name.localeCompare(b.data.name, "ru"))
    .forEach((p) => select.add(new Option(p.data.name, p.id)));
  if (!byId[start].data.hidden || start === "P001") select.value = start;

  const chart = f3.createChart("#tree", people)
    .setTransitionTime(500).setCardXSpacing(230).setCardYSpacing(150).setShowSiblingsOfMain(true).setSingleParentEmptyCard(false);
  chart.setCardHtml()
    .setCardDim({ width: 200, height: 92 })
    .setCardInnerHtmlCreator((d) => {
      const p = d.data.data;
      const photo = p.photos[0], arms = !photo && p.crest && SITE.assets + p.crest.file;
      return `<div class="person ${p.hidden ? "hidden-person" : p.proof}${arms ? " with-arms" : ""}${photo ? " with-photo" : ""}"${arms ? ` style="background-image:url('${esc(arms)}')"` : ""}>
        <b>${esc(p.name)}</b><span>${esc(p.years)}</span>${photo ? `<img class="ph" src="${esc(Photos.thumb(photo))}" alt="" data-photo="${esc(d.data.id)}">` : ""}
        ${p.hidden ? "" : `<a href="${SITE.people}${encodeURIComponent(d.data.id)}/" data-docs="${p.docs.length ? esc(d.data.id) : ""}" onclick="event.stopPropagation()">${p.docs.length ? "Документы: " + p.docs.length : "Подробнее"}</a>`}
      </div>`;
    });
  const panel = document.getElementById("panel");
  const safe = (u) => (/^https?:\/\//.test(u) ? esc(u) : "");
  const openPanel = (id) => {
    const p = byId[id].data;
    panel.innerHTML = `<button type="button" aria-label="Закрыть">×</button><h2>${esc(p.name)}</h2>
      <p><a href="${SITE.people}${encodeURIComponent(id)}/">Страница человека</a></p>
      <ul class="docs">${p.docs.map((x) => `<li><a class="doc" href="${SITE.documents}${encodeURIComponent(x.id)}/">${esc(x.id)}</a> ${esc(x.title)}
        <small>${esc(x.ref)}</small>${safe(x.url) ? `<a href="${safe(x.url)}" target="_blank" rel="noopener">Открыть в архиве ↗</a>` : ""}</li>`).join("")}</ul>`;
    panel.hidden = false;
    panel.querySelector("button").onclick = () => { panel.hidden = true; };
  };
  // карточки перерисовываются, поэтому фотографии подключаем при первом наведении или нажатии
  for (const type of ["pointerover", "pointerdown"]) document.getElementById("tree").addEventListener(type, (e) => {
    const id = e.target.dataset?.photo;
    if (!id || e.target.bound) return;
    e.target.bound = true; Photos.bind(e.target, byId[id].data.photos, byId[id].data.name);
    if (type === "pointerover") e.target.dispatchEvent(new PointerEvent("pointerenter", { pointerType: e.pointerType }));
  }, true);
  document.getElementById("tree").addEventListener("click", (e) => {
    const a = e.target.closest("a[data-docs]");
    if (!a || !a.dataset.docs || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopPropagation(); openPanel(a.dataset.docs);
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") panel.hidden = true; });
  chart.updateMainId(start);
  chart.updateTree({ initial: true });
  select.onchange = () => { chart.updateMainId(select.value); chart.updateTree({ tree_position: "fit" }); };
})();
