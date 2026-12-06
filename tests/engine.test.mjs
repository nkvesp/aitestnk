// Запуск: node --test tests/
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { shuffle, shuffleOptions, buildSession, selectOption, checkCurrent, advance, score, toResult, isValidSession, summarizeHistory, verdict } from "../js/engine.js";

const data = JSON.parse(readFileSync(new URL("../js/questions-data.js", import.meta.url), "utf8").replace(/^[\s\S]*?window\.ITEST_DATA = /, "").replace(/;\s*$/, ""));
const quiz = (t) => { const q = data.quizzes.find((x) => x.title === t); return { id: t.toLowerCase(), title: t, icon: q.icon, questions: q.questions.map((it, i) => ({ ...it, id: `${t}-${i}` })) }; };
const seeded = (seed = 1) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test("questions-data.js: кожна відповідь є серед варіантів, варіанти унікальні, питань ≥ 10", () => {
  for (const q of data.quizzes) {
    assert.ok(q.questions.length >= 10, q.title);
    for (const it of q.questions) {
      assert.ok(it.options.includes(it.answer), `${q.title}: ${it.question}`);
      assert.equal(new Set(it.options).size, it.options.length, `дублі варіантів: ${it.question}`);
      assert.ok(!/&(lt|gt|amp);/.test(JSON.stringify(it)), `HTML-сутності в даних: ${it.question}`);
    }
  }
});

test("shuffle зберігає елементи й не мутує вхід", () => {
  const src = [1, 2, 3, 4, 5]; const out = shuffle(src, seeded());
  assert.deepEqual([...out].sort(), src); assert.deepEqual(src, [1, 2, 3, 4, 5]);
});

test("«Усі вищезазначені» завжди лишається останнім", () => {
  for (let s = 1; s < 50; s++) {
    const o = shuffleOptions(["a", "b", "c", "Всі вищезазначені"], seeded(s));
    assert.equal(o[3], "Всі вищезазначені");
  }
});

test("buildSession: унікальні питання, потрібна кількість, відповідь у варіантах", () => {
  const s = buildSession({ quiz: quiz("JavaScript"), count: 15, timed: false, rng: seeded(7) });
  assert.equal(s.items.length, 15);
  assert.equal(new Set(s.items.map((i) => i.id)).size, 15);
  assert.ok(isValidSession(s));
});

test("buildSession: count більший за базу → обрізається", () => {
  const q = { ...quiz("HTML"), questions: quiz("HTML").questions.slice(0, 3) };
  assert.equal(buildSession({ quiz: q, count: 20, timed: false }).items.length, 3);
});

test("порожня відповідь не перевіряється (регресія: падіння на 10-му питанні)", () => {
  const s = buildSession({ quiz: quiz("CSS"), count: 5, timed: false });
  s.current = 4;
  assert.equal(checkCurrent(s), "empty");
  assert.equal(advance(s), false);
});

test("повний прохід: підрахунок балів і результат", () => {
  const s = buildSession({ quiz: quiz("HTML"), count: 5, timed: false, rng: seeded(3) });
  let finished = false;
  for (let i = 0; i < 5; i++) {
    const it = s.items[s.current];
    selectOption(s, i < 3 ? it.options.indexOf(it.answer) : (it.options.indexOf(it.answer) + 1) % it.options.length);
    checkCurrent(s, { spentMs: 1000 });
    finished = advance(s);
  }
  assert.ok(finished); assert.equal(score(s), 3);
  const r = toResult(s);
  assert.equal(r.percent, 60); assert.equal(r.mistakes.length, 2); assert.equal(r.durationMs, 5000);
});

test("таймаут без відповіді = помилка; з обраною відповіддю — зараховується за змістом", () => {
  const s = buildSession({ quiz: quiz("HTML"), count: 5, timed: true });
  assert.equal(checkCurrent(s, { timeout: true }), "timeout");
  advance(s);
  const it = s.items[s.current]; selectOption(s, it.options.indexOf(it.answer));
  assert.equal(checkCurrent(s, { timeout: true }), "correct");
});

test("після перевірки відповідь змінити не можна", () => {
  const s = buildSession({ quiz: quiz("HTML"), count: 5, timed: false });
  selectOption(s, 0); checkCurrent(s);
  assert.equal(selectOption(s, 1), false);
});

test("isValidSession відкидає сміття зі сховища", () => {
  for (const bad of [null, {}, { v: 1, items: [] }, { v: 2 }, "x"]) assert.equal(isValidSession(bad), false);
});

test("summarizeHistory та verdict", () => {
  const h = [{ category: "html", percent: 50 }, { category: "html", percent: 90 }, { category: "css", percent: 10 }];
  assert.deepEqual(summarizeHistory(h, "html"), { attempts: 2, best: 90, avg: 70 });
  assert.equal(summarizeHistory(h, "js").attempts, 0);
  assert.equal(verdict(100).title, "Бездоганно!");
});
