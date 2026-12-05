# Xtoolbox

为 X (Twitter) 打造的独立模块化油猴效率工具箱（`v1.0.0`）。原生融入 X 左侧导航栏（无悬浮球干扰），支持 `Alt+X` 唤起居中毛玻璃控制中心，自动跟随 X 深色、暗蓝与浅色主题，并随页面语言切换中英文界面。

## 核心模块

- **极简布局**：隐藏右侧栏、推广内容、话题推荐与杂项导航，自定义时间线栏宽（600 / 800 / 1000 px），内置多档窄屏响应式适配。
- **媒体压缩**：限制时间线、评论区与卡片封面高度，提供适配/裁切模式、滑块实时调节、悬停原图预览以及禁止视频自动播放。
- **看图增强**：大图查看页支持滚轮缩放、鼠标拖拽、90° 旋转与一键重置，底部固定暗玻璃工具栏按需挂载。
- **关键词屏蔽**：本地过滤关键词、正则表达式与指定用户，支持推文行内一键屏蔽与可选 WebDAV 云同步（凭据独立存于油猴隔离存储）。默认词库为空，规则完全由用户自主管理。

## 安装使用

1. 安装 Tampermonkey 或 Violentmonkey 浏览器扩展。
2. 运行构建后，在扩展管理面板选择 **实用工具 / 从文件导入**，导入 `dist/xtoolbox.user.js`（或新建脚本并完整粘贴其内容保存）。
3. 打开或刷新 `https://x.com` / `https://twitter.com`，点击左侧导航栏中的 **Xtoolbox** 入口，或按 `Alt+X` 打开控制中心按需开启模块。

## 开发与测试

环境要求：Node.js 20+，唯一开发依赖为 `esbuild`。

```bash
npm install          # 安装 esbuild
npm run build        # 打包 dist/xtoolbox.user.js 与 dist/xtoolbox.meta.js
npm run build:watch  # 监听源码变更自动重建
npm test             # 运行全部 7 套 Node 原生单测
npm run check        # 全量构建并运行全部单测与产物烟雾校验
```

## 目录结构

```text
Xtoolbox/
├─ DESIGN.md                 # 视觉规范与 DOM 类名契约
├─ scripts/build.mjs         # esbuild 打包脚本（非压缩 IIFE 与语法自检）
├─ src/
│  ├─ meta.js                # UserScript 元数据定义
│  ├─ index.js               # 顶层守卫、模块装配与前台节流调度
│  ├─ core/                  # shared.js（存储/样式保活/图标/控件）与 router.js
│  ├─ ui/                    # tokens.css.js（主题 Token）与 shell.js（外壳与控制中心）
│  └─ modules/               # minimal / short-media / viewer / xblock 四大业务模块
├─ tests/                    # 7 套零依赖原生单元测试与产物烟雾校验
└─ dist/                     # 构建产物：xtoolbox.user.js 与 xtoolbox.meta.js
```

## 许可与致谢

本项目基于 [MIT License](./LICENSE) 开源；功能灵感参考自 MIT 协议项目 `X 轻净工具箱`。
