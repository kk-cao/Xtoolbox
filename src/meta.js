export function buildUserScriptBanner(version) {
  return [
    '// ==UserScript==',
    '// @name         X 轻净工具箱 · 极简布局 / 媒体压缩 / 看图增强 / 屏蔽 [测试版]',
    '// @name:en      X Neat · Minimal UI, Compact Media, Image Viewer & Filter [Beta]',
    '// @namespace    https://greasyfork.org/en/users/1551895-piliplan',
    `// @version      ${version}`,
    '// @description  低调的 X (Twitter) 清理与增强工具箱：整合极简界面、压缩时间线媒体（含文章封面与多视频轮播）、大图看图增强（滚轮缩放/拖拽/旋转）与本地关键词屏蔽。界面随浏览器语言自动切换中/英文。仅在你主动配置 WebDAV 云备份时才会发起网络请求，无任何数据收集。',
    '// @description:en  A lightweight, low-key cleanup & enhancement toolkit for X (Twitter): Minimal UI, Compact Media (including X Articles & carousels), Image Viewer (zoom/drag/rotate), and local Keyword Filter in one floating hub. Network requests are only made if you configure WebDAV sync.',
    '// @author       kk-cao (forked from PILIPLAN)',
    '// @match        https://x.com/*',
    '// @match        https://twitter.com/*',
    '// @run-at       document-start',
    '// @noframes',
    '// @grant        GM_xmlhttpRequest',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    '// @grant        GM_deleteValue',
    '// @grant        unsafeWindow',
    '// @connect      *',
    '// @license      MIT',
    '// ==/UserScript=='
  ].join('\n');
}
