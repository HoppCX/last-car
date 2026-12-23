// The game asks for its graphics programs one at a time and waits for each: a race through a land nobody has seen yet stood still for ten seconds and more.
// Here they are built ahead, side by side, in the game's own canvas: shaders.json lists all of them, recorded from races through every land (shaders.mjs), and which land wants which.
// Before the start those of the land behind the title; then the curtain waits for those of the next land (want, far, done), and the rest come quietly whenever nobody is racing.
// When the game asks for a program, it gets the finished one. One that is not in the list is built as before. ?nowarm switches all of this off.
// The engine also wants every material in its plain form, and draws with hardly any of those: half of all programs. So one from the list is only built when it is used; until then the list answers for it.
window.Warm = (() => {
  const stats = { all: 0, failed: 0, hit: 0, miss: 0, ms: 0, waited: 0, drawn: 0, lost: [] };
  const ATTR = { alpha: false, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, desynchronized: false };
  const NEW = 0, LINKING = 1, LINKED = 2, READY = 3, COMMON = 4; // COMMON: what so many lands want in one light, any land may
  const rest = ms => new Promise(k => setTimeout(k, ms)), debug = new URLSearchParams(location.search).has('debug');
  const unknown = []; // with ?debug: the text of every program that no recording knows, for tools/web/try.mjs
  const asked = new URLSearchParams(location.search).has('record') ? { texts: {}, programs: [] } : null, tag = new WeakMap(); // for the next recording (with nowarm): every program the game asks for; program -> its place there
  const ready = new Map(); // what a program is -> those built ahead, each given out once: a program keeps its own uniforms
  let gl = null, o = {}, list = null, all = [], drawer = null, pace = 0; // pace: the curtain is down 0, somebody looks on 1, somebody races 2

  // A browser with OVR_multiview2 gets another text in a block for two eyes that is never switched on: not a difference.
  const plain = s => s.replace(/#ifdef USE_MULTIVIEW\n[^]*?#else/, '#ifndef USE_MULTIVIEW');
  const hash = s => { s = plain(s); let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
  class Place { constructor(name) { this.name = name; } } // of a number of a program that is not built yet
  const key = (v, f, a, t) => v + ' ' + f + ' ' + JSON.stringify(a) + JSON.stringify(t);

  // Many drivers finish a program only at its first draw, for the way it is drawn. So each is drawn once in every way the recording saw (states.js): three corners in one point, which paints nothing.
  function pencil(states) {
    const zero = gl.createBuffer(), index = gl.createBuffer(), block = gl.createBuffer(), fbs = new Map(), vaos = new Map();
    gl.bindBuffer(gl.ARRAY_BUFFER, zero); gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW);
    gl.bindBuffer(gl.UNIFORM_BUFFER, block); gl.bufferData(gl.UNIFORM_BUFFER, gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE), gl.STATIC_DRAW);
    const set = (c, on) => on ? gl.enable(c) : gl.disable(c);
    const vao = l => { const k = JSON.stringify(l); if (!vaos.has(k)) { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, zero); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); if (!vaos.size) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, 64, gl.STATIC_DRAW);
      for (const [i, n, t, z, s, int, d] of l) { gl.enableVertexAttribArray(i); int ? gl.vertexAttribIPointer(i, n, t, s, 0) : gl.vertexAttribPointer(i, n, t, !!z, s, 0); gl.vertexAttribDivisor(i, d); } vaos.set(k, v); } return vaos.get(k); };
    const image = (at, f, samples, form, type) => {
      if (samples || !form) { const r = gl.createRenderbuffer(), size = { 6408: 32856, 6407: 32849 }[f] || f; gl.bindRenderbuffer(gl.RENDERBUFFER, r); samples ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, size, 4, 4) : gl.renderbufferStorage(gl.RENDERBUFFER, size, 4, 4); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); }
      else { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, f, 4, 4, 0, form, type, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, x, 0); }
    };
    const target = t => { if (!t) return null; const k = JSON.stringify(t); if (!fbs.has(k)) { const f = gl.createFramebuffer(); fbs.set(k, f); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (const [at, ...x] of t[0]) image(at, ...x); if (t[1]) image(...t[1]); gl.drawBuffers(t[2].length ? t[2] : [gl.NONE]); } return fbs.get(k); };
    const unit = new Map([[gl.SAMPLER_2D, 0], [gl.SAMPLER_CUBE, 1], [gl.SAMPLER_2D_ARRAY, 2], [gl.SAMPLER_3D, 3], [gl.SAMPLER_2D_SHADOW, 4], [gl.SAMPLER_CUBE_SHADOW, 5], [gl.SAMPLER_2D_ARRAY_SHADOW, 6], [gl.INT_SAMPLER_2D, 7], [gl.UNSIGNED_INT_SAMPLER_2D, 8], [gl.INT_SAMPLER_2D_ARRAY, 9], [gl.UNSIGNED_INT_SAMPLER_2D_ARRAY, 10]]);
    return (p, ways) => {
      o.useProgram(p); for (let i = 0; i < 16; i++) gl.bindBufferBase(gl.UNIFORM_BUFFER, i, block);
      for (let i = 0, n = o.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = o.getActiveUniform(p, i); if (unit.get(u.type)) gl.uniform1iv(o.getUniformLocation(p, u.name), new Int32Array(u.size).fill(unit.get(u.type))); } // two kinds of picture may not share a place
      for (let i = 0, n = o.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) { const a = o.getActiveAttrib(p, i), at = o.getAttribLocation(p, a.name), type = a.type; if (at < 0) continue; // for corners without that value
        type === gl.UNSIGNED_INT || type >= gl.UNSIGNED_INT_VEC2 && type <= gl.UNSIGNED_INT_VEC4 ? gl.vertexAttribI4ui(at, 0, 0, 0, 0) : type === gl.INT || type >= gl.INT_VEC2 && type <= gl.INT_VEC4 ? gl.vertexAttribI4i(at, 0, 0, 0, 0) : gl.vertexAttrib4f(at, 0, 0, 0, 1); }
      for (const w of ways) {
        if (!states[w]) continue; // it only works numbers out
        const [mode, elements, attribs, blend, depth, dm, cm, cull, front, offset, scissor, t] = states[w];
        gl.bindFramebuffer(gl.FRAMEBUFFER, target(t)); gl.bindVertexArray(vao(attribs));
        set(gl.BLEND, blend); if (blend) { gl.blendFuncSeparate(...blend[0]); gl.blendEquationSeparate(...blend[1]); }
        set(gl.DEPTH_TEST, depth); if (depth) gl.depthFunc(depth); gl.depthMask(dm); gl.colorMask(...cm);
        set(gl.CULL_FACE, cull); if (cull) gl.cullFace(cull); gl.frontFace(front); set(gl.POLYGON_OFFSET_FILL, offset); set(gl.SCISSOR_TEST, scissor);
        elements ? gl.drawElementsInstanced(mode, 3, elements, 0, 1) : gl.drawArraysInstanced(mode, 0, 3, 1); stats.drawn++;
      }
    };
  }
  // The game goes on in this canvas afterwards and trusts that everything is as it left it.
  function asItWas(work) {
    const G = c => gl.getParameter(c), on = [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.POLYGON_OFFSET_FILL, gl.SCISSOR_TEST], were = on.map(c => gl.isEnabled(c));
    const p = G(gl.CURRENT_PROGRAM), v = G(gl.VERTEX_ARRAY_BINDING), df = G(gl.DRAW_FRAMEBUFFER_BINDING), rf = G(gl.READ_FRAMEBUFFER_BINDING), rb = G(gl.RENDERBUFFER_BINDING), ab = G(gl.ARRAY_BUFFER_BINDING), ub = G(gl.UNIFORM_BUFFER_BINDING), pb = G(gl.PIXEL_UNPACK_BUFFER_BINDING), now = G(gl.ACTIVE_TEXTURE), kinds = [[gl.TEXTURE_2D, gl.TEXTURE_BINDING_2D], [gl.TEXTURE_CUBE_MAP, gl.TEXTURE_BINDING_CUBE_MAP], [gl.TEXTURE_3D, gl.TEXTURE_BINDING_3D], [gl.TEXTURE_2D_ARRAY, gl.TEXTURE_BINDING_2D_ARRAY]], tex = [];
    const bf = [gl.BLEND_SRC_RGB, gl.BLEND_DST_RGB, gl.BLEND_SRC_ALPHA, gl.BLEND_DST_ALPHA].map(G), be = [gl.BLEND_EQUATION_RGB, gl.BLEND_EQUATION_ALPHA].map(G), d = G(gl.DEPTH_FUNC), dm = G(gl.DEPTH_WRITEMASK), cm = G(gl.COLOR_WRITEMASK), cf = G(gl.CULL_FACE_MODE), ff = G(gl.FRONT_FACE);
    const blocks = [], fixed = []; for (let i = 0; i < 16; i++) { blocks.push([gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING, i), gl.getIndexedParameter(gl.UNIFORM_BUFFER_START, i), gl.getIndexedParameter(gl.UNIFORM_BUFFER_SIZE, i)]); fixed.push(gl.getVertexAttrib(i, gl.CURRENT_VERTEX_ATTRIB)); }
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    for (let i = 0; i < 11; i++) { gl.activeTexture(gl.TEXTURE0 + i); for (const [k, is] of kinds) { const x = G(is); if (x) { tex.push([i, k, x]); gl.bindTexture(k, null); } } } // the game's pictures would not fit what the shaders expect at these places
    try { work(); } finally {
      gl.bindVertexArray(v); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, df); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, rf); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); for (const [i, k, x] of tex) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(k, x); } gl.activeTexture(now); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pb); gl.bindBuffer(gl.ARRAY_BUFFER, ab);
      blocks.forEach(([b, from, size], i) => size ? gl.bindBufferRange(gl.UNIFORM_BUFFER, i, b, from, size) : gl.bindBufferBase(gl.UNIFORM_BUFFER, i, b)); gl.bindBuffer(gl.UNIFORM_BUFFER, ub);
      fixed.forEach((x, i) => x instanceof Uint32Array ? gl.vertexAttribI4uiv(i, x) : x instanceof Int32Array ? gl.vertexAttribI4iv(i, x) : gl.vertexAttrib4fv(i, x));
      on.forEach((c, i) => were[i] ? gl.enable(c) : gl.disable(c)); gl.blendFuncSeparate(...bf); gl.blendEquationSeparate(...be); gl.depthFunc(d); gl.depthMask(dm); gl.colorMask(...cm); gl.cullFace(cf); gl.frontFace(ff); o.useProgram(p);
    }
  }

  const text = i => { const r = list.shaders[i][1], t = []; for (let k = 0; k < r.length; k += 2) for (let n = 0; n < r[k + 1]; n++) t.push(list.lines[r[k] + n]); return t.join('\n'); };
  const shader = (i, type) => { const s = list.shaders[i]; if (!s.made) { s.made = o.createShader(type); s.users = 0; o.shaderSource(s.made, text(i)); o.compileShader(s.made); } s.users++; return s.made; };
  // It stands: its two texts, 300 KB in the page and again in the graphics process, are not needed any more.
  const done = e => { e.is = READY; const there = !e.given || o.isProgram(e.p); for (const i of [e.v, e.f]) { const s = list.shaders[i]; if (there) o.detachShader(e.p, s.made); if (!--s.users) { o.deleteShader(s.made); s.made = null; } } };
  function link(e) {
    const p = e.p = o.createProgram(); o.attachShader(p, shader(e.v, gl.VERTEX_SHADER)); o.attachShader(p, shader(e.f, gl.FRAGMENT_SHADER));
    for (const [i, n] of e.a) o.bindAttribLocation(p, i, n); if (e.t) o.transformFeedbackVaryings(p, e.t[0], e.t[1]); o.linkProgram(p); e.is = LINKING;
  }
  // Whether it went well is asked when the game wants it: that question waits for everything the graphics process has still to do.
  const linked = (e, ext) => { if (e.given) { done(e); return true; } if (ext && !o.getProgramParameter(e.p, ext.COMPLETION_STATUS_KHR)) return false; if (!ext) o.getProgramParameter(e.p, gl.LINK_STATUS); e.is = LINKED; return true; };
  // Works through some of them: links several at once, draws those that are linked. alone: the game has not begun. Else behind the curtain a few in every picture, one now and then while somebody looks on, none while somebody races, and it ends when another land is wanted.
  async function work(some, width, alone, says = () => {}, end = () => Infinity) {
    const ext = gl.getExtension('KHR_parallel_shader_compile'), px = new Uint8Array(4), was = told; let open = some.filter(e => e.is === LINKING), next = 0;
    for (;;) {
      while (!alone && pace > 1) await rest(300);
      while (next < some.length && open.length < width()) { const e = some[next++]; if (e.is === NEW && !e.given) { link(e); open.push(e); } }
      gl.flush(); await rest(alone ? 8 : pace ? 150 : 16); open = open.filter(e => !linked(e, ext));
      { const t = performance.now(), can = some.filter(e => e.is === LINKED).slice(0, alone ? 1e9 : pace ? 1 : 3);
        for (let i = 0; i < can.length; i += 4) { if (performance.now() > end()) return; const few = can.slice(i, i + 4).filter(e => !e.given); if (few.length) asItWas(() => few.forEach(e => drawer(e.p, e.ways)));
          can.slice(i, i + 4).forEach(done); if (alone) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); says(some); await rest(0); } else if (performance.now() - t > 5) break; } } // reading back is waiting until it is really done
      says(some); const left = some.filter(e => e.is !== READY && !e.given).length; if (!left || !alone && told !== was || performance.now() > end()) return;
    }
  }
  const share = some => some.length ? some.reduce((n, e) => n + (e.given ? READY : e.is), 0) / READY / some.length : 1;
  // where: 'snow night'. What is wanted there now; and with `later` what the land wants in any light, for the clock goes on.
  const of = (where, later) => { const [land, light] = where.split(' '); return all.filter(e => { if (!e.ways.length) return false; if (e.at.has('always') || e.at.has(where)) return true; let n = 0; for (const w of e.at) { const [l, x] = w.split(' '); if (later && l === land) return true; if (x === light) n++; } return n >= COMMON; }); };
  let queue = Promise.resolve(), told = null, wanted = [];
  const width = () => pace ? 1 : 4; // the picture waits for them
  async function quietly() { const drawn = all.filter(e => e.ways.length); while (drawn.some(e => e.is !== READY && !e.given)) { const some = [of(told), of(told, true)].map(l => l.filter(e => e.is !== READY && !e.given)).find(l => l.length) || []; await work(some.length ? some : drawn.filter(e => e.is !== READY && !e.given).slice(0, 24), width, false); await rest(30); } }

  // The game's calls: the text is kept back until it is known whether the program is there already.
  function answer() {
    const sh = new Map(), pr = new Map(), known = new Map(list ? list.shaders.map((s, i) => [s[0], i]) : []), over = (k, f) => { gl[k] = f; }; let open = null; // open: the engine puts down where the pictures of this program lie, and it is not built yet
    const names = new Map(list ? list.programs.map(([v, f, a, t, , , n]) => [key(list.shaders[v][0], list.shaders[f][0], a, t), n]) : []);
    const real = s => { const x = sh.get(s); if (x && !x.done) { x.done = true; o.shaderSource(s, x.text || text(known.get(x.hash))); o.compileShader(s); } };
    const drop = s => { const x = sh.get(s); if (x && x.gone && ![...pr.values()].some(p => p.late && p.s.includes(s))) { o.deleteShader(s); sh.delete(s); } };
    // Ready, or built now.
    const join = (p, x) => {
      const e = ready.get(x.key)?.find(e => !e.given);
      if (e) { e.given = true; // begun or not: it is wanted now
        if (e.is !== NEW) { const t = performance.now(), ok = o.getProgramParameter(e.p, gl.LINK_STATUS); stats.waited += Math.round(performance.now() - t); if (ok) { x.to = e.p; stats.hit++; return; } stats.failed++; o.deleteProgram(e.p); }
      }
      stats.miss++; if (debug) stats.lost.push([Math.round(performance.now()), e ? 'late' : names.has(x.key) ? 'again' : x.key]); if (debug && !e && !names.has(x.key)) unknown.push([Math.round(performance.now()), ...x.s.map(s => sh.get(s).text || text(known.get(sh.get(s).hash)))]); x.s.forEach(real); o.linkProgram(p);
    };
    const build = (p, x) => {
      x.late = 0; join(p, x); x.s.forEach(drop); const q = x.to || p, at = n => o.getUniformLocation(q, n), l = p.uniformLocsById; // the engine's own table (emscripten)
      for (const [n, to] of x.blocks) { const i = o.getUniformBlockIndex(q, n); if (i !== gl.INVALID_INDEX) o.uniformBlockBinding(q, i, to); }
      for (const i in l) if (l[i] instanceof Place) l[i] = at(l[i].name);
      o.useProgram(q); for (const [n, v] of x.set) gl.uniform1iv(at(n), v);
    };
    gl.cuts = false; for (const [k, on] of [['enable', true], ['disable', false]]) { const f = gl[k].bind(gl); over(k, c => { if (c === gl.SCISSOR_TEST) gl.cuts = on; f(c); }); } // the engine asks for it once a picture (tools/web/build), and the graphics process answers only when it has done all else
    over('createShader', t => { const s = o.createShader(t); sh.set(s, { type: t, text: '', hash: '', done: false, gone: false }); return s; });
    over('shaderSource', (s, t) => { const x = sh.get(s); x.text = t; x.done = false; });
    over('compileShader', s => { const x = sh.get(s); x.hash = hash(x.text); if (asked) asked.texts[x.hash] = x.text; if (known.has(x.hash)) x.text = ''; else real(s); });
    over('getShaderParameter', (s, q) => q === gl.COMPILE_STATUS || o.getShaderParameter(s, q)); // its two halves are translated side by side, and a mistake shows when they are joined
    over('getShaderInfoLog', s => sh.get(s) && !sh.get(s).done ? '' : o.getShaderInfoLog(s));
    over('deleteShader', s => { const x = sh.get(s); if (x) { x.gone = true; drop(s); } else o.deleteShader(s); });
    over('createProgram', () => { const p = o.createProgram(); pr.set(p, { s: [], a: [], t: null, key: '', names: null, late: 0, blocks: [], set: [], to: null }); return p; });
    over('attachShader', (p, s) => { pr.get(p).s.push(s); o.attachShader(p, s); });
    over('bindAttribLocation', (p, i, n) => { pr.get(p).a.push([i, n]); o.bindAttribLocation(p, i, n); });
    over('transformFeedbackVaryings', (p, n, m) => { pr.get(p).t = [[...n], m]; o.transformFeedbackVaryings(p, n, m); });
    over('linkProgram', p => {
      const x = pr.get(p), v = sh.get(x.s.find(s => sh.get(s)?.type === gl.VERTEX_SHADER)), f = sh.get(x.s.find(s => sh.get(s)?.type === gl.FRAGMENT_SHADER)); x.key = key(v.hash, f.hash, x.a, x.t); x.names = names.get(x.key);
      if (x.names) x.late = 2; else join(p, x); // the engine uses a program once to say where its pictures lie, and the second time to draw
      if (asked) { tag.set(p, asked.programs.length); const n = []; for (let i = 0, m = o.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < m; i++) { const u = o.getActiveUniform(p, i); n.push([u.name, u.size, u.type]); } asked.programs.push([v.hash, f.hash, x.a, x.t, n]); }
    });
    over('useProgram', p => { const x = p && pr.get(p); open = null; if (x && x.late && !--x.late) build(p, x); if (x && x.late) open = x; else o.useProgram(x && x.to || p); });
    const one = gl.uniform1i.bind(gl), some = gl.uniform1iv.bind(gl);
    over('uniform1i', (l, v) => { if (!open) one(l, v); else if (l) open.set.push([l.name, [v]]); });
    over('uniform1iv', (l, v, from = 0, n = 0) => { if (!open) some(l, v, from, n); else if (l) open.set.push([l.name, [...v.slice(from, n ? from + n : undefined)]]); });
    const say = { getProgramParameter: (x, q) => q === gl.LINK_STATUS ? true : q === gl.ACTIVE_UNIFORMS ? x.names.length : undefined, getActiveUniform: (x, i) => { const [name, size, type] = list.names[x.names[i]]; return { name, size, type }; },
      getUniformLocation: (x, n) => new Place(n), getUniformBlockIndex: (x, n) => x.blocks.push([n, 0]) - 1, uniformBlockBinding: (x, i, to) => { x.blocks[i][1] = to; return null; } };
    for (const k of ['getProgramParameter', 'getProgramInfoLog', 'getUniformLocation', 'getUniformBlockIndex', 'uniformBlockBinding', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation', 'getActiveUniformBlockName', 'getActiveUniformBlockParameter', 'getActiveUniforms', 'getUniformIndices', 'validateProgram', 'getFragDataLocation', 'getUniform', 'getTransformFeedbackVarying'])
      over(k, (p, ...a) => { const x = p && pr.get(p); if (x && x.late) { const y = say[k]?.(x, ...a); if (y !== undefined) return y; build(p, x); } return o[k](x && x.to || p, ...a); });
    over('deleteProgram', p => { const x = p && pr.get(p); if (x && x.to) o.deleteProgram(x.to); pr.delete(p); o.deleteProgram(p); if (x) x.s.forEach(drop); });
  }

  return {
    stats, asked, tag, unknown,
    // Before the game: the programs of its first land, but once all else is `loaded` only for a moment more: the rest comes behind the game's own curtain.
    async start(canvas, url, where, loaded, says) {
      const t0 = performance.now();
      try {
        gl = canvas.getContext('webgl2', ATTR); if (!gl) return;
        for (const k of ['createShader', 'shaderSource', 'compileShader', 'getShaderParameter', 'getShaderInfoLog', 'deleteShader', 'createProgram', 'attachShader', 'bindAttribLocation', 'transformFeedbackVaryings', 'linkProgram', 'getProgramParameter', 'getProgramInfoLog', 'getUniformLocation', 'getUniformBlockIndex', 'uniformBlockBinding', 'useProgram', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation', 'getActiveUniformBlockName', 'getActiveUniformBlockParameter', 'getActiveUniforms', 'getUniformIndices', 'validateProgram', 'getFragDataLocation', 'getUniform', 'getTransformFeedbackVarying', 'deleteProgram', 'detachShader', 'isProgram']) o[k] = gl[k].bind(gl);
        if (url) {
          list = await (await fetch(url)).json(); all = list.programs.map(([v, f, a, t, ways, at]) => ({ v, f, a, t, ways, at: new Set(at.map(i => list.where[i])), is: NEW, p: null, given: false }));
          for (const e of all) { const k = key(list.shaders[e.v][0], list.shaders[e.f][0], e.a, e.t); ready.has(k) ? ready.get(k).push(e) : ready.set(k, [e]); } stats.all = all.length;
          asItWas(() => { drawer = pencil(list.states); }); let end = performance.now() + 60000; loaded.then(() => { end = performance.now() + 5000; }); await work(of(where), () => Math.min(Math.max((navigator.hardwareConcurrency || 4) * 2, 8), 16), true, s => says(share(s)), () => end);
        }
        answer();
      } catch (e) { console.warn('graphics not prepared', e); }
      stats.ms = Math.round(performance.now() - t0); says(1);
    },
    // The game (party/world/packs.gd): this land comes next, in this light ('snow night'); how much of it is ready; and how quiet all of this has to be (pace).
    want(where) { if (where === told) return; told = where; wanted = of(where); if (list && !this.on) { this.on = true; quietly(); } },
    far: () => share(wanted), hush(n) { pace = n; },
  };
})();
