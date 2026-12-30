import * as THREE from 'three';

/** 程序化金币纹理：金色渐变 + 内圈 + ¥ 符号（Canvas 生成，无外部素材） */
export function createCoinTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 110, 10, 128, 128, 128);
  g.addColorStop(0, '#ffe98a');
  g.addColorStop(0.55, '#f5b81e');
  g.addColorStop(0.85, '#c07f0a');
  g.addColorStop(1, '#8a5a00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255, 240, 170, 0.9)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120, 70, 0, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(128, 128, 88, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#7a5200';
  ctx.font = 'bold 118px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('¥', 128, 134);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** 后方三位数电子显示屏：CanvasTexture，实时显示 0-999，支持奖励闪烁 */
export class DisplayBoard {
  readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private value = 0;
  private flashUntil = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 192;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.draw();
  }

  setValue(v: number): void {
    const next = Math.max(0, Math.min(999, Math.floor(v)));
    if (next !== this.value) {
      this.value = next;
      this.draw();
    }
  }

  flash(): void {
    this.flashUntil = performance.now() + 1600;
    this.draw();
  }

  /** 每帧调用：闪烁期间持续重绘 */
  update(): void {
    if (performance.now() < this.flashUntil) this.draw();
  }

  private draw(): void {
    const { ctx } = this;
    const flashing = performance.now() < this.flashUntil;
    ctx.fillStyle = flashing ? '#3a2f00' : '#0a1a3a';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#2c4a7a';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 504, 184);
    ctx.fillStyle = flashing ? '#fff3b0' : '#ffd94a';
    ctx.font = 'bold 128px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = flashing ? '#ffffff' : '#ffbf00';
    ctx.shadowBlur = flashing ? 42 : 22;
    ctx.fillText(String(this.value).padStart(3, '0'), 256, 102);
    ctx.shadowBlur = 0;
    this.texture.needsUpdate = true;
  }
}
