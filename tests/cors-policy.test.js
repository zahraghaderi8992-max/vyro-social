import test from 'node:test';
import assert from 'node:assert/strict';
import { getCorsHeaders } from '../supabase/functions/_shared/cors-policy.js';

const requestWithOrigin = (origin) => new Request('https://example.test/function', {
  method: 'OPTIONS',
  headers: origin ? { Origin: origin } : {}
});

test('CORS reflects only explicitly allowed VYRO app origins', () => {
  const headers = getCorsHeaders(requestWithOrigin('https://vyro-web-b9p.pages.dev'));
  assert.equal(headers['Access-Control-Allow-Origin'], 'https://vyro-web-b9p.pages.dev');
  assert.equal(headers.Vary, 'Origin');
});

test('CORS does not grant browser access to arbitrary origins', () => {
  const headers = getCorsHeaders(requestWithOrigin('https://attacker.example'));
  assert.equal(Object.hasOwn(headers, 'Access-Control-Allow-Origin'), false);
  assert.equal(headers.Vary, 'Origin');
});

test('CORS supports Capacitor Android origin', () => {
  const headers = getCorsHeaders(requestWithOrigin('capacitor://localhost'));
  assert.equal(headers['Access-Control-Allow-Origin'], 'capacitor://localhost');
});

test('CORS supports an explicitly configured additional origin', () => {
  const headers = getCorsHeaders(requestWithOrigin('https://preview.example'), 'https://preview.example');
  assert.equal(headers['Access-Control-Allow-Origin'], 'https://preview.example');
});

test('CORS does not emit an allow-origin header for non-browser requests', () => {
  const headers = getCorsHeaders(requestWithOrigin(''));
  assert.equal(Object.hasOwn(headers, 'Access-Control-Allow-Origin'), false);
});
