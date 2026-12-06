// Дует «передай пристрій»: усі відповідають на ті самі питання; хід першого гравця чергується;
// відповідь першого ховається, поки не відповість другий → чесно.
import { h, icon, showLoadError, pluralQuestions } from "./dom.js";
import { loadQuizzes } from "./data.js";
import { initHeader } from "./header.js";
import { optionList } from "./optionsView.js";
import { buildSession, buildCustomSession, shuffle } from "./engine.js";
import { AVATARS } from "./user.js";
import { cleanName } from "./utils.js";

initHeader();
const app = document.getElementById("app");
let quizzes = [], g = null;
const setup = { names: ["", ""], avatars: [AVATARS[0], AVATARS[1]], cat: null, error: "" };

function drawSetup() {
  const player = (n) => h("fieldset", { class: "card mp-player" },
    h("legend", { class: "settings__legend" }, `Гравець ${n + 1}`),
    h("label", { class: "label", for: `n${n}` }, "Ім'я"),
    h("input", { class: "input", id: `n${n}`, maxlength: 20, autocomplete: "off", value: setup.names[n], oninput: (e) => { setup.names[n] = e.target.value; } }),
    h("div", { class: "avatars", role: "radiogroup", "aria-label": `Аватар гравця ${n + 1}` }, AVATARS.map((a) => h("label", { class: "avatar-opt" },
      h("input", { type: "radio", name: `av${n}`, value: a, checked: setup.avatars[n] === a, onchange: () => { setup.avatars[n] = a; } }), h("span", {}, a)))));
  const cats = [{ id: "mix", title: "Мікс", icon: "./assets/images/icon-daily.svg", n: quizzes.reduce((a, q) => a + q.questions.length, 0) }, ...quizzes.map((q) => ({ id: q.id, title: q.title, icon: q.icon, n: q.questions.length }))];
  app.replaceChildren(h("div", { class: "page-narrow" },
    h("h1", { class: "page-title" }, "Дует"),
    h("p", { class: "lead" }, "Двоє на одному пристрої, 10 однакових питань. Перший хід чергується, а відповідь першого гравця прихована, доки не відповість другий."),
    h("div", { class: "mp-grid" }, player(0), player(1)),
    h("fieldset", { class: "settings" }, h("legend", { class: "settings__legend" }, "Тема"),
      h("div", { class: "chips chips--wide", role: "radiogroup", "aria-label": "Тема" }, cats.map((c) => h("label", { class: "chip chip--wide" },
        h("input", { type: "radio", name: "cat", value: c.id, checked: setup.cat === c.id, onchange: () => { setup.cat = c.id; } }), h("span", {}, h("img", { src: c.icon, alt: "", width: 22, height: 22 }), c.title))))),
    h("p", { class: "field-error", role: "alert", hidden: !setup.error }, setup.error),
    h("button", { class: "btn btn--primary btn--lg", type: "button", onclick: start }, "Почати гру")));
}

function start() {
  const names = setup.names.map(cleanName);
  if (!setup.cat) return fail("Обери тему");
  if (!names[0] || !names[1]) return fail("Вкажи імена обох гравців (2–20 символів)");
  if (names[0].toLowerCase() === names[1].toLowerCase()) return fail("Імена мають бути різними");
  let s;
  if (setup.cat === "mix") s = buildCustomSession({ mode: "duel", title: "Мікс", icon: "", items: shuffle(quizzes.flatMap((q) => q.questions.map((it) => ({ q: it, cat: q.id })))).slice(0, 10) });
  else s = buildSession({ quiz: quizzes.find((q) => q.id === setup.cat), count: 10 });
  g = { players: names.map((n, i) => ({ name: n, avatar: setup.avatars[i], score: 0 })), items: s.items, i: 0, picks: [null, null], turn: 0, title: s.title };
  intro();
}
function fail(msg) { setup.error = msg; drawSetup(); document.querySelector(".field-error")?.focus?.(); }

const order = () => (g.i % 2 === 0 ? [0, 1] : [1, 0]);
const scoreboard = () => h("p", { class: "scoreboard", "aria-live": "polite" }, g.players.map((p, i) => h("span", {}, `${p.avatar} ${p.name}: `, h("strong", {}, String(p.score)), i === 0 ? " · " : "")));

function intro() {
  const p = g.players[order()[g.turn]];
  app.replaceChildren(h("div", { class: "page-narrow state mp-pass" },
    h("span", { class: "mp-pass__avatar", "aria-hidden": "true" }, p.avatar),
    h("h1", { class: "state__title", id: "t", tabindex: "-1" }, `Хід: ${p.name}`),
    h("p", { class: "muted" }, `Питання ${g.i + 1} з ${g.items.length}. ${g.turn === 0 ? "Інший гравець не підглядає!" : "Тепер твоя черга."}`), scoreboard(),
    h("button", { class: "btn btn--primary btn--lg", type: "button", onclick: ask }, "Я готовий(а)")));
  document.querySelector(".btn--lg")?.focus();
}

function ask() {
  const it = g.items[g.i], who = order()[g.turn], p = g.players[who];
  let picked = null;
  const confirm = h("button", { class: "btn btn--primary btn--lg", type: "button", disabled: true, onclick: () => {
    g.picks[who] = picked;
    if (g.turn === 0) { g.turn = 1; intro(); } else reveal();
  } }, "Підтвердити");
  const mount = h("div");
  const paint = () => { mount.replaceChildren(optionList({ options: it.options, picked, checked: false, answer: it.answer, reveal: false, label: `Варіанти для ${p.name}`, onPick: (i) => { picked = i; confirm.disabled = false; paint(); mount.querySelector(`.option[data-index="${i}"]`)?.focus(); } })); };
  paint();
  app.replaceChildren(h("div", { class: "page-narrow" }, h("p", { class: "quiz__count" }, `${p.avatar} ${p.name} · питання ${g.i + 1} з ${g.items.length}`),
    h("h1", { class: "question" }, it.question), mount, h("div", { class: "quiz__actions" }, confirm)));
}

function reveal() {
  const it = g.items[g.i];
  const rows = g.players.map((p, idx) => {
    const ok = g.picks[idx] != null && it.options[g.picks[idx]] === it.answer;
    if (ok) p.score++;
    return h("li", { class: `review__row ${ok ? "is-ok" : "is-bad"}` }, icon(ok ? "check" : "cross", 18), h("span", {}, `${p.avatar} ${p.name}: ${g.picks[idx] == null ? "—" : it.options[g.picks[idx]]}`));
  });
  const last = g.i === g.items.length - 1;
  app.replaceChildren(h("div", { class: "page-narrow" }, h("h1", { class: "question" }, it.question),
    h("p", { class: "feedback is-ok", role: "status" }, `Правильна відповідь: ${it.answer}`), h("ul", { class: "review__list" }, rows), scoreboard(),
    h("div", { class: "quiz__actions" }, h("button", { class: "btn btn--primary btn--lg", type: "button", onclick: () => { if (last) return finish(); g.i++; g.turn = 0; g.picks = [null, null]; intro(); } }, last ? "Результат" : "Далі"))));
}

function finish() {
  const [a, b] = g.players;
  const title = a.score === b.score ? "Нічия!" : `Перемагає ${(a.score > b.score ? a : b).name}!`;
  app.replaceChildren(h("div", { class: "page-narrow state" }, h("h1", { class: "state__title", id: "t", tabindex: "-1" }, title), scoreboard(),
    h("p", { class: "muted" }, `Тема: ${g.title}, ${pluralQuestions(g.items.length)}.`),
    h("div", { class: "result__actions" }, h("button", { class: "btn btn--primary", type: "button", onclick: drawSetup }, "Реванш"), h("a", { class: "btn btn--ghost", href: "./index.html" }, "На головну"))));
  document.getElementById("t")?.focus();
}

(async () => {
  try { quizzes = await loadQuizzes(); } catch (e) { console.error(e); return showLoadError(app, () => location.reload()); }
  drawSetup();
})();
