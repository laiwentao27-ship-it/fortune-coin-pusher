import { describe, it, expect } from 'vitest';
import { comboMultiplier, levelFromScore } from '../src/systems/economy';
import { GAME_CONFIG } from '../src/config/gameConfig';

describe('comboMultiplier 连击倍率档位', () => {
  it('0 连击为 1×', () => {
    expect(comboMultiplier(0)).toBe(1);
  });

  it('1–4 连击为 1×', () => {
    expect(comboMultiplier(1)).toBe(1);
    expect(comboMultiplier(4)).toBe(1);
  });

  it('5 连击起为 2×（含 5，不含 10）', () => {
    expect(comboMultiplier(5)).toBe(2);
    expect(comboMultiplier(9)).toBe(2);
  });

  it('10 连击起为 3×（含 10，不含 20）', () => {
    expect(comboMultiplier(10)).toBe(3);
    expect(comboMultiplier(19)).toBe(3);
  });

  it('20 连击起为 5×，更高连击不再涨', () => {
    expect(comboMultiplier(20)).toBe(5);
    expect(comboMultiplier(100)).toBe(5);
  });
});

describe('levelFromScore 等级', () => {
  it('0–999 分为 1 级', () => {
    expect(levelFromScore(0)).toBe(1);
    expect(levelFromScore(999)).toBe(1);
  });

  it('每 1000 分升 1 级', () => {
    expect(levelFromScore(1000)).toBe(2);
    expect(levelFromScore(2500)).toBe(3);
    expect(levelFromScore(10000)).toBe(11);
  });
});

describe('GAME_CONFIG 关键数值（锁定任务约定的数值）', () => {
  it('掉币基础收益：+1 币 / +10 积分，幸运币 5 倍积分', () => {
    expect(GAME_CONFIG.coinsPerDrop).toBe(1);
    expect(GAME_CONFIG.scorePerDrop).toBe(10);
    expect(GAME_CONFIG.specialScoreMultiplier).toBe(5);
  });

  it('连击窗口 3000ms，档位 5 连 2× / 10 连 3× / 20 连 5×', () => {
    expect(GAME_CONFIG.comboWindowMs).toBe(3000);
    expect(GAME_CONFIG.comboTiers).toEqual([
      [1, 1],
      [5, 2],
      [10, 3],
      [20, 5],
    ]);
  });

  it('能量：上限 100，每掉 5 枚 +1', () => {
    expect(GAME_CONFIG.maxEnergy).toBe(100);
    expect(GAME_CONFIG.energyPerDrops).toBe(5);
    expect(GAME_CONFIG.initialEnergy).toBe(13);
  });

  it('电子屏满 500 奖 200 币；礼盒满 300 生成，掉落奖 150 币', () => {
    expect(GAME_CONFIG.screenProgressTarget).toBe(500);
    expect(GAME_CONFIG.screenReward).toBe(200);
    expect(GAME_CONFIG.giftProgressTarget).toBe(300);
    expect(GAME_CONFIG.giftReward).toBe(150);
  });

  it('道具：震台 50 能量 / 冷却 20 秒；召唤币塔 100 能量 / 冷却 60 秒 / 12 枚', () => {
    expect(GAME_CONFIG.shakeCost).toBe(50);
    expect(GAME_CONFIG.shakeCooldownSec).toBe(20);
    expect(GAME_CONFIG.towerCost).toBe(100);
    expect(GAME_CONFIG.towerCooldownSec).toBe(60);
    expect(GAME_CONFIG.towerCoins).toBe(12);
  });

  it('投币节奏：队列 120ms/枚，自动投币 450ms/枚', () => {
    expect(GAME_CONFIG.dropIntervalMs).toBe(120);
    expect(GAME_CONFIG.autoDropIntervalMs).toBe(450);
  });
});

describe('掉币结算算术（App 内 handleCollect 使用的公式，组件测试覆盖完整路径）', () => {
  it('普通金币：金币 = 1 × 倍率，积分 = 10 × 倍率', () => {
    for (const [combo, mult] of [
      [1, 1],
      [5, 2],
      [10, 3],
      [20, 5],
    ] as const) {
      const m = comboMultiplier(combo);
      expect(m).toBe(mult);
      expect(GAME_CONFIG.coinsPerDrop * m).toBe(mult);
      expect(GAME_CONFIG.scorePerDrop * m).toBe(10 * mult);
    }
  });

  it('幸运币（银/绿）：积分 = 10 × 5 × 倍率', () => {
    expect(GAME_CONFIG.scorePerDrop * GAME_CONFIG.specialScoreMultiplier * comboMultiplier(1)).toBe(50);
    expect(GAME_CONFIG.scorePerDrop * GAME_CONFIG.specialScoreMultiplier * comboMultiplier(5)).toBe(100);
  });

  it('礼盒掉落：+150 币，+50 × 倍率积分', () => {
    expect(GAME_CONFIG.giftReward).toBe(150);
    expect(50 * comboMultiplier(1)).toBe(50);
    expect(50 * comboMultiplier(10)).toBe(150);
  });
});
