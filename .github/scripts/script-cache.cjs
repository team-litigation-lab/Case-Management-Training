// @check node — scripts load from /v/<fingerprint>/ (browsers keep them a year) and fall back to /js/?v= without the build
// build/script-cache.cjs copies every js/*.js to v/<fingerprint>/js/ and writes v/manifest.json; stampAssets (worker.js)
// points the page's scripts there, and _headers lets browsers keep /v/* for a year. This checks that:
//   1. the build copies every script, byte for byte, under the fingerprint of its content, and lists it in the manifest;
//   2. a served page's local scripts (with or without a leading /) load from /v/<fingerprint>/js/<name>.js?v=<fingerprint>,
//      and that file is the one the build copied;
//   3. a stylesheet, or a script missing from the manifest, keeps /js/...?v=<ETag> as before, and so does every script
//      when there is no manifest (a run without the build);
//   4. _headers keeps /v/* for a year and touches nothing else.
// Builds into a temporary folder; changes nothing here. Usage: node .github/scripts/script-cache.cjs
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const ROOT = process.cwd(), failures = [], fail = (m) => failures.push(m);

// 1. the build, in a temporary copy
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'script-cache-'));
fs.mkdirSync(path.join(tmp, 'build')); fs.cpSync(path.join(ROOT, 'js'), path.join(tmp, 'js'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'build/script-cache.cjs'), path.join(tmp, 'build/script-cache.cjs'));
execFileSync(process.execPath, [path.join(tmp, 'build/script-cache.cjs')], { stdio: 'pipe' });
const manifest = JSON.parse(fs.readFileSync(path.join(tmp, 'v/manifest.json'), 'utf8'));
const scripts = fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js'));
for (const f of scripts) {
  const rel = 'js/' + f, v = manifest[rel], buf = fs.readFileSync(path.join(ROOT, rel));
  if (!v) { fail(`${rel} is not in v/manifest.json`); continue; }
  if (v !== crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16)) fail(`${rel}: the manifest's fingerprint isn't its content's`);
  const copy = path.join(tmp, 'v', v, rel);
  if (!fs.existsSync(copy) || !fs.readFileSync(copy).equals(buf)) fail(`${rel} wasn't copied whole to v/${v}/${rel}`);
}

// 2 + 3. stampAssets, lifted out of worker.js, with a stand-in for the static assets
const src = fs.readFileSync(path.join(ROOT, 'worker.js'), 'utf8');
const block = src.slice(src.indexOf('const STAMPS = new Map();'), src.indexOf('/* ---------- trainee IDs'));
if (block.length < 200 || !block.includes('scriptCache')) { console.log('Could not find stampAssets and scriptCache in worker.js'); process.exit(1); }
const scope = {}; new Function('out', block + '\nout.stampAssets = stampAssets;')(scope);
const env = (withManifest) => ({
  CF_VERSION_METADATA: { id: withManifest ? 'deploy-a' : 'deploy-b' },
  ASSETS: { fetch: async (req) => {
    const p = new URL(req.url).pathname.replace(/^\//, '');
    if (p === 'v/manifest.json') return withManifest ? new Response(JSON.stringify(manifest), { status: 200 }) : new Response('', { status: 404 });
    return new Response(null, { status: 200, headers: { ETag: `W/"etag-${p.replace(/[^a-z0-9]/gi, '')}"` } });
  } }
});
const req = new Request('https://cm.example/');
const [a, b] = scripts.slice(0, 2);
const page = `<script src="/js/${a}"></script><script src="js/${b}"></script><script src="/js/not-built.js"></script><link rel="stylesheet" href="/css/site.css">`;
(async () => {
  const out = await scope.stampAssets(env(true), req, page);
  for (const f of [a, b]) {
    const v = manifest['js/' + f], want = `src="/v/${v}/js/${f}?v=${v}"`;
    if (!out.includes(want)) fail(`with the manifest, js/${f} should load as ${want}: ${out}`);
    if (!fs.existsSync(path.join(tmp, 'v', v, 'js', f))) fail(`/v/${v}/js/${f} isn't a file the build wrote`);
  }
  if (!/src="\/js\/not-built\.js\?v=etagjsnotbuiltjs"/.test(out)) fail(`a script missing from the manifest should keep /js/?v=<ETag>: ${out}`);
  if (!/href="\/css\/site\.css\?v=etagcsssitecss"/.test(out)) fail(`a stylesheet should keep /css/?v=<ETag>: ${out}`);
  const plain = await scope.stampAssets(env(false), req, page);
  if (plain.includes('/v/')) fail(`without a manifest nothing should load from /v/: ${plain}`);
  if (!plain.includes(`src="/js/${a}?v=`)) fail(`without a manifest scripts should keep /js/?v=: ${plain}`);

  // 4. _headers
  const headers = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  if (headers.join('\n') !== '/v/*\n  Cache-Control: public, max-age=31536000, immutable') fail(`_headers should hold only the /v/* rule:\n${headers.join('\n')}`);

  fs.rmSync(tmp, { recursive: true, force: true });
  if (failures.length) { console.log('Script cache check FAILED:\n - ' + failures.join('\n - ')); process.exit(1); }
  console.log(`Script cache: ${scripts.length} scripts copied under their fingerprints, pages point at them, and the fallback holds.`);
})();
