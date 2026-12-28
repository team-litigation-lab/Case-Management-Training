/* ============================================================
   🧭 THE CONFLICT CHECK, STEP BY STEP IN CASEWORX (Day 1: the lesson d1m1-cc, and Open the Matter's Your Task d1m1-open)
   Trainees were confused by the Conflict Check: whose names, in what order, how to run it in CaseWorX, what a hit
   means. The lesson teaches it; this is its walkthrough on John Doe's file. "🧭 Conflict Check walkthrough" sits on the
   slide's band, beside 💡 Tips, on both slides. It opens a panel of six steps, each with what to do in CaseWorX and its
   own ✔ Check this step, which says whether the step is right and, if not, what is missing:
     1. Gather every name from the papers   (checked here: the four people's full legal names, no nickname or half a name, and the three carriers)
     2. Search each one in Search cases     (checked here: every name and carrier searched, both ways round, before 📝 New Intake)
     3. Read what came back                 (checked here: clear, not a match, hit, unsure, on four results)
     4. Open the matter only once it's clear (checked in CaseWorX: a John Doe matter exists)
     5. Log it as the file's first Case Note (checked here on a draft, and in CaseWorX: every name and carrier, date, result, who, first;
                                            a note reporting a hit fails: on a hit nothing is opened, so there is no file to log it on)
     6. The second net: the ⚖ panel         (checked here: what to do if CaseWorX shows ⚖ Possible conflict of interest)
   The panel, its band button and the ✔ checks' feedback are the shared per-step checks (js/cm-step-checks.js): this
   file only registers the six steps on d1m1-cc and d1m1-open, with their inputs and graders.
   Steps 4 and 5 read the trainee's own John Doe file from LSH CaseWorX through the Worker's existing CMS read
   (/api/cms-file, action "conflictSteps": worker-cms-file.js readCms and the case gradeCase picks), which stores nothing.
   THE STEP CHECKS NEVER SCORE: a result lives in this page's memory only. Nothing here writes progress, a record, the
   work log or localStorage, calls the AI Grader, submits, locks or scores a day; the day's score, the Scorecard and every
   grading weight are what they were (.github/scripts/conflict-check-steps.mjs proves it).
   ============================================================ */
(function(){
"use strict";
const PEOPLE = [   // the papers: the New Client Intake Sheet and the Police Report (curriculum/5-day-flow/case-file.md §2)
  {first: "John", last: "Doe", role: "The client", from: "New Client Intake Sheet"},
  {first: "Robert", last: "Smith", role: "The at-fault driver", from: "Police Report, Unit 1"},
  {first: "Kevin", last: "Alvarez", role: "The host driver (he owned and drove the car John rode in)", from: "Police Report, Unit 2"},
  {first: "Margaret", last: "Doe", role: "The resident relative (John's mother, owner of the parked Civic)", from: "Intake Sheet: household and emergency contact"}
];
const NICK = /^(bob|bobby|rob|robby|kev|maggie|meg|peggy|marge|johnny|jack)$/i;
const CARRIERS = /keystone|harbor\s*point|cardinal/i;
// the carriers on the claim (the intake sheet's insurance box), searched by hand: a carrier is clear when it shows only as
// the insurer on other files (Keystone Mutual, Harbor Point) or no files match (Cardinal State Mutual); it is a hit only
// if a file has the firm acting for that carrier
const CARRIER_LIST = [
  {name: "Keystone Mutual", re: /keystone/i, role: "The at-fault driver's carrier"},
  {name: "Harbor Point", re: /harbor\s*point/i, role: "The host driver's carrier"},
  {name: "Cardinal State Mutual", re: /cardinal/i, role: "The resident relative's carrier"}
];
// step 3: what came back, and what it means. 1 and 2 are what John Doe's file gives in CaseWorX's Search cases (every party's
// full legal name: No files match; a name alone: other people); 3 and 4 are practice from another intake, so no party of
// John Doe's (or a party's date of birth) is ever the "right" hit (.github/scripts/conflict-check-kc.mjs)
const READS = [
  {q: "You search Robert Smith, then Smith, Robert. Search cases says: No files match \"Robert Smith\".", a: "clear",
    why: "No files match on the full legal name, both ways round, is a clear result for that name. Write it down.",
    hint: "re-read the rule for what Search cases answers on a full legal name, both ways round"},
  {q: "You search Doe on its own. Two files come up: Jane Doe (DOB 04/19/1990) and James Doe (DOB 02/11/1979).", a: "notmatch",
    why: "Not a match: neither first name nor date of birth is John's (08/14/1991) or Margaret's. A last name alone brings up other people; rule each out, write it down, and search the full name.",
    hint: "re-read the rule for another person who comes up: compare the first name and the date of birth with the papers"},
  {q: "Practice, on someone else's intake: after 💾 Save Intake, CaseWorX shows ⚖ Possible conflict of interest: the other side, Dale Prescott, is the client on another firm file.", a: "hit",
    why: "A hit: the other side is a firm client. Stop, share nothing, press Escalate to attorney and tell Atty. Thorne the name, the file and what matched, today.",
    hint: "re-read the rule for a party who is on another firm file, and what the ⚖ panel means"},
  {q: "Practice, on someone else's intake: a search brings up a file under another name, but with the other driver's date of birth and street address.", a: "unsure",
    why: "Unsure, so treat it as a hit: you can't rule it out by name alone when the date of birth and address match. Atty. Thorne decides; you report the name, the file and what matched.",
    hint: "re-read the rule for a different name with a matching date of birth or address"}
];
const READ_OPTS = [["clear", "Clear"], ["notmatch", "Not a match (ruled out)"], ["hit", "Hit: stop and escalate"], ["unsure", "Unsure: treat it as a hit"]];
const STEPS = [
  {k: "names", t: "Gather every name from the papers",
    how: ["Open the New Client Intake Sheet and the Police Report (RS01 and the Riverton PD crash report).",
      "List every person on the claim by full legal name, as the papers write it: the client, the driver on the other side, the driver of the car John rode in, and the relative in his household.",
      "Add their carriers too, from the intake sheet's insurance box: each company is checked by hand, as CaseWorX raises no flag for a company. Never a nickname, never a first or last name alone."]},
  {k: "search", t: "Search each name in CaseWorX, before 📝 New Intake",
    how: ["In 🗂 LSH CaseWorX, use the Search cases bar at the top of the case workspace (Ctrl+K or ⌘K). Don't open 📝 New Intake yet.",
      "Type each full name, then the other way round (Smith, Robert), one at a time.",
      "Read what comes back: No files match \"…\" means no file has that name; a list of files means read each one (step 3); ⚠ Same name on more than one file means look harder.",
      "Search each carrier by name too, and read whose side the firm is on in every file that comes up."]},
  {k: "read", t: "Read what came back",
    how: ["Clear: No files match, for the full name both ways round. A carrier is clear when it shows only as the insurer on other files; it is a hit only if a file has the firm acting for that carrier.",
      "Not a match: another person came up; rule them out by full name and date of birth, and write it down.",
      "Hit: a party is a current or former client, on the other side of a firm file, or in a related matter. Unsure counts as a hit. Stop, open nothing, and escalate to Atty. Thorne the same day."]},
  {k: "open", t: "Only once every name is clear: open the matter",
    how: ["In the sidebar: 📝 New Intake → Motor Vehicle Accident → fill the intake form from the papers → 💾 Save Intake.",
      "CaseWorX gives the case its Case ID and writes its own first note, New intake (…). That note is CaseWorX's, not your Conflict Check."]},
  {k: "log", t: "Log the Conflict Check as the file's first Case Note",
    how: ["In the case: Notes → + Add Case Note, before any other note of yours, then 💾 Save Case.",
      "Write: Conflict Check, the date (and time) it was run, before the matter was opened; every name searched, the carriers too; the result for each (No files match: clear, or what came up and how it was ruled out); who ran it and who cleared it.",
      "A Conflict Check nobody wrote down did not happen."]},
  {k: "panel", t: "The second net: the ⚖ panel",
    how: ["Once the case is saved, CaseWorX compares the client and the other side with every other file. On a clear file nothing shows.",
      "If ⚖ Possible conflict of interest appears under the case header: Open that file to read it; Not the same person only when first name and date of birth clearly differ; otherwise Escalate to attorney. Each choice is logged as a Case Note."]}
];

/* ---------- the graders (pure: the check file runs them too) ---------- */
const words = s => String(s || "").toLowerCase().replace(/[^a-z' ,-]/g, " ").split(/[\s,]+/).filter(Boolean);
const hasPerson = (line, p) => { const w = words(line); return w.includes(p.first.toLowerCase()) && w.includes(p.last.toLowerCase()); };
function gradeNames(text){
  const lines = String(text || "").split(/\n|;/).map(x => x.trim()).filter(Boolean), miss = [], notes = [];
  PEOPLE.forEach(p => { if(!lines.some(l => hasPerson(l, p))) miss.push(`${p.role}: their full legal name (${p.from})`); });
  lines.forEach(l => { const w = words(l);
    if(w.length === 1 && !CARRIERS.test(l)) miss.push(`“${l}” is one name: search the full legal name, first and last`);
    else if(w.some(x => NICK.test(x))) miss.push(`“${l}” is a nickname: use the legal name the papers give`); });
  const carriers = CARRIER_LIST.filter(c => lines.some(l => c.re.test(l))).length;
  if(carriers < CARRIER_LIST.length) miss.push(`The carriers, checked by hand: ${carriers} of the ${CARRIER_LIST.length} on the claim listed (the intake sheet's insurance box names them)`);
  return {ok: !miss.length && lines.length > 0, miss: lines.length ? miss : ["Your list: one name a line"], notes};
}
function gradeSearch(v){
  v = v || {}; const miss = [], res = v.res || {};
  PEOPLE.forEach((p, i) => { const r = res[i];
    if(!r || r === "none") miss.push(`${p.role}: not searched yet`);
    else if(r === "files") miss.push(`${p.role}: on John Doe's file a full legal name brings up no files. Check you typed the whole name; if files still come up, read each one (step 3) before you go on`); });
  const car = v.car || {};
  CARRIER_LIST.forEach((c, i) => { const r = car[i];
    if(!r || r === "none") miss.push(`${c.role}: not searched yet`);
    else if(r === "firm") miss.push(`${c.role}: read each file that came up again: is the firm acting for the carrier, or is the carrier only the insurer on it? (step 3's carrier rule)`); });
  if(!v.both) miss.push("Each name searched both ways round (First Last, then Last, First)");
  if(!v.first) miss.push("The search done before 📝 New Intake, with no John Doe matter created yet");
  return {ok: !miss.length, miss, notes: []};
}
function gradeRead(ans){
  ans = ans || {}; const miss = [], notes = [];
  READS.forEach((r, i) => { const a = ans[i];
    if(!a) miss.push(`Result ${i + 1}: not answered`);
    else if(a !== r.a) miss.push(`Result ${i + 1}: “${(READ_OPTS.find(o => o[0] === a) || [, a])[1]}” is not the right reading: ${r.hint}`);
    else notes.push(`Result ${i + 1} ✓ ${r.why}`); });
  return {ok: !miss.length, miss, notes};
}
const RESULT = /no (?:files?|cases?|matches?) (?:match|found)|no files match|no match(?:es)?|\bclear(?:ed)?\b|no conflicts?|none found|nothing found|not a match|possible conflict|\bhit\b|escalat/i;
// a note that reports a hit (negated mentions, "no hit", "not a possible conflict", "nothing escalated", are not one)
const HIT = /\bhits?\b|possible conflict|escalat\w*|conflicts? found|\bmatch(?:es)? found|\bis a (?:current |former )?client\b/i;
const NOT_HIT = /\b(?:no|not(?: a)?|none|nothing|never|without)\s+(?:\S+\s+){0,3}?(?:hits?|possible conflicts?|escalat\w*|conflicts?(?: found)?|match(?:es)? found)\b/gi;
const reportsHit = t => HIT.test(String(t || "").replace(NOT_HIT, " "));
const DATE = /\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b|\b\d{4}-\d{1,2}-\d{1,2}\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}/i;
function gradeNote(text){   // the same items the Worker reads on the saved note (worker-cms-file.js conflictStepsOf)
  const t = String(text || ""), miss = [];
  if(!t.trim()) return {ok: false, miss: ["Your note: draft it here, or save it in CaseWorX and use ✔ Check in CaseWorX"], notes: []};
  if(!/conflict/i.test(t)) miss.push("The words “Conflict Check”, so a reviewer finds it");
  PEOPLE.forEach(p => { if(!hasPerson(t, p)) miss.push(`${p.role}: their full legal name`); });
  const carriers = CARRIER_LIST.filter(c => c.re.test(t)).length;
  if(carriers < CARRIER_LIST.length) miss.push(`The carriers you checked by hand, each by name with its result: ${carriers} of the ${CARRIER_LIST.length} in the note`);
  if(!DATE.test(t)) miss.push("The date it was run");
  if(reportsHit(t)) miss.push("This note reports a hit. On a hit the matter is not opened: nothing is created, so there is no file to log it on. Re-read what Search cases showed for each name on John Doe's file (step 3), and log what it showed.");
  else if(!RESULT.test(t)) miss.push("The result for each name (No files match: clear; or what came up and how it was ruled out)");
  if(!/\bby\b|\binitials?\b/i.test(t)) miss.push("Who ran it and who cleared it (run by …, cleared by …)");
  return {ok: !miss.length, miss, notes: []};
}
function gradePanel(v){
  if(!v) return {ok: false, miss: ["What CaseWorX shows under the case header"], notes: []};
  if(v === "none") return {ok: true, miss: [], notes: ["No ⚖ panel: the second net agrees with your search."]};
  if(v === "escalate") return {ok: true, miss: [], notes: ["Right: a ⚖ match you can't rule out goes to Atty. Thorne (Escalate to attorney), and nothing is shared until he clears it."]};
  return {ok: false, miss: ["Not the same person is for a match you have ruled out by first name and date of birth. If you can't, press Escalate to attorney: whether it bars the case is Atty. Thorne's decision."], notes: []};
}
window.CM_CONFLICT_CHECK = {PEOPLE, CARRIERS: CARRIER_LIST, READS, STEPS, reportsHit, gradeNames, gradeSearch, gradeRead, gradeNote, gradePanel};   // .github/scripts/conflict-check-steps.mjs
if(typeof document === "undefined" || typeof window.cmCaseFlow === "undefined") return;

/* ---------- its steps, registered with the shared per-step checks (js/cm-step-checks.js) ---------- */
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const IDS = ["d1m1-cc", "d1m1-open"];
async function fromCms(ctx){
  if(!ctx.isTrainee) return {why: "✔ Check in CaseWorX reads a trainee's own John Doe file: a trainer sees the steps only."};
  try{
    const r = await fetch("/api/cms-file", {method: "POST", headers: Object.assign({"Content-Type": "application/json"}, typeof authHeaders === "function" ? authHeaders() : {}), body: JSON.stringify({action: "conflictSteps"})});
    const j = await r.json().catch(() => ({}));
    if(!r.ok || !j.steps) return {why: j.why || j.error || "CaseWorX couldn't be read right now. Try again in a minute."};
    return {steps: j.steps};
  }catch(e){ return {why: "CaseWorX couldn't be reached. Check the connection and try again."}; }
}
const fromSteps = (steps, ids) => { const got = steps.filter(s => ids.includes(s.id));
  const miss = got.filter(s => !s.ok).map(s => s.say), notes = got.filter(s => s.ok).map(s => "✓ " + s.say);
  return {ok: got.length > 0 && !miss.length, miss, notes}; };
const INPUT = {
  names: () => `<label class="cm-cc-l">Your list, one name a line<textarea class="cm-cc-names" rows="4" placeholder="Full legal names, as the papers write them"></textarea></label>`,
  search: () => PEOPLE.map((p, j) => `<label class="cm-cc-row"><span>${E(p.role)}</span><select data-cc-s="${j}"><option value="">What Search cases showed…</option><option value="nomatch">No files match</option><option value="files">Files came up</option><option value="none">Not searched yet</option></select></label>`).join("")
    + CARRIER_LIST.map((c, j) => `<label class="cm-cc-row"><span>${E(c.role)}</span><select data-cc-c="${j}"><option value="">What Search cases showed…</option><option value="nomatch">No files match</option><option value="insurer">Other files, only as the insurer</option><option value="firm">A file with the firm acting for it</option><option value="none">Not searched yet</option></select></label>`).join("")
    + `<label class="cm-cc-tick"><input type="checkbox" class="cm-cc-both"> I searched each name both ways round</label><label class="cm-cc-tick"><input type="checkbox" class="cm-cc-first"> I searched before 📝 New Intake</label>`,
  read: () => READS.map((r, j) => `<label class="cm-cc-q"><span>${j + 1}. ${E(r.q)}</span><select data-cc-r="${j}"><option value="">It means…</option>${READ_OPTS.map(([v, t]) => `<option value="${v}">${E(t)}</option>`).join("")}</select></label>`).join(""),
  log: () => `<label class="cm-cc-l">Draft your note here to check it, or save it in CaseWorX and check it there<textarea class="cm-cc-note" rows="4" placeholder="Conflict Check run [date, time], before the matter was opened: …"></textarea></label>`,
  panel: () => `<label class="cm-cc-row"><span>Under the case header you see</span><select class="cm-cc-panel"><option value="">Choose…</option><option value="none">No ⚖ panel</option><option value="escalate">⚖ Possible conflict, I can't rule it out: Escalate to attorney</option><option value="self">⚖ Possible conflict: I press Not the same person and go on</option></select></label>`
};
const CHECK = {
  names: ctx => gradeNames(ctx.val(".cm-cc-names")),
  search: ctx => { const res = {}, car = {}; PEOPLE.forEach((p, i) => { res[i] = ctx.val(`[data-cc-s="${i}"]`); }); CARRIER_LIST.forEach((c, i) => { car[i] = ctx.val(`[data-cc-c="${i}"]`); });
    return gradeSearch({res, car, both: ctx.on(".cm-cc-both"), first: ctx.on(".cm-cc-first")}); },
  read: ctx => { const ans = {}; READS.forEach((r, i) => { ans[i] = ctx.val(`[data-cc-r="${i}"]`); }); return gradeRead(ans); },
  open: async ctx => { const c = await fromCms(ctx); return c.steps ? fromSteps(c.steps, ["open"]) : {ok: false, miss: [c.why]}; },
  log: ctx => ctx.where !== "cms" ? gradeNote(ctx.val(".cm-cc-note"))
    : fromCms(ctx).then(c => c.steps ? fromSteps(c.steps, ["names", "record", "first"]) : {ok: false, miss: [c.why]}),
  panel: ctx => gradePanel(ctx.val(".cm-cc-panel"))
};
const BUTTONS = {open: [{label: "✔ Check in CaseWorX"}], log: [{label: "✔ Check this step"}, {label: "✔ Check in CaseWorX", where: "cms"}]};
// Open the Matter's Your Task step 1 (search every party in Search cases, log the Conflict Check as the first Case Note):
// 📤 Submit for grading's confirm reads it finished once these three checks are right (js/cm-step-checks.js `task`)
const TASK = {names: {"d1m1-open": 0}, search: {"d1m1-open": 0}, log: {"d1m1-open": 0}};
const WAIT = {open: "Reading your file in CaseWorX…", log: "Reading your Case Notes in CaseWorX…"};
const SPEC = {title: "🧭 The Conflict Check, step by step in CaseWorX", button: "🧭 Conflict Check walkthrough",
  lead: "John Doe's file. Each step has its own check. These checks are for you: they aren't saved, scored or sent anywhere, and they don't submit your work.",
  steps: STEPS.map(s => ({id: s.k, label: s.t, how: s.how, html: INPUT[s.k], check: CHECK[s.k], buttons: BUTTONS[s.k], wait: WAIT[s.k], task: TASK[s.k]}))};
if(window.cmStepChecks) window.cmStepChecks.register(IDS, SPEC);
else (window.CM_STEP_CHECKS = window.CM_STEP_CHECKS || []).push([IDS, SPEC]);   // js/cm-step-checks.js loads after this file
const SC = () => window.cmStepChecks;
window.cmConflictCheck = {open: () => SC() && SC().open(IDS[0]), close: () => SC() && SC().close(),
  check: Object.fromEntries(STEPS.map(s => [s.k, where => SC() && SC().check(IDS[0], s.k, where)])),
  results: () => SC() ? SC().results(IDS[0]) : {}};

/* the walkthrough's own inputs (the panel, its steps and results are styled by js/cm-step-checks.js) */
const css = document.createElement("style");
css.id = "cm-conflict-check";
css.textContent = `
.cm-cc-l{display:block;font-size:16px;font-weight:700;}
.cm-cc-row,.cm-cc-q{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:4px 0;font-size:16px;font-weight:700;}
.cm-cc-q span{flex:1;}
.cm-cc-tick{display:block;margin:4px 0;font-size:16px;font-weight:700;}
`;
document.head.appendChild(css);
})();
