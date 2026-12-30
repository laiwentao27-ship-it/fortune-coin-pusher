import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');

test('脚手架文件齐全', () => {
  for (const f of [
    'package.json',
    'vite.config.ts',
    'tsconfig.json',
    'index.html',
    'src/main.tsx',
    'src/App.tsx',
    'src/game/engine.ts',
    'src/store/save.ts',
    'src/config/gameConfig.ts',
  ]) {
    assert.ok(existsSync(path.join(root, f)), `缺少文件: ${f}`);
  }
});

test('游戏配置包含全部关键数值', () => {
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
    assert.ok(cfg.includes(key), `配置缺少: ${key}`);
  }
});

test('构建产物入口存在（需先跑 npm run build）', () => {
  assert.ok(existsSync(path.join(root, 'dist', 'index.html')), 'dist/index.html 不存在，请先跑 npm run build');
});
