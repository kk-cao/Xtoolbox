/* global __XTOOLBOX_VERSION__ */

import { pageWindow, isTopFrame, whenBody, promoteStylesToHead, ensureHideStyles } from './core/shared.js';
import { router } from './core/router.js';
import { createShell } from './ui/shell.js';
import { createMinimalModule } from './modules/minimal/index.js';
import { createShortMediaModule } from './modules/short-media/index.js';
import { createDownloadModule } from './modules/download/index.js';
import { createViewerModule } from './modules/viewer/index.js';
import { createXBlockModule } from './modules/xblock/index.js';
import { createLocationModule } from './modules/location/index.js';

const VERSION = typeof __XTOOLBOX_VERSION__ !== 'undefined' ? __XTOOLBOX_VERSION__ : '1.1.0';
const TICK_MS = 2000;

const safeCall = (label, fn) => {
  try { fn?.(); } catch (err) { console.error('[Xtoolbox]', label, err); }
};

function bootstrap() {
  if (!isTopFrame() || pageWindow.__xtoolbox) return;
  pageWindow.__xtoolbox = VERSION;

  const mods = [
    createMinimalModule(),
    createShortMediaModule(),
    createDownloadModule(),
    createViewerModule(),
    createXBlockModule(),
    createLocationModule()
  ];
  const shell = createShell(mods);

  ensureHideStyles();
  router.start();
  mods.forEach((m) => safeCall(m.id, () => m.initEarly?.()));

  whenBody(() => {
    promoteStylesToHead();
    ensureHideStyles();
    shell.mount();
    mods.forEach((m) => safeCall(m.id, () => m.init?.(shell.host)));
    shell.syncNavActive();

    let tickTimer = null;
    const runTicks = () => {
      if (document.hidden) return;
      safeCall('shell.tick', () => shell.tick?.());
      mods.forEach((m) => safeCall(m.id, () => m.tick?.()));
    };
    const startTicker = () => {
      if (!document.hidden && tickTimer === null) tickTimer = setInterval(runTicks, TICK_MS);
    };
    const stopTicker = () => {
      if (tickTimer !== null) { clearInterval(tickTimer); tickTimer = null; }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopTicker();
      else { runTicks(); startTicker(); }
    });
    startTicker();
  });
}

bootstrap();
