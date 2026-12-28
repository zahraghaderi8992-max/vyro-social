import test from 'node:test';
import assert from 'node:assert/strict';
import { canUseVyroModelTier } from '../cloudflare/vyro-ai-policy.js';

test('model tier policy allows owner-only models to the owner', () => {
  assert.equal(canUseVyroModelTier('owner', 'owner'), true);
  assert.equal(canUseVyroModelTier('owner', 'proplus'), true);
  assert.equal(canUseVyroModelTier('proplus', 'owner'), false);
});

test('model tier policy preserves Free, Pro, and Pro Plus boundaries', () => {
  assert.equal(canUseVyroModelTier('free', 'free'), true);
  assert.equal(canUseVyroModelTier('free', 'pro'), false);
  assert.equal(canUseVyroModelTier('pro', 'pro'), true);
  assert.equal(canUseVyroModelTier('pro', 'proplus'), false);
  assert.equal(canUseVyroModelTier('proplus', 'proplus'), true);
});

test('unknown tiers fail closed', () => {
  assert.equal(canUseVyroModelTier('unknown', 'free'), false);
  assert.equal(canUseVyroModelTier('owner', 'unknown'), false);
});
