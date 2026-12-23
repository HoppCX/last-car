// Meeting and talking, browser to browser. Whoever comes first into a room is its host; the rest connect to that tab. When the host goes, whoever has been there longest takes his
// name, and with it the room: the others find him there, and so does everybody who opens the link later.
// The game (party/party_net.gd) calls ready, join, leave, link, invited, status, poll, send, people, line, lost, drop and note; what it hears waits in `inbox` as lines:
// H host now, G guest now, - id gone, M id data; for tests B begin (?auto), T a world or a weather to go to.
window.Net = (() => {
  const VERSION = (window.BUILD?.base.file.match(/-(\w+)\./) || [, 'x'])[1].slice(0, 6), SEATS = 4, // games of different builds never meet
    say = new URLSearchParams(location.search), $ = id => document.getElementById(id);
  const lag = +(say.get('lag') || 0), loss = +(say.get('loss') || 0), relay = say.has('relay');
  const room = () => (location.hash.slice(1).toLowerCase().replace(/[^a-z0-9]/g, '') || 'open');
  const ice = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }], iceTransportPolicy: relay ? 'relay' : 'all' };
  let inbox = [], peer = null, role = '', number = 1, host = null, playing = false, turn = 0, tries = 0, words = '', until = 0, people = 1, line = 0;
  const guests = new Map();
  const raw = s => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
  const text = b => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
  const late = f => { if (loss && Math.random() < loss) return; lag ? setTimeout(f, lag / 2 + Math.random() * lag * 0.15) : f(); };
  const show = (s, ms = 1e9) => { if (s || performance.now() > until) { words = s; until = s && ms < 1e9 ? performance.now() + ms : 0; } }; // with a time it stays that long, whatever happens
  const log = (...a) => console.log('NET', ...a);

  // The game's own channel beside the library's: nothing is sent twice, nothing waits for what is late.
  function channel(c, open, hear, gone) {
    const d = c.peerConnection.createDataChannel('game', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 });
    let over = false; const end = d.end = () => { if (!over) { over = true; gone(); } }; // a channel whose other end is dead takes long to close
    d.binaryType = 'arraybuffer';
    d.onopen = () => open(d); d.onmessage = e => late(() => hear(text(e.data))); d.onclose = end; c.on('close', end); c.on('error', end);
    c.peerConnection.addEventListener('connectionstatechange', () => { if (['failed', 'closed'].includes(c.peerConnection.connectionState)) end(); });
    return d;
  }
  function leave() { turn++; if (peer) { try { peer.destroy(); } catch (e) {} } peer = null; host = null; guests.clear(); }

  function meet() { // is there a host in this room? The name can be had only once.
    leave(); const mine = turn, id = `lastcar-${VERSION}-${room()}-${number}`;
    if (performance.now() > until) show('LOOKING FOR OTHERS');
    const p = peer = new Peer(id, { config: ice, debug: 0 }), timer = setTimeout(() => { if (mine === turn) { log('nobody answers, again'); meet(); } }, 7000); // a socket that hangs may hang for minutes
    let known = false; // it says so again after every new line to the meeting server
    p.on('open', () => { if (mine !== turn || known) return; known = true; clearTimeout(timer); role = 'host'; inbox.push('H'); log('host of', id); count(1); });
    p.on('connection', c => {
      c.on('open', () => {
        const unheard = [...guests.values()].filter(d => !d.heard).length; // the game does not know them yet
        if (Math.max(guests.size + 1, people + unheard) >= SEATS) { c.send('full'); setTimeout(() => c.close(), 500); return; }
        const d = channel(c, () => log('guest', c.peer, guests.size), m => { d.heard = true; inbox.push('M\t' + c.peer + '\t' + m); },
          () => { if (guests.get(c.peer) === d) { guests.delete(c.peer); inbox.push('-\t' + c.peer); log('gone', c.peer); } });
        guests.set(c.peer, d); c.send('welcome'); // his place is taken from now on
      });
    });
    p.on('disconnected', () => { if (mine === turn && role === 'host') setTimeout(() => { if (mine === turn && !p.destroyed) p.reconnect(); }, 2000); });
    p.on('error', e => {
      if (mine !== turn) return; clearTimeout(timer); log('error', e.type);
      if (e.type === 'unavailable-id') { if (role === 'host') return; join(id); }
      else if (role !== 'host') { role = 'host'; inbox.push('H'); show('NO CONNECTION: BOTS ONLY'); setTimeout(() => { if (role === 'host' && !guests.size && mine === turn) { role = ''; meet(); } }, 15000); }
    });
  }
  function join(id) {
    leave(); const mine = turn; const p = peer = new Peer({ config: ice, debug: 0 });
    const next = why => { if (mine !== turn) return; log('next room', why); if (why === 'peer-unavailable' && tries++ < 4) { setTimeout(() => { if (mine === turn) meet(); }, 1000); return; } tries = 0; number++; if (number > 9) number = 1; meet(); }; // the host just left: its name is free in a moment, stay in this room
    const timer = setTimeout(() => next('no answer'), 12000);
    p.on('error', e => { log('error', e.type); if (role !== 'guest') { clearTimeout(timer); next(e.type); } });
    p.on('open', () => {
      if (mine !== turn) return; const c = p.connect(id, { reliable: true });
      c.on('data', m => { if (m === 'full') { clearTimeout(timer); show('THAT ROOM IS FULL. THIS IS THE NEXT ONE', 9000); next('full'); } });
      c.on('open', () => channel(c, d => { if (mine !== turn) return; clearTimeout(timer); host = d; role = 'guest'; inbox.push('G'); count(1); log('guest of', id); },
        m => inbox.push('M\t\t' + m), () => { if (mine !== turn) return; if (role === 'guest') { log('host gone'); role = ''; show('THE HOST LEFT, ONE MOMENT'); setTimeout(() => { if (mine === turn) meet(); }, 100 + line * 2500); } }));
    });
  }
  function count() { if (playing && role) show(''); }

  addEventListener('pagehide', () => { try { peer?.destroy(); } catch (e) {} }); // the others hear at once that this tab is gone

  return {
    ready() { document.body.classList.add('on'); $('canvas').focus(); if (say.has('auto')) inbox.push('B'); },
    join() { if (playing) return; playing = true; number = 1; tries = 0; role = ''; meet(); },
    leave() { playing = false; role = ''; words = ''; leave(); inbox = []; },
    link() { return location.origin + location.pathname + (location.hash.length > 1 ? '#' + room() : ''); }, // nothing but letters and digits
    invited() { return location.hash.length > 1; },
    secret() { const a = 'abcdefghjkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(6)); history.replaceState(null, '', '#' + [...b].map(x => a[x % a.length]).join('')); }, // a room only who has the link finds
    copy() { navigator.clipboard.writeText(this.link()).catch(() => prompt('The link:', this.link())); },
    status() { if (until && performance.now() > until) { words = ''; until = 0; } return words; },
    poll() { if (!inbox.length) return ''; const s = inbox.join('\n'); inbox = []; return s; },
    send(id, s) { const d = id ? guests.get(id) : host; if (d && d.readyState === 'open' && d.bufferedAmount < 60000) { const b = raw(s); late(() => { try { d.send(b); } catch (e) {} }); } },
    people(n) { people = n; count(); },
    line(n) { line = n; }, lost() { if (role === 'guest') host?.end(); }, drop(id) { const d = guests.get(id); d?.end(); d?.close(); },
    note(s) { if (say.has('debug')) console.log('NOTE', role, s); },
    debug: say.has('debug'), last: '', now(s) { this.last = s; }, test(s) { inbox.push('T\t' + s); }, // for shaders.mjs and try.mjs: how things stand here, and where to go
    get role() { return role; },
  };
})();
