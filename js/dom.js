import { plural, pluralQuestions, formatDuration, formatDate, clock } from "./utils.js";
export { plural, pluralQuestions, formatDuration, formatDate, clock };
// Мінімальний безпечний конструктор DOM. Текст завжди вставляється як textContent → XSS неможливий.
const SVG_TAGS = new Set(["svg", "circle", "path", "line", "polyline", "polygon", "g", "text", "rect"]);

export function h(tag, props = {}, ...children) {
  const el = SVG_TAGS.has(tag) ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key === "class") el.setAttribute("class", value);
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const ICONS = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  cross: '<path d="M18 6 6 18M6 6l12 12"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  print: '<path d="M6 9V3h12v6M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
  restart: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  home: '<path d="M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  play: '<path d="m7 4 13 8-13 8z"/>',
};

// Тільки довірені константи вище → безпечно через innerHTML.
export function icon(name, size = 20) {
  const span = document.createElement("span");
  span.className = "icon";
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ""}</svg>`;
  return span;
}


// Нативний <dialog> замість window.confirm: доступний, стилізований, повертає Promise<boolean>
export function confirmDialog({ title, text, ok = "Так", cancel = "Скасувати", danger = false }) {
  return new Promise((resolve) => {
    const dlg = h("dialog", { class: "dialog", "aria-labelledby": "dlgTitle" },
      h("form", { method: "dialog", class: "dialog__body" },
        h("h2", { id: "dlgTitle", class: "dialog__title" }, title),
        text ? h("p", { class: "muted" }, text) : null,
        h("div", { class: "dialog__actions" },
          h("button", { class: "btn btn--ghost", value: "cancel" }, cancel),
          h("button", { class: `btn ${danger ? "btn--danger" : "btn--primary"}`, value: "ok", autofocus: true }, ok))));
    dlg.addEventListener("close", () => { const r = dlg.returnValue === "ok"; dlg.remove(); resolve(r); });
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close("cancel"); });
    document.body.append(dlg);
    if (typeof dlg.showModal === "function") dlg.showModal(); else { dlg.setAttribute("open", ""); }
  });
}

// Короткий «тост» для повідомлень (aria-live у шаблоні сторінки)
export function toast(message, kind = "info") {
  let box = document.getElementById("toasts");
  if (!box) { box = h("div", { id: "toasts", class: "toasts", role: "status", "aria-live": "polite" }); document.body.append(box); }
  const t = h("div", { class: `toast toast--${kind}` }, message);
  box.append(t);
  setTimeout(() => t.remove(), 3800);
}

export function showLoadError(container, retry) {
  container.replaceChildren(
    h("div", { class: "state", role: "alert" },
      icon("alert", 32),
      h("p", { class: "state__title" }, "Не вдалося завантажити питання"),
      h("p", {}, "Оновіть сторінку. Якщо помилка повторюється — перевірте, що файл js/questions-data.js на місці та без синтаксичних помилок (консоль браузера, F12)."),
      h("button", { class: "btn btn--primary", type: "button", onclick: retry }, "Спробувати ще раз"))
  );
}
