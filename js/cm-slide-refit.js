/* ↻ A slide scaled down while something on it was briefly taller is fitted again once that settles.
   js/cm-updates.js fits a slide to its screen once, as it is drawn (fitSlideZoom: smaller in 0.05 steps until it fits).
   Whatever is on the card at that moment counts: a line still being laid out, a box another script has not finished
   with, the browser busy with something else. If the card's content then gets shorter, the slide would stay scaled
   down for nothing (its type under 16px). This watches the slide on screen: while it is scaled down, a change in the
   size of what is on its card fits it again at once (before the next paint), at most a few times per slide, so a
   slide that really is too long keeps its size and nothing loops. */
(function(){
  "use strict";
  if(typeof ResizeObserver !== "function") return;
  const MAX = 3;   // refits per slide
  let watched = null, key = "", left = MAX, busy = false;
  const shrunk = wrap => [...wrap.querySelectorAll("[style*='zoom']")].some(n => Number(n.style.zoom) < 1);
  const ro = new ResizeObserver(() => {
    const wrap = document.getElementById("lessonSlideWrap");
    if(busy || !wrap || !wrap.isConnected || left <= 0 || !shrunk(wrap) || typeof window.paginateLessonSlide !== "function") return;
    busy = true; left--;
    try{ window.paginateLessonSlide(); }catch(e){}
    busy = false;
  });
  function watch(){
    const wrap = document.getElementById("lessonSlideWrap");
    const box = wrap && (wrap.querySelector(".cfx-deck > .cfx-body > .cfx-sheet") || wrap.querySelector(".cfx-deck > .cfx-body"));
    const k = (typeof state === "object" && state) ? `${state.dayId}:${state.lessonSlide}:${state.slidePage}` : "";
    if(k !== key){ key = k; left = MAX; }
    if(box === watched) return;
    ro.disconnect(); watched = box;
    if(box) [box, ...box.children].forEach(n => ro.observe(n));
  }
  let queued = false;
  new MutationObserver(() => { if(queued) return; queued = true; requestAnimationFrame(() => { queued = false; watch(); }); })
    .observe(document.documentElement, {childList: true, subtree: true});
})();
