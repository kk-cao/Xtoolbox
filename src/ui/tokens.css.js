// Xtoolbox tokens & styles (DESIGN.md).
export const XTB_CSS = `:root{--xtb-g:rgb(22 24 28/.74);--xtb-s:#16181c;--xtb-tn:rgb(255 255 255/.035);--xtb-h:rgb(231 233 234/.08);--xtb-p:rgb(231 233 234/.14);--xtb-f:rgb(255 255 255/.055);--xtb-line:rgb(255 255 255/.1);--xtb-l:#2f3336;--xtb-t:#e7e9ea;--xtb-m:#8e9399;--xtb-a:#1d9bf0;--xtb-at:#4cb0f5;--xtb-as:rgb(29 155 240/.14);--xtb-al:rgb(29 155 240/.38);--xtb-oi:#0f1419;--xtb-i:#eff3f4;--xtb-st:#33373b;--xtb-o:#3e4144;--xtb-d:#f4212e;--xtb-ok:#00ba7c;--xtb-w:#ffd400;--xtb-rx:#a78bfa;--xtb-sc:rgb(0 0 0/.56);--xtb-sm:0 0 0 1px rgb(255 255 255/.07),0 24px 64px rgb(0 0 0/.62),0 4px 16px rgb(0 0 0/.42);--xtb-sf:0 0 0 1px rgb(255 255 255/.08),0 8px 24px rgb(0 0 0/.5);--xtb-hl:inset 0 1px 0 rgb(255 255 255/.06);--xtb-fn:TwitterChirp,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;--xtb-e:cubic-bezier(.22,1,.36,1);--xtb-1:.14s var(--xtb-e);--xtb-2:.2s var(--xtb-e);--xtb-z-float:2147483600;--xtb-z-viewer:2147483640;--xtb-z-modal:2147483645}
:root[data-xtb-theme="dim"]{--xtb-g:rgb(30 39 50/.76);--xtb-s:#1e2732;--xtb-h:rgb(247 249 249/.08);--xtb-p:rgb(247 249 249/.14);--xtb-f:rgb(255 255 255/.06);--xtb-l:#38444d;--xtb-t:#f7f9f9;--xtb-m:#8b98a5;--xtb-as:rgb(29 155 240/.16);--xtb-al:rgb(29 155 240/.4);--xtb-i:#f7f9f9;--xtb-st:#3a4652;--xtb-o:#4b5866;--xtb-sc:rgb(5 10 15/.52);--xtb-sm:0 0 0 1px rgb(255 255 255/.07),0 24px 64px rgb(0 0 0/.5),0 4px 16px rgb(0 0 0/.3);--xtb-sf:0 0 0 1px rgb(255 255 255/.08),0 8px 24px rgb(0 0 0/.4)}
:root[data-xtb-theme="light"]{--xtb-g:rgb(255 255 255/.8);--xtb-s:#fff;--xtb-tn:rgb(15 20 25/.03);--xtb-h:rgb(15 20 25/.06);--xtb-p:rgb(15 20 25/.1);--xtb-f:rgb(15 20 25/.045);--xtb-line:rgb(15 20 25/.09);--xtb-l:#cfd9de;--xtb-t:#0f1419;--xtb-m:#536471;--xtb-a:#1478c8;--xtb-at:#1068b0;--xtb-as:rgb(20 120 200/.1);--xtb-al:rgb(20 120 200/.32);--xtb-oi:#fff;--xtb-i:#0f1419;--xtb-st:#fff;--xtb-o:#cfd9de;--xtb-d:#d3141f;--xtb-ok:#00875a;--xtb-w:#b25e00;--xtb-rx:#7c3aed;--xtb-sc:rgb(15 20 25/.3);--xtb-sm:0 0 0 1px rgb(15 20 25/.07),0 24px 64px rgb(15 20 25/.18),0 4px 16px rgb(15 20 25/.08);--xtb-sf:0 0 0 1px rgb(15 20 25/.08),0 8px 24px rgb(15 20 25/.14);--xtb-hl:inset 0 1px 0 rgb(255 255 255/.7)}
.xtb-ui,.xtb-nav,.xtb-viewerbar{font-family:var(--xtb-fn)}
.xtb-ui{color-scheme:dark;font-size:15px;line-height:1.4;color:var(--xtb-t);-webkit-font-smoothing:antialiased;text-align:left;&,& *,& *::before,& *::after{box-sizing:border-box}& svg{display:block;flex-shrink:0}& :focus{outline:none}}
:root[data-xtb-theme="light"] .xtb-ui{color-scheme:light;}
:where(.xtb-ui) :where(button,input,select){font:inherit;color:inherit;margin:0}
:where(.xtb-ui) :where(button){cursor:pointer;background:none;border:0;padding:0}
.xtb-ui :focus-visible,.xtb-nav:focus-visible,.xtb-switch input:focus-visible+.xtb-switch__track{outline:2px solid var(--xtb-a);outline-offset:2px}
.xtb-num,.xtb-seg__opt,.xtb-slider__value,.xtb-rules__count,.xtb-viewerbar__zoom{font-variant-numeric:tabular-nums}
.xtb-fab,.xtb-scrolltop,.xtb-modal,.xtb-viewerbar{-webkit-backdrop-filter:blur(24px) saturate(170%);backdrop-filter:blur(24px) saturate(170%)}
.xtb-nav,.xtb-modal__header,.xtb-brand,.xtb-sidenav__item,.xtb-row,.xtb-actions,.xtb-rules__meta,.xtb-rule,.xtb-banner,.xtb-toast,.xtb-viewerbar{display:flex;align-items:center}
.xtb-nav__inner,.xtb-kbd,.xtb-btn,.xtb-qb-btn{display:inline-flex;align-items:center}
.xtb-sidenav,.xtb-slider,.xtb-toast-host{display:flex;flex-direction:column}
.xtb-nav__icon,.xtb-fab,.xtb-scrolltop,.xtb-overlay,.xtb-iconbtn,.xtb-viewerbar__btn{display:grid;place-items:center}
.xtb-nav__inner,.xtb-fab,.xtb-scrolltop,.xtb-switch__track,.xtb-btn,.xtb-toast,.xtb-viewerbar,.xtb-qb-btn{border-radius:9999px}
.xtb-nav,.xtb-viewerbar__btn,.xtb-qb-btn{background:none;border:0;cursor:pointer}
.xtb-kbd,.xtb-pane__desc,.xtb-section__title,.xtb-row__hint,.xtb-seg__opt,.xtb-rules__count,.xtb-rule__type,.xtb-empty{font-size:13px;color:var(--xtb-m)}
.xtb-sidenav__label,.xtb-rule__text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.xtb-sidenav__item::before,.xtb-toast,.xtb-viewerbar{transition:opacity var(--xtb-2),transform var(--xtb-2)}
.xtb-sidenav__item,.xtb-iconbtn{transition:background-color var(--xtb-1),color var(--xtb-1)}
.xtb-fab .xtb-mark,.xtb-scrolltop svg,.xtb-sidenav__icon,.xtb-iconbtn svg,.xtb-viewerbar__btn svg{width:18px;height:18px}
.xtb-sidenav__icon,.xtb-iconbtn svg,.xtb-viewerbar__btn svg{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.xtb-section,.xtb-actions{border-top:1px solid var(--xtb-line)}
.xtb-modal__header,.xtb-rule{border-bottom:1px solid var(--xtb-line)}
.xtb-toast-host,.xtb-viewerbar{position:fixed;left:50%;transform:translateX(-50%)}
.xtb-scrolltop,.xtb-btn:disabled,.xtb-toast-host,.xtb-qb-btn{pointer-events:none}
.xtb-field,.xtb-field__group{display:flex;align-items:stretch}
.xtb-input,.xtb-select,.xtb-field__group{border:1px solid transparent;border-radius:8px;background:var(--xtb-f)}
.xtb-mark{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}
.xtb-mark__dot{transition:fill var(--xtb-2),stroke var(--xtb-2)}
.xtb-mark--on .xtb-mark__dot,.xtb-nav[data-active="true"] .xtb-mark__dot{fill:var(--xtb-a);stroke:var(--xtb-a)}
.xtb-nav{width:100%;padding:4px 0;color:var(--xtb-t);text-decoration:none;-webkit-tap-highlight-color:transparent;&:hover .xtb-nav__inner{background:var(--xtb-h)}&:active .xtb-nav__inner{background:var(--xtb-p)}&[aria-expanded="true"] .xtb-nav__label{font-weight:700}}
.xtb-nav__inner{gap:20px;max-width:100%;padding:12px;transition:background-color var(--xtb-1)}
.xtb-nav__icon{width:26.25px;height:26.25px}
.xtb-nav__label{font-size:20px;font-weight:400;line-height:24px;white-space:nowrap;padding-right:16px}
.xtb-nav--compact{justify-content:center;& .xtb-nav__label{display:none}}
@media (max-width:1264px){.xtb-nav__label{display:none}.xtb-nav{justify-content:center}}
.xtb-fab,.xtb-scrolltop{position:fixed;right:24px;bottom:24px;z-index:var(--xtb-z-float);color:var(--xtb-t);background:var(--xtb-g);box-shadow:var(--xtb-sf);transition:opacity var(--xtb-2),transform var(--xtb-2),background-color var(--xtb-1)}
.xtb-fab{width:36px;height:36px;opacity:.55;&:hover,&:focus-visible{opacity:1}}
.xtb-scrolltop{width:40px;height:40px;opacity:0;transform:translateY(8px);&.is-visible{opacity:1;transform:none;pointer-events:auto}&:hover{background:var(--xtb-s)}}
:root[data-xtb-fab] .xtb-scrolltop{bottom:72px}
.xtb-overlay{position:fixed;inset:0;z-index:var(--xtb-z-modal);padding:12px;background:var(--xtb-sc);opacity:0;visibility:hidden;transition:opacity var(--xtb-2),visibility 0s linear .2s;&.is-open{opacity:1;visibility:visible;transition:opacity var(--xtb-2),visibility 0s;& .xtb-modal{opacity:1;transform:none}}}
.xtb-modal{position:relative;display:grid;grid-template-rows:52px minmax(0,1fr);width:min(640px,100vw - 24px);height:min(480px,100dvh - 24px);border-radius:20px;overflow:hidden;background:var(--xtb-g);box-shadow:var(--xtb-sm),var(--xtb-hl);opacity:0;transform:translateY(8px) scale(.98);transition:opacity .24s var(--xtb-e),transform .24s var(--xtb-e)}
@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){.xtb-modal,.xtb-fab,.xtb-scrolltop{background:var(--xtb-s)}}
.xtb-modal__header{gap:12px;padding:0 12px 0 20px}
.xtb-brand{gap:10px;margin-right:auto;min-width:0;& .xtb-mark{width:22px;height:22px}}
.xtb-brand__name{font-size:17px;font-weight:800;letter-spacing:-.02em}
.xtb-kbd{gap:4px;& kbd{font:inherit;font-weight:600;min-width:22px;height:22px;padding:0 6px;display:inline-grid;place-items:center;border:1px solid var(--xtb-l);border-bottom-width:2px;border-radius:6px;color:var(--xtb-t)}}
.xtb-modal__body{display:grid;grid-template-columns:228px minmax(0,1fr);min-height:0}
.xtb-sidenav{gap:2px;padding:12px 8px;background:var(--xtb-tn);border-right:1px solid var(--xtb-line);overflow-y:auto}
.xtb-sidenav__item{position:relative;gap:10px;min-height:44px;padding:0 10px 0 12px;border-radius:8px;color:var(--xtb-m);cursor:pointer;user-select:none;&:hover,&[aria-selected="true"]{background:var(--xtb-h);color:var(--xtb-t)}&::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:0 3px 3px 0;background:var(--xtb-a);opacity:0;transform:scaleY(.4)}&[aria-selected="true"]::before{opacity:1;transform:none}&[data-enabled="false"] .xtb-sidenav__label{opacity:.6}}
.xtb-sidenav__icon{stroke-width:1.75}
.xtb-sidenav__label{font-size:14px;font-weight:600}
.xtb-pane{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:20px 24px 24px;scrollbar-width:thin;scrollbar-color:var(--xtb-l) transparent}
.xtb-pane__head{display:flex;align-items:flex-start;gap:16px;padding-bottom:16px}
.xtb-pane__titles,.xtb-row__text{flex:1;min-width:0}
.xtb-pane__title{margin:0;font-size:17px;font-weight:700;line-height:1.3;letter-spacing:-.01em}
.xtb-pane__desc{margin:4px 0 0;max-width:52ch}
.xtb-pane[data-enabled="false"] :is(.xtb-section,.xtb-actions){opacity:.5;pointer-events:none;}
.xtb-section{padding:16px 0;transition:opacity var(--xtb-2)}
.xtb-section__title{margin:0 0 8px;font-weight:700}
.xtb-row{justify-content:space-between;gap:16px;min-height:44px;padding:6px 0}
.xtb-row__label{display:block;font-weight:500}
.xtb-row__hint{display:block;margin-top:2px}
.xtb-actions{justify-content:flex-end;gap:8px;padding-top:16px}
.xtb-actions__lead{margin-right:auto}
.xtb-switch{position:relative;display:inline-flex;flex-shrink:0;width:36px;height:20px;cursor:pointer;& input,& .xtb-switch__track{position:absolute;inset:0}& input{width:100%;height:100%;margin:0;opacity:0;cursor:pointer;z-index:1}& input:checked+.xtb-switch__track{background:var(--xtb-a)}& input:checked+.xtb-switch__track::after{transform:translateX(16px)}& input:disabled+.xtb-switch__track{opacity:.4}}
.xtb-switch--xtb-sm{width:28px;height:16px;& .xtb-switch__track::after{width:12px;height:12px}& input:checked+.xtb-switch__track::after{transform:translateX(12px)}}
.xtb-switch__track{background:var(--xtb-o);transition:background-color var(--xtb-2);&::after{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgb(0 0 0/.3);transition:transform var(--xtb-2)}}
.xtb-seg{display:inline-flex;flex-shrink:0;padding:3px;gap:2px;border-radius:10px;background:var(--xtb-f)}
.xtb-seg--xtb-block{display:flex;width:100%}
.xtb-seg__opt{flex:1;min-width:56px;height:30px;padding:0 12px;border-radius:7px;font-weight:600;white-space:nowrap;transition:background-color var(--xtb-1),color var(--xtb-1),box-shadow var(--xtb-1);&:hover{color:var(--xtb-t)}&[aria-checked="true"]{background:var(--xtb-st);color:var(--xtb-t);box-shadow:0 1px 2px rgb(0 0 0/.18),0 0 0 .5px var(--xtb-line)}}
.xtb-lang{padding:2px;& .xtb-seg__opt{min-width:34px;height:24px;padding:0 8px;font-size:12px}}
.xtb-slider{gap:10px;padding:6px 0}
.xtb-slider__head{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
.xtb-slider__value{font-weight:700;color:var(--xtb-t)}
.xtb-range{--xtb-fill:50%;--xtb-th:0 0 0 1px rgb(0 0 0/.08),0 1px 4px rgb(0 0 0/.35);-webkit-appearance:none;appearance:none;width:100%;height:20px;margin:0;background:transparent;cursor:pointer;&::-webkit-slider-runnable-track{height:4px;border-radius:9999px;background:linear-gradient(to right,var(--xtb-a) var(--xtb-fill),var(--xtb-o) var(--xtb-fill))}&::-moz-range-track{height:4px;border-radius:9999px;background:var(--xtb-o)}&::-moz-range-progress{height:4px;border-radius:9999px;background:var(--xtb-a)}&::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:#fff;box-shadow:var(--xtb-th);transition:transform var(--xtb-1)}&::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:#fff;box-shadow:var(--xtb-th)}&:active::-webkit-slider-thumb{transform:scale(1.15)}&:focus-visible{outline:none}&:focus-visible::-webkit-slider-thumb{box-shadow:0 0 0 3px var(--xtb-al),0 1px 4px rgb(0 0 0/.35)}}
.xtb-input,.xtb-select{height:36px;min-width:0;padding:0 12px;color:var(--xtb-t);font-size:15px;transition:border-color var(--xtb-1),background-color var(--xtb-1);&:hover{border-color:var(--xtb-line)}&:focus-visible{outline:none;border-color:var(--xtb-a);background:transparent}}
.xtb-input::placeholder{color:var(--xtb-m)}
.xtb-select{-webkit-appearance:none;appearance:none;padding-right:28px;cursor:pointer;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b98a5' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 10px center;background-size:12px;& option{background:var(--xtb-s);color:var(--xtb-t)}}
.xtb-field{gap:8px}
.xtb-field__group{flex:1;min-width:0;transition:border-color var(--xtb-1);&:focus-within{border-color:var(--xtb-a)}& .xtb-select,& .xtb-input{border:0;border-radius:0;background-color:transparent;height:34px}& .xtb-select{flex-shrink:0;border-right:1px solid var(--xtb-line)}& .xtb-input{flex:1}& .xtb-input:focus-visible,& .xtb-select:focus-visible{border-color:var(--xtb-line)}}
.xtb-btn{justify-content:center;gap:6px;height:36px;padding:0 16px;flex-shrink:0;font-size:13px;font-weight:700;white-space:nowrap;transition:background-color var(--xtb-1),color var(--xtb-1),opacity var(--xtb-1),box-shadow var(--xtb-1);&:disabled{opacity:.4}}
.xtb-btn--xtb-sm{height:30px;padding:0 12px}
.xtb-btn--xtb-primary{background:var(--xtb-i);color:var(--xtb-oi);&:hover{opacity:.88}}
.xtb-btn--xtb-secondary{color:var(--xtb-t);box-shadow:inset 0 0 0 1px var(--xtb-l);&:hover{background:var(--xtb-h)}}
.xtb-btn--xtb-ghost{color:var(--xtb-at);padding:0 10px;&:hover{background:var(--xtb-as)}}
.xtb-btn--xtb-danger{color:var(--xtb-d);box-shadow:inset 0 0 0 1px currentColor;&:hover{background:var(--xtb-h)}}
.xtb-iconbtn{width:34px;height:34px;flex-shrink:0;border-radius:50%;color:var(--xtb-m);&:hover{background:var(--xtb-h);color:var(--xtb-t)}}
.xtb-rules__meta{justify-content:space-between;gap:12px;margin:12px 0 8px}
.xtb-rules{list-style:none;margin:0;padding:0}
.xtb-rule{gap:12px;min-height:40px;padding:0 4px 0 2px;&:last-child{border-bottom:0}&:hover .xtb-rule__del{opacity:1}}
.xtb-rule__type{width:40px;flex-shrink:0;font-weight:700;&[data-type="regex"]{color:var(--xtb-rx)}&[data-type="user"]{color:var(--xtb-at)}}
.xtb-rule__del{opacity:0;transition:opacity var(--xtb-1),background-color var(--xtb-1),color var(--xtb-1);&:focus-visible{opacity:1}&:hover{color:var(--xtb-d)}}
.xtb-empty{padding:24px 0;text-align:center}
.xtb-banner{gap:12px;margin-bottom:16px;padding:10px 10px 10px 14px;border-radius:12px;background:var(--xtb-as);box-shadow:inset 0 0 0 1px var(--xtb-al)}
.xtb-banner--xtb-warn{background:color-mix(in srgb,var(--xtb-w) 12%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--xtb-w) 40%,transparent)}
.xtb-banner__text{flex:1;min-width:0;font-size:13px}
.xtb-banner__actions{display:flex;gap:6px;flex-shrink:0}
.xtb-toast-host{top:24px;z-index:2147483646;align-items:center;gap:8px}
.xtb-toast{gap:10px;max-width:min(420px,100vw - 32px);padding:10px 16px;background:var(--xtb-i);color:var(--xtb-oi);font-size:13px;font-weight:600;box-shadow:var(--xtb-sf);pointer-events:auto;opacity:0;transform:translateY(-8px);&.is-in{opacity:1;transform:none}&::before{content:"";width:8px;height:8px;border-radius:50%;flex-shrink:0;background:var(--xtb-a)}}
.xtb-toast--xtb-ok::before{background:var(--xtb-ok)}
.xtb-toast--xtb-warn::before{background:var(--xtb-w)}
.xtb-toast--xtb-err::before{background:var(--xtb-d)}
.xtb-viewerbar{bottom:24px;z-index:var(--xtb-z-viewer);gap:2px;height:48px;padding:0 6px;color:#f7f9f9;background:rgb(15 20 25/.66);box-shadow:0 0 0 1px rgb(255 255 255/.1),0 12px 32px rgb(0 0 0/.45),inset 0 1px 0 rgb(255 255 255/.08);&[hidden]{display:none}}
.xtb-viewerbar__btn{width:36px;height:36px;border-radius:50%;color:inherit;transition:background-color var(--xtb-1),transform var(--xtb-1);&:hover{background:rgb(255 255 255/.12)}&:active{transform:scale(.92)}&:focus-visible{outline:2px solid #1d9bf0;outline-offset:1px}}
.xtb-viewerbar__zoom{min-width:56px;text-align:center;font-size:13px;font-weight:700}
.xtb-viewerbar__sep{width:1px;height:20px;margin:0 6px;background:rgb(255 255 255/.16)}
@media (max-width:560px){.xtb-modal{grid-template-rows:52px auto minmax(0,1fr)}.xtb-modal__body{display:contents}.xtb-kbd{display:none}.xtb-sidenav{flex-direction:row;gap:4px;padding:8px;overflow-x:auto;overflow-y:hidden;border-right:0;border-bottom:1px solid var(--xtb-line);scrollbar-width:none}.xtb-sidenav__item{flex-shrink:0;min-height:36px;gap:8px;padding:0 10px;&::before{left:12px;right:12px;top:auto;bottom:0;width:auto;height:2px;border-radius:2px 2px 0 0;transform:scaleX(.4)}&[aria-selected="true"]::before{transform:none}}.xtb-pane{padding:16px}.xtb-row,.xtb-field{flex-wrap:wrap}.xtb-viewerbar{bottom:16px}.xtb-fab,.xtb-scrolltop{right:16px}}
@media (prefers-reduced-motion:reduce){[class*="xtb-"],[class*="xtb-"]::before,[class*="xtb-"]::after{transition-duration:.01ms!important;transition-delay:0s!important;animation-duration:.01ms!important;animation-iteration-count:1!important}.xtb-modal,.xtb-scrolltop,.xtb-toast{transform:none!important}}
.xtb-qb-btn{justify-content:center;width:20px;height:20px;margin-left:4px;padding:0;color:var(--xtb-m);opacity:0;vertical-align:middle;flex-shrink:0;transition:opacity var(--xtb-1),color var(--xtb-1),background-color var(--xtb-1);& svg{width:14px;height:14px;display:block}}
article:not(article article):hover .xtb-qb-btn,article[data-testid="tweet"]:hover .xtb-qb-btn,.xtb-qb-btn:focus-visible{opacity:.6;pointer-events:auto}
.xtb-qb-btn:hover{opacity:1;color:var(--xtb-d);background:color-mix(in srgb,var(--xtb-d) 12%,transparent)}
.xtb-loc-badge{display:inline-flex;align-items:center;gap:4px;flex-shrink:0;margin:0 0 0 6px;padding:1px 6px;border-radius:9999px;font-family:var(--xtb-fn);font-size:12px;font-weight:500;line-height:1.35;color:var(--xtb-m);background:var(--xtb-f);border:1px solid var(--xtb-line);vertical-align:middle;white-space:nowrap;cursor:default;user-select:none}
.xtb-loc-badge::before,.xtb-loc-badge::after{content:none!important}
.xtb-loc-badge--flag{padding:0 3px;background:transparent;border-color:transparent}
.xtb-loc-badge--warn{border-color:color-mix(in srgb,var(--xtb-w) 45%,transparent);background:color-mix(in srgb,var(--xtb-w) 10%,transparent)}
.xtb-loc-badge__flag{width:14px;height:14px;display:inline-block;flex-shrink:0;object-fit:contain}
.xtb-loc-badge__emoji{font-size:13px;line-height:1}
.xtb-loc-badge__warn{color:var(--xtb-w);font-weight:800;font-size:11px;line-height:1;margin-left:1px}`;
export default XTB_CSS;
