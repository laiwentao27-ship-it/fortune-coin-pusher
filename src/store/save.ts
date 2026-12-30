import { GAME_CONFIG } from '../config/gameConfig';
import { freshTaskState, type DailyTaskState } from '../systems/tasks';
import { todayStr } from '../systems/checkin';

export const SAVE_KEY = `fortune-coin-pusher-save-v${GAME_CONFIG.saveVersion}`;
const BACKUP_KEY = `${SAVE_KEY}-backup`;

export interface SaveData {
  version: number;
  balance: number;
  score: number;
  energy: number;
  screenProgress: number;
  giftProgress: number;
  /** 图鉴：已收集过的特殊物品 id，如 gold / silver / green / gift / golden */
  collection: string[];
  /** 成就：已达成（且已领取奖励）的成就 id */
  achievements: string[];
  /** 每日任务状态（日期不符时按当天重置） */
  tasks: DailyTaskState;
  settings: {
    sound: boolean;
    music: boolean;
    /** 音量 0–1 */
    volume: number;
    /** smooth 流畅（低画质）| normal 正常 | hd 高清 */
    quality: 'normal' | 'smooth' | 'hd';
  };
  /** 上次签到日期 yyyy-mm-dd（本地日期） */
  lastSignInDate: string | null;
  /** 连续签到天数 */
  signInStreak: number;
  lastFreeSupplyAt: number;
  lastAdSupplyAt: number;
  stats: {
    totalIn: number;
    totalOut: number;
    bestScore: number;
    /** 累计掉落金币数（含礼盒） */
    totalDrops: number;
    /** 历史最高连击 */
    bestCombo: number;
    shakesUsed: number;
    towersUsed: number;
    giftsCollected: number;
  };
}

export function freshSave(): SaveData {
  return {
    version: GAME_CONFIG.saveVersion,
    balance: GAME_CONFIG.initialCoins,
    score: 0,
    energy: GAME_CONFIG.initialEnergy,
    screenProgress: 0,
    giftProgress: 0,
    collection: ['gold'],
    achievements: [],
    tasks: freshTaskState(todayStr()),
    settings: { sound: true, music: true, volume: 0.8, quality: 'normal' },
    lastSignInDate: null,
    signInStreak: 0,
    lastFreeSupplyAt: 0,
    lastAdSupplyAt: 0,
    stats: {
      totalIn: 0,
      totalOut: 0,
      bestScore: 0,
      totalDrops: 0,
      bestCombo: 0,
      shakesUsed: 0,
      towersUsed: 0,
      giftsCollected: 0,
    },
  };
}

function isValidSave(v: unknown): v is SaveData {
  if (!v || typeof v !== 'object') return false;
  const s = v as Partial<SaveData>;
  return (
    s.version === GAME_CONFIG.saveVersion &&
    typeof s.balance === 'number' &&
    typeof s.score === 'number' &&
    typeof s.energy === 'number' &&
    typeof s.screenProgress === 'number' &&
    typeof s.giftProgress === 'number' &&
    Array.isArray(s.collection) &&
    !!s.settings &&
    typeof s.settings.sound === 'boolean' &&
    !!s.stats &&
    typeof s.stats.totalIn === 'number'
  );
}

/**
 * 加载存档：版本不符或损坏时，备份旧数据后返回新手存档。
 * 新字段一律有默认值：旧存档（缺字段）与 freshSave 合并后正常读取。
 */
export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return freshSave();
    const parsed: unknown = JSON.parse(raw);
    if (isValidSave(parsed)) {
      // 补齐可能缺失的字段，做一次防御性合并（旧存档迁移）
      const merged: SaveData = {
        ...freshSave(),
        ...parsed,
        settings: { ...freshSave().settings, ...parsed.settings },
        stats: { ...freshSave().stats, ...parsed.stats },
        // 旧存档的 missions 占位字段已废弃，不再保留
        tasks:
          parsed.tasks && typeof parsed.tasks === 'object' && typeof parsed.tasks.date === 'string'
            ? { ...freshTaskState(todayStr()), ...parsed.tasks }
            : freshTaskState(todayStr()),
      };
      return merged;
    }
    localStorage.setItem(BACKUP_KEY, raw);
    return freshSave();
  } catch {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) localStorage.setItem(BACKUP_KEY, raw);
    } catch {
      /* 忽略备份失败 */
    }
    return freshSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* 存储空间不足等异常：静默失败，不阻塞游戏 */
  }
}

export function resetSave(): SaveData {
  const fresh = freshSave();
  persistSave(fresh);
  return fresh;
}
