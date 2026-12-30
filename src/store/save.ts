import { GAME_CONFIG } from '../config/gameConfig';

export const SAVE_KEY = `fortune-coin-pusher-save-v${GAME_CONFIG.saveVersion}`;
const BACKUP_KEY = `${SAVE_KEY}-backup`;

export interface SaveData {
  version: number;
  balance: number;
  score: number;
  energy: number;
  screenProgress: number;
  giftProgress: number;
  /** 图鉴：已收集过的特殊物品 id，如 gold / silver / green / gift */
  collection: string[];
  /** 成就占位：后续扩展 */
  achievements: string[];
  /** 任务占位：后续扩展 */
  missions: string[];
  settings: {
    sound: boolean;
    /** normal 流畅 | smooth 流畅（低画质）| hd 高清 */
    quality: 'normal' | 'smooth' | 'hd';
  };
  /** 上次签到日期 yyyy-mm-dd（本地日期记录，后续扩展签到奖励） */
  lastSignInDate: string | null;
  lastFreeSupplyAt: number;
  lastAdSupplyAt: number;
  stats: {
    totalIn: number;
    totalOut: number;
    bestScore: number;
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
    missions: [],
    settings: { sound: true, quality: 'normal' },
    lastSignInDate: null,
    lastFreeSupplyAt: 0,
    lastAdSupplyAt: 0,
    stats: { totalIn: 0, totalOut: 0, bestScore: 0 },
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

/** 加载存档：版本不符或损坏时，备份旧数据后返回新手存档。 */
export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return freshSave();
    const parsed: unknown = JSON.parse(raw);
    if (isValidSave(parsed)) {
      // 补齐可能缺失的字段，做一次防御性合并
      return { ...freshSave(), ...parsed, settings: { ...freshSave().settings, ...parsed.settings }, stats: { ...freshSave().stats, ...parsed.stats } };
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
