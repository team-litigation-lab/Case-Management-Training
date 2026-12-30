/* 🧪 PRACTICE LAB ACTIVITIES, EASY TO TELL APART (the owner: "make sure that the practice lab activities are easily
   identified", in the decks' master style: js/lsh-academy-ui.js)
   Every activity carries the same identity wherever it is shown, one colour and one icon for its kind:
     🎯 Skill Building (the day's graded build) · soft orange   📁 Required: Backup File Maintenance · soft blue
     🧪 Skill Activity k of N (the Practice Lab's side exercises) · soft green
   · the deck: an activity's slide (js/cm-task-lab.js, its card) keeps the deck's one gold frame, is flagged "🧪 PRACTICE LAB ·
     ACTIVITY k OF N" over its title, its kind in a solid pill; the day's list beside it shows each activity's kind;
     the 🧪 Practice Lab slide lists the Skill Activities as soft green cards, whole titles;
   · 🧪 Practice: each day's tiles take their kind's colour and pill (a Skill Activity is numbered), with a legend;
   · the Practice Lab page: its frame, header pill and the day's list in the same colours.
   The kind comes from cmTaskLab.kind (js/cm-task-lab.js). Presentation only: no handler, key or score is touched. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined") return;
const X = ":not(#cpiX):not(.cpiX1):not(.cpiX2):not(.cpiX3):not(.cpiX4)", XX = X + X + X;
// quiet tones that sit with the deck's navy and LSH orange: no red (it read as an error on a required activity)
const C = {skill: ["#E3A062", "#FBEFE3", "#8A4A14"], drive: ["#A9BBDD", "#E9EEF8", "#2C3F6B"], side: ["#9CC7BA", "#E6F2EE", "#1F5A4B"]};
const kindOf = (dayId, li) => { try{ const d = DAYS.find(x => x.id === dayId); return d && window.cmTaskLab && cmTaskLab.kind ? cmTaskLab.kind(d, li) : null; }catch(e){ return null; } };
const args = el => { const m = /\((\d+)\s*,\s*(\d+)/.exec(el.getAttribute("onclick") || ""); return m ? [+m[1], +m[2]] : null; };
/* a day not open yet has tiles that open nothing (no onclick): its day is the one its heading names ("Day 2 · …"), and
   its tiles are that day's activities in order (js/cm-case-flow.js draws them so), so the k-th tile is the k-th activity */
const place = el => { try{
  const day = el.closest(".cf-px-day"), h = day && day.querySelector(".cf-px-dh h2"), n = h && /Day\s+(\d+)/.exec(h.textContent);
  const d = n && DAYS.find(x => x.cf && x.cf.n === +n[1]); if(!d) return null;
  const k = [...day.querySelectorAll(".cf-px-tile")].indexOf(el), li = d.lessons.map((l, i) => l.cf && l.cf.block.kind === "activity" ? i : -1).filter(i => i >= 0)[k];
  return li === undefined ? null : [d.id, li];
}catch(e){ return null; } };

/* the 🧪 Practice page's tiles and the 🧪 Practice Lab slide: their kind, from the activity each one opens */
const tiles = document.getElementsByClassName("cf-px-tile"), labs = document.getElementsByClassName("cfx-lab");   // live: nothing to look through on any other page
function decorate(){
  if(!tiles.length && !labs.length) return;
  document.querySelectorAll(".cf-px-tile:not([data-kind])").forEach(t => {
    const a = args(t) || place(t), k = a && kindOf(a[0], a[1]); if(!k) return;
    t.setAttribute("data-kind", k.kind);
    const tag = t.querySelector(".cf-px-loop"); if(tag){ tag.textContent = k.label.replace("Skill Activity", "Skill activity"); tag.setAttribute("data-kind", k.kind); }
  });
  document.querySelectorAll(".cf-px-day").forEach(day => {
    if(day.querySelector(".cpi-legend") || !day.querySelector(".cf-px-tile[data-kind]")) return;
    const g = day.querySelector(".cf-px-grid"); if(!g) return;
    const l = document.createElement("div"); l.className = "cpi-legend"; l.setAttribute("aria-label", "What each colour means");
    l.innerHTML = `<span data-kind="skill" title="Today's graded build">🎯 Skill Building: graded</span><span data-kind="drive" title="Required: Backup File Maintenance">📁 Required</span><span data-kind="side" title="A short Practice Lab exercise">🧪 Skill Activity</span>`;
    const dh = day.querySelector(".cf-px-dh"), pr = dh && dh.querySelector(".cf-px-prog");   // on the day's heading line, before its progress
    if(pr) dh.insertBefore(l, pr); else g.parentNode.insertBefore(l, g);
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
html body .ctl-card${pill(k)}${XX}{border-color:transparent !important;box-shadow:none !important;}
html body .ctl-card${pill(k)} .cfx-ribbon${XX}{border-bottom:2px solid ${c} !important;}
html body .ctl-card${pill(k)} .cfx-what-k${XX}{background:${c} !important;color:#0F172A !important;border-color:${c} !important;}
html body .ctl-card${pill(k)} .cfx-deck-head::before{background:${c};}
html body .ctl-card .ctl-list li${pill(k)}${XX}{border-left:5px solid ${c} !important;}
html body .ctl-card .ctl-list li${pill(k)}.on${XX}{box-shadow:none !important;}
/* ${k}: 🧪 Practice's tiles */
html body .cf-px-tile${pill(k)}${XX}{border:1px solid #CBD5E1 !important;border-top:5px solid ${c} !important;border-radius:12px !important;background:#FFFFFF !important;}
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
html body .ctl-card .ctl-list li.done span${XX}, html body .ctl-page .ctl-side button.done span${XX}{background:#3F7D6B !important;color:#FFFFFF !important;}
/* the 🧪 Practice Lab slide: the Skill Activities as soft green cards, whole titles, the rule in a gold-bordered callout */
html body .cfx-lab.dl-side .dl-side-lead${XX}{display:block;max-width:900px;margin:0 auto 14px !important;padding:10px 18px;border:2px solid #F59E0B;border-radius:12px;background:#FFFBEB;text-align:center !important;font-size:18px !important;font-weight:800 !important;color:#0F172A !important;}
html body .cfx-lab.dl-side .cfx-lab-list${XX}{grid-template-columns:1fr !important;gap:8px !important;max-width:1060px;margin:0 auto !important;width:100%;}
html body .cfx-lab.dl-side .cfx-lab-list .tt${XX}{display:flex;flex-direction:column;gap:2px;font-size:18px !important;}
html body .cfx-lab.dl-side .cfx-lab-list button${XX}{background:#FFFFFF !important;border:1px solid #CBD5E1 !important;border-left:6px solid ${C.side[0]} !important;border-radius:12px !important;padding:8px 16px !important;gap:14px !important;align-items:center !important;}
html body .cfx-lab.dl-side .cfx-lab-list button:hover${XX}{background:${C.side[1]} !important;}
html body .cfx-lab.dl-side .cfx-lab-list .n${XX}{background:${C.side[0]} !important;color:#0F172A !important;width:30px !important;height:30px !important;line-height:30px !important;font-size:16px !important;}
html body .cfx-lab.dl-side .cfx-lab-list .t${XX}{white-space:normal !important;overflow:visible !important;text-overflow:clip !important;}
/* 🧪 Practice: the tiles' kind pill, whole titles, and the legend */
html body .cf-px-tile .cf-px-loop${XX}{display:inline-flex;align-items:center;border-radius:999px !important;padding:3px 10px !important;font-weight:800 !important;font-size:12.5px !important;letter-spacing:.02em;}
html body .cf-px-tile .cf-px-t${XX}, html body .cf-px-tile b${XX}{-webkit-line-clamp:unset !important;display:block !important;overflow:visible !important;white-space:normal !important;text-overflow:clip !important;}
html body .cpi-legend${XX}{display:flex;flex-wrap:wrap;gap:6px 10px;margin:0 0 10px;}
html body .cf-px-dh .cpi-legend${XX}{margin:0 0 0 auto;}
html body .cf-px-dh .cpi-legend + .cf-px-prog${XX}{margin-left:4px;}
html body .cf-px-dh${XX}{align-items:center !important;}
html body .cpi-legend > span${XX}{border-radius:999px;padding:3px 12px;font:800 12.5px/1.4 'Plus Jakarta Sans',sans-serif;}
/* 🧪 Practice in the LSH Academy master style (as the other courses' Practice Lab): a navy title bar with an amber rule,
   navy tool cards, white activity cards with a centred heading box and a full-width gold Open bar */
html body .cf-px-page${XX}{max-width:none !important;}
html body main:has(> .cf-px-page)${XX}{max-width:none !important;}   /* the window's full width, as the other courses' Practice Lab */
html body .cf-px-head${XX}{display:flex !important;flex-direction:row !important;align-items:center !important;justify-content:space-between;flex-wrap:wrap;gap:8px 16px !important;margin:0 0 10px !important;background:#0F172A;border-radius:12px;border-bottom:3px solid #F59E0B;padding:10px 14px 10px 18px;}
html body .cf-px-head h1${XX}{margin:0 !important;background:none !important;color:#FFFFFF !important;padding:0 !important;font:800 26px/1.15 'Plus Jakarta Sans',sans-serif !important;display:flex;flex-direction:column;gap:2px;flex:1 1 300px;min-width:0;}
html body .cf-px-head h1 span${XX}{margin:0 !important;color:#CBD5E1 !important;font:600 16px/1.35 'Plus Jakarta Sans',sans-serif !important;}
html body .cf-px-any${XX}{display:flex !important;flex-wrap:wrap !important;align-items:center !important;height:auto !important;min-height:0 !important;gap:8px !important;margin:0 !important;}
html body .cf-px-any > .btn${XX}{background:#1E293B !important;color:#FFFFFF !important;border:1px solid #334155 !important;border-radius:10px !important;padding:7px 8px 7px 12px !important;height:auto !important;min-height:0 !important;font:800 16px/1.2 'Plus Jakarta Sans',sans-serif !important;display:flex;align-items:center;gap:8px;box-shadow:none !important;}
html body .cf-px-any > .btn::after{content:"↗";background:#F59E0B;color:#0F172A;border-radius:999px;width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center;font:800 16px 'Plus Jakarta Sans',sans-serif;}
html body .cf-px-any > .btn:hover${XX}{background:#334155 !important;}
html body .cf-px-day${XX}{background:#FFFFFF !important;border:1px solid #CBD5E1 !important;border-radius:14px !important;padding:14px 16px !important;}
html body .cf-px-dh h2${XX}{font:800 22px/1.25 'Plus Jakarta Sans',sans-serif !important;color:#0F172A !important;}
html body .cf-px-prog${XX}{font:800 14px 'Plus Jakarta Sans',sans-serif !important;color:#B45309 !important;}
html body .cf-px-day .cf-px-tools${XX}{background:#0F172A !important;border:0 !important;border-radius:12px !important;padding:8px 12px !important;}
html body .cf-px-day .cf-px-tools > b${XX}{color:#FFFFFF !important;font:800 14px 'Plus Jakarta Sans',sans-serif !important;letter-spacing:.08em;}
html body .cf-px-day .cf-px-toolrow > *${XX}{opacity:1 !important;background:#FFFFFF !important;color:#0F172A !important;border:1px solid #F59E0B !important;font-weight:800 !important;}
html body .cf-px-grid${XX}{grid-template-columns:repeat(auto-fill,minmax(250px,1fr)) !important;gap:10px !important;}
html body .cf-px-tile${XX}{padding:7px 0 0 !important;gap:4px !important;overflow:hidden;box-shadow:0 8px 20px -14px rgba(15,23,42,.5) !important;}
html body .cf-px-tile > *${XX}{margin-left:10px !important;margin-right:10px !important;}
html body .cf-px-tile .cf-px-k${XX}{text-align:center;font:800 12px 'Plus Jakarta Sans',sans-serif !important;letter-spacing:.1em;white-space:normal !important;}
html body .cf-px-tile b${XX}{text-align:center;font:800 16px/1.25 'Plus Jakarta Sans',sans-serif !important;color:#0F172A !important;min-height:0 !important;}
html body .cf-px-tile .cf-px-loop${XX}{align-self:center !important;}
html body .cf-px-tile .cf-px-m${XX}{flex-wrap:wrap;gap:4px 12px !important;font:700 14px 'Plus Jakarta Sans',sans-serif !important;color:#334155 !important;margin-top:auto !important;margin-left:0 !important;margin-right:0 !important;padding:0 10px;}
html body .cf-px-tile .cf-px-m .go${XX}{flex:1 0 100%;margin:3px -10px 0 !important;padding:6px 10px;text-align:center;background:linear-gradient(135deg,#F59E0B 0%,#D97706 100%);color:#0F172A !important;font:800 14px 'Plus Jakarta Sans',sans-serif !important;letter-spacing:.08em;text-transform:uppercase;}
html body .cf-px-tile.locked .cf-px-m .go${XX}{background:#E2E8F0;color:#475569 !important;}
html body .cf-px-tile:hover .cf-px-m .go${XX}{filter:brightness(1.06);}
/* the Practice Lab page: its kind, beside the title */
html body .ctl-page .cpi-tag${XX}{font-style:normal;border-radius:999px;padding:3px 12px;font:800 13px/1.4 'Plus Jakarta Sans',sans-serif;}
`);
const st = document.createElement("style"); st.id = "cm-practice-id"; st.textContent = css.join("\n");
const put = () => { if(document.head && document.head.lastElementChild !== st) document.head.appendChild(st); };   // last in <head>: after the design files
put(); document.addEventListener("DOMContentLoaded", put); window.addEventListener("load", put);
})();
