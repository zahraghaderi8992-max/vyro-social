const TIER_RANK = Object.freeze({ free: 0, pro: 1, proplus: 2, owner: 3 });

export function canUseVyroModelTier(userTier, minimumTier) {
  const userRank = TIER_RANK[String(userTier || '').toLowerCase()];
  const minimumRank = TIER_RANK[String(minimumTier || '').toLowerCase()];
  return Number.isInteger(userRank) && Number.isInteger(minimumRank) && userRank >= minimumRank;
}
