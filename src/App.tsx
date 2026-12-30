import { useEffect, useRef, useState } from 'react';
import { CoinPusherEngine, type CoinKind } from './game/engine';
import { GAME_CONFIG } from './config/gameConfig';
import { loadSave, persistSave, resetSave, type SaveData } from './store/save';
import { comboMultiplier, levelFromScore } from './systems/economy';
import { formatCountdown, formatDropPosition, formatScore } from './utils/format';
import { sound } from './audio/audio';
import { CollectionModal, HowToModal, RulesModal } from './components/Modals';

type ModalKind = 'howto' | 'collection' | 'rules' | null;

function addUnique(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id];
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

  // ---- 掉币结算（由引擎回调触发） ----
  const handleCollect = (kind: CoinKind | 'gift') => {
    const nowMs = Date.now();
    const c = comboRef.current;
    c.count = nowMs - c.lastAt <= GAME_CONFIG.comboWindowMs ? c.count + 1 : 1;
    c.lastAt = nowMs;
    const m = comboMultiplier(c.count);
    setCombo(c.count);
    setMult(m);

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
      setGiftOnTable(false);
      showToast(`礼盒掉落！+${coins} 币`);
      sound.reward();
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
    applySave(next);

    const engine = engineRef.current;
    if (engine) {
      engine.setDisplay(next.screenProgress);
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
  };

  // ---- 引擎初始化（仅一次） ----
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let cancelled = false;
    sound.setEnabled(saveRef.current.settings.sound);
    CoinPusherEngine.create(container, {
      onCollect: (kind) => handleCollect(kind),
      onLose: () => {
        /* 左右边缘掉出：不计分 */
      },
      onGiftSpawned: () => setGiftOnTable(true),
    })
      .then((engine) => {
        if (cancelled) {
          engine.dispose();
          return;
        }
        engineRef.current = engine;
        engine.setDisplay(saveRef.current.screenProgress);
        engine.setQuality(saveRef.current.settings.quality);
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

  // ---- 每秒时钟：倒计时、连击过期、签到日期记录 ----
  useEffect(() => {
    const t = window.setInterval(() => {
      setNow(Date.now());
      const c = comboRef.current;
      if (c.count > 0 && Date.now() - c.lastAt > GAME_CONFIG.comboWindowMs) {
        c.count = 0;
        setCombo(0);
        setMult(1);
      }
    }, 500);
    return () => window.clearInterval(t);
  }, []);

  // 签到：本地日期记录（后续扩展签到奖励）
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (saveRef.current.lastSignInDate !== today) {
      updateSave((s) => ({ ...s, lastSignInDate: today }));
    }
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
  };

  const toggleAutoAim = () => {
    autoAimRef.current = !autoAimRef.current;
    setAutoAim(autoAimRef.current);
    showToast(autoAimRef.current ? '自动瞄准已开启：滑块自动扫动' : '自动瞄准已关闭');
  };

  const togglePause = () => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    engineRef.current?.setPaused(next);
    showToast(next ? '已暂停' : '继续运行');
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
    updateSave((prev) => ({ ...prev, energy: prev.energy - GAME_CONFIG.shakeCost }));
    shakeReadyAtRef.current = Date.now() + GAME_CONFIG.shakeCooldownSec * 1000;
    engineRef.current?.shake();
    sound.shake();
    showToast('震台启动！');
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
    updateSave((prev) => ({ ...prev, energy: prev.energy - GAME_CONFIG.towerCost }));
    towerReadyAtRef.current = Date.now() + GAME_CONFIG.towerCooldownSec * 1000;
    engineRef.current?.summonTower();
    showToast('币塔已召唤！');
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
    showToast(`广告补给（模拟）+${GAME_CONFIG.adSupplyCoins} 币`);
  };

  const cycleQuality = () => {
    const order: Array<'normal' | 'smooth' | 'hd'> = ['normal', 'smooth', 'hd'];
    const labels: Record<string, string> = { normal: '正常', smooth: '流畅', hd: '高清' };
    const next = order[(order.indexOf(saveRef.current.settings.quality) + 1) % order.length];
    updateSave((s) => ({ ...s, settings: { ...s.settings, quality: next } }));
    engineRef.current?.setQuality(next);
    showToast(`画面已切换为${labels[next]}`);
  };

  const toggleSound = () => {
    const next = !saveRef.current.settings.sound;
    updateSave((s) => ({ ...s, settings: { ...s.settings, sound: next } }));
    sound.setEnabled(next);
    showToast(next ? '声音已开启' : '声音已关闭');
  };

  const handleResetSave = () => {
    if (!window.confirm('确定要重置存档吗？余额、积分、能量、图鉴都会清零，恢复为新手状态。')) return;
    const fresh = resetSave();
    applySave(fresh);
    comboRef.current = { count: 0, lastAt: 0 };
    setCombo(0);
    setMult(1);
    setGiftOnTable(false);
    pendingRef.current = 0;
    setPending(0);
    engineRef.current?.setDisplay(0);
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
          <button className="btn" onClick={() => setModal('howto')}>
            玩法
          </button>
          <button className="btn" onClick={() => setModal('collection')}>
            图鉴
          </button>
          <button className="btn" onClick={togglePause}>
            {paused ? '继续' : '暂停'}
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
          <button className="btn small" onClick={() => setModal('rules')}>
            规则奖表
          </button>
          <button className="btn small" onClick={toggleSound}>
            声音：{save.settings.sound ? '开' : '关'}
          </button>
          <button className="btn small" onClick={cycleQuality}>
            画面：{qualityLabel}
          </button>
          <button className="btn small" onClick={claimAdSupply} disabled={adRemain > 0}>
            {adRemain > 0 ? `广告补给 ${formatCountdown(adRemain)}` : '广告补给'}
          </button>
        </div>

        <div className="bottom-line">
          能量 {save.energy} · 连击 {combo} · {mult}×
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
      {modal === 'collection' && <CollectionModal collected={save.collection} onClose={() => setModal(null)} />}
      {modal === 'rules' && <RulesModal onClose={() => setModal(null)} />}
    </div>
  );
}
