# 小小GPT美化工坊公开发行版状态

更新时间：2026-07-22

当前版本：0.7.10（build 43）

## 最新同步（2026-07-22 14:20，Halifax）

- 已修复公开版“始源花海却显示通用城市背景”的默认素材错误。根因是 `prepareStarterAssets()` 首次启动仍把历史 `Engine/assets/default-background.png` 复制到公开版设置目录，而内置的 `theme-art/elysia-origin-hero.png` 只用于工坊预览和手动再次选择主题，最终 `theme.json` 因而继续读取错误图片。
- 公开版现在首次启动直接把内置爱莉希雅主视觉准备为运行时 `default-background.png`。已有安装只有在当前文件与历史通用背景逐字节一致时才迁移；同名但内容不同的文件、用户导入的 `background.*`、视频 poster 与其他自定义素材都不会被覆盖。写入使用原子替换，内置主视觉缺失时会明确提示并安全回退。
- 已在现有公开版设置目录完成真实升级：运行时背景与安装包 `elysia-origin-hero.png` 的 SHA-256 均为 `19176f6edcc30295217b1193b1c63fb139fcb0a9eb4f6b1c9b51afda57976db0`；`theme.json` 仍使用兼容文件名 `default-background.png`，无需迁移主题 ID 或用户设置。用户已完成公开版手动注入并确认实际背景正确。
- App build 提升到 43，皮肤协议版本继续为 0.7.10。CSS 字节同步、JavaScript/Shell/plist、公开版迁移守卫、完整构建、安装与双方签名均通过；真实长任务注入同时确认静态背景生效、长对话性能模式进入、粘性输入框可见且无横向溢出。唯一警告仍是既有 macOS 15 同步视频取帧 API 弃用。
- 清理了一个已失去对应客户端、每秒产生连接失败日志的公开版旧 launchd 注入器任务；该清理只卸载失效的公开任务，没有停止或改写私人版。用户随后手动注入公开版后，当前常驻注入器已按预期切换到 build 43 安装包；官方 `/Applications/ChatGPT.app` 未被修改。

## 前次同步（2026-07-18 14:54，Halifax）

- 用户可见 App 名已更新为“小小GPT美化工坊”，公开 GitHub 仓库已更名为 `Rubiadragon/xiaoxiao-gpt-theme-studio`；仓库继续保持公开，本地 `origin` 已同步到新地址。
- 为保证已有安装和设置可原地延续，Bundle ID `com.rubiadragon.qingyu-theme-studio`、可执行文件 `QingyuThemeStudio`、设置目录 `QingyuThemeStudio` 与 launchd 内部标识保持稳定；旧标识不再作为界面品牌展示。
- 版本统一提升为 0.7.10（build 42），静态验收、CSS 同步、JavaScript/Shell/plist 检查、完整构建、安装版与官方 App 签名验证均通过。安装版位于 `~/Applications/小小GPT美化工坊.app`，桌面入口已同步；启动窗口的进程名与标题均显示新名称。
- 公开版未启动独立注入器，也未修改私人版运行状态。公开声明已明确 GPT 为 OpenAI 商标、项目未经 OpenAI 授权或背书、图标不使用 OpenAI 标志，并保留因品牌合规要求再次调整名称的处理路径。

## 发行定位

- 独立的公开发行版与干净 Git 历史。
- 免费、源码公开、仅授权非商业使用，禁止售卖与付费捆绑。
- 当前精选主题为“始源花海（爱莉希雅）”。
- 不修改官方 ChatGPT / Codex App 或其签名。

## 已完成的公开化处理

- 文档移除本机绝对路径、邮箱、任务 ID、私人分支与开发会话记录。
- App 更名为“小小GPT美化工坊”，使用独立 Bundle ID、设置目录和 launchd 标签。
- App 图标移除 OpenAI 标志，改为项目原创水晶花徽记。
- 移除来源尚未确认的动态壁纸 MP4。
- 移除含第三方品牌标志、尚未确认公开授权范围的自定义 Pets 素材包。
- 保留项目引擎对官方 Pets 界面的隔离适配，不向普通页面注入桌宠。
- 加入 PolyForm Noncommercial 1.0.0、米哈游同人声明与 OpenAI 商标声明。
- 按维护者要求更名为“小小GPT美化工坊”；保留原 Bundle ID 与设置目录以延续升级。公开文档明确记录 GPT 商标与非官方关系，且不在图标中使用 OpenAI 标志。

## 架构与验证要求

- `Engine/assets/theme.css` 是样式权威源，必须与 `Engine/assets/dream-skin.css` 字节一致。
- 注入只使用已验证的 `127.0.0.1` 调试端点。
- 构建、JavaScript 语法、Shell 语法、plist、签名与安装包必须通过自动验证。
- 视觉或行为改动必须在真实首页、短任务、长对话、Shell、右栏、设置和弹层中回归。
- 高成本效果必须兼容长对话、后台、空闲和减少动态效果模式。

## 公开发行验收

- [x] 全目录敏感信息与未确认素材扫描
- [x] 静态验证
- [x] 本地构建、安装与签名验证
- [x] 干净根提交与远程公开仓库验证

验收结果：两份 CSS 字节一致；JavaScript、Shell 与 plist 检查通过；源码构建、ad-hoc 签名、安装版签名及官方 App 签名通过。构建仅保留既有的 macOS 15 视频取帧 API 弃用警告。
