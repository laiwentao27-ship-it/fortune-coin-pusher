import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

describe('脚手架文件齐全', () => {
  it('关键文件都存在', () => {
    for (const f of [
      'package.json',
      'vite.config.ts',
      'vitest.config.ts',
      'tsconfig.json',
      'index.html',
      'src/main.tsx',
      'src/App.tsx',
      'src/game/engine.ts',
      'src/store/save.ts',
      'src/config/gameConfig.ts',
    ]) {
      expect(existsSync(path.join(root, f)), `缺少文件: ${f}`).toBe(true);
    }
  });
});

describe('游戏配置包含全部关键数值', () => {
  it('配置源码含关键字段', () => {
    const cfg = read('src/config/gameConfig.ts');
    for (const key of [
      'initialCoins',
      'screenProgressTarget',
      'giftProgressTarget',
      'shakeCost',
      'towerCost',
      'freeSupplyCoins',
      'adSupplyCoins',
      'maxCoins',
      'initialCoinsOnTable',
    ]) {
      expect(cfg.includes(key), `配置缺少: ${key}`).toBe(true);
    }
  });
});

describe('构建产物入口存在（需先跑 npm run build）', () => {
  it('dist/index.html 存在', () => {
    expect(existsSync(path.join(root, 'dist', 'index.html')), 'dist/index.html 不存在，请先跑 npm run build').toBe(true);
  });
});
