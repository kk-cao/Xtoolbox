export function buildUserScriptBanner(version) {
  return [
    '// ==UserScript==',
    '// @name               Xtoolbox',
    '// @name:zh-CN         Xtoolbox · X 阅读与效率工具箱',
    '// @namespace          https://github.com/kk-cao/Xtoolbox',
    `// @version            ${version}`,
    '// @description        Minimal layout, compact media, enhanced image viewer, local keyword filter (WebDAV sync), and inline author origin badges for X (Twitter).',
    '// @description:zh-CN  为 X (Twitter) 打造的轻量效率工具箱：极简布局、媒体压缩、看图增强、本地关键词屏蔽（支持 WebDAV 云同步）与时间线作者归属地显示，原生融入左侧导航栏与 Alt+X 控制中心。',
    '// @author             kk-cao',
    '// @license            MIT',
    '// @homepageURL        https://github.com/kk-cao/Xtoolbox',
    '// @supportURL         https://github.com/kk-cao/Xtoolbox/issues',
    '// @downloadURL        https://github.com/kk-cao/Xtoolbox/releases/latest/download/xtoolbox.user.js',
    '// @updateURL          https://github.com/kk-cao/Xtoolbox/releases/latest/download/xtoolbox.meta.js',
    '// @match              https://x.com/*',
    '// @match              https://twitter.com/*',
    '// @run-at             document-start',
    '// @noframes',
    '// @connect            *',
    '// @grant              GM_xmlhttpRequest',
    '// @grant              GM_getValue',
    '// @grant              GM_setValue',
    '// @grant              GM_deleteValue',
    '// @grant              unsafeWindow',
    '// ==/UserScript=='
  ].join('\n');
}
