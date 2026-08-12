# 小小GPT美化工坊公开发行版状态

更新时间：2026-08-12

当前版本：0.8.5（build 48）

## 最新同步（2026-08-12，Halifax）

- 公开版 0.8.5（build 48）在私人版完成真实页面验收后，顺序迁移官方 ChatGPT / Codex `26.803.61601`（构建 6396）通用兼容修复。官方已移除旧 `.composer-surface-chrome` 输入面板类；公开引擎现同时识别旧合同与新版 `[data-composer-surface-variant][data-composer-layout]` 语义容器、`[data-codex-composer="true"]` 编辑器。
- Pets 的“聚焦输入框”和避让区域共用新版 Composer 合同；任务页粘性输入区验收兼容 `[data-thread-scroll-footer="true"]`。光标大小验收读取稳定的 `--elysia-cursor-scale`，避免动画瞬时矩阵造成误报。静态验收加入对应防回归守卫。
- 本轮只迁移公开版可共享的兼容代码，没有复制“火花与花火”私人素材、第三主题注册或私人配置。独立窗口真实回归确认流萤 Work 首页 3 张原生卡、动态视频、语义 Composer 和 Pets 聚焦输入均正常；任务页使用静态封面、隐藏视频、`[data-thread-scroll-footer="true"]` 输入区保持 `sticky bottom: 0`，无横向溢出，官方 Pets 原生 mascot、唯一 dock 与 10 个动作合同通过。
- 两份 CSS 未发生视觉修改并保持同步；JavaScript、Shell、plist、公开素材迁移守卫、完整构建、安装与临时签名验收通过。安装版为 `~/Applications/小小GPT美化工坊.app` 0.8.5（build 48）。官方应用未被修改、替换或重新签名；真实回归没有退出当前聊天窗口。

## 前次同步（2026-08-02，Halifax）

- 公开版已在私人版 0.8.4 完整验收后顺序迁移官方 ChatGPT / Codex `26.727.51351`（构建 6119）兼容修复。新版主内容区改用 `main[data-app-shell-main-surface]` 后，引擎会只给已验证的官方语义主内容区补旧 CSS 兼容类，并在暂停时精确清理；旧客户端原有 `main.main-surface` 不受改写。
- 中文 Composer 模式现同时识别 `Composer mode` / `撰写器模式`、Chat / 聊天、Work / 工作；本地项目冲突提示同时支持英文与“本地项目不支持聊天”。公开版原有的侧栏折叠产品身份缓存、爱莉 Chat 安全间距、双主题 Codex 空 `home-banners` 布局修复均保留，没有被私人版差异覆盖。
- 重注入改为先准备完整新一轮 blob 素材，成功后才释放旧主题；流萤 Work 根图不再作为 chibi 重复传输。公开版启动器增加与私人版对称的同端口冲突保护：只在对方状态、精确 launchd job / PID、注入器路径、`--watch` 命令和端口全部一致时停止旧私人引擎；自身热更新也固定使用 `C` locale 校验启动时间，并等待旧 job 确实释放，避免双注入白屏和 PID 复用。
- 验收器用 `.thread-scroll-container` 区分任务页与插件等普通 Shell 页面，Codex 四张能力卡只在真实 Codex 首页验收，不再把 Codex 任务页误判为首页。官方 Pets 桥在用户操作时立即刷新布局，每次验证从幂等新桥开始；真实主页面、精确 `/avatar-overlay`、原生 mascot、悬浮展开与完整合成压力矩阵均通过。
- 真实公开版流萤回归覆盖 Work、Chat、Codex、插件、设置、账户菜单、短任务和长任务：Work 为 3 张官方卡，Codex 为 4 张官方卡，Chat 编辑器与 4 个可见按钮中心点全部命中；三个首页动态视频可见、无横向溢出。任务页只显示静态封面、视频不可见、Composer 保持 `sticky bottom: 0`。长任务在 `scrollHeight=10,277`、`22` 张图片时自动进入 `performance=active`；切回短任务后自动恢复 `full`。公开版保留了自身已验收的双主题布局规则。
- 源码与安装版 CSS、renderer 和 injector 哈希一致；两份 CSS 字节同步，JavaScript / Shell / plist、公开素材迁移守卫、完整构建、安装版、构建产物和官方 ChatGPT 严格签名验证全部通过。安装版为 `~/Applications/小小GPT美化工坊.app` 0.8.4（build 47）；验证结束后已恢复私人版 0.8.4 引擎，公开版没有留在后台与私人版重复注入，官方 `/Applications/ChatGPT.app` 未被修改。唯一构建警告仍是既有 macOS 15 同步视频取帧 API 弃用。

## 前次同步（2026-07-24 17:25，Halifax）

- 项目所有者已明确确认“萤火花庭（流萤）”素材可用于当前免费、非商业公开发行，并承担该产品决策。公开版已按完整路线移植私人稳定版 0.8.2：加入流萤动态首页、静态任务封面、Chat / Work / Codex 独立文案与语义卡图、流萤 Shell 夜间花园，以及与“始源花海（爱莉希雅）”隔离的配色和素材变量。该确认不表示米哈游官方授权，也不由代码许可证重新许可角色素材；边界已同步到 README、`THIRD_PARTY_NOTICES.md`、`ASSET_MANIFEST.md` 和流萤专项记录。
- 公开版身份保持独立：App 名“小小GPT美化工坊”、Bundle ID `com.rubiadragon.qingyu-theme-studio`、可执行文件 `QingyuThemeStudio`、设置目录 `QingyuThemeStudio`、launchd 标签和 9341 调试端口均未改成私人版标识。已清理旧的本机绝对示例路径，并扫描本机路径、邮箱、任务/委派 ID、私人仓库地址和运行状态；除 Git worktree 自身的未跟踪 `.git` 指针外未发现进入发行内容的敏感信息。
- 官方新版兼容性新增两项可逆修复：左侧栏折叠导致产品选择器卸载时，只沿用此前从官方控件明确读取的 ChatGPT / Codex 身份；若从未取得身份则保持原生布局，不猜测重排。Codex 首页新增空 `.home-banners` 包装层时，只折叠被明确识别的空层，让真实标题、四张能力卡和 composer 使用第二段官方 flex；该规则同时覆盖爱莉与流萤。爱莉 Chat 标题另补主题限定的安全间距，标题、卡片与输入框重叠均为 0。
- 已在最终安装包真实验证双主题与页面矩阵。爱莉静态 Chat / Work / Codex 通过，四张 Codex 卡均在视口内且中心点命中；流萤 Chat 动态首页输入、加号、模型和听写按钮均可点击，Work 根目录 3 卡，创建/调研/自动化子页均为 4 张官方卡 + 1 张返回卡且全部命中，Codex 四张语义卡全部命中。插件、设置、账户菜单、Shell、右侧空态/错误态和输出预览均保持流萤配色与可读性；Shell 使用 xterm 深青夜庭背景，右栏使用低成本半透明阅读层。
- 真实长任务高度 24,627px、节点 1,182 个时自动进入长对话性能模式：视频不可见且暂停、静态任务图生效、输入框保持 `sticky` 可见、无横向溢出；返回新建页后性能模式自动退出并恢复动态首页。45 秒无操作进入 `idle`，窗口失焦进入 `background`，回到 ChatGPT 后恢复 `active`。暂停主题后 style/chrome/video/cursor/自建节点和全部 blob 变量均清空，根节点只保留官方 `electron-dark`；恢复后主题可重新识别。
- 流萤首页视频 v2 为 1920×1080、30fps、10 秒、300 帧，完整探测只有 1 个 I 帧；公开版文件与私人版已验收候选的 SHA-256 同为 `d12b484b18a301bd386aa90a71e99a46675ab2b8107b84e320de6415f9ff3383`。首页只显示视频人物层，任务、减少动态、性能和缺失视频状态使用静态封面，避免双人物叠层抖动。
- CSS 两份文件字节一致，JavaScript、Shell 与 plist 通过；完整构建、安装、公开版签名和官方 App 严格签名验证通过。安装版为 `~/Applications/小小GPT美化工坊.app` 0.8.2（build 45），唯一构建警告仍是既有 macOS 15 同步视频取帧 API 弃用；未修改 `/Applications/ChatGPT.app`。
- 公开版开发分支为 `codex/public-firefly-0.8.2`，Draft PR 为 [#1](https://github.com/Rubiadragon/xiaoxiao-gpt-theme-studio/pull/1)。合入前远程备份分支 `codex/backup/pre-firefly-public-20260724` 与固定标签 `rollback/pre-firefly-public-20260724` 均锚定公开版 main 提交 `896c2230f6566e7dd4d56588abdbb972171f26c3`。本轮停在 Draft PR 等待确认，不直接合并 main。
- 当前非阻塞兼容项：官方 Pets `/avatar-overlay` 在当前客户端更新后仍能识别原生 mascot、加载单一 dock 和 10 个动作，但官方命中区域/悬停/丢失 pointerup 恢复的若干验证不通过。公开版不分发自定义 Pets 精灵，本轮没有改 Pets 桥；主页面注入、双主题和性能验证均通过。该项保留为后续独立官方 Pets 兼容任务，不与 0.8.2 主题发行混改。

## 前次同步（2026-07-22 14:20，Halifax）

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
- 当前精选主题为“始源花海（爱莉希雅）”与“萤火花庭（流萤）”。
- 不修改官方 ChatGPT / Codex App 或其签名。

## 已完成的公开化处理

- 文档移除本机绝对路径、邮箱、任务 ID、私人分支与开发会话记录。
- App 更名为“小小GPT美化工坊”，使用独立 Bundle ID、设置目录和 launchd 标签。
- App 图标移除 OpenAI 标志，改为项目原创水晶花徽记。
- 继续剥离来源或公开范围未确认的其他动态壁纸；当前只附带由项目所有者确认可用于本次非商业公开发行的流萤 MP4 与登记素材。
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
