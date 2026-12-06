// Сховище активної сесії тесту та останнього результату.
import { store } from "./storage.js";
import { isValidSession } from "./engine.js";

export function loadSession() { const s = store.get("session"); return isValidSession(s) ? s : null; }
export const saveSession = (s) => store.set("session", s);
export const clearSession = () => store.remove("session");
export const saveLast = (payload) => store.set("last", payload);
export const loadLast = () => store.get("last");

export function quizUrl({ mode = "quiz", cat, count, timed, topics, skipKnown, task } = {}) {
  const p = new URLSearchParams({ mode });
  if (cat) p.set("cat", cat);
  if (topics?.length) p.set("topics", topics.join(","));
  if (skipKnown) p.set("skipKnown", "1");
  if (task) p.set("task", task);
  if (count) p.set("count", String(count));
  if (timed) p.set("timed", "1");
  return `./quiz_page.html?${p}`;
}
