// Довідник + картки. Пошук — безпечний (textContent, підсвітка через <mark> без innerHTML).
import { h, icon, pluralQuestions, showLoadError, toast } from "./dom.js";
import { loadQuizzes } from "./data.js";
import { initHeader } from "./header.js";
import { getKnownCards, setKnownCards, getProfile } from "./user.js";
import { ACHIEVEMENTS } from "./userLogic.js";
import { debounce } from "./utils.js";
import { shuffle } from "./engine.js";

initHeader();
const app = document.getElementById("app");
let quizzes = [];

function highlight(text, q) {
  if (!q) return [text];
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return [text];
  return [text.slice(0, i), h("mark", {}, text.slice(i, i + q.length)), ...highlight(text.slice(i + q.length), q)];
}

function home() {
  history.replaceState?.(null, "", "./study.html");
  app.replaceChildren(h("div", { class: "page-narrow" }, h("h1", { class: "page-title" }, "Вивчення"),
    h("p", { class: "lead" }, "Переглядай питання з правильними відповідями, шукай за словом і запам'ятовуй картками."),
    h("div", { class: "topic-list" }, quizzes.map((q) => {
      const known = getKnownCards(q.id).size;
      return h("button", { class: `topic topic--${q.id}`, type: "button", onclick: () => category(q) },
        h("span", { class: "topic__tile" }, h("img", { src: q.icon, alt: "", width: 36, height: 36 })),
        h("span", { class: "topic__body" }, h("span", { class: "topic__name" }, q.title), h("span", { class: "topic__meta" }, `${pluralQuestions(q.questions.length)} · знаю ${known}`)), icon("arrow", 22));
    }))));
}

function category(quiz, mode = "list") {
  const known = getKnownCards(quiz.id);
  const save = () => { const got = setKnownCards(quiz.id, [...known]); (got || []).forEach((a) => toast(`Досягнення: ${ACHIEVEMENTS[a].name}`, "ok")); };
  const bar = h("div", { class: "tabs", role: "tablist", "aria-label": "Режим вивчення" }, [["list", "Довідник"], ["cards", "Картки"]].map(([k, t]) =>
    h("button", { class: "tab", role: "tab", type: "button", "aria-selected": String(mode === k), onclick: () => category(quiz, k) }, t)));
  const head = [h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: home }, "← Усі теми"),
    h("h1", { class: "page-title" }, h("img", { src: quiz.icon, alt: "", width: 40, height: 40, class: "page-title__icon" }), quiz.title), bar];
  const body = h("div");
  app.replaceChildren(h("div", { class: "page-narrow" }, ...head, body));
  if (mode === "cards") cards(quiz, known, save, body); else list(quiz, known, save, body);
}

function list(quiz, known, save, body) {
  const out = h("div", { class: "study-list" });
  const count = h("p", { class: "muted", role: "status" });
  let filter = "all", query = "";
  const input = h("input", { class: "input", id: "search", type: "search", placeholder: "Пошук за словом…", autocomplete: "off" });
  const only = h("input", { type: "checkbox", onchange: (e) => { filter = e.target.checked ? "unknown" : "all"; draw(); } });
  function draw() {
    const rows = quiz.questions.filter((q) => (filter === "all" || !known.has(q.id)) && (!query || (q.question + " " + q.options.join(" ")).toLowerCase().includes(query.toLowerCase())));
    count.textContent = `Знайдено: ${rows.length} із ${quiz.questions.length}`;
    out.replaceChildren(...(rows.length ? rows.map((q) => h("details", { class: "qa" },
      h("summary", {}, h("span", {}, ...highlight(q.question, query)), known.has(q.id) ? h("span", { class: "pill pill--ok" }, "знаю") : null),
      h("ul", { class: "qa__opts" }, q.options.map((o) => h("li", { class: o === q.answer ? "is-ok" : "" }, o === q.answer ? icon("check", 16) : null, h("span", {}, o)))),
      h("button", { class: "btn btn--ghost btn--sm", type: "button", "aria-pressed": String(known.has(q.id)), onclick: (e) => { known.has(q.id) ? known.delete(q.id) : known.add(q.id); save(); e.target.setAttribute("aria-pressed", String(known.has(q.id))); e.target.textContent = known.has(q.id) ? "Знаю ✓" : "Позначити «знаю»"; } }, known.has(q.id) ? "Знаю ✓" : "Позначити «знаю»"))) : [h("p", { class: "muted" }, "Нічого не знайдено — спробуй інше слово.")]));
  }
  input.addEventListener("input", debounce(() => { query = input.value.trim(); draw(); }, 150));
  body.append(h("div", { class: "toolbar" }, h("label", { class: "sr-only", for: "search" }, "Пошук за питаннями"), input,
    h("label", { class: "switch switch--inline" }, only, h("span", { class: "switch__track" }), h("span", {}, "Лише невивчені"))), count, out);
  draw();
}

function cards(quiz, known, save, body) {
  let deck = shuffle(quiz.questions.filter((q) => !known.has(q.id))), i = 0, shown = false;
  const draw = () => {
    if (!deck.length || i >= deck.length) {
      body.replaceChildren(h("div", { class: "state" }, h("p", { class: "state__title" }, deck.length ? "Колоду пройдено" : "Усе вивчено!"),
        h("p", {}, `Вивчено карток: ${known.size} із ${quiz.questions.length}.`),
        h("div", { class: "result__actions" }, h("button", { class: "btn btn--primary", type: "button", onclick: () => { deck = shuffle(quiz.questions.filter((q) => !known.has(q.id))); i = 0; shown = false; draw(); } }, "Ще раз"),
          h("button", { class: "btn btn--ghost", type: "button", onclick: () => { known.clear(); save(); deck = shuffle(quiz.questions); i = 0; draw(); } }, "Скинути прогрес"))));
      return;
    }
    const q = deck[i];
    body.replaceChildren(h("p", { class: "muted", role: "status" }, `Картка ${i + 1} з ${deck.length}`),
      h("div", { class: "flash" }, h("p", { class: "flash__q" }, q.question),
        shown ? h("p", { class: "flash__a", role: "status" }, icon("check", 20), q.answer) : h("p", { class: "muted" }, "Спробуй пригадати відповідь, потім відкрий її.")),
      h("div", { class: "result__actions" }, shown
        ? [h("button", { class: "btn btn--primary", type: "button", onclick: () => { known.add(q.id); save(); i++; shown = false; draw(); } }, "Знаю"),
           h("button", { class: "btn btn--ghost", type: "button", onclick: () => { deck.push(q); i++; shown = false; draw(); } }, "Ще раз")]
        : h("button", { class: "btn btn--primary", type: "button", autofocus: true, onclick: () => { shown = true; draw(); } }, "Показати відповідь")));
    body.querySelector("button")?.focus();
  };
  draw();
}

(async () => {
  try { quizzes = await loadQuizzes(); } catch (e) { console.error(e); return showLoadError(app, () => location.reload()); }
  const cat = new URLSearchParams(location.search).get("cat");
  const q = quizzes.find((x) => x.id === cat);
  q ? category(q) : home();
})();
