// @check node — 📂 Day N filings: every document the course expects filed by a day is checked on the trainee's Backup Drive, automatically (its folder, its name, one copy), scored out of all of them with "still to do" on an open day and never 100% while one is off, within the runs' budget
// worker-drive-filings.js, through worker.js (the Worker itself, against an in-memory Google Drive, the course's files read through ASSETS):
//   1. the plan is the course's: each day's expected documents are exactly the CMS Case File grade's (js/cm-cms-file.js plan(),
//      the documents a taught activity's 📤 panel offers that day), no list copied;
//   2. a perfect Day 2 (every expected document filed, in its folder, named the firm's way, Day 2 closed) → its filings 100,
//      and Day 2's 📂 Backup grade carries the filings row beside Backup File Maintenance's rows, with the rubric it used;
//   3. one document missing, one moved to the wrong folder, one renamed by hand, one filed twice, one an empty placeholder,
//      one in a subfolder of its folder, one with its SUPERSEDED label dropped → the score drops below
//      100, each named (✗ missing, ◐ the folder, ◐ the name, ◐ the copies);
//   4. on an open day, a document not filed yet is ○ "still to do" and counts 0 (never 100% then);
//   5. a day not reached is not graded; Day 1's filings are graded from the start;
//   6. the hourly run grades a drive whose trainee filed a document (the copy marks it active); the nightly run grades the
//      filings with no Google request of its own (the same requests as without them) and within its budget; the
//      trainee's progress carries each day's filings in short (the dashboard chip and the Scores sheet read it).
// Usage: node .github/scripts/drive-filings.mjs   (no server, no browser needed)
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const SA = require('./drive-sa-fake.cjs');
const ROOT = process.cwd();
const failures = []; const fail = (m) => failures.push(m); const ok = (m) => console.log('ok  ' + m);

/* ---------- an in-memory Google Drive ---------- */
const FOLDER = SA.FOLDER;
const files = new Map(); let next = 0, google = 0;
const make = (name, mimeType, parent) => { const id = 'g' + (++next); files.set(id, { name, mimeType, parents: parent ? [parent] : [], trashed: false }); return id; };
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const realFetch = global.fetch;
global.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method || 'GET';
  if (u.href === 'https://oauth2.googleapis.com/token') return reply({ access_token: 'AT', expires_in: 3600 });
  if (u.host !== 'www.googleapis.com') return realFetch(url, init);
  google++;
  if (u.pathname === '/upload/drive/v3/files') {
    const text = Buffer.from(init.body).toString('latin1');
    const meta = JSON.parse(text.split('\r\n\r\n')[1].split('\r\n--')[0]);
    const id = make(meta.name, 'application/pdf', meta.parents[0]);
    Object.assign(files.get(id), { description: meta.description || '' });
    return reply({ id, webViewLink: 'https://drive/x' });
  }
  if (u.pathname === '/drive/v3/files' && method === 'POST') { const b = JSON.parse(init.body); return reply({ id: make(b.name, b.mimeType, (b.parents || [])[0]) }); }
  if (u.pathname === '/drive/v3/files' && method === 'GET') {
    const match = SA.qMatch(u.searchParams.get('q'));
    return reply({ files: [...files].filter(([, f]) => match(f)).map(([id, f]) => ({ id, name: f.name, mimeType: f.mimeType, parents: f.parents, description: f.description || '', size: f.size })) });
  }
  if (/^\/drive\/v3\/files\/[^/]+\/permissions$/.test(u.pathname)) return reply({ id: 'p' });
  const m = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
  if (m) { const f = files.get(m[1]); return f ? reply(SA.fileMeta(m[1], f)) : reply({ error: { message: 'File not found' } }, 404); }
  return reply({ error: { message: 'not in this test: ' + u.pathname } }, 500);
};

/* ---------- 1. the plan is the CMS Case File's ---------- */
const F = await import(pathToFileURL(path.join(ROOT, 'worker-drive-filings.js')).href);
const plan = F.parseFilingPlan(fs.readFileSync('js/cm-case-flow-data.js', 'utf8'), fs.readFileSync('js/cm-case-flow-docs.js', 'utf8'));
let CF_DOCS = [];
{
  const win = { addEventListener() {} }; win.window = win;
  const ctx = vm.createContext(Object.assign(win, { console, document: { createElement: () => ({}), head: { appendChild() {} } } }));
  for (const f of ['js/cm-case-flow-data.js', 'js/cm-case-flow-slides.js', 'js/cm-case-flow-docs.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  vm.runInContext('var DAYS = (window.CM_CASE_FLOW.sequence || []).map(s => ({ id: 10 + s.n, cf: { n: s.n } }));', ctx);
  vm.runInContext(fs.readFileSync('js/cm-cms-file.js', 'utf8'), ctx, { filename: 'cm-cms-file.js' });
  const P = ctx.cmCmsFile.plan(); CF_DOCS = JSON.parse(JSON.stringify(ctx.CM_CF_DOCS));
  for (let n = 1; n <= 5; n++) {
    const want = ((P.days[n] || {}).docs || []).filter((d) => !d.old).map((d) => d.id).join(), got = (plan[n] || []).map((d) => d.id).join();
    if (want !== got) fail(`(1) Day ${n}'s expected documents should be the CMS Case File plan's:\n   cms-file: ${want}\n   drive:    ${got}`);
  }
  if (!failures.length) ok(`(1) each day's expected documents are the CMS Case File plan's: ${[1, 2, 3, 4, 5].map((n) => `Day ${n} ${(plan[n] || []).length}`).join(', ')}`);
}

/* ---------- the Worker, a trainee with a built drive ---------- */
const worker = (await import(pathToFileURL(path.join(ROOT, 'worker.js')).href)).default;
const store = new Map(); let kvOps = 0;
const ASSETS = { fetch: async (req) => { const p = path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)); return fs.existsSync(p) && fs.statSync(p).isFile() ? new Response(fs.readFileSync(p)) : new Response('Not found', { status: 404 }); } };
const env = { MASTER_ADMIN_PASSWORD: 'ci-pass', SESSION_SECRET: 'ci-secret', PORTAL_ONLY: 'off', ASSETS, ...SA.saEnv(),
  LSH_KV: { get: async (k) => { kvOps++; return store.has(k) ? store.get(k) : null; }, put: async (k, v) => { kvOps++; store.set(k, v); }, delete: async (k) => store.delete(k),
    list: async ({ prefix = '' } = {}) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) } };
const call = async (body, token) => { const res = await worker.fetch(new Request('http://x/api/drive', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }), env, { waitUntil() {} }); return { status: res.status, body: await res.json().catch(() => null) }; };
const auth = async (p, b) => (await (await worker.fetch(new Request('http://x' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), env, { waitUntil() {} })).json());
const who = await auth('/api/auth/trainee', { name: 'Ana Cruz', batch: 'B100926' }), t = who.token, tid = who.id;
await call({ action: 'link', url: SA.folderUrl(make('LSH Case Backups', FOLDER)) }, t);
const std = (await call({ action: 'status' }, t)).body.drive;
const built = await call({ action: 'setup', layout: std.standard }, t);
if (!built.body || !built.body.built) { console.log('Could not build the drive: ' + JSON.stringify(built.body)); process.exit(1); }
// (what the trainee filed in the CMS: every document they put on the drive, as js/cm-doc-filing.js records it)
const filing = () => Object.fromEntries(((store.has(driveKey) && rec().saved) || []).map((s) => [s.docId, { filed: true, attempts: 1 }]));
const progress = (dp) => store.set('cm:progress:' + tid, JSON.stringify({ traineeId: tid, data: { 'day-progress': dp, 'doc-filing': filing() } }));
const driveKey = [...store.keys()].find((k) => k.startsWith('cm:drive:'));
const rec = () => JSON.parse(store.get(driveKey));
const DOC = (id) => CF_DOCS.find((d) => d.id === id);

// each document filed as the CMS names it, its copy put on the drive (js/cm-drive.js saveFiled → "put")
const CASE = 'LSH-2026-MVA-000041';
const TYPE = { Medical: 'Medical-Records', Police: 'Police-Report', Litigation: 'Litigation-Documents', PD: 'Property-Damage', 'Case Files': 'Case-Files', Intake: 'Intake-Documents' };
const LABEL = { RS33: '_DRAFT', RS66: '_DRAFT', RS94: '_SUPERSEDED-2026-11-03', RS26: '_SUPERSEDED-2026-11-03', RS90: '_SUPERSEDED-2026-11-03' };
const nameOf = (d, date = '2026-11-03') => `${CASE}_Doe-John_${TYPE[d.cms] || d.cms.replace(/[^A-Za-z0-9]+/g, '-')}_${date}${LABEL[d.id] || ''}.pdf`;
const put = (d, name) => call({ action: 'put', docFolder: d.folder, name: name || nameOf(d), docId: d.id, b64: Buffer.from('%PDF-1.4 ' + d.id).toString('base64url') }, t);
const grade = async () => { const g = await call({ action: 'grade', filed: [] }, t); return (g.body && g.body.grades) || {}; };
const rowOf = (g) => ((g && g.rows) || []).find((r) => r && r.filings);
const items = (g) => Object.fromEntries(((rowOf(g) || {}).filings || { items: [] }).items.map((x) => [x[0], x]));

/* ---------- 5. nothing filed yet, Day 1 only: graded from the start, every document still to do; Day 2 not reached ---------- */
progress({ 11: { lastSlide: 2 } });
let G = await grade();
if (!G[1] || !rowOf(G[1])) fail(`(5) Day 1's filings should be graded from the start: ${JSON.stringify(Object.keys(G))}`);
else {
  const f = rowOf(G[1]).filings;
  if (f.todo !== plan[1].length || f.filed !== 0 || G[1].score !== 0) fail(`(5) Day 1 open with nothing filed: every document still to do, 0%: ${JSON.stringify({ todo: f.todo, filed: f.filed, score: G[1].score })}`);
  else ok(`(5) Day 1 graded from the start: 0 of ${f.total} filed, all ○ still to do, ${G[1].score}%`);
}
if (G[2] || G[3]) fail(`(5) a day not reached should not be graded: ${JSON.stringify(Object.keys(G))}`);
else ok('(5) Days 2–5, not reached, are not graded');

/* ---------- 2. a perfect Day 2, closed ---------- */
for (const d of plan[1]) await put(d);
for (const d of plan[2]) await put(d);
// (and Backup File Maintenance's own job that day: the replacing versions beside the replaced ones, then ✓ Check my drive)
for (const id of ['RS72', 'RS73']) await put(DOC(id));
progress({ 11: { done: true, score: 90 }, 12: { done: true, score: 90 } });
await new Promise((r) => setTimeout(r, 10));
await call({ action: 'check' }, t);
G = await grade();
{
  const r = rowOf(G[2]);
  if (!r) fail(`(2) Day 2's 📂 Backup grade should carry its filings row: ${JSON.stringify((G[2] || {}).rows)}`);
  else {
    const f = r.filings, bad = f.items.filter((x) => x[1] !== 'ok');
    if (f.score !== 100 || r.got !== r.max || bad.length) fail(`(2) a perfect Day 2 should score its filings 100: ${f.score}% (${r.got}/${r.max}); not ✓: ${JSON.stringify(bad.slice(0, 5))}`);
    else ok(`(2) a perfect Day 2: all ${f.total} expected documents ✓, filings 100% (${r.got}/${r.max} points)`);
    if (!f.rubric || f.rubric.points !== F.FILINGS_POINTS || !f.rubric.marks || !f.rubric.marks.todo) fail('(2) the result should carry the rubric it was graded with');
    if (!G[2].rows.some((x) => x.label === 'File names') || G[2].rows.length < 3) fail(`(2) Day 2's grade should be Backup File Maintenance's rows and the filings row together: ${G[2].rows.map((x) => x.label)}`);
    const max = G[2].rows.reduce((a, x) => a + x.max, 0);
    if (max !== 100) fail(`(2) Day 2's Backup grade should be out of 100 (60 maintenance + ${F.FILINGS_POINTS} filings): ${max}`);
    if (G[2].score !== 100) fail(`(2) a perfect Day 2 should be 100: ${G[2].score}% ${JSON.stringify(G[2].rows.filter((x) => x.got < x.max).map((x) => [x.label, x.got, x.max, x.notes]))}`);
    else ok(`(2) Day 2's 📂 Backup grade = Backup File Maintenance's rows + the filings row, out of ${max}: ${G[2].score}%`);
    if (!G[2].filings || G[2].filings.total !== f.total) fail(`(2) the day's grade should say its filings in short: ${JSON.stringify(G[2].filings)}`);
  }
  if (!rowOf(G[1]) || rowOf(G[1]).filings.score !== 100 || G[1].score !== 100) fail(`(2) Day 1, every document filed, closed: 100%: ${JSON.stringify(G[1] && G[1].filings)}`);
}

/* ---------- 3. a document missing, one in the wrong folder, one renamed, one twice ---------- */
const [dMiss, dMove, dName, dTwice, dEmpty, dSub] = plan[2].filter((d) => !LABEL[d.id]);
const dLabel = plan[2].find((d) => d.id === 'RS94');   // (the 06/23 worksheet, replaced by RS95: kept beside it, labelled SUPERSEDED)
const fileOf = (docId) => rec().saved.filter((s) => s.docId === docId).map((s) => s.id)[0];
files.get(fileOf(dMiss.id)).trashed = true;
const folders = rec().folders, wrongHome = Object.values(folders).find((fid) => fid !== files.get(fileOf(dMove.id)).parents[0] && files.get(fid) && /Liens/.test(files.get(fid).name));
files.get(fileOf(dMove.id)).parents = [wrongHome];
files.get(fileOf(dName.id)).name = 'scan 0041.pdf';
await put(dTwice, nameOf(dTwice, '2026-11-04'));
files.get(fileOf(dEmpty.id)).size = '12';                                  // an empty placeholder
const home = files.get(fileOf(dSub.id)).parents[0], sub = make('old stuff', FOLDER, home);
files.get(fileOf(dSub.id)).parents = [sub];                                 // in a subfolder of its folder
files.get(fileOf(dLabel.id)).name = nameOf(dLabel).replace(LABEL.RS94, ''); // its SUPERSEDED label dropped
G = await grade();
{
  const r = rowOf(G[2]), I = items(G[2]);
  const want = [[dMiss, 'miss', /not on the Drive/], [dMove, 'part', /Liens.*not in its numbered folder/], [dName, 'part', /named "scan 0041\.pdf": .*(isn't|aren't) the firm's convention/], [dTwice, 'part', /2 copies/],
    [dEmpty, 'miss', /empty or a placeholder/], [dSub, 'part', /in a subfolder of/], [dLabel, 'part', /version label/]];
  want.forEach(([d, mark, re]) => { const x = I[d.id]; if (!x || x[1] !== mark || !re.test(x[3])) fail(`(3) ${d.id} (${d.title}) should be ${mark} and say why (${re}): ${JSON.stringify(x)}`); });
  if (!r || !(r.filings.score < 100) || !(G[2].score < 100)) fail(`(3) the filings and the day should drop below 100: ${r && r.filings.score}, ${G[2] && G[2].score}`);
  else ok(`(3) missing, wrong folder, renamed, filed twice, empty, in a subfolder, label dropped: filings ${r.filings.score}%, Day 2 ${G[2].score}%, each named: ${want.map(([d]) => `${d.id} ${I[d.id][1]} (${I[d.id][3].slice(0, 60)})`).join('; ')}`);
  if (want.some(([d]) => I[d.id] && I[d.id][1] === 'part' && !(I[d.id][4] > 0 && I[d.id][4] < 1))) fail(`(3) a ◐ document should earn the share of its checks it passed: ${JSON.stringify(want.map(([d]) => I[d.id]))}`);
  if (want.some(([d]) => I[d.id] && /LSH-2026-MVA-000041_Doe-John_/.test(I[d.id][3]))) fail('(3) a wrong name should say which part is off, not give the whole name away');
  if (!(G[2].issues || []).some((x) => /Missing from the Drive/.test(x))) fail(`(3) the day's notes should name what is missing: ${JSON.stringify(G[2].issues)}`);
}

/* ---------- 4. an open day: a document still due is ○ still to do, counted 0 ---------- */
progress({ 11: { done: true, score: 90 }, 12: { done: true, score: 90 }, 13: { lastSlide: 4 } });
const d3 = plan[3];
for (const d of d3.slice(1)) await put(d);
G = await grade();
{
  const r = rowOf(G[3]), x = items(G[3])[d3[0].id];
  if (!r || !x || x[1] !== 'todo' || r.filings.todo !== 1 || r.filings.score === 100 || r.got >= r.max) fail(`(4) Day 3 open, one document not filed yet: it should be ○ still to do and count 0: ${JSON.stringify({ x, f: r && r.filings && { todo: r.filings.todo, score: r.filings.score }, got: r && r.got })}`);
  else ok(`(4) Day 3 open: ${d3[0].id} is ○ "${F.FILINGS_RUBRIC.marks.todo[1]}" and counts 0 (filings ${r.filings.score}%, ${r.filings.filed} of ${r.filings.total} filed: never 100% while one is due)`);
  if (G[4]) fail('(5) Day 4, not reached, should not be graded');
}
// (never 100% while one is off, however many there are: 199 of 200 ✓ rounds to 100, and is held at 99)
{
  const many = Array.from({ length: 200 }, (_, i) => ({ id: 'X' + i, title: 'x', folder: 'medical' }));
  const S = { copyOf: (id) => (id === 'X0' ? null : { id: 'f' + id, name: 'n', path: 'H' }), where: () => true, readingOf: () => null };
  const r = F.gradeFilings(2, many, S, { saved: [] }, { byFile: {} }, { open: true, homes: { medical: 'H' } });
  if (r.filings.score !== 99) fail(`(4) 199 of 200 filed should show 99%, never 100%: ${r.filings.score}`);
  else ok('(4) 199 of 200 filed shows 99%, never 100%');
}

/* ---------- 6. the runs: the hourly one picks up a filed document, the nightly one adds no Google request ---------- */
{
  // the progress copy (the dashboard chip and the Scores sheet)
  store.set('cm:progress:' + tid, JSON.stringify({ traineeId: tid, data: { 'day-progress': { 11: { done: true }, 12: { done: true }, 13: { lastSlide: 4 } } } }));
  // a document filed now: the drive is active, and the next hourly run grades it with no page open
  await call({ action: 'grade', filed: [] }, t);   // (graded once, so the run below has something newer to see)
  const before = rec().gradedAt;
  await new Promise((r) => setTimeout(r, 15));
  await put(d3[0]);
  await worker.scheduled({ cron: '0 * * * *', scheduledTime: Date.parse('2026-12-22T15:00:00Z') }, env, { waitUntil() {} });
  const after = rec(), x = items(after.grades[3])[d3[0].id];
  if (!(after.gradedAt > before) || !x || x[1] !== 'ok') fail(`(6) the hourly run should grade a drive whose trainee filed a document: ${JSON.stringify({ before, after: after.gradedAt, x })}`);
  else ok(`(6) a document filed → the drive is active → the hourly run grades it: ${d3[0].id} ✓ with no page open`);
  const p = JSON.parse(store.get('cm:progress:' + tid)), dg = (p.data || {})['drive-grades'] || {};
  if (!dg[1] || !dg[3] || !dg[3].filings || dg[3].filings.total !== d3.length || dg[3].filings.todo !== 0) fail(`(6) the trainee's progress should carry each day's grade and its filings in short: ${JSON.stringify(dg[3])}`);
  else ok(`(6) the progress copy carries Days ${Object.keys(dg).join(', ')} with their filings (Day 3: ${dg[3].filings.filed} of ${dg[3].filings.total}, ${dg[3].score}%)`);

  // the nightly run, twice from the same drive: with the filings and without (the plan emptied): the same Google requests
  const runOnce = async (withPlan) => {
    F._resetFilingPlan(withPlan ? null : {});
    const r = rec(); delete r.gradedAt; delete r.grades; store.set(driveKey, JSON.stringify(r)); store.delete('cm:drivework-run');
    google = 0; kvOps = 0;
    await worker.scheduled({ cron: '0 7 * * *' }, env, { waitUntil() {} });
    const out = JSON.parse(store.get('cm:drivework-run') || '{}');
    return { google, kvOps, out, grades: rec().grades || {} };
  };
  const without = await runOnce(false), withF = await runOnce(true);
  F._resetFilingPlan(null);
  if (!rowOf(withF.grades[2])) fail(`(6) the nightly run should grade the filings: ${JSON.stringify(Object.keys(withF.grades))}`);
  if (withF.google !== without.google) fail(`(6) the filings should add no Google request to the nightly run: ${withF.google} with them, ${without.google} without`);
  const budget = 40, kvBudget = 800;
  if (!(withF.out.subrequests <= budget) || !(withF.out.kvOps <= kvBudget)) fail(`(6) the nightly run should stay within its budget: ${withF.out.subrequests} subrequests, ${withF.out.kvOps} KV operations`);
  if (withF.kvOps - without.kvOps > 2) fail(`(6) the filings should cost at most a KV read or two a drive: ${withF.kvOps} with them, ${without.kvOps} without`);
  if (!failures.length) ok(`(6) the nightly run grades the filings from the listing it already took: ${withF.google} Google requests with or without them, ${withF.out.subrequests} of ${budget} subrequests, ${withF.out.kvOps} of ${kvBudget} KV operations (+${withF.kvOps - without.kvOps} for the filings)`);
}

if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
console.log('\n📂 Day N filings: checked on the Drive from the course\'s own plan, scored out of every expected document, automatically: all good.');
