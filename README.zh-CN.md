# Xtoolbox

[English](./README.md) | 简体中文

为 X (Twitter) 打造的独立模块化油猴效率工具箱（`v1.4.0`）。原生融入 X 左侧导航栏（无悬浮球干扰），支持 `Alt+X` 唤起居中毛玻璃控制中心，自动跟随 X 纯黑、暗蓝与浅色三套主题，默认随页面语言适配中英文界面，并支持在控制中心顶栏随时手动切换中文 / English。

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
- **看图增强**：大图查看页支持滚轮缩放、鼠标拖拽、90° 旋转与一键重置，底部固定暗玻璃工具栏按需挂载并自动避让底部操作栏。
- **关键词屏蔽**：本地过滤关键词、正则表达式与指定用户，支持推文行内一键屏蔽与可选 WebDAV 云同步（凭据独立存于油猴隔离存储）。默认词库为空，规则完全由用户自主管理。
- **作者归属地**：在时间线与引用推文作者旁内联显示 X「关于此账号」中的国家/地区与代理/VPN 提醒，兼容新旧两版 X 网页端并使用官方 Twemoji SVG 国旗（适配 Windows Edge），内置视口懒加载、30 天本地缓存与 429 自动退避。

## 安装使用

1. 安装 Tampermonkey 或 Violentmonkey 浏览器扩展。
2. 点击直接安装：[一键安装 xtoolbox.user.js](https://github.com/kk-cao/Xtoolbox/releases/latest/download/xtoolbox.user.js)（历史版本见 [Releases](https://github.com/kk-cao/Xtoolbox/releases)，安装后脚本支持自动检查更新）。
3. 打开或刷新 `https://x.com` / `https://twitter.com`，点击左侧导航栏中的 **Xtoolbox** 入口，或按 `Alt+X` 呼出控制中心按需开启模块，也可在顶栏随时切换 `中文 / EN`。

## 开发与测试

环境要求：Node.js 20+，唯一开发依赖为 `esbuild`。

```bash
npm install          # 安装 esbuild
npm run build        # 打包 dist/xtoolbox.user.js 与 dist/xtoolbox.meta.js
npm run build:watch  # 监听源码变更自动重建
npm test             # 运行全部 8 套 Node 原生单测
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
│  └─ modules/               # minimal / short-media / viewer / xblock / location 五大业务模块
└─ tests/                    # 8 套零依赖原生单元测试与产物烟雾校验
```

## 许可与致谢

本项目基于 [MIT License](./LICENSE) 开源；功能灵感参考自 MIT 协议项目 `X 轻净工具箱`。
