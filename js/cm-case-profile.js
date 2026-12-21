/* ============================================================
   📇 The Case Profile: John Doe VS Robert Smith (the page was "📁 Case File"), laid out as the LSH Nexus
   "Case Profile dossier": twelve tabs in two rows of six, each opening one dossier card.
   The client's profile page (view "clientprofile", drawn by js/cm-case-flow.js caseFlowProfile) gets:
   · a header card: the subtitle (the claim's kind and number) and the case posture under the title, then the client
     and the claim's facts in one row of chips;
   · the twelve dossier tabs (cmCaseFlow.profileExt.tabs), in this order:
       Read This First | Case Snapshot | Non-Negotiables & Deadlines | Why This Case Is Complex | Parties & Counsel
       Directory | Standing Case Instructions
       Liability & Facts Summary | Injuries & Treatment Timeline | Insurance & Coverage Limits | Damages & Liens
       Breakdown | Key Documents & Evidence | Quick Reference: Do's and Don'ts
     Read This First (id "meet") is the old 👋 Meet John Doe, the first tab, for trainees and trainers: who he is, what
     happened, who pays and in what order, the critical fact and the UPL line. It was a lesson ("Meet Your Case",
     d1m1-case) at the front of Day 1; the owner moved it out of the lesson deck and onto the client's profile.
     Case Snapshot has the id "now", the id of 📅 So Far (js/cm-case-flow.js CF_FILE_TABS): it replaces that tab, and
     carries The Case So Far timeline as its "📅 So Far" section, so every link to So Far (state.cfFileTab = "now",
     js/cm-day-loop.js) lands there. Why This Case Is Complex (id "map") carries the old 🗺 File Map: the file's life
     across the five days and the strategy against its coverage (the two introduction slides that sat after Meet Your Case);
   · on Day 1, one slide before the lessons (type "meetJohnDoe"; js/cm-day-loop.js puts it there) that sends the trainee to Read This First,
     with "← Back to Case Flow Day 1" to come back to the slide (state.cfReturn, as every page a slide opens).
   Nothing here gives away a day's answers: where John Doe sat, who ran the stop, who was cited, the gap's dates and
   length, what a lien comes down to and what the case settles for are for the trainee to find in the documents or to
   reach in the course, so they are named as things to find, not stated. Every date is read from CM_CASE_FLOW.case at
   render time, so it follows the trainee's case year (js/cm-case-dates.js).
   Loads after js/cm-case-flow.js (it fills cmCaseFlow.profileExt, which caseFlowProfile reads) and before
   js/cm-slide-places.js (which records how the Day 1 deck changed: layout 6).
   ============================================================ */
(function(){
"use strict";
const CF = window.CM_CASE_FLOW;
if(!CF || !CF.case || !window.cmCaseFlow || typeof state === "undefined" || typeof DAYS === "undefined") return;
const E = v => (typeof esc === "function" ? esc(v) : String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])));
const money = n => "$" + Number(n).toLocaleString("en-US");
const layers = () => (CF.case.stack || []).slice().sort((a, b) => a.order - b.order);
const cfDayOf = id => DAYS.find(d => d.id === id && d.cf);
const trainer = () => typeof isTrainer === "function" ? isTrainer() : !!state.isAdmin;
const WORDS = ["no", "one", "two", "three", "four", "five", "six"];
const HL = t => `<b class="lshx-hl">${t}</b>`;   // a key fact or a standing rule, in amber (sparingly)
const shortCarrier = s => String(s || "").replace(/ Insurance$/, "");

/* ---------- 📅 the profile opens day by day (the owner: "show data only if they enter the next day of training so it
   will not confuse them. So for Day 1 only the intake and treatment details are open and so on")
   A trainee sees a tab, and the facts inside the open tabs, once they have entered its Case Flow day: Day 1 always; a
   later day once they have started it (slides read past its first, or a Knowledge Check score: the rule that never
   locks a started day again, js/cm-open-lessons.js). A trainer (not an admin's trainee preview) sees the whole file.
     Day 1  Read This First, Case Snapshot, Injuries & Treatment Timeline, Standing Case Instructions, Do's and Don'ts
     Day 2  Parties & Counsel Directory, Insurance & Coverage Limits, Liability & Facts Summary,
            Non-Negotiables & Deadlines, Key Documents & Evidence (and the coverage facts in the open tabs)
     Day 3  Damages & Liens Breakdown
     Day 4  Why This Case Is Complex (the file's life across the five days and the strategy)
   A tab not open yet says which day opens it, and nothing of what is in it. ---------- */
const TAB_DAY = {meet: 1, now: 1, treat: 1, standing: 1, dos: 1, parties: 2, insure: 2, facts: 2, rules: 2, docs: 2, damages: 3, map: 4};
const started = n => { const d = DAYS.find(x => x.cf && x.cf.n === n); if(!d) return false;
  const p = (state.progress || {})[d.id];
  return !!(p && (p.done || typeof p.score === "number")) || ((state.slideProgress || {})[d.id] || 0) > 0; };
const dayIn = () => trainer() ? 5 : [5, 4, 3, 2].find(started) || 1;
const upTo = n => dayIn() >= n;
// a tab not open yet: which day opens it, and nothing of what is in it
const locked = (id, name, n) => `<div class="cpx-tab cpx-dossier cpx-locked" data-cpx="${id}" data-cpx-day="${n}">
    <div class="cpx-card-top"><p class="lshx-eyebrow">🔒 ${E(name)}</p></div>
    <h2 class="lshx-serif">Opens on Case Flow Day ${n}</h2>
    <p class="cpx-lead">This part of John Doe's file opens when you start Case Flow Day ${n}. Until then, work from what is open: on Day 1, the intake and the treatment.</p></div>`;

/* ---------- the header card: the subtitle and the posture under the title, then the client and the claim at a glance.
   The chips sit on one line at 1366 and 1920 wide (js/lsh-nexus-design.js sets them nowrap): keep each one short. ---------- */
function head(){
  const c = CF.case, ls = layers();
  const facts = [
    ["Date of loss", c.dol],
    upTo(2) && ["Coverage", `${money(c.total)}: ${ls.map(l => `${l.tag} ${money(l.limit)}`).join(" → ")}`],
    ["Health Plan", c.health && c.health.carrier],
    ["Counsel", c.counsel],
    ["SOL", c.sol]
  ].filter(x => x && x[1]);
  // the posture: what the file has to prove and what it can reach, never where it ends up
  const posture = upTo(2) ? `Liability to be proven · ${money(c.total)} ${WORDS[ls.length] || ls.length}-layer stack` : "Liability to be proven";
  return `<p class="lshx-sub">Personal Injury · Motor Vehicle Collision</p>
    <p class="lshx-epi">“${E(posture)}”</p>
    <div class="cpx-head"><div class="cpx-who"><span class="cf-client-k">📌 Your Client</span><b>${E(c.client.name)}</b><span class="cpx-role">${E(c.client.role)}</span></div>
    <dl class="cpx-facts">${facts.map(([k, v]) => `<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join("")}</dl></div>`;
}

/* ---------- the dossier's pieces ---------- */
const back = () => state.cfReturn && state.cfReturn.view === "day"
  ? `<button type="button" class="btn btn-primary btn-sm cpx-back" onclick="cmCaseFlow.back()">← Back to Case Flow Day ${E(state.cfReturn.n)}</button>` : "";
// one dossier card: the pinned tab name, the serif heading, then the body
const card = (id, name, heading, body, cls = "") => `<div class="cpx-tab cpx-dossier ${cls}" data-cpx="${id}">
    <div class="cpx-card-top"><p class="lshx-eyebrow">📌 ${E(name)}</p>${back()}</div>
    <h2 class="lshx-serif">${heading}</h2>${body}</div>`;
const kv = rows => `<dl class="cpx-kv">${rows.filter(r => r && r[1]).map(([k, v]) => `<div><dt>${E(k)}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const table = (head, rows) => `<table class="cpx-tbl"><thead><tr>${head.map(h => `<th>${E(h)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(r => `<tr>${r.map((x, i) => i ? `<td>${x}</td>` : `<th scope="row">${x}</th>`).join("")}</tr>`).join("")}</tbody></table>`;
const sec = (title, body) => `<section class="cpx-sec"><h3>${title}</h3>${body}</section>`;
const ul = items => `<ul class="cpx-dots">${items.map(t => `<li>${t}</li>`).join("")}</ul>`;
const upl = () => `<p class="cpx-upl"><b>🛑 The UPL line</b> Share facts and explain the process. What the case is worth, what to do about it, or what the gap does to his claim is ${E(CF.case.counsel)}'s call.</p>`;
const ladder = () => { const c = CF.case, ls = layers(), max = Math.max(1, ...ls.map(l => l.limit));
  return `<ol class="cpx-ladder">${ls.map((l, i) => `<li><span class="cpx-o">${i + 1}</span><div class="cpx-bar" style="--w:${Math.round(l.limit / max * 100)}%"><b>${E(l.tag)} · ${money(l.limit)}</b><span>${E(l.carrier)}</span></div></li>`).join("")}</ol>
    <p class="cpx-total">Total available: <b>${money(c.total)}</b></p>`; };

/* ---------- 1 · Read This First (the old 👋 Meet John Doe): the facts of the old Meet Your Case lesson, from the case
   data (CF.case: time, scene, client.job), the one source every page reads ---------- */
function meet(){
  const c = CF.case, ls = layers();
  const pip = ls.find(l => /host/i.test(l.tag));
  const facts = [
    ["🚗", "The collision", `${E(c.dol)}${c.time ? ", " + E(c.time) : ""}${c.scene ? ", at " + E(c.scene) : ""}. Who ran the stop, which vehicles were involved and who was cited: read the Police Report, don't assume.`],
    ["👤", "Your client", `${E(c.client.name)}, born ${E(c.client.dob)}${c.client.job ? ", " + E(c.client.job) : ""}. Where he was sitting is a fact you find in the records.`],
    ["⚖️", "The team", `Lead Counsel: ${E(c.counsel)}. Case Manager: you.`],
    ["🩺", "Health", `${E(c.health ? c.health.carrier : "The Health Plan")} asserted a reimbursement right on first notice.${pip && upTo(2) ? ` ${E(shortCarrier(pip.carrier))} carries $10,000 PIP and $5,000 MedPay on the Escape.` : ""}`],
    ["⚠️", "The critical fact", `Compare the EMS Run Report's date with the first treatment record. The days between them are a ${HL("Treatment Gap")}: record the dates and, later, John Doe's own explanation. Never judge it.`],
    ["📅", "The deadline", `The statute of limitations is docketed for ${HL(E(c.sol))}. Every deadline counts from the date of loss.`]
  ];
  return card("meet", "Read This First", "Meet John Doe, your client", `<div class="cpx-cols">
    <section><p class="cpx-lead">Every lesson, activity and Learning Check in this course works this one file. Know its facts cold: who, when, which policies, and what is at risk. Then open the other eleven tabs as the course reaches them.</p>
      <ul class="cpx-list">${facts.map(([i, k, t]) => `<li><span aria-hidden="true">${i}</span><div><b>${E(k)}</b> ${t}</div></li>`).join("")}</ul></section>
    <section>${upTo(2) ? sec("🧱 Who pays, in order", `<p class="cpx-stack">${ls.map(l => `<span>${E(l.tag)} · ${money(l.limit)}</span>`).join(" → ")} = <b>${money(c.total)}</b></p>
      <p class="cpx-hint">The carriers, the claim numbers and the rules of the order are in <b>Insurance &amp; Coverage Limits</b>. His position in the vehicle decides which layers he can reach: work it out from the Police Report and the policies before you name a carrier.</p>`) : sec("🧱 Who pays, in order", `<p class="cpx-hint">The carriers and the order they pay in open on <b>Case Flow Day 2</b>, when you open the claims. On Day 1 the file is the intake and the treatment.</p>`)}
      ${sec("🧭 How to use this profile", ul(["Facts here come from the file. Anything marked <i>find it</i> is yours to find in 📁 Documents.", "Your own work, as the file moves, is in <b>Case Snapshot</b> → 📅 So Far."]))}
      ${upl()}</section></div>`, "cpx-meet");
}

/* ---------- 2 · Case Snapshot, with 📅 So Far (js/cm-case-flow.js caseTimeline, handed in as ctx.soFar) ---------- */
function snapshot(ctx){
  const c = CF.case;
  const so = ctx && typeof ctx.soFar === "function" ? ctx.soFar() : "";
  return card("now", "Case Snapshot", "The file on one card", `${kv([
    ["Case", E(c.style)], ["Type", "Personal injury · motor vehicle collision"], ["Date of loss", `${E(c.dol)}${c.time ? ", " + E(c.time) : ""}`],
    ["Client", `${E(c.client.name)} · born ${E(c.client.dob)}`], ["Lead Counsel", E(c.counsel)], ["Case Manager", "You"], ["SOL docketed", HL(E(c.sol))],
    upTo(2) && ["Coverage", `${money(c.total)} in ${WORDS[layers().length] || layers().length} layers`], ["Health Plan", c.health ? E(c.health.carrier) : ""], ["Liability", "To be proven: find it in the Police Report"], ["Critical fact", "A Treatment Gap: find its dates in the records"]
  ])}
    <section class="cpx-sec cpx-sofar"><h3>📅 So Far</h3>${so || `<p class="cpx-hint">Your case's timeline fills in as you work the file.</p>`}</section>`, "cpx-snap");
}

/* ---------- 3 · Non-Negotiables & Deadlines ---------- */
function rules(){
  const c = CF.case;
  return card("rules", "Non-Negotiables & Deadlines", "What never moves on this file", table(["", "When", "Why it matters"], [
    ["Statute of limitations", HL(`Docketed ${E(c.sol)}`), E(c.solNote || "Confirm the governing state's statute before relying on it.")],
    ["Date of loss", E(c.dol), "Every deadline on the file counts from it."],
    ["Letters of Representation", "At intake", "One to every carrier in the stack and to the Health Plan, each with its claim number."],
    ["The order of the stack", "Always", `${HL("No UM demand before the BI tender.")} BI pays first; Host UM opens once BI is exhausted; Relative UM stacks behind it.`],
    ["UM carriers' consent", "Before any BI release", `${HL("Never settle or release BI without the UM carriers' written consent:")} it can forfeit the stack.`],
    ["The Health Plan's notice", "The day it arrives", "Flag it, answer it in writing, and ask for an itemized ledger of accident-related claims."],
    ["Case Notes", "The same day", "Every contact, attempt and document logged: date, time, channel, outcome."],
    ["The UPL line", "Every conversation", `Facts and process are yours. ${HL(`Value, strategy and advice are ${E(c.counsel)}'s.`)}`]
  ]));
}

/* ---------- 4 · Why This Case Is Complex (the old 🗺 File Map: the same as js/cm-case-flow.js caseMap and coverageMap,
   the old Day 1 introduction slides, kept there: change both together; outcomes are left out, they're the course's) ---------- */
function fileMap(){
  const c = CF.case, ls = layers(), days = DAYS.filter(d => d.cf).sort((a, b) => a.cf.n - b.cf.n);
  const marks = {1: [`Loss ${c.dol} · SOL ${c.sol} docketed`, "LORs to every carrier", "Care starts: find when"],
    2: ["The gap explained", "Specials gathered and audited", "The BI demand"],
    3: ["Liens worked", "The Net Sheet, to the cent", "Disbursement and close-out"],
    4: ["When talks stall", "Mediation", "UM arbitration"],
    5: ["Suit", "Discovery & deposition", "Property damage, then close-out"]};
  const why = [
    `${HL(`Three layers, one order.`)} ${ls.map(l => l.tag).join(" → ")}: each opens only when the one before it is exhausted, and a release in the wrong order can lose the rest.`,
    "His position in the vehicle decides which layers he can reach. Prove it from the records before you name a carrier.",
    "Two different questions: who pays in the end (the stack) and who pays the bills while the claim is open (the Payer Order: PIP/MedPay → private health insurance → LOP/provider liens).",
    `${HL("A Treatment Gap")} between the collision and first care: the adjuster's first argument against value.`,
    `${c.health ? E(c.health.carrier) : "The Health Plan"} pays care now and recovers later: its lien comes out of the settlement.`
  ];
  const plan = [
    [`The stack caps the recovery at ${money(c.total)}`, "Plan the care and the records so the damages prove value through all three layers."],
    ls[0] ? [`${ls[0].tag} pays first: ${money(ls[0].limit)}`, `A tender at limits opens ${ls[1] ? ls[1].tag : "the next layer"}; UM consent to settle and the subrogation waiver come before any release.`] : null,
    c.health ? [`${c.health.carrier} pays care now, recovers later`, "Its lien comes out of the settlement, so plan the reduction early."] : null,
    ["The weak point, named on Day 1", "The gap before treatment. Document the reason now, before an adjuster uses it against value."]].filter(Boolean);
  return card("map", "Why This Case Is Complex", "Small limits, strict order, one weak point", `<div class="cpx-cols">
    <section>${ul(why)}${sec("🧭 The Strategy Plan", `<ol class="cpx-plan">${plan.map(([h, t]) => `<li><b>${E(h)}</b><span>${E(t)}</span></li>`).join("")}</ol>`)}</section>
    <section>${sec("🗺 The life of the file", `<ol class="cpx-track">${days.map(d => `<li><span class="cpx-n">${d.cf.n}</span><b>${E(String(d.title).replace(/^Case Flow Day \d+ · /, ""))}</b><ul>${(marks[d.cf.n] || []).map(m => `<li>${E(m)}</li>`).join("")}</ul></li>`).join("")}</ol>`)}</section></div>`, "cpx-map");
}

/* ---------- 5 · Parties & Counsel Directory ---------- */
function parties(){
  const c = CF.case, ls = layers(), cl = c.client;
  const byTag = t => ls.find(l => l.tag === t) || {};
  const rows = [
    ["Client / Plaintiff", `<b>${E(cl.name)}</b>`, `Born ${E(cl.dob)}${cl.job ? " · " + E(cl.job) : ""} · ${E(cl.address)} · ${E(cl.phone)} · ${E(cl.email)}`],
    ["Defendant", "<b>Robert Smith</b>", `The other driver. His liability carrier, ${E(byTag("BI").carrier || "the BI carrier")}, pays first. What he did at the stop: find it in the Police Report.`],
    ["Lead Counsel", `<b>${E(c.counsel)}</b>`, "Approves all strategy, demands, filings, lien compromises and settlement authority."],
    ["Case Manager", "<b>You</b>", "You own the file's day-to-day movement: the facts, the documents, the deadlines, the contacts."],
    ["Host driver", "Find the name in the Police Report", `The driver of the vehicle John Doe was in. That vehicle's policy is the ${E(byTag("HOST UM").tag || "Host UM")} layer.`],
    ["Resident relative", "Find the name in the file", `A relative John Doe lives with. That policy is the ${E(byTag("REL UM").tag || "Relative UM")} layer.`]
  ].concat(ls.map(l => [`${E(l.tag)} adjuster`, `<b>${E(l.adjuster)}</b>`, `${E(l.carrier)} · claim ${E(l.claim)}`]))
   .concat(c.health ? [["Health Plan", `<b>${E(c.health.carrier)}</b>`, `Member ${E(c.health.memberId)} · group ${E(c.health.group)}`]] : []);
  return card("parties", "Parties & Counsel Directory", "Who's who on the file", table(["Role", "Name", "What to know"], rows));
}

/* ---------- 6 · Standing Case Instructions ---------- */
function standing(){
  const c = CF.case;
  return card("standing", "Standing Case Instructions", "How this file is worked, every day", `<div class="cpx-cols">
    <section><ol class="cpx-steps">
      <li><b>Work from the documents.</b> Every fact you enter has a source; note where it came from.</li>
      <li><b>Log every contact the same day</b> in Case Notes: date, time, channel and outcome, answered or not.</li>
      <li><b>Can't reach John Doe?</b> Run the No Contact Protocol: three phone attempts on three different days, then the written warnings, then the emergency contact, ${HL("sharing no case details")}.</li>
      <li><b>Confirm every limit in writing</b> (the Declaration Page). A limit given on a call is a lead, not a fact.</li>
    </ol></section>
    <section><ol class="cpx-steps" start="5">
      <li><b>Keep each claim number</b> on every letter and note to that carrier.</li>
      <li><b>Track both ledgers</b>: what each provider billed and what each payer paid.</li>
      <li><b>Ask about the gap with open questions</b>, record his own words, and never judge it.</li>
      <li><b>Route it to ${E(c.counsel)}</b>: value, strategy, settlement authority, lien compromises and filings.</li>
    </ol></section></div>`);
}

/* ---------- 7 · Liability & Facts Summary ---------- */
function liability(){
  const c = CF.case, bi = layers()[0];
  return card("facts", "Liability & Facts Summary", "What happened, and what you still have to prove", `<div class="cpx-cols">
    <section>${kv([
      ["When", `${E(c.dol)}${c.time ? ", " + E(c.time) : ""}`], ["Where", c.scene ? E(c.scene.replace(/^the /, "The ")) : ""],
      ["Defendant", "Robert Smith"], ["His carrier", bi ? `${E(bi.carrier)} (${E(bi.tag)} · ${money(bi.limit)})` : ""],
      ["Liability", HL("To be proven, from the records")], ["Your client", `${E(c.client.name)}: where he sat is in the records`]
    ])}<p class="cpx-hint">Write the facts as the documents give them. Never fill a gap in the story from memory or assumption.</p></section>
    <section>${table(["The question", "Where you find it"], [
      ["Who ran the stop?", "The Police Report"], ["Who was cited?", "The Police Report"], ["Which vehicles, and how they struck", "The Police Report"],
      ["Where did John Doe sit?", "The Police Report and the EMS Run Report"], ["Was he hurt at the scene?", "The EMS Run Report"],
      ["Witnesses or video?", "The Police Report and the intake interview: ask in writing that any video is preserved"]])}</section></div>`);
}

/* ---------- 8 · Injuries & Treatment Timeline: every step's date is found in a record, not given here ---------- */
function treatment(){
  const c = CF.case;
  const find = "<i>Find it</i>";
  return card("treat", "Injuries & Treatment Timeline", "From the collision to maximum medical improvement", `${table(["Step", "Date", "Where it's recorded", "What you record"], [
    ["The collision", E(c.dol), "The Police Report", "Date, time, place"],
    ["At the scene", find, "The EMS Run Report", "His complaint, and whether he went to hospital"],
    ["First treatment", find, "The first treatment record", `The date: the days since the collision are the ${HL("Treatment Gap")}`],
    ["The diagnosis", find, "Imaging and the specialist's records", "The injury, in the provider's words"],
    ["The course of care", find, "Each provider's visit records", "Visits kept and missed, and any break in care"],
    ["MMI and future care", find, "The treating physician", "Released or not, and the care still to come"]
  ])}<p class="cpx-upl"><b>⚠️ The gap and any break in care</b> Record the dates first, then John Doe's own explanation, with the documents that back it. Never judge it, and never say what it does to his claim.</p>`);
}

/* ---------- 9 · Insurance & Coverage Limits: Who Pays, in Order ---------- */
function insurance(){
  const c = CF.case, ls = layers(), pip = ls.find(l => /host/i.test(l.tag));
  return card("insure", "Insurance & Coverage Limits", "Who pays, in order", `<div class="cpx-cols">
    <section>${ladder()}${table(["Layer", "Carrier · claim", "Adjuster", "When it pays"], ls.map(l => [`${E(l.tag)} · ${money(l.limit)}`, `${E(l.carrier)} · ${E(l.claim)}`, E(l.adjuster), E(l.note)]))}</section>
    <section>${sec("🩺 Paying the bills while the claim is open", ul([
      pip ? `${E(shortCarrier(pip.carrier))} carries ${HL("$10,000 PIP")} and $5,000 MedPay on the Escape.` : "",
      c.health ? `${E(c.health.carrier)} · member ${E(c.health.memberId)} · group ${E(c.health.group)}: ${E(String(c.health.subro || "").toLowerCase())}.` : "",
      "The Payer Order: PIP/MedPay → private health insurance → LOP/provider liens. It is a different question from the stack."
    ].filter(Boolean)))}
      <p class="cpx-hint">His position in the vehicle decides which layers he can reach. Work it out from the Police Report and the policies before you name a carrier.</p>${upl()}</section></div>`);
}

/* ---------- 10 · Damages & Liens Breakdown: what proves each part; totals and reductions are the course's ---------- */
function damages(){
  const c = CF.case;
  return card("damages", "Damages & Liens Breakdown", "What you'll document, and who gets paid back", `<div class="cpx-cols">
    <section>${sec("💵 Damages", table(["Part", "What proves it"], [
      ["Medical specials", "Every provider's itemized bill. Audit each line (dates, codes, duplicates) before it goes in a demand."],
      ["Lost wages", "The employer's wage and attendance verification, each missed shift tied to a record."],
      ["Out of pocket", "Receipts: prescriptions, supplies, travel to care."],
      ["Future care", "The treating physician's narrative."],
      ["Pain and suffering", `Documented in his own words and the records. What it is worth is ${E(c.counsel)}'s call.`]]))}</section>
    <section>${sec("🧾 Liens and payers", table(["Who", "What to do"], [
      [c.health ? E(c.health.carrier) : "The Health Plan", `${HL("Reimbursement right asserted on first notice.")} Ask for an itemized ledger and check that every line is the collision's.`],
      ["PIP / MedPay", "Ask the carrier in writing whether it claims any reimbursement."],
      ["Providers under an LOP", "Their balance is paid from the settlement: keep their bills current."]]))}
      <p class="cpx-hint">The totals, the reductions and the Net Sheet are yours to build as the course goes. ${HL(`Any lien compromise is ${E(c.counsel)}'s authority.`)}</p></section></div>`);
}

/* ---------- 11 · Key Documents & Evidence ---------- */
function documents(){
  return card("docs", "Key Documents & Evidence", "What's in the file, and what to find in it", `${table(["Document", "What to find in it"], [
    ["Police Report", "Who ran the stop, who was cited, the vehicles, where John Doe sat, any witness"],
    ["EMS Run Report", "The date, his complaint at the scene, whether he went to hospital"],
    ["First treatment record", "The date of first care: the end of the Treatment Gap"],
    ["Medical records and itemized bills", "The diagnosis, every visit, every charge, any break in care"],
    ["Declaration Pages", "Each layer's limit, in writing"],
    ["The Health Plan's notice and ledger", "What it paid, and which lines are the collision's"],
    ["Employer's wage verification", "The rate, the shifts missed, the records behind each one"],
    ["Intake set: retainer, HIPAA authorization, PIP application", "What John Doe signed, and when"]
  ])}<p class="cpx-go"><button type="button" class="btn btn-primary btn-sm" onclick="goto('casedocs')">📁 Open the Documents</button> Every document above is in 📁 Documents as the course reaches it.</p>`);
}

/* ---------- 12 · Quick Reference: Do's and Don'ts ---------- */
function dosDonts(){
  const c = CF.case;
  return card("dos", "Quick Reference: Do's and Don'ts", "The rules on one card", `<div class="cpx-cols">
    <section class="cpx-do">${sec("✅ Do", ul([
      "Read the Police Report before you describe the collision",
      "Docket the SOL and count every deadline from the date of loss",
      "Send an LOR to every carrier and the Health Plan",
      "Confirm every limit in writing",
      "Log every contact in Case Notes the same day",
      "Record the gap's dates, then his explanation",
      `Send value and strategy questions to ${E(c.counsel)}`]))}</section>
    <section class="cpx-dont">${sec("⛔ Don't", ul([
      "Assume where John Doe sat, or who was at fault",
      "Send a UM demand before the BI tender",
      "Settle or release BI without the UM carriers' written consent",
      "Promise a client or a provider an amount or a date",
      "Judge the gap, or say what it does to his claim",
      "Share case details with anyone not on the file",
      "Tell John Doe what his case is worth"]))}</section></div>`);
}

// the dossier's twelve tabs, in its two rows; labels are plain text (the design pins the open one)
const TABS = [
    {id: "meet", label: "Read This First", title: "Read This First: meet John Doe, your client, the collision, who pays and the critical fact", html: meet},
    {id: "now", label: "Case Snapshot", title: "Case Snapshot: the file on one card, and 📅 So Far, your case as you've worked it", html: snapshot},
    {id: "rules", label: "Non-Negotiables & Deadlines", title: "The deadlines and the rules that never move", html: rules},
    {id: "map", label: "Why This Case Is Complex", title: "Why this case is complex: the stack, the gap, the file's life across the five days and the strategy", html: fileMap},
    {id: "parties", label: "Parties & Counsel Directory", title: "Who's who: the parties, counsel, the adjusters and the Health Plan", html: parties},
    {id: "standing", label: "Standing Case Instructions", title: "How this file is worked, every day", html: standing},
    {id: "facts", label: "Liability & Facts Summary", title: "What happened, and what you still have to prove", html: liability},
    {id: "treat", label: "Injuries & Treatment Timeline", title: "From the collision to MMI: what to find, and where", html: treatment},
    {id: "insure", label: "Insurance & Coverage Limits", title: "Who pays, in order: the stack, PIP/MedPay and the Health Plan", html: insurance},
    {id: "damages", label: "Damages & Liens Breakdown", title: "What you'll document, and who gets paid back", html: damages},
    {id: "docs", label: "Key Documents & Evidence", title: "The documents in the file, and what to find in each", html: documents},
    {id: "dos", label: "Quick Reference: Do's and Don'ts", title: "The rules on one card", html: dosDonts}
];
// each tab as the trainee's day has it: open, or 🔒 with the day that opens it (read at render time)
window.cmCaseFlow.profileExt = {
  head,
  get tabs(){ return TABS.map(t => { const n = TAB_DAY[t.id] || 1; if(upTo(n)) return t;
    return Object.assign({}, t, {label: "🔒 " + t.label, title: `${t.label}: opens on Case Flow Day ${n}`, html: () => locked(t.id, t.label, n)}); }); },
  dayIn, tabDay: id => TAB_DAY[id] || 1
};

/* the card's text at the largest size that still fits the screen (16px down to 13px); where even 13px won't fit (a laptop:
   the hero and the two rows of tabs leave the card little room), the card takes its full height at 16px and the page
   scrolls, rather than a small box scrolling inside it */
function fitTab(again){
  const t = document.querySelector(".cf-file-page .cpx-tab"); if(!t) return;
  // and again once the page around it has settled (the one-screen fit sizes it a frame later)
  if(!again){ requestAnimationFrame(() => fitTab(true)); clearTimeout(state.cpxFitLate); state.cpxFitLate = setTimeout(() => fitTab(true), 200); }
  t.classList.remove("cpx-grow");
  let f = 16; t.style.fontSize = f + "px";
  while(t.scrollHeight > t.clientHeight + 1 && f > 13){ f -= 0.5; t.style.fontSize = f + "px"; }
  if(t.scrollHeight > t.clientHeight + 1){ t.classList.add("cpx-grow"); t.style.fontSize = "16px"; }
  // whenever the room it has changes (the page's one-screen fit, a window resize), once more; not for its own changes
  t.__cpxH = t.clientHeight;
  if(window.ResizeObserver && !t.__cpxRO){ t.__cpxRO = new ResizeObserver(() => { if(Math.abs(t.clientHeight - t.__cpxH) > 1) fitTab(true); }); t.__cpxRO.observe(t); }
}
if(typeof window.afterRender === "function"){
  const __after = window.afterRender;
  window.afterRender = function(){ const r = __after.apply(this, arguments); try{ fitTab(); }catch(e){} return r; };
}
window.addEventListener("resize", () => { clearTimeout(state.cpxFitT); state.cpxFitT = setTimeout(() => { try{ fitTab(true); }catch(e){} }, 120); });

/* Open the Case Profile on Meet John Doe, with the way back to the slide the trainee left */
window.cmCaseFlow.meetJohnDoe = function(){
  const d = cfDayOf(state.dayId);
  if(d && state.view === "day") state.cfReturn = {dayId: d.id, n: d.cf.n, slide: typeof state.lessonSlide === "number" ? state.lessonSlide : null, view: "day"};
  state.cfFileTab = "meet";
  if(typeof goto === "function") goto("clientprofile");
  window.scrollTo(0, 0);
};

/* ---------- Day 1: the slide that sends the trainee to Meet John Doe (js/cm-day-loop.js puts it first, before the lessons) ---------- */
const TYPE = "meetJohnDoe";
if(typeof buildDaySlides === "function"){
  const __build = buildDaySlides;
  buildDaySlides = function(d){
    const s = __build.apply(this, arguments);
    if(!d || !d.cf || d.cf.n !== 1 || s.some(sl => sl.type === TYPE)) return s;
    // right after the day's last lesson: before the Practice Lab (or, without one, after the last lesson slide)
    let at = s.findIndex(sl => sl.type === "practiceLab");
    if(at < 0){ s.forEach((sl, k) => { if(sl.type === "topic" && d.lessons[sl.lessonIndex] && d.lessons[sl.lessonIndex].cf.block.kind === "lesson") at = k + 1; }); }
    if(at > 0) s.splice(at, 0, {type: TYPE});
    return s;
  };
}
function meetSlide(d){
  const c = CF.case;
  return `<div class="topic-separator cfx-sepline">CASE FLOW DAY ${d.cf.n} &middot; MEET JOHN DOE</div>
    <div class="card lesson-card cf-card cfx cfx-deck cpx-slide">
      <div class="cfx-deck-head"><h2 class="cfx-deck-title">👋 Meet John Doe</h2></div>
      <div class="cfx-ribbon"><span>First, before the lessons: meet your client on his Case Profile</span></div>
      <div class="cfx-body"><div class="cfx-sheet">
        <p class="cpx-s-lead">Before jumping into today's lessons, meet your client, <b>${E(c.client.name)}</b>, over on his Case Profile (<b>${E(c.style)}</b>). Everything you learn today will build on his file, and by the end—during today's Skill Building—you'll actually open his Intake inside the CMS.</p>
        <ul class="cpx-s-list">
          <li><span aria-hidden="true">🚗</span>What happened, and where to check it</li>
          <li><span aria-hidden="true">🧱</span>Who pays, and in what order: ${money(c.total)}</li>
          <li><span aria-hidden="true">⚠️</span>The critical fact to find in the records</li>
        </ul>
        <div class="cpx-s-go"><button type="button" class="btn btn-primary cpx-s-btn" onclick="cmCaseFlow.meetJohnDoe()">📇 Open the Case Profile: Meet John Doe</button>
          <span>Then “← Back to Case Flow Day ${d.cf.n}” brings you back here.</span></div>
      </div></div>
    </div>`;
}
if(typeof renderDaySlideContent === "function"){
  const __content = renderDaySlideContent;
  renderDaySlideContent = function(d, slide){ return slide && slide.type === TYPE && d && d.cf ? meetSlide(d) : __content.apply(this, arguments); };
}
if(typeof daySlideTitle === "function"){
  const __title = daySlideTitle;
  daySlideTitle = function(d, slide){ return slide && slide.type === TYPE && d && d.cf ? "Meet John Doe: the Case Profile" : __title.apply(this, arguments); };
}
if(typeof presenterCues === "function"){   // Presenter view: what to do on the slide
  const __cues = presenterCues;
  presenterCues = function(d, slide){
    if(!(slide && slide.type === TYPE && d && d.cf)) return __cues.apply(this, arguments);
    return `<h3>Meet John Doe</h3><div class="pn"><div class="script-block"><div class="script-head"><span>🗒 Talking points</span></div>
      <p class="script-say script-pt">• Before the lessons: meet the client, on his Case Profile, not on a slide</p>
      <p class="script-say script-pt">• Open 📇 Case Profile → Read This First on the shared screen and walk it: the collision, the team, who pays in order, the critical fact</p>
      <p class="script-say script-pt">• Say the stack out loud in order, twice: BI, Host UM, Relative UM</p>
      <p class="script-say script-pt">• Where he sat, who ran the stop and the gap's dates: they find them in the documents, at the Intake (today's Skill Building, after the lessons)</p>
      <p class="script-say script-ask">Which fact on his profile would you want confirmed by a document before your first call, and why?</p></div></div>`;
  };
}

/* ---------- the look ---------- */
if(!document.getElementById("cpx-css")){
  const st = document.createElement("style"); st.id = "cpx-css";
  st.textContent = `
.cf-file-hero .cpx-head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;margin:8px 0 2px;}
.cpx-who{display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap;}
.cpx-who b{font:700 22px 'Fraunces',Georgia,serif;color:#fff;}
.cpx-who .cpx-role{color:#C9CFE0;font:600 13px var(--font-ui,'Inter',sans-serif);}
.cpx-facts{display:flex;flex-wrap:wrap;gap:6px;margin:0;}
/* on the trainer's fact tabs the columns carry the facts: the header's chips would only push them off a laptop screen */
.cf-file-page:has(.cf-file-cols) .cpx-facts{display:none;}
.cpx-facts > div{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);border-radius:10px;padding:3px 10px;}
.cpx-facts dt{font:700 10.5px 'IBM Plex Mono',monospace;letter-spacing:.06em;text-transform:uppercase;color:#F4B77A;}
.cpx-facts dd{margin:0;font:700 13.5px/1.3 var(--font-ui,'Inter',sans-serif);color:#fff;}
/* full width: the Case Profile uses the whole screen, not the 1400px column of the other pages */
#app > main:has(> .cf-file-page){max-width:none;padding-left:clamp(20px,2.2vw,48px);padding-right:clamp(20px,2.2vw,48px);}
.cf-file-page .cpx-tab{flex:1 1 auto;min-height:0;overflow:auto;display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:14px;font-size:16px;
  padding:12px 16px;border:1px solid #D7DCE7;border-radius:12px;background:rgba(255,255,255,.75);}
/* the dossier card: the pinned tab name, the serif heading, then its body (key-value rows, tables, two columns) */
.cf-file-page .cpx-tab.cpx-dossier{display:block;}
.cf-file-page .cpx-tab.cpx-grow{flex:0 0 auto;overflow:visible;}
.cpx-card-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.cpx-dossier > h2.lshx-serif{margin:.15em 0 .5em;font-size:1.25em;line-height:1.25;}
.cpx-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px 22px;align-items:start;}
.cpx-cols > section{min-width:0;}
.cpx-sec{margin:0 0 .6em;}
.cpx-sec > h3{margin:0 0 .35em;font:800 1em var(--font-ui,'Inter',sans-serif);color:#1E2340;}
.cpx-dossier p, .cpx-dossier li, .cpx-dossier td, .cpx-dossier th, .cpx-dossier dd{line-height:1.42 !important;}
.cpx-kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:0 0 .6em;}
.cpx-cols .cpx-kv{grid-template-columns:repeat(2,minmax(0,1fr));}
.cpx-kv > div{border:1px solid #E2E8F0;border-left:3px solid #DB8437;border-radius:8px;padding:.3em .6em;background:#F8FAFC;min-width:0;}
.cpx-kv dt{font:800 .72em var(--font-ui,'Inter',sans-serif);letter-spacing:.06em;text-transform:uppercase;color:#64748B;}
.cpx-kv dd{margin:0;font-weight:700;color:#1E2340;overflow-wrap:anywhere;}
.cpx-tbl{width:100%;border-collapse:collapse;margin:0 0 .5em;font-size:.95em;}
.cpx-tbl th, .cpx-tbl td{text-align:left;vertical-align:top;padding:.3em .55em;border-bottom:1px solid #E2E8F0;color:#1E293B;}
.cpx-tbl thead th{font:800 .78em var(--font-ui,'Inter',sans-serif);letter-spacing:.06em;text-transform:uppercase;color:#64748B;border-bottom:2px solid #CBD5E1;}
.cpx-tbl tbody th{font-weight:700;color:#1E2340;white-space:normal;}
.cpx-tbl tbody tr:nth-child(even){background:#F8FAFC;}
.cpx-dots{margin:0 0 .5em;padding-left:1.15em;display:flex;flex-direction:column;gap:.3em;}
.cpx-steps{margin:0;padding-left:1.4em;display:flex;flex-direction:column;gap:.45em;}
.cpx-stack{margin:0 0 .4em;font-weight:700;color:#1E2340;} .cpx-stack span{white-space:nowrap;}
.cpx-go{margin:.3em 0 0;display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-weight:600;}
.cpx-do .cpx-sec > h3{color:#15803D;} .cpx-dont .cpx-sec > h3{color:#B42318;}
.cpx-sofar{margin:.2em 0 0;} .cpx-sofar .cf-timeline{margin:0;} .cpx-sofar .cf-timeline > h3{display:none;}
.cpx-sofar .cf-timeline p, .cpx-sofar .cf-timeline .cf-note{color:#D7DDEA;}
.cpx-dossier .cpx-hint{margin:0 0 .5em;}
.cpx-back{font-size:13px !important;}
.cpx-lead{margin:0 0 .55em;font-weight:600;color:#2B3147;line-height:1.45;}
.cpx-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:.45em;}
.cpx-list li{display:flex;gap:.6em;align-items:flex-start;line-height:1.4;color:#1E2340;}
.cpx-list li > span{flex:0 0 auto;}
.cpx-list b{color:#1E2340;}
.cpx-ladder{list-style:none;margin:0 0 .5em;padding:0;display:flex;flex-direction:column;gap:.45em;}
.cpx-ladder li{display:flex;align-items:center;gap:.6em;}
.cpx-o{flex:0 0 auto;width:1.7em;height:1.7em;border-radius:50%;background:#DB8437;color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;}
.cpx-bar{flex:1 1 auto;min-width:0;position:relative;padding:.35em .7em;border-radius:8px;background:#EEF0F5;overflow:hidden;}
.cpx-bar::before{content:"";position:absolute;inset:0 auto 0 0;width:var(--w);background:linear-gradient(90deg,#1E2340,#3A4170);opacity:.14;}
.cpx-bar b{position:relative;display:block;color:#1E2340;}
.cpx-bar span{position:relative;font-size:.88em;color:#4A5068;font-weight:600;}
.cpx-total{margin:0 0 .5em;font-weight:600;color:#2B3147;} .cpx-total b{color:#A4470F;font-size:1.15em;}
.cpx-hint{margin:0 0 .6em;line-height:1.4;color:#2B3147;}
.cpx-upl{margin:0;padding:.55em .8em;border-left:4px solid #DB8437;background:#FFF6EC;border-radius:6px;line-height:1.4;color:#1E2340;}
.cpx-upl b{display:block;color:#A4470F;}
.cpx-track{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;}
.cpx-map .cpx-track{grid-template-columns:1fr;gap:5px;} .cpx-map .cpx-track > li{padding:.3em .6em;border-top-width:1px;border-left:4px solid #1E2340;} .cpx-map .cpx-track > li > b{display:inline;margin:0 0 0 .4em;} .cpx-map .cpx-track ul{list-style:none;display:flex;flex-wrap:wrap;gap:0 .5em;margin:.15em 0 0;padding:0;}
.cpx-map .cpx-track ul li{display:inline;} .cpx-map .cpx-track ul li + li::before{content:"· " !important;display:inline !important;position:static !important;color:#DB8437;}
.cpx-track > li{border:1px solid #D7DCE7;border-top:4px solid #1E2340;border-radius:10px;padding:.5em .6em;background:#fff;}
.cpx-track > li > b{display:block;color:#1E2340;line-height:1.3;margin:.2em 0 .3em;}
.cpx-track ul{margin:0;padding-left:1.1em;font-size:.9em;color:#2B3147;line-height:1.35;}
.cpx-n{display:inline-flex;width:1.6em;height:1.6em;border-radius:50%;background:#DB8437;color:#fff;font-weight:800;align-items:center;justify-content:center;}
.cpx-plan{margin:0;padding-left:1.3em;display:flex;flex-direction:column;gap:.5em;line-height:1.4;color:#2B3147;}
.cpx-plan b{display:block;color:#1E2340;}
@media (max-width: 900px){ .cpx-cols{grid-template-columns:1fr;} .cpx-kv{grid-template-columns:1fr 1fr;} .cpx-track{grid-template-columns:1fr 1fr;} }
@media (max-width: 520px){ .cpx-kv, .cpx-cols .cpx-kv{grid-template-columns:1fr;} .cpx-tbl{font-size:.88em;} }
/* the Day 1 slide that sends the trainee to Meet John Doe */
.cpx-slide .cfx-sheet{text-align:left;display:flex;flex-direction:column;gap:clamp(12px,2.2vh,22px);}
.cpx-s-lead{margin:0;font:700 clamp(20px,3vh,28px)/1.45 'Inter',sans-serif;color:#1E2340;}
.cpx-s-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;}
.cpx-s-list li{display:flex;gap:10px;align-items:flex-start;border:1.5px solid #DDE1EA;border-left:5px solid #DB8437;background:#fff;border-radius:10px;padding:12px 14px;font:700 clamp(17px,2.4vh,22px)/1.35 'Inter',sans-serif;color:#1E2340;}
.cpx-s-list li::before, .cpx-list li::before, .cpx-ladder li::before, .cpx-track > li::before{content:none !important;display:none !important;}
.cpx-s-go{display:flex;align-items:center;gap:16px;flex-wrap:wrap;}
.cpx-s-go .cpx-s-btn{font:800 clamp(18px,2.6vh,24px) 'Inter',sans-serif;padding:14px 26px;background:linear-gradient(135deg,#2A3160 0%,#1E2340 55%,#161A33 100%) !important;border:2px solid #DB8437 !important;color:#fff !important;
  position:relative;isolation:isolate;overflow:hidden;box-shadow:0 10px 22px -12px rgba(30,35,64,.8) !important;}
/* the navy button's grid: thin lines that run from orange into white (the gradient seen through a grid-shaped mask) */
.cpx-s-go .cpx-s-btn::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;opacity:.55;background:linear-gradient(90deg,#DB8437 0%,#F3B77F 45%,#fff 100%);
  -webkit-mask:repeating-linear-gradient(90deg,#000 0 1px,transparent 1px 18px),repeating-linear-gradient(0deg,#000 0 1px,transparent 1px 18px);
  mask:repeating-linear-gradient(90deg,#000 0 1px,transparent 1px 18px),repeating-linear-gradient(0deg,#000 0 1px,transparent 1px 18px);}
.cpx-s-go .cpx-s-btn:hover{background:linear-gradient(135deg,#353D75 0%,#262C52 55%,#1E2340 100%) !important;}
.cpx-s-go span{font:700 17px 'Inter',sans-serif;color:#4A5068;}`;
  document.head.appendChild(st);
}
})();
