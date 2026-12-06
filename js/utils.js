// Дрібні чисті утиліти (тестуються в Node).
const HTML_ESCAPE_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => HTML_ESCAPE_MAP[c]);
}

// секунди → "1хв 5с"
export function formatDuration(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return "—";
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const rest = s % 60;
  if (m === 0) return `${rest}с`;
  return `${m}хв ${rest}с`;
}

// секунди → "0:25" (для таймера)
export function clock(seconds) {
  const t = Math.max(0, Math.round(seconds));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

export function formatDate(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString("uk-UA", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch { return "—"; }
}

const NAME_CLEAN = /[\u0000-\u001f\u007f<>]/g;
// Нормалізує ім'я: прибирає керівні символи і <>, стискає пробіли. Повертає "" якщо ім'я недопустиме.
export function cleanName(name) {
  if (typeof name !== "string") return "";
  const t = name.replace(NAME_CLEAN, "").replace(/\s+/g, " ").trim();
  return t.length >= 2 && t.length <= 20 ? t : "";
}

export function isValidName(name) {
  return typeof name === "string" && cleanName(name) !== "" && name.trim().length <= 20;
}

export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function yesterdayKey(d = new Date()) {
  const y = new Date(d);
  y.setDate(y.getDate() - 1);
  return dateKey(y);
}

export function plural(n, [one, few, many]) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && !(m100 >= 12 && m100 <= 14)) return few;
  return many;
}
export const pluralQuestions = (n) => `${n} ${plural(n, ["питання", "питання", "питань"])}`;
export const pluralDays = (n) => `${n} ${plural(n, ["день", "дні", "днів"])}`;

export function debounce(fn, delay = 200) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
