/* ============================================================
   ✔ STEP CHECKS ON EVERY PRACTICAL ACTIVITY, DAYS 1–5 (feedback only, never a score)
   The owner: "extend per-step checks to every task." Every practical activity of the Case Flow (each day's Skill
   Building, its Backup File Maintenance and its Skill Activities: the blocks of kind "activity" in CM_CASE_FLOW.sequence)
   gets the panel the Conflict Check walkthrough uses (js/cm-step-checks.js): one step per Your Task step, in its order
   (CM_CF_SLIDES[id].steps, so each step's `task` is its index and 📤 Submit for grading's confirm can show it finished),
   each with its own ✔ Check this step. Open the Matter (d1m1-open) and the Conflict Check lesson (d1m1-cc) keep the
   walkthrough of their own (js/cm-conflict-check.js).

   WHAT A STEP IS CHECKED AGAINST: the evidence the platform already holds, read and never written
     cms     the trainee's John Doe file in LSH CaseWorX, as the CMS read last graded it (worker-cms-file.js RUBRIC
             items by id). The page's own copy (cmCmsRead.state.mine, read for the 🏅 Scorecard) or, without one, the
             Worker's action "mine" WITHOUT refresh: a read of the last result that stores nothing and reads no CMS.
             A 💡 optional item (a 5-point item: core items only are graded) not in the file is a tip, never a step undone.
     call    the call on this activity taken in the Call Simulator (the Case Flow record's calls[id])
     net     the LSH Net Sheet's own ✔ Check my sheet at the activity's stage (progress "net-sheet": cells that tie out)
     drive   the Backup Drive: linked, built (drive-setup), ✓ Check my drive (drive-check), the day's grade (drive-grades)
     filed   the activity's documents filed in the CMS through 📤 File in the CMS (doc-filing)
     audit / amend / svc / npMail   the activity's own workspaces: a document audit handed in, the records screen done,
             the Service Confirmation email sent, the Notes & Action Plan email sent (the Case Flow record)
     draft   the trainee's draft, pasted or typed into the step (a Case Note, an email, a memo, a list): checked for the
             elements the step asks for and for what it must leave out; where `notes` is set, the Notes & Action Plan
             (the Action Plan Editor) is read when nothing is pasted
     nums    a figure or date the step has the trainee work out, typed into the step and checked against the case
     self    a self-check, marked as one: "☑ I did this" with what to look for, where the platform holds no evidence
   A step passes when every part passes ({any: [...]} passes when one of its parts does). Feedback says what is right
   and what is missing and where to find it, never the answer key's text.

   FEEDBACK ONLY. Nothing here writes progress, the Case Flow record, the work log or storage, calls the AI Grader,
   submits, locks or scores: a result lives in js/cm-step-checks.js's memory, and what is typed into a step in this
   file's (VAL), for this page only. The day's and every activity's score and every grading weight are what they were
   (.github/scripts/step-checks-tasks.mjs and step-checks-tasks.cjs prove it).
   ============================================================ */
(function(){
"use strict";
const W = typeof window !== "undefined" ? window : {};

/* ---------- matching (pure: the node check runs these too) ---------- */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
// a date of the case, in this trainee's case year and Date of Loss offset (js/cm-case-dates.js), as {m, d, y}
function caseDate(base){
  let s = base; try{ if(W.CM_CASE_DATES && typeof W.CM_CASE_DATES.all === "function") s = W.CM_CASE_DATES.all(base); }catch(e){}
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s) || /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(base);
  return {m: +m[1], d: +m[2], y: +m[3], text: `${m[1]}/${m[2]}/${m[3]}`};
}
const datesOf = t => {   // every date written in the text, as {m, d, y|null}
  const out = [], s = String(t || "");
  s.replace(/(?<!\d)(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?!\d)/g, (x, m, d, y) => { if(+m >= 1 && +m <= 12 && +d >= 1 && +d <= 31) out.push({m: +m, d: +d, y: y ? (y.length === 2 ? 2000 + +y : +y) : null}); return x; });
  s.replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/gi, (x, mo, d, y) => { out.push({m: MONTHS.indexOf(mo.toLowerCase().slice(0, 3)) + 1, d: +d, y: y ? +y : null}); return x; });
  return out;
};
const sameDay = (a, b) => a.m === b.m && a.d === b.d && (a.y == null || a.y === b.y);
const hasDate = (t, base) => { const w = caseDate(base); return datesOf(t).some(x => sameDay(x, w)); };
const moneysOf = t => (String(t || "").match(/\$?\s?\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\$?\s?\d+(?:\.\d{1,2})?/g) || []).map(x => Number(x.replace(/[$,\s]/g, ""))).filter(n => !isNaN(n));
const hasMoney = (t, n) => moneysOf(t).some(x => Math.abs(x - n) < 0.005);
const sentences = t => String(t || "").split(/[\n.;]+(?:\s|$)|\n/).map(x => x.trim()).filter(Boolean);
const words = t => String(t || "").split(/\s+/).filter(Boolean).length;
const QUOTE = /["“”][^"“”]{4,}["“”]/;
const ANYDATE = /(?<!\d)\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?(?!\d)|\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b/i;
// a need is [label, test]: a RegExp, or a function of the text
const dt = base => t => hasDate(t, base);
const $$ = n => t => hasMoney(t, n);
const near = (a, b) => t => sentences(t).some(s => a.test(s) && b.test(s));
const all = (...fs) => t => fs.every(f => typeof f === "function" ? f(t) : f.test(t));
const atLeast = (re, n) => t => (String(t || "").match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g")) || []).length >= n;
const hit = (test, t) => typeof test === "function" ? !!test(t) : test.test(t);

/* a draft against what the step asks for: {ok, miss, notes} */
function gradeDraft(part, text){
  const t = String(text || "").trim(), miss = [], notes = [];
  if(words(t) < (part.min || 12)) return {ok: false, miss: [t ? `It's too short to check: write out ${part.what}` : `Paste or type ${part.what} in the box`], notes};
  (part.need || []).forEach(([label, test]) => { if(!hit(test, t)) miss.push(`Missing: ${label}`); });
  (part.not || []).forEach(([label, test]) => { if(hit(test, t)) miss.push(`Take out: ${label}`); });
  if(part.order){   // the items, each found on a line of its own, in this order
    const lines = t.split(/\n+/).map(x => x.trim()).filter(Boolean), at = part.order.map(([label, test]) => [label, lines.findIndex(l => hit(test, l))]);
    at.forEach(([label, i]) => { if(i < 0) miss.push(`Missing: ${label}`); });
    const found = at.filter(x => x[1] >= 0);
    for(let k = 1; k < found.length; k++) if(found[k][1] < found[k - 1][1]){ miss.push(`Out of order: ${found[k][0]} should come after ${found[k - 1][0]}`); break; }
  }
  if(part.lines){   // each line of a list
    const lines = t.split(/\n+/).map(x => x.trim()).filter(x => words(x) >= 2);
    if(lines.length < (part.lines.min || 1)) miss.push(`At least ${part.lines.min} lines, one a line`);
    lines.forEach((l, i) => (part.lines.need || []).forEach(([label, test]) => { if(!hit(test, l)) miss.push(`Line ${i + 1}: ${label}`); }));
    if(part.lines.soonest){   // nearest date first: each line's first date no earlier than the line above's
      const ds = lines.map(l => datesOf(l)[0]), yr = ds.every(x => !x || x.y), at = ds.map(x => x ? (yr ? x.y : 0) * 1e4 + x.m * 100 + x.d : null);
      for(let i = 1; i < at.length; i++) if(at[i] != null && at[i - 1] != null && at[i] < at[i - 1]){ miss.push(`Line ${i + 1}'s date is sooner than line ${i}'s: put the nearest hard date first`); break; }
    }
  }
  if(!miss.length) notes.push(`✓ ${part.okSay || "Every element the step asks for is in it."}`);
  return {ok: !miss.length, miss, notes};
}
/* figures and dates the step has the trainee work out */
function gradeNums(part, vals){
  const miss = [], notes = [];
  part.nums.forEach((f, i) => {
    const v = String((vals || {})[i] == null ? "" : vals[i]).trim();
    if(!v){ miss.push(`${f.label}: not filled in`); return; }
    let ok;
    if(f.date){ const w = caseDate(f.date), got = datesOf(v)[0]; ok = !!got && got.m === w.m && got.d === w.d && (got.y == null || got.y === w.y); }
    else { const n = moneysOf(v)[0]; ok = n != null && Math.abs(n - f.want) < 0.005; }
    if(ok) notes.push(`✓ ${f.label}`); else miss.push(`${f.label}: not what the file gives. ${f.why}`);
  });
  return {ok: !miss.length, miss, notes};
}

/* ---------- the drafts' elements ---------- */
const INJURY = /\b(neck|herniat\w*|injur(y|ies|ed)|pain|numb\w*|mri|diagnos\w*|treatment|chiropract\w*|urgent care)\b/i;
const LABEL = /\b(ptsd|post[- ]traumatic|depress(ion|ed)|panic disorder|anxiety disorder|diagnos\w*|trauma(tized)?)\b/i;
const ADVICE = /\b(see|talk to|recommend\w*|suggest\w*|should (see|get|call))\b[^.\n]{0,40}\b(counsel(l)?or|therapist|psycholog\w*|psychiatr\w*)\b/i;
const CLAIM_VIEW = /\b(hurt|help|weaken|damage|kill|ruin)s?\s+(the|his|your|our)\s+(case|claim)\b|won'?t matter|doesn'?t matter|worth\b/i;
const OWNER = /\b(owner|atty\.?|attorney|thorne|cm\b|case manager|me\b|myself|assigned|paralegal|accounting|litigation desk)\b/i;
const PROPOSE_FIG = /\b(propos\w*|suggest\w*|recommend\w*|i think|we should ask)\b[^.\n]{0,50}\$\s?\d/i;
const COUNTER = /\bcounter[- ]?(offer|demand|proposal)\b|\b(would|will|could|can) (accept|take|settle)\b|\bsettle for\b/i;
const THORNE = /thorne/i;
const SPEC = {
/* ===================== DAY 1 ===================== */
"d1m1-drive": [
  {label: "Link your Google Drive folder", parts: [{drive: "linked"}]},
  {label: "01 Clients, then the client folder Doe-John", parts: [{drive: "built"}]},
  {label: "The nine numbered folders inside Doe-John", parts: [{drive: "built"}]},
  {label: "The firm's folders beside 01 Clients", parts: [{drive: "built"}]},
  {label: "Submit for grading, fix it, and ✓ Check my drive", parts: [{drive: "built"}, {drive: "check"}]},
  {label: "Case Note: where three documents go, and why", parts: [{draft: "where", what: "your Case Note", need: [
    ["the signed retainer, with its folder", near(/retainer/i, /\b01\b|intake/i)],
    ["the Police Report, with its folder", near(/police report|crash report/i, /\b02\b|police, witness/i)],
    ["the HIPAA authorization, with its folder", near(/hipaa/i, /\b01\b|intake/i)],
    ["why each goes there (because …)", /\bbecause\b|\bso (that|a|the)\b|\bsince\b|\bwhy\b|\bbelongs?\b|\bkeeps?\b/i]]}]}
],
"d1m3-a1": [
  {label: "Tell Keystone, in writing, that the firm represents John Doe", parts: [{any: [{npMail: "dana"}, {draft: "dana", what: "your email to Dana Whitfield", need: [
    ["that the firm represents John Doe", all(/\brepresent/i, /john doe/i)],
    ["that all contact goes through the firm", /through (the|our|this) (firm|office)|contact (the firm|our office|us|me|this office)|directed? to (the firm|our office|us)|not contact (him|john|our client) directly/i],
    ["the Recorded Statement request, through the firm too", /recorded statement/i]], not: [
    ["anything about his injuries or treatment", INJURY]]}]}]},
  {label: "Log the email in Case Notes; a dated task to book his first visit", parts: [{cms: ["d1-adverse"]}, {self: "In CMS → Tasks: a task with a date to book John Doe's first visit at Riverton Urgent Care."}]}
],
"d2m1-a1": [
  {label: "Draft the three LORs and the two notices", parts: [{draft: "lor", what: "your letter of representation to Keystone", min: 40, need: [
    ["the adjuster's Attn line", /dana whitfield/i],
    ["Keystone's claim number", /KM-\d{2}-440871/i],
    ["the date of loss", dt("02/06/2026")],
    ["the insured, named correctly", /robert smith/i],
    ["the request for the policy limits", /\blimits?\b/i],
    ["the request for the Declaration Page", /declarations? page|dec\.? page/i],
    ["the preservation request", /preserv/i]], not: [
    ["John Doe's date of birth, phone, address or employer (his name only)", /\b(dob|date of birth|born)\b|\(?555\)?[\s.-]*010|maple hollow|northgate/i],
    ["treatment detail", /\b(treatment|diagnos\w*|mri|herniat\w*|chiropract\w*|injection)\b/i]]},
    {self: "The other four letters: the Harbor Point and Cardinal State LORs (no payment asked, coverage and limits confirmed in writing), the Bluewater and Peach State notices."}]},
  {label: "Send each one, calendar its arrival check, log each reply", parts: [{cms: ["d1-lor", "d1-ack"]}]}
],
"d2m2-a1": [
  {label: "Record Riverton's LOP; send it with the HIPAA authorization", parts: [{cms: ["d1-lien-rsr"]}, {draft: "lop", what: "your transmittal email to Riverton Spine & Rehab", need: [
    ["the HIPAA authorization, attached", /hipaa/i],
    ["the signed LOP", /\blop\b|letter of protection/i],
    ["the request for itemized statements", /itemi[sz]ed/i],
    ["the missed-visit alert", /miss(ed)?[- ](visit|appointment)|no[- ]show/i]], not: [
    ["a promise of payment", /\b(we will pay|guarantee\w*|will be paid (in full|by|on))\b/i]]}]},
  {label: "Decline Summit's LOP in a Case Note; calendar the rental's end", parts: [{draft: "summit", what: "your Case Note on Summit Imaging", need: [
    ["Summit Imaging", /summit/i], ["that the LOP request was declined", /declin/i],
    ["the payer named: Harbor Point MedPay", all(/harbor point/i, /med\s?pay/i)]], not: [
    ["a promise of payment, a reduction or a payment date", /\b(we will pay|guarantee\w*|will be paid|reduc(e|tion) (to|of)|payment date)\b/i]]}, {cms: ["d1-rental"]}]}
],
"d2m2-a2": [
  {label: "A privileged GIRP note of the call, in his own words", parts: [{call: true}, {draft: "girp", what: "your GIRP note", min: 30, need: [
    ["the word privileged", /privileg/i], ["Goal", /\bgoal\b/i], ["Intervention", /\bintervention\b/i], ["Response", /\bresponse\b/i], ["Plan", /\bplan\b/i],
    ["his own words, in quotation marks", QUOTE]], not: [
    ["a label or diagnosis", LABEL], ["advice to see a counselor", ADVICE], ["a view on what it means for the claim", CLAIM_VIEW]]}]},
  {label: "Book his visits; set the file back to active", parts: [{cms: ["d1-neardrop"]}, {self: "His 04/21 and 04/23 visits are on CMS → Calendar."}]}
],
"d1m4-a2": [
  {label: "The three insurance layers, in order; a preliminary projection", parts: [{draft: "plan0", notes: true, what: "the coverage part of your Case Plan", need: [
    ["BI, then Host UM, then Relative UM, in that order", t => { const a = t.search(/\bBI\b|bodily injury|keystone/i), b = t.search(/host um|harbor point/i), c = t.search(/relative um|cardinal/i); return a >= 0 && b > a && c > b; }],
    ["the total of the three layers", $$(40000)],
    ["the total marked a preliminary projection", /prelim/i]]}]},
  {label: "The risks band: the gap from the records, then his account", parts: [{draft: "plan1", notes: true, what: "the risks part of your Case Plan", need: [
    ["the Treatment Gap, counted in days", /\b14[- ]days?\b|fourteen/i],
    ["the gap's first day (the date of loss)", dt("02/06/2026")], ["the gap's last day (his first visit)", dt("02/20/2026")],
    ["John Doe's account, from the 03/04 call", dt("03/04/2026")],
    ["each supporting document marked requested", /request/i]], not: [
    ["a view on what the gap does to the claim", CLAIM_VIEW]]}]},
  {label: "The SOL on the calendar; route the plan to Atty. Thorne", parts: [{cms: ["d1-sol-cal"]}, {self: "The finished Case Plan routed to Atty. Thorne for review (and the time you routed it)."}]}
],
/* ===================== DAY 2 ===================== */
"d3m1-a1": [
  {label: "Re-check the ledger, the wages and the Gap Record against their documents", parts: [{amend: true}]},
  {label: "Audit the draft against the Big Four; log each problem as a task", parts: [{audit: true}, {self: "Each problem logged in CMS → Tasks as a dated, assigned task, not fixed silently."}]},
  {label: "Put the packet in order", parts: [{draft: "order", what: "the packet's order, one item a line", min: 9, okSay: "The packet is in the order the step gives.", order: [
    ["the demand letter", /demand letter/i], ["the exhibit index", /exhibit index|index of exhibits|index/i],
    ["liability (the Police Report, the witness, the video)", /police|crash report|witness|calloway|video|liabilit/i],
    ["the records and bills", l => /records?|bills?|ledger/i.test(l) && !/gap|causation|mri|police/i.test(l)],
    ["the MRI", /\bmri\b/i], ["the Causation Letter", /causation/i], ["the wages", /wage/i], ["the Gap Record", /\bgap\b/i], ["the Dec Page", /dec(laration)?s?\.? page/i]]}]},
  {label: "One searchable PDF, Bates-numbered, named _DRAFT, filed in Doc Hub", parts: [{draft: "pdfname", what: "the file name you gave the PDF", min: 1, input: true, okSay: "The name follows the firm's convention and ends in _DRAFT.", need: [
    ["the firm's convention: <Case ID>_Doe-John_<Type>_<YYYY-MM-DD>", /^\s*[A-Z0-9][A-Z0-9-]{3,}_Doe-John_[A-Za-z0-9-]+_\d{4}-\d{2}-\d{2}/i],
    ["_DRAFT at the end of the name", /_DRAFT(\.pdf)?\s*$/i]]},
    {self: "OCR run, each section bookmarked, every page Bates-numbered once, and the PDF filed in CMS → Doc Hub."}]},
  {label: "Serve it on Dana Whitfield; docket from her acknowledgement", parts: [{svc: true}, {cms: ["d2-tld"]}]}
],
"d2m4-a2": [
  {label: "Set up the three layers in CMS → Insurance first", parts: [{cms: ["d2-bi", "d2-hum", "d2-rum", "d2-bi-claim", "d2-hum-claim", "d2-rum-claim", "d2-pip", "d2-verified"]}]},
  {label: "Record each decision, its date and that Atty. Thorne made it", parts: [{call: true}, {any: [{cms: ["d2-decision"]}, {draft: "dec", what: "your Case Note of the decisions", need: [
    ["Atty. Thorne named as the one who decided", THORNE], ["the date of the session", ANYDATE],
    ["the time-limited BI demand decision", /time[- ]limit/i], ["his reason, in his words (quotation marks)", QUOTE]]}]}]},
  {label: "One task per decision, with an owner and a date", parts: [{draft: "tasks", what: "your tasks, one a line", min: 6, okSay: "Each task has an owner and a date, and you proposed no figure.",
    lines: {min: 3, need: [["an owner", OWNER], ["a date", ANYDATE]]}, not: [["a demand figure you propose (that is Atty. Thorne's call)", PROPOSE_FIG]]}]}
],
"d2m2-files": [
  {label: "Move the Summit Imaging invoice into 04 Bills & Invoices, renamed", parts: [{driveDay: 2, docs: ["RS25"]}]},
  {label: "✓ Check my drive: no folder missing", parts: [{drive: "check"}]},
  {label: "Case Note: what belongs in each folder, and why", parts: [{draft: "rvb", what: "your Case Note", need: [
    ["what the records are for (what was done, the chronology)", near(/records?/i, /treat|chronolog|done|care/i)],
    ["what the bills are for (what it cost, the Specials)", near(/bills?|invoices?/i, /cost|charge|special|amount|paid/i)],
    ["why a bill among the records hurts the Specials", /special/i]]}]}
],
"d2-drive": [
  {label: "Compare your Backup Drive with the CMS", parts: [{driveDay: 2, graded: true}]},
  {label: "Upload what the CMS has and the drive doesn't", parts: [{driveDay: 2, filed: true}]},
  {label: "The newest version in place; older ones _SUPERSEDED-[Date]", parts: [{driveDay: 2, names: true}]},
  {label: "The draft demand and the packet in 05 Insurance", parts: [{driveDay: 2, docs: ["RS33", "RS66"]}]},
  {label: "✓ Check my drive, and record it", parts: [{drive: "check"}]}
],
"d3m2-a1": [
  {label: "Log the offer in her exact words; report it the same day", parts: [{call: true}, {any: [{cms: ["d2-offer"]}, {draft: "offer", what: "your Case Note of the offer", need: [
    ["the offer's date", dt("08/05/2026")], ["the amount offered", $$(3500)], ["her reasons, in her words (quotation marks)", QUOTE], ["that it was reported to Atty. Thorne", THORNE]]}]}]},
  {label: "Draft the written reply for Atty. Thorne's approval", parts: [{draft: "reply", what: "your draft reply to Dana Whitfield", min: 40, need: [
    ["the gap answered with dated facts from the records (two dates or more)", t => datesOf(t).length >= 2],
    ["a record behind the facts (the EMS report, the urgent-care note, the Causation Letter)", /\bems\b|urgent[- ]care|causation|gap explanation/i],
    ["the $10,000 limits demand, restated", $$(10000)]], not: [
    ["a counter-offer or a new figure", COUNTER]]}]}
],
"d3m2-rel": [
  {label: "Go through the release clause by clause", parts: [{audit: true}]},
  {label: "Email your review to Atty. Thorne; send nothing to John Doe", parts: [{svc: true}, {self: "Nothing sent to John Doe; Keystone's request to sign the standard form first routed to Atty. Thorne the same day."}]}
],
"d2m3-a1": [
  {label: "Take the recorded call", parts: [{call: true}]},
  {label: "File the privileged GIRP note; a dated task per document", parts: [{any: [{cms: ["d2-girp"]}, {draft: "girp2", what: "your GIRP note", min: 30, need: [
    ["the word privileged", /privileg/i], ["Goal", /\bgoal\b/i], ["Intervention", /\bintervention\b/i], ["Response", /\bresponse\b/i], ["Plan", /\bplan\b/i],
    ["his words, in quotation marks", QUOTE], ["the date of the call", dt("03/04/2026")]], not: [["a view on what the gap does to the claim", CLAIM_VIEW]]}]},
    {self: "A dated task in CMS → Tasks for each document that backs his account up: the text thread, the receipt, the attendance record."}]}
],
/* ===================== DAY 3 ===================== */
"d3m4-a1": [
  {label: "The Lien Tracker, from the Payoff Letters", parts: [{cms: ["d3-psh", "d3-rsr"]}]},
  {label: "Each check in its own stream; the fee from each", parts: [{net: "final", cells: ["L7", "L11"]}]},
  {label: "Split the costs and the liens 25% / 75%", parts: [{net: "final", cells: ["L20", "L26", "L30", "L44", "D61", "I61"]}, {nums: [
    {label: "Stream 1's share of the receipted costs", want: 121.69, why: "Take 25% of the costs the receipts prove, to the cent."},
    {label: "Stream 1's share of Peach State's reduced lien", want: 310, why: "25% of the figure Peach State accepted in writing."},
    {label: "Stream 1's share of Riverton Spine & Rehab's reduced lien", want: 1145, why: "25% of the figure in Riverton's signed Payoff Letter."}]}]},
  {label: "Tie both tabs to the ledgers; flag the ESIs; send it to Atty. Thorne", parts: [{net: "final", cells: ["L52"]}, {self: "The possible future ESIs flagged to Atty. Thorne, and the Net Sheet sent to him before John Doe signs."}]},
  {label: "The disbursement gate; one Trust Ledger line per Net Sheet line", parts: [{self: "Each gate condition checked against its document (the releases, cleared funds, the signed statement, the Payoff Letters, the prior attorney's withdrawal); one Trust Ledger line queued for each Net Sheet line, for Atty. Thorne's approval."}]}
],
"d3-drive": [
  {label: "File every lien document not filed yet", parts: [{filed: true}]},
  {label: "Each paper in its folder (06, 03, 04, 05)", parts: [{driveDay: 3, filed: true}]},
  {label: "The interim itemization kept, renamed _SUPERSEDED-[Date]", parts: [{driveDay: 3, names: true}]},
  {label: "✓ Check my drive: no folder missing", parts: [{drive: "check"}]},
  {label: "The lien index in Case Notes", parts: [{draft: "index", what: "your lien index", need: [
    ["Peach State's figure today", all(/peach state/i, $$(1860))], ["Riverton Spine & Rehab's audited figure", all(/riverton/i, $$(6105))],
    ["the gross every reduction is argued from", $$(40000)], ["each document's folder (06 for the liens)", /\b06\b|liens? & reimbursement/i]]}]}
],
"d3m3-a1": [
  {label: "Show the math; every other lien holder a verified none", parts: [{draft: "math", what: "your lien entry", need: [
    ["what the plan paid", $$(1860)], ["the one-third procurement-cost reduction", $$(620)], ["the reduced lien", $$(1240)],
    ["Medicare: none, verified", near(/medicare/i, /\bnone\b|\bno\b|not/i)], ["Medicaid: none, verified", near(/medicaid/i, /\bnone\b|\bno\b|not/i)],
    ["hospital and workers' comp: none, verified", all(/hospital/i, /workers'?\s?comp/i)], ["the source of each none", /source|verified|confirmed/i]]}]},
  {label: "Log the acceptance only on Peach State's written confirmation", parts: [{cms: ["d3-psh"]}, {self: "Peach State's written confirmation and Atty. Thorne's approval are attached to the lien."}]}
],
"d3m4-pal": [
  {label: "Log the notice the day it arrives; route it to Atty. Thorne", parts: [{any: [{cms: ["d3-vance"]}, {draft: "notice", what: "your Case Note of the notice", need: [
    ["the day it arrived", dt("10/14/2026")], ["Vance & Kettering", /vance/i], ["routed to Atty. Thorne", THORNE]], not: [
    ["anything sent to Vance & Kettering", /\b(sent|wrote|replied|responded|emailed|called)\b[^.\n]{0,30}\bvance\b/i]]}]}]},
  {label: "Place the hold on the disputed amount", parts: [{cms: ["d3-vance"]}]}
],
"d3m3-a2": [
  {label: "Enter the accepted figure, sourced to the signed Payoff Letter", parts: [{call: true}, {cms: ["d3-rsr"]}]},
  {label: "Log the call and the letter; recalculate the Net Sheet", parts: [{net: "final", cells: ["L26", "L52"]}, {self: "The call and the signed Payoff Letter logged in CMS → Doc Hub."}]}
],
"d3m2-bins": [
  {label: "The BI Net Sheet at the tender; the 25% figure a projection", parts: [{net: "bi", cells: ["L7", "L11"]}, {nums: [
    {label: "Stream 1's projected share of both liens (25%, unreduced)", want: 1991.25, why: "25% of each lien as it stands today, added together."},
    {label: "The projected Stream 1 net", want: 4553.73, why: "The gross less the fee, Stream 1's share of the costs and its share of the liens."}]},
    {self: "The 25% figures labelled a PROJECTION on the sheet, never money John Doe will receive."}]},
  {label: "Send it to Atty. Thorne: the BI money stays in trust", parts: [{draft: "trust", what: "your task to Atty. Thorne", need: [
    ["Atty. Thorne", THORNE], ["that the BI money goes into trust", /trust|iolta/i], ["held until the liens resolve", all(/\bhold|held|stays?\b/i, /liens?/i)]], not: [
    ["a figure or advice for John Doe", /\b(tell|advise|promise)\w*\s+(john|the client|him)\b/i]]}]}
],
/* ===================== DAY 4 ===================== */
"d4m3-a1": [
  {label: "Six sections from the master index; one exhibit number and Bates range each", parts: [{audit: true}]},
  {label: "Map every defense; rebuild the ledger from the certified bills", parts: [{nums: [
    {label: "The rebuilt ledger (medical Specials + wages)", want: 42984, why: "Rebuild it from the certified bills and the verified wages, the duplicate removed."},
    {label: "Riverton Spine & Rehab, audited", want: 6105, why: "33 documented visits: the duplicate line comes out."}]},
    {draft: "defmap", what: "your defense map, a defense and its exhibit a line", need: [
      ["the liability defense answered by the Police Report, the witness or the video", near(/fault|turn|stop sign|liabilit|negligen/i, /police|rpd|calloway|witness|video/i)],
      ["the seatbelt defense answered by the event data or the EMS report", near(/belt|restrain/i, /edr|event data|ems/i)],
      ["the gap answered by the EMS report, the Gap Record or the Causation Letter", near(/\bgap\b/i, /ems|gap explanation|causation/i)]]}]},
  {label: "Calendar the mediation and every date off it; check each for conflicts", parts: [{cms: ["d4-mediation", "d4-medbrief"]}, {self: "Each new date checked for conflicts on the master calendar; the mediator's fee logged as a case cost."}]},
  {label: "The Negotiation Log, the draft release, the UM consents; route it all", parts: [{draft: "neglog", what: "your Negotiation Log, one event a line", okSay: "The log runs from the demand to the suit, in order.", order: [
    ["the demand", l => hasDate(l, "07/20/2026")], ["the first offer", l => hasDate(l, "08/05/2026")], ["the rebuttal", l => hasDate(l, "08/06/2026")],
    ["the “final” offer", l => hasDate(l, "08/12/2026")], ["the lapse", l => hasDate(l, "08/21/2026")], ["the suit", l => hasDate(l, "09/24/2026")]]},
    {self: "A draft Limited Release (Robert Smith and Keystone only) and the UM consent requests added; the binder and your audit memo routed to Atty. Thorne before delivery."}]}
],
"d4-drive": [
  {label: "The drill: delete 06, then ✓ Check my drive", parts: [{any: [{drive: "drill"}, {self: "I ran the drill: ✓ Check my drive reported 06 Liens & Reimbursement missing."}]}]},
  {label: "🔁 Put the missing folders back; check until nothing is missing", parts: [{drive: "check"}]},
  {label: "File the lien papers into 06, the cost papers into 07", parts: [{filed: true}, {driveDay: 4, filed: true}]},
  {label: "Case Note: what was missing and what is on the drive now", parts: [{draft: "drill", what: "your Case Note", need: [
    ["the folder that was missing", /\b06\b|liens? & reimbursement/i], ["how you found it (✓ Check my drive)", /check my drive|check/i],
    ["what you put back", /put (it |them )?back|restor|rebuil|recreat/i], ["what is on the drive now", /now|backed up|on the drive/i]]}]}
],
"d4m2-arbcal": [
  {label: "Calendar the hearing and every date off it, each with its trigger and rule", parts: [{cms: ["d4-arb", "d4-exchange"]}, {self: "Each entry carries its trigger (the scheduling letter) and its rule, with the records requests out by the date the step gives."}]},
  {label: "The fee to accounting; ask Atty. Thorne which court dates to keep", parts: [{draft: "keep", what: "your written question to Atty. Thorne", need: [
    ["Atty. Thorne", THORNE], ["which court dates to keep (or confirm vacated)", /keep|vacat|remain|stand/i], ["a question", /\?/]], not: [
    ["a date you deleted already (delete nothing until he answers)", /\b(i|we)('ve| have)?\s+(deleted|removed|cleared)\b/i]]},
    {self: "The $900.00 fee share sent to accounting as a case cost."}]}
],
"d4m4-a2": [
  {label: "One bottleneck report: nearest hard date first, one clear ask each", parts: [{draft: "report", what: "your bottleneck report, one item a line", min: 20, okSay: "Nearest hard date first, and an ask on every item.", need: [
    ["the exhibit exchange date", dt("06/02/2027")]],
    lines: {min: 3, soonest: true, need: [["its hard date", ANYDATE], ["one clear ask (a question or “decision needed”)", /\?|decision|decide|approve|ask/i]]}}]},
  {label: "Send it to Atty. Thorne; set the 48-hour audit", parts: [{nums: [{label: "The date of the 48-hour audit", date: "05/28/2027", why: "Count 48 hours back from the exhibit exchange; a weekend or holiday moves it earlier, never later."}]}, {self: "The report sent to Atty. Thorne with CMS → Tasks → + Add Task."}]}
],
"d4m2-a3": [
  {label: "The impasse memo: each offer against its limit, each clause word for word", parts: [{any: [{cms: ["d4-um-route"]}, {draft: "memo", what: "your impasse memo", min: 30, need: [
    ["Harbor Point's offer against its limit", all(/harbor point/i, $$(8000), $$(20000))], ["Cardinal State's offer against its limit", all(/cardinal/i, $$(6000), $$(10000))],
    ["a clause quoted word for word (quotation marks)", QUOTE], ["what isn't in yet, marked outstanding", /outstanding|not yet (received|in)|requested|awaiting/i]], not: [
    ["a finding of bad faith or unreasonable conduct (ask it as a question)", /\b(is|was|are|acted)\s+(in )?(unreasonabl\w*|bad faith)\b/i]]}]}]},
  {label: "Ask him in writing: which route, by when, together or not", parts: [{draft: "route", what: "your written questions to Atty. Thorne", need: [
    ["the route for each layer (arbitration or court)", /arbitrat|court|suit|route/i], ["each layer's deadline", /deadline|by when|due/i],
    ["whether to hear both together", /together|consolidat|jointly|same hearing|combined/i], ["three questions", atLeast(/\?/, 3)]]},
    {self: "Nothing docketed until he answers."}]}
],
"d4m2-a1": [
  {label: "Correct the discovery response deadline", parts: [{cms: ["d4-rogs"]}]},
  {label: "Add the RFA entry; log both fixes; route them to Atty. Thorne", parts: [{draft: "fixes", what: "your correction log", need: [
    ["the corrected deadline", dt("01/04/2027")], ["the RFAs", /\brfas?\b|requests? for admission/i], ["deemed admitted if unanswered", /deemed admit/i],
    ["the arithmetic (30 days, plus 3 for mailing, the next business day)", /\b30\b/], ["routed to Atty. Thorne", THORNE]]}]}
],
/* ===================== DAY 5 ===================== */
"d5-drive": [
  {label: "File each litigation and ADR paper into 09", parts: [{filed: true}]},
  {label: "✓ Check my drive: every filed document, all nine folders", parts: [{drive: "check"}, {driveDay: 5, filed: true}]},
  {label: "Every superseded version labeled; no draft unlabeled", parts: [{driveDay: 5, names: true}]},
  {label: "The closing checklist for Atty. Thorne's sign-off", parts: [{draft: "close", what: "your closing checklist", need: [
    ["the money trail at a zero balance", /zero|\$0(\.00)?\b/i], ["proof of delivery", /deliver/i], ["the retention date (7 years from closing)", /retention|7 years|seven years/i],
    ["Atty. Thorne's sign-off", all(THORNE, /sign[- ]?off|approv|sign/i)], ["the move to 04 Closed Files, after the sign-off", /closed files/i]]},
    {self: "The client folder left where it is in your training drive."}]}
],
"d5m1-a1": [
  {label: "The RFA row with its flag; the Certificate of Service logged", parts: [{self: "In CMS → Litigation → Discovery & Filing Tracker: the RFA row with a deemed-admission flag, and the Certificate of Service dated 01/04/2027 that proves John Doe responded."}]},
  {label: "Tell Atty. Thorne today what was missed; never back-date", parts: [{draft: "miss", what: "your task to Atty. Thorne", need: [
    ["Atty. Thorne", THORNE], ["what was missed", /miss/i], ["the RFAs", /\brfas?\b|requests? for admission|deemed/i], ["the date compliance was proved", dt("01/04/2027")]], not: [
    ["a back-dated entry", /\b(back-?dated|dated (it )?as of)\b(?![^.\n]{0,20}\bnot\b)/i], ["a call to opposing counsel", /\bcall(ed)?\b[^.\n]{0,20}\bmercer\b/i]]}]}
],
"d5m3-a1": [
  {label: "His new number, the test call and the deposition in CMS → Tasks", parts: [{cms: ["d5-depo", "d5-testcall"]}]},
  {label: "Each of his questions to Atty. Thorne, in his words; no script", parts: [{call: true}, {draft: "qs", what: "your note of his questions to Atty. Thorne", min: 25, need: [
    ["Atty. Thorne", THORNE], ["his words, in quotation marks", QUOTE], ["the gap", /\bgap\b/i], ["the seatbelt", /belt/i], ["the 2021 visits", /2021|prior/i], ["the MRI", /\bmri\b/i]], not: [
    ["a script or suggested wording", /\b(you should say|just say|say that|tell them|answer (with|that)|your answer is)\b/i]]}]}
],
"d5m4-a2": [
  {label: "Log the service; calendar the answer date", parts: [{any: [{cms: ["d5-tracker"]}, {draft: "served", what: "your Case Note of the service", need: [
    ["the date of service", dt("10/14/2026")], ["where he was served", /quarry ridge/i], ["the answer date", dt("11/13/2026")]]}]}]},
  {label: "Why a Skip-Trace on John Doe isn't justified yet: the three criteria", parts: [{draft: "skip", what: "your Case Note", min: 30, need: [
    ["the channel ladder (calls, email, text, the emergency contact)", /ladder|channels?|calls?/i],
    ["the letter by certified mail and email", all(/certified/i, /e-?mail/i)],
    ["the response deadline: not expired", /deadline|response date|expir/i],
    ["that he was reached (through Margaret Doe)", /margaret|reached/i],
    ["your conclusion: not justified yet", /not (yet )?justified|isn'?t justified|not met|premature|no skip[- ]trace/i]]}]}
]
};
const KINDS = ["cms", "call", "net", "drive", "driveDay", "filed", "audit", "amend", "svc", "npMail", "draft", "nums", "self", "any"];
const kindOf = p => KINDS.find(k => k in p);
const isSelf = st => st.parts.every(p => kindOf(p) === "self" || (p.any && p.any.every(q => kindOf(q) === "self")));
W.CM_STEP_TASKS = {SPEC, KINDS, kindOf, isSelf, gradeDraft, gradeNums, hasDate, hasMoney, datesOf, caseDate};   // .github/scripts/step-checks-tasks.mjs
if(typeof document === "undefined") return;

/* ---------- the evidence, read (never written) ---------- */
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const strip = s => String(s || "").replace(/\*\*/g, "");
const T = s => { try{ return W.CM_CASE_DATES && typeof W.CM_CASE_DATES.all === "function" ? W.CM_CASE_DATES.all(s) : s; }catch(e){ return s; } };   // a date written in the spec, in this trainee's case year
const trainee = () => typeof state === "object" && !!state && !!state.traineeId && !state.isAdmin && !state.adminPreview;
const keyOf = k => { try{ if(typeof mem === "object" && mem && mem[k] != null) return mem[k]; }catch(e){}
  try{ const v = localStorage.getItem("lsh_" + k); return v ? JSON.parse(v) : null; }catch(e){ return null; } };
const REC = () => { try{ return (W.cmCaseFlow && typeof W.cmCaseFlow.record === "function" && W.cmCaseFlow.record()) || {}; }catch(e){ return {}; } };
const when = iso => { try{ return iso ? new Date(iso).toLocaleDateString() : ""; }catch(e){ return ""; } };
const docTitle = id => { const d = (W.CM_CF_DOCS || []).find(x => x.id === id); return d ? d.title : id; };

let CMS = null, cmsAt = 0, cmsLoading = null;
async function cmsRead(){
  const S = W.cmCmsRead && W.cmCmsRead.state;
  if(S && S.mine) return {result: S.mine};
  if(CMS && Date.now() - cmsAt < 60000) return CMS;
  if(cmsLoading) return cmsLoading;
  // the Worker's last read of this trainee's file: action "mine" without refresh reads it and stores nothing
  cmsLoading = fetch("/api/cms-file", {method: "POST", headers: Object.assign({"Content-Type": "application/json"}, typeof authHeaders === "function" ? authHeaders() : {}), body: JSON.stringify({action: "mine"})})
    .then(r => r.json().catch(() => ({})).then(j => (CMS = r.ok ? {result: j.result || null} : {why: j.error || "CaseWorX's last read couldn't be fetched right now. Try again in a minute."})))
    .catch(() => (CMS = {why: "CaseWorX's last read couldn't be reached. Check the connection and try again."}))
    .then(x => { cmsAt = Date.now(); cmsLoading = null; return x; });
  return cmsLoading;
}
const EV = {
  async cms(p){
    if(!trainee()) return {ok: false, miss: ["The CaseWorX check reads a trainee's own John Doe file: a trainer sees the steps only."]};
    const c = await cmsRead(), res = c.result;
    if(!res) return {ok: false, miss: [c.why || "Your John Doe file hasn't been read from CaseWorX yet. It's read every hour, and when you open 🏅 Scorecard: check again after that."]};
    if(res.status && res.status !== "graded") return {ok: false, miss: [res.why || "No John Doe case was found in CaseWorX for you yet."]};
    const items = (res.days || []).flatMap(d => d.items || []), miss = [], notes = [], at = res.at || res.readAt;
    p.cms.forEach(id => { const it = items.find(x => x.id === id);
      if(!it) miss.push("This part of the file is read once its day is open in your CaseWorX read: check again after your next read.");
      else if(it.pct === 100) notes.push(`✓ ${it.hint || it.screen} (CaseWorX → ${it.screen})`);
      // (💡 an optional item, a 5-point item: a tip, never a step left undone; core items only are graded)
      else if(it.optional === true || (it.optional !== false && it.pts != null && Number(it.pts) < 10)) notes.push(`💡 Optional: ${it.hint || it.screen} (CaseWorX → ${it.screen}): good practice, not graded`);
      else miss.push(`${it.hint || it.screen} — CaseWorX → ${it.screen}: ${it.pending || it.pct == null ? "not in your file yet" : it.noteMe || "partly there"}`); });
    if(at) notes.push(`As CaseWorX was last read, ${when(at)}: it's read again every hour and when you open 🏅 Scorecard.`);
    return {ok: !miss.length, miss: [...new Set(miss)], notes};
  },
  call(p, id){
    const c = (REC().calls || {})[id], who = ((W.CM_CF_SIM || {}).calls || {})[id];
    return c ? {ok: true, notes: [`✓ Call taken ${when(c.at)}`]} : {ok: false, miss: [`Take the call${who && who.who ? " with " + who.who : ""} (📞 on this activity's Your Task).`]};
  },
  net(p){
    const FILE = {final: "A", liens: "A", recovery: "A", bi: "BI", um: "UM", litigation: "B"}[p.net] || "A";
    const v = keyOf("net-sheet"), f = v && v.files && v.files[FILE], kept = f && f.checks && f.checks[p.net];
    if(!kept) return {ok: false, miss: ["Open 📊 LSH Net Sheet on this activity, fill it in and press Check my sheet: this step reads that check."]};
    const r = kept.last && String(kept.last.at || "") > String(kept.at || "") ? kept.last : kept, miss = [], notes = [];
    p.cells.forEach(cell => { const it = (r.items || []).find(x => x.cell === cell);
      if(it && it.ok) notes.push(`✓ ${NAME[cell] || cell}`);
      else miss.push(`${NAME[cell] || cell} doesn't tie out yet${it ? ` (your last check read $${Number(it.got || 0).toFixed(2)})` : ""}: ${WHERE[cell] || "see the Net Sheet's own check for how to fix it"}`); });
    if(f.updatedAt && r.at && String(f.updatedAt) > String(r.at)) notes.push("You've changed the sheet since your last Check my sheet: press it again for this step to see the change.");
    else notes.push(`From your Check my sheet of ${when(r.at)}.`);
    return {ok: !miss.length, miss, notes};
  },
  drive(p){
    const setup = keyOf("drive-setup"), chk = keyOf("drive-check"), D = (W.CMDrive && typeof W.CMDrive.status === "function" && W.CMDrive.status()) || null;
    if(p.drive === "linked") return (D && D.connected) || setup ? {ok: true, notes: ["✓ Your Google Drive folder is linked."]}
      : {ok: false, miss: ["Share your folder with the platform as Editor and paste its link in the Backup Drive panel (📁 Case Backup Files → 🔗 Link my Google Drive)."]};
    if(p.drive === "built") return (setup && setup.ok) || (D && D.built) ? {ok: true, notes: ["✓ Your folders were graded as built to the firm's standard."]}
      : {ok: false, miss: [setup ? `${setup.left || "Some"} thing${setup.left === 1 ? "" : "s"} still to fix: 📂 My Backup Drive lists each one with the rule behind it.` : "Lay the folders out in 📂 My Backup Drive and submit them for grading."]};
    if(!chk) return {ok: false, miss: ["Run ✓ Check my drive in 📂 My Backup Drive."]};
    if(p.drive === "drill") return (chk.list || []).some(x => /\b06\b|liens/i.test(x)) || chk.putBack ? {ok: true, notes: ["✓ ✓ Check my drive caught the missing folder."]}
      : {ok: false, miss: [`Your last ✓ Check my drive (${when(chk.at)}) reported nothing missing: delete 06 Liens & Reimbursement from Doe-John, then run it again and read what it reports.`]};
    return chk.missing === 0 ? {ok: true, notes: [`✓ ✓ Check my drive on ${when(chk.at)}: no folder missing.`]}
      : {ok: false, miss: [`Your last ✓ Check my drive (${when(chk.at)}) found ${chk.missing} folder${chk.missing === 1 ? "" : "s"} missing${(chk.list || []).length ? ": " + chk.list.slice(0, 4).join(", ") : ""}. Press 🔁 Put the missing folders back, then check again.`]};
  },
  driveDay(p){
    const g = (keyOf("drive-grades") || {})[p.driveDay];
    if(!g) return {ok: false, miss: [`Your drive hasn't been graded for Day ${p.driveDay} yet: run ✓ Check my drive in 📂 My Backup Drive (it grades the day's documents with it).`]};
    const issues = (g.issues || []).map(String), say = `From your drive's grade of ${when(g.at)}.`;
    if(p.graded) return {ok: true, notes: ["✓ Your drive was compared with what you filed in the CMS.", ...issues.slice(0, 3), say]};
    if(p.docs){ const names = p.docs.map(docTitle), bad = issues.filter(x => names.some(n => x.toLowerCase().includes(String(n).toLowerCase())) || p.docs.some(d => x.includes(d)));
      return bad.length ? {ok: false, miss: bad.slice(0, 3), notes: [say]} : {ok: true, notes: [`✓ Nothing to put right on ${names.join(" or ")}.`, say]}; }
    if(p.names){ const n = g.names || {}, lab = issues.filter(x => /label|superseded|_draft|named "/i.test(x));
      return !n.wrong && !lab.length ? {ok: true, notes: ["✓ Every name and version label on the drive follows the convention.", say]}
        : {ok: false, miss: lab.length ? lab.slice(0, 3) : [`${n.wrong} name${n.wrong === 1 ? "" : "s"} still to fix: 📂 My Backup Drive lists each one with the name it should have.`], notes: [say]}; }
    const f = g.filings || {};
    if(f.total && f.ok === f.total) return {ok: true, notes: [`✓ All ${f.total} of the day's documents are on the drive, each in its folder.`, say]};
    const bad = issues.filter(x => /📂/.test(x));
    return {ok: false, miss: bad.length ? bad.slice(0, 3) : [f.total ? `${f.ok || 0} of ${f.total} of the day's documents are on the drive in their folder.` : "The day's documents aren't on the drive yet: file them in the CMS so each copy lands in its folder."], notes: [say]};
  },
  filed(p, id){
    const ids = ((W.CM_CF_DOC_PACKETS || {})[id] || []), log = (typeof state === "object" && state && state.docFiling) || keyOf("doc-filing") || {};
    if(!ids.length) return {ok: false, miss: ["This activity lists no documents to file."]};
    const left = ids.filter(d => !(log[d] && log[d].filed));
    return left.length ? {ok: false, miss: [`Still to file in the CMS (📤 File in the CMS on this activity): ${left.map(docTitle).join("; ")}.`], notes: ids.length > left.length ? [`✓ ${ids.length - left.length} of ${ids.length} filed.`] : []}
      : {ok: true, notes: [`✓ All ${ids.length} documents filed in the CMS, each under its category and named the firm's way.`]};
  },
  audit(p, id){ const a = (REC().audits || {})[id], x = ((W.CM_CF_EXHIBITS || {}).audits || {})[id];
    return a && a.at ? {ok: true, notes: [`✓ ${x ? x.title : "The audit"}: handed in ${when(a.at)}.`]} : {ok: false, miss: [`Hand in the ${x ? x.title : "document audit"} on this activity: call every item, then hand it in.`]}; },
  amend(p, id){ const a = (REC().amend || {})[id], x = ((W.CM_CF_EXHIBITS || {}).amendments || {})[id];
    return a && a.screened ? {ok: true, notes: [`✓ The records screened ${when(a.screened)}.`]} : {ok: false, miss: [`Screen every record in ${x ? x.title.split(":")[0] : "the records screen"} on this activity.`]}; },
  svc(p, id){ const s = (REC().service || {})[id], x = ((W.CM_CF_EXHIBITS || {}).emails || {})[id];
    return s && s.sent ? {ok: true, notes: [`✓ Sent ${when(s.sent)} from ${x ? x.title.split(" — ")[0] : "the activity's email"}.`]} : {ok: false, miss: [`Send it from ${x ? x.title.split(" — ")[0] : "the activity's email workspace"} on this activity: it says what the email still needs before it goes.`]}; },
  npMail(p, id){ const n = (REC().notes || {})[id], m = n && n.mails && n.mails[p.npMail];
    return m && m.sent ? {ok: true, notes: [`✓ Sent ${when(m.sent)} from 📝 Notes & Action Plan.`]} : {ok: false, miss: ["Send it from 📝 Notes & Action Plan on this activity, or paste your draft in the box to check it."]}; },
  draft(p, id, k, ctx){
    let t = ctx.val(`[data-stc="${k}"]`), from = "";
    if(!String(t).trim() && p.notes){ try{ t = (state.notes || []).map(n => n.content || "").join("\n"); from = "Read from your Notes & Action Plan (nothing was pasted here)."; }catch(e){ t = ""; } }
    const r = gradeDraft(p, t); if(from) r.notes = [from].concat(r.notes); return r;
  },
  nums(p, id, k, ctx){ const vals = {}; p.nums.forEach((f, i) => { vals[i] = ctx.val(`[data-stc="${k}-${i}"]`); }); return gradeNums(p, vals); },
  self(p, id, k, ctx){ return ctx.on(`[data-stc="${k}"]`) ? {ok: true, notes: ["you ticked it. The platform can't see this part, so it is on your word."]}
    : {ok: false, miss: [`${T(p.self)} Tick it once you've done it.`]}; }
};
const SRC = {cms: "🗂 CaseWorX", call: "📞 Call", net: "📊 Net Sheet", drive: "📂 Backup Drive", driveDay: "📂 Backup Drive", filed: "📤 Filed in the CMS", audit: "🔎 Audit", amend: "🔎 Records screen", svc: "✉ Email", npMail: "📝 Notes & Action Plan", draft: "✍ Your draft", nums: "🔢 Your figures", self: "☑ Self-check"};
const NAME = {L7: "Gross Settlement", L11: "Attorney Fees", L20: "Total Attorney Costs", L26: "Riverton Spine & Rehab · Reduced Bill", L30: "Peach State · Reduced Bill", L44: "Total Liens · Reduced Bill",
  I26: "Riverton Spine & Rehab · Balance Owed", I44: "Total Liens · Balance Owed", D61: "Riverton Drug · Total Charges", I61: "Riverton Drug · Balance Owed", L52: "Net Client Disbursement"};
const WHERE = {L7: "Section 1: the checks of this stream only.", L11: "Section 2: one-third before suit (33.33% is not one-third).", L20: "Section 2: each receipted cost in its own row.",
  L26: "Section 3: the accepted figure from the signed Payoff Letter.", L30: "Section 3: the figure Peach State accepted in writing.", L44: "Section 3: each lien's accepted amount in Reduced Bill.",
  D61: "The Non-Medical Provider Ledger, from the receipts.", I61: "The Non-Medical Provider Ledger: what is still owed from the settlement.", L52: "Section 4 adds itself up: fix the lines above."};

async function run(p, id, k, ctx){
  const kind = kindOf(p);
  if(kind === "any"){
    const rs = []; for(let j = 0; j < p.any.length; j++){ const r = await run(p.any[j], id, `${k}a${j}`, ctx); if(r.ok) return r; rs.push(r); }
    return {ok: false, miss: rs.flatMap((r, j) => r.miss.map(m => (j ? "Or, " : "") + m)), notes: []};
  }
  const r = await EV[kind](p, id, k, ctx) || {ok: false, miss: []};
  const tag = SRC[kind] + ": ";
  return {ok: !!r.ok, miss: (r.miss || []).map(m => tag + m), notes: (r.notes || []).map(m => tag + m)};
}

/* ---------- what is typed into a step: this page's memory only ---------- */
const VAL = {};
document.addEventListener("input", ev => { const el = ev.target && ev.target.closest && ev.target.closest(".cm-sc-pop [data-stc]"); if(!el) return;
  const pop = el.closest(".cm-sc-pop"), b = pop && pop.dataset.scFor; if(!b) return; (VAL[b] = VAL[b] || {})[el.dataset.stc] = el.type === "checkbox" ? el.checked : el.value; }, true);
document.addEventListener("change", ev => { const el = ev.target && ev.target.closest && ev.target.closest(".cm-sc-pop input[type=checkbox][data-stc]"); if(!el) return;
  const pop = el.closest(".cm-sc-pop"), b = pop && pop.dataset.scFor; if(b) (VAL[b] = VAL[b] || {})[el.dataset.stc] = el.checked; }, true);
function inputsHtml(id, p, k){
  const v = (VAL[id] || {});
  switch(kindOf(p)){
    case "any": return p.any.map((q, j) => inputsHtml(id, q, `${k}a${j}`)).join("");
    case "draft": return p.input
      ? `<label class="cm-stc-l">✍ ${E(p.what)}<input type="text" class="cm-stc-in" data-stc="${k}" value="${E(v[k] || "")}"></label>`
      : `<label class="cm-stc-l">✍ Paste or type ${E(p.what)} here to check it${p.notes ? " (left empty, your Notes & Action Plan is read)" : ""}<textarea class="cm-stc-in" data-stc="${k}" rows="4">${E(v[k] || "")}</textarea></label>`;
    case "nums": return `<div class="cm-stc-nums">${p.nums.map((f, i) => `<label class="cm-stc-row"><span>🔢 ${E(f.label)}</span><input type="text" class="cm-stc-in" data-stc="${k}-${i}" value="${E(v[`${k}-${i}`] || "")}" placeholder="${f.date ? "MM/DD/YYYY" : "$0.00"}"></label>`).join("")}</div>`;
    case "self": return `<label class="cm-stc-self"><input type="checkbox" class="cm-stc-in" data-stc="${k}"${v[k] ? " checked" : ""}> <span><b>☑ Self-check:</b> I did this. ${E(T(p.self))}</span></label>`;
    default: return "";
  }
}
const srcOf = p => kindOf(p) === "any" ? [...new Set(p.any.map(srcOf))].join(" or ") : SRC[kindOf(p)];

function register(){
  const SC = W.cmStepChecks, SL = W.CM_CF_SLIDES || {};
  Object.entries(SPEC).forEach(([id, steps]) => {
    const yt = (SL[id] && SL[id].steps) || [];
    const spec = {title: "✔ Check your work, step by step", button: "✔ Step checks",
      lead: "John Doe's file. One check for each step of Your Task. These checks are for you: they aren't saved, scored or sent anywhere, and they don't submit your work.",
      steps: steps.map((st, i) => ({id: `t${i}`, task: i, label: T(st.label) + (isSelf(st) ? " (self-check)" : ""),
        how: [strip(yt[i] || ""), "Checked against: " + [...new Set(st.parts.map(srcOf))].join(" · ")].filter(Boolean),   // each source once (the drive and the day's drive grade are one place)
        html: () => st.parts.map((p, j) => inputsHtml(id, p, `t${i}p${j}`)).join(""),
        wait: st.parts.some(p => kindOf(p) === "cms" || (p.any && p.any.some(q => kindOf(q) === "cms"))) ? "Reading your file as CaseWorX last read it…" : undefined,
        check: async ctx => {
          const rs = []; for(let j = 0; j < st.parts.length; j++) rs.push(await run(st.parts[j], id, `t${i}p${j}`, ctx));
          return {ok: rs.every(r => r.ok), feedback: rs.flatMap(r => r.miss), notes: rs.flatMap(r => r.notes)};
        }}))};
    if(SC) SC.register(id, spec); else (W.CM_STEP_CHECKS = W.CM_STEP_CHECKS || []).push([id, spec]);
  });
}
register();

const css = document.createElement("style");
css.id = "cm-step-checks-tasks";
css.textContent = `
.cm-stc-l{display:block;margin:6px 0;font-size:16px;font-weight:700;color:#1E2340;}
.cm-stc-l input{display:block;width:100%;box-sizing:border-box;margin-top:4px;max-width:none !important;}
.cm-stc-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:4px 0;font-size:16px;font-weight:700;color:#1E2340;}
.cm-stc-row span{flex:1;}
.cm-stc-row input{width:170px;}
.cm-stc-self{display:flex;gap:8px;align-items:flex-start;margin:6px 0;padding:6px 10px;border:2px dashed #DB8437;border-radius:8px;font-size:16px;font-weight:700;color:#1E2340;background:#fffaf4;}
.cm-stc-self input{margin-top:4px;width:18px;height:18px;flex:none;}
`;
document.head.appendChild(css);
})();
