/** 数字格式化：14500 -> "14.5K" */
export function formatScore(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  return `${n}`;
}

/** 投币滑块位置文案：-1..1 -> "左 0.9" / "中" / "右 0.9" */
export function formatDropPosition(v: number): string {
  if (Math.abs(v) < 0.05) return '中';
  const side = v < 0 ? '左' : '右';
  return `${side} ${Math.abs(v).toFixed(1)}`;
}

/** 秒数 -> "mm:ss" */
export function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
