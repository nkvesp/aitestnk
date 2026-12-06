// Кабінет викладача: учні, завдання, перевірка та оцінки, власні питання, аналітика.
import { h, icon, confirmDialog, toast, formatDate, pluralQuestions, showLoadError } from "./dom.js";
import { loadQuizzes, resetQuizzes } from "./data.js";
import { initHeader } from "./header.js";
import { getCurrentUser, getStudents, calculateLevel, importProfile, teacherResetPassword, teacherDeleteStudent, exportStudent } from "./user.js";
import { computeStats, categoryAccuracy } from "./userLogic.js";
import * as T from "./teacherStore.js";
import { shuffle } from "./engine.js";
import { plural } from "./utils.js";

initHeader();
const app = document.getElementById("app");
const me = getCurrentUser();
let quizzes = [], tab = "students", sel = null, openSub = null, search = "";
let draft = { title: "", kind: "fixed", cats: new Set(), count: 10, ids: new Set(), topic: "", due: "", timed: false, note: "" };

const dl = (name, text, type = "application/json") => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
const qMap = () => { const m = new Map(); quizzes.forEach((q) => q.questions.forEach((it) => m.set(it.id, { ...it, topic: q.title }))); return m; };
const lastActive = (u) => (u.history.length ? u.history[u.history.length - 1].date : null);
const avg = (u) => (u.history.length ? Math.round(u.history.reduce((a, x) => a + x.percentage, 0) / u.history.length) : null);
const csvCell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }; // захист від CSV-ін'єкцій у Excel
const fileBtn = (id, label, accept, onFiles, multiple = false) => {
  const input = h("input", { type: "file", id, accept, multiple, class: "sr-only", onchange: async (e) => { const fs = [...e.target.files]; e.target.value = ""; await onFiles(fs); } });
  return [input, h("label", { class: "btn btn--ghost btn--sm", for: id, role: "button", tabindex: "0", onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } } }, label)];
};

// ───────── Учні ─────────
function studentsTab() {
  const students = getStudents().filter((u) => !search || u.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, "uk"));
  if (sel) return studentDetail(sel);
  const [fi, fl] = fileBtn("impst", "Імпорт профілю учня", "application/json,.json", async (fs) => {
    for (const f of fs) { if (f.size > 1_000_000) continue; const r = importProfile(await f.text(), { overwrite: true }); toast(r.ok ? `Додано: ${r.user.name}` : r.error, r.ok ? "ok" : "bad"); }
    draw();
  }, true);
  return h("div", { class: "form" },
    h("div", { class: "toolbar" }, h("label", { class: "sr-only", for: "ssearch" }, "Пошук учня"),
      h("input", { class: "input", id: "ssearch", type: "search", placeholder: "Пошук учня…", value: search, autocomplete: "off", oninput: (e) => { search = e.target.value.trim(); const p = e.target.selectionStart; draw(); const n = document.getElementById("ssearch"); n.focus(); n.setSelectionRange(p, p); } }), fi, fl),
    students.length ? h("ul", { class: "rows" }, students.map((u) => h("li", { class: "row" },
      h("div", { class: "row__main" }, h("strong", {}, `${u.avatar} ${u.name}`), h("span", { class: "muted" }, `Рівень ${calculateLevel(u.xp).level} · тестів ${u.history.length}${avg(u) != null ? ` · середній ${avg(u)}%` : ""}${lastActive(u) ? ` · остання активність ${formatDate(lastActive(u))}` : ""}`)),
      h("div", { class: "row__side" }, h("button", { class: "btn btn--primary btn--sm", type: "button", onclick: () => { sel = u.name; draw(); } }, "Деталі")))))
      : h("div", { class: "state" }, h("p", { class: "state__title" }, "Учнів не знайдено"), h("p", {}, "Учні з'являються тут після реєстрації на цьому пристрої. Профілі з інших пристроїв можна додати файлом експорту.")));
}

function studentDetail(name) {
  const u = getStudents().find((x) => x.name === name);
  if (!u) { sel = null; return studentsTab(); }
  const st = computeStats(u.history), qm = qMap();
  const weak = Object.entries(u.weak).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => ({ n, q: qm.get(id) })).filter((x) => x.q);
  const acc = categoryAccuracy(u.history);
  const subs = T.getSubmissions().filter((s) => s.student.toLowerCase() === u.name.toLowerCase());
  const pw = h("input", { class: "input", id: "npw", type: "text", autocomplete: "off", maxlength: 64, placeholder: "Новий пароль для учня" });
  return h("div", { class: "form" },
    h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { sel = null; draw(); } }, "← Усі учні"),
    h("h2", { class: "page-title" }, `${u.avatar} ${u.name}`),
    h("ul", { class: "facts" }, h("li", {}, "Рівень ", h("strong", {}, String(calculateLevel(u.xp).level))), h("li", {}, "XP ", h("strong", {}, String(u.xp))), h("li", {}, "Тестів ", h("strong", {}, String(st.total))), h("li", {}, "Середній ", h("strong", {}, `${st.average}%`)), h("li", {}, "Серія ", h("strong", {}, `${u.streak.count} ${plural(u.streak.count, ["день", "дні", "днів"])}`))),
    h("h3", { class: "subtitle" }, "Точність за темами"),
    acc.length ? h("div", { class: "form" }, acc.map((c) => bar(c.name, c.percent))) : h("p", { class: "muted" }, "Даних поки немає."),
    h("h3", { class: "subtitle" }, "Слабкі місця (повторні помилки)"),
    weak.length ? h("ul", { class: "q-list" }, weak.map((w) => h("li", {}, h("strong", {}, `×${w.n} `), w.q.question, h("span", { class: "muted" }, ` — ${w.q.topic}`)))) : h("p", { class: "muted" }, "Повторних помилок немає."),
    h("h3", { class: "subtitle" }, "Здані завдання"),
    subs.length ? h("ul", { class: "rows" }, subs.map((s) => { const g = T.getGrades()[T.gradeKey(s.assignmentId, s.student)]; return h("li", { class: "row" }, h("div", { class: "row__main" }, h("strong", {}, s.title), h("span", { class: "muted" }, `${s.correct}/${s.total} · ${s.percentage}% · ${formatDate(s.date)}`)), h("div", { class: "row__side" }, g?.grade ? h("span", { class: "grade" }, String(g.grade)) : h("span", { class: "pill pill--soft" }, "не перевірено"), h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { tab = "check"; openSub = s.id; draw(); } }, "Відкрити"))); })) : h("p", { class: "muted" }, "Завдань не здавав(ла)."),
    h("h3", { class: "subtitle" }, "Останні тести"),
    u.history.length ? h("ul", { class: "recent" }, u.history.slice(-8).reverse().map((r) => h("li", { class: "recent__item" }, h("span", {}, r.category), h("strong", {}, `${r.percentage}%`), h("span", { class: "muted" }, formatDate(r.date))))) : h("p", { class: "muted" }, "Історія порожня."),
    h("h3", { class: "subtitle" }, "Керування"),
    h("label", { class: "label", for: "npw" }, "Скинути пароль учня"), h("div", { class: "pw" }, pw, h("button", { class: "btn btn--ghost", type: "button", onclick: async () => { const r = await teacherResetPassword(u.name, pw.value); toast(r.ok ? "Пароль змінено. Передай його учню" : r.error, r.ok ? "ok" : "bad"); if (r.ok) pw.value = ""; } }, "Скинути")),
    h("div", { class: "result__actions" },
      h("button", { class: "btn btn--ghost", type: "button", onclick: () => dl(`itest-${u.name}.json`, exportStudent(u.name) || "{}") }, "Експорт профілю"),
      h("button", { class: "btn btn--danger", type: "button", onclick: async () => { if (await confirmDialog({ title: `Видалити учня «${u.name}»?`, text: "Профіль, історію й XP буде видалено з цього пристрою.", ok: "Видалити", danger: true })) { teacherDeleteStudent(u.name); sel = null; draw(); } } }, icon("trash", 18), "Видалити учня")));
}
const bar = (label, pct) => h("div", { class: "bar" }, h("span", {}, label), h("div", { class: "meter", role: "img", "aria-label": `${label}: ${pct}%` }, h("span", { class: "meter__fill", style: `width:${pct}%` })), h("span", { class: "bar__val" }, `${pct}%`));

// ───────── Завдання ─────────
function assignmentsTab() {
  const list = T.getAssignments().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const students = getStudents(), subs = T.getSubmissions();
  const err = h("p", { class: "field-error", role: "alert", hidden: true });
  const topicSel = h("select", { class: "input", id: "dtopic", onchange: (e) => { draft.topic = e.target.value; draw(); } }, h("option", { value: "" }, "— обери тему —"), quizzes.map((q) => h("option", { value: q.id, selected: draft.topic === q.id }, `${q.title} (${q.questions.length})`)));
  const tq = quizzes.find((q) => q.id === draft.topic);
  const fixedUI = h("div", { class: "form" },
    h("label", { class: "label", for: "dtopic" }, "Тема для вибору питань"), topicSel,
    tq ? h("div", { class: "result__actions" },
      h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { shuffle(tq.questions.filter((x) => !draft.ids.has(x.id))).slice(0, 5).forEach((x) => draft.ids.add(x.id)); draw(); } }, "🎲 +5 випадкових"),
      h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { tq.questions.forEach((x) => draft.ids.delete(x.id)); draw(); } }, "Зняти вибір теми")) : null,
    tq ? h("ul", { class: "q-list", style: "max-height:18rem;overflow:auto" }, tq.questions.map((x) => h("li", {}, h("label", { class: "switch switch--inline" }, h("input", { type: "checkbox", checked: draft.ids.has(x.id), onchange: (e) => { e.target.checked ? draft.ids.add(x.id) : draft.ids.delete(x.id); document.getElementById("dcount").textContent = pluralQuestions(draft.ids.size); } }), h("span", { class: "switch__track" }), h("span", {}, x.question))))) : null,
    h("p", { class: "muted" }, "Обрано: ", h("strong", { id: "dcount" }, pluralQuestions(draft.ids.size))));
  const randUI = h("div", { class: "form" },
    h("fieldset", { class: "settings" }, h("legend", { class: "settings__legend" }, "Теми для пулу"), h("div", { class: "chips" }, quizzes.map((q) => h("label", { class: "chip" }, h("input", { type: "checkbox", checked: draft.cats.has(q.id), onchange: (e) => { e.target.checked ? draft.cats.add(q.id) : draft.cats.delete(q.id); } }), h("span", {}, q.title))))),
    h("label", { class: "label", for: "dn" }, "Питань у варіанті: ", h("span", { id: "dnv" }, String(draft.count))),
    h("input", { class: "range", id: "dn", type: "range", min: 3, max: 30, value: draft.count, oninput: (e) => { draft.count = +e.target.value; document.getElementById("dnv").textContent = draft.count; } }),
    h("p", { class: "muted" }, "Кожен учень отримає власний набір питань із пулу — списати неможливо, а повторний вхід варіант не змінює."));
  const title = h("input", { class: "input", id: "dtitle", maxlength: 60, value: draft.title, oninput: (e) => { draft.title = e.target.value; } });
  const form = h("form", { class: "card", novalidate: true, onsubmit: (e) => {
    e.preventDefault(); err.hidden = true;
    if (!draft.title.trim()) { err.textContent = "Вкажи назву завдання"; err.hidden = false; return title.focus(); }
    if (draft.kind === "fixed" && !draft.ids.size) { err.textContent = "Обери хоча б одне питання"; err.hidden = false; return; }
    if (draft.kind === "random" && !draft.cats.size) { err.textContent = "Обери хоча б одну тему"; err.hidden = false; return; }
    const a = T.saveAssignment({ title: draft.title, kind: draft.kind, ids: [...draft.ids], cats: [...draft.cats], count: draft.count, due: draft.due || null, timed: draft.timed, note: draft.note, author: me.name });
    if (!a) { err.textContent = "Не вдалося створити завдання"; err.hidden = false; return; }
    draft = { ...draft, title: "", ids: new Set(), cats: new Set(), note: "" }; toast("Завдання створено", "ok"); draw();
  } },
    h("h2", { class: "section-title" }, "Нове завдання"),
    h("label", { class: "label", for: "dtitle" }, "Назва"), title,
    h("fieldset", { class: "settings" }, h("legend", { class: "settings__legend" }, "Тип"), h("div", { class: "chips", role: "radiogroup", "aria-label": "Тип завдання" }, [["fixed", "Конкретні питання"], ["random", "Випадковий варіант"]].map(([k, t]) => h("label", { class: "chip" }, h("input", { type: "radio", name: "kind", value: k, checked: draft.kind === k, onchange: () => { draft.kind = k; draw(); document.querySelector(`input[name=kind][value=${k}]`)?.focus(); } }), h("span", {}, t))))),
    draft.kind === "fixed" ? fixedUI : randUI,
    h("label", { class: "label", for: "ddue" }, "Крайній термін (необов'язково)"), h("input", { class: "input", id: "ddue", type: "date", value: draft.due, onchange: (e) => { draft.due = e.target.value; } }),
    h("label", { class: "label", for: "dnote" }, "Коментар для учнів"), h("input", { class: "input", id: "dnote", maxlength: 200, value: draft.note, oninput: (e) => { draft.note = e.target.value; } }),
    h("label", { class: "switch switch--inline" }, h("input", { type: "checkbox", checked: draft.timed, onchange: (e) => { draft.timed = e.target.checked; } }), h("span", { class: "switch__track" }), h("span", {}, "Таймер 30 с на питання")),
    err, h("button", { class: "btn btn--primary btn--lg", type: "submit" }, "Створити завдання"));

  const rows = list.map((a) => {
    const done = subs.filter((s) => s.assignmentId === a.id), missing = students.filter((u) => !done.some((s) => s.student.toLowerCase() === u.name.toLowerCase()));
    return h("li", { class: "row" },
      h("div", { class: "row__main" }, h("strong", {}, a.title), h("span", { class: "muted" }, `${a.kind === "random" ? "Випадковий варіант" : "Конкретні питання"} · ${a.count} пит.${a.due ? ` · до ${a.due}` : ""} · здали ${done.length}${students.length ? ` з ${students.length}` : ""}`),
        missing.length && students.length ? h("span", { class: "muted" }, `Не здали: ${missing.map((u) => u.name).join(", ")}`) : null),
      h("div", { class: "row__side" },
        h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: async () => { const code = T.encodeAssignment(a); try { await navigator.clipboard.writeText(code); toast("Код скопійовано — надішли його учням", "ok"); } catch { window.prompt("Скопіюй код завдання:", code); } } }, icon("copy", 16), "Код"),
        h("button", { class: "btn btn--danger btn--sm", type: "button", "aria-label": `Видалити завдання ${a.title}`, onclick: async () => { if (await confirmDialog({ title: "Видалити завдання?", text: "Здані роботи збережуться, але учні більше не зможуть його розпочати.", ok: "Видалити", danger: true })) { T.removeAssignment(a.id); draw(); } } }, icon("trash", 16))));
  });
  return h("div", { class: "form" }, form, h("h2", { class: "section-title" }, "Створені завдання"), rows.length ? h("ul", { class: "rows" }, rows) : h("p", { class: "muted" }, "Завдань ще немає."));
}

// ───────── Перевірка ─────────
function checkTab() {
  const subs = T.getSubmissions(), grades = T.getGrades();
  const [fi, fl] = fileBtn("impsub", "Імпорт робіт (файли учнів)", "application/json,.json", async (fs) => {
    let n = 0, bad = 0; for (const f of fs) { if (f.size > 500000) { bad++; continue; } const s = T.parseSubmissionFile(await f.text()); if (s && T.saveSubmission(s)) n++; else bad++; }
    toast(`Додано робіт: ${n}${bad ? `, пропущено: ${bad}` : ""}`, bad && !n ? "bad" : "ok"); draw();
  }, true);
  const exp = h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { const rows = Object.entries(grades).filter(([, g]) => g.grade).map(([k, g]) => ({ assignmentId: k.split(":")[0], student: subs.find((s) => s.id === k)?.student || k.split(":").slice(1).join(":"), ...g })); if (!rows.length) return toast("Оцінок ще немає", "bad"); dl("itest-grades.json", T.gradesFile(rows)); } }, "Експорт оцінок");
  if (openSub) { const s = subs.find((x) => x.id === openSub); if (s) return submissionDetail(s, grades[s.id]); openSub = null; }
  const sorted = [...subs].sort((a, b) => (!!grades[a.id]?.grade - !!grades[b.id]?.grade) || b.date.localeCompare(a.date));
  return h("div", { class: "form" }, h("div", { class: "toolbar" }, h("p", { class: "muted" }, `Робіт: ${subs.length}, не перевірено: ${subs.filter((s) => !grades[s.id]?.grade).length}`), h("div", { class: "row__side" }, fi, fl, exp)),
    sorted.length ? h("ul", { class: "rows" }, sorted.map((s) => { const g = grades[s.id]; return h("li", { class: "row" },
      h("div", { class: "row__main" }, h("strong", {}, `${s.avatar} ${s.student}`), h("span", { class: "muted" }, `${s.title} · ${s.correct}/${s.total} (${s.percentage}%) · ${formatDate(s.date)}`)),
      h("div", { class: "row__side" }, g?.grade ? h("span", { class: "grade", "aria-label": `Оцінка ${g.grade}` }, String(g.grade)) : h("span", { class: "pill" }, "нова"), h("button", { class: "btn btn--primary btn--sm", type: "button", onclick: () => { openSub = s.id; draw(); } }, g?.grade ? "Переглянути" : "Перевірити"))); }))
      : h("div", { class: "state" }, h("p", { class: "state__title" }, "Робіт поки немає"), h("p", {}, "Роботи з'являються тут, коли учні здають завдання на цьому пристрої, або імпортуй файли, які вони надішлють.")));
}
function submissionDetail(s, g) {
  const sug = T.suggestGrade(s.percentage);
  const sel2 = h("select", { class: "input", id: "gsel" }, h("option", { value: "" }, "— без оцінки —"), Array.from({ length: 12 }, (_, i) => 12 - i).map((n) => h("option", { value: n, selected: (g?.grade || null) === n }, `${n}${n === sug ? " (за відсотком)" : ""}`)));
  const com = h("textarea", { class: "input", id: "gcom", maxlength: 500, placeholder: "Коментар для учня" }, g?.comment || "");
  return h("div", { class: "form" },
    h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => { openSub = null; draw(); } }, "← До списку"),
    h("h2", { class: "page-title" }, `${s.avatar} ${s.student}`), h("p", { class: "muted" }, `${s.title} · ${s.correct} з ${s.total} (${s.percentage}%)${s.durationSec ? ` · ${s.durationSec} с` : ""} · ${formatDate(s.date)}`),
    h("h3", { class: "subtitle" }, s.mistakes.length ? `Помилки (${s.mistakes.length})` : "Помилок немає"),
    s.mistakes.length ? h("ol", { class: "review__list" }, s.mistakes.map((m) => h("li", { class: "review__item" }, h("p", { class: "review__q" }, m.question),
      h("p", { class: "review__row is-bad" }, icon("cross", 18), h("span", {}, m.picked == null ? "Без відповіді" : `Відповідь учня: ${m.picked}`)), h("p", { class: "review__row is-ok" }, icon("check", 18), h("span", {}, `Правильно: ${m.answer}`))))) : null,
    h("h3", { class: "subtitle" }, "Оцінка"), h("label", { class: "label", for: "gsel" }, "Оцінка (1–12)"), sel2, h("label", { class: "label", for: "gcom" }, "Коментар"), com,
    h("div", { class: "result__actions" },
      h("button", { class: "btn btn--ghost", type: "button", onclick: () => { sel2.value = String(sug); } }, `Запропонувати: ${sug}`),
      h("button", { class: "btn btn--primary", type: "button", onclick: () => { T.setGrade(s.assignmentId, s.student, sel2.value, com.value, me.name); toast("Оцінку збережено", "ok"); openSub = null; draw(); } }, "Зберегти оцінку"),
      h("button", { class: "btn btn--danger", type: "button", onclick: async () => { if (await confirmDialog({ title: "Видалити роботу?", text: "Учень зможе здати це завдання знову лише якщо очистить історію.", ok: "Видалити", danger: true })) { T.removeSubmission(s.id); openSub = null; draw(); } } }, icon("trash", 18), "Видалити")));
}

// ───────── Власні питання ─────────
function questionsTab() {
  const list = T.getCustomQuestions(), topics = [...new Set(list.map((q) => q.topic))];
  const err = h("p", { class: "field-error", role: "alert", hidden: true });
  const topic = h("input", { class: "input", id: "qt", list: "qtl", maxlength: 30, placeholder: "Від викладача" });
  const text = h("textarea", { class: "input", id: "qq", maxlength: 300 });
  const opts = [0, 1, 2, 3].map((i) => h("input", { class: "input", "aria-label": `Варіант ${"ABCD"[i]}`, maxlength: 160, placeholder: `Варіант ${"ABCD"[i]}${i < 2 ? " (обов'язково)" : ""}` }));
  const right = h("div", { class: "chips", role: "radiogroup", "aria-label": "Правильна відповідь" }, [0, 1, 2, 3].map((i) => h("label", { class: "chip" }, h("input", { type: "radio", name: "right", value: i, checked: i === 0 }), h("span", {}, "ABCD"[i]))));
  const form = h("form", { class: "card", novalidate: true, onsubmit: (e) => {
    e.preventDefault(); err.hidden = true;
    const o = opts.map((x) => x.value.trim()), idx = +(document.querySelector("input[name=right]:checked")?.value ?? 0);
    const options = o.filter(Boolean);
    if (!text.value.trim()) { err.textContent = "Введи текст питання"; err.hidden = false; return text.focus(); }
    if (options.length < 2) { err.textContent = "Потрібно щонайменше два варіанти"; err.hidden = false; return; }
    if (!o[idx]) { err.textContent = "Правильна відповідь вказує на порожній варіант"; err.hidden = false; return; }
    if (new Set(options).size !== options.length) { err.textContent = "Варіанти не повинні повторюватись"; err.hidden = false; return; }
    if (!T.addCustomQuestion({ topic: topic.value, question: text.value, options, answer: o[idx] })) { err.textContent = "Не вдалося додати питання"; err.hidden = false; return; }
    resetQuizzes(); toast("Питання додано", "ok"); loadQuizzes().then((q) => { quizzes = q; draw(); });
  } },
    h("h2", { class: "section-title" }, "Нове питання"),
    h("label", { class: "label", for: "qt" }, "Тема"), topic, h("datalist", { id: "qtl" }, topics.map((t) => h("option", { value: t }))),
    h("label", { class: "label", for: "qq" }, "Питання"), text, h("div", { class: "opts-edit" }, opts), h("p", { class: "label" }, "Правильна відповідь"), right, err,
    h("button", { class: "btn btn--primary", type: "submit" }, "Додати питання"));
  return h("div", { class: "form" }, form, h("p", { class: "muted" }, "Власні теми з'являються на головній сторінці, у рандомайзері та в завданнях цього пристрою."),
    list.length ? h("ul", { class: "rows" }, list.map((q) => h("li", { class: "row" }, h("div", { class: "row__main" }, h("strong", {}, q.question), h("span", { class: "muted" }, `${q.topic} · правильно: ${q.answer}`)),
      h("div", { class: "row__side" }, h("button", { class: "btn btn--danger btn--sm", type: "button", "aria-label": "Видалити питання", onclick: async () => { if (await confirmDialog({ title: "Видалити питання?", ok: "Видалити", danger: true })) { T.removeCustomQuestion(q.id); resetQuizzes(); quizzes = await loadQuizzes(); draw(); } } }, icon("trash", 16)))))) : h("p", { class: "muted" }, "Власних питань поки немає."));
}

// ───────── Аналітика ─────────
function analyticsTab() {
  const students = getStudents(), subs = T.getSubmissions(), qm = qMap();
  if (!students.length && !subs.length) return h("div", { class: "state" }, h("p", { class: "state__title" }, "Даних для аналізу ще немає"), h("p", {}, "Після перших тестів учнів тут з'являться підсумки по класу."));
  const all = students.flatMap((u) => u.history), acc = categoryAccuracy(all);
  const hard = new Map();
  students.forEach((u) => Object.entries(u.weak).forEach(([id, n]) => hard.set(id, (hard.get(id) || 0) + n)));
  subs.forEach((s) => s.mistakes.forEach((m) => hard.set(m.id, (hard.get(m.id) || 0) + 1)));
  const top = [...hard.entries()].map(([id, n]) => ({ n, q: qm.get(id) })).filter((x) => x.q).sort((a, b) => b.n - a.n).slice(0, 10);
  const lead = [...students].sort((a, b) => b.xp - a.xp).slice(0, 5);
  const classAvg = all.length ? Math.round(all.reduce((a, x) => a + x.percentage, 0) / all.length) : null;
  const csv = () => {
    const lines = [["Учень", "Рівень", "XP", "Тестів", "Середній %", "Остання активність"].map(csvCell).join(";")];
    students.forEach((u) => lines.push([u.name, calculateLevel(u.xp).level, u.xp, u.history.length, avg(u) ?? "", lastActive(u) ? new Date(lastActive(u)).toLocaleString("uk-UA") : ""].map(csvCell).join(";")));
    lines.push("", ["Завдання", "Учень", "Правильно", "Всього", "%", "Оцінка", "Дата"].map(csvCell).join(";"));
    subs.forEach((s) => lines.push([s.title, s.student, s.correct, s.total, s.percentage, T.getGrades()[s.id]?.grade ?? "", new Date(s.date).toLocaleString("uk-UA")].map(csvCell).join(";")));
    dl("itest-class.csv", "﻿" + lines.join("\n"), "text/csv;charset=utf-8");
  };
  return h("div", { class: "form" },
    h("ul", { class: "facts" }, h("li", {}, "Учнів ", h("strong", {}, String(students.length))), h("li", {}, "Тестів ", h("strong", {}, String(all.length))), h("li", {}, "Середній по класу ", h("strong", {}, classAvg != null ? `${classAvg}%` : "—")), h("li", {}, "Робіт здано ", h("strong", {}, String(subs.length)))),
    h("h3", { class: "subtitle" }, "Точність за темами (весь клас)"), acc.length ? h("div", { class: "form" }, acc.map((c) => bar(c.name, c.percent))) : h("p", { class: "muted" }, "Немає даних."),
    h("h3", { class: "subtitle" }, "Найскладніші питання"), top.length ? h("ol", { class: "q-list" }, top.map((t) => h("li", {}, h("strong", {}, `×${t.n} `), t.q.question, h("span", { class: "muted" }, ` — ${t.q.topic}`)))) : h("p", { class: "muted" }, "Помилок поки не накопичилось."),
    h("h3", { class: "subtitle" }, "Лідери за XP"), lead.length ? h("ol", { class: "q-list" }, lead.map((u) => h("li", {}, `${u.avatar} ${u.name} — ${u.xp} XP`))) : null,
    h("div", { class: "result__actions" }, h("button", { class: "btn btn--primary", type: "button", onclick: csv }, "Експорт у CSV (Excel)")));
}

const TABS = [["students", "Учні"], ["assign", "Завдання"], ["check", "Перевірка"], ["questions", "Питання"], ["stats", "Аналітика"]];
function draw() {
  const body = { students: studentsTab, assign: assignmentsTab, check: checkTab, questions: questionsTab, stats: analyticsTab }[tab]();
  const pending = T.getSubmissions().filter((s) => !T.getGrades()[s.id]?.grade).length;
  app.replaceChildren(h("div", { class: "page-narrow page-narrow--wide" },
    h("h1", { class: "page-title" }, "Кабінет ", h("strong", {}, "викладача")),
    h("div", { class: "tabs", role: "tablist", "aria-label": "Розділи кабінету" }, TABS.map(([k, t]) => h("button", { class: "tab", role: "tab", id: `tt-${k}`, type: "button", "aria-selected": String(tab === k), "aria-controls": "tpanel", onclick: () => { tab = k; sel = null; openSub = null; draw(); document.getElementById(`tt-${k}`)?.focus(); } }, t, k === "check" && pending ? h("span", { class: "pill", style: "margin-left:.4rem" }, String(pending)) : null))),
    h("div", { id: "tpanel", role: "tabpanel", "aria-labelledby": `tt-${tab}`, class: "card" }, body)));
}

(async () => {
  if (!me || me.role !== "teacher") {
    app.replaceChildren(h("div", { class: "state" }, icon("alert", 32), h("p", { class: "state__title" }, "Лише для викладачів"), h("p", {}, "Увійди з профілем викладача або створи його, ввівши код викладача під час реєстрації."),
      h("div", { class: "result__actions" }, h("a", { class: "btn btn--primary", href: "./login.html?next=teacher.html&switch=1" }, "Увійти"), h("a", { class: "btn btn--ghost", href: "./login.html?tab=register&next=teacher.html&switch=1" }, "Реєстрація"))));
    return;
  }
  try { quizzes = await loadQuizzes(); } catch (e) { console.error(e); return showLoadError(app, () => location.reload()); }
  draw();
})();
