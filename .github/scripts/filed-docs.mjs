// @check node — the documents an activity counts as filed are the ones its task says to file: Open the Matter files its three sources (RS01, RS07, RS05) while the draft intake record it checks (RS03) stays in its packet to read; the 📤 File these panel, the 📤 Submit confirm and the AI Grader all count window.cmFiledDocs
// A trainee crawl: Open the Matter's task says "file the three documents", but 📤 Submit's confirm asked for 4 of 4
// filed, because the packet (CM_CF_DOC_PACKETS "d1m1-open") also holds RS03, the colleague's draft record the three
// sources check. The packet stays as it is (📁 Work from opens RS03; the CMS file grader's filing plan and the Backup
// Drive read packets too); CM_CF_DOC_READ_ONLY marks RS03 read, not filed, and cmFiledDocs is the list to file.
// Usage: node .github/scripts/filed-docs.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const ROOT = process.cwd(), failures = []; const fail = (m) => failures.push(m);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const win = {}; vm.runInNewContext(read('js/cm-case-flow-data.js') + '\n' + read('js/cm-case-flow-docs.js'), { window: win });
const CF = win.CM_CASE_FLOW, PK = win.CM_CF_DOC_PACKETS || {}, RO = win.CM_CF_DOC_READ_ONLY || {}, filed = win.cmFiledDocs;
if (typeof filed !== 'function') { console.log('✗ js/cm-case-flow-docs.js should define window.cmFiledDocs (the documents an activity files)'); process.exit(1); }
const blocks = {}; CF.days.forEach((d) => d.modules.forEach((m) => m.blocks.forEach((b) => { blocks[b.id] = b; })));

// Open the Matter: three sources filed, the draft record read
const open = blocks['d1m1-open'], WANT = ['RS01', 'RS07', 'RS05'];
if (!(PK['d1m1-open'] || []).includes('RS03')) fail('Open the Matter\'s packet should still hold RS03, the draft intake record the trainee checks (📁 Work from)');
if (filed('d1m1-open').slice().sort().join() !== WANT.slice().sort().join()) fail(`Open the Matter files its three sources (${WANT.join(', ')}), not the draft record it checks: cmFiledDocs gives ${filed('d1m1-open').join(', ')}`);
const NUM = { two: 2, three: 3, four: 4, five: 5 };
const said = /file the (two|three|four|five) (?:source )?documents/i.exec(open.act.prompt);
if (!said) fail('Open the Matter\'s task should say how many documents to file (“file the three documents …”)');
else if (NUM[said[1].toLowerCase()] !== filed('d1m1-open').length) fail(`Open the Matter's task says file ${said[1]} documents, but ${filed('d1m1-open').length} are counted as filed`);
// every read-only document is in its packet; every other activity files its whole packet
for (const [id, ids] of Object.entries(RO)) ids.forEach((d) => { if (!(PK[id] || []).includes(d)) fail(`CM_CF_DOC_READ_ONLY ${id}: ${d} is not in its packet`); });
for (const id of Object.keys(PK)) if (!RO[id] && filed(id).join() !== PK[id].join()) fail(`${id}: cmFiledDocs should be its whole packet`);
// the three places that count filed documents use it
for (const [f, what] of [['js/cm-submit-whole.js', 'the 📤 Submit confirm'], ['js/cm-ai-grader.js', 'the AI Grader\'s evidence'], ['js/cm-doc-filing.js', 'the 📤 File these in the CMS panel']])
  if (!/cmFiledDocs\(/.test(read(f))) fail(`${what} (${f}) should count window.cmFiledDocs(id), not the whole packet`);

if (failures.length) { console.log(`✗ Filed documents (${failures.length}):\n  ` + failures.join('\n  ')); process.exit(1); }
console.log(`📤 What is counted as filed is what the task says to file: Open the Matter files ${WANT.join(', ')} (three), RS03 stays in its packet to read; the Submit confirm, the AI Grader and the 📤 panel count cmFiledDocs.`);
