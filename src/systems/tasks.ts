/** 每日任务：每天 0 点刷新 3 个，进度与领取状态计入存档。 */

export type TaskMetric = 'dropIn' | 'drops' | 'combo' | 'shake' | 'tower' | 'score';

export interface TaskDef {
  id: string;
  name: string;
  desc: string;
  target: number;
  reward: number;
  metric: TaskMetric;
  /** combo 用“最高值”判定，其余用累计值 */
  isMax?: boolean;
}

export const TASK_POOL: TaskDef[] = [
  { id: 'drop-in-50', name: '投币达人', desc: '今日投币 50 枚', target: 50, reward: 80, metric: 'dropIn' },
  { id: 'drops-30', name: '推币能手', desc: '今日推落 30 枚金币', target: 30, reward: 80, metric: 'drops' },
  { id: 'combo-5', name: '连击高手', desc: '单次连击达到 5', target: 5, reward: 100, metric: 'combo', isMax: true },
  { id: 'shake-1', name: '震台体验', desc: '今日使用一次震台', target: 1, reward: 100, metric: 'shake' },
  { id: 'tower-1', name: '币塔召唤', desc: '今日召唤一次币塔', target: 1, reward: 150, metric: 'tower' },
  { id: 'score-500', name: '积分冲刺', desc: '今日获得 500 积分', target: 500, reward: 100, metric: 'score' },
];

export interface DailyTaskState {
  /** 日期 yyyy-mm-dd（本地日期），与当天不符即重置 */
  date: string;
  progress: Record<string, number>;
  claimed: string[];
}

export function freshTaskState(date: string): DailyTaskState {
  return { date, progress: {}, claimed: [] };
}

/** 按日期确定性选取 3 个任务：同一天所有玩家看到同一组。 */
export function tasksForDate(date: string): TaskDef[] {
  let seed = 0;
  for (let i = 0; i < date.length; i++) seed = (seed * 31 + date.charCodeAt(i)) >>> 0;
  const pool = [...TASK_POOL];
  const picked: TaskDef[] = [];
  for (let k = 0; k < 3 && pool.length > 0; k++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    picked.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return picked;
}

export function taskById(id: string): TaskDef | undefined {
  return TASK_POOL.find((t) => t.id === id);
}
