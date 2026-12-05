export const XBLOCK_CSS = `
#xtk-root .xtk-xb-add{display:flex;gap:8px;align-items:stretch;}
#xtk-root .xtk-addgroup{flex:1;min-width:0;display:flex;align-items:stretch;border:1px solid var(--xtk-border);border-radius:10px;
  background:var(--xtk-inner);overflow:hidden;transition:border-color .15s ease;}
#xtk-root .xtk-addgroup:focus-within{border-color:var(--xtk-primary);}
#xtk-root .xtk-addgroup .xtk-select{width:auto;flex-shrink:0;border:0;border-right:1px solid var(--xtk-border);border-radius:0;
  background-color:transparent;-webkit-appearance:none;appearance:none;padding:8px 22px 8px 10px;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238b98a5' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 7px center;background-size:10px;}
#xtk-root .xtk-addgroup .xtk-input{flex:1;min-width:0;border:0;border-radius:0;background:transparent;padding:8px 10px;}
#xtk-root .xtk-addbtn{flex-shrink:0;padding:0 16px;border-radius:10px;}
#xtk-root .xtk-select option{background:var(--xtk-panel);color:var(--xtk-text);}
#xtk-root .xtk-counter{margin:10px 0 8px;color:var(--xtk-primary);font-size:12px;}
#xtk-root .xtk-box{border:1px solid var(--xtk-border);border-radius:10px;overflow:hidden;background:var(--xtk-inner);}
#xtk-root .xtk-tabs{display:flex;border-bottom:1px solid var(--xtk-border);}
#xtk-root .xtk-tab{flex:1;text-align:center;padding:8px 0;cursor:pointer;font-weight:600;color:var(--xtk-sub);
  border-bottom:2px solid transparent;margin-bottom:-1px;transition:color .15s,border-color .15s;}
#xtk-root .xtk-tab:hover{color:var(--xtk-text);}
#xtk-root .xtk-tab.active{color:var(--xtk-text);border-bottom-color:var(--xtk-primary);}
#xtk-root .xtk-search{padding:8px;border-bottom:1px solid var(--xtk-border);background:var(--xtk-panel);}
#xtk-root .xtk-list{max-height:168px;overflow-y:auto;padding:0 4px;background:var(--xtk-panel);scrollbar-width:thin;}
#xtk-root .xtk-li{display:flex;justify-content:space-between;align-items:center;padding:8px 6px;border-bottom:1px solid var(--xtk-border);font-size:13px;}
#xtk-root .xtk-li:last-child{border-bottom:0;}
#xtk-root .xtk-li-t{flex:1;word-break:break-all;padding-right:10px;}
#xtk-root .xtk-li-del{color:var(--xtk-danger);cursor:pointer;font-size:12px;font-weight:600;padding:6px 10px;margin:-4px -6px;border-radius:6px;transition:background .15s;}
#xtk-root .xtk-li-del:hover{background:rgba(244,33,46,.12);}
#xtk-root .xtk-tag-re{color:var(--xtk-regex);border:1px solid var(--xtk-regex);border-radius:3px;padding:1px 4px;margin-right:6px;font-size:10px;}
#xtk-root .xtk-empty{color:var(--xtk-sub);font-size:12px;text-align:center;padding:14px 0;}
#xtk-root .xtk-links{display:flex;justify-content:center;gap:16px;margin-top:8px;font-size:11px;}
#xtk-root .xtk-link{color:var(--xtk-sub);cursor:pointer;padding:4px 2px;transition:color .15s;}
#xtk-root .xtk-link:hover{color:var(--xtk-text);}
#xtk-root .xtk-link-danger:hover{color:var(--xtk-danger);}
#xtk-root .xtk-link-primary:hover{color:var(--xtk-primary);}
#xtk-root .xtk-check{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--xtk-sub);margin-top:8px;cursor:pointer;user-select:none;}
#xtk-root .xtk-check input{margin:0;cursor:pointer;}

.xtk-qb-btn{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;margin-left:6px;border-radius:4px;
  color:#71767b;opacity:0;pointer-events:none;cursor:pointer;vertical-align:middle;flex-shrink:0;transition:opacity .15s ease,color .15s ease,background .15s ease;}
article:not(article article):hover .xtk-qb-btn,
article[data-testid="tweet"]:hover .xtk-qb-btn{opacity:0.48;pointer-events:auto;}
.xtk-qb-btn:hover{opacity:1 !important;color:#f4212e !important;background:rgba(244,33,46,.12);}
.xtk-qb-btn svg{width:13px;height:13px;display:block;}
`.trim();
