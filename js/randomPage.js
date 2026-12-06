// Рандомайзер: випадкове питання «одним кліком» + генератор випадкового тесту з вибраних тем.
import { h, icon, pluralQuestions, showLoadError } from "./dom.js";
import { loadQuizzes } from "./data.js";
import { initHeader } from "./header.js";
import { optionList } from "./optionsView.js";
import { shuffle, shuffleOptions } from "./engine.js";
import { quizUrl } from "./session.js";
import { getPrefs, setPrefs, playSound } from "./settings.js";
import { getKnownCards } from "./user.js";

initHeader();
const app = document.getElementById("app");
let quizzes = [], selected = new Set(), count = 10, skipKnown = false, timed = getPrefs().timed;
let card = null; // поточне випадкове питання

const pool = () => quizzes.filter((q) => selected.has(q.id)).flatMap((q) => q.questions.map((it) => ({ q: it, cat: q.id, topic: q.title })));
const available = () => { const p = pool(); return skipKnown ? p.filter((x) => !getKnownCards(x.cat).has(x.q.id)) : p; };

function draw() {
  const avail = available(), max = Math.max(3, Math.min(30, avail.length || pool().length));
  count = Math.min(count, max);
  const topics = h("div", { class: "chips", role: "group", "aria-label": "Теми" }, quizzes.map((q) => h("label", { class: "chip" },
    h("input", { type: "checkbox", checked: selected.has(q.id), onchange: (e) => { e.target.checked ? selected.add(q.id) : selected.delete(q.id); draw(); document.querySelector(`input[type=checkbox][data-id="${q.id}"]`)?.focus(); }, dataset: { id: q.id } }),
    h("span", {}, h("img", { src: q.icon, alt: "", width: 20, height: 20 }), q.title))));
  const range = h("input", { class: "range", type: "range", min: 3, max, value: count, id: "cnt", "aria-valuetext": pluralQuestions(count), oninput: (e) => { count = +e.target.value; document.getElementById("cntv").textContent = pluralQuestions(count); } });
  const none = !selected.size;

  app.replaceChildren(h("div", { class: "page-narrow" },
    h("h1", { class: "page-title" }, "Рандомайзер ", h("strong", {}, "питань")),
    h("p", { class: "lead" }, "Обери теми — отримаєш випадкове питання або одразу випадковий тест. Щоразу інший набір."),
    h("section", { class: "card", "aria-labelledby": "tt" },
      h("h2", { class: "section-title", id: "tt" }, "Теми"), topics,
      h("div", { class: "result__actions" },
        h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { quizzes.forEach((q) => selected.add(q.id)); draw(); } }, "Усі"),
        h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { selected.clear(); draw(); } }, "Жодної"),
        h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { selected = new Set([shuffle(quizzes)[0].id]); draw(); } }, "Випадкова тема")),
      h("p", { class: "muted", role: "status" }, none ? "Познач хоча б одну тему." : `У пулі: ${pluralQuestions(pool().length)}${skipKnown ? `, без вивчених — ${avail.length}` : ""}`),
      h("label", { class: "switch switch--inline" }, h("input", { type: "checkbox", checked: skipKnown, onchange: (e) => { skipKnown = e.target.checked; draw(); } }), h("span", { class: "switch__track" }), h("span", {}, "Не показувати питання, які я вже вивчив(ла)"))),
    h("section", { class: "card", "aria-labelledby": "rt" },
      h("h2", { class: "section-title", id: "rt" }, "Випадковий тест"),
      h("label", { class: "label", for: "cnt" }, "Кількість питань: ", h("span", { id: "cntv" }, pluralQuestions(count))), range,
      h("label", { class: "switch switch--inline" }, h("input", { type: "checkbox", checked: timed, onchange: (e) => { timed = e.target.checked; setPrefs({ timed }); } }), h("span", { class: "switch__track" }), h("span", {}, "Таймер: 30 секунд на питання")),
      h("a", { class: "btn btn--primary btn--lg", href: none ? null : quizUrl({ mode: "random", topics: [...selected], count, timed, skipKnown }), "aria-disabled": none ? "true" : null, onclick: (e) => { if (none) e.preventDefault(); } }, h("span", { class: "dice", style: "width:2rem;font-size:1rem", "aria-hidden": "true" }, "🎲"), "Згенерувати тест")),
    h("section", { class: "card", "aria-labelledby": "oq" },
      h("h2", { class: "section-title", id: "oq" }, "Одне випадкове питання"),
      h("div", { id: "one", "aria-live": "polite" }, oneView()),
      h("button", { class: "btn btn--primary", type: "button", disabled: none || !avail.length, onclick: () => { const pick = shuffle(avail)[0]; card = { ...pick, options: shuffleOptions(pick.q.options), picked: null }; refreshOne(); document.getElementById("one").querySelector(".option")?.focus(); } }, icon("restart", 18), card ? "Ще одне" : "Дай питання"))));
}

function oneView() {
  if (!card) return h("p", { class: "muted" }, "Натисни кнопку — і спробуй відповісти без підготовки.");
  const checked = card.picked !== null;
  return h("div", { class: "rand-q" },
    h("p", { class: "badge" }, card.topic),
    h("p", { class: "rand-q__text" }, card.q.question),
    optionList({ options: card.options, picked: card.picked, checked, answer: card.q.answer, label: "Варіанти відповіді", onPick: (i) => { card.picked = i; playSound(card.options[i] === card.q.answer ? "correct" : "incorrect"); refreshOne(); } }),
    checked ? h("p", { class: `feedback ${card.options[card.picked] === card.q.answer ? "is-ok" : "is-bad"}`, role: "status" }, card.options[card.picked] === card.q.answer ? "Правильно!" : `Неправильно. Правильна відповідь: ${card.q.answer}`) : null);
}
function refreshOne() { const box = document.getElementById("one"); box.replaceChildren(oneView()); }

(async () => {
  try { quizzes = await loadQuizzes(); } catch (e) { console.error(e); return showLoadError(app, () => location.reload()); }
  selected = new Set(quizzes.map((q) => q.id));
  draw();
})();
