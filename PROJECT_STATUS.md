# 小小GPT美化工坊公开发行版状态

更新时间：2026-07-18

当前版本：0.7.10（build 42）

## 最新同步（2026-07-18 14:54，Halifax）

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
