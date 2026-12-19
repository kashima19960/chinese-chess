# Chinese Chess — 跨平台三端通用中国象棋（内置 Pikafish / KuihuaFish 开源 NNUE 引擎）

[![CI](https://github.com/kashima19960/chinese-chess/actions/workflows/ci.yml/badge.svg)](https://github.com/kashima19960/chinese-chess/actions/workflows/ci.yml)
[![Build & Publish Release Assets](https://github.com/kashima19960/chinese-chess/actions/workflows/release-assets.yml/badge.svg)](https://github.com/kashima19960/chinese-chess/actions/workflows/release-assets.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

一款面向 **Web 浏览器 + 桌面端（Windows / macOS / Linux）+ 移动端（Android / iOS）** 的三端通用中国象棋游戏。  
项目采用 **pnpm Monorepo + React 19 + TypeScript + Vite + Zustand + Tauri v2** 工程架构，AI 对战与提示能力直接集成开源皮卡鱼系引擎 **[KuihuaFish / Pikafish WASM](apps/app/public/engines/pikafish/NOTICE.md)**（内置皮卡鱼开发组训练的 CC0 象棋 NNUE 神经网络，全套仅 6.34 MB），无需手写搜索算法即可三端完全离线畅玩。

---

## 核心特性

- **真正三端通用**：一套 React + TypeScript 代码覆盖 Web、Tauri v2 桌面原生客户端与 Tauri v2 移动端宿主。
- **皮卡鱼系开源 NNUE 引擎（Pikafish / KuihuaFish）**：
  - 内置预编译单线程 SIMD / 无 SIMD 回退 / 多线程 WASM 产物与 CC0 协议象棋 NNUE 权重，自动适配不同浏览器与 WebView，运行在独立 Web Worker 中丝滑不卡顿。
  - 支持 **入门 / 进阶 / 高手 / 大师** 四档难度与 **执红先手 / 执黑后手** 自由切换（执黑时自动翻转棋盘并由 AI 走先手）。
- **AI 走法提示（独立强度可选）**：
  - 人机对战与本地双人模式均支持随时请求 Pikafish 推荐最佳着法，可独立选择提示强度（`入门 / 进阶 / 高手 / 大师`）。
  - 棋盘绘制高辨识度虚线推荐箭头与“荐”字徽标，侧栏同步展示标准中文棋谱（如 `炮二平五`），支持直接走棋或一键 **“采纳走法”**。
- **完整正统中国象棋规则与记谱**：
  - 完整实现帅/将九宫、仕/士斜行、相/象田字及**塞象眼**与不过河、马日字及**蹩马腿**、车直线、炮**隔山打牛**、兵/卒过河前后规则。
  - 严格拦截**送将**与**将帅照面（飞将）**；精准判定**将军**、**将死**、**困毙（无子可动判负）**、**60 回合自然限着判和**、**子力不足判和**与**三次重复判和**。
  - 标准**中文纵线记谱法**（含同列多子“前/中/后”消歧）、双列棋谱记录、被吃子力对比及 **FEN 残局一键复制/导入**。
- **深浅色模式 × 三套国风高对比度棋盘主题**：
  - 支持 `跟随系统 / 浅色 / 深色` 自动响应浏览器 `prefers-color-scheme`。
  - 提供 **经典檀木 / 宣纸水墨 / 竹韵青瓷** 三套主题，全部 6 种组合均针对红子（朱砂红）与黑子（曜石墨）逐一调校盘面与描边对比度，深浅色下均轮廓锐利、清晰护眼。
- **沉浸式对局辅助**：选中棋子实时高亮合法空位与可吃目标红环、上一步起终点直角框、将军脉冲警示圈、智能悔棋（人机模式自动退两步）、翻转棋盘、认输/协议和棋与 Web Audio 三类拟真音效（落子 / 吃子 / 将军）。
- **自动化 CI 与 Release Assets 构建**：每次推送到 `master` 自动执行 Lint、Typecheck、Vitest、Web 构建、Rust 单元测试，并自动打包发布 Web 静态压缩包及 Windows / Linux / macOS 桌面安装包。

---

## 项目架构

```text
chinese-chess/
├── .github/workflows/
│   ├── ci.yml                         # Lint + Typecheck + Vitest + Web Build + Cargo Test
│   └── release-assets.yml             # 推送自动构建 Web / Windows / Linux / macOS Release Assets
├── apps/
│   └── app/                           # @xiangqi/app：三端统一应用（React 19 + Vite 6 + Tauri v2）
│       ├── public/engines/pikafish/   # 内置 KuihuaFish (Pikafish) WASM + CC0 NNUE（GPL-3.0）
│       ├── src/                       # 前端界面、SVG 9×10 棋盘与 Zustand 状态机
│       └── src-tauri/                 # Tauri v2 原生宿主（Desktop + Android + iOS 入口与图标）
├── packages/
│   ├── core/                          # @xiangqi/core：纯 TS 棋盘、规则、FEN、中文记谱与状态机
│   ├── engine/                        # @xiangqi/engine：UCI 协议编解码与 Pikafish Worker 适配器
│   └── platform/                      # @xiangqi/platform：运行时探测、深浅色与多主题、存储、音效
├── tests/                             # 仓库规范、协议与隐私规则自动化自检
├── docs/architecture.md               # 详细分层架构与协议交互文档
├── biome.json                         # Biome 代码规范与格式化配置
├── vitest.config.ts                   # Vitest 单元测试配置
└── LICENSE                            # GNU GPL-3.0 开源协议
```

详细架构图与通信流程见 [docs/architecture.md](docs/architecture.md)。

---

## 技术栈

| 层级 | 技术选型 |
| :--- | :--- |
| **包管理 / Monorepo** | `pnpm` Workspace |
| **前端界面** | `React 19` + `TypeScript 5` + `Vite 6` + `Zustand` |
| **跨端原生容器** | `Tauri v2`（Rust） |
| **AI 对战引擎** | `KuihuaFish`（基于 `Pikafish 2026-09-06` WASM + CC0 象棋 NNUE） |
| **代码检查与测试** | `Biome` + `Vitest` + `cargo test` |

---

## 零基础快速上手指南

> 如果您之前没有使用过 TypeScript / pnpm / Rust / Tauri，按照下面步骤直接复制命令执行即可运行。

### 1. 环境准备

打开终端（Windows PowerShell / macOS Terminal / Linux Shell），检查是否已安装以下工具：

| 工具 | 用途 | 检查命令 |
| :--- | :--- | :--- |
| **Node.js**（>= 20） | 运行前端构建与本地网页服务 | `node -v` |
| **pnpm**（>= 9） | 安装和管理前端依赖包 | `pnpm -v` |
| **Rust & Cargo** | 仅在运行/打包桌面端或移动端客户端时需要 | `rustc -V` |

### 2. 克隆项目并安装依赖

```bash
git clone git@github.com:kashima19960/chinese-chess.git
cd chinese-chess
pnpm install
```

### 3. 启动 Web 网页版（最快体验）

```bash
pnpm dev:web
```

终端显示 `Local: http://127.0.0.1:1420/` 后，在任意浏览器打开该地址即可直接与 Pikafish AI 对弈或本地双人下棋。

### 4. 启动桌面客户端（Windows / macOS / Linux）

```bash
pnpm dev:desktop
```

首次启动会自动编译 Rust 原生容器（约 1~2 分钟），完成后弹出原生中国象棋桌面窗口；之后再次启动仅需数秒。

### 5. 打包发布产物

```bash
# 打包 Web 网页静态文件（输出至 apps/app/dist/）
pnpm build:web

# 打包当前操作系统的桌面安装包（输出至 apps/app/src-tauri/target/release/bundle/）
pnpm build:desktop
```

> **移动端构建提示**：
> - **Android**：需额外安装 JDK 17、Android SDK/NDK 及 Rust Android 目标（如 `rustup target add aarch64-linux-android`），然后运行 `pnpm dev:android` / `pnpm build:android`。
> - **iOS**：需在 macOS 下安装 Xcode，再使用 Tauri v2 iOS CLI 构建。

### 6. 运行自动化测试与代码检查

```bash
pnpm test                                                   # 运行全部 TypeScript 单元测试（含真实 WASM 冒烟测试）
pnpm lint                                                   # 运行 Biome 代码风格与静态检查
pnpm typecheck                                              # 运行全仓库 TypeScript 类型检查
cargo test --manifest-path apps/app/src-tauri/Cargo.toml    # 运行 Tauri Rust 单元测试
```

---

## GitHub Actions 自动构建与下载

每次向 `master` 推送代码（或发布 `v*` 版本标签）时，GitHub Actions 会自动触发：

1. **CI 检查（`ci.yml`）**：自动运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build:web` 及 `cargo test`。
2. **Release Assets 打包（`release-assets.yml`）**：
   - **Web 静态包**：`chinese-chess-web-dist.zip`
   - **桌面安装包**：Windows（`.msi` / `-setup.exe`）、Linux（`.AppImage` / `.deb`）、macOS（`.dmg`）
   - 可直接在仓库右侧 **Releases** 页面下载最新构建产物运行。

---

## 致谢与开源协议

- **AI 引擎致谢**：本项目内置的中国象棋 AI 引擎来自开源项目 [Pikafish](https://github.com/official-pikafish/Pikafish) 及其 WebAssembly 发行包 `xiaokuihua-engine-xiangqi`（KuihuaFish，GPL-3.0-or-later），NNUE 权重 `xiangqi-c07e94a5c7cb.nnue` 由皮卡鱼开发组训练并按 **CC0 1.0** 发布。详见 [apps/app/public/engines/pikafish/NOTICE.md](apps/app/public/engines/pikafish/NOTICE.md)。
- **开源协议**：本项目遵循 **[GNU General Public License v3.0 (GPL-3.0)](LICENSE)** 开源协议发布。
