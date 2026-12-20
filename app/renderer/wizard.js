(function () {
'use strict';
// First-run setup: 10 steps, each with plain instructions. Re-runnable from the tray.
const { h, clear } = window.C33;
const root = document.getElementById('step-root');
const btnNext = document.querySelector('button.next');
const btnBack = document.querySelector('button.back');
const btnSkip = document.querySelector('button.skip');
let st = null, idx = 0, packs = [];
const answers = { name: '', character: '', packs: ['enshrouded'], logEnabled: true, logPath: null, panels: null, hotkeys: null, hotkeyFailed: [], controller: null };
let padSeen = false;
const practice = { 'overlay-toggled': false, 'overlay-moved': false, 'overlay-resized': false, 'overlay-locked': false };
let practiceSkipped = false;

const STEPS = [
  { title: 'Welcome to Club 33 Overlays', render: () => [
    h('p', {}, 'Club 33 Overlays puts a small, movable window on top of your game with the things you care about: what you\'re crafting, what you still need, your next quest and quick search.'),
    h('p', {}, 'This setup takes about two minutes. You can run it again any time from the tray icon (bottom-right of your taskbar) → ', h('b', {}, 'Run setup again'), '.'),
    h('div', { class: 'card' }, h('b', {}, 'Safe for your account: '), 'the app never changes game files and never touches game memory. It looks at Enshrouded\'s own text log (to know when you open a menu), its display setting, and — only when you press Import — a temporary copy of your character save.'),
  ] },
  { title: 'Your name and character', valid: () => answers.name.trim().length > 0, render: () => [
    h('p', {}, 'Your progress (quests, recipes, builds) is saved per character, so you can track more than one.'),
    h('label', { class: 'block' }, 'Your name'),
    h('input', { type: 'text', class: 'user-name', value: answers.name, placeholder: 'e.g. Jason', oninput: (e) => { answers.name = e.target.value; updateNav(); } }),
    h('label', { class: 'block' }, 'Character name (optional)'),
    h('input', { type: 'text', class: 'char-name', value: answers.character, placeholder: 'e.g. Embra the Flameborn', oninput: (e) => { answers.character = e.target.value; } }),
    h('p', { class: 'small dim' }, 'You can add more characters later from the main window ("+ Character") or switch from the overlay.'),
  ] },
  { title: 'Choose your games', valid: () => answers.packs.length > 0, render: () => [
    h('p', {}, 'Pick the games you want an overlay for. More games will arrive in updates.'),
    h('div', {}, packs.map((p) => h('label', { class: 'block' }, h('input', { type: 'checkbox', checked: answers.packs.includes(p.id),
      onchange: (e) => { answers.packs = e.target.checked ? [...new Set([...answers.packs, p.id])] : answers.packs.filter((x) => x !== p.id); updateNav(); } }), ' ', p.name))),
  ] },
  { title: 'Set Enshrouded to Borderless', render: (box) => {
    const status = h('div', { class: 'status unknown' }, 'Checking…');
    const check = async () => {
      const r = await window.c33.setup('windowMode');
      status.className = `status ${r && r.ok === true ? 'ok' : r && r.ok === false ? 'bad' : 'unknown'}`;
      status.textContent = r ? (r.ok === false ? `${r.text} — switch it using the steps above, then press Re-check.` : r.ok ? `${r.text} — the overlay can show over the game.` : r.text) : "Couldn't find Enshrouded's settings file.";
    };
    setTimeout(check, 0);
    return [
      h('p', {}, 'Windows can\'t draw anything over a game in exclusive Fullscreen, so Enshrouded needs to run Borderless (or Windowed). It looks the same.'),
      h('ol', {}, h('li', {}, 'Start Enshrouded.'), h('li', {}, 'Open ', h('b', {}, 'Settings → Display → Window Mode'), '.'), h('li', {}, 'Choose ', h('b', {}, 'Borderless'), ' (or Windowed) and apply.')),
      h('p', { class: 'small dim' }, 'In Enshrouded open Settings → Display → Window Mode and choose Borderless (or Windowed). The overlay can\'t appear over Fullscreen.'),
      status, h('button', { onclick: check }, 'Re-check'),
      h('p', { class: 'small dim' }, 'You can finish setup now and change the setting later; the overlay just won\'t show over the game until you do.'),
    ];
  } },
  { title: 'Find the game log', render: () => {
    const pathLine = h('div', { class: 'status unknown' }, 'Looking for Enshrouded…');
    setTimeout(async () => {
      if (!answers.logPath) { const d = await window.c33.setup('detect'); answers.logPath = d && d.logPath; }
      pathLine.className = `status ${answers.logPath ? 'ok' : 'bad'}`;
      pathLine.textContent = answers.logPath ? `Found: ${answers.logPath}` : 'Not found automatically. Press Browse and pick enshrouded.log in your Enshrouded install folder.';
    }, 0);
    return [
      h('p', {}, 'Enshrouded writes a plain text log while you play. If you allow it, the overlay reads only that log to:'),
      h('ul', {}, h('li', {}, 'run a session timer when you enter a world'), h('li', {}, 'switch panels to match what you open (skill tree → your build, crafting → what you still need, map → where to farm)')),
      h('label', { class: 'block' }, h('input', { type: 'checkbox', checked: answers.logEnabled, onchange: (e) => { answers.logEnabled = e.target.checked; } }), ' Follow the game log (session timer, auto-switch panels)'),
      pathLine,
      h('button', { onclick: async () => { const p = await window.c33.setup('browse-log'); if (p) { answers.logPath = p; render(); } } }, 'Browse…'),
    ];
  } },
  { title: 'Pick your overlay panels', render: () => {
    const pack = packs.find((p) => p.id === 'enshrouded') || { panels: [] };
    if (!answers.panels) answers.panels = ((st.settings.overlay.enshrouded || {}).panels) || pack.panels.filter((p) => p.default).map((p) => p.id);
    return [
      h('p', {}, 'Choose what the overlay shows. Keep it short so it stays out of your way. You can change this later by running setup again.'),
      pack.panels.map((p) => h('label', { class: 'block' }, h('input', { type: 'checkbox', checked: answers.panels.includes(p.id),
        onchange: (e) => { answers.panels = e.target.checked ? [...answers.panels, p.id] : answers.panels.filter((x) => x !== p.id); } }), ' ', p.name)),
    ];
  } },
  { title: 'Hotkeys', render: () => {
    if (!answers.hotkeys) answers.hotkeys = { ...st.settings.hotkeys };
    const errs = h('div', { class: 'hk-errors' }, answers.hotkeyFailed.length ? `Another app is already using: ${answers.hotkeyFailed.map((f) => f.accel).join(', ')}. Pick a different key for ${answers.hotkeyFailed.length > 1 ? 'those' : 'that one'}.` : '');
    const field = (action, label) => [h('span', {}, label), h('input', { class: `hk-${action}`, value: answers.hotkeys[action] || '', title: 'Click, then press the key combination',
      onkeydown: (e) => { e.preventDefault(); const acc = accelFrom(e); if (acc) { answers.hotkeys[action] = acc; e.target.value = acc; } } })];
    return [
      h('p', {}, 'These work even while the game has focus. Click a box and press the keys you want (use Ctrl/Alt/Shift plus a letter).'),
      h('div', { class: 'hk' }, field('toggle', 'Show / hide the overlay'), field('lock', 'Lock — clicks pass through to the game'), field('pin', 'Always on top on/off'), field('main', 'Open the main window')),
      h('p', {}, h('button', { class: 'apply-hotkeys', onclick: async () => { const r = await window.c33.setSettings({ hotkeys: answers.hotkeys }); answers.hotkeyFailed = (r && r.hotkeys && r.hotkeys.failed) || []; render(); } }, 'Save hotkeys')),
      errs,
    ];
  } },
  { title: 'Controller', render: () => {
    if (!answers.controller) answers.controller = { enabled: true, combo: 'L3+R3', ...(st.settings.controller || {}) };
    const c = answers.controller;
    const label = { 'L3+R3': 'Click both sticks (L3 + R3)', 'VIEW+MENU': 'View + Menu (the two small middle buttons)', 'LB+RB+VIEW': 'LB + RB + View' };
    return [
      h('p', {}, 'Playing on a controller? Hold a button combo for 1 second and the overlay comes up, ready for your controller. Hold it again to go back to the game.'),
      h('label', {}, h('input', { type: 'checkbox', class: 'pad-enabled', checked: c.enabled, onchange: (e) => { c.enabled = e.target.checked; } }), ' Turn on controller access'),
      h('p', {}, 'Combo to hold: ', h('select', { class: 'pad-combo', onchange: (e) => { c.combo = e.target.value; } },
        Object.keys(label).map((k) => h('option', { value: k, selected: k === c.combo }, label[k])))),
      h('ul', {}, h('li', {}, 'In controller mode: D-pad moves, A selects, Y opens the full app, B goes back.'),
        h('li', {}, 'Pick a combo the game doesn\'t use for something you\'d trigger by accident.')),
      h('p', { class: 'small dim' }, `Not working? In Steam, set a controller chord (Steam → Controller settings for Enshrouded) to press ${(answers.hotkeys || st.settings.hotkeys).toggle} — that's your show/hide hotkey.`),
      h('p', { class: 'pad-status' }, padSeen ? '✓ Controller mode works!' : 'Try it now: hold the combo for 1 second (Windows, controller plugged in).'),
    ];
  } },
  { title: 'Try it out', valid: () => practiceSkipped || Object.values(practice).every(Boolean), enter: () => window.c33.setup('show-overlay'), render: () => {
    const hk = answers.hotkeys || st.settings.hotkeys;
    const item = (k, text) => h('li', { class: practice[k] ? 'done' : '' }, text);
    return [
      h('p', {}, 'The overlay is on your screen now. Try each of these — they tick off as you do them:'),
      h('ul', { class: 'practice' },
        item('overlay-toggled', `Hide it and show it again with ${hk.toggle} (or the ✕ button, then the hotkey)`),
        item('overlay-moved', 'Move it: drag the top bar'),
        item('overlay-resized', 'Resize it: drag any edge, or the orange corner'),
        item('overlay-locked', `Lock it with ${hk.lock} (clicks go through to the game), then press it again to unlock`)),
      h('p', { class: 'small dim' }, `Always on top is ${hk.pin}: turn it off when you want the overlay to stay behind other windows.`),
    ];
  } },
  { title: "You're all set", render: () => {
    const hk = answers.hotkeys || st.settings.hotkeys;
    return [
      h('p', {}, 'Cheat sheet (also in the tray menu → Hotkey cheat sheet):'),
      h('table', {}, [['Show / hide overlay', hk.toggle], ['Lock (click-through)', hk.lock], ['Always on top', hk.pin], ['Main window', hk.main], ...((answers.controller || st.settings.controller || {}).enabled ? [['Controller mode (hold 1s)', (answers.controller || st.settings.controller).combo]] : [])].map(([a, k]) => h('tr', {}, h('td', {}, a), h('td', {}, h('b', {}, k))))),
      h('ul', {}, h('li', {}, 'Pin recipes and plan upgrades in the main window — the overlay shows what you still need.'),
        h('li', {}, 'Everything marked ', h('span', { class: 'unverified' }, 'unverified'), ' isn\'t confirmed for the current game version yet.'),
        h('li', {}, 'Lost the overlay? Tray icon → Reset overlay position.')),
    ];
  } },
];

function accelFrom(e) {
  const k = e.key;
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(k)) return null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  if (!mods.length && !/^F\d{1,2}$/.test(k)) return null;
  const key = k.length === 1 ? k.toUpperCase() : k;
  return [...mods, key].join('+');
}

function updateNav() {
  const s = STEPS[idx];
  btnBack.disabled = idx === 0;
  btnNext.textContent = idx === STEPS.length - 1 ? 'Finish' : 'Next';
  btnNext.disabled = !!(s.valid && !s.valid());
  btnSkip.style.display = STEPS[idx].title === 'Try it out' ? '' : 'none';
}

function render() {
  const s = STEPS[idx];
  clear(document.getElementById('dots')).append(...STEPS.map((_, i) => h('span', { class: i === idx ? 'on' : i < idx ? 'past' : '' })));
  clear(root).append(h('h2', {}, s.title), h('div', { class: 'step' }, s.render()));
  updateNav();
}

function go(i) {
  const prev = idx;
  idx = Math.max(0, Math.min(STEPS.length - 1, i));
  if (idx !== prev && STEPS[idx].enter) STEPS[idx].enter();
  render();
}

async function finish() {
  const prof = await window.c33.listProfiles();
  if (answers.character.trim()) await window.c33.renameProfile(prof.active.id, answers.character.trim());
  const r = await window.c33.setSettings({
    user: { name: answers.name.trim() }, packs: { enabled: answers.packs },
    ...(answers.panels ? { overlay: { enshrouded: { panels: answers.panels } } } : {}),
    logFollower: { enabled: answers.logEnabled, path: answers.logPath || null },
    ...(answers.hotkeys ? { hotkeys: answers.hotkeys } : {}),
    ...(answers.controller ? { controller: answers.controller } : {}),
    setupDone: true,
  });
  answers.hotkeyFailed = (r && r.hotkeys && r.hotkeys.failed) || [];
  if (answers.hotkeyFailed.length) { go(6); return false; }   // a hotkey clashes: fix it before closing
  await window.c33.setup('finished');
  return true;
}

btnNext.addEventListener('click', async () => {
  if (idx === STEPS.length - 1) { if (await finish()) window.close(); return; }
  if (idx === 2) await window.c33.setSettings({ packs: { enabled: answers.packs } });   // practice step needs the overlay
  go(idx + 1);
});
btnBack.addEventListener('click', () => go(idx - 1));
btnSkip.addEventListener('click', () => { practiceSkipped = true; go(idx + 1); });
window.c33.onEvent((ev) => {
  if (ev.type in practice) { practice[ev.type] = true; if (STEPS[idx].title === 'Try it out') render(); }
  if (ev.type === 'pad-mode' && ev.on) { padSeen = true; if (STEPS[idx].title === 'Controller') render(); }
});

window.C33Wizard = { STEPS, go, finish, answers };
(async () => {
  st = await window.c33.getState();
  packs = st.packs;
  answers.name = st.settings.user.name || '';
  answers.logEnabled = st.settings.logFollower.enabled !== false;
  answers.logPath = st.settings.logFollower.path || null;
  answers.hotkeyFailed = (st.hotkeys && st.hotkeys.failed) || [];
  if (st.settings.packs.enabled.length) answers.packs = [...st.settings.packs.enabled];
  answers.character = st.profile.name === 'Main' ? '' : st.profile.name;
  render();
})();
})();
