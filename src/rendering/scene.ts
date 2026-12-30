import * as THREE from 'three';
import { DisplayBoard } from '../game/textures';

export interface MachineRefs {
  machineGroup: THREE.Group;
  pusherMesh: THREE.Mesh;
  display: DisplayBoard;
  coinTexture: THREE.CanvasTexture;
}

/**
 * 搭建街机机台静态场景：深蓝机身、上下两层台面、左右挡板、
 * 后方电子显示屏、顶部灯带与灯光。物理碰撞体由引擎另行创建，
 * 与这里的视觉尺寸保持一致（台面 x ±4.5，z -4.2..4.8，前缘 z=4.8）。
 */
export function buildMachine(scene: THREE.Scene, coinTexture: THREE.CanvasTexture): MachineRefs {
  const machineGroup = new THREE.Group();
  scene.add(machineGroup);

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0e1a33, roughness: 0.55, metalness: 0.35 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x070d1d, roughness: 0.7, metalness: 0.2 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1d3a6e, roughness: 0.4, metalness: 0.6 });
  const goldTrim = new THREE.MeshStandardMaterial({ color: 0xc9961a, roughness: 0.3, metalness: 0.9, emissive: 0x201500 });
  const tableMat = new THREE.MeshStandardMaterial({ color: 0x274b8f, roughness: 0.5, metalness: 0.25 });
  const tableMat2 = new THREE.MeshStandardMaterial({ color: 0x1f3f7d, roughness: 0.5, metalness: 0.25 });
  const pusherMat = new THREE.MeshStandardMaterial({ color: 0x8a5a1d, roughness: 0.45, metalness: 0.7 });

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = machineGroup) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // 机身外壳与底座
  box(10.4, 0.6, 11.4, darkMat, 0, -0.7, 0.3);
  box(10.4, 3.4, 0.6, bodyMat, 0, 1.0, -4.6); // 背板
  // 上层台面（推币区）与下层收集区
  box(9, 0.4, 9, tableMat, 0, -0.2, 0.3);
  box(9, 0.3, 1.6, tableMat2, 0, -1.35, 5.4); // 下层收集托盘
  box(9.4, 0.18, 0.5, goldTrim, 0, 0.05, 4.85); // 前缘金色压条
  // 左右挡板
  box(0.5, 1.7, 9, trimMat, -4.75, 0.85, 0.3);
  box(0.5, 1.7, 9, trimMat, 4.75, 0.85, 0.3);
  // 推板（视觉，物理体由引擎驱动，位置每帧同步）
  const pusherMesh = box(8.6, 0.8, 0.6, pusherMat, 0, 0.4, -2.5);
  box(8.6, 0.12, 0.62, goldTrim, 0, 0.44, 0, pusherMesh); // 推板顶沿金边（随推板移动）

  // 后方电子显示屏
  const display = new DisplayBoard();
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 2.1),
    new THREE.MeshBasicMaterial({ map: display.texture }),
  );
  screen.position.set(0, 2.6, -4.25);
  machineGroup.add(screen);
  box(6.2, 2.7, 0.3, bodyMat, 0, 2.6, -4.45);
  // 屏幕边框发光条
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffd94a });
  const topStrip = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.12, 0.12), stripMat);
  topStrip.position.set(0, 4.05, -4.25);
  machineGroup.add(topStrip);

  // 顶部灯带：左右两条青绿发光条 + 顶部金色灯带
  const cyanGlow = new THREE.MeshBasicMaterial({ color: 0x35f2d8 });
  for (const sx of [-1, 1]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 9.4), cyanGlow);
    strip.position.set(sx * 5.05, 1.75, 0.3);
    machineGroup.add(strip);
  }
  const goldGlow = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 0.14), new THREE.MeshBasicMaterial({ color: 0xffc93c }));
  goldGlow.position.set(0, 1.75, -4.4);
  machineGroup.add(goldGlow);

  // 彩色小灯珠（顶部一排）
  const bulbColors = [0xff5a5a, 0xffd94a, 0x35f2d8, 0x7aa2ff, 0xff9f43];
  for (let i = 0; i < 9; i++) {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 10, 10),
      new THREE.MeshBasicMaterial({ color: bulbColors[i % bulbColors.length] }),
    );
    bulb.position.set(-4 + i, 4.25, -4.3);
    machineGroup.add(bulb);
  }

  // 灯光
  scene.add(new THREE.AmbientLight(0x8fa8d8, 0.55));
  const key = new THREE.DirectionalLight(0xfff2cc, 1.6);
  key.position.set(4, 10, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  scene.add(key);
  const cyan = new THREE.PointLight(0x35f2d8, 12, 12, 1.8);
  cyan.position.set(-4.5, 3, 2);
  scene.add(cyan);
  const warm = new THREE.PointLight(0xffc93c, 14, 12, 1.8);
  warm.position.set(0, 5, -3.5);
  scene.add(warm);

  return { machineGroup, pusherMesh, display, coinTexture };
}
