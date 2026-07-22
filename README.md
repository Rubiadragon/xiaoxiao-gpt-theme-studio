# 小小GPT美化工坊

一个面向 macOS Codex / ChatGPT 桌面客户端的非官方本地主题工坊。当前公开版内置“始源花海（爱莉希雅）”精选主题，并保留动态首页、静态任务页、交互光标、长对话性能模式、后台/空闲省电、Shell 与文件预览适配等能力。

> 当前源码版本：**0.7.10（build 43）**。公开包未附带动态壁纸时，首次启动会使用内置爱莉希雅主视觉作为首页和任务页静态背景；升级只迁移项目已知的旧默认图，不覆盖用户导入素材。

> 本项目免费、源码公开且仅授权非商业使用；不得售卖、付费分发、捆绑收费或用于其他商业用途。由于许可证限制商业使用，它不是 OSI 定义下的“开源软件”。
>
> “GPT”是 OpenAI 的商标。该名称由项目维护者指定，本项目未获 OpenAI 授权或认可；公开发行仍存在品牌合规风险，并会配合合理的更名要求。

## 实际效果

### 主题工坊

![小小GPT美化工坊](docs/screenshots/theme-workshop.jpeg)

### Chat 首页

![Chat 首页](docs/screenshots/chat-home.png)

### Work 首页

![Work 首页](docs/screenshots/work-home.png)

### Codex 首页

![Codex 首页](docs/screenshots/codex-home.png)

### 长对话与任务页

![长对话任务页](docs/screenshots/codex-task-long.png)

## 安全边界

- 不修改 `/Applications/ChatGPT.app`、官方资源或官方签名。
- 只连接经过校验的 `127.0.0.1` 本机调试端点。
- 校验官方 App 签名与其自带运行时；异常时安全失败。
- 暂停主题后移除注入样式、观察器、事件与资源 URL。
- 公开版使用独立 Bundle ID 与设置目录，不覆盖私人开发版。

## 系统要求

- macOS 14 或更新版本
- 已安装官方 ChatGPT / Codex macOS 客户端
- Xcode Command Line Tools（用于从源码构建）

## 安装

```bash
git clone https://github.com/Rubiadragon/xiaoxiao-gpt-theme-studio.git
cd xiaoxiao-gpt-theme-studio
chmod +x build-app.sh Engine/scripts/*.sh
./build-app.sh
open "$HOME/Applications/小小GPT美化工坊.app"
```

构建脚本会在本地编译并进行 ad-hoc 签名，然后安装到 `~/Applications/小小GPT美化工坊.app`。它不会改写系统 Applications 目录中的官方客户端。

## 使用

1. 打开“小小GPT美化工坊”。
2. 选择内置“始源花海”或导入自己的图片 / MP4。
3. 调整透明度、亮度、饱和度和性能选项。
4. 点击“应用主题”；若官方客户端已在无调试端点状态运行，按提示重启一次。
5. 想恢复官方外观时点击“暂停主题”。

官方客户端更新后，先完全退出官方客户端，再从“小小GPT美化工坊”重新应用。不要修改或重新签名官方 App。

## 公开版与私人开发版的区别

- 使用从当前稳定源码导出的单次干净历史，不携带私人仓库提交记录。
- 文档已去除本机路径、任务编号、邮箱和开发会话记录。
- 不附带来源尚未确认的动态壁纸 MP4。
- 不附带含第三方品牌标志的自定义 Pets 精灵包；保留对官方 Pets 界面的隔离式主题适配。
- 应用图标使用原创水晶花徽记，不把 OpenAI 标志并入项目品牌。
- 用户仍可在本地导入其有权使用的图片或 MP4；这些本地素材不会自动进入仓库。

## 开发与验证

主题样式的权威源是 `Engine/assets/theme.css`，交付前必须与 `Engine/assets/dream-skin.css` 字节一致。

```bash
.agents/skills/build-codex-theme/scripts/validate-theme.sh
.agents/skills/build-codex-theme/scripts/validate-theme.sh --build
```

完整开发约束与真实页面验收矩阵见 [AGENTS.md](AGENTS.md) 和 [主题开发避雷手册](docs/主题开发避雷手册.md)。

## 许可证与禁止售卖

项目自有的软件源码按 [PolyForm Noncommercial License 1.0.0](LICENSE) 授权：允许个人研究、学习、修改和非商业分发，不授权商业使用。禁止售卖本项目、收费提供本项目、付费捆绑、以本项目吸引付费订阅或用作商业服务的一部分。

角色、游戏、平台名称及第三方素材不由软件许可证重新授权，详见 [公开版素材清单](ASSET_MANIFEST.md) 与 [第三方声明](THIRD_PARTY_NOTICES.md)。

## 爱莉希雅与米哈游声明

本仓库中的爱莉希雅相关视觉仅用于非官方、非营利同人主题展示。爱莉希雅、《崩坏3》及其相关名称、角色设定、世界观和知识产权归米哈游及相应权利人所有。本项目与米哈游、HoYoverse 不存在隶属、赞助或官方合作关系。

按 HoYoLAB《Honkai Impact 3rd Fan Work Guide》的权利声明：

> © All rights reserved by miHoYo
>
> Other properties and any right, title, and interest thereof and therein (intellectual property rights included) not derived from Honkai Impact 3rd belong to their respective owners.

该指南有地区与作品范围限制，不能替代对具体素材来源与授权的核验。若权利人认为仓库中的文件需要移除，请通过 GitHub Issue 联系维护者，我们会优先处理。

## OpenAI 声明

Codex、ChatGPT、GPT、OpenAI 及相关标志是 OpenAI 的商标或财产。本项目仅描述兼容对象，不隶属于 OpenAI，也不代表 OpenAI 的认可、赞助或合作。公开版名称按维护者要求包含“GPT”，但不主张该商标权，也不把 OpenAI 标志并入项目图标；若权利人提出合理要求，将再次更名。
