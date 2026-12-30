/** 每日签到：本地日期记录，连续签到 1–7 天奖励递增，第 7 天给特殊金币图鉴。 */

export const CHECKIN_REWARDS = [50, 80, 120, 180, 250, 350, 500] as const;

/** 特殊金币图鉴 id：连续签到第 7 天获得 */
export const GOLDEN_COIN_ID = 'golden';

/** 本地日期 yyyy-mm-dd（不用 toISOString，避免 UTC 时区跨天）。 */
export function todayStr(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return todayStr(dt);
}

export interface CheckinPreview {
  alreadySigned: boolean;
  /** 本次签到是连续第几天（1–7，超过 7 天按 7 天奖励循环从第 1 天重新计） */
  day: number;
  reward: number;
  /** 本次签到是否为第 7 天（得特殊金币） */
  isDay7: boolean;
  /** 断签后 streak 将重置为 1 */
  streakBroken: boolean;
}

/** 根据上次签到日期与当前连续天数，预览今天签到的结果。 */
export function previewCheckin(lastSignInDate: string | null, streak: number, today = todayStr()): CheckinPreview {
  if (lastSignInDate === today) {
    return { alreadySigned: true, day: Math.min(Math.max(streak, 1), 7), reward: 0, isDay7: false, streakBroken: false };
  }
  const continued = lastSignInDate !== null && addDays(lastSignInDate, 1) === today;
  const newStreak = continued ? streak + 1 : 1;
  const day = ((newStreak - 1) % 7) + 1;
  return {
    alreadySigned: false,
    day,
    reward: CHECKIN_REWARDS[day - 1],
    isDay7: day === 7,
    streakBroken: !continued && streak > 0,
  };
}

/** 领取签到后新的连续天数。 */
export function nextStreak(lastSignInDate: string | null, streak: number, today = todayStr()): number {
  const p = previewCheckin(lastSignInDate, streak, today);
  if (p.alreadySigned) return streak;
  return p.day === 7 ? 7 : p.streakBroken ? 1 : streak + 1;
}
