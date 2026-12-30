/** 游戏全部数值配置：改数值只改这里。 */
export const GAME_CONFIG = {
  /** 新手初始金币 */
  initialCoins: 1000,
  /** 初始能量 */
  initialEnergy: 13,
  /** 能量上限 */
  maxEnergy: 100,
  /** 每掉 N 枚金币 +1 能量 */
  energyPerDrops: 5,

  /** 掉落 1 枚普通金币得币数（再乘连击倍率） */
  coinsPerDrop: 1,
  /** 掉落 1 枚普通金币得积分数（再乘连击倍率） */
  scorePerDrop: 10,
  /** 特殊金币积分倍数 */
  specialScoreMultiplier: 5,
  /** 特殊金币（银 / 绿幸运币）出现概率 */
  specialCoinChance: 0.03,

  /** 连击窗口（毫秒）：窗口内连续掉币才累计连击 */
  comboWindowMs: 3000,
  /** 连击档位：[连击数, 倍率] */
  comboTiers: [
    [1, 1],
    [5, 2],
    [10, 3],
    [20, 5],
  ] as Array<readonly [number, number]>,

  /** 电子屏进度满多少触发奖励 */
  screenProgressTarget: 500,
  /** 电子屏奖励金币 */
  screenReward: 200,
  /** 礼盒进度满多少生成礼盒 */
  giftProgressTarget: 300,
  /** 礼盒掉落奖励金币 */
  giftReward: 150,

  /** 余额为 0 时免费补给金币数 / 冷却秒数 */
  freeSupplyCoins: 100,
  freeSupplyCooldownSec: 60,
  /** 广告补给（模拟占位）金币数 / 冷却秒数 */
  adSupplyCoins: 200,
  adSupplyCooldownSec: 300,

  /** 震台：耗能 / 冷却秒数 */
  shakeCost: 50,
  shakeCooldownSec: 20,
  /** 召唤币塔：耗能 / 冷却秒数 / 塔的金币数 */
  towerCost: 100,
  towerCooldownSec: 60,
  towerCoins: 12,

  /** 投币：队列出币间隔毫秒 / 自动投币间隔毫秒 */
  dropIntervalMs: 120,
  autoDropIntervalMs: 450,

  /** 每 1000 积分升 1 级 */
  scorePerLevel: 1000,

  /** 台面金币上限 / 开局预铺金币数（正常画质） */
  maxCoins: 220,
  initialCoinsOnTable: 120,

  /** 画质档位对应的台面金币上限：流畅 120 / 正常 220 / 高清 320 */
  qualityCoinCaps: { smooth: 120, normal: 220, hd: 320 } as const,

  /** 存档版本号 */
  saveVersion: 1,
} as const;

export type GameConfig = typeof GAME_CONFIG;
