(() => {
  const q = document.getElementById("q"), v = document.getElementById("v");
  const norm = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
  const items = [...document.querySelectorAll(".mn")].map((el) => ({ el, text: norm(el.textContent) }));
  function apply() {
    const words = norm(q.value).trim().split(" ").filter(Boolean);
    let n = 0;
    for (const { el, text } of items) {
      const ok = (!v.value || el.dataset.v === v.value) && words.every((w) => text.includes(w));
      el.hidden = !ok; n += ok;
    }
    document.getElementById("count").textContent = `Показано: ${n} из ${items.length}`;
    document.getElementById("none").hidden = n > 0;
  }
  function jump() {
    const el = document.getElementById(location.hash.slice(1));
    if (!el?.classList.contains("mn")) return;
    q.value = ""; v.value = ""; apply(); el.open = true; el.scrollIntoView({ block: "center" });
  }
  q.oninput = v.onchange = apply; addEventListener("hashchange", jump);
  apply(); jump();
})();
