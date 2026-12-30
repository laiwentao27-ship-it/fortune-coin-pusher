import { describe, it, expect, vi, afterEach } from 'vitest';
import { rollCoinKind, towerCoinPositions, initialCoinPositions } from '../src/physics/coins';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('rollCoinKind 特殊币概率（注入确定性随机源，不依赖运气）', () => {
  it('随机值 < 0.03 且第二次 < 0.5 → 银币', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValueOnce(0.02).mockReturnValueOnce(0.4);
    expect(rollCoinKind(0.03)).toBe('silver');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('随机值 < 0.03 且第二次 ≥ 0.5 → 绿幸运币', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.02).mockReturnValueOnce(0.6);
    expect(rollCoinKind(0.03)).toBe('green');
  });

  it('随机值恰好等于概率边界 0.03 → 普通金币（< 判定，不含边界）', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.03);
    expect(rollCoinKind(0.03)).toBe('gold');
  });

  it('随机值 ≥ 0.03 → 普通金币，只调用一次随机', () => {
    const spy = vi.spyOn(Math, 'random').mockReturnValueOnce(0.99);
    expect(rollCoinKind(0.03)).toBe('gold');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('概率为 0 时永远是金币；概率为 1 时永远是特殊币', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    expect(rollCoinKind(0)).toBe('gold');
    expect(rollCoinKind(1)).toBe('green');
  });
});

describe('towerCoinPositions 召唤币塔', () => {
  it('共 12 枚：底层 6 + 中层 4 + 顶层 2', () => {
    const pos = towerCoinPositions();
    expect(pos).toHaveLength(12);
    const layers = new Map<number, number>();
    for (const p of pos) layers.set(p.y, (layers.get(p.y) ?? 0) + 1);
    expect([...layers.values()].sort()).toEqual([2, 4, 6]);
  });

  it('全部落在推板后方附近（x ±0.9，z 约 -2.2±0.45，留浮点误差）', () => {
    for (const p of towerCoinPositions()) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(0.9);
      expect(p.z).toBeGreaterThanOrEqual(-2.66);
      expect(p.z).toBeLessThanOrEqual(-1.74);
    }
  });
});

describe('initialCoinPositions 开局预铺', () => {
  it('返回恰好请求的数量', () => {
    expect(initialCoinPositions(120)).toHaveLength(120);
    expect(initialCoinPositions(5)).toHaveLength(5);
    expect(initialCoinPositions(0)).toHaveLength(0);
  });

  it('位置都在台面范围内，y 分层合理', () => {
    for (const p of initialCoinPositions(120)) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(4.14);
      expect(p.z).toBeGreaterThanOrEqual(-3.5);
      expect(p.z).toBeLessThanOrEqual(4.3);
      expect(p.y).toBeGreaterThanOrEqual(0.06);
      expect(p.y).toBeLessThanOrEqual(0.27);
    }
  });
});
