// Fetches the pieces of the game (tools/web/build, party/world/packs.gd): side by side, each once, counted while they come. Their names carry what is in them, so sw.js keeps them for good.
window.Packs = (() => {
  const all = new Map(), rest = ms => new Promise(k => setTimeout(k, ms)), titles = window.BUILD?.titles || [];
  async function pull(e, file, soon) {
    for (let turn = 0; ; turn++) try {
      const r = await fetch(file, soon ? {} : { priority: 'low' }); if (!r.ok) throw new Error(file + ' ' + r.status);
      const parts = [], from = r.body.getReader(); e.got = 0;
      for (;;) { const { done, value } = await from.read(); if (done) break; parts.push(value); e.got += value.length; }
      const b = new Uint8Array(e.got); let at = 0; for (const p of parts) { b.set(p, at); at += p.length; }
      e.data = b; return;
    } catch (x) { console.warn('again:', x.message); await rest(Math.min(1000 * 2 ** turn, 15000)); } // a bad line: it goes on when it is back
  }
  const want = (file, size, soon) => { if (!all.has(file)) { const e = { got: 0, size, data: null }; all.set(file, e); pull(e, file, soon); } };
  // The world behind the title: another one each time, but the first time one of the small ones, and it is on its way before the game itself has started.
  let seen = 0; try { seen = +(localStorage.getItem("visits") || 0); localStorage.setItem("visits", seen + 1); } catch (e) {}
  const few = seen ? titles : titles.slice(0, 4), now = few[Math.random() * few.length | 0];
  return {
    want, title: () => now ? now.track : 'w-12-meadow', light: () => { const [, , land, , time] = (now ? now.track : 'w-1-meadow').split('-'); return land + ' ' + ({ dusk: 'dusk', night: 'night' }[time] || 'day'); }, first: () => (now ? now.files : []).map(([f, s]) => (want(f, s, true), all.get(f))),
    got: f => all.get(f)?.got || 0, here: f => !!all.get(f)?.data,
    take(f) { const e = all.get(f); all.delete(f); return e.data.buffer; },
    progress: () => {}, // the page's (shell.html): how far the first world is, 0..1
  };
})();
