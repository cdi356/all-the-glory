// Parties on the same Wi-Fi (desktop app only). Everyone running ALL THE GLORY on the network is listed in the
// Multiplayer tab with their party. Invite brings someone into your party; Ask to join asks to join theirs. The
// other player sees Join (for an invite) or Accept (for a request) next to your name. A party is one game: the leader
// hosts it on the LAN server (G.net.hostLAN) and the others join it by address, the same as before room codes.
// The app does the announcing and passes the messages (electron/main.js, "who is on this Wi-Fi").
import { G } from '../core/g.js';
import { esc } from '../core/util.js';

const JOIN_KEY = 'atg_party_join'; // survives the reload that switches this window to the leader's game
export class Party {
  constructor() {
    this.nat = window.atgNative && window.atgNative.me ? window.atgNative : null; this.peers = []; this.inbox = new Map(); this.sent = new Map(); this.onChange = null;
    let j = null; try { j = JSON.parse(sessionStorage.getItem(JOIN_KEY) || 'null'); } catch (e) { /* none */ }
    this.pending = j; this.lead = j ? { id: j.leadId, name: j.leadName } : null; // whose party we joined
    if (!this.nat) return; this.me = this.nat.me();
    this.nat.onPeers(l => { this.peers = l; this.changed(); });
    this.nat.onMsg(m => this.msg(m));
    this.nat.peers().then(l => { this.peers = l || []; this.changed(); });
    setInterval(() => this.announce(), 2000); this.announce();
  }
  get on() { return !!this.nat; }
  changed() { this.announce(); if (this.onChange) this.onChange(); }
  // what we tell the network about our party
  info() {
    const N = G.net, me = this.me;
    if (N.host) return { lead: me.id, leadName: me.name, members: [me.name, ...[...N.peers.values()].map(q => q.name || 'Player')], port: N.port };
    if (N.client && this.lead) return { lead: this.lead.id, leadName: this.lead.name, members: [] };
    return { lead: me.id, leadName: me.name, members: [me.name] };
  }
  announce() { if (this.nat) this.nat.setParty(this.info()); }
  myLead() { return this.info().lead; }
  inMyParty(p) { return p.party && p.party.lead === this.myLead() && this.myLead() !== this.me.id ? true : !!(G.net.host && p.party && p.party.lead === this.me.id); }
  full() { return G.net.host && G.net.peers.size >= 2; }
  // ---- messages from other players ----
  msg(m) {
    const who = esc(m.name || 'Someone');
    if (m.t === 'invite') { this.inbox.set(m.from, m); G.hud && G.hud.toast(`<b>${who}</b> invited you to their party. Press I, then Multiplayer, to join.`, 7000); G.audio && G.audio.play('ui'); }
    else if (m.t === 'ask') { this.inbox.set(m.from, m); G.hud && G.hud.toast(`<b>${who}</b> wants to join your party. Press I, then Multiplayer, to accept.`, 7000); G.audio && G.audio.play('ui'); }
    else if (m.t === 'accept' && this.sent.get(m.from) === 'ask') { this.sent.delete(m.from); G.hud && G.hud.toast(`<b>${who}</b> let you in. Joining their game...`, 4000); setTimeout(() => this.join(m), 900); }
    else if (m.t === 'decline') { this.sent.delete(m.from); G.hud && G.hud.toast(`<b>${who}</b> said no this time.`, 4000); }
    else if (m.t === 'cancel') this.inbox.delete(m.from);
    else if (m.t === 'full') { this.sent.delete(m.from); G.hud && G.hud.toast(`<b>${who}</b>'s party is full (three players max).`, 4000); }
    this.changed();
  }
  // ---- buttons ----
  host(done) { if (G.net.host) return done(true); if (!G.S || G.state !== 'play') return done(false, 'Start or continue a game first.'); G.net.hostLAN((ok, why) => { this.changed(); done(ok, why); }); }
  invite(p) { this.host((ok, why) => { if (!ok) return G.hud.toast(why || 'Could not start the LAN server.'); this.sent.set(p.id, 'invite'); this.nat.send(p.id, 'invite', G.net.port); this.changed(); }); }
  ask(p) { const to = p.party && p.party.lead && p.party.lead !== p.id && this.peers.some(q => q.id === p.party.lead) ? p.party.lead : p.id; this.sent.set(to, 'ask'); this.nat.send(to, 'ask'); this.changed(); }
  accept(m) { this.inbox.delete(m.from); if (this.full()) { this.nat.send(m.from, 'full'); return this.changed(); } this.host((ok, why) => { if (!ok) { G.hud.toast(why || 'Could not start the LAN server.'); return; } this.nat.send(m.from, 'accept', G.net.port); this.changed(); }); }
  decline(m) { this.inbox.delete(m.from); this.nat.send(m.from, 'decline'); this.changed(); }
  // switch this window to the leader's game: save ours, reload, and the title screen opens the join screen
  join(m) {
    const p = this.peers.find(q => q.id === m.from), ip = m.ip || (p && p.ip), port = m.port || (p && p.port);
    if (!ip || !port) { G.hud && G.hud.toast(`${esc(m.name || 'They')} is not hosting yet. Ask again in a moment.`); return; }
    this.inbox.delete(m.from);
    try { if (G.S && G.state === 'play' && !G.net.client) G.saves.write('auto'); } catch (e) { /* saving is best effort */ }
    sessionStorage.setItem(JOIN_KEY, JSON.stringify({ addr: ip + ':' + port, leadId: m.from, leadName: m.name || (p && p.name) || 'Player', name: this.me.name }));
    location.reload();
  }
  leave() { sessionStorage.removeItem(JOIN_KEY); location.reload(); }
  // called by the title screen once: the join we reloaded for
  takePending() { const j = this.pending; this.pending = null; return j; }
  // ---- the Multiplayer screen (pause menu tab and title screen) ----
  panel(p, redraw) {
    if (!this.on) { p.innerHTML = '<h2>Multiplayer</h2><p>Multiplayer works in the ALL THE GLORY desktop app: everyone on the same Wi-Fi who has the app open shows up here.</p>'; return; }
    const N = G.net, me = this.me, title = !G.S || G.state !== 'play', lead = this.lead && N.client ? this.lead : null;
    const mine = N.host ? [me.name + ' (you, leader)', ...[...N.peers.values()].map(q => q.name || 'Player')] : lead ? [lead.name + ' (leader)', me.name + ' (you)'] : [me.name + ' (you)'];
    const descr = q => { const P = q.party || {}; if (this.inMyParty(q)) return 'In your party'; if (P.lead === q.id && (P.members || []).length > 1) return 'Leading a party: ' + P.members.map(esc).join(', '); if (P.lead && P.lead !== q.id) return `In ${esc(P.leadName || 'someone')}'s party`; return 'Not in a party'; };
    const btns = q => {
      const m = this.inbox.get(q.id), s = this.sent.get(q.id) || (q.party && this.sent.get(q.party.lead));
      if (m && m.t === 'invite') return `<button class="btn" data-pj="${q.id}">Join ${esc(q.name)}'s party</button><button class="btn alt" data-pn="${q.id}">No thanks</button>`;
      if (m && m.t === 'ask') return `<button class="btn" data-pa="${q.id}">Accept ${esc(q.name)}</button><button class="btn alt" data-pn="${q.id}">Decline</button>`;
      if (this.inMyParty(q)) return '';
      const canInvite = !title && !N.client, why = title ? 'Start or continue a game to invite people' : N.client ? 'Only your party leader can invite' : this.full() ? 'Your party is full' : '';
      return `<button class="btn" data-pi="${q.id}" ${canInvite && !this.full() && s !== 'invite' ? '' : 'disabled'} title="${why}">${s === 'invite' ? 'Invite sent' : 'Invite to your party'}</button><button class="btn alt" data-pk="${q.id}" ${s === 'ask' || N.client ? 'disabled' : ''} title="${N.client ? 'Leave your party first' : ''}">${s === 'ask' ? 'Request sent' : 'Ask to join their party'}</button>`;
    };
    const L = this.peers.slice().sort((a, b) => (this.inbox.has(b.id) - this.inbox.has(a.id)) || a.name.localeCompare(b.name));
    p.innerHTML = `<h2>Multiplayer</h2><p>Everyone on your Wi-Fi with ALL THE GLORY open. Up to three players per party; the party leader's game is the one everyone plays, and the leader's save keeps the progress.</p>
      <h3>Your party</h3><div class="lanpl">${mine.map(n => `<div style="--c:var(--gold)"><b>${esc(n)}</b></div>`).join('')}</div>${lead ? '<button class="btn red" data-pl>Leave party</button>' : N.host && N.peers.size ? '<button class="btn red" data-ps>End party</button>' : ''}
      <h3>On your Wi-Fi</h3>${L.length ? `<div class="mplist">${L.map(q => `<div class="mprow${this.inbox.has(q.id) ? ' ask' : ''}"><div><b>${esc(q.name)}</b>${q.ver && me.ver && q.ver !== me.ver ? ' <span class="pill">different version</span>' : ''}<span>${descr(q)}</span></div><div class="rowb">${btns(q)}</div></div>`).join('')}</div>` : '<p class="mut">Nobody else yet. Others show up here when they open ALL THE GLORY on the same Wi-Fi. If someone never appears: allow ALL THE GLORY through Windows Firewall on private networks, set the Wi-Fi to Private, and avoid school or hotel Wi-Fi (try a phone hotspot).</p>'}`;
    const by = id => this.peers.find(q => q.id === id);
    p.querySelectorAll('[data-pi]').forEach(b => b.onclick = () => { G.audio.play('ui'); const q = by(b.dataset.pi); if (q) this.invite(q); redraw(); });
    p.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { G.audio.play('ui'); const q = by(b.dataset.pk); if (q) this.ask(q); redraw(); });
    p.querySelectorAll('[data-pa]').forEach(b => b.onclick = () => { G.audio.play('ui'); const m = this.inbox.get(b.dataset.pa); if (m) this.accept(m); redraw(); });
    p.querySelectorAll('[data-pj]').forEach(b => b.onclick = () => { G.audio.play('ui'); const m = this.inbox.get(b.dataset.pj); if (m) this.join(m); });
    p.querySelectorAll('[data-pn]').forEach(b => b.onclick = () => { G.audio.play('ui'); const m = this.inbox.get(b.dataset.pn); if (m) this.decline(m); redraw(); });
    const pl = p.querySelector('[data-pl]'); if (pl) pl.onclick = () => this.leave();
    const ps = p.querySelector('[data-ps]'); if (ps) ps.onclick = () => { G.net.stopHost(); this.changed(); redraw(); };
  }
}
