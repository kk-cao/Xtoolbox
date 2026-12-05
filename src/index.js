/* global __X_NEAT_VERSION__ */

import {
  pageWindow,
  isTopFrame,
  whenBody,
  promoteStylesToHead,
  ensureHideStyles
} from './core/shared.js';
import { router } from './core/router.js';
import { createHub } from './hub/hub.js';
import { createXBlockModule } from './modules/xblock/index.js';
import { createViewerModule } from './modules/viewer/index.js';
import { createShortMediaModule } from './modules/short-media/index.js';
import { createMinimalModule } from './modules/minimal/index.js';

const VERSION = typeof __X_NEAT_VERSION__ !== 'undefined' ? __X_NEAT_VERSION__ : '4.6.0-beta.2';
const TICK_INTERVAL_MS = 2000;

function bootstrap() {
  if (!isTopFrame()) return;
  if (pageWindow.__xToolkit) return;

  pageWindow.__xToolkit = VERSION;
  if (pageWindow.__xShortMedia) {
    console.warn('[X Neat] Legacy standalone script detected; please disable old standalone scripts in Tampermonkey.');
  }
  pageWindow.__xShortMedia = 1;

  const mods = [
    createXBlockModule(),
    createViewerModule(),
    createShortMediaModule(),
    createMinimalModule()
  ];
  const hub = createHub(mods);

  ensureHideStyles();
  router.start();

  for (const mod of mods) {
    try {
      mod.initEarly?.();
    } catch (err) {
      console.error('[X Neat] initEarly failed:', mod.id, err);
    }
  }

  whenBody(() => {
    promoteStylesToHead();
    ensureHideStyles();
    hub.mount();

    for (const mod of mods) {
      try {
        mod.init?.(hub.host);
      } catch (err) {
        console.error('[X Neat] init failed:', mod.id, err);
      }
    }

    let tickTimer = null;

    const runTicks = () => {
      if (document.hidden) return;
      try {
        hub.tick?.();
      } catch (err) {
        console.error('[X Neat] hub.tick failed:', err);
      }
      for (const mod of mods) {
        try {
          mod.tick?.();
        } catch (err) {
          console.error('[X Neat] tick failed:', mod.id, err);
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
