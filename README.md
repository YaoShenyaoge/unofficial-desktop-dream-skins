# Unofficial Desktop Dream Skins

可恢复、非侵入式的 Windows 桌面应用视觉主题集合。目前包含 QoderWork CN 与 WorkBuddy 两套 Dream Skin。

> **非官方项目。** 本仓库与 QoderWork CN、WorkBuddy 及其关联方没有隶属、认可或赞助关系；相关产品名称和商标归各自权利人所有。使用前请自行确认目标应用的许可协议和组织政策。

## 设计原则

- 通过应用自身仅限 `127.0.0.1` 的 Chromium DevTools Protocol（CDP）动态注入；不修改可执行文件、`resources/app.asar`、用户任务、登录状态或设置。
- 保留原生 DOM 和交互。输入框、模型/模式选择、工作目录、侧栏、菜单、任务列表和窗口控制仍由原应用提供。
- 所有装饰层均为非交互层，使用 `pointer-events: none`。
- 每套主题均可重新应用与一键恢复。

## 包含的主题

| 目录 | 目标应用 | 安装脚本 |
| --- | --- | --- |
| [`qoderwork-cn-dream-skin`](./qoderwork-cn-dream-skin) | QoderWork CN | `scripts/install-qoder-dream-skin.ps1` |
| [`workbuddy-dream-skin`](./workbuddy-dream-skin) | WorkBuddy | `scripts/install-workbuddy-dream-skin.ps1` |

每个子目录都可以独立交付和使用。请进入相应目录阅读其 README，再运行安装脚本。

## 快速开始

要求：Windows、目标应用已安装、Node.js（用于 CDP 注入脚本）、PowerShell。

```powershell
Set-Location .\qoderwork-cn-dream-skin
.\scripts\install-qoder-dream-skin.ps1
```

或：

```powershell
Set-Location .\workbuddy-dream-skin
.\scripts\install-workbuddy-dream-skin.ps1
```

安装后用各自的启动脚本或桌面快捷方式启动。恢复时运行对应的 `restore-*.ps1`。首次使用或应用升级后，请按子项目 README 的验证步骤确认首页和任务页。

## 素材政策

仓库中的 SVG 是原创的中性抽象占位视觉；本仓库**不包含**真人肖像、节目截图、品牌宣传图或其他未经明确授权的第三方素材。若你在本地替换主题图片：

1. 确保你拥有创作、使用和再分发所需的权利；
2. 不要将私用头像、节目截图、客户内容或含个人信息的截图提交回仓库；
3. 不要暗示被描绘的人、节目或应用厂商对主题有认可或关联。

详见 [`docs/ASSET-POLICY.md`](./docs/ASSET-POLICY.md)。

## 安全说明

这些脚本只接受目标应用写入的本机回环 DevTools 端点，并检查产品 User-Agent 与主渲染页 URL。请不要把 DevTools 调试端口暴露到局域网或互联网，也不要在不可信机器上运行未审查的注入脚本。

## 贡献与许可证

欢迎提交兼容性修复、无障碍改进和原创素材。请先阅读 [`CONTRIBUTING.md`](./CONTRIBUTING.md)。代码依据 [MIT License](./LICENSE) 发布；第三方产品名称与商标不在该许可证授权范围内。
