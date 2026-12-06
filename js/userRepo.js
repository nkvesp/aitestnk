// Єдине місце, що торкається localStorage профілів. Ключі збережено з v3, тож старі акаунти не втрачаються.
const USERS_KEY = "quiz_users";
const CURRENT_KEY = "quiz_current_user";
const GUEST_KEY = "quiz_guest";

function safeParse(raw) {
  try { return JSON.parse(raw); } catch { return null; }
}

// Повертає об'єкт БЕЗ прототипу: імена на кшталт "constructor" чи "__proto__" більше не ламають вхід.
export function readUsers() {
  const parsed = safeParse(localStorage.getItem(USERS_KEY));
  const out = Object.create(null);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    for (const [k, v] of Object.entries(parsed)) if (v && typeof v === "object") out[k] = v;
  }
  return out;
}

export function writeUsers(users) {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    return true;
  } catch {
    return false; // переповнення сховища / приватний режим
  }
}

export const hasUser = (users, key) => Object.prototype.hasOwnProperty.call(users, key);

export function readCurrentKey() {
  try { return localStorage.getItem(CURRENT_KEY); } catch { return null; }
}
export function writeCurrentKey(key) {
  try { localStorage.setItem(CURRENT_KEY, key); } catch { /* ignore */ }
}
export function clearCurrentKey() {
  try { localStorage.removeItem(CURRENT_KEY); } catch { /* ignore */ }
}

export function readGuest() {
  const g = safeParse(localStorage.getItem(GUEST_KEY));
  return g && typeof g === "object" && !Array.isArray(g) ? g : null;
}
export function writeGuest(g) {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(g)); } catch { /* ignore */ }
}
