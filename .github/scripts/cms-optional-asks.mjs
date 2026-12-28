// @check node — 🗂 Fewer tasks asked: no Case Flow activity's Your Task, output, checkpoints, rubric or slide copy demands a CaseWorX entry that is only an optional (5-point) CMS Case File item; an optional extra is at most an "If time allows" line, and the core asks stay
// The owner: "let's go easy on the case files, trainees find it hard to comply in a timely manner" — "Core items only"
// (worker-cms-file.js counts the 10-point items alone; .github/scripts/cms-core-items.mjs) and "Fewer tasks asked": each
// activity demands only what the core items and its own deliverable need. The keyword map below is the one the trim was
// made from: each rule names the optional RUBRIC items it stands for and how an activity's text asks for them.
// Checks, over every activity of CM_CASE_FLOW.sequence (its act.prompt, act.output, act.checkpoints, rubric rows and its
// slide's steps, checks and deliver, js/cm-case-flow-slides.js):
// 1. every item a rule names is a RUBRIC item and optional (a 5-point item): a rule for an item that became core is stale;
// 2. no text demands such an entry, once any "If time allows …" part (to the end of its sentence or bracket) is set aside;
// 3. the core asks are still there: the SOL docketed and the passenger on Day 1, the coverage limits in CMS → Insurance on
//    Day 2, the BI demand's deadline docketed, the arbitration's ADR entry, the deposition in the CMS on Day 5.
// Usage: node .github/scripts/cms-optional-asks.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const ROOT = process.cwd(), failures = []; const fail = (m) => failures.push(m);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ctx = { window: {} }; vm.createContext(ctx);
for (const f of ['js/cm-case-flow-data.js', 'js/cm-case-flow-slides.js']) vm.runInContext(read(f), ctx, { filename: f });
const CF = ctx.window.CM_CASE_FLOW, SL = ctx.window.CM_CF_SLIDES || {};
const blocks = {}; CF.days.forEach((d) => d.modules.forEach((m) => m.blocks.forEach((b) => { blocks[b.id] = b; })));

// ---------- the RUBRIC: id → points ----------
const PTS = {}; for (const m of read('worker-cms-file.js').matchAll(/\bit\("([a-z0-9-]+)", \d, "[a-z]+", "[^"]*", (\d+),/g)) PTS[m[1]] = +m[2];
if (Object.keys(PTS).length < 100) fail(`only ${Object.keys(PTS).length} RUBRIC items read from worker-cms-file.js`);

// ---------- the keyword map: optional items → how a text demands them ----------
const sentenceWith = (where, what) => (t) => t.replace(/\([^)]*\)/g, '').split(/(?<=[.;])\s+/).some((s) => where.test(s) && what.test(s));
const RULES = [
  { items: ['d1-smith', 'd1-alvarez', 'd1-margaret', 'd1-witness'], what: 'the six parties mapped in Parties Involved', re: /\b(all )?six (roles|people|parties)\b/i },
  { items: ['d1-retainer'], what: 'the retainer logged with its signing date', re: /\blog (the )?retainer\b|\bretainer logged\b|\bretainer's signing date\b/i },
  { items: ['d1-corrections'], what: 'a correction note routed to Atty. Thorne', re: /what you corrected|\bcorrection note\b|\bcorrections? (noted|summari[sz]ed) to Atty\. Thorne/i },
  { items: ['d1-adverse'], what: 'the adjuster email / every contact logged in the CMS', re: /\blog (that|the) email\b|\bevery contact logged\b|\blog every contact\b|\bcontact logged with date\b/i },
  { items: ['d1-ack'], what: 'the acknowledgement checks calendared', re: /\bcalendar (a |the )?(arrival )?checks?\b|\bcalendar the acknowledg\w*|\bfollow-ups? (calendared|on the calendar)\b|\backnowledg\w* follow-ups? on the calendar/i },
  { items: ['d2-verified'], what: "each carrier's written answer logged in Case Notes", re: /\bwritten answer arrives, log\b|\b(each|every) (carrier's )?(written answer|reply)\b[^.;]{0,30}\blogged\b|\breplies logged\b|\blog each (one|reply)\b[^.;]{0,30}\b(with its date|in Case Notes)\b/i },
  { items: ['d2-bi-claim', 'd2-hum-claim', 'd2-rum-claim', 'd2-bi-card', 'd2-hum-card', 'd2-rum-card', 'd2-verified'], what: 'claim numbers, policy numbers, adjusters or verification dates in CMS → Insurance',
    test: sentenceWith(/CMS → Insurance|Insurance tab/i, /\bclaim (and policy )?numbers?\b|\bpolicy numbers?\b|\badjusters?\b|\bverification dat\w*|\bverif\w* dated\b|\beach verified\b/i) },
  { items: ['d1-lien-rsr'], what: 'the LOP register entry (CMS → Liens → Outstanding Case Liens)', re: /\bLOP register\b|\bregister entry\b|\bOutstanding Case Liens\b/i },
  { items: ['d1-rental'], what: "the rental's end calendared", re: /\bcalendar\w*\b[^.;]{0,40}\brental\b|\brental\b[^.;]{0,80}\bcalendar\w*/i },
  { items: ['d4-phase'], what: 'the case status set', re: /\bthe case status\b|\bstatus matching the route\b/i },
  { items: ['d5-testcall'], what: 'the test call logged in the CMS', re: /\b(log|logged|calendar|calendared|enter|entered|add|added)\b[^.;]{0,50}\btest call\b|\btest call on the calendar\b/i },
];
for (const r of RULES) for (const id of r.items) {
  if (!(id in PTS)) fail(`the keyword map names ${id}, which is no RUBRIC item in worker-cms-file.js`);
  else if (PTS[id] >= 10) fail(`the keyword map names ${id} (${r.what}), but it is a core item now (${PTS[id]} points): take it out of the map`);
}

// ---------- what each activity asks ----------
const ASIDE = /\bif time allows\b[^.)]*/gi;   // an "If time allows" extra, to the end of its sentence or bracket
const plain = (t) => String(t || '').replace(/\*\*/g, '').replace(ASIDE, '');
const acts = [];
CF.sequence.forEach((d) => (d.phases || []).forEach((p) => (p.blocks || []).forEach((id) => { if (blocks[id] && blocks[id].kind === 'activity') acts.push([d.n, id]); })));
if (acts.length < 25) fail(`only ${acts.length} activities found in the sequence`);
const textsOf = (b) => { const a = b.act || {}, s = SL[b.id] || {}, rows = [].concat((b.rubric || {}).ai || [], (b.rubric || {}).trainer || []);
  return [['Your Task', [a.prompt]], ['output', [a.output]], ['checkpoint', a.checkpoints || []], ['rubric', rows.map((r) => `${r[0]}: ${r[2]}`)],
    ['slide step', s.steps || []], ['slide check', s.checks || []], ['slide deliver', [s.deliver]]]; };
let scanned = 0;
for (const [n, id] of acts) for (const [where, list] of textsOf(blocks[id])) list.forEach((raw, i) => {
  if (!raw) return; scanned++; const t = plain(raw);
  for (const r of RULES) if (r.re ? r.re.test(t) : r.test(t))
    fail(`Day ${n} ${id} ${where}${list.length > 1 ? ' ' + (i + 1) : ''} demands ${r.what} (optional: ${r.items.join(', ')}); make it "If time allows: …" or take it out: "${String(raw).slice(0, 160)}"`);
});

// ---------- the core asks stay ----------
const all = (id) => textsOf(blocks[id]).flatMap(([, l]) => l).map(plain).join(' \n ');
const CORE = [
  ['d1m1-open', /Docket the SOL \(02\/06\/2028\) with reminders/, 'the SOL docketed with reminders (d1-sol, d1-sol-cal)'],
  ['d1m1-open', /front-seat passenger, not the driver/, 'John Doe recorded as the passenger (d1-position)'],
  ['d2m4-a2', /CMS → Insurance[^.]*\blimit\b|Keystone Mutual \$10,000, Harbor Point \$20,000, Cardinal State Mutual \$10,000/, 'the three layers with their limits in CMS → Insurance (d2-bi, d2-hum, d2-rum)'],
  ['d2m4-a2', /PIP \$10,000 and MedPay \$5,000 outside the stack/, 'PIP and MedPay outside the stack (d2-pip, d2-medpay)'],
  ['d3m1-a1', /docketed 08\/21\/2026/, 'the BI demand deadline docketed (d2-tld)'],
  ['d4m2-a3', /ADR Type UM \/ UIM arbitration/, "the arbitration's ADR entry (d4-arb)"],
  ['d5m3-a1', /deposition/, "John's deposition in the CMS (d5-depo)"],
];
for (const [id, re, what] of CORE) if (!blocks[id] || !re.test(all(id))) fail(`${id} should still ask for ${what}`);

if (failures.length) { failures.forEach((f) => console.error('✗ ' + f)); process.exit(1); }
console.log(`✓ ${acts.length} activities, ${scanned} texts: none demands an entry that is only an optional CMS Case File item (${RULES.length} rules, ${new Set(RULES.flatMap((r) => r.items)).size} optional items; "If time allows" extras set aside); the ${CORE.length} core asks stay`);
