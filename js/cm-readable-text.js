/* Readable text around the slides: bold and at least 16px (the course's rule for slide type, carried to the screens the
   trainee reads beside them). The course crawler measured these at 10.5–15px or at weight 500–600:
   · the dashboard's day cards: 👁 Review Score / 🔁 Retake (12px) and Start, with ▶ Video still the bigger button (day-card-format.cjs) (the day's theme keeps its own fitted size,
     js/cm-day-card-polish.js, so three lines fit a laptop's narrow card);
   · the dashboard's Know Your Tools card, 🧪 Next activity and Open ↗ (13.5–15px);
   · the 🔔 Open your tools prompt's buttons (12–15.5px);
   · the slide navigation bar: Step N of M, Next up, Previous / Next, 🗺 Roadmap (10.5–14px), the Next up title on one
     line (… where it is long) so the bar is no taller than before so the slide above it keeps its room (fit.cjs, slide-type.cjs);
   · the 🧪 Practice hub's tiles, tabs, tool chips and legend (11.5–14px);
   · the Practice Lab's sidebar (13–15px; its heading line keeps its size: at 16px it wraps to two lines and the task
     frame below it scales its text under 16px);
   · the 💡 Tips panel (14–15px, its tool chips 11.5px, file names 11.5px at 500);
   · the Knowledge Check's answer options (15px at 500).
   Six ids' weight (html:not(#…)) beats the course's own id-weighted rules. Styles only, scoped to those screens; the slide content itself is fitted by js/cm-case-flow.js (fit.cjs). */
(function(){
  if(document.getElementById("cm-readable-text-css")) return;
  const st = document.createElement("style");
  st.id = "cm-readable-text-css";
  st.textContent = `
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .module-card .mc-grid .btn,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .mc-grid.mc-n3 > .btn{font-size:16px !important;font-weight:800 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-next-btn > span{font-size:16px !important;font-weight:700 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .dash-main .module-card .mc-grid > button.cm-dcf-video{font-size:18px !important;font-weight:800 !important;min-height:58px !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .kt-card.lsha-ucard small,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .kt-card.lsha-ucard b,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .kt-card.lsha-ucard .btn,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-next-foot .cm-next-btn,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .lsha-at-foot .lsha-at-open{font-size:16px !important;font-weight:800 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .kt-box .kt-daily .btn,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .kt-box .kt-box-foot .btn{font-size:16px !important;font-weight:800 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .slide-nav .slide-counter.sm-counter,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .slide-nav .nav-nextup > b,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .slide-nav .nav-nextup > span,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .slide-nav .np-wrap .btn,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .slide-nav > span > .btn{font-size:16px !important;font-weight:800 !important;line-height:1.1 !important;padding-top:6px !important;padding-bottom:6px !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .slide-nav .nav-nextup{max-width:min(320px,22vw) !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .slide-nav .nav-nextup > span{display:block !important;white-space:nowrap !important;overflow:hidden !important;text-overflow:ellipsis !important;line-height:1.15 !important;-webkit-line-clamp:none !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-m > span,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-k,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-loop,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-tab small,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cpi-legend > span,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-toolrow .cfx-tool,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-prog,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-tools > b,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-tab,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page .cf-px-m > span.go,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cf-px-page h1 > span{font-size:16px !important;font-weight:800 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .ctl-page .ctl-side > p,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .ctl-page .ctl-side li > button,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .ctl-page .ctl-side li > button > span{font-size:16px !important;font-weight:800 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-lt-pop h4{font-size:17px !important;font-weight:800 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-lt-pop li,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-lt-pop p,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-lt-pop .cfx-tool,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-lt-pop .dfl-file,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .cm-lt-pop button:not(.cm-lt-x){font-size:16px !important;font-weight:700 !important;}
html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .quiz-opt,html:not(#cmR1):not(#cmR2):not(#cmR3):not(#cmR4):not(#cmR5):not(#cmR6) .lesson-stage #lessonSlideWrap .quiz-opt{font-size:16px !important;font-weight:700 !important;}
`;
  document.head.appendChild(st);
})();
