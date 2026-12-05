import { Z_INDEX } from '../core/shared.js';

export const HUB_CSS = `
:root,
:root[data-xtk-theme="dark"],
#xtk-root,
#xtk-root[data-theme="dark"]{
  --xtk-primary:#1d9bf0;--xtk-primary-soft:rgba(29,155,240,.16);--xtk-primary-glow:rgba(29,155,240,.42);
  --xtk-danger:#f4212e;--xtk-regex:#8a2be2;
  --xtk-hub-bg:rgba(10,10,10,.82);--xtk-panel:#000;--xtk-inner:#16181c;--xtk-border:#2f3336;
  --xtk-text:#e7e9ea;--xtk-sub:#71767b;--xtk-hover:rgba(255,255,255,.09);--xtk-track:rgba(255,255,255,.2);
  --xtk-shadow:0 8px 28px rgba(255,255,255,.06),0 2px 10px rgba(0,0,0,.6);
}
:root[data-xtk-theme="dim"],
#xtk-root[data-theme="dim"]{
  --xtk-hub-bg:rgba(21,32,43,.86);--xtk-panel:#15202b;--xtk-inner:#1e2732;--xtk-border:#38444d;
  --xtk-text:#f7f9f9;--xtk-sub:#8b98a5;--xtk-hover:rgba(255,255,255,.09);--xtk-track:rgba(255,255,255,.22);
  --xtk-shadow:0 8px 28px rgba(0,0,0,.45);
}
:root[data-xtk-theme="light"],
#xtk-root[data-theme="light"]{
  --xtk-hub-bg:rgba(255,255,255,.9);--xtk-panel:#fff;--xtk-inner:#f7f9f9;--xtk-border:#dde4e8;
  --xtk-text:#0f1419;--xtk-sub:#536471;--xtk-hover:rgba(15,20,25,.07);--xtk-track:rgba(15,20,25,.2);
  --xtk-shadow:0 8px 30px rgba(0,0,0,.16),0 0 1px rgba(0,0,0,.14);
}

#xtk-root{position:fixed;left:0;top:0;right:0;bottom:0;z-index:${Z_INDEX.HUB_ROOT};pointer-events:none;
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Microsoft YaHei",sans-serif;
  font-size:13px;line-height:1.45;-webkit-font-smoothing:antialiased;color:var(--xtk-text);}
#xtk-root,#xtk-root *{box-sizing:border-box;}
#xtk-root button,#xtk-root input,#xtk-root select,#xtk-root textarea{font:inherit;letter-spacing:normal;margin:0;text-transform:none;}

#xtk-root .xtk-hub{position:absolute;z-index:${Z_INDEX.HUB_DOCK};width:40px;display:flex;flex-direction:column;align-items:center;pointer-events:none;
  user-select:none;-webkit-user-select:none;transition:opacity .25s ease,visibility .25s ease,transform .3s ease;}
#xtk-root .xtk-hub.anim-pos{transition:top .28s cubic-bezier(.2,.8,.2,1),opacity .3s ease,transform .3s ease;}
#xtk-root.xtk-evade .xtk-hub,#xtk-root.xtk-evade .xtk-panel,#xtk-root.xtk-evade .xtk-top-btn{opacity:0 !important;visibility:hidden !important;pointer-events:none !important;}
#xtk-root.xtk-evade .xtk-hub *{pointer-events:none !important;}

#xtk-root .xtk-main{position:relative;appearance:none;-webkit-appearance:none;border:1px solid var(--xtk-border);padding:0;width:40px;height:40px;
  border-radius:50%;display:grid;place-items:center;background:var(--xtk-panel);color:var(--xtk-text);cursor:grab;touch-action:none;outline:none;
  box-shadow:var(--xtk-shadow);pointer-events:auto;
  transition:background .22s ease,color .22s ease,border-color .22s ease,transform .15s ease;}
#xtk-root .xtk-main:hover{border-color:var(--xtk-sub);}
#xtk-root .xtk-main:active{cursor:grabbing;transform:scale(.92);}
#xtk-root .xtk-main svg{width:18px;height:18px;display:block;}
#xtk-root .xtk-hub.expanded .xtk-main{background:var(--xtk-primary);border-color:var(--xtk-primary);color:#fff;}

#xtk-root .xtk-subs-wrap{display:grid;grid-template-rows:0fr;width:100%;transition:grid-template-rows .18s cubic-bezier(.2,.9,.3,1);}
#xtk-root .xtk-hub.expanded .xtk-subs-wrap{grid-template-rows:1fr;}
#xtk-root .xtk-subs{overflow:clip;overflow-clip-margin:14px;min-height:0;}
#xtk-root .xtk-subs-in{display:flex;flex-direction:column;align-items:center;gap:10px;padding-top:10px;}

#xtk-root .xtk-sub{position:relative;appearance:none;-webkit-appearance:none;border:1px solid var(--xtk-border);padding:0;width:36px;height:36px;
  border-radius:50%;display:grid;place-items:center;background-color:var(--xtk-panel);color:var(--xtk-sub);cursor:pointer;outline:none;flex-shrink:0;
  box-shadow:var(--xtk-shadow);opacity:0;transform:translateY(-10px) scale(.6);pointer-events:none;
  transition:color .16s ease,background-color .16s ease,border-color .16s ease,box-shadow .2s ease,transform .16s cubic-bezier(.2,.9,.3,1),opacity .12s ease;}
#xtk-root .xtk-hub.expanded .xtk-sub{opacity:1;transform:none;pointer-events:auto;
  transition-delay:0s,0s,0s,0s,calc(var(--i) * 20ms),calc(var(--i) * 20ms);}
#xtk-root .xtk-hub:not(.expanded) .xtk-subs-wrap{transition:grid-template-rows .2s cubic-bezier(.4,0,.2,1) .04s;}
#xtk-root .xtk-hub:not(.expanded) .xtk-sub{transition-delay:0s,0s,0s,0s,calc((var(--n, 4) - 1 - var(--i)) * 18ms),calc((var(--n, 4) - 1 - var(--i)) * 18ms);}
#xtk-root .xtk-sub svg{width:18px;height:18px;display:block;}
#xtk-root .xtk-sub:hover{background-color:color-mix(in srgb,var(--xtk-text) 8%,var(--xtk-panel));color:var(--xtk-text);border-color:var(--xtk-sub);}
#xtk-root .xtk-hub.expanded .xtk-sub:active{transform:scale(.9);transition-delay:0s;}
#xtk-root .xtk-sub.on{color:var(--xtk-primary);border-color:var(--xtk-primary);
  background-color:color-mix(in srgb,var(--xtk-primary) 16%,var(--xtk-panel));
  box-shadow:var(--xtk-shadow),0 0 10px var(--xtk-primary-glow);}
#xtk-root .xtk-sub.open{box-shadow:var(--xtk-shadow),0 0 0 3px var(--xtk-primary-soft);}
#xtk-root .xtk-sub.on.open{box-shadow:var(--xtk-shadow),0 0 0 3px var(--xtk-primary-soft),0 0 10px var(--xtk-primary-glow);}
#xtk-root .xtk-sub:not(.on).open{color:var(--xtk-text);border-color:var(--xtk-sub);}

#xtk-root .xtk-panel{position:absolute;left:0;top:0;z-index:${Z_INDEX.HUB_PANEL};max-width:calc(100vw - 20px);
  background:var(--xtk-panel);border:1px solid var(--xtk-border);border-radius:16px;
  box-shadow:var(--xtk-shadow);color:var(--xtk-text);pointer-events:none;opacity:0;visibility:hidden;
  transform:translateX(var(--dx,12px)) scale(.97);
  transition:opacity .18s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s linear .26s,background .25s ease,border-color .25s ease;}
#xtk-root .xtk-panel.side-left{--dx:12px;transform-origin:right top;}
#xtk-root .xtk-panel.side-right{--dx:-12px;transform-origin:left top;}
#xtk-root .xtk-panel.show{opacity:1;visibility:visible;pointer-events:auto;transform:none;
  transition:opacity .18s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s,background .25s ease,border-color .25s ease;}
#xtk-root .xtk-panel::after{content:'';position:absolute;top:var(--ay,26px);width:10px;height:10px;background:var(--xtk-panel);
  border:1px solid var(--xtk-border);transform:translateY(-50%) rotate(45deg);}
#xtk-root .xtk-panel.side-left::after{right:-6px;border-left:0;border-bottom:0;}
#xtk-root .xtk-panel.side-right::after{left:-6px;border-right:0;border-top:0;}

#xtk-root .xtk-phead{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 14px;border-bottom:1px solid var(--xtk-border);}
#xtk-root .xtk-picon{width:30px;height:30px;border-radius:9px;display:grid;place-items:center;flex-shrink:0;
  background:var(--xtk-primary-soft);color:var(--xtk-primary);}
#xtk-root .xtk-picon svg{width:17px;height:17px;display:block;}
#xtk-root .xtk-ptitles{flex:1;min-width:0;}
#xtk-root .xtk-ptitle{font-size:14px;font-weight:700;line-height:1.25;}
#xtk-root .xtk-pclose{appearance:none;-webkit-appearance:none;border:0;background:transparent;color:var(--xtk-sub);cursor:pointer;
  font-size:14px;line-height:1;padding:5px 7px;border-radius:7px;transition:background .15s,color .15s;}
#xtk-root .xtk-pclose:hover{background:var(--xtk-hover);color:var(--xtk-text);}
#xtk-root .xtk-pbody{padding:12px 14px 14px;max-height:calc(100vh - 110px);overflow-y:auto;scrollbar-width:thin;transition:opacity .2s ease;}
#xtk-root .xtk-panel.is-off .xtk-pbody{opacity:.5;}

#xtk-root .xtk-switch{position:relative;width:34px;height:20px;flex-shrink:0;cursor:pointer;display:block;}
#xtk-root .xtk-switch input{opacity:0;width:0;height:0;position:absolute;}
#xtk-root .xtk-track{position:absolute;left:0;top:0;right:0;bottom:0;background:var(--xtk-track);border-radius:999px;transition:background .2s ease;}
#xtk-root .xtk-thumb{position:absolute;top:3px;left:3px;width:14px;height:14px;background:#fff;border-radius:50%;
  transition:transform .2s cubic-bezier(.2,.8,.2,1);box-shadow:0 1px 3px rgba(0,0,0,.3);}
#xtk-root .xtk-switch input:checked + .xtk-track{background:var(--xtk-primary);}
#xtk-root .xtk-switch input:checked + .xtk-track .xtk-thumb{transform:translateX(14px);}
#xtk-root .xtk-switch input:focus-visible + .xtk-track{box-shadow:0 0 0 3px var(--xtk-primary-soft);}

#xtk-root .xtk-input,#xtk-root .xtk-select{width:100%;padding:7px 9px;border-radius:8px;border:1px solid var(--xtk-border);
  background:var(--xtk-inner);color:var(--xtk-text);outline:none;font-size:13px;transition:border-color .15s;}
#xtk-root .xtk-input:focus,#xtk-root .xtk-select:focus{border-color:var(--xtk-primary);}
#xtk-root .xtk-input-sm{padding:6px 8px;font-size:12px;border-radius:7px;}
#xtk-root .xtk-input::placeholder{color:var(--xtk-sub);}
#xtk-root .xtk-select{width:86px;flex-shrink:0;color:var(--xtk-primary);font-weight:700;cursor:pointer;}
#xtk-root .xtk-textarea{height:64px;resize:vertical;font-size:12px;display:block;font-family:inherit;}
#xtk-root .xtk-btn{white-space:nowrap;appearance:none;-webkit-appearance:none;border:0;border-radius:8px;padding:7px 14px;font-size:13px;font-weight:600;cursor:pointer;
  display:flex;align-items:center;justify-content:center;transition:filter .15s,background .15s,transform .1s;}
#xtk-root .xtk-btn:active{transform:scale(.96);}
#xtk-root .xtk-btn-primary{background:var(--xtk-primary);color:#fff;}
#xtk-root .xtk-btn-primary:hover{filter:brightness(1.1);}
#xtk-root .xtk-btn-ghost{background:transparent;color:var(--xtk-text);border:1px solid var(--xtk-border);}
#xtk-root .xtk-btn-ghost:hover{background:var(--xtk-hover);}
#xtk-root .xtk-btn-flex{flex:1;font-size:12px;padding:6px;}
#xtk-root .xtk-btnrow{display:flex;gap:6px;margin-top:6px;}

#xtk-root .xtk-slider-head{display:flex;align-items:center;justify-content:space-between;font-size:12px;margin-bottom:8px;}
#xtk-root .xtk-slider-label{color:var(--xtk-sub);font-weight:500;}
#xtk-root .xtk-slider-val{color:var(--xtk-primary);font-weight:700;background:var(--xtk-primary-soft);padding:1px 7px;border-radius:6px;font-variant-numeric:tabular-nums;}
#xtk-root .xtk-range{-webkit-appearance:none;appearance:none;width:100%;height:4px;background:var(--xtk-track);border-radius:999px;outline:none;display:block;margin:0 0 10px;padding:0;border:0;}
#xtk-root .xtk-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:14px;height:14px;border-radius:50%;background:var(--xtk-primary);
  cursor:pointer;border:2px solid #fff;box-shadow:0 0 6px var(--xtk-primary-glow);}
#xtk-root .xtk-range::-moz-range-thumb{width:10px;height:10px;border-radius:50%;background:var(--xtk-primary);cursor:pointer;border:2px solid #fff;}
#xtk-root .xtk-chips{display:flex;gap:6px;}
#xtk-root .xtk-chip{flex:1;padding:3px 0;font-size:11px;font-weight:600;border-radius:6px;background:var(--xtk-inner);color:var(--xtk-sub);
  border:1px solid var(--xtk-border);cursor:pointer;text-align:center;transition:all .15s ease;}
#xtk-root .xtk-chip:hover{background:var(--xtk-primary-soft);color:var(--xtk-primary);border-color:var(--xtk-primary);}
#xtk-root .xtk-chip.active{background:var(--xtk-primary);color:#fff;border-color:var(--xtk-primary);}
#xtk-root .xtk-sec{font-size:11px;font-weight:700;color:var(--xtk-sub);margin:14px 0 7px;}
#xtk-root .xtk-pbody > .xtk-sec:first-child{margin-top:0;}
#xtk-root .xtk-pbody > .xtk-slider:not(:first-child){margin-top:12px;}
#xtk-root .xtk-chipbox{display:flex;flex-wrap:wrap;gap:6px;}
#xtk-root .xtk-tog{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;gap:4px;padding:5px 11px;border-radius:999px;
  border:1px solid var(--xtk-border);background:var(--xtk-inner);color:var(--xtk-sub);font-size:12px;font-weight:600;line-height:1.3;cursor:pointer;
  white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .1s ease;}
#xtk-root .xtk-tog:hover{color:var(--xtk-text);border-color:var(--xtk-sub);}
#xtk-root .xtk-tog:active{transform:scale(.96);}
#xtk-root .xtk-tog.on{background:var(--xtk-primary-soft);border-color:var(--xtk-primary);color:var(--xtk-primary);}
#xtk-root .xtk-tog.on::before{content:'✓';font-size:11px;}

#xtk-root .xtk-toast{position:absolute;left:0;top:0;z-index:${Z_INDEX.HUB_TOAST};max-width:290px;white-space:normal;background:var(--xtk-panel);border:1px solid var(--xtk-border);
  border-radius:8px;padding:6px 10px;font-size:11px;box-shadow:var(--xtk-shadow);opacity:0;transition:opacity .25s ease;pointer-events:none;}
#xtk-root .xtk-banner{position:absolute;left:0;top:0;z-index:${Z_INDEX.HUB_BANNER};width:230px;max-width:calc(100vw - 16px);background:var(--xtk-panel);border:1px solid var(--xtk-border);
  border-radius:10px;padding:8px 10px;font-size:11px;box-shadow:var(--xtk-shadow);line-height:1.5;pointer-events:auto;}
#xtk-root .xtk-banner-btns{display:flex;gap:6px;margin-top:6px;}
#xtk-root .xtk-bbtn{flex:1;appearance:none;-webkit-appearance:none;background:transparent;color:var(--xtk-text);text-align:center;padding:4px;border-radius:6px;border:1px solid var(--xtk-border);cursor:pointer;}
#xtk-root .xtk-bbtn:hover{background:var(--xtk-hover);}
#xtk-root .xtk-bbtn-primary{background:var(--xtk-primary);border-color:var(--xtk-primary);color:#fff;font-weight:600;}
#xtk-root .xtk-bbtn-primary:hover{background:var(--xtk-primary);filter:brightness(1.08);}

#xtk-root .xtk-top-btn{position:fixed;bottom:28px;z-index:${Z_INDEX.HUB_TOP_BTN};width:38px;height:38px;border-radius:50%;
  background:var(--xtk-panel);border:1px solid var(--xtk-border);color:var(--xtk-sub);
  box-shadow:var(--xtk-shadow);display:grid;place-items:center;cursor:pointer;outline:none;
  opacity:0;visibility:hidden;pointer-events:none;transform:translateY(12px) scale(.9);
  transition:opacity .22s ease,transform .22s cubic-bezier(.2,.8,.2,1),visibility 0s linear .22s,background .2s,border-color .2s,color .2s;}
#xtk-root .xtk-top-btn.show{opacity:1;visibility:visible;pointer-events:auto;transform:none;transition:opacity .22s ease,transform .22s cubic-bezier(.2,.8,.2,1),visibility 0s;}
#xtk-root .xtk-top-btn:hover{color:var(--xtk-primary);border-color:var(--xtk-primary);background:var(--xtk-primary-soft);}
#xtk-root .xtk-top-btn:active{transform:scale(.92);}
#xtk-root .xtk-top-btn svg{width:18px;height:18px;display:block;}

@media (prefers-reduced-motion: reduce){
  #xtk-root *{transition-duration:.01ms !important;transition-delay:0s !important;}
}
`;

export default HUB_CSS;
