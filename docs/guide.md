# 豚豚日记运行指南

使用 Node.js 24，在仓库根目录执行：

```bash
npm install --no-audit --no-fund
npm run lint
npm test
npm run build
bash start.sh
```

打开 [本地工作台](http://127.0.0.1:4180/studio?agent=11&order=16)。端口可用 `PORT` 调整。

配置见 [.env.example](../.env.example)。本地画布无需密钥。在线对话通过 OpenDesign 调用 `deepseek-v4.1-flash-eco`，从环境变量 `OPENDESIGN_API_KEY` 读取凭据。

## 目录结构

- `src/`：React 工作台，浏览器在 localStorage 保存会话。
- `agents/11-tuntun-mutual/`：互助规则、日记与操作画布。
- `server/`：Hono 接口，`main.mjs` 是服务入口。
- `test/`：Node.js 单元测试和互助流程测试。
- `docs/`：说明、[交互架构图](architecture.html)及操作截图。
- `.github/workflows/ci.yml`：安装依赖后运行离线检查、测试和构建。

![系统架构](architecture.png)
