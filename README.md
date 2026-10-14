# 时序 timeflow

> **所期有时，所行有迹。**  
> 一款面向个人的本地优先轻量桌面任务管理工具。

[![Release](https://github.com/future-forging/timeflow/actions/workflows/release.yml/badge.svg)](https://github.com/future-forging/timeflow/actions/workflows/release.yml)
[![Version](https://img.shields.io/badge/version-v1.0.1-blue.svg)](https://github.com/future-forging/timeflow/releases)

---

## 📖 项目简介

时序 (TimeFlow) 专注于安排、执行与回看的完整闭环：
- **今日待办**：聚焦当下。支持待完成、已完成、已逾期切换，灵活的多标签筛选与快速打卡。
- **日历视图**：提前看见未来。月视图与周视图支持提前展开未来循环任务，区分计划与真实执行。
- **工作足迹**：回看真实产出。自适应 SVG 热力图（对齐 GitHub 规范，月末紧贴右侧），记录每一天的专注与坚持。
- **循环任务与历史隔离**：支持自定义循环规则与结束条件；编辑单日任务支持三种修改范围，历史完成记录绝不被篡改。
- **本地优先与隐私安全**：基于 Node 22 原生内置 `node:sqlite`（`DatabaseSync`），数据完全保存在本地电脑（`userData` 目录），内置版本原子迁移机制，平滑升级零丢失。
- **多平台跨端**：支持 macOS（Apple Silicon & Intel）、Windows 与 Linux 原生桌面体验。

---

## 🛠️ 技术栈

- **框架**：[Electron](https://www.electronjs.org/) 34+ 与 [electron-vite](https://electron-vite.org/) 3
- **前端**：React 19 + TypeScript + [Ant Design 5](https://ant.design/)
- **数据库**：Node 原生 `node:sqlite`（`DatabaseSync`）+ 内置 `migrations.ts` 增量迁移
- **循环规则**：[rrule](https://github.com/jakubroztocil/rrule)
- **CI/CD**：GitHub Actions 全平台自动化发布（macOS / Windows / Linux）

---

## 💻 本地开发

### 1. 安装依赖

```bash
pnpm install
```

### 2. 运行开发环境

```bash
pnpm dev
```

### 3. 执行测试与类型检查

```bash
# 运行后端全量自动化测试（21 项测试）
pnpm test

# TypeScript 类型检查
pnpm typecheck
```

### 4. 打包构建

```bash
# 构建生产代码
pnpm build

# macOS 打包（生成 DMG 与 ZIP）
pnpm build:mac

# Windows 打包（生成 NSIS Setup.exe）
pnpm build:win

# Linux 打包（生成 AppImage 与 deb）
pnpm build:linux
```

---

## 📄 License

[MIT License](LICENSE)
