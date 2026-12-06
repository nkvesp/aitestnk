// Налаштування вигляду та звуку. Усе в localStorage через безпечний store.
import { store } from "./storage.js";

export const ACCENTS = {
  violet: { name: "Фіолетовий", color: "#5b21d6" },
  blue:   { name: "Синій",      color: "#1d4ed8" },
  green:  { name: "Зелений",    color: "#0f7a3d" },
  pink:   { name: "Рожевий",    color: "#be185d" },
  orange: { name: "Помаранчевий", color: "#c2410c" },
  cyan:   { name: "Бірюзовий",  color: "#0e7490" },
  red:    { name: "Червоний",   color: "#b91c1c" },
  gold:   { name: "Золотий",    color: "#a16207" },
};

function legacy(key) { try { return localStorage.getItem(key); } catch { return null; } }

export function getAccent() {
  const v = store.get("accent") ?? legacy("accent"); // міграція зі старого ключу
  return Object.prototype.hasOwnProperty.call(ACCENTS, v) ? v : "violet";
}
export function applyAccent(name, save = true) {
  const key = Object.prototype.hasOwnProperty.call(ACCENTS, name) ? name : "violet";
  document.documentElement.dataset.accent = key;
  if (save) store.set("accent", key);
  return key;
}

export function getTheme() { return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; }
export function setTheme(t) { document.documentElement.dataset.theme = t; store.set("theme", t); }

// Налаштування запуску тесту (кількість питань, таймер) — запам'ятовуються між візитами
export function getPrefs() {
  const p = store.get("prefs", {}) || {};
  return { count: [5, 10, 15, 20].includes(p.count) ? p.count : 10, timed: p.timed === true };
}
export function setPrefs(p) { store.set("prefs", { ...getPrefs(), ...p }); }

// Звук за замовчуванням вимкнений (щоб не лякати в аудиторії/бібліотеці)
export const isSoundOn = () => store.get("sound", false) === true;
export function setSound(on) { store.set("sound", !!on); return !!on; }

let ctx = null;
function tone(ac, freq, start, dur, gain = 0.08, to = null) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.connect(g); g.connect(ac.destination);
  o.frequency.setValueAtTime(freq, start);
  if (to) o.frequency.exponentialRampToValueAtTime(to, start + dur / 2);
  g.gain.setValueAtTime(gain, start);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  o.start(start); o.stop(start + dur);
}
export function playSound(type) {
  if (!isSoundOn()) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ctx ||= new Ctx();
    if (ctx.state === "suspended") ctx.resume(); // автоплей-політика: AudioContext стартує «suspended»
    const t = ctx.currentTime;
    if (type === "correct") tone(ctx, 523, t, 0.3, 0.1, 784);
    else if (type === "incorrect") tone(ctx, 300, t, 0.3, 0.1, 150);
    else if (type === "complete") [523, 659, 784, 1047].forEach((f, i) => tone(ctx, f, t + i * 0.12, 0.35));
  } catch { /* звук — необов'язковий */ }
}
