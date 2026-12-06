// Головна: режими, налаштування, теми, прогрес.
import { h, icon, pluralQuestions, plural, formatDate, showLoadError } from "./dom.js";
import { loadQuizzes } from "./data.js";
import { initHeader } from "./header.js";
import { getProfile, getWeakIds, getDailyChallenge, getStreakInfo, calculateLevel } from "./user.js";
import { computeStats } from "./userLogic.js";
import { getPrefs, setPrefs } from "./settings.js";
import { loadSession, clearSession, quizUrl } from "./session.js";
import { COUNT_OPTIONS } from "./engine.js";
import { pluralDays } from "./utils.js";

initHeader();
const prefs = getPrefs();

function resumeBlock() {
  const s = loadSession();
  const box = document.getElementById("resume");
  if (!s) return box.replaceChildren();
  const done = s.items.filter((i) => i.checked).length;
  box.replaceChildren(h("div", { class: "resume", role: "region", "aria-label": "Незавершений тест" },
    h("div", {}, h("p", { class: "resume__title" }, `Незавершений тест: ${s.title}`), h("p", { class: "muted" }, `Відповіли на ${done} із ${s.items.length}`)),
    h("div", { class: "resume__actions" },
      h("a", { class: "btn btn--primary btn--sm", href: "./quiz_page.html?resume=1" }, "Продовжити"),
      h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { clearSession(); resumeBlock(); } }, "Скинути"))));
}

function settingsBlock(onChange) {
  const countGroup = h("div", { class: "chips", role: "radiogroup", "aria-label": "Кількість питань" },
    COUNT_OPTIONS.map((n) => h("label", { class: "chip" },
      h("input", { type: "radio", name: "count", value: n, checked: n === prefs.count, onchange: () => { prefs.count = n; setPrefs({ count: n }); onChange(); } }),
      h("span", {}, String(n)))));
  const timer = h("input", { type: "checkbox", checked: prefs.timed, onchange: (e) => { prefs.timed = e.target.checked; setPrefs({ timed: prefs.timed }); onChange(); } });
  document.getElementById("settings").replaceChildren(h("fieldset", { class: "settings" },
    h("legend", { class: "settings__legend" }, "Скільки питань?"), countGroup,
    h("label", { class: "switch" }, timer, h("span", { class: "switch__track" }), h("span", {}, "Таймер: 30 секунд на питання"))));
}

function modes(quizzes) {
  const { user } = getProfile();
  const weak = getWeakIds().length;
  const daily = getDailyChallenge(user);
  const streak = getStreakInfo(user);
  const tile = (href, ic, title, meta, extra) => h("a", { class: "mode", href },
    h("img", { src: ic, alt: "", width: 40, height: 40 }), h("span", { class: "mode__body" }, h("span", { class: "mode__title" }, title), h("span", { class: "mode__meta" }, meta)), extra || null);
  return h("section", { class: "modes", "aria-labelledby": "modesTitle" },
    h("h2", { class: "section-title", id: "modesTitle" }, "Режими"),
    h("div", { class: "mode-list" },
      tile("./daily.html", "./assets/images/icon-daily.svg", "Челендж дня", daily.completed ? `Пройдено: ${daily.result.correct}/${daily.result.total}` : "5 питань із різних тем", daily.completed ? null : h("span", { class: "pill" }, "Нове")),
      tile(weak ? "./quiz_page.html?mode=mistakes" : "./study.html", "./assets/images/icon-mistakes.svg", "Робота над помилками", weak ? `${pluralQuestions(weak)} для повторення` : "Помилок поки немає"),
      tile("./study.html", "./assets/images/icon-cards.svg", "Вивчення та картки", "Довідник, пошук, «знаю / ще раз»"),
      tile("./multiplayer.html", "./assets/images/icon-js.svg", "Дует на одному пристрої", "Чесна гра по черзі")),
    streak.hasPlayed ? h("p", { class: "muted streakline" }, icon("flame", 18), ` Серія: ${pluralDays(streak.count)}${streak.active ? "" : " — перерваєшся, зіграй сьогодні!"}`) : null);
}

function topics(quizzes) {
  const links = [];
  const list = h("div", { class: "topic-list" }, quizzes.map((q) => {
    const a = h("a", { class: `topic topic--${q.id}` },
      h("span", { class: "topic__tile" }, h("img", { src: q.icon, alt: "", width: 36, height: 36 })),
      h("span", { class: "topic__body" }, h("span", { class: "topic__name" }, q.title), h("span", { class: "topic__meta" }, pluralQuestions(q.questions.length))),
      icon("arrow", 22));
    links.push([a, q]);
    return a;
  }));
  const refresh = () => links.forEach(([a, q]) => { a.href = quizUrl({ mode: "quiz", cat: q.id, count: prefs.count, timed: prefs.timed }); });
  refresh();
  return { list, refresh };
}

function stats(quizzes) {
  const { user } = getProfile();
  const box = document.getElementById("stats");
  if (!user.history.length) return box.setAttribute("hidden", "");
  const st = computeStats(user.history);
  const lvl = calculateLevel(user.xp);
  box.removeAttribute("hidden");
  box.replaceChildren(
    h("div", { class: "stats__head" }, h("h2", { class: "section-title", id: "statsTitle" }, "Твій прогрес"),
      h("a", { class: "btn btn--ghost btn--sm", href: "./profile.html" }, "Кабінет")),
    h("p", { class: "muted" }, `Тестів: ${st.total} · середній результат: ${st.average}%` + (user.xp ? ` · рівень ${lvl.level}` : "")),
    h("div", { class: "stat-list" }, quizzes.map((q) => {
      const c = st.byCategory[q.title];
      return h("div", { class: "stat" },
        h("div", { class: "stat__top" }, h("span", { class: "stat__name" }, q.title), h("span", { class: "muted" }, c ? `${c.plays} ${plural(c.plays, ["спроба", "спроби", "спроб"])} · середнє ${c.average}%` : "ще не проходив(ла)")),
        h("div", { class: "meter", role: "img", "aria-label": `Середній результат ${c ? c.average : 0}%` }, h("span", { class: "meter__fill", style: `width:${c ? c.average : 0}%` })));
    })),
    h("h3", { class: "subtitle" }, "Останні спроби"),
    h("ul", { class: "recent" }, user.history.slice(-5).reverse().map((r) => h("li", { class: "recent__item" }, h("span", {}, r.category), h("strong", {}, `${r.percentage}%`), h("span", { class: "muted" }, formatDate(r.date))))));
}

(async () => {
  resumeBlock();
  try {
    const quizzes = await loadQuizzes();
    const t = topics(quizzes);
    settingsBlock(t.refresh);
    const modesEl = modes(quizzes);
    document.getElementById("modes").replaceChildren(modesEl);
    document.getElementById("topics").replaceChildren(t.list);
    stats(quizzes);
  } catch (e) {
    console.error(e);
    showLoadError(document.getElementById("topics"), () => location.reload());
  }
})();
