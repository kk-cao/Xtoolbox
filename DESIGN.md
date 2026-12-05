# Xtoolbox 设计规范（v1）

> 实现唯一来源：`src/ui/tokens.css.js`（`export default XTB_CSS`）。本文档是它的说明书与 DOM 契约，**照抄落地，不自由发挥**。
> 可视样板：`brain/8c1000cd-…/scratch/ui-preview.html`（由 `scratch/build-preview.mjs` 内联 tokens 生成；支持 `?theme=dark|dim|light&tab=minimal|media|viewer|block&scene=center|nav|viewer&toast=1`）。

## 1. 视觉理念

- **原生墨色 + 单一信号色**：界面主体只用 X 自身的墨/灰阶，蓝色 `--xtb-accent` 只表示“开启 / 选中 / 焦点 / 进度”。主 CTA 不用蓝，用反相墨色（暗色主题白底黑字，亮色主题黑底白字），与 X 自家按钮一致。
- **融入而非悬浮**：入口长在 X 左侧导航里，视觉与原生条目同字号同节奏；没有悬浮球。
- **一层玻璃，零盒中盒**：只有控制中心本体、回顶钮、兜底钮、看图条是玻璃面。内部全部靠留白 + `1px` 分割线 + 侧栏淡色 tint 分层，禁止在面板里再画带边框的卡片。
- **品牌标志**：3 个圆角方块 + 1 个圆点（2×2 网格）。圆点 = 状态位：有任一模块启用时填充 `--xtb-accent`，全部关闭时仅描边。这就是入口的“已启用提示”，**不再额外加角标/红点/数字**。

```html
<svg class="xtb-mark" viewBox="0 0 24 24" aria-hidden="true">
  <rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/>
  <rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><circle class="xtb-mark__dot" cx="17.25" cy="17.25" r="3.75"/>
</svg>
```
标志必须内联（不能 `<use>`，否则圆点状态色无法穿透）。

## 2. 主题 Token

主题写在 `<html data-xtb-theme="dark|dim|light">`，由工程侧按 X 的 `body` 背景色映射：`#000000→dark`、`#15202b→dim`、`#ffffff→light`。未设置时默认 dark。

| Token | dark | dim | light | 用途 |
|---|---|---|---|---|
| `--xtb-bg` | `#000000` | `#15202b` | `#ffffff` | 页面底色（描边环/参考） |
| `--xtb-glass` | `rgba(22,24,28,.74)` | `rgba(30,39,50,.76)` | `rgba(255,255,255,.80)` | 玻璃面底色 |
| `--xtb-solid` | `#16181c` | `#1e2732` | `#ffffff` | 无 backdrop-filter 回退 / option 底 |
| `--xtb-tint` | `rgba(255,255,255,.035)` | 同 dark | `rgba(15,20,25,.03)` | 侧栏底 tint |
| `--xtb-hover` / `--xtb-press` | `.08 / .14` 白 | `.08 / .14` 白 | `.06 / .10` 墨 | 悬停/按下 |
| `--xtb-field` | `rgba(255,255,255,.055)` | `.06` | `rgba(15,20,25,.045)` | 输入框/分段底 |
| `--xtb-line` | `rgba(255,255,255,.10)` | 同 dark | `rgba(15,20,25,.09)` | 1px 分割线 |
| `--xtb-line-strong` | `#2f3336` | `#38444d` | `#cfd9de` | 次按钮描边、键帽 |
| `--xtb-text` | `#e7e9ea` | `#f7f9f9` | `#0f1419` | 正文 |
| `--xtb-muted` | `#8e9399` | `#8b98a5` | `#536471` | 次要文字（玻璃面上均 ≥4.5:1） |
| `--xtb-accent` | `#1d9bf0` | `#1d9bf0` | `#1478c8` | 开关开/选中条/滑块填充/焦点环 |
| `--xtb-accent-text` | `#4cb0f5` | `#4cb0f5` | `#1068b0` | 蓝色文字（ghost 按钮、用户规则） |
| `--xtb-accent-soft` / `-line` | `.14 / .38` | `.16 / .40` | `.10 / .32` | 通知条底/描边 |
| `--xtb-ink` / `--xtb-on-ink` | `#eff3f4 / #0f1419` | `#f7f9f9 / #0f1419` | `#0f1419 / #ffffff` | 主按钮、Toast |
| `--xtb-seg-thumb` | `#33373b` | `#3a4652` | `#ffffff` | 分段选中块 |
| `--xtb-track-off` | `#3e4144` | `#4b5866` | `#cfd9de` | 开关关/滑轨 |
| `--xtb-danger` | `#f4212e` | `#f4212e` | `#d3141f` | 删除/错误 |
| `--xtb-success` | `#00ba7c` | `#00ba7c` | `#00875a` | 成功 Toast 圆点 |
| `--xtb-warn` | `#ffd400` | `#ffd400` | `#b25e00` | 警告条/圆点 |
| `--xtb-regex` | `#a78bfa` | `#a78bfa` | `#7c3aed` | 正则规则类型字 |
| `--xtb-scrim` | `rgba(0,0,0,.56)` | `rgba(5,10,15,.52)` | `rgba(15,20,25,.30)` | 遮罩 |
| `--xtb-shadow-modal` / `-float` / `--xtb-highlight` | 见源码 | 见源码 | 见源码 | 弹窗/浮钮阴影、顶部高光 |

看图条 `.xtb-viewerbar` **不随主题**，固定暗玻璃 `rgba(15,20,25,.66)` + 白图标（它总压在 X 的黑色看图层上）。

## 3. 字体 / 尺寸 / 间距 / 圆角 / 动效

- 字体：`--xtb-font` = X 自带 `TwitterChirp` → 系统 UI → `PingFang SC` / `Microsoft YaHei`。仅 1 个字族；数字一律 `font-variant-numeric: tabular-nums`（`.xtb-num`、滑块值、缩放百分比、规则计数、分段选项已内置）。
- 字号仅 3 档 + 导航档：`--xtb-text-sm 13px`（提示、分组标题、按钮、键帽、Toast）/ `--xtb-text-body 15px`（行标签、输入）/ `--xtb-text-title 17px`（面板标题、品牌字）/ `--xtb-text-nav 20px`（仅左侧导航文案，对齐 X）。层级靠字重（400/500/600/700/800）与颜色，**不得新增字号**。标签一律中文句式，不用全大写英文小标签。
- 间距 4 基：`--xtb-s1..s8 = 4/8/12/16/20/24/32`。行高 ≥44px（可点区域），面板内边距 `20px 24px`。
- 圆角：`--xtb-r-sm 8`（输入、侧栏项）/ `--xtb-r-md 12`（通知条）/ `--xtb-r-lg 20`（弹窗）/ `--xtb-r-pill`（按钮、开关、浮钮、看图条、Toast）。分段外框 10、内块 7。
- 动效：`--xtb-ease cubic-bezier(.22,1,.36,1)`；`--xtb-dur-fast 140ms`（hover/颜色）、`--xtb-dur 200ms`（开关、遮罩、Toast）、`--xtb-dur-slow 240ms`（弹窗进出）。只动 `opacity / transform / background-color / color / box-shadow / border-color`，**禁止 `transition: all`**，无循环动画。`prefers-reduced-motion: reduce` 下所有 `xtb-*` 过渡压到 0.01ms 且弹窗不位移。
- 层级：`--xtb-z-float 2147483600`（回顶/兜底）< `--xtb-z-viewer 2147483640` < `--xtb-z-modal 2147483645` < `--xtb-z-toast 2147483646`。

## 4. DOM 与类名契约

所有 Xtoolbox 自建的顶层节点（遮罩、Toast 宿主、回顶钮、兜底钮）加 `xtb-ui` 类以获得字体与零特异性 reset；左侧导航入口和看图条自带字体，不需要。状态一律用 `aria-*` / `data-*` / `.is-*`，不另造修饰类。

### 4.1 左侧导航入口（插入 X `nav[role=navigation]` 内，放在“个人资料”之后、发帖按钮之前）
```html
<a class="xtb-nav" role="button" href="#" data-active="true|false" aria-expanded="false" aria-haspopup="dialog" aria-label="Xtoolbox (Alt+X)">
  <div class="xtb-nav__inner"><span class="xtb-nav__icon">{标志 svg}</span><span class="xtb-nav__label">Xtoolbox</span></div>
</a>
```
- `data-active`：任一模块启用为 `true`（圆点变蓝）。`aria-expanded`：弹窗打开时 `true`（文案加粗，与 X 当前页样式一致）。
- 窄导航：加 `.xtb-nav--compact`（工程侧根据相邻原生条目文案是否可见来切换）；CSS 另有 `max-width:1264px` 媒体兜底隐藏文案。

### 4.2 兜底入口 / 回到顶部
```html
<button class="xtb-fab xtb-ui" aria-label="打开 Xtoolbox (Alt+X)">{标志 svg}</button>   <!-- 仅找不到左侧导航时渲染，同时给 <html> 加 data-xtb-fab -->
<button class="xtb-scrolltop xtb-ui" aria-label="回到顶部"><svg viewBox="0 0 24 24" …><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>
```
回顶钮滚动超阈值时加 `.is-visible`；`<html data-xtb-fab>` 存在时自动上移到 `bottom:72px` 避让。

### 4.3 控制中心
```html
<div class="xtb-overlay xtb-ui [is-open]">               <!-- 点击遮罩本体 / Esc / Alt+X 关闭 -->
  <section class="xtb-modal" role="dialog" aria-modal="true" aria-labelledby="xtb-title">
    <header class="xtb-modal__header">
      <div class="xtb-brand">{标志 svg class="xtb-mark xtb-mark--on"(有模块启用时)}<span class="xtb-brand__name" id="xtb-title">Xtoolbox</span></div>
      <span class="xtb-kbd"><kbd>Alt</kbd><kbd>X</kbd></span>
      <button class="xtb-iconbtn" aria-label="关闭">{X 图标}</button>
    </header>
    <div class="xtb-modal__body">
      <nav class="xtb-sidenav" role="tablist" aria-orientation="vertical">
        <div class="xtb-sidenav__item" role="tab" data-tab="minimal" aria-selected="true" data-enabled="true">
          <svg class="xtb-sidenav__icon" viewBox="0 0 24 24">…</svg><span class="xtb-sidenav__label">极简布局</span>
          <label class="xtb-switch xtb-switch--sm"><input type="checkbox" role="switch" aria-label="启用极简布局"><span class="xtb-switch__track"></span></label>
        </div>  <!-- ×4：minimal 极简布局 / media 媒体压缩 / viewer 看图增强 / block 关键词屏蔽 -->
      </nav>
      <div class="xtb-pane" role="tabpanel" data-pane="minimal" data-enabled="true">   <!-- 非当前页加 hidden -->
        <div class="xtb-pane__head"><div class="xtb-pane__titles"><h2 class="xtb-pane__title">极简布局</h2><p class="xtb-pane__desc">一句话说明</p></div></div>
        [.xtb-banner]
        <div class="xtb-section"><h3 class="xtb-section__title">分组名(可省)</h3> .xtb-row / .xtb-slider … </div>
        [<div class="xtb-actions"><button class="xtb-btn xtb-btn--ghost xtb-actions__lead">…</button><button class="xtb-btn xtb-btn--primary">…</button></div>]
      </div>
    </div>
  </section>
</div>
```
- 侧栏项点击切页；点击项内开关只切模块，不切页（判断 `e.target.closest('.xtb-switch')`）。模块关闭时同步 `data-enabled="false"` 到侧栏项与面板：面板内 `.xtb-section` 自动半透明且不可点，头部与通知条保持可用。
- 选中项：左侧 3px 蓝色指示条 + hover 底色 + 文字转正文色。
- ≤560px：侧栏变为顶部横向滚动标签条（指示条改为底部 2px），键帽隐藏，弹窗高 `calc(100dvh - 24px)`。
- 图标（18px，stroke 1.75，`fill:none`）：极简布局 `rect(3,4,18,16,r2.5)+M9 4v16`；媒体压缩 `M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7`；看图增强 `rect(3,3,18,18,r2.5)+circle(8.5,8.5,1.5)+M21 15l-5-5L5 21`；关键词屏蔽 `circle(12,12,9)+M5.6 5.6l12.8 12.8`。

### 4.4 控件
| 控件 | 结构 | 状态 |
|---|---|---|
| 设置行 | `.xtb-row` > `.xtb-row__text`(`.xtb-row__label` + 可选 `.xtb-row__hint`) + 控件 | — |
| 开关 | `label.xtb-switch[.xtb-switch--sm]` > `input[type=checkbox][role=switch]` + `span.xtb-switch__track` | `:checked` / `:disabled` |
| 分段 | `.xtb-seg[role=radiogroup][aria-label]` > `button.xtb-seg__opt[role=radio]`；`.xtb-seg--block` 撑满 | `aria-checked="true"` |
| 滑块 | `.xtb-slider` > `.xtb-slider__head`(`.xtb-row__label` + `.xtb-slider__value`) + `input.xtb-range[type=range]` | JS 在 input 时写 `style="--xtb-fill:NN%"` 并更新数值文本 |
| 输入 | `input.xtb-input` / `select.xtb-select` | 聚焦描边 accent |
| 组合输入 | `.xtb-field` > `.xtb-field__group`(`select.xtb-select` + `input.xtb-input`) + `button.xtb-btn--primary` | `:focus-within` 整组描边 |
| 按钮 | `button.xtb-btn` + `--primary`(每区≤1) / `--secondary` / `--ghost` / `--danger`，可加 `--sm`；图标钮 `button.xtb-iconbtn` | `:disabled` |
| 规则列表 | `.xtb-rules__meta`(`.xtb-seg` 筛选 + `.xtb-rules__count`) + `ul.xtb-rules` > `li.xtb-rule` > `span.xtb-rule__type[data-type=text|regex|user]` + `span.xtb-rule__text` + `button.xtb-iconbtn.xtb-rule__del`；空态 `.xtb-empty` | 删除钮 hover 行时显现 |
| 通知条 | `.xtb-banner[.xtb-banner--warn][role=status]` > `.xtb-banner__text` + `.xtb-banner__actions`(ghost + secondary，`--sm`) | 放在面板头下方 |
| Toast | `.xtb-toast-host.xtb-ui[aria-live=polite]` > `.xtb-toast[.xtb-toast--ok|--warn|--err]` | 插入后下一帧加 `.is-in`，约 1.8s 后移除 `.is-in`，260ms 后删节点；顶部居中 |

规则类型文字：`词` / `正则` / `用户`（纯文字着色，不做胶囊）。

### 4.5 看图工具栏
```html
<div class="xtb-viewerbar" role="toolbar" aria-label="看图增强工具栏">
  <button class="xtb-viewerbar__btn" aria-label="缩小">−</button><span class="xtb-viewerbar__zoom">100%</span><button class="xtb-viewerbar__btn" aria-label="放大">+</button>
  <span class="xtb-viewerbar__sep"></span>
  <button class="xtb-viewerbar__btn" aria-label="逆时针旋转 90°">…</button><button class="xtb-viewerbar__btn" aria-label="顺时针旋转 90°">…</button>
  <span class="xtb-viewerbar__sep"></span>
  <button class="xtb-viewerbar__btn" aria-label="重置">…</button>
</div>
```
底部居中 `bottom:24px`，高 48、按钮 36、图标 18（stroke 2）。图标路径：缩小 `M5 12h14`；放大 `M12 5v14M5 12h14`；左旋 `M3 4v6h6` + `M3.5 15a9 9 0 1 0 2.1-9.4L3 10`；右旋 `M21 4v6h-6` + `M20.5 15a9 9 0 1 1-2.1-9.4L21 10`；重置 `M4 9V4h5M20 15v5h-5M4 15v5h5M20 9V4h-5`。显隐用 `hidden` 属性。

## 5. 禁止事项
无装饰 eyebrow / 角标 / 胶囊标签；无盒中盒；不新增字号与颜色（状态色只用于真实状态）；不写 `transition: all`；不用 emoji 当图标；不在面板内放第二个主按钮；文案不用破折号。
