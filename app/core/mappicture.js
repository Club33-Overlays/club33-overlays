'use strict';
// The player's own picture of the game map (a screenshot they took). The app can't ship Keen Games' map, so each
// player brings theirs: we keep a copy in the app's data folder (never upload it) plus how it lines up with the map.
const fs = require('fs');
const path = require('path');

const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const MAX_BYTES = 60 * 1024 * 1024;
const num = (n) => typeof n === 'number' && Number.isFinite(n);
const okPoint = (p) => p && num(p.px) && num(p.py) && num(p.u) && num(p.v) && p.u >= 0 && p.u <= 1 && p.v >= 0 && p.v <= 1;

function createMapPicture(dir) {
  const metaFile = path.join(dir, 'map-picture.json');
  const readMeta = () => { try { return JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch { return null; } };
  const writeMeta = (m) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(metaFile, JSON.stringify(m)); };
  const drop = (m) => { if (m && m.file) { try { fs.unlinkSync(path.join(dir, m.file)); } catch { /* gone */ } } };
  return {
    use(src) {
      const ext = path.extname(String(src || '')).toLowerCase();
      if (!TYPES[ext]) return { ok: false, error: 'Pick a PNG, JPG or WebP picture.' };
      let st; try { st = fs.statSync(src); } catch { return { ok: false, error: 'That file could not be read.' }; }
      if (st.size > MAX_BYTES) return { ok: false, error: 'That picture is over 60 MB. Save it smaller and try again.' };
      const old = readMeta();
      const file = `map-picture${ext}`;
      fs.mkdirSync(dir, { recursive: true });
      if (old && old.file !== file) drop(old);
      fs.copyFileSync(src, path.join(dir, file));
      writeMeta({ file, align: null });
      return { ok: true };
    },
    get() {
      const m = readMeta();
      if (!m || !m.file) return null;
      let buf; try { buf = fs.readFileSync(path.join(dir, m.file)); } catch { return null; }
      return { url: `data:${TYPES[path.extname(m.file)]};base64,${buf.toString('base64')}`, align: m.align || null };
    },
    setAlign(al) {
      const m = readMeta();
      if (!m || !al || !okPoint(al.a) || !okPoint(al.b)) return false;
      const clean = (p) => ({ px: p.px, py: p.py, u: p.u, v: p.v, name: String(p.name || '').slice(0, 80) });
      writeMeta({ ...m, align: { a: clean(al.a), b: clean(al.b) } });
      return true;
    },
    remove() { drop(readMeta()); try { fs.unlinkSync(metaFile); } catch { /* none */ } },
  };
}

module.exports = { createMapPicture };
