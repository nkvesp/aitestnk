// Нормалізація та валідація питань з js/questions-data.js (window.ITEST_DATA).
// Невалідні питання відкидаються з попередженням у консолі.
import { getCustomQuestions } from "./teacherStore.js";
let cache = null;

export function resetQuizzes() { cache = null; }

export async function loadQuizzes() {
  if (cache) return cache;
  const raw = window.ITEST_DATA;
  if (!raw || !Array.isArray(raw.quizzes)) throw new Error("Не знайдено window.ITEST_DATA (js/questions-data.js не підключено)");

  const quizzes = raw.quizzes
    .map((q) => {
      const id = String(q.title).trim().toLowerCase();
      const questions = (q.questions || [])
        .map((item, i) => ({ id: `${id}-${i}`, question: String(item.question).trim(), options: (item.options || []).map(String), answer: String(item.answer) }))
        .filter((item) => {
          const ok = item.question && item.options.length >= 2 && new Set(item.options).size === item.options.length && item.options.includes(item.answer);
          if (!ok) console.warn("[data] Питання пропущено як невалідне:", item.id);
          return ok;
        });
      return { id, title: String(q.title).trim(), icon: q.icon, questions };
    })
    .filter((q) => q.questions.length > 0);

  // Власні питання викладача → окремі теми (id починається з «t-»)
  const custom = new Map();
  for (const q of getCustomQuestions()) { if (!custom.has(q.topic)) custom.set(q.topic, []); custom.get(q.topic).push({ id: q.id, question: q.question, options: q.options, answer: q.answer }); }
  for (const [topic, questions] of custom) quizzes.push({ id: "t-" + topic.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 24), title: topic, icon: "./assets/images/icon-cards.svg", questions, custom: true });

  if (!quizzes.length) throw new Error("Немає жодного валідного питання");
  cache = quizzes;
  return quizzes;
}
