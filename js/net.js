// ELDVAKT — spela ihop. Stjärnnät via PeerJS: värden kör spelet, de andra kopplar upp sig med en kod.
const PREFIX = 'eldvakt-v1-';
const OPTS = { debug: 0 };

export function makeCode() {
  const abc = 'ABCDEFGHJKLMNPRSTUVXYZ';
  let s = '';
  for (let i = 0; i < 4; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

export class Net {
  constructor() { this.conns = new Map(); this.onData = () => {}; this.onJoin = () => {}; this.onLeave = () => {}; this.onClose = () => {}; }

  host(code) {
    this.code = code;
    return new Promise((res, rej) => {
      let open = false;
      const peer = this.peer = new Peer(PREFIX + code, OPTS);
      peer.on('open', () => { open = true; res(); });
      peer.on('error', e => { if (!open) rej(e); });
      peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) { /* stängd */ } });
      peer.on('connection', conn => {
        conn.on('open', () => { this.conns.set(conn.peer, conn); this.onJoin(conn.peer); });
        conn.on('data', d => this.onData(conn.peer, d));
        const bye = () => { if (this.conns.delete(conn.peer)) this.onLeave(conn.peer); };
        conn.on('close', bye); conn.on('error', bye);
      });
    });
  }

  join(code) {
    return new Promise((res, rej) => {
      let done = false;
      const fail = e => { if (!done) { done = true; rej(e); } };
      const peer = this.peer = new Peer(OPTS);
      peer.on('error', fail);
      peer.on('open', () => {
        const conn = this.hostConn = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
        conn.on('open', () => { if (!done) { done = true; res(peer.id); } });
        conn.on('data', d => this.onData('host', d));
        conn.on('close', () => this.onClose());
        conn.on('error', fail);
      });
      setTimeout(() => fail(new Error('timeout')), 15000);
    });
  }

  // anropas när värdens app kommer tillbaka från bakgrunden: koppla upp mot signalservern igen
  revive() {
    const p = this.peer;
    if (!p || !this.code) return;
    if (p.destroyed) this.host(this.code).catch(() => setTimeout(() => this.revive(), 3000));
    else if (p.disconnected) { try { p.reconnect(); } catch (e) { /* försöker igen nästa gång */ } }
  }
  close() { try { this.peer && this.peer.destroy(); } catch (e) { /* redan stängd */ } }
  send(id, msg) { const c = this.conns.get(id); if (c && c.open) c.send(msg); }
  broadcast(msg) { for (const c of this.conns.values()) if (c.open) c.send(msg); }
  toHost(msg) { if (this.hostConn && this.hostConn.open) this.hostConn.send(msg); }
}
