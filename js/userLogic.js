// Чиста логіка профілю: рівні, XP, streak, досягнення, статистика, санітизація даних.
// Без DOM і localStorage → повністю покривається unit-тестами (js/tests).
import { dateKey, yesterdayKey, cleanName, clamp } from "./utils.js";

export const AVATARS = ["🦊", "🐼", "🐸", "🦉", "🐙", "🦄", "🐺", "🐱", "🐯", "🐨"];
export const DAILY_TITLE = "Daily Challenge";
export const MISTAKES_TITLE = "Робота над помилками";
export const RANDOM_TITLE = "Рандомайзер";
export const ROLES = ["student", "teacher"];

export const ACHIEVEMENTS = {
  first_quiz:   { name: "Перший крок",    desc: "Пройди перший тест",            icon: "🚀" },
  ten_quizzes:  { name: "Марафонець",     desc: "10 тестів пройдено",            icon: "🏃" },
  persistent:   { name: "Наполегливий",   desc: "20 тестів пройдено",            icon: "🔥" },
  perfect:      { name: "Перфекціоніст",  desc: "100% на одному тесті",          icon: "💯" },
  sharpshooter: { name: "Снайпер",        desc: "3 тести поспіль ≥80%",          icon: "🎯" },
  speedster:    { name: "Скорохід",       desc: "Пройди тест за <2 хв",          icon: "⚡" },
  night_owl:    { name: "Нічна сова",     desc: "Склади тест після 22:00",       icon: "🦉" },
  collector:    { name: "Колекціонер",    desc: "Пройди 5 різних тем",           icon: "🏆" },
  all_rounder:  { name: "Універсал",      desc: "Пройди тести з усіх тем",       icon: "🌟" },
  streak_3:     { name: "Три дні",        desc: "Грай 3 дні поспіль",            icon: "📅" },
  streak_7:     { name: "Тиждень сили",   desc: "Грай 7 днів поспіль",           icon: "💪" },
  level_5:      { name: "5 рівень",       desc: "Досягни 5 рівня",               icon: "⭐" },
  level_10:     { name: "10 рівень",      desc: "Досягни 10 рівня",              icon: "✨" },
  xp_1000:      { name: "Тисячник",       desc: "Зароби 1000 XP",                icon: "💎" },
  daily_first:  { name: "Перший челендж", desc: "Пройди daily challenge",        icon: "🗓️" },
  fixer:        { name: "Робота над помилками", desc: "Заверши тест із власних помилок", icon: "🔧" },
  scholar:      { name: "Начитаний",      desc: "Познач 25 карток як «знаю»",    icon: "📚" },
};

export function calculateLevel(xp) {
  const safeXp = Math.max(0, Number(xp) || 0);
  let level = 1;
  let needed = 100;
  let accumulated = 0;
  while (safeXp >= accumulated + needed) {
    accumulated += needed;
    level += 1;
    needed = level * 100;
  }
  return {
    level,
    currentXp: safeXp - accumulated,
    neededXp: needed,
    progress: Math.round(((safeXp - accumulated) / needed) * 100),
    totalForCurrentLevel: accumulated,
  };
}

export function computeXp(correct, total, durationSec = null) {
  if (!Number.isFinite(correct) || correct < 0) return 0;
  let xp = correct * 10;
  if (correct === total && total > 0) xp += 50;
  if (correct > 0 && durationSec && durationSec < 120) xp += 5; // бонус за швидкість лише якщо є правильні відповіді
  return xp;
}

// Daily: подвійний XP за правильні, +10 за участь, +50 за ідеальний результат.
// (Раніше +50 нараховувалось завжди — навіть за 0 правильних.)
export function computeDailyXp(correct, total) {
  if (!Number.isFinite(correct) || correct < 0) return 0;
  return correct * 20 + (correct === total && total > 0 ? 50 : 10);
}

export function updateStreakState(streak, now = new Date()) {
  const today = dateKey(now);
  const yesterday = yesterdayKey(now);
  const base = streak && typeof streak === "object" ? streak : { count: 0, lastDate: null };
  if (base.lastDate === today) return { ...base };
  if (base.lastDate === yesterday) return { count: (base.count || 0) + 1, lastDate: today };
  return { count: 1, lastDate: today };
}

export function getStreakInfo(user, now = new Date()) {
  if (!user || !user.streak || !user.streak.lastDate) return { count: 0, active: false, hasPlayed: false };
  const today = dateKey(now);
  const yesterday = yesterdayKey(now);
  const last = user.streak.lastDate;
  return { count: user.streak.count || 0, active: last === today || last === yesterday, hasPlayed: true };
}

const isDaily = (h) => h.mode === "daily" || h.category === DAILY_TITLE;
const isMistakes = (h) => h.mode === "mistakes" || h.category === MISTAKES_TITLE;
const isMixed = (h) => isDaily(h) || isMistakes(h) || h.mode === "random" || h.mode === "assignment";

export function checkAchievements(user, { totalCategories = 8 } = {}) {
  const history = Array.isArray(user?.history) ? user.history : [];
  const earned = new Set();

  if (history.length >= 1) earned.add("first_quiz");
  if (history.length >= 10) earned.add("ten_quizzes");
  if (history.length >= 20) earned.add("persistent");
  if (history.some((h) => h.percentage === 100)) earned.add("perfect");

  let run = 0;
  for (const h of history) {
    if (h.percentage >= 80) { run += 1; if (run >= 3) { earned.add("sharpshooter"); break; } } else run = 0;
  }

  if (history.some((h) => typeof h.duration === "number" && h.duration > 0 && h.duration < 120)) earned.add("speedster");
  if (history.some((h) => new Date(h.date).getHours() >= 22)) earned.add("night_owl");

  // Псевдо-теми (Daily, Робота над помилками) не рахуються як окремі категорії
  const uniqueCats = new Set(history.filter((h) => !isMixed(h)).map((h) => h.category));
  if (uniqueCats.size >= 5) earned.add("collector");
  if (uniqueCats.size >= totalCategories) earned.add("all_rounder");

  const streakCount = user?.streak?.count || 0;
  if (streakCount >= 3) earned.add("streak_3");
  if (streakCount >= 7) earned.add("streak_7");

  const lvl = calculateLevel(user?.xp || 0).level;
  if (lvl >= 5) earned.add("level_5");
  if (lvl >= 10) earned.add("level_10");
  if ((user?.xp || 0) >= 1000) earned.add("xp_1000");
  if (user?.dailyChallenge || history.some(isDaily)) earned.add("daily_first");
  if (history.some(isMistakes)) earned.add("fixer");
  if (countKnown(user?.study) >= 25) earned.add("scholar");

  return [...earned];
}

export function countKnown(study) {
  if (!study || typeof study !== "object") return 0;
  return Object.values(study).reduce((n, ids) => n + (Array.isArray(ids) ? ids.length : 0), 0);
}

export function computeStats(history) {
  if (!Array.isArray(history) || history.length === 0) return { total: 0, average: 0, best: null, byCategory: {} };
  const total = history.length;
  const average = Math.round(history.reduce((a, h) => a + (h.percentage || 0), 0) / total);
  const best = history.reduce((b, h) => (!b || h.percentage > b.percentage ? h : b), null);

  const byCategory = Object.create(null);
  for (const h of history) {
    if (!byCategory[h.category]) byCategory[h.category] = { plays: 0, total: 0 };
    byCategory[h.category].plays += 1;
    byCategory[h.category].total += h.percentage || 0;
  }
  for (const k of Object.keys(byCategory)) byCategory[k].average = Math.round(byCategory[k].total / byCategory[k].plays);
  return { total, average, best, byCategory };
}

// Точність по темах на рівні питань (враховує Daily і «Помилки», де теми змішані).
export function categoryAccuracy(history) {
  const acc = Object.create(null);
  for (const h of Array.isArray(history) ? history : []) {
    const parts = h.byCategory && typeof h.byCategory === "object"
      ? Object.entries(h.byCategory)
      : (isMixed(h) ? [] : [[h.category, { c: h.correct, t: h.total }]]);
    for (const [name, v] of parts) {
      if (!v || !(v.t > 0)) continue;
      const a = (acc[name] ||= { correct: 0, total: 0 });
      a.correct += v.c; a.total += v.t;
    }
  }
  return Object.entries(acc)
    .map(([name, v]) => ({ name, correct: v.correct, total: v.total, percent: Math.round((v.correct / v.total) * 100) }))
    .sort((a, b) => b.percent - a.percent);
}

// Активність за останні N днів (для «календаря» у кабінеті)
export function activityByDay(history, days = 14, now = new Date()) {
  const counts = Object.create(null);
  for (const h of Array.isArray(history) ? history : []) {
    const d = new Date(h.date);
    if (!Number.isNaN(d.getTime())) counts[dateKey(d)] = (counts[dateKey(d)] || 0) + 1;
  }
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now); d.setDate(d.getDate() - i);
    const key = dateKey(d);
    out.push({ key, count: counts[key] || 0, date: d });
  }
  return out;
}

// «Слабкі» питання: id → скільки разів помилився. Правильна відповідь зменшує лічильник.
export function applyWeak(weak, wrongIds = [], rightIds = []) {
  const next = { ...(weak && typeof weak === "object" ? weak : {}) };
  for (const id of wrongIds) next[id] = Math.min(9, (next[id] || 0) + 1);
  for (const id of rightIds) {
    if (!next[id]) continue;
    next[id] -= 1;
    if (next[id] <= 0) delete next[id];
  }
  return next;
}

// ───────────── Санітизація (імпорт файлу / Cloud / битий localStorage) ─────────────
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const int = (v, min, max, def) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? clamp(n, min, max) : def;
};
const str = (v, max) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, "").slice(0, max);
const isoDate = (v) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export function sanitizeEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const date = isoDate(raw.date);
  if (!date) return null;
  if (!(Number(raw.total) >= 1)) return null;
  const total = int(raw.total, 1, 100, 1);
  const correct = int(raw.correct, 0, total, 0);
  const entry = {
    category: str(raw.category, 40) || "—",
    mode: ["quiz", "daily", "mistakes", "random", "assignment"].includes(raw.mode) ? raw.mode : (raw.category === DAILY_TITLE ? "daily" : "quiz"),
    correct, total,
    percentage: Math.round((correct / total) * 100),
    duration: raw.duration == null ? null : int(raw.duration, 0, 86400, null),
    xpEarned: int(raw.xpEarned, 0, 5000, 0),
    date,
  };
  if (typeof raw.assignmentId === "string") entry.assignmentId = str(raw.assignmentId, 40);
  if (raw.byCategory && typeof raw.byCategory === "object") {
    const bc = {};
    for (const [k, v] of Object.entries(raw.byCategory).slice(0, 20)) {
      if (!v || typeof v !== "object") continue;
      const t = int(v.t, 0, 100, 0);
      if (t) bc[str(k, 40)] = { c: int(v.c, 0, t, 0), t };
    }
    if (Object.keys(bc).length) entry.byCategory = bc;
  }
  return entry;
}

export function sanitizeUser(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = cleanName(String(raw.name ?? ""));
  if (!name) return null;
  const history = (Array.isArray(raw.history) ? raw.history : []).slice(-100).map(sanitizeEntry).filter(Boolean);
  const lastDate = typeof raw.streak?.lastDate === "string" && ISO_DAY.test(raw.streak.lastDate) ? raw.streak.lastDate : null;
  const dc = raw.dailyChallenge;
  const weak = {};
  if (raw.weak && typeof raw.weak === "object") {
    for (const [k, v] of Object.entries(raw.weak).slice(0, 300)) {
      const n = int(v, 0, 9, 0);
      if (n) weak[str(k, 40)] = n;
    }
  }
  const study = {};
  if (raw.study && typeof raw.study === "object") {
    for (const [k, v] of Object.entries(raw.study).slice(0, 20)) {
      if (Array.isArray(v)) study[str(k, 40)] = [...new Set(v.map((x) => str(x, 40)))].slice(0, 300);
    }
  }
  const a = raw.auth;
  const auth = a && typeof a === "object" && /^[0-9a-f]{32}$/.test(a.salt || "") && /^[0-9a-f]{64}$/.test(a.hash || "") && ["pbkdf2", "sha256x"].includes(a.algo)
    ? { algo: a.algo, iter: int(a.iter, 1000, 1_000_000, 150000), salt: a.salt, hash: a.hash } : null;
  return {
    name,
    role: ROLES.includes(raw.role) ? raw.role : "student",
    auth,
    avatar: AVATARS.includes(raw.avatar) ? raw.avatar : AVATARS[0],
    createdAt: isoDate(raw.createdAt) || new Date().toISOString(),
    history,
    achievements: (Array.isArray(raw.achievements) ? raw.achievements : []).filter((a) => typeof a === "string" && Object.prototype.hasOwnProperty.call(ACHIEVEMENTS, a)),
    xp: int(raw.xp, 0, 1_000_000, 0),
    streak: { count: int(raw.streak?.count, 0, 3650, 0), lastDate },
    dailyChallenge: dc && typeof dc === "object" && typeof dc.date === "string" && ISO_DAY.test(dc.date)
      ? { date: dc.date, correct: int(dc.correct, 0, 100, 0), total: int(dc.total, 1, 100, 1), completedAt: isoDate(dc.completedAt) || new Date().toISOString() }
      : null,
    weak,
    study,
  };
}
