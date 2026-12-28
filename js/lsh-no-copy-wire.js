/* 🛡 Who js/lsh-no-copy.js protects in this course: tells lshNoCopy who is signed in, so a trainee gets the watermark
   and no copying, printing or screenshots of the course, and a trainer or admin doesn't.
   • A trainee: state.traineeId is set and the page is past the sign-in screen (their name is the watermark's).
   • Unrestricted: an admin (state.isAdmin, or an admin token on this device), an admin previewing as a trainee
     (state.adminPreview, which includes 🖥 Presenter view's trainer), the presenter's own slides window and its live
     copy (?audience=1 / ?audience=mirror, opened from the trainer's console), and nobody signed in (the sign-in page).
   • Read again after every render() (sign-in, sign-out, the admin log-in all render), and once a second besides, so
     a change that doesn't render is caught too. Pages without the course's state (case-doc.html, net-sheet.html) read
     the same session from this device's storage (lsh_trainee-id, lsh_trainee-name, lsh_admin_token).
   window.cmNoCopyWire: {roleNow(), sync()} (the checks read it). */
(function(){
"use strict";
if(!window.lshNoCopy) return;
const AUD = /^(1|mirror)$/.test(new URLSearchParams(location.search).get("audience") || "");
const ls = k => { try{ return localStorage.getItem(k); }catch(e){ return null; } };
const lsJson = k => { try{ return JSON.parse(ls(k) || "null"); }catch(e){ return null; } };
function roleNow(){
  if(AUD) return null;
  if(typeof state === "object" && state){
    if(state.isAdmin || state.adminPreview || state.adminToken) return {role: "trainer"};
    if(!state.traineeId || state.view === "login") return null;
    const reg = state.regName && state.regName.last ? `${state.regName.first || ""} ${state.regName.last}`.trim() : "";
    return {role: "trainee", name: state.traineeName || reg};
  }
  if(ls("lsh_admin_token")) return {role: "trainer"};
  const id = lsJson("lsh_trainee-id");
  return id ? {role: "trainee", name: lsJson("lsh_trainee-name") || ""} : null;
}
let last = "";
function sync(){
  const u = roleNow(), sig = u ? `${u.role}|${u.name || ""}` : "";
  if(sig === last) return;
  last = sig;
  lshNoCopy.setUser(u);
}
if(typeof window.render === "function"){
  const _render = window.render;
  window.render = function(){ const r = _render.apply(this, arguments); try{ sync(); }catch(e){} return r; };
}
window.addEventListener("storage", () => { try{ sync(); }catch(e){} });
setInterval(() => { try{ sync(); }catch(e){} }, 1000);
sync();
window.cmNoCopyWire = {roleNow, sync};
})();
