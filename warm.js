// The game asks for its graphics programs one at a time and waits for each: the first visit stood still for half a minute, and races stuttered.
// Here all of them (shaders.json, recorded from real races by try/cold.mjs) are built side by side in the game's own canvas while it downloads.
// When the game asks for one, it gets the finished one. A program that is not in the list is built as before. ?nowarm switches this off.
window.Warm = (() => {
  const stats = { all: 0, built: 0, failed: 0, hit: 0, miss: 0, ms: 0 };
  const ATTR = { alpha: false, depth: true, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false, desynchronized: false };
  const rest = ms => new Promise(k => setTimeout(k, ms));
  const ready = new Map(); // text of a program -> programs built ahead, each given out once: a program keeps its own uniforms
  const key = (v, f, a, t) => v + '\u0001' + f + '\u0001' + JSON.stringify(a) + '\u0001' + JSON.stringify(t);

  async function build(gl, list, progress) {
    const ext = gl.getExtension('KHR_parallel_shader_compile'), t0 = performance.now();
    const texts = list.shaders.map(s => s.map(i => list.lines[i]).join('\n')), made = new Map();
    const shader = (i, type) => { if (!made.has(i)) { const s = gl.createShader(type); gl.shaderSource(s, texts[i]); gl.compileShader(s); made.set(i, s); } return made.get(i); };
    stats.all = list.programs.length; let open = [], next = 0;
    const width = Math.min(Math.max((navigator.hardwareConcurrency || 4) * 2, 8), 32);
    while (next < list.programs.length || open.length) {
      while (next < list.programs.length && open.length < width) {
        const [v, f, a, t] = list.programs[next++], p = gl.createProgram();
        gl.attachShader(p, shader(v, gl.VERTEX_SHADER)); gl.attachShader(p, shader(f, gl.FRAGMENT_SHADER));
        for (const [i, n] of a) gl.bindAttribLocation(p, i, n);
        if (t) gl.transformFeedbackVaryings(p, t[0], t[1]);
        gl.linkProgram(p); open.push([p, key(texts[v], texts[f], a, t)]);
      }
      gl.flush(); await rest(8);
      const wait = [];
      for (const o of open) {
        if (ext && !gl.getProgramParameter(o[0], ext.COMPLETION_STATUS_KHR)) { wait.push(o); continue; }
        if (gl.getProgramParameter(o[0], gl.LINK_STATUS)) { ready.has(o[1]) ? ready.get(o[1]).push(o[0]) : ready.set(o[1], [o[0]]); stats.built++; } else { if (!stats.failed++) console.warn('program not built', gl.getProgramInfoLog(o[0]), gl.getAttachedShaders(o[0]).map(s => gl.getShaderInfoLog(s)).join(' '), gl.getError(), gl.isContextLost()); gl.deleteProgram(o[0]); }
      }
      open = wait; progress((stats.built + stats.failed) / stats.all);
    }
    for (const s of made.values()) gl.deleteShader(s);
    stats.ms = Math.round(performance.now() - t0);
  }

  // The game's calls: the text is kept back until it is known whether the program is there already.
  function answer(gl) {
    const o = {}, sh = new Map(), pr = new Map();
    const over = (k, f) => { o[k] = gl[k].bind(gl); gl[k] = f; };
    const known = new Set(); for (const k of ready.keys()) { const [v, f] = k.split('\u0001'); known.add(v); known.add(f); }
    const real = s => { const x = sh.get(s); if (x && !x.done) { x.done = true; o.shaderSource(s, x.text); o.compileShader(s); } };
    over('createShader', t => { const s = o.createShader(t); sh.set(s, { type: t, text: '', done: false }); return s; });
    over('shaderSource', (s, t) => { const x = sh.get(s); x.text = t; x.done = false; });
    over('compileShader', s => { if (!known.has(sh.get(s).text)) real(s); });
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
      if (list && list.length) { x.to = list.pop(); stats.hit++; return; }
      stats.miss++; x.s.forEach(real); o.linkProgram(p);
    });
    for (const k of ['getProgramParameter', 'getProgramInfoLog', 'getUniformLocation', 'getUniformBlockIndex', 'uniformBlockBinding', 'useProgram', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation', 'getActiveUniformBlockName', 'getActiveUniformBlockParameter', 'getActiveUniforms', 'getUniformIndices', 'validateProgram', 'getFragDataLocation', 'getUniform', 'getTransformFeedbackVarying'])
      over(k, (p, ...a) => { const x = p && pr.get(p); return o[k](x && x.to || p, ...a); });
    over('deleteProgram', p => { const x = p && pr.get(p); if (x && x.to) o.deleteProgram(x.to); pr.delete(p); o.deleteProgram(p); });
  }

  return {
    stats,
    async start(canvas, url, progress) {
      try {
        const [list, gl] = [await (await fetch(url)).json(), canvas.getContext('webgl2', ATTR)];
        if (!gl) return;
        await Promise.race([build(gl, list, progress), rest(120000)]);
        answer(gl);
      } catch (e) { console.warn('graphics not prepared', e); }
      progress(1);
    },
  };
})();
