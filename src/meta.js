export function buildUserScriptBanner(version) {
  return [
    '// ==UserScript==',
    '// @name               Xtoolbox',
    '// @name:zh-CN         Xtoolbox · X 阅读与效率工具箱',
    '// @namespace          https://github.com/kk-cao/Xtoolbox',
    `// @version            ${version}`,
    '// @description        Download videos, GIFs and original photos from X (Twitter). Includes a minimal layout, compact media, image viewer, keyword filter with WebDAV sync and author origin badges.',
    '// @description:zh-CN  从 X (Twitter) 下载视频、动图和原图，支持选择清晰度与 ZIP 打包。另含极简布局、媒体压缩、看图增强、关键词屏蔽（支持 WebDAV 云同步）和作者归属地。',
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
