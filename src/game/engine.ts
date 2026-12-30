import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { GAME_CONFIG } from '../config/gameConfig';
import { createCoinTexture } from './textures';
import { buildMachine, type MachineRefs } from '../rendering/scene';
import {
  COIN_HALF_HEIGHT,
  COIN_RADIUS,
  COIN_COLORS,
  initialCoinPositions,
  rollCoinKind,
  towerCoinPositions,
  type CoinKind,
} from '../physics/coins';

export type { CoinKind };

export interface GameEvents {
  onCollect: (kind: CoinKind | 'gift') => void;
  onLose: () => void;
  onGiftSpawned: () => void;
  /** 金币碰撞：strength 0–1（按撞击速度分层，音效层节流） */
  onCollision?: (strength: number) => void;
}

interface CoinSlot {
  body: RAPIER.RigidBody | null;
  kind: CoinKind;
  active: boolean;
}

const FRONT_EDGE_Z = 4.7;
const SIDE_LIMIT_X = 5.2;
const FALL_LIMIT_Y = -2.5;
/** InstancedMesh 物理池容量：取最高画质档上限，高清 320 枚。 */
const MAX_COIN_CAPACITY = 320;

/** 推币机引擎：Rapier 物理世界 + Three.js 渲染，金币用 InstancedMesh + 对象池。 */
export class CoinPusherEngine {
  private container: HTMLElement;
  private events: GameEvents;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private world!: RAPIER.World;
  private machine!: MachineRefs;
  private pusherBody!: RAPIER.RigidBody;
  private coinMesh!: THREE.InstancedMesh;
  private slots: CoinSlot[] = [];
  private freeSlots: number[] = [];
  private prevSpeed: number[] = [];
  private activeCount = 0;
  /** 当前画质档的台面金币上限（流畅 120 / 正常 220 / 高清 320） */
  private coinCap: number = GAME_CONFIG.maxCoins;
  private giftBody: RAPIER.RigidBody | null = null;
  private giftMesh: THREE.Mesh | null = null;
  private raf = 0;
  private lastTime = 0;
  private pusherTime = 0;
  private paused = false;
  private disposed = false;
  private shakeUntil = 0;
  private resizeObserver: ResizeObserver | null = null;
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();

  private constructor(container: HTMLElement, events: GameEvents) {
    this.container = container;
    this.events = events;
  }

  static async create(container: HTMLElement, events: GameEvents): Promise<CoinPusherEngine> {
    await RAPIER.init();
    const engine = new CoinPusherEngine(container, events);
    engine.init();
    return engine;
  }

  private init(): void {
    const { container } = this;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050914);
    this.scene.fog = new THREE.Fog(0x050914, 20, 34);

    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
    this.camera.position.set(0, 8.8, 12.4);
    this.camera.lookAt(0, -0.6, -0.2);

    // 地面（纵深）
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshStandardMaterial({ color: 0x04060f, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -1.7, 0);
    ground.receiveShadow = true;
    this.scene.add(ground);

    const coinTexture = createCoinTexture();
    this.machine = buildMachine(this.scene, coinTexture);

    // ---- 物理世界 ----
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });

    const fixed = (hx: number, hy: number, hz: number, x: number, y: number, z: number) => {
      const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
      return body;
    };
    fixed(4.5, 0.2, 4.5, 0, -0.2, 0.3); // 台面
    fixed(0.25, 0.85, 4.5, -4.75, 0.85, 0.3); // 左挡板
    fixed(0.25, 0.85, 4.5, 4.75, 0.85, 0.3); // 右挡板
    fixed(4.75, 1.5, 0.25, 0, 1.0, -4.45); // 背板
    fixed(4.5, 0.15, 0.8, 0, -1.35, 5.4); // 下层收集托盘

    // 推板：kinematic，每帧用 setNextKinematicTranslation 驱动
    this.pusherBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.4, -2.5),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(4.3, 0.4, 0.3).setFriction(0.4).setRestitution(0.05),
      this.pusherBody,
    );

    // ---- 金币 InstancedMesh + 对象池 ----
    const geo = new THREE.CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_HALF_HEIGHT * 2, 28);
    const mat = new THREE.MeshStandardMaterial({
      map: coinTexture,
      metalness: 0.85,
      roughness: 0.32,
    });
    this.coinMesh = new THREE.InstancedMesh(geo, mat, MAX_COIN_CAPACITY);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.castShadow = true;
    this.coinMesh.receiveShadow = true;
    this.scene.add(this.coinMesh);
    for (let i = 0; i < MAX_COIN_CAPACITY; i++) {
      this.slots.push({ body: null, kind: 'gold', active: false });
      this.freeSlots.push(i);
      this.prevSpeed.push(0);
      this.hideInstance(i);
      this.coinMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }
    if (this.coinMesh.instanceColor) this.coinMesh.instanceColor.needsUpdate = true;

    // 开局预铺金币
    for (const p of initialCoinPositions(GAME_CONFIG.initialCoinsOnTable)) {
      this.spawnCoinAt(p.x, p.y, p.z, rollCoinKind(GAME_CONFIG.specialCoinChance), p.rot);
    }

    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    const loop = (now: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min((now - this.lastTime) / 1000, 0.1);
      this.lastTime = now;
      if (!this.paused) {
        this.step(dt);
        this.syncGiftMesh();
      }
      this.machine.display.update();
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /** 物理步进：固定 1/60 步长 */
  private step(dt: number): void {
    this.pusherTime += dt;
    const pz = -2.5 + Math.sin(this.pusherTime * 1.0) * 0.9;
    this.pusherBody.setNextKinematicTranslation({ x: 0, y: 0.4, z: pz });
    this.machine.pusherMesh.position.z = pz;

    // 震台视觉：机台轻微抖动后衰减
    if (performance.now() < this.shakeUntil) {
      const remain = (this.shakeUntil - performance.now()) / 600;
      this.machine.machineGroup.position.x = Math.sin(performance.now() * 0.06) * 0.07 * remain;
    } else if (this.machine.machineGroup.position.x !== 0) {
      this.machine.machineGroup.position.x = 0;
    }

    const steps = Math.max(1, Math.round(dt / (1 / 60)));
    for (let i = 0; i < Math.min(steps, 3); i++) this.world.step();

    this.syncInstances();
    this.detectCollisions();
    this.checkDrops();
  }

  private syncInstances(): void {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (!slot.active || !slot.body) continue;
      const p = slot.body.translation();
      const r = slot.body.rotation();
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.quaternion.set(r.x, r.y, r.z, r.w);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.coinMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * 碰撞检测（近似）：金币线速度骤降即视为一次撞击，按撞击前速度分层上报。
   * 每帧最多上报一次最强撞击，音效层另有 70ms 节流。
   */
  private detectCollisions(): void {
    if (!this.events.onCollision) return;
    let best = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (!slot.active || !slot.body) continue;
      const v = slot.body.linvel();
      const speed = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
      const prev = this.prevSpeed[i];
      if (prev > 3 && speed < prev * 0.45) {
        best = Math.max(best, Math.min(1, prev / 8));
      }
      this.prevSpeed[i] = speed;
    }
    if (best > 0) this.events.onCollision(best);
  }

  private checkDrops(): void {
    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (!slot.active || !slot.body) continue;
      const p = slot.body.translation();
      if (p.z > FRONT_EDGE_Z) {
        const kind = slot.kind;
        this.removeCoin(i);
        this.events.onCollect(kind);
      } else if (Math.abs(p.x) > SIDE_LIMIT_X || p.y < FALL_LIMIT_Y) {
        this.removeCoin(i);
        this.events.onLose();
      }
    }
    if (this.giftBody) {
      const p = this.giftBody.translation();
      if (p.z > FRONT_EDGE_Z || p.y < FALL_LIMIT_Y || Math.abs(p.x) > SIDE_LIMIT_X) {
        this.removeGift();
        this.events.onCollect('gift');
      }
    }
  }

  private hideInstance(i: number): void {
    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.set(0.001, 0.001, 0.001);
    this.dummy.quaternion.identity();
    this.dummy.updateMatrix();
    this.coinMesh.setMatrixAt(i, this.dummy.matrix);
  }

  private removeCoin(i: number): void {
    const slot = this.slots[i];
    if (slot.body) this.world.removeRigidBody(slot.body);
    slot.body = null;
    slot.active = false;
    this.prevSpeed[i] = 0;
    this.activeCount = Math.max(0, this.activeCount - 1);
    this.hideInstance(i);
    this.freeSlots.push(i);
  }

  private spawnCoinAt(x: number, y: number, z: number, kind: CoinKind, yaw = 0): boolean {
    if (this.activeCount >= this.coinCap) return false;
    const idx = this.freeSlots.pop();
    if (idx === undefined) return false;
    const half = Math.sin(yaw / 2);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation({ x: 0, y: half, z: 0, w: Math.cos(yaw / 2) })
        .setLinearDamping(0.2)
        .setAngularDamping(1.0)
        .setCcdEnabled(true),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cylinder(COIN_HALF_HEIGHT, COIN_RADIUS)
        .setFriction(0.8)
        .setRestitution(0.05)
        .setDensity(1.2),
      body,
    );
    this.slots[idx] = { body, kind, active: true };
    this.prevSpeed[idx] = 0;
    this.activeCount += 1;
    this.coinMesh.setColorAt(idx, this.tmpColor.setHex(COIN_COLORS[kind]));
    if (this.coinMesh.instanceColor) this.coinMesh.instanceColor.needsUpdate = true;
    return true;
  }

  /** 从台面上方投一枚币：x 为 -1..1 的滑块位置 */
  dropCoin(sliderX: number): boolean {
    if (this.paused) return false;
    const x = THREE.MathUtils.clamp(sliderX * 3.4 + (Math.random() - 0.5) * 0.25, -3.8, 3.8);
    return this.spawnCoinAt(x, 4.2, -2.8 + (Math.random() - 0.5) * 0.3, rollCoinKind(GAME_CONFIG.specialCoinChance), Math.random() * Math.PI * 2);
  }

  /** 震台：对全部金币施加随机水平冲量 + 抖动动画；同时给礼盒一个向前冲量，避免礼盒卡在推板够不到的区域 */
  shake(): void {
    this.shakeUntil = performance.now() + 600;
    for (const slot of this.slots) {
      if (!slot.active || !slot.body) continue;
      slot.body.applyImpulse({ x: (Math.random() - 0.5) * 1.6, y: 0.5, z: (Math.random() - 0.5) * 1.6 }, true);
    }
    if (this.giftBody) {
      // 礼盒向前抛：震台的意义就是把卡住的礼盒震下来，冲量要足以让它向前滑 1–2 米
      this.giftBody.applyImpulse({ x: (Math.random() - 0.5) * 0.8, y: 1.0, z: 2.5 + Math.random() * 1.0 }, true);
    }
  }

  /** 召唤币塔：在推板后方生成一座 12 枚金币塔 */
  summonTower(): boolean {
    let ok = true;
    for (const p of towerCoinPositions()) {
      if (!this.spawnCoinAt(p.x, p.y + 0.4, p.z, 'gold', Math.random() * Math.PI * 2)) ok = false;
    }
    return ok;
  }

  /** 生成礼盒物理体（礼盒进度满时调用） */
  spawnGift(): boolean {
    if (this.giftBody) return false;
    const x = (Math.random() - 0.5) * 4;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(x, 3.5, -2.5).setLinearDamping(0.2).setAngularDamping(1.0),
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.45, 0.45, 0.45).setFriction(0.3).setRestitution(0.1),
      body,
    );
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.9, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.35, metalness: 0.2, emissive: 0x903a00 }),
    );
    mesh.castShadow = true;
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.94, 0.94, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xffd94a, roughness: 0.3, metalness: 0.6 }),
    );
    mesh.add(ribbon);
    const ribbon2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.94, 0.94),
      new THREE.MeshStandardMaterial({ color: 0xffd94a, roughness: 0.3, metalness: 0.6 }),
    );
    mesh.add(ribbon2);
    this.scene.add(mesh);
    this.giftBody = body;
    this.giftMesh = mesh;
    this.events.onGiftSpawned();
    return true;
  }

  private removeGift(): void {
    if (this.giftBody) this.world.removeRigidBody(this.giftBody);
    this.giftBody = null;
    if (this.giftMesh) {
      this.scene.remove(this.giftMesh);
      this.giftMesh.geometry.dispose();
      this.giftMesh = null;
    }
  }

  /** 每帧同步礼盒网格位置（在渲染循环外由 App 的 rAF 之外调用——这里并入 sync） */
  syncGiftMesh(): void {
    if (!this.giftBody || !this.giftMesh) return;
    const p = this.giftBody.translation();
    const r = this.giftBody.rotation();
    this.giftMesh.position.set(p.x, p.y, p.z);
    this.giftMesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  setDisplay(value: number): void {
    this.machine.display.setValue(value);
  }

  flashDisplay(): void {
    this.machine.display.flash();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  setQuality(q: 'normal' | 'smooth' | 'hd'): void {
    this.coinCap = GAME_CONFIG.qualityCoinCaps[q];
    if (q === 'smooth') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q === 'hd' ? 2 : 1.5));
      this.renderer.shadowMap.enabled = true;
    }
    this.resize();
  }

  activeCoinCount(): number {
    return this.activeCount;
  }

  coinCapLimit(): number {
    return this.coinCap;
  }

  hasGift(): boolean {
    return this.giftBody !== null;
  }

  /** 礼盒当前位置（测试探针；无礼盒时返回 null） */
  giftPosition(): { x: number; y: number; z: number } | null {
    if (!this.giftBody) return null;
    const p = this.giftBody.translation();
    return { x: p.x, y: p.y, z: p.z };
  }

  private resize(): void {
    const w = this.container.clientWidth || 480;
    const h = this.container.clientHeight || 420;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver?.disconnect();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
