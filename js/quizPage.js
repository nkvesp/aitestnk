// Сторінка тесту: режими quiz / daily / mistakes, необов'язковий таймер, відновлення сесії.
import { h, icon, confirmDialog, showLoadError, clock } from "./dom.js";
import { loadQuizzes } from "./data.js";
import { initHeader } from "./header.js";
import { optionList, hotkeyIndex } from "./optionsView.js";
import { loadSession, saveSession, clearSession, saveLast } from "./session.js";
import { buildSession, buildDailySession, buildCustomSession, shuffle, currentItem, selectOption, checkCurrent, advance, toResult, TIME_PER_QUESTION, COUNT_OPTIONS } from "./engine.js";
import { getProfile, getDailyChallenge, getWeakIds, recordResult, getKnownCards, MISTAKES_TITLE, RANDOM_TITLE } from "./user.js";
import { allAssignmentsForStudent, questionsForAssignment, saveSubmission } from "./teacherStore.js";
import { playSound, getPrefs } from "./settings.js";
import { dateKey } from "./utils.js";

initHeader();
const app = document.getElementById("app");
const slot = document.getElementById("headerSlot");
slot.dataset.custom = "1";
let session = null, quizzes = [], timerId = null, shownAt = 0, feedback = "";

const state = (title, text, actions) => app.replaceChildren(h("div", { class: "state" }, icon("alert", 32), h("p", { class: "state__title" }, title), h("p", {}, text), h("div", { class: "result__actions" }, actions)));
const home = h("a", { class: "btn btn--primary", href: "./index.html" }, "На головну");

function buildFromUrl(params) {
  const mode = params.get("mode");
  if (mode === "daily") {
    if (getDailyChallenge(getProfile().user).completed) { location.replace("./daily.html"); return null; }
    return buildDailySession({ quizzes, day: dateKey(), count: 5 });
  }
  if (mode === "mistakes") {
    const byId = new Map();
    for (const q of quizzes) for (const it of q.questions) byId.set(it.id, { q: it, cat: q.id });
    const items = getWeakIds().map((id) => byId.get(id)).filter(Boolean).slice(0, 10);
    if (!items.length) { state("Помилок поки немає", "Пройди кілька тестів — питання, на які відповів(ла) неправильно, з'являться тут для повторення.", home); return null; }
    return buildCustomSession({ mode: "mistakes", title: MISTAKES_TITLE, icon: "./assets/images/icon-mistakes.svg", items, timed: params.get("timed") === "1" });
  }
  if (mode === "random") {
    const ids = (params.get("topics") || "").split(",").filter(Boolean);
    const chosen = quizzes.filter((q) => ids.includes(q.id));
    if (!chosen.length) { state("Тем не обрано", "Відкрий Рандомайзер і познач хоча б одну тему.", h("a", { class: "btn btn--primary", href: "./random.html" }, "До рандомайзера")); return null; }
    const skip = params.get("skipKnown") === "1";
    let pool = chosen.flatMap((q) => { const known = skip ? getKnownCards(q.id) : new Set(); return q.questions.filter((it) => !known.has(it.id)).map((it) => ({ q: it, cat: q.id })); });
    if (!pool.length) pool = chosen.flatMap((q) => q.questions.map((it) => ({ q: it, cat: q.id }))); // усе вивчено — беремо всі
    const count = Math.max(3, Math.min(30, Number(params.get("count")) || 10, pool.length));
    return buildCustomSession({ mode: "random", title: RANDOM_TITLE, icon: "./assets/images/icon-daily.svg", items: shuffle(pool).slice(0, count), timed: params.get("timed") === "1" });
  }
  if (mode === "assignment") {
    const { user, guest } = getProfile();
    const back = h("a", { class: "btn btn--primary", href: "./tasks.html" }, "До завдань");
    const a = allAssignmentsForStudent().find((x) => x.id === params.get("task"));
    if (!a) { state("Завдання не знайдено", "Додай його за кодом від викладача на сторінці «Завдання».", back); return null; }
    if (guest || user.role === "teacher") { state(guest ? "Потрібен профіль" : "Викладач не складає завдання", guest ? "Завдання від викладача можна виконувати лише з профілем учня — так викладач побачить, чия це робота." : "Увійди як учень, щоб скласти це завдання.", h("a", { class: "btn btn--primary", href: "./login.html?next=tasks.html" }, "Увійти")); return null; }
    if (user.history.some((x) => x.assignmentId === a.id)) { state("Завдання вже здано", "Для цього завдання дозволена одна спроба. Результат бачить викладач.", back); return null; }
    if (a.due && a.due < dateKey()) { state("Термін минув", `Крайній термін був ${a.due}. Зверніться до викладача.`, back); return null; }
    const items = questionsForAssignment(a, quizzes, user.name);
    if (!items.length) { state("У завданні немає питань", "Питання, на які посилається завдання, не знайдено. Можливо, їх видалив викладач.", back); return null; }
    const s = buildCustomSession({ mode: "assignment", title: a.title, icon: "./assets/images/icon-cards.svg", items, timed: a.timed });
    s.assignmentId = a.id;
    return s;
  }
  const quiz = quizzes.find((q) => q.id === params.get("cat"));
  if (!quiz) { state("Тему не знайдено", "Посилання застаріло або містить помилку. Обери тему на головній сторінці.", home); return null; }
  const c = Number(params.get("count"));
  const prefs = getPrefs();
  return buildSession({ quiz, count: COUNT_OPTIONS.includes(c) ? c : prefs.count, timed: params.has("timed") ? params.get("timed") === "1" : prefs.timed });
}

function stopTimer() { clearInterval(timerId); timerId = null; }

function finish() {
  stopTimer();
  const result = toResult(session);
  const reward = recordResult({
    title: result.title, mode: result.mode, correct: result.correct, total: result.total,
    duration: Math.round(result.durationMs / 1000) || null, byCategory: result.mode === "quiz" ? undefined : result.byCategory,
    assignmentId: session.assignmentId, wrongIds: session.items.filter((i) => !i.correct).map((i) => i.id), rightIds: session.items.filter((i) => i.correct).map((i) => i.id),
  }, { totalCategories: quizzes.length });
  let submission = null;
  if (session.assignmentId && !reward.guest) {
    const { user } = getProfile();
    submission = saveSubmission({
      assignmentId: session.assignmentId, title: result.title, student: user.name, avatar: user.avatar, correct: result.correct, total: result.total,
      durationSec: Math.round(result.durationMs / 1000), date: new Date().toISOString(),
      mistakes: session.items.filter((i) => !i.correct).map((i) => ({ id: i.id, question: i.question, picked: i.picked === null ? null : i.options[i.picked], answer: i.answer })),
    });
  }
  saveLast({ result, reward, submission, retry: { mode: result.mode, cat: session.category, count: session.items.length, timed: session.timed, topics: session.mode === "random" ? [...new Set(session.items.map((i) => i.cat))] : undefined, task: session.assignmentId } });
  clearSession();
  playSound("complete");
  location.href = "./result.html";
}

function check(timeout = false) {
  const it = currentItem(session);
  const spent = session.timed && it.deadline ? Math.min(TIME_PER_QUESTION * 1000, TIME_PER_QUESTION * 1000 - (it.deadline - Date.now())) : Date.now() - shownAt;
  const r = checkCurrent(session, { timeout, spentMs: Math.max(0, spent) });
  if (r === "empty") { render(true); return; }
  stopTimer();
  playSound(r === "correct" ? "correct" : "incorrect");
  feedback = r === "correct" ? "Правильно!" : r === "timeout" ? `Час вийшов. Правильна відповідь: ${it.answer}` : `Неправильно. Правильна відповідь: ${it.answer}`;
  saveSession(session);
  render();
}

function next() {
  if (advance(session)) return finish();
  feedback = "";
  saveSession(session);
  render();
}

function startTimer(it) {
  stopTimer();
  if (!session.timed || it.checked) return;
  it.deadline ||= Date.now() + TIME_PER_QUESTION * 1000;
  saveSession(session);
  const text = document.getElementById("timerText"), bar = document.getElementById("timerBar"), track = document.getElementById("timerTrack");
  const tick = () => {
    const left = Math.max(0, it.deadline - Date.now());
    text.textContent = clock(Math.ceil(left / 1000));
    bar.style.width = `${(left / (TIME_PER_QUESTION * 1000)) * 100}%`;
    track.classList.toggle("is-low", left <= 8000);
    if (left <= 0) check(true);
  };
  tick();
  if (!it.checked) timerId = setInterval(tick, 250);
}

async function exit() {
  if (await confirmDialog({ title: "Вийти з тесту?", text: "Прогрес збережеться — продовжити можна з головної сторінки.", ok: "Вийти", cancel: "Залишитись" })) location.href = "./index.html";
}

function render(needPick = false) {
  const it = currentItem(session);
  const n = session.items.length, i = session.current;
  shownAt = Date.now();
  slot.replaceChildren(h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: exit }, "Вийти"));
  const opts = optionList({
    options: it.options, picked: it.picked, checked: it.checked, answer: it.answer, label: "Варіанти відповіді",
    onPick: (idx, focus) => { if (selectOption(session, idx)) { saveSession(session); render(); document.querySelector(`.option[data-index="${idx}"]`)?.focus(); } },
  });
  const primary = h("button", { class: "btn btn--primary btn--lg", type: "button", onclick: () => (it.checked ? next() : check()) },
    it.checked ? (i === n - 1 ? "Завершити" : "Далі") : "Перевірити");
  app.replaceChildren(h("div", { class: "quiz" },
    h("div", { class: "quiz__side" },
      h("p", { class: "quiz__count", "aria-live": "polite" }, `${session.title} · питання ${i + 1} з ${n}`),
      h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": n, "aria-valuenow": i + (it.checked ? 1 : 0), "aria-label": "Прогрес тесту" }, h("span", { class: "progress__fill", style: `width:${((i + (it.checked ? 1 : 0)) / n) * 100}%` })),
      session.timed ? h("div", { class: "timer" }, icon("clock"), h("span", { class: "timer__text", id: "timerText" }, "0:30"), h("span", { class: "timer__track", id: "timerTrack", "aria-hidden": "true" }, h("span", { class: "timer__bar", id: "timerBar" }))) : null,
      h("h1", { class: "question", id: "q", tabindex: "-1" }, it.question)),
    h("div", { class: "quiz__main" }, opts,
      needPick ? h("p", { class: "field-error", role: "alert" }, icon("alert", 18), "Обери варіант відповіді") : null,
      h("p", { class: `feedback ${it.checked ? (it.correct ? "is-ok" : "is-bad") : ""}`, role: "status" }, it.checked ? feedback || (it.correct ? "Правильно!" : `Правильна відповідь: ${it.answer}`) : ""),
      h("div", { class: "quiz__actions" }, primary),
      h("p", { class: "hint" }, "Підказка: клавіші 1–4 або A–D обирають варіант, Enter — перевіряє."))));
  startTimer(it);
}

document.addEventListener("keydown", (e) => {
  if (!session || e.target.closest?.("dialog") || e.target.matches?.("input,textarea")) return;
  const it = currentItem(session);
  if (e.key === "Enter" && !e.target.matches("button")) { e.preventDefault(); it.checked ? next() : check(); return; }
  const idx = hotkeyIndex(e, it.options.length);
  if (idx >= 0 && !it.checked && selectOption(session, idx)) { saveSession(session); render(); document.querySelector(`.option[data-index="${idx}"]`)?.focus(); }
});

(async () => {
  try { quizzes = await loadQuizzes(); } catch (e) { console.error(e); return showLoadError(app, () => location.reload()); }
  const params = new URLSearchParams(location.search);
  if (params.has("resume")) session = loadSession();
  else if (params.has("mode")) session = buildFromUrl(params);
  else session = loadSession();
  if (!session) { if (!app.querySelector(".state")) state("Немає активного тесту", "Обери тему на головній сторінці, щоб почати.", home); return; }
  saveSession(session);
  try { history.replaceState(null, "", "./quiz_page.html"); } catch { /* file:// */ } // оновлення продовжить збережену сесію
  render();
  document.getElementById("q")?.focus();
})();
