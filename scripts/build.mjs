// Builds the deployable site into dist/ (no dependencies). Used by Hostinger, GitHub Actions and package.sh.
import {cpSync, rmSync, mkdirSync, writeFileSync} from 'node:fs';
const files = ['index.html', 'manifest.webmanifest', 'sw.js', '.htaccess', 'robots.txt', 'sitemap.xml', 'assets', 'app', 'admin', 'content'];
rmSync('dist', {recursive: true, force: true});
mkdirSync('dist');
for (const f of files) cpSync(f, `dist/${f}`, {recursive: true});
writeFileSync('dist/.nojekyll', '');
console.log('Built dist/');
