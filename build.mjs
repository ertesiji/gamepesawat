// Bundles each version into one self-contained HTML file that opens anywhere, with no server and no side files.
// v2-quality-check: the jet flies by itself and the viewer picks the look (level 0 to 6). It takes its own files first, then those of src/v2.
// v3 is the playable game: its own entry in src/v3, with the wings reading the player's flight instead of the autopilot.
import { build } from 'esbuild';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
async function make(page, file, swap, entry = 'src/main.js') {
  const plugins = swap ? [{ name: 'version', setup(b) {
    const own = (f) => dirs.map((d) => resolve(d, f)).find(existsSync), dirs = [swap].flat();
    b.onResolve({ filter: /^\.\/((script|overlay|voice|fonts|controls|grade)\.js|sound\.m4a)$/ }, (a) => ({ path: own(basename(a.path)) ?? join(dirname(a.importer), a.path) }));
    const pilot = own('pilot.js') ?? ''; if (existsSync(pilot)) b.onResolve({ filter: /^\.\/flight\.js$/ }, (a) => (basename(a.importer) === 'wings.js' ? { path: pilot } : undefined));
  } }] : [];
  const out = await build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, plugins, loader: { '.woff2': 'binary', '.m4a': 'binary', '.css': 'text' } });
  const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const html = readFileSync(page, 'utf8').replace('<script src="dist/jet.js"></script>', () => `<script>${js}</script>`);
  if (!html.includes(js)) throw new Error('script placeholder missing in ' + page);
  writeFileSync(file, html); console.log(`${file} ${(html.length / 1024).toFixed(0)} KB`);
}
const only = process.argv[2]; // e.g. "node build.mjs v3"
await Promise.all([['v2-quality-check', 'src/v2/index.html', 'index-v2-quality-check.html', ['src/v2-quality-check', 'src/v2']], ['v3', 'src/v3/index.html', 'index-v3.html', 'src/v3', 'src/v3/main.js']].filter(([v]) => !only || v === only).map(([, ...a]) => make(...a)));
