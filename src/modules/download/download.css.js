export default `
[data-xtb-share=""]:not([aria-expanded="true"]),
[data-xtb-share][aria-expanded="true"] + .xtb-download,
.xtb-download[hidden],.xtb-dl-dialog [hidden]{display:none!important}
.xtb-download{cursor:pointer}
.xtb-download svg{display:block;flex:none;pointer-events:none}
.xtb-download:focus-visible{outline:2px solid var(--xtb-a);outline-offset:1px;border-radius:50%}
.xtb-download-legacy{display:inline-grid;place-items:center;width:34px;height:34px;margin:-7px;border:0;padding:0;background:transparent;border-radius:50%;color:var(--xtb-m)}
.xtb-download-legacy svg{width:18.75px;height:18.75px}
.xtb-download-legacy:hover{color:var(--xtb-at);background:var(--xtb-as)}
.xtb-dl-dialog{position:fixed;inset:0;width:min(456px, 100vw - 24px);height:fit-content;max-height:calc(100dvh - 32px);margin:auto;padding:0;border:0;border-radius:20px;background:var(--xtb-s);box-shadow:var(--xtb-sm),var(--xtb-hl);overflow:hidden}
.xtb-dl-dialog[open]{display:flex;flex-direction:column}
.xtb-dl-dialog::backdrop{background:var(--xtb-sc)}
.xtb-dl-head,.xtb-dl-foot,.xtb-dl-row,.xtb-dl-label{display:flex;align-items:center;gap:10px}
.xtb-dl-head{padding:12px 12px 12px 20px;border-bottom:1px solid var(--xtb-line)}
.xtb-dl-head h2{margin-right:auto}
.xtb-dl-foot{padding:14px 18px 14px 10px;justify-content:space-between;border-top:1px solid var(--xtb-line)}
.xtb-dl-foot .xtb-btn--xtb-primary{min-width:92px}
.xtb-dl-list{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:0 16px}
.xtb-dl-row{min-height:76px;padding:10px 2px}
.xtb-dl-row+.xtb-dl-row{border-top:1px solid var(--xtb-line)}
.xtb-dl-label{flex:1;min-width:0;font-weight:600;overflow-wrap:anywhere}
.xtb-dl-label img{width:52px;height:52px;object-fit:cover;border-radius:9px;background:var(--xtb-f);flex:none}
.xtb-dl-label input{width:17px;height:17px;accent-color:var(--xtb-a);flex:none}
.xtb-dl-label:has(input),.xtb-dl-label input{cursor:pointer}
.xtb-dl-row .xtb-select{max-width:48%;font-size:14px;font-variant-numeric:tabular-nums}
.xtb-dl-row .xtb-iconbtn:hover{color:var(--xtb-at)}
.xtb-dl-row .xtb-iconbtn:disabled{opacity:.4;cursor:default}
.xtb-dl-status{font-size:13px;color:var(--xtb-m);padding:12px 20px}
.xtb-dl-status[data-error="true"]{color:var(--xtb-t)}
@media(max-width:420px){
 .xtb-dl-list{padding:0 10px}
 .xtb-dl-row,.xtb-dl-label{gap:6px}
 .xtb-dl-label img{width:36px;height:36px}
 .xtb-dl-label span{font-size:13px}
 .xtb-dl-row .xtb-select{font-size:13px;padding-left:8px}
 .xtb-dl-head{padding-left:14px;gap:4px}
 .xtb-dl-head .xtb-btn{padding:0 6px}
}
`;
