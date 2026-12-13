// Makes the 720w tier of every seasonal frame listed in assets/seasons-next/frames.json,
// beside its large frame as NN/KK-small.webp. Same recipe as the listing derivatives
// (ImageMagick, WebP quality 78), forced to the box of the photo's own small original so
// the layers register with it. Also checks the manifest against the files on disk.
//
//   node scripts/build-seasons-small.mjs [--check] [--force]
//
// --check is structural only: missing, wrong-sized or off-table frames fail; pixels are not compared.
// Default builds regenerate every small frame, including same-sized replacements. --force remains accepted.
import { spawn } from 'node:child_process';
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';

const allowedFlags = new Set(['--check', '--force']);
const unknownFlags = process.argv.slice(2).filter(arg => !allowedFlags.has(arg));
if (unknownFlags.length) {
  console.error(`Usage: node scripts/build-seasons-small.mjs [--check] [--force] (unknown: ${unknownFlags.join(', ')})`);
  process.exit(2);
}

const root = 'assets/seasons-next';
const check = process.argv.includes('--check');
const manifest = JSON.parse(readFileSync(`${root}/frames.json`, 'utf8'));

// Read only the 30-byte WebP header; avoids loading full image payloads into RAM.
const headerBuf = Buffer.allocUnsafe(30);
function size(file) {
  const fd = openSync(file, 'r');
  let bytesRead;
  try {
    bytesRead = readSync(fd, headerBuf, 0, 30, 0);
  } finally {
    closeSync(fd);
  }
  if (bytesRead < 25 || headerBuf.toString('latin1', 0, 4) !== 'RIFF' || headerBuf.toString('latin1', 8, 12) !== 'WEBP') {
    throw new Error(`Not a WebP image: ${file}`);
  }
  const kind = headerBuf.toString('latin1', 12, 16);
  let w, h;
  if (kind === 'VP8 ') {
    if (bytesRead < 30 || headerBuf[23] !== 0x9d || headerBuf[24] !== 0x01 || headerBuf[25] !== 0x2a) {
      throw new Error(`Not a WebP image: ${file}`);
    }
    w = headerBuf.readUInt16LE(26) & 0x3fff;
    h = headerBuf.readUInt16LE(28) & 0x3fff;
  } else if (kind === 'VP8L') {
    const n = headerBuf.readUInt32LE(21);
    w = (n & 0x3fff) + 1;
    h = ((n >> 14) & 0x3fff) + 1;
  } else if (kind === 'VP8X') {
    if (bytesRead < 30) throw new Error(`Not a WebP image: ${file}`);
    w = headerBuf.readUIntLE(24, 3) + 1;
    h = headerBuf.readUIntLE(27, 3) + 1;
  } else {
    throw new Error(`Not a WebP image: ${file}`);
  }
  if (w <= 0 || h <= 0) throw new Error(`Invalid WebP dimensions: ${file}`);
  return [w, h];
}

function name(key) {
  if (!Number.isFinite(key) || key < 0 || !Number.isInteger(key * 2)) {
    throw new Error(`Invalid seasonal key: ${key}`);
  }
  return String(Math.floor(key)).padStart(2, '0') + (key % 1 ? 'h' : '');
}

function encodeSmall({ large, small, sw, sh }) {
  const tmp = join(dirname(small), `.${basename(small)}.tmp-${process.pid}.webp`);
  return new Promise((resolve, reject) => {
    const child = spawn('magick', [large, '-resize', `${sw}x${sh}!`, '-strip', '-quality', '78', tmp], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', error => {
      rmSync(tmp, { force: true });
      reject(error);
    });
    child.on('close', (code, signal) => {
      if (code !== 0) {
        rmSync(tmp, { force: true });
        reject(new Error(stderr.trim() || `magick failed (${signal ? `signal ${signal}` : `exit ${code}`}) for ${small}`));
        return;
      }
      try {
        renameSync(tmp, small);
        resolve();
      } catch (error) {
        rmSync(tmp, { force: true });
        reject(error);
      }
    });
  });
}

const problems = [], expected = new Set(['frames.json']), jobs = [];
let made = 0, kept = 0;
for (const [position, photo] of Object.entries(manifest.photos)) {
  const id = position.padStart(2, '0'), own = photo.original || [];
  const [width, height] = size(`assets/listing/${id}.webp`), [sw, sh] = size(`assets/listing/${id}-small.webp`);
  for (const key of photo.keys) {
    if (!Number.isFinite(key) || key < 0 || !Number.isInteger(key * 2) || !manifest.knots.includes(key) || key >= manifest.steps) {
      problems.push(`${id}: key ${key} is not on the timing table`);
      continue;
    }
    if (own.includes(key)) continue; // Served by the untouched original; never copied here.
    const keyName = name(key);
    const large = `${root}/${id}/${keyName}.webp`, small = `${root}/${id}/${keyName}-small.webp`;
    expected.add(`${id}/${keyName}.webp`).add(`${id}/${keyName}-small.webp`);
    if (!existsSync(large)) { problems.push(`${large} is missing`); continue; }
    const [w, h] = size(large);
    if (w !== width || h !== height) { problems.push(`${large}: ${w}x${h}, original is ${width}x${height}`); continue; }
    if (check && existsSync(small) && size(small).join() === [sw, sh].join()) { kept++; continue; }
    if (check) { problems.push(`${small} is missing or the wrong size`); continue; }
    jobs.push({ large, small, sw, sh });
  }
}

if (jobs.length) {
  const concurrency = Math.min(4, Math.max(1, availableParallelism()), jobs.length);
  let nextIndex = 0;
  try {
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (nextIndex < jobs.length) {
        const job = jobs[nextIndex++];
        await encodeSmall(job);
        made++;
      }
    }));
  } catch (error) {
    console.error(String(error.message || error));
    process.exit(1);
  }
}

for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const relPath = relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/');
  if (!expected.has(relPath)) problems.push(`${root}/${relPath} is not in frames.json`);
}
if (!manifest.tiers?.includes('small')) problems.push('frames.json must list "tiers": ["large", "small"] for the runtime to use this tier');

console.log(`${Object.keys(manifest.photos).length} photos, ${(expected.size - 1) / 2} frames per tier: ${made} small frames made, ${kept} structurally valid`);
problems.forEach(problem => console.error(`error: ${problem}`));
process.exit(problems.length ? 1 : 0);
