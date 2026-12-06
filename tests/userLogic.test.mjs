import test from "node:test";
import assert from "node:assert/strict";
import { calculateLevel, computeXp, computeDailyXp, updateStreakState, checkAchievements, sanitizeUser, sanitizeEntry, applyWeak, categoryAccuracy } from "../js/userLogic.js";
import { cleanName, plural, dateKey } from "../js/utils.js";
import { buildCustomSession, buildDailySession } from "../js/engine.js";

test("рівні квадратичні", () => { assert.equal(calculateLevel(0).level, 1); assert.equal(calculateLevel(100).level, 2); assert.equal(calculateLevel(299).level, 2); assert.equal(calculateLevel(300).level, 3); });
test("XP: ідеал +50, швидкість лише з правильними", () => { assert.equal(computeXp(10, 10, 100), 155); assert.equal(computeXp(0, 10, 10), 0); });
test("Daily XP: 0 правильних = лише +10 (раніше +50)", () => { assert.equal(computeDailyXp(0, 5), 10); assert.equal(computeDailyXp(5, 5), 150); });
test("streak: вчора → +1, пропуск → 1, сьогодні → без змін", () => {
  const now = new Date("2026-05-10T12:00:00");
  assert.equal(updateStreakState({ count: 2, lastDate: "2026-05-09" }, now).count, 3);
  assert.equal(updateStreakState({ count: 5, lastDate: "2026-05-01" }, now).count, 1);
  assert.equal(updateStreakState({ count: 4, lastDate: "2026-05-10" }, now).count, 4);
});
test("sanitizeUser відкидає XSS, прототипні ключі та сміття", () => {
  const u = sanitizeUser({ name: "<b>Bob</b>", avatar: "💀", xp: -5, achievements: ["hack", "perfect"], history: [{ date: "bad", total: 5 }, { date: "2026-01-01", total: 5, correct: 99, category: "<b>x</b>" }], weak: { __proto__: 1, a: 3 } });
  assert.ok(!/[<>]/.test(u.name)); assert.equal(u.xp, 0); assert.deepEqual(u.achievements, ["perfect"]);
  assert.equal(u.history.length, 1); assert.equal(u.history[0].correct, 5); assert.ok(!/[<>]/.test(u.history[0].category));
  assert.equal(sanitizeUser({ name: "x" }), null); assert.equal(sanitizeUser(null), null);
});
test("Daily не рахується окремою темою в 'collector'", () => {
  const h = ["A", "B", "C", "D"].map((c) => ({ category: c, percentage: 50, date: "2026-01-01T10:00:00" })).concat([{ category: "Daily Challenge", mode: "daily", percentage: 50, date: "2026-01-01T10:00:00" }]);
  assert.ok(!checkAchievements({ history: h, xp: 0 }).includes("collector"));
});
test("weak: помилка +1, правильна −1, не нижче 0", () => {
  let w = applyWeak({}, ["q1", "q1"], []); assert.equal(w.q1, 2);
  w = applyWeak(w, [], ["q1", "q1"]); assert.equal(w.q1, undefined);
});
test("categoryAccuracy використовує byCategory для Daily", () => {
  const r = categoryAccuracy([{ category: "Daily Challenge", mode: "daily", byCategory: { html: { c: 1, t: 2 } } }]);
  assert.deepEqual(r, [{ name: "html", correct: 1, total: 2, percent: 50 }]);
});
test("utils", () => { assert.equal(cleanName("  A<b>  B "), "Ab B"); assert.equal(cleanName("x"), ""); assert.equal(plural(21, ["день", "дні", "днів"]), "день"); assert.equal(dateKey(new Date(2026, 0, 5)), "2026-01-05"); });
test("daily детермінований", () => {
  const qz = [{ id: "a", questions: [1, 2, 3].map((i) => ({ id: "a" + i, question: "q", options: ["x", "y"], answer: "x" })) }, { id: "b", questions: [1, 2, 3].map((i) => ({ id: "b" + i, question: "q", options: ["x", "y"], answer: "x" })) }];
  const ids = (s) => s.items.map((i) => i.id).join();
  assert.equal(ids(buildDailySession({ quizzes: qz, day: "2026-01-01", count: 4 })), ids(buildDailySession({ quizzes: qz, day: "2026-01-01", count: 4 })));
  assert.equal(buildCustomSession({ mode: "mistakes", title: "t", icon: "", items: [{ q: qz[0].questions[0], cat: "a" }] }).items.length, 1);
});
