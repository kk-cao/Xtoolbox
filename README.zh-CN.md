# Xtoolbox

[English](./README.md) | 简体中文

为 X (Twitter) 打造的独立模块化油猴效率工具箱（`v1.5.0`）。原生融入 X 左侧导航栏（无悬浮球干扰），支持 `Alt+X` 唤起居中毛玻璃控制中心，自动跟随 X 纯黑、暗蓝与浅色三套主题，默认随页面语言适配中英文界面，并支持在控制中心顶栏随时手动切换中文 / English。

## 界面预览

| 极简布局（纯黑主题 + 精简图标侧栏） | 媒体压缩（浅色主题 + 原生宽侧栏入口） |
| :---: | :---: |
| ![极简布局 · 纯黑主题](./docs/screenshots/minimal-dark.png) | ![媒体压缩 · 浅色主题](./docs/screenshots/media-light.png) |

| 关键词屏蔽（纯黑主题） | 看图增强（暗蓝主题） |
| :---: | :---: |
| ![关键词屏蔽 · 纯黑主题](./docs/screenshots/filter-dark.png) | ![看图增强 · 暗蓝主题](./docs/screenshots/viewer-dim.png) |

## 核心模块

- **极简布局**：隐藏右侧栏（保留搜索框）、推广内容、话题推荐与杂项导航，自定义时间线栏宽（600 / 800 / 1000 px），内置多档窄屏响应式适配。
- **媒体压缩**：限制时间线、评论区与卡片封面高度，提供完整适应 / 铺满裁切模式、滑块实时调节、悬停原图预览以及禁止视频自动播放。
- **媒体下载** 支持选择视频清晰度、保存原图或动图，以及勾选多项打包为 ZIP。
- **看图增强**：大图查看页支持滚轮缩放、鼠标拖拽、90° 旋转与一键重置，底部固定暗玻璃工具栏按需挂载并自动避让底部操作栏。
- **关键词屏蔽**：本地过滤关键词、正则表达式与指定用户，支持推文行内一键屏蔽与可选 WebDAV 云同步（凭据独立存于油猴隔离存储）。默认词库为空，规则完全由用户自主管理。
- **作者归属地**：在时间线与引用推文作者旁内联显示 X「关于此账号」中的国家/地区与代理/VPN 提醒，兼容新旧两版 X 网页端并使用官方 Twemoji SVG 国旗（适配 Windows Edge），内置视口懒加载、30 天本地缓存与 429 自动退避。

## 安装使用

1. 安装 Tampermonkey 或 Violentmonkey 浏览器扩展。
2. 点击直接安装：[一键安装 xtoolbox.user.js](https://github.com/kk-cao/Xtoolbox/releases/latest/download/xtoolbox.user.js)（历史版本见 [Releases](https://github.com/kk-cao/Xtoolbox/releases)，安装后脚本支持自动检查更新）。
3. 打开或刷新 `https://x.com` / `https://twitter.com`，点击左侧导航栏中的 **Xtoolbox** 入口，或按 `Alt+X` 呼出控制中心按需开启模块，也可在顶栏随时切换 `中文 / EN`。

## 媒体下载

默认开启。点击媒体帖右下角的下载箭头，在原分享位置打开附件列表。按住 `Shift` 点击箭头，或在列表里选「分享帖子」，仍可打开 X 的分享菜单。纯文字帖保留原按钮。用 `Alt+X` 打开「媒体下载」设置默认值或关闭模块。

- **视频** 默认选最高分辨率的完整 MP4，同档取最高码率。控制中心可设 1080p、720p 或 480p 上限，按画面短边匹配，缺少更小尺寸时使用可用的最低档。
- **动图** 默认在浏览器本机将 X 的循环视频转为 GIF。转换保留时长，最长边 640 像素，目标 15 帧/秒，最多 180 帧和 2400 万累计像素。超过 30 秒、无法解码或希望保留原始画质时选「原始 MP4」。
- **图片** 默认下载 X 提供的原图（`name=orig`），也可选大图。打开大图浏览时从底栏下载当前项。
- **多附件** 点行尾箭头可单独下载。勾选一项保存单文件，勾选多项合并为一个 ZIP，默认全选。大文件可分批保存，单个 ZIP 需小于 4 GiB。关闭窗口可取消尚未交给浏览器的任务。

只在点击后读取对应帖子的附件，直接从 X 的媒体域名获取文件，无需另装下载脚本。仅支持可访问且有完整媒体文件的内容。直播、仅有 HLS 分片的视频和外站卡片不在支持范围内。请尊重作者权益。

## 开发与测试

需要 Node.js 20+。`esbuild` 将 [gifenc](https://github.com/mattdesl/gifenc) 连同 MIT 许可声明一并打包，运行时不加载外部代码。

```bash
npm ci               # 安装锁定版本的依赖
npm run build        # 打包 dist/xtoolbox.user.js 与 dist/xtoolbox.meta.js
npm run build:watch  # 监听源码变更自动重建
npm test             # 运行 Node 原生测试
npm run check        # 全量构建并运行全部单测与产物烟雾校验
```

## 目录结构

```text
Xtoolbox/
├─ docs/screenshots/         # README 展示截图
├─ scripts/build.mjs         # esbuild 打包脚本（非压缩 IIFE 与语法自检）
├─ src/
│  ├─ meta.js                # UserScript 元数据与自动更新源定义
│  ├─ index.js               # 顶层守卫、模块装配与前台节流调度
│  ├─ core/                  # shared.js（存储/样式保活/多语言/图标/控件）与 router.js
│  ├─ ui/                    # tokens.css.js（主题 Token）与 shell.js（外壳与控制中心）
│  └─ modules/               # minimal / short-media / download / viewer / xblock / location
└─ tests/                    # Node 原生测试与产物烟雾校验
```

## 许可与致谢

本项目基于 [MIT License](./LICENSE) 开源；功能灵感参考自 MIT 协议项目 `X 轻净工具箱`。
