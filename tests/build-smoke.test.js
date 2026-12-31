import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildShortMediaCss } from '../src/modules/short-media/index.js';
import { buildMinimalCss, loadMinimalSettings } from '../src/modules/minimal/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const distDir = path.join(rootDir, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

function walkFiles(dir, predicate, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, predicate, acc);
    } else if (predicate(full)) {
      acc.push(full);
    }
  }
  return acc;
}

function assertCleanCss(css, label) {
  let depth = 0;
  let quote = null;
  let inComment = false;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }
    if (quote) {
      if (ch === '\\') {
        i++;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      assert.ok(depth >= 0, `${label}: unmatched closing brace at index ${i}`);
    }
  }

  assert.equal(inComment, false, `${label}: unclosed CSS comment`);
  assert.equal(depth, 0, `${label}: unbalanced CSS braces (remaining depth=${depth})`);
  assert.equal(/transition\s*:\s*all\b/i.test(css), false, `${label}: forbidden "transition: all"`);
}

function stripJsComments(source) {
  let out = '';
  let i = 0;
  let state = 'code';

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === 'line') {
      if (ch === '\n') {
        state = 'code';
        out += '\n';
      }
      i++;
      continue;
    }
    if (state === 'block') {
      if (ch === '*' && next === '/') {
        state = 'code';
        i += 2;
      } else {
        if (ch === '\n') out += '\n';
        i++;
      }
      continue;
    }
    if (state === 'single' || state === 'double' || state === 'template') {
      out += ch;
      if (ch === '\\' && i + 1 < source.length) {
        out += next;
        i += 2;
        continue;
      }
      if (
        (state === 'single' && ch === "'") ||
        (state === 'double' && ch === '"') ||
        (state === 'template' && ch === '`')
      ) {
        state = 'code';
      }
      i++;
      continue;
    }

    if (ch === '/' && next === '/') {
      state = 'line';
      i += 2;
      continue;
    }
    if (ch === '/' && next === '*') {
      state = 'block';
      i += 2;
      continue;
    }
    if (ch === "'") state = 'single';
    else if (ch === '"') state = 'double';
    else if (ch === '`') state = 'template';
    out += ch;
    i++;
  }
  return out;
}

test('smoke 1: dist/xtoolbox.user.js header & bundle meet clean Xtoolbox contract', () => {
  const userJs = fs.readFileSync(path.join(distDir, 'xtoolbox.user.js'), 'utf8');
  assert.ok(userJs.startsWith('// ==UserScript==\n'), 'first line must be // ==UserScript==');

  const endMarker = '// ==/UserScript==\n';
  const endIdx = userJs.indexOf(endMarker);
  assert.ok(endIdx > 0, 'missing // ==/UserScript== terminator');
  const header = userJs.slice(0, endIdx + endMarker.length);

  assert.match(header, /^\/\/ @name\s+Xtoolbox$/m);
  assert.match(header, new RegExp(`^// @version\\s+${pkg.version.replace(/\./g, '\\.')}$`, 'm'));
  assert.match(header, /^\/\/ @homepageURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox$/m);
  assert.match(header, /^\/\/ @supportURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox\/issues$/m);
  assert.match(
    header,
    /^\/\/ @downloadURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox\/releases\/latest\/download\/xtoolbox\.user\.js$/m
  );
  assert.match(
    header,
    /^\/\/ @updateURL\s+https:\/\/github\.com\/kk-cao\/Xtoolbox\/releases\/latest\/download\/xtoolbox\.meta\.js$/m
  );
  assert.match(header, /^\/\/ @match\s+https:\/\/x\.com\/\*$/m);
  assert.match(header, /^\/\/ @match\s+https:\/\/twitter\.com\/\*$/m);
  assert.match(header, /^\/\/ @noframes$/m);
  assert.match(header, /^\/\/ @run-at\s+document-start$/m);
  assert.match(header, /^\/\/ @connect\s+\*$/m);
  assert.doesNotMatch(header, /^\/\/ @(require|resource)\s+/m, 'download functionality must work without remote libraries');
  assert.ok(userJs.includes('Copyright (c) 2017 Matt DesLauriers'), 'retain the bundled gifenc license');
  assert.ok(userJs.includes('xtb-dl-dialog') && userJs.includes('application/zip'), 'include the media picker and ZIP writer');

  for (const grant of ['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue', 'GM_deleteValue', 'unsafeWindow']) {
    assert.match(header, new RegExp(`^// @grant\\s+${grant}$`, 'm'), `missing @grant ${grant}`);
  }

  for (const forbidden of [
    'X Neat',
    '轻净',
    'greasyfork',
    '560078',
    '__xToolkit',
    '__xShortMedia'
  ]) {
    assert.equal(userJs.includes(forbidden), false, `bundle must not contain "${forbidden}"`);
  }
});

test('smoke 2: dist/xtoolbox.meta.js matches user.js header byte-for-byte and package version', () => {
  const userJs = fs.readFileSync(path.join(distDir, 'xtoolbox.user.js'), 'utf8');
  const metaJs = fs.readFileSync(path.join(distDir, 'xtoolbox.meta.js'), 'utf8');

  assert.equal(userJs.slice(0, metaJs.length), metaJs);
  const verMatch = metaJs.match(/^\/\/ @version\s+(\S+)$/m);
  assert.ok(verMatch, 'missing @version in meta.js');
  assert.equal(verMatch[1], pkg.version);
});

test('smoke 3: bundle body is valid readable non-minified IIFE with no top-level ESM syntax', () => {
  const userJs = fs.readFileSync(path.join(distDir, 'xtoolbox.user.js'), 'utf8');
  const metaJs = fs.readFileSync(path.join(distDir, 'xtoolbox.meta.js'), 'utf8');
  const body = userJs.slice(metaJs.length);

  assert.doesNotThrow(() => new Function(body), 'bundle body must parse cleanly');
  assert.equal(/^(?:import|export)\s/m.test(body), false, 'bundle must not contain top-level import/export');

  const lines = body.split('\n');
  assert.ok(lines.length > 500, `expected readable multi-line bundle (>500 lines), got ${lines.length}`);
  const maxLineLen = lines.reduce((max, line) => Math.max(max, line.length), 0);
  assert.ok(maxLineLen <= 4000, `unexpected minified-like long line (${maxLineLen} chars)`);
});

test('smoke 4: tokens.css.js and dynamic CSS builders have balanced braces and no transition: all', async () => {
  const cssFiles = walkFiles(srcDir, (p) => p.endsWith('.css.js'));
  assert.ok(cssFiles.some((p) => p.replace(/\\/g, '/').endsWith('src/ui/tokens.css.js')));

  for (const filePath of cssFiles) {
    const mod = await import(pathToFileURL(filePath).href);
    const cssValues = Object.values(mod).filter((v) => typeof v === 'string');
    assert.ok(cssValues.length > 0, `${path.relative(rootDir, filePath)} must export CSS string`);
    cssValues.forEach((css, idx) => {
      assertCleanCss(css, `${path.relative(rootDir, filePath)}#${idx}`);
    });
  }

  for (const state of [
    { enabled: true, height: 180, fitMode: true, detailFull: true, cards: true },
    { enabled: true, height: 72, fitMode: false, detailFull: false, cards: false },
    { enabled: true, height: 360, fitMode: true, detailFull: false, cards: true }
  ]) {
    assertCleanCss(buildShortMediaCss(state), `buildShortMediaCss(${JSON.stringify(state)})`);
  }

  for (const raw of [
    {},
    { timelineWidth: 600, hideRightSidebar: true, iconOnlyNav: true, hideGrok: true, hideViewCount: true, hideTopicsSuggestions: true, compactSettings: true },
    { timelineWidth: 800, hideRightSidebar: false, iconOnlyNav: false, hideGrok: false, hideViewCount: false },
    { timelineWidth: 1000, hideRightSidebar: true, iconOnlyNav: true, hidePremium: true, hideCalls: true }
  ]) {
    const settings = loadMinimalSettings(raw);
    assertCleanCss(buildMinimalCss(settings), `buildMinimalCss(${JSON.stringify(raw)})`);
  }
});

test('smoke 5: localStorage is isolated to shared.js and src/ has zero legacy prefixes', () => {
  const jsFiles = walkFiles(srcDir, (p) => p.endsWith('.js'));
  const localStorageOffenders = [];
  const legacyPrefixOffenders = [];
  const legacyRe = /\b(?:xtk-|xtk_|xsm-)/;

  for (const filePath of jsFiles) {
    const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
    const code = stripJsComments(fs.readFileSync(filePath, 'utf8'));
    if (/\blocalStorage\b/.test(code) && rel !== 'src/core/shared.js') {
      localStorageOffenders.push(rel);
    }
    if (legacyRe.test(code)) {
      legacyPrefixOffenders.push(rel);
    }
  }

  assert.deepEqual(
    localStorageOffenders,
    [],
    `unexpected localStorage usage outside src/core/shared.js: ${localStorageOffenders.join(', ')}`
  );
  assert.deepEqual(
    legacyPrefixOffenders,
    [],
    `legacy prefix (xtk-/xtk_/xsm-) found in: ${legacyPrefixOffenders.join(', ')}`
  );
});
