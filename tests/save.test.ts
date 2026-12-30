import { describe, it, expect, beforeEach } from 'vitest';
import { freshSave, loadSave, persistSave, resetSave, SAVE_KEY, type SaveData } from '../src/store/save';
import { todayStr } from '../src/systems/checkin';

const BACKUP_KEY = `${SAVE_KEY}-backup`;

beforeEach(() => {
  localStorage.clear();
});

describe('存档序列化往返', () => {
  it('freshSave → persistSave → loadSave 完全一致', () => {
    const save = freshSave();
    save.balance = 12345;
    save.score = 67890;
    save.energy = 77;
    save.screenProgress = 123;
    save.giftProgress = 45;
    save.collection = ['gold', 'silver', 'gift'];
    save.settings = { sound: false, music: true, volume: 0.5, quality: 'hd' };
    save.lastSignInDate = '2026-12-31';
    save.signInStreak = 3;
    save.lastFreeSupplyAt = 1700000000000;
    save.stats = { totalIn: 500, totalOut: 300, bestScore: 67890, totalDrops: 250, bestCombo: 12, shakesUsed: 2, towersUsed: 1, giftsCollected: 1 };
    persistSave(save);
    expect(loadSave()).toEqual(save);
  });

  it('无存档时返回新手存档（余额 1000、能量 13、图鉴含 gold）', () => {
    const save = loadSave();
    expect(save.balance).toBe(1000);
    expect(save.energy).toBe(13);
    expect(save.score).toBe(0);
    expect(save.collection).toEqual(['gold']);
    expect(save.version).toBe(1);
  });

  it('resetSave 返回新手存档并写回 localStorage', () => {
    const custom: SaveData = { ...freshSave(), balance: 5, score: 999 };
    persistSave(custom);
    const reset = resetSave();
    expect(reset).toEqual(freshSave());
    expect(loadSave()).toEqual(freshSave());
  });
});

describe('旧存档迁移：缺字段补默认值', () => {
  it('v1 存档缺可选字段时补默认值，其余值保留', () => {
    const legacy = {
      version: 1,
      balance: 500,
      score: 250,
      energy: 42,
      screenProgress: 10,
      giftProgress: 20,
      collection: ['gold', 'green'],
      settings: { sound: false },
      stats: { totalIn: 100 },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(legacy));
    const loaded = loadSave();
    expect(loaded.balance).toBe(500);
    expect(loaded.score).toBe(250);
    expect(loaded.energy).toBe(42);
    expect(loaded.collection).toEqual(['gold', 'green']);
    expect(loaded.settings.sound).toBe(false);
    expect(loaded.stats.totalIn).toBe(100);
    // 缺失字段补默认值
    expect(loaded.tasks.date).toBe(todayStr());
    expect(loaded.tasks.progress).toEqual({});
    expect(loaded.tasks.claimed).toEqual([]);
    expect(loaded.achievements).toEqual([]);
    expect(loaded.lastSignInDate).toBeNull();
    expect(loaded.signInStreak).toBe(0);
    expect(loaded.lastFreeSupplyAt).toBe(0);
    expect(loaded.lastAdSupplyAt).toBe(0);
    expect(loaded.settings.music).toBe(true);
    expect(loaded.settings.volume).toBe(0.8);
    expect(loaded.settings.quality).toBe('normal');
    expect(loaded.stats.totalOut).toBe(0);
    expect(loaded.stats.bestScore).toBe(0);
    expect(loaded.stats.totalDrops).toBe(0);
    expect(loaded.stats.bestCombo).toBe(0);
    expect(loaded.stats.shakesUsed).toBe(0);
    expect(loaded.stats.towersUsed).toBe(0);
    expect(loaded.stats.giftsCollected).toBe(0);
  });

  it('版本号不符（旧版本）时备份旧数据并返回新手存档', () => {
    const raw = JSON.stringify({ version: 0, balance: 999 });
    localStorage.setItem(SAVE_KEY, raw);
    const loaded = loadSave();
    expect(loaded).toEqual(freshSave());
    expect(localStorage.getItem(BACKUP_KEY)).toBe(raw);
  });
});

describe('损坏存档异常恢复', () => {
  it('损坏的 JSON：备份原始内容并返回新手存档', () => {
    const raw = '{not valid json,,,';
    localStorage.setItem(SAVE_KEY, raw);
    expect(loadSave()).toEqual(freshSave());
    expect(localStorage.getItem(BACKUP_KEY)).toBe(raw);
  });

  it('合法 JSON 但不是对象：备份并返回新手存档', () => {
    const raw = '"hello"';
    localStorage.setItem(SAVE_KEY, raw);
    expect(loadSave()).toEqual(freshSave());
    expect(localStorage.getItem(BACKUP_KEY)).toBe(raw);
  });

  it('缺关键数字字段的存档视为无效：备份并返回新手存档', () => {
    const raw = JSON.stringify({ version: 1, balance: '很多' });
    localStorage.setItem(SAVE_KEY, raw);
    expect(loadSave()).toEqual(freshSave());
    expect(localStorage.getItem(BACKUP_KEY)).toBe(raw);
  });
});
