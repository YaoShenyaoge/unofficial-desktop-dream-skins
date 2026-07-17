---
name: qoderwork-cn-dream-skin
description: Install, launch, verify, update, or restore a reversible abstract Dream Skin for Windows QoderWork CN without modifying its signed executable or app.asar.
---

# QoderWork CN Abstract Dream Skin

通过 QoderWork CN 的随机本地回环 Chromium DevTools 端点应用可恢复视觉主题。不得编辑、替换或打包官方安装目录中的任何文件。

## Workflow

1. 运行 `scripts/install-qoder-dream-skin.ps1`。
2. 使用 `scripts/start-qoder-dream-skin.ps1` 启动；只有用户授权时才加 `-RestartExisting`。
3. 运行 `scripts/verify-qoder-dream-skin.ps1 -Reload`。
4. 检查首页与普通任务页的原生交互。
5. 运行 `scripts/restore-qoder-dream-skin.ps1` 移除实时主题。

## Guardrails

- 保留官方签名、`resources/app.asar`、用户任务、工作目录、登录、连接器、技能和设置。
- 仅使用本仓库的原创抽象 SVG 素材；不要添加无再分发权的人物、节目、截图或第三方图片。
- 输入框、模型选择、发送按钮、工作目录、侧栏、任务列表、菜单和窗口按钮必须保持原生可点击。
- 装饰层（包括任务页右侧低透明度、柔焦 SVG 水印）必须使用 `pointer-events: none`，且消息、代码和输入区必须保持清晰可读。
- 从 `DevToolsActivePort` 动态发现端点；自定义配置目录时使用 `--data-dir`，不要写死用户或机器路径。

## Resources

- `assets/abstract-hero.svg`：首页横幅的原创抽象图形。
- `assets/abstract-task.svg`：任务页右侧低干扰水印的原创抽象图形。
- `assets/abstract-accent.svg`：右下角装饰卡的原创抽象图形。
- `assets/qoder-dream-skin.css`：完整视觉层。
- `assets/renderer-inject.js`：DOM 集成与清理。
- `scripts/injector.mjs`：发现、注入、验证、截图、reload 和恢复。
