/**
 * 音效管理器：全部 WebAudio 程序化合成，零外部素材、零付费。
 * - 首次用户交互后才创建 AudioContext（浏览器自动播放策略）。
 * - 所有发声方法内部 try/catch，音频失败绝不阻塞游戏。
 * - 背景音乐：8-bit 风格循环旋律（方波），默认音量很低，可独立开关。
 */

interface ToneOpts {
  freq: number;
  freqEnd?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
}

/** 8-bit 循环旋律：[midi 音高, 拍数]，0 表示休止。C 大调五声音阶小调子。 */
const BGM_SEQUENCE: Array<readonly [number, number]> = [
  [72, 1], [76, 1], [79, 1], [76, 1],
  [81, 1], [79, 1], [76, 1], [72, 1],
  [74, 1], [77, 1], [81, 1], [77, 1],
  [79, 2], [0, 1], [76, 1],
  [72, 1], [76, 1], [79, 1], [84, 1],
  [81, 1], [79, 1], [76, 1], [74, 1],
  [76, 2], [0, 1], [79, 1],
  [81, 1], [79, 1], [76, 1], [74, 1],
  [72, 2], [0, 2],
];

const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export class SoundManager {
  enabled = true;
  musicEnabled = true;
  volume = 0.8;

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private nextNoteAt = 0;
  private lastCollisionAt = 0;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.stopMusic();
    else if (this.musicEnabled && this.ctx) this.startMusic();
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) this.stopMusic();
    else if (this.enabled && this.ctx) this.startMusic();
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.master && this.ctx) {
      this.master.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
  }

  /** 首次用户交互时调用：创建并恢复 AudioContext，启动背景音乐。 */
  unlock(): void {
    if (!this.enabled) return;
    if (!this.ensure()) return;
    if (this.musicEnabled) this.startMusic();
  }

  private ensure(): boolean {
    try {
      if (!this.enabled) return false;
      if (!this.ctx) {
        const AC = window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.ctx.destination);
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0.16; // 背景音乐默认很低
        this.musicBus.connect(this.master);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    } catch {
      return false;
    }
  }

  private tone(opts: ToneOpts, bus?: GainNode | null): void {
    if (!this.ensure() || !this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + (opts.delay ?? 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = opts.type ?? 'sine';
      osc.frequency.setValueAtTime(Math.max(20, opts.freq), t0);
      if (opts.freqEnd !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), t0 + opts.dur);
      }
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(opts.gain ?? 0.25, t0 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
      osc.connect(gain);
      gain.connect(bus ?? this.master);
      osc.start(t0);
      osc.stop(t0 + opts.dur + 0.05);
    } catch {
      /* 忽略音频错误 */
    }
  }

  private noise(dur: number, filterFreq: number, gainValue: number, delay = 0): void {
    if (!this.ensure() || !this.ctx || !this.master) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainValue, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
    } catch {
      /* 忽略音频错误 */
    }
  }

  /** 投币声：短促金属叮（高频三角波双音） */
  coin(): void {
    this.tone({ freq: 2093, dur: 0.09, type: 'triangle', gain: 0.22 });
    this.tone({ freq: 2637, dur: 0.07, type: 'triangle', gain: 0.14, delay: 0.02 });
  }

  /** 金币掉落声：清脆落币（正弦高音 + 轻微噪声） */
  drop(): void {
    this.tone({ freq: 1568, freqEnd: 1175, dur: 0.12, type: 'sine', gain: 0.28 });
    this.noise(0.05, 4000, 0.08);
  }

  /** 金币碰撞声：按碰撞强度分层，节流防刷屏（最快 70ms 一次）。 */
  collision(strength: number): void {
    const now = performance.now();
    if (now - this.lastCollisionAt < 70) return;
    this.lastCollisionAt = now;
    const s = Math.max(0.05, Math.min(1, strength));
    this.noise(0.06, 900 + s * 1800, 0.05 + s * 0.16);
    this.tone({ freq: 320 + s * 420, dur: 0.05, type: 'triangle', gain: 0.04 + s * 0.1 });
  }

  /** 按钮点击 */
  click(): void {
    this.tone({ freq: 880, dur: 0.045, type: 'square', gain: 0.1 });
  }

  /** 礼盒开启：四音琶音 */
  gift(): void {
    [523, 659, 784, 1047].forEach((f, i) => {
      this.tone({ freq: f, dur: 0.16, type: 'triangle', gain: 0.2, delay: i * 0.07 });
    });
  }

  /** 奖励音效：上升琶音 */
  reward(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this.tone({ freq: f, dur: 0.18, type: 'triangle', gain: 0.2, delay: i * 0.06 });
    });
  }

  /** 成就达成：明亮三和弦 */
  achievement(): void {
    [784, 988, 1175].forEach((f, i) => {
      this.tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.2, delay: i * 0.05 });
    });
    this.tone({ freq: 1568, dur: 0.4, type: 'sine', gain: 0.16, delay: 0.18 });
  }

  /** 连击音效：音调随连击数升高 */
  combo(n: number): void {
    const base = 620 + Math.min(n, 20) * 42;
    this.tone({ freq: base, dur: 0.09, type: 'square', gain: 0.12 });
    this.tone({ freq: base * 1.5, dur: 0.1, type: 'square', gain: 0.08, delay: 0.05 });
  }

  /** 震台：低频轰鸣（50Hz 锯齿 + 低通噪声） */
  shake(): void {
    this.tone({ freq: 55, freqEnd: 38, dur: 0.6, type: 'sawtooth', gain: 0.3 });
    this.noise(0.55, 220, 0.28);
  }

  /** 背景音乐：8-bit 风格循环旋律（方波，低音量）。 */
  startMusic(): void {
    if (this.musicTimer !== null || !this.musicEnabled || !this.enabled) return;
    if (!this.ensure() || !this.ctx || !this.musicBus) return;
    this.nextNoteAt = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 200);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleMusic(): void {
    if (!this.ctx || !this.musicBus || !this.enabled || !this.musicEnabled) return;
    try {
      const beatSec = 60 / 132 / 2; // 132 BPM 八分音符
      while (this.nextNoteAt < this.ctx.currentTime + 0.45) {
        const [midi, beats] = BGM_SEQUENCE[this.musicStep % BGM_SEQUENCE.length];
        const dur = beats * beatSec;
        if (midi > 0) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'square';
          osc.frequency.value = midiToFreq(midi);
          gain.gain.setValueAtTime(0.0001, this.nextNoteAt);
          gain.gain.exponentialRampToValueAtTime(0.5, this.nextNoteAt + 0.01);
          gain.gain.exponentialRampToValueAtTime(0.0001, this.nextNoteAt + dur * 0.92);
          osc.connect(gain);
          gain.connect(this.musicBus);
          osc.start(this.nextNoteAt);
          osc.stop(this.nextNoteAt + dur);
        }
        this.nextNoteAt += dur;
        this.musicStep += 1;
      }
    } catch {
      /* 忽略音频错误 */
    }
  }
}

export const sound = new SoundManager();
