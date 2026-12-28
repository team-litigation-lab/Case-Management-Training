// @check node — the Knowledge Check never contradicts the Conflict Check: every KC item, right answer, explanation, written question, rubric row and speaker note on it agrees with the lesson (d1m1-cc), its 🧭 walkthrough, Open the Matter's task and what CaseWorX shows on John Doe's file, and the lesson and walkthrough teach everything the KC asks
// The owner: "trainees should never [run] into conflict with the knowledge check": the KC matches the CMS and the lesson.
// No question's right answer may contradict a real Search cases result or the lesson. FACTS below is the one list the
// sources are held to; each entry says where the course teaches it:
//   · the lesson            js/cm-case-flow-data.js, block d1m1-cc (tell.rules, show.rows, ops, notes) and CF.discuss['d1m1-cc'];
//                           its slide copy, 📖 Reference and talking points: build/case-flow/slides/d1.json,
//                           build/case-flow/slides/theory-d1.json, build/case-flow/scripts/d1.json (key d1m1-cc)
//   · the Intake lesson     d1m1-l1 (it sends the Conflict Check to d1m1-cc)
//   · the walkthrough       js/cm-conflict-check.js (PEOPLE, READS, STEPS: window.CM_CONFLICT_CHECK)
//   · Open the Matter       d1m1-open (act.prompt, act.checkpoints, rubric, ops)
//   · the Knowledge Check   every module's `quiz` ({q, opts, a, r}; the day's 20 are drawn from them) and every check
//                           block's written questions, rubric rows and speaker notes, with their slide copy
//   · CaseWorX              the CMS branch that keeps the Training Library off John Doe's parties: every party's full
//                           legal name answers "No files match"; a name alone brings up other people (Doe: Jane Doe,
//                           James Doe; Robert: Robert Chen, Robert Lee), which are not a match.
// It fails on what the KC said before this check existed: "done and documented" before the matter, a record without
// "first Case Note" and who ran it, "documented before the matter is created" in the written KC's rubric, a partial name
// "ruled out by first name" (Robert alone brings up Robert Chen: the same first name), and the walkthrough's right "hit"
// and "unsure" readings put on Robert Smith (his name, his date of birth) though his search answers No files match.
// Usage: node .github/scripts/conflict-check-kc.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const ROOT = process.cwd(), failures = []; const fail = (m) => failures.push(m);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const plain = (s) => String(s || '').replace(/\*\*/g, '');

// ---------- the facts ----------
const FACTS = {
  // whose names (d1m1-cc rules; the walkthrough's PEOPLE; the New Client Intake Sheet RS01 and the Police Report RS07)
  people: [
    { name: 'John Doe', dob: '08/14/1991', address: '2214 Maple Hollow Rd' },    // RS01, RS07
    { name: 'Robert Smith', dob: '07/19/1979', address: '118 Larkspur Ln' },     // RS07 Unit 1
    { name: 'Kevin Alvarez', dob: '11/03/1988', address: null },                 // RS07 Unit 2
    { name: 'Margaret Doe', dob: '05/22/1964', address: '2214 Maple Hollow Rd' } // her Dec Page; John's household
  ],
  carriers: ['Keystone Mutual', 'Harbor Point', 'Cardinal State Mutual'],     // checked by hand (d1m1-cc rules)
  // what CaseWorX's Search cases answers on John Doe's file
  fullName: 'No files match',
  partial: { Doe: ['Jane Doe', 'James Doe'], Robert: ['Robert Chen', 'Robert Lee'] },
  // the order: search and clear every name, then 📝 New Intake creates the matter, then the first Case Note
  // the readings: clear, not a match, hit, unsure; unsure counts as a hit; a hit or a doubt is Atty. Thorne's call
  results: ['clear', 'not a match', 'hit', 'unsure'],
  decides: 'Atty. Thorne',
  // the record: the file's first Case Note: the date, every name searched, the result for each, who ran it and who cleared it
};
const NAMES = FACTS.people.map((p) => p.name);

// ---------- the sources ----------
const win = {}; vm.runInNewContext(read('js/cm-case-flow-data.js'), { window: win });
const CF = win.CM_CASE_FLOW, blocks = {}, mods = [];
CF.days.forEach((d) => d.modules.forEach((m) => { mods.push(m); m.blocks.forEach((b) => { blocks[b.id] = b; }); }));
const cw = {}; vm.runInNewContext(read('js/cm-conflict-check.js'), { window: cw });
const G = cw.CM_CONFLICT_CHECK || { PEOPLE: [], READS: [], STEPS: [] };
const dayN = [1, 2, 3, 4, 5];
const slideCopy = Object.assign({}, ...dayN.map((n) => { try { return json(`build/case-flow/slides/d${n}.json`); } catch { return {}; } }));
const theory = json('build/case-flow/slides/theory-d1.json'), scripts = json('build/case-flow/scripts/d1.json');
const strings = (o) => o == null ? [] : typeof o === 'string' ? [o] : typeof o === 'object' ? Object.values(o).flatMap(strings) : [];

const cc = blocks['d1m1-cc'], l1 = blocks['d1m1-l1'], open = blocks['d1m1-open'];
if (!cc || !l1 || !open) { console.log('✗ the Conflict Check lesson (d1m1-cc), the Intake lesson (d1m1-l1) or Open the Matter (d1m1-open) is missing'); process.exit(1); }
const LESSON = [].concat(strings(cc.tell), strings(cc.show), strings(cc.ops), strings(cc.best), strings(cc.notes), strings(CF.discuss['d1m1-cc']),
  strings(slideCopy['d1m1-cc']), strings(theory['d1m1-cc']), strings(scripts['d1m1-cc'])).map(plain);
const INTAKE = [].concat(strings(l1.tell), strings(l1.ops), strings(l1.best), strings(l1.rubric)).map(plain);
const WALK = [].concat(G.STEPS.flatMap((s) => [s.t].concat(s.how)), G.READS.flatMap((r) => [r.q, r.why])).map(plain);
const OPEN = [].concat(strings(open.act), strings(open.ops), strings(open.rubric), strings(slideCopy['d1m1-open'])).map(plain);

// the Knowledge Check: every item that touches the Conflict Check
const ABOUT = /conflict check|conflict of interest|possible conflict|search cases|no files match|both ways round|before the matter is created/i;
const KC = [];   // {where, text, right}
mods.forEach((m) => (m.quiz || []).forEach((q, i) => {
  if (!ABOUT.test([q.q].concat(q.opts, q.r).join(' '))) return;
  KC.push({ where: `${m.id} quiz #${i + 1} (“${q.q}”)`, text: plain(`${q.opts[q.a]}. ${q.r}`), q });
}));
Object.values(blocks).filter((b) => b.kind === 'check').forEach((b) => {
  const c = b.check || {}, copy = slideCopy[b.id] || {};
  [['written question', c.questions], ['written question (slide)', copy.questions], ['Self-Summary', c.summary], ['Skill Scale', c.scale],
    ['rubric', (b.rubric && [].concat(b.rubric.ai || [], b.rubric.trainer || []).map((r) => `${r[0]}: ${r[2]}`))], ['speaker note', b.notes]]
    .forEach(([kind, list]) => (list || []).forEach((t, i) => { if (ABOUT.test(t)) KC.push({ where: `${b.id} ${kind} #${i + 1}`, text: plain(t) }); }));
});

// ---------- 1. the KC has its Conflict Check items, and their right answers are the lesson's ----------
const item = KC.find((k) => k.q && /opening John Doe's matter/i.test(k.q.q));
if (!item) fail('the KC lost its Conflict Check question (d1m1 quiz: “You are opening John Doe\'s matter in the CMS. What do you do first?”)');
else {
  const { q } = item;
  if (!/Conflict Check/.test(q.opts[q.a]) || !/full legal name/.test(q.opts[q.a])) fail(`${item.where}: its right answer should be the Conflict Check on every party's full legal name: “${q.opts[q.a]}”`);
  if (!q.opts.some((o, i) => i !== q.a && /create the matter/i.test(o))) fail(`${item.where}: creating the matter first should stay a wrong option`);
  for (const [w, re] of [['every party by name', new RegExp(NAMES.join('|'), 'g')], ['both ways round', /both ways round/], ['Search cases', /Search cases/],
    ['the carriers by hand', /carriers by hand/], ['📝 New Intake creates the matter after the names are clear', /clear[^.]*📝 New Intake/], ['the first Case Note', /first Case Note/],
    ['who ran it and who cleared it', /who ran it and who cleared it/]]) {
    const hits = (item.text.match(re) || []).length;
    if (w === 'every party by name' ? hits < NAMES.length || !NAMES.every((n) => item.text.includes(n)) : !hits) fail(`${item.where}: its explanation should say ${w}, as the lesson does: “${q.r}”`);
  }
}
if (!KC.some((k) => /d1m1-kc written question/.test(k.where) && /before the matter is created/.test(k.text))) fail('Day 1\'s written Knowledge Check should still ask what happens before the matter is created, and on whose names');

// ---------- 2. nothing in the KC, the lesson, the walkthrough or Open the Matter contradicts the facts ----------
const ALL = [['KC', KC.map((k) => [k.where, k.text])], ['the lesson (d1m1-cc)', LESSON.map((t) => ['', t])], ['the Intake lesson (d1m1-l1)', INTAKE.map((t) => ['', t])],
  ['the walkthrough', WALK.map((t) => ['', t])], ['Open the Matter (d1m1-open)', OPEN.map((t) => ['', t])]];
const sentences = (t) => t.split(/(?<=[.!?])\s+|\n|•/).filter(Boolean);
const RULES = [
  // the order: the check is run and cleared before the matter; its record is the first Case Note, written once the matter exists
  [/\b(?:document|log|record|writ)\w*\b[^.;:]{0,30}\bbefore (?:the )?(?:matter|file) (?:is |was )?(?:created|opened|exists|existed)/i,
    'the record can\'t come before the matter: say the check is run and cleared before the matter is created, then logged as the first Case Note'],
  [/\b(?:until|before) [^.;]{0,40}\b(?:is|was|been) (?:\w+ and )?(?:documented|logged|written)\b/i,
    'the check is cleared, not logged, before the matter: the first Case Note can only be written once 📝 New Intake has created it'],
  // a partial name: Robert alone brings up Robert Chen (the same first name), so it is ruled out by full name and date of birth
  [/\bout by first name\b/i, 'a partial name is ruled out by full name and date of birth (Robert alone brings up Robert Chen: the same first name)'],
  // unsure counts as a hit
  [/\bunsure (?:is|counts as|means) (?:a )?(?:clear|not a match|fine)\b/i, 'unsure counts as a hit'],
  // the decision is Atty. Thorne's
  [/\b(?:the case manager|you) (?:decides?|waives?) (?:whether|if)\b/i, 'whether a match bars the case is Atty. Thorne\'s decision'],
  // whose names: never a nickname or half a name
  [/\b(?:a nickname|a first or last name alone|a partial name) (?:is|counts as) (?:enough|fine|clear)\b/i, 'every name is searched by full legal name']
];
ALL.forEach(([src, list]) => list.forEach(([where, text]) => sentences(text).forEach((s) => {
  RULES.forEach(([re, why]) => { if (re.test(s)) fail(`${src}${where ? ` ${where}` : ''}: “${s.trim()}”: ${why}`); });
  // CaseWorX on John Doe's file: no party's full legal name is a hit, a match or a file that comes up
  NAMES.forEach((n) => {
    if (new RegExp(`${n}[^.;]{0,60}\\b(?:is (?:the |a )?(?:current |former )?client on|is a hit|matches a file|brings up a file|comes up on)`, 'i').test(s)
      || new RegExp(`\\b(?:hit|possible conflict)\\b[^.;]{0,40}${n}`, 'i').test(s) && !/\b(?:no|not|never)\b[^.;]{0,20}(?:hit|possible conflict)/i.test(s))
      fail(`${src}${where ? ` ${where}` : ''}: “${s.trim()}”: on John Doe's file ${n} answers ${FACTS.fullName}: clear, not a hit`);
  });
  // a name alone brings up other people, never a party
  const alone = s.match(/\b(\w+) alone,? (?:brings up|shows) ([^.;]+)/i);
  if (alone) NAMES.forEach((n) => { if (alone[2].includes(n)) fail(`${src}: “${s.trim()}”: a name alone brings up other people (${Object.values(FACTS.partial).flat().join(', ')}), not ${n}`); });
})));

// the order, step by step: names → search → read → open the matter (once every name is clear) → log it as the first
// Case Note. No source puts the log before the matter: the speaker notes once said "names, search, read, log. Then the
// matter opens", the talking points "names, search, read, log, then 📝 New Intake creates the matter" and the slide's
// visual a rail "① NAMES ② SEARCH ③ READ ④ LOG → OPEN THE MATTER"
{ const LOG = /\b(?:log|logs|logged|logging|LOG)\b/, OPENS = /\bopen(?:s|ed)? the matter\b|\bmatter (?:opens|is opened|is created)\b|📝 New Intake (?:creates|create)\b|\bcreate the matter\b|OPEN THE MATTER/i;
  const srcs = [['the lesson (d1m1-cc)', LESSON.concat(plain(cc.visual))], ['the walkthrough', WALK], ['Open the Matter (d1m1-open)', OPEN], ['KC', KC.map((k) => k.text)]];
  for (const [src, list] of srcs) list.forEach((t) => String(t).split(/(?<=[.!?])\s+(?=[A-Z📝①])|\n|•/).forEach((seg) => {
    const l = seg.search(LOG), o = seg.search(OPENS);
    if (l >= 0 && o > l && !/\bonce\b|\bafter\b/i.test(seg.slice(l, o))) fail(`${src}: “${seg.trim().slice(0, 200)}”: the order is names, search, read, then open the matter once every name is clear, then log it as the first Case Note: the log can't come before the matter`);
  }));
  const ccOrder = [cc.notes.join(' '), plain(cc.visual), scripts['d1m1-cc'].rules.say].join(' ');
  if (!/OPEN THE MATTER[^.]*LOG IT AS THE FIRST CASE NOTE/.test(plain(cc.visual))) fail(`the d1m1-cc visual's rail should end ④ OPEN THE MATTER, then ⑤ LOG IT AS THE FIRST CASE NOTE: “${cc.visual}”`);
  if (!/read[^.]*clear[^.]*(?:matter open|📝 New Intake creates the matter)[^.]*first Case Note/.test(ccOrder)) fail('the d1m1-cc speaker notes and talking points should give the order names, search, read, open the matter once every name is clear, then log it as the first Case Note');
}

// the lesson's table: every person searched both ways round answers No files match: clear
NAMES.forEach((n) => {
  const row = (cc.show.rows || []).find((r) => r[0].includes(n));
  if (!row) fail(`the lesson's name-by-name table has no row for ${n}`);
  else if (!row.includes(FACTS.fullName) || !row.includes('Clear')) fail(`the lesson's table: ${n} should answer “${FACTS.fullName}”, Clear, as CaseWorX does: ${JSON.stringify(row)}`);
});
const ccRules = cc.tell.rules.join(' ');
for (const n of NAMES.concat(FACTS.carriers)) if (!ccRules.includes(n)) fail(`the lesson's rules don't name ${n}`);
for (const [k, list] of Object.entries(FACTS.partial)) for (const p of list) if (!LESSON.some((t) => t.includes(p))) fail(`the lesson should show what ${k} alone brings up in Search cases: ${p}`);

// the walkthrough: the same four people; its readings agree with CaseWorX (a party is only ever clear on John Doe's file)
const walkPeople = G.PEOPLE.map((p) => `${p.first} ${p.last}`);
if (walkPeople.join('|') !== NAMES.join('|')) fail(`the walkthrough's PEOPLE should be the lesson's four names: ${walkPeople.join(', ')}`);
const RESULT = { clear: 'clear', notmatch: 'not a match', hit: 'hit', unsure: 'unsure' };
if (Object.values(RESULT).join('|') !== FACTS.results.join('|') || !G.READS.every((r) => RESULT[r.a])) fail('the walkthrough reads the four results: clear, not a match, hit, unsure');
G.READS.forEach((r, i) => {
  const party = FACTS.people.filter((p) => r.q.includes(p.name) || r.q.includes(p.dob) || (p.address && r.q.includes(p.address)));
  if ((r.a === 'hit' || r.a === 'unsure') && party.length) fail(`the walkthrough's reading ${i + 1} makes ${party.map((p) => p.name).join(', ')} ${r.a === 'hit' ? 'a hit' : 'an unsure match'}, but on John Doe's file every party answers ${FACTS.fullName}: put it on another intake: “${r.q}”`);
  if (r.a === 'clear' && !(party.length && r.q.includes(FACTS.fullName))) fail(`the walkthrough's clear reading ${i + 1} should be a party's full name answering ${FACTS.fullName}: “${r.q}”`);
  if (r.a === 'notmatch') {
    const [k] = Object.entries(FACTS.partial).find(([key]) => new RegExp(`\\b${key}\\b (?:on its own|alone)`).test(r.q)) || [];
    if (!k || !FACTS.partial[k].every((p) => r.q.includes(p))) fail(`the walkthrough's not-a-match reading ${i + 1} should be what a name alone brings up in CaseWorX (${Object.entries(FACTS.partial).map(([a, b]) => `${a}: ${b.join(', ')}`).join('; ')}): “${r.q}”`);
  }
});

// ---------- the carrier rule: an insurer on other files is clear, not "not a match" (that is for another person ruled out
// by full name and date of birth); a carrier is a hit only if a file has the firm acting for it ----------
{ const all = LESSON.concat(WALK).join(' ');
  if (/insurer[^.]{0,80}not a match|Not a match: no file has the firm acting/i.test(all)) fail('a carrier that shows only as the insurer on other files should read Clear, not "Not a match" (that is for another person ruled out by full name and date of birth)');
  if (!/carrier is clear when it shows only as the insurer/i.test(all)) fail('the lesson should teach the carrier rule: a carrier is clear when it shows only as the insurer on other files');
  if (!/hit only if a file has the firm acting for (that carrier|it)/i.test(all)) fail('the lesson should say a carrier is a hit only if a file has the firm acting for it');
}

// ---------- 3. the reverse: everything the KC asks is taught by the lesson and the walkthrough ----------
const KCTEXT = KC.map((k) => k.text).join(' ');
const TAUGHT = [
  ['full legal name', /full legal names?/i], ['both ways round', /both ways round/i], ['Search cases', /Search cases/], ['📝 New Intake', /📝 New Intake/],
  ['the first Case Note', /first Case Note|file's first|first note/i], ['who ran it and who cleared it', /who ran it and who cleared it|who cleared it/i],
  ['the carriers by hand', /by hand/i], ['unsure is a hit', /unsure|doubt/i],
  ['Atty. Thorne decides', /Atty\. Thorne/], ['the ⚖ panel', /⚖|Possible conflict of interest/]
];
TAUGHT.forEach(([w, re]) => {
  if (!re.test(KCTEXT)) return;
  if (!LESSON.some((t) => re.test(t))) fail(`the KC asks about ${w}, but the Conflict Check lesson (d1m1-cc) doesn't teach it`);
  if (!WALK.some((t) => re.test(t))) fail(`the KC asks about ${w}, but the 🧭 walkthrough doesn't teach it`);
});
const order = (list) => list.join(' ');
for (const [src, text] of [['the lesson', order(LESSON)], ['the walkthrough', order(WALK)], ['Open the Matter', order(OPEN)]]) {
  if (!/before 📝 New Intake/.test(text)) fail(`${src} should say the search runs before 📝 New Intake creates the matter`);
  if (!/first Case Note|file's first Case Note|before any other note/.test(text)) fail(`${src} should say the check is logged as the file's first Case Note`);
}
if (!/Unsure is a hit|unsure counts as a hit|Unsure counts as a hit/i.test(order(LESSON)) || !/Unsure counts as a hit|treat it as a hit/i.test(order(WALK))) fail('the lesson and the walkthrough should both say unsure counts as a hit');
if (!/Atty\. Thorne's decision alone|Atty\. Thorne's call/.test(order(LESSON)) || !/Atty\. Thorne decides|Atty\. Thorne's decision|whether it bars the case is Atty\. Thorne/.test(order(WALK) + ' ' + String(G.gradePanel && G.gradePanel('self').miss))) fail('the lesson and the walkthrough should both leave a hit to Atty. Thorne');

if (failures.length) { console.log(`✗ the Knowledge Check and the Conflict Check (${failures.length}):\n  ` + failures.join('\n  ')); process.exit(1); }
console.log(`⚖ The Knowledge Check agrees with the Conflict Check: ${KC.length} KC items on it (questions, right answers, explanations, rubric rows, speaker notes) say what the lesson (d1m1-cc), its 🧭 walkthrough and Open the Matter say — ${NAMES.join(', ')} by full legal name, both ways round, the carriers by hand; run and cleared before 📝 New Intake, then the first Case Note; clear / not a match / hit / unsure, unsure a hit, Atty. Thorne decides — and none makes a party a hit where CaseWorX answers ${FACTS.fullName}.`);
