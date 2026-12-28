import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSIText, routeSIRequest } from '../cloudflare/si-core.js';

test('normalizes Persian and Arabic digits and common math symbols', () => {
  assert.equal(normalizeSIText('۲×۳ ÷ ۴ − ۱'), '2*3 / 4 - 1');
});

test('arithmetic engine respects precedence, grouping and exponentiation', () => {
  assert.match(routeSIRequest({ input: '=2+3*4' }).answer, /= 14$/);
  assert.match(routeSIRequest({ input: '=(2+3)^2' }).answer, /= 25$/);
});

test('arithmetic engine rejects division by zero safely', () => {
  const result = routeSIRequest({ input: '=8/0' });
  assert.equal(result.engineId, 'si.specialist.error');
  assert.match(result.answer, /تقسیم بر صفر/);
});

test('solves quadratic equations with two real roots', () => {
  const result = routeSIRequest({ input: '2x^2-5x+2=0' });
  assert.equal(result.engineId, 'si.math.algebra');
  assert.match(result.answer, /x₁ = 2/);
  assert.match(result.answer, /x₂ = 0.5/);
});

test('solves linear equations and identifies identities and contradictions', () => {
  assert.match(routeSIRequest({ input: '2x+4=0' }).answer, /x = -2/);
  assert.match(routeSIRequest({ input: 'x+1=x+1' }).answer, /برای هر مقدار x/);
  assert.match(routeSIRequest({ input: 'x+1=x+2' }).answer, /جواب ندارد/);
});

test('reports a quadratic with no real roots', () => {
  assert.match(routeSIRequest({ input: 'x^2+1=0' }).answer, /اعداد حقیقی جواب ندارد/);
});

test('document retrieval returns matching sentences in source order for ties', () => {
  const document = 'سیستم ورود امن است.\nبخش پرداخت هنوز آزمایشی است.\nورود با ایمیل فعال است.';
  const result = routeSIRequest({ input: '/doc ورود ایمیل', document });
  assert.equal(result.engineId, 'si.knowledge.document');
  assert.match(result.answer, /سیستم ورود امن است/);
  assert.match(result.answer, /ورود با ایمیل فعال است/);
  assert.doesNotMatch(result.answer, /بخش پرداخت/);
});

test('document retrieval reports when no matching sentence exists', () => {
  const result = routeSIRequest({ input: '/doc هواشناسی', document: 'این سند درباره ورود است.' });
  assert.match(result.answer, /پیدا نشد/);
});

test('static code check distinguishes balanced and mismatched delimiters', () => {
  assert.match(routeSIRequest({ input: '/code-check function f() { return [1, 2]; }' }).answer, /مورد آشکاری پیدا نشد/);
  assert.match(routeSIRequest({ input: '/code-check function f( { return 1; }' }).answer, /بستار/);
});

test('reasoning framework declares missing evidence instead of inventing facts', () => {
  const result = routeSIRequest({ input: '/reason بررسی درخواست' });
  assert.equal(result.engineId, 'si.reasoning.framework');
  assert.match(result.answer, /موارد نامشخص/);
  assert.ok(result.limitations.length);
});

test('tool planner proposes an operation but never executes it', () => {
  const result = routeSIRequest({ input: '/plan-tool بررسی وضعیت سرور' });
  assert.match(result.answer, /وضعیت: اجرا نشده/);
});

test('unsupported, empty and oversized requests fall through to the language model', () => {
  assert.equal(routeSIRequest({ input: '' }), null);
  assert.equal(routeSIRequest({ input: 'لطفاً توضیح بده' }), null);
  assert.equal(routeSIRequest({ input: 'x'.repeat(1801) }), null);
});
