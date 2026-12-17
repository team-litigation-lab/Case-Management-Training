// @check node — Scripts and stylesheets are kept by the browser (_headers: a year, immutable), so every page that loads one is stamped with its fingerprint (served through the Worker), and nothing but a script or stylesheet sits in js/ or css/ without its own rule
// Why: with js/* and css/* cached for a year, a page that loaded one by its plain address would keep old code after a deploy.
// Only pages the Worker serves get ?v=<content fingerprint> (worker.js stampAssets), so every HTML file that loads /js/ or /css/
// must be in wrangler.json's assets.run_worker_first, and any other file under js/ or css/ (an image fetched by its plain
// address) must have its own _headers rule putting it back to "check every visit".
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '../..');
const fails = [], fail = (m) => { fails.push(m); console.log('FAIL ' + m); }, pass = (m) => console.log('PASS ' + m);
const rules = {}; let cur = null;
for (const line of fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\S/.test(line)) { cur = line.trim(); rules[cur] = rules[cur] || []; } else if (cur) rules[cur].push(line.trim());
}
for (const d of ['/js/*', '/css/*']) {
    const r = (rules[d] || []).join(' | ');
    if (/Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/.test(r)) pass(`_headers keeps ${d} a year (immutable)`); else fail(`_headers has no "Cache-Control: public, max-age=31536000, immutable" for ${d} (has: ${r || 'nothing'})`);
}
const files = execSync('git ls-files js css', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
for (const f of files.filter((f) => !/\.(m?js|css)$/.test(f))) {
    const r = (rules['/' + f] || []).join(' | ');
    if (/! Cache-Control/.test(r) && /Cache-Control:\s*public,\s*max-age=0,\s*must-revalidate/.test(r)) pass(`/${f} is not a script: checked every visit (its own _headers rule)`);
    else fail(`/${f} sits under js/ or css/ but is not a script or stylesheet: give it its own _headers rule (! Cache-Control, then Cache-Control: public, max-age=0, must-revalidate) or move it`);
}
const first = ((JSON.parse(fs.readFileSync(path.join(ROOT, 'wrangler.json'), 'utf8')).assets || {}).run_worker_first) || [];
const served = (p) => first.some((r) => r === p || (r.endsWith('*') && p.startsWith(r.slice(0, -1))));
const html = execSync("git ls-files '*.html'", { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
for (const f of html) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (!/\b(?:src|href)\s*=\s*["']\/?(?:js|css)\//.test(src)) continue;
    const p = '/' + f, bare = p.replace(/\.html$/, ''), ok = f === 'index.html' ? served('/') && served('/index.html') : served(p) && served(bare);
    if (ok) pass(`${f} loads scripts and is served through the Worker (stamped with fingerprints)`);
    else fail(`${f} loads /js/ or /css/ files but wrangler.json's run_worker_first doesn't send ${f === 'index.html' ? '/ and /index.html' : `${p} and ${bare}`} through the Worker: its scripts would not be fingerprinted and would stay cached a year`);
}
const worker = fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');
if (/async function stampAssets/.test(worker) && /stampAssets\(env, request/.test(worker)) pass('the Worker stamps the pages it serves (stampAssets)'); else fail('worker.js no longer stamps pages (stampAssets): the year-long cache in _headers would serve old scripts');
if (fails.length) { console.log(`\n${fails.length} problem(s).`); process.exit(1); }
console.log('\nScripts and stylesheets are cached safely.');
