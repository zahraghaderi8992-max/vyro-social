export const VYRO_AI_PLAN_LIMITS = Object.freeze({
  free: Object.freeze({ messages: { assistant: 25, support: 25, code: 8 }, images: 2, uploads: 5, maxFileBytes: 1024 * 1024 }),
  plus: Object.freeze({ messages: { assistant: 120, support: 80, code: 60 }, images: 15, uploads: 30, maxFileBytes: 4 * 1024 * 1024 }),
  proplus: Object.freeze({ messages: { assistant: 400, support: 250, code: 200 }, images: 60, uploads: 100, maxFileBytes: 8 * 1024 * 1024 }),
  owner: Object.freeze({ messages: { assistant: Infinity, support: Infinity, code: Infinity }, images: Infinity, uploads: Infinity, maxFileBytes: 20 * 1024 * 1024 })
});

export function normalizeVyroTier(value) {
  const tier = String(value || 'free').trim().toLowerCase();
  if (tier === 'owner') return 'owner';
  if (tier === 'pro' || tier === 'proplus') return 'proplus';
  return tier === 'plus' ? 'plus' : 'free';
}

export function getVyroTierLabel(tier) {
  return ({ owner: 'Owner · نامحدود', free: 'Free', plus: 'Plus', proplus: 'Pro Plus' })[normalizeVyroTier(tier)];
}

export function getVyroTierLimits(tier) {
  return VYRO_AI_PLAN_LIMITS[normalizeVyroTier(tier)];
}
