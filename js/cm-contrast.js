/* Readable contrast (WCAG AA, 4.5:1 for text) where white or orange text sat on orange, found by the course crawler:
   · the Training Agenda's step numbers (white on #F08A2C, 2.5:1) and its day label (#B5561A on #F6D2AC, 3.4:1);
   · the Audit & the Finished Set step numbers (white on #DB8437, 2.9:1).
   · the slides window's footer bar (and its copy in Presenter view): meant to be clear over the dark stage with a faint
     "Step N of M", it was drawn white (js/lsh-academy-ui.js .slide-nav, at id weight) under that pale text, a blank
     white bar on the shared screen. Three ids' weight here keeps it clear.
   The darker orange #A85A17 keeps the LSH orange family and carries white text at 4.9:1. Styles only. */
(function(){
  if(document.getElementById("cm-contrast-css")) return;
  const st = document.createElement("style");
  st.id = "cm-contrast-css";
  st.textContent = `
.cfx-ag-n,.cfx-agenda .cfx-ag-n{background:#A85A17 !important;color:#fff !important;}
.cfx-th-cont,.cfx-fw-t,.cfx-ag-day:not(.cfx-ag-side .cfx-ag-day){color:#7A3E0C !important;}
.cfx-aud-n{background:#A85A17 !important;color:#fff !important;}
#audienceRoot:not(#cmC1):not(#cmC2) .lesson-stage > .cf-stage-card ~ .slide-nav,
.pv-mirror:not(#cmC1):not(#cmC2):not(#cmC3) .lesson-stage > .cf-stage-card ~ .slide-nav{background:transparent !important;border-color:transparent !important;box-shadow:none !important;}
.pv-mirror:not(#cmC1):not(#cmC2):not(#cmC3) .lesson-stage > .cf-stage-card ~ .slide-nav .slide-counter.sm-counter{background:rgba(255,255,255,.08) !important;border-color:rgba(255,255,255,.14) !important;color:#E6E8F2 !important;}
`;
  document.head.appendChild(st);
})();
