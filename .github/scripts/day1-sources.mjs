// @check node — Day 1 works from the three sources it still hands out (the intake sheet RS01, the Police Report RS07, the retainer RS05 with its HIPAA authorization signed on it): no Day 1 block's doc packet, prompt, checkpoints, ops, rules, rubric, notes, slide copy or Knowledge Check item asks for the Intake Supplement (RS02), a separate HIPAA form (RS06) or CMS → Insurance
// Day 1 was trimmed: Open the Matter works from three documents, the Intake Supplement and the separate HIPAA form were
// taken off the day, and the Insurance tab is set up on Day 2 (d2m4-a2, step 1). A trainee crawl found Day 1 blocks
// still asking for them (d1m1-drive's three documents with "the HIPAA authorization" as its own, d1m3-l2 proving
// ownership from the Intake Supplement, d2m2-a1's RS02 checkpoint, "CMS → Insurance" in Day 1 tools and ops).
// A block's day is the day whose sequence teaches it (CM_CASE_FLOW.sequence): ids don't always match (d2m2-* on Day 1).
// What Day 1 may still say: the HIPAA authorization as signed with or on the retainer, the Regulatory Triple-Check's
// HIPAA check, and the Insurance tab "set up on Day 2". RS02 and RS06 stay in later days' packets.
// Usage: node .github/scripts/day1-sources.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const ROOT = process.cwd(), failures = []; const fail = (m) => failures.push(m);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const win = {}; vm.runInNewContext(read('js/cm-case-flow-data.js') + '\n' + read('js/cm-case-flow-docs.js'), { window: win });
const CF = win.CM_CASE_FLOW, PK = win.CM_CF_DOC_PACKETS || {};
const day = {}; CF.sequence.forEach((s) => s.phases.forEach((p) => p.blocks.forEach((b) => { day[b] = s.n; })));
const blocks = {}; CF.days.forEach((d) => d.modules.forEach((m) => m.blocks.forEach((b) => { blocks[b.id] = b; })));
const D1 = Object.keys(day).filter((id) => day[id] === 1);
if (D1.length < 20 || !D1.includes('d1m1-open') || !D1.includes('d2m2-a1')) { console.log(`✗ Day 1's sequence couldn't be read (${D1.length} blocks)`); process.exit(1); }
const slides = JSON.parse(read('build/case-flow/slides/d1.json')), scripts = JSON.parse(read('build/case-flow/scripts/d1.json'));
const strings = (o) => o == null ? [] : typeof o === 'string' ? [o] : typeof o === 'object' ? Object.values(o).flatMap(strings) : [];

// what Day 1 no longer has
const DONE = [
  [/\bRS0?2\b/, 'RS02, the Intake Supplement, is off Day 1'],
  [/\bintake supplement\b/i, 'the Intake Supplement is off Day 1: use the New Client Intake Sheet (RS01) or the Police Report (RS07)'],
  [/\bRS0?6\b/, 'RS06, the separate HIPAA form, is off Day 1: the HIPAA authorization is signed on the retainer (RS05)'],
  [/claim-specific HIPAA authorization|HIPAA (?:form|authorization form)\b/i, 'the separate HIPAA form is off Day 1: say the HIPAA authorization signed with the retainer'],
  // "the retainer, the Police Report and the HIPAA authorization": the authorization as a document of its own
  [/\b(?:retainer|Police Report)\b[^.;:()]{0,40}(?:,|\band\b) (?:the )?(?:signed )?HIPAA(?!(?: authorization)?,? (?:signed |noted )?(?:with|on) (?:it|the retainer))\b/i,
    'the HIPAA authorization is part of the retainer (RS05), not a document of its own: say it is signed with or on the retainer'],
  [/\bCMS → Insurance\b|\bInsurance tab\b|(?:^|· )Insurance(?: →|$| ·)/, 'the Insurance tab is set up on Day 2 (d2m4-a2): on Day 1 record it in a Case Note'],
];
const allowed = (t) => /\bInsurance tab (?:itself )?(?:is set up on|waits for) Day 2|Day 2 (?:enters|sets up)[^.;]*CMS → Insurance/.test(t);
const scan = (where, list) => list.forEach((t) => { DONE.forEach(([re, why]) => { if (re.test(t) && !(/Insurance/.test(String(re)) && allowed(t))) fail(`${where}: “${t.slice(0, 180)}”: ${why}`); }); });

for (const id of D1) {
  const b = blocks[id]; if (!b) { fail(`${id} is in Day 1's sequence but not in the course data`); continue; }
  (PK[id] || []).forEach((d) => { if (['RS02', 'RS06'].includes(d)) fail(`${id}'s doc packet (js/cm-case-flow-docs.js CM_CF_DOC_PACKETS) hands out ${d} on Day 1: ${d === 'RS02' ? 'the Intake Supplement' : 'the separate HIPAA form'} is off the day`); });
  const a = b.act || {};
  scan(`${id} prompt`, strings(a.prompt).concat(strings(a.scenario), strings(a.output)));
  scan(`${id} tool`, strings(a.tool));
  scan(`${id} checkpoints`, strings(a.checkpoints));
  scan(`${id} ops`, strings(b.ops));
  scan(`${id} rules`, strings(b.tell && b.tell.rules));
  scan(`${id} rubric`, strings(b.rubric));
  scan(`${id} notes`, strings(b.notes));
  scan(`${id} discussion`, strings(CF.discuss && CF.discuss[id]));
  scan(`${id} slide copy`, strings(slides[id]));
  scan(`${id} talking points`, strings(scripts[id]));
}
// the Knowledge Check: Day 1's 20 are drawn from these modules' quizzes (worker-kc-key.js "11")
const kcMods = new Set((read('worker-kc-key.js').match(/"11":\{"a":\[[^\]]*\],"mod":\[([^\]]*)\]/) || [, ''])[1].match(/d\dm\d/g) || []);
if (!kcMods.size) fail('Day 1\'s Knowledge Check modules couldn\'t be read from worker-kc-key.js');
CF.days.forEach((d) => d.modules.forEach((m) => { if (kcMods.has(m.id)) (m.quiz || []).forEach((q, i) => scan(`${m.id} Knowledge Check item ${i + 1} (“${q.q.slice(0, 60)}”)`, [q.q].concat(q.opts, q.r))); }));
// the day's own email of the raw file (build/case-flow/sim): Open the Matter's attachments are its three sources
const sim = JSON.parse(read('build/case-flow/sim/days12.json'));
const mail = (sim.events || sim)['d1m1-open'] || Object.values(sim).map((x) => x && x['d1m1-open']).find(Boolean);
if (!mail) fail('the raw file\'s email (build/case-flow/sim/days12.json d1m1-open) is missing');
else { (mail.attachments || []).forEach((d) => { if (['RS02', 'RS06'].includes(d)) fail(`the raw file's email (d1m1-open) attaches ${d}: it is off Day 1`); }); scan('the raw file\'s email (d1m1-open)', [mail.body]); }
// later days still have them
for (const d of ['RS02', 'RS06']) if (!Object.entries(PK).some(([id, ids]) => day[id] > 1 && ids.includes(d))) fail(`${d} should stay in a later day's packet`);

if (failures.length) { console.log(`✗ Day 1 still asks for what it no longer hands out (${failures.length}):\n  ` + failures.join('\n  ')); process.exit(1); }
console.log(`📂 Day 1 works from its three sources: none of its ${D1.length} blocks (packets, prompts, checkpoints, ops, rules, rubrics, notes, slide copy, talking points) or its Knowledge Check asks for the Intake Supplement (RS02), a separate HIPAA form (RS06) or CMS → Insurance; RS02 and RS06 stay on later days.`);
