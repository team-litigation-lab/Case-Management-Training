// @check node — 🗂 CMS Grading (js/cm-cms-read.js, js/cm-grade-cards.js) counts the CMS read's core items alone: no 📤 document filed, no Case ID logged and no activity's score in it once the file is read
// The owner chose "core items only": once a trainee's file is read from the CMS, its 🗂 CMS file % is the read's items, and
// the documents filed are counted in each Day % on their own (🗂 CMS filing), not here. Checks, for a trainer and for the
// trainee, with a stubbed read of every day:
//  1. the card has no "Documents filed" heading or row, and every row has a name
//  2. every document filed first time and activities the AI Grader scored 40 leave each day's % at the read's (100)
//  3. with no document filed, each day's % is still the read's (100): a document not filed never lowers it
// Usage: node .github/scripts/cms-documents-filed.cjs
const path = require('path');
const ROOT = process.cwd();
global.window = global;
global.addEventListener = () => {};
global.document = { createElement: () => ({}), head: { appendChild() {} } };
for (const f of ['js/cm-case-flow-data.js', 'js/cm-case-flow-slides.js', 'js/cm-case-flow-docs.js']) require(path.join(ROOT, f));
global.DAYS = (window.CM_CASE_FLOW.sequence || []).map(s => ({ id: 'cf-day-' + s.n, title: 'Case Flow Day ' + s.n, cf: { n: s.n }, lessons: [] }));
global.state = { isAdmin: true, view: '' };
for (const f of ['js/cm-cms-file.js', 'js/cm-cms-read.js', 'js/cm-grade-cards.js']) require(path.join(ROOT, f));
const failures = [], ID = 't1', P = cmCmsFile.plan().days, nums = DAYS.map(d => d.cf.n);
const read = { status: 'graded', caseId: 'LSH-2026-MVA-000001', days: nums.map(n => ({ n, pct: 100, due: 10, earned: 10, closed: false,
  items: [{ area: 'ins', name: 'The BI limit', hint: 'The BI limit to check', screen: 'Insurance', pts: 10, earned: 10, pct: 100, note: 'Right' }] })) };   // (a core item)
const as = me => { Object.assign(state, me ? { isAdmin: false, traineeId: ID } : { isAdmin: true, traineeId: undefined });
  Object.assign(cmCmsRead.state, { at: Date.now(), res: { [ID]: read }, mine: read, mineAt: Date.now() }); };
const filing = {}; Object.values(P).forEach(d => d.docs.forEach(x => { filing[x.id] = { filed: true, attempts: 1, name: x.title, category: x.cms }; }));
const low = {}; Object.values(P).forEach(d => d.acts.forEach(a => { low[a.id] = { score: 40 }; }));
const who = (data) => ({ rec: { id: ID, dayProgress: {} }, cf: { days: {} }, fb: {}, data });
let days = 0;
for (const me of [false, true]) {
  as(me); const say = me ? 'the trainee' : 'a trainer';
  for (const k of cmGradeCards.cards(who({}), me).cms) {
    if (k.rows.some(r => r.head && /Documents filed/.test(r.head))) failures.push(`${say}, Day ${k.day}: the card still has "Documents filed"`);
    const blank = k.rows.filter(r => !r.head && !String(r.crit || '').trim()).length;
    if (blank) failures.push(`${say}, Day ${k.day}: ${blank} rows have no name`);
  }
  for (const [label, data] of [['every document filed, activities scored 40', { 'doc-filing': filing, 'cf-ai-grades': { blocks: low } }], ['nothing filed', {}]]) {
    for (const d of cmCmsFile.compute(who(data)).days) { days++;
      if (d.areas.some(a => a.a.id === 'docs' || a.items.some(i => i.doc || /Case ID logged/.test(i.name || '')))) failures.push(`${say}, Day ${d.n} (${label}): a document or the Case ID logged is in the CMS file %`);
      if (d.pct !== 100) failures.push(`${say}, Day ${d.n} (${label}): the CMS file % reads ${d.pct}%, not the read's 100%`);
    }
  }
}
if (!days) failures.push('no day was graded');
if (failures.length) { console.error(failures.map(f => '✗ ' + f).join('\n')); process.exit(1); }
console.log(`CMS Grading, core items only: ${nums.length} days, for a trainer and the trainee; no document filed, Case ID logged or activity score in the 🗂 CMS file %, filed or not.`);
