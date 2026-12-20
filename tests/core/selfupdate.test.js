import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
const yazl = require('yazl');
const { parseSha256, canSelfUpdate, buildSwapScript, verifyFile, extractUpdate, EXE } = require('../../app/core/selfupdate.js');
const { pickUpdate } = require('../../app/core/releases.js');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'c33su-'));
function makeZip(file, entries) {
  return new Promise((res) => {
    const z = new yazl.ZipFile();
    for (const [name, text] of Object.entries(entries)) z.addBuffer(Buffer.from(text), name);
    z.outputStream.pipe(fs.createWriteStream(file)).on('close', res);
    z.end();
  });
}
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const H = 'a'.repeat(64);

describe('release with checksum', () => {
  it('reads "sha256: <hex>" from the release notes and the zip size', () => {
    expect(parseSha256(`Fixes.\n\nsha256: ${H}\n`)).toBe(H);
    expect(parseSha256('no checksum')).toBeNull();
    const rel = { tag_name: 'v0.1.2', html_url: 'https://github.com/x/y/releases/tag/v0.1.2', body: `notes\nsha256: ${H}`,
      assets: [{ name: 'Club-33-Overlays-0.1.2-alpha-win-x64.zip', size: 1234, browser_download_url: 'https://github.com/x/y/releases/download/v0.1.2/a-win-x64.zip' }] };
    expect(pickUpdate('0.1.1', rel)).toMatchObject({ version: '0.1.2', sha256: H, size: 1234, zip: true });
  });
});

describe('can this copy update itself?', () => {
  it('yes for a normal unzipped folder we can write to', () => {
    const dir = tmp(); fs.mkdirSync(path.join(dir, 'resources')); fs.writeFileSync(path.join(dir, 'resources', 'app.asar'), 'x'); fs.writeFileSync(path.join(dir, EXE), 'x');
    expect(canSelfUpdate({ isPackaged: true, execPath: path.join(dir, EXE), platform: 'win32' })).toMatchObject({ ok: true, installDir: dir });
  });
  it('no when running from source, off Windows, or the folder is not an app folder', () => {
    const dir = tmp();
    expect(canSelfUpdate({ isPackaged: false, execPath: path.join(dir, EXE), platform: 'win32' }).ok).toBe(false);
    expect(canSelfUpdate({ isPackaged: true, execPath: path.join(dir, EXE), platform: 'linux' }).ok).toBe(false);
    expect(canSelfUpdate({ isPackaged: true, execPath: path.join(dir, EXE), platform: 'win32' }).ok).toBe(false);   // no resources/app.asar
  });
});

describe('download check + unpack', () => {
  it('accepts the right file, rejects wrong size or checksum', async () => {
    const d = tmp(), f = path.join(d, 'u.zip');
    await makeZip(f, { [EXE]: 'exe', 'resources/app.asar': 'asar' });
    const size = fs.statSync(f).size;
    expect(verifyFile(f, { size, sha256: sha(f) })).toBe(true);
    expect(() => verifyFile(f, { size: size + 1, sha256: sha(f) })).toThrow(/size/);
    expect(() => verifyFile(f, { size, sha256: H })).toThrow(/checksum/);
    expect(() => verifyFile(f, { size, sha256: null })).toThrow(/checksum/);
  });
  it('unpacks a real app zip and refuses one that is not the app', async () => {
    const d = tmp(), good = path.join(d, 'g.zip'), bad = path.join(d, 'b.zip');
    await makeZip(good, { [EXE]: 'exe', 'resources/app.asar': 'asar', 'locales/en-US.pak': 'x' });
    await makeZip(bad, { 'readme.txt': 'hi' });
    const out = await extractUpdate(good, path.join(d, 'out'));
    expect(fs.readFileSync(path.join(out, 'resources', 'app.asar'), 'utf8')).toBe('asar');
    await expect(extractUpdate(bad, path.join(d, 'out2'))).rejects.toThrow(/not a Club 33 Overlays/);
  });
});

describe('swap script', () => {
  it('waits for the app to close, copies without deleting anything, restarts it, and logs', () => {
    const s = buildSwapScript({ sourceDir: 'C:\\Users\\zac\\AppData\\Roaming\\Club 33 Overlays\\updates\\0.1.2\\app', installDir: 'C:\\Games\\Club 33', logFile: 'C:\\t\\update.log' });
    expect(s).toMatch(/tasklist \/FI "IMAGENAME eq Club 33 Overlays\.exe"/);
    expect(s).toMatch(/robocopy "C:\\Users\\zac\\AppData\\Roaming\\Club 33 Overlays\\updates\\0\.1\.2\\app" "C:\\Games\\Club 33" \/E/);
    expect(s).not.toMatch(/\/MIR|\/PURGE|\brd\b|\bdel\b.*Games/i);
    expect(s).toMatch(/start "" "C:\\Games\\Club 33\\Club 33 Overlays\.exe"/);
    expect(s).toMatch(/update\.log/);
    expect(s.split('\r\n').length).toBeGreaterThan(5);   // Windows line endings
  });
  it('refuses paths that would break the script', () => {
    expect(() => buildSwapScript({ sourceDir: 'C:\\a"&calc', installDir: 'C:\\b', logFile: 'C:\\l' })).toThrow();
    expect(() => buildSwapScript({ sourceDir: 'C:\\a', installDir: 'C:\\b%PATH%', logFile: 'C:\\l' })).toThrow();
  });
});
