# 暴富推币机 · Coin Pusher

3D 推币机网页游戏：Vite + React 18 + TypeScript + Three.js + Rapier 真实物理推币。
拖动滑块选落点，投币上台，推板把金币推下前缘得分；连击、能量、道具、图鉴、
成就、每日任务与签到一应俱全，纯虚拟金币，不涉真实货币或赌博。

- **在线试玩**：https://laiwentao27-ship-it.github.io/fortune-coin-pusher/
- **仓库**：https://github.com/laiwentao27-ship-it/fortune-coin-pusher

## 本地运行

```bash
npm install
npm run dev      # 本地开发 http://127.0.0.1:5173
npm run build    # 类型检查 + 打包（产物在 dist/）
npm run preview  # 预览打包产物 http://127.0.0.1:4173/fortune-coin-pusher/
npm run typecheck  # 仅类型检查
npm test         # Vitest 自动化测试（64 个，见下方）
```

## 玩法

- **投币**：拖动「投币位置」滑块选落点，点「投 1 / 5 / 10 枚」或开启「自动投币」
  （每 450ms 投 1 枚）；投币队列每 120ms 出一枚，余额不足时按钮置灰、自动投币拒绝开启。
- **掉币结算**：金币被推下前缘即得分，每枚 **+1 币、+10 积分**。
- **连击**：3 秒内连续掉币累计连击，倍率档位 **5 连 2× / 10 连 3× / 20 连 5×**，
  超过 3 秒无掉币连击清零。
- **幸运币**：约 3% 概率出现银色 / 绿色幸运币，掉落得 **5 倍积分**。
- **能量**：每掉 5 枚金币 +1 能量，上限 100。
- **电子屏**：掉币进度满 **500** 奖励 **+200 币**，进度清零。
- **礼盒**：掉币进度满 **300** 生成一个礼盒，把它推下来得 **+150 币**并记入图鉴。
- **道具**：震台（50 能量，冷却 20 秒）把全台金币震开；召唤币塔（100 能量，冷却 60 秒）
  在推板后方生成一座 12 枚金币塔；辅助装置让滑块自动左右扫动。
- **补给**：余额为 0 时可领免费补给 +100 币（冷却 60 秒）；广告补给 +200 币为模拟占位，
  无真实广告（冷却 300 秒）。
- **成就 / 每日任务 / 签到**：达成成就、完成每日任务、连续签到均有金币奖励；
  第 7 天签到获得特殊金币「七日金币」图鉴。
- **图鉴**：收集过的金币种类（金 / 银 / 绿 / 礼盒 / 七日金币）与成就、任务、签到
  均可在游戏内弹窗查看。
- **存档**：自动保存在浏览器 localStorage，刷新不丢失；设置里可重置存档。

## 经济数值（`src/config/gameConfig.ts`，改数值只改这里）

| 项目 | 数值 |
| --- | --- |
| 新手初始金币 / 初始能量 | 1000 / 13 |
| 掉币收益 | +1 币、+10 积分（再乘连击倍率） |
| 幸运币积分倍数 / 出现概率 | 5 倍 / 约 3% |
| 连击窗口 / 档位 | 3000ms / 5 连 2×、10 连 3×、20 连 5× |
| 能量上限 / 累计 | 100 / 每掉 5 枚 +1 |
| 电子屏满额奖励 | 进度 500 → +200 币 |
| 礼盒满额奖励 | 进度 300 → 生成礼盒，掉落 +150 币 |
| 震台 | 50 能量，冷却 20 秒 |
| 召唤币塔 | 100 能量，冷却 60 秒，12 枚 |
| 免费补给 / 广告补给 | +100 币（冷却 60 秒）/ +200 币（冷却 300 秒，模拟） |
| 等级 | 每 1000 积分升 1 级 |

## 技术栈

- Vite 5 + React 18 + TypeScript（strict）
- Three.js（3D 渲染）+ @dimforge/rapier3d-compat（真实物理）
- Vitest + jsdom + @testing-library/react（自动化测试）
- GitHub Actions（CI 与 GitHub Pages 部署）

## 目录结构

```
src/
  main.tsx            入口
  App.tsx             游戏主界面：掉币结算、连击、投币队列、道具、补给、签到入口
  config/gameConfig.ts 全部游戏数值（唯一调数入口）
  game/engine.ts      推币机引擎：Rapier 物理世界 + Three.js 渲染
  game/textures.ts    程序化金币纹理
  physics/coins.ts    金币种类、开局预铺、币塔位置
  rendering/scene.ts  机台 3D 场景
  store/save.ts       存档：序列化、迁移、损坏恢复
  systems/economy.ts  连击倍率、等级
  systems/achievements.ts 成就定义与发放
  systems/tasks.ts     每日任务
  systems/checkin.ts   每日签到
  audio/audio.ts      WebAudio 程序化音效（无外部音频文件）
  components/         玩法 / 图鉴 / 规则 / 成就 / 任务 / 签到弹窗
  utils/format.ts     数字与时间格式化
tests/                Vitest 测试（见下）
.github/workflows/    ci.yml（类型检查 + 构建 + 测试）、deploy.yml（Pages 部署）
```

## 测试

```bash
npm test   # vitest run
```

64 个测试，覆盖：

- **经济数值**：掉币结算（+1 币 / +10 积分 × 连击倍率）、连击窗口与 5/10/20 档位、
  能量累计与 100 上限、电子屏满 500 奖励、礼盒满 300 生成、幸运币 5 倍积分
  （随机源用确定性注入，不依赖运气）。
- **存档**：序列化往返一致、旧存档缺字段补默认值、版本不符备份并重置、
  损坏 JSON 备份并重置。
- **道具冷却**：震台 50 能量 / 20 秒、召唤币塔 100 能量 / 60 秒的冷却判定与能量不足拒绝
  （能量不足时按钮置灰）。
- **投币队列**：批量投币逐枚出队（120ms/枚）、余额不足拒绝、自动投币启停与余额耗尽即停。
- **工具函数**：积分格式化（14500 → 14.5K）、投币位置滑块映射、倒计时格式化。
- **脚手架**：关键文件与配置齐全、构建产物入口存在。

测试不覆盖 Three.js 渲染与 Rapier 物理本身（第三方库的职责），只测本项目纯逻辑；
组件测试用 mock 引擎驱动真实 App 逻辑。

## 存档说明

- 存档 key：`fortune-coin-pusher-save-v1`（localStorage）。
- 旧存档缺字段时自动补默认值；版本号不符或 JSON 损坏时，原始内容备份到
  `fortune-coin-pusher-save-v1-backup`，再返回新手存档，不会丢数据无声无息。
- 每 5 秒自动保存一次，页面隐藏与关闭前也会保存。
- 存档只保存在本机浏览器，不上传服务器；「重置存档」会清零余额、积分、能量与图鉴。

## 部署（GitHub Pages）

推送到 `main` 分支后自动部署：

1. `ci.yml`：`npm ci` → `npx tsc --noEmit` → `npm run build` → `npm test`。
2. `deploy.yml`：构建后把 `dist/` 部署到 GitHub Pages。
3. 在线地址：https://laiwentao27-ship-it.github.io/fortune-coin-pusher/
   （`vite.config.ts` 已设 `base: '/fortune-coin-pusher/'`，不要改。）

### 首次开启 Pages（只需一次）

仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**，
之后每次推送到 `main` 都会自动重新部署。也可用命令行开启：

```bash
gh api -X POST repos/laiwentao27-ship-it/fortune-coin-pusher/pages -f build_type=workflow
```

部署状态在仓库 **Actions** 标签页查看（`Deploy to GitHub Pages` 工作流）。

## 第三方素材与许可证

- Three.js（MIT）、Rapier（Apache-2.0）、React（MIT）、Vite（MIT）。
- 美术与音效全部程序化自制：金币纹理为 Canvas 程序绘制，机台为 Three.js 几何体与材质，
  音效为 WebAudio 程序合成。**无任何外部图片、音频或游戏素材。**

## 已知问题

- 打包 JS 约 3MB（含 Rapier WASM 内联），首屏加载偏重；后续可拆 chunk 或改异步加载 WASM。
- 移动端竖屏优先，桌面浏览器亦可游玩；低画质档（流畅）下台面金币上限降为 120 枚。
