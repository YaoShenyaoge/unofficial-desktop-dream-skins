# QoderWork CN Abstract Dream Skin

一个面向 Windows QoderWork CN 的非官方、可恢复本地视觉主题。首页有抽象渐变横幅、四张功能提示卡、侧栏与输入区样式；任务页在右侧使用低透明度、柔焦的原创 SVG 水印，同时让消息、代码和输入区保留高不透明度阅读底板。所有主题资产均为本仓库内的原创 SVG 抽象图形，不含真人、节目截图或第三方照片。

这不是 QoderWork CN 的官方项目，也不隶属于其商标权利人。Qoder 及相关商标归各自权利人所有。

## 安全边界

- 通过 QoderWork CN 自己暴露的本地回环 CDP 端点临时注入 CSS 和 DOM；重启或执行恢复后即可移除。
- 不修改 `QoderWork CN.exe`、`resources/app.asar`、官方签名、用户任务、工作目录、登录状态或应用设置。
- 横幅、卡片、任务页水印和边角装饰均为 `pointer-events: none`；输入框、模型选择、发送按钮、工作目录、侧栏、任务列表和菜单仍是应用原生元素。
- 本项目不收集、不上传或要求任何 API 密钥、账户凭据或用户数据。

## 前置条件

- Windows 上已安装 QoderWork CN。
- Node.js 22 或更新版本（需要全局 `fetch` 与 `WebSocket`）。
- QoderWork CN 的可执行文件签名必须有效；安装脚本会先检查。

## 安装、启动与恢复

在本目录运行：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-qoder-dream-skin.ps1
```

安装程序会复制完整目录到当前用户的 Codex 技能目录，并创建启动与恢复快捷方式。也可以直接启动：

```powershell
.\scripts\start-qoder-dream-skin.ps1 -RestartExisting
```

验证当前窗口：

```powershell
.\scripts\verify-qoder-dream-skin.ps1 -Reload
```

恢复原生外观并停止守护注入器：

```powershell
.\scripts\restore-qoder-dream-skin.ps1
```

默认会从当前用户的 QoderWork CN 应用数据目录发现 `DevToolsActivePort`。若在隔离或自定义配置目录运行，请将该目录显式传给注入器或验证脚本：

```powershell
node .\scripts\injector.mjs --verify --data-dir "<QoderWork-CN-data-directory>"
```

## 开发与发布

运行静态检查：

```powershell
.\tests\run-tests.ps1
```

请完整分发 `qoderwork-cn-dream-skin` 文件夹，而不是只分发 CSS 或单个图片。参见 [docs/SAFETY.md](docs/SAFETY.md) 了解运行机制、素材政策和故障排查。
