import test from "node:test";
import assert from "node:assert/strict";
import { makeCredential, verifyPassword, validatePassword, sha256 } from "../js/auth.js";
import * as T from "../js/teacherStore.js";
import { sanitizeUser } from "../js/userLogic.js";

const quizzes = ["html", "css"].map((id) => ({ id, title: id, questions: Array.from({ length: 20 }, (_, i) => ({ id: `${id}-${i}`, question: "q" + i, options: ["a", "b"], answer: "a" })) }));

test("SHA-256: стандартний тестовий вектор «abc»", () => {
  assert.equal(Buffer.from(sha256(new TextEncoder().encode("abc"))).toString("hex"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
test("пароль: хеш відрізняється від пароля, сіль унікальна, перевірка працює", async () => {
  const a = await makeCredential("secret123"), b = await makeCredential("secret123");
  assert.notEqual(a.hash, b.hash); assert.ok(!JSON.stringify(a).includes("secret123"));
  assert.ok(await verifyPassword("secret123", a)); assert.ok(!(await verifyPassword("secret124", a))); assert.ok(!(await verifyPassword("x", null)));
});
test("валідація пароля", () => {
  assert.ok(!validatePassword("short1").ok); assert.ok(!validatePassword("onlyletters").ok); assert.ok(!validatePassword("12345678").ok); assert.ok(validatePassword("gooDpass1").ok);
});
test("sanitizeUser: роль і auth", async () => {
  const cred = await makeCredential("secret123");
  const u = sanitizeUser({ name: "Teacher", role: "teacher", auth: cred });
  assert.equal(u.role, "teacher"); assert.equal(u.auth.hash, cred.hash);
  assert.equal(sanitizeUser({ name: "Bob", role: "admin", auth: { salt: "zz", hash: "<script>" } }).role, "student");
  assert.equal(sanitizeUser({ name: "Bob", auth: { salt: "zz", hash: "<script>", algo: "pbkdf2" } }).auth, null);
});
test("код завдання: round-trip і відхилення сміття", () => {
  const a = T.cleanAssignment({ id: "a1", title: "<b>Тест</b>", kind: "fixed", ids: ["html-1", "html-2"], createdAt: Date.now() });
  assert.ok(!/[<>]/.test(a.title));
  const back = T.decodeAssignment(T.encodeAssignment(a));
  assert.deepEqual(back, a);
  assert.equal(T.decodeAssignment("не-код"), null);
  assert.equal(T.cleanAssignment({ id: "../../x", kind: "fixed", ids: ["a"] }), null);
  assert.equal(T.cleanAssignment({ id: "ok", kind: "random", cats: [] }), null);
});
test("випадковий варіант: стабільний для учня, різний між учнями", () => {
  const a = T.cleanAssignment({ id: "r1", kind: "random", cats: ["html", "css"], count: 8, createdAt: Date.now() });
  const ids = (n) => T.questionsForAssignment(a, quizzes, n).map((x) => x.q.id).join();
  assert.equal(ids("Оля"), ids("оля")); assert.notEqual(ids("Оля"), ids("Іван"));
  assert.equal(T.questionsForAssignment(a, quizzes, "x").length, 8);
});
test("фіксоване завдання: пропускає видалені питання", () => {
  const a = T.cleanAssignment({ id: "f1", kind: "fixed", ids: ["html-1", "gone-9"], createdAt: Date.now() });
  assert.deepEqual(T.questionsForAssignment(a, quizzes, "x").map((x) => x.q.id), ["html-1"]);
});
test("робота учня: санітизація та обчислення відсотка", () => {
  const s = T.cleanSubmission({ assignmentId: "a1", student: "Оля<>", correct: 99, total: 10, date: "2026-01-01", mistakes: [{ id: "q", question: "<i>q</i>", picked: null, answer: "a" }] });
  assert.equal(s.correct, 10); assert.equal(s.percentage, 100); assert.ok(!/[<>]/.test(s.student + s.mistakes[0].question));
  assert.equal(T.cleanSubmission({ assignmentId: "a1", total: 0, date: "2026-01-01" }), null);
  assert.equal(T.parseSubmissionFile("{не json"), null);
});
test("власне питання: правильна відповідь має бути серед варіантів", () => {
  assert.equal(T.cleanQuestion({ question: "q", options: ["a", "b"], answer: "c" }), null);
  assert.equal(T.cleanQuestion({ question: "q", options: ["a", "a"], answer: "a" }), null);
  assert.ok(T.cleanQuestion({ question: "q", options: ["a", "b"], answer: "b" }));
});
test("оцінка 1–12 за відсотком", () => { assert.equal(T.suggestGrade(0), 1); assert.equal(T.suggestGrade(50), 6); assert.equal(T.suggestGrade(100), 12); });
