import {
  STORAGE_KEYS, injectStyle, ensureHideStyles, resolveTweetContainer, isMediaModalPath,
  storage, L, createScope, buildSection, buildSwitchRow, buildSegmentedRow
} from '../../core/shared.js';
import { router } from '../../core/router.js';

const STYLE_ID = 'xtb-minimal-styles';
const NAV_Z = 500, SRCH_N = 92, SRCH_W = 370, SB_RES = 374;
const WIDTHS = [600, 800, 1000];
const BOOL_KEYS = [
  'hideRightSidebar', 'iconOnlyNav', 'hidePromotedPosts', 'hideTopicsSuggestions',
  'hideCalls', 'hideCreatorStudio', 'hidePremium', 'hideViewCount',
  'hideGrok', 'compactSettings', 'chatNative'
];
const DEFAULTS = Object.freeze({
  timelineWidth: 600,
  ...Object.fromEntries(BOOL_KEYS.map((k) => [k, true]))
});

const STATE_CLS = 'app-page settings-page grok-page chat-page search-page userlist-page sb-collapsed modal-mask'
  .split(' ').map((c) => `xtb-${c}`);
const LAYOUT_CLS = 'lcol lstk nt-wrap no-svg acct-btn main-host main-wrap nav-main has-sb wide sb-box sb-path sb-filled act-bar'
  .split(' ').map((c) => `xtb-${c}`);
const LAYOUT_SEL = LAYOUT_CLS.map((c) => `.${c}`).join(',');
const TAG_ROW = 'xtb-settings-row', TAG_LIST = 'xtb-settings-list', TAG_DETAIL = 'xtb-settings-detail';
const NAV_ATTR = 'data-xtb-nav-hide', SB_HIDE_ATTR = 'data-xtb-sb-hide';
const DT = (v) => `[data-testid="${v}"]`;
const DLG = '[role="dialog"]';
const SET_LINK = 'a[href^="/settings"]';
const PAID_SEL = 'a[href*="twclid="],a[href*="utm_medium=paid"]';
const BODY_SEL = `${DT('tweetText')},${DT('card.wrapper')},div[dir="auto"]:not(a *)`;
const NOISE_SEL = '[data-testid="videoPlayer"],[data-testid="videoComponent"],[data-slot="xds-context-menu-trigger"],.xtb-ui,.xtb-viewerbar';

const RE_SETTINGS = /^\/settings(?:\/|$)/;
const RE_GROK = /^\/i\/grok(?:\/|$)/;
const RE_CHAT = /^\/(?:messages|i\/chat)(?:\/|$)/;
const RE_SEARCH = /^\/search(?:\/|$)/;
const RE_USER_LIST = /^\/(?:i\/connect_people(?:\/|$)|[^/]+\/(?:followers|following|verified_followers)(?:\/|$)|i\/lists\/\d+\/members(?:\/|$))/;

const AD_LABELS = new Set('广告 廣告 推广 推廣 广告推广 Ad Promoted Sponsored 広告 プロモーション 광고'.split(' '));
const AD_PHRASE_RE = /^(来自\s+\S+\s*的?(?:广告|推广)|來自\s+\S+\s*的?(?:廣告|推廣)|(?:Ad|Promoted|Sponsored)\s+(?:by|from|·)\s+\S+|From\s+\S+\s+·?\s*(?:Ad|Promoted|Sponsored))/i;
const TOPIC_RE = /^(推荐关注|推薦關注|Who to follow|Topics to follow|相关话题|你可能喜欢)$/i;

const NAV_RULES = {
  hideCalls: { tag: 'calls', label: /呼叫|通话|通話|\bcalls?\b/i, href: /^\/i\/calls?/i },
  hideCreatorStudio: { tag: 'creator', label: /创作者|創作者|creator/i, href: /^\/i\/(jf\/)?creators?/i },
  hidePremium: { tag: 'premium', label: /premium/i, href: /premium_sign_up|^\/i\/premium|^\/premium/i }
};

const COMPOSE_MASK =
  'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'1.8\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\'/%3E%3Cpath d=\'M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z\'/%3E%3C/svg%3E") center / contain no-repeat';

const PANE_SWITCHES = [
  [['布局与侧栏', 'Layout & Sidebars'], [
    ['iconOnlyNav', '精简图标侧栏', 'Icon-only left sidebar', '左侧栏仅保留图标与头像', 'Show only icons and avatar in the left sidebar'],
    ['hideRightSidebar', '隐藏右侧趋势栏', 'Hide right sidebar', '保留搜索框，聚焦时展开', 'Keep search box, expands on focus'],
    ['compactSettings', '设置页紧凑双栏', 'Compact settings layout', '收拢设置列表与详情间距', 'Tighten spacing between settings list and details'],
    ['chatNative', '私信页保持原生双栏', 'Keep native Messages layout', '聊天与私信页不套用时间线宽度', 'Skip timeline width override on Messages pages']
  ]],
  [['隐藏内容', 'Hide Clutter'], [
    ['hidePromotedPosts', '推广帖子', 'Promoted posts'],
    ['hideTopicsSuggestions', '话题与推荐关注', 'Topics & who to follow'],
    ['hideGrok', 'Grok 入口', 'Grok entries'],
    ['hidePremium', 'Premium 入口', 'Premium entry'],
    ['hideCreatorStudio', '创作者工作室', 'Creator Studio'],
    ['hideViewCount', '帖子浏览量', 'Post view counts'],
    ['hideCalls', '语音与视频呼叫', 'Audio & video calls']
  ]]
];

const getDoc = () => (typeof document !== 'undefined' ? document : null);
const getWin = () => (typeof window !== 'undefined' ? window : null);

export function normalizeTimelineWidth(v) {
  const n = Number(v);
  return !Number.isFinite(n) || n <= 600 ? 600 : n <= 800 ? 800 : 1000;
}

export function loadMinimalSettings(raw) {
  const res = { ...DEFAULTS };
  let p = raw;
  if (typeof raw === 'string') { try { p = JSON.parse(raw); } catch { p = null; } }
  if (p && typeof p === 'object' && !Array.isArray(p)) {
    if (Object.hasOwn(p, 'timelineWidth')) res.timelineWidth = normalizeTimelineWidth(p.timelineWidth);
    for (const k of BOOL_KEYS) if (typeof p[k] === 'boolean') res[k] = p[k];
  }
  return res;
}

export const resolveMinimalEnabled = (st = storage) => st.get(STORAGE_KEYS.MINIMAL_ENABLED, null) === '1';

export function classifyRoute(pathname, search = '') {
  const path = typeof pathname === 'string' ? pathname : '';
  const qs = typeof search === 'string' ? search : '';
  const isSearch = RE_SEARCH.test(path);
  let isSearchUsers = false;
  if (isSearch && qs) {
    try {
      isSearchUsers = (new URLSearchParams(qs.startsWith('?') ? qs.slice(1) : qs).get('f') || '').toLowerCase() === 'user';
    } catch {
      isSearchUsers = /(?:^\?|&)f=user(?:&|$)/i.test(qs);
    }
  }
  return {
    isSettings: RE_SETTINGS.test(path), isGrok: RE_GROK.test(path),
    isChatPath: RE_CHAT.test(path), isSearch,
    isUserList: RE_USER_LIST.test(path) || isSearchUsers
  };
}

// CSS 前缀与规则构造器（严格 0 个 :has()，结构关系由 syncLayoutMarks 维护）
const SB_B = DT('sidebarColumn'), SB = `${SB_B}:not(#layers *)`, PC = DT('primaryColumn');
const NAV_SC = `nav:not(main nav):not(${DLG} *):not(.${TAG_LIST} *)`;
const HR = 'header[role="banner"]';
const NC = 'html:not(.xtb-chat-page)', NCM = 'html.xtb-modal-mask:not(.xtb-chat-page)', NCL = 'html[data-xtb-theme="light"]:not(.xtb-chat-page)';
const NA = 'html:not(.xtb-app-page):not(.xtb-chat-page)', NAG = `${NA}:not(.xtb-grok-page)`;
const NS = `${NA}:not(.xtb-search-page)`, NG = 'html:not(.xtb-grok-page)', SP = 'html.xtb-settings-page';
const APP = 'html.xtb-app-page', G_MAIN = 'html.xtb-grok-page:not(.xtb-app-page) main';
const BM = `${NA} .xtb-main-host`;
const HB = `${NC} ${HR}`, HBD = `${HB} > div`, HNV = `${HB} nav[role="navigation"]`;
const NT_BTN = DT('SideNav_NewTweet_Button'), NT = `${HR} ${NT_BTN}`, SC = `${NC} #sidebar-compose-post`;
const AC = `${HB} ${DT('SideNav_AccountSwitcher_Button')}`, LS = `${NC} .xtb-lstk`, LSN = `${LS} nav`;
const F = 'form[role="search"]', LB = '[role="listbox"]', TA = '[data-testid^="typeahead"]';
const KS = `${F},${LB},${TA}`, VW40 = 'calc(100vw - 40px)';
const MODAL_MASK_SEL = `${DLG}[aria-modal="true"]:not(.xtb-modal), ${DLG}:not(.xtb-modal) ${DT('app-bar-close')}, .xtb-overlay.is-open, ${DLG}:not(.xtb-modal) ${SET_LINK}`;
const MEDIA_DLG_SEL = `${DLG}:not(.xtb-modal) ${DT('app-bar-back')}, ${DLG}:not(.xtb-modal) img[src*="twimg.com"], ${DLG}:not(.xtb-modal) div[style*="background-image"][style*="twimg.com"], ${DLG}:not(.xtb-modal) video`;
const JC = 'justify-content:center', AI = 'align-items:center', DF = 'display:flex';
const CTR = `${AI};${JC}`, FCOL = `${DF};flex-direction:column;${AI}`;
const Z0 = 'margin:0;padding:0', MAUTO = 'flex:0 1 auto;margin:0 auto', MWN = 'max-width:none', W100 = 'width:100%;max-width:100%', R50 = 'border-radius:50%';

const R = (sel, decls) => `${Array.isArray(sel) ? sel.join(',') : sel}{${decls.split(';').filter(Boolean).map((d) => `${d} !important;`).join('')}}`;
const hide = (...sels) => R(sels, 'display:none');
const pref = (p, sels) => sels.map((s) => `${p}${s}`).join(',');
const ART_ACT_SEL = pref('article ', [DT('reply'), DT('like'), DT('unlike')]);
const wBox = (n) => `width:${n};min-width:${n};max-width:${n}`;
const sq = (n) => `${wBox(n)};height:${n};padding:0`;
const wPair = (e) => `width:${e};max-width:${e}`;
const minW = (w, r) => wPair(`min(${w}px, calc(100vw - ${r}px))`);
const media = (cond, rules) => `@media ${cond} {\n  ${rules.join('\n  ')}\n}`;

export function buildMinimalCss(settings) {
  const s = loadMinimalSettings(settings);
  const css = [], desktop = [];
  const tw = s.timelineWidth, gw = 900, lw = 320, dw = 640, leftRes = s.iconOnlyNav ? 190 : 310;
  const mainW = minW(tw, s.hideRightSidebar ? leftRes : leftRes + SB_RES);
  const withSbW = wPair(`min(calc(${tw}px + ${SB_RES}px), calc(100vw - ${leftRes}px))`);
  const appMain = R(`${APP} main`, `margin:0;width:100%;${MWN};flex:1 1 auto`);
  const cp = (sfx = '') => `${SC}${sfx},${NC} ${NT}${sfx}`;
  const cpl = (sfx = '') => `${NCL} #sidebar-compose-post${sfx},${NCL} ${NT}${sfx}`;

  // 左侧导航与窄屏断点保护
  if (s.iconOnlyNav) {
    css.push(media('(min-width: 700px)', [
      R([LS, `${HBD} > div`], `position:fixed;left:16px;right:auto;top:0;bottom:0;${wBox('72px')};height:100vh;z-index:${NAV_Z};overflow-y: auto;scrollbar-width: none`),
      R([`${NCM} .xtb-lstk`, `${NCM} ${HR} > div > div`], 'opacity:0;visibility:hidden;pointer-events:none;z-index:auto'),
      R(LS, FCOL),
      hide(`${LS}::-webkit-scrollbar`, `${HBD} > div::-webkit-scrollbar`),
      R([`${NC} .xtb-lcol`, HB], `${wBox('0')};flex:0 0 0;overflow:visible`),
      R([`${LS} > div`, `${HBD} > div > div > div`], `width:72px;${AI}`),
      R(`${LS} > div:first-child`, JC),
      R(`${LS} > div:first-child a[href="/home"]`, 'margin-left:0;margin-right:0'),
      R(LSN, `${wBox('72px')};${FCOL}`),
      R(pref(`${LSN} `, ['a', 'button']), `${sq('48px')};${JC};${R50}`),
      R(pref(`${LSN} `, ['a > span', 'button > span']), `${JC};width:48px;padding:0`),
      R(cp(), `${sq('50px')};min-height:50px;${R50};background:transparent;background-color:transparent;border:0;box-shadow:none;color:#e7e9ea;display:grid;place-items:center;margin:8px auto 0`),
      R(cp(':hover'), 'background-color:rgba(231,233,234,0.1)'),
      R(cpl(), 'color:#0f1419'),
      R(cpl(':hover'), 'background-color:rgba(15,20,25,0.1)'),
      R(`${NC} ${NT} svg`, 'color:currentColor;fill:currentColor'),
      R(`${SC} > span:first-child`, `${DF};opacity:1;${CTR};width:24px;height:24px`),
      `${cp('.xtb-no-svg::before')}{content:'';display:block;width:22px;height:22px;background-color:currentColor;-webkit-mask:${COMPOSE_MASK};mask:${COMPOSE_MASK};}`,
      R([`${LS} .xtb-acct-btn`, AC], `${sq('56px')};${CTR};${R50};margin:0 auto`),
      R(HBD, `width:0;min-width:0;${Z0}`),
      R(`${HBD} > div > div`, `${wBox('72px')};padding-left:0;padding-right:0;${AI}`),
      R(HNV, `${wBox('72px')};${AI}`),
      R(pref(`${HNV} > `, ['a', 'button']), `width:auto;${CTR}`),
      R([`${LSN} .xtb-nav`, `${HNV} > .xtb-nav`], `${DF};${sq('48px')};${CTR}`),
      R([`${LSN} .xtb-nav__inner`, `${HNV} > .xtb-nav .xtb-nav__inner`], `padding:10px;gap:0;${JC}`),
      R(`${HB} .xtb-nt-wrap`, `width:auto;${AI}`),
      hide(
        pref(`${LS} `, ['nav a > span > span:nth-child(2)', 'nav button > span > span:nth-child(2)', '.xtb-acct-btn > span:nth-child(2)', 'nav .xtb-nav__label']),
        `${SC} > span:nth-child(2)`, `${NC} ${NT} > div > span`, `${NC} ${NT}.xtb-no-svg > div`,
        `${AC} > div:nth-child(n+2)`,
        pref(`${HNV} > `, ['a > div > div:nth-child(2)', 'button > div > div:nth-child(2)', '.xtb-nav .xtb-nav__label'])
      ),
      R(`${APP} .xtb-main-wrap`, `margin-left:96px;width:calc(100% - 96px);${MWN};${DF};justify-content:flex-start`),
      appMain
    ]));
    css.push(media('(min-width: 700px) and (max-width: 1019px)', [
      R(`${BM} > div`, `width:100%;${JC}`),
      R(`${NAG} main`, `${minW(tw, 190)};margin:0 auto`),
      R(G_MAIN, `${minW(gw, 190)};margin:0 auto`)
    ]));
  } else {
    desktop.push(
      R(HB, 'flex:0 0 auto'),
      R(HBD, 'margin-left:0'),
      R(`${NA} .xtb-nav-main`, JC),
      R(`${NAG} ${HR} + main`, 'margin:0'),
      R(`${APP} .xtb-main-wrap`, `width:100%;${MWN};${DF};justify-content:flex-start`),
      appMain
    );
  }

  // 新版 X 的 main 与 aside 并列。用同一个容器分配空间，避免加宽的正文溢出原生 600px 网格。
  // 图标栏脱离文档流，两侧各留 96px 并预留滚动条。窄屏仍由 X 控制 aside 是否显示。
  const sbMain = s.hideRightSidebar ? 'html.xtb-search-page:not(.xtb-app-page):not(.xtb-chat-page)' : NAG;
  const siblingLayout = `${sbMain} .xtb-main-wrap.xtb-has-sb`;
  css.push(media('(min-width: 700px)', [
    R(siblingLayout, `${DF};${JC};justify-self:center;width:100%;max-width:${s.iconOnlyNav ? 'calc(100vw - 208px)' : '100%'}`),
    R(`${siblingLayout} > main`, `flex:0 1 ${tw}px;min-width:0;max-width:${tw}px;margin:0`),
    R(`${siblingLayout} > aside`, `flex:0 0 clamp(300px, 32%, ${SB_RES}px);min-width:0`)
  ]));

  // 主栏宽、Grok 宽栏与旧版内嵌右栏留白（>= 1020px）
  desktop.push(
    R(BM, `${MWN};width:100%`),
    R(`${BM} > div`, `width:100%;${JC}`),
    R(`${NAG} main`, `${mainW};${MAUTO}`),
    R(`${sbMain} main.xtb-has-sb`, withSbW),
    R(`${sbMain} main.xtb-has-sb ${PC}`, wPair(`min(${tw}px, calc(100% - ${SB_RES}px))`)),
    s.hideRightSidebar
      ? R(`${NAG}:not(.xtb-search-page) main ${PC}`, W100)
      : R(`${NAG} main.xtb-has-sb ${SB}`, 'margin-left:24px;margin-right:0'),
    R([`${NAG} main ${PC} > div > div.xtb-wide`, pref(`${NA} main `, [
      '> div', '> div > div', '> div > div > div.xtb-wide', 'section .xtb-wide'
    ])], W100),
    R(G_MAIN, `${minW(gw, leftRes)};${MAUTO}`),
    R(pref(`${NA} main `, ['> div > div', 'section', 'header', 'ul', 'li', 'article']), 'max-width:100%')
  );

  // 精简右侧栏（搜索页保留筛选器；放行 typeahead；排除关闭态 .xtb-modal）
  if (s.hideRightSidebar) {
    const SB_BOX = `${NS} .xtb-sb-box`;
    desktop.push(
      R(`${NS} .xtb-main-wrap`, `${DF};${JC};width:100%`),
      hide(`${NS} [${SB_HIDE_ATTR}="1"]`),
      R(SB_BOX,
        `display:block;position:fixed;right:20px;left:auto;top:9px;width:${SRCH_N}px;min-width:0;max-width:${VW40};height:40px;min-height:40px;${Z0};overflow:visible;pointer-events:none;z-index:${NAV_Z};background:transparent;border:none;box-shadow:none;transition:width 0.22s cubic-bezier(.2,.8,.2,1) 0.12s`),
      R(['html.xtb-modal-mask .xtb-sb-box', `${NS}.xtb-modal-mask .xtb-sb-box .xtb-sb-path`, `${NS}.xtb-modal-mask .xtb-sb-box ${F}`],
        'opacity:0;visibility:hidden;pointer-events:none'),
      R([`${SB_BOX}:focus-within`, `${SB_BOX}.xtb-sb-filled`],
        `width:min(${SRCH_W}px, ${VW40});max-width:${VW40};transition-delay:0s`),
      R([`${SB_BOX} .xtb-sb-path`, `${SB_BOX} ${F}`],
        `display:block;${W100};min-width:0;height:auto;min-height:38px;${Z0};position:relative;inset:auto;transform:none;box-sizing:border-box;visibility:visible;opacity:1;pointer-events:auto`),
      R(`${SB_BOX} ${F} *`, 'min-width:0;max-width:100%'),
      R(`${SB_BOX} ${F}`, 'height:38px'),
      R(`${SB_BOX} ${F} input`, 'font-size:13px'),
      R([`${SB_BOX} ${LB}`, `${SB_BOX} ${TA}`], `pointer-events:auto;max-width:${VW40}`)
    );
  }
  css.push(media('(min-width: 1020px)', desktop));

  // 设置页紧凑双栏（>= 900px）
  if (s.compactSettings) {
    css.push(media('(min-width: 900px)', [
      R(`${SP} .${TAG_ROW}`, `${JC};gap:0;column-gap:0`),
      R(`${SP} .${TAG_LIST}`, `flex:0 0 ${lw}px;${wBox(`${lw}px`)};margin:0;border-right:1px solid var(--xtb-line, rgba(113, 118, 123, .35))`),
      R(pref(`${SP} .${TAG_LIST} `, ['> div', 'section']), 'max-width:100%'),
      R(`${SP} .${TAG_DETAIL}`, `flex:0 1 ${dw}px;width:${dw}px;min-width:0;max-width:${dw}px;margin:0`),
      R(`${SP} .${TAG_ROW} > *`, 'min-width:240px'),
      R(`${SP} .${TAG_ROW} > .${TAG_DETAIL}`, 'min-width:0')
    ]));
  }

  // 推文主操作栏拉宽（仅限主底栏）
  css.push(R('.xtb-act-bar', `${W100};justify-content:space-between`), R('.xtb-act-bar > div', MWN));

  if (s.hideTopicsSuggestions) {
    css.push(hide(`html:not(.xtb-userlist-page):not(.xtb-search-page) ${DT('TopicsModule')}`));
  }
  if (s.hideViewCount) {
    css.push(hide(`article [role="group"] a[href*="/analytics"]:not(${DLG} *):not([aria-modal="true"] *)`, '.xtb-hide-views'));
  }
  if (s.hideGrok) {
    const gf = `:not([data-testid*="follow"]):not(${DT('UserCell')} *)`;
    css.push(hide(pref(`${NG} `, [
      'a[href="/i/grok"]', DT('GrokDrawer'), `[aria-label="Grok"]${gf}`,
      `button[aria-label*="Grok"]${gf}:not([aria-label*="Follow" i]):not([aria-label*="关注"]):not([aria-label*="追蹤"])`
    ])));
  }
  const navHides = [
    s.hidePremium && ['[href*="premium_sign_up"]', '[href^="/i/premium"]', '[href^="/premium"]'],
    s.hideCalls && ['[href^="/i/call"]'],
    s.hideCreatorStudio && ['[href*="/creators"]']
  ].filter(Boolean).flat();
  if (navHides.length) css.push(hide(pref(`${NAV_SC} a:not(.xtb-nav)`, navHides)));

  // JS 兜底隐藏导航项，绝不误伤 .xtb-nav
  css.push(hide(`[${NAV_ATTR}]:not(.xtb-nav)`));
  return css.join('\n');
}

export function createMinimalModule() {
  let enabled = resolveMinimalEnabled(storage);
  let settings = loadMinimalSettings(storage.get(STORAGE_KEYS.MINIMAL_SETTINGS, null));
  let lastTagged = null, hasTags = false, observer = null, watching = false, bound = false, paneNodes = [];

  const scope = createScope(), obsScope = createScope();
  // 签名缓存防 React 虚拟列表复用误判：缓存值为 "<0|1>:<sig>"
  const sigCache = new WeakMap();
  // 差集追踪结构标记，避免 syncLayoutMarks 每次整文档反查 15 次
  const prevMarks = new Map();

  const rafGate = (sc, fn) => {
    let off = null;
    return {
      go: () => { if (!off && typeof requestAnimationFrame === 'function') off = sc.raf(() => { off = null; fn(); }); },
      stop: () => { const c = off; off = null; c?.(); }
    };
  };

  const bodyDoc = () => { const d = getDoc(); return d?.body ? d : null; };
  const rect = (n) => n.getBoundingClientRect();
  const qa = (sel, root = getDoc()) => (root?.querySelectorAll ? root.querySelectorAll(sel) : []);
  const hasCls = (n, c) => Boolean(n?.classList?.contains(c));
  const applyCSS = () => injectStyle(STYLE_ID, enabled ? buildMinimalCss(settings) : '');
  const stripTags = (n) => n?.classList?.remove(TAG_ROW, TAG_LIST, TAG_DETAIL);
  const hasAllTags = (t) => Boolean(t && hasCls(t.row, TAG_ROW) && hasCls(t.list, TAG_LIST) && hasCls(t.detail, TAG_DETAIL));
  const rmCls = (cls) => qa(`.${cls}`).forEach((n) => n.classList?.remove(cls));
  const syncClass = (doc, cls, active) => {
    for (const n of active) if (!hasCls(n, cls)) n.classList?.add(cls);
    qa(`.${cls}`, doc).forEach((n) => { if (!active.has(n)) n.classList?.remove(cls); });
  };
  const syncLayoutMark = (cls, next) => {
    const prev = prevMarks.get(cls);
    if (prev) for (const n of prev) if (!next.has(n)) n.classList?.remove(cls);
    for (const n of next) if (!hasCls(n, cls)) n.classList?.add(cls);
    prevMarks.set(cls, next);
  };
  const syncLayoutAttr = (attr, val, next) => {
    const prev = prevMarks.get(attr);
    if (prev) for (const n of prev) if (!next.has(n)) n.removeAttribute?.(attr);
    for (const n of next) if (n.getAttribute?.(attr) !== val) n.setAttribute?.(attr, val);
    prevMarks.set(attr, next);
  };
  const restoreNavHide = (tag) => qa(tag ? `[${NAV_ATTR}="${tag}"]` : `[${NAV_ATTR}]`).forEach((n) => n.removeAttribute?.(NAV_ATTR));
  const clearLayoutMarks = () => {
    for (const [k, set] of prevMarks) {
      for (const n of set) k === SB_HIDE_ATTR ? n.removeAttribute?.(k) : n.classList?.remove(k);
    }
    prevMarks.clear();
    qa(LAYOUT_SEL).forEach((n) => n.classList?.remove(...LAYOUT_CLS));
    qa(`[${SB_HIDE_ATTR}]`).forEach((n) => n.removeAttribute?.(SB_HIDE_ATTR));
  };

  function clearTags() {
    if (!hasTags && !lastTagged) return;
    qa(`.${TAG_ROW},.${TAG_LIST},.${TAG_DETAIL}`).forEach(stripTags);
    if (lastTagged) { Object.values(lastTagged).forEach(stripTags); lastTagged = null; }
    hasTags = false;
  }

  function findSettingsRow(main, anchor) {
    const win = getWin(), mainW = rect(main).width || win.innerWidth;
    for (let d = 0, row = anchor.parentElement; row && row !== main && d < 16; d++, row = row.parentElement) {
      const kids = row.children;
      if (kids.length < 2 || kids.length > 4) continue;
      const cs = win.getComputedStyle(row), rr = rect(row);
      if (cs.display !== 'flex' || cs.flexDirection !== 'row' || rr.width < 720 || rr.height < 240 || rr.width < mainW * 0.55) continue;
      const big = [...kids].filter((k) => { const rk = rect(k); return rk.width >= 200 && rk.height >= 120; });
      if (big.length < 2) continue;
      const [a, b] = big;
      const list = a.contains(anchor) ? a : b.contains(anchor) ? b : null;
      const detail = list === a ? b : a;
      if (list && qa(SET_LINK, list).length >= 3 && Math.abs(rect(a).top - rect(b).top) <= 160) return { row, list, detail };
    }
    return null;
  }

  function tagSettingsLayout() {
    const doc = getDoc(), win = getWin();
    if (!doc || !win) return;
    if (!(enabled && settings.compactSettings && win.innerWidth >= 900 && hasCls(doc.documentElement, 'xtb-settings-page'))) return clearTags();
    const main = doc.querySelector('main,main[role="main"]');
    if (!main) return;

    const lt = lastTagged;
    if (lt && [lt.row, lt.list, lt.detail].every((n) => n?.isConnected) && hasAllTags(lt)) {
      const rr = rect(lt.row);
      if (rr.width >= 720 && rr.height >= 200 && lt.list.querySelector(SET_LINK)) return;
    }
    if (lt?.row?.isConnected && hasCls(lt.row, TAG_ROW) && rect(lt.row).width >= 720 && lt.row.children.length >= 2) {
      const vis = [...lt.row.children].filter((k) => { const rk = rect(k); return rk.width > 0 || rk.height > 0; });
      const listEl = vis.find((k) => k.querySelector(SET_LINK));
      const detailEl = vis.find((k) => !k.querySelector(SET_LINK));
      if (listEl && detailEl && listEl !== detailEl) {
        for (const k of lt.row.children) k.classList.remove(TAG_LIST, TAG_DETAIL);
        listEl.classList.add(TAG_LIST);
        detailEl.classList.add(TAG_DETAIL);
        hasTags = true;
        lastTagged = { row: lt.row, list: listEl, detail: detailEl };
        return;
      }
    }

    const anchor = [...qa(SET_LINK, main)].slice(0, 40).find((a) => {
      const r = a.isConnected ? rect(a) : null;
      return r && r.width > 2 && r.height > 2;
    });
    const found = anchor ? findSettingsRow(main, anchor) : null;
    if (!found) return clearTags();
    if (!hasAllTags(found)) {
      clearTags();
      found.row.classList.add(TAG_ROW);
      found.list.classList.add(TAG_LIST);
      found.detail.classList.add(TAG_DETAIL);
    }
    hasTags = true;
    lastTagged = found;
  }

  function hasXchatEmbed() {
    const embed = bodyDoc()?.querySelector(`main ${DT('xchatEmbedRoot')}`);
    if (!embed || embed.closest(`#layers,${DLG}`)) return false;
    const r = rect(embed);
    return r.width > 400 && r.height > 300;
  }

  const modalRaf = rafGate(scope, () => syncPageType({ fromDeferred: true }));
  const resizeRaf = rafGate(scope, () => { if (enabled) tagSettingsLayout(); });
  const mutRaf = rafGate(obsScope, () => { if (enabled) { syncPageType(); runHides(); } });

  const isKeepSearch = (el) => Boolean(el && (el.matches?.(KS) || el.querySelector?.(KS)));
  const findSearchInput = (form) =>
    form?.querySelector?.('input[type="search"], input[role="combobox"]')
    || form?.querySelector?.('input:not([type="hidden"])')
    || form?.querySelector?.('input')
    || null;
  const markFilled = (box, filled) => {
    if (!box) return;
    box.classList?.toggle('xtb-sb-filled', filled);
    let set = prevMarks.get('xtb-sb-filled');
    if (!set) prevMarks.set('xtb-sb-filled', (set = new Set()));
    filled ? set.add(box) : set.delete(box);
  };

  function syncLayoutMarks() {
    const doc = bodyDoc();
    if (!doc) return;
    const root = doc.documentElement;
    const lcol = new Set(), lstk = new Set(), ntWrap = new Set(), noSvg = new Set(), acctBtn = new Set();
    const mainHost = new Set(), mainWrap = new Set(), navMain = new Set(), hasSb = new Set(), wide = new Set();
    const sbBox = new Set(), sbPath = new Set(), sbFilled = new Set(), sbHide = new Set(), actBar = new Set();

    // 1. 左侧栏兜底容器、发帖按钮包装与无 SVG 状态
    if (settings.iconOnlyNav) {
      if (!doc.querySelector?.(`${HR} nav`)) {
        const safeDiv = (d) => Boolean(d?.tagName === 'DIV' && !d.closest?.(`main,header,aside,${DLG}`) && !d.querySelector?.('main,aside'));
        for (const nav of qa('nav', doc)) {
          if (nav.closest?.(`main,header,aside,${DLG}`)) continue;
          const p1 = nav.parentElement, p2 = p1?.parentElement;
          if (p1?.tagName === 'DIV' && safeDiv(p2)) {
            lstk.add(p2);
            for (const b of qa('button', p2)) if (!b.closest?.('nav') && b.querySelector?.('img')) acctBtn.add(b);
            const p3 = p2.parentElement, p4 = p3?.parentElement;
            if (p3?.tagName === 'DIV' && safeDiv(p4)) lcol.add(p4);
          }
        }
      }
      for (const btn of qa(`${HR} ${NT_BTN}`, doc)) {
        if (btn.parentElement?.tagName === 'DIV') ntWrap.add(btn.parentElement);
      }
      for (const el of qa(`#sidebar-compose-post, ${NT_BTN}`, doc)) {
        if (!el.querySelector?.('svg')) noSvg.add(el);
      }
    }

    // 2. 页面主容器结构与主栏/列表拉宽
    for (const main of qa('main', doc)) {
      for (let cur = main.parentElement; cur && cur !== doc.body; cur = cur.parentElement) {
        if (cur.parentElement === doc.body && cur.tagName === 'DIV') { mainHost.add(cur); break; }
      }
      const wrap = main.parentElement;
      if (wrap?.tagName === 'DIV') {
        mainWrap.add(wrap);
        const siblings = [...(wrap.children || [])];
        if (siblings.some((c) => c.tagName === 'HEADER' && c.getAttribute?.('role') === 'banner')) navMain.add(wrap);
        else if (siblings.some((c) => c.tagName === 'ASIDE') && !wrap.closest?.(`#layers,${DLG}`)) hasSb.add(wrap);
      }
      if ([...qa(SB_B, main)].some((sb) => !sb.closest?.('#layers'))) hasSb.add(main);
      for (const pc of qa(PC, main)) {
        const d3 = pc.parentElement, d2 = d3?.parentElement, d1 = d2?.parentElement;
        if (d3?.tagName === 'DIV' && d2?.tagName === 'DIV' && d1?.tagName === 'DIV' && d1.parentElement === main) wide.add(d3);
        for (const c1 of pc.children || []) {
          if (c1.tagName !== 'DIV') continue;
          for (const c2 of c1.children || []) if (c2.tagName === 'DIV' && c2.querySelector?.('section')) wide.add(c2);
        }
      }
      for (const ul of qa('section ul', main)) {
        const chain = [];
        let cur = ul.parentElement;
        while (cur && cur.tagName === 'DIV') { chain.push(cur); cur = cur.parentElement; }
        if (cur?.tagName === 'SECTION') for (const d of chain.slice(-4)) wide.add(d);
      }
    }

    // 3. 右侧栏仅留搜索框（非 app/chat/search 页）
    if (hasCls(root, 'xtb-sb-collapsed')) {
      const boxes = new Set();
      for (const sb of qa(SB_B, doc)) if (!sb.closest?.('#layers')) boxes.add(sb);
      for (const as of qa('aside', doc)) if (!as.closest?.(`main,${SB_B},#layers,${DLG}`)) boxes.add(as);
      for (const box of boxes) {
        const form = box.querySelector?.(F);
        if (!form) {
          // 延迟水合期间若有子块先藏子块，避免 display:none 锁死搜索框外壳
          const blks = qa('section,aside,nav', box);
          if (blks.length) { for (const blk of blks) if (!isKeepSearch(blk)) sbHide.add(blk); }
          else sbHide.add(box);
          continue;
        }
        sbBox.add(box);
        if (findSearchInput(form)?.value) sbFilled.add(box);
        for (let cur = form; cur && cur !== box; cur = cur.parentElement) {
          if (cur !== form && cur.tagName === 'DIV') sbPath.add(cur);
          const p = cur.parentElement;
          for (const sib of p?.children || []) {
            if (sib !== cur && !isKeepSearch(sib)) sbHide.add(sib);
          }
        }
        for (const blk of qa('section,aside,nav', box)) {
          if (blk !== box && !blk.closest?.(F) && !isKeepSearch(blk)) sbHide.add(blk);
        }
      }
    }

    // 4. 推文主操作栏拉宽（跳过弹窗内节点）
    for (const btn of qa(ART_ACT_SEL, doc)) {
      if (btn.closest?.(`#layers,${DLG}`)) continue;
      const grp = btn.closest?.('div[role="group"]');
      if (grp && !grp.closest?.(`#layers,${DLG}`)) actBar.add(grp);
    }

    const sets = [lcol, lstk, ntWrap, noSvg, acctBtn, mainHost, mainWrap, navMain, hasSb, wide, sbBox, sbPath, sbFilled, actBar];
    LAYOUT_CLS.forEach((cls, i) => syncLayoutMark(cls, sets[i]));
    syncLayoutAttr(SB_HIDE_ATTR, '1', sbHide);
  }

  function syncSearchFilled(e) {
    if (!enabled || !settings.hideRightSidebar) return;
    const t = e?.target;
    const form = t?.tagName === 'FORM'
      ? ((t.matches ? t.matches(F) : t.getAttribute?.('role') === 'search') ? t : null)
      : t?.closest?.(F);
    const box = form?.closest?.('.xtb-sb-box');
    if (!box) return;
    if (e?.type === 'reset') {
      markFilled(box, false);
      queueMicrotask(() => { if (enabled) markFilled(box, Boolean(findSearchInput(form)?.value)); });
      return;
    }
    const inp = t?.tagName === 'INPUT' && t.type !== 'hidden' ? t : findSearchInput(form);
    markFilled(box, Boolean(inp?.value));
  }

  function syncPageType(opts = {}) {
    const doc = getDoc(), win = getWin(), root = doc?.documentElement;
    if (!root || !win) return;
    if (!enabled) { modalRaf.stop(); root.classList.remove(...STATE_CLS); clearTags(); return; }

    const hasBody = Boolean(doc.body);
    const hasModalMask = hasBody && Boolean(doc.querySelector(MODAL_MASK_SEL));
    // 媒体弹窗路由仅同步遮罩态，绝不覆写背景页路由类与右栏筛选器
    if (isMediaModalPath(win.location.pathname)) {
      root.classList.toggle('xtb-modal-mask', hasModalMask || (hasBody && Boolean(doc.querySelector(MEDIA_DLG_SEL))));
      return;
    }

    const route = classifyRoute(win.location.pathname, win.location.search);
    const isModal = route.isSettings && hasBody && Boolean(doc.querySelector(`${DLG} ${SET_LINK}`));
    const isChat = (route.isChatPath || hasXchatEmbed()) && Boolean(settings.chatNative);

    let isApp = route.isSettings && !isModal;
    // /settings 模态切换若 primaryColumn 仍在，延迟 1 帧确认再挂 xtb-app-page
    if (isApp && !opts.fromDeferred && !hasCls(root, 'xtb-app-page') && hasBody && doc.querySelector(PC) && typeof requestAnimationFrame === 'function') {
      isApp = false;
      modalRaf.go();
    } else if (!route.isSettings || isModal) {
      modalRaf.stop();
    }

    const flags = [
      isApp, isApp, route.isGrok, isChat, route.isSearch, route.isUserList,
      Boolean(settings.hideRightSidebar) && !isApp && !isChat && !route.isSearch,
      hasModalMask
    ];
    let changed = false;
    STATE_CLS.forEach((cls, i) => {
      const want = Boolean(flags[i]);
      if (hasCls(root, cls) !== want) { changed = true; root.classList.toggle(cls, want); }
    });
    if (hasBody && (!opts.lightOnly || changed)) { tagSettingsLayout(); syncLayoutMarks(); }
  }

  function articleSig(art) {
    const href = (sel) => art.querySelector(sel)?.getAttribute('href') || '';
    const head = (art.querySelector(DT('tweetText'))?.textContent || '').slice(0, 32);
    const spans = art.getElementsByTagName ? art.getElementsByTagName('span').length : 0;
    return `${href('a[href*="/status/"]')}|${href(`${DT('User-Name')} a[href^="/"]`)}|${href(PAID_SEL)}|${spans}|${head}`;
  }

  function isPromoted(art) {
    for (const a of qa(PAID_SEL, art)) if (a.closest('article') === art && !a.closest(BODY_SEL)) return true;
    for (const n of qa('span, a, div', art)) {
      if (n.childElementCount || n.closest('article') !== art || n.closest(`${DT('User-Name')},${BODY_SEL},[role="group"]`)) continue;
      const txt = (n.textContent || '').trim();
      if (txt && (AD_LABELS.has(txt) || AD_PHRASE_RE.test(txt))) return true;
    }
    return false;
  }

  function removePromoted() {
    const doc = bodyDoc();
    if (!doc) return;
    const active = new Set();
    for (const art of qa('article:not(article article)', doc)) {
      const box = resolveTweetContainer(art);
      if (!box) continue;
      const sig = articleSig(art), cached = sigCache.get(art);
      const hit = cached && cached.slice(2) === sig;
      const promoted = hit ? cached[0] === '1' : isPromoted(art);
      if (!hit) sigCache.set(art, `${promoted ? '1' : '0'}:${sig}`);
      if (promoted) active.add(box);
    }
    syncClass(doc, 'xtb-hide-ad', active);
  }

  function removeTopics() {
    const doc = bodyDoc();
    if (!doc) return;
    const root = doc.documentElement;
    if (hasCls(root, 'xtb-userlist-page') || hasCls(root, 'xtb-search-page')) return rmCls('xtb-hide-topic');
    const active = new Set();
    const mark = (n) => { if (n) active.add(n); };
    qa(DT('TopicsModule'), doc).forEach((n) => mark(n.closest?.(DT('cellInnerDiv')) || n.closest?.('article') || n.parentElement));
    qa('main ul > li', doc).forEach((li) => {
      if (li.querySelector?.('article')) return;
      for (const h of qa('h1,h2,h3,[role="heading"]', li)) {
        if (TOPIC_RE.test((h.textContent || '').trim())) { mark(li.firstElementChild || li); break; }
      }
    });
    if (!hasCls(root, 'xtb-chat-page')) {
      for (const art of qa('article', doc)) {
        if (art.closest?.('#layers') || !art.querySelector?.(DT('UserCell'))) continue;
        if (art.closest?.(SB_B)) mark(art);
        else if (art.closest?.(PC) && !art.querySelector?.(DT('tweetText')) && !art.querySelector?.('time')) mark(art);
      }
    }
    syncClass(doc, 'xtb-hide-topic', active);
  }

  function hideViewCounts() {
    const doc = bodyDoc();
    if (!doc) return;
    const active = new Set();
    for (const a of qa('article [role="group"] a[href*="/analytics"]', doc)) {
      const grp = a.closest?.('[role="group"]');
      if (!grp || grp.closest?.(`${DLG},[aria-modal="true"]`) || grp.querySelector?.(`${DLG},[aria-modal="true"]`)) continue;
      let box = a.parentElement;
      while (box && box.parentElement !== grp) box = box.parentElement;
      if (box?.tagName === 'DIV') active.add(box);
    }
    syncClass(doc, 'xtb-hide-views', active);
  }

  function runNavHides() {
    const doc = bodyDoc();
    if (!doc) return;
    const activeRules = [];
    for (const [key, r] of Object.entries(NAV_RULES)) {
      if (enabled && settings[key]) activeRules.push(r);
      else restoreNavHide(r.tag);
    }
    if (!activeRules.length) return;
    for (const a of qa('nav a, header[role="banner"] a', doc)) {
      if (hasCls(a, 'xtb-nav') || a.closest?.(`.xtb-nav,main nav,${DLG},.${TAG_LIST}`)) continue;
      const label = (a.getAttribute('aria-label') || a.textContent || '').trim();
      const href = a.getAttribute('href') || '';
      for (const r of activeRules) {
        if (r.label.test(label) || r.href.test(href)) { a.setAttribute(NAV_ATTR, r.tag); break; }
      }
    }
  }

  const runHides = () => {
    if (!enabled) return;
    if (settings.hidePromotedPosts) removePromoted();
    if (settings.hideTopicsSuggestions) removeTopics();
    if (settings.hideViewCount) hideViewCounts();
    runNavHides();
  };

  const clearAllHides = () => {
    rmCls('xtb-hide-ad'); rmCls('xtb-hide-topic'); rmCls('xtb-hide-views');
    restoreNavHide(); clearTags(); clearLayoutMarks();
  };

  const isNoiseRec = (r) => {
    const t = r?.target;
    const node = t?.nodeType === 1 ? t : t?.parentElement;
    return Boolean(node?.closest?.(NOISE_SEL));
  };

  function startObserver() {
    const doc = bodyDoc();
    if (!doc) return;
    if (!watching) {
      watching = true;
      for (const ev of ['input', 'change', 'focusout', 'reset']) obsScope.on(doc, ev, syncSearchFilled, true);
      const onFsChange = () => {
        if (enabled && !doc.fullscreenElement && !doc.webkitFullscreenElement) mutRaf.go();
      };
      obsScope.on(doc, 'fullscreenchange', onFsChange);
      obsScope.on(doc, 'webkitfullscreenchange', onFsChange);
      obsScope.add(() => { watching = false; });
    }
    if (observer || typeof MutationObserver !== 'function') return;
    observer = new MutationObserver((recs) => {
      if (!enabled || doc.fullscreenElement || doc.webkitFullscreenElement) return;
      if (recs?.length && recs.every(isNoiseRec)) return;
      mutRaf.go();
    });
    observer.observe(doc.body, { childList: true, subtree: true });
    obsScope.add(() => { observer?.disconnect(); observer = null; });
  }

  const stopObserver = () => { mutRaf.stop(); obsScope.dispose(); };
  const syncRuntime = () => { applyCSS(); syncPageType(); if (enabled) { startObserver(); runHides(); } };

  function onSetting(key, v) {
    settings[key] = key === 'timelineWidth' ? normalizeTimelineWidth(v) : Boolean(v);
    storage.setJson(STORAGE_KEYS.MINIMAL_SETTINGS, settings);
    if (!enabled) return;
    applyCSS();
    syncPageType();
    if (key === 'hidePromotedPosts') settings[key] ? removePromoted() : rmCls('xtb-hide-ad');
    else if (key === 'hideTopicsSuggestions') settings[key] ? removeTopics() : rmCls('xtb-hide-topic');
    else if (key === 'hideViewCount') settings[key] ? hideViewCounts() : rmCls('xtb-hide-views');
    else if (NAV_RULES[key]) runNavHides();
  }

  const clearPane = () => {
    paneNodes.forEach((n) => (n?.remove ? n.remove() : n?.parentNode?.removeChild?.(n)));
    paneNodes = [];
  };

  function buildPane(paneBody) {
    if (!paneBody) return;
    clearPane();
    const widthSec = buildSection(paneBody);
    buildSegmentedRow(widthSec, {
      label: L('时间线宽度', 'Timeline width'),
      hint: L('单位 px，窄屏自动回落', 'In px, falls back automatically on narrow screens'),
      value: settings.timelineWidth,
      options: WIDTHS.map((w) => ({ label: String(w), value: w })),
      onChange: (w) => onSetting('timelineWidth', w)
    });
    paneNodes.push(widthSec);

    for (const [title, rows] of PANE_SWITCHES) {
      const sec = buildSection(paneBody, L(title[0], title[1]));
      for (const [key, zh, en, hZh, hEn] of rows) {
        buildSwitchRow(sec, {
          label: L(zh, en),
          hint: hZh ? L(hZh, hEn) : undefined,
          checked: Boolean(settings[key]),
          onChange: (v) => onSetting(key, v)
        });
      }
      paneNodes.push(sec);
    }
  }

  function setEnabled(v) {
    enabled = Boolean(v);
    storage.set(STORAGE_KEYS.MINIMAL_ENABLED, enabled ? '1' : '0');
    if (enabled) ensureHideStyles();
    syncRuntime();
    if (!enabled) { stopObserver(); clearAllHides(); }
  }

  function init() {
    ensureHideStyles();
    syncRuntime();
    if (!bound) {
      bound = true;
      scope.add(router.onChange(() => {
        if (!enabled) return;
        syncPageType();
        if (!isMediaModalPath(getWin()?.location?.pathname)) runHides();
      }));
      scope.on(getWin(), 'resize', () => { if (enabled) resizeRaf.go(); }, { passive: true });
      scope.add(() => { bound = false; });
    }
  }

  function destroy() {
    stopObserver(); modalRaf.stop(); resizeRaf.stop(); scope.dispose();
    clearPane();
    getDoc()?.documentElement?.classList.remove(...STATE_CLS);
    clearAllHides();
    injectStyle(STYLE_ID, '');
  }

  return {
    id: 'minimal',
    get name() { return L('极简布局', 'Minimal Layout'); },
    get desc() { return L('收起推广和杂项入口，让时间线更宽更安静。', 'Hide clutter and widen your timeline for calmer reading.'); },
    icon: 'minimal',
    isEnabled: () => enabled,
    setEnabled,
    initEarly: () => { applyCSS(); if (enabled) syncPageType(); },
    init,
    tick: () => { if (enabled) syncPageType({ lightOnly: true }); },
    onMenuToggle: () => { if (enabled) syncPageType(); },
    buildPane,
    destroy,
    getTimelineWidth: () => settings.timelineWidth
  };
}
