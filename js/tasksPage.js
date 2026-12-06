// Завдання від викладача (для учня): список, додавання за кодом, старт, оцінки.
import { h, icon, toast, formatDate } from "./dom.js";
import { initHeader } from "./header.js";
import { getProfile } from "./user.js";
import { allAssignmentsForStudent, importAssignment, getSubmissions, getGrades, gradeKey, importGrades, submissionFile } from "./teacherStore.js";
import { dateKey } from "./utils.js";

initHeader();
const app = document.getElementById("app");
const dl = (name, text) => { const a = h("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

function draw() {
  const { user, guest } = getProfile();
  const list = allAssignmentsForStudent();
  const subs = getSubmissions(), grades = getGrades();
  const codeIn = h("input", { class: "input", id: "code", autocomplete: "off", placeholder: "Встав код від викладача", "aria-describedby": "cerr" });
  const cerr = h("p", { class: "field-error", id: "cerr", role: "alert", hidden: true });
  const gfile = h("input", { type: "file", accept: "application/json,.json", class: "sr-only", id: "gf", onchange: async (e) => { const f = e.target.files[0]; e.target.value = ""; if (!f || f.size > 500000) return; const n = importGrades(await f.text()); toast(n ? `Оцінок додано: ${n}` : "У файлі немає оцінок", n ? "ok" : "bad"); draw(); } });

  const rows = list.map((a) => {
    const mine = user.history.find((x) => x.assignmentId === a.id);
    const sub = subs.find((s) => s.id === `${a.id}:${user.name.toLowerCase()}`);
    const g = grades[gradeKey(a.id, user.name)];
    const late = a.due && a.due < dateKey();
    return h("li", { class: "row" },
      h("div", { class: "row__main" }, h("strong", {}, a.title),
        h("span", { class: "muted" }, `${a.kind === "random" ? "Твій власний варіант" : "Однакові питання для всіх"} · ${a.count} пит.${a.timed ? " · таймер" : ""}${a.due ? ` · до ${a.due}` : ""}`),
        a.note ? h("span", { class: "muted" }, a.note) : null,
        g ? h("span", {}, h("span", { class: "grade", "aria-label": `Оцінка ${g.grade}` }, String(g.grade)), g.comment ? ` ${g.comment}` : "") : null),
      h("div", { class: "row__side" },
        mine ? [h("span", { class: "pill pill--ok" }, `Здано: ${mine.percentage}%`), sub ? h("button", { class: "btn btn--ghost btn--sm", type: "button", onclick: () => dl(`robota-${user.name}-${a.id}.json`, submissionFile(sub)) }, "Файл для викладача") : null]
          : late ? h("span", { class: "pill pill--soft" }, "Термін минув")
          : guest ? h("a", { class: "btn btn--primary btn--sm", href: "./login.html?next=tasks.html" }, "Увійти")
          : user.role === "teacher" ? h("span", { class: "muted" }, "Лише для учнів")
          : h("a", { class: "btn btn--primary btn--sm", href: `./quiz_page.html?mode=assignment&task=${encodeURIComponent(a.id)}` }, icon("play", 16), "Почати")));
  });

  app.replaceChildren(h("div", { class: "page-narrow" },
    h("h1", { class: "page-title" }, "Завдання ", h("strong", {}, "від викладача")),
    h("p", { class: "lead" }, "Тут з'являються завдання, які створив викладач на цьому пристрої або надіслав кодом. Одна спроба на завдання."),
    h("section", { class: "card" }, h("h2", { class: "section-title" }, "Додати завдання за кодом"),
      h("form", { class: "form", onsubmit: (e) => { e.preventDefault(); const a = importAssignment(codeIn.value); if (!a) { cerr.textContent = "Код не розпізнано. Скопіюй його повністю."; cerr.hidden = false; return; } toast(`Додано: ${a.title}`, "ok"); draw(); } },
        h("label", { class: "label", for: "code" }, "Код завдання"), codeIn, cerr, h("button", { class: "btn btn--primary", type: "submit" }, "Додати"))),
    list.length ? h("ul", { class: "rows" }, rows) : h("div", { class: "state" }, h("p", { class: "state__title" }, "Завдань поки немає"), h("p", {}, "Попроси викладача створити завдання або надіслати код.")),
    h("section", { class: "card" }, h("h2", { class: "section-title" }, "Оцінки з іншого пристрою"), h("p", { class: "muted" }, "Якщо викладач надіслав файл з оцінками — завантаж його тут."),
      gfile, h("label", { class: "btn btn--ghost", for: "gf", role: "button", tabindex: "0", onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); gfile.click(); } } }, "Завантажити файл оцінок"))));
}
draw();
