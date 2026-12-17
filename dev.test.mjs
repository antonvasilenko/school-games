import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = import.meta.dirname;
const proc = spawn(process.execPath, [path.join(ROOT, 'dev.mjs')], {
  env: { ...process.env, PORT: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

const url = await new Promise((resolve, reject) => {
  proc.stdout.once('data', (chunk) => resolve(chunk.toString().trim()));
  proc.stderr.once('data', (chunk) => reject(new Error(chunk.toString())));
  proc.once('exit', (code) => reject(new Error(`exited early: ${code}`)));
});

const probeFile = path.join(ROOT, '_reload_probe.tmp');
try {
  // 1. Serves index.html with live-reload script injected
  const indexRes = await fetch(`${url}/`);
  assert.equal(indexRes.status, 200);
  const html = await indexRes.text();
  assert.match(html, /EventSource\('\/__reload'\)/);

  // 2. Blocks encoded path traversal outside root
  const travRes = await fetch(`${url}/..%2F..%2Fetc%2Fpasswd`);
  assert.equal(travRes.status, 403);

  // 3. Streams reload event when a file changes
  const ac = new AbortController();
  const sseRes = await fetch(`${url}/__reload`, { signal: ac.signal });
  assert.equal(sseRes.status, 200);
  const reader = sseRes.body.getReader();
  await reader.read(); // initial comment frame

  fs.writeFileSync(probeFile, 'ok');
  const { value } = await Promise.race([
    reader.read(),
    new Promise((_, rej) => setTimeout(() => rej(new Error('reload timeout')), 2000)),
  ]);
  assert.match(new TextDecoder().decode(value), /data: reload/);
  ac.abort();

  console.log('dev.mjs checks passed');
} finally {
  fs.rmSync(probeFile, { force: true });
  proc.kill('SIGTERM');
}
