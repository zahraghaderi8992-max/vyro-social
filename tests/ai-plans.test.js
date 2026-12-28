import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VYRO_AI_PLAN_LIMITS,
  normalizeVyroTier,
  getVyroTierLimits,
} from '../src/modules/ai/services/aiPlans.js';

test('Free VYRO AI plan keeps unlimited messages and exact 24-hour quotas', () => {
  const limits = getVyroTierLimits('free');
  assert.equal(limits.messages, Infinity);
  assert.equal(limits.generatedMedia, 5);
  assert.equal(limits.generatedFiles, 10);
  assert.equal(limits.uploads, 4);
  assert.equal(limits.maxFileBytes, Infinity);
  assert.equal(limits.windowHours, 24);
});

test('Pro VYRO AI plan keeps media and upload quotas for 48 hours', () => {
  const limits = getVyroTierLimits('pro');
  assert.equal(limits.messages, Infinity);
  assert.equal(limits.generatedMedia, 20);
  assert.equal(limits.generatedFiles, Infinity);
  assert.equal(limits.uploads, 10);
  assert.equal(limits.windowHours, 48);
});

test('Pro Plus VYRO AI plan keeps the requested 48-hour quotas', () => {
  const limits = getVyroTierLimits('proplus');
  assert.equal(limits.messages, Infinity);
  assert.equal(limits.generatedMedia, 70);
  assert.equal(limits.generatedFiles, Infinity);
  assert.equal(limits.uploads, 50);
  assert.equal(limits.windowHours, 48);
});

test('tier normalization handles known aliases without granting unknown tiers', () => {
  assert.equal(normalizeVyroTier('pro_plus'), 'proplus');
  assert.equal(normalizeVyroTier('plus'), 'pro');
  assert.equal(normalizeVyroTier('owner'), 'owner');
  assert.equal(normalizeVyroTier('unexpected'), 'free');
  assert.deepEqual(Object.keys(VYRO_AI_PLAN_LIMITS).sort(), ['free', 'owner', 'pro', 'proplus']);
});
