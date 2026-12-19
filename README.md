<p align="center"><img src="docs/icon.svg" width="64" alt=""></p>
<h1 align="center">豚豚日记</h1>

把一单互助整理成一段自己的故事，留住谁帮了忙、事情怎么办成，分享时隐去交接细节。

[▶ 在线体验](https://tuntun.citygenius.top/studio?agent=11&order=16) · [🏠 数命平台总站](https://hub.citygenius.top/) · 演示视频：待补

## 对照赛题

### #16 · 要做什么

| 要求 | 实现方式 | 状态 |
| --- | --- | :---: |
| 主人设定豚豚性格，豚豚说话风格前后一致 | 元气、简洁、温柔三种口吻随订单保存；之后换性格不会改写旧日记。 | ✅ |
| 两只豚豚商量的过程整理成“豚豚日记”给主人看 | `diary` 从任务卡和事件日志生成正文，收尾记录完成或退回。 | ✅ |
| 日记可一键分享成图片 | `shareImage` 生成脱敏 SVG，浏览器转成 PNG 供下载分享。 | ✅ |

### 验收标准

| 标准 | 分值 | 实测证据 |
| --- | ---: | --- |
| 3 种性格前后一致 | 35 | `npm test` 检查 3 种开头，并确认切换全局性格不改变旧订单。 |
| 日记准确记录过程 | 30 | 3 份样例分别为 1 单完成、2 单退回；日记正文逐行等于 `log`。 |
| 分享图好看 | 15 | 测试检查每个事件的图形节点、可见 AI 标识和 AIGC 元数据；排版效果可下载查看。 |
| 说明完整 | 20 | 8 项测试通过；见 `agents/11-tuntun-mutual/diary.mjs` 和 #16 用例。 |

### 核对一篇日记

在日记页依次选择三份样例，展开完整互助过程，再下载图片。对照原文，事件顺序和结果应保留，交接时间和地点不应出现在图上。

## 架构

![豚豚日记架构图](docs/architecture.png)

- 前端：React 19 + Vite，`src/Studio.jsx` 负责会话，`agents/11-tuntun-mutual/Canvas.jsx` 展示日记。
- 后端：Node.js + Hono，`server/main.mjs` 接收 `POST /api/hub/agents/11/chat`；`engine.js` 的互助规则在浏览器执行。
- 存储：画布和会话保存在当前浏览器的 `localStorage`，不是跨设备共享账户。
- 模型：OpenDesign 的 `deepseek-v4.1-flash-eco` 可辅助理解求助并填写任务卡，不替主人授权、接单或结算。

[下载交互架构图](docs/architecture.html)（保存后用浏览器打开）

## 快速开始

使用 Node.js 24 和 npm，在仓库根目录执行：

```bash
npm install --no-audit --no-fund
npm run build
npm test
bash start.sh
```

打开 [本地工作台](http://127.0.0.1:4180/studio?agent=11&order=16)。端口可用 `PORT` 调整。

环境变量见 [.env.example](.env.example)。在启动前通过终端设置 `OPENDESIGN_API_KEY` 才能使用在线对话；不配置也能操作本地画布。

## 目录结构

<details>
<summary>展开两层源码目录（省略依赖、缓存和构建产物）</summary>

```text
.
├── .env.example
├── .gitignore
├── Kubai-LICENSE
├── README.md
├── agents/
│   └── 11-tuntun-mutual/
├── docs/
│   ├── architecture.html
│   ├── architecture.png
│   └── icon.svg
├── env.example
├── hub/
│   └── portal.manifest.json
├── index.html
├── package.json
├── public/
│   ├── mascot/
│   └── photos/
├── server/
│   ├── guard.mjs
│   ├── main.mjs
│   ├── portal.mjs
│   ├── provider.mjs
│   ├── review.mjs
│   └── runtime.mjs
├── src/
│   ├── KubaiIcon.tsx
│   ├── Machine.jsx
│   ├── Mascot.jsx
│   ├── ObjectIcon.jsx
│   ├── Penguin.jsx
│   ├── Portal.jsx
│   ├── Resizer.jsx
│   ├── Sidebar.jsx
│   ├── StepsCard.jsx
│   ├── Studio.jsx
│   ├── Think.jsx
│   ├── Welcome.jsx
│   ├── clean-orb.jsx
│   ├── common.jsx
│   ├── data/
│   ├── hub.css
│   ├── icons.jsx
│   ├── kubai-data.ts
│   ├── main.jsx
│   ├── portal.css
│   ├── privacy.mjs
│   ├── sidebar.css
│   ├── single.jsx
│   ├── steps.css
│   ├── studio.css
│   ├── think.css
│   └── welcome.css
├── start.sh
├── test/
│   └── tuntun-11to16.test.mjs
└── vite.config.mjs
```

</details>

## 合规与红线

- **豚豚形象只用于本题，不得另作商用**：豚豚形象限本题演示与互助留念，不授权另作商用。分享图不含昵称、交接地点、截止时间或信用分。

## 截图

当前仓库未收录演示截图。可按上面的步骤在本地工作台复现。
