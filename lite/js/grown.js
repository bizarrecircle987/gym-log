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
    dark: { lv: ['#b3a29c', '#d9796a', '#d02c24', '#ad0c12'], base: '#8f989c', line: '#1c0a0a', dim: '#4a5256', hemi: ['#f1f3ff', '#4a4243', 1.75], key: 2.1, fill: .35, rim: 1.3 },
    light: { lv: ['#dccbc4', '#e28b7c', '#c8271f', '#99080f'], base: '#cfd6d8', line: '#3a1614', dim: '#d3dadc', hemi: ['#ffffff', '#a99a97', 2.0], key: 1.9, fill: .35, rim: .8 }
  };
  // 안 키운 몸과 다 큰 몸에서 근육을 얼마나 밀지(구운 모양의 몇 배), 팔다리를 벌리는 정도
  var THIN = [], FULL = [], OPEN = [.075, .15, .06, .004, .055], CY = .898, SPAN = 1.88, BROAD = .03, WIDE = .98;
  IDS.forEach(function (id) {
    THIN.push(/^(quads|ham|add|glute|calves)/.test(id) ? -.62 : /^(abs|obl|erec)/.test(id) ? -.5 : -.8);
    FULL.push(/^lats/.test(id) ? .84 : /^chest/.test(id) ? 1.1 : /^delt/.test(id) ? 1.22 : /^(bi|brach|tri)/.test(id) ? 1.16 : /^(quads|ham)/.test(id) ? 1.1 : 1);
  });
  // 온몸의 평균도 조금 섞어요: 한 곳만 한 사람이 풍선처럼 되지 않게. 한 덩어리인 근육끼리는 크기를 서로 나눠 가져요(색은 제 것). 안 그러면 가슴 가운데만 솟아 턱이 져요
  var MATES = [[/^(lats_u|rota|rhom|traps_m)/, .4], [/^chest/, .8], [/^lats/, .7], [/^traps/, .5], [/^delt/, .35], [/^tri/, .5], [/^fore/, .5], [/^abs/, .4], [/^glute/, .5], [/^quads/, .45], [/^calves/, .5]].map(function (g) { return [IDS.map(function (id, i) { return g[0].test(id) ? i : -1; }).filter(function (i) { return i >= 0; }), g[1]]; });
  /* 쌓인 크기 32개 → 그릴 크기. 쉰 몫(keep)은 섞은 뒤에 제 것만 곱해요: 옆 근육이 쉰다고 하고 있는 근육이 줄면 안 돼요 */
  function mix(size, keep) {
    var a = Array.from(size); MATES.forEach(function (g) { var t = 0; g[0].forEach(function (i) { t += a[i] / g[0].length; }); g[0].forEach(function (i) { a[i] += (t - a[i]) * g[1]; }); });
    var all = a.reduce(function (x, y) { return x + y; }, 0) / N; return a.map(function (x, i) { return (x * .82 + all * .18) * keep[i]; });
  }
  function heat(t, s) { // 셰이더의 heat()와 같은 색을 화면 글자 쪽에서도. s = 0~20
    var k = s < 4 ? 0 : s < 10 ? 1 : 2, f = Math.min(1, [s / 4, (s - 4) / 6, (s - 10) / 10][k]), a = LOOK[t].lv[k], b = LOOK[t].lv[k + 1];
    return 'rgb(' + [1, 3, 5].map(function (i) { var x = parseInt(a.substr(i, 2), 16), y = parseInt(b.substr(i, 2), 16); return Math.round(x + (y - x) * f); }).join(',') + ')';
  }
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
    'attribute vec4 aDir, aInfo, aIa, aIb, aCi, aCw, aExt; uniform highp isampler2D uTex; uniform vec3 uM[' + N + ']; uniform vec3 uOpen;',
    'varying vec4 vInfo; varying vec4 vMus; varying vec3 vO; varying float vId;',
    'vec3 gPos;',
    'void swing(inout vec3 p, inout vec3 n, vec2 c, float a){ float C = cos(a), S = sin(a); vec2 q = p.xy - c; p.xy = c + vec2(q.x*C - q.y*S, q.x*S + q.y*C); n.xy = vec2(n.x*C - n.y*S, n.x*S + n.y*C); }'].join('\n');
  var VERT_BODY = [
    'vec3 objectNormal = normalize(normal); { int id = gl_VertexID * KK; float d = 0.0; vec3 g = vec3(0.0);',
    'for (int k = 0; k < KK; k++) { int t = id + k; ivec4 e = texelFetch(uTex, ivec2(t & 2047, t >> 11), 0); float ix = k < 4 ? aIa[k] : aIb[k - 4]; float h = uM[int(ix + 0.5)].z;',
    'd += float(e.w) * h / 5e5; g += vec3(e.xyz) * h / 4096.0; }',
    'vec3 dir = normalize(aDir.xyz + vec3(1e-6)); gPos = position * 2.0 + dir * d; if (position.x == 0.0) gPos.x = 0.0;',
    'objectNormal = normalize(objectNormal - g);',
    'float sg = gPos.x < 0.0 || (gPos.x == 0.0 && dir.x < 0.0) ? -1.0 : 1.0; vec3 p = vec3(gPos.x * sg, gPos.yz), n = vec3(objectNormal.x * sg, objectNormal.yz);',
    // 등과 어깨가 크면 윗몸이 옆으로 넓어져요. 팔은 통째로 따라가요
    'float bq = smoothstep(1.03, 1.24, p.y) * (1.0 - smoothstep(1.40, 1.52, p.y)) * smoothstep(0.03, 0.15, p.x); p.x += uOpen.z * max(bq, aExt.x);',
    'swing(p, n, vec2(0.185 + uOpen.z, 1.43), uOpen.x * aExt.x); swing(p, n, vec2(0.085, 0.93), uOpen.y * aExt.y);',
    'gPos = vec3(p.x * sg, p.yz); objectNormal = vec3(n.x * sg, n.yz); }',
    'float se = 0.0, gr = 0.0; for (int k = 0; k < 4; k++) { int m = int(aCi[k] + 0.5); se += aCw[k] * uM[m].x; gr += aCw[k] * uM[m].y; }',
    'vId = aExt.w * 255.0; vMus = vec4(se, gr, aExt.z, vId > 31.5 ? 0.0 : 1.0); vInfo = vec4(aInfo.xy * 0.0546113, aInfo.zw * vec2(1.0, 2.0)); vO = position * 2.0;'].join('\n');

  function create(box, opts) {
    opts = opts || {}; var R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }), el = R.domElement, off = new AbortController(), on = { signal: off.signal };
    if (!R.capabilities.isWebGL2) { R.dispose(); R.forceContextLoss(); throw Error('WebGL2'); }
    var bad = false; R.debug.onShaderError = function (gl, p, v, f) { if (gl.isContextLost()) return; bad = true; console.warn('몸', gl.getProgramInfoLog(p), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)); };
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
    var U = { uTex: { value: tex }, uM: { value: new Float32Array(N * 3) }, uOpen: { value: new THREE.Vector3() }, uLv: { value: [0, 0, 0, 0].map(function () { return new THREE.Color(); }) }, uBase: { value: new THREE.Color() }, uSeam: { value: new THREE.Color() }, uDimC: { value: new THREE.Color() }, uMask: { value: 0 }, uEdge: { value: 0 }, uDim: { value: 0 } };
    var mat = new THREE.MeshStandardMaterial({ roughness: .6, metalness: 0 });
    function vert(s) { return s.replace('#include <common>', '#include <common>\n' + VERT_DECL).replace('#include <beginnormal_vertex>', VERT_BODY.replace(/KK/g, M.K)).replace('#include <begin_vertex>', 'vec3 transformed = gPos;'); }
    mat.onBeforeCompile = function (s) {
      Object.assign(s.uniforms, U); s.vertexShader = vert(s.vertexShader);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', [
        '#include <common>',
        'varying vec4 vInfo, vMus; varying vec3 vO; varying float vId; uniform vec3 uLv[4], uBase, uSeam, uDimC; uniform highp int uMask; uniform float uEdge, uDim;',
        'float gR, gB, gSel;',
        'vec3 heat(float s){ return s < 4.0 ? mix(uLv[0], uLv[1], s / 4.0) : s < 10.0 ? mix(uLv[1], uLv[2], (s - 4.0) / 6.0) : mix(uLv[2], uLv[3], min(1.0, (s - 10.0) / 10.0)); }',
        'vec3 bump(vec3 n, float h){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); vec3 q = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); vec3 r = abs(d) * n - q; float l = dot(r, r); return l > 0.0 ? r * inversesqrt(l) : n; }'].join('\n'))
        .replace('#include <color_fragment>', [
          'float mus = step(0.5, vMus.w), gr = clamp(vMus.y, 0.0, 1.0), dm = vMus.z; vec3 c = mix(mix(uBase, uSeam, 0.55 * step(32.5, vId)), heat(max(0.0, vMus.x)), mus);',
          // 결: 가는 섬유는 늘 옅게, 굵은 다발은 클수록 또렷하게
          'float f1 = vInfo.w * 900.0, w1 = 1.0 - smoothstep(0.7, 2.2, fwidth(f1)), f2 = vInfo.w * 420.0 + sin(vO.y * 60.0) * 0.25, w2 = 1.0 - smoothstep(0.6, 1.9, fwidth(f2));',
          'float inn = smoothstep(0.001, 0.010, vInfo.x), bun = sin(f2) * 0.5 + 0.5; bun = clamp(1.0 - bun, 0.0, 1.0); bun = 1.0 - bun * bun * bun;',
          'c *= 1.0 + mus * inn * (0.05 * w1 * (sin(f1) * 0.6 + sin(f1 * 1.74 + 1.3) * 0.4) * (0.5 + gr) - 0.20 * gr * w2 * (1.0 - bun));',
          'gB = mus * inn * gr * w2 * bun * 0.00055;',
          // 파인 곳은 어둡고 붉게, 볼록한 가운데는 조금 밝게
          'float ao = smoothstep(0.10, 0.95, vInfo.z); c *= mix(vec3(0.42), vec3(1.0), ao);',
          'float cre = 1.0 - smoothstep(0.0, 0.55, dm); c *= mix(vec3(1.0), vec3(0.50, 0.40, 0.40), mus * cre * (0.18 + 0.62 * gr)); c *= 1.0 + mus * 0.10 * gr * dm;',
          'float px = fwidth(vInfo.x), pi = fwidth(vInfo.y);',
          'float seam = 1.0 - smoothstep(0.0007, 0.0018 + px, vInfo.x), sin2 = (1.0 - smoothstep(0.0004, 0.0012 + pi, vInfo.y)) * mus;',
          'c = mix(c, uSeam, max(seam * mix(0.42, 0.80, gr), sin2 * 0.16));',
          'int vi = int(vId + 0.5); gSel = vi < 32 && (uMask >> vi & 1) == 1 ? 1.0 : 0.0; float sh = uMask == 0 ? 0.0 : uDim * (1.0 - gSel);',
          'c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), uDimC, 0.65), sh * 0.72); gR = mix(0.78, mix(0.64, 0.47, gr), mus * (1.0 - sh)); diffuseColor.rgb = c;'].join('\n'))
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
        .replace('#include <normal_fragment_maps>', 'if (gB > 0.0) normal = bump(normal, gB);')
        .replace('#include <opaque_fragment>', [
          'float fr = 1.0 - abs(dot(normal, normalize(vViewPosition))); outgoingLight += c * mus * 0.35 * fr * fr;',
          'outgoingLight *= 1.0 + 0.18 * gSel * uDim; outgoingLight = mix(outgoingLight, vec3(1.0), gSel * uEdge * uDim * (1.0 - smoothstep(0.0022, 0.0026 + pi, vInfo.y)));',
          '#include <opaque_fragment>'].join('\n'));
    };
    var mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; fig.add(mesh);
    // 누른 근육 찾기: 같은 모양을 번호 색으로 9x9칸에 한 번 그려 읽는다
    var pm = new THREE.MeshBasicMaterial(); pm.onBeforeCompile = function (s) {
      Object.assign(s.uniforms, U); s.vertexShader = vert(s.vertexShader.replace('#include <begin_vertex>', VERT_BODY.replace(/KK/g, M.K) + '\n#include <begin_vertex>'));
      s.fragmentShader = 'varying float vId; void main(){ gl_FragColor = vec4(vId / 255.0, 1.0, 0.0, 1.0); }';
    };
    var rt = new THREE.WebGLRenderTarget(9, 9), px = new Uint8Array(9 * 9 * 4);
    var W = 0, H = 0, yaw = opts.yaw == null ? -.36 : opts.yaw, theme = opts.theme || 'dark', raf = 0, need = false, goal = null, vy = 0, last = 0, sel = 0, sdim = 0, gone = false, seen = true;
    /* 보이는 창: Z = 확대(1~4), ox·oy = 확대하기 전 화면에서 왼쪽 위 점, ins = 아래에서 비켜 줄 높이(자세히 칸).
       카메라의 창만 바꿔 다시 그리므로 크게 봐도 또렷해요 */
    var Z = 1, ox = 0, oy = 0, ins = 0, insTo = 0, home = false, big = false;
    function place() { cam.aspect = W / H; var d = Math.max(SPAN, WIDE / cam.aspect) / 2 / Math.tan(cam.fov * Math.PI / 360); cam.position.set(0, CY + .12, d); cam.lookAt(0, CY, 0); cam.updateProjectionMatrix(); view(); }
    function zoom() { return (H - ins) / H * Z; }
    function view() {
      var s = zoom(), w = W / s, b = Z > 1.01; ox = w >= W ? (W - w) / 2 : Math.max(0, Math.min(W - w, ox)); oy = Math.max(0, Math.min(H - H / Z, oy)); cam.setViewOffset(W, H, ox, oy, w, H / s);
      var m = b ? 'linear-gradient(#000 calc(100% - ' + (ins + 28).toFixed(0) + 'px),transparent calc(100% - ' + ins.toFixed(0) + 'px))' : ''; if (el.style.maskImage !== m) el.style.maskImage = m;
      if (b !== big) { big = b; box.classList.toggle('big', b); }
    }
    function zoomAt(z, cx, cy, x, y) { Z = Math.max(1, Math.min(4, z)); var s = zoom(); ox = cx - x / s; oy = cy - y / s; view(); kick(); } // 몸의 점(cx, cy)이 손가락 사이(x, y)에 그대로
    function draw() { need = false; fig.rotation.y = yaw; R.render(sc, cam); me.frames++; }
    function kick() { need = true; if (!raf && !gone && seen && !document.hidden && W) raf = requestAnimationFrame(tick); }
    function tick(t) {
      raf = 0; if (gone) return; var dt = last ? Math.min(.05, (t - last) / 1000) : .016, go = false, t0 = performance.now(); last = t;
      if (me.before && me.before(t)) go = true;
      if (goal !== null) { var k = 1 - Math.exp(-dt * 8); yaw += (goal - yaw) * k; if (Math.abs(goal - yaw) < .003) { yaw = goal; goal = null; } else go = true; need = true; if (me.onTurn) me.onTurn(); }
      else if (!down && Math.abs(vy) > .03) { yaw += vy * dt; vy *= Math.exp(-dt * 3.4); go = need = true; if (me.onTurn) me.onTurn(); }
      if (home) { var h = 1 - Math.exp(-dt * 13); Z += (1 - Z) * h; ox += (0 - ox) * h; oy += (0 - oy) * h; if (Z < 1.004) { Z = 1; home = false; } else go = true; need = true; view(); }
      if (ins !== insTo) { ins += (insTo - ins) * (1 - Math.exp(-dt * 13)); if (Math.abs(insTo - ins) < .5) ins = insTo; else go = true; need = true; view(); }
      var want = sel ? 1 : 0; if (Math.abs(want - sdim) > .01) { sdim += (want - sdim) * (1 - Math.exp(-dt * 14)); go = need = true; } else sdim = want; U.uDim.value = sdim;
      if (need) draw(); me.js = performance.now() - t0; if (go) kick(); else last = 0;
    }
    function resize() { var w = box.clientWidth, h = box.clientHeight; if (gone || !w || !h || (w === W && h === H)) return; W = w; H = h; R.setSize(w, h, false); place(); draw(); }
    /* 한 손가락 = 돌리기, 두 손가락 = 확대와 옮기기, 확대한 채 두 번 톡 = 처음 크기. 위아래로 미는 한 손가락은 화면의 몫 */
    var down = null, two = null, tap = null, pts = {};
    function here(e) { var r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    function pair() { var k = Object.keys(pts), a = pts[k[0]], b = pts[k[1]]; return k.length < 2 ? null : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(24, Math.hypot(a.x - b.x, a.y - b.y)) }; }
    function grip(e, moved) { return { id: e.pointerId, x: e.clientX, y: e.clientY, m: moved ? 99 : 0, on: moved ? 1 : 0, t: e.timeStamp, l: e.timeStamp }; }
    el.addEventListener('pointerdown', function (e) {
      if ((e.pointerType === 'mouse' && e.button) || Object.keys(pts).length > 1) return; pts[e.pointerId] = here(e); pts[e.pointerId].e = e; goal = null; vy = 0; home = false; try { el.setPointerCapture(e.pointerId); } catch (x) { }
      var q = pair(); if (q) { var s = zoom(); down = null; tap = null; two = { d: q.d, z: Z, x: ox + q.x / s, y: oy + q.y / s }; } else down = grip(e);
    });
    el.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return; pts[e.pointerId] = here(e); pts[e.pointerId].e = e;
      if (two) { var q = pair(); zoomAt(two.z * q.d / two.d, two.x, two.y, q.x, q.y); return; }
      if (!down || e.pointerId !== down.id) return; var dx = e.clientX - down.x; down.m = Math.max(down.m, Math.abs(dx), Math.abs(e.clientY - down.y)); if (down.m < 7) return;
      if (!down.on) { down.on = 1; dx = 0; } down.x = e.clientX; var a = dx * .0105 / Math.pow(Z, .6), dt = Math.max(.004, (e.timeStamp - down.l) / 1000); down.l = e.timeStamp; yaw += a; vy = Math.max(-8, Math.min(8, vy * .6 + a / dt * .4)); if (me.onTurn) me.onTurn(); kick();
    });
    function up(e) {
      if (!pts[e.pointerId]) return; delete pts[e.pointerId];
      if (two) { two = null; if (Z < 1.06) home = Z > 1; var k = Object.keys(pts)[0]; if (k) down = grip(pts[k].e, true); kick(); return; } // 남은 손가락은 이어서 돌려요
      if (!down || e.pointerId !== down.id) return; var d = down; down = null; if (e.type === 'pointercancel') { vy = 0; return; }
      if (d.m < 7) {
        vy = 0; if (e.timeStamp - d.t > 700) return; var l = tap; tap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
        if (l && Z > 1.01 && e.timeStamp - l.t < 350 && Math.hypot(l.x - tap.x, l.y - tap.y) < 32) { tap = null; me.whole(); if (me.onTwice) me.onTwice(); } else if (me.onPick) me.onPick(pick(e.clientX, e.clientY));
      } else if (e.timeStamp - d.l > 90) vy = 0; kick();
    }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    function hold(e) { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); } // 두 손가락은 화면을 밀지 않아요
    el.addEventListener('touchstart', hold, { passive: false }); el.addEventListener('touchmove', hold, { passive: false });
    el.addEventListener('wheel', function (e) { if (!e.ctrlKey) return; e.preventDefault(); var p = here(e), s = zoom(); home = false; zoomAt(Z * Math.exp(-e.deltaY * .01), ox + p.x / s, oy + p.y / s, p.x, p.y); }, { passive: false });
    el.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }, on); el.addEventListener('webglcontextrestored', kick, on);
    document.addEventListener('visibilitychange', function () { if (document.hidden) { if (raf) cancelAnimationFrame(raf); raf = 0; } else { last = 0; kick(); } }, on);
    var eye = new IntersectionObserver(function (a) { seen = a[a.length - 1].isIntersecting; last = 0; if (seen) kick(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }); eye.observe(el);
    var fit = new ResizeObserver(resize); fit.observe(box);
    function pick(x, y) {
      var r = el.getBoundingClientRect(), s = zoom(), S = 27 / s; fig.rotation.y = yaw; cam.setViewOffset(W, H, ox + (x - r.left) / s - S / 2, oy + (y - r.top) / s - S / 2, S, S);
      mesh.material = pm; R.setRenderTarget(rt); R.clear(); R.render(sc, cam); R.readRenderTargetPixels(rt, 0, 0, 9, 9, px); R.setRenderTarget(null); mesh.material = mat; view();
      var b = 99, id = -1; for (var i = 0; i < 81; i++) { if (px[i * 4 + 1] < 128 || px[i * 4] >= N) continue; var d = Math.hypot(i % 9 - 4, (i / 9 | 0) - 4); if (d < b) { b = d; id = px[i * 4]; } }
      kick(); return id;
    }
    var me = {
      frames: 0, js: 0, onPick: opts.onPick, onTurn: opts.onTurn, onTwice: opts.onTwice, before: opts.before, kick: kick, pick: pick, el: el,
      /* sets = 색(0~20), grow = 크기(mix를 거친 것). 근육 32개. grow 0 = 안 키운 몸, 1 = 다 큰 몸 */
      set: function (sets, grow) {
        var u = U.uM.value, a = grow; for (var i = 0; i < N; i++) { u[i * 3] = sets[i]; u[i * 3 + 1] = a[i]; u[i * 3 + 2] = THIN[i] + (FULL[i] - THIN[i]) * a[i]; }
        U.uOpen.value.set(OPEN[0] + OPEN[1] * (a[7] * .6 + a[8] * .4) + OPEN[2] * a[12], OPEN[3] + OPEN[4] * (a[26] * .5 + a[29] * .5), BROAD * ((a[7] + a[8]) * .35 + a[12] * .3) - .006); kick();
      },
      /* i = 근육 번호, 번호 여럿(한 부위), -1 = 놓기 */
      select: function (i) { var a = typeof i === 'number' ? i < 0 ? [] : [i] : i; sel = 0; a.forEach(function (k) { sel |= 1 << k; }); if (sel) { U.uMask.value = sel; U.uEdge.value = a.length > 1 ? 0 : 1; } kick(); },
      whole: function () { if (Z > 1) { home = true; kick(); } }, room: function (px, now) { insTo = px; if (now) { ins = px; if (W) view(); } kick(); },
      zoom: function () { return { z: Z, x: ox, y: oy, room: ins }; }, zoomAt: function (z, x, y) { var s = zoom(); zoomAt(z, ox + x / s, oy + y / s, x, y); },
      pose: function (y) { yaw = y; goal = null; vy = 0; kick(); },
      theme: function (t) { theme = t; var L = LOOK[t]; L.lv.forEach(function (c, i) { U.uLv.value[i].set(c); }); U.uBase.value.set(L.base); U.uSeam.value.set(L.line); U.uDimC.value.set(L.dim); hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2]; key.intensity = L.key; fill.intensity = L.fill; rim.intensity = L.rim; rim2.intensity = L.rim * .7; kick(); },
      face: function () { return Math.cos(yaw) >= 0 ? 'front' : 'back'; },
      turn: function (back, now) { var t = back ? Math.PI + .30 : -.30; t += Math.round((yaw - t) / 6.283185) * 6.283185; vy = 0; if (now) { yaw = t; goal = null; } else goal = t; kick(); },
      yaw: function () { return yaw; }, look: function () { return theme; }, sel: function () { return IDS.filter(function (x, i) { return sel >> i & 1; }); }, now: function () { var u = Array.from(U.uM.value), f = function (k) { return u.filter(function (v, i) { return i % 3 === k; }); }; return { sets: f(0), grow: f(1) }; },
      dispose: function () { if (gone) return; gone = true; if (raf) cancelAnimationFrame(raf); raf = 0; off.abort(); eye.disconnect(); fit.disconnect(); g.dispose(); mat.dispose(); pm.dispose(); tex.dispose(); rt.dispose(); R.dispose(); R.forceContextLoss(); el.remove(); }
    };
    // 몸이 정말 그려졌나: 가운데 세로줄을 읽어 봐요. 안 그려졌으면 빈 무대 대신 목록만 보여요 (app.js bootGrown)
    me.theme(theme); resize(); if (bad || !drawn()) { me.dispose(); throw Error('몸이 안 그려져요'); } return me;
    function drawn() { var gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(8 * h * 4), n = 0, i; if (!W || gl.isContextLost()) return true; draw(); gl.readPixels((w >> 1) - 4, 0, 8, h, gl.RGBA, gl.UNSIGNED_BYTE, px); for (i = 3; i < px.length; i += 4) if (px[i] > 200 && px[i - 1] + px[i - 2] + px[i - 3] > 24) n++; return n > h * .3; }
  }
  var api = { load: load, create: create, unfold: unfold, IDS: IDS, LOOK: LOOK, mix: mix, heat: heat, THIN: THIN, FULL: FULL, OPEN: OPEN, get ready() { return !!M; } };
  if (typeof window !== 'undefined') window.GymGrown = api; if (typeof module !== 'undefined') module.exports = api;
})();
