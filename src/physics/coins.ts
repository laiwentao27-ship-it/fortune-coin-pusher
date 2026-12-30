/** 金币种类与物理常量（与引擎共用） */
export type CoinKind = 'gold' | 'silver' | 'green';

export const COIN_RADIUS = 0.42;
export const COIN_HALF_HEIGHT = 0.045;
export const COIN_COLORS: Record<CoinKind, number> = {
  gold: 0xffffff, // 使用金色纹理本身的颜色
  silver: 0xd7dee8,
  green: 0x39d98a,
};

/** 决定一枚新币的种类：约 3% 为特殊币（银 / 绿各半） */
export function rollCoinKind(specialChance: number): CoinKind {
  const r = Math.random();
  if (r < specialChance) return Math.random() < 0.5 ? 'silver' : 'green';
  return 'gold';
}

/** 开局预铺金币位置：网格 + 随机抖动，双层叠放 */
export function initialCoinPositions(count: number): Array<{ x: number; y: number; z: number; rot: number }> {
  const out: Array<{ x: number; y: number; z: number; rot: number }> = [];
  const xs: number[] = [];
  for (let x = -3.6; x <= 3.61; x += 0.9) xs.push(x);
  const zs: number[] = [];
  for (let z = -3.4; z <= 4.21; z += 0.95) zs.push(z);
  let layer = 0;
  while (out.length < count) {
    for (const z of zs) {
      for (const x of xs) {
        if (out.length >= count) break;
        const jx = (Math.random() - 0.5) * 0.16;
        const jz = (Math.random() - 0.5) * 0.16;
        out.push({
          x: x + jx + (layer % 2 === 1 ? 0.45 : 0),
          y: 0.06 + layer * 0.1,
          z: z + jz,
          rot: Math.random() * Math.PI * 2,
        });
      }
      if (out.length >= count) break;
    }
    layer += 1;
    if (layer > 2) break;
  }
  return out.slice(0, count);
}

/** 召唤币塔：12 枚金字塔形堆叠（底层 3×2，中层 2×2，顶层 2 枚） */
export function towerCoinPositions(): Array<{ x: number; y: number; z: number }> {
  const base = { x: 0, z: -2.2 };
  const pos: Array<{ x: number; y: number; z: number }> = [];
  const layers: Array<Array<[number, number]>> = [
    [[-0.9, -0.45], [0, -0.45], [0.9, -0.45], [-0.9, 0.45], [0, 0.45], [0.9, 0.45]],
    [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]],
    [[-0.45, 0], [0.45, 0]],
  ];
  layers.forEach((cells, li) => {
    for (const [dx, dz] of cells) {
      // 坐标取 2 位小数：避免 -2.2 + -0.45 的浮点误差（-2.6500000000000004）越过边界判定
      const r2 = (n: number): number => Math.round(n * 100) / 100;
      pos.push({ x: r2(base.x + dx), y: 0.06 + li * 0.1, z: r2(base.z + dz) });
    }
  });
  return pos;
}
