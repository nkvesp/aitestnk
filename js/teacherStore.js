// Спільні дані викладача на цьому пристрої: завдання, здані роботи, оцінки, власні питання.
// Усе санітизується під час читання (дані можуть прийти з файлу/коду завдання).
import { store } from "./storage.js";
import { clamp } from "./utils.js";
import { seededRng, shuffle } from "./engine.js";

const str = (v, max) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max);
const int = (v, a, b, d = 0) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? clamp(n, a, b) : d; };
const uid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const ID = /^[\w.-]{1,40}$/;

// ── Власні питання ──
export function cleanQuestion(q) {
  if (!q || typeof q !== "object") return null;
  const options = (Array.isArray(q.options) ? q.options : []).map((o) => str(o, 160)).filter(Boolean).slice(0, 6);
  const question = str(q.question, 300), answer = str(q.answer, 160);
  if (!question || options.length < 2 || new Set(options).size !== options.length || !options.includes(answer)) return null;
  return { id: ID.test(q.id) ? q.id : uid("tq"), topic: str(q.topic, 30) || "Від викладача", question, options, answer };
}
export const getCustomQuestions = () => (store.get("t:custom", []) || []).map(cleanQuestion).filter(Boolean);
export function addCustomQuestion(q) {
  const c = cleanQuestion({ ...q, id: undefined });
  if (!c) return null;
  store.set("t:custom", [...getCustomQuestions(), c]); return c;
}
export const removeCustomQuestion = (id) => store.set("t:custom", getCustomQuestions().filter((q) => q.id !== id));

// ── Завдання ──
// kind: "fixed" (конкретні питання) | "random" (кожен учень отримує свій варіант із пулу тем)
export function cleanAssignment(a) {
  if (!a || typeof a !== "object" || !ID.test(a.id)) return null;
  const kind = a.kind === "random" ? "random" : "fixed";
  const out = { id: a.id, title: str(a.title, 60) || "Завдання", kind, createdAt: new Date(a.createdAt || Date.now()).toISOString(), due: /^\d{4}-\d{2}-\d{2}$/.test(a.due || "") ? a.due : null, timed: a.timed === true, author: str(a.author, 20), note: str(a.note, 200) };
  if (Number.isNaN(Date.parse(out.createdAt))) return null;
  if (kind === "fixed") { out.ids = (Array.isArray(a.ids) ? a.ids : []).filter((x) => typeof x === "string" && ID.test(x)).slice(0, 50); if (!out.ids.length) return null; out.count = out.ids.length; }
  else { out.cats = (Array.isArray(a.cats) ? a.cats : []).filter((x) => typeof x === "string" && ID.test(x)).slice(0, 20); if (!out.cats.length) return null; out.count = int(a.count, 3, 30, 10); }
  return out;
}
export const getAssignments = () => (store.get("t:assignments", []) || []).map(cleanAssignment).filter(Boolean);
export function saveAssignment(a) {
  const c = cleanAssignment({ ...a, id: a.id || uid("a"), createdAt: a.createdAt || Date.now() });
  if (!c) return null;
  store.set("t:assignments", [...getAssignments().filter((x) => x.id !== c.id), c]); return c;
}
export function removeAssignment(id) { store.set("t:assignments", getAssignments().filter((x) => x.id !== id)); }

// Код завдання для учня (текст, який можна надіслати в чат): base64url від JSON
export function encodeAssignment(a) { const j = JSON.stringify(a); return btoa(unescape(encodeURIComponent(j))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export function decodeAssignment(code) {
  try { const b = String(code).trim().replace(/-/g, "+").replace(/_/g, "/"); return cleanAssignment(JSON.parse(decodeURIComponent(escape(atob(b + "=".repeat((4 - (b.length % 4)) % 4)))))); } catch { return null; }
}
// Завдання, додані учнем за кодом (на цьому пристрої)
export const getImportedAssignments = () => (store.get("t:imported", []) || []).map(cleanAssignment).filter(Boolean);
export function importAssignment(code) {
  const a = decodeAssignment(code);
  if (!a) return null;
  store.set("t:imported", [...getImportedAssignments().filter((x) => x.id !== a.id), a]); return a;
}
export function allAssignmentsForStudent() {
  const m = new Map(); [...getImportedAssignments(), ...getAssignments()].forEach((a) => m.set(a.id, a)); return [...m.values()].sort((x, y) => y.createdAt.localeCompare(x.createdAt));
}

// Побудова питань завдання. Для "random" варіант детермінований: seed = id завдання + ім'я учня,
// тому кожен учень має свій набір, але перезавантаження/повторний вхід його не змінює (не можна «перекинути» варіант).
export function questionsForAssignment(a, quizzes, student) {
  const all = quizzes.flatMap((q) => q.questions.map((it) => ({ q: it, cat: q.id })));
  if (a.kind === "fixed") { const byId = new Map(all.map((x) => [x.q.id, x])); return a.ids.map((id) => byId.get(id)).filter(Boolean); }
  const pool = all.filter((x) => a.cats.includes(x.cat));
  return shuffle(pool, seededRng(`${a.id}:${String(student).toLowerCase()}`)).slice(0, a.count);
}

// ── Здані роботи та оцінки ──
export function cleanSubmission(s) {
  if (!s || typeof s !== "object" || !ID.test(s.assignmentId)) return null;
  if (!(Number(s.total) >= 1)) return null;
  const total = int(s.total, 1, 100, 1);
  const date = new Date(s.date); if (Number.isNaN(date.getTime())) return null;
  const correct = int(s.correct, 0, total, 0);
  return {
    id: `${s.assignmentId}:${str(s.student, 20).toLowerCase()}`, assignmentId: s.assignmentId, title: str(s.title, 60), student: str(s.student, 20), avatar: str(s.avatar, 4),
    correct, total, percentage: Math.round((correct / total) * 100), durationSec: s.durationSec == null ? null : int(s.durationSec, 0, 86400, null), date: date.toISOString(),
    mistakes: (Array.isArray(s.mistakes) ? s.mistakes : []).slice(0, 100).map((m) => ({ id: str(m?.id, 40), question: str(m?.question, 300), picked: m?.picked == null ? null : str(m.picked, 160), answer: str(m?.answer, 160) })),
  };
}
export const getSubmissions = () => (store.get("t:subs", []) || []).map(cleanSubmission).filter(Boolean);
// Одна робота на учня на завдання (id = завдання:учень): новіша замінює старішу
export function saveSubmission(s) {
  const c = cleanSubmission(s); if (!c || !c.student) return null;
  store.set("t:subs", [...getSubmissions().filter((x) => x.id !== c.id), c]); return c;
}
export const removeSubmission = (id) => store.set("t:subs", getSubmissions().filter((x) => x.id !== id));
export const submissionFile = (s) => JSON.stringify({ kind: "itest-submission", version: 1, submission: s }, null, 2);
export function parseSubmissionFile(text) {
  try { if (text.length > 500_000) return null; const j = JSON.parse(text); return j?.kind === "itest-submission" ? cleanSubmission(j.submission) : null; } catch { return null; }
}

export const gradeKey = (assignmentId, student) => `${assignmentId}:${String(student).toLowerCase()}`;
function cleanGrade(g) { return g && typeof g === "object" ? { grade: int(g.grade, 1, 12, 0) || null, comment: str(g.comment, 500), at: g.at ? new Date(g.at).toISOString() : null, by: str(g.by, 20) } : null; }
export function getGrades() { const raw = store.get("t:grades", {}) || {}, out = Object.create(null); for (const [k, v] of Object.entries(raw)) { const g = cleanGrade(v); if (g && ID.test(k.split(":")[0])) out[k] = g; } return out; }
export function setGrade(assignmentId, student, grade, comment, by) {
  const g = getGrades(); g[gradeKey(assignmentId, student)] = cleanGrade({ grade, comment, at: new Date().toISOString(), by });
  store.set("t:grades", { ...g }); return g[gradeKey(assignmentId, student)];
}
export const gradesFile = (rows) => JSON.stringify({ kind: "itest-grades", version: 1, grades: rows }, null, 2);
export function importGrades(text) {
  try { const j = JSON.parse(text); if (j?.kind !== "itest-grades" || !Array.isArray(j.grades)) return 0; let n = 0; const g = getGrades();
    for (const r of j.grades.slice(0, 500)) { const c = cleanGrade(r); if (c && ID.test(r.assignmentId) && r.student) { g[gradeKey(r.assignmentId, r.student)] = c; n++; } }
    store.set("t:grades", { ...g }); return n; } catch { return 0; }
}

// Оцінка 1–12 за відсотком (шкала України)
export const suggestGrade = (percent) => clamp(Math.max(1, Math.ceil((percent / 100) * 12)), 1, 12);
