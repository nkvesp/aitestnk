import { h, icon } from "./dom.js";
import { initHeader } from "./header.js";
import { AVATARS, registerUser, loginUser, setInitialPassword, listUsers, getCurrentUser, validateName } from "./user.js";
import { validatePassword } from "./auth.js";
import { MIN_PASSWORD } from "./config.js";

initHeader();
const app = document.getElementById("app");
const NEXT = ["index.html", "profile.html", "daily.html", "study.html", "multiplayer.html", "leaderboard.html", "tasks.html", "teacher.html", "random.html"];
const qs = new URLSearchParams(location.search);
const nextPage = () => { const n = qs.get("next"); return NEXT.includes(n) ? n : "index.html"; };
let tab = qs.get("tab") === "register" ? "register" : "login";
let avatar = AVATARS[0], role = "student", prefill = "", legacy = null;

const done = (user) => { location.href = `./${user?.role === "teacher" && !qs.get("next") ? "teacher.html" : nextPage()}`; };

// Поле пароля з кнопкою «показати»
function pwField(id, label, autocomplete, describedBy) {
  const input = h("input", { class: "input", id, type: "password", autocomplete, maxlength: 64, required: true, "aria-describedby": describedBy || null });
  const toggle = h("button", { class: "btn btn--ghost btn--sm", type: "button", "aria-pressed": "false", "aria-controls": id,
    onclick: () => { const show = input.type === "password"; input.type = show ? "text" : "password"; toggle.setAttribute("aria-pressed", String(show)); toggle.textContent = show ? "Сховати" : "Показати"; } }, "Показати");
  return { input, node: h("div", { class: "form" }, h("label", { class: "label", for: id }, label), h("div", { class: "pw" }, input, toggle)) };
}
const errBox = (id) => h("p", { class: "field-error", id, role: "alert", hidden: true });
const showErr = (box, msg, focus) => { box.textContent = msg; box.hidden = false; focus?.focus(); };

function loginPanel() {
  if (legacy) return legacyPanel();
  const err = errBox("lerr");
  const name = h("input", { class: "input", id: "lname", autocomplete: "username", maxlength: 20, required: true, value: prefill });
  const pw = pwField("lpw", "Пароль", "current-password", "lerr");
  const btn = h("button", { class: "btn btn--primary btn--lg", type: "submit" }, "Увійти");
  const users = listUsers();
  return h("div", { class: "form" },
    h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); err.hidden = true; btn.disabled = true;
      const r = await loginUser(name.value, pw.input.value);
      btn.disabled = false;
      if (r.ok) return done(r.user);
      if (r.needsPassword) { legacy = r.name; return draw(); }
      showErr(err, r.error, pw.input);
    } }, h("label", { class: "label", for: "lname" }, "Ім'я профілю"), name, pw.node, err, btn),
    users.length ? h("div", {}, h("h2", { class: "subtitle" }, "Профілі на цьому пристрої"),
      h("ul", { class: "quick" }, users.map((u) => h("li", {}, h("button", { class: "quick__btn", type: "button", onclick: () => { name.value = u.name; pw.input.focus(); } },
        h("span", { "aria-hidden": "true" }, u.role === "teacher" ? "🎓" : u.avatar), h("span", {}, u.name), u.role === "teacher" ? h("span", { class: "sr-only" }, " (викладач)") : null))))) : null);
}

function legacyPanel() {
  const err = errBox("gerr");
  const pw = pwField("gpw", "Новий пароль", "new-password", "ghelp gerr");
  return h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const r = await setInitialPassword(legacy, pw.input.value);
    if (r.ok) done(r.user); else showErr(err, r.error, pw.input);
  } },
    h("p", {}, `Профіль «${legacy}» створено до появи паролів. Встанови пароль, щоб захистити його.`),
    pw.node, h("p", { class: "muted", id: "ghelp" }, `Мінімум ${MIN_PASSWORD} символів, літери й цифри.`), err,
    h("div", { class: "result__actions" }, h("button", { class: "btn btn--primary", type: "submit" }, "Зберегти пароль та увійти"),
      h("button", { class: "btn btn--ghost", type: "button", onclick: () => { legacy = null; draw(); } }, "Назад")));
}

function registerPanel() {
  const err = errBox("rerr");
  const name = h("input", { class: "input", id: "rname", autocomplete: "username", maxlength: 20, required: true, "aria-describedby": "rhelp rerr" });
  const pw = pwField("rpw", "Пароль", "new-password", "rpwhelp rerr");
  const pw2 = pwField("rpw2", "Повтори пароль", "new-password", "rerr");
  const code = h("input", { class: "input", id: "rcode", autocomplete: "off", maxlength: 40 });
  const codeBox = h("div", { class: "form", hidden: role !== "teacher" }, h("label", { class: "label", for: "rcode" }, "Код викладача"), code,
    h("p", { class: "muted" }, "Код видає адміністратор курсу (див. README). Без нього обирай «Учень»."));
  const picker = h("div", { class: "avatars", role: "radiogroup", "aria-label": "Аватар" }, AVATARS.map((a) => h("label", { class: "avatar-opt" },
    h("input", { type: "radio", name: "avatar", value: a, checked: a === avatar, onchange: () => { avatar = a; } }), h("span", {}, a))));
  const roles = h("div", { class: "chips", role: "radiogroup", "aria-label": "Роль" }, [["student", "Учень"], ["teacher", "Викладач"]].map(([k, t]) => h("label", { class: "chip" },
    h("input", { type: "radio", name: "role", value: k, checked: role === k, onchange: () => { role = k; codeBox.hidden = k !== "teacher"; } }), h("span", {}, t))));
  const btn = h("button", { class: "btn btn--primary btn--lg", type: "submit" }, "Створити профіль");
  return h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true;
    const v = validateName(name.value);
    if (!v.ok) return showErr(err, v.error, name);
    const pv = validatePassword(pw.input.value);
    if (!pv.ok) return showErr(err, pv.error, pw.input);
    if (pw.input.value !== pw2.input.value) return showErr(err, "Паролі не збігаються", pw2.input);
    btn.disabled = true;
    const r = await registerUser({ name: name.value, avatar, password: pw.input.value, role, teacherCode: code.value });
    btn.disabled = false;
    if (r.ok) done(r.user); else showErr(err, r.error, role === "teacher" && /код/i.test(r.error) ? code : name);
  } },
    h("fieldset", { class: "settings" }, h("legend", { class: "settings__legend" }, "Я —"), roles),
    h("label", { class: "label", for: "rname" }, "Ім'я"), name, h("p", { class: "muted", id: "rhelp" }, "2–20 символів: літери, цифри, пробіл, _ . ' -"),
    pw.node, h("p", { class: "muted", id: "rpwhelp" }, `Мінімум ${MIN_PASSWORD} символів, літери й цифри.`), pw2.node, codeBox,
    h("fieldset", { class: "settings" }, h("legend", { class: "settings__legend" }, "Аватар"), picker), err, btn);
}

function draw() {
  if (getCurrentUser() && !qs.has("switch")) return done(getCurrentUser());
  const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Вхід або реєстрація" }, [["login", "Вхід"], ["register", "Реєстрація"]].map(([k, t]) =>
    h("button", { class: "tab", role: "tab", id: `tab-${k}`, type: "button", "aria-selected": String(tab === k), "aria-controls": "panel", tabindex: tab === k ? "0" : "-1",
      onclick: () => { tab = k; legacy = null; draw(); document.getElementById(`tab-${k}`).focus(); },
      onkeydown: (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { tab = tab === "login" ? "register" : "login"; legacy = null; draw(); document.getElementById(`tab-${tab}`).focus(); } } }, t)));
  app.replaceChildren(h("div", { class: "page-narrow page-narrow--sm" },
    h("h1", { class: "page-title" }, "Профіль"),
    h("p", { class: "muted" }, "Дані й хеш пароля зберігаються лише в цьому браузері. Пароль нікуди не передається, але й відновити його неможливо — запам'ятай його або зроби експорт у кабінеті."),
    tabs, h("div", { id: "panel", role: "tabpanel", "aria-labelledby": `tab-${tab}`, class: "card" }, tab === "login" ? loginPanel() : registerPanel()),
    h("p", {}, h("a", { href: "./index.html" }, "Продовжити як гість"), " — без XP та рейтингу.")));
}
draw();
