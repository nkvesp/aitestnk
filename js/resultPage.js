import { h, icon, plural, pluralQuestions, formatDuration, toast } from "./dom.js";
import { initHeader } from "./header.js";
import { loadLast } from "./session.js";
import { verdict } from "./engine.js";
import { quizUrl } from "./session.js";
import { ACHIEVEMENTS, calculateLevel, getProfile } from "./user.js";
import { confetti } from "./confetti.js";
import { pluralDays } from "./utils.js";
import { submissionFile } from "./teacherStore.js";

initHeader();
const app = document.getElementById("app");
const last = loadLast();

function empty() {
  app.replaceChildren(h("div", { class: "state" }, icon("alert", 32), h("p", { class: "state__title" }, "Немає результату"), h("p", {}, "Спочатку пройди тест — і тут з'явиться розбір."), h("a", { class: "btn btn--primary", href: "./index.html" }, "До тем")));
}

function render({ result: r, reward, retry, submission }) {
  const v = verdict(r.percent);
  const modeLabel = r.mode === "daily" ? "Челендж дня" : r.mode === "mistakes" ? "Робота над помилками" : r.mode === "random" ? "Рандомайзер" : r.title;
  const copyText = `АйТест · ${modeLabel}: ${r.correct}/${r.total} (${r.percent}%)${r.durationMs ? ` за ${formatDuration(Math.round(r.durationMs / 1000))}` : ""}`;
  const lvl = calculateLevel(getProfile().user.xp);

  const rewardBox = reward ? h("section", { class: "reward", "aria-label": "Нагороди" },
    reward.guest
      ? h("p", {}, "Ти граєш як гість — XP та досягнення не зберігаються. ", h("a", { href: "./login.html" }, "Створи профіль"), ", щоб їх отримувати.")
      : [
        h("p", { class: "reward__xp" }, icon("flame", 20), h("strong", {}, `+${reward.xpGained} XP`), reward.leveledUp ? h("span", { class: "pill" }, `Новий рівень: ${reward.newLevel}!`) : h("span", { class: "muted" }, `рівень ${lvl.level}, ще ${lvl.neededXp - lvl.currentXp} XP до наступного`)),
        h("div", { class: "meter" }, h("span", { class: "meter__fill", style: `width:${lvl.progress}%` })),
        h("p", { class: "muted" }, `Серія: ${pluralDays(reward.streak)}`),
        reward.newAchievements.length ? h("ul", { class: "ach-new" }, reward.newAchievements.map((a) => h("li", {}, h("span", { "aria-hidden": "true" }, ACHIEVEMENTS[a].icon), h("span", {}, h("strong", {}, ACHIEVEMENTS[a].name), ` — ${ACHIEVEMENTS[a].desc}`)))) : null,
      ]) : null;

  app.replaceChildren(h("div", { class: "result" },
    h("p", { class: "print-only" }, `АйТест — ${new Date().toLocaleString("uk-UA")}`),
    h("section", { class: "result__card" },
      h("div", { class: "ring", role: "img", "aria-label": `${r.correct} із ${r.total} правильних, ${r.percent}%` },
        h("svg", { viewBox: "0 0 120 120", "aria-hidden": "true" }, h("circle", { class: "ring__bg", cx: 60, cy: 60, r: 54 }), h("circle", { class: "ring__fg", cx: 60, cy: 60, r: 54, style: `--p:${r.percent}` })),
        h("div", { class: "ring__label" }, h("span", { class: "ring__score" }, `${r.percent}%`), h("span", { class: "ring__of" }, `${r.correct} з ${r.total}`))),
      h("div", { class: "result__text" },
        h("span", { class: "badge" }, modeLabel),
        h("h1", { class: "result__title", id: "rt", tabindex: "-1" }, v.title), h("p", { class: "lead" }, v.text),
        h("ul", { class: "facts" },
          h("li", {}, icon("check", 18), h("strong", {}, pluralQuestions(r.total))),
          r.durationMs ? h("li", {}, icon("clock", 18), h("strong", {}, formatDuration(Math.round(r.durationMs / 1000)))) : null,
          r.timed ? h("li", {}, "з таймером") : null)),
      h("div", { class: "result__actions" },
        h("a", { class: "btn btn--primary", href: r.mode === "daily" ? "./daily.html" : r.mode === "assignment" ? "./tasks.html" : quizUrl(retry) }, icon(r.mode === "assignment" || r.mode === "daily" ? "arrow" : "restart"), r.mode === "daily" ? "До челенджу" : r.mode === "assignment" ? "До завдань" : "Пройти ще раз"),
        submission ? h("button", { class: "btn btn--ghost", type: "button", onclick: () => {
          const a = h("a", { href: URL.createObjectURL(new Blob([submissionFile(submission)], { type: "application/json" })), download: `robota-${submission.student}-${submission.assignmentId}.json` });
          document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        } }, "Файл для викладача") : null,
        r.mistakes.length && r.mode !== "assignment" ? h("a", { class: "btn btn--ghost", href: "./quiz_page.html?mode=mistakes" }, "Повторити помилки") : null,
        h("button", { class: "btn btn--ghost", type: "button", onclick: () => window.print() }, icon("print"), "Зберегти PDF"),
        h("button", { class: "btn btn--ghost", type: "button", onclick: async () => { try { await navigator.clipboard.writeText(copyText); toast("Результат скопійовано", "ok"); } catch { toast("Не вдалося скопіювати", "bad"); } } }, icon("copy"), "Копіювати"),
        h("a", { class: "btn btn--ghost", href: "./index.html" }, icon("home"), "На головну"))),
    rewardBox,
    h("section", { class: "review", "aria-labelledby": "revTitle" },
      h("h2", { class: "section-title", id: "revTitle" }, r.mistakes.length ? `Розбір помилок (${r.mistakes.length})` : "Помилок немає"),
      r.mistakes.length ? h("ol", { class: "review__list" }, r.mistakes.map((m) => h("li", { class: "review__item" },
        h("p", { class: "review__q" }, m.question),
        h("p", { class: "review__row is-bad" }, icon("cross", 18), h("span", {}, m.timedOut ? "Час вийшов — відповіді немає" : `Твоя відповідь: ${m.picked}`)),
        h("p", { class: "review__row is-ok" }, icon("check", 18), h("span", {}, `Правильно: ${m.answer}`)))))
        : h("p", { class: "muted" }, "Жодної помилки — так тримати!"))));
  document.getElementById("rt")?.focus();
  if (r.percent >= 80) confetti();
}

if (last && last.result) render(last); else empty();
