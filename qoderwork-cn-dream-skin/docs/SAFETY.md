# 安全与素材说明

## 运行机制

`scripts/injector.mjs` 读取 QoderWork CN 当前配置目录中的 `DevToolsActivePort`，确认该本地端点属于 QoderWork CN 后，通过 Chromium DevTools Protocol 将本项目的 CSS、DOM 模板和 SVG 数据 URL 注入当前渲染器。守护模式会在页面重新加载后重新注入；恢复脚本会停止守护进程并删除实时注入的节点与样式。

不会写入或修改：

- QoderWork CN 安装目录、可执行文件、`resources/app.asar` 或签名；
- 用户任务、工作目录、登录信息、设置、连接器或技能；
- 任何网络服务、账户或 API 密钥。

状态和本地日志只保存在当前用户的本地应用数据目录，且不应提交到版本控制。

## 素材政策

`assets/abstract-hero.svg`、`assets/abstract-task.svg` 与 `assets/abstract-accent.svg` 是本仓库的原创几何图形，仅由 SVG 形状、渐变和滤镜组成；不嵌入外部图片、字体、网络地址或人物肖像。任务页水印位于原生内容下方，且使用 `pointer-events: none`；若替换素材，请只使用你拥有再分发权的内容，并保留 SVG 格式或同步更新 `scripts/injector.mjs` 的 MIME 类型处理。

## 自定义配置目录

默认目录由当前用户环境变量推导。对于隔离配置或已启动的自定义实例，请使用 `--data-dir` 指定实际含有 `DevToolsActivePort` 的 QoderWork CN 数据目录：

```powershell
node .\scripts\injector.mjs --discover --data-dir "<QoderWork-CN-data-directory>"
```

如果发现失败，先关闭 QoderWork CN，使用启动脚本重新打开，再运行验证脚本。不要为获取调试端点修改官方文件。
