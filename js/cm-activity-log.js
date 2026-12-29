/* ============================================================
   🧾 ACTIVITY LOG (trainers): what a trainee did, when, and why an activity doesn't count yet

   The owner: "this is the reason why I need logs for trainees activity" (a trainee asked why the Day 4 calendar activity
   shows missing, and nobody could see whether it was opened, handed in or graded).

   1. THE RECORDER (the trainee's own page). Kept on their progress as "activity-log" (a personal key, saved with the rest
      of their work, never a request of its own), the latest MAX events:
        in    signed in, or came back after GAP minutes away        out   signed out
        act   had a Skill Activity open (b: its block; to: the last thing they pressed or typed while on it)
        day   had a day's lessons open (d)                          tool  had a practice tool open (x: its id)
        hand  handed an activity in for grading (n: the tasks still open on it)
        fail  handed in, and the grade didn't come back (x: why)
      Grades, Knowledge Checks, calls, documents filed and Backup Drive checks are on the record already: they are not
      written twice.
   2. THE TRAINER'S VIEW. 🧾 Activity log: on each row and at the top of the Trainee Audit, and on the trainee's card in the
      🏅 Scorecard. The owner: "i need a whole summary of what they did on a specific training day": it opens on one trainee
      and the latest training day they worked on. The day's summary (when they worked on it, Knowledge Check, activities, documents,
      calls, Backup Drive, the CMS case file); "Does it count?", each activity with where it stands (not opened, opened and
      not submitted, handed in and not graded, graded) and why; then everything they did, newest first, in the trainer's
      own time zone (js/cm-progress-log.js entries, with the recorder's events). 📋 Copy summary is the day as text to
      paste in a chat. Everyone: each trainee's counts for the day (or the course), then the feed.
      ⬇ Download gives the list shown as a CSV. It reads what the Trainee Audit already loads: no request per trainee.

   What was opened or handed in before this file went live was never recorded: the view says so rather than guess.
   ============================================================ */
(function(){
"use strict";
if(typeof window === "undefined" || typeof state === "undefined") return;
const KEY = "activity-log", MAX = 400, GAP = 30 * 60000, SAME = 15 * 60000, TICK = 60000;
if(typeof registerPersonalKeys === "function") registerPersonalKeys([KEY]);
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const J = s => E(String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/'/g, "\\'"));
const ms = at => { const t = at ? Date.parse(at) : NaN; return isFinite(t) ? t : 0; };
const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const iso = t => new Date(t || Date.now()).toISOString();

/* ---------- 1. the recorder ---------- */
let L = [], ready = false, cur = null, shown = null, touched = Date.now(), base = null;
const recording = () => ready && !!state.traineeId && !state.isAdmin && !state.adminPreview && !state.cloudRestoring && !state.cloudReading && !state.cloudUnread;
const __set = typeof window.storeSet === "function" ? window.storeSet : null;
const keep = () => { if(L.length > MAX) L = L.slice(-MAX); return __set ? __set(KEY, L) : null; };
const lastAt = () => L.reduce((t, e) => Math.max(t, ms(e.to || e.at)), 0);
const push = e => { L.push(e); return e; };
// the grades as last seen, so only what changes from here on is an event (a restore or a sign-in is not)
const marks = g => { const o = {}; Object.entries(obj(obj(g).blocks)).forEach(([id, r]) => { r = obj(r); o[id] = {hand: obj(r.handIn).at || "", fail: obj(r.failed).at || ""}; }); return o; };
function grades(g){
  const now = marks(g), was = base; base = now;
  if(!was) return false;
  let n = 0;
  Object.entries(now).forEach(([id, m]) => { const w = was[id] || {hand: "", fail: ""}, r = g.blocks[id];
    if(m.hand && m.hand !== w.hand){ const k = (r.handIn.open || []).length; push(Object.assign({at: m.hand, k: "hand", b: id}, k ? {n: k} : {})); n++; }
    if(m.fail && m.fail !== w.fail){ push({at: m.fail, k: "fail", b: id, x: String(r.failed.why || "").slice(0, 160)}); n++; } });
  return n > 0;
}
if(__set){
  window.storeSet = storeSet = function(key, val){
    if(key === KEY){ L = Array.isArray(val) ? val.slice() : []; cur = null; }
    let mine = false;
    if(key === "cf-ai-grades"){ if(recording() && val) mine = grades(val); else base = val ? marks(val) : null; }
    // the time spent on what is open goes out with a save the page makes anyway, and only while the trainee is at work
    if(key !== KEY && recording() && cur && touched - ms(cur.to || cur.at) > TICK && PERSONAL_KEY_SET.has(key)){ cur.to = iso(touched); mine = true; }
    if(mine) keep();
    return __set.apply(this, arguments);
  };
}
["pointerdown", "keydown"].forEach(t => document.addEventListener(t, () => { touched = Date.now(); }, {capture: true, passive: true}));
// what the page shows: a Skill Activity, a day's lessons, or a practice tool
function place(){
  if(state.view === "day" && state.dayId) return shown && shown.kind === "activity" ? {k: "act", b: shown.id} : {k: "day", d: state.dayId};
  if(state.view === "tool" && state.toolId) return {k: "tool", x: String(state.toolId)};
  return null;
}
const same = (a, b) => a && b && a.k === b.k && a.b === b.b && a.d === b.d && a.x === b.x;
function note(){
  if(!recording()) return;
  const now = Date.now(), p = place(); let dirty = false;
  if(now - lastAt() > GAP && now - Math.max(lastAt(), touched) < GAP){ push({at: iso(now), k: "in"}); cur = null; dirty = true; }
  if(!same(cur, p)){
    if(cur && touched - ms(cur.to || cur.at) > 1000){ cur.to = iso(touched); dirty = true; }
    cur = null;
    if(p){
      // back on it within a few minutes: the same line goes on, not a new one
      const before = L.slice(-12).reverse().find(e => same(e, p) && now - ms(e.to || e.at) < SAME);
      if(before){ cur = before; } else { cur = push(Object.assign({at: iso(now)}, p)); dirty = true; }
    }
  }
  if(dirty) keep();
}
async function load(){
  try{ const v = await storeGet(KEY); if(Array.isArray(v) && !L.length) L = v; base = marks(await storeGet("cf-ai-grades")); }catch(e){}
  ready = true;
}
if(typeof window.renderLessonCard === "function"){
  const __card = window.renderLessonCard;
  window.renderLessonCard = function(l){ shown = (l && l.cf && l.cf.block) || null; return __card.apply(this, arguments); };
}
if(typeof window.render === "function"){
  const __render = window.render;
  render = window.render = function(){ shown = null; return __render.apply(this, arguments); };
}
if(typeof window.afterRender === "function"){
  const __after = window.afterRender;
  afterRender = window.afterRender = function(){ const r = __after.apply(this, arguments); try{ note(); }catch(e){} return r; };
}
if(typeof window.logout === "function"){
  const __logout = window.logout;
  window.logout = async function(){
    try{ if(recording()){ if(cur) cur.to = iso(touched); push({at: iso(), k: "out"}); await keep(); } }catch(e){}
    cur = null;
    const r = await __logout.apply(this, arguments);
    L = []; base = null; try{ if(__set) await __set(KEY, null); }catch(e){}
    return r;
  };
}
load().then(() => { try{ note(); }catch(e){} });

/* ---------- 2. what a record says (pure: a trainee's progress data in, rows out) ---------- */
const CF = () => window.CM_CASE_FLOW || {days: [], sequence: []};
let PLAN = null;
function plan(){
  if(PLAN) return PLAN;
  if(!(CF().days || []).length) return {list: [], by: {}};
  const by = {}, list = [];
  CF().days.forEach(d => (d.modules || []).forEach(m => (m.blocks || []).forEach(b => { by[b.id] = {id: b.id, title: b.title, n: d.n, kind: b.kind, tool: (b.act && b.act.tool) || ""}; })));
  (CF().sequence || []).forEach(s => (s.phases || []).forEach(p => (p.blocks || []).forEach(id => { if(by[id]){ by[id].n = s.n; if(by[id].kind === "activity") list.push(by[id]); } })));
  return (PLAN = {list, by});
}
const DRIVE = {"d1m1-drive": 1, "d2-drive": 2, "d3-drive": 3, "d4-drive": 4, "d5-drive": 5};
const extra = id => { const X = (window.CM_AIG_EXTRA || {})[id]; return X && X.b ? {id, title: X.b.title, n: X.n, tool: ""} : null; };
const titleOf = id => ((plan().by[id] || extra(id) || {}).title) || id;
const dayN = id => { const d = (typeof DAYS !== "undefined" ? DAYS : []).find(x => String(x.id) === String(id)); return d && d.cf ? d.cf.n : id; };
const toolName = id => { try{ const t = PRACTICE_TOOLS.find(x => x.id === id); return (t && t.title) || id; }catch(e){ return id; } };
const logOf = data => (Array.isArray(obj(data)[KEY]) ? data[KEY] : []).filter(e => e && ms(e.at));
const max3 = () => (window.CMAIGrader && CMAIGrader.MAX_TRIES) || 3;

/* where each activity stands: {id, title, n, st: none|open|fail|wait|part|low|ok, label, at, why} */
function standing(data){
  data = obj(data);
  const R = obj(data["case-flow"]), G = obj(obj(data["cf-ai-grades"]).blocks), log = logOf(data), P = plan();
  const extras = Object.keys(G).filter(id => !P.by[id]).map(extra).filter(Boolean);
  return P.list.concat(extras).map(a => {
    const id = a.id, r = obj(G[id]), out = (st, label, at, why) => ({id, title: a.title, n: a.n, st, label, at: at || null, why});
    const opens = log.filter(e => e.k === "act" && e.b === id), seen = opens.reduce((t, e) => Math.max(t, ms(e.to || e.at)), 0);
    const worked = opens.length || obj(R.reached)[id] || (obj(R.ticks)[id] || []).some(Boolean) || obj(R.work)[id] || obj(R.calls)[id] || obj(R.notes)[id] || obj(R.listen)[id];
    if(DRIVE[id]){
      const g = DRIVE[id] === 1 ? obj(data["drive-setup"]) : obj(obj(data["drive-grades"])[DRIVE[id]]), s = typeof g.score === "number" ? Math.round(g.score) : null;
      if(s != null) return g.ok || g.passed ? out("ok", `Graded ${s}%`, g.at, "Counts. Read from their Backup Drive.") : out("low", `Graded ${s}%`, g.at, "Counts, but below passing. They fix the folders or files, then it is read again.");
      return worked ? out("open", "Opened, not graded", seen && iso(seen), "Their Backup Drive has not been graded for this day yet.") : out("none", "Not opened", null, "");
    }
    const tries = `${r.tries || 0} of ${max3()} graded attempts used`;
    if(typeof r.score === "number"){
      const newer = r.failed && ms(r.failed.at) > ms(obj(r.last).at || r.at) ? ` A later hand-in was not graded: ${r.failed.why || "no answer"}.` : "";
      if((r.open || []).length) return out("part", `Graded ${r.score}, unfinished`, r.at, `Counts, but it was handed in with ${r.open.length} task${r.open.length === 1 ? "" : "s"} still open. They can finish and submit again.${newer}`);
      return out(r.score < 70 ? "low" : "ok", `Graded ${r.score}`, r.at, `Counts. Best score kept, ${tries}.${newer}`);
    }
    if(r.failed) return out("fail", "Submitted, not graded", r.failed.at, `Doesn't count yet: ${r.failed.why || "the grade didn't come back"}. They press Submit again; this used no attempt.`);
    if(r.handIn) return out("wait", "Submitted, no grade yet", r.handIn.at, "Doesn't count yet: the grade has not come back. If this is not from the last few minutes, they press Submit again.");
    if(worked) return out("open", "Opened, not submitted", seen && iso(seen), `Doesn't count yet: it was never submitted for grading.${/CMS →/.test(a.tool) ? " Work saved only in the CMS does not submit it." : ""}`);
    return out("none", "Not opened", null, "");
  });
}

/* everything on the record, newest first: [{at, to, icon, kind, title, detail, score, tone}] */
function timeline(data, x){
  data = obj(data); x = x || {};
  let base = [];
  try{ base = window.cmProgressLog ? cmProgressLog.entries(data, {feedback: x.fb || {}, feedbackRaw: x.fbRec || {}}) : []; }catch(e){}
  const out = base.map(e => Object.assign({}, e, {title: String(e.title || "").replace("Trainer scored your", "Trainer scored their"), detail: String(e.detail || "").replace("From your trainer", "From the trainer")}));
  const add = e => { if(ms(e.at)) out.push(e); }, name = id => titleOf(id), dayOf = id => { const b = plan().by[id] || extra(id); return b ? `Case Flow Day ${b.n}` : ""; };
  const log = logOf(data), near = (k, id, at) => log.some(e => e.k === k && e.b === id && Math.abs(ms(e.at) - ms(at)) < 2000);
  log.forEach(e => {
    if(e.k === "in") add({at: e.at, icon: "🟢", kind: "sign", title: "Signed in or came back", tone: "info", detail: ""});
    else if(e.k === "out") add({at: e.at, icon: "⚪", kind: "sign", title: "Signed out", tone: "info", detail: ""});
    else if(e.k === "act") add({at: e.at, to: e.to, icon: "👁", kind: "open", title: `Opened: ${name(e.b)}`, tone: "info", detail: dayOf(e.b)});
    else if(e.k === "day") add({at: e.at, to: e.to, icon: "📖", kind: "open", title: `Lessons open: Case Flow Day ${dayN(e.d)}`, tone: "info", detail: ""});
    else if(e.k === "tool") add({at: e.at, to: e.to, icon: "🧰", kind: "open", title: `Practice tool open: ${toolName(e.x)}`, tone: "info", detail: ""});
    else if(e.k === "hand") add({at: e.at, icon: "📤", kind: "hand", title: `Submitted for grading: ${name(e.b)}`, tone: "info", detail: [dayOf(e.b), e.n ? `${e.n} task${e.n === 1 ? "" : "s"} still open` : ""].filter(Boolean).join(" · ")});
    else if(e.k === "fail") add({at: e.at, icon: "⚠️", kind: "hand", title: `Submitted, not graded: ${name(e.b)}`, tone: "bad", detail: [dayOf(e.b), e.x].filter(Boolean).join(" · ")});
  });
  // what the grader's own record holds and nothing above does (work from before this log)
  const graded = base.filter(e => e.kind === "skill").map(e => ms(e.at));
  Object.entries(obj(obj(data["cf-ai-grades"]).blocks)).forEach(([id, r]) => { r = obj(r);
    [r, obj(r.last)].forEach(g => { if(typeof g.score === "number" && ms(g.at) && !graded.some(t => Math.abs(t - ms(g.at)) < 180000))
      add({at: g.at, icon: "🧪", kind: "skill", title: `Skill Activity: ${name(id)}`, score: g.score, tone: g.score >= 70 ? "good" : g.score >= 50 ? "warn" : "bad", detail: [dayOf(id), g.tier].filter(Boolean).join(" · ")}); });
    if(r.failed && !near("fail", id, r.failed.at)) add({at: r.failed.at, icon: "⚠️", kind: "hand", title: `Submitted, not graded: ${name(id)}`, tone: "bad", detail: [dayOf(id), r.failed.why].filter(Boolean).join(" · ")});
    if(r.handIn && !near("hand", id, r.handIn.at)) add({at: r.handIn.at, icon: "📤", kind: "hand", title: `Submitted for grading: ${name(id)}`, tone: "info", detail: dayOf(id)});
    (Array.isArray(r.resets) ? r.resets : []).forEach(z => { if(z) add({at: z.at, icon: "↺", kind: "hand", title: `Attempts reset: ${name(id)}`, tone: "info", detail: [z.by ? `By ${z.by}` : "", z.reason].filter(Boolean).join(" · ")}); });
  });
  out.forEach(e => { e.n = trainingDay(e); });
  return out.sort((a, b) => ms(b.at) - ms(a.at));
}
/* the training day a line belongs to: it names the day, or it names a piece of that day's work; null for a sign-in or a call
   of no day. Titles are matched longest first, so one that begins like another is never taken for it. */
let NAMES = null;
function trainingDay(e){
  const t = `${e.title || ""} · ${e.detail || ""}`, m = t.match(/Case Flow Day (\d)\b/) || t.match(/\bDay (\d)\b(?!\d)/);
  if(m) return Number(m[1]);
  if(!NAMES || !NAMES.length){
    NAMES = Object.values(plan().by).map(b => [b.title, b.n]);
    const due = {}; try{ Object.entries(window.CM_CF_DOC_PACKETS || {}).forEach(([b, ids]) => { const x = plan().by[b]; if(x && plan().list.includes(x)) (ids || []).forEach(id => { due[id] = Math.min(due[id] || 9, x.n); }); }); }catch(z){}
    (window.CM_CF_DOCS || []).forEach(d => { const n = due[d.id] || d.day; if(d.title && n) NAMES.push([d.title, n]); });
    NAMES = NAMES.filter(x => x[0] && x[1]).sort((a, b) => b[0].length - a[0].length);
  }
  const hit = NAMES.find(x => t.includes(x[0]));
  return hit ? Number(hit[1]) : null;
}
const dateOf = at => new Date(at).toDateString();
/* one training day's lines: the day's own, and what names no day (a sign-in, a call) on the dates that day was worked */
function ofDay(tl, n){
  if(!n) return tl;
  const on = new Set(tl.filter(e => e.n === n).map(e => dateOf(e.at)));
  return tl.filter(e => e.n === n || (e.n == null && on.has(dateOf(e.at))));
}
/* the day in short: [[label, value, bad?]] */
function summary(rec, x, n){
  const data = obj(x.data), tl = timeline(data, x), own = tl.filter(e => e.n === n), acts = standing(data).filter(a => a.n === n), out = [];
  const byDate = {}; own.slice().reverse().forEach(e => { const k = dateOf(e.at), z = byDate[k] = byDate[k] || {a: ms(e.at), b: 0}; z.b = Math.max(z.b, ms(e.to || e.at)); });
  const dates = Object.values(byDate);
  out.push(["Worked on it", dates.length ? dates.map(z => `${D(z.a)}, ${T(z.a)}${z.b - z.a >= 60000 ? ` to ${dateOf(z.b) === dateOf(z.a) ? T(z.b) : DT(z.b)}` : ""}`).join("; ") : "Nothing recorded for this day"]);
  const id = ((typeof DAYS !== "undefined" ? DAYS : []).find(d => d.cf && d.cf.n === n) || {}).id, kc = obj(obj(obj(rec).dayProgress)[id]), kd = typeof kc.score === "number" ? kc : obj(obj(data["day-progress"])[id]);
  out.push(["Knowledge Check", typeof kd.score === "number" ? `${Math.round(kd.score)}%, ${kd.done ? "passed" : "not passed"}` : "Not taken", typeof kd.score === "number" && !kd.done]);
  const g = acts.filter(a => ["ok", "low", "part"].includes(a.st)), st = acts.filter(a => ["open", "fail", "wait"].includes(a.st));
  out.push(["Skill Activities", `${g.length} of ${acts.length} graded${st.length ? `; ${st.length} started, no grade` : ""}${acts.length - g.length - st.length ? `; ${acts.length - g.length - st.length} not opened` : ""}`, !!st.length]);
  const docs = own.filter(e => e.kind === "doc"), bad = docs.filter(e => e.tone === "bad" && /refused/i.test(e.title)).length;
  out.push(["Documents filed in the CMS", `${docs.length - bad}${bad ? `; ${bad} refused, not filed yet` : ""}`, !!bad]);
  const calls = own.filter(e => e.kind === "call"); if(calls.length) out.push(["Calls", String(calls.length)]);
  const tasks = own.filter(e => e.kind === "task"); if(tasks.length) out.push(["Random tasks", String(tasks.length)]);
  try{ const c = window.cmCmsFile && cmCmsFile.compute({rec, cf: rec.caseFlow || {days: {}}, data}).days.find(d => d.n === n);
    if(c && c.pct != null) out.push(["CMS case file", `${c.pct}%${c.missing ? `, ${c.missing} missing or wrong` : ", complete"}`, !!c.missing]); }catch(e){}
  const f = obj(obj(x.fb)[id]); if(f.sentAt) out.push(["Trainer feedback", `${f.rating || "Sent"}, ${DT(f.sentAt)}`]);
  return out;
}
const lastDay = x => { const e = timeline(x.data, x).find(z => z.n && z.kind !== "feedback"); return e ? e.n : 0; };
function summaryText(rec, x, n){
  const acts = standing(x.data).filter(a => a.n === n);
  return [`${nameOf(rec)}: Case Flow Day ${n}`].concat(summary(rec, x, n).map(([l, v]) => `${l}: ${v}`), ["", "Activities"], acts.map(a => `- ${a.title}: ${a.label}${a.at ? ` (${DT(a.at)})` : ""}${a.why && !/^Counts\. /.test(a.why) ? `. ${a.why}` : ""}`),
    ["", "What they did"], ofDay(timeline(x.data, x), n).slice().reverse().map(e => `- ${D(e.at)}, ${range(e)}: ${e.title}${typeof e.score === "number" ? ` (${e.score}%)` : ""}`), ["", `Times: ${zone()}`]).join("\n");
}

/* ---------- 3. the trainer's view ---------- */
const isAdmin = () => !!state.isAdmin && !state.adminPreview;
const V = {id: "", n: 0, days: "all", what: "all", more: 1, from: null, auto: false};
const PAGE = 100;
const xOf = id => (state.auditExtra || {})[id];
const nameOf = r => String((r && (r.name || r.id)) || "");
function people(){
  let rs = []; try{ rs = window.cmAudit && state.view === "admin" ? cmAudit.rows().map(x => x.rec) : []; }catch(e){}
  if(!rs.length) rs = (state.adminData || []).filter(r => r && r.approved === true && !r.archived && !r.rejected);
  if(V.id && !rs.some(r => r.id === V.id)){ const r = (state.adminData || []).find(z => z.id === V.id); if(r) rs = rs.concat([r]); }
  return rs.slice().sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}
const T = at => new Date(at).toLocaleTimeString([], {hour: "numeric", minute: "2-digit"});
const D = at => new Date(at).toLocaleDateString([], {weekday: "short", month: "short", day: "numeric", year: "numeric"});
const DT = at => at ? `${new Date(at).toLocaleDateString([], {month: "short", day: "numeric"})}, ${T(at)}` : "";
const zone = () => { try{ return Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " "); }catch(e){ return ""; } };
const range = e => e.to && ms(e.to) - ms(e.at) >= 60000 ? `${T(e.at)} to ${new Date(e.to).toDateString() === new Date(e.at).toDateString() ? T(e.to) : DT(e.to)}` : T(e.at);
const WHAT = {all: ["Everything", () => true], work: ["Submitted and graded", e => !["open", "sign"].includes(e.kind)], bad: ["Problems only", e => e.tone === "bad"], open: ["Opened and signed in", e => ["open", "sign"].includes(e.kind)]};
const DAYSEL = {1: "Today", 7: "Last 7 days", 30: "Last 30 days", all: "All dates"};
function since(){ if(!DAYSEL[V.days] || V.days === "all") return 0; const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() - (Number(V.days) - 1) * 86400000; }
function feed(rs){
  const from = since(), ok = (WHAT[V.what] || WHAT.all)[1], out = [];
  rs.forEach(r => { const x = xOf(r.id); if(x) ofDay(timeline(x.data, x), V.n).forEach(e => { if(ms(e.to || e.at) >= from && ok(e) && (DAYSEL[V.days] || dateOf(e.at) === V.days)) out.push(Object.assign({who: r}, e)); }); });
  return out.sort((a, b) => ms(b.at) - ms(a.at));
}
const ST = {ok: "✓", low: "✓", part: "◐", wait: "⏳", fail: "⚠", open: "●", none: "○"};
function standHtml(r){
  const rows = standing(obj(xOf(r.id)).data), days = V.n ? [V.n] : [...new Set(rows.map(a => a.n))].sort((a, b) => a - b);
  // the day they are on first: the latest with anything opened
  const on = Math.max(0, ...rows.filter(a => a.st !== "none").map(a => a.n));
  const sum = V.n ? `<h3>Case Flow Day ${V.n} in short</h3><dl class="alg-sum">${summary(r, xOf(r.id), V.n).map(([l, v, bad]) => `<div${bad ? ` class="bad"` : ""}><dt>${E(l)}</dt><dd>${E(v)}</dd></div>`).join("")}</dl>` : "";
  return `${sum}<h3>Does it count?</h3>${days.map(n => { const d = rows.filter(a => a.n === n), c = f => d.filter(f).length;
    const done = c(a => ["ok", "low", "part"].includes(a.st)), stuck = c(a => ["open", "fail", "wait"].includes(a.st)), none = c(a => a.st === "none");
    return `<details class="alg-day" data-n="${E(n)}"${V.n || n === on || (!on && n === 1) ? " open" : ""}><summary><b>Case Flow Day ${E(n)}</b><span class="alg-n ok">${done} graded</span>${stuck ? `<span class="alg-n bad">${stuck} started, no grade</span>` : ""}${none ? `<span class="alg-n">${none} not opened</span>` : ""}</summary>
      <table><thead><tr><th>Activity</th><th>Status</th><th>Last</th><th>Why</th></tr></thead><tbody>${d.map(a => `<tr class="st-${a.st}" data-b="${E(a.id)}"><td>${E(a.title)}</td><td class="alg-st">${ST[a.st]} ${E(a.label)}</td><td class="alg-nw">${a.at ? E(DT(a.at)) : a.st === "none" ? "" : "Before this log"}</td><td>${E(a.why)}</td></tr>`).join("")}</tbody></table></details>`; }).join("")}`;
}
function everyoneHtml(rs){
  return `<h3>Where everyone stands${V.n ? ` on Case Flow Day ${V.n}` : ""}</h3><table class="alg-all"><thead><tr><th>Trainee</th><th>Last activity</th>${V.n ? "<th>Knowledge Check</th>" : ""}<th>Activities graded</th><th>Opened, not submitted</th><th>Submitted, not graded</th></tr></thead><tbody>${rs.map(r => { const x = xOf(r.id);
    if(!x) return `<tr><td>${E(nameOf(r))}</td><td colspan="5">Loading…</td></tr>`;
    const s = standing(x.data).filter(a => !V.n || a.n === V.n), c = l => s.filter(a => l.includes(a.st)).length, tl = timeline(x.data, x).find(e => !V.n || e.n === V.n), kc = V.n && summary(r, x, V.n).find(z => z[0] === "Knowledge Check"), a = c(["open"]), b = c(["fail", "wait"]);
    return `<tr data-id="${E(r.id)}"><td><button type="button" class="alg-who" onclick="cmActivityLog.pick('${J(r.id)}')">${E(nameOf(r))}</button></td><td class="alg-nw">${tl ? E(DT(tl.to || tl.at)) : "Nothing yet"}</td>${kc ? `<td class="${kc[2] ? "bad" : ""}">${E(kc[1])}</td>` : ""}<td>${c(["ok", "low", "part"])} of ${s.length}</td><td class="${a ? "bad" : ""}">${a}</td><td class="${b ? "bad" : ""}">${b}</td></tr>`; }).join("")}</tbody></table>`;
}
function feedHtml(rs){
  const all = feed(rs), list = all.slice(0, PAGE * V.more); let last = "";
  if(!all.length) return `<h3>What they did</h3><p class="alg-none">Nothing recorded for these dates.</p>`;
  return `<h3>What they did <small>newest first</small></h3><ol class="alg-feed">${list.map(e => { const d = D(e.at), h = d !== last ? `<li class="alg-date">${E(d)}</li>` : ""; last = d;
    return `${h}<li class="alg-e t-${E(e.tone || "info")}" data-kind="${E(e.kind)}"><span class="alg-t">${E(range(e))}</span><span class="alg-i" aria-hidden="true">${e.icon}</span><span class="alg-b">${V.id ? "" : `<button type="button" class="alg-who" onclick="cmActivityLog.pick('${J(e.who.id)}')">${E(nameOf(e.who))}</button>`}<b>${E(e.title)}</b>${e.detail ? `<small>${E(e.detail)}</small>` : ""}</span>${typeof e.score === "number" ? `<span class="alg-s">${e.score}%</span>` : ""}</li>`; }).join("")}</ol>
    ${all.length > list.length ? `<button type="button" class="btn btn-ghost btn-sm alg-more" onclick="cmActivityLog.more()">Show more (${all.length - list.length} left)</button>` : ""}`;
}
function html(){
  const ps = people(), one = V.id ? ps.find(r => r.id === V.id) : null, rs = one ? [one] : ps, loading = rs.some(r => !xOf(r.id)), x = one && xOf(one.id);
  const opt = (v, l, c) => `<option value="${E(v)}"${String(v) === String(c) ? " selected" : ""}>${E(l)}</option>`;
  const dates = one && x ? [...new Set(ofDay(timeline(x.data, x), V.n).map(e => dateOf(e.at)))].slice(0, 60) : [];
  const first = one && x ? logOf(x.data)[0] : null;
  return `<div class="alg" role="dialog" aria-modal="true" aria-labelledby="algT">
    <div class="alg-h"><h2 id="algT" tabindex="-1">🧾 Activity log${one ? `: ${E(nameOf(one))}` : ""}</h2><button type="button" class="alg-x" aria-label="Close the activity log" onclick="cmActivityLog.close()">✕</button></div>
    <div class="alg-bar"><label>Trainee<select id="algWho" onchange="cmActivityLog.pick(this.value)">${opt("", `Everyone (${ps.length})`, V.id)}${ps.map(r => opt(r.id, nameOf(r), V.id)).join("")}</select></label>
      <label>Training day<select id="algDay" onchange="cmActivityLog.set('n',this.value)">${opt(0, "All days", V.n)}${(CF().days || []).map(d => opt(d.n, `Case Flow Day ${d.n}`, V.n)).join("")}</select></label>
      <label>Dates<select id="algDays" onchange="cmActivityLog.set('days',this.value)">${Object.entries(DAYSEL).map(([k, l]) => opt(k, l, V.days)).join("")}${dates.map(d => opt(d, D(d), V.days)).join("")}</select></label>
      <label>Show<select id="algWhat" onchange="cmActivityLog.set('what',this.value)">${Object.entries(WHAT).map(([k, w]) => opt(k, w[0], V.what)).join("")}</select></label>
      <button type="button" class="btn btn-sm btn-ghost" onclick="cmActivityLog.refresh()">↻ Refresh</button><button type="button" class="btn btn-sm btn-navy" onclick="cmActivityLog.csv()">⬇ Download</button>${one && x && V.n ? `<button type="button" class="btn btn-sm btn-navy alg-copy" onclick="cmActivityLog.copy()">📋 Copy summary</button>` : ""}</div>
    <div class="alg-body"><p class="alg-note">Times are in your time zone${zone() ? ` (${E(zone())})` : ""}.${one && x ? ` ${first ? `Opened and submitted times are kept from ${E(DT(first.at))}.` : "Opened and submitted times start the next time they sign in."}${x.savedAt ? ` Last saved ${E(DT(x.savedAt))}.` : ""}` : ""}</p>
    ${loading && one ? `<p class="alg-none">Loading…</p>` : (one ? standHtml(one) : everyoneHtml(rs)) + feedHtml(rs)}</div></div>`;
}
function draw(top){
  const w = document.getElementById("cmActLog"); if(!w) return;
  if(V.auto && V.id && xOf(V.id)){ V.n = lastDay(xOf(V.id)); V.auto = false; }   // opened on a trainee: the training day they worked on last
  const b = w.querySelector(".alg-body"), at = b && !top ? b.scrollTop : 0, f = document.activeElement && w.contains(document.activeElement) ? document.activeElement.id : "";
  const was = top ? null : [...w.querySelectorAll(".alg-day")].map(d => [d.dataset.n, d.open]);
  w.innerHTML = html();
  if(was) was.forEach(([n, o]) => { const d = w.querySelector(`.alg-day[data-n="${n}"]`); if(d) d.open = o; });
  w.querySelector(".alg-body").scrollTop = at;
  const g = f && document.getElementById(f); if(g) g.focus();
}
async function fill(force){
  while(state.auditExtraLoading) await new Promise(f => setTimeout(f, 200));
  if(typeof loadAuditExtras === "function" && (force || people().some(r => !xOf(r.id) || Date.now() - xOf(r.id).at > 60000))) try{ await loadAuditExtras(!!force); }catch(e){}
  draw();
}
const onKey = e => { const w = document.getElementById("cmActLog"); if(!w) return;
  if(e.key === "Escape"){ e.preventDefault(); return api.close(); }
  if(e.key !== "Tab") return;
  const f = [...w.querySelectorAll("button,select,summary")].filter(x => x.offsetParent), a = document.activeElement;
  if(!f.length) return;
  if(!w.contains(a) || (e.shiftKey ? a === f[0] || a.id === "algT" : a === f[f.length - 1])){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } };
// a cell a spreadsheet would run as a formula is kept as text
const cell = v => { let s = String(v == null ? "" : v); if(/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
function csvText(){
  const ps = people(), rs = V.id ? ps.filter(r => r.id === V.id) : ps;
  const rows = [["Trainee", "Batch", "Training day", "Date", "From", "To", "What", "Details", "Score"]].concat(feed(rs).map(e => [nameOf(e.who), e.who.batch || "", e.n || "", new Date(e.at).toLocaleDateString(), T(e.at), e.to ? T(e.to) : "", e.title, e.detail || "", typeof e.score === "number" ? e.score : ""]));
  return "\ufeff" + rows.map(r => r.map(cell).join(",")).join("\r\n");
}
const api = window.cmActivityLog = {
  KEY, standing, timeline, summary, summaryText, csvText, events: () => L.slice(),
  open(id){
    if(!isAdmin()) return;
    Object.assign(V, {id: id || "", n: 0, auto: !!id, days: id ? "all" : "7", what: "all", more: 1, from: document.activeElement});
    let w = document.getElementById("cmActLog");
    if(!w){ w = document.createElement("div"); w.id = "cmActLog"; w.addEventListener("mousedown", e => { if(e.target === w) api.close(); }); document.body.appendChild(w); document.addEventListener("keydown", onKey, true); }
    draw(true); document.getElementById("algT").focus(); fill();
  },
  close(){ const w = document.getElementById("cmActLog"); if(w) w.remove(); document.removeEventListener("keydown", onKey, true); if(V.from && V.from.isConnected) V.from.focus(); V.from = null; },
  pick(id){ V.auto = !!id && !V.n; V.id = id || ""; V.days = id || V.n ? "all" : "7"; V.more = 1; draw(true); },
  set(k, v){ V[k] = k === "n" ? Number(v) || 0 : v; if(k === "n") V.days = V.id || V.n ? "all" : "7"; V.more = 1; draw(k === "n"); },
  async copy(){
    const r = people().find(z => z.id === V.id), x = r && xOf(r.id); if(!x || !V.n) return;
    let ok = true; try{ await navigator.clipboard.writeText(summaryText(r, x, V.n)); }catch(e){ ok = false; }
    if(typeof toast === "function") toast(ok ? `Case Flow Day ${V.n} summary copied. Paste it in your chat.` : "The browser didn't allow copying. Use ⬇ Download instead.");
  },
  more(){ V.more++; draw(); },
  refresh(){ fill(true); },
  csv(){
    const u = URL.createObjectURL(new Blob([csvText()], {type: "text/csv;charset=utf-8"})), a = document.createElement("a");
    a.href = u; a.download = `activity-log-${(V.id ? nameOf(people().find(r => r.id === V.id)) : "everyone").replace(/[^\w-]+/g, "_")}-${new Date().toLocaleDateString("en-CA")}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
  }
};
// 🏅 Scorecard: the button above the trainee's graded activities, where a trainer reads that one is missing
function wrapCards(){
  const G = window.cmGradeCards; if(!G || typeof G.html !== "function" || G.html.__alg) return;
  const __html = G.html;
  G.html = function(r, me){ const h = __html.apply(this, arguments);
    return h && !me && isAdmin() && r && r.id ? `<p class="alg-link"><button type="button" class="btn btn-sm btn-navy" onclick="cmActivityLog.open('${J(r.id)}')">🧾 Activity log</button> <span>What they opened, submitted and had graded, with times.</span></p>` + h : h; };
  Object.assign(G.html, __html, {__alg: true});
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", wrapCards); else setTimeout(wrapCards, 0);

/* ---------- look: LSH navy and orange, bold, 14px and up ---------- */
const st = document.createElement("style"); st.id = "cm-activity-log"; st.textContent = `
#cmActLog{position:fixed;inset:0;z-index:9500;background:rgba(20,24,48,.55);display:flex;justify-content:flex-end;}
.alg{width:min(1080px,100%);height:100%;background:#fff;color:#141A2E;display:flex;flex-direction:column;font:600 15px/1.4 'Inter',system-ui,sans-serif;box-shadow:-12px 0 40px rgba(20,24,48,.35);}
.alg-h{background:#1E2340;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 20px;border-bottom:3px solid #DB8437;}
.alg-h h2{margin:0;font:800 22px 'Inter',system-ui,sans-serif;color:#fff;outline:0;overflow-wrap:anywhere;}
.alg-x{border:0;background:transparent;color:#fff;font-size:20px;cursor:pointer;min-width:40px;min-height:40px;}
.alg-bar{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:flex-end;padding:12px 20px;background:#F6F7FB;border-bottom:1px solid #DCE0EA;}
.alg-bar label{display:flex;flex-direction:column;gap:3px;font-size:14px;font-weight:700;color:#1E2340;}
.alg-bar select{font:600 15px 'Inter',system-ui,sans-serif;padding:7px 10px;border:1px solid #8A90A8;border-radius:8px;background:#fff;color:#1E2340;min-height:38px;max-width:260px;}
.alg-body{flex:1;overflow:auto;padding:14px 20px 28px;}
.alg .btn{font-size:14px;}
.alg-note{margin:0 0 6px;font-size:14px;color:#3c4160;}
.alg h3{margin:16px 0 8px;font:800 18px 'Inter',system-ui,sans-serif;color:#1E2340;} .alg h3 small{font-size:14px;font-weight:600;color:#3c4160;}
.alg table{width:100%;border-collapse:collapse;font-size:15px;} .alg th{text-align:left;font-size:14px;font-weight:700;color:#3c4160;padding:6px 10px;border-bottom:1px solid #DCE0EA;}
.alg td{padding:8px 10px;border-bottom:1px solid #ECEEF4;vertical-align:top;} .alg td.bad{color:#A8321F;font-weight:800;}
.alg-nw{white-space:nowrap;} .alg-all td{font-variant-numeric:tabular-nums;}
.alg-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px 24px;margin:0;padding:12px 0;border-top:2px solid #1E2340;border-bottom:1px solid #DCE0EA;} .alg-sum dt{font-size:14px;font-weight:700;color:#3c4160;} .alg-sum dd{margin:2px 0 0;font-size:16px;font-weight:800;color:#1E2340;} .alg-sum .bad dd{color:#A8321F;}
.alg-day{border:1px solid #DCE0EA;border-radius:10px;margin-bottom:8px;overflow:hidden;}
.alg-day summary{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;cursor:pointer;padding:9px 12px;background:#F1F2F7;color:#1E2340;font-size:16px;}
.alg-day summary::before{content:"▸";} .alg-day[open] summary::before{content:"▾";} .alg-day summary::-webkit-details-marker{display:none;}
.alg-n{font-size:14px;font-weight:700;color:#3c4160;} .alg-n.ok{color:#24563A;} .alg-n.bad{color:#A8321F;}
.alg-day td:nth-child(1){width:32%;font-weight:700;} .alg-st{font-weight:800;width:20%;}
.st-ok .alg-st{color:#24563A;} .st-low .alg-st,.st-part .alg-st{color:#7A3F0E;} .st-fail .alg-st,.st-open .alg-st,.st-wait .alg-st{color:#A8321F;} .st-none td{color:#565C74;}
.alg-feed{list-style:none;margin:0;padding:0;} .alg-date{font-weight:800;color:#1E2340;padding:12px 0 4px;border-bottom:2px solid #1E2340;}
.alg-e{display:grid;grid-template-columns:170px 26px 1fr auto;gap:8px;padding:8px 0;border-bottom:1px solid #ECEEF4;align-items:start;}
.alg-t{font-variant-numeric:tabular-nums;color:#3c4160;} .alg-b b{font-weight:700;overflow-wrap:anywhere;} .alg-b small{display:block;font-size:14px;font-weight:600;color:#3c4160;overflow-wrap:anywhere;}
.alg-e.t-bad .alg-b b{color:#A8321F;} .alg-s{font-weight:800;font-variant-numeric:tabular-nums;}
.alg-who{border:0;background:transparent;padding:0;margin:0 8px 0 0;font:800 15px 'Inter',system-ui,sans-serif;color:#1E2340;text-decoration:underline;cursor:pointer;text-align:left;}
.alg-none{padding:14px 0;color:#3c4160;} .alg-more{margin-top:12px;}
.alg button:focus-visible,.alg select:focus-visible,.alg summary:focus-visible{outline:3px solid #DB8437;outline-offset:1px;}
.alg-link{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;margin:0 0 12px;font:600 14px 'Inter',system-ui,sans-serif;color:#3c4160;}
@media (max-width:760px){ .alg-e{grid-template-columns:26px 1fr auto;} .alg-t{grid-column:1/-1;} .alg-day table,.alg-day tbody,.alg-day tr,.alg-day td,.alg-day td:nth-child(1),.alg-st{display:block;width:auto;} .alg-day thead{display:none;} .alg-day td{border:0;padding:2px 12px;} .alg-day tr{border-bottom:1px solid #DCE0EA;padding:8px 0;} .alg-all{display:block;overflow-x:auto;} }
`;
document.head.appendChild(st);
})();
