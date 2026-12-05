// Xtoolbox design tokens + shared UI styles. Contract: see DESIGN.md (xtb-* classes).
// Plain CSS string; no template interpolation inside.
export const XTB_CSS = `
:root,
:root[data-xtb-theme="dark"]{
  --xtb-bg:#000000;
  --xtb-glass:rgba(22,24,28,.74);
  --xtb-solid:#16181c;
  --xtb-tint:rgba(255,255,255,.035);
  --xtb-hover:rgba(231,233,234,.08);
  --xtb-press:rgba(231,233,234,.14);
  --xtb-field:rgba(255,255,255,.055);
  --xtb-line:rgba(255,255,255,.10);
  --xtb-line-strong:#2f3336;
  --xtb-text:#e7e9ea;
  --xtb-muted:#8e9399;
  --xtb-accent:#1d9bf0;
  --xtb-accent-text:#4cb0f5;
  --xtb-accent-soft:rgba(29,155,240,.14);
  --xtb-accent-line:rgba(29,155,240,.38);
  --xtb-on-ink:#0f1419;
  --xtb-ink:#eff3f4;
  --xtb-seg-thumb:#33373b;
  --xtb-track-off:#3e4144;
  --xtb-thumb:#ffffff;
  --xtb-danger:#f4212e;
  --xtb-success:#00ba7c;
  --xtb-warn:#ffd400;
  --xtb-regex:#a78bfa;
  --xtb-scrim:rgba(0,0,0,.56);
  --xtb-shadow-modal:0 0 0 1px rgba(255,255,255,.07),0 24px 64px rgba(0,0,0,.62),0 4px 16px rgba(0,0,0,.42);
  --xtb-shadow-float:0 0 0 1px rgba(255,255,255,.08),0 8px 24px rgba(0,0,0,.5);
  --xtb-highlight:inset 0 1px 0 rgba(255,255,255,.06);
}
:root[data-xtb-theme="dim"]{
  --xtb-bg:#15202b;
  --xtb-glass:rgba(30,39,50,.76);
  --xtb-solid:#1e2732;
  --xtb-tint:rgba(255,255,255,.035);
  --xtb-hover:rgba(247,249,249,.08);
  --xtb-press:rgba(247,249,249,.14);
  --xtb-field:rgba(255,255,255,.06);
  --xtb-line:rgba(255,255,255,.10);
  --xtb-line-strong:#38444d;
  --xtb-text:#f7f9f9;
  --xtb-muted:#8b98a5;
  --xtb-accent:#1d9bf0;
  --xtb-accent-text:#4cb0f5;
  --xtb-accent-soft:rgba(29,155,240,.16);
  --xtb-accent-line:rgba(29,155,240,.40);
  --xtb-on-ink:#0f1419;
  --xtb-ink:#f7f9f9;
  --xtb-seg-thumb:#3a4652;
  --xtb-track-off:#4b5866;
  --xtb-thumb:#ffffff;
  --xtb-danger:#f4212e;
  --xtb-success:#00ba7c;
  --xtb-warn:#ffd400;
  --xtb-regex:#a78bfa;
  --xtb-scrim:rgba(5,10,15,.52);
  --xtb-shadow-modal:0 0 0 1px rgba(255,255,255,.07),0 24px 64px rgba(0,0,0,.5),0 4px 16px rgba(0,0,0,.3);
  --xtb-shadow-float:0 0 0 1px rgba(255,255,255,.08),0 8px 24px rgba(0,0,0,.4);
  --xtb-highlight:inset 0 1px 0 rgba(255,255,255,.06);
}
:root[data-xtb-theme="light"]{
  --xtb-bg:#ffffff;
  --xtb-glass:rgba(255,255,255,.80);
  --xtb-solid:#ffffff;
  --xtb-tint:rgba(15,20,25,.03);
  --xtb-hover:rgba(15,20,25,.06);
  --xtb-press:rgba(15,20,25,.10);
  --xtb-field:rgba(15,20,25,.045);
  --xtb-line:rgba(15,20,25,.09);
  --xtb-line-strong:#cfd9de;
  --xtb-text:#0f1419;
  --xtb-muted:#536471;
  --xtb-accent:#1478c8;
  --xtb-accent-text:#1068b0;
  --xtb-accent-soft:rgba(20,120,200,.10);
  --xtb-accent-line:rgba(20,120,200,.32);
  --xtb-on-ink:#ffffff;
  --xtb-ink:#0f1419;
  --xtb-seg-thumb:#ffffff;
  --xtb-track-off:#cfd9de;
  --xtb-thumb:#ffffff;
  --xtb-danger:#d3141f;
  --xtb-success:#00875a;
  --xtb-warn:#b25e00;
  --xtb-regex:#7c3aed;
  --xtb-scrim:rgba(15,20,25,.30);
  --xtb-shadow-modal:0 0 0 1px rgba(15,20,25,.07),0 24px 64px rgba(15,20,25,.18),0 4px 16px rgba(15,20,25,.08);
  --xtb-shadow-float:0 0 0 1px rgba(15,20,25,.08),0 8px 24px rgba(15,20,25,.14);
  --xtb-highlight:inset 0 1px 0 rgba(255,255,255,.7);
}
:root .xtb-ui,
:root[data-xtb-theme="dark"] .xtb-ui,
:root[data-xtb-theme="dim"] .xtb-ui{color-scheme:dark;}
:root[data-xtb-theme="light"] .xtb-ui{color-scheme:light;}
:root{
  --xtb-font:TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
  --xtb-text-sm:13px;
  --xtb-text-body:15px;
  --xtb-text-title:17px;
  --xtb-text-nav:20px;
  --xtb-s1:4px;--xtb-s2:8px;--xtb-s3:12px;--xtb-s4:16px;--xtb-s5:20px;--xtb-s6:24px;--xtb-s8:32px;
  --xtb-r-sm:8px;--xtb-r-md:12px;--xtb-r-lg:20px;--xtb-r-pill:9999px;
  --xtb-ease:cubic-bezier(.22,1,.36,1);
  --xtb-dur-fast:140ms;--xtb-dur:200ms;--xtb-dur-slow:240ms;
  --xtb-blur:blur(24px) saturate(170%);
  --xtb-z-float:2147483600;
  --xtb-z-viewer:2147483640;
  --xtb-z-modal:2147483645;
  --xtb-z-toast:2147483646;
}

/* ---------- base ---------- */
.xtb-ui,.xtb-ui *,.xtb-ui *::before,.xtb-ui *::after{box-sizing:border-box;}
.xtb-ui{font-family:var(--xtb-font);font-size:var(--xtb-text-body);line-height:1.4;color:var(--xtb-text);
  -webkit-font-smoothing:antialiased;text-align:left;}
/* zero-specificity resets so component classes always win */
:where(.xtb-ui) :where(button,input,select){font:inherit;color:inherit;margin:0;}
:where(.xtb-ui) :where(button){cursor:pointer;background:none;border:0;padding:0;}
.xtb-ui svg{display:block;flex-shrink:0;}
.xtb-ui :focus{outline:none;}
.xtb-ui :focus-visible,.xtb-nav:focus-visible{outline:2px solid var(--xtb-accent);outline-offset:2px;}
.xtb-num{font-variant-numeric:tabular-nums;}

/* ---------- brand mark ---------- */
.xtb-mark{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round;}
.xtb-mark__dot{fill:none;stroke:currentColor;transition:fill var(--xtb-dur) var(--xtb-ease),stroke var(--xtb-dur) var(--xtb-ease);}
.xtb-mark--on .xtb-mark__dot,
.xtb-nav[data-active="true"] .xtb-mark__dot{fill:var(--xtb-accent);stroke:var(--xtb-accent);}

/* ---------- left nav entry (lives inside X nav) ---------- */
.xtb-nav{display:flex;align-items:center;width:100%;padding:4px 0;color:var(--xtb-text);text-decoration:none;
  cursor:pointer;-webkit-tap-highlight-color:transparent;font-family:var(--xtb-font);background:none;border:0;}
.xtb-nav__inner{display:inline-flex;align-items:center;gap:20px;max-width:100%;padding:12px;border-radius:var(--xtb-r-pill);
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-nav:hover .xtb-nav__inner{background-color:var(--xtb-hover);}
.xtb-nav:active .xtb-nav__inner{background-color:var(--xtb-press);}
.xtb-nav__icon{width:26.25px;height:26.25px;display:grid;place-items:center;}
.xtb-nav__icon .xtb-mark{width:24px;height:24px;}
.xtb-nav__label{font-size:var(--xtb-text-nav);font-weight:400;line-height:24px;white-space:nowrap;padding-right:16px;}
.xtb-nav[aria-expanded="true"] .xtb-nav__label{font-weight:700;}
.xtb-nav--compact{justify-content:center;}
.xtb-nav--compact .xtb-nav__label{display:none;}
@media (max-width:1264px){.xtb-nav__label{display:none;}.xtb-nav{justify-content:center;}}

/* ---------- floating triggers ---------- */
.xtb-fab,.xtb-scrolltop{position:fixed;right:24px;z-index:var(--xtb-z-float);display:grid;place-items:center;
  border-radius:var(--xtb-r-pill);color:var(--xtb-text);background:var(--xtb-glass);
  -webkit-backdrop-filter:var(--xtb-blur);backdrop-filter:var(--xtb-blur);box-shadow:var(--xtb-shadow-float);
  transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-fab{bottom:24px;width:36px;height:36px;opacity:.55;}
.xtb-fab .xtb-mark{width:18px;height:18px;}
.xtb-fab:hover,.xtb-fab:focus-visible{opacity:1;}
.xtb-scrolltop{bottom:24px;width:40px;height:40px;opacity:0;transform:translateY(8px);pointer-events:none;}
.xtb-scrolltop svg{width:18px;height:18px;}
.xtb-scrolltop.is-visible{opacity:1;transform:none;pointer-events:auto;}
.xtb-scrolltop:hover{background-color:var(--xtb-solid);}
:root[data-xtb-fab] .xtb-scrolltop{bottom:72px;}

/* ---------- overlay + modal ---------- */
.xtb-overlay{position:fixed;inset:0;z-index:var(--xtb-z-modal);display:grid;place-items:center;padding:12px;
  background:var(--xtb-scrim);opacity:0;visibility:hidden;
  transition:opacity var(--xtb-dur) var(--xtb-ease),visibility 0s linear var(--xtb-dur);}
.xtb-overlay.is-open{opacity:1;visibility:visible;transition:opacity var(--xtb-dur) var(--xtb-ease),visibility 0s;}
.xtb-modal{position:relative;display:grid;grid-template-rows:52px minmax(0,1fr);
  width:min(640px,calc(100vw - 24px));height:min(480px,calc(100dvh - 24px));
  border-radius:var(--xtb-r-lg);overflow:hidden;background:var(--xtb-glass);
  -webkit-backdrop-filter:var(--xtb-blur);backdrop-filter:var(--xtb-blur);
  box-shadow:var(--xtb-shadow-modal),var(--xtb-highlight);
  opacity:0;transform:translateY(8px) scale(.98);
  transition:opacity var(--xtb-dur-slow) var(--xtb-ease),transform var(--xtb-dur-slow) var(--xtb-ease);}
.xtb-overlay.is-open .xtb-modal{opacity:1;transform:none;}
@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){
  .xtb-modal,.xtb-fab,.xtb-scrolltop{background:var(--xtb-solid);}
}
.xtb-modal__header{display:flex;align-items:center;gap:var(--xtb-s3);padding:0 var(--xtb-s3) 0 var(--xtb-s5);
  border-bottom:1px solid var(--xtb-line);}
.xtb-brand{display:flex;align-items:center;gap:10px;margin-right:auto;min-width:0;}
.xtb-brand .xtb-mark{width:22px;height:22px;}
.xtb-brand__name{font-size:var(--xtb-text-title);font-weight:800;letter-spacing:-.02em;}
.xtb-kbd{display:inline-flex;align-items:center;gap:4px;color:var(--xtb-muted);font-size:var(--xtb-text-sm);}
.xtb-kbd kbd{font:inherit;font-weight:600;min-width:22px;height:22px;padding:0 6px;display:inline-grid;place-items:center;
  border:1px solid var(--xtb-line-strong);border-bottom-width:2px;border-radius:6px;color:var(--xtb-text);}
.xtb-modal__body{display:grid;grid-template-columns:208px minmax(0,1fr);min-height:0;}

/* ---------- side nav (modules) ---------- */
.xtb-sidenav{display:flex;flex-direction:column;gap:2px;padding:var(--xtb-s3) var(--xtb-s2);
  background:var(--xtb-tint);border-right:1px solid var(--xtb-line);overflow-y:auto;}
.xtb-sidenav__item{position:relative;display:flex;align-items:center;gap:var(--xtb-s3);min-height:44px;padding:0 10px 0 12px;
  border-radius:var(--xtb-r-sm);color:var(--xtb-muted);cursor:pointer;user-select:none;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-sidenav__item:hover{background-color:var(--xtb-hover);color:var(--xtb-text);}
.xtb-sidenav__item[aria-selected="true"]{background-color:var(--xtb-hover);color:var(--xtb-text);}
.xtb-sidenav__item::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:0 3px 3px 0;
  background:var(--xtb-accent);opacity:0;transform:scaleY(.4);
  transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease);}
.xtb-sidenav__item[aria-selected="true"]::before{opacity:1;transform:none;}
.xtb-sidenav__icon{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;}
.xtb-sidenav__label{flex:1;min-width:0;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.xtb-sidenav__item[data-enabled="false"] .xtb-sidenav__label{opacity:.6;}

/* ---------- pane (settings workspace) ---------- */
.xtb-pane{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:var(--xtb-s5) var(--xtb-s6) var(--xtb-s6);
  scrollbar-width:thin;scrollbar-color:var(--xtb-line-strong) transparent;}
.xtb-pane__head{display:flex;align-items:flex-start;gap:var(--xtb-s4);padding-bottom:var(--xtb-s4);}
.xtb-pane__titles{flex:1;min-width:0;}
.xtb-pane__title{margin:0;font-size:var(--xtb-text-title);font-weight:700;line-height:1.3;letter-spacing:-.01em;}
.xtb-pane__desc{margin:4px 0 0;font-size:var(--xtb-text-sm);color:var(--xtb-muted);max-width:52ch;}
.xtb-pane[data-enabled="false"] :is(.xtb-section,.xtb-actions){opacity:.5;pointer-events:none;}
.xtb-section{padding:var(--xtb-s4) 0;border-top:1px solid var(--xtb-line);transition:opacity var(--xtb-dur) var(--xtb-ease);}
.xtb-section__title{margin:0 0 var(--xtb-s2);font-size:var(--xtb-text-sm);font-weight:700;color:var(--xtb-muted);}
.xtb-row{display:flex;align-items:center;justify-content:space-between;gap:var(--xtb-s4);min-height:44px;padding:6px 0;}
.xtb-row__text{flex:1;min-width:0;}
.xtb-row__label{display:block;font-weight:500;}
.xtb-row__hint{display:block;margin-top:2px;font-size:var(--xtb-text-sm);color:var(--xtb-muted);}
.xtb-actions{display:flex;align-items:center;justify-content:flex-end;gap:var(--xtb-s2);padding-top:var(--xtb-s4);border-top:1px solid var(--xtb-line);}
.xtb-actions__lead{margin-right:auto;}

/* ---------- switch ---------- */
.xtb-switch{position:relative;display:inline-flex;flex-shrink:0;width:36px;height:20px;cursor:pointer;
  --xtb-sw-pad:2px;--xtb-sw-knob:16px;}
.xtb-switch--sm{width:28px;height:16px;--xtb-sw-knob:12px;}
.xtb-switch input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1;}
.xtb-switch__track{position:absolute;inset:0;border-radius:var(--xtb-r-pill);background:var(--xtb-track-off);
  transition:background-color var(--xtb-dur) var(--xtb-ease);}
.xtb-switch__track::after{content:"";position:absolute;top:var(--xtb-sw-pad);left:var(--xtb-sw-pad);
  width:var(--xtb-sw-knob);height:var(--xtb-sw-knob);border-radius:50%;background:var(--xtb-thumb);
  box-shadow:0 1px 3px rgba(0,0,0,.3);transition:transform var(--xtb-dur) var(--xtb-ease);}
.xtb-switch input:checked + .xtb-switch__track{background:var(--xtb-accent);}
.xtb-switch input:checked + .xtb-switch__track::after{transform:translateX(16px);}
.xtb-switch--sm input:checked + .xtb-switch__track::after{transform:translateX(12px);}
.xtb-switch input:focus-visible + .xtb-switch__track{outline:2px solid var(--xtb-accent);outline-offset:2px;}
.xtb-switch input:disabled + .xtb-switch__track{opacity:.4;}

/* ---------- segmented control ---------- */
.xtb-seg{display:inline-flex;flex-shrink:0;padding:3px;gap:2px;border-radius:10px;background:var(--xtb-field);}
.xtb-seg--block{display:flex;width:100%;}
.xtb-seg__opt{flex:1;min-width:56px;height:30px;padding:0 12px;border-radius:7px;font-size:var(--xtb-text-sm);font-weight:600;
  color:var(--xtb-muted);white-space:nowrap;font-variant-numeric:tabular-nums;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease),box-shadow var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-seg__opt:hover{color:var(--xtb-text);}
.xtb-seg__opt[aria-checked="true"]{background:var(--xtb-seg-thumb);color:var(--xtb-text);
  box-shadow:0 1px 2px rgba(0,0,0,.18),0 0 0 .5px var(--xtb-line);}

/* ---------- slider ---------- */
.xtb-slider{display:flex;flex-direction:column;gap:10px;padding:6px 0;}
.xtb-slider__head{display:flex;align-items:baseline;justify-content:space-between;gap:var(--xtb-s3);}
.xtb-slider__value{font-weight:700;font-variant-numeric:tabular-nums;color:var(--xtb-text);}
.xtb-range{--xtb-fill:50%;-webkit-appearance:none;appearance:none;width:100%;height:20px;margin:0;background:transparent;cursor:pointer;}
.xtb-range::-webkit-slider-runnable-track{height:4px;border-radius:var(--xtb-r-pill);
  background:linear-gradient(to right,var(--xtb-accent) var(--xtb-fill),var(--xtb-track-off) var(--xtb-fill));}
.xtb-range::-moz-range-track{height:4px;border-radius:var(--xtb-r-pill);background:var(--xtb-track-off);}
.xtb-range::-moz-range-progress{height:4px;border-radius:var(--xtb-r-pill);background:var(--xtb-accent);}
.xtb-range::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;
  background:var(--xtb-thumb);box-shadow:0 0 0 1px rgba(0,0,0,.08),0 1px 4px rgba(0,0,0,.35);
  transition:transform var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-range::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:var(--xtb-thumb);
  box-shadow:0 0 0 1px rgba(0,0,0,.08),0 1px 4px rgba(0,0,0,.35);}
.xtb-range:active::-webkit-slider-thumb{transform:scale(1.15);}
.xtb-range:focus-visible{outline:none;}
.xtb-range:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px var(--xtb-accent-line),0 1px 4px rgba(0,0,0,.35);}

/* ---------- inputs ---------- */
.xtb-input,.xtb-select{height:36px;min-width:0;padding:0 12px;border:1px solid transparent;border-radius:var(--xtb-r-sm);
  background:var(--xtb-field);color:var(--xtb-text);font-size:var(--xtb-text-body);
  transition:border-color var(--xtb-dur-fast) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-input::placeholder{color:var(--xtb-muted);}
.xtb-input:hover,.xtb-select:hover{border-color:var(--xtb-line);}
.xtb-input:focus-visible,.xtb-select:focus-visible{outline:none;border-color:var(--xtb-accent);background:transparent;}
.xtb-select{-webkit-appearance:none;appearance:none;padding-right:28px;cursor:pointer;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b98a5' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 10px center;background-size:12px;}
.xtb-select option{background:var(--xtb-solid);color:var(--xtb-text);}
.xtb-field{display:flex;align-items:stretch;gap:var(--xtb-s2);}
.xtb-field__group{flex:1;min-width:0;display:flex;align-items:stretch;border:1px solid transparent;border-radius:var(--xtb-r-sm);
  background:var(--xtb-field);transition:border-color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-field__group:focus-within{border-color:var(--xtb-accent);}
.xtb-field__group .xtb-select,.xtb-field__group .xtb-input{border:0;border-radius:0;background-color:transparent;height:34px;}
.xtb-field__group .xtb-select{flex-shrink:0;border-right:1px solid var(--xtb-line);}
.xtb-field__group .xtb-input{flex:1;}
.xtb-field__group .xtb-input:focus-visible,.xtb-field__group .xtb-select:focus-visible{border-color:var(--xtb-line);}

/* ---------- buttons ---------- */
.xtb-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 16px;flex-shrink:0;
  border-radius:var(--xtb-r-pill);font-size:var(--xtb-text-sm);font-weight:700;white-space:nowrap;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease),opacity var(--xtb-dur-fast) var(--xtb-ease),box-shadow var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-btn--sm{height:30px;padding:0 12px;}
.xtb-btn--primary{background:var(--xtb-ink);color:var(--xtb-on-ink);}
.xtb-btn--primary:hover{opacity:.88;}
.xtb-btn--secondary{color:var(--xtb-text);box-shadow:inset 0 0 0 1px var(--xtb-line-strong);}
.xtb-btn--secondary:hover{background-color:var(--xtb-hover);}
.xtb-btn--ghost{color:var(--xtb-accent-text);padding:0 10px;}
.xtb-btn--ghost:hover{background-color:var(--xtb-accent-soft);}
.xtb-btn--danger{color:var(--xtb-danger);box-shadow:inset 0 0 0 1px currentColor;}
.xtb-btn--danger:hover{background-color:var(--xtb-hover);}
.xtb-btn:disabled{opacity:.4;pointer-events:none;}
.xtb-iconbtn{display:grid;place-items:center;width:34px;height:34px;flex-shrink:0;border-radius:50%;color:var(--xtb-muted);
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-iconbtn:hover{background-color:var(--xtb-hover);color:var(--xtb-text);}
.xtb-iconbtn svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}

/* ---------- rule list ---------- */
.xtb-rules__meta{display:flex;align-items:center;justify-content:space-between;gap:var(--xtb-s3);margin:var(--xtb-s3) 0 var(--xtb-s2);}
.xtb-rules__count{font-size:var(--xtb-text-sm);color:var(--xtb-muted);font-variant-numeric:tabular-nums;}
.xtb-rules{list-style:none;margin:0;padding:0;}
.xtb-rule{display:flex;align-items:center;gap:var(--xtb-s3);min-height:40px;padding:0 4px 0 2px;border-bottom:1px solid var(--xtb-line);}
.xtb-rule:last-child{border-bottom:0;}
.xtb-rule__type{width:40px;flex-shrink:0;font-size:var(--xtb-text-sm);font-weight:700;color:var(--xtb-muted);}
.xtb-rule__type[data-type="regex"]{color:var(--xtb-regex);}
.xtb-rule__type[data-type="user"]{color:var(--xtb-accent-text);}
.xtb-rule__text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.xtb-rule__del{opacity:0;transition:opacity var(--xtb-dur-fast) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-rule:hover .xtb-rule__del,.xtb-rule__del:focus-visible{opacity:1;}
.xtb-rule__del:hover{color:var(--xtb-danger);}
.xtb-empty{padding:var(--xtb-s6) 0;text-align:center;font-size:var(--xtb-text-sm);color:var(--xtb-muted);}

/* ---------- banner (inline notice) ---------- */
.xtb-banner{display:flex;align-items:center;gap:var(--xtb-s3);margin-bottom:var(--xtb-s4);padding:10px 10px 10px 14px;
  border-radius:var(--xtb-r-md);background:var(--xtb-accent-soft);box-shadow:inset 0 0 0 1px var(--xtb-accent-line);}
.xtb-banner--warn{background:color-mix(in srgb,var(--xtb-warn) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xtb-warn) 40%,transparent);}
.xtb-banner__text{flex:1;min-width:0;font-size:var(--xtb-text-sm);}
.xtb-banner__actions{display:flex;gap:6px;flex-shrink:0;}

/* ---------- toast ---------- */
.xtb-toast-host{position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:var(--xtb-z-toast);
  display:flex;flex-direction:column;align-items:center;gap:var(--xtb-s2);pointer-events:none;}
.xtb-toast{display:flex;align-items:center;gap:10px;max-width:min(420px,calc(100vw - 32px));padding:10px 16px;
  border-radius:var(--xtb-r-pill);background:var(--xtb-ink);color:var(--xtb-on-ink);font-size:var(--xtb-text-sm);font-weight:600;
  box-shadow:var(--xtb-shadow-float);pointer-events:auto;opacity:0;transform:translateY(-8px);
  transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease);}
.xtb-toast.is-in{opacity:1;transform:none;}
.xtb-toast::before{content:"";width:8px;height:8px;border-radius:50%;flex-shrink:0;background:var(--xtb-accent);}
.xtb-toast--ok::before{background:var(--xtb-success);}
.xtb-toast--warn::before{background:var(--xtb-warn);}
.xtb-toast--err::before{background:var(--xtb-danger);}

/* ---------- image viewer bar (always dark glass, sits on photo viewer) ---------- */
.xtb-viewerbar{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:var(--xtb-z-viewer);
  display:flex;align-items:center;gap:2px;height:48px;padding:0 6px;border-radius:var(--xtb-r-pill);
  color:#f7f9f9;background:rgba(15,20,25,.66);-webkit-backdrop-filter:var(--xtb-blur);backdrop-filter:var(--xtb-blur);
  box-shadow:0 0 0 1px rgba(255,255,255,.10),0 12px 32px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08);
  font-family:var(--xtb-font);transition:opacity var(--xtb-dur) var(--xtb-ease),transform var(--xtb-dur) var(--xtb-ease);}
.xtb-viewerbar[hidden]{display:none;}
.xtb-viewerbar__btn{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;color:inherit;background:none;border:0;cursor:pointer;
  transition:background-color var(--xtb-dur-fast) var(--xtb-ease),transform var(--xtb-dur-fast) var(--xtb-ease);}
.xtb-viewerbar__btn:hover{background-color:rgba(255,255,255,.12);}
.xtb-viewerbar__btn:active{transform:scale(.92);}
.xtb-viewerbar__btn:focus-visible{outline:2px solid #1d9bf0;outline-offset:1px;}
.xtb-viewerbar__btn svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;}
.xtb-viewerbar__zoom{min-width:56px;text-align:center;font-size:var(--xtb-text-sm);font-weight:700;font-variant-numeric:tabular-nums;}
.xtb-viewerbar__sep{width:1px;height:20px;margin:0 6px;background:rgba(255,255,255,.16);}

/* ---------- responsive ---------- */
@media (max-width:560px){
  .xtb-modal{grid-template-rows:52px auto minmax(0,1fr);}
  .xtb-modal__body{display:contents;}
  .xtb-kbd{display:none;}
  .xtb-sidenav{flex-direction:row;gap:4px;padding:var(--xtb-s2);overflow-x:auto;overflow-y:hidden;
    border-right:0;border-bottom:1px solid var(--xtb-line);scrollbar-width:none;}
  .xtb-sidenav__item{flex-shrink:0;min-height:36px;gap:var(--xtb-s2);padding:0 10px;}
  .xtb-sidenav__item::before{left:12px;right:12px;top:auto;bottom:0;width:auto;height:2px;border-radius:2px 2px 0 0;transform:scaleX(.4);}
  .xtb-sidenav__item[aria-selected="true"]::before{transform:none;}
  .xtb-pane{padding:var(--xtb-s4);}
  .xtb-row{flex-wrap:wrap;}
  .xtb-field{flex-wrap:wrap;}
  .xtb-viewerbar{bottom:16px;}
  .xtb-fab,.xtb-scrolltop{right:16px;}
}

/* ---------- reduced motion ---------- */
@media (prefers-reduced-motion:reduce){
  [class*="xtb-"],[class*="xtb-"]::before,[class*="xtb-"]::after{
    transition-duration:.01ms !important;transition-delay:0s !important;animation-duration:.01ms !important;animation-iteration-count:1 !important;}
  .xtb-modal,.xtb-scrolltop,.xtb-toast{transform:none !important;}
}

/* ---------- tweet inline quick block ---------- */
.xtb-qb-btn{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;margin-left:4px;border:0;padding:0;border-radius:var(--xtb-r-pill);background:none;color:var(--xtb-muted);opacity:0;pointer-events:none;cursor:pointer;vertical-align:middle;flex-shrink:0;transition:opacity var(--xtb-dur-fast) var(--xtb-ease),color var(--xtb-dur-fast) var(--xtb-ease),background-color var(--xtb-dur-fast) var(--xtb-ease);}
article:not(article article):hover .xtb-qb-btn,article[data-testid="tweet"]:hover .xtb-qb-btn,.xtb-qb-btn:focus-visible{opacity:.6;pointer-events:auto;}
.xtb-qb-btn:hover{opacity:1;color:var(--xtb-danger);background-color:color-mix(in srgb,var(--xtb-danger) 12%,transparent);}
.xtb-qb-btn svg{width:14px;height:14px;display:block;}
`;

export default XTB_CSS;
