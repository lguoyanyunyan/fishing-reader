<p align="center">
  <img src="src-tauri/icons/tray-icon.png" width="64" alt="Fishing Reader" />
</p>

<h1 align="center">Fishing Reader</h1>

<p align="center">
  低干扰 · 护眼 · 快速隐藏 — 一款为碎片时间打造的本地小说阅读器
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-2-ffc131?logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/Rust-2021-dea584?logo=rust&logoColor=white" alt="Rust" />
  <img src="https://img.shields.io/badge/platform-Windows-blue?logo=windows" alt="Windows" />
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT" />
</p>

---

## ✨ 功能

| 类别 | 功能 |
|------|------|
| 📖 阅读 | 打开本地 `.txt` 文件、拖拽导入，自动识别章节生成目录 |
| 🈂️ 编码 | Rust 侧自动检测 UTF-8 / GB18030 / GBK，不乱码 |
| 🎨 主题 | 5 套护眼配色：柔和纸张 / 暖灰阅读 / 夜间模式 / 墨绿低亮 / CLI 终端风 |
| ⚙️ 调节 | 字号、行高、窗口透明度独立可调 |
| 🕵️ 低调 | 自定义窗口标题、隐私屏（伪装日志输出）、低调模式、窗口置顶 |
| 🔍 搜索 | 全文关键词搜索，高亮匹配，点击结果跳转 |
| 💾 进度 | 自动保存阅读位置，关闭后重开恢复 |
| 📌 托盘 | 关闭窗口缩小至系统托盘，左键恢复，右键菜单退出 |
| 🔧 开关 | 侧栏设置「关闭时缩小至托盘」开关，随时切换行为 |

## ⌨️ 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Esc` | 切换侧栏和工具栏（隐藏 ↔ 恢复） |
| `Alt` + `←` `→` | 上一页 / 下一页 |
| `Alt` + `↑` `↓` | 上一章 / 下一章 |
| `Alt` + `Q` | 快速隐私屏 |
| `Alt` + `S` | 显示 / 隐藏侧栏 |
| `Alt` + `H` | 显示 / 隐藏工具栏 |
| `Alt` + `T` | 切换主题 |
| `Alt` + `M` | 低调模式 |

## 🚀 快速开始

### 前置环境

- [Node.js](https://nodejs.org/)（npm）
- [Rust](https://rustup.rs/)（cargo）
- Windows WebView2 Runtime（Windows 10/11 自带）

### 浏览器预览（不需要 Rust）

```bash
npm install
npm run dev
# 打开 http://localhost:5173
```

### Tauri 桌面运行

```bash
npm install
npm run tauri:dev
```

### 打包为 exe

```bash
npm run tauri:build
# → src-tauri\target\release\fishing-reader.exe
```

## 🏗️ 技术栈

| 层 | 技术 |
|----|------|
| 桌面框架 | [Tauri 2](https://tauri.app/) |
| 后端 | Rust 2021（编码检测、章节解析、配置持久化） |
| 前端 | Vanilla JavaScript + CSS（零运行时依赖） |
| 存储 | 浏览器 `localStorage`；桌面版迁移至 `%APPDATA%\local.fishing.reader\` |

## 📁 目录结构

```
├── index.html              # 入口页面
├── src/
│   ├── app.js              # 阅读器主逻辑
│   ├── styles.css          # 主题与布局
│   └── tauri-bridge.js     # Tauri / 浏览器双环境桥接
├── scripts/
│   ├── dev-server.mjs      # 本地预览服务
│   ├── build.mjs           # 静态构建
│   └── gen-tray-icon.py    # 托盘图标生成
├── src-tauri/
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   ├── capabilities/
│   ├── icons/
│   └── src/
│       └── main.rs         # Rust 命令 & 托盘逻辑
└── docs/
    └── 摸鱼小说阅读器需求文档.md
```

## 📄 License

MIT © Fishing Reader
