// Peer-to-peer multiplayer over WebRTC (PeerJS). No server of our own: the host's browser
// acts as the server and guests connect with a short room code.
const Net = {
  PREFIX: 'cubemeadow-',
  peer: null, role: null, code: '', name: 'Player', skin: null,
  conns: new Map(),      // host: guest peer id -> DataConnection
  hostConn: null,        // guest: connection to the host
  onMessage: null,       // (msg) => void   gameplay messages (p, blk, bye)
  onWelcomeReq: null,    // host: (guestId) => welcome message
  onCount: null,

  cleanSkin(s) {
    const col = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) ? v : d;
    s = s || {};
    return { s: col(s.s, '#3a7bd5'), p: col(s.p, '#3b3f5a'), t: Math.max(0, Math.min(5, s.t | 0)), h: Math.max(0, Math.min(2, s.h | 0)) };
  },

  available() { return typeof Peer !== 'undefined'; },

  newCode() {
    const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  },

  host(ready, fail, tries) {
    tries = tries || 0;
    this.close();
    const code = this.newCode();
    const peer = new Peer(this.PREFIX + code);
    this.peer = peer;
    peer.on('open', () => { this.role = 'host'; this.code = code; ready(code); });
    peer.on('connection', (c) => this.accept(c));
    peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      if (err.type === 'unavailable-id' && tries < 5) this.host(ready, fail, tries + 1);
      else if (!this.role) { this.close(); fail(err); }
    });
  },

  accept(conn) {
    conn.on('data', (m) => this.hostData(conn, m));
    conn.on('close', () => this.drop(conn));
    conn.on('error', () => this.drop(conn));
  },

  hostData(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') {
      conn.pname = String(m.n || 'Player').slice(0, 12);
      conn.skin = Net.cleanSkin(m.sk);
      this.conns.set(conn.peer, conn);
      try { conn.send(this.onWelcomeReq(conn.peer)); } catch (e) {}
      if (this.onCount) this.onCount();
      return;
    }
    if (!this.conns.has(conn.peer)) return;
    if (m.t !== 'p' && m.t !== 'blk') return;
    m.id = conn.peer;
    if (m.t === 'p') { m.n = conn.pname; m.sk = conn.skin; }
    for (const [id, c] of this.conns) if (id !== conn.peer && c.open) { try { c.send(m); } catch (e) {} }
    if (this.onMessage) this.onMessage(m);
  },

  drop(conn) {
    if (this.conns.get(conn.peer) !== conn) return;
    this.conns.delete(conn.peer);
    const bye = { t: 'bye', id: conn.peer };
    this.broadcast(bye);
    if (this.onMessage) this.onMessage(bye);
    if (this.onCount) this.onCount();
  },

  broadcast(m) {
    for (const c of this.conns.values()) if (c.open) { try { c.send(m); } catch (e) {} }
  },

  send(m) {
    if (this.role === 'host') { m.id = 'host'; this.broadcast(m); }
    else if (this.role === 'guest' && this.hostConn && this.hostConn.open) { try { this.hostConn.send(m); } catch (e) {} }
  },

  join(code, welcome, fail, closed) {
    this.close();
    code = String(code).trim().toUpperCase();
    const peer = new Peer();
    this.peer = peer;
    let done = false;
    const finish = (err) => { if (done) return; done = true; clearTimeout(timer); this.close(); fail(err); };
    const timer = setTimeout(() => finish(new Error('Connection timed out. Check the code and try again.')), 15000);
    peer.on('error', (err) => finish(err));
    peer.on('open', () => {
      const conn = peer.connect(this.PREFIX + code, { reliable: true });
      this.hostConn = conn;
      conn.on('open', () => { try { conn.send({ t: 'hello', n: this.name, sk: this.skin }); } catch (e) {} });
      conn.on('data', (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'welcome') {
          if (done) return;
          done = true; clearTimeout(timer);
          this.role = 'guest'; this.code = code;
          welcome(m);
        } else if (this.onMessage) this.onMessage(m);
      });
      conn.on('close', () => { if (this.role === 'guest' && closed) closed(); });
    });
  },

  close() {
    const p = this.peer;
    this.peer = null; this.role = null; this.hostConn = null; this.code = '';
    this.conns.clear();
    if (p) { try { p.destroy(); } catch (e) {} }
  },
};
