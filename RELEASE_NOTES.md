# 时序 (TimeFlow) v1.1.0 发布说明

时序 (TimeFlow) 是一款面向个人的本地优先轻量开源桌面任务管理工具。
本版本正式加入**应用内自动更新**、**macOS 官方签名与苹果公证**以及**产品官网落地页**，从此告别手动频繁下载，后续新版本可在应用内一键平滑升级！

---

### 🌟 核心更新内容

1. **应用内自动更新（macOS & Windows）**
   - 接入 `electron-updater`，应用启动后会在后台静默检测新版本，无新版本时不打扰；
   - 左侧栏底部新增版本与更新入口，检测到新版本时自动高亮提示，支持查看更新日志、实时下载进度条与一键重启安装；
   - macOS 顶部「时序」菜单新增「检查更新...」快捷入口。

2. **macOS Apple Developer ID 签名与苹果公证**
   - 启用 Hardened Runtime、企业 Developer ID Application 签名与 Apple 公证（Notarization）；
   - macOS 用户下载 `.dmg` 后可直接安装打开，不再触发系统未验证开发者拦截，并支持应用内原地自动更新。

3. **开源与产品落地页上线**
   - 正式以 MIT License 开源；
   - 新增独立静态产品落地页（`website/`），支持自动识别设备架构并提供 macOS / Windows 最新安装包下载。

---

### 📦 跨平台下载

| 操作系统 | 推荐下载文件 | 说明 |
| :--- | :--- | :--- |
| **macOS (Apple Silicon)** | `timeflow-1.1.0-arm64.dmg` | 适用于 M1 / M2 / M3 / M4 系列芯片 Mac |
| **macOS (Intel)** | `timeflow-1.1.0-x64.dmg` | 适用于 Intel 处理器的 Mac |
| **Windows** | `timeflow-1.1.0-setup.exe` | 适用于 Windows 10 / 11 (64位) 桌面端 |
| **Linux (AppImage)** | `timeflow-1.1.0.AppImage` | 免安装单文件，赋予执行权限后直接运行 |
| **Linux (Debian/Ubuntu)** | `timeflow_1.1.0_amd64.deb` | `sudo dpkg -i timeflow_1.1.0_amd64.deb` 安装 |

> [!NOTE]
> **从 v1.0.x 升级说明**：由于旧版尚未内置自动更新模块，本次请先退出旧版应用后下载 `v1.1.0` 覆盖安装，所有本地历史任务、标签与工作足迹数据会 100% 自动保留。从 `v1.1.0` 起即可全部在应用内一键升级。
