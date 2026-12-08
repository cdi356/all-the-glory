// ALL THE GLORY launcher, main-process side: profiles, game versions through git, patch notes, and the GitHub account through
// the gh CLI. Everything runs with spawn (no shell) and a timeout, and never blocks the window.
//
// Profiles (what Play runs):
//   stable  the `main` branch      } both live in one git clone, <userData>/game, and update themselves on Play.
//   latest  the `dev` branch       } Until that clone exists, the game files bundled in the app (Resources/game) are used.
//   pr      an open pull request   developer mode: checked out into <userData>/game-pr (a git worktree of the clone),
//                                  so the other installs are never touched.
//   local   a folder on disk       developer mode: runs your own checkout exactly as it is. Never downloads, never runs git
//                                  commands that change anything.
// Versions are always shown as "<commit date> · <hash>" (2026.12.06 · 374bb4f), so two updates on one day differ.
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const { spawn } = require('child_process');
const { dialog, app } = require('electron');

const REPO = 'cdi356/all-the-glory', REPO_URL = 'https://github.com/cdi356/all-the-glory.git';
const TRACK = { stable: 'main', latest: 'dev' };
const PROFILES = ['stable', 'latest', 'pr', 'local'];
const ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0', GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1',
  PATH: [process.env.PATH, '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'].filter(Boolean).join(path.delimiter) };

// run a program: resolves { code, out, err, missing, timedOut } and never rejects
function run(cmd, args, o = {}) {
  return new Promise(res => {
    let out = '', err = '', done = false, timedOut = false, p;
    const fin = r => { if (done) return; done = true; clearTimeout(t); res({ out: out.trim(), err: err.trim(), code: -1, ...r }); };
    try { p = spawn(cmd, args, { cwd: o.cwd, env: ENV, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); }
    catch (e) { return res({ code: -1, out: '', err: e.message, missing: e.code === 'ENOENT' }); }
    const t = setTimeout(() => { timedOut = true; try { p.kill(); } catch {} }, o.timeout || 20000);
    p.stdout.on('data', d => { out += d; if (o.onLine) String(d).split(/\r?\n/).forEach(l => l && o.onLine(l)); if (out.length > 1e6) out = out.slice(-1e6); });
    p.stderr.on('data', d => { err += d; if (o.onLine) String(d).split(/\r?\n/).forEach(l => l && o.onLine(l)); if (err.length > 1e6) err = err.slice(-1e6); });
    p.on('error', e => fin({ missing: e.code === 'ENOENT', err: e.message }));
    p.on('close', code => fin({ code, timedOut }));
  });
}
const git = (cwd, args, o) => run('git', args, { cwd, ...o });
const short = e => (e.timedOut ? 'timed out' : (e.err || e.out || 'failed').split('\n').slice(-2).join(' ')).slice(0, 220);
const label = (day, hash) => (day ? day.replace(/-/g, '.') + ' · ' : '') + (hash || '').slice(0, 7);
// a folder with the built game (dist/all-the-glory.html) and the LAN relay is playable
const isGame = dir => !!dir && ['dist/all-the-glory.html', 'tools/lan-core.js'].every(f => fs.existsSync(path.join(dir, f)));
// the player's name: what friends see in their Wi-Fi list and in the squad (same rule as desktop/main.js)
const cleanName = n => String(n || '').replace(/[^\w .'-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const isRepo = dir => !!dir && fs.existsSync(path.join(dir, '.git'));
// GitHub gives UTC times; show the day as it is here
const localDay = iso => { const d = new Date(iso); if (isNaN(d)) return ''; const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const ghHint = () => process.platform === 'win32' ? 'winget install GitHub.cli' : process.platform === 'darwin' ? 'brew install gh' : 'install the GitHub CLI';

function init({ ipcMain, shell, userData, GAME, readConfig, writeConfig, openConfig, configFile, onPlay, getWin, log }) {
  const CLONE = path.join(userData, 'game'), PRDIR = path.join(userData, 'game-pr');
  const hasClone = () => isRepo(CLONE) && isGame(CLONE);
  const send = (ch, d) => { const w = getWin(); if (w && !w.isDestroyed()) w.webContents.send(ch, d); };
  const fromLauncher = e => e.senderFrame && /^file:/.test(e.senderFrame.url || e.sender.getURL());
  let busy = false, canPush = false, prCache = [];

  // ---------------------------------------------------------------- settings (desktop.json in the app's data folder)
  function settings() {
    const c = readConfig();
    // older launchers stored { latest, branch }: carry the branch over as the profile
    let profile = PROFILES.includes(c.profile) ? c.profile : c.branch === 'dev' ? 'latest' : 'stable';
    const devMode = typeof c.devMode === 'boolean' ? c.devMode : (!app.isPackaged || canPush);
    if (!devMode && (profile === 'pr' || profile === 'local')) profile = 'stable';
    // running from source: your own checkout is the obvious local folder
    const localDir = typeof c.localDir === 'string' && c.localDir ? c.localDir : (!app.isPackaged ? GAME : '');
    return { profile, devMode, devModeSet: typeof c.devMode === 'boolean', pr: Number.isInteger(c.pr) ? c.pr : null, localDir, name: cleanName(c.name) };
  }
  function save(patch) { const c = readConfig(); delete c.latest; delete c.branch; writeConfig({ ...c, ...patch }); }

  // ---------------------------------------------------------------- what each profile would run (local reads only, fast)
  async function head(dir, ref) {
    const r = await git(dir, ['log', '-1', '--format=%h|%cs', ref, '--'], { timeout: 8000 });
    if (r.code !== 0 || !r.out) return null;
    const [hash, day] = r.out.split('|'); return { hash, day, label: label(day, hash) };
  }
  const bundled = () => { try { const i = JSON.parse(fs.readFileSync(path.join(GAME, 'build-info.json'), 'utf8')); return i && i.hash ? i : null; } catch { return null; } };

  async function tracked(id) {   // stable / latest
    const branch = TRACK[id], p = { id, branch, source: branch };
    if (hasClone()) {
      const h = await head(CLONE, `refs/heads/${branch}`);
      p.installed = h; p.version = h ? h.label : 'not downloaded yet';
      return p;
    }
    // no clone yet: the bundled files are what plays if the download fails (a dev build runs from the repo itself)
    const b = bundled();
    p.installed = null; p.version = 'not downloaded yet';
    p.bundled = b ? label(b.date && b.date.replace(/\./g, '-'), b.hash) : (isRepo(GAME) ? ((await head(GAME, 'HEAD')) || {}).label : '');
    return p;
  }
  async function local(dir) {
    const p = { id: 'local', source: dir || 'no folder chosen', dir };
    if (!dir) return { ...p, version: 'choose a folder in Settings', ok: false };
    if (!isGame(dir)) return { ...p, version: 'not a ALL THE GLORY folder', ok: false };
    p.ok = true;
    if (!isRepo(dir)) return { ...p, version: 'folder (no git)' };
    const h = await head(dir, 'HEAD');
    const br = (await git(dir, ['rev-parse', '--abbrev-ref', 'HEAD'], { timeout: 5000 })).out || '?';
    const st = await git(dir, ['status', '--porcelain'], { timeout: 8000 });
    // "XY path" lines; run() trims the output, so the first line may have lost its leading space
    p.changed = st.code === 0 ? st.out.split('\n').filter(Boolean).map(l => l.replace(/^\s*\S{1,2}\s+/, '')) : [];
    p.branch = br;
    p.version = `${br} · ${h ? h.hash : '?'}` + (p.changed.length ? ` + ${p.changed.length} uncommitted` : '');
    return p;
  }
  function pr(n) {
    const x = prCache.find(q => q.number === n);
    if (!n) return { id: 'pr', source: 'no pull request chosen', version: 'pick one from the list', ok: false };
    if (!x) return { id: 'pr', number: n, source: `#${n}`, version: 'checking…', ok: true };
    return { id: 'pr', number: n, source: x.headRefName, title: x.title, author: x.author, ok: true,
      version: label(localDay(x.updatedAt), x.headRefOid) };
  }
  async function state() {
    const s = settings();
    const profiles = { stable: await tracked('stable'), latest: await tracked('latest') };
    if (s.devMode) { profiles.pr = pr(s.pr); profiles.local = await local(s.localDir); }
    return { settings: s, profiles, cloneDir: CLONE, configFile: configFile(), packaged: app.isPackaged };
  }

  // ---------------------------------------------------------------- GitHub: updates, pull requests, account
  async function check() {   // how far each tracked branch is behind GitHub
    if (hasClone()) {
      const f = await git(CLONE, ['fetch', '--quiet', '--prune', 'origin'], { timeout: 30000 });
      if (f.code !== 0) return { ok: false, err: f.missing ? 'git is not installed' : 'Could not reach GitHub (' + short(f) + ')' };
      const out = { ok: true };
      for (const [id, br] of Object.entries(TRACK)) {
        const remote = await head(CLONE, `origin/${br}`);
        const have = (await git(CLONE, ['rev-parse', '--verify', '--quiet', `refs/heads/${br}`], { timeout: 5000 })).code === 0;
        const c = have ? await git(CLONE, ['rev-list', '--count', `${br}..origin/${br}`], { timeout: 8000 }) : null;
        out[id] = { remote: remote && remote.label, behind: have ? (+c.out || 0) : null };
      }
      return out;
    }
    const r = await git(undefined, ['ls-remote', REPO_URL, 'refs/heads/main', 'refs/heads/dev'], { timeout: 20000 });
    if (r.code !== 0) return { ok: false, err: r.missing ? 'git is not installed' : 'Could not reach GitHub (' + short(r) + ')' };
    const out = { ok: true };
    for (const line of r.out.split('\n')) {
      const [sha, ref] = line.split(/\s+/), id = ref === 'refs/heads/main' ? 'stable' : ref === 'refs/heads/dev' ? 'latest' : null;
      if (id) out[id] = { remote: sha.slice(0, 7), behind: null };
    }
    return out;
  }
  async function pulls() {
    const r = await run('gh', ['pr', 'list', '--repo', REPO, '--state', 'open', '--limit', '30',
      '--json', 'number,title,headRefName,headRefOid,updatedAt,author,isDraft'], { timeout: 20000 });
    if (r.missing) return { ok: false, err: `GitHub CLI not installed (${ghHint()})` };
    if (r.code !== 0) return { ok: false, err: 'Could not list pull requests (' + short(r) + ')' };
    try {
      prCache = JSON.parse(r.out).map(p => ({ ...p, author: p.author && p.author.login }));
      return { ok: true, list: prCache.map(p => ({ number: p.number, title: p.title, branch: p.headRefName, author: p.author, draft: p.isDraft,
        version: label(localDay(p.updatedAt), p.headRefOid) })) };
    } catch (e) { return { ok: false, err: 'Unexpected answer from gh' }; }
  }
  async function account() {
    const u = await run('gh', ['api', 'user', '--jq', '.login'], { timeout: 15000 });
    if (u.missing) return { login: '', ok: false, msg: 'GitHub CLI not installed', hint: ghHint() };
    if (u.code !== 0 || !u.out) return { login: '', ok: false, msg: u.timedOut ? 'GitHub did not answer' : /auth|log ?in|token|401/i.test(u.err + u.out) ? 'Not signed in to GitHub' : 'Could not reach GitHub', hint: 'Settings → Change account' };
    const r = await run('gh', ['api', `repos/${REPO}`, '--jq', '.permissions | "\\(.pull) \\(.push)"'], { timeout: 15000 });
    const [pull, push] = r.code === 0 ? r.out.split(' ') : [];
    canPush = push === 'true';
    return { login: u.out, ok: pull === 'true', canPush, msg: pull === 'true' ? '' : `${u.out} can't access ${REPO}` };
  }

  // ---------------------------------------------------------------- patch notes, from merged pull requests
  // A merge commit "Merge pull request #12 from owner/branch" carries the PR title in its body; other first-parent commits
  // (older direct merges, single commits) use their subject. Newest first.
  async function notes(dir, ref, n) {
    const r = await git(dir, ['log', '--first-parent', `-n${n}`, '--format=%h%x1f%cs%x1f%s%x1f%b%x1e', ref, '--'], { timeout: 10000 });
    if (r.code !== 0) return [];
    return r.out.split('\x1e').map(x => x.trim()).filter(Boolean).map(x => {
      const [hash, day, subj, body] = x.split('\x1f');
      const m = /^Merge pull request #(\d+) from \S+/.exec(subj);
      const text = m ? ((body || '').split('\n').find(l => l.trim()) || subj).trim() : subj.replace(/^Merge (branch )?'?([\w/.-]+)'? into [\w/.-]+$/, 'Merged $2');
      return { hash, day, when: label(day, hash), text, pr: m ? +m[1] : null };
    }).filter(e => !/^Merge (remote-tracking )?branch '.*' of /.test(e.text));
  }
  async function news(id, n = 40) {
    const s = settings();
    if (id === 'stable' || id === 'latest') {
      const br = TRACK[id];
      if (hasClone()) {
        const ref = (await git(CLONE, ['rev-parse', '--verify', '--quiet', `origin/${br}`], { timeout: 5000 })).code === 0 ? `origin/${br}` : br;
        return { list: await notes(CLONE, ref, n) };
      }
      if (isRepo(GAME)) {   // running from source without a download yet: the repo's own copy of the branch
        const ref = (await git(GAME, ['rev-parse', '--verify', '--quiet', `origin/${br}`], { timeout: 5000 })).code === 0 ? `origin/${br}` : null;
        if (ref) return { list: await notes(GAME, ref, n) };
      }
      return { list: [], empty: 'Patch notes appear after the first download.' };
    }
    if (id === 'local') {
      const p = await local(s.localDir);
      if (!p.ok || !isRepo(p.dir)) return { list: [], empty: p.ok ? 'This folder is not a git checkout.' : 'Choose a ALL THE GLORY folder in Settings.' };
      const list = [];
      if (p.changed.length) list.push({ when: `${p.changed.length} uncommitted`, text: p.changed.slice(0, 4).join(', ') + (p.changed.length > 4 ? ', …' : '') });
      return { list: list.concat(await notes(p.dir, 'HEAD', n)) };
    }
    if (id === 'pr') {
      const x = prCache.find(q => q.number === s.pr);
      if (!x) return { list: [], empty: 'Pick a pull request from the profile list.' };
      const list = [{ when: `#${x.number} · ${(x.headRefOid || '').slice(0, 7)}`, text: x.title + (x.author ? ` (${x.author})` : '') }];
      if (hasClone() && (await git(CLONE, ['cat-file', '-e', `${x.headRefOid}^{commit}`], { timeout: 5000 })).code === 0) {
        const r = await git(CLONE, ['log', `-n${n}`, '--format=%h%x1f%cs%x1f%s', `origin/dev..${x.headRefOid}`], { timeout: 10000 });
        if (r.code === 0) r.out.split('\n').filter(Boolean).forEach(l => { const [h, d, t] = l.split('\x1f'); list.push({ when: label(d, h), text: t }); });
      }
      return { list };
    }
    return { list: [] };
  }

  // ---------------------------------------------------------------- IPC
  const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => fromLauncher(e) ? fn(...a) : null);
  handle('hf-l-state', state);
  handle('hf-l-check', check);
  handle('hf-l-prs', pulls);
  handle('hf-l-account', account);
  handle('hf-l-news', (id, n) => news(PROFILES.includes(id) ? id : 'latest', Math.min(+n || 40, 100)));
  handle('hf-l-set', s => {
    const patch = {};
    if (s && PROFILES.includes(s.profile)) patch.profile = s.profile;
    if (s && typeof s.devMode === 'boolean') patch.devMode = s.devMode;
    if (s && Number.isInteger(s.pr) && s.pr > 0) patch.pr = s.pr;
    if (s && typeof s.localDir === 'string') patch.localDir = s.localDir.slice(0, 1000);
    if (s && typeof s.name === 'string' && cleanName(s.name)) patch.name = cleanName(s.name);
    save(patch); return settings();
  });
  handle('hf-l-browse', async () => {
    const r = await dialog.showOpenDialog(getWin(), { title: 'Choose your ALL THE GLORY folder', properties: ['openDirectory'], defaultPath: settings().localDir || os.homedir() });
    if (r.canceled || !r.filePaths[0]) return null;
    const dir = r.filePaths[0];
    if (!isGame(dir)) return { ok: false, err: `${dir} has no dist/all-the-glory.html. Choose the folder of your ALL THE GLORY checkout.` };
    save({ localDir: dir }); return { ok: true, dir };
  });
  handle('hf-l-config', () => openConfig());
  handle('hf-l-folder', () => { fs.mkdirSync(userData, { recursive: true }); shell.openPath(hasClone() ? CLONE : userData); });
  handle('hf-l-login', async () => {   // a terminal window with the GitHub sign-in (browser flow)
    try {
      if (process.platform === 'darwin') {
        const f = path.join(os.tmpdir(), `atg-gh-login-${process.pid}.command`);
        fs.writeFileSync(f, '#!/bin/bash\nexport PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"\nif ! command -v gh >/dev/null; then echo "GitHub CLI not installed. Install it with: brew install gh"; else gh auth login --web; fi\necho; echo "You can close this window and go back to ALL THE GLORY."\nrm -f "$0"\n', { mode: 0o755 });
        await run('open', ['-a', 'Terminal', f], { timeout: 10000 });
      } else if (process.platform === 'win32') {
        spawn('cmd.exe', ['/c', 'start', 'GitHub login', 'cmd', '/k', 'gh auth login --web'], { detached: true, stdio: 'ignore', windowsHide: false, shell: false }).unref();
      } else {
        spawn('x-terminal-emulator', ['-e', 'gh', 'auth', 'login', '--web'], { detached: true, stdio: 'ignore', shell: false, env: ENV }).on('error', () => {}).unref();
      }
      return { ok: true };
    } catch (err) { return { ok: false, err: err.message }; }
  });

  // ---------------------------------------------------------------- Play
  async function download(branch, say) {   // first time: clone the repo into <userData>/game
    say(`Downloading ALL THE GLORY (${branch}) from GitHub…`);
    const tmp = CLONE + '.tmp';
    fs.rmSync(tmp, { recursive: true, force: true });
    let r = await run('gh', ['repo', 'clone', REPO, tmp, '--', '--branch', branch], { timeout: 300000, onLine: say });
    if (r.code !== 0) {   // gh missing or not signed in: plain git with whatever credentials the computer has
      fs.rmSync(tmp, { recursive: true, force: true });
      r = await git(undefined, ['clone', '--branch', branch, '--progress', REPO_URL, tmp], { timeout: 300000, onLine: say });
    }
    if (r.code !== 0) { fs.rmSync(tmp, { recursive: true, force: true }); return { ok: false, err: r.missing ? 'git is not installed.' : 'Download failed: ' + short(r) }; }
    fs.renameSync(tmp, CLONE);
    return { ok: true };
  }
  async function clean(dir) {
    const d = await git(dir, ['status', '--porcelain'], { timeout: 10000 });
    if (d.code !== 0) return { ok: false, err: d.missing ? 'git is not installed.' : 'Could not read the installed game (' + short(d) + ')' };
    if (d.out) return { ok: false, err: `The installed game in ${dir} has local changes, so it was not updated. Commit or discard them, or use the Local folder profile to run it as is.` };
    return { ok: true };
  }
  // stable / latest: switch the clone to the branch and fast-forward it. Offline: play what is installed.
  async function prepareTracked(id, say) {
    const branch = TRACK[id];
    if (!hasClone()) {
      const d = await download(branch, say);
      if (!d.ok) {
        if (isGame(GAME)) { say(d.err + ' Starting the version bundled with the app.'); return { ok: true, dir: GAME }; }
        return d;
      }
      return { ok: true, dir: CLONE };
    }
    const c = await clean(CLONE); if (!c.ok) return c;
    say('Checking GitHub…');
    const f = await git(CLONE, ['fetch', 'origin', branch], { timeout: 120000, onLine: say });
    const offline = f.code !== 0;
    const have = (await git(CLONE, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], { timeout: 5000 })).code === 0;
    if (offline && !have) return { ok: false, err: `Could not reach GitHub (${short(f)}), and ${branch} has not been downloaded yet.` };
    const cur = (await git(CLONE, ['rev-parse', '--abbrev-ref', 'HEAD'], { timeout: 5000 })).out;
    if (cur !== branch) {
      const co = await git(CLONE, have ? ['checkout', branch] : ['checkout', '-b', branch, '--track', `origin/${branch}`], { timeout: 60000 });
      if (co.code !== 0) return { ok: false, err: `Could not switch to ${branch}: ` + short(co) };
    }
    if (offline) { say('GitHub is not reachable: playing the installed version.'); return { ok: true, dir: CLONE }; }
    say('Updating…');
    const m = await git(CLONE, ['merge', '--ff-only', `origin/${branch}`], { timeout: 60000, onLine: say });
    if (m.code !== 0) return { ok: false, err: `The installed ${branch} has commits of its own, so it could not be fast-forwarded (${short(m)}). Nothing was changed.` };
    return { ok: true, dir: CLONE };
  }
  // pull request: fetch pull/<n>/head into the clone and check it out in <userData>/game-pr (a worktree of the clone)
  async function preparePr(n, say) {
    if (!n) return { ok: false, err: 'Pick a pull request first (click the profile).' };
    if (!hasClone()) { const d = await download('main', say); if (!d.ok) return d; }
    say(`Fetching pull request #${n}…`);
    const f = await git(CLONE, ['fetch', 'origin', `pull/${n}/head`, 'main'], { timeout: 120000, onLine: say });
    if (f.code !== 0) return { ok: false, err: `Could not fetch #${n}: ` + short(f) };
    const sha = (await git(CLONE, ['rev-parse', 'FETCH_HEAD'], { timeout: 5000 })).out;
    if (!sha) return { ok: false, err: `Could not read #${n}.` };
    if (isRepo(PRDIR)) {
      const c = await clean(PRDIR); if (!c.ok) return c;
      const co = await git(PRDIR, ['checkout', '--detach', sha], { timeout: 60000 });
      if (co.code === 0) return { ok: true, dir: PRDIR };
      say('Rebuilding the pull request folder…');
    }
    fs.rmSync(PRDIR, { recursive: true, force: true });
    await git(CLONE, ['worktree', 'prune'], { timeout: 10000 });
    const w = await git(CLONE, ['worktree', 'add', '--detach', PRDIR, sha], { timeout: 120000 });
    if (w.code !== 0) return { ok: false, err: 'Could not set up the pull request folder: ' + short(w) };
    return { ok: true, dir: PRDIR };
  }

  handle('hf-l-play', async () => {
    if (busy) return { ok: false, err: 'Already working…' };
    busy = true;
    const say = s => { log(s); send('hf-l-progress', s); };
    try {
      const s = settings();
      let r;
      if (s.profile === 'local') {
        r = isGame(s.localDir) ? { ok: true, dir: s.localDir } : { ok: false, err: 'Choose your ALL THE GLORY folder in Settings first.' };
      } else if (s.profile === 'pr') r = await preparePr(s.pr, say);
      else r = await prepareTracked(s.profile, say);
      if (!r.ok) return r;
      if (!isGame(r.dir)) return { ok: false, err: `${r.dir} is missing dist/all-the-glory.html (run npm run build there).` };
      say('Starting…');
      const p = await onPlay(r.dir);
      return p && p.ok === false ? p : { ok: true };
    } catch (err) { return { ok: false, err: err.message }; }
    finally { busy = false; }
  });
}
module.exports = { init };
