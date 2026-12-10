/* 🧪 PRACTICE LAB ACTIVITIES, EASY TO TELL APART (the owner: "make sure that the practice lab activities are easily
   identified", in the decks' master style: js/lsh-academy-ui.js)
   Every activity carries the same identity wherever it is shown, one colour and one icon for its kind:
     🎯 Skill Building (the day's graded build) · amber   📁 Required: Backup File Maintenance · coral
     🧪 Skill Activity k of N (the Practice Lab's side exercises) · emerald
   · the deck: an activity's slide (js/cm-task-lab.js, its card) is framed in its colour, flagged "🧪 PRACTICE LAB ·
     ACTIVITY k OF N" over its title, its kind in a solid pill; the day's list beside it shows each activity's kind;
     the 🧪 Practice Lab slide lists the Skill Activities as emerald cards, whole titles;
   · 🧪 Practice: each day's tiles take their kind's colour and pill (a Skill Activity is numbered), with a legend;
   · the Practice Lab page: its frame, header pill and the day's list in the same colours.
   The kind comes from cmTaskLab.kind (js/cm-task-lab.js). Presentation only: no handler, key or score is touched. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined") return;
const X = ":not(#cpiX):not(.cpiX1):not(.cpiX2):not(.cpiX3):not(.cpiX4)", XX = X + X + X;
const C = {skill: ["#F59E0B", "#FEF3C7", "#92400E"], drive: ["#EF4444", "#FEE2E2", "#991B1B"], side: ["#10B981", "#D1FAE5", "#065F46"]};
const kindOf = (dayId, li) => { try{ const d = DAYS.find(x => x.id === dayId); return d && window.cmTaskLab && cmTaskLab.kind ? cmTaskLab.kind(d, li) : null; }catch(e){ return null; } };
const args = el => { const m = /\((\d+)\s*,\s*(\d+)/.exec(el.getAttribute("onclick") || ""); return m ? [+m[1], +m[2]] : null; };

/* the 🧪 Practice page's tiles and the 🧪 Practice Lab slide: their kind, from the activity each one opens */
function decorate(){
  document.querySelectorAll(".cf-px-tile[onclick]:not([data-kind])").forEach(t => {
    const a = args(t), k = a && kindOf(a[0], a[1]); if(!k) return;
    t.setAttribute("data-kind", k.kind);
    const tag = t.querySelector(".cf-px-loop"); if(tag){ tag.textContent = k.label.replace("Skill Activity", "Skill activity"); tag.setAttribute("data-kind", k.kind); }
  });
  document.querySelectorAll(".cf-px-day").forEach(day => {
    if(day.querySelector(".cpi-legend") || !day.querySelector(".cf-px-tile[data-kind]")) return;
    const g = day.querySelector(".cf-px-grid"); if(!g) return;
    const l = document.createElement("div"); l.className = "cpi-legend"; l.setAttribute("aria-label", "What each colour means");
    l.innerHTML = `<span data-kind="skill">🎯 Skill Building: today's graded build</span><span data-kind="drive">📁 Required: Backup File Maintenance</span><span data-kind="side">🧪 Skill Activity: a short Practice Lab exercise</span>`;
    g.parentNode.insertBefore(l, g);
  });
  document.querySelectorAll(".cfx-lab.dl-side .cfx-lab-list button[onclick]:not([data-kind])").forEach(b => {
    b.setAttribute("data-kind", "side");
    const t = b.querySelector(".t"), full = String(b.getAttribute("title") || "").replace(/: go to this side exercise$/, "");
    if(t && full && /…$/.test(t.textContent)) t.textContent = full;   // the whole title: the card wraps it
  });
}
let queued = false;
const soon = () => { if(queued) return; queued = true; requestAnimationFrame(() => { queued = false; try{ decorate(); }catch(e){} }); };
new MutationObserver(soon).observe(document.documentElement, {childList: true, subtree: true});
document.addEventListener("DOMContentLoaded", soon); soon();

const pill = (k) => `[data-kind="${k}"]`;
const css = [];
for(const [k, [c, bg, ink]] of Object.entries(C)){
  css.push(`
/* ${k}: the deck's activity slide */
html body .ctl-card${pill(k)}${XX}{border-color:${c} !important;box-shadow:0 0 0 3px ${c}, 0 18px 40px -22px rgba(15,23,42,.65) !important;}
html body .ctl-card${pill(k)} .cfx-ribbon${XX}{border-bottom:3px solid ${c} !important;}
html body .ctl-card${pill(k)} .cfx-what-k${XX}{background:${c} !important;color:#0F172A !important;border-color:${c} !important;}
html body .ctl-card${pill(k)} .cfx-deck-head::before{background:${c};}
html body .ctl-card .ctl-list li${pill(k)}${XX}{border-left:5px solid ${c} !important;}
html body .ctl-card .ctl-list li${pill(k)}.on${XX}{box-shadow:inset 0 0 0 2px ${c} !important;}
/* ${k}: 🧪 Practice's tiles */
html body .cf-px-tile${pill(k)}${XX}{border:1px solid #CBD5E1 !important;border-left:6px solid ${c} !important;border-radius:12px !important;background:#FFFFFF !important;}
html body .cf-px-tile${pill(k)} .cf-px-loop${XX}, html body .cpi-legend > span${pill(k)}${XX}, html body .cpi-tag${pill(k)}${XX}{background:${bg} !important;color:${ink} !important;border:1px solid ${c} !important;}
html body .cf-px-tile${pill(k)} .cf-px-k${XX}{color:${ink} !important;}
/* ${k}: the Practice Lab page */
html body .ctl-page${pill(k)} .ctl-stage${XX}{border:3px solid ${c} !important;}
html body .ctl-page${pill(k)} .ctl-stage .cfx-what-k${XX}{background:${c} !important;color:#0F172A !important;border-color:${c} !important;}
html body .ctl-page .ctl-side button${pill(k)}${XX}{border-left:5px solid ${c} !important;}`);
}
css.push(`
/* the deck's activity slide: flagged PRACTICE LAB over its title, so it never reads as a lesson */
html body .ctl-card .cfx-deck-head${XX}{flex-wrap:nowrap !important;align-items:center !important;}
html body .ctl-card .cfx-deck-head .cfx-deck-title${XX}{flex:1 1 auto;min-width:0;}
html body .ctl-card .cfx-deck-head[data-pl]::before{content:attr(data-pl);order:-1;flex:0 0 auto;margin:0 12px 0 0;padding:5px 14px;border-radius:999px;color:#0F172A;font:800 16px/1.2 'League Spartan','Plus Jakarta Sans',sans-serif;letter-spacing:.06em;white-space:nowrap;align-self:center;}
html body .ctl-card .cfx-what-k${XX}{font-size:16px !important;font-weight:800 !important;padding:4px 14px !important;border-radius:999px !important;}
html body .ctl-card .ctl-scn${XX}{background:#0F172A !important;color:#FFFFFF !important;border-radius:12px !important;padding:10px 14px !important;font-size:18px !important;line-height:1.45 !important;}
html body .ctl-card .ctl-scn b${XX}{display:inline-block;margin-right:8px;padding:2px 10px;border-radius:999px;border:1px solid rgba(245,158,11,.7);color:#F59E0B !important;}
html body .ctl-card .ctl-go${XX}{background:linear-gradient(135deg,#F59E0B 0%,#D97706 100%) !important;color:#0F172A !important;}
html body .ctl-card .ctl-list${XX}{gap:4px !important;padding:8px !important;}
html body .ctl-card .ctl-list li${XX}{background:#FFFFFF;border:1px solid #E2E8F0;border-radius:8px !important;padding:3px 8px !important;}
html body .ctl-card .ctl-list li.on${XX}{background:#0F172A !important;color:#FFFFFF !important;}
/* the 🧪 Practice Lab slide: the Skill Activities as emerald cards, whole titles, the rule in a gold-bordered callout */
html body .cfx-lab.dl-side .dl-side-lead${XX}{display:block;max-width:900px;margin:0 auto 14px !important;padding:10px 18px;border:2px solid #F59E0B;border-radius:12px;background:#FFFBEB;text-align:center !important;font-size:18px !important;font-weight:800 !important;color:#0F172A !important;}
html body .cfx-lab.dl-side .cfx-lab-list${XX}{grid-template-columns:1fr !important;gap:8px !important;max-width:1060px;margin:0 auto !important;width:100%;}
html body .cfx-lab.dl-side .cfx-lab-list .tt${XX}{display:flex;flex-direction:column;gap:2px;font-size:18px !important;}
html body .cfx-lab.dl-side .cfx-lab-list button${XX}{background:#FFFFFF !important;border:1px solid #CBD5E1 !important;border-left:6px solid #10B981 !important;border-radius:12px !important;padding:8px 16px !important;gap:14px !important;align-items:center !important;}
html body .cfx-lab.dl-side .cfx-lab-list button:hover${XX}{background:#ECFDF5 !important;}
html body .cfx-lab.dl-side .cfx-lab-list .n${XX}{background:#10B981 !important;color:#0F172A !important;width:30px !important;height:30px !important;line-height:30px !important;font-size:16px !important;}
html body .cfx-lab.dl-side .cfx-lab-list .t${XX}{white-space:normal !important;overflow:visible !important;text-overflow:clip !important;}
/* 🧪 Practice: the tiles' kind pill, whole titles, and the legend */
html body .cf-px-tile .cf-px-loop${XX}{display:inline-flex;align-items:center;border-radius:999px !important;padding:3px 10px !important;font-weight:800 !important;font-size:12.5px !important;letter-spacing:.02em;}
html body .cf-px-tile .cf-px-t${XX}, html body .cf-px-tile b${XX}{-webkit-line-clamp:unset !important;display:block !important;overflow:visible !important;white-space:normal !important;text-overflow:clip !important;}
html body .cpi-legend${XX}{display:flex;flex-wrap:wrap;gap:6px 10px;margin:0 0 10px;}
html body .cpi-legend > span${XX}{border-radius:999px;padding:3px 12px;font:800 12.5px/1.4 'Plus Jakarta Sans',sans-serif;}
/* the Practice Lab page: its kind, beside the title */
html body .ctl-page .cpi-tag${XX}{font-style:normal;border-radius:999px;padding:3px 12px;font:800 13px/1.4 'Plus Jakarta Sans',sans-serif;}
@media (prefers-reduced-motion: no-preference){ html body .ctl-card .ctl-list li.on${XX}{animation:cpiPulse 2.4s ease-in-out infinite;} }
@keyframes cpiPulse{0%,100%{filter:none;}50%{filter:brightness(1.18);}}
`);
const st = document.createElement("style"); st.id = "cm-practice-id"; st.textContent = css.join("\n");
const put = () => document.head.appendChild(st);   // last in <head>: after the design files
put(); document.addEventListener("DOMContentLoaded", put); window.addEventListener("load", put);
})();
