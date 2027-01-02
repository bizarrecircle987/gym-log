/* 운동하는 3D 몸. window.Move3D
   몸 모양(grown-data.js, 몸 탭과 같은 자료) + 함께 쓰는 뼈 무게·손·바로잡기 모양(shared.js) + 운동마다 관절 곡선(ex/<운동>.js, 몇 KB).
   장면마다 JS가 하는 일: 곡선 두 칸 사이 잇기, 뼈 17~29개, 숫자 넘기기, 한 번 그리기 */
(function () {
  'use strict';
  var IDS = ['chest_upper', 'chest_mid', 'chest_lower', 'traps_upper', 'traps_mid', 'traps_lower', 'rhomboids', 'lats_upper', 'lats_lower', 'erectors', 'rotator_cuff', 'delt_front', 'delt_side', 'delt_rear', 'biceps', 'brachialis', 'triceps_long', 'triceps_lateral', 'forearm_flexors', 'forearm_extensors', 'abs_upper', 'abs_lower', 'obliques', 'glute_max', 'glute_med', 'quads_rectus', 'quads_lateral', 'quads_medial', 'hamstrings', 'adductors', 'calves_gastro', 'calves_soleus'], N = IDS.length, NB = 17, HAND = 10;
  // 뼈 [부모, 붙은 자리] (src/rig.js 와 같음)
  var PAR = [-1, 0, 1, 2, 3, 2, 5, 5, 7, 7, 8, 0, 0, 12, 13, 14, 8], JP = [[0, .955, -.02], [0, 1.03, -.045], [0, 1.17, -.05], [0, 1.475, -.05], [0, 1.595, -.012], [.025, 1.452, -.01], [.198, 1.43, -.022], [.198, 1.43, -.022], [.274, 1.156, -.014], [.274, 1.156, -.014], [.331, .888, .018], [.094, .918, -.006], [.094, .918, -.006], [.112, .502, -.002], [.124, .088, -.032], [.135, .03, .085], [.331, .888, .018]], WR = JP[10];
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; } function sm(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); } function mix(a, b, t) { return a + (b - a) * t; }
  var LOOK = {
    dark: { lv: ['#8b8582', '#a8463a', '#cf1f15', '#f01c0a'], base: '#7f888c', line: '#170909', hemi: ['#f1f3ff', '#3a3536', 1.5], key: 2.3, fill: .4, rim: 1.5, glow: .42, floor: '#23282a', shade: .5 },
    light: { lv: ['#c9c1be', '#d2705f', '#cc2217', '#dc1206'], base: '#c6ced1', line: '#3a1614', hemi: ['#ffffff', '#a09592', 1.75], key: 2.0, fill: .35, rim: .7, glow: .28, floor: '#aebabe', shade: .30 }
  };
  function bytes(b64) { var t = atob(b64), u = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function open(u) { var l = u[0] | u[1] << 8 | u[2] << 16, h = JSON.parse(new TextDecoder().decode(u.subarray(4, 4 + l))); h.u = u.slice(4 + l); return h; }
  /* 접은 것 풀기: grown.js의 unfold와 같은 식 (par = 이웃 점, 바로잡기 모양을 풀 때도 씀) */
  function unfold(u) {
    var h = new Int32Array(u.buffer, u.byteOffset, 4), n = h[0], ni = h[1], K = h[2], o = 16, i, k, d, p, v;
    function two(len) { var a = new Uint16Array(len), e = o + len; for (var i = 0; i < len; i++) a[i] = u[o + i] | u[e + i] << 8; o += 2 * len; return a; }
    function un(x) { return (x >> 1) ^ -(x & 1); }
    var I = two(ni), par = new Int32Array(n), top = 0;
    for (i = 0; i < ni; i++) { v = top - I[i]; if (!I[i]) { par[top] = i % 3 ? I[i - 1] : top - 1; top++; } I[i] = v; }
    function plain(a, c, k) { var s = two(n); for (var i = 0; i < n; i++) a[i * c + k] = un(s[i]) + (i ? a[par[i] * c + k] : 0); }
    function scale(a, c, k, q) { for (var i = k; i < a.length; i += c) a[i] = Math.max(-32767, Math.min(32767, a[i] * q)); }
    function many(a, c, m) { for (var k = 0; k < m; k++) plain(a, c, k); return a; }
    var pos = many(new Int16Array(n * 3), 3, 3), nor = many(new Int16Array(n * 3), 3, 3), dir = many(new Int8Array(n * 4), 4, 3), info = many(new Int16Array(n * 4), 4, 4), ci = many(new Uint8Array(n * 4), 4, 4), cw = many(new Uint8Array(n * 4), 4, 4), ext = many(new Uint8Array(n * 4), 4, 4);
    for (k = 0; k < 3; k++) scale(nor, 3, k, 8); scale(info, 4, 0, 16); scale(info, 4, 1, 16); scale(info, 4, 2, 256);
    var idx = new Uint8Array(n * 8), tex = new Int16Array(n * K * 4);
    for (k = 0; k < K; k++) for (i = 0; i < n; i++) idx[i * 8 + k] = u[o++];
    for (d = 0; d < 4; d++) { var s = two(h[3]), at = 0; for (i = 0; i < n; i++) for (k = 0; k < K; k++) { v = idx[i * 8 + k]; if (v === 255) break; var x = un(s[at++]); if (i) for (p = 0; p < K; p++) if (idx[par[i] * 8 + p] === v) { x += tex[(par[i] * K + p) * 4 + d]; break; } tex[(i * K + k) * 4 + d] = x; } }
    for (d = 0; d < 4; d++) scale(tex, 4, d, d < 3 ? 4 : 5);
    for (i = 0; i < idx.length; i++) if (idx[i] === 255) idx[i] = 0;
    return { n: n, ni: ni, K: K, pos: pos, nor: nor, dir: dir, info: info, idx: idx, tex: tex, ci: ci, cw: cw, ext: ext, ix: I, par: par };
  }
  /* 이미 있으면 그대로, 없으면(몸 탭이 쓰고 지웠으면) 옆 파일에서 다시 받음 */
  function need(file, has) { return (has() ? Promise.resolve() : new Promise(function (ok, no) { var t = document.createElement('script'); t.src = BASE.replace(/ex\/$/, '') + file; t.onload = ok; t.onerror = function () { t.remove(); no(Error(file)); }; document.head.appendChild(t); })).then(function () { return bytes(has()); }); }
  var BODY = null; function rest() { return new Promise(function (ok) { setTimeout(ok, 0); }); }
  function load() { return body().catch(function (e) { BODY = null; throw e; }); }
  function body() {
    if (BODY) return BODY;
    return BODY = Promise.all([need('grown-data.js', function () { return window.GROWN_B64; }), need('shared.js', function () { return window.GymMove && GymMove.shared; })]).then(async function (r) {
      await rest(); var h = unfold(r[0]); await rest(); var s = open(r[1]), n = h.n, u = s.u, o = 0, i, k, K = s.K; GymMove.shared = null; // GROWN_B64 는 몸 탭도 쓰니 지우지 않음
      h.fx = s;
      function two(len) { var a = new Uint16Array(len); for (var i = 0; i < len; i++) a[i] = u[o + i] | u[o + len + i] << 8; o += 2 * len; return a; } function un(x) { return (x >> 1) ^ -(x & 1); }
      h.hands = {}; s.hands.forEach(function (q) { // 손 모양들
        var nv = q[1], z = two(nv * 3), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), ix = new Uint16Array(q[2] * 3), k, i, v;
        for (k = 0; k < 3; k++) for (v = 0, i = 0; i < nv; i++) { v += un(z[k * nv + i]); pos[i * 3 + k] = v / 20000; } for (k = 0; k < 3; k++) for (i = 0; i < nv; i++) nor[i * 3 + k] = (u[o++] << 24 >> 24) / 127; for (i = 0; i < nv; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = .26 + .74 * u[o++] / 255;
        z = two(ix.length); for (v = 0, i = 0; i < ix.length; i++) { v += un(z[i]); ix[i] = v; } h.hands[q[0]] = { pos: pos, nor: nor, col: col, ix: ix };
      });
      function four() { var a = new Uint8Array(n * 4); for (k = 0; k < 4; k++) for (i = 0; i < n; i++) a[i * 4 + k] = u[o++]; return a; }
      await rest(); h.sb = four(); h.sw = four(); h.reg = u.slice(o, o + n); o += n;
      // 바로잡기 모양 K장 (자리 3 + 면 방향 3): 모든 운동이 함께 씀
      var W = 2048, H = Math.ceil(n * K * 2 / W), T = new Int8Array(W * H * 4); for (k = 0; k < K; k++) { if (k % 2 === 0) await rest(); for (var c = 0; c < 6; c++) { var at = (k * 2 + (c > 2 ? 1 : 0)) * 4 + c % 3, st = K * 8; for (i = 0; i < n; i++) T[i * st + at] = (u[o++] << 24 >> 24) + (i ? T[h.par[i] * st + at] : 0); } }
      await rest();
      h.F = T; h.FW = W; h.FH = H;
      // 펼친 손은 손 모양으로 바꿔 끼우니 그리지 않아요
      var ix = [], cut = function (v) { return h.pos[v * 3] / 32767 * 2 > .27 && h.pos[v * 3 + 1] / 32767 * 2 < WR[1] - .005 && h.pos[v * 3 + 1] / 32767 * 2 > .70; };
      for (i = 0; i < h.ni; i += 3) if (!(cut(h.ix[i]) && cut(h.ix[i + 1]) && cut(h.ix[i + 2]))) ix.push(h.ix[i], h.ix[i + 1], h.ix[i + 2]);
      h.ix = Uint16Array.from(ix); h.ni = ix.length; return both(h);
    });
  }
  function both(h) {
    var n = h.n, ni = h.ni, K = h.K, ix = h.ix, i;
    function twin(a) { var r = new a.constructor(a.length * 2); r.set(a); r.set(a, a.length); return r; }
    var I = new Uint32Array(ni * 2); I.set(ix); for (i = 0; i < ni; i += 3) { I[ni + i] = ix[i] + n; I[ni + i + 1] = ix[i + 2] + n; I[ni + i + 2] = ix[i + 1] + n; }
    var W = 2048, H = Math.ceil(n * K / W), T = new Int16Array(W * H * 4); T.set(h.tex); var side = new Float32Array(n * 2); for (i = 0; i < n; i++) { side[i] = 1 + h.reg[i]; side[n + i] = -1 - h.reg[i]; } // 부호 = 왼/오른쪽, 크기 = 구역
    return { n: n, K: K, pos: twin(h.pos), nor: twin(h.nor), dir: twin(h.dir), info: twin(h.info), idx: twin(h.idx), ci: twin(h.ci), cw: twin(h.cw), ext: twin(h.ext), sb: twin(h.sb), sw: twin(h.sw), side: side, I: I, T: T, W: W, H: H, hands: h.hands, F: h.F, FW: h.FW, FH: h.FH, fx: h.fx };
  }
  /* 운동 하나: 머리말 + 관절 곡선 */
  var EX = {}, BASE = (document.currentScript && document.currentScript.src || 'js/move.js').replace(/[^\/]*$/, '') + 'ex/';
  function get(id) {
    return EX[id] || (EX[id] = (window.GymMove && GymMove.ex && GymMove.ex[id] ? Promise.resolve() : new Promise(function (ok, no) { var s = document.createElement('script'); s.src = BASE + id + '.js'; s.onload = ok; s.onerror = function () { EX[id] = null; s.remove(); no(Error(id)); }; document.head.appendChild(s); })).then(function () { return bytes(GymMove.ex[id]); }).then(function (u) {
      GymMove.ex[id] = null; var h = open(u), S = h.S, o = 0, nb = h.asym ? 29 : 17, nm = h.move.length;
      function cur(rows, c, k) { var len = rows * c, a = new Float32Array(len), z = h.u, i, j; for (i = 0; i < c; i++) for (var v = 0, d = 0, j = 0; j < rows; j++) { var x = z[o + i * rows + j] | z[o + len + i * rows + j] << 8; d += (x >> 1) ^ -(x & 1); v += d; a[j * c + i] = v * k; } o += len * 2; return a; }
      h.pel = cur(S, 3, 1 / 8000); h.q = cur(S, nb * 4, 1 / 30000); h.mp = cur(S, nm * 3, 1 / 8000); h.mq = cur(S, nm * 4, 1 / 30000); h.co = cur(h.C, (h.asym ? 2 : 1) * 24, h.cs); h.nb = nb; h.u = null; h.id = id; return h;
    }));
  }
  /* 휴대폰은 숫자 자리(uniform)를 vec4 256칸까지만 보장하고, float 배열은 한 칸에 하나씩만 들어가요. 넘치면 몸만 안 그려지니 꼭 vec4로 묶어요 (지금 약 190칸).
     uMus = (크기, 달아오름), uFx = (왼쪽, 오른쪽, 자리 배율, 면 배율), uBo = (숨, 한쪽 운동) */
  var DECL = [
    'attribute vec4 aDir, aInfo, aIa, aIb, aCi, aCw, aExt, aSb, aSw; attribute float aSide; uniform highp isampler2D uTex, uFix; uniform vec4 uMus[' + N + '], uBone[' + NB * 6 + '], uFx[24]; uniform vec2 uBo;',
    'varying vec4 vInfo; varying vec4 vMus; varying vec3 vO; varying float vId; vec3 gPos;',
    'float amt(float f){ return -0.32 + 1.32 * f; }'].join('\n');
  var MAIN = [
    'vec3 objectNormal = normalize(normal); { int vi = gl_VertexID % NN, id = vi * KK; float d = 0.0; vec3 g = vec3(0.0);',
    'for (int k = 0; k < KK; k++) { int t = id + k; ivec4 e = texelFetch(uTex, ivec2(t & 2047, t >> 11), 0); float ix = k < 4 ? aIa[k] : aIb[k - 4]; float h = amt(uMus[int(ix + 0.5)].x); d += float(e.w) * h / 5e5; g += vec3(e.xyz) * h / 4096.0; }',
    'vec3 p = position * 2.0 + normalize(aDir.xyz + vec3(1e-6)) * d; if (position.x == 0.0) p.x = 0.0; vec3 n = normalize(objectNormal - g);',
    'float sd = aSide < 0.0 ? -1.0 : 1.0; int reg = int(abs(aSide) + 0.5) - 1, sb = aSide < 0.0 ? NB3 : 0; float mid = smoothstep(0.0, 0.07, p.x);', // 가운데 선에서는 양쪽 평균
    'for (int k = 0; k < FK; k++) { int t = vi * FK * 2 + k * 2, a = reg * 8 + k; vec4 fx = uFx[a]; float cl = fx.x, cr = fx.y, c = mix(0.5 * (cl + cr), sd > 0.0 ? cl : cr, mid); p += vec3(texelFetch(uFix, ivec2(t & 2047, t >> 11), 0).xyz) * (fx.z * c); t++; n += vec3(texelFetch(uFix, ivec2(t & 2047, t >> 11), 0).xyz) * (fx.w * c); }',
    '{ float w = 1.0 - smoothstep(0.13, 0.19, p.x), f = smoothstep(-0.06, 0.06, p.z), b1 = (p.y - 1.29) / 0.11, b2 = (p.y - 1.08) / 0.09; p += n * uBo.x * w * f * (0.0065 * exp(-b1 * b1) + 0.0045 * exp(-b2 * b2)); }', // 숨 (pow는 음수에서 값이 없어요)
    'vec4 r0 = vec4(0.0), r1 = r0, r2 = r0; for (int k = 0; k < 4; k++) { int b = int(aSb[k] + 0.5) * 3 + sb; r0 += uBone[b] * aSw[k]; r1 += uBone[b + 1] * aSw[k]; r2 += uBone[b + 2] * aSw[k]; }',
    'vec4 q = vec4(p, 1.0); p = vec3(dot(r0, q), dot(r1, q), dot(r2, q)); if (position.x == 0.0) p.x = 0.0; n = vec3(dot(cross(r1.xyz, r2.xyz), n), dot(cross(r2.xyz, r0.xyz), n), dot(cross(r0.xyz, r1.xyz), n));',
    'gPos = vec3(p.x * sd, p.yz); objectNormal = normalize(vec3(n.x * sd, n.yz)); }',
    'float se = 0.0, gr = 0.0; for (int k = 0; k < 4; k++) { int m = int(aCi[k] + 0.5); gr += aCw[k] * uMus[m].x; se += aCw[k] * uMus[m].y; } if (aSide < 0.0) se *= 1.0 - (uBo.y < 1.5 ? uBo.y * smoothstep(0.165, 0.21, position.x * 2.0) : 0.72 * smoothstep(0.012, 0.045, position.x * 2.0) * (1.0 - smoothstep(0.98, 1.08, position.y * 2.0)));', // 한 팔 운동(1): 짚은 팔은 안 달아오름, 한 다리 운동(2): 받치는 오른다리는 덜
    'vId = aExt.w * 255.0; vMus = vec4(se, gr, aExt.z, vId > 31.5 ? 0.0 : 1.0); vInfo = vec4(aInfo.xy * 0.0546113, aInfo.zw * vec2(1.0, 2.0)); vO = position * 2.0;'].join('\n');
  function shade(s, U, M) {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + DECL).replace('#include <beginnormal_vertex>', MAIN.replace(/KK/g, M.K).replace(/NN/g, M.n).replace(/FK/g, M.fx.K).replace(/NB3/g, NB * 3)).replace('#include <begin_vertex>', 'vec3 transformed = gPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', [
      '#include <common>',
      'varying vec4 vInfo, vMus; varying vec3 vO; varying float vId; uniform vec3 uLv[4], uBase, uSeam; uniform float uGlow; float gR, gB, gH;',
      'vec3 heat(float s){ return s < 0.3 ? mix(uLv[0], uLv[1], s / 0.3) : s < 0.65 ? mix(uLv[1], uLv[2], (s - 0.3) / 0.35) : mix(uLv[2], uLv[3], min(1.0, (s - 0.65) / 0.35)); }',
      'vec3 bump(vec3 n, float h){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); vec3 q = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); vec3 r = abs(d) * n - q; float l = dot(r, r); return l > 0.0 ? r * inversesqrt(l) : n; }'].join('\n'))
      .replace('#include <color_fragment>', [
        'float mus = step(0.5, vMus.w), gr = clamp(vMus.y, 0.0, 1.0), dm = vMus.z; gH = mus * clamp(vMus.x, 0.0, 1.0); vec3 c = mix(mix(uBase, uSeam, 0.55 * step(32.5, vId)), heat(gH), mus);',
        'float f1 = vInfo.w * 900.0, w1 = 1.0 - smoothstep(0.7, 2.2, fwidth(f1)), f2 = vInfo.w * 420.0 + sin(vO.y * 60.0) * 0.25, w2 = 1.0 - smoothstep(0.6, 1.9, fwidth(f2));',
        'float inn = smoothstep(0.001, 0.010, vInfo.x), bun = sin(f2) * 0.5 + 0.5; bun = clamp(1.0 - bun, 0.0, 1.0); bun = 1.0 - bun * bun * bun;',
        'c *= 1.0 + mus * inn * (0.05 * w1 * (sin(f1) * 0.6 + sin(f1 * 1.74 + 1.3) * 0.4) * (0.5 + gr) - 0.20 * gr * w2 * (1.0 - bun)); gB = mus * inn * gr * w2 * bun * 0.00055;',
        'float ao = smoothstep(0.10, 0.95, vInfo.z); c *= mix(vec3(0.42), vec3(1.0), ao);',
        'float cre = 1.0 - smoothstep(0.0, 0.55, dm); c *= mix(vec3(1.0), vec3(0.50, 0.40, 0.40), mus * cre * (0.18 + 0.62 * gr)); c *= 1.0 + mus * 0.10 * gr * dm;',
        'float px = fwidth(vInfo.x), pi = fwidth(vInfo.y), seam = 1.0 - smoothstep(0.0007, 0.0018 + px, vInfo.x), sin2 = (1.0 - smoothstep(0.0004, 0.0012 + pi, vInfo.y)) * mus;',
        'float ln = max(seam * mix(0.42, 0.80, gr), sin2 * 0.16); c = mix(c, uSeam, ln); gH *= (1.0 - ln) * mix(0.55, 1.0, ao); gR = mix(0.78, mix(0.64, 0.47, gr), mus); diffuseColor.rgb = c;'].join('\n'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', 'if (gB > 0.0) normal = bump(normal, gB);')
      .replace('#include <opaque_fragment>', [
        'float fr = 1.0 - abs(dot(normal, normalize(vViewPosition))); outgoingLight += diffuseColor.rgb * mus * 0.30 * fr * fr;',
        'float hot = gH * gH; outgoingLight += uGlow * hot * (uLv[3] * 0.55 + vec3(1.0, 0.30, 0.12) * fr * 0.55);', // 달아오른 근육은 스스로 빛나요
        '#include <opaque_fragment>'].join('\n'));
  }
  /* 이 휴대폰에서 되는 길: 한 번 확인하면 적어 둬요 (Chrome이나 그리는 방법이 바뀌면 다시 확인) */
  var WAYS = 'gymlite.3d', VER = '1 ' + (/Chrom\w*\/(\d+)/.exec(navigator.userAgent) || ['', ''])[1] + ' ', memo = '';
  function wayNote() { try { memo = localStorage.getItem(WAYS) || memo; } catch (e) { } return memo.indexOf(VER) ? '' : memo.slice(VER.length); }
  function seenWay() { return wayNote() === 'plain' ? 'plain' : 'rich'; } function wayOk() { return wayNote() === 'rich'; }
  function keepWay(w) { if (wayNote() === w) return; memo = VER + w; try { localStorage.setItem(WAYS, memo); } catch (e) { } }
  /* 몸을 JS로: MAIN과 같은 셈을 반쪽에 하고(양쪽이 다르면 두 번) three.js 기본 재질에 꼭짓점 색으로. 셰이더를 고치지 않아서 손이 보이는 휴대폰이면 몸도 보여요 */
  function soft(M, U) {
    var n = M.n, K = M.K, FK = M.fx.K, nv = n * 2, P = new Float32Array(nv * 3), Q = new Float32Array(nv * 3), C = new Float32Array(nv * 3), g = new THREE.BufferGeometry(), A = {}, i, k, j;
    [['position', P], ['normal', Q], ['color', C]].forEach(function (a) { var b = A[a[0]] = new THREE.BufferAttribute(a[1], 3); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(a[0], b); }); g.setIndex(new THREE.BufferAttribute(M.I, 1));
    var mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62 })), d3 = new Float32Array(n * 3), p0 = new Float32Array(n * 3), n0 = new Float32Array(n * 3), G = new Float32Array(n * 6), last = new Float32Array(N).fill(-9), hot = -9, skin = '', grow = new Float32Array(N);
    for (i = 0; i < n; i++) { var x = M.dir[i * 4] / 127, y = M.dir[i * 4 + 1] / 127, z = M.dir[i * 4 + 2] / 127, l = Math.hypot(x, y, z) || 1, a = M.nor[i * 3], b = M.nor[i * 3 + 1], c = M.nor[i * 3 + 2], m = Math.hypot(a, b, c) || 1; d3[i * 3] = x / l; d3[i * 3 + 1] = y / l; d3[i * 3 + 2] = z / l; n0[i * 3] = a / m; n0[i * 3 + 1] = b / m; n0[i * 3 + 2] = c / m; for (k = 0; k < 3; k++) p0[i * 3 + k] = M.pos[i * 3 + k] / 32767 * 2; }
    function shape(u) { // 근육 크기: 눈에 띄게 바뀔 때만
      for (k = 0, j = 0; k < N; k++) j = Math.max(j, Math.abs(u[k * 4] - last[k])); if (j < .006) return; for (k = 0; k < N; k++) { last[k] = u[k * 4]; grow[k] = -.32 + 1.32 * last[k]; }
      for (i = 0; i < n; i++) { var d = 0, a = 0, b = 0, c = 0, t = i * K * 4, h; for (k = 0; k < K; k++, t += 4) { h = grow[M.idx[i * 8 + k]]; d += M.T[t + 3] * h; a += M.T[t] * h; b += M.T[t + 1] * h; c += M.T[t + 2] * h; } d /= 5e5; var q = i * 3, o = i * 6; G[o] = p0[q] ? p0[q] + d3[q] * d : 0; G[o + 1] = p0[q + 1] + d3[q + 1] * d; G[o + 2] = p0[q + 2] + d3[q + 2] * d; a = n0[q] - a / 4096; b = n0[q + 1] - b / 4096; c = n0[q + 2] - c / 4096; h = 1 / (Math.sqrt(a * a + b * b + c * c) || 1); G[o + 3] = a * h; G[o + 4] = b * h; G[o + 5] = c * h; }
    }
    function bend(s) { // 한쪽(s = 0 왼, 1 오른)의 바로잡기 + 숨 + 뼈
      var B = U.uBone.value, F = U.uFx.value, br = U.uBo.value[0], sg = s ? -1 : 1, sb = s * NB * 12, cc = new Float32Array(FK), T = M.F;
      for (i = 0; i < n; i++) {
        var o = i * 6, x = G[o], y = G[o + 1], z = G[o + 2], a = G[o + 3], b = G[o + 4], c = G[o + 5], r = (Math.abs(M.side[i]) + .5 | 0) - 1, mid = sm(x / .07), t = i * FK * 8, f, v, w;
        for (k = 0; k < FK; k++, t += 8) { f = (r * 8 + k) * 4; v = F[f]; w = F[f + 1]; v = mix(.5 * (v + w), s ? w : v, mid); if (!v) continue; w = v * F[f + 3]; v *= F[f + 2]; x += T[t] * v; y += T[t + 1] * v; z += T[t + 2] * v; a += T[t + 4] * w; b += T[t + 5] * w; c += T[t + 6] * w; }
        if (x < .19 && z > -.06 && y > .8) { v = (y - 1.29) / .11; w = (y - 1.08) / .09; v = br * (1 - sm((x - .13) / .06)) * sm((z + .06) / .12) * (.0065 * Math.exp(-v * v) + .0045 * Math.exp(-w * w)); x += a * v; y += b * v; z += c * v; }
        var m0 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0, m5 = 0, m6 = 0, m7 = 0, m8 = 0, m9 = 0, ma = 0, mb = 0; for (k = 0; k < 4; k++) { w = M.sw[i * 4 + k]; if (!w) continue; w /= 255; f = M.sb[i * 4 + k] * 12 + sb; m0 += B[f] * w; m1 += B[f + 1] * w; m2 += B[f + 2] * w; m3 += B[f + 3] * w; m4 += B[f + 4] * w; m5 += B[f + 5] * w; m6 += B[f + 6] * w; m7 += B[f + 7] * w; m8 += B[f + 8] * w; m9 += B[f + 9] * w; ma += B[f + 10] * w; mb += B[f + 11] * w; }
        o = (s * n + i) * 3; P[o] = p0[i * 3] ? (m0 * x + m1 * y + m2 * z + m3) * sg : 0; P[o + 1] = m4 * x + m5 * y + m6 * z + m7; P[o + 2] = m8 * x + m9 * y + ma * z + mb;
        x = (m5 * ma - m6 * m9) * a + (m6 * m8 - m4 * ma) * b + (m4 * m9 - m5 * m8) * c; y = (m9 * m2 - ma * m1) * a + (ma * m0 - m8 * m2) * b + (m8 * m1 - m9 * m0) * c; z = (m1 * m6 - m2 * m5) * a + (m2 * m4 - m0 * m6) * b + (m0 * m5 - m1 * m4) * c; w = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); Q[o] = x * w * sg; Q[o + 1] = y * w; Q[o + 2] = z * w;
      }
    }
    function tint(u) { // 색: 셰이더의 식에서 가는 결만 뺀 것
      var L = U.uLv.value, one = U.uBo.value[1], s, h = 0; for (k = 0; k < N; k++) h = Math.max(h, u[k * 4 + 1]); var key = L[0].getHex() + ' ' + one + ' ' + heatKey; if (Math.abs(h - hot) < .015 && key === skin) return; hot = h; skin = key;
      var base = U.uBase.value, seam = U.uSeam.value, glow = U.uGlow.value;
      for (i = 0; i < n; i++) {
        var id = M.ext[i * 4 + 3], mus = id > 31.5 ? 0 : 1, se = 0, gr = 0, x = p0[i * 3], y = p0[i * 3 + 1], ao = sm((M.info[i * 4 + 2] / 32767 - .1) / .85), dm = M.ext[i * 4 + 2] / 255, edge = M.info[i * 4] / 32767 * .0546113, sl, e, a, b, t; for (k = 0; k < 4; k++) { t = M.cw[i * 4 + k] / 255; gr += t * u[M.ci[i * 4 + k] * 4]; se += t * u[M.ci[i * 4 + k] * 4 + 1]; } gr = clamp(gr, 0, 1);
        var f = (1 + mus * .10 * gr * dm) * (1 - mus * .20 * gr * .35), cr = mus * (1 - sm(dm / .55)) * (.18 + .62 * gr); sl = (1 - sm((edge - .0007) / .0031)) * mix(.42, .80, gr);
        for (s = 0; s < 2; s++) {
          e = mus * clamp(se * (s ? 1 - (one < 1.5 ? one * sm((x - .165) / .045) : .72 * sm((x - .012) / .033) * (1 - sm((y - .98) / .1))) : 1), 0, 1); j = e < .3 ? 0 : e < .65 ? 1 : 2; t = j === 0 ? e / .3 : j === 1 ? (e - .3) / .35 : Math.min(1, (e - .65) / .35); a = L[j]; b = L[j + 1]; var q = (s * n + i) * 3, sk = id > 32.5 ? .55 : 0, hh = e * (1 - sl) * mix(.55, 1, ao), gw = glow * hh * hh * .42;
          C[q] = mix((mus ? mix(a.r, b.r, t) : mix(base.r, seam.r, sk)) * f * mix(.42, 1, ao) * (1 - cr * .5), seam.r, sl) + gw * (L[3].r * .55 + .15); C[q + 1] = mix((mus ? mix(a.g, b.g, t) : mix(base.g, seam.g, sk)) * f * mix(.42, 1, ao) * (1 - cr * .6), seam.g, sl) + gw * L[3].g * .55; C[q + 2] = mix((mus ? mix(a.b, b.b, t) : mix(base.b, seam.b, sk)) * f * mix(.42, 1, ao) * (1 - cr * .6), seam.b, sl) + gw * L[3].b * .55;
        }
      } A.color.needsUpdate = true;
    }
    var heatKey = ''; return { mesh: mesh, pose: function () { var u = U.uMus.value; heatKey = ''; for (k = 0, j = 0; k < N; k++) if (u[k * 4 + 1]) heatKey += k + ','; shape(u); bend(0); bend(1); tint(u); A.position.needsUpdate = A.normal.needsUpdate = true; } };
  }
  /* ---------- 기구: props.js 의 조각을 재질마다 한 덩어리로 ---------- */
  function gear() {
    var M = { iron: new THREE.MeshStandardMaterial({ color: '#33383a', roughness: .62, metalness: .35 }), steel: new THREE.MeshStandardMaterial({ color: '#aeb6b9', roughness: .32, metalness: .75 }), frame: new THREE.MeshStandardMaterial({ color: '#3a4043', roughness: .55, metalness: .35 }), pad: new THREE.MeshStandardMaterial({ color: '#1f2325', roughness: .82 }) }, FACE = {}, GEO = {}, PM = {};
    function face(kg) { // 무쇠 원판 앞면 숫자
      var c = document.createElement('canvas'); c.width = c.height = 512; var g = c.getContext('2d'); g.fillStyle = '#6d7375'; g.fillRect(0, 0, 512, 512); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      for (var k = 0; k < 2; k++) { g.save(); g.translate(256, 256); g.rotate(k * Math.PI); g.font = '400 84px Ant,BHS,sans-serif'; g.fillText(kg, 0, -142); g.font = '400 34px Ant,BHS,sans-serif'; g.fillText('KG', 0, -81); g.restore(); }
      var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
    }
    function lathe(key, v, r, seg) { // 모서리를 살리려고 면마다 법선을 따로. 축 = x
      if (GEO[key]) return GEO[key]; var g = new THREE.LatheGeometry(v.map(function (a) { return new THREE.Vector2(a[0], a[1]); }), seg).toNonIndexed(); g.computeVertexNormals(); var p = g.attributes.position, uv = g.attributes.uv, nn = g.attributes.normal;
      for (var i = 0; i < p.count; i++) { var x = p.getX(i), z = p.getZ(i), s = p.getY(i) > 0 ? 1 : -1, rr = Math.hypot(x, z) || 1, ny = nn.getY(i); uv.setXY(i, .5 + s * x / r / 2, .5 - z / r / 2); if (Math.abs(ny) < .6) { var k = Math.sqrt(1 - ny * ny) * (nn.getX(i) * x + nn.getZ(i) * z < 0 ? -1 : 1) / rr; nn.setXYZ(i, x * k, ny, z * k); } }
      return GEO[key] = g;
    }
    // 원판. 카메라를 가리면 가운데부터 둥글게 열려 테두리만 남음 (비쳐 보이지 않음)
    function plate(a) {
      var r = a.r, h = a.w / 2, g = lathe('p' + a.kg, [[.026, -h * .9], [.052, -h * .9], [.056, -h * .45], [r * .80, -h * .45], [r * .84, -h], [r * .975, -h], [r, -h * .8], [r, h * .8], [r * .975, h], [r * .84, h], [r * .80, h * .45], [.056, h * .45], [.052, h * .9], [.026, h * .9]], r, 56);
      var sk = a.kg + '/' + a.s, hole = PM[sk] ? PM[sk].hole : { value: 0 }, m = PM[sk] ? PM[sk].m : new THREE.MeshStandardMaterial({ map: FACE[a.kg] || (FACE[a.kg] = face(a.kg)), color: '#7c8488', roughness: .66, metalness: .3, side: THREE.DoubleSide }); if (!PM[sk]) m.onBeforeCompile = function (s) { s.uniforms.uHole = hole; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vRad;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRad = length(position.xz);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRad; uniform float uHole;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vRad < uHole) discard;'); };
      PM[sk] = { m: m, hole: hole }; var x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; x.rotation.order = 'ZYX'; x.rotation.z = -a.s * Math.PI / 2; x.position.set(a.x, a.y || 0, a.z || 0); x.userData = { hole: hole, r: r, s: a.s }; return x;
    }
    function roundBox(p) { var b = p.rd * .5, w = p.s[0] / 2 - b, h = p.s[1] / 2 - b, r = Math.min(p.rd, w, h), s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return new THREE.ExtrudeGeometry(s, { depth: p.s[2] - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 5 }).translate(0, 0, -p.s[2] / 2 + b); }
    var q = new THREE.Quaternion(), e = new THREE.Euler(), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
    function geo(p) {
      if (p.t === 'box') { var g = p.rd ? roundBox(p) : new THREE.BoxGeometry(p.s[0], p.s[1], p.s[2]), a = p.r || [0, 0, 0]; return g.applyMatrix4(m4.compose(new THREE.Vector3().fromArray(p.p), q.setFromEuler(e.set(a[0] * Math.PI / 180, a[1] * Math.PI / 180, a[2] * Math.PI / 180)), one)); }
      if (p.t === 'head') { var h = p.w / 2, r = p.r; return lathe('h' + r + ',' + p.w, [[0, -h], [r * .55, -h], [r * .60, -h * .93], [r * .86, -h * .93], [r, -h * .70], [r, h * .70], [r * .86, h * .93], [r * .60, h * .93], [r * .55, h], [0, h]], r, 40).clone().applyMatrix4(m4.compose(new THREE.Vector3(p.x, 0, 0), q.setFromEuler(e.set(0, 0, -Math.PI / 2)), one)); }
      var A = new THREE.Vector3().fromArray(p.a), B = new THREE.Vector3().fromArray(p.b), d = B.clone().sub(A), L = d.length(), c = p.m === 'pad' ? .012 : 0, G = c ? new THREE.LatheGeometry([[0, -L / 2], [p.r - c, -L / 2], [p.r - c * .3, -L / 2 + c * .3], [p.r, -L / 2 + c], [p.r, L / 2 - c], [p.r - c * .3, L / 2 - c * .3], [p.r - c, L / 2], [0, L / 2]].map(function (v) { return new THREE.Vector2(v[0], v[1]); }), 24) : new THREE.CylinderGeometry(p.r, p.r, L, p.r < .03 ? 16 : 28); return G.applyMatrix4(m4.compose(A.lerp(B, .5), q.setFromUnitVectors(Y, d.normalize()), one));
    }
    function merge(list, mat) { var P = [], N_ = [], i, len = 0; list = list.map(function (p) { var g = geo(p); if (g.index) g = g.toNonIndexed(); len += g.attributes.position.count; return g; }); P = new Float32Array(len * 3); N_ = new Float32Array(len * 3); i = 0; list.forEach(function (g) { P.set(g.attributes.position.array, i); N_.set(g.attributes.normal.array, i); i += g.attributes.position.array.length; g.dispose(); }); var G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N_, 3)); var m = new THREE.Mesh(G, mat); m.castShadow = m.receiveShadow = true; return m; }
    function group(list) { var g = new THREE.Group(), by = {}; list.forEach(function (p) { if (p.t === 'plate') g.add(plate(p)); else (by[p.m || 'iron'] = by[p.m || 'iron'] || []).push(p); }); for (var k in by) g.add(merge(by[k], M[k])); return g; }
    /* 운동 하나의 기구 한 벌 */
    function kit(h) {
      var K = { all: new THREE.Group(), cut: [], plates: [], move: [], cable: [] }, still = [], cuts = {}; h.set.forEach(function (s) { Props.make(s[0], s[1]).forEach(function (p) { if (p.cut) (cuts[p.cut] = cuts[p.cut] || []).push(p); else still.push(p); }); }); K.all.add(group(still));
      for (var c in cuts) { var g = group(cuts[c]); K.all.add(g); K.cut.push({ g: g, x: cuts[c][0].at[0], z: cuts[c][0].at[1], t: c === 't' }); }
      h.move.forEach(function (m, j) { for (var a = 0; a <= (m[2] ? 1 : 0); a++) { var g = group(Props.make(m[0], m[1])), o = new THREE.Group(); o.add(g); o.matrixAutoUpdate = false; K.all.add(o); K.move.push({ o: o, j: j, mir: a, stack: m[0] === 'stack' }); } });
      K.all.traverse(function (x) { if (x.userData.hole) K.plates.push(x); x.updateMatrix(); x.matrixAutoUpdate = false; });
      h.cable.forEach(function (c) { var m = new THREE.Mesh(new THREE.CylinderGeometry(.0045, .0045, 1, 8), M.steel); m.castShadow = true; K.all.add(m); K.cable.push({ m: m, a: new THREE.Vector3().fromArray(c[0]), j: c[1], l: new THREE.Vector3().fromArray(c[2]), t: h.move[c[1]][0] === 'stack' }); }); return K;
    }
    return { kit: kit, M: M };
  }
  /* 시간 → {u 자리, e 힘, s 짧아진 정도, k 마디, br 숨} */
  function timeline(h, t) {
    var L = h.tempo, T = L[0] + L[1] + L[2] + L[3], x = ((t % T) + T) % T, k = 0, u, e, br, ease = function (p, k) { return p < 0 ? 0 : p > 1 ? 1 : Math.pow(p, k) / (Math.pow(p, k) + Math.pow(1 - p, k)); };
    if (h.hold) { u = .5 - .5 * Math.cos(x / T * Math.PI * 2); return { u: u, e: .80 + .06 * Math.sin(x / T * Math.PI * 4), s: .7, T: T, k: 0, br: u }; } // 버티기: 숨만
    if (h.first === 'down') { // 내리고 - 멈칫 - 밀고 - 쉼. 내리며 마시고, 참고, 밀며 내쉼
      if (x < L[0]) { u = ease(x / L[0], 1.4); e = mix(.22, .62, sm(x / L[0])); br = mix(.1, 1, sm(x / L[0] * 1.15)); }
      else if ((x -= L[0]) < L[1]) { k = 1; u = 1; e = mix(.62, .8, x / L[1]); br = 1; }
      else if ((x -= L[1]) < L[2]) { k = 2; var p = x / L[2]; p = p - .035 * Math.sin(p * Math.PI * 2); u = 1 - ease(p, 1.6); e = mix(.8, 1, sm(p * 1.6)); br = mix(1, 0, sm((p - .35) / .65)); } // 중간에서 살짝 무거움
      else { k = 3; x -= L[2]; u = 0; e = mix(1, .22, sm((x - .12) / (L[3] - .12))); br = mix(0, .1, sm(x / L[3])); }
      return { u: u, e: e, s: 1 - u, T: T, k: k, br: br };
    }
    if (x < L[2]) { var q = x / L[2]; q = q - .03 * Math.sin(q * Math.PI * 2); u = ease(q, 1.55); e = mix(.22, 1, sm(q * 1.5)); br = mix(1, .15, sm((q - .3) / .7)); }
    else if ((x -= L[2]) < L[1]) { k = 1; u = 1; e = 1; br = mix(.15, 0, x / L[1]); }
    else if ((x -= L[1]) < L[0]) { k = 2; u = 1 - ease(x / L[0], 1.4); e = mix(1, .36, sm(x / L[0])); br = mix(0, .75, sm(x / L[0])); }
    else { k = 3; x -= L[0]; u = 0; e = mix(.36, .22, sm(x / L[3])); br = mix(.75, 1, sm(x / L[3])); }
    return { u: u, e: e, s: u, T: T, k: k, br: br };
  }
  function create(box, opts) {
    opts = opts || {};
    var R = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: !!opts.keep }), el = R.domElement; if (!R.capabilities.isWebGL2) throw Error('WebGL2');
    R.setPixelRatio(opts.dpr || Math.min(2, window.devicePixelRatio || 1)); R.setClearColor(0, 0); el.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;outline:none;user-select:none;-webkit-user-select:none'; box.appendChild(el);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    var sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, .5, 30), hemi = new THREE.HemisphereLight(), key = new THREE.DirectionalLight(), fill = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), rim2 = new THREE.DirectionalLight(), rig = new THREE.Group();
    // 빛은 카메라를 따라 돌아요: 어느 쪽에서 봐도 같은 입체감
    key.position.set(-1.5, 3.0, 1.7); fill.position.set(2.2, .2, 1.6); rim.position.set(2.2, 1, -1.8); rim2.position.set(-2.2, .6, -1.8); rig.add(key, fill, rim, rim2, key.target, fill.target, rim.target, rim2.target); sc.add(hemi, rig);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); var sc0 = key.shadow.camera; sc0.left = -1.5; sc0.right = 1.5; sc0.top = 1.6; sc0.bottom = -1.6; sc0.near = .5; sc0.far = 7; key.shadow.normalBias = .012; key.shadow.bias = -.0006; key.shadow.radius = 4;
    var floor = new THREE.Mesh(new THREE.CircleGeometry(1.9, 64).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: .4 })); floor.receiveShadow = true; floor.position.y = .004; sc.add(floor);
    var U = { uTex: { value: null }, uFix: { value: null }, uMus: { value: new Float32Array(N * 4) }, uBone: { value: new Float32Array(NB * 24) }, uFx: { value: new Float32Array(96) }, uBo: { value: new Float32Array(2) }, uLv: { value: [0, 0, 0, 0].map(function () { return new THREE.Color(); }) }, uBase: { value: new THREE.Color() }, uSeam: { value: new THREE.Color() }, uGlow: { value: .5 } };
    var sureAt = -1, mesh, hands = [], G = gear(), KIT = {}, kit = null, HG = {}, skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 }), fx = null, ex = null, BD = null, cfg = null, theme = 'dark', W = 0, H = 0;
    /* 몸을 그리는 두 가지 길. rich = GPU가 모양을 합치고 결까지 그림, plain = JS가 합치고 손과 똑같은 기본 재질로 그림(rich가 안 되는 휴대폰) */
    var way = opts.way || seenWay(), plain = null, log = [], broken = false, checks = [];
    R.debug.onShaderError = function (gl, p, v, f) { if (gl.isContextLost()) return; broken = true; log.push([gl.getProgramInfoLog(p), gl.getShaderInfoLog(v), gl.getShaderInfoLog(f)].join(' ').trim() || 'link failed'); console.warn('3D', log[log.length - 1]); };
    function body(M) {
      if (mesh) { sc.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); if (mesh.customDepthMaterial) mesh.customDepthMaterial.dispose(); [U.uTex, U.uFix].forEach(function (u) { if (u.value) u.value.dispose(); u.value = null; }); plain = null; }
      if (way === 'plain') { plain = soft(M, U); mesh = plain.mesh; } else rich(M);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = true; sc.add(mesh);
    }
    function rich(M) {
      var g = new THREE.BufferGeometry(); function at(n, a, c, norm) { g.setAttribute(n, new THREE.BufferAttribute(a, c, norm)); }
      at('position', M.pos, 3, true); at('normal', M.nor, 3, true); at('aDir', M.dir, 4, true); at('aInfo', M.info, 4, true); var a8 = new THREE.InterleavedBuffer(M.idx, 8); g.setAttribute('aIa', new THREE.InterleavedBufferAttribute(a8, 4, 0)); g.setAttribute('aIb', new THREE.InterleavedBufferAttribute(a8, 4, 4));
      at('aCi', M.ci, 4, false); at('aCw', M.cw, 4, true); at('aExt', M.ext, 4, true); at('aSb', M.sb, 4, false); at('aSw', M.sw, 4, true); at('aSide', M.side, 1, false); g.setIndex(new THREE.BufferAttribute(M.I, 1));
      var tex = new THREE.DataTexture(M.T, M.W, M.H, THREE.RGBAIntegerFormat, THREE.ShortType); tex.internalFormat = 'RGBA16I'; tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.unpackAlignment = 1; tex.needsUpdate = true; U.uTex.value = tex;
      var mat = new THREE.MeshStandardMaterial({ roughness: .6, metalness: 0 }); mat.onBeforeCompile = function (s) { shade(s, U, M); };
      mesh = new THREE.Mesh(g, mat);
      var dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); dm.onBeforeCompile = function (s) { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + DECL).replace('#include <begin_vertex>', MAIN.replace(/KK/g, M.K).replace(/NN/g, M.n).replace(/FK/g, M.fx.K).replace(/NB3/g, NB * 3) + '\nvec3 transformed = gPos;'); }; mesh.customDepthMaterial = dm;
      var ft = new THREE.DataTexture(M.F, M.FW, M.FH, THREE.RGBAIntegerFormat, THREE.ByteType); ft.internalFormat = 'RGBA8I'; ft.minFilter = ft.magFilter = THREE.NearestFilter; ft.unpackAlignment = 1; ft.needsUpdate = true; U.uFix.value = ft; for (var i = 0; i < 24; i++) { U.uFx.value[i * 4 + 2] = M.fx.sp[i % 8] || 0; U.uFx.value[i * 4 + 3] = M.fx.sn[i % 8] || 0; }
    }
    /* 몸이 정말 그려졌나: 몸만 한 번 그려서 관절들이 있는 네모 안을 읽어요. 바로 뒤에 다 같이 다시 그리니 화면에는 안 보여요 */
    function drawn() {
      var gl = R.getContext(); if (!W || gone || gl.isContextLost()) return true; frame(clock); aim(); cam.updateMatrixWorld();
      var B = U.uBone.value, c = R.domElement, x0 = 1, x1 = -1, y0 = 1, y1 = -1, i, s, off = []; for (s = 0; s < 2; s++) for (i = 0; i < NB; i++) { var o = (s * NB + i) * 12, J = JP[i]; va.set((B[o] * J[0] + B[o + 1] * J[1] + B[o + 2] * J[2] + B[o + 3]) * (s ? -1 : 1), B[o + 4] * J[0] + B[o + 5] * J[1] + B[o + 6] * J[2] + B[o + 7], B[o + 8] * J[0] + B[o + 9] * J[1] + B[o + 10] * J[2] + B[o + 11]).project(cam); x0 = Math.min(x0, va.x); x1 = Math.max(x1, va.x); y0 = Math.min(y0, va.y); y1 = Math.max(y1, va.y); }
      x0 = Math.floor((clamp(x0, -1, 1) + 1) / 2 * c.width); x1 = Math.ceil((clamp(x1, -1, 1) + 1) / 2 * c.width); y0 = Math.floor((clamp(y0, -1, 1) + 1) / 2 * c.height); y1 = Math.ceil((clamp(y1, -1, 1) + 1) / 2 * c.height); var w = x1 - x0, h = y1 - y0; if (w < 8 || h < 8) return true;
      sc.children.forEach(function (o) { if (o !== mesh && o !== hemi && o !== rig && o.visible) { o.visible = false; off.push(o); } }); R.render(sc, cam); var px = new Uint8Array(w * h * 4), n = 0, t = 0; gl.readPixels(x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); off.forEach(function (o) { o.visible = true; });
      for (i = 0; i < px.length; i += 16) { t++; if (px[i + 3] > 200 && px[i] + px[i + 1] + px[i + 2] > 24) n++; } checks.push(way + ' ' + (100 * n / t).toFixed(1) + '%'); return n / t > .04;
    }
    /* 안 그려지면 plain으로, 그래도 안 되면 false (부른 쪽이 멈춘 그림을 보여요) */
    function sure() {
      if (drawn() && !broken) { sureAt = me.frames; return true; } if (R.getContext().isContextLost()) return true; var no = way === 'plain'; if (no) return false;
      way = 'plain'; broken = false; body(BD); mesh.updateMatrixWorld(); if (!drawn() || broken) return false; keepWay('plain'); return true;
    }
    function build(M) { BD = M; body(M);
      for (var s = 0; s < 2; s++) { var h = new THREE.Mesh(new THREE.BufferGeometry(), skin); h.matrixAutoUpdate = false; h.frustumCulled = false; h.castShadow = h.receiveShadow = true; sc.add(h); hands.push(h); }
    }
    function handGeo(k) { if (HG[k]) return HG[k]; var a = BD.hands[k], f = HG[k] = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(a.pos, 3)); f.setAttribute('normal', new THREE.BufferAttribute(a.nor, 3)); f.setAttribute('color', new THREE.BufferAttribute(a.col, 3)); f.setIndex(new THREE.BufferAttribute(a.ix, 1)); return f; }
    var goal = null, off = new AbortController(), eyes = [], yaw = 0, el0 = .1, vy = 0, clock = 0, playing = true, rate = 1, raf = 0, last = 0, down = null, seen = true, gone = false, heat = {};
    var mm = new THREE.Matrix4(), MW = new THREE.Matrix4().makeTranslation(WR[0], WR[1], WR[2]), MX = new THREE.Matrix4().makeScale(-1, 1, 1), va = new THREE.Vector3(), vb = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0), sink = 0;
    // 쿼터니언 두 칸 사이 → 3x4 (o칸에 씀). 부모에 붙은 자리로 이어 감
    function bone(out, o, Q, a, b, r, par, J, px, py, pz) {
      var x = Q[a] + (Q[b] - Q[a]) * r, y = Q[a + 1] + (Q[b + 1] - Q[a + 1]) * r, z = Q[a + 2] + (Q[b + 2] - Q[a + 2]) * r, w = Q[a + 3] + (Q[b + 3] - Q[a + 3]) * r, s = 2 / (x * x + y * y + z * z + w * w), xx = x * x * s, yy = y * y * s, zz = z * z * s, xy = x * y * s, xz = x * z * s, yz = y * z * s, wx = w * x * s, wy = w * y * s, wz = w * z * s, j0 = J[0], j1 = J[1], j2 = J[2];
      if (par >= 0) { px = out[par] * j0 + out[par + 1] * j1 + out[par + 2] * j2 + out[par + 3]; py = out[par + 4] * j0 + out[par + 5] * j1 + out[par + 6] * j2 + out[par + 7]; pz = out[par + 8] * j0 + out[par + 9] * j1 + out[par + 10] * j2 + out[par + 11]; }
      var m0 = 1 - yy - zz, m1 = xy - wz, m2 = xz + wy, m4 = xy + wz, m5 = 1 - xx - zz, m6 = yz - wx, m8 = xz - wy, m9 = yz + wx, m10 = 1 - xx - yy;
      out[o] = m0; out[o + 1] = m1; out[o + 2] = m2; out[o + 3] = px - (m0 * j0 + m1 * j1 + m2 * j2); out[o + 4] = m4; out[o + 5] = m5; out[o + 6] = m6; out[o + 7] = py - (m4 * j0 + m5 * j1 + m6 * j2); out[o + 8] = m8; out[o + 9] = m9; out[o + 10] = m10; out[o + 11] = pz - (m8 * j0 + m9 * j1 + m10 * j2);
    }
    var ZERO = [0, 0, 0], tmp = new Float32Array(12);
    function put(u) { // 자세 하나를 GPU 자리에
      var h = fx, B = U.uBone.value, q = clamp(u, 0, 1) * (h.S - 1), i = Math.min(h.S - 2, q | 0), r = q - i, k, j, nb4 = h.nb * 4, p = h.pel;
      for (k = 0; k < NB; k++) bone(B, k * 12, h.q, i * nb4 + k * 4, (i + 1) * nb4 + k * 4, r, PAR[k] < 0 ? -1 : PAR[k] * 12, JP[k], mix(p[i * 3], p[i * 3 + 3], r), mix(p[i * 3 + 1], p[i * 3 + 4], r), mix(p[i * 3 + 2], p[i * 3 + 5], r));
      if (!h.asym) B.copyWithin(NB * 12, 0, NB * 12); else { B.copyWithin(NB * 12, 0, 60); for (k = 5; k < NB; k++) bone(B, (NB + k) * 12, h.q, i * nb4 + (k + 12) * 4, (i + 1) * nb4 + (k + 12) * 4, r, (NB + PAR[k]) * 12, JP[k], 0, 0, 0); }
      q = clamp(u, 0, 1) * (h.C - 1); i = Math.min(h.C - 2, q | 0); r = q - i; // 바로잡기 세기: 표본 사이를 매끈하게
      var C = h.co, n = h.asym ? 48 : 24, c = U.uFx.value, i0 = Math.max(0, i - 1) * n, i1 = i * n, i2 = i1 + n, i3 = Math.min(h.C - 1, i + 2) * n; for (k = 0; k < n; k++) { var a = C[i0 + k], b = C[i1 + k], d = C[i2 + k], e = C[i3 + k], f = (k % 24) * 4; c[f + (k > 23 ? 1 : 0)] = b + .5 * r * (d - a + r * (2 * a - 5 * b + 4 * d - e + r * (3 * (b - d) + e - a))); } if (!h.asym) for (k = 0; k < 24; k++) c[k * 4 + 1] = c[k * 4];
      for (k = 0; k < 2; k++) { var o = ((k ? NB : 0) + HAND) * 12; mm.set(B[o], B[o + 1], B[o + 2], B[o + 3], B[o + 4], B[o + 5], B[o + 6], B[o + 7], B[o + 8], B[o + 9], B[o + 10], B[o + 11], 0, 0, 0, 1).multiply(MW); if (k) mm.premultiply(MX); hands[k].matrix.copy(mm); hands[k].matrixWorldNeedsUpdate = true; }
      q = clamp(u, 0, 1) * (h.S - 1); i = Math.min(h.S - 2, q | 0); r = q - i; var nm = h.move.length, mp = h.mp;
      for (k = 0; k < kit.move.length; k++) { var v = kit.move[k]; j = v.j; var z = (i * nm + j) * 3, y = ((i + 1) * nm + j) * 3; bone(tmp, 0, h.mq, (i * nm + j) * 4, ((i + 1) * nm + j) * 4, r, -1, ZERO, mix(mp[z], mp[y], r), mix(mp[z + 1], mp[y + 1], r), mix(mp[z + 2], mp[y + 2], r)); v.o.matrix.set(tmp[0], tmp[1], tmp[2], tmp[3], tmp[4], tmp[5], tmp[6], tmp[7], tmp[8], tmp[9], tmp[10], tmp[11], 0, 0, 0, 1); if (v.mir) v.o.matrix.premultiply(MX); v.o.matrixWorldNeedsUpdate = true; if (v.stack) v.o.visible = sink < .5; }
      for (k = 0; k < kit.cable.length; k++) { var w = kit.cable[k]; for (j = 0; kit.move[j].j !== w.j; j++); vb.copy(w.l).applyMatrix4(kit.move[j].o.matrix); w.m.position.copy(w.a).lerp(vb, .5); vb.sub(w.a); w.m.scale.set(1, vb.length(), 1); w.m.quaternion.setFromUnitVectors(UPV, vb.normalize()); w.m.visible = !w.t || sink < .5; }
    }
    function frame(t) {
      var L = timeline(fx, t), g = U.uMus.value, i; put(L.u); U.uBo.value[0] = L.br; U.uBo.value[1] = fx.one || 0;
      for (i = 0; i < N; i++) { var c = heat[IDS[i]] || 0; g[i * 4] = .5 + (c ? c * (.08 + .20 * L.s * L.e) : 0); g[i * 4 + 1] = c < .12 ? 0 : Math.pow(c, .8) * L.e; }
      if (plain) plain.pose();
      me.u = L.u; me.e = L.e; if (me.k !== L.k) { me.k = L.k; if (opts.onCue) opts.onCue(L.k); }
    }
    function aim() {
      var a = Math.cos(el0), v = cfg, asp = W / H, d = Math.max(v.h, v.w / asp) / 2 / Math.tan(cam.fov * Math.PI / 360); cam.aspect = asp; cam.position.set(v.at[0] + Math.sin(yaw) * a * d, v.at[1] + Math.sin(el0) * d, v.at[2] + Math.cos(yaw) * a * d); cam.lookAt(v.at[0], v.at[1], v.at[2]); cam.updateProjectionMatrix(); rig.rotation.y = yaw - .15; rig.position.set(0, v.at[1] * .6, 0);
      // 카메라 앞을 가리는 것: 기둥은 바닥으로 접히고, 원판은 가운데가 둥글게 열림
      var sx = Math.sin(yaw), cz = Math.cos(yaw), k, p; sink = 0; for (k = 0; k < kit.cut.length; k++) { p = kit.cut[k]; var f = sm((p.x * sx + (p.z - v.at[2]) * cz - .16) / .22) * sm(((p.t ? .70 : .46) - Math.abs(p.x * cz - (p.z - v.at[2]) * sx)) / .12); var sy = Math.max(.03, 1 - f); if (sy !== p.g.scale.y) { p.g.scale.y = sy; p.g.updateMatrix(); p.g.matrixWorldNeedsUpdate = true; } p.g.visible = !p.t || f < .97; if (p.t) sink = f; }
      for (k = 0; k < kit.plates.length; k++) { p = kit.plates[k].userData; p.hole.value = (p.r - .011) * sm((sx * p.s - .50) / .28); }
    }
    function draw() { if (!ex || !W || gone) return; var t0 = performance.now(); frame(clock); aim(); me.cpu = performance.now() - t0; R.render(sc, cam); me.js = performance.now() - t0; me.frames++; if (sureAt >= 0 && me.frames > sureAt + 40) { sureAt = -1; if (!sure()) { if (opts.onFail) opts.onFail(); return; } sureAt = -1; if (way === 'rich') keepWay('rich'); draw(); } }
    function tick(t) {
      raf = 0; if (gone || !ex) return; var dt = last ? Math.min(.05, (t - last) / 1000) : .016, go = playing; last = t; if (playing) clock += dt * rate;
      if (goal !== null) { var gk = 1 - Math.exp(-dt * 8); yaw += (goal - yaw) * gk; if (Math.abs(goal - yaw) < .004) { yaw = goal; goal = null; } else go = true; }
      else if (!down && Math.abs(vy) > .03) { yaw += vy * dt; vy *= Math.exp(-dt * 3.4); go = true; }
      draw(); if (go) kick(); else last = 0;
    }
    function kick() { if (!raf && seen && !document.hidden && W && ex && !me.hold) raf = requestAnimationFrame(tick); }
    function resize() { var w = box.clientWidth, h = box.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R.setSize(w, h, false); draw(); }
    el.addEventListener('pointerdown', function (e) { if (down || (e.pointerType === 'mouse' && e.button)) return; down = { id: e.pointerId, x: e.clientX, l: e.timeStamp }; vy = 0; goal = null; try { el.setPointerCapture(e.pointerId); } catch (x) { } });
    el.addEventListener('pointermove', function (e) { if (!down || e.pointerId !== down.id) return; var dx = e.clientX - down.x, a = -dx * .0105, dt = Math.max(.004, (e.timeStamp - down.l) / 1000); down.x = e.clientX; down.l = e.timeStamp; yaw += a; vy = Math.max(-8, Math.min(8, vy * .6 + a / dt * .4)); kick(); });
    function up(e) { if (!down || e.pointerId !== down.id) return; if (e.type === 'pointercancel' || e.timeStamp - down.l > 90) vy = 0; down = null; kick(); }
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }); el.addEventListener('webglcontextrestored', kick);
    document.addEventListener('visibilitychange', function () { last = 0; kick(); }, { signal: off.signal });
    if (window.IntersectionObserver) eyes[0] = new IntersectionObserver(function (a) { seen = a[a.length - 1].isIntersecting; last = 0; kick(); }), eyes[0].observe(el);
    if (window.ResizeObserver) eyes[1] = new ResizeObserver(resize), eyes[1].observe(box);
    function h2() { return fx.S >> 1; }
    var want = null, me = {
      frames: 0, js: 0, el: el, hold: false, scene: sc, R: R,
      /* id: 운동, muscles: {근육: 0~1} (없으면 파일에 든 값). 처음 부를 때만 그 운동 파일(몇 KB)을 받아요 */
      show: function (id, muscles) { want = id; return Promise.all([load(), get(id)]).then(function (r) { var h = r[1]; if (want !== id || gone) return; if (!mesh) build(r[0]); if (kit) kit.all.visible = false; kit = KIT[id]; if (!kit) { kit = KIT[id] = G.kit(h); sc.add(kit.all); } kit.all.visible = true; ex = id; fx = h; hands[0].geometry = handGeo(h.hand[0]); hands[1].geometry = handGeo(h.hand[1]); heat = muscles || h.mus; me.k = -1; cfg = h; yaw = h.cam[0]; el0 = h.cam[1]; vy = 0; clock = opts.start || 0; last = 0; me.theme(theme); resize(); if (!checks.length && (way !== 'rich' || !wayOk() || opts.fresh) && !sure()) throw Error('몸이 안 그려져요: ' + me.report()); if (broken && !sure()) throw Error('몸이 안 그려져요'); draw(); kick(); return h; }); },
      /* #3d 로 열었을 때 보는 글. 어디로도 보내지 않아요 */
      way: function () { return way; }, report: function () {
        var gl = R.getContext(), q = function (k) { return gl.getParameter(gl[k]); }, x = gl.getExtension('WEBGL_debug_renderer_info'), f = function (s, p) { var a = gl.getShaderPrecisionFormat(gl[s], gl[p]); return a ? a.precision + '/' + a.rangeMax : '-'; }, c = R.domElement;
        return ['GPU ' + (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : q('RENDERER')), q('VERSION'), 'vec4 칸: 꼭짓점 ' + q('MAX_VERTEX_UNIFORM_VECTORS') + ', 점 ' + q('MAX_FRAGMENT_UNIFORM_VECTORS') + ', 사이 ' + q('MAX_VARYING_VECTORS') + ', 자료 ' + q('MAX_VERTEX_ATTRIBS') + ', 꼭짓점 그림 ' + q('MAX_VERTEX_TEXTURE_IMAGE_UNITS'), '그림 크기 ' + q('MAX_TEXTURE_SIZE') + ', 겹 ' + q('SAMPLES'), '정밀도 꼭짓점 ' + f('VERTEX_SHADER', 'HIGH_FLOAT') + ', 점 ' + f('FRAGMENT_SHADER', 'HIGH_FLOAT') + ' (보통 ' + f('FRAGMENT_SHADER', 'MEDIUM_FLOAT') + ')', '화면 ' + c.width + '×' + c.height + ', 재질 ' + way, '몸 확인 ' + (checks.join(', ') || '안 함'), '프로그램 ' + (R.info.programs || []).map(function (p) { return (p.type || p.name || '?').replace('Mesh', '').replace('Material', '') + (gl.getProgramParameter(p.program, gl.LINK_STATUS) ? '' : ' 실패'); }).join(', '), '오류 ' + gl.getError() + (gl.isContextLost() ? ', 끊김' : ''), '기록 ' + (log.join(' | ') || '없음')].join('\n');
      },
      play: function (v) { playing = v; last = 0; kick(); }, slow: function (v) { rate = v ? .4 : 1; }, at: function (t) { clock = t; draw(); }, len: function () { return timeline(fx, 0).T; }, time: function (t) { return timeline(fx, t); },
      cam: function (y, e, c) { yaw = y; if (e != null) el0 = e; if (c) cfg = Object.assign({}, fx, c); draw(); },
      theme: function (t) { theme = t; var L = LOOK[t]; L.lv.forEach(function (c, i) { U.uLv.value[i].set(c); }); U.uBase.value.set(L.base); U.uSeam.value.set(L.line); U.uGlow.value = L.glow; skin.color.set(L.base); hemi.color.set(L.hemi[0]); hemi.groundColor.set(L.hemi[1]); hemi.intensity = L.hemi[2]; key.intensity = L.key; fill.intensity = L.fill; rim.intensity = L.rim; rim2.intensity = L.rim * .7; floor.material.opacity = L.shade; if (ex) draw(); },
      /* 이 근육들만 달아오르게 (null = 원래대로) */
      heat: function (m) { heat = m || fx.mus; draw(); },
      /* 몸의 앞이나 뒤가 보이게 돌기. 이미 보이거나 몸이 누워 있으면 그대로 */
      face: function (back) { var o = (h2() * fx.nb + 2) * 4, q = fx.q, x = 2 * (q[o] * q[o + 2] + q[o + 1] * q[o + 3]), z = 1 - 2 * (q[o] * q[o] + q[o + 1] * q[o + 1]), s = back ? -1 : 1; if (Math.hypot(x, z) < .6) return; var d = Math.atan2(x * s, z * s), r = yaw - d; r -= Math.round(r / 6.283185) * 6.283185; if (Math.cos(r) > .5) return; goal = yaw - r + (r < 0 ? -.5 : .5); vy = 0; kick(); }, yaw: function () { return goal === null ? yaw : goal; },
      dispose: function () { if (gone) return; gone = true; off.abort(); eyes.forEach(function (x) { x.disconnect(); }); if (raf) cancelAnimationFrame(raf); sc.traverse(function (o) { if (o.geometry) o.geometry.dispose(); }); R.dispose(); R.forceContextLoss(); el.remove(); }
    }; return me;
  }
  window.Move3D = { create: create, info: get, IDS: IDS, timeline: timeline };
})();
