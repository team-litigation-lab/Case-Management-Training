/* ============================================================
   💬 SUMMARY FEEDBACK, AND EVERY TRAINER FEEDBACK ON THE SCORECARD

   The owner: "Give me an option to give a summarized feedback // also the manual feedback should also reflect on the
   scorecards", "and should show on their end too".
   • The trainer: on a trainee's card in 🏅 Scorecard (js/cm-scorecard.js), above 📤 Send progress, "💬 Trainer feedback":
       – 💬 Summary feedback: an overall summary, with ⭐ Strengths, 🔧 To work on and ➡ Next steps; quick-pick chips made
         from the card's own numbers (the strongest and weakest day and area, what is below the pass mark, a safety-gate
         breach, what is missing) add a line to their box, ✨ Draft from the scorecard fills all four for the trainer to
         edit (rules only, no AI call), and 💾 Save summary keeps it. An empty summary saved removes it. Words typed and
         not saved yet stay through any redraw of the page (keepTyped).
       – 🗒 All feedback given: every manual feedback the trainee has had, by day (then "Across the course"), each with
         where it belongs, who wrote it and when: the summary, each 📤 Send progress note and day note, each day's sent
         review (and the private trainer note, trainers only), the 🧑‍🏫 notes on graded activities, case calls, Graded Calls,
         Portal simulators and Skill Builders (js/cm-trainer-notes.js), the 💬 notes on a day's graded pieces
         (js/cm-batch-sheet.js) and a Learning Check's comment.
       – 📤 Send progress (js/cm-send-progress.js) opens with its 💬 Trainer's feedback filled in from the summary (the
         card's boxes as they stand), so it is written once.
       – ⬇ Download: a "💬 Trainer feedback" table lists every item (🏅 Scores stays the table on the page).
       – 🏆 Rankings & Progress Report (js/cm-rankings.js): its 💬 Trainer's Feedback column is this summary, condensed (else
         the newest feedback the trainee can see, wherever it was given, never a private note), and an edit of that cell saves the summary here (cellOf, saveText): one copy.
   • Stored in the trainee's feedback:<id> as summary: {text, strengths, work, next, by, at}: the trainer's part of the
     record (worker.js OWNED.feedback keeps it in feedback-admin:<id>), so a trainee's save can never write, change or drop it.
   • The trainee: 🏅 My Performance opens with 💬 Summary from your trainer (above ✅ the passing score) and every note
     from their trainer under it, and 📒 My Progress Log opens with the same summary and notes (above 📬 Progress from
     your trainer). Private trainer notes are never shown to the trainee (and the Worker never sends them).
   Everything shown is escaped. window.cmSummaryFeedback: {items, summaryOf, draft, chips, save, store, chip, fill, cardHtml,
   traineeHtml, noteText, cellOf, parse, saveText, state}.
   ============================================================ */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined" || typeof state === "undefined" || window.cmSummaryFeedback) return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const J = s => String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const A = s => E(J(s));   // a value inside a quoted JS string inside an HTML attribute
const isTrainer = () => !!state.isAdmin && !state.adminPreview;
const isTrainee = () => !!state.traineeId && !state.isAdmin;
const DT = new Intl.DateTimeFormat(undefined, {month: "short", day: "numeric", year: "numeric"});
const when = v => { const d = v ? new Date(v) : null; return d && isFinite(d) ? DT.format(d) : ""; };
const clip = (t, n) => (t = String(t || "").replace(/\s+/g, " ").trim()).length > n ? t.slice(0, n - 1) + "…" : t;
const FIELDS = [["strengths", "⭐ Strengths", "What they did well"], ["work", "🔧 To work on", "What to improve"], ["next", "➡ Next steps", "What to do next"]];
const S = {chips: {}, msg: {}, prefill: null, keep: {}};

/* ---------- reading the feedback record ---------- */
const trim = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
function summaryOf(fb){
  const s = fb && fb.summary;
  if(!s || typeof s !== "object") return null;
  const o = {text: trim(s.text, 4000), strengths: trim(s.strengths, 2000), work: trim(s.work, 2000), next: trim(s.next, 2000), by: trim(s.by, 120), at: trim(s.at, 40)};
  return o.text || o.strengths || o.work || o.next ? o : null;
}
// every activity's title and the Case Flow day it is taught on (as js/cm-trainer-notes.js lists them)
let ACTS = null;
function acts(){
  if(ACTS) return ACTS;
  const CF = window.CM_CASE_FLOW || {days: []}, out = {}, taught = {};
  (CF.sequence || []).forEach(sd => (sd.phases || []).forEach(ph => (ph.blocks || []).forEach(id => { taught[id] = sd.n; })));
  (CF.days || []).forEach(d => (d.modules || []).forEach(m => { if(m.id && !out[m.id]) out[m.id] = {title: m.title || m.id, n: d.n};
    (m.blocks || []).forEach(b => { if(b && b.id) out[b.id] = {title: b.title || b.id, n: taught[b.id] || d.n}; }); }));
  Object.entries(window.CM_AIG_EXTRA || {}).forEach(([id, x]) => { if(x && x.b && !out[id]) out[id] = {title: x.b.title || id, n: typeof x.n === "number" ? x.n : 5}; });
  if((CF.days || []).length) ACTS = out;
  return out;
}
const toolTitle = id => { const T = typeof PRACTICE_TOOLS !== "undefined" && Array.isArray(PRACTICE_TOOLS) ? PRACTICE_TOOLS : []; const t = T.find(x => x.id === id); return t ? t.title : id; };
function actWhere(key, callsim){
  const m = /^(call|gc|ps|sb):(.*)$/.exec(key), X = acts();
  if(!m){ const a = X[key] || {}; return {icon: "🧑‍🏫", where: `Graded activity · ${a.title || key}`, day: a.n || null}; }
  if(m[1] === "call"){ const a = X[m[2]] || {}; return {icon: "📞", where: `Case call · ${a.title || m[2]}`, day: a.n || null}; }
  if(m[1] === "gc"){ const b = ((callsim && callsim.best) || {})[m[2]] || {}; return {icon: "🎯", where: `Graded Call · ${b.line || m[2].replace(/^line:/, "")}`, day: null}; }
  if(m[1] === "ps") return {icon: "🧰", where: `Portal simulator · ${m[2]}`, day: null};
  return {icon: "🛠", where: `Skill Builder · ${toolTitle(m[2])}`, day: null};
}
const dayOfId = id => { const d = (typeof DAYS !== "undefined" ? DAYS : []).find(x => String(x.id) === String(id)); return d ? {n: d.cf ? d.cf.n : null, title: String(d.title || "").replace(/^Case Flow Day \d+ · /, "")} : {n: null, title: ""}; };
const isTrainerReview = v => !!(v && typeof v === "object" && v.status === "sent" && (!v.auto || v.editedByTrainer));
const list = xs => (Array.isArray(xs) ? xs : []).map(x => String(x || "").trim()).filter(Boolean);
/* every manual feedback in a feedback:<id> record: [{src, icon, where, day, text, by, at, priv}], newest first.
   forTrainee: the trainee's own view (no private trainer note) */
function items(fb, opt){
  opt = opt || {}; const out = [], add = o => { if(o.text && String(o.text).trim()) out.push(Object.assign({by: "", at: "", day: null, priv: false}, o, {text: String(o.text).trim()})); };
  if(!fb || typeof fb !== "object") return out;
  const s = summaryOf(fb);
  if(s) add({src: "summary", icon: "💬", where: "Summary feedback", text: [s.text].concat(FIELDS.filter(([k]) => s[k]).map(([k, l]) => `${l.replace(/^\S+\s/, "")}: ${s[k]}`)).filter(Boolean).join("\n"), by: s.by, at: s.at});
  (Array.isArray(fb.reports) ? fb.reports : []).forEach(r => { if(!r || typeof r !== "object") return;
    add({src: "report", icon: "📤", where: "Send progress · Trainer's feedback", text: r.note, by: r.by, at: r.at});
    Object.entries(r.dayNotes && typeof r.dayNotes === "object" ? r.dayNotes : {}).forEach(([n, t]) => add({src: "report", icon: "📤", where: `Send progress · note on Day ${n}`, day: Number(n) || null, text: t, by: r.by, at: r.at})); });
  Object.entries(fb.days && typeof fb.days === "object" ? fb.days : {}).forEach(([id, v]) => { if(!v || typeof v !== "object") return; const d = dayOfId(id);
    if(isTrainerReview(v)) add({src: "review", icon: "📝", where: `Day review${d.title ? " · " + d.title : ""}${v.rating ? " · " + v.rating : ""}`, day: d.n,
      text: [v.summary].concat(list(v.strengths).length ? ["What you did well: " + list(v.strengths).join("; ")] : [], list(v.areasToBuild).length ? ["To build next: " + list(v.areasToBuild).join("; ")] : [], list(v.nextDayFocus).length ? ["Focus for the next day: " + list(v.nextDayFocus).join("; ")] : []).filter(Boolean).join("\n"),
      by: v.sentBy || v.by, at: v.sentAt || v.at});
    if(!opt.forTrainee && v.trainerNote) add({src: "private", icon: "🔒", where: `Private trainer note${d.title ? " · " + d.title : ""} (not shown to the trainee)`, day: d.n, text: v.trainerNote, priv: true}); });
  Object.entries(fb.activities && typeof fb.activities === "object" ? fb.activities : {}).forEach(([k, n]) => { if(!n || typeof n !== "object") return;
    const w = actWhere(k, opt.callsim); add({src: "note", icon: w.icon, where: w.where, day: w.day, text: n.comment, by: n.by, at: n.at}); });
  Object.entries(fb.pieces && typeof fb.pieces === "object" ? fb.pieces : {}).forEach(([k, p]) => { if(!p || typeof p !== "object") return;
    const i = String(k).indexOf("|"), n = Number(String(k).slice(0, i)) || null; add({src: "piece", icon: "💬", where: `Graded piece · ${String(k).slice(i + 1)}`, day: n, text: p.text, by: p.by, at: p.at}); });
  Object.entries(fb.caseFlow && typeof fb.caseFlow === "object" ? fb.caseFlow : {}).forEach(([id, t]) => { if(!t || typeof t !== "object" || !t.comment) return;
    const a = acts()[id] || {}; add({src: "lc", icon: "🧩", where: `Learning Check · ${a.title || id}${typeof t.score === "number" ? ` · ${t.score}%` : ""}`, day: a.n || null, text: t.comment, by: t.by, at: t.at}); });
  return out.sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
}
const latest = fb => items(fb).reduce((m, x) => String(x.at || "") > m ? String(x.at || "") : m, "");

/* ---------- the rules-based draft and the quick-pick chips, from the card's numbers ---------- */
function facts(r){
  const m = (r && r.m) || {}, P = (window.cmScorecard && cmScorecard.model && cmScorecard.model.PASS) || 80;
  const days = (m.days || []).filter(x => x.S != null).slice().sort((a, b) => b.S - a.S);
  const dims = (m.dims || []).filter(x => x.v != null).slice().sort((a, b) => b.v - a.v);
  const low = (m.items || []).filter(x => typeof x.pct === "number" && x.pct < P).sort((a, b) => a.pct - b.pct);
  const top = (m.items || []).filter(x => typeof x.pct === "number" && x.pct >= 90).sort((a, b) => b.pct - a.pct);
  const gate = ((m.gate || {}).breaches) || [];
  // (what 📤 Send progress lists as missing or failed; a trainer's own review is not work the trainee owes)
  let missing = []; try{ missing = window.cmBatchSheet && cmBatchSheet.snapshot ? (cmBatchSheet.snapshot(r).missing || []).filter(t => !/Trainer feedback/i.test(t)) : []; }catch(e){ missing = []; }
  return {m, P, days, dims, low, top, gate, missing, first: String((r && r.name) || "").split(" ")[0] || "They"};
}
// [{f: field, label, line}]: each a line the trainer can add to a box with one click
function chips(r){
  const F = facts(r), out = [], seen = new Set(), add = (f, label, line) => { if(!seen.has(line)){ seen.add(line); out.push({f, label, line}); } };
  if(F.days.length > 1) add("strengths", `Strongest day: Day ${F.days[0].n} (${F.days[0].S}%)`, `Day ${F.days[0].n} was your strongest day (${F.days[0].S}%).`);
  if(F.dims.length && F.dims[0].v >= F.P) add("strengths", `Strongest area: ${F.dims[0].k.label} (${F.dims[0].v}%)`, `Strong in ${F.dims[0].k.label} (${F.dims[0].v}%).`);
  F.top.slice(0, 2).forEach(x => add("strengths", `${clip(x.name, 40)} (${x.pct}%)`, `${clip(x.name, 90)}: ${x.pct}% on Day ${x.day}.`));
  F.gate.slice(0, 2).forEach(x => add("work", `⛔ Safety gate: ${clip(x.name, 40)}`, `Safety gate: ${clip(x.name, 110)} (Day ${x.day}) must be right for a pass.`));
  if(F.days.length > 1 && F.days[F.days.length - 1].S < 90){ const w = F.days[F.days.length - 1]; add("work", `Weakest day: Day ${w.n} (${w.S}%)`, `Day ${w.n} needs the most work (${w.S}%).`); }
  if(F.dims.length > 1 && F.dims[F.dims.length - 1].v < 90){ const w = F.dims[F.dims.length - 1]; add("work", `Weakest area: ${w.k.label} (${w.v}%)`, `Work on ${w.k.label} (${w.v}%).`); }
  F.low.slice(0, 3).forEach(x => add("work", `Below ${F.P}%: ${clip(x.name, 36)} (${x.pct}%)`, `${clip(x.name, 90)}: ${x.pct}% on Day ${x.day}, below the ${F.P}% pass mark.`));
  F.missing.slice(0, 3).forEach(t => add("next", `Missing: ${clip(t, 44)}`, `Complete: ${clip(t, 140)}.`.replace(/\.\.$/, ".")));
  return out;
}
function draft(r){
  const F = facts(r), m = F.m, ov = m.overall, P = F.P, name = F.first;
  const st = (window.cmScorecard && cmScorecard.model && cmScorecard.model.STATUS) || {};
  let text;
  if(ov == null) text = `${name} has no scored work yet. Start with Day 1's activities and Knowledge Check so the Overall can be worked out.`;
  else {
    const head = m.status === "pass" ? `${name} is passing at ${ov}% overall.` : m.status === "gate" ? `${name} is at ${ov}% overall, but a safety-gate item was missed, so this is not a pass yet.`
      : ov >= P ? `${name} is at ${ov}% overall, at the ${P}% pass mark; the pass is confirmed once the critical items are checked.` : `${name} is at ${ov}% overall, ${P - ov} point${P - ov === 1 ? "" : "s"} below the ${P}% pass mark.`;
    const best = F.days[0], worst = F.days.length > 1 ? F.days[F.days.length - 1] : null;
    text = [head, best && worst && best.n !== worst.n ? `Strongest on Day ${best.n} (${best.S}%); Day ${worst.n} needs the most work (${worst.S}%).` : best ? `Day ${best.n}: ${best.S}%.` : "", m.tier ? `Tier: ${m.tier.label}.` : (st[m.status] || "")].filter(Boolean).join(" ");
  }
  const C = chips(r), lines = f => C.filter(c => c.f === f).map(c => c.line);
  const strengths = lines("strengths").slice(0, 3), work = lines("work").slice(0, 4), next = lines("next").slice(0, 3);
  if(m.status === "gate") next.unshift("Fix the safety-gate item first: a pass needs every critical item right.");
  else if(ov != null && ov < P && F.low[0]) next.push(`Redo ${clip(F.low[0].name, 80)} to lift Day ${F.low[0].day}'s score.`);
  else if(ov != null && ov >= P && ov < 90) next.push("Keep going toward Exemplary (90%+): lift the items between 80% and 90%.");
  else if(ov != null && ov >= 90) next.push("Keep it up: every score so far is Exemplary.");
  const b = xs => xs.map(x => "• " + x).join("\n");
  return {text, strengths: b(strengths), work: b(work), next: b(next)};
}

/* ---------- the trainer's card ---------- */
const rowOf = id => ((window.cmScorecard && cmScorecard.rows ? cmScorecard.rows() : []).find(r => String(r.id) === String(id))) || null;
const fbOf = r => (r && r.c && r.c.fb) || {};
function itemHtml(x, me){
  return `<li class="sfb-it${x.priv ? " sfb-priv" : ""}"><span class="sfb-ic" aria-hidden="true">${E(x.icon)}</span><div><b>${E(x.where)}</b><p>${E(x.text)}</p>
    <small>${E(x.by || (me ? "Your trainer" : "Trainer"))}${x.at ? " · " + E(when(x.at)) : ""}</small></div></li>`;
}
function listHtml(xs, me){
  if(!xs.length) return `<p class="sfb-none">${me ? "No feedback from your trainer yet." : "No manual feedback given yet."}</p>`;
  const groups = [1, 2, 3, 4, 5].map(n => [`Day ${n}`, xs.filter(x => x.day === n)]).concat([["Across the course", xs.filter(x => !(x.day >= 1 && x.day <= 5))]]).filter(g => g[1].length);
  return groups.map(([h, g]) => `<div class="sfb-g"><h5>${E(h)}</h5><ul>${g.map(x => itemHtml(x, me)).join("")}</ul></div>`).join("");
}
function cardHtml(r){
  if(!isTrainer() || !r) return "";
  const fb = fbOf(r), s = summaryOf(fb) || {}, xs = items(fb, {callsim: r.c && r.c.callsim}), id = String(r.id), ch = S.chips[id] = chips(r), msg = S.msg[id] || "";
  delete S.msg[id];   // (a save's own word, said once: after that the record's "Saved <date> by <trainer>")
  // (a box holds what the trainer typed and hasn't saved, if any: S.keep; data-orig is always what is saved)
  const keep = S.keep[id] || {}, kept = Object.keys(keep).length > 0;
  const box = (f, label, ph, rows) => `<label class="sfb-lab"><span>${label}</span><textarea data-f="${f}" rows="${rows}" data-orig="${E(s[f] || "")}" placeholder="${E(ph)}">${E(keep[f] != null ? keep[f] : s[f] || "")}</textarea></label>`;
  return `<section class="sfb sfb-trainer" data-id="${E(id)}" aria-label="Trainer feedback">
    <h4>💬 Trainer feedback</h4>
    <div class="sfb-sum"><div class="sfb-sumh"><b>💬 Summary feedback</b><span>An overall summary of ${E(r.name)}'s performance: they see it at the top of 🏅 My Performance and their 📒 Progress Log, and it fills 📤 Send progress.</span></div>
      ${box("text", "Overall", "How they are doing overall, in a sentence or two…", 2)}
      <div class="sfb-three">${FIELDS.map(([f, l, ph]) => box(f, l, ph + "…", 3)).join("")}</div>
      ${ch.length ? `<div class="sfb-chips" aria-label="Quick picks from the scorecard"><small>Quick picks from the scorecard (adds a line):</small>${ch.map((c, i) => `<button type="button" class="sfb-chip sfb-c-${c.f}" title="${E(c.line)}" onclick="cmSummaryFeedback.chip('${A(id)}',${i})">＋ ${E(c.label)}</button>`).join("")}</div>` : ""}
      <div class="sfb-acts"><button type="button" class="btn btn-ghost btn-sm sfb-draft" onclick="cmSummaryFeedback.fill('${A(id)}')">✨ Draft from the scorecard</button>
        <button type="button" class="btn btn-navy btn-sm sfb-save" onclick="cmSummaryFeedback.save('${A(id)}')">💾 Save summary</button>
        <span class="sfb-st" aria-live="polite">${E(msg || (kept ? "Not saved yet: 💾 Save summary keeps it" : s.at ? `Saved ${when(s.at)}${s.by ? " by " + s.by : ""}` : "Not saved yet"))}</span></div></div>
    <details class="sfb-all" open><summary>🗒 All feedback given to ${E(r.name)} (${xs.length})</summary>${listHtml(xs, false)}</details>
  </section>`;
}
const boxes = id => { const sec = [...document.querySelectorAll(".sfb-trainer")].find(x => x.dataset.id === String(id)); return sec ? Object.fromEntries([...sec.querySelectorAll("textarea[data-f]")].map(t => [t.dataset.f, t])) : null; };
function chip(id, i){
  const c = (S.chips[id] || [])[i], b = boxes(id); if(!c || !b || !b[c.f]) return;
  const t = b[c.f], line = "• " + c.line; if(t.value.includes(c.line)) return;
  t.value = (t.value.trim() ? t.value.replace(/\s+$/, "") + "\n" : "") + line; t.focus();
}
function fill(id){
  const r = rowOf(id), b = boxes(id); if(!r || !b) return;
  const has = Object.values(b).some(t => t.value.trim());
  if(has && typeof confirm === "function" && !confirm("Replace what is in the summary boxes with a draft from the scorecard?")) return;
  const d = draft(r); Object.entries(d).forEach(([f, v]) => { if(b[f]) b[f].value = v; });
  const st = b.text.closest(".sfb").querySelector(".sfb-st"); if(st) st.textContent = "Draft: edit it, then 💾 Save summary";
}
const who = () => state.traineeName || "Trainer";
// 💾 the summary written into feedback:<id>, read again just before (the trainee's reviews and other trainers' feedback are
// kept): v = {text, strengths, work, next}, all empty removes it. Every copy this page holds of the record then has it (the
// 🏅 Scorecard's row, the Trainee Audit's), so the card and the 🏆 Rankings & Progress Report say the same. The saved record.
async function store(id, v){
  if(!isTrainer()) throw new Error("only a trainer writes a summary");
  v = Object.fromEntries(["text"].concat(FIELDS.map(f => f[0])).map(f => [f, trim(v && v[f], f === "text" ? 4000 : 2000)]));
  const key = "feedback:" + id, fb = (await sharedGet(key)) || {};
  if(!fb.days || typeof fb.days !== "object") fb.days = {};
  const any = Object.values(v).some(Boolean);
  if(!any && !fb.summary) return fb;   // (nothing to remove)
  if(any) fb.summary = Object.assign(v, {by: who(), at: new Date().toISOString()}); else delete fb.summary;
  const ok = await sharedSet(key, fb); if(ok === false) throw new Error("not saved");
  delete S.keep[String(id)];   // (words typed on the card and not saved give way to the summary just saved, from anywhere)
  const r = rowOf(id); if(r && r.c) r.c.fb = fb;
  const x = (state.auditExtra || {})[id]; if(x){ x.fbRec = fb; x.fb = fb.days; }
  return fb;
}
async function save(id){
  if(!isTrainer()) return false;
  const b = boxes(id); if(!b) return false;
  const v = Object.fromEntries(Object.entries(b).map(([f, t]) => [f, t.value]));
  const st = b.text.closest(".sfb").querySelector(".sfb-st"); if(st) st.textContent = "Saving…";
  try{
    const fb = await store(id, v), s = summaryOf(fb);
    Object.values(b).forEach(t => { t.dataset.orig = t.value.trim(); });
    S.msg[id] = s ? `✓ Saved ${when(s.at)} by ${s.by}` : "Summary removed";
    if(typeof toast === "function") toast(s ? "💬 Summary saved: the trainee sees it on 🏅 My Performance and in their 📒 Progress Log." : "Summary removed.");
    redraw(); return true;
  }catch(e){ if(st) st.textContent = "Not saved: check your connection and try again."; return false; }
}
/* 🏆 the Rankings & Progress Report's 💬 Trainer's Feedback cell (js/cm-rankings.js): the summary, condensed (Strengths /
   To work on / Next steps on one line), else the latest 📤 Send progress note. {full: all of it (the report clips it for the
   table with its own clip(); an edit of the cell starts from all of it), by: "— <trainer>, <date>"}. An edit of the cell
   (saveText) is the summary again: the words before the first label are the overall summary, each label's words its box. */
const LABELS = {strengths: "Strengths", work: "To work on", next: "Next steps"};
const flat = t => String(t || "").split(/\n+/).map(x => x.replace(/^\s*[•\-*]\s*/, "").trim()).filter(Boolean).map(x => /[.!?…:;]$/.test(x) ? x : x + ".").join(" ");
const byLine = (by, at) => `— ${by || "Trainer"}${when(at) ? ", " + when(at) : ""}`;
function cellOf(fb){
  const s = summaryOf(fb);
  if(s){ const full = [flat(s.text)].concat(FIELDS.filter(([f]) => s[f]).map(([f]) => `${LABELS[f]}: ${flat(s[f])}`)).filter(Boolean).join(" ");
    return {full, by: byLine(s.by, s.at), src: "summary"}; }
  // no summary: the newest feedback the trainee can see, wherever the trainer gave it (📤 Send progress or one of its day
  // notes, a day review, a note on a graded activity, a call, a simulator, a Skill Builder, a graded piece or a Learning
  // Check), with where it came from. Never a private trainer note: the report can be shared.
  const n = items(fb, {forTrainee: true}).find(x => x.src !== "summary" && !x.priv);
  if(n) return {full: flat(n.text), by: byLine(n.by, n.at) + " · " + (n.src === "report" ? "📤 " + n.where.replace(/ · Trainer's feedback$/, "") : n.icon + " " + n.where), src: n.src};
  return {full: "", by: "", src: ""};
}
function parse(text){
  const t = String(text == null ? "" : text).replace(/\s+/g, " ").trim(), o = {text: "", strengths: "", work: "", next: ""};
  const key = l => Object.keys(LABELS).find(k => LABELS[k].toLowerCase() === l.toLowerCase());
  const re = /(^|\s)(Strengths|To work on|Next steps):\s*/gi; let f = "text", from = 0, m;
  while((m = re.exec(t))){ o[f] = (o[f] + " " + t.slice(from, m.index)).trim(); f = key(m[2]); from = re.lastIndex; }
  o[f] = (o[f] + " " + t.slice(from)).trim();
  return o;
}
const saveText = (id, text) => store(id, parse(text));
// the card drawn again with the summary just saved (the scorecard keeps open sections open)
function redraw(){
  if(typeof render !== "function") return;
  const open = [...document.querySelectorAll(".scx-page details[open] > summary")].map(s => s.textContent);
  render();
  if(open.length) document.querySelectorAll(".scx-page details > summary").forEach(s => { if(open.includes(s.textContent)) s.parentElement.open = true; });
}
// what 📤 Send progress's 💬 Trainer's feedback opens with: the card's boxes as they stand, else the saved summary
function noteText(id){
  const b = boxes(id), r = rowOf(id), s = b ? Object.fromEntries(Object.entries(b).map(([f, t]) => [f, t.value.trim()])) : (summaryOf(fbOf(r)) || {});
  return [s.text].concat(FIELDS.filter(([f]) => s[f]).map(([f, l]) => `${l.replace(/^\S+\s/, "")}:\n${s[f]}`)).filter(Boolean).join("\n\n");
}

/* ---------- the trainee: 💬 Summary from your trainer, and every note under it ---------- */
function myFb(){
  let a = null; try{ a = window.cmScorecard && cmScorecard.myCtx ? cmScorecard.myCtx().fb : null; }catch(e){ a = null; }
  const b = state.myFeedbackRaw || null;
  if(!a || !Object.keys(a).length) return b || {};
  if(!b) return a;
  return latest(b) > latest(a) ? b : a;
}
function traineeHtml(fb, where){
  // (📒 the Progress Log's 📬 Progress from your trainer already shows each report's notes: there they aren't said twice)
  const s = summaryOf(fb), xs = items(fb, {forTrainee: true}).filter(x => x.src !== "summary" && (where === "perf" || x.src !== "report"));
  if(!s && !xs.length) return "";
  return `<section class="sfb sfb-mine sfb-${where}" aria-label="Summary from your trainer">
    ${s ? `<div class="sfb-sumv"><h3>💬 Summary from your trainer</h3>${s.text ? `<p class="sfb-lead">${E(s.text)}</p>` : ""}
      ${FIELDS.some(([f]) => s[f]) ? `<div class="sfb-three">${FIELDS.filter(([f]) => s[f]).map(([f, l]) => `<div class="sfb-col sfb-col-${f}"><b>${l}</b><p>${E(s[f])}</p></div>`).join("")}</div>` : ""}
      <small>${E(s.by || "Your trainer")}${s.at ? " · " + E(when(s.at)) : ""}</small></div>` : ""}
    ${xs.length ? `<details class="sfb-all"${where === "perf" ? " open" : ""}><summary>🗒 Notes from your trainer (${xs.length})</summary>${listHtml(xs, true)}</details>` : ""}
  </section>`;
}

/* ---------- where it is drawn: decorating the pages after they are drawn (js/cm-scorecard.js stays as it is) ---------- */
// what the trainer has typed in a summary box and not saved, per trainee (S.keep), read from the page just before a redraw
// replaces it, so no redraw loses it: a background refresh, the admin shell's own while the grades load, another trainee
// picked and back again. The box that had the focus gets it back, with its caret. A save (store) lets it go.
function keepTyped(){
  let focus = null; const a = document.activeElement;
  document.querySelectorAll(".sfb-trainer[data-id]").forEach(sec => {
    const id = sec.dataset.id, v = {};
    sec.querySelectorAll("textarea[data-f]").forEach(t => { if(t.value.trim() !== (t.dataset.orig || "").trim()) v[t.dataset.f] = t.value;
      if(t === a) focus = {id, f: t.dataset.f, from: t.selectionStart, to: t.selectionEnd}; });
    if(Object.keys(v).length) S.keep[id] = v; else delete S.keep[id];
  });
  return focus;
}
function refocus(focus){
  const a = document.activeElement; if(a && a !== document.body) return;   // (the trainer has moved on: leave the focus where it is)
  const sec = [...document.querySelectorAll(".sfb-trainer[data-id]")].find(x => x.dataset.id === focus.id), t = sec && sec.querySelector(`textarea[data-f="${focus.f}"]`);
  if(t){ t.focus(); try{ t.setSelectionRange(focus.from, focus.to); }catch(e){} }
}
function decorate(html){
  if(!html || html.indexOf("bs-pt") < 0) return html;
  const t = document.createElement("template"); t.innerHTML = html; let changed = false;
  if(isTrainer()){
    const focus = keepTyped();
    t.content.querySelectorAll(".bs-pt[data-id]").forEach(card => {
      if(card.querySelector(".sfb")) return;
      const r = rowOf(card.dataset.id); if(!r) return;
      const at = card.querySelector(".sp-card") || card.querySelector(".bs-pt-how"), wrap = card.querySelector(".bs-pt-wrap");
      const h = cardHtml(r); if(!h) return;
      if(at) at.insertAdjacentHTML("beforebegin", h); else if(wrap) wrap.insertAdjacentHTML("beforeend", h); else return;
      changed = true; });
    if(focus && changed) queueMicrotask(() => { try{ refocus(focus); }catch(e){} });   // (once the redraw has put the page in)
  }
  else if(isTrainee()){
    const top = t.content.querySelector(".scx-card"), h = top && !top.querySelector(".sfb") ? traineeHtml(myFb(), "perf") : "";
    if(h){ const pass = top.querySelector(".scx-pass"); if(pass) pass.insertAdjacentHTML("beforebegin", h); else top.insertAdjacentHTML("afterbegin", h); changed = true; }
  }
  return changed ? t.innerHTML : html;
}
function wrapPage(){
  const f = window.renderScorecardPage; if(typeof f !== "function" || f.__sfb) return;
  const w = function(){ const html = f.apply(this, arguments); try{ return decorate(html); }catch(e){ console.warn("summary feedback", e); return html; } };
  w.__sfb = true; window.renderScorecardPage = w;
}
// 📒 My Progress Log: the summary and the notes open it (above 📬 Progress from your trainer)
function wrapDash(){
  const f = window.renderDashboard; if(typeof f !== "function" || f.__sfb) return;
  const w = function(){
    const html = f.apply(this, arguments);
    if(!isTrainee()) return html;
    try{ const box = traineeHtml(state.myFeedbackRaw || {}, "log"); if(!box) return html;
      const t = document.createElement("template"); t.innerHTML = html;
      const h = t.content.querySelector("#myProgressLog .plog-h"); if(!h) return html;
      h.insertAdjacentHTML("afterend", box); return t.innerHTML; }catch(e){ return html; }
  };
  w.__sfb = true; window.renderDashboard = w;
  try{ renderDashboard = w; }catch(e){}   // (index.html calls the global by name)
}
// 📤 Send progress opens with the summary in its 💬 Trainer's feedback (a note already typed there is kept). That note is one
// trainee's: "Send to everyone shown" waits until the trainer clears it or writes one for everyone, so no trainee is sent
// another's summary
function wrapSend(){
  const SP = window.cmSendProgress; if(!SP || typeof SP.open !== "function" || SP.open.__sfb) return;
  const o = SP.open, all = SP.sendAll;
  SP.open = function(id){ const note = noteText(id), r = o.apply(this, arguments); S.prefill = null;
    try{ const t = document.getElementById("spNote"); if(t && !t.value.trim() && note){ t.value = note; const x = rowOf(id); S.prefill = {text: note, name: (x && x.name) || "this trainee"}; } }catch(e){}
    return r; };
  SP.open.__sfb = true;
  if(typeof all === "function") SP.sendAll = function(){
    const t = document.getElementById("spNote"), p = S.prefill;
    if(t && p && t.value.trim() === p.text.trim()){
      if(typeof toast === "function") toast(`💬 This note is ${p.name}'s summary feedback, for them alone: clear it, or write a note for everyone, before sending to everyone shown.`);
      t.focus(); return Promise.resolve(0); }
    return all.apply(this, arguments); };
}
// a background redraw of the Scorecard waits while a summary box holds words not saved yet
function wrapUnsaved(){
  const B = window.cmBatchSheet; if(!B || typeof B.unsaved !== "function" || B.unsaved.__sfb) return;
  const u = B.unsaved;
  B.unsaved = function(){ return u.apply(this, arguments) || [...document.querySelectorAll(".sfb-trainer textarea[data-f]")].some(t => t.value.trim() !== (t.dataset.orig || "").trim()); };
  B.unsaved.__sfb = true;
}
// ⬇ Download: a "💬 Trainer feedback" table of every feedback, after the tables the page folds in (🏅 Scores itself stays the
// table on the page: js/cm-batch-sheet.js)
function wrapCsv(){
  const B = window.cmBatchSheet; if(!B || typeof B.csvTables !== "function" || B.csvTables.__sfb) return;
  const c = B.csvTables;
  B.csvTables = function(rows){
    const out = c.apply(this, arguments);
    try{
      const all = []; (rows || []).forEach(x => items(fbOf(x), {callsim: x.c && x.c.callsim}).forEach(y => all.push([x.name || x.id, y.day ? `Day ${y.day}` : "Across the course", y.where, y.text, y.by || "", y.at ? when(y.at) : ""].map(v => ({v})))));
      out.push({id: "trainer-feedback", title: "💬 Trainer feedback", head: ["Trainee", "Day", "Where", "Feedback", "By", "When"], rows: all});
    }catch(e){}
    return out;
  };
  B.csvTables.__sfb = true;
}
// a summary or note saved since the trainee's page last read their record shows at once
function wrapLoad(){
  const f = window.loadMyFeedbackCore; if(typeof f !== "function" || f.__sfb) return;
  const sig = () => { const fb = state.myFeedbackRaw || {}; return JSON.stringify([fb.summary || null, fb.activities || null, fb.pieces || null]); };
  const w = async function(){ const before = sig(), r = await f.apply(this, arguments);
    try{ if(sig() !== before && ["scorecard", "dashboard"].includes(state.view) && typeof render === "function" && !(typeof isTyping === "function" && isTyping())) render(); }catch(e){}
    return r; };
  w.__sfb = true; window.loadMyFeedbackCore = w;
  try{ loadMyFeedbackCore = w; }catch(e){}
}
function wire(){ wrapPage(); wrapDash(); wrapSend(); wrapUnsaved(); wrapCsv(); wrapLoad(); }
wire();
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire);
window.addEventListener("load", wire);

window.cmSummaryFeedback = {items, summaryOf, draft, chips, save, store, chip, fill, cardHtml, traineeHtml, noteText, cellOf, parse, saveText, state: S};

const css = document.createElement("style"); css.id = "cm-summary-feedback";
css.textContent = `
.sfb{margin:14px 0 4px;padding:12px 14px;border:2px solid #DB8437;border-radius:12px;background:#FFFBF5;color:#141A2E;font:700 16px/1.45 Arial,sans-serif;box-sizing:border-box;max-width:100%;}
.sfb-trainer{padding:0;border:1px solid #C9CEDB;border-radius:10px;background:#fff;overflow:hidden;}
.sfb-trainer > h4{margin:0;padding:12px 14px;background:#1E2340;color:#fff;font:800 17px Arial,sans-serif;border-bottom:3px solid #DB8437;}
.sfb-trainer > .sfb-sum,.sfb-trainer > .sfb-all{margin:12px 14px;}
.sfb-sum{padding:10px 12px;border:1px solid #E3D2BC;border-radius:10px;background:#FFFBF5;}
.sfb-sumh{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;margin-bottom:6px;} .sfb-sumh b{font:800 17px Arial,sans-serif;color:#1E2340;} .sfb-sumh span{font:700 16px Arial,sans-serif;color:#4A5068;}
.sfb-lab{display:block;margin:6px 0 0;} .sfb-lab > span{display:block;font:800 16px Arial,sans-serif;color:#1E2340;margin-bottom:3px;}
.sfb textarea{width:100%;box-sizing:border-box;font:700 16px/1.4 Arial,sans-serif;color:#141A2E;padding:7px 9px;border:1.5px solid #9CA3BD;border-radius:8px;resize:vertical;}
.sfb textarea:focus{outline:none;border-color:#DB8437;box-shadow:0 0 0 2px rgba(219,132,55,.25);}
.sfb-three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;}
.sfb-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px;} .sfb-chips small{font:700 16px Arial,sans-serif;color:#4A5068;margin-right:4px;}
.sfb-chip{border:1.5px solid #C9D1E6;background:#F4F6FB;color:#1E2340;border-radius:999px;padding:3px 10px;font:700 16px Arial,sans-serif;cursor:pointer;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.sfb-chip:hover{border-color:#DB8437;} .sfb-c-strengths{background:#E6F4EA;border-color:#A7DDB6;} .sfb-c-work{background:#FFF4E0;border-color:#F5D49A;} .sfb-c-next{background:#EEF0F6;}
.sfb-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;} .sfb-st{font:700 16px Arial,sans-serif;color:#0B5D1E;}
.sfb-all{margin-top:10px;} .sfb-all > summary{cursor:pointer;font:800 17px Arial,sans-serif;color:#1E2340;padding:4px 0;}
.sfb-g h5{margin:8px 0 4px;font:800 16px Arial,sans-serif;color:#8E3A0B;border-bottom:2px solid #F3C99E;padding-bottom:2px;}
.sfb-g ul{list-style:none;margin:0;padding:0;} .sfb-it{display:flex;gap:10px;padding:6px 8px;border-left:5px solid #1E2340;background:#fff;border-radius:8px;margin:5px 0;}
.sfb-it.sfb-priv{border-left-color:#9AA3B5;background:#F4F5F8;} .sfb-ic{font-size:18px;line-height:1.4;}
.sfb-it b{display:block;font:800 16px Arial,sans-serif;color:#1E2340;} .sfb-it p{margin:2px 0;font:700 16px/1.45 Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;} .sfb-it small{font:700 16px Arial,sans-serif;color:#4A5068;}
.sfb-none{margin:4px 0;color:#4A5068;font-style:italic;}
.sfb-mine{margin:12px 14px;border-width:3px;} .sfb-mine h3{margin:0 0 6px;font:800 21px Arial,sans-serif;color:#1E2340;}
.sfb-lead{margin:0 0 8px;font:700 17px/1.5 Arial,sans-serif;white-space:pre-wrap;overflow-wrap:anywhere;}
.sfb-col{padding:8px 10px;border-radius:10px;background:#fff;border:1px solid #E3D2BC;} .sfb-col b{display:block;font:800 16px Arial,sans-serif;color:#1E2340;} .sfb-col p{margin:3px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;}
.sfb-col-strengths{border-top:4px solid #1d7a46;} .sfb-col-work{border-top:4px solid #DB8437;} .sfb-col-next{border-top:4px solid #1E2340;}
.sfb-sumv > small{display:block;margin-top:6px;font:700 16px Arial,sans-serif;color:#4A5068;}
.sfb-log{margin:10px 0 12px;}
@media(max-width:900px){ .sfb-three{grid-template-columns:1fr;} }
@media print{ .sfb-trainer .sfb-acts,.sfb-trainer .sfb-chips{display:none;} }
`;
document.head.appendChild(css);
})();
