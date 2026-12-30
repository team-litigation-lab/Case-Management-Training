/* 🧩 EVERY LESSON SLIDE IN SEPARATE, SPACED BLOCKS (the standard for all the lesson decks)
   A Case Flow lesson slide stacks its parts on one white sheet: 💡 Why it matters, the numbered points (and the CM Red
   Flag beside them), a Milestone Steps rail, 📖 In plain English and ⚖ UPL Line. Run together they read as one
   crowded block, so each part is set apart here:
   · a clear gap between every part of the sheet;
   · each numbered point is its own light card, so the points never run into each other or into the Red Flag;
   · the Milestone Steps rail sits in its own panel, with a line between the steps.
   js/cm-slide-layout.js still enlarges the slide to fill its card: the gaps are measured with everything else, so a
   slide only grows as far as still fits with them.
   Also the 🎯 Ready for the Knowledge Check? slide: its questions sit in the middle of the sheet, not at the top with
   a blank band under them. Styles only; nothing on the slide changes. */
(function(){
"use strict";
if(typeof document === "undefined") return;
const S = "#lessonSlideWrap .cfx.cfx-lesson .cfx-sheet";
const R = "#lessonSlideWrap .cfx.cfx-ready .cfx-sheet";
const css = `
/* a gap between every part of a lesson sheet */
${S} > * + *{margin-top:16px !important;}
${S} > .cfx-whyline + *{margin-top:18px !important;}
${S} .cfx-split{column-gap:28px !important;row-gap:14px !important;}
/* each numbered point its own card */
${S} ol.cfx-points{gap:10px !important;}
${S} .cfx-split-ms ol.cfx-points{gap:10px 18px !important;}
${S} ol.cfx-points > li{background:#F7F8FB;border:1.5px solid #DFE3EC;border-radius:14px;padding:8px 14px 8px 10px !important;align-items:center !important;}
${S} ol.cfx-points > li::before{box-shadow:none !important;}
/* the Milestone Steps rail in its own panel, a line between the steps */
${S} .cfx-ms{background:#F7F8FB;border:1.5px solid #DFE3EC;border-radius:14px;padding:10px 16px 12px !important;margin-bottom:0 !important;}
${S} .cfx-ms-t{margin-bottom:8px !important;}
${S} .cfx-ms-rail{gap:0 !important;}
${S} .cfx-ms-rail > li{padding:12px 14px 0 !important;}
${S} .cfx-ms-rail > li:first-child{padding-left:0 !important;}
${S} .cfx-ms-rail > li + li{border-left:1.5px solid #DFE3EC;}
${S} .cfx-ms-n{box-shadow:none !important;}
@media(max-width:600px){ ${S} .cfx-ms-rail > li{padding:10px 0 0 12px !important;} ${S} .cfx-ms-rail > li + li{border-left:0;border-top:1.5px solid #DFE3EC;} }
/* a laptop (or any short window): the same blocks, closer together, so a long lesson still fits at full size */
@media (max-height:900px){
  ${S} > * + *{margin-top:6px !important;} ${S} > .cfx-whyline + *{margin-top:6px !important;}
  ${S} ol.cfx-points, ${S} .cfx-split-ms ol.cfx-points{gap:4px 12px !important;}
  ${S} ol.cfx-points > li{padding:0 8px 0 4px !important;border-width:1px;border-radius:10px;}
  ${S} .cfx-ms{padding:6px 12px 8px !important;} ${S} .cfx-ms-t{margin-bottom:4px !important;} ${S} .cfx-ms-rail > li{padding:8px 10px 0 !important;}
}
/* the shortest windows (a 768px-high laptop): the cards keep their tint, lose their borders, and sit close */
@media (max-height:800px){
  ${S} > * + *, ${S} > .cfx-whyline + *{margin-top:4px !important;}
  ${S} ol.cfx-points, ${S} .cfx-split-ms ol.cfx-points{gap:3px 12px !important;}
  ${S} ol.cfx-points > li{border:0 !important;padding:0 8px 0 2px !important;}
  ${S} .cfx-ms{border:0 !important;padding:4px 10px 6px !important;}
}
/* the Ready check: its questions in the middle of the sheet (auto margins: a long list still starts at the top) */
${R}{justify-content:flex-start !important;}
${R} > .cfx-lab-gate{margin-top:auto !important;margin-bottom:auto !important;}
/* …and each question its own centred block: the question, then its answers in a centred row, with room between them */
${R} .cfx-lab-gate{text-align:center !important;padding:14px 22px !important;}
${R} .cfx-lab-q{margin-top:16px !important;padding-top:14px;border-top:1.5px dashed #E8C49B;}
${R} .cfx-lab-q > span{display:block;text-align:center;}
${R} .cfx-lab-q .o{display:flex !important;flex-wrap:wrap;justify-content:center !important;gap:10px 12px !important;margin-top:10px !important;}
${R} .cfx-lab-q .r{text-align:center;}
/* the question stands out from its answers: white on a navy band, over its answers as dark-edged white buttons on grey */
${R} .cfx-lab-gate:not(.passed){background:#FFFFFF !important;border-color:#1E2340 !important;}
${R} .cfx-lab-q{padding:0 0 8px !important;border:1.5px solid #C3CADB !important;border-radius:12px;background:#E9EDF5;overflow:hidden;}
${R} .cfx-lab-q > span{background:#1E2340 !important;color:#FFFFFF !important;padding:5px 14px !important;}
${R} .cfx-lab-q .o{padding:0 10px;}
${R} .cfx-lab-q .o button{background:#FFFFFF !important;color:#12172B !important;border-color:#4A5472 !important;}
${R} .cfx-lab-q .o button:not(:disabled):is(:hover, :focus-visible){background:#FFF1E1 !important;border-color:#DB8437 !important;outline:none;box-shadow:0 0 0 2px #DB8437;}
${R} .cfx-lab-q.done .o button:not(.ok){color:#4A5472 !important;border-color:#A9B2C8 !important;}
${R} .cfx-lab-q .o button.ok{background:#1F6B42 !important;color:#FFFFFF !important;border-color:#1F6B42 !important;opacity:1 !important;}
${R} .cfx-lab-q .o button.no{background:#FBE9E4 !important;color:#7A2418 !important;border-color:#A63A2A !important;}
${R} .cfx-lab-q .r{color:#12172B !important;padding:0 14px;}
/* an answer's explanation makes the list longer than the sheet, which hides what runs over: it scrolls then, or the last question is cut off */
${R}:has(.cfx-lab-q .r:not([hidden])){overflow-y:auto !important;}
@media (max-height:900px){ ${R} .cfx-lab-gate{padding:8px 16px !important;} ${R} .cfx-lab-q{margin-top:8px !important;} ${R} .cfx-lab-q .o{gap:6px 10px !important;margin-top:6px !important;} }
`;
const add = () => { if(document.getElementById("cm-lesson-spacing")) return;
  const st = document.createElement("style"); st.id = "cm-lesson-spacing"; st.textContent = css; document.head.appendChild(st); };
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
})();
