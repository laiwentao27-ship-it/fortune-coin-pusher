/**
 * App 组件测试：用 mock 引擎捕获游戏事件回调，真实驱动 App 内的
 * 掉币结算 / 连击 / 能量 / 电子屏 / 礼盒 / 道具冷却 / 投币队列 / 自动投币逻辑。
 * 不碰 Three.js / Rapier（mock 掉引擎模块），不改任何业务代码。
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import App from '../src/App';
import { SAVE_KEY, freshSave, type SaveData } from '../src/store/save';
import { ACHIEVEMENTS } from '../src/systems/achievements';
import { todayStr } from '../src/systems/checkin';

type CollectKind = 'gold' | 'silver' | 'green' | 'gift';

interface EngineEvents {
  onCollect: (kind: CollectKind) => void;
  onLose: () => void;
  onGiftSpawned: () => void;
}

const engineMock = vi.hoisted(() => ({
  events: null as EngineEvents | null,
  instance: null as any,
}));

vi.mock('../src/game/engine', () => {
  class MockEngine {
    static create(_container: HTMLElement, events: EngineEvents) {
      engineMock.events = events;
      const inst = new MockEngine();
      engineMock.instance = inst;
      return Promise.resolve(inst);
    }
    dropCoin = vi.fn(() => true);
    shake = vi.fn();
    summonTower = vi.fn();
    spawnGift = vi.fn(() => true);
    setDisplay = vi.fn();
    flashDisplay = vi.fn();
    setPaused = vi.fn();
    setQuality = vi.fn();
    activeCoinCount = vi.fn(() => 0);
    hasGift = vi.fn(() => false);
    dispose = vi.fn();
  }
  return { CoinPusherEngine: MockEngine };
});

/**
 * 默认种子：全部成就已解锁（避免成就奖励金币/Toast 干扰结算断言），
 * 且今天已签到（避免 900ms 后自动弹出签到窗口干扰查询）。
 */
function seedSave(patch: Partial<SaveData> = {}) {
  localStorage.setItem(
    SAVE_KEY,
    JSON.stringify({
      ...freshSave(),
      achievements: ACHIEVEMENTS.map((a) => a.id),
      lastSignInDate: todayStr(),
      ...patch,
    }),
  );
}

async function renderApp() {
  let result: ReturnType<typeof render>;
  await act(async () => {
    result = render(<App />);
    // 让 engine.create() 的 Promise 链跑完（回调注册 + setDisplay/setQuality）
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
  return result!;
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** 模拟引擎回调一枚币掉下前缘；waitMs 为与上一枚的时间间隔 */
function collect(kind: CollectKind, waitMs = 0) {
  act(() => {
    if (waitMs > 0) vi.advanceTimersByTime(waitMs);
    engineMock.events!.onCollect(kind);
  });
}

function clickButton(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

/** 底部状态行文本：倍率在 <span> 里，getByText 匹配不到，用 textContent 整体断言 */
function bottomLine(): string {
  return document.querySelector('.bottom-line')?.textContent ?? '';
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  engineMock.events = null;
  engineMock.instance = null;
  // 默认种子：全部成就已解锁、今天已签到（见 seedSave 说明）
  seedSave();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('掉币结算', () => {
  it('普通金币掉落：余额 +1、积分 +10', async () => {
    await renderApp();
    collect('gold');
    expect(screen.getByText('1001 币')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(bottomLine()).toMatch(/连击 1 · 1×/);
  });

  it('银币掉落：积分 5 倍（+50），余额 +1，弹出 5 倍提示', async () => {
    await renderApp();
    collect('silver');
    expect(screen.getByText('1001 币')).toBeTruthy();
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('银币掉落！积分 5 倍')).toBeTruthy();
  });

  it('绿幸运币掉落：积分 5 倍（+50），弹出幸运币提示', async () => {
    await renderApp();
    collect('green');
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('幸运币掉落！积分 5 倍')).toBeTruthy();
  });

  it('礼盒掉落：余额 +150、积分 +50，弹出礼盒提示', async () => {
    await renderApp();
    collect('gift');
    expect(screen.getByText('1150 币')).toBeTruthy();
    expect(screen.getByText('50')).toBeTruthy();
    expect(screen.getByText('礼盒掉落！+150 币')).toBeTruthy();
  });
});

describe('连击窗口与倍率', () => {
  it('3 秒内连续掉币累计连击，5 连 2× / 10 连 3× / 20 连 5×', async () => {
    await renderApp();
    for (let i = 1; i <= 20; i++) {
      collect('gold', 100);
      if (i === 5) expect(bottomLine()).toMatch(/连击 5 · 2×/);
      if (i === 10) expect(bottomLine()).toMatch(/连击 10 · 3×/);
      if (i === 20) expect(bottomLine()).toMatch(/连击 20 · 5×/);
    }
    // 积分：1–4 连 +10，5–9 连 +20，10–19 连 +30，第 20 连 +50，共 490
    expect(screen.getByText('490')).toBeTruthy();
    // 余额：1–4 连 +1，5–9 连 +2，10–19 连 +3，第 20 连 +5，共 +49
    expect(screen.getByText('1049 币')).toBeTruthy();
  });

  it('超过 3 秒无掉币：连击显示清零，下一枚从 1 连重新计', async () => {
    await renderApp();
    collect('gold');
    expect(bottomLine()).toMatch(/连击 1 · 1×/);
    advance(3500);
    expect(bottomLine()).toMatch(/连击 0 · 1×/);
    collect('gold');
    expect(bottomLine()).toMatch(/连击 1 · 1×/);
  });
});

describe('能量累计与上限', () => {
  it('每掉 5 枚 +1 能量', async () => {
    await renderApp();
    collect('gold', 100);
    collect('gold', 100);
    collect('gold', 100);
    collect('gold', 100);
    expect(screen.getByText(/能量 13 ·/)).toBeTruthy();
    collect('gold', 100);
    expect(screen.getByText(/能量 14 ·/)).toBeTruthy();
  });

  it('能量上限 100：99 能量掉 5 枚后封顶 100，不溢出', async () => {
    seedSave({ energy: 99 });
    await renderApp();
    for (let i = 0; i < 5; i++) collect('gold', 100);
    expect(screen.getByText(/能量 100 ·/)).toBeTruthy();
  });
});

describe('电子屏与礼盒进度', () => {
  it('电子屏进度满 500：奖励 +200 币、进度清零、闪屏并提示', async () => {
    seedSave({ screenProgress: 499 });
    await renderApp();
    collect('gold');
    expect(screen.getByText('1201 币')).toBeTruthy();
    expect(screen.getByText(/电子屏进度 0 \/ 500/)).toBeTruthy();
    expect(screen.getByText('电子屏奖励 +200 币')).toBeTruthy();
    expect(engineMock.instance.flashDisplay).toHaveBeenCalled();
  });

  it('礼盒进度满 300：进度清零、调用引擎生成礼盒并提示', async () => {
    seedSave({ giftProgress: 299 });
    await renderApp();
    collect('gold');
    expect(screen.getByText(/礼盒进度 0 \/ 300/)).toBeTruthy();
    expect(engineMock.instance.spawnGift).toHaveBeenCalledTimes(1);
    expect(screen.getByText('礼盒已生成！把它推下来')).toBeTruthy();
  });
});

describe('道具冷却与能量', () => {
  it('震台能量不足（13 < 50）：按钮置灰拒绝，提示消耗 50 能量，不调用引擎', async () => {
    await renderApp();
    const btn = screen.getByRole('button', { name: /震台/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(btn.textContent).toMatch(/消耗 50 能量/);
    clickButton(/震台/);
    expect(engineMock.instance.shake).not.toHaveBeenCalled();
    expect(screen.getByText(/能量 13 ·/)).toBeTruthy();
  });

  it('震台成功扣 50 能量，20 秒冷却内再次点击被拒，冷却结束可再用', async () => {
    seedSave({ energy: 200 });
    await renderApp();
    clickButton(/震台/);
    expect(engineMock.instance.shake).toHaveBeenCalledTimes(1);
    expect(screen.getByText('震台启动！')).toBeTruthy();
    expect(screen.getByText(/能量 150 ·/)).toBeTruthy();
    // 冷却中按钮置灰并显示剩余 0:20，再点无效
    const btn = screen.getByRole('button', { name: /震台/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(btn.textContent).toMatch(/冷却 0:20/);
    clickButton(/震台/);
    expect(engineMock.instance.shake).toHaveBeenCalledTimes(1);
    advance(20000);
    clickButton(/震台/);
    expect(engineMock.instance.shake).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/能量 100 ·/)).toBeTruthy();
  });

  it('召唤币塔能量不足（13 < 100）：按钮置灰拒绝，提示消耗 100 能量', async () => {
    await renderApp();
    const btn = screen.getByRole('button', { name: /召唤币塔/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(btn.textContent).toMatch(/消耗 100 能量/);
    clickButton(/召唤币塔/);
    expect(engineMock.instance.summonTower).not.toHaveBeenCalled();
  });

  it('召唤币塔成功扣 100 能量，60 秒冷却内再次点击被拒，冷却结束可再用', async () => {
    seedSave({ energy: 200 });
    await renderApp();
    clickButton(/召唤币塔/);
    expect(engineMock.instance.summonTower).toHaveBeenCalledTimes(1);
    expect(screen.getByText('币塔已召唤！')).toBeTruthy();
    expect(screen.getByText(/能量 100 ·/)).toBeTruthy();
    // 冷却中按钮置灰并显示剩余 1:00，再点无效
    const btn = screen.getByRole('button', { name: /召唤币塔/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(btn.textContent).toMatch(/冷却 1:00/);
    clickButton(/召唤币塔/);
    expect(engineMock.instance.summonTower).toHaveBeenCalledTimes(1);
    advance(60000);
    clickButton(/召唤币塔/);
    expect(engineMock.instance.summonTower).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/能量 0 ·/)).toBeTruthy();
  });
});

describe('投币队列与自动投币', () => {
  it('投 5 枚：立即扣 5 币、待投 5，队列每 120ms 出一枚，600ms 后出完', async () => {
    await renderApp();
    clickButton(/投 5 枚/);
    expect(screen.getByText('995 币')).toBeTruthy();
    expect(screen.getByText(/待结算 5/)).toBeTruthy();
    expect(engineMock.instance.dropCoin).toHaveBeenCalledTimes(0);
    advance(120);
    expect(engineMock.instance.dropCoin).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/待结算 4/)).toBeTruthy();
    advance(480);
    expect(engineMock.instance.dropCoin).toHaveBeenCalledTimes(5);
    expect(screen.getByText(/待结算 0/)).toBeTruthy();
  });

  it('余额为 0 时投币按钮置灰；自动投币开启被拒并提示余额不足', async () => {
    seedSave({ balance: 0 });
    await renderApp();
    expect((screen.getByRole('button', { name: /投 1 枚/ }) as HTMLButtonElement).disabled).toBe(true);
    clickButton(/自动投币/);
    expect(screen.getByText('余额不足，请先领免费补给')).toBeTruthy();
    expect(screen.getByText(/自动投币/)).toBeTruthy();
    advance(1000);
    expect(engineMock.instance.dropCoin).not.toHaveBeenCalled();
  });

  it('自动投币开启后每 450ms 投 1 枚，余额耗尽即停、不透支', async () => {
    seedSave({ balance: 2 });
    await renderApp();
    clickButton(/自动投币/);
    expect(screen.getByText('自动投币已开启')).toBeTruthy();
    advance(450);
    expect(screen.getByText('1 币')).toBeTruthy();
    advance(120);
    expect(engineMock.instance.dropCoin).toHaveBeenCalledTimes(1);
    advance(450);
    expect(screen.getByText('0 币')).toBeTruthy();
    advance(120);
    expect(engineMock.instance.dropCoin).toHaveBeenCalledTimes(2);
    advance(450);
    expect(screen.getByText('余额不足，请先领免费补给')).toBeTruthy();
    expect(engineMock.instance.dropCoin).toHaveBeenCalledTimes(2);
    expect(screen.getByText('0 币')).toBeTruthy();
  });

  it('自动投币可随时停止：停止后不再投币', async () => {
    await renderApp();
    clickButton(/自动投币/);
    clickButton(/停止投币/);
    expect(screen.getByText('自动投币已停止')).toBeTruthy();
    advance(2000);
    expect(engineMock.instance.dropCoin).not.toHaveBeenCalled();
    expect(screen.getByText('1000 币')).toBeTruthy();
  });
});

describe('免费补给', () => {
  it('余额为 0 时可领 +100 币；余额不为 0 时拒绝', async () => {
    seedSave({ balance: 0, lastFreeSupplyAt: 0 });
    await renderApp();
    clickButton(/免费补给/);
    expect(screen.getByText('100 币')).toBeTruthy();
    expect(screen.getByText('免费补给 +100 币')).toBeTruthy();
    // 余额不为 0 后按钮置灰，再点无效，余额不变
    const btn = screen.getByRole('button', { name: /免费补给/ });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    clickButton(/免费补给/);
    expect(screen.getByText('100 币')).toBeTruthy();
  });
});
