// Фотографии: увеличение при наведении (peek) и просмотр на весь экран (open). Нужен для схем и страниц людей.
window.Photos = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const big = (f) => SITE.files + encodeURIComponent(f.file);
  const thumb = (f) => SITE.thumbs + f.thumb;
  let tip = null, box = null;
  const hide = () => { tip?.remove(); tip = null; };

  // большой вариант рядом с указателем
  function peek(target, list, name) {
    hide();
    const r = target.getBoundingClientRect(), img = el("img");
    const here = tip = el("div", "peek");
    img.alt = name; img.onload = () => {
      if (tip !== here) return;
      const w = here.offsetWidth, h = here.offsetHeight, right = r.right + 12 + w <= innerWidth;
      here.style.left = `${Math.max(8, right ? r.right + 12 : r.left - 12 - w)}px`;
      here.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, r.top + r.height / 2 - h / 2))}px`;
      here.classList.add("on");
    };
    here.append(img, el("p", "", [name, list[0].text].filter(Boolean).join(". ")));
    if (list.length > 1) here.append(el("p", "note", `Фотографий: ${list.length}. Нажмите, чтобы посмотреть все`));
    document.body.append(here); img.src = big(list[0]);
  }

  function open(list, i, name) {
    hide();
    if (!box) {
      box = el("dialog", "viewer"); document.body.append(box);
      box.onclick = (e) => { if (e.target === box) box.close(); };
      // Escape закрывает только просмотр, выбранный на схеме человек остаётся
      addEventListener("keydown", (e) => {
        if (!box.open) return;
        e.stopPropagation();
        if (e.key === "ArrowLeft") box.step(-1); if (e.key === "ArrowRight") box.step(1);
      }, true);
    }
    const show = () => {
      const f = list[i], img = el("img"), bar = el("div", "vbar"), close = el("button", "close", "×");
      img.src = big(f); img.alt = [name, f.text].filter(Boolean).join(". ");
      close.type = "button"; close.setAttribute("aria-label", "Закрыть"); close.onclick = () => box.close();
      const info = el("p", "", [name, f.text].filter(Boolean).join(". ") + " "), doc = el("a", "doc", f.doc);
      doc.href = `${SITE.documents}${encodeURIComponent(f.doc)}/`; info.append(doc);
      if (list.length > 1) for (const [d, text, label] of [[-1, "‹", "Предыдущая"], [1, "›", "Следующая"]]) {
        const b = el("button", "", text); b.type = "button"; b.setAttribute("aria-label", label); b.onclick = () => box.step(d); bar.append(b);
      }
      if (list.length > 1) bar.children[0].after(el("span", "", `${i + 1} из ${list.length}`));
      box.replaceChildren(close, img, info, bar); if (box.open) close.focus({ preventScroll: true });
    };
    box.step = (d) => { if (list.length > 1) { i = (i + d + list.length) % list.length; show(); } };
    show(); if (!box.open) box.showModal();
  }

  // маленькая фотография: наведение показывает крупно, нажатие открывает просмотр
  function bind(target, list, name, i = 0) {
    target.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") peek(target, [list[i], ...list.filter((_, k) => k !== i)], name); });
    target.addEventListener("pointerleave", hide);
    target.addEventListener("pointerdown", hide);
    target.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); open(list, i, name); });
  }
  function gallery(list, name) {
    const g = el("div", "gallery");
    list.forEach((f, i) => {
      const b = el("button"), img = el("img"); b.type = "button"; b.setAttribute("aria-label", `Фотография: ${f.text || name}`);
      img.src = thumb(f); img.alt = ""; img.loading = "lazy"; b.append(img); bind(b, list, name, i); g.append(b);
    });
    return g;
  }
  addEventListener("wheel", hide, { passive: true, capture: true });
  return { bind, gallery, thumb, hide };
})();
