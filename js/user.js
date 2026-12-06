// Профілі користувачів + «гість» (той самий формат, але без XP і лідерборду). Усе зберігається локально.
import {
  ACHIEVEMENTS, AVATARS, DAILY_TITLE, MISTAKES_TITLE, RANDOM_TITLE, calculateLevel, computeXp, computeDailyXp, updateStreakState, getStreakInfo,
  checkAchievements, computeStats, categoryAccuracy, applyWeak, countKnown, sanitizeUser,
} from "./userLogic.js";
import {
  readUsers, writeUsers, hasUser, readCurrentKey, writeCurrentKey, clearCurrentKey, readGuest, writeGuest,
} from "./userRepo.js";
import { dateKey, cleanName } from "./utils.js";
import { makeCredential, verifyPassword, validatePassword, lockInfo, registerFail, clearFails } from "./auth.js";
import { TEACHER_CODE } from "./config.js";

export { ACHIEVEMENTS, AVATARS, DAILY_TITLE, MISTAKES_TITLE, RANDOM_TITLE, calculateLevel, getStreakInfo };

const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.'’-]{1,19}$/u;

export function validateName(raw) {
  const name = cleanName(String(raw ?? ""));
  if (String(raw ?? "").trim().length < 2) return { ok: false, error: "Ім'я занадто коротке (мін. 2 символи)" };
  if (String(raw ?? "").trim().length > 20) return { ok: false, error: "Ім'я занадто довге (макс. 20 символів)" };
  if (!name || !NAME_RE.test(name)) return { ok: false, error: "Дозволені літери, цифри, пробіл та символи _ . ' -" };
  return { ok: true, name };
}

const emptyProfile = (name, avatar, role = "student", auth = null) => ({
  name, role, auth, avatar: AVATARS.includes(avatar) ? avatar : AVATARS[0], createdAt: new Date().toISOString(),
  history: [], achievements: [], xp: 0, streak: { count: 0, lastDate: null }, dailyChallenge: null, weak: {}, study: {},
});

export async function registerUser({ name, avatar, password, role = "student", teacherCode = "" }) {
  const v = validateName(name);
  if (!v.ok) return v;
  const pv = validatePassword(password);
  if (!pv.ok) return pv;
  if (role === "teacher" && String(teacherCode).trim() !== TEACHER_CODE) return { ok: false, error: "Невірний код викладача" };
  const users = readUsers();
  const key = v.name.toLowerCase();
  if (hasUser(users, key)) return { ok: false, error: "Таке ім'я вже зайняте" };
  users[key] = emptyProfile(v.name, avatar, role === "teacher" ? "teacher" : "student", await makeCredential(String(password)));
  if (!writeUsers(users)) return { ok: false, error: "Не вдалося зберегти: сховище браузера недоступне" };
  writeCurrentKey(key);
  return { ok: true, user: users[key] };
}

// Повертає { ok } | { ok:false, error } | { ok:false, needsPassword:true } (старий профіль без пароля)
export async function loginUser(name, password) {
  const users = readUsers();
  const key = String(name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  const wrong = { ok: false, error: "Невірне ім'я або пароль" }; // однакове повідомлення — не підказуємо, чи існує ім'я
  const lock = lockInfo(key);
  if (lock.locked) return { ok: false, error: `Забагато спроб. Спробуй за ${lock.seconds} с` };
  if (!hasUser(users, key)) { registerFail(key); return wrong; }
  const user = sanitizeUser(users[key]);
  if (!user) return wrong;
  if (!user.auth) return { ok: false, needsPassword: true, name: user.name };
  if (!(await verifyPassword(String(password ?? ""), user.auth))) { registerFail(key); return wrong; }
  clearFails(key);
  writeCurrentKey(key);
  return { ok: true, user };
}

// Для профілів, створених до появи паролів: дозволено лише якщо пароля ще немає
export async function setInitialPassword(name, password) {
  const pv = validatePassword(password);
  if (!pv.ok) return pv;
  const users = readUsers(), key = String(name).trim().toLowerCase();
  if (!hasUser(users, key)) return { ok: false, error: "Користувача не знайдено" };
  const user = sanitizeUser(users[key]);
  if (!user || user.auth) return { ok: false, error: "Пароль уже встановлено" };
  user.auth = await makeCredential(String(password));
  users[key] = user; writeUsers(users); writeCurrentKey(key);
  return { ok: true, user };
}

export async function changePassword(oldPw, newPw) {
  const key = readCurrentKey(), users = readUsers();
  if (!key || !hasUser(users, key)) return { ok: false, error: "Не авторизовано" };
  const user = sanitizeUser(users[key]);
  if (user.auth && !(await verifyPassword(String(oldPw ?? ""), user.auth))) return { ok: false, error: "Поточний пароль невірний" };
  const pv = validatePassword(newPw);
  if (!pv.ok) return pv;
  user.auth = await makeCredential(String(newPw));
  users[key] = user; writeUsers(users);
  return { ok: true };
}

export function logoutUser() { clearCurrentKey(); }

export function listUsers() {
  return Object.values(readUsers()).map(sanitizeUser).filter(Boolean).map((u) => ({ name: u.name, avatar: u.avatar, role: u.role }));
}

export function getCurrentUser() {
  const key = readCurrentKey();
  if (!key) return null;
  const users = readUsers();
  if (!hasUser(users, key)) return null;
  return sanitizeUser(users[key]);
}

// Профіль, з яким працюють режими: поточний користувач або гість
export function getProfile() {
  const user = getCurrentUser();
  if (user) return { user, guest: false };
  return { user: sanitizeUser({ name: "Гість", ...(readGuest() || {}) }) || emptyProfile("Гість"), guest: true };
}

function mutateProfile(fn) {
  const key = readCurrentKey();
  const users = readUsers();
  if (key && hasUser(users, key)) {
    const user = sanitizeUser(users[key]);
    if (!user) return null;
    const out = fn(user, false);
    users[key] = user;
    writeUsers(users);
    return out;
  }
  const guest = sanitizeUser({ name: "Гість", ...(readGuest() || {}) }) || emptyProfile("Гість");
  const out = fn(guest, true);
  writeGuest(guest);
  return out;
}

// result: { title, mode, correct, total, duration, byCategory, wrongIds, rightIds }
export function recordResult(result, { totalCategories = 8 } = {}) {
  return mutateProfile((user, guest) => {
    const total = Math.max(1, result.total | 0);
    const correct = Math.min(total, Math.max(0, result.correct | 0));
    const before = calculateLevel(user.xp).level;
    const mode = result.mode || "quiz";
    const xpGained = guest ? 0 : mode === "daily" ? computeDailyXp(correct, total) : computeXp(correct, total, result.duration);

    user.history.push({
      category: result.title, mode, correct, total,
      percentage: Math.round((correct / total) * 100),
      duration: result.duration ?? null, xpEarned: xpGained, date: new Date().toISOString(),
      ...(result.byCategory ? { byCategory: result.byCategory } : {}),
      ...(result.assignmentId ? { assignmentId: String(result.assignmentId) } : {}),
    });
    if (user.history.length > 100) user.history = user.history.slice(-100);
    user.xp += xpGained;
    user.streak = updateStreakState(user.streak);
    user.weak = applyWeak(user.weak, result.wrongIds, result.rightIds);
    if (mode === "daily") user.dailyChallenge = { date: dateKey(), correct, total, completedAt: new Date().toISOString() };

    const before_ach = new Set(user.achievements);
    user.achievements = [...new Set([...user.achievements, ...checkAchievements(user, { totalCategories })])];
    const newAchievements = user.achievements.filter((a) => !before_ach.has(a));
    const after = calculateLevel(user.xp).level;
    return { guest, xpGained, leveledUp: after > before, newLevel: after, newAchievements, streak: user.streak.count };
  });
}

export function getDailyChallenge(user) {
  if (!user?.dailyChallenge) return { completed: false, result: null };
  return user.dailyChallenge.date === dateKey() ? { completed: true, result: user.dailyChallenge } : { completed: false, result: null };
}

export function getWeakIds() {
  const { user } = getProfile();
  return Object.entries(user.weak).sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

// Картки «знаю / ще раз» (режим вивчення)
export function getKnownCards(categoryId) {
  return new Set(getProfile().user.study[categoryId] || []);
}
export function setKnownCards(categoryId, ids) {
  return mutateProfile((user) => {
    user.study[categoryId] = [...new Set(ids)].slice(0, 300);
    const had = new Set(user.achievements);
    user.achievements = [...new Set([...user.achievements, ...checkAchievements(user)])];
    return user.achievements.filter((a) => !had.has(a));
  });
}
export const countKnownCards = () => countKnown(getProfile().user.study);

export function updateProfile({ name, avatar }) {
  const key = readCurrentKey();
  if (!key) return { ok: false, error: "Не авторизовано" };
  const users = readUsers();
  if (!hasUser(users, key)) return { ok: false, error: "Користувача не знайдено" };
  let user = sanitizeUser(users[key]);
  if (name !== undefined) {
    const v = validateName(name);
    if (!v.ok) return v;
    const newKey = v.name.toLowerCase();
    if (newKey !== key && hasUser(users, newKey)) return { ok: false, error: "Таке ім'я вже зайняте" };
    user.name = v.name;
    if (newKey !== key) { delete users[key]; writeCurrentKey(newKey); users[newKey] = user; }
    else users[key] = user;
  }
  if (avatar && AVATARS.includes(avatar)) {
    const k = readCurrentKey();
    user = sanitizeUser(users[k] || user);
    user.avatar = avatar;
    users[k] = user;
  }
  writeUsers(users);
  return { ok: true };
}

export const isTeacher = () => getCurrentUser()?.role === "teacher";
// Усі профілі учнів на цьому пристрої (для кабінету викладача)
export function getStudents() { return Object.values(readUsers()).map(sanitizeUser).filter((u) => u && u.role !== "teacher"); }

export function getUserStats() { return computeStats(getProfile().user.history); }

export function getLeaderboard() {
  return Object.values(readUsers()).map(sanitizeUser).filter((u) => u && u.role !== "teacher")
    .map((u) => ({
      name: u.name, avatar: u.avatar, xp: u.xp,
      level: calculateLevel(u.xp).level,
      testsPlayed: u.history.length,
      bestScore: u.history.length ? Math.max(...u.history.map((h) => h.percentage)) : 0,
      streak: u.streak.count,
    }))
    .sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name, "uk"));
}

export function exportProfile() {
  const user = getCurrentUser();
  if (!user) return null;
  return JSON.stringify({ version: "2.0", exportedAt: new Date().toISOString(), user }, null, 2);
}

const MAX_IMPORT_BYTES = 1_000_000;
// Імпорт завжди проходить через sanitizeUser (захист від XSS/сміття). overwrite=false → не затирає існуючий профіль.
export function importProfile(jsonString, { overwrite = true } = {}) {
  try {
    if (typeof jsonString !== "string" || jsonString.length > MAX_IMPORT_BYTES) return { ok: false, error: "Файл надто великий або порожній" };
    const data = JSON.parse(jsonString);
    const user = sanitizeUser(data?.user);
    if (!user) return { ok: false, error: "Файл не містить коректного профілю" };
    const users = readUsers();
    const key = user.name.toLowerCase();
    if (hasUser(users, key)) {
      if (!overwrite) return { ok: false, exists: true, name: user.name, error: "Профіль з таким ім'ям уже існує" };
      // Чужий профіль із паролем можна перезаписати лише власнику (поточний користувач) або викладачу
      const existing = sanitizeUser(users[key]);
      const me = getCurrentUser();
      if (existing?.auth && !(me && (me.name.toLowerCase() === key || me.role === "teacher"))) return { ok: false, error: "Цей профіль захищено паролем: спочатку увійди в нього" };
    }
    users[key] = user;
    if (!writeUsers(users)) return { ok: false, error: "Не вдалося зберегти: сховище браузера недоступне" };
    return { ok: true, user };
  } catch {
    return { ok: false, error: "Не вдалося прочитати JSON" };
  }
}

export function getAnalytics() {
  const { user } = getProfile();
  const history = user.history;
  if (!history.length) return null;
  const totalQuestions = history.reduce((a, h) => a + h.total, 0);
  const totalCorrect = history.reduce((a, h) => a + h.correct, 0);
  const timed = history.filter((h) => h.duration);
  const timedQuestions = timed.reduce((a, h) => a + h.total, 0);
  const timeTotal = timed.reduce((a, h) => a + h.duration, 0);
  const categories = categoryAccuracy(history);
  return {
    totalTests: history.length, totalQuestions, totalCorrect,
    overallAccuracy: totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0,
    avgPerQuestion: timedQuestions ? +(timeTotal / timedQuestions).toFixed(1) : 0,
    best: categories[0] || null,
    worst: categories.length > 1 ? categories[categories.length - 1] : null,
    categories,
  };
}

export function deleteCurrentUser() {
  const key = readCurrentKey();
  if (!key) return false;
  const users = readUsers();
  delete users[key];
  const ok = writeUsers(users);
  clearCurrentKey();
  return ok;
}

// ── Дії викладача над профілями учнів ──
export async function teacherResetPassword(studentName, newPassword) {
  if (!isTeacher()) return { ok: false, error: "Доступно лише викладачу" };
  const pv = validatePassword(newPassword);
  if (!pv.ok) return pv;
  const users = readUsers(), key = String(studentName).toLowerCase();
  if (!hasUser(users, key)) return { ok: false, error: "Учня не знайдено" };
  const u = sanitizeUser(users[key]);
  if (!u || u.role === "teacher") return { ok: false, error: "Це не профіль учня" };
  u.auth = await makeCredential(String(newPassword));
  users[key] = u; writeUsers(users); clearFails(key);
  return { ok: true };
}
export function teacherDeleteStudent(studentName) {
  if (!isTeacher()) return false;
  const users = readUsers(), key = String(studentName).toLowerCase();
  if (!hasUser(users, key) || sanitizeUser(users[key])?.role === "teacher") return false;
  delete users[key]; return writeUsers(users);
}
export function exportStudent(studentName) {
  if (!isTeacher()) return null;
  const u = getStudents().find((x) => x.name.toLowerCase() === String(studentName).toLowerCase());
  return u ? JSON.stringify({ version: "2.0", exportedAt: new Date().toISOString(), user: u }, null, 2) : null;
}
