# 暴富推币机 · Coin Pusher

3D 推币机网页游戏第一版：Vite + React + TypeScript + Three.js + Rapier（真实物理）。

## 运行

```bash
npm install
npm run dev      # 本地开发 http://127.0.0.1:5173
npm run build    # 类型检查 + 打包
npm run preview  # 预览打包产物 http://127.0.0.1:4173
npm run typecheck
```

构建产物部署到 GitHub Pages 时，`vite.config.ts` 已设置 `base: '/fortune-coin-pusher/'`。

## 玩法

- 拖动投币位置滑块，点「投 1 / 5 / 10 枚」或开启自动投币，金币从台面上方落下。
- 推板把金币推下前缘即得分：每枚 +1 币、+10 积分；3 秒内连续掉币触发连击倍率（最高 5×）。
- 电子屏进度满 500 奖励 +200 币；礼盒进度满 300 生成礼盒，礼盒掉落 +150 币并记入图鉴。
- 3% 概率出现银色 / 绿色幸运币，掉落得 5 倍积分。
- 震台（50 能量）、召唤币塔（100 能量）、辅助装置（自动瞄准）见游戏内规则奖表。
- 存档保存在浏览器 localStorage，刷新不丢失；设置里可重置存档。

## 说明

- 全部美术均为程序化生成（Canvas 纹理、Three.js 材质），无任何外部游戏素材。
- 「广告补给」为模拟占位，无真实广告。
- 音效本阶段为 WebAudio 接口空实现，后续接入真实音效。
