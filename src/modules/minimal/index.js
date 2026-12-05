import {
  STORAGE_KEYS,
  injectStyle,
  ensureHideStyles,
  resolveTweetContainer,
  storage,
  L,
  buildSection,
  buildSwitchRow,
  buildSegmentedRow
} from '../../core/shared.js';
import { router } from '../../core/router.js';

const STYLE_ID = 'xtb-minimal-styles';
const FIXED_NAV_Z = 500;
const SEARCH_NARROW = 92;
const SEARCH_WIDE = 370;
const RIGHT_SIDEBAR_RESERVE = 374;
const ALLOWED_WIDTHS = [600, 800, 1000];

const DEFAULT_SETTINGS = Object.freeze({
  hideRightSidebar: true,
  iconOnlyNav: true,
  timelineWidth: 600,
  hidePromotedPosts: true,
  hideTopicsSuggestions: true,
  hideCalls: true,
  hideCreatorStudio: true,
  hidePremium: true,
  hideViewCount: true,
  hideGrok: true,
  compactSettings: true,
  chatNative: true
});

const HTML_STATE_CLASSES = [
  'xtb-app-page',
  'xtb-settings-page',
  'xtb-grok-page',
  'xtb-chat-page',
  'xtb-search-page',
  'xtb-userlist-page',
  'xtb-sb-collapsed'
];

const TAG_ROW = 'xtb-settings-row';
const TAG_LIST = 'xtb-settings-list';
const TAG_DETAIL = 'xtb-settings-detail';
const NAV_HIDE_ATTR = 'data-xtb-nav-hide';

const RE_SETTINGS = /^\/settings(?:\/|$)/;
const RE_GROK = /^\/i\/grok(?:\/|$)/;
const RE_CHAT_PATH = /^\/(?:messages|i\/chat)(?:\/|$)/;
const RE_SEARCH = /^\/search(?:\/|$)/;
const RE_USER_LIST = /^\/(?:i\/connect_people(?:\/|$)|[^/]+\/(?:followers|following|verified_followers)(?:\/|$)|i\/lists\/\d+\/members(?:\/|$))/;

const AD_LABELS = new Set([
  '广告', '廣告', '推广', '推廣', '广告推广',
  'Ad', 'Promoted', 'Sponsored',
  '広告', 'プロモーション', '광고'
]);
const AD_PHRASE_RE = /^(来自\s+\S+\s*的?(?:广告|推广)|來自\s+\S+\s*的?(?:廣告|推廣)|(?:Ad|Promoted|Sponsored)\s+(?:by|from|·)\s+\S+|From\s+\S+\s+·?\s*(?:Ad|Promoted|Sponsored))/i;
const TOPIC_HEADING_RE = /^(推荐关注|推薦關注|Who to follow|Topics to follow|相关话题|你可能喜欢)$/i;

const NAV_RULES = {
  hideCalls: { tag: 'calls', label: /呼叫|通话|通話|\bcalls?\b/i, href: /^\/i\/calls?/i },
  hideCreatorStudio: { tag: 'creator', label: /创作者|創作者|creator/i, href: /^\/i\/(jf\/)?creators?/i },
  hidePremium: { tag: 'premium', label: /premium/i, href: /premium_sign_up|^\/i\/premium|^\/premium/i }
};

export function normalizeTimelineWidth(v) {
  const n = Number(v);
  if (ALLOWED_WIDTHS.includes(n)) return n;
  if (!Number.isFinite(n) || n <= 600) return 600;
  if (n <= 800) return 800;
  return 1000;
}

export function loadMinimalSettings(raw) {
  const result = { ...DEFAULT_SETTINGS };
  let parsed = null;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    parsed = raw;
  }

  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (!Object.prototype.hasOwnProperty.call(parsed, key)) continue;
      if (key === 'timelineWidth') {
        result.timelineWidth = normalizeTimelineWidth(parsed.timelineWidth);
      } else if (typeof parsed[key] === 'boolean') {
        result[key] = parsed[key];
      }
    }
  }

  result.timelineWidth = normalizeTimelineWidth(result.timelineWidth);
  return result;
}

export function resolveMinimalEnabled(st = storage) {
  return st.get(STORAGE_KEYS.MINIMAL_ENABLED, null) === '1';
}

export function classifyRoute(pathname, search = '') {
  const path = typeof pathname === 'string' ? pathname : '';
  const qs = typeof search === 'string' ? search : '';
  const isSettings = RE_SETTINGS.test(path);
  const isGrok = RE_GROK.test(path);
  const isChatPath = RE_CHAT_PATH.test(path);
  const isSearch = RE_SEARCH.test(path);

  let isSearchUsers = false;
  if (isSearch && qs) {
    try {
      const params = new URLSearchParams(qs.startsWith('?') ? qs.slice(1) : qs);
      isSearchUsers = (params.get('f') || '').toLowerCase() === 'user';
    } catch {
      isSearchUsers = /(?:^\?|&)f=user(?:&|$)/i.test(qs);
    }
  }

  const isUserList = RE_USER_LIST.test(path) || isSearchUsers;
  return { isSettings, isGrok, isChatPath, isSearch, isUserList };
}

export function buildMinimalCss(settings) {
  const s = loadMinimalSettings(settings);
  const css = [];
  const tw = normalizeTimelineWidth(s.timelineWidth);
  const gw = 900;
  const lw = 320;
  const dw = 640;

  const LEFT_COL = 'div:has(> div > div > div > nav):not(:has(main)):not(:has(aside)):not(main):not(main *):not(header):not(header *):not(aside):not(aside *):not([role="dialog"]):not([role="dialog"] *)';
  const LEFT_STICKY = 'div:has(> div > nav):not(:has(main)):not(:has(aside)):not(main):not(main *):not(header):not(header *):not(aside):not(aside *):not([role="dialog"]):not([role="dialog"] *)';
  const TOP_ASIDE = 'aside:not(main *):not([data-testid="sidebarColumn"] *):not(#layers *):not([role="dialog"] *)';
  const SB = '[data-testid="sidebarColumn"]:not(#layers *)';
  const NAV_SCOPE = 'nav:not(main nav):not([role="dialog"] *):not(.xtb-settings-list *)';

  const leftReserve = s.iconOnlyNav ? 190 : 310;
  const mainWidthExpr = s.hideRightSidebar
    ? `min(${tw}px, calc(100vw - ${leftReserve}px))`
    : `min(${tw}px, calc(100vw - ${leftReserve + RIGHT_SIDEBAR_RESERVE}px))`;
  const classicMainWithSidebarExpr = `min(calc(${tw}px + ${RIGHT_SIDEBAR_RESERVE}px), calc(100vw - ${leftReserve}px))`;

  // 左侧导航与紧凑/宽栏布局：按视口断点保护，防止窄屏与分屏塌缩重叠
  if (s.iconOnlyNav) {
    css.push(`
      @media (min-width: 700px) {
        html:not(.xtb-chat-page) ${LEFT_STICKY} {
          position: fixed !important;
          left: 16px !important;
          top: 0 !important; bottom: 0 !important;
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          height: 100vh !important;
          z-index: ${FIXED_NAV_Z} !important;
          display: flex !important; flex-direction: column !important; align-items: center !important;
          overflow-y: auto !important;
          scrollbar-width: none !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY}::-webkit-scrollbar {
          display: none !important;
        }
        html:not(.xtb-chat-page) ${LEFT_COL} {
          width: 0 !important; min-width: 0 !important; max-width: 0 !important;
          flex: 0 0 0 !important;
          overflow: visible !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} > div {
          width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} > div:first-child {
          justify-content: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} > div:first-child a[href="/home"] {
          margin-left: 0 !important;
          margin-right: 0 !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          display: flex !important; flex-direction: column !important; align-items: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav a,
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav button {
          width: 48px !important; min-width: 48px !important; max-width: 48px !important;
          height: 48px !important; padding: 0 !important;
          justify-content: center !important; border-radius: 50% !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav a > span,
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav button > span {
          justify-content: center !important; width: 48px !important; padding: 0 !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav a > span > span:nth-child(2),
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav button > span > span:nth-child(2) {
          display: none !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] {
          width: 50px !important; min-width: 50px !important; max-width: 50px !important;
          height: 50px !important; min-height: 50px !important; padding: 0 !important; border-radius: 50% !important;
          background: transparent !important; background-color: transparent !important;
          border: 0 !important; box-shadow: none !important;
          color: #e7e9ea !important;
          display: grid !important; place-items: center !important;
          margin: 8px auto 0 !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post:hover,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:hover {
          background-color: rgba(231, 233, 234, 0.1) !important;
        }
        html[data-xtb-theme="light"]:not(.xtb-chat-page) #sidebar-compose-post,
        html[data-xtb-theme="light"]:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] {
          color: #0f1419 !important;
        }
        html[data-xtb-theme="light"]:not(.xtb-chat-page) #sidebar-compose-post:hover,
        html[data-xtb-theme="light"]:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:hover {
          background-color: rgba(15, 20, 25, 0.1) !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] svg {
          color: currentColor !important; fill: currentColor !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post > span:first-child {
          display: flex !important;
          opacity: 1 !important;
          align-items: center !important;
          justify-content: center !important;
          width: 24px !important;
          height: 24px !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post > span:nth-child(2),
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"] > div > span,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:not(:has(svg)) > div {
          display: none !important;
        }
        html:not(.xtb-chat-page) #sidebar-compose-post:not(:has(svg))::before,
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_NewTweet_Button"]:not(:has(svg))::before {
          content: ''; display: block; width: 22px; height: 22px; background-color: currentColor;
          -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/%3E%3Cpath d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/%3E%3C/svg%3E") center / contain no-repeat;
          mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7'/%3E%3Cpath d='M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z'/%3E%3C/svg%3E") center / contain no-repeat;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} button:has(img) {
          width: 56px !important; min-width: 56px !important; max-width: 56px !important;
          height: 56px !important; padding: 0 !important;
          justify-content: center !important; border-radius: 50% !important;
          margin: 0 auto !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} button:has(img) > span:nth-child(2) {
          display: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] {
          width: 0 !important; min-width: 0 !important; max-width: 0 !important;
          flex: 0 0 0 !important;
          overflow: visible !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div {
          width: 0 !important; min-width: 0 !important;
          margin: 0 !important; padding: 0 !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div {
          position: fixed !important;
          left: 16px !important; right: auto !important;
          top: 0 !important; bottom: 0 !important;
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          height: 100vh !important;
          z-index: ${FIXED_NAV_Z} !important;
          overflow-y: auto !important;
          scrollbar-width: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div::-webkit-scrollbar {
          display: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div > div {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          padding-left: 0 !important; padding-right: 0 !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div > div > div > div {
          width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] {
          width: 72px !important; min-width: 72px !important; max-width: 72px !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > a,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > button {
          width: auto !important;
          align-items: center !important;
          justify-content: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > a > div > div:nth-child(2),
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > button > div > div:nth-child(2) {
          display: none !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav .xtb-nav,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > .xtb-nav {
          display: flex !important;
          width: 48px !important; min-width: 48px !important; max-width: 48px !important;
          height: 48px !important; padding: 0 !important;
          align-items: center !important; justify-content: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav .xtb-nav__inner,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > .xtb-nav .xtb-nav__inner {
          padding: 10px !important;
          gap: 0 !important;
          justify-content: center !important;
        }
        html:not(.xtb-chat-page) ${LEFT_STICKY} nav .xtb-nav__label,
        html:not(.xtb-chat-page) header[role="banner"] nav[role="navigation"] > .xtb-nav .xtb-nav__label {
          display: none !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] div:has(> [data-testid="SideNav_NewTweet_Button"]) {
          width: auto !important;
          align-items: center !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_AccountSwitcher_Button"] {
          width: 56px !important; min-width: 56px !important; max-width: 56px !important;
          height: 56px !important; padding: 0 !important;
          justify-content: center !important; align-items: center !important;
          border-radius: 50% !important;
          margin: 0 auto !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] [data-testid="SideNav_AccountSwitcher_Button"] > div:nth-child(n+2) {
          display: none !important;
        }
        html.xtb-app-page div:has(> main) {
          margin-left: 96px !important;
          width: calc(100% - 96px) !important;
          max-width: none !important;
          display: flex !important;
          justify-content: flex-start !important;
        }
        html.xtb-app-page main {
          margin: 0 !important;
          width: 100% !important;
          max-width: none !important;
          flex: 1 1 auto !important;
        }
      }
      @media (min-width: 700px) and (max-width: 1019px) {
        html:not(.xtb-app-page):not(.xtb-chat-page) body > div:has(main) > div {
          width: 100% !important;
          justify-content: center !important;
        }
        html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main {
          width: min(${tw}px, calc(100vw - 190px)) !important;
          max-width: min(${tw}px, calc(100vw - 190px)) !important;
          margin: 0 auto !important;
        }
        html.xtb-grok-page:not(.xtb-app-page) main {
          width: min(${gw}px, calc(100vw - 190px)) !important;
          max-width: min(${gw}px, calc(100vw - 190px)) !important;
          margin: 0 auto !important;
        }
      }
    `);
  } else {
    css.push(`
      @media (min-width: 1020px) {
        html:not(.xtb-chat-page) header[role="banner"] {
          flex: 0 0 auto !important;
        }
        html:not(.xtb-chat-page) header[role="banner"] > div {
          margin-left: 0 !important;
        }
        html:not(.xtb-app-page):not(.xtb-chat-page) div:has(> header[role="banner"]):has(> main) {
          justify-content: center !important;
        }
        html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) header[role="banner"] + main {
          margin: 0 !important;
        }
        html.xtb-app-page div:has(> main) {
          width: 100% !important;
          max-width: none !important;
          display: flex !important;
          justify-content: flex-start !important;
        }
        html.xtb-app-page main {
          margin: 0 !important;
          width: 100% !important;
          max-width: none !important;
          flex: 1 1 auto !important;
        }
      }
    `);
  }

  // 主栏宽、Grok 宽栏与右栏留白（桌面宽屏断点 >= 1020px）
  css.push(`
    @media (min-width: 1020px) {
      html:not(.xtb-app-page):not(.xtb-chat-page) body > div:has(main) {
        max-width: none !important;
        width: 100% !important;
      }
      html:not(.xtb-app-page):not(.xtb-chat-page) body > div:has(main) > div {
        width: 100% !important;
        justify-content: center !important;
      }
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main {
        width: ${mainWidthExpr} !important;
        max-width: ${mainWidthExpr} !important;
        flex: 0 1 auto !important;
        margin: 0 auto !important;
      }
      ${!s.hideRightSidebar ? `
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main:has(${SB}) {
        width: ${classicMainWithSidebarExpr} !important;
        max-width: ${classicMainWithSidebarExpr} !important;
      }
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main:has(${SB}) [data-testid="primaryColumn"] {
        width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
        max-width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
      }
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main:has(${SB}) ${SB} {
        margin-left: 24px !important;
        margin-right: 0 !important;
      }
      ` : `
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page):not(.xtb-search-page) main [data-testid="primaryColumn"] {
        width: 100% !important;
        max-width: 100% !important;
      }
      html.xtb-search-page:not(.xtb-app-page):not(.xtb-chat-page) main:has(${SB}) {
        width: ${classicMainWithSidebarExpr} !important;
        max-width: ${classicMainWithSidebarExpr} !important;
      }
      html.xtb-search-page:not(.xtb-app-page):not(.xtb-chat-page) main:has(${SB}) [data-testid="primaryColumn"] {
        width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
        max-width: min(${tw}px, calc(100% - ${RIGHT_SIDEBAR_RESERVE}px)) !important;
      }
      `}
      html:not(.xtb-app-page):not(.xtb-grok-page):not(.xtb-chat-page) main [data-testid="primaryColumn"] > div > div:has(section) {
        width: 100% !important;
        max-width: 100% !important;
      }
      html.xtb-grok-page:not(.xtb-app-page) main {
        width: min(${gw}px, calc(100vw - ${leftReserve}px)) !important;
        max-width: min(${gw}px, calc(100vw - ${leftReserve}px)) !important;
        flex: 0 1 auto !important;
        margin: 0 auto !important;
      }
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div,
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div > div,
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div > div > div:has(> [data-testid="primaryColumn"]),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(> ul),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(ul),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(ul) > div:has(ul),
      html:not(.xtb-app-page):not(.xtb-chat-page) main section > div:has(ul) > div:has(ul) > div:has(ul) {
        width: 100% !important;
        max-width: 100% !important;
      }
      html:not(.xtb-app-page):not(.xtb-chat-page) main > div > div,
      html:not(.xtb-app-page):not(.xtb-chat-page) main section,
      html:not(.xtb-app-page):not(.xtb-chat-page) main header,
      html:not(.xtb-app-page):not(.xtb-chat-page) main ul,
      html:not(.xtb-app-page):not(.xtb-chat-page) main li,
      html:not(.xtb-app-page):not(.xtb-chat-page) main article {
        max-width: 100% !important;
      }
    }
  `);

  // 精简右侧栏（桌面宽屏断点 >= 1020px；搜索页保留筛选器；展开放行 typeahead）
  if (s.hideRightSidebar) {
    const HIDE_SB_PREFIX = 'html:not(.xtb-app-page):not(.xtb-chat-page):not(.xtb-search-page)';
    css.push(`
      @media (min-width: 1020px) {
        ${HIDE_SB_PREFIX} div:has(> main) {
          display: flex !important;
          justify-content: center !important;
          width: 100% !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} section,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} nav,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} > div > div:not(:has(form[role="search"], [role="listbox"], [data-testid^="typeahead"])),
        ${HIDE_SB_PREFIX} ${SB}:not(:has(form[role="search"])),
        ${HIDE_SB_PREFIX} ${SB} section:not(:has(form[role="search"], [role="listbox"], [data-testid^="typeahead"])),
        ${HIDE_SB_PREFIX} ${SB} aside,
        ${HIDE_SB_PREFIX} ${SB} nav,
        ${HIDE_SB_PREFIX} ${SB} :is(div, section, aside, nav):has(form[role="search"]):not(form[role="search"]):not(form[role="search"] *) > *:not(:has(form[role="search"], [role="listbox"], [data-testid^="typeahead"])):not(form[role="search"]):not([role="listbox"]):not([data-testid^="typeahead"]) {
          display: none !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE},
        ${HIDE_SB_PREFIX} ${SB}:has(form[role="search"]) {
          display: block !important;
          position: fixed !important;
          right: 20px !important; left: auto !important; top: 9px !important;
          width: ${SEARCH_NARROW}px !important; min-width: 0 !important; max-width: calc(100vw - 40px) !important;
          height: 40px !important; min-height: 40px !important;
          margin: 0 !important; padding: 0 !important;
          overflow: visible !important; pointer-events: none !important; z-index: ${FIXED_NAV_Z} !important;
          background: transparent !important; border: none !important; box-shadow: none !important;
          transition: width 0.22s cubic-bezier(.2, .8, .2, 1) 0.12s !important;
        }
        html:has([role="dialog"][aria-modal="true"]:not(.xtb-modal), .xtb-overlay.is-open) ${TOP_ASIDE},
        html:has([role="dialog"][aria-modal="true"]:not(.xtb-modal), .xtb-overlay.is-open) ${SB},
        html:has([role="dialog"]:not(.xtb-modal) a[href^="/settings"]) ${TOP_ASIDE} {
          opacity: 0 !important;
          visibility: hidden !important;
          pointer-events: none !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE}:focus-within,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE}:has(form[role="search"] input:not(:placeholder-shown)),
        ${HIDE_SB_PREFIX} ${SB}:has(form[role="search"]):focus-within,
        ${HIDE_SB_PREFIX} ${SB}:has(form[role="search"] input:not(:placeholder-shown)) {
          width: min(${SEARCH_WIDE}px, calc(100vw - 40px)) !important;
          max-width: calc(100vw - 40px) !important;
          transition-delay: 0s !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} > div,
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} > div > div:has(form[role="search"]),
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} div:has(form[role="search"]),
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"],
        ${HIDE_SB_PREFIX} ${SB} div:has(form[role="search"]),
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] {
          display: block !important;
          width: 100% !important; min-width: 0 !important; max-width: 100% !important;
          height: auto !important; min-height: 38px !important;
          margin: 0 !important; padding: 0 !important;
          position: relative !important; top: auto !important; bottom: auto !important; left: auto !important; right: auto !important;
          transform: none !important; box-sizing: border-box !important;
          visibility: visible !important; opacity: 1 !important; pointer-events: auto !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"] *,
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] * {
          min-width: 0 !important; max-width: 100% !important;
        }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"],
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] { height: 38px !important; }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} form[role="search"] input,
        ${HIDE_SB_PREFIX} ${SB} form[role="search"] input { font-size: 13px !important; }
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} [role="listbox"],
        ${HIDE_SB_PREFIX} ${TOP_ASIDE} [data-testid^="typeahead"],
        ${HIDE_SB_PREFIX} ${SB} [role="listbox"],
        ${HIDE_SB_PREFIX} ${SB} [data-testid^="typeahead"] {
          pointer-events: auto !important;
          max-width: calc(100vw - 40px) !important;
        }
      }
    `);
  }

  // 设置页紧凑双栏（断点 >= 900px + 全局主题变量分割线）
  if (s.compactSettings) {
    css.push(`
      @media (min-width: 900px) {
        html.xtb-settings-page .${TAG_ROW} {
          justify-content: center !important;
          gap: 0 !important;
          column-gap: 0 !important;
        }
        html.xtb-settings-page .${TAG_LIST} {
          flex: 0 0 ${lw}px !important;
          width: ${lw}px !important;
          min-width: ${lw}px !important;
          max-width: ${lw}px !important;
          margin: 0 !important;
          border-right: 1px solid var(--xtb-line, rgba(113, 118, 123, .35)) !important;
        }
        html.xtb-settings-page .${TAG_LIST} > div,
        html.xtb-settings-page .${TAG_LIST} section {
          max-width: 100% !important;
        }
        html.xtb-settings-page .${TAG_DETAIL} {
          flex: 0 1 ${dw}px !important;
          width: ${dw}px !important;
          min-width: 0 !important;
          max-width: ${dw}px !important;
          margin: 0 !important;
        }
        html.xtb-settings-page .${TAG_ROW} > * { min-width: 240px !important; }
        html.xtb-settings-page .${TAG_ROW} > .${TAG_DETAIL} { min-width: 0 !important; }
      }
    `);
  }

  // 推文主操作栏拉宽（仅限定含 reply/like/unlike 的主底栏，不拉散投票与卡片按钮组）
  css.push(`
    article div[role="group"]:has([data-testid="reply"], [data-testid="like"], [data-testid="unlike"]) {
      max-width: 100% !important;
      width: 100% !important;
      justify-content: space-between !important;
    }
    article div[role="group"]:has([data-testid="reply"], [data-testid="like"], [data-testid="unlike"]) > div {
      max-width: none !important;
    }
  `);

  if (s.hideTopicsSuggestions) {
    css.push(`
      html:not(.xtb-userlist-page):not(.xtb-search-page) [data-testid="TopicsModule"] {
        display: none !important;
      }
      html:not(.xtb-chat-page):not(.xtb-userlist-page):not(.xtb-search-page) [data-testid="sidebarColumn"]:not(#layers *) article:has([data-testid="UserCell"]),
      html:not(.xtb-chat-page):not(.xtb-userlist-page):not(.xtb-search-page) [data-testid="primaryColumn"]:not(#layers *) article:has([data-testid="UserCell"]):not(:has([data-testid="tweetText"])):not(:has(time)) {
        display: none !important;
      }
    `);
  }

  if (s.hideViewCount) {
    css.push(`
      article [role="group"]:not(:has([role="dialog"], [aria-modal="true"])) > div:has(a[href*="/analytics"]),
      article [role="group"] a[href*="/analytics"] {
        display: none !important;
      }
    `);
  }

  if (s.hideGrok) {
    css.push(`
      html:not(.xtb-grok-page) a[href="/i/grok"],
      html:not(.xtb-grok-page) [data-testid="GrokDrawer"],
      html:not(.xtb-grok-page) [aria-label="Grok"]:not([data-testid*="follow"]):not([data-testid="UserCell"] *),
      html:not(.xtb-grok-page) button[aria-label*="Grok"]:not([data-testid*="follow"]):not([data-testid="UserCell"] *):not([aria-label*="Follow" i]):not([aria-label*="关注"]):not([aria-label*="追蹤"]) {
        display: none !important;
      }
    `);
  }

  if (s.hidePremium) {
    css.push(`
      ${NAV_SCOPE} a:not(.xtb-nav)[href*="premium_sign_up"],
      ${NAV_SCOPE} a:not(.xtb-nav)[href^="/i/premium"],
      ${NAV_SCOPE} a:not(.xtb-nav)[href^="/premium"] {
        display: none !important;
      }
    `);
  }
  if (s.hideCalls) {
    css.push(`${NAV_SCOPE} a:not(.xtb-nav)[href^="/i/call"] { display: none !important; }`);
  }
  if (s.hideCreatorStudio) {
    css.push(`${NAV_SCOPE} a:not(.xtb-nav)[href*="/creators"] { display: none !important; }`);
  }

  // JS 兜底隐藏导航项使用属性选择器，绝不写入行内 style，且绝不误隐藏 .xtb-nav
  css.push(`[${NAV_HIDE_ATTR}]:not(.xtb-nav) { display: none !important; }`);

  return css.join('\n');
}

export function createMinimalModule() {
  let enabled = resolveMinimalEnabled(storage);
  let settings = loadMinimalSettings(storage.get(STORAGE_KEYS.MINIMAL_SETTINGS, null));
  let lastTagged = null;
  let observer = null;
  let unsubRouter = null;
  let scheduledRaf = 0;
  let resizeRaf = 0;
  let settingsModalRaf = 0;
  let ownPaneNodes = [];

  // 签名缓存防 React 虚拟列表复用误判：缓存值为 "<0|1>:<sig>"
  const promotedSigCache = new WeakMap();

  function saveSettings() {
    storage.setJson(STORAGE_KEYS.MINIMAL_SETTINGS, settings);
  }

  function applyCSS() {
    injectStyle(STYLE_ID, enabled ? buildMinimalCss(settings) : '');
  }

  function stripTagClasses(el) {
    if (!el || !el.classList) return;
    el.classList.remove(TAG_ROW, TAG_LIST, TAG_DETAIL);
  }

  function clearSettingsTags() {
    if (typeof document === 'undefined') return;
    const list = document.querySelectorAll(`.${TAG_ROW}, .${TAG_LIST}, .${TAG_DETAIL}`);
    for (let i = 0; i < list.length; i++) stripTagClasses(list[i]);
    if (lastTagged) {
      stripTagClasses(lastTagged.row);
      stripTagClasses(lastTagged.list);
      stripTagClasses(lastTagged.detail);
      lastTagged = null;
    }
  }

  function findVisibleSettingsAnchor(main) {
    const links = main.querySelectorAll('a[href^="/settings"]');
    const n = Math.min(links.length, 40);
    for (let i = 0; i < n; i++) {
      const a = links[i];
      if (!a.isConnected) continue;
      const r = a.getBoundingClientRect();
      if (r.width > 2 && r.height > 2) return a;
    }
    return null;
  }

  function findSettingsRow(main, anchor) {
    const mainRect = main.getBoundingClientRect();
    const mainW = mainRect.width || window.innerWidth;

    let row = anchor.parentElement;
    for (let depth = 0; row && row !== main && depth < 16; depth++, row = row.parentElement) {
      const kids = row.children;
      if (kids.length < 2 || kids.length > 4) continue;

      const cs = window.getComputedStyle(row);
      if (cs.display !== 'flex' || cs.flexDirection !== 'row') continue;

      const rr = row.getBoundingClientRect();
      if (rr.width < 720 || rr.height < 240) continue;
      if (rr.width < mainW * 0.55) continue;

      let first = null;
      let second = null;
      for (let i = 0; i < kids.length; i++) {
        const rk = kids[i].getBoundingClientRect();
        if (rk.width < 200 || rk.height < 120) continue;
        if (!first) first = kids[i];
        else { second = kids[i]; break; }
      }
      if (!first || !second) continue;

      let list = null;
      let detail = null;
      if (first.contains(anchor)) { list = first; detail = second; }
      else if (second.contains(anchor)) { list = second; detail = first; }
      else continue;

      if (list.querySelectorAll('a[href^="/settings"]').length < 3) continue;
      if (Math.abs(first.getBoundingClientRect().top - second.getBoundingClientRect().top) > 160) continue;

      return { row, list, detail };
    }
    return null;
  }

  function applySettingsTags(found) {
    if (
      found.row.classList.contains(TAG_ROW) &&
      found.list.classList.contains(TAG_LIST) &&
      found.detail.classList.contains(TAG_DETAIL)
    ) {
      lastTagged = found;
      return;
    }
    clearSettingsTags();
    found.row.classList.add(TAG_ROW);
    found.list.classList.add(TAG_LIST);
    found.detail.classList.add(TAG_DETAIL);
    lastTagged = found;
  }

  function tagSettingsLayout() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const root = document.documentElement;
    const active = enabled && settings.compactSettings &&
      window.innerWidth >= 900 &&
      root && root.classList.contains('xtb-settings-page');
    if (!active) {
      clearSettingsTags();
      return;
    }

    const main = document.querySelector('main, main[role="main"]');
    if (!main) return;

    if (
      lastTagged && lastTagged.row && lastTagged.row.isConnected &&
      lastTagged.list && lastTagged.list.isConnected &&
      lastTagged.detail && lastTagged.detail.isConnected &&
      lastTagged.row.classList.contains(TAG_ROW) &&
      lastTagged.list.classList.contains(TAG_LIST) &&
      lastTagged.detail.classList.contains(TAG_DETAIL)
    ) {
      const rr = lastTagged.row.getBoundingClientRect();
      if (rr.width >= 720 && rr.height >= 200 && lastTagged.list.querySelector('a[href^="/settings"]')) {
        return;
      }
    }

    if (lastTagged && lastTagged.row && lastTagged.row.isConnected && lastTagged.row.classList.contains(TAG_ROW)) {
      const row = lastTagged.row;
      const rr = row.getBoundingClientRect();
      if (rr.width >= 720) {
        const kids = row.children;
        if (kids.length >= 2) {
          let listEl = null;
          let detailEl = null;
          for (let i = 0; i < kids.length; i++) {
            const k = kids[i];
            const rk = k.getBoundingClientRect();
            if (rk.width <= 0 && rk.height <= 0) continue;
            if (k.querySelector('a[href^="/settings"]')) listEl = listEl || k;
            else detailEl = detailEl || k;
          }
          if (listEl && detailEl && listEl !== detailEl) {
            for (let i = 0; i < kids.length; i++) {
              kids[i].classList.remove(TAG_LIST, TAG_DETAIL);
            }
            listEl.classList.add(TAG_LIST);
            detailEl.classList.add(TAG_DETAIL);
            lastTagged = { row, list: listEl, detail: detailEl };
            return;
          }
        }
      }
    }

    const anchor = findVisibleSettingsAnchor(main);
    if (!anchor) {
      clearSettingsTags();
      return;
    }

    const found = findSettingsRow(main, anchor);
    if (found) applySettingsTags(found);
    else clearSettingsTags();
  }

  function hasXchatEmbed() {
    if (typeof document === 'undefined' || !document.body) return false;
    const embed = document.querySelector('main [data-testid="xchatEmbedRoot"]');
    if (!embed || embed.closest('#layers, [role="dialog"]')) return false;
    const r = embed.getBoundingClientRect();
    return r.width > 400 && r.height > 300;
  }

  function clearHtmlStateClasses() {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.classList.remove(...HTML_STATE_CLASSES);
  }

  function cancelSettingsModalRaf() {
    if (settingsModalRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(settingsModalRaf);
    }
    settingsModalRaf = 0;
  }

  function syncPageType(opts = {}) {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const root = document.documentElement;
    if (!root) return;

    if (!enabled) {
      cancelSettingsModalRaf();
      clearHtmlStateClasses();
      clearSettingsTags();
      return;
    }

    const route = classifyRoute(window.location.pathname, window.location.search);
    const hasBody = Boolean(document.body);
    const isSettingsModal = route.isSettings && hasBody &&
      Boolean(document.querySelector('[role="dialog"] a[href^="/settings"]'));
    const isChat = (route.isChatPath || hasXchatEmbed()) && Boolean(settings.chatNative);

    let isApp = route.isSettings && !isSettingsModal;
    // /settings 模态切换若 primaryColumn 仍在且弹窗尚未稳定，延迟 1 帧确认再挂 xtb-app-page
    if (
      isApp && !opts.fromDeferred && !root.classList.contains('xtb-app-page') &&
      hasBody && document.querySelector('[data-testid="primaryColumn"]') &&
      typeof requestAnimationFrame === 'function'
    ) {
      isApp = false;
      if (!settingsModalRaf) {
        settingsModalRaf = requestAnimationFrame(() => {
          settingsModalRaf = 0;
          syncPageType({ fromDeferred: true });
        });
      }
    } else if (!route.isSettings || isSettingsModal) {
      cancelSettingsModalRaf();
    }

    const sbCollapsed = Boolean(settings.hideRightSidebar) && !isApp && !isChat && !route.isSearch;

    root.classList.toggle('xtb-app-page', isApp);
    root.classList.toggle('xtb-settings-page', isApp);
    root.classList.toggle('xtb-grok-page', route.isGrok);
    root.classList.toggle('xtb-chat-page', isChat);
    root.classList.toggle('xtb-search-page', route.isSearch);
    root.classList.toggle('xtb-userlist-page', route.isUserList);
    root.classList.toggle('xtb-sb-collapsed', sbCollapsed);

    if (hasBody) tagSettingsLayout();
  }

  function computeArticleSignature(article) {
    const statusHref = article.querySelector('a[href*="/status/"]')?.getAttribute('href') || '';
    const userHref = article.querySelector('[data-testid="User-Name"] a[href^="/"]')?.getAttribute('href') || '';
    const paidHref = article.querySelector('a[href*="twclid="], a[href*="utm_medium=paid"]')?.getAttribute('href') || '';
    const textHead = (article.querySelector('[data-testid="tweetText"]')?.textContent || '').slice(0, 32);
    const spanCount = typeof article.getElementsByTagName === 'function'
      ? article.getElementsByTagName('span').length
      : 0;
    return `${statusHref}|${userHref}|${paidHref}|${spanCount}|${textHead}`;
  }

  function isPromoted(article) {
    const paidLinks = article.querySelectorAll('a[href*="twclid="], a[href*="utm_medium=paid"]');
    for (let i = 0; i < paidLinks.length; i++) {
      const a = paidLinks[i];
      if (a.closest('article') !== article) continue;
      if (a.closest('[data-testid="tweetText"], [data-testid="card.wrapper"], div[dir="auto"]:not(a *)')) continue;
      return true;
    }

    const nodes = article.querySelectorAll('span, a, div');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.childElementCount) continue;
      if (el.closest('article') !== article) continue;
      if (el.closest('[data-testid="User-Name"], [data-testid="tweetText"], [data-testid="card.wrapper"], div[dir="auto"]:not(a *), [role="group"]')) continue;
      const txt = (el.textContent || '').trim();
      if (!txt) continue;
      if (AD_LABELS.has(txt) || AD_PHRASE_RE.test(txt)) return true;
    }
    return false;
  }

  function restoreClass(className) {
    if (typeof document === 'undefined') return;
    document.querySelectorAll(`.${className}`).forEach((el) => {
      el.classList.remove(className);
    });
  }

  function removePromoted() {
    if (typeof document === 'undefined' || !document.body) return;
    const activeAdContainers = new Set();
    const articles = document.querySelectorAll('article:not(article article)');
    for (let i = 0; i < articles.length; i++) {
      const article = articles[i];
      const container = resolveTweetContainer(article);
      if (!container) continue;

      const sig = computeArticleSignature(article);
      const cached = promotedSigCache.get(article);
      let promoted;
      if (cached && cached.slice(2) === sig) {
        promoted = cached[0] === '1';
      } else {
        promoted = isPromoted(article);
        promotedSigCache.set(article, `${promoted ? '1' : '0'}:${sig}`);
      }

      if (promoted) {
        activeAdContainers.add(container);
        container.classList.add('xtb-hide-ad');
      } else {
        container.classList.remove('xtb-hide-ad');
      }
    }

    document.querySelectorAll('.xtb-hide-ad').forEach((el) => {
      if (!activeAdContainers.has(el)) {
        el.classList.remove('xtb-hide-ad');
      }
    });
  }

  function removeTopics() {
    if (typeof document === 'undefined' || !document.body) return;
    const root = document.documentElement;
    if (root && (root.classList.contains('xtb-userlist-page') || root.classList.contains('xtb-search-page'))) {
      restoreClass('xtb-hide-topic');
      return;
    }

    const activeTopicWraps = new Set();

    document.querySelectorAll('[data-testid="TopicsModule"]').forEach((el) => {
      const wrap = el.closest('[data-testid="cellInnerDiv"]') || el.closest('article') || el.parentElement;
      if (wrap) {
        activeTopicWraps.add(wrap);
        wrap.classList.add('xtb-hide-topic');
      }
    });

    document.querySelectorAll('main ul > li').forEach((li) => {
      if (li.querySelector('article')) return;
      const headings = li.querySelectorAll('h1, h2, h3, [role="heading"]');
      for (let i = 0; i < headings.length; i++) {
        const txt = (headings[i].textContent || '').trim();
        if (TOPIC_HEADING_RE.test(txt)) {
          const target = li.firstElementChild || li;
          activeTopicWraps.add(target);
          target.classList.add('xtb-hide-topic');
          break;
        }
      }
    });

    document.querySelectorAll('.xtb-hide-topic').forEach((el) => {
      if (!activeTopicWraps.has(el)) {
        el.classList.remove('xtb-hide-topic');
      }
    });
  }

  function restoreNavHide(tag) {
    if (typeof document === 'undefined') return;
    const sel = tag ? `[${NAV_HIDE_ATTR}="${tag}"]` : `[${NAV_HIDE_ATTR}]`;
    document.querySelectorAll(sel).forEach((el) => {
      el.removeAttribute(NAV_HIDE_ATTR);
    });
  }

  function runNavHides() {
    if (typeof document === 'undefined' || !document.body) return;
    const links = document.querySelectorAll('nav a, header[role="banner"] a');
    for (const key of Object.keys(NAV_RULES)) {
      const r = NAV_RULES[key];
      if (!enabled || !settings[key]) {
        restoreNavHide(r.tag);
        continue;
      }
      for (let i = 0; i < links.length; i++) {
        const a = links[i];
        if (a.classList?.contains('xtb-nav')) continue;
        if (a.closest?.('.xtb-nav, main nav, [role="dialog"], .xtb-settings-list')) continue;
        const label = (a.getAttribute('aria-label') || a.textContent || '').trim();
        const href = a.getAttribute('href') || '';
        if (r.label.test(label) || r.href.test(href)) {
          a.setAttribute(NAV_HIDE_ATTR, r.tag);
        }
      }
    }
  }

  function runHides() {
    if (!enabled) return;
    if (settings.hidePromotedPosts) removePromoted();
    if (settings.hideTopicsSuggestions) removeTopics();
    runNavHides();
  }

  function scheduleMutationWork() {
    if (!enabled || scheduledRaf || typeof requestAnimationFrame !== 'function') return;
    scheduledRaf = requestAnimationFrame(() => {
      scheduledRaf = 0;
      if (!enabled) return;
      syncPageType();
      runHides();
    });
  }

  function startObserver() {
    if (observer || typeof document === 'undefined' || !document.body || typeof MutationObserver !== 'function') return;
    observer = new MutationObserver(scheduleMutationWork);
    observer.observe(document.body, { childList: true, subtree: true });
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (scheduledRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(scheduledRaf);
    }
    scheduledRaf = 0;
  }

  function onResize() {
    if (!enabled || resizeRaf || typeof requestAnimationFrame !== 'function') return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (!enabled) return;
      tagSettingsLayout();
    });
  }

  function onRouteChange() {
    if (!enabled) return;
    syncPageType();
    runHides();
  }

  function onSetting(key, v) {
    settings[key] = key === 'timelineWidth' ? normalizeTimelineWidth(v) : Boolean(v);
    saveSettings();
    if (!enabled) return;

    applyCSS();
    syncPageType();
    if (key === 'hidePromotedPosts') {
      if (settings.hidePromotedPosts) removePromoted();
      else restoreClass('xtb-hide-ad');
    }
    if (key === 'hideTopicsSuggestions') {
      if (settings.hideTopicsSuggestions) removeTopics();
      else restoreClass('xtb-hide-topic');
    }
    if (NAV_RULES[key]) runNavHides();
    if (key === 'compactSettings') {
      if (settings.compactSettings) tagSettingsLayout();
      else clearSettingsTags();
    }
  }

  function addSwitch(section, key, label, hint) {
    return buildSwitchRow(section, {
      label,
      hint,
      checked: Boolean(settings[key]),
      onChange: (v) => onSetting(key, v)
    });
  }

  function clearOwnPaneNodes() {
    for (let i = 0; i < ownPaneNodes.length; i++) {
      const node = ownPaneNodes[i];
      if (node && typeof node.remove === 'function') {
        node.remove();
      } else if (node && node.parentNode && typeof node.parentNode.removeChild === 'function') {
        node.parentNode.removeChild(node);
      }
    }
    ownPaneNodes = [];
  }

  function buildPane(paneBody) {
    if (!paneBody) return;
    clearOwnPaneNodes();

    const widthSec = buildSection(paneBody);
    buildSegmentedRow(widthSec, {
      label: L('时间线宽度', 'Timeline width'),
      hint: L('单位 px，窄屏自动回落', 'In px, falls back automatically on narrow screens'),
      value: normalizeTimelineWidth(settings.timelineWidth),
      options: ALLOWED_WIDTHS.map((w) => ({ label: String(w), value: w })),
      onChange: (w) => onSetting('timelineWidth', w)
    });

    const layoutSec = buildSection(paneBody, L('布局与侧栏', 'Layout & Sidebars'));
    addSwitch(
      layoutSec,
      'iconOnlyNav',
      L('精简图标侧栏', 'Icon-only left sidebar'),
      L('左侧栏仅保留图标与头像', 'Show only icons and avatar in the left sidebar')
    );
    addSwitch(
      layoutSec,
      'hideRightSidebar',
      L('隐藏右侧趋势栏', 'Hide right sidebar'),
      L('保留搜索框，聚焦时展开', 'Keep search box, expands on focus')
    );
    addSwitch(
      layoutSec,
      'compactSettings',
      L('设置页紧凑双栏', 'Compact settings layout'),
      L('收拢设置列表与详情间距', 'Tighten spacing between settings list and details')
    );
    addSwitch(
      layoutSec,
      'chatNative',
      L('私信页保持原生双栏', 'Keep native Messages layout'),
      L('聊天与私信页不套用时间线宽度', 'Skip timeline width override on Messages pages')
    );

    const clutterSec = buildSection(paneBody, L('隐藏内容', 'Hide Clutter'));
    addSwitch(clutterSec, 'hidePromotedPosts', L('推广帖子', 'Promoted posts'));
    addSwitch(clutterSec, 'hideTopicsSuggestions', L('话题与推荐关注', 'Topics & who to follow'));
    addSwitch(clutterSec, 'hideGrok', L('Grok 入口', 'Grok entries'));
    addSwitch(clutterSec, 'hidePremium', L('Premium 入口', 'Premium entry'));
    addSwitch(clutterSec, 'hideCreatorStudio', L('创作者工作室', 'Creator Studio'));
    addSwitch(clutterSec, 'hideViewCount', L('帖子浏览量', 'Post view counts'));
    addSwitch(clutterSec, 'hideCalls', L('语音与视频呼叫', 'Audio & video calls'));

    ownPaneNodes.push(widthSec, layoutSec, clutterSec);
  }

  function setEnabled(v) {
    enabled = Boolean(v);
    storage.set(STORAGE_KEYS.MINIMAL_ENABLED, enabled ? '1' : '0');
    if (enabled) ensureHideStyles();
    applyCSS();
    syncPageType();
    if (enabled) {
      startObserver();
      runHides();
    } else {
      stopObserver();
      restoreClass('xtb-hide-ad');
      restoreClass('xtb-hide-topic');
      restoreNavHide();
      clearSettingsTags();
    }
  }

  function initEarly() {
    applyCSS();
    if (enabled) syncPageType();
  }

  function init() {
    ensureHideStyles();
    applyCSS();
    syncPageType();
    if (!unsubRouter) {
      unsubRouter = router.onChange(onRouteChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', onResize, { passive: true });
    }
    if (enabled) {
      startObserver();
      runHides();
    }
  }

  function tick() {
    if (!enabled) return;
    syncPageType();
  }

  function destroy() {
    stopObserver();
    cancelSettingsModalRaf();
    if (resizeRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(resizeRaf);
      resizeRaf = 0;
    }
    if (unsubRouter) {
      unsubRouter();
      unsubRouter = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', onResize);
    }
    clearOwnPaneNodes();
    clearHtmlStateClasses();
    clearSettingsTags();
    restoreClass('xtb-hide-ad');
    restoreClass('xtb-hide-topic');
    restoreNavHide();
    injectStyle(STYLE_ID, '');
  }

  return {
    id: 'minimal',
    get name() {
      return L('极简布局', 'Minimal Layout');
    },
    get desc() {
      return L('收起推广和杂项入口，让时间线更宽更安静。', 'Hide clutter and widen your timeline for calmer reading.');
    },
    icon: 'minimal',
    isEnabled: () => enabled,
    setEnabled,
    initEarly,
    init,
    tick,
    buildPane,
    destroy,
    getTimelineWidth: () => normalizeTimelineWidth(settings.timelineWidth)
  };
}
