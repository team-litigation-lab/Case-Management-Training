/* ============================================================
   🗺 Slide map: an activity the trainee has already worked is never locked
   The slide map (index.html openSlideMap) locks every slide past the furthest one reached, so a trainee who
   did a Skill Activity from the Practice Lab, 🧪 Practice or a tool still saw its slides as 🔒 "Reach this slide
   first". Once an activity is worked (cmCaseFlow.actDone: the same ✓ Worked the Practice Lab shows), every
   slide of it opens in the map. Nothing else changes: the slides ahead that aren't worked stay locked, and the
   furthest slide reached is not moved. The slide right after the furthest one reached opens too: it is where Next goes,
   so a trainee who finished a step (📝 Update Your Action Plan) sees the way on in the map, not a 🔒.
   ============================================================ */
(function(){
"use strict";
function unlockWorked(){
  const box = document.getElementById("slideMap"), d = (typeof DAYS !== "undefined" ? DAYS : []).find(x => x.id === state.dayId);
  if(!box || !d || state.isAdmin || !window.cmCaseFlow || typeof cmCaseFlow.actDone !== "function" || typeof buildDaySlides !== "function") return;
  const slides = buildDaySlides(d), next = Math.max(state.maxSlideReached || 0, state.lessonSlide || 0) + 1;   // the slide Next goes to
  box.querySelectorAll("button.sm-item[disabled]").forEach(b => {
    const n = b.querySelector(".sm-n"), i = n ? Number(n.textContent) - 1 : -1, sl = slides[i];
    const l = sl && sl.type === "topic" && d.lessons[sl.lessonIndex], blk = l && l.cf && l.cf.block;
    const worked = !!(blk && blk.kind === "activity" && cmCaseFlow.actDone(blk.id));
    if(!worked && i !== next) return;
    b.disabled = false; b.title = worked ? "Go to this slide (you've worked this activity)" : "Next: the slide after the one you've reached";
    b.classList.add(worked ? "sm-worked" : "sm-next");
    const lock = b.querySelector(".sm-lock"); if(lock){ lock.textContent = worked ? "✓" : "→"; lock.title = worked ? "Worked" : "Next"; }
    b.onclick = () => { if(typeof closeSlideMap === "function") closeSlideMap(); goToSlide(i); };
  });
}
const f = window.openSlideMap;
if(typeof f === "function") window.openSlideMap = function(){ const r = f.apply(this, arguments); try{ unlockWorked(); }catch(e){ console.warn("[slide-map-done]", e); } return r; };
window.cmSlideMapDone = {unlockWorked};
})();
