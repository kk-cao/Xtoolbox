# X 轻净工具箱（X Neat）

基于 MIT 协议开源脚本 **X 轻净工具箱 v4.6.0-beta.1**（原作者 PILIPLAN）拆分重构的自用模块化油猴脚本（当前 `v4.6.0-beta.2`）。集成了 **极简模式 / 媒体压缩 / 看图增强 / 本地关键词屏蔽（含 WebDAV 云备份）** 四大模块，打包输出单文件可读 `.user.js`，已移除指向原 GreasyFork 的 `@downloadURL` / `@updateURL` 避免自动覆盖。

## 目录结构

```text
Xtoolbox/
├─ scripts/build.mjs         # esbuild 打包（IIFE 非压缩）并校验语法与元数据头
├─ src/
│  ├─ meta.js                # UserScript 元数据单一事实源
│  ├─ index.js               # 顶层守卫、模块装配与 2000ms 仅前台调度
│  ├─ core/                  # shared.js（存储/GM 存储/样式保活/隐藏类/控件）+ router.js
│  ├─ hub/                   # layout.js（纯函数定位/主题）+ hub.css.js + hub.js
│  └─ modules/               # xblock / viewer / short-media / minimal 四大业务模块
├─ tests/                    # 7 套 Node 原生单测与构建产物烟雾测试（0 测试依赖）
└─ dist/                     # 构建产物：x-neat.user.js 与 x-neat.meta.js
```

## 开发与测试

环境要求：Node.js 20+（推荐 Node 24），唯一开发依赖为 `esbuild`。

```bash
npm install         # 安装 esbuild
npm run build       # 构建 dist/x-neat.user.js 与 dist/x-neat.meta.js
npm run build:watch # 监听源码变更自动重建
npm test            # 运行全部 7 套原生单测（node --test）
npm run check       # 全量构建 + 全套测试与产物烟雾校验
```

## 安装使用

1. 若此前安装过旧版单体脚本（`4.6.0-beta.1` 或早期独立脚本），请先在扩展中停用或卸载。
2. 打开 Tampermonkey / Violentmonkey 的 **管理面板 -> 实用工具 / 从文件导入**，选择本地生成的 `dist/x-neat.user.js`（或新建脚本后完整粘贴其内容保存）。
3. 打开或刷新 `https://x.com` / `https://twitter.com`，点击页面右侧浮动的 **X** 图标即可按需开关与配置各模块。

## 本次重构关键修复

- **基建与生命周期**：补齐 `@noframes` + `top === self` 防 iframe 重复挂载；`localStorage` 统一收口至 `shared.js` 并在受限/满配额环境安全降级；单一熔断 `MutationObserver` 保活样式；移除常驻轮询与危险的 `beforeunload`/`pagehide` 销毁。
- **外壳 Hub**：修复窄屏/矮屏面板越界、Toast 复用测宽错位、透明背景主题判定与拖拽指针竞态；`:root[data-xtk-theme]` 统一全页主题变量；面板避让同步通知子模块。
- **关键词屏蔽（XB）**：WebDAV 凭据迁移至 `GM_*Value` 并自动擦除同源明文，强制 HTTPS（放行本地回环）与 302 降级拦截；引入 `lastSyncedHash` 防覆盖冲突检测与多 Tab 规则同步；修复 Emoji/含 `@` 昵称提取、正交隐藏类 `.xtk-hide-xb` 及虚拟列表复用清理。
- **看图增强（VW）**：消灭常驻 rAF 与 200ms 轮询，改由路由 + `#layers` 3s 短期 MO 按需驱动；修复高刷屏慢拖误触关闭与轮播切图锁死旧图/黑屏问题；精确隔离模态子弹窗与侧栏层级。
- **媒体压缩（SM）**：禁播拦截返回真正 rejected `NotAllowedError` Promise（修复连点两次）；`WeakMap` 1500ms 播放器交互窗口 + 换源清理；删除轮播不可逆内联覆盖与 `.xsm-open` 死 CSS，统一改用 `--xsm-h`；悬停预览失焦自愈。
- **极简模式（MN）**：补齐 `700px`/`900px`/`1020px` 窄屏响应式断点；收窄 `hideGrok` 与 `hideViewCount` 选择器消除误杀；改用 `WeakMap` 签名缓存 + 正交类 `.xtk-hide-mn-ad`/`.xtk-hide-mn-topic` 彻底清理复用槽位。

## 许可

延续原项目 [MIT License](https://opensource.org/licenses/MIT)。
