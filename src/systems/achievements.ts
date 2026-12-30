import type { SaveData } from '../store/save';
import { levelFromScore } from './economy';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  reward: number;
  /** 当前进度 / 目标 */
  progress: (s: SaveData, extra: { streak: number; level: number }) => { current: number; target: number };
}

const clamp = (n: number): number => Math.max(0, Math.floor(n));

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-drop',
    name: '初露锋芒',
    desc: '首次推落 1 枚金币',
    reward: 50,
    progress: (s) => ({ current: clamp(s.stats.totalDrops), target: 1 }),
  },
  {
    id: 'drops-100',
    name: '小有收获',
    desc: '累计掉落 100 枚金币',
    reward: 100,
    progress: (s) => ({ current: clamp(s.stats.totalDrops), target: 100 }),
  },
  {
    id: 'drops-1000',
    name: '推币大师',
    desc: '累计掉落 1000 枚金币',
    reward: 500,
    progress: (s) => ({ current: clamp(s.stats.totalDrops), target: 1000 }),
  },
  {
    id: 'combo-10',
    name: '连击新星',
    desc: '单次连击达到 10',
    reward: 150,
    progress: (s) => ({ current: clamp(s.stats.bestCombo), target: 10 }),
  },
  {
    id: 'combo-20',
    name: '连击狂人',
    desc: '单次连击达到 20',
    reward: 300,
    progress: (s) => ({ current: clamp(s.stats.bestCombo), target: 20 }),
  },
  {
    id: 'score-10000',
    name: '积分过万',
    desc: '积分突破 10000',
    reward: 200,
    progress: (s) => ({ current: clamp(s.score), target: 10000 }),
  },
  {
    id: 'score-100000',
    name: '积分传奇',
    desc: '积分突破 100000',
    reward: 1000,
    progress: (s) => ({ current: clamp(s.score), target: 100000 }),
  },
  {
    id: 'tower-1',
    name: '币塔召唤者',
    desc: '召唤一次币塔',
    reward: 150,
    progress: (s) => ({ current: clamp(s.stats.towersUsed), target: 1 }),
  },
  {
    id: 'shake-1',
    name: '震天动地',
    desc: '使用一次震台',
    reward: 100,
    progress: (s) => ({ current: clamp(s.stats.shakesUsed), target: 1 }),
  },
  {
    id: 'gift-1',
    name: '礼盒猎手',
    desc: '收集 1 个礼盒',
    reward: 150,
    progress: (s) => ({ current: clamp(s.stats.giftsCollected), target: 1 }),
  },
  {
    id: 'signin-3',
    name: '持之以恒',
    desc: '连续签到 3 天',
    reward: 200,
    progress: (_s, extra) => ({ current: clamp(extra.streak), target: 3 }),
  },
  {
    id: 'level-5',
    name: '小有成就',
    desc: '等级达到 5 级',
    reward: 300,
    progress: (_s, extra) => ({ current: clamp(extra.level), target: 5 }),
  },
];

/** 额外上下文：连续签到天数与当前等级。 */
export function achievementExtra(save: SaveData): { streak: number; level: number } {
  return { streak: save.signInStreak, level: levelFromScore(save.score) };
}

/** 返回新达成的成就 id（尚未在 save.achievements 里的）。 */
export function checkNewAchievements(save: SaveData): string[] {
  const extra = achievementExtra(save);
  const done = new Set(save.achievements);
  const out: string[] = [];
  for (const def of ACHIEVEMENTS) {
    if (done.has(def.id)) continue;
    const p = def.progress(save, extra);
    if (p.current >= p.target) out.push(def.id);
  }
  return out;
}

/**
 * 对存档应用新达成的成就：加入已达成列表并直接发放奖励金币。
 * 返回 { save, unlocked }；无新成就时原样返回。
 */
export function grantAchievements(save: SaveData): { save: SaveData; unlocked: string[] } {
  const unlocked = checkNewAchievements(save);
  if (unlocked.length === 0) return { save, unlocked };
  const reward = unlocked.reduce((sum, id) => {
    const def = ACHIEVEMENTS.find((d) => d.id === id);
    return sum + (def ? def.reward : 0);
  }, 0);
  return {
    save: {
      ...save,
      achievements: [...save.achievements, ...unlocked],
      balance: save.balance + reward,
      stats: { ...save.stats, totalOut: save.stats.totalOut + reward },
    },
    unlocked,
  };
}
