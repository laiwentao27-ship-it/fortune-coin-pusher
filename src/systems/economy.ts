import { GAME_CONFIG } from '../config/gameConfig';

/** 根据连击数返回倍率 */
export function comboMultiplier(combo: number): number {
  let mult = 1;
  for (const [threshold, m] of GAME_CONFIG.comboTiers) {
    if (combo >= threshold) mult = m;
  }
  return mult;
}

/** 等级 = 每 1000 积分升 1 级 */
export function levelFromScore(score: number): number {
  return Math.floor(score / GAME_CONFIG.scorePerLevel) + 1;
}
