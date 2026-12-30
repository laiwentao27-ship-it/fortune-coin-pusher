import { useEffect, useRef, useState } from 'react';
import { CoinPusherEngine, type CoinKind } from './game/engine';
import { GAME_CONFIG } from './config/gameConfig';
import { loadSave, persistSave, resetSave, type SaveData } from './store/save';
import { comboMultiplier, levelFromScore } from './systems/economy';
import { formatCountdown, formatDropPosition, formatScore } from './utils/format';
import { sound } from './audio/audio';
import { ACHIEVEMENTS, grantAchievements } from './systems/achievements';
import { freshTaskState, taskById, tasksForDate, type TaskMetric } from './systems/tasks';
import { GOLDEN_COIN_ID, nextStreak, previewCheckin, todayStr } from './systems/checkin';
import { CollectionModal, HowToModal, RulesModal } from './components/Modals';
import { AchievementsModal, CheckinModal, TasksModal } from './components/ProgressModals';

type ModalKind = 'howto' | 'collection' | 'rules' | 'achievements' | 'tasks' | 'checkin' | null;

function addUnique(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id];
}

/** 成就检查：返回带奖励的新存档与新达成 id；调用方负责 Toast 与音效。 */
function grantWithReward(base: SaveData): { save: SaveData; unlocked: string[]; reward: number } {
  const { save, unlocked } = grantAchievements(base);
  const reward = unlocked.reduce((sum, id) => {
    const def = ACHIEVEMENTS.find((d) => d.id === id);
    return sum + (def ? def.reward : 0);
  }, 0);
  return { save, unlocked, reward };
}

function achievementToast(unlocked: string[], reward: number): string {
  const names = unlocked
    .map((id) => ACHIEVEMENTS.find((d) => d.id === id)?.name ?? id)
    .join('、');
  return `🏆 成就达成：${names} +${reward} 币`;
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [slider, setSlider] = useState(0);
  const [pending, setPending] = useState(0);
  const [autoDrop, setAutoDrop] = useState(false);
  const [autoAim, setAutoAim] = useState(false);
  const [paused, setPaused] = useState(false);
  const [toast, setToast] = useState<{ id: number; msg: string } | null>(null);
  const [modal, setModal] = useState<ModalKind>(null);
  const [combo, setCombo] = useState(0);
  const [mult, setMult] = useState(1);
  const [giftOnTable, setGiftOnTable] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState(false);
  const [burst, setBurst] = useState<{ id: number; seed: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CoinPusherEngine | null>(null);
  const saveRef = useRef(save);
  const sliderRef = useRef(slider);
  const pendingRef = useRef(0);
  const autoDropRef = useRef(false);
  const autoAimRef = useRef(false);
  const pausedRef = useRef(false);
  const comboRef = useRef({ count: 0, lastAt: 0 });
  const dropsSinceEnergyRef = useRef(0);
  const shakeReadyAtRef = useRef(0);
  const towerReadyAtRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast({ id: Date.now(), msg });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  const applySave = (next: SaveData) => {
    saveRef.current = next;
    setSave(next);
  };

  const updateSave = (fn: (s: SaveData) => SaveData) => {
    applySave(fn(saveRef.current));
  };

  /** 每日任务进度推进（combo 用最高值，其余累计）。 */
  const bumpTask = (metric: TaskMetric, amount: number) => {
    const today = todayStr();
    updateSave((s) => {
      const state = s.tasks.date === today ? s.tasks : freshTaskState(today);
      const progress = { ...state.progress };
      for (const def of tasksForDate(today)) {
        if (def.metric !== metric) continue;
        progress[def.id] = def.isMax
          ? Math.max(progress[def.id] ?? 0, amount)
          : (progress[def.id] ?? 0) + amount;
      }
      return { ...s, tasks: { date: today, progress, claimed: [...state.claimed] } };
    });
  };

  /** 成就结算：有新成就时播放音效；Toast 延迟 2.7 秒弹出，避免覆盖当前的操作提示。 */
  const settleAchievements = (base: SaveData): SaveData => {
    const { save: next, unlocked, reward } = grantWithReward(base);
    if (unlocked.length > 0) {
      sound.achievement();
      const msg = achievementToast(unlocked, reward);
      window.setTimeout(() => showToast(msg), 2700);
    }
    return next;
  };

  // ---- 掉币结算（由引擎回调触发） ----
  const handleCollect = (kind: CoinKind | 'gift') => {
    const nowMs = Date.now();
    const c = comboRef.current;
    c.count = nowMs - c.lastAt <= GAME_CONFIG.comboWindowMs ? c.count + 1 : 1;
    c.lastAt = nowMs;
    const m = comboMultiplier(c.count);
    setCombo(c.count);
    setMult(m);
    setBurst({ id: nowMs, seed: Math.random() });
    if (c.count >= 5) sound.combo(c.count);

    const prev = saveRef.current;
    const next: SaveData = {
      ...prev,
      stats: { ...prev.stats },
      collection: [...prev.collection],
    };
    let coins = 0;
    let score = 0;
    if (kind === 'gift') {
      coins = GAME_CONFIG.giftReward;
      score = 50 * m;
      next.collection = addUnique(next.collection, 'gift');
      next.stats.giftsCollected += 1;
      setGiftOnTable(false);
      showToast(`礼盒掉落！+${coins} 币`);
      sound.gift();
    } else if (kind === 'gold') {
      coins = GAME_CONFIG.coinsPerDrop * m;
      score = GAME_CONFIG.scorePerDrop * m;
    } else {
      coins = GAME_CONFIG.coinsPerDrop * m;
      score = GAME_CONFIG.scorePerDrop * GAME_CONFIG.specialScoreMultiplier * m;
      next.collection = addUnique(next.collection, kind);
      showToast(kind === 'silver' ? '银币掉落！积分 5 倍' : '幸运币掉落！积分 5 倍');
      sound.reward();
    }
    next.balance += coins;
    next.score += score;
    next.stats.totalOut += coins;
    next.stats.totalDrops += 1;
    next.stats.bestCombo = Math.max(next.stats.bestCombo, c.count);
    next.stats.bestScore = Math.max(next.stats.bestScore, next.score);

    dropsSinceEnergyRef.current += 1;
    if (dropsSinceEnergyRef.current >= GAME_CONFIG.energyPerDrops) {
      dropsSinceEnergyRef.current = 0;
      next.energy = Math.min(GAME_CONFIG.maxEnergy, next.energy + 1);
    }

    next.screenProgress += 1;
    let screenRewarded = false;
    if (next.screenProgress >= GAME_CONFIG.screenProgressTarget) {
      next.screenProgress = 0;
      next.balance += GAME_CONFIG.screenReward;
      next.stats.totalOut += GAME_CONFIG.screenReward;
      screenRewarded = true;
    }
    next.giftProgress += 1;
    let giftSpawned = false;
    if (next.giftProgress >= GAME_CONFIG.giftProgressTarget) {
      next.giftProgress = 0;
      giftSpawned = true;
    }
    const settled = settleAchievements(next);
    applySave(settled);

    const engine = engineRef.current;
    if (engine) {
      engine.setDisplay(settled.screenProgress);
      if (screenRewarded) {
        engine.flashDisplay();
        showToast(`电子屏奖励 +${GAME_CONFIG.screenReward} 币`);
        sound.reward();
      }
      if (giftSpawned) {
        engine.spawnGift();
        showToast('礼盒已生成！把它推下来');
      }
    }
    if (kind === 'gold') sound.coin();
    bumpTask('drops', 1);
    bumpTask('score', score);
    bumpTask('combo', c.count);
  };

  // ---- 引擎初始化（仅一次） ----
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    sound.setEnabled(saveRef.current.settings.sound);
    sound.setMusicEnabled(saveRef.current.settings.music);
    sound.setVolume(saveRef.current.settings.volume);
    CoinPusherEngine.create(container, {
      onCollect: (kind) => handleCollect(kind),
      onLose: () => {
        /* 左右边缘掉出：不计分 */
      },
      onGiftSpawned: () => setGiftOnTable(true),
      onCollision: (strength) => sound.collision(strength),
    })
      .then((engine) => {
        if (cancelled) {
          engine.dispose();
          return;
        }
        engineRef.current = engine;
        engine.setDisplay(saveRef.current.screenProgress);
        engine.setQuality(saveRef.current.settings.quality);
        // 测试探针（无 UI 影响）：供 E2E 读取台面金币数 / 礼盒状态
        (window as unknown as { __coinPusherEngine?: CoinPusherEngine }).__coinPusherEngine = engine;
        setEngineReady(true);
      })
      .catch((err) => {
        console.error('引擎初始化失败', err);
        setEngineError(true);
        showToast('3D 场景加载失败，请刷新重试');
      });
    return () => {
      cancelled = true;
      engineRef.current?.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 首次用户交互后初始化音频（浏览器自动播放策略） ----
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // ---- 每秒时钟：倒计时、连击过期、跨天任务重置 ----
  useEffect(() => {
    const t = window.setInterval(() => {
      setNow(Date.now());
      const c = comboRef.current;
      if (c.count > 0 && Date.now() - c.lastAt > GAME_CONFIG.comboWindowMs) {
        c.count = 0;
        setCombo(0);
        setMult(1);
      }
      const today = todayStr();
      if (saveRef.current.tasks.date !== today) {
        updateSave((s) => ({ ...s, tasks: freshTaskState(today) }));
      }
    }, 500);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 签到：当天未签到时，首次打开自动弹出签到窗口
  useEffect(() => {
    if (saveRef.current.lastSignInDate !== todayStr()) {
      const t = window.setTimeout(() => setModal('checkin'), 900);
      return () => window.clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 自动保存：每 5 秒 + 页面隐藏时 ----
  useEffect(() => {
    const saveNow = () => persistSave(saveRef.current);
    const t = window.setInterval(saveNow, 5000);
    const onHide = () => {
      if (document.hidden) saveNow();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('beforeunload', saveNow);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('beforeunload', saveNow);
    };
  }, []);

  // ---- 投币队列：每 120ms 出一枚 ----
  useEffect(() => {
    const t = window.setInterval(() => {
      if (pendingRef.current <= 0 || pausedRef.current) return;
      const engine = engineRef.current;
      if (!engine) return;
      if (engine.dropCoin(sliderRef.current)) {
        pendingRef.current -= 1;
        setPending(pendingRef.current);
      }
    }, GAME_CONFIG.dropIntervalMs);
    return () => window.clearInterval(t);
  }, []);

  // ---- 自动投币：每 450ms 一枚 ----
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!autoDropRef.current || pausedRef.current) return;
      enqueue(1);
    }, GAME_CONFIG.autoDropIntervalMs);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- 自动瞄准：滑块缓慢左右扫动 ----
  useEffect(() => {
    const t = window.setInterval(() => {
      if (!autoAimRef.current || pausedRef.current) return;
      const v = Math.sin(Date.now() / 900) * 0.9;
      sliderRef.current = v;
      setSlider(v);
    }, 80);
    return () => window.clearInterval(t);
  }, []);

  const enqueue = (n: number) => {
    if (saveRef.current.balance < n) {
      if (n > 1 || pendingRef.current === 0) showToast('余额不足，请先领免费补给');
      return;
    }
    updateSave((s) => ({
      ...s,
      balance: s.balance - n,
      stats: { ...s.stats, totalIn: s.stats.totalIn + n },
    }));
    pendingRef.current += n;
    setPending(pendingRef.current);
    bumpTask('dropIn', n);
    sound.click();
  };

  const toggleAutoDrop = () => {
    if (!autoDropRef.current && saveRef.current.balance < 1) {
      showToast('余额不足，请先领免费补给');
      return;
    }
    autoDropRef.current = !autoDropRef.current;
    setAutoDrop(autoDropRef.current);
    showToast(autoDropRef.current ? '自动投币已开启' : '自动投币已停止');
    sound.click();
  };

  const toggleAutoAim = () => {
    autoAimRef.current = !autoAimRef.current;
    setAutoAim(autoAimRef.current);
    showToast(autoAimRef.current ? '自动瞄准已开启：滑块自动扫动' : '自动瞄准已关闭');
    sound.click();
  };

  const togglePause = () => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    engineRef.current?.setPaused(next);
    showToast(next ? '已暂停' : '继续运行');
    sound.click();
  };

  const doShake = () => {
    const s = saveRef.current;
    if (s.energy < GAME_CONFIG.shakeCost) {
      showToast('能量不足，需要 50 能量');
      return;
    }
    if (Date.now() < shakeReadyAtRef.current) {
      showToast(`震台冷却中，剩余 ${formatCountdown((shakeReadyAtRef.current - Date.now()) / 1000)}`);
      return;
    }
    updateSave((prev) => ({
      ...prev,
      energy: prev.energy - GAME_CONFIG.shakeCost,
      stats: { ...prev.stats, shakesUsed: prev.stats.shakesUsed + 1 },
    }));
    shakeReadyAtRef.current = Date.now() + GAME_CONFIG.shakeCooldownSec * 1000;
    engineRef.current?.shake();
    sound.shake();
    showToast('震台启动！');
    bumpTask('shake', 1);
    updateSave((prev) => settleAchievements(prev));
  };

  const doTower = () => {
    const s = saveRef.current;
    if (s.energy < GAME_CONFIG.towerCost) {
      showToast('能量不足，需要 100 能量');
      return;
    }
    if (Date.now() < towerReadyAtRef.current) {
      showToast(`召唤币塔冷却中，剩余 ${formatCountdown((towerReadyAtRef.current - Date.now()) / 1000)}`);
      return;
    }
    updateSave((prev) => ({
      ...prev,
      energy: prev.energy - GAME_CONFIG.towerCost,
      stats: { ...prev.stats, towersUsed: prev.stats.towersUsed + 1 },
    }));
    towerReadyAtRef.current = Date.now() + GAME_CONFIG.towerCooldownSec * 1000;
    const ok = engineRef.current?.summonTower();
    sound.reward();
    showToast(ok === false ? '币塔召唤失败：台面已满' : '币塔已召唤！');
    bumpTask('tower', 1);
    updateSave((prev) => settleAchievements(prev));
  };

  const claimFreeSupply = () => {
    const s = saveRef.current;
    if (s.balance > 0) {
      showToast('余额不为 0，免费补给暂不可领');
      return;
    }
    const remain = GAME_CONFIG.freeSupplyCooldownSec - (Date.now() - s.lastFreeSupplyAt) / 1000;
    if (remain > 0) {
      showToast(`免费补给冷却中，剩余 ${formatCountdown(remain)}`);
      return;
    }
    updateSave((prev) => ({
      ...prev,
      balance: prev.balance + GAME_CONFIG.freeSupplyCoins,
      lastFreeSupplyAt: Date.now(),
    }));
    sound.reward();
    showToast(`免费补给 +${GAME_CONFIG.freeSupplyCoins} 币`);
  };

  const claimAdSupply = () => {
    const s = saveRef.current;
    const remain = GAME_CONFIG.adSupplyCooldownSec - (Date.now() - s.lastAdSupplyAt) / 1000;
    if (remain > 0) {
      showToast(`广告补给冷却中，剩余 ${formatCountdown(remain)}`);
      return;
    }
    updateSave((prev) => ({
      ...prev,
      balance: prev.balance + GAME_CONFIG.adSupplyCoins,
      lastAdSupplyAt: Date.now(),
    }));
    sound.reward();
    showToast(`广告补给（模拟）+${GAME_CONFIG.adSupplyCoins} 币`);
  };

  const claimTask = (taskId: string) => {
    const today = todayStr();
    const def = taskById(taskId);
    if (!def) return;
    const s = saveRef.current;
    const state = s.tasks.date === today ? s.tasks : freshTaskState(today);
    const current = state.progress[taskId] ?? 0;
    if (current < def.target || state.claimed.includes(taskId)) return;
    updateSave((prev) => ({
      ...prev,
      balance: prev.balance + def.reward,
      stats: { ...prev.stats, totalOut: prev.stats.totalOut + def.reward },
      tasks: { ...state, claimed: [...state.claimed, taskId] },
    }));
    sound.reward();
    showToast(`任务完成：${def.name} +${def.reward} 币`);
  };

  const claimCheckin = () => {
    const today = todayStr();
    const s = saveRef.current;
    const preview = previewCheckin(s.lastSignInDate, s.signInStreak, today);
    if (preview.alreadySigned) return;
    const streak = nextStreak(s.lastSignInDate, s.signInStreak, today);
    let next: SaveData = {
      ...s,
      balance: s.balance + preview.reward,
      stats: { ...s.stats, totalOut: s.stats.totalOut + preview.reward },
      lastSignInDate: today,
      signInStreak: streak,
    };
    if (preview.isDay7) {
      next = { ...next, collection: addUnique(next.collection, GOLDEN_COIN_ID) };
    }
    const settled = settleAchievements(next);
    applySave(settled);
    sound.gift();
    showToast(
      preview.isDay7
        ? `签到第 7 天！+${preview.reward} 币，获得特殊金币「七日金币」`
        : `签到成功 +${preview.reward} 币（连续 ${streak} 天）`,
    );
  };

  const cycleQuality = () => {
    const order: Array<'normal' | 'smooth' | 'hd'> = ['normal', 'smooth', 'hd'];
    const labels: Record<string, string> = { normal: '正常', smooth: '流畅', hd: '高清' };
    const next = order[(order.indexOf(saveRef.current.settings.quality) + 1) % order.length];
    updateSave((s) => ({ ...s, settings: { ...s.settings, quality: next } }));
    engineRef.current?.setQuality(next);
    showToast(`画面已切换为${labels[next]}（金币上限 ${GAME_CONFIG.qualityCoinCaps[next]}）`);
    sound.click();
  };

  const toggleSound = () => {
    const next = !saveRef.current.settings.sound;
    updateSave((s) => ({ ...s, settings: { ...s.settings, sound: next } }));
    sound.setEnabled(next);
    if (next) sound.unlock();
    showToast(next ? '声音已开启' : '声音已关闭');
  };

  const toggleMusic = () => {
    const next = !saveRef.current.settings.music;
    updateSave((s) => ({ ...s, settings: { ...s.settings, music: next } }));
    sound.setMusicEnabled(next);
    if (next) sound.unlock();
    showToast(next ? '背景音乐已开启' : '背景音乐已关闭');
  };

  const onVolumeChange = (v: number) => {
    updateSave((s) => ({ ...s, settings: { ...s.settings, volume: v } }));
    sound.setVolume(v);
  };

  const handleResetSave = () => {
    if (!window.confirm('确定要重置存档吗？余额、积分、能量、图鉴都会清零，恢复为新手状态。')) return;
    const fresh = resetSave();
    applySave(fresh);
    comboRef.current = { count: 0, lastAt: 0 };
    setCombo(0);
    setMult(1);
    setGiftOnTable(false);
    setBurst(null);
    pendingRef.current = 0;
    setPending(0);
    engineRef.current?.setDisplay(0);
    engineRef.current?.setQuality(fresh.settings.quality);
    sound.setEnabled(fresh.settings.sound);
    sound.setMusicEnabled(fresh.settings.music);
    sound.setVolume(fresh.settings.volume);
    showToast('存档已重置');
  };

  const onSliderChange = (v: number) => {
    sliderRef.current = v;
    setSlider(v);
  };

  const shakeCd = Math.max(0, (shakeReadyAtRef.current - now) / 1000);
  const towerCd = Math.max(0, (towerReadyAtRef.current - now) / 1000);
  const freeRemain = Math.max(
    0,
    GAME_CONFIG.freeSupplyCooldownSec - (now - save.lastFreeSupplyAt) / 1000,
  );
  const adRemain = Math.max(0, GAME_CONFIG.adSupplyCooldownSec - (now - save.lastAdSupplyAt) / 1000);
  const qualityLabel = { normal: '正常', smooth: '流畅', hd: '高清' }[save.settings.quality];
  const level = levelFromScore(save.score);
  const today = todayStr();
  const taskState = save.tasks.date === today ? save.tasks : freshTaskState(today);
  const claimableTasks = tasksForDate(today).filter(
    (t) => (taskState.progress[t.id] ?? 0) >= t.target && !taskState.claimed.includes(t.id),
  ).length;
  const signedToday = save.lastSignInDate === today;

  return (
    <div className="app">
      <div className="phone">
        <header className="title-bar">
          <div className="title-main">
            <div className="title-cn">暴富推币机</div>
            <div className="title-en">COIN PUSHER / 01</div>
          </div>
          <div className="level-badge">Lv.{level}</div>
        </header>

        <div className="cards">
          <div className="card">
            <span className="card-label">余额</span>
            <span className="card-value gold">{save.balance} 币</span>
          </div>
          <div className="card">
            <span className="card-label">积分</span>
            <span className="card-value">{formatScore(save.score)}</span>
          </div>
        </div>

        <div className="status-line">永久运行 · 本机投入 {save.stats.totalIn} · 待结算 {pending}</div>
        <div className="status-line">
          电子屏进度 {save.screenProgress} / {GAME_CONFIG.screenProgressTarget} · 礼盒进度{' '}
          {save.giftProgress} / {GAME_CONFIG.giftProgressTarget} · 台面礼盒 {giftOnTable ? 1 : 0}
        </div>

        <div className="btn-row">
          <button className="btn" onClick={() => { setModal('howto'); sound.click(); }}>
            玩法
          </button>
          <button className="btn" onClick={() => { setModal('collection'); sound.click(); }}>
            图鉴
          </button>
          <button className="btn" onClick={togglePause}>
            {paused ? '继续' : '暂停'}
          </button>
        </div>

        <div className="btn-row progress-row">
          <button className="btn small" onClick={() => { setModal('achievements'); sound.click(); }}>
            🏆 成就 {save.achievements.length}/{ACHIEVEMENTS.length}
          </button>
          <button className="btn small" onClick={() => { setModal('tasks'); sound.click(); }}>
            📋 任务{claimableTasks > 0 ? ` · ${claimableTasks} 可领` : ''}
          </button>
          <button className="btn small" onClick={() => { setModal('checkin'); sound.click(); }}>
            📅 签到{signedToday ? ` · 已签 ${save.signInStreak} 天` : ' · 未签'}
          </button>
        </div>

        <div className="progress-track">
          <div
            className="progress-fill teal"
            style={{ width: `${(save.screenProgress / GAME_CONFIG.screenProgressTarget) * 100}%` }}
          />
        </div>
        <div className="progress-track">
          <div
            className="progress-fill orange"
            style={{ width: `${(save.giftProgress / GAME_CONFIG.giftProgressTarget) * 100}%` }}
          />
        </div>

        <div className="scene" ref={containerRef}>
          {!engineReady && !engineError && <div className="scene-loading">正在启动推币机…</div>}
          {engineError && <div className="scene-loading">3D 场景加载失败，请刷新重试</div>}
          {burst && (
            <div className="burst" key={burst.id} aria-hidden="true">
              {Array.from({ length: 12 }).map((_, i) => {
                const angle = (i / 12) * Math.PI * 2 + burst.seed * Math.PI;
                const dist = 34 + (i % 4) * 12;
                return (
                  <span
                    key={i}
                    className="burst-particle"
                    style={{
                      ['--tx' as string]: `${Math.cos(angle) * dist}px`,
                      ['--ty' as string]: `${Math.sin(angle) * dist - 30}px`,
                    }}
                  />
                );
              })}
            </div>
          )}
        </div>

        <div className="slider-row">
          <div className="slider-label">
            投币位置
            <span>{formatDropPosition(slider)}</span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            value={Math.round(slider * 100)}
            onChange={(e) => onSliderChange(Number(e.target.value) / 100)}
            aria-label="投币位置"
          />
        </div>

        <div className="console">
          <div className="console-head">
            <span>快速投币控制台</span>
            <span>待投 {pending}</span>
          </div>
          <div className="console-btns">
            <button className="coin-btn gold-btn" disabled={save.balance < 1 || paused} onClick={() => enqueue(1)}>
              投 1 枚<span>消耗 1 币</span>
            </button>
            <button className="coin-btn blue-btn" disabled={save.balance < 5 || paused} onClick={() => enqueue(5)}>
              投 5 枚<span>消耗 5 币</span>
            </button>
            <button className="coin-btn purple-btn" disabled={save.balance < 10 || paused} onClick={() => enqueue(10)}>
              投 10 枚<span>消耗 10 币</span>
            </button>
            <button className={`coin-btn teal-btn ${autoDrop ? 'active' : ''}`} disabled={paused} onClick={toggleAutoDrop}>
              {autoDrop ? '停止投币' : '自动投币'}
              <span>{autoDrop ? '点击停止' : '点击开启'}</span>
            </button>
          </div>
        </div>

        <button
          className="free-supply"
          disabled={save.balance > 0 || freeRemain > 0 || paused}
          onClick={claimFreeSupply}
        >
          {save.balance > 0
            ? '免费补给：余额不为 0 时不可领'
            : freeRemain > 0
              ? `免费补给冷却中 ${formatCountdown(freeRemain)}`
              : `免费补给 +${GAME_CONFIG.freeSupplyCoins} 币`}
        </button>

        <div className="tools-row">
          <button className={`btn small ${autoAim ? 'active' : ''}`} onClick={toggleAutoAim}>
            辅助装置{autoAim ? '：开' : ''}
          </button>
          <button
            className="tool-btn shake-btn"
            disabled={save.energy < GAME_CONFIG.shakeCost || shakeCd > 0 || paused}
            onClick={doShake}
          >
            震台
            <span>{shakeCd > 0 ? `冷却 ${formatCountdown(shakeCd)}` : `消耗 ${GAME_CONFIG.shakeCost} 能量`}</span>
          </button>
          <button
            className="tool-btn tower-btn"
            disabled={save.energy < GAME_CONFIG.towerCost || towerCd > 0 || paused}
            onClick={doTower}
          >
            召唤币塔
            <span>{towerCd > 0 ? `冷却 ${formatCountdown(towerCd)}` : `消耗 ${GAME_CONFIG.towerCost} 能量`}</span>
          </button>
        </div>

        <div className="misc-row">
          <button className="btn small" onClick={() => { setModal('rules'); sound.click(); }}>
            规则奖表
          </button>
          <button className="btn small" onClick={toggleSound}>
            声音：{save.settings.sound ? '开' : '关'}
          </button>
          <button className="btn small" onClick={toggleMusic}>
            音乐：{save.settings.music ? '开' : '关'}
          </button>
          <button className="btn small" onClick={cycleQuality}>
            画面：{qualityLabel}
          </button>
          <button className="btn small" onClick={claimAdSupply} disabled={adRemain > 0}>
            {adRemain > 0 ? `广告补给 ${formatCountdown(adRemain)}` : '广告补给'}
          </button>
          <label className="volume-ctl">
            音量
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(save.settings.volume * 100)}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              aria-label="音量"
            />
          </label>
        </div>

        <div className="bottom-line">
          能量 {save.energy} ·{' '}
          <span key={combo} className="combo-pop">
            连击 {combo} · {mult}×
          </span>
        </div>
        <div className="hint-line">
          {paused ? '已暂停：物理与自动投币均已停止。' : '拖动滑块选落点，推板会把金币推下前缘。'}
        </div>
        <button className="reset-link" onClick={handleResetSave}>
          重置存档
        </button>
        {toast && <div className="toast">{toast.msg}</div>}
      </div>

      {modal === 'howto' && <HowToModal onClose={() => setModal(null)} />}
      {modal === 'collection' && (
        <CollectionModal collected={save.collection} giftCount={save.stats.giftsCollected} onClose={() => setModal(null)} />
      )}
      {modal === 'rules' && <RulesModal onClose={() => setModal(null)} />}
      {modal === 'achievements' && <AchievementsModal save={save} onClose={() => setModal(null)} />}
      {modal === 'tasks' && <TasksModal save={save} onClaim={claimTask} onClose={() => setModal(null)} />}
      {modal === 'checkin' && <CheckinModal save={save} onClaim={claimCheckin} onClose={() => setModal(null)} />}
    </div>
  );
}
