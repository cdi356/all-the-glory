// The only native things the game can ask for: LAN hosting, finding a host by code, fullscreen and quitting.
const { contextBridge, ipcRenderer } = require('electron');
if (location.pathname.endsWith('/launcher.html')) {   // the launcher window: profiles, versions, patch notes, Play
  const inv = (c, ...a) => ipcRenderer.invoke(c, ...a);
  contextBridge.exposeInMainWorld('hfLauncher', {
    platform: process.platform,
    state: () => inv('hf-l-state'), check: () => inv('hf-l-check'), prs: () => inv('hf-l-prs'),
    account: () => inv('hf-l-account'), news: (id, n) => inv('hf-l-news', String(id || ''), +n || 0),
    set: s => inv('hf-l-set', { profile: s && s.profile, devMode: s && s.devMode, pr: s && s.pr, localDir: s && s.localDir, name: s && s.name }),
    browse: () => inv('hf-l-browse'),
    play: () => inv('hf-l-play'), login: () => inv('hf-l-login'),
    openConfig: () => inv('hf-l-config'), openFolder: () => inv('hf-l-folder'),
    onProgress: cb => ipcRenderer.on('hf-l-progress', (e, t) => cb(String(t))),
  });
} else
contextBridge.exposeInMainWorld('atgNative', {
  host: code => ipcRenderer.invoke('lan-host', code),
  stop: () => ipcRenderer.invoke('lan-stop'),
  find: code => ipcRenderer.invoke('lan-find', code),
  fullscreen: on => ipcRenderer.invoke('fullscreen', on),
  quit: () => ipcRenderer.invoke('quit'),
  // everyone on this Wi-Fi running the game: [{ id, name, ip, ver, party: { lead, leadName, members }, port }]
  me: () => ipcRenderer.sendSync('lan-me'),
  peers: () => ipcRenderer.invoke('lan-peers'),
  onPeers: cb => ipcRenderer.on('lan-peers', (e, l) => cb(l || [])),
  setParty: p => ipcRenderer.send('lan-party', p),
  // t: 'invite' | 'ask' | 'accept' | 'decline' | 'cancel'; port: our LAN server when we host
  send: (to, t, port) => ipcRenderer.invoke('lan-send', String(to || ''), String(t || ''), +port || 0),
  onMsg: cb => ipcRenderer.on('lan-msg', (e, m) => cb(m)),
});
