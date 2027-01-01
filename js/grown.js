/* 자라는 몸(몸 화면). window.GymGrown   근육 32개의 세트와 크기(0~1)만 넘기면 GPU가 모양과 색을 만들어요.
   정점마다 [어느 근육이 / 몇 mm / 어느 쪽 기울기로] 미는지는 grown-data.js에 미리 구워 두었어요(tools/body/pack.js).
   그래서 막대를 끌 때 JS가 하는 일은 숫자 64개를 바꾸고 한 번 그리는 것뿐이에요. 바뀐 것이 없으면 그리지 않아요.
   load(b64) → 모양을 한 번 풀어 둬요(기억해요). create(box, {theme, yaw, onPick, onTurn, before}) → 몸 하나. 안 되면 던져요.
   다 쓰면 dispose(): WebGL 자리를 바로 돌려줘요. */
(function () {
  'use strict';
  var IDS = ['chest_upper', 'chest_mid', 'chest_lower', 'traps_upper', 'traps_mid', 'traps_lower', 'rhomboids', 'lats_upper', 'lats_lower', 'erectors', 'rotator_cuff', 'delt_front', 'delt_side', 'delt_rear', 'biceps', 'brachialis', 'triceps_long', 'triceps_lateral', 'forearm_flexors', 'forearm_extensors', 'abs_upper', 'abs_lower', 'obliques', 'glute_max', 'glute_med', 'quads_rectus', 'quads_lateral', 'quads_medial', 'hamstrings', 'adductors', 'calves_gastro', 'calves_soleus'], N = IDS.length;
  // 0, 4, 10, 20세트의 색. 원래 근육 색을 붉은 쪽으로 옮긴 것
  var LOOK = {
    dark: { lv: ['#b7a19a', '#d67c6b', '#c9332a', '#980711'], base: '#8f989c', line: '#1c0a0a', dim: '#4a5256', hemi: ['#f1f3ff', '#4a4243', 1.75], key: 2.1, fill: .35, rim: 1.3 },
    light: { lv: ['#dcc8c0', '#e28f80', '#c22f27', '#860610'], base: '#cfd6d8', line: '#3a1614', dim: '#d3dadc', hemi: ['#ffffff', '#a99a97', 2.0], key: 1.9, fill: .35, rim: .8 }
  };
  var M = null;
  function load(b64) {
    if (M) return Promise.resolve();
    var t = atob(b64), u = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
    return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(function (b) { M = both(unfold(new Uint8Array(b))); });
  }
  /* 접은 것 풀기: 점마다 이웃 점(par)과의 차이가 적혀 있어요. 큰 자리 바이트와 작은 자리 바이트는 따로 */
  function unfold(u) {
    var h = new Int32Array(u.buffer, u.byteOffset, 4), n = h[0], ni = h[1], K = h[2], o = 16, i, k, d, p, v;
    function two(len) { var a = new Uint16Array(len), e = o + len; for (var i = 0; i < len; i++) a[i] = u[o + i] | u[e + i] << 8; o += 2 * len; return a; }
    function un(x) { return (x >> 1) ^ -(x & 1); }
    var I = two(ni), par = new Int32Array(n), top = 0; // 새 점은 늘 번호 차례로 나와요
    for (i = 0; i < ni; i++) { v = top - I[i]; if (!I[i]) { par[top] = i % 3 ? I[i - 1] : top - 1; top++; } I[i] = v; }
    function plain(a, c, k, q) { var s = two(n); for (var i = 0; i < n; i++) a[i * c + k] = un(s[i]) + (i ? a[par[i] * c + k] : 0); return q; }
    function scale(a, c, k, q) { for (var i = k; i < a.length; i += c) a[i] = Math.max(-32767, Math.min(32767, a[i] * q)); }
    function many(a, c, m) { for (var k = 0; k < m; k++) plain(a, c, k); return a; }
    var pos = many(new Int16Array(n * 3), 3, 3), nor = many(new Int16Array(n * 3), 3, 3), dir = many(new Int8Array(n * 4), 4, 3), info = many(new Int16Array(n * 4), 4, 4), ci = many(new Uint8Array(n * 4), 4, 4), cw = many(new Uint8Array(n * 4), 4, 4), ext = many(new Uint8Array(n * 4), 4, 4);
    for (k = 0; k < 3; k++) scale(nor, 3, k, 8); scale(info, 4, 0, 16); scale(info, 4, 1, 16); scale(info, 4, 2, 256);
    var idx = new Uint8Array(n * 8), tex = new Int16Array(n * K * 4);
    for (k = 0; k < K; k++) for (i = 0; i < n; i++) idx[i * 8 + k] = u[o++];
    for (d = 0; d < 4; d++) { var s = two(h[3]), at = 0; for (i = 0; i < n; i++) for (k = 0; k < K; k++) { v = idx[i * 8 + k]; if (v === 255) break; var x = un(s[at++]); if (i) for (p = 0; p < K; p++) if (idx[par[i] * 8 + p] === v) { x += tex[(par[i] * K + p) * 4 + d]; break; } tex[(i * K + k) * 4 + d] = x; } }
    for (d = 0; d < 4; d++) scale(tex, 4, d, d < 3 ? 4 : 5);
    for (i = 0; i < idx.length; i++) if (idx[i] === 255) idx[i] = 0;
    return { n: n, ni: ni, K: K, pos: pos, nor: nor, dir: dir, info: info, idx: idx, tex: tex, ci: ci, cw: cw, ext: ext, ix: I };
  }
  // 반쪽을 거울로 비춰 온몸으로
  function both(h) {
    var n = h.n, ni = h.ni, K = h.K, ix = h.ix;
    function twin(a, c, flip) { var r = new a.constructor(a.length * 2); r.set(a); r.set(a, a.length); if (flip) for (var i = a.length; i < r.length; i += c) r[i] = -r[i]; return r; }
    var I = new (n * 2 > 65535 ? Uint32Array : Uint16Array)(ni * 2); I.set(ix);
    for (var i = 0; i < ni; i += 3) { I[ni + i] = ix[i] + n; I[ni + i + 1] = ix[i + 2] + n; I[ni + i + 2] = ix[i + 1] + n; }
    var W = 2048, H = Math.ceil(n * 2 * K / W), T = new Int16Array(W * H * 4); T.set(twin(h.tex, 4, true));
    return { K: K, pos: twin(h.pos, 3, true), nor: twin(h.nor, 3, true), dir: twin(h.dir, 4, true), info: twin(h.info, 4), idx: twin(h.idx, 8), ci: twin(h.ci, 4), cw: twin(h.cw, 4), ext: twin(h.ext, 4), I: I, T: T, W: W, H: H };
  }
  var VERT_DECL = [
    'attribute vec4 aDir, aInfo, aIa, aIb, aCi, aCw, aExt; uniform highp isampler2D uTex; uniform float uGrow[' + N + ']; uniform float uSets[' + N + ']; uniform vec2 uOpen;',
    'varying vec4 vInfo; varying vec4 vMus; varying vec3 vO; varying float vId;',
    'vec3 gPos;',
    'float amt(float f){ return -0.32 + 1.32 * f; }',
    'void swing(inout vec3 p, inout vec3 n, vec2 c, float a){ float C = cos(a), S = sin(a); vec2 q = p.xy - c; p.xy = c + vec2(q.x*C - q.y*S, q.x*S + q.y*C); n.xy = vec2(n.x*C - n.y*S, n.x*S + n.y*C); }'].join('\n');
  var VERT_BODY = [
    'vec3 objectNormal = normalize(normal); { int id = gl_VertexID * KK; float d = 0.0; vec3 g = vec3(0.0);',
    'for (int k = 0; k < KK; k++) { int t = id + k; ivec4 e = texelFetch(uTex, ivec2(t & 2047, t >> 11), 0); float ix = k < 4 ? aIa[k] : aIb[k - 4]; float h = amt(uGrow[int(ix + 0.5)]);',
    'd += float(e.w) * h / 5e5; g += vec3(e.xyz) * h / 4096.0; }',
    'vec3 dir = normalize(aDir.xyz + vec3(1e-6)); gPos = position * 2.0 + dir * d; if (position.x == 0.0) gPos.x = 0.0;',
    'objectNormal = normalize(objectNormal - g);',
    'float sg = gPos.x < 0.0 || (gPos.x == 0.0 && dir.x < 0.0) ? -1.0 : 1.0; vec3 p = vec3(gPos.x * sg, gPos.yz), n = vec3(objectNormal.x * sg, objectNormal.yz);',
    'swing(p, n, vec2(0.185, 1.43), uOpen.x * aExt.x); swing(p, n, vec2(0.085, 0.93), uOpen.y * aExt.y);',
    'gPos = vec3(p.x * sg, p.yz); objectNormal = vec3(n.x * sg, n.yz); }',
    'float se = 0.0, gr = 0.0; for (int k = 0; k < 4; k++) { int m = int(aCi[k] + 0.5); se += aCw[k] * uSets[m]; gr += aCw[k] * uGrow[m]; }',
    'vId = aExt.w * 255.0; vMus = vec4(se, gr, aExt.z, vId > 31.5 ? 0.0 : 1.0); vInfo = vec4(aInfo.xy * 0.0546113, aInfo.zw * vec2(1.0, 2.0)); vO = position * 2.0;'].join('\n');

  function create(box, opts) {
    opts = opts || {}; var R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }), el = R.domElement, off = new AbortController(), on = { signal: off.signal };
    if (!R.capabilities.isWebGL2) { R.dispose(); R.forceContextLoss(); throw Error('WebGL2'); }
    R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); R.setClearColor(0, 0);
    el.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;outline:none;user-select:none;-webkit-user-select:none'; box.appendChild(el);
    var sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, .5, 20), fig = new THREE.Group(); sc.add(fig);
    var hemi = new THREE.HemisphereLight(), key = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), rim2 = new THREE.DirectionalLight();
    key.position.set(-1.5, 2.3, 1.7); fill.position.set(2.2, .2, 1.6); rim.position.set(2.2, 1, -1.8); rim2.position.set(-2.2, .6, -1.8); sc.add(hemi, key, fill, rim, rim2);
    var g = new THREE.BufferGeometry(); function at(n, a, c, norm) { g.setAttribute(n, new THREE.BufferAttribute(a, c, norm)); }
    at('position', M.pos, 3, true); at('normal', M.nor, 3, true); at('aDir', M.dir, 4, true); at('aInfo', M.info, 4, true);
    var a8 = new THREE.InterleavedBuffer(M.idx, 8); g.setAttribute('aIa', new THREE.InterleavedBufferAttribute(a8, 4, 0)); g.setAttribute('aIb', new THREE.InterleavedBufferAttribute(a8, 4, 4));
    at('aCi', M.ci, 4, false); at('aCw', M.cw, 4, true); at('aExt', M.ext, 4, true); g.setIndex(new THREE.BufferAttribute(M.I, 1));
    var tex = new THREE.DataTexture(M.T, M.W, M.H, THREE.RGBAIntegerFormat, THREE.ShortType); tex.internalFormat = 'RGBA16I'; tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
    var U = { uTex: { value: tex }, uGrow: { value: new Float32Array(N) }, uSets: { value: new Float32Array(N) }, uOpen: { value: new THREE.Vector2() }, uLv: { value: [0, 0, 0, 0].map(function () { return new THREE.Color(); }) }, uBase: { value: new THREE.Color() }, uSeam: { value: new THREE.Color() }, uDimC: { value: new THREE.Color() }, uSel: { value: -1 }, uDim: { value: 0 } };
    var mat = new THREE.MeshStandardMaterial({ roughness: .6, metalness: 0 });
    function vert(s) { return s.replace('#include <common>', '#include <common>\n' + VERT_DECL).replace('#include <beginnormal_vertex>', VERT_BODY.replace(/KK/g, M.K)).replace('#include <begin_vertex>', 'vec3 transformed = gPos;'); }
    mat.onBeforeCompile = function (s) {
      Object.assign(s.uniforms, U); s.vertexShader = vert(s.vertexShader);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', [
        '#include <common>',
        'varying vec4 vInfo, vMus; varying vec3 vO; varying float vId; uniform vec3 uLv[4], uBase, uSeam, uDimC; uniform float uSel, uDim;',
        'float gR, gB, gSel;',
        'vec3 heat(float s){ return s < 4.0 ? mix(uLv[0], uLv[1], s / 4.0) : s < 10.0 ? mix(uLv[1], uLv[2], (s - 4.0) / 6.0) : mix(uLv[2], uLv[3], min(1.0, (s - 10.0) / 10.0)); }',
        'vec3 bump(vec3 n, float h){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); vec3 q = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - q); }'].join('\n'))
        .replace('#include <color_fragment>', [
          'float mus = step(0.5, vMus.w), gr = clamp(vMus.y, 0.0, 1.0), dm = vMus.z; vec3 c = mix(mix(uBase, uSeam, 0.55 * step(32.5, vId)), heat(max(0.0, vMus.x)), mus);',
          // 결: 가는 섬유는 늘 옅게, 굵은 다발은 클수록 또렷하게
          'float f1 = vInfo.w * 900.0, w1 = 1.0 - smoothstep(0.7, 2.2, fwidth(f1)), f2 = vInfo.w * 420.0 + sin(vO.y * 60.0) * 0.25, w2 = 1.0 - smoothstep(0.6, 1.9, fwidth(f2));',
          'float inn = smoothstep(0.001, 0.010, vInfo.x), bun = sin(f2) * 0.5 + 0.5; bun = 1.0 - pow(1.0 - bun, 3.0);',
          'c *= 1.0 + mus * inn * (0.05 * w1 * (sin(f1) * 0.6 + sin(f1 * 1.74 + 1.3) * 0.4) * (0.5 + gr) - 0.20 * gr * w2 * (1.0 - bun));',
          'gB = mus * inn * gr * w2 * bun * 0.00055;',
          // 파인 곳은 어둡고 붉게, 볼록한 가운데는 조금 밝게
          'float ao = smoothstep(0.10, 0.95, vInfo.z); c *= mix(vec3(0.42), vec3(1.0), ao);',
          'float cre = 1.0 - smoothstep(0.0, 0.55, dm); c *= mix(vec3(1.0), vec3(0.50, 0.40, 0.40), mus * cre * (0.18 + 0.62 * gr)); c *= 1.0 + mus * 0.10 * gr * dm;',
          'float px = fwidth(vInfo.x), pi = fwidth(vInfo.y);',
          'float seam = 1.0 - smoothstep(0.0007, 0.0018 + px, vInfo.x), sin2 = (1.0 - smoothstep(0.0004, 0.0012 + pi, vInfo.y)) * mus;',
          'c = mix(c, uSeam, max(seam * mix(0.42, 0.80, gr), sin2 * 0.16));',
          'gSel = uSel < -0.5 ? 0.0 : 1.0 - step(0.5, abs(vId - uSel)); float sh = uSel < -0.5 ? 0.0 : uDim * (1.0 - gSel);',
          'c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), uDimC, 0.65), sh * 0.72); gR = mix(0.78, mix(0.64, 0.47, gr), mus * (1.0 - sh)); diffuseColor.rgb = c;'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
        .replace('#include <normal_fragment_maps>', 'if (gB > 0.0) normal = bump(normal, gB);')
        .replace('#include <opaque_fragment>', [
          'float fr = 1.0 - abs(dot(normal, normalize(vViewPosition))); outgoingLight += c * mus * 0.35 * fr * fr;',
          'outgoingLight *= 1.0 + 0.18 * gSel * uDim; outgoingLight = mix(outgoingLight, vec3(1.0), gSel * uDim * (1.0 - smoothstep(0.0022, 0.0026 + pi, vInfo.y)));',
          '#include <opaque_fragment>'].join('\n'));
    };
    var mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; fig.add(mesh);
    // 누른 근육 찾기: 같은 모양을 번호 색으로 9x9칸에 한 번 그려 읽는다
    var pm = new THREE.MeshBasicMaterial(); pm.onBeforeCompile = function (s) {
      Object.assign(s.uniforms, U); s.vertexShader = vert(s.vertexShader.replace('#include <begin_vertex>', VERT_BODY.replace(/KK/g, M.K) + '\n#include <begin_vertex>'));
      s.fragmentShader = 'varying float vId; void main(){ gl_FragColor = vec4(vId / 255.0, 1.0, 0.0, 1.0); }';
    };
    var rt = new THREE.WebGLRenderTarget(9, 9), px = new Uint8Array(9 * 9 * 4);
    var W = 0, H = 0, yaw = opts.yaw == null ? -.36 : opts.yaw, theme = opts.theme || 'dark', raf = 0, need = false, goal = null, vy = 0, last = 0, sel = -1, sdim = 0, gone = false, seen = true;
    var CY = .905, SPAN = 1.90;
    function place() { cam.aspect = W / H; var d = Math.max(SPAN, .98 / cam.aspect) / 2 / Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, CY + .12, d); cam.lookAt(0, CY, 0); cam.updateProjectionMatrix(); }
    function draw() { need = false; fig.rotation.y = yaw; R.render(sc, cam); me.frames++; }
    function kick() { need = true; if (!raf && !gone && seen && !document.hidden && W) raf = requestAnimationFrame(tick); }
    function tick(t) {
      raf = 0; if (gone) return; var dt = last ? Math.min(.05, (t - last) / 1000) : .016, go = false, t0 = performance.now(); last = t;
      if (me.before && me.before(t)) go = true;
      if (goal !== null) { var k = 1 - Math.exp(-dt * 8); yaw += (goal - yaw) * k; if (Math.abs(goal - yaw) < .003) { yaw = goal; goal = null; } else go = true; need = true; if (me.onTurn) me.onTurn(); }
      else if (!down && Math.abs(vy) > .03) { yaw += vy * dt; vy *= Math.exp(-dt * 3.4); go = need = true; if (me.onTurn) me.onTurn(); }
      var want = sel < 0 ? 0 : 1; if (Math.abs(want - sdim) > .01) { sdim += (want - sdim) * (1 - Math.exp(-dt * 14)); go = need = true; } else sdim = want; U.uDim.value = sdim;
      if (need) draw(); me.js = performance.now() - t0; if (go) kick(); else last = 0;
    }
    function resize() { var w = box.clientWidth, h = box.clientHeight; if (gone || !w || !h || (w === W && h === H)) return; W = w; H = h; R.setSize(w, h, false); place(); draw(); }
    var down = null;
    el.addEventListener('pointerdown', function (e) { if (down || (e.pointerType === 'mouse' && e.button)) return; down = { id: e.pointerId, x: e.clientX, y: e.clientY, m: 0, t: e.timeStamp, l: e.timeStamp }; goal = null; vy = 0; try { el.setPointerCapture(e.pointerId); } catch (x) { } });
    el.addEventListener('pointermove', function (e) {
      if (!down || e.pointerId !== down.id) return; var dx = e.clientX - down.x; down.m = Math.max(down.m, Math.abs(dx), Math.abs(e.clientY - down.y)); if (down.m < 7) return;
      if (!down.on) { down.on = 1; dx = 0; } down.x = e.clientX; var a = dx * .0105, dt = Math.max(.004, (e.timeStamp - down.l) / 1000); down.l = e.timeStamp; yaw += a; vy = Math.max(-8, Math.min(8, vy * .6 + a / dt * .4)); if (me.onTurn) me.onTurn(); kick();
    });
    function up(e) { if (!down || e.pointerId !== down.id) return; var d = down; down = null; if (e.type === 'pointercancel') { vy = 0; return; } if (d.m < 7) { vy = 0; if (e.timeStamp - d.t < 700 && me.onPick) me.onPick(pick(e.clientX, e.clientY)); } else if (e.timeStamp - d.l > 90) vy = 0; kick(); }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }, on); el.addEventListener('webglcontextrestored', kick, on);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else { last = 0; kick(); } }, on);
    var eye = new IntersectionObserver(function (a) { seen = a[a.length - 1].isIntersecting; last = 0; if (seen) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }); eye.observe(el);
    var fit = new ResizeObserver(resize); fit.observe(box);
    function pick(x, y) {
      var r = el.getBoundingClientRect(), S = 27; fig.rotation.y = yaw; cam.setViewOffset(r.width, r.height, x - r.left - S / 2, y - r.top - S / 2, S, S);
      mesh.material = pm; R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, 9, 9, px); R.setRenderTarget(null); mesh.material = mat; cam.clearViewOffset(); place();
      var b = 99, id = -1; for (var i = 0; i < 81; i++) { if (px[i * 4 + 1] < 128 || px[i * 4] >= N) continue; var d = Math.hypot(i % 9 - 4, (i / 9 | 0) - 4); if (d < b) { b = d; id = px[i * 4]; } }
      kick(); return id;
    }
    var me = {
      frames: 0, js: 0, onPick: opts.onPick, onTurn: opts.onTurn, before: opts.before, kick: kick, pick: pick, el: el,
      /* sets, grow: 근육 32개. grow 0 = 안 키운 몸, 1 = 다 큰 몸 */
      set: function (sets, grow) {
        U.uSets.value.set(sets); U.uGrow.value.set(grow); var a = grow;
        U.uOpen.value.set(.085 + .13 * (a[7] * .6 + a[8] * .4) + .05 * a[12], .006 + .05 * (a[26] * .5 + a[29] * .5)); kick();
      },
      select: function (i) { sel = i; if (i >= 0) U.uSel.value = i; kick(); },
      theme: function (t) { theme = t; var L = LOOK[t]; L.lv.forEach(function (c, i) { U.uLv.value[i].set(c); }); U.uBase.value.set(L.base); U.uSeam.value.set(L.line); U.uDimC.value.set(L.dim); hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2]; key.intensity = L.key; fill.intensity = L.fill; rim.intensity = L.rim; rim2.intensity = L.rim * .7; kick(); },
      face: function () { return Math.cos(yaw) >= 0 ? 'front' : 'back'; },
      turn: function (back, now) { var t = back ? Math.PI + .30 : -.30; t += Math.round((yaw - t) / 6.283185) * 6.283185; vy = 0; if (now) { yaw = t; goal = null; } else goal = t; kick(); },
      yaw: function () { return yaw; }, look: function () { return theme; }, sel: function () { return sel; }, now: function () { return { sets: Array.from(U.uSets.value), grow: Array.from(U.uGrow.value) }; },
      dispose: function () { if (gone) return; gone = true; if (raf) cancelAnimationFrame(raf); raf = 0; off.abort(); eye.disconnect(); fit.disconnect(); g.dispose(); mat.dispose(); pm.dispose(); tex.dispose(); rt.dispose(); R.dispose(); R.forceContextLoss(); el.remove(); }
    };
    me.theme(theme); resize(); return me;
  }
  var api = { load: load, create: create, unfold: unfold, IDS: IDS, LOOK: LOOK, get ready() { return !!M; } };
  if (typeof window !== 'undefined') window.GymGrown = api; if (typeof module !== 'undefined') module.exports = api;
})();
