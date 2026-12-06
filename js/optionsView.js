// Спільний рендер варіантів відповіді (radiogroup з клавіатурою) для тесту, Daily та дуету.
import { h, icon } from "./dom.js";

const KEYS = ["A", "B", "C", "D", "E", "F"];
const looksLikeCode = (t) => /[<>{}=;]|\w\(|^\.|^#|--|\$/.test(t);

// state: { picked, checked, answer, locked } ; reveal=false — не показувати правильність (дует)
export function optionList({ options, picked, checked, answer, label, onPick, reveal = true }) {
  const wrap = h("div", { class: "options", role: "radiogroup", "aria-label": label || "Варіанти відповіді" });
  const buttons = options.map((text, i) => {
    const isPicked = picked === i;
    const right = checked && reveal && text === answer;
    const wrong = checked && reveal && isPicked && text !== answer;
    const cls = ["option", isPicked && !checked && "is-picked", isPicked && !reveal && checked && "is-picked", right && "is-correct", wrong && "is-wrong"].filter(Boolean).join(" ");
    const sr = right ? "правильна відповідь" : wrong ? "неправильна відповідь" : "";
    return h("button", {
      type: "button", class: cls, role: "radio", "aria-checked": String(isPicked), "aria-disabled": checked ? "true" : null,
      tabindex: isPicked || (picked == null && i === 0) ? "0" : "-1", dataset: { index: i },
      onclick: () => { if (!checked) onPick(i); },
    },
      h("span", { class: "option__key", "aria-hidden": "true" }, KEYS[i]),
      h("span", { class: `option__text${looksLikeCode(text) ? " is-code" : ""}` }, text, sr ? h("span", { class: "sr-only" }, ` — ${sr}`) : null),
      h("span", { class: "option__status", "aria-hidden": "true" }, right ? icon("check") : wrong ? icon("cross") : null));
  });
  wrap.append(...buttons);
  wrap.addEventListener("keydown", (e) => {
    if (checked) return;
    const i = buttons.indexOf(document.activeElement);
    const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (move && i >= 0) { e.preventDefault(); const n = (i + move + buttons.length) % buttons.length; buttons[n].focus(); onPick(n, true); }
  });
  return wrap;
}

// Гарячі клавіші 1–4 / A–D для вибору варіанта
export function hotkeyIndex(e, n) {
  if (e.ctrlKey || e.metaKey || e.altKey) return -1;
  if (/^[1-6]$/.test(e.key)) return +e.key - 1 < n ? +e.key - 1 : -1;
  const k = e.key.toUpperCase();
  const i = KEYS.indexOf(k);
  return i >= 0 && i < n && e.key.length === 1 && /[a-f]/i.test(e.key) ? i : -1;
}
