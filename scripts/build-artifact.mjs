// Makes a copy of the web build (dist/) that runs from any folder, such as a
// Claude artifact: root-absolute asset paths become relative, and a <base>
// tag pins them to the page's own folder even after the router changes the
// address. Usage: npm run build:web && node scripts/build-artifact.mjs
import { cpSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = 'dist';
const out = 'dist-artifact';
rmSync(out, { recursive: true, force: true });
cpSync(src, out, { recursive: true });
rmSync(join(out, 'metadata.json'), { force: true });
// Artifact hosting reserves names that start with "_", so move the bundles.
renameSync(join(out, '_expo'), join(out, 'expo'));
const jsDir = join(out, 'expo/static/js/web');
for (const f of readdirSync(jsDir)) if (f.startsWith('_')) renameSync(join(jsDir, f), join(jsDir, `x${f}`));

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

for (const file of walk(out)) {
  if (!/\.(js|html|css)$/.test(file)) continue;
  let s = readFileSync(file, 'utf8');
  s = s
    .replace(/(["'(])\/_expo\//g, '$1./expo/')
    .replace(/(["'(])\/assets\//g, '$1./assets/')
    .replace(/expo\/static\/js\/web\/_/g, 'expo/static/js/web/x_')
    // Lazy route chunks resolve against the page's folder, not the router's current path.
    .replace('url:location.origin+location.pathname', 'url:document.baseURI').replace(/href="\/favicon\.ico"/g, 'href="./favicon.ico"');
  if (file.endsWith('index.html')) {
    const base = `<script>document.write('<base href="'+location.href.split('#')[0].split('?')[0].replace(/[^/]*$/,'')+'">')</script>`;
    const search =
      '<meta name="claude:search" content="A request and scheduling app for practices and agencies that send providers to patients&#39; homes. Patients, family members and caregivers request visits; office staff own each request with a due time, triage urgent ones, book repeating series and match visits to qualified providers by travel time; families follow a status page. Also provider pay, invoices and travel reimbursement PDFs, with a demo practice.">';
    s = s.replace('<meta charset="utf-8" />', `<meta charset="utf-8" />\n    ${base}`).replace('</title>', `</title>\n    ${search}`);
  }
  writeFileSync(file, s);
}
// Only the Ionicons font is used; drop the other icon fonts the build copies.
for (const file of walk(out)) {
  if (file.endsWith('.ttf') && !/Ionicons\./.test(file)) rmSync(file);
}
console.log('Wrote', out);
