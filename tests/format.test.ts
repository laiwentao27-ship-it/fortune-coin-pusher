import { describe, it, expect } from 'vitest';
import { formatScore, formatDropPosition, formatCountdown } from '../src/utils/format';

describe('formatScore 积分格式化', () => {
  it('10000 以下原样显示', () => {
    expect(formatScore(0)).toBe('0');
    expect(formatScore(999)).toBe('999');
    expect(formatScore(9999)).toBe('9999');
  });

  it('14500 → 14.5K', () => {
    expect(formatScore(14500)).toBe('14.5K');
  });

  it('10000 → 10.0K，100000 → 100.0K', () => {
    expect(formatScore(10000)).toBe('10.0K');
    expect(formatScore(100000)).toBe('100.0K');
  });
});

describe('formatDropPosition 投币位置滑块映射', () => {
  it('接近 0 显示“中”', () => {
    expect(formatDropPosition(0)).toBe('中');
    expect(formatDropPosition(0.04)).toBe('中');
    expect(formatDropPosition(-0.04)).toBe('中');
  });

  it('正值显示“右 x.x”', () => {
    expect(formatDropPosition(0.9)).toBe('右 0.9');
    expect(formatDropPosition(0.5)).toBe('右 0.5');
  });

  it('负值显示“左 x.x”', () => {
    expect(formatDropPosition(-0.9)).toBe('左 0.9');
    expect(formatDropPosition(-0.33)).toBe('左 0.3');
  });
});

describe('formatCountdown 秒数 → mm:ss', () => {
  it('0 秒 → 0:00，个位数秒补零', () => {
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(5)).toBe('0:05');
    expect(formatCountdown(59)).toBe('0:59');
  });

  it('满 60 秒进位到分钟', () => {
    expect(formatCountdown(60)).toBe('1:00');
    expect(formatCountdown(125)).toBe('2:05');
  });

  it('小数秒向上取整，负数按 0 算', () => {
    expect(formatCountdown(20.4)).toBe('0:21');
    expect(formatCountdown(-3)).toBe('0:00');
  });
});
