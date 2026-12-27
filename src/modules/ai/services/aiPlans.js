export const VYRO_AI_PLAN_LIMITS = Object.freeze({
  free: Object.freeze({
    messages: Infinity,
    generatedMedia: 5,
    generatedFiles: 10,
    uploads: 4,
    maxFileBytes: Infinity,
    windowHours: 24
  }),
  pro: Object.freeze({
    messages: Infinity,
    generatedMedia: 20,
    generatedFiles: Infinity,
    uploads: 10,
    maxFileBytes: Infinity,
    windowHours: 48
  }),
  proplus: Object.freeze({
    messages: Infinity,
    generatedMedia: 70,
    generatedFiles: Infinity,
    uploads: 50,
    maxFileBytes: Infinity,
    windowHours: 48
  }),
  owner: Object.freeze({
    messages: Infinity,
    generatedMedia: Infinity,
    generatedFiles: Infinity,
    uploads: Infinity,
    maxFileBytes: Infinity,
    windowHours: 0
  })
});

export function normalizeVyroTier(value) {
  const tier = String(value || 'free').trim().toLowerCase();
  if (tier === 'owner') return 'owner';
  if (tier === 'proplus' || tier === 'pro_plus') return 'proplus';
  if (tier === 'pro' || tier === 'plus') return 'pro';
  return 'free';
}

export function getVyroTierLabel(tier) {
  return ({ owner: 'Owner · نامحدود', free: 'Free', pro: 'Pro', proplus: 'Pro Plus' })[normalizeVyroTier(tier)];
}

export function getVyroTierLimits(tier) {
  return VYRO_AI_PLAN_LIMITS[normalizeVyroTier(tier)];
}
