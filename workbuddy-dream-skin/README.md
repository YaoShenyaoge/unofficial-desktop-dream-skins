# WorkBuddy Dream Skin

一个适用于 Windows WorkBuddy 的可逆抽象主题。它通过本机 Chromium DevTools Protocol（CDP）把 CSS 和非交互装饰层注入正在运行的 renderer；不修改 WorkBuddy 的 EXE、`app.asar`、账号、任务或设置。

这是非官方社区项目，与 WorkBuddy 的开发者或发行方没有隶属关系。

## 特性

- 使用本仓库自带的抽象 SVG 视觉资产，不包含人物、节目画面、商标素材或远程图片。
- 保留原生侧栏、场景标签、快捷操作、输入框、模型/模式选择、工作空间、对话、菜单与窗口控制的真实交互。
- 首页使用可点击原生 composer 上方的舞台式装饰；任务页在右侧使用低透明、轻模糊的抽象 SVG 背景，消息、代码与 composer 保持不透明可读。
- 动态发现 WorkBuddy 的随机本地 CDP 端口；重载或重启后守护进程会重新注入。
- 可随时停止守护并移除当前 renderer 中的注入层。

## 前提

- Windows
- 已安装且签名有效的 WorkBuddy
- Node.js 22 或更高版本（需要内置 `fetch` 与 `WebSocket`）

## 安装

在此文件夹运行：

```powershell
.\scripts\install-workbuddy-dream-skin.ps1
```

安装程序会通过 Windows 卸载注册表发现 WorkBuddy。若是便携式或自定义安装路径，可指定：

```powershell
.\scripts\install-workbuddy-dream-skin.ps1 -WorkBuddyPath 'C:\path\to\WorkBuddy.exe'
```

也可以设置 `WORKBUDDY_EXE` 环境变量。成功发现的路径仅保存在本机 `%LOCALAPPDATA%\WorkBuddyDreamSkin\config.json`，不属于仓库文件。

## 启动、验证与还原

```powershell
# 默认不会关闭或重启已经运行的 WorkBuddy
.\scripts\start-workbuddy-dream-skin.ps1

# 只有明确需要时才允许脚本重启已有实例
.\scripts\start-workbuddy-dream-skin.ps1 -RestartExisting

.\scripts\verify-workbuddy-dream-skin.ps1 -Reload
.\scripts\restore-workbuddy-dream-skin.ps1
```

如果已有 WorkBuddy 没有以 CDP 方式启动，默认启动命令会安全退出并说明下一步；它不会自行结束该进程。桌面快捷方式也遵循这一默认行为。

## 工作方式与边界

`scripts/injector.mjs` 只连接本机 loopback CDP endpoint，检查 WorkBuddy user agent 和 renderer URL 后才注入。所有主题状态、日志与可选本机配置均放在 `%LOCALAPPDATA%\WorkBuddyDreamSkin`。

不要把此项目用于绕过应用安全机制，也不要编辑官方安装目录。升级 WorkBuddy 后，请重新运行启动脚本并验证首页与任务页。

抽象 SVG 资产的来源与约束见 [docs/ASSETS.md](docs/ASSETS.md)。

## 开发检查

```powershell
.\tests\run-tests.ps1
```

本目录遵循仓库根目录中的 MIT License。
