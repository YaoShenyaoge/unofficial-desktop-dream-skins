# Public asset policy

`assets/abstract-hero.svg`、`assets/abstract-portrait.svg` 与 `assets/abstract-polaroid.svg` 是为本公开版本编写的自包含抽象 SVG：仅使用 SVG 的路径、圆形、矩形、渐变、图案和滤镜。`abstract-portrait.svg` 会作为任务页右侧的低透明背景层。

- 不包含人物、真人肖像、节目截图、商标或水印。
- 不包含 `<image>`、外部 URL、脚本或远程字体引用。
- 注入器将它们编码为 `data:image/svg+xml;base64,...`，不会向第三方请求图片。

如要替换视觉，请使用你拥有再分发权的自包含 SVG，并保留任务背景等非交互层的 `pointer-events: none` 约束。
