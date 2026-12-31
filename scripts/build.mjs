import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { buildUserScriptBanner } from '../src/meta.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));

const isWatch = process.argv.includes('--watch');
const distDir = path.join(rootDir, 'dist');
const outUserJs = path.join(distDir, 'xtoolbox.user.js');
const outMetaJs = path.join(distDir, 'xtoolbox.meta.js');
const banner = buildUserScriptBanner(pkg.version);
const metaContent = `${banner}\n`;
const gifLicense = fs.readFileSync(path.join(rootDir, 'node_modules/gifenc/LICENSE.md'), 'utf8').trim();

function verifyAndEmitMeta() {
  fs.mkdirSync(distDir, { recursive: true });
  fs.writeFileSync(outMetaJs, metaContent, 'utf8');

  const userJs = fs.readFileSync(outUserJs, 'utf8');
  if (!userJs.startsWith(metaContent)) {
    throw new Error('dist/xtoolbox.user.js header does not match dist/xtoolbox.meta.js');
  }
  // Syntax self-check on final bundle
  new Function(userJs);

  const kb = (Buffer.byteLength(userJs, 'utf8') / 1024).toFixed(1);
  console.log(`[build] dist/xtoolbox.user.js (${kb} KB) & dist/xtoolbox.meta.js v${pkg.version}`);
}

const postBuildPlugin = {
  name: 'xtoolbox-post-build',
  setup(build) {
    build.onEnd((result) => {
      if (result.errors.length > 0) return;
      try {
        verifyAndEmitMeta();
      } catch (err) {
        console.error('[build] post-build check failed:', err);
        if (!isWatch) process.exitCode = 1;
      }
    });
  }
};

const buildOptions = {
  entryPoints: [path.join(rootDir, 'src', 'index.js')],
  bundle: true,
  format: 'iife',
  target: ['chrome109', 'firefox121', 'safari16'],
  minify: false,
  charset: 'utf8',
  define: {
    __XTOOLBOX_VERSION__: JSON.stringify(pkg.version)
  },
  banner: { js: banner },
  footer: { js: `/* gifenc\n${gifLicense}\n*/` },
  outfile: outUserJs,
  plugins: [postBuildPlugin]
};

fs.mkdirSync(distDir, { recursive: true });

if (isWatch) {
  const ctx = await esbuild.context(buildOptions);
  await ctx.watch();
  console.log('[build] watching for changes...');
} else {
  await esbuild.build(buildOptions);
}
