// Чиста логіка тесту — без DOM. Її можна тестувати у Node (див. tests/engine.test.mjs).
export const TIME_PER_QUESTION = 30; // секунд
export const COUNT_OPTIONS = [5, 10, 15, 20];

export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// «Усі вищезазначені» не можна перемішувати — інакше питання втрачає сенс. Такі варіанти завжди останні.
const PINNED = /вище/i;
export function shuffleOptions(options, rng = Math.random) {
  const pinned = options.filter((o) => PINNED.test(o));
  const free = options.filter((o) => !PINNED.test(o));
  return [...shuffle(free, rng), ...pinned];
}

function makeItem(q, cat, rng) {
  return {
    id: q.id, cat, question: q.question, options: shuffleOptions(q.options, rng), answer: q.answer,
    picked: null, checked: false, correct: false, timedOut: false, spentMs: 0, deadline: null,
  };
}

export function buildSession({ quiz, count, timed, rng = Math.random, now = Date.now() }) {
  const n = Math.max(1, Math.min(count, quiz.questions.length));
  const items = shuffle(quiz.questions, rng).slice(0, n).map((q) => makeItem(q, quiz.id, rng));
  return { v: 1, mode: "quiz", category: quiz.id, title: quiz.title, icon: quiz.icon, timed: !!timed, startedAt: now, current: 0, items };
}

// ---- Daily Challenge: однакові питання для всіх протягом доби (детермінований генератор від дати) ----
export function seededRng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDailySession({ quizzes, day, count = 5, now = Date.now() }) {
  const rng = seededRng(`itest-daily-${day}`);
  const cats = shuffle(quizzes.filter((q) => q.questions.length), rng);
  const pools = cats.map((q) => shuffle(q.questions, rng));
  const picked = [];
  // по колу беремо по одному питанню з різних тем → «мікс»
  while (picked.length < count && pools.some((p) => p.length)) {
    for (let i = 0; i < cats.length && picked.length < count; i++) {
      const q = pools[i].pop();
      if (q) picked.push({ q, cat: cats[i].id });
    }
  }
  const items = picked.map(({ q, cat }) => makeItem(q, cat, rng));
  return { v: 1, mode: "daily", day, category: "daily", title: "Daily Challenge", icon: "./assets/images/icon-daily.svg", timed: false, startedAt: now, current: 0, items };
}

// Довільний набір питань (режим «Робота над помилками», «Мікс»): items = [{ q, cat }]
export function buildCustomSession({ mode, title, icon, items, timed = false, rng = Math.random, now = Date.now() }) {
  const list = shuffle(items, rng).map(({ q, cat }) => makeItem(q, cat, rng));
  return { v: 1, mode, category: mode, title, icon, timed: !!timed, startedAt: now, current: 0, items: list };
}

export function isValidSession(s) {
  return !!s && s.v === 1 && Array.isArray(s.items) && s.items.length > 0 &&
    Number.isInteger(s.current) && s.current >= 0 && s.current < s.items.length &&
    s.items.every((it) => it && Array.isArray(it.options) && it.options.includes(it.answer));
}

export const currentItem = (s) => s.items[s.current];

export function selectOption(s, index) {
  const it = currentItem(s);
  if (it.checked || index < 0 || index >= it.options.length) return false;
  it.picked = index;
  return true;
}

// Повертає "empty", якщо відповідь не обрана (і це не таймаут); інакше "correct" | "wrong" | "timeout".
export function checkCurrent(s, { timeout = false, spentMs = 0 } = {}) {
  const it = currentItem(s);
  if (it.checked) return it.correct ? "correct" : it.timedOut ? "timeout" : "wrong";
  if (it.picked === null && !timeout) return "empty";
  it.checked = true;
  it.spentMs += spentMs;
  it.correct = it.picked !== null && it.options[it.picked] === it.answer;
  it.timedOut = timeout && it.picked === null;
  return it.correct ? "correct" : it.timedOut ? "timeout" : "wrong";
}

// true — тест завершено
export function advance(s) {
  if (!currentItem(s).checked) return false;
  if (s.current >= s.items.length - 1) return true;
  s.current += 1;
  return false;
}

export function score(s) {
  return s.items.filter((i) => i.correct).length;
}

export function toResult(s, now = Date.now()) {
  const total = s.items.length;
  const correct = score(s);
  const byCategory = {};
  for (const i of s.items) {
    const c = (byCategory[i.cat || s.category] ||= { c: 0, t: 0 });
    c.t += 1; if (i.correct) c.c += 1;
  }
  return {
    id: `${s.startedAt}`,
    date: now,
    mode: s.mode || "quiz",
    day: s.day || null,
    byCategory,
    category: s.category,
    title: s.title,
    icon: s.icon,
    timed: s.timed,
    total,
    correct,
    percent: Math.round((correct / total) * 100),
    durationMs: s.items.reduce((sum, i) => sum + (i.spentMs || 0), 0),
    mistakes: s.items
      .filter((i) => !i.correct)
      .map((i) => ({ question: i.question, picked: i.picked === null ? null : i.options[i.picked], answer: i.answer, timedOut: i.timedOut })),
  };
}

export function verdict(percent) {
  if (percent === 100) return { title: "Бездоганно!", text: "Жодної помилки. Можна сміливо братися за складніші теми." };
  if (percent >= 80) return { title: "Дуже добре", text: "Матеріал засвоєно міцно — лишилося підтягнути кілька деталей." };
  if (percent >= 60) return { title: "Непогано", text: "Основа є. Перегляни розбір помилок нижче й спробуй ще раз." };
  if (percent >= 40) return { title: "Є над чим попрацювати", text: "Повтори тему та пройди тест знову — питання щоразу будуть іншими." };
  return { title: "Варто повторити тему", text: "Не засмучуйся: розбір помилок нижче покаже, з чого почати." };
}

export function summarizeHistory(history, categoryId) {
  const list = history.filter((r) => r.category === categoryId);
  if (!list.length) return { attempts: 0, best: null, avg: null };
  const percents = list.map((r) => r.percent);
  return {
    attempts: list.length,
    best: Math.max(...percents),
    avg: Math.round(percents.reduce((a, b) => a + b, 0) / percents.length),
  };
}
