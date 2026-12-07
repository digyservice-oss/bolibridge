// Builds the deployable site into dist/ (no dependencies). Used by Hostinger, GitHub Actions and package.sh.
// Adds ?v=<build id> to local css/js links so phones never keep an old version.
import {cpSync, rmSync, mkdirSync, writeFileSync, readFileSync} from 'node:fs';
const files = ['index.html', 'manifest.webmanifest', 'sw.js', '.htaccess', 'robots.txt', 'sitemap.xml', 'assets', 'app', 'admin', 'content'];
rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const f of files) cpSync(f, `dist/${f}`, {recursive: true});
writeFileSync('dist/.nojekyll', '');
const v = Date.now().toString(36);
for (const f of ['dist/index.html', 'dist/app/index.html']) {
  const s = readFileSync(f, 'utf8').replace(/((?:src|href)="(?!https?:)[^"]+\.(?:js|css))"/g, `$1?v=${v}"`);
  writeFileSync(f, s);
}
writeFileSync('dist/sw.js', readFileSync('dist/sw.js', 'utf8').replace(/const V = '[^']+'/, `const V = 'bb-${v}'`));
console.log('Built dist/ version', v);
