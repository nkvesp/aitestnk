import { h, icon, confirmDialog, toast, formatDate, pluralQuestions } from "./dom.js";
import { initHeader } from "./header.js";
import {
  getCurrentUser, getProfile, logoutUser, updateProfile, exportProfile, importProfile, deleteCurrentUser, getAnalytics,
  calculateLevel, getStreakInfo, ACHIEVEMENTS, AVATARS, validateName, getUserStats, changePassword,
} from "./user.js";
import { activityByDay, categoryAccuracy } from "./userLogic.js";
import { ACCENTS, getAccent, applyAccent, isSoundOn, setSound, playSound } from "./settings.js";
import { isCloudEnabled, pushToCloud, pullFromCloud } from "./cloud.js";
import { pluralDays } from "./utils.js";

initHeader();
const app = document.getElementById("app");
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs = {}, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };

// ── Графіки (SVG, кольори з токенів) ──
function lineChart(history) {
  const pts = history.slice(-10);
  if (pts.length < 2) return h("p", { class: "muted" }, "Пройди ще хоча б один тест — і тут з'явиться графік.");
  const W = 320, H = 140, P = 24, step = (W - P * 2) / (pts.length - 1);
  const xy = pts.map((r, i) => [P + i * step, H - P - (r.percentage / 100) * (H - P * 2)]);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img", "aria-label": `Динаміка результатів останніх ${pts.length} тестів: ${pts.map((r) => r.percentage + "%").join(", ")}` });
  [0, 50, 100].forEach((v) => { const y = H - P - (v / 100) * (H - P * 2); root.append(svg("line", { x1: P, x2: W - P, y1: y, y2: y, class: "chart__grid" }), (() => { const t = svg("text", { x: 2, y: y + 4, class: "chart__label" }); t.textContent = v; return t; })()); });
  root.append(svg("polyline", { points: xy.map((p) => p.join(",")).join(" "), class: "chart__line", fill: "none" }));
  xy.forEach(([x, y]) => root.append(svg("circle", { cx: x, cy: y, r: 4, class: "chart__dot" })));
  return root;
}

function radar(history) {
  const data = categoryAccuracy(history);
  if (data.length < 3) return h("p", { class: "muted" }, "Радар з'явиться, коли ти пройдеш тести щонайменше з трьох тем.");
  const S = 260, c = S / 2, R = 90, n = data.length;
  const ang = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i, v) => [c + Math.cos(ang(i)) * R * v, c + Math.sin(ang(i)) * R * v];
  const root = svg("svg", { viewBox: `0 0 ${S} ${S}`, class: "chart chart--radar", role: "img", "aria-label": "Точність за темами: " + data.map((d) => `${d.name} ${d.percent}%`).join(", ") });
  [0.25, 0.5, 0.75, 1].forEach((k) => root.append(svg("polygon", { points: data.map((_, i) => pt(i, k).join(",")).join(" "), class: "chart__grid", fill: "none" })));
  data.forEach((d, i) => { const [x, y] = pt(i, 1.18); const t = svg("text", { x, y, class: "chart__label", "text-anchor": "middle", "dominant-baseline": "middle" }); t.textContent = d.name; root.append(svg("line", { x1: c, y1: c, x2: pt(i, 1)[0], y2: pt(i, 1)[1], class: "chart__grid" }), t); });
  root.append(svg("polygon", { points: data.map((d, i) => pt(i, d.percent / 100).join(",")).join(" "), class: "chart__area" }));
  return root;
}

function activity(history) {
  const days = activityByDay(history, 14);
  return h("ol", { class: "activity", "aria-label": "Активність за 14 днів" }, days.map((d) => h("li", { class: `activity__cell lvl-${Math.min(d.count, 3)}`, title: `${d.key}: ${d.count}` }, h("span", { class: "sr-only" }, `${d.key}: ${d.count} тестів`))));
}

// ── Блоки ──
function header(user) {
  const lvl = calculateLevel(user.xp), st = getStreakInfo(user);
  return h("section", { class: "card profile-head" },
    h("span", { class: "profile-head__avatar", "aria-hidden": "true" }, user.avatar),
    h("div", { class: "profile-head__body" },
      h("h1", { class: "page-title" }, user.name),
      h("p", { class: "muted" }, `Рівень ${lvl.level} · ${user.xp} XP · ${st.hasPlayed ? pluralDays(st.count) + (st.active ? "" : " (перервана)") : "серії ще немає"}`),
      h("div", { class: "meter", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": lvl.progress, "aria-label": "Прогрес до наступного рівня" }, h("span", { class: "meter__fill", style: `width:${lvl.progress}%` })),
      h("p", { class: "muted" }, `${lvl.currentXp} / ${lvl.neededXp} XP до рівня ${lvl.level + 1}`)));
}

function editForm(user, redraw) {
  let avatar = user.avatar;
  const err = h("p", { class: "field-error", role: "alert", hidden: true });
  const input = h("input", { class: "input", id: "ename", value: user.name, maxlength: 20, autocomplete: "off" });
  return h("details", { class: "card fold" }, h("summary", {}, "Змінити ім'я та аватар"),
    h("form", { class: "form", novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const v = validateName(input.value);
      if (!v.ok) { err.textContent = v.error; err.hidden = false; return; }
      const r = updateProfile({ name: input.value, avatar });
      if (!r.ok) { err.textContent = r.error; err.hidden = false; return; }
      toast("Збережено", "ok"); redraw();
    } },
      h("label", { class: "label", for: "ename" }, "Ім'я"), input, err,
      h("div", { class: "avatars", role: "radiogroup", "aria-label": "Аватар" }, AVATARS.map((a) => h("label", { class: "avatar-opt" }, h("input", { type: "radio", name: "av", value: a, checked: a === avatar, onchange: () => { avatar = a; } }), h("span", {}, a)))),
      h("button", { class: "btn btn--primary", type: "submit" }, "Зберегти")));
}

function settings() {
  const cur = getAccent();
  return h("section", { class: "card" }, h("h2", { class: "section-title" }, "Вигляд і звук"),
    h("fieldset", { class: "settings" }, h("legend", { class: "settings__legend" }, "Акцентний колір"),
      h("div", { class: "swatches", role: "radiogroup", "aria-label": "Акцентний колір" }, Object.entries(ACCENTS).map(([k, a]) => h("label", { class: "swatch" },
        h("input", { type: "radio", name: "accent", value: k, checked: k === cur, onchange: () => { applyAccent(k); toast(`Колір: ${a.name}`); } }),
        h("span", { style: `background:${a.color}` }), h("span", { class: "sr-only" }, a.name))))),
    h("label", { class: "switch" }, h("input", { type: "checkbox", checked: isSoundOn(), onchange: (e) => { setSound(e.target.checked); if (e.target.checked) playSound("correct"); } }), h("span", { class: "switch__track" }), h("span", {}, "Звукові ефекти")));
}

function achievements(user) {
  const got = new Set(user.achievements);
  return h("section", { class: "card" }, h("h2", { class: "section-title" }, `Досягнення ${got.size} / ${Object.keys(ACHIEVEMENTS).length}`),
    h("ul", { class: "ach" }, Object.entries(ACHIEVEMENTS).map(([k, a]) => h("li", { class: `ach__item${got.has(k) ? " is-got" : ""}` },
      h("span", { class: "ach__icon", "aria-hidden": "true" }, a.icon), h("span", {}, h("strong", {}, a.name), h("span", { class: "muted" }, a.desc), h("span", { class: "sr-only" }, got.has(k) ? " (отримано)" : " (ще не отримано)"))))));
}

function passwordCard() {
  const err = h("p", { class: "field-error", role: "alert", hidden: true });
  const o = h("input", { class: "input", id: "pw0", type: "password", autocomplete: "current-password", maxlength: 64 });
  const n = h("input", { class: "input", id: "pw1", type: "password", autocomplete: "new-password", maxlength: 64 });
  return h("details", { class: "card fold" }, h("summary", {}, "Змінити пароль"),
    h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
      e.preventDefault();
      const r = await changePassword(o.value, n.value);
      if (!r.ok) { err.textContent = r.error; err.hidden = false; return; }
      err.hidden = true; o.value = n.value = ""; toast("Пароль змінено", "ok");
    } },
      h("label", { class: "label", for: "pw0" }, "Поточний пароль"), o, h("label", { class: "label", for: "pw1" }, "Новий пароль"), n, err,
      h("button", { class: "btn btn--primary", type: "submit" }, "Зберегти пароль")));
}

function data(user, redraw) {
  const file = h("input", { type: "file", accept: "application/json,.json", class: "sr-only", id: "imp", onchange: async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    if (f.size > 1_000_000) return toast("Файл завеликий", "bad");
    const text = await f.text();
    let r = importProfile(text, { overwrite: false });
    if (r.exists) {
      const ok = await confirmDialog({ title: `Замінити профіль «${r.name}»?`, text: "Поточні дані цього профілю буде перезаписано даними з файлу.", ok: "Замінити", danger: true });
      if (!ok) return;
      r = importProfile(text, { overwrite: true });
    }
    if (r.ok) { toast("Профіль імпортовано. Увійди з його паролем", "ok"); if (!getCurrentUser() || getCurrentUser().name.toLowerCase() !== r.user.name.toLowerCase()) { logoutUser(); setTimeout(() => (location.href = "./login.html?switch=1"), 900); } else redraw(); } else toast(r.error, "bad");
  } });
  const cloud = isCloudEnabled();
  return h("section", { class: "card" }, h("h2", { class: "section-title" }, "Дані"),
    h("p", { class: "muted" }, "Усе зберігається у твоєму браузері. Експорт у файл дозволяє перенести прогрес на інший пристрій."),
    h("div", { class: "result__actions" },
      h("button", { class: "btn btn--ghost", type: "button", onclick: () => {
        const json = exportProfile(); if (!json) return;
        const a = h("a", { href: URL.createObjectURL(new Blob([json], { type: "application/json" })), download: `itest-${user.name}.json` });
        document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } }, "Експорт"),
      h("label", { class: "btn btn--ghost", for: "imp", tabindex: "0", role: "button", onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } } }, "Імпорт"), file,
      cloud ? h("button", { class: "btn btn--ghost", type: "button", onclick: async () => { try { await pushToCloud(user); toast("Збережено в хмарі", "ok"); } catch (e) { toast(e.message, "bad"); } } }, "У хмару") : null,
      cloud ? h("button", { class: "btn btn--ghost", type: "button", onclick: async () => { try { const u = await pullFromCloud(user.name); if (!u) return toast("У хмарі профілю не знайдено", "bad"); const r = importProfile(JSON.stringify({ user: u }), { overwrite: true }); r.ok ? (toast("Завантажено з хмари", "ok"), redraw()) : toast(r.error, "bad"); } catch (e) { toast(e.message, "bad"); } } }, "З хмари") : null),
    cloud ? null : h("p", { class: "muted" }, "Хмарна синхронізація вимкнена (див. README, розділ Firebase)."),
    h("div", { class: "result__actions" },
      h("button", { class: "btn btn--ghost", type: "button", onclick: () => { logoutUser(); location.href = "./login.html?switch=1"; } }, "Змінити користувача"),
      h("button", { class: "btn btn--danger", type: "button", onclick: async () => { if (await confirmDialog({ title: "Видалити профіль?", text: "Усі результати, XP та досягнення буде видалено безповоротно. Перед цим можна зробити експорт.", ok: "Видалити", danger: true })) { deleteCurrentUser(); location.href = "./index.html"; } } }, icon("trash", 18), "Видалити профіль")));
}

function draw() {
  const me = getCurrentUser();
  if (!me) {
    const { user } = getProfile();
    app.replaceChildren(h("div", { class: "page-narrow" }, h("h1", { class: "page-title" }, "Кабінет"),
      h("div", { class: "state" }, icon("user", 32), h("p", { class: "state__title" }, "Ти граєш як гість"), h("p", {}, `Результатів: ${user.history.length}. Створи профіль, щоб отримувати XP, рівні, досягнення та потрапляти в рейтинг.`),
        h("div", { class: "result__actions" }, h("a", { class: "btn btn--primary", href: "./login.html?tab=register&next=profile.html" }, "Створити профіль"), h("a", { class: "btn btn--ghost", href: "./login.html" }, "Увійти"))),
      user.history.length ? h("section", { class: "card" }, h("h2", { class: "section-title" }, "Результати гостя"), lineChart(user.history)) : null, settings()));
    return;
  }
  const an = getAnalytics();
  app.replaceChildren(h("div", { class: "profile" },
    header(me), editForm(me, draw), passwordCard(),
    h("div", { class: "profile__grid" },
      h("section", { class: "card" }, h("h2", { class: "section-title" }, "Динаміка"), lineChart(me.history),
        an ? h("ul", { class: "facts" }, h("li", {}, `Точність: `, h("strong", {}, `${an.overallAccuracy}%`)), h("li", {}, `Питань: `, h("strong", {}, String(an.totalQuestions))), an.avgPerQuestion ? h("li", {}, `≈ `, h("strong", {}, `${an.avgPerQuestion} с`), " на питання") : null) : null),
      h("section", { class: "card" }, h("h2", { class: "section-title" }, "Теми"), radar(me.history),
        an?.worst ? h("p", { class: "muted" }, `Слабше за все: ${an.worst.name} (${an.worst.percent}%).`) : null)),
    h("section", { class: "card" }, h("h2", { class: "section-title" }, "Активність за 14 днів"), activity(me.history)),
    achievements(me), settings(),
    h("section", { class: "card" }, h("h2", { class: "section-title" }, "Історія"),
      me.history.length ? h("ul", { class: "recent" }, me.history.slice(-10).reverse().map((r) => h("li", { class: "recent__item" }, h("span", {}, r.category, h("span", { class: "muted" }, ` · ${pluralQuestions(r.total)}`)), h("strong", {}, `${r.percentage}%`), h("span", { class: "muted" }, formatDate(r.date)))))
        : h("p", { class: "muted" }, "Історія порожня — пройди перший тест.")),
    data(me, draw)));
}
draw();
