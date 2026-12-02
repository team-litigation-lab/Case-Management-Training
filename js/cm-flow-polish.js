/* 🧹 FLOW POLISH (the dashboard)
   · the dashboard's day cards: one frame and no lines inside it. The orange bar along the header, the line under it, the
     line over the buttons and the lines between them are gone; the rows keep their own tints, which already separate them.
   Styles only. */
(function(){
"use strict";
if(typeof document === "undefined" || document.getElementById("cm-flow-polish")) return;
const css = `
html body .dash-main .module-card.mc-clean.mc-clean .mc-grid.mc-grid > button + button{margin-top:0;}
`;
const add = () => { if(document.getElementById("cm-flow-polish")) return;
  const st = document.createElement("style"); st.id = "cm-flow-polish"; st.textContent = css; document.head.appendChild(st); };
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
})();
