/* global __XTOOLBOX_VERSION__ */

import {
  pageWindow,
  isTopFrame,
  whenBody,
  promoteStylesToHead,
  ensureHideStyles
} from './core/shared.js';
import { router } from './core/router.js';
import { createShell } from './ui/shell.js';
import { createMinimalModule } from './modules/minimal/index.js';
import { createShortMediaModule } from './modules/short-media/index.js';
import { createViewerModule } from './modules/viewer/index.js';
import { createXBlockModule } from './modules/xblock/index.js';

const VERSION = typeof __XTOOLBOX_VERSION__ !== 'undefined' ? __XTOOLBOX_VERSION__ : '1.0.0';
const TICK_INTERVAL_MS = 2000;

function bootstrap() {
  if (!isTopFrame()) return;
  if (pageWindow.__xtoolbox) return;
  pageWindow.__xtoolbox = VERSION;

  const mods = [
    createMinimalModule(),
    createShortMediaModule(),
    createViewerModule(),
    createXBlockModule()
  ];
  const shell = createShell(mods);

  ensureHideStyles();
  router.start();

  for (const mod of mods) {
    try {
      mod.initEarly?.();
    } catch (err) {
      console.error('[Xtoolbox]', mod.id, err);
    }
  }

  whenBody(() => {
    promoteStylesToHead();
    ensureHideStyles();
    shell.mount();

    for (const mod of mods) {
      try {
        mod.init?.(shell.host);
      } catch (err) {
        console.error('[Xtoolbox]', mod.id, err);
      }
    }

    shell.syncNavActive();

    let tickTimer = null;

    const runTicks = () => {
      if (document.hidden) return;
      try {
        shell.tick?.();
      } catch (err) {
        console.error('[Xtoolbox] shell.tick', err);
      }
      for (const mod of mods) {
        try {
          mod.tick?.();
        } catch (err) {
          console.error('[Xtoolbox]', mod.id, err);
        }
      }
    };

    const stopTicker = () => {
      if (tickTimer !== null) {
        clearInterval(tickTimer);
        tickTimer = null;
      }
    };

    const startTicker = () => {
      if (document.hidden || tickTimer !== null) return;
      tickTimer = setInterval(runTicks, TICK_INTERVAL_MS);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopTicker();
      } else {
        runTicks();
        startTicker();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    startTicker();
  });
}

bootstrap();
