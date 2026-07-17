---
name: workbuddy-dream-skin
description: Install, launch, verify, update, or restore a reversible abstract Dream Skin for Windows WorkBuddy without modifying its signed executable, app.asar, user tasks, settings, or login state. Use when the user asks to skin, theme, reapply, verify, or restore WorkBuddy.
---

# WorkBuddy Dream Skin

通过 WorkBuddy 的本机 Chromium DevTools Protocol（CDP）动态注入可恢复的抽象视觉层。不得编辑、替换或打包官方安装目录中的任何文件。

## Workflow

1. 运行 `scripts/install-workbuddy-dream-skin.ps1` 安装完整 Skill 和快捷方式。
2. 默认使用 `scripts/start-workbuddy-dream-skin.ps1` 启动。它不会关闭或重启已经运行的 WorkBuddy；只有用户明确授权时才加 `-RestartExisting`。
3. 如安装在注册表未列出的路径，使用 `-WorkBuddyPath <absolute-path>` 或设置 `WORKBUDDY_EXE` 环境变量。
4. 使用 `scripts/verify-workbuddy-dream-skin.ps1 -Reload -ScreenshotPath <absolute-path>` 验证首页和普通任务页。
5. 使用 `scripts/restore-workbuddy-dream-skin.ps1` 停止守护并移除实时注入层。

## Guardrails

- 保留 WorkBuddy 原生侧栏、场景标签、快捷操作、输入框、模式/模型选择、技能、连接器、工作空间、消息、菜单和窗口控制的真实交互。
- 首页 hero、装饰和非交互性视觉层必须 `pointer-events: none`；禁止整张截图覆盖应用。
- 首页使用抽象奶油玫瑰舞台式主题；任务页在右侧使用低透明、轻模糊的抽象背景，消息、代码与 composer 保持不透明可读，禁止 hero 或装饰层遮挡内容。
- 动态发现 WorkBuddy 随机 CDP 端口，先校验 WorkBuddy user agent 与主 renderer URL，再执行注入。
- 仅操作本机 loopback endpoint 和 `%LOCALAPPDATA%\WorkBuddyDreamSkin` 中本项目创建的状态文件；不得触碰用户任务、账号、登录态或官方 `app.asar`。

## Resources

- `assets/abstract-hero.svg`：首页抽象横幅。
- `assets/abstract-portrait.svg`：任务页右侧低干扰背景，以及横幅缺失时的抽象 fallback。
- `assets/abstract-polaroid.svg`：可选抽象拍立得装饰。
- `assets/workbuddy-dream-skin.css`：完整视觉层。
- `assets/renderer-inject.js`：DOM 集成、路由重应用和清理。
- `scripts/injector.mjs`：端口发现、SVG data URL 注入、验证、截图、reload 和恢复。
- `docs/ASSETS.md`：公开资产来源与限制。
- `references/runtime-notes.md`：CDP 发现与运行时差异。
