// ⚡ Scripts a returning trainee's browser keeps, instead of asking about each one on every visit. Workers serves every file
// with "Cache-Control: max-age=0, must-revalidate", so each visit the browser asked the server about all ~110 scripts the
// page loads before it could start (about 2–3 seconds on a typical connection, even with nothing changed).
//   - Every js/<name>.js is copied to v/<fingerprint of its content>/js/<name>.js, and v/manifest.json lists them
//     ({"js/<name>.js": "<fingerprint>"}).
//   - As the Worker serves a page, stampAssets (worker.js) points each <script src="/js/<name>.js"> in the manifest at
//     /v/<fingerprint>/js/<name>.js?v=<fingerprint>. A script missing from the manifest (or no manifest: a run without this
//     build) keeps /js/<name>.js?v=<its ETag>, as before.
//   - _headers lets browsers keep anything under /v/ for a year without asking: the address holds the file's fingerprint,
//     so a changed file has a new address and is fetched at once. Scripts loaded by name, images and the pages themselves
//     are served exactly as before.
//   - Run at every deploy and preview (wrangler.json build.command). v/ is not committed (.gitignore).
// Usage: node build/script-cache.cjs           (writes v/)
//        node build/script-cache.cjs --check   (changes nothing: counts the scripts it would copy)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'v'), check = process.argv.includes('--check');
const files = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => /\.js$/.test(f)).sort();
if (check) { console.log(`script-cache: ${files.length} scripts in js/ would be copied to /v/<fingerprint>/`); process.exit(0); }
fs.rmSync(OUT, { recursive: true, force: true });
const manifest = {};
for (const f of files) {
  const rel = 'js/' + f, buf = fs.readFileSync(path.join(ROOT, rel));
  const v = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
  const dest = path.join(OUT, v, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  manifest[rel] = v;
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest) + '\n');
console.log(`script-cache: ${files.length} scripts copied to /v/<fingerprint>/ (kept by browsers for a year); v/manifest.json written`);
