import { h, icon, showLoadError } from "./dom.js";
import { initHeader } from "./header.js";
import { getProfile, getDailyChallenge, getStreakInfo } from "./user.js";
import { activityByDay } from "./userLogic.js";
import { pluralDays, dateKey } from "./utils.js";

initHeader();
const app = document.getElementById("app");
const { user, guest } = getProfile();
const daily = getDailyChallenge(user);
const streak = getStreakInfo(user);
const dailies = user.history.filter((x) => x.mode === "daily");
const week = activityByDay(dailies, 7);
const dayName = new Intl.DateTimeFormat("uk-UA", { weekday: "short" });
const today = new Intl.DateTimeFormat("uk-UA", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

app.replaceChildren(h("div", { class: "page-narrow" },
  h("h1", { class: "page-title" }, "Челендж дня"),
  h("p", { class: "lead" }, `${today}. П'ять питань із різних тем — однакові для всіх протягом доби. Подвійний XP за правильні відповіді.`),
  h("section", { class: "card daily-card", "aria-live": "polite" },
    daily.completed
      ? [h("p", { class: "badge" }, "Сьогодні пройдено"), h("p", { class: "daily-card__score" }, `${daily.result.correct} із ${daily.result.total}`), h("p", { class: "muted" }, "Наступний челендж з'явиться завтра. Тим часом можна повторити помилки або потренуватись у темах."),
         h("div", { class: "result__actions" }, h("a", { class: "btn btn--primary", href: "./quiz_page.html?mode=mistakes" }, "Повторити помилки"), h("a", { class: "btn btn--ghost", href: "./index.html" }, "До тем"))]
      : [h("p", { class: "badge" }, "Чекає на тебе"), h("p", { class: "muted" }, guest ? "Ти граєш як гість — результат збережеться, але XP нараховується лише з профілем." : "За ідеальний результат — додатково +50 XP."),
         h("div", { class: "result__actions" }, h("a", { class: "btn btn--primary btn--lg", href: "./quiz_page.html?mode=daily" }, icon("play", 18), "Почати челендж"), guest ? h("a", { class: "btn btn--ghost btn--lg", href: "./login.html?next=daily.html" }, "Створити профіль") : null)]),
  h("section", { class: "card" },
    h("h2", { class: "section-title" }, "Останні 7 днів"),
    h("p", { class: "muted" }, streak.hasPlayed ? `Серія: ${pluralDays(streak.count)}${streak.active ? "" : " (перервана)"}` : "Серія почнеться після першого тесту."),
    h("ol", { class: "week", "aria-label": "Челенджі за останні 7 днів" }, week.map((d) => h("li", { class: `week__day${d.count ? " is-done" : ""}${d.key === dateKey() ? " is-today" : ""}` },
      h("span", { class: "week__dot", "aria-hidden": "true" }, d.count ? icon("check", 16) : null), h("span", {}, dayName.format(d.date)), h("span", { class: "sr-only" }, d.count ? "пройдено" : "не пройдено")))))));
