// Meeting and talking, browser to browser. Whoever comes first into a room is its host; the rest connect to that tab. When the host goes, the next takes over.
// The game (mash.gd) calls ready, poll, send, people and note; everything it hears waits in `inbox` as lines: H host now, G guest now, - id gone, M id data.
window.Net = (() => {
  const VERSION = 'v1', SEATS = 4, say = new URLSearchParams(location.search), $ = id => document.getElementById(id);
  const lag = +(say.get('lag') || 0), loss = +(say.get('loss') || 0), relay = say.has('relay');
  const room = () => (location.hash.slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || 'open');
  const ice = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }], iceTransportPolicy: relay ? 'relay' : 'all' };
  let inbox = [], peer = null, role = '', number = 1, host = null, playing = false, loaded = false, turn = 0, tries = 0;
  const guests = new Map();
  const raw = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
  const text = b => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
  const late = f => { if (loss && Math.random() < loss) return; lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.15) : f(); };
  const show = s => { $('state').textContent = s; };
  const log = (...a) => console.log('NET', ...a);

  // The game's own channel beside the library's: nothing is sent twice, nothing waits for what is late.
  function channel(c, open, hear, gone) {
    const d = c.peerConnection.createDataChannel('game', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 });
    let over = false; const end = () => { if (!over) { over = true; gone(); } };
    d.binaryType = 'arraybuffer';
    d.onopen = () => open(d); d.onmessage = e => late(() => hear(text(e.data))); d.onclose = end; c.on('close', end); c.on('error', end);
    c.peerConnection.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(c.peerConnection.connectionState)) end(); });
    return d;
  }
  function leave() { turn++; if (peer) { try { peer.destroy(); } catch (e) {} } peer = null; host = null; guests.clear(); }

  function meet() { // is there a host in this room? The name can be had only once.
    leave(); const mine = turn, id = `lastcar-${VERSION}-${room()}-${number}`;
    show('Looking for others…');
    const p = peer = new Peer(id, { config: ice, debug: 0 });
    p.on('open', () => { if (mine !== turn) return; role = 'host'; inbox.push('H'); log('host of', id); count(1); });
    p.on('connection', c => {
      c.on('open', () => {
        if (guests.size >= SEATS - 1) { c.send('full'); setTimeout(() => c.close(), 500); return; }
        const d = channel(c, d => { guests.set(c.peer, d); log('guest', c.peer, guests.size); }, m => inbox.push('M\t' + c.peer + '\t' + m),
          () => { if (guests.get(c.peer) === d) { guests.delete(c.peer); inbox.push('-\t' + c.peer); log('gone', c.peer); } });
        c.send('welcome');
      });
    });
    p.on('disconnected', () => { if (mine === turn && role === 'host') setTimeout(() => { if (mine === turn && !p.destroyed) p.reconnect(); }, 2000); });
    p.on('error', e => {
      if (mine !== turn) return; log('error', e.type);
      if (e.type === 'unavailable-id') { if (role === 'host') return; join(id); }
      else if (role !== 'host') { role = 'host'; inbox.push('H'); show('No connection: playing against bots'); setTimeout(() => { if (role === 'host' && !guests.size && mine === turn) { role = ''; meet(); } }, 15000); }
    });
  }
  function join(id) {
    leave(); const mine = turn; const p = peer = new Peer({ config: ice, debug: 0 });
    const next = why => { if (mine !== turn) return; log('next room', why); if (why === 'peer-unavailable' && tries++ < 4) { setTimeout(() => { if (mine === turn) meet(); }, 1000); return; } tries = 0; number++; if (number > 9) number = 1; meet(); }; // the host just left: its name is free in a moment, stay in this room
    const timer = setTimeout(() => next('no answer'), 12000);
    p.on('error', e => { log('error', e.type); if (role !== 'guest') { clearTimeout(timer); next(e.type); } });
    p.on('open', () => {
      if (mine !== turn) return; const c = p.connect(id, { reliable: true });
      c.on('data', m => { if (m === 'full') { clearTimeout(timer); next('full'); } });
      c.on('open', () => channel(c, d => { if (mine !== turn) return; clearTimeout(timer); host = d; role = 'guest'; inbox.push('G'); log('guest of', id); },
        m => inbox.push('M\t\t' + m), () => { if (mine !== turn) return; if (role === 'guest') { log('host gone'); role = ''; show('The host left, one moment…'); setTimeout(() => { if (mine === turn) meet(); }, 300 + Math.random() * 1500); } }));
    });
  }
  function count(n) { if (playing && role) show(n < 2 ? 'Nobody else here yet: send the link!' : n + ' of 4 are people'); }

  return {
    ready() { loaded = true; $('go').disabled = false; $('go').textContent = 'Drive'; $('bar').style.width = '100%'; },
    poll() { if (!inbox.length) return ''; const s = inbox.join('\n'); inbox = []; return s; },
    send(id, s) { const d = id ? guests.get(id) : host; if (d && d.readyState === 'open' && d.bufferedAmount < 60000) { const b = raw(s); late(() => { try { d.send(b); } catch (e) {} }); } },
    people(n) { count(n); },
    note(s) { $('note').textContent = s; if (say.has('debug')) console.log('NOTE', role, s); },
    play() { if (!loaded || playing) return; playing = true; $('intro').remove(); $('chip').hidden = false; $('canvas').focus(); meet(); },
    get role() { return role; },
  };
})();
addEventListener('beforeunload', () => {});
