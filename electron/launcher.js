// ALL THE GLORY launcher UI (talks to desktop/launcher-main.js through window.hfLauncher from preload.js).
// Everything shown from git or GitHub (titles, branch names) goes in with textContent, never as HTML.
'use strict';
const L = window.hfLauncher, $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const META = {
  stable: { name: 'Stable', dot: '#8fbf6a', blurb: 'The tested build. Recommended for playing with friends.' },
  latest: { name: 'Latest', dot: '#e8806a', blurb: 'Newest merged work. Updates itself when you press Play.' },
  pr:     { name: 'Pull request', dot: '#7aa7e0', blurb: 'Runs in its own folder; your other installs are untouched.' },
  local:  { name: 'Local folder', dot: '#c08ae0', blurb: 'No download, no git changes. Run npm run build there after editing, then press Play.' },
};
const C = { good: '#8fbf6a', warn: '#e8c43a', info: '#7aa7e0', local: '#c08ae0', bad: '#e8806a', dim: '#9a8f7c' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const niceDay = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? `${MONTHS[+m[2] - 1]} ${+m[3]}` : ''; };

let S = null, remote = null, lastErr = null, prs = null, prErr = '', busy = false, menuView = 'main', token = 0;

// ---------------------------------------------------------------- tabs
document.querySelectorAll('.tab').forEach(b => b.onclick = () => showPage(b.dataset.page));
function showPage(id) {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('on', x.dataset.page === id));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.id === 'page-' + id));
  closeMenu();
  if (id === 'notes') loadNotes();
}
$('allNotes').onclick = () => showPage('notes');

// ---------------------------------------------------------------- state
async function refresh(full) {
  const my = ++token;
  const s = await L.state();
  if (!s || my !== token) return;
  S = s;
  $('devBadge').hidden = !S.settings.devMode;
  $('devMode').checked = S.settings.devMode;
  $('localField').style.display = S.settings.devMode ? '' : 'none';
  $('localDir').textContent = S.settings.localDir || 'not set';
  $('path').textContent = 'Downloaded game: ' + S.cloneDir;
  if (document.activeElement !== $('name')) $('name').value = S.settings.name || '';
  showName();
  renderBar(); renderMenu();
  loadNews();
  if (full) {
    if (S.settings.devMode && !prs) loadPrs();
    remote = null; renderBar();
    const r = await L.check();
    if (my !== token) return;
    remote = r; renderBar();
  }
}
const cur = () => S && (S.profiles[S.settings.profile] || S.profiles.latest);

function describe(p) {   // -> { name, source, version, status, color, detail, btn }
  const m = META[p.id], o = { name: m.name, source: p.source, version: p.version, detail: m.blurb };
  if (p.id === 'stable' || p.id === 'latest') {
    const r = remote && remote.ok ? remote[p.id] : null;
    if (!p.installed) {
      o.status = 'Not downloaded yet'; o.color = C.warn; o.btn = 'Install & Play';
      o.version = r && r.remote ? `${r.remote} on GitHub` : 'not downloaded yet';
      o.detail = 'Downloads in a few seconds on Play' + (p.bundled ? ` (the app's own copy, ${p.bundled}, is used if that fails).` : '.');
    } else if (!remote) { o.status = 'Checking GitHub…'; o.color = C.dim; o.btn = 'Play'; }
    else if (!remote.ok) { o.status = 'Offline'; o.color = C.dim; o.btn = 'Play'; o.detail = remote.err + '. Play runs the installed version.'; }
    else if (r && r.behind > 0) {
      o.status = `${r.behind} update${r.behind === 1 ? '' : 's'} since you last played`; o.color = C.warn; o.btn = 'Update & Play';
      o.detail = `GitHub has ${r.remote}. Downloads in a few seconds.`;
    } else { o.status = 'Up to date'; o.color = C.good; o.btn = 'Play'; }
  } else if (p.id === 'pr') {
    o.name = p.number ? `Pull request #${p.number}` : 'Pull request';
    o.status = p.ok ? 'Testing an unmerged change' : 'No pull request chosen'; o.color = p.ok ? C.info : C.warn;
    o.detail = p.title ? `${p.title}. ${m.blurb}` : p.ok ? m.blurb : 'Click the profile to pick one.';
    o.btn = 'Play PR';
  } else {
    o.status = p.ok ? 'Runs your working copy as is' : 'Folder not set'; o.color = p.ok ? C.local : C.warn;
    o.detail = p.ok ? m.blurb : 'Choose your ALL THE GLORY checkout in Settings.';
    o.btn = 'Play local';
  }
  return o;
}

// ---------------------------------------------------------------- bottom bar + profile menu
function renderBar() {
  if (!S) return;
  const p = cur(), d = describe(p);
  $('profDot').style.background = META[p.id].dot;
  $('profName').textContent = ''; $('profName').append(d.name + ' ', el('span', '', '· ' + d.source));
  $('profVer').textContent = d.version;
  if (!busy) {
    $('status').textContent = lastErr ? 'Could not start' : d.status; $('status').style.color = lastErr ? C.bad : d.color;
    $('detail').textContent = lastErr || d.detail; $('play').textContent = d.btn;
  }
  $('play').disabled = busy || (p.id === 'local' && !p.ok) || (p.id === 'pr' && !p.ok);
}
function option(p, on) {
  const d = describe(p), b = el('button', 'opt' + (on ? ' on' : ''));
  b.setAttribute('role', 'option'); b.setAttribute('aria-selected', on ? 'true' : 'false');
  const dot = el('span', 'dot'); dot.style.background = META[p.id].dot;
  const t = el('span', 'pt'), n = el('span', 'pn', d.name + ' ');
  n.append(el('span', '', '· ' + d.source)); t.append(n, el('span', 'pv', d.version));
  b.append(dot, t);
  return b;
}
function renderMenu() {
  const m = $('menu'); m.textContent = '';
  if (!S) return;
  if (menuView === 'prs') {
    const back = el('button', 'opt', '← Back'); back.onclick = e => { e.stopPropagation(); menuView = 'main'; renderMenu(); };
    m.append(back, el('div', 'mhead', 'Open pull requests'));
    if (!prs) m.append(el('div', 'mnote', prErr || 'Loading…'));
    else if (!prs.length) m.append(el('div', 'mnote', 'No open pull requests.'));
    else prs.forEach(x => {
      const on = S.settings.profile === 'pr' && S.settings.pr === x.number;
      const b = option({ id: 'pr', number: x.number, source: x.branch, version: `${x.version} · ${x.author || ''}${x.draft ? ' · draft' : ''}`, ok: true }, on);
      b.querySelector('.pn').textContent = `#${x.number} ${x.title}`;
      b.onclick = () => pick('pr', x.number);
      m.append(b);
    });
    return;
  }
  ['stable', 'latest', 'pr', 'local'].forEach(id => {
    const p = S.profiles[id]; if (!p) return;
    if (id === 'pr') m.append(el('div', 'mhead', 'Developer'));
    const b = option(p, S.settings.profile === id);
    if (id === 'pr') b.onclick = e => { e.stopPropagation(); menuView = 'prs'; renderMenu(); if (!prs) loadPrs(); };
    else b.onclick = () => pick(id);
    m.append(b);
  });
}
async function pick(profile, pr) {
  closeMenu(); lastErr = null;
  await L.set({ profile, pr });
  if (profile === 'local' && !S.profiles.local.ok) showPage('settings');
  refresh(false);
}
function closeMenu() { $('menu').classList.remove('on'); $('prof').setAttribute('aria-expanded', 'false'); menuView = 'main'; }
$('prof').onclick = e => {
  e.stopPropagation();
  const open = !$('menu').classList.contains('on');
  if (!open) return closeMenu();
  menuView = 'main'; renderMenu(); $('menu').classList.add('on'); $('prof').setAttribute('aria-expanded', 'true');
};
$('menu').onclick = e => e.stopPropagation();
document.addEventListener('click', closeMenu);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

async function loadPrs() {
  const r = await L.prs();
  if (!r) return;
  if (r.ok) { prs = r.list; prErr = ''; } else { prs = null; prErr = r.err; }
  renderMenu();
  const s = await L.state(); if (s) { S = s; renderBar(); }   // the PR profile picks up its title and version
}

// ---------------------------------------------------------------- hero, what's new, patch notes
function fill(box, r, max) {
  box.textContent = '';
  const list = (r && r.list) || [];
  if (!list.length) { box.append(el('div', 'empty', (r && r.empty) || 'Nothing to show yet.')); return; }
  list.slice(0, max).forEach(n => { const i = el('div', 'item'); i.append(el('span', 'when', n.when), el('span', 'text', n.text)); box.append(i); });
}
async function loadNews() {
  const p = cur(), id = p.id;
  const r = await L.news(id, 12);
  if (!S || cur().id !== id) return;
  $('newsHead').textContent = `What's new in ${META[id].name}`;
  fill($('news'), r, 12);
  const top = r && r.list && r.list.find(n => n.hash);
  if (id === 'local') {
    $('heroKicker').textContent = 'Local folder';
    $('heroTitle').textContent = p.ok ? 'Your working copy' : 'Choose a folder';
    $('heroSub').textContent = p.ok ? `${p.source} · ${p.version}` : 'Settings → Local folder';
  } else if (id === 'pr') {
    $('heroKicker').textContent = p.number ? `Pull request #${p.number}` : 'Pull request';
    $('heroTitle').textContent = p.title || (p.number ? `#${p.number}` : 'Pick a pull request');
    $('heroSub').textContent = p.number ? `${p.source} · ${p.version}${p.author ? ' · ' + p.author : ''}` : 'Click the profile below to choose one.';
  } else if (top) {
    $('heroKicker').textContent = `Latest update · ${niceDay(top.day)}`;
    $('heroTitle').textContent = top.text;
    $('heroSub').textContent = `${META[id].name} · ${p.source} · ${top.when}`;
  } else {
    $('heroKicker').textContent = META[id].name;
    $('heroTitle').textContent = 'ALL THE GLORY';
    $('heroSub').textContent = 'Co-op extraction horror for squads of up to 8.';
  }
}
async function loadNotes() {
  const id = cur().id;
  $('notesSub').textContent = `${META[id].name}: from merged pull requests, newest first. Each update shows its date and commit, so two updates on the same day are easy to tell apart.`;
  fill($('allNews'), await L.news(id, 100), 100);
}

// ---------------------------------------------------------------- name and account (sidebar)
let acct = null;
function showName() {
  const n = S && S.settings.name;
  $('who').textContent = n || 'No name yet';
  $('avatar').textContent = (n || '?').slice(0, 1).toUpperCase();
  $('whoSub').textContent = !acct ? 'GitHub: checking…' : acct.ok ? 'GitHub: ' + acct.login + (acct.canPush ? ' · can push' : '') : [acct.msg, acct.hint && `(${acct.hint})`].filter(Boolean).join(' ');
}
async function saveName() {
  const v = $('name').value.trim();
  if (!v) { $('nameNote').textContent = ''; return; }
  const s = await L.set({ name: v });
  if (s) { S.settings.name = s.name; $('name').value = s.name; $('name').classList.remove('need'); $('nameNote').textContent = 'Saved'; setTimeout(() => $('nameNote').textContent = '', 1500); showName(); }
}
$('name').onchange = saveName;
$('name').onkeydown = e => { if (e.key === 'Enter') $('name').blur(); };
document.querySelector('.who').onclick = () => { showPage('settings'); $('name').focus(); };
document.querySelector('.who').style.cursor = 'pointer';
async function refreshAccount() {
  const a = await L.account(); if (!a) return;
  acct = a; showName();
  // developer mode turns on by itself for people who can push, unless they switched it off themselves
  if (S && a.canPush && !S.settings.devModeSet && !S.settings.devMode) refresh(true);
}

// ---------------------------------------------------------------- settings
$('devMode').onchange = async () => { await L.set({ devMode: $('devMode').checked }); prs = null; refresh(true); };
$('browse').onclick = async () => {
  const r = await L.browse(); if (!r) return;
  $('localNote').textContent = r.ok ? 'The Local folder profile runs this checkout as it is: no download, no git changes.' : r.err;
  $('localNote').className = 'note' + (r.ok ? '' : ' bad');
  refresh(false);
};
$('cfg').onclick = () => L.openConfig();
$('folder').onclick = () => L.openFolder();
$('change').onclick = async () => {
  const r = await L.login();
  $('changeSub').textContent = r && r.ok ? 'Finish signing in in the terminal, then come back here.' : 'Could not open a terminal: ' + (r && r.err);
};

// ---------------------------------------------------------------- play
L.onProgress(t => { if (busy) { $('detail').textContent = t; } });
$('play').onclick = async () => {
  if (busy) return;
  if (S && !S.settings.name) {   // first launch: friends need something to call you
    showPage('settings'); $('name').classList.add('need'); $('name').focus();
    $('nameNote').textContent = 'Pick a name first, then press Play.'; return;
  }
  busy = true; lastErr = null; closeMenu();
  $('play').disabled = true; $('play').textContent = '…';
  $('status').textContent = 'Starting…'; $('status').style.color = C.dim; $('detail').textContent = '';
  const r = await L.play();
  if (r && r.ok === false) {
    busy = false; lastErr = r.err || 'Something went wrong.';
    refresh(false);
  }
};
window.addEventListener('focus', () => { if (!busy) refreshAccount(); });
refresh(true); refreshAccount();
