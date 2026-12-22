import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = import.meta.dirname;

function pngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.deepEqual(buf.subarray(0, 8), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), `${filePath} must be PNG`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

// 1. Manifest checks
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
assert.equal(manifest.display, 'standalone');
assert.equal(manifest.start_url, './');
assert.equal(manifest.scope, './');
assert.ok(manifest.icons.length >= 2);
for (const icon of manifest.icons) {
  assert.ok(icon.src.startsWith('./'), `Icon src must be relative: ${icon.src}`);
  const full = path.join(ROOT, icon.src);
  assert.ok(fs.existsSync(full), `Missing icon file: ${icon.src}`);
}

// 2. Icon PNG dimensions
assert.deepEqual(pngDimensions(path.join(ROOT, 'icons/icon-192.png')), { width: 192, height: 192 });
assert.deepEqual(pngDimensions(path.join(ROOT, 'icons/icon-512.png')), { width: 512, height: 512 });
assert.deepEqual(pngDimensions(path.join(ROOT, 'icons/apple-touch-icon.png')), { width: 180, height: 180 });
assert.match(fs.readFileSync(path.join(ROOT, 'icons/icon.svg'), 'utf8'), /^<svg\b/);

// 3. Service worker checks
const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
for (const entry of ['./index.html', './days_of_week_de.html', './days_of_week_uk.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png']) {
  assert.ok(sw.includes(`'${entry}'`), `sw.js must pre-cache ${entry}`);
}
assert.match(sw, /\/__reload/, 'sw.js must bypass dev live-reload endpoint');

// 4. HTML pages wire manifest, icons, SW, and home button
for (const page of ['index.html', 'days_of_week_de.html', 'days_of_week_uk.html']) {
  const html = fs.readFileSync(path.join(ROOT, page), 'utf8');
  assert.match(html, /rel="manifest" href="\.\/manifest\.webmanifest"/, `${page} missing manifest link`);
  assert.match(html, /rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png"/, `${page} missing apple-touch-icon`);
  assert.match(html, /serviceWorker\.register\('\.\/sw\.js'\)/, `${page} missing sw.js registration`);
}

for (const game of ['days_of_week_de.html', 'days_of_week_uk.html']) {
  const html = fs.readFileSync(path.join(ROOT, game), 'utf8');
  assert.match(html, /id: 'home'/, `${game} missing home HUD button`);
  assert.match(html, /window\.location\.href = '\.\/'/, `${game} home button must navigate to ./`);
}

// 5. dev.mjs serves .webmanifest with correct MIME type
const devSrc = fs.readFileSync(path.join(ROOT, 'dev.mjs'), 'utf8');
assert.match(devSrc, /'\.webmanifest': 'application\/manifest\+json/);

console.log('PWA checks passed');
