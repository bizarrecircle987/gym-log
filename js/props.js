/* 기구. 앱과 검사기가 같은 목록을 씀.  Props.make(이름, 값) → {p:[조각], ...}
   조각: {t:'box', s:[폭,높이,깊이], p:[자리], r:[각도 xyz], m, rd:둥글기}  {t:'rod', a:[], b:[], r, m}  {t:'plate', kg, r, w, x, s:±1}
   m: iron 무쇠 | steel 봉 | frame 틀 | pad 쿠션      cut: 카메라를 가리면 접어 넣는 묶음(±1 = 왼/오른쪽, 2 = 뒤, 3 = 앞) */
(function (root) {
  'use strict';
  var box = function (w, h, d, x, y, z, m, o) { return Object.assign({ t: 'box', s: [w, h, d], p: [x, y, z], m: m || 'frame' }, o); }, rod = function (a, b, r, m, o) { return Object.assign({ t: 'rod', a: a, b: b, r: r, m: m || 'steel' }, o); };
  var pad = function (w, h, d, x, y, z, rx, o) { return box(w, h, d, x, y, z, 'pad', Object.assign({ r: [rx || 0, 0, 0], rd: Math.min(h, .07) * .42 }, o)); };
  var S2 = [-1, 1], DISC = { 20: [.225, .034], 15: [.20, .030], 10: [.165, .026], 5: [.135, .022] };
  var P = {
    /* 봉. plates: 안쪽부터 kg, half: 반 길이 */
    barbell: function (o) {
      var L = o.half || 1.08, s0 = L > 1 ? .655 : .50, r = [rod([-s0, 0, 0], [s0, 0, 0], .014)]; S2.forEach(function (s) { r.push(rod([s * s0, 0, 0], [s * L, 0, 0], .0245), rod([s * (s0 - .010), 0, 0], [s * (s0 + .013), 0, 0], .036)); var x = s0 + .016; (o.plates || [20]).forEach(function (k) { var d = DISC[k]; r.push({ t: 'plate', kg: k, r: d[0], w: d[1], x: s * (x + d[1] / 2), s: s }); x += d[1] + .0015; }); r.push(rod([s * x, 0, 0], [s * (x + .027), 0, 0], .037, 'iron')); });
      if (o.pad) r.push(rod([-.17, 0, 0], [.17, 0, 0], .042, 'pad')); return r;
    },
    /* 꺾인 봉(EZ). 잡는 곳이 k만큼 기움 */
    ez: function (o) {
      var k = o.k || .32, X = [0, .055, .125, .225, .295, .50], c = Math.tan(k), Y = [0, 0, -.07 * .9, -.07 * .9 + .10 * c, -.07 * .9 + .10 * c - .05, 0], r = [], i; var g = o.g || .175, y0 = -.07 * .9 + (g - .125) * c; Y = Y.map(function (y, i) { return i === 5 ? 0 : y - y0; }); Y[5] = Y[4];
      S2.forEach(function (s) { for (i = 0; i < 5; i++) r.push(rod([s * X[i], 0, Y[i]], [s * X[i + 1], 0, Y[i + 1]], .0135)); r.push(rod([s * .50, 0, Y[5]], [s * .74, 0, Y[5]], .0245), rod([s * .49, 0, Y[5]], [s * .513, 0, Y[5]], .036)); var x = .516; (o.plates || [10]).forEach(function (q) { var d = DISC[q]; r.push({ t: 'plate', kg: q, r: d[0], w: d[1], x: s * (x + d[1] / 2), z: Y[5], s: s }); x += d[1] + .0015; }); r.push(rod([s * x, 0, Y[5]], [s * (x + .025), 0, Y[5]], .037, 'iron')); }); return r;
    },
    dumbbell: function (o) { var R = o.R || .062, h = .068, w = o.w || .066, r = [rod([-h, 0, 0], [h, 0, 0], .0145)]; S2.forEach(function (s) { r.push({ t: 'head', x: s * (h + w / 2), r: R, w: w, kg: s > 0 ? o.kg || 20 : 0, s: s }); }); return r; },
    /* 벤치. back: 등판 각도(0 평평), seat: 앉는 판 각도, z: 꺾이는 곳, top: 높이 */
    bench: function (o) {
      var t = o.top || .43, a = o.back || 0, z = o.z || 0, r = [], A = a * Math.PI / 180, H = .065;
      if (!a && o.flat !== 0) { r.push(pad(.30, H, 1.22, 0, t - H / 2, z - .30)); }
      else { var L = .86, c = Math.cos(A), s = Math.sin(A), B = (o.seat || 0) * Math.PI / 180, l = .36; r.push(pad(.30, H, L, 0, t + L / 2 * s - H / 2 * c, z - .02 - L / 2 * c - H / 2 * s, a), pad(.30, H, l, 0, t + l / 2 * Math.sin(B) - H / 2, z + .02 + l / 2, -(o.seat || 0))); r.push(rod([0, .30, z - .20], [0, t + .55 * s - .09, z - .55 * c - .05], .02, 'frame')); }
      r.push(box(.07, .05, a ? .95 : 1.10, 0, t - .10, z + (a ? -.18 : -.30))); (a ? [z + .22, z - .58] : [z + .12, z - .72]).forEach(function (q) { r.push(box(.06, t - .12, .06, 0, (t - .12) / 2, q), box(q < z ? .50 : .40, .045, .07, 0, .0225, q)); }); if (o.x) r.forEach(function (q) { q.p[0] += o.x; }); return r;
    },
    /* 벤치 받침대: 봉을 거는 기둥 */
    uprights: function (o) { var r = [], z = o.z, y = o.y || .98; S2.forEach(function (s) { var x = s * (o.x || .54), c = { cut: s > 0 ? 'l' : 'r', at: [x, z] }; r.push(box(.05, y, .06, x, y / 2, z, 'frame', c), box(.055, .028, .10, x, y - .012, z + .035, 'iron', c), box(.055, .07, .02, x, y + .022, z + .08, 'iron', c), box(.05, .045, .46, x, .0225, z + (o.foot || .1))); }); r.push(box((o.x || .54) * 2, .045, .05, 0, .10, z)); return r; },
    /* 철봉 */
    chinbar: function (o) { var y = o.y, r = [rod([-.62, y, 0], [.62, y, 0], .0145)]; S2.forEach(function (s) { r.push(box(.06, y + .06, .07, s * .64, (y + .06) / 2, 0, 'frame', { cut: s > 0 ? 'l' : 'r', at: [s * .64, 0] }), box(.07, .045, .90, s * .64, .0225, 0)); }); r.push(box(1.28, .045, .05, 0, .0225, -.40)); return r; },
    /* 평행봉 */
    dipbars: function (o) { var y = o.y, r = []; S2.forEach(function (s) { r.push(rod([s * o.x, y, -.36], [s * o.x, y, .30], .0165), box(.05, y - .02, .06, s * (o.x + .0), (y - .02) / 2, -.38, 'frame'), box(.06, .045, .95, s * o.x, .0225, -.10)); }); r.push(box(o.x * 2, .05, .05, 0, .35, -.38), box(o.x * 2, .05, .05, 0, y - .30, -.38)); return r; },
    /* 케이블 기둥. z: 기둥 자리, top: 위 도르래 높이, arm: 앞으로 나온 길이, low: 아래 도르래 */
    tower: function (o) {
      var z = o.z, s = o.dir || 1, H = o.h || 2.2, r = []; S2.forEach(function (k) { r.push(box(.05, H, .07, k * .26, H / 2, z, 'frame', { cut: 2 }), rod([k * .09, .05, z], [k * .09, H, z], .009, 'steel')); }); r.push(box(.57, .07, .09, 0, H - .03, z), box(.57, .05, .30, 0, .025, z));
      if (o.py != null) { var pz = z + s * (o.arm || .10); r.push(box(.05, .05, Math.abs(pz - z) + .05, 0, o.py + .055, (z + pz) / 2), rod([-.014, o.py, pz], [.014, o.py, pz], .045, 'iron')); } r.forEach(function (a) { a.cut = 't'; a.at = [0, z]; }); return r;
    },
    /* 원판 기둥의 무게 (움직임) */
    stack: function (o) { var r = []; for (var i = 0; i < (o.n || 6); i++) r.push(box(.30, .030, .11, 0, -i * .033, 0, 'iron')); return r; },
    rest: function (o) { var r = []; for (var i = 0; i < (o.n || 8); i++) r.push(box(.30, .030, .11, 0, .065 + i * .033, o.z, 'iron', { cut: 't', at: [0, o.z] })); return r; },
    latbar: function (o) { var g = o.x || .36, r = [rod([-g, 0, 0], [g, 0, 0], .0140)]; S2.forEach(function (s) { r.push(rod([s * g, 0, 0], [s * (g + .17), -.055, 0], .0140)); }); r.push(rod([0, 0, 0], [0, .06, 0], .010)); return r; },
    pushbar: function () { var r = [rod([0, 0, 0], [0, .05, 0], .010)]; S2.forEach(function (s) { r.push(rod([0, 0, 0], [s * .25, 0, 0], .0145)); }); return r; },
    vhandle: function (o) { var x = o.x || .07, r = [rod([0, 0, .15], [0, 0, .19], .012)]; S2.forEach(function (s) { r.push(rod([s * x, -.065, 0], [s * x, .065, 0], .0145), rod([s * x, .065, 0], [0, 0, .16], .009), rod([s * x, -.065, 0], [0, 0, .16], .009)); }); return r; },
    box: function (o) { return [box(o.s[0], o.s[1], o.s[2], o.p[0], o.p[1], o.p[2], o.m || 'frame', { r: o.r, rd: o.rd })]; },
    parts: function (o) { return o.list; }
  };
  root.Props = { make: function (k, o) { return P[k](o || {}); }, DISC: DISC, box: box, rod: rod, pad: pad };
  if (typeof module !== 'undefined') module.exports = root.Props;
})(typeof window !== 'undefined' ? window : globalThis);
