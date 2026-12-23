// The game asks for its graphics programs one at a time and waits for each: the first visit stood still for half a minute, and races stuttered.
// Here all of them (shaders.json, recorded from real races by try/cold.mjs) are built side by side in the game's own canvas while it downloads.
// When the game asks for one, it gets the finished one. A program that is not in the list is built as before. ?nowarm switches this off.
window.Warm = (() => {
  const stats = { all: 0, failed: 0, hit: 0, miss: 0, ms: 0, waited: 0, linked: 0, drawn: 0 };
  const ATTR = { alpha: false, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, desynchronized: false };
  const rest = ms => new Promise(k => setTimeout(k, ms));
  const asked = new URLSearchParams(location.search).has('debug') ? [] : null; // every program the game asks for, for the next recording
  const ready = new Map(); // text of a program -> programs built ahead, each given out once: a program keeps its own uniforms
  const tag = new WeakMap(); // program -> its place in asked
  // A browser with OVR_multiview2 gets another text in a block for two eyes that is never switched on: not a difference.
  const plain = s => s.replace(/#ifdef USE_MULTIVIEW\n[^]*?#else/, '#ifndef USE_MULTIVIEW');
  const key = (v, f, a, t) => plain(v) + '\u0001' + plain(f) + '\u0001' + JSON.stringify(a) + '\u0001' + JSON.stringify(t);

  // Many drivers finish a program only at its first draw, for the way it is drawn: seconds of standing still in the first race.
  // So each is drawn once in every way the recording saw (states.js): three corners in one point, which paints nothing.
  function drawer(gl, states) {
    const made = [], keep = (x, how) => (made.push(() => gl[how](x)), x), zero = keep(gl.createBuffer(), 'deleteBuffer'), index = keep(gl.createBuffer(), 'deleteBuffer'), block = keep(gl.createBuffer(), 'deleteBuffer'), fbs = new Map(), vaos = new Map();
    const bytes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5131: 2, 33635: 2 };
    gl.bindBuffer(gl.ARRAY_BUFFER, zero); gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, 64, gl.STATIC_DRAW); // WebGL: a buffer is either corners or their order, never both
    gl.bindBuffer(gl.UNIFORM_BUFFER, block); gl.bufferData(gl.UNIFORM_BUFFER, gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE), gl.STATIC_DRAW);
    for (let i = 0; i < 16; i++) gl.bindBufferBase(gl.UNIFORM_BUFFER, i, block);
    const set = (c, on) => on ? gl.enable(c) : gl.disable(c);
    const vao = list => { const k = JSON.stringify(list); if (!vaos.has(k)) { const v = keep(gl.createVertexArray(), 'deleteVertexArray'); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, zero); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
      for (const [i, n, t, z, s, int, d] of list) { gl.enableVertexAttribArray(i); int ? gl.vertexAttribIPointer(i, n, t, s, 0) : gl.vertexAttribPointer(i, n, t, !!z, s, 0); gl.vertexAttribDivisor(i, d); } vaos.set(k, v); } return vaos.get(k); };
    const image = (at, f, samples, form, type) => {
      if (samples || !form) { const r = keep(gl.createRenderbuffer(), 'deleteRenderbuffer'), size = { 6408: 32856, 6407: 32849 }[f] || f; gl.bindRenderbuffer(gl.RENDERBUFFER, r); samples ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, size, 4, 4) : gl.renderbufferStorage(gl.RENDERBUFFER, size, 4, 4); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); }
      else { const x = keep(gl.createTexture(), 'deleteTexture'); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, f, 4, 4, 0, form, type, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, x, 0); gl.bindTexture(gl.TEXTURE_2D, null); }
    };
    const target = t => { if (!t) return null; const k = JSON.stringify(t); if (!fbs.has(k)) { const f = keep(gl.createFramebuffer(), 'deleteFramebuffer'); fbs.set(k, f); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (const [at, ...x] of t[0]) image(at, ...x); if (t[1]) image(...t[1]); gl.drawBuffers(t[2].length ? t[2] : [gl.NONE]); } return fbs.get(k); };
    const unit = new Map([[gl.SAMPLER_2D, 0], [gl.SAMPLER_CUBE, 1], [gl.SAMPLER_2D_ARRAY, 2], [gl.SAMPLER_3D, 3], [gl.SAMPLER_2D_SHADOW, 4], [gl.SAMPLER_CUBE_SHADOW, 5], [gl.SAMPLER_2D_ARRAY_SHADOW, 6], [gl.INT_SAMPLER_2D, 7], [gl.UNSIGNED_INT_SAMPLER_2D, 8], [gl.INT_SAMPLER_2D_ARRAY, 9], [gl.UNSIGNED_INT_SAMPLER_2D_ARRAY, 10]]);
    return {
      draw(p, ways) {
        gl.useProgram(p);
        for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const u = gl.getActiveUniform(p, i); if (unit.get(u.type)) gl.uniform1iv(gl.getUniformLocation(p, u.name), new Int32Array(u.size).fill(unit.get(u.type))); } // two kinds of picture may not share a place
        const ins = []; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i < n; i++) { const a = gl.getActiveAttrib(p, i), at = gl.getAttribLocation(p, a.name); if (at >= 0) ins.push([at, a.type]); }
        for (const [at, type] of ins) type === gl.UNSIGNED_INT || type >= gl.UNSIGNED_INT_VEC2 && type <= gl.UNSIGNED_INT_VEC4 ? gl.vertexAttribI4ui(at, 0, 0, 0, 0) : type === gl.INT || type >= gl.INT_VEC2 && type <= gl.INT_VEC4 ? gl.vertexAttribI4i(at, 0, 0, 0, 0) : gl.vertexAttrib4f(at, 0, 0, 0, 1); // for corners without that value
        for (const w of ways) {
          const [mode, elements, attribs, blend, depth, dm, cm, cull, front, offset, scissor, t] = states[w];
          gl.bindFramebuffer(gl.FRAMEBUFFER, target(t)); gl.bindVertexArray(vao(attribs));
          set(gl.BLEND, blend); if (blend) { gl.blendFuncSeparate(...blend[0]); gl.blendEquationSeparate(...blend[1]); }
          set(gl.DEPTH_TEST, depth); if (depth) gl.depthFunc(depth); gl.depthMask(dm); gl.colorMask(...cm);
          set(gl.CULL_FACE, cull); if (cull) gl.cullFace(cull); gl.frontFace(front); set(gl.POLYGON_OFFSET_FILL, offset); set(gl.SCISSOR_TEST, scissor);
          elements ? gl.drawElementsInstanced(mode, 3, elements, 0, 1) : gl.drawArraysInstanced(mode, 0, 3, 1); stats.drawn++;
          if (asked) { const e = gl.getError(); if (e && !stats.bad) console.log('BAD ' + e + ' way ' + w + ' ' + JSON.stringify(states[w])); if (e) stats.bad = (stats.bad || 0) + 1; }
        }
      },
      end() { // the game expects everything as in a new canvas
        for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.POLYGON_OFFSET_FILL, gl.SCISSOR_TEST]) gl.disable(c);
        gl.blendFunc(gl.ONE, gl.ZERO); gl.blendEquation(gl.FUNC_ADD); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.cullFace(gl.BACK); gl.frontFace(gl.CCW);
        for (let i = 0; i < 16; i++) gl.vertexAttrib4f(i, 0, 0, 0, 1);
        gl.useProgram(null); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindRenderbuffer(gl.RENDERBUFFER, null);
        for (let i = 0; i < 16; i++) gl.bindBufferBase(gl.UNIFORM_BUFFER, i, null);
        gl.bindBuffer(gl.UNIFORM_BUFFER, null); gl.bindBuffer(gl.ARRAY_BUFFER, null); made.forEach(f => f());
        const e = gl.getError(); if (e) { stats.error = e; console.warn('drawing ahead: error', e); }
      },
    };
  }

  async function build(gl, list, progress) {
    const ext = gl.getExtension('KHR_parallel_shader_compile'), t0 = performance.now();
    const texts = list.shaders.map(s => s.map(i => list.lines[i]).join('\n')), made = new Map();
    const shader = (i, type) => { if (!made.has(i)) { const s = gl.createShader(type); gl.shaderSource(s, texts[i]); gl.compileShader(s); made.set(i, s); } return made.get(i); };
    const programs = list.programs;
    const make = ([v, f, a, t]) => {
      const p = gl.createProgram();
      gl.attachShader(p, shader(v, gl.VERTEX_SHADER)); gl.attachShader(p, shader(f, gl.FRAGMENT_SHADER));
      for (const [i, n] of a) gl.bindAttribLocation(p, i, n);
      if (t) gl.transformFeedbackVaryings(p, t[0], t[1]);
      gl.linkProgram(p); const k = key(texts[v], texts[f], a, t);
      ready.has(k) ? ready.get(k).push(p) : ready.set(k, [p]); return p;
    };
    stats.all = list.programs.length; const done = []; let open = [], next = 0;
    const width = Math.min(Math.max((navigator.hardwareConcurrency || 4) * 2, 8), 32), end = t0 + 120000;
    while ((next < programs.length || open.length) && performance.now() < end) {
      while (next < programs.length && open.length < width) { const p = make(programs[next++]); done.push(p); open.push(p); }
      gl.flush(); await rest(8);
      open = open.filter(p => ext ? !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR) : (gl.getProgramParameter(p, gl.LINK_STATUS), false));
      progress((next - open.length) / programs.length / 2);
    }
    if (list.states) { // a few at a time: the page stays alive and the bar honest
      const d = drawer(gl, list.states), px = new Uint8Array(4); let t1 = performance.now(); stats.linked = Math.round(t1 - t0);
      for (let i = 0; i < programs.length && performance.now() < end; i++) {
        const ways = programs[i][4]; if (ways && ways.length && done[i] && gl.getProgramParameter(done[i], gl.LINK_STATUS)) d.draw(done[i], ways);
        if (i % 4 === 3) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); progress(.5 + i / programs.length / 2); if (performance.now() - t1 > 40) { await rest(0); t1 = performance.now(); } }
      }
      d.end();
    }
    stats.ms = Math.round(performance.now() - t0);
    gl.flush(); for (const s of made.values()) gl.deleteShader(s);
  }

  // The game's calls: the text is kept back until it is known whether the program is there already.
  function answer(gl) {
    const o = {}, sh = new Map(), pr = new Map();
    const over = (k, f) => { o[k] = gl[k].bind(gl); gl[k] = f; };
    const known = new Set(); for (const k of ready.keys()) { const [v, f] = k.split('\u0001'); known.add(v); known.add(f); }
    const real = s => { const x = sh.get(s); if (x && !x.done) { x.done = true; o.shaderSource(s, x.text); o.compileShader(s); } };
    over('createShader', t => { const s = o.createShader(t); sh.set(s, { type: t, text: '', done: false }); return s; });
    over('shaderSource', (s, t) => { const x = sh.get(s); x.text = t; x.done = false; });
    over('compileShader', s => { if (!known.has(plain(sh.get(s).text))) real(s); });
    over('getShaderParameter', (s, q) => { const x = sh.get(s); if (x && !x.done && q === gl.COMPILE_STATUS) return true; return o.getShaderParameter(s, q); });
    over('getShaderInfoLog', s => sh.get(s) && !sh.get(s).done ? '' : o.getShaderInfoLog(s));
    over('deleteShader', s => { const x = sh.get(s); if (x) { x.gone = true; } o.deleteShader(s); if (![...pr.values()].some(p => !p.linked && p.s.includes(s))) sh.delete(s); });
    over('createProgram', () => { const p = o.createProgram(); pr.set(p, { s: [], a: [], t: null, to: null, linked: false }); return p; });
    over('attachShader', (p, s) => { pr.get(p).s.push(s); o.attachShader(p, s); });
    over('bindAttribLocation', (p, i, n) => { pr.get(p).a.push([i, n]); o.bindAttribLocation(p, i, n); });
    over('transformFeedbackVaryings', (p, n, m) => { pr.get(p).t = [[...n], m]; o.transformFeedbackVaryings(p, n, m); });
    over('linkProgram', p => {
      const x = pr.get(p), v = x.s.find(s => sh.get(s)?.type === gl.VERTEX_SHADER), f = x.s.find(s => sh.get(s)?.type === gl.FRAGMENT_SHADER);
      const list = v && f && ready.get(key(sh.get(v).text, sh.get(f).text, x.a, x.t));
      x.linked = true;
      if (asked) tag.set(p, asked.length);
      if (asked) asked.push([Math.round(performance.now()), sh.get(v).text, sh.get(f).text, x.a, x.t, !!(list && list.length)]);
      if (list && list.length) {
        const q = list.pop(), t = performance.now(), ok = o.getProgramParameter(q, gl.LINK_STATUS); stats.waited += Math.round(performance.now() - t);
        if (ok) { x.to = q; if (asked) tag.set(q, asked.length - 1); stats.hit++; return; }
        stats.failed++; o.deleteProgram(q);
      }
      stats.miss++; x.s.forEach(real); o.linkProgram(p);
    });
    for (const k of ['getProgramParameter', 'getProgramInfoLog', 'getUniformLocation', 'getUniformBlockIndex', 'uniformBlockBinding', 'useProgram', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation', 'getActiveUniformBlockName', 'getActiveUniformBlockParameter', 'getActiveUniforms', 'getUniformIndices', 'validateProgram', 'getFragDataLocation', 'getUniform', 'getTransformFeedbackVarying'])
      over(k, (p, ...a) => { const x = p && pr.get(p); return o[k](x && x.to || p, ...a); });
    over('deleteProgram', p => { const x = p && pr.get(p); if (x && x.to) o.deleteProgram(x.to); pr.delete(p); o.deleteProgram(p); });
  }

  return {
    stats, asked, tag,
    async start(canvas, url, progress) {
      try {
        const [list, gl] = [await (await fetch(url)).json(), canvas.getContext('webgl2', ATTR)];
        if (!gl) return;
        await build(gl, list, progress);
        answer(gl);
      } catch (e) { console.warn('graphics not prepared', e); }
      progress(1);
    },
  };
})();
