# Chinese Chess 软件工程架构说明

## 1. 分层设计

本项目采用 **pnpm Monorepo** 严格隔离领域规则、跨端能力、AI 引擎集成与表现层：

```mermaid
flowchart TD
    UI["apps/app<br/>React 19 + Vite 6 + Zustand + Tauri v2"] --> Core["@xiangqi/core<br/>9×10 棋盘 / 棋规 / FEN / 中文记谱 / 状态机"]
    UI --> Engine["@xiangqi/engine<br/>IXiangqiEngine / UCI 协议 / WASM Worker"]
    UI --> Platform["@xiangqi/platform<br/>环境探测 / 6 套主题 / 存储 / 象棋音效"]
    Engine --> Wasm["KuihuaFish (Pikafish) WASM Worker<br/>单线程 SIMD 默认 / 无 SIMD 自动回退"]
    Engine -. 预留扩展 .-> Sidecar["Pikafish Native Sidecar<br/>未来桌面端原生进程"]
```

- **`@xiangqi/core`**：零 DOM、零网络依赖的纯 TypeScript 象棋引擎，坐标系（`col 0..8`, `row 0..9`）与 Pikafish UCI 坐标（`a0`–`i9`）1:1 对齐，已通过标准开局 `perft(1) = 44` 与 `perft(2) = 1920` 验证。
- **`@xiangqi/platform`**：隔离 Web / Tauri Desktop / Mobile 差异，提供 `prefers-color-scheme` 监听、三套国风棋盘主题、容错存储与 Web Audio 三类象棋音效。
- **`@xiangqi/engine`**：封装 KuihuaFish（基于 Pikafish 2026-09-06）WASM 引擎的 UCI 协议编解码、Web Worker 异步桥接与超时自愈。
- **`apps/app`**：三端共享 React UI 与 Tauri v2 原生宿主（`src-tauri/src/lib.rs` 含 `#[cfg_attr(mobile, tauri::mobile_entry_point)]`）。

## 2. 6 套主题对比度校准（3 套棋盘 × 深浅色）

中国象棋在暗色模式下最常见的问题是红黑棋子文字发暗或盘面与棋子边界糊成一片。本项目在 `apps/app/src/styles/global.css` 中针对以下 6 种组合逐一设定盘面与棋子对比度变量：

| 棋盘主题 | 浅色模式盘面 | 深色模式盘面 | 棋子对比度策略 |
| :--- | :--- | :--- | :--- |
| **经典檀木 (`sandalwood`)** | 暖花梨木渐变 `#e7c283 → #cf9f56` | 深胡桃紫檀 `#3a2f24 → #292118` | 暖象牙红子 + 玉白黑子高亮度盘面，双圈雕刻与朱砂红 / 曜石墨字迹 |
| **宣纸水墨 (`ink-paper`)** | 古宣纸渐变 `#f4efe3 → #e6decb` | 玄墨暗宣 `#2b303a → #1f242c` | 素纸衬朱印与徽墨，强层次边框阴影 |
| **竹韵青瓷 (`celadon`)** | 龙泉青瓷 `#d3e5da → #b7d2c2` | 夜韵暗青 `#21362f → #172722` | 清朗冷暖反差，长时间复盘不易视觉疲劳 |

## 3. Pikafish / KuihuaFish WASM 交互时序

1. `PikafishWasmEngine.init()` 启动独立经典 Web Worker（`/engines/pikafish/pikafish-worker.js`），无需强制依赖 `SharedArrayBuffer` 或 COOP/COEP 即可在 Web 与移动端 WebView 运行。
2. Worker 自动检测浏览器 WASM SIMD128 支持，拉取并流式解压 `xiangqi-net.data`（4.66 MB gzip），在 `preRun` 阶段写入 Emscripten 虚拟文件系统 `/xiangqi-c07e94a5c7cb.nnue`，随后执行标准 UCI 握手：`uci` → `uciok` → `setoption name Hash value 16` → `isready` → `readyok`。
3. AI 思考或 AI 提示请求触发时，发送完整历史状态 `position startpos moves <uci...>`（或 `position fen <fen> moves ...`）及对应难度的 `go depth <d> [nodes <n>] movetime <ms>`，实时流式回传 `info depth / score cp / score mate / pv` 并在收到 `bestmove` 后经 `@xiangqi/core` 校验落子。
