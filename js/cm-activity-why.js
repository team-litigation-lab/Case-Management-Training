/* 🎯 WHY THIS ACTIVITY: the rationale card on every practical activity's Your Task
   The owner: "Add cards in every practical activity to give them the rationale why this particular activity is done".
   Each Skill Activity and Backup File Maintenance in the Case Flow (js/cm-case-flow-data.js, every block of kind
   "activity" that isn't retired) has three short lines here, keyed by its block id:
     why    why the firm does this work at all: what it protects, for the client or the case
     risk   what goes wrong in a real file when it is skipped or done loosely
     builds the skill the trainee takes from it
   The card sits in the Your Task between 📂 Your Case and ✅ What to do (the 🧪 Practice Lab page), so the reason is read
   before the steps. Wraps renderLessonCard; an activity with no entry here gets no card (.github/scripts/activity-why.cjs
   fails when one is missing). */
(function(){
"use strict";
if(typeof window === "undefined") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);

const WHY = {
  // ---------- Day 1 ----------
  "d1m1-open": {
    why: "Every later deadline, letter and payment is built on the intake record. A conflict check first and each field verified against its source make the file safe to work from.",
    risk: "One wrong date of loss or a missed conflict can blow the statute of limitations or force the firm off the case.",
    builds: "Verifying data against source documents before anyone relies on it."},
  "d1m1-drive": {
    why: "A case file belongs to the firm, not to one person. One standard folder structure lets anyone covering the file find any document in seconds.",
    risk: "Folders named and nested by habit become a file nobody else can navigate, exactly when a deadline or a substitution makes it urgent.",
    builds: "Building to a written standard exactly: names, numbers, nesting and order."},
  "d1m3-a1": {
    why: "A client voicemail is evidence and a to-do list. Transcribing it and planning from it protects John Doe from the adjuster's recorded statement.",
    risk: "An unrepresented recorded statement can be used to argue fault or minimize injuries for the rest of the claim.",
    builds: "Turning a client's words into an action plan, and acting on it the same day."},
  "d1m4-a2": {
    why: "The Case Plan is how counsel sets strategy: coverage, liability, risks and the next steps in one place, built from facts already verified.",
    risk: "A plan with gaps sends counsel back with questions, delays decisions and lets risks like the treatment gap surface too late.",
    builds: "Summarizing a whole file for an attorney so it can be decided on without a follow-up question."},
  // ---------- Day 2 ----------
  "d2m1-a1": {
    why: "Letters of Representation put every carrier on notice that the firm represents John Doe, and open the claims the recovery depends on.",
    risk: "A missed layer or a wrong claim number means an unpreserved claim, a carrier calling the client directly, or a lost coverage source.",
    builds: "Producing accurate, complete correspondence across several carriers and tracking each acknowledgement."},
  "d2m2-a1": {
    why: "A Letter of Protection lets John Doe keep treating without paying up front, while the provider is protected by the settlement.",
    risk: "Signing an LOP where insurance should pay creates avoidable liens that come straight out of the client's net recovery.",
    builds: "Running the payer order first, then committing the firm only with counsel's approval."},
  "d2m2-a2": {
    why: "A client who stops treating and goes silent puts the whole claim at risk. A documented, step-by-step re-engagement protects both him and the firm.",
    risk: "Gaps in care read as recovery to an adjuster, and an undocumented withdrawal exposes the firm to an ethics complaint.",
    builds: "Following a protocol under pressure, and documenting every attempt in the client's own words."},
  "d2m2-files": {
    why: "Records and bills are read by different people for different reasons: liability reads the records, damages read the bills. Each needs its own folder.",
    risk: "A misfiled invoice is missed in the specials total and undervalues the demand, or turns up in front of the wrong reader.",
    builds: "Filing by document type, consistently, and catching misfiles before they matter."},
  "d2-drive": {
    why: "Before a demand goes out, the backup must match the CMS document for document, with superseded versions kept and labeled.",
    risk: "Without an audit, an outdated record or an old balance can be relied on, and the demand goes out on the wrong numbers.",
    builds: "Version control: keeping the current document in front and the earlier ones labeled, never lost."},
  "d2m3-a1": {
    why: "The 14-day gap before first treatment is the adjuster's first argument. John Doe's own reasons, recorded and corroborated, are the answer.",
    risk: "An unexplained gap lets the carrier say the injury came from something else, and the claim's value drops.",
    builds: "Interviewing with open questions, keeping the client's words, and corroborating every reason."},
  "d2m4-a2": {
    why: "Counsel makes the demand decisions. A clear, fact-based briefing lets him decide quickly and puts every decision on the record.",
    risk: "Decisions made from adjectives, or never written down, lead to demands built on assumptions and tasks nobody owns.",
    builds: "Briefing an attorney in protocol order and recording decisions with owners and dates."},
  // ---------- Day 3 ----------
  "d3m1-a1": {
    why: "A time-limited demand is the best chance to recover the policy limits, but only if every figure in it is audited and it is served correctly.",
    risk: "One unsupported charge or a defect in service lets the carrier reject the demand and the limits opportunity is lost.",
    builds: "Auditing figures against their sources before anything is sent."},
  "d3-drive": {
    why: "A Reduction Request argues from figures, and each figure rests on a lienholder's paper. With every lien paper on the backup, anyone covering the file can prove what each lien is.",
    risk: "A request argued from a superseded itemization, or a lien paper nobody can find, overstates the lien or stalls the reduction, and John Doe's net pays for it.",
    builds: "Keeping a lien file complete across its folders, and indexing every figure to the document that proves it."},
  "d3m2-a1": {
    why: "Adjusters test every claim with a low offer and a story. Answering with the record, inside counsel's authority, moves the number.",
    risk: "Arguing with opinions, or going past authority, weakens the client's position and can commit the firm to terms counsel never approved.",
    builds: "Negotiating with facts, staying inside written authority, and logging every offer word for word."},
  "d3m2-bins": {
    why: "The client must see what a settlement really puts in their hand after fees, costs and liens, before it is accepted.",
    risk: "A net sheet built on the wrong stage of the figures can mislead the client into, or out of, a settlement.",
    builds: "Building a net sheet that labels what is projected and what is confirmed."},
  "d3m2-rel": {
    why: "A release ends claims for good. Each clause has to match the approved terms and leave the other open claims intact.",
    risk: "One overbroad clause can release the UM claims or promise things John Doe cannot keep, and that can't be undone after signing.",
    builds: "Reading legal documents clause by clause against the approved terms, and escalating to counsel."},
  "d3m3-a1": {
    why: "Health plan and statutory liens come off the top of the settlement. Verifying and reducing them is money back to the client.",
    risk: "An unverified lien is paid in full on charges unrelated to the crash; an uncleared statutory claim can follow the firm after disbursement.",
    builds: "Matching payments to treatment, classifying a lien, and requesting reductions on documented grounds."},
  "d3m3-a2": {
    why: "Provider balances are often negotiable, but only after the ledger is audited against the visit records.",
    risk: "Asking for a reduction on an unaudited ledger leaves billing errors in the balance, and the client pays for them.",
    builds: "Auditing before negotiating, and closing the agreement in writing."},
  "d3m4-a1": {
    why: "The final net sheet is the disbursement plan for trust money. Every figure must be proved by a document before a cent moves.",
    risk: "A trust-account error is an ethics violation, whatever the intent, and it reaches the client's money.",
    builds: "Reconciling every check, lien and cost to its source, stream by stream."},
  "d3m4-pal": {
    why: "A prior attorney's lien claims part of the fee. It has to be logged, held and investigated before anything is paid out.",
    risk: "Disbursing over a disputed lien can expose the firm to liability, and answering the other firm directly can waive positions.",
    builds: "Escalating immediately, holding disputed funds, and building an evidence packet for counsel."},
  // ---------- Day 4 ----------
  "d4-drive": {
    why: "Folders get deleted or moved by accident. A regular drive check catches it before a document has nowhere to go.",
    risk: "A missing lien folder found only at closing means lost proof of payoffs and a file that can't be closed cleanly.",
    builds: "Routine audit and recovery: check, restore, check again."},
  "d4m2-a1": {
    why: "Court deadlines are set by the rules, not by convenience. Each date must be recomputed from its trigger document.",
    risk: "One miscounted discovery deadline can mean admitted facts, sanctions, or a dismissed claim.",
    builds: "Computing deadlines from the rule and showing the arithmetic, so anyone can check it."},
  "d4m2-arbcal": {
    why: "An arbitration runs on the dates in its scheduling letter. Every task hangs off the hearing date, so each is anchored to it.",
    risk: "A date calendared from memory, not from the letter, can miss the exhibit exchange or the brief and weaken the hearing.",
    builds: "Anchoring a calendar to its source and computing every dependent date with its rule."},
  "d4m2-a3": {
    why: "When UM carriers reach an impasse, the policy decides the route. Counsel needs the clauses quoted exactly to choose.",
    risk: "A paraphrased clause can send the case down the wrong route, costing time, money and leverage.",
    builds: "Quoting sources exactly and laying out options for an attorney's decision."},
  "d4m3-a1": {
    why: "A mediator decides how strong the case looks from the binder. Every allegation needs its answering exhibit, in order.",
    risk: "A disorganized binder, or an unaudited ledger, undercuts credibility in the one session where the case can settle.",
    builds: "Organizing evidence to a master index and auditing it before it is relied on."},
  "d4m4-a2": {
    why: "Several problems threaten the same hearing at once. Triage decides what counsel must see first and what you fix today.",
    risk: "Working problems in the order they arrived, not by deadline, lets the most urgent one miss its date.",
    builds: "Prioritizing by hard dates and reporting to counsel in one clear, structured message."},
  // ---------- Day 5 ----------
  "d5m1-a1": {
    why: "The discovery tracker is the single source for every response date. It has to match the docket and its source documents.",
    risk: "A missing or miscounted row lets a response deadline pass; unanswered requests for admission can be deemed admitted.",
    builds: "Reconciling a tracker to its sources, row by row, with the arithmetic shown."},
  "d5m3-a1": {
    why: "A prepared client is a credible witness. Logistics and the setting are handled by staff, so counsel can focus on substance.",
    risk: "An unprepared client, or a failed video link on the day, can damage testimony that is hard to repair.",
    builds: "Preparing a client clearly and kindly while staying inside your role: substance goes to counsel."},
  "d5m4-a2": {
    why: "A defendant who can't be served and a client who can't be reached both stop the case. Skip-tracing and certified notice keep it moving, on the record.",
    risk: "Serving a stale address, or an undocumented notice, can void service or leave the firm without proof it tried.",
    builds: "Choosing an address on evidence, documenting every step, and keeping proof of delivery."},
  "d5-drive": {
    why: "At close-out the backup is the firm's permanent record of the case. It must hold every filed document, complete and in place.",
    risk: "A closed file with gaps can't answer a later audit, malpractice question or client request.",
    builds: "Completing a final audit so the file can be closed with confidence."}
};

function cardFor(id){
  const w = WHY[id];
  if(!w) return "";
  return `<div class="cfx-rat" data-why="${E(id)}" role="note" aria-label="Why this activity">
    <p class="cfx-rat-h">🎯 Why this activity</p>
    <dl class="cfx-rat-g">
      <div><dt>Why it matters</dt><dd>${E(w.why)}</dd></div>
      <div><dt>⚠️ If it's skipped</dt><dd>${E(w.risk)}</dd></div>
      <div><dt>🧠 What it builds</dt><dd>${E(w.builds)}</dd></div>
    </dl></div>`;
}
function addWhy(html, l){
  const b = l && l.cf && l.cf.block;
  if(typeof html !== "string" || !b || b.kind !== "activity" || !WHY[b.id] || html.indexOf("cfx-task1") < 0 || html.indexOf("data-why=") >= 0) return html;
  const t = document.createElement("template"); t.innerHTML = html;
  const task = t.content.querySelector(".cfx-task1"); if(!task) return html;
  const yc = task.querySelector(".cfx-yc");
  if(yc) yc.insertAdjacentHTML("afterend", cardFor(b.id)); else task.insertAdjacentHTML("afterbegin", cardFor(b.id));
  return t.innerHTML;
}
// wrapped once every script has loaded, so the card is added to the Your Task as the other add-ons leave it
function wrap(){
  if(typeof window.renderLessonCard !== "function" || window.renderLessonCard.__why) return;
  const card = window.renderLessonCard;
  window.renderLessonCard = function(l){ return addWhy(card.apply(this, arguments), l); };
  window.renderLessonCard.__why = true;
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", wrap, {once:true}); else wrap();

window.CMActivityWhy = {ids: () => Object.keys(WHY), of: id => WHY[id] || null, card: cardFor};

const st = document.createElement("style"); st.id = "cm-activity-why"; st.textContent = `
.cfx-task1 .cfx-rat{margin:10px 0;padding:10px 14px;border-radius:12px;background:#FFF8F0;border:1px solid rgba(219,132,55,.45);border-left:5px solid #DB8437;}
.cfx-task1 .cfx-rat-h{margin:0 0 6px;font:800 16px/1.3 var(--font-ui,'Inter',sans-serif);color:#1E2340;letter-spacing:.02em;text-transform:uppercase;}
.cfx-task1 .cfx-rat-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 16px;margin:0;}
.cfx-task1 .cfx-rat-g dt{font:800 16px/1.3 var(--font-ui,'Inter',sans-serif);color:#8A4A12;margin:0 0 2px;}
.cfx-task1 .cfx-rat-g dd{margin:0;font:700 16px/1.4 var(--font-ui,'Inter',sans-serif);color:#1E2340;}
@media (max-width:900px){.cfx-task1 .cfx-rat-g{grid-template-columns:1fr;}}
`;
document.head.appendChild(st);
})();
