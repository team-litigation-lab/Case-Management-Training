// @check node — The Backup Drive is auto-graded day by day from the Drive itself (Days 2–5, against an in-memory Google Drive)
// 🏅 The Backup Drive, auto-graded as the trainee goes (driveGrade in worker.js), against an in-memory Google Drive.
//
// A grade that can't be earned, or one that a trainee gets without doing the work, fails quietly: nobody sees it
// until a trainer asks why. So a trainee is played through Days 2–5 here, doing each day's job half right and then
// right, and each day's grade has to follow what is actually on the drive:
//   1. The grader's lists are the course's: each day's documents are CF_PACKETS["dN-drive"], each document's folder
//      is its folder in CM_CF_DOCS (js/cm-case-flow-docs.js).
//   2. Day 2, the pre-demand Backup Audit (d2-drive): backed up equals filed; current versions in their folders, the
//      replaced ones renamed SUPERSEDED with a date; the draft demand and exhibits labeled DRAFT. The colleague's misfiled
//      invoice (the drill of Day 2's Records and Bills side exercise, d2m2-files: laid once) counts on its File names row.
//   3. Day 3, the lien file behind the reductions (d3-drive): each lien paper in its folder, Peach State's interim
//      itemization kept and labeled SUPERSEDED with a date, backed up equals filed and a clean check. Its documents all
//      open on earlier days, so Day 3 is graded once the trainee has reached it (their saved "day-progress").
//   4. Day 4: 06 Liens deleted, found by a check, put back, a clean check after; the day's papers in 06 and 07.
//   5. Day 5: the litigation file in 09; the final audit, which a client folder moved under 04 Closed Files fails.
//   6. A trainer grades a trainee from their saved progress; a trainee can't; Unlink keeps the grades.
// Every day also carries the 🏷 File names row (.github/scripts/drive-naming.cjs checks that one name by name), so a day
// is only 100% here once its files are named the firm's way: the colleague's invoice renamed, the labels in their place.
//   7. A rule that came afterwards doesn't lower a day already passed: Day 2 done as it was taught before the rename
//      (the invoice moved, its drill laid before names were graded) is still 100%; and a misnamed Day 5 file lowers
//      Day 5 only. Each day's grade carries its File names row (`names`) and says the 🏷 note first (`issues`).
// Usage: node .github/scripts/drive-grades.cjs   (no server, no browser needed)
const fs = require('fs'); const path = require('path'); const { pathToFileURL } = require('url');
const SA = require('./drive-sa-fake.cjs');
const failures = []; const fail = (m) => failures.push(m);
const ok = (m) => console.log('ok  ' + m);

/* ---------- an in-memory Google Drive: only what worker.js asks of it ---------- */
const FOLDER = 'application/vnd.google-apps.folder';
const files = new Map(); let next = 0;
const make = (name, mimeType, parent) => { const id = 'g' + (++next); files.set(id, { name, mimeType, parents: parent ? [parent] : [], trashed: false }); return id; };
const trash = (id) => { const f = files.get(id); f.trashed = true; [...files].filter(([, x]) => x.parents[0] === id).forEach(([k]) => trash(k)); };
const byName = (name) => [...files].find(([, f]) => f.name === name && !f.trashed);
const reply = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const realFetch = global.fetch;
global.fetch = async (url, init = {}) => {
  const u = new URL(String(url)), method = init.method || 'GET';
  if (u.href === 'https://oauth2.googleapis.com/token') return reply({ access_token: 'AT', expires_in: 3600 });   // the service account's token
  if (u.host !== 'www.googleapis.com') return realFetch(url, init);
  if (u.pathname === '/upload/drive/v3/files') {
    const text = Buffer.from(init.body).toString('latin1');
    const meta = JSON.parse(text.split('\r\n\r\n')[1].split('\r\n--')[0]);
    const id = make(meta.name, 'application/pdf', meta.parents[0]);
    Object.assign(files.get(id), { description: meta.description || '', text });
    return reply({ id, webViewLink: 'https://drive/x' });
  }
  if (u.pathname === '/drive/v3/files' && method === 'POST') { const b = JSON.parse(init.body); return reply({ id: make(b.name, b.mimeType, (b.parents || [])[0]) }); }
  if (u.pathname === '/drive/v3/files' && method === 'GET') {
    const match = SA.qMatch(u.searchParams.get('q'));
    return reply({ files: [...files].filter(([, f]) => match(f)).map(([id, f]) => ({ id, name: f.name, mimeType: f.mimeType, parents: f.parents })) });
  }
  if (/^\/drive\/v3\/files\/[^/]+\/permissions$/.test(u.pathname)) return reply({ id: 'p' });
  const m = u.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/);
  if (m) { const f = files.get(m[1]); return f ? reply(SA.fileMeta(m[1], f)) : reply({ error: { message: 'File not found' } }, 404); }
  return reply({ error: { message: 'not in this test: ' + u.pathname } }, 500);
};

(async () => {
  const W = fs.readFileSync(path.join(process.cwd(), 'worker.js'), 'utf8');
  const docs = fs.readFileSync(path.join(process.cwd(), 'js/cm-case-flow-docs.js'), 'utf8');

  /* 1: the grader's lists are the course's */
  const DAY_DOCS = new Function(W.slice(W.indexOf('const DRIVE_DAY_DOCS ='), W.indexOf('const DRIVE_DOC =')) + '; return DRIVE_DAY_DOCS;')();
  const DOC = new Function(W.slice(W.indexOf('const DRIVE_DOC ='), W.indexOf('const DRIVE_PASS')) + '; return DRIVE_DOC;')();
  for (const n of [2, 3, 4, 5]) {
    const m = docs.match(new RegExp(`"d${n}-drive":\\s*(\\[[^\\]]*\\])`));
    const packet = m ? JSON.parse(m[1]) : null;
    if (!packet || JSON.stringify(packet.slice().sort()) !== JSON.stringify(DAY_DOCS[n].slice().sort())) fail(`Day ${n}'s graded documents ${JSON.stringify(DAY_DOCS[n])} aren't the activity's documents ${JSON.stringify(packet)}`);
  }
  Object.entries(DOC).forEach(([id, [folder]]) => {
    const m = docs.match(new RegExp(`\\{[^{}]*id:\\s*"${id}"[^{}]*\\}`)), f = m && (m[0].match(/folder:\s*"([^"]+)"/) || [])[1];
    if (f !== folder) fail(`${id} is graded against the "${folder}" folder, but the course files it in "${f}"`);
  });
  // …and each graded document's Type in a file name is the CMS category the course files it under (the filing panel's long names)
  const filing = fs.readFileSync(path.join(process.cwd(), 'js/cm-doc-filing.js'), 'utf8');
  const LONG = new Function('return ' + (filing.match(/const LONG = (\{[\s\S]*?\});/) || [])[1])();
  const CATS = JSON.parse((filing.match(/const CATEGORIES = (\[[^\]]*\]);/) || [])[1]);
  Object.entries(DOC).forEach(([id, [, , category]]) => {
    const m = docs.match(new RegExp(`\\{[^{}]*id:\\s*"${id}"[^{}]*\\}`)), cms = m && (m[0].match(/cms:\s*"([^"]+)"/) || [])[1];
    if (!category || category !== (LONG[cms] || cms) || !CATS.includes(category)) fail(`${id} is named with the Type of "${category}", but the course files it in the CMS under "${LONG[cms] || cms}"`);
  });
  ok("the grader's documents, folders and CMS categories are the course's");

  /* the Worker, a trainee with a built drive */
  const worker = (await import(pathToFileURL(path.join(process.cwd(), 'worker.js')).href)).default;
  const store = new Map();
  const env = { MASTER_ADMIN_PASSWORD: 'ci-pass', SESSION_SECRET: 'ci-secret', PORTAL_ONLY: 'off', ...SA.saEnv(),
    LSH_KV: { get: async (k) => store.has(k) ? store.get(k) : null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k),
      list: async ({ prefix = '' } = {}) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) } };
  const call = async (body, token) => { const res = await worker.fetch(new Request('http://x/api/drive', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) }), env, { waitUntil() {} }); return { status: res.status, body: await res.json().catch(() => null) }; };
  const auth = async (p, b) => (await (await worker.fetch(new Request('http://x' + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }), env, { waitUntil() {} })).json());
  const t = (await auth('/api/auth/trainee', { name: 'Ana Cruz', batch: 'B100926' })).token;
  const tid = (await auth('/api/auth/trainee', { name: 'Ana Cruz', batch: 'B100926' })).id;
  await call({ action: 'link', url: SA.folderUrl(make('LSH Case Backups', FOLDER)) }, t);
  const std = (await call({ action: 'status' }, t)).body.drive;
  const built = await call({ action: 'setup', layout: std.standard }, t);
  if (!built.body || !built.body.built) { console.log('Could not build the drive: ' + JSON.stringify(built.body)); process.exit(1); }
  const folderId = (p) => { const rec = JSON.parse(store.get('cm:drive:' + tid)); return rec.folders[p]; };
  const C = '01 Clients/Doe-John';
  const filed = [];
  const put = async (docId, kind, name) => { const r = await call({ action: 'put', docFolder: kind, name: name || `DOE-01_Doe-John_${docId}_2026-07-01.pdf`, b64: Buffer.from('%PDF-1.4 ' + docId).toString('base64url'), docId }, t); if (r.status !== 200) fail(`filing ${docId} failed: ${JSON.stringify(r.body)}`); filed.push(docId); return r.body; };
  const grade = async () => (await call({ action: 'grade', filed }, t)).body;
  const check = () => call({ action: 'check' }, t);
  const moveTo = (fileName, folderPath) => { const f = byName(fileName); f[1].parents = [folderId(folderPath)]; };
  const rename = (fileName, to) => { byName(fileName)[1].name = to; };
  const row = (g, label) => (g.rows || []).find((r) => r.label === label) || {};

  // nothing started: nothing graded
  let g = await grade();
  if (Object.keys(g.grades || {}).length) fail(`a day nobody has started was graded: ${JSON.stringify(g.grades)}`);

  /* 2: Day 2 — the colleague's invoice (the Records and Bills side exercise lays it) and the pre-demand Backup Audit */
  for (const [d, k] of [['RS12', 'medical'], ['RS13', 'medical'], ['RS15', 'medical'], ['RS25', 'bills']]) await put(d, k);
  const d1 = await call({ action: 'drill', day: 2 }, t), d2 = await call({ action: 'drill', day: 2 }, t);
  const drills = [...files.values()].filter((f) => /colleague/.test(f.name));
  if (d1.status !== 200 || d2.status !== 200 || drills.length !== 1) fail(`the Day 2 drill should lay one misfiled invoice, once: ${drills.length} laid`);
  if (drills[0] && drills[0].parents[0] !== folderId(`${C}/03 Medical Records`)) fail('the misfiled invoice should be in 03 Medical Records');
  // the drill says what the grade asks: move it AND rename it
  if (drills[0] && (!/rename it the firm's way/.test(drills[0].description) || !/04 Bills & Invoices/.test(drills[0].description) || !/move it there and rename it the firm's way/.test(drills[0].text))) fail(`the colleague's invoice should say "move it and rename it the firm's way", in its text and its Drive description: ${drills[0].description}`);
  g = (await grade()).grades[2];
  if (!g) fail('Day 2 should be graded once its drill is laid');
  // the audit, half right: the corrected MRI addendum in the bills folder, the MRI report filed and never backed up, an
  // unlabeled superseded worksheet and an unlabeled draft
  await put('RS72', 'medical'); await put('RS73', 'bills'); await put('RS95', 'settlement');
  // a copy lands under the name it was filed with; a label is added in Drive, as a fifth part
  await put('RS26', 'bills'); rename('DOE-01_Doe-John_RS26_2026-07-01.pdf', 'DOE-01_Doe-John_RS26_2026-07-01_SUPERSEDED-2026-07-10.pdf');
  await put('RS94', 'settlement');
  await put('RS33', 'insurance'); rename('DOE-01_Doe-John_RS33_2026-07-01.pdf', 'DOE-01_Doe-John_RS33_2026-07-01_DRAFT.pdf');
  await put('RS66', 'insurance');
  filed.push('RS16');   // filed in the CMS, never reached the drive
  moveTo('DOE-01_Doe-John_RS72_2026-07-01.pdf', `${C}/04 Bills & Invoices`);
  await check();
  g = (await grade()).grades[2];
  const n2 = JSON.stringify(g && g.rows);
  if (!g || g.score >= 100 || row(g, 'Backup matches the CMS').got >= 20 || row(g, 'Superseded versions').got >= 16 || row(g, 'Demand Package placed').got >= 12
    || !/not on the drive/.test(n2) || !/SUPERSEDED/.test(n2) || !/label it DRAFT/.test(n2)) fail(`Day 2 with a document not backed up, an unlabeled superseded worksheet and an unlabeled draft should lose points on each row and say why: ${n2}`);
  if (!n2.includes('belongs in 03 Medical Records')) fail('Day 2 should say where the misplaced MRI addendum belongs');
  moveTo('DOE-01_Doe-John_RS72_2026-07-01.pdf', `${C}/03 Medical Records`);
  await put('RS16', 'medical'); filed.pop();
  rename('DOE-01_Doe-John_RS94_2026-07-01.pdf', 'DOE-01_Doe-John_RS94_2026-07-01_SUPERSEDED.pdf');
  g = (await grade()).grades[2];
  if (!g || row(g, 'Superseded versions').got >= 16) fail(`SUPERSEDED with no replacing date beside it (only the name's own filing date) should not pass: ${JSON.stringify(g && g.rows)}`);
  // four other notes or more, and the 🏷 note is still the first of the day's issues
  if (!/^🏷/.test((g.issues || [])[0] || '') || g.names.wrong < 1) fail(`Day 2's issues should start with the 🏷 File names note: ${JSON.stringify(g.issues)}`);
  // a date that is no date doesn't make a label
  for (const bad of ['SUPERSEDED-1-1-11', 'SUPERSEDED-2026-02-31', 'SUPERSEDED-9999-12-31']) {
    rename('DOE-01_Doe-John_RS94_2026-07-01_SUPERSEDED.pdf', `DOE-01_Doe-John_RS94_2026-07-01_${bad}.pdf`);
    if (row((await grade()).grades[2], 'Superseded versions').got >= 16) fail(`"${bad}" is not a date the replacing version could carry, and should not pass the Superseded row`);
    rename(`DOE-01_Doe-John_RS94_2026-07-01_${bad}.pdf`, 'DOE-01_Doe-John_RS94_2026-07-01_SUPERSEDED.pdf');
  }
  rename('DOE-01_Doe-John_RS94_2026-07-01_SUPERSEDED.pdf', 'DOE-01_Doe-John_RS94_2026-07-01_SUPERSEDED-2026-07-01.pdf');
  rename('DOE-01_Doe-John_RS66_2026-07-01.pdf', 'DOE-01_Doe-John_RS66_2026-07-01_DRAFT.pdf');
  // the colleague's invoice moved to 04 but still named as it arrived: Day 2's File names row
  moveTo(drills[0].name, `${C}/04 Bills & Invoices`);
  await check();
  g = (await grade()).grades[2];
  if (!g || g.score === 100 || row(g, 'File names').got >= row(g, 'File names').max || !/colleague/.test(JSON.stringify(row(g, 'File names').notes))) fail(`Day 2 with the colleague's invoice moved but still named as it arrived should lose File names points: ${JSON.stringify(g)}`);
  // the day's grade carries the File names row by itself, and its 🏷 note leads what to put right
  if (!g.names || g.names.got !== row(g, 'File names').got || g.names.max !== 12 || g.names.wrong !== 1 || !/^🏷/.test((g.issues || [])[0] || '')) fail(`Day 2's grade should carry names {got, max, wrong} and the 🏷 note first: ${JSON.stringify([g.names, g.issues])}`);
  // Day 2 as it was taught before the rename: a drill laid before names were graded carries no stamp, and "moved" is still 100%
  const drillName = drills[0].name;
  const stamp = (on) => { const r = JSON.parse(store.get('cm:drive:' + tid)); if (on) r.drills[2].rule = on; else delete r.drills[2].rule; store.set('cm:drive:' + tid, JSON.stringify(r)); };
  const stamped = JSON.parse(store.get('cm:drive:' + tid)).drills[2].rule;
  if (!stamped) fail('a drill laid now should be stamped: its rename is part of the grade');
  stamp(0);
  let o = await grade(); g = o.grades[2];
  const listed = (o.drive.naming.report.list || []).find((x) => x.name === drillName);
  if (!g || g.score !== 100 || g.names.got !== 12 || g.names.wrong !== 0) fail(`Day 2 done as it was taught before (the invoice moved, not renamed, its drill laid before names were graded) should still be 100%: ${JSON.stringify(g)}`);
  if (!listed || listed.scored !== false || !/^DOE-01_Doe-John_RS25_\d{4}-\d{2}-\d{2}\.pdf$/.test(listed.want)) fail(`…with the invoice still listed for the trainee to rename, and the whole name to copy: ${JSON.stringify(listed)}`);
  stamp(stamped);
  rename(drills[0].name, 'DOE-01_Doe-John_Invoices_2026-07-01.pdf');
  g = (await grade()).grades[2];
  if (!g || g.score !== 100 || !g.passed) fail(`Day 2 done right should be 100%, renamed in Drive and all: ${JSON.stringify(g)}`);
  ok('Day 2: backed up equals filed, superseded versions renamed with their date, drafts labeled — read from the names in Drive; the colleague\'s invoice (laid once) renamed the firm\'s way');

  /* 3: Day 3 — the lien file behind the reductions. Every one of its papers opens on an earlier day, so in the course
     backing them up doesn't start it (drive-named-files.cjs checks that, with the course's documents): it is graded once
     the trainee reaches Day 3 (their saved "day-progress") */
  await put('RS40', 'liens'); await put('RS90', 'liens');
  store.set('cm:progress:' + tid, JSON.stringify({ traineeId: tid, data: { 'day-progress': { 12: { done: true }, 13: {} } } }));
  await put('RS91', 'liens'); await put('RS23', 'medical');
  filed.push('RS39');   // the UM correspondence filed in the CMS, not yet on the drive
  await check();
  g = (await grade()).grades[3];
  const n3 = JSON.stringify(g && g.rows);
  if (!g || g.score >= 100 || row(g, 'Lien papers backed up').got >= 20 || row(g, 'Superseded itemization').got >= 16 || row(g, 'Drive confirmed').got >= 12
    || !/belongs in 04 Bills & Invoices/.test(n3) || !/SUPERSEDED/.test(n3) || !/filed in the CMS but not on the drive/.test(n3)) fail(`Day 3 with the LOP ledger in 03, the interim itemization unlabeled and the UM correspondence not backed up should lose points on each row and say why: ${n3}`);
  moveTo('DOE-01_Doe-John_RS23_2026-07-01.pdf', `${C}/04 Bills & Invoices`);
  await put('RS39', 'insurance'); filed.pop();
  for (const bad of ['SUPERSEDED', 'SUPERSEDED-2026-02-31']) {
    rename(byName('DOE-01_Doe-John_RS90_2026-07-01.pdf') ? 'DOE-01_Doe-John_RS90_2026-07-01.pdf' : `DOE-01_Doe-John_RS90_2026-07-01_SUPERSEDED.pdf`, `DOE-01_Doe-John_RS90_2026-07-01_${bad}.pdf`);
    if (row((await grade()).grades[3], 'Superseded itemization').got >= 16) fail(`"${bad}" carries no replacing date, and should not pass the Superseded itemization row`);
    rename(`DOE-01_Doe-John_RS90_2026-07-01_${bad}.pdf`, 'DOE-01_Doe-John_RS90_2026-07-01.pdf');
  }
  rename('DOE-01_Doe-John_RS90_2026-07-01.pdf', 'DOE-01_Doe-John_RS90_2026-07-01_SUPERSEDED-2026-07-01.pdf');
  await check();
  g = (await grade()).grades[3];
  if (!g || g.score !== 100 || !g.passed) fail(`Day 3 done right should be 100%: ${JSON.stringify(g)}`);
  ok('Day 3: graded once reached; the lien papers in 06, 03, 04 and 05, the interim itemization labeled SUPERSEDED with a date, backed up equals filed, a clean check');

  /* 4: Day 4 */
  trash(folderId(`${C}/06 Liens & Reimbursement`));
  await check();
  g = (await grade()).grades[4];
  if (!g || row(g, 'Missing folder found').got !== 12 || row(g, 'Folder restored').got !== 0) fail(`Day 4 after the deletion and a check: found, not restored yet: ${JSON.stringify(g)}`);
  await call({ action: 'rebuild' }, t);
  await check();
  for (const [d, k] of [['RS41', 'liens'], ['RS42', 'liens'], ['RS84', 'liens'], ['RS85', 'liens'], ['RS86', 'liens'], ['RS44', 'settlement'], ['RS74', 'settlement']]) await put(d, k);
  // the deletion took Day 3's Peach State papers with 06: until they are filed again, Day 3's lien file is short
  if (row((await grade()).grades[3], 'Lien papers backed up').got >= 20) fail("Day 3's lien papers went with 06 Liens & Reimbursement: its Lien papers row should say so until they are filed again");
  for (const d of ['RS40', 'RS90', 'RS91']) { await put(d, 'liens'); filed.pop(); }
  rename('DOE-01_Doe-John_RS90_2026-07-01.pdf', 'DOE-01_Doe-John_RS90_2026-07-01_SUPERSEDED-2026-07-01.pdf');
  await check();
  if ((await grade()).grades[3].score !== 100) fail("Day 3 should be whole again once its lien papers are filed again after Day 4's drill");
  g = (await grade()).grades[4];
  if (!g || g.score !== 100) fail(`Day 4 done right should be 100%: ${JSON.stringify(g)}`);
  ok('Day 4: 06 Liens deleted, found by a check, put back and checked clean; the lien papers and the ledger in place');

  /* 5: Day 5 */
  for (const d of ['RS51', 'RS52', 'RS53', 'RS55', 'RS59', 'RS69', 'RS70']) await put(d, 'litigation');
  await check();
  g = (await grade()).grades[5];
  if (!g || g.score !== 100) fail(`Day 5 done right should be 100%: ${JSON.stringify(g)}`);
  byName('Doe-John')[1].parents = [folderId('04 Closed Files')];
  g = (await grade()).grades[5];
  if (!g || row(g, 'Final audit').got > 17 || !/leave the client folder where it is/.test(JSON.stringify(g.rows))) fail(`Day 5 with the client folder moved under 04 Closed Files should lose the final audit: ${JSON.stringify(g)}`);
  byName('Doe-John')[1].parents = [folderId('01 Clients')];
  ok('Day 5: the litigation file in 09, and the final audit, which a client folder moved to Closed Files fails');

  /* 7: one wrong name is charged once, on its own day; Day 5 is graded out of the 48 points the Worker reads */
  rename('DOE-01_Doe-John_RS53_2026-07-01.pdf', 'answer and defenses.pdf');
  let all = (await grade()).grades;
  if (all[5].score >= 100 || all[5].names.wrong !== 1 || !/^🏷/.test(all[5].issues[0])) fail(`a misnamed Day 5 file should lower Day 5: ${JSON.stringify(all[5])}`);
  [2, 3, 4].forEach((n) => { if (all[n].score !== 100 || all[n].names.got !== 12) fail(`a misnamed Day 5 file must not lower Day ${n}: ${JSON.stringify(all[n].names)} ${all[n].score}%`); });
  const total = (n) => all[n].rows.reduce((s, r) => s + r.max, 0);
  if (total(2) !== 60 || total(3) !== 60 || total(4) !== 60 || total(5) !== 48 || all[5].score !== Math.round(100 * all[5].rows.reduce((s, r) => s + r.got, 0) / 48)) fail(`the Worker grades 60 points on Days 2, 3 and 4 and 48 on Day 5: ${[2, 3, 4, 5].map(total)}`);
  rename('answer and defenses.pdf', 'DOE-01_Doe-John_RS53_2026-07-01.pdf');
  // a Day 2 name gone wrong later lowers Day 2, where it belongs, and no other day; a Day 3 name, Day 3
  rename('DOE-01_Doe-John_RS72_2026-07-01.pdf', 'mri addendum.pdf');
  all = (await grade()).grades;
  if (all[2].names.wrong !== 1 || all[2].score >= 100 || [3, 4, 5].some((n) => all[n].score !== 100)) fail(`a misnamed Day 2 document should lower Day 2 only: ${JSON.stringify([2, 3, 4, 5].map((n) => [n, all[n].score, all[n].names]))}`);
  rename('mri addendum.pdf', 'DOE-01_Doe-John_RS72_2026-07-01.pdf');
  rename('DOE-01_Doe-John_RS91_2026-07-01.pdf', 'peach state corrected.pdf');
  all = (await grade()).grades;
  if (all[3].names.wrong !== 1 || all[3].score >= 100 || [2, 4, 5].some((n) => all[n].score !== 100)) fail(`a misnamed Day 3 document should lower Day 3 only: ${JSON.stringify([2, 3, 4, 5].map((n) => [n, all[n].score, all[n].names]))}`);
  rename('peach state corrected.pdf', 'DOE-01_Doe-John_RS91_2026-07-01.pdf');
  if ((await grade()).grades[5].score !== 100) fail('with the names put back every day should be 100% again');
  ok('one wrong name is charged once, on its own day: a misnamed Day 5 file leaves Days 2, 3 and 4 whole; Day 5 is graded out of 48');

  /* 6: a trainer, a trainee, Disconnect */
  store.set('cm:progress:' + tid, JSON.stringify({ traineeId: tid, data: { 'day-progress': { 12: { done: true }, 13: {} }, 'doc-filing': Object.fromEntries(filed.map((d) => [d, { filed: true }])) } }));
  const admin = (await auth('/api/auth/admin', { passphrase: 'ci-pass' })).token;
  const gf = await call({ action: 'gradeFor', traineeId: tid }, admin);
  if (gf.status !== 200 || !gf.body.report || !gf.body.report.grades || gf.body.report.grades[5].score !== 100) fail(`a trainer should grade a trainee from their progress: ${JSON.stringify(gf.body).slice(0, 300)}`);
  if ((await call({ action: 'gradeFor', traineeId: tid }, t)).status !== 403) fail("a trainee could grade through the trainer's action");
  if (/"RT"|"AT"/.test(JSON.stringify(gf.body))) fail('the report carries a token');
  await call({ action: 'disconnect' }, t);
  const after = (await call({ action: 'report', traineeId: tid }, admin)).body.report;
  if (!after || !after.grades || !after.grades[2]) fail('Unlinking dropped the trainee\'s grades');
  ok("a trainer grades from the trainee's saved progress; a trainee can't; Unlink keeps the grades");

  if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
  console.log('\nThe Backup Drive is graded from the Drive itself, day by day: all good.');
})().catch((e) => { console.error(e); process.exit(1); });
