import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSIText, routeSIRequest } from "../cloudflare/si-core.js";

test("SI arithmetic routes and evaluates without eval", () => {
  assert.equal(routeSIRequest({ input: "=2+3*4" }).answer, "2+3*4 = 14");
  assert.equal(routeSIRequest({ input: "=۲^۳" }).answer, "2^3 = 8");
  assert.equal(routeSIRequest({ input: "=8/0" }).engineId, "si.specialist.error");
});

test("SI algebra solves linear and quadratic equations", () => {
  assert.match(routeSIRequest({ input: "2x+3=7" }).answer, /x = 2/);
  assert.match(routeSIRequest({ input: "x^2-5x+6=0" }).answer, /x₁ = 3/);
  assert.match(routeSIRequest({ input: "x^2+1=0" }).answer, /جواب ندارد/);
});

test("SI document engine returns only matching supplied excerpts", () => {
  const result = routeSIRequest({ input: "/doc پایتخت ایران", document: "تهران پایتخت ایران است. شیراز شهر دیگری است." });
  assert.equal(result.engineId, "si.knowledge.document");
  assert.match(result.answer, /تهران پایتخت ایران است/);
});

test("SI reasoning and tool planning are explicit and non-executing", () => {
  assert.match(routeSIRequest({ input: "/reason ساخت برنامه" }).answer, /هدف/);
  const plan = routeSIRequest({ input: "/plan-tool ارسال ایمیل" });
  assert.match(plan.answer, /اجرا نشده/);
});

test("SI code checker detects unbalanced delimiters without executing code", () => {
  const result = routeSIRequest({ input: "/code-check function demo() { return [1, 2];" });
  assert.equal(result.engineId, "si.coding.static-check");
  assert.match(result.answer, /بسته نشده/);
});

test("unmatched natural language falls through to the configured language model", () => {
  assert.equal(routeSIRequest({ input: "سلام، حالت چطوره؟" }), null);
});

test("Persian and Arabic digits are normalized", () => {
  assert.equal(normalizeSIText("۱۲۳ + ٤"), "123 + 4");
});
