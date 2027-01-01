(async () => {
  const people = await (await fetch(SITE.tree)).json();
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
      return `<div class="person ${p.hidden ? "hidden-person" : p.proof}">
        <b>${esc(p.name)}</b><span>${esc(p.years)}</span>
        ${p.hidden ? "" : `<a href="${SITE.people}${encodeURIComponent(d.data.id)}/" onclick="event.stopPropagation()">${p.docs ? "Документы: " + p.docs : "Подробнее"}</a>`}
      </div>`;
    });
  chart.updateMainId(start);
  chart.updateTree({ initial: true });
  select.onchange = () => { chart.updateMainId(select.value); chart.updateTree({ tree_position: "fit" }); };
})();
