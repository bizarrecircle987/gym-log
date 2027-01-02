/* 화면에 쓸 말과 숫자. 계산은 stats.js가 하고, 여기서는 고르고 쉬운 말로 바꿔요. window.GymCalc
   make(sets, {body, today}) → 한 번 만든 뒤에는 결과를 기억해요. 기록이 바뀌면 새로 만드세요. */
(function (root) {
'use strict';
var node = typeof require !== 'undefined' && !root.GymData, D = root.GymData || require('./data.js'), T = root.GymStats || require('./stats.js');
var MU = {}; D.MUSCLES.forEach(function (m) { MU[m.id] = m; });
var ALL = '0000-01-01';
function ko(id) { return MU[id].name; }
function n1(v) { return (Math.round(v * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 }); }
function n0(v) { return Math.round(v).toLocaleString('ko-KR'); }
function kgs(v) { return (Math.round(v * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }); }
function secs(s) { s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return [h && h + '시간', m && m + '분', (r || !s) && r + '초'].filter(Boolean).join(' '); }
function median(v) { v = v.slice().sort(function (a, b) { return a - b; }); var n = v.length; return n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : 0; }
var CUT = [.8, 1.12, 1.3], HARD = ['쉬는 날이에요', '평소보다 가벼웠어요', '평소만큼 했어요', '평소보다 힘들었어요', '아주 힘든 날이었어요'];
var USED = ['', '조금', '같이', '주로'];          // 이날 한 것끼리 견준 순서

/* 몸 화면의 부위. 이 차례가 비슷할 때의 차례, 하체에는 둔근도 */
var GROWN = [['가슴'], ['등'], ['하체', '둔근'], ['어깨'], ['팔'], ['복근']].map(function (g) { return { name: g[0], groups: g, ids: D.MUSCLES.map(function (m, i) { return g.indexOf(m.group) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; }) }; });
var FULL = 14; // 기간 내내 한 주에 이만큼 하면 가장 붉은 색
/* 몸의 크기 0~1: 기간을 시작한 뒤로 쌓인 세트 수만 봐요. 기간으로 나누지 않아서 오래 할수록 커져요.
   한 주 12세트씩이면 1주 .3, 1달 .53, 3달 .75, 1년 1. 처음에는 빨리, 갈수록 천천히 */
var EARLY = 3, MOST = 600;
function size(n) { return Math.min(1, Math.log(1 + n / EARLY) / Math.log(1 + MOST / EARLY)); }
/* 쉰 몸: 한 근육을 REST일 넘게 전혀 안 쓰면 그다음 날부터 천천히 줄어 LEAST까지. 다시 하면 BACK세트쯤에 대부분 돌아와요 */
var REST = 14, LEAST = .6, FADE = 30, BACK = 6;
/* 많이 한 부위부터. 남은 것 가운데 가장 많은 것과 10% 안이면 비슷한 것으로 보고 위의 차례를 따라요 */
function order(p) {
  var a = p.map(function (v, i) { return i; }), out = [];
  while (a.length) { var m = Math.max.apply(null, a.map(function (i) { return p[i]; })), k = a.filter(function (i) { return p[i] >= m * .9; })[0]; out.push(k); a.splice(a.indexOf(k), 1); }
  return out;
}
/* 이름 줄이기. 한 부위를 다 쓰면 부위 이름('가슴'), '상부 승모'처럼 끝말이 같은 것 몇은 '상부·중앙 승모' */
var FAM = [['가슴', 'chest_upper chest_mid chest_lower'], ['복근', 'abs_upper abs_lower'], ['승모', 'traps_upper traps_mid traps_lower'], ['광배', 'lats_upper lats_lower'], ['삼각근', 'delt_front delt_side delt_rear'], ['삼두', 'triceps_long triceps_lateral'], ['전완', 'forearm_flexors forearm_extensors'], ['둔근', 'glute_max glute_med'], ['대퇴사두', 'quads_rectus quads_lateral quads_medial'], ['종아리', 'calves_gastro calves_soleus']]
  .map(function (f) { return [f[0], f[1].split(' ').map(function (id) { return MU[id].name; })]; });
function short(a) {
  FAM.forEach(function (f) {
    var m = a.filter(function (n) { return f[1].indexOf(n) >= 0; }), tail = ' ' + f[0]; if (m.length < 2) return;
    var all = m.length === f[1].length; if (!all && !m.every(function (n) { return n.slice(-tail.length) === tail; })) return;
    a[a.indexOf(m[0])] = all ? f[0] : m.map(function (n) { return n.slice(0, -tail.length); }).join('·') + tail;
    a = a.filter(function (n) { return m.indexOf(n) < 0; });
  });
  return a;
}
/* 묶음(높은 것부터)마다 근육 이름. 같은 이름은 가장 높은 묶음에 한 번만 */
function byTier(tier, val) {
  var seen = {}, out = [];
  Object.keys(tier).sort(function (a, b) { return tier[b] - tier[a] || (val[b] || 0) - (val[a] || 0); }).forEach(function (id) {
    var n = ko(id); if (seen[n]) return; seen[n] = 1; var t = tier[id], g = out.filter(function (x) { return x.t === t; })[0]; if (!g) out.push(g = { t: t, names: [], ids: [] }); g.names.push(n); g.ids.push(id);
  });
  out.forEach(function (g) { g.names = short(g.names); });
  return out;
}
/* 몸과 달력의 기간. 1달은 오늘까지 4주, 3달은 13주, 1년은 달력의 열두 달. 그래프의 기간은 js/lines.js */
function period(key, today, custom) {
  var add = T.addDays, from, to = today;
  if (key === 'custom') { var c = T.range('custom', today, custom); from = c.from; to = c.to; } else from = key === '1y' ? T.addMonths(today.slice(0, 7) + '-01', -11) : add(today, key === '1w' ? -6 : key === '1m' ? -27 : -90);
  return { key: key, from: from, to: to, len: T.dayNo(to) - T.dayNo(from) + 1 };
}

function make(sets, o) {
  var BODY = o.body || 70, TODAY = o.today, c = {}, by = {};
  sets = sets.filter(function (s) { return D.byId(s.ex); }).sort(function (a, b) { return a.ts - b.ts; });
  sets.forEach(function (s) { (by[s.date] = by[s.date] || []).push(s); });
  var days = Object.keys(by).sort();
  function daySets(d) { return by[d] || []; }
  function load(d) { return (c.load || (c.load = T.daily(sets, BODY)))[d] || { by: {}, sum: 0 }; }
  /* 그날의 부위. 세트가 많은 순. 가장 많은 부위의 절반이 안 되면 뺌 */
  function label(d) {
    var n = {}, g; daySets(d).forEach(function (s) { g = D.byId(s.ex).group; n[g] = (n[g] || 0) + 1; });
    g = Object.keys(n).sort(function (a, b) { return n[b] - n[a] || D.GROUPS.indexOf(a) - D.GROUPS.indexOf(b); });
    return g.filter(function (x, i) { return i === 0 || (i === 1 && n[x] >= n[g[0]] / 2); });
  }
  /* 그날 쓴 근육: 목록·달력·3D가 모두 이것만 써요. 거드느라 조금 쓴 다른 부위는 빼요. */
  function used(d) {
    c.used = c.used || {}; if (c.used[d]) return c.used[d];
    var b = load(d).by, max = 0, own = {}, h = hard(d).l, tier = {}, lv = {}, id;
    label(d).forEach(function (g) { own[g] = 1; }); if (own['하체']) own['둔근'] = 1; if (own['둔근']) own['하체'] = 1;
    for (id in b) max = Math.max(max, b[id]);
    for (id in b) { var r = b[id] / max; if (b[id] >= Math.min(1, max) && r >= (own[MU[id].group] ? .15 : .35) || r > .999) tier[id] = r >= .66 ? 3 : r >= .36 ? 2 : 1; }
    D.MUSCLES.forEach(function (m) { if (!tier[m.id] && b[m.id] > 0 && Object.keys(tier).some(function (x) { return /^calves_/.test(m.id) && /^calves_/.test(x); })) tier[m.id] = 1; });   // 종아리 짝은 함께
    for (id in tier) lv[id] = tier[id] === 1 ? 1 : tier[id] + (h > 2 ? 1 : 0);   // 힘든 날일수록 색도 세요
    return (c.used[d] = { tier: tier, lv: lv, ids: Object.keys(tier), groups: byTier(tier, b).map(function (g) { g.lv = lv[g.ids[0]]; return g; }) });
  }
  /* 힘든 정도: 같은 부위를 한 앞뒤 90일의 가운데 값과 견줘요. 그런 날이 3일이 안 되면 모든 날과 견줘요. */
  function hard(d) {
    c.hard = c.hard || {}; if (c.hard[d]) return c.hard[d]; if (!by[d]) return { l: 0, base: '' };
    var a = T.addDays(d, -90), z = T.addDays(d, 90), part = main(d), near = days.filter(function (x) { return x >= a && x <= z; }), same = near.filter(function (x) { return main(x) === part; });
    var use = same.length >= 3 ? same : near.length >= 4 ? near : null, u = use ? median(use.map(function (x) { return load(x).sum; })) : 0, r = u ? load(d).sum / u : 1;
    return (c.hard[d] = { l: !u ? 2 : grade(r), r: r, part: part, base: !use ? '' : use === same ? 'part' : 'all' });
  }
  /* 몸 화면: 기간을 시작한 뒤로 한 세트 수. 부위 = 그 부위 운동을 몇 세트 했는지(운동 하나는 한 부위, 세트 하나는 1),
     근육 = 그 운동이 근육을 쓰는 만큼(data.js의 muscles)으로 더한 것, 근육 차례는 D.MUSCLES. 날짜는 모두 날 번호(T.dayNo).
     since(a) = a 다음 날부터: at(d) → {m: 근육 32개, p: 부위 6개}, d는 이어진 수(날 사이는 m만 이어서), top(d, i) = 근육 i의 수를 이룬 운동마다의 몫
     look(d) → {size, keep, rest}: 근육마다 쌓인 만큼의 크기(줄지 않아요), 쉬어서 남은 몫 LEAST~1, 쉰 날 수(-1 = 한 적 없음). 몸의 크기 = GymGrown.mix(size, keep)
     power(n, 날수) = 색 0~1, 기간에 견주어: 기간 내내 한 주 FULL세트씩 했으면 1. 몸의 색 = power × keep */
  function grown() {
    if (c.grown) return c.grown;
    var n = D.MUSCLES.length, pos = {}, last = T.dayNo(TODAY), first = null, day = {}, runs = {};
    D.MUSCLES.forEach(function (m, i) { pos[m.id] = i; });
    sets.forEach(function (s) { var d = T.dayNo(s.date); if (d > last) return; (day[d] = day[d] || []).push(D.byId(s.ex)); if (first === null || d < first) first = d; });
    function since(a) {
      if (runs[a]) return runs[a];
      var M = [new Float32Array(n)], P = [GROWN.map(function () { return 0; })], H = [new Float32Array(n).fill(1)], R = [new Int32Array(n).fill(-1)];
      for (var d = a + 1; d <= last; d++) {
        var x = day[d], m = M[M.length - 1], p = P[P.length - 1];
        if (x) { m = m.slice(); p = p.slice(); x.forEach(function (e) { for (var id in e.muscles) if (id in pos) m[pos[id]] += +e.muscles[id] || 0; for (var i = 0; i < p.length; i++) if (GROWN[i].groups.indexOf(e.group) >= 0) p[i]++; }); }
        var was = M[M.length - 1], h = H[H.length - 1].slice(), r = R[R.length - 1].slice();
        for (var j = 0; j < n; j++) {
          if (m[j] > was[j]) { r[j] = 0; h[j] = Math.min(1, 1 - (1 - h[j]) * Math.exp((was[j] - m[j]) / BACK)); }
          else if (r[j] >= 0 && ++r[j] > REST) h[j] = LEAST + (h[j] - LEAST) * Math.exp(-1 / FADE);
        }
        M.push(m); P.push(p); H.push(h); R.push(r);
      }
      return (runs[a] = {
        at: function (d) { var i = Math.max(0, Math.min(M.length - 1, d - a)), k = Math.floor(i), f = i - k, u = M[k], v = M[k + 1]; return { m: f > 1e-6 && u !== v ? u.map(function (x, j) { return x + (v[j] - x) * f; }) : u, p: P[k] }; },
        look: function (d) { var i = Math.max(0, Math.min(M.length - 1, d - a)); return { size: Array.from(M[i], size), keep: H[i], rest: R[i] }; },
        top: function (d, i) { var m = {}; for (var j = a + 1; j <= d; j++) (day[j] || []).forEach(function (e) { var w = +e.muscles[D.MUSCLES[i].id] || 0; if (w > 0) m[e.id] = (m[e.id] || 0) + w; }); return Object.keys(m).sort(function (x, y) { return m[y] - m[x]; }).map(function (ex) { return { ex: ex, sets: m[ex] }; }); }
      });
    }
    return (c.grown = { first: first, last: last, since: since, power: function (n, days) { return Math.min(1, n / (FULL * Math.max(1, days / 7))); } });
  }
  function grade(r) { return r < CUT[0] ? 1 : r < CUT[1] ? 2 : r < CUT[2] ? 3 : 4; }
  function main(d) { c.main = c.main || {}; return c.main[d] || (c.main[d] = label(d)[0]); }
  /* 근육 하나를 그날 몇 세트쯤 썼는지, 같은 부위를 한 날에는 보통 몇 세트인지 */
  function muscle(d, id) { var p = main(d), v = days.filter(function (x) { return x !== d && main(x) === p; }).slice(-20).map(function (x) { return load(x).by[id] || 0; }); return { sets: load(d).by[id] || 0, usual: v.length >= 3 ? median(v) : null }; }
  /* 지난번과 견주기. 한두 번 차이는 비슷한 걸로 봐요. */
  function versus(ex, d) {
    var p = T.progress(sets, ex, { from: ALL, to: d }, BODY), a = p[p.length - 1], b = p[p.length - 2];
    if (!b) return { st: 'new', txt: '처음이에요' };
    var same = { st: 'same', txt: '비슷해요' }, w = function (st, t) { return { st: st, txt: (st === 'up' ? '+' : '−') + t }; };
    if (a.maxSec && b.maxSec) { var s = a.maxSec - b.maxSec; return Math.abs(s) < Math.max(5, b.maxSec * .05) ? same : w(s > 0 ? 'up' : 'down', Math.abs(s) < 60 ? Math.abs(s) + '초' : secs(Math.abs(s))); }
    var k = a.maxKg - b.maxKg, r = a.maxReps - b.maxReps, e = b.e1rm ? (a.e1rm / b.e1rm - 1) * 100 : 0;
    if (k > 0 && e > -3) return w('up', n1(k) + 'kg');       // 무게를 올렸으면 횟수가 조금 줄어도 는 거예요
    if (k < 0 && e <= -3) return w('down', n1(-k) + 'kg');
    if (k !== 0 || Math.abs(r) < 2) return same;
    return w(r > 0 ? 'up' : 'down', n0(Math.abs(r)) + '회');
  }
  return { sets: sets, days: days, daySets: daySets, load: load, label: label, main: main, used: used, hard: hard, grown: grown, muscle: muscle, versus: versus };
}
/* 운동별로 묶고, 이어진 같은 무게끼리 한 줄 */
function blocks(sets) {
  var out = [];
  sets.forEach(function (s) {
    var b = out.filter(function (x) { return x.ex === s.ex; })[0]; if (!b) out.push(b = { ex: s.ex, rows: [] });
    var r = b.rows[b.rows.length - 1]; if (!r || r.kg !== s.kg) b.rows.push(r = { kg: s.kg, sets: [] }); r.sets.push(s);
  });
  return out;
}
var api = { make: make, GROWN: GROWN, FULL: FULL, REST: REST, LEAST: LEAST, size: size, order: order, period: period, blocks: blocks, byTier: byTier, HARD: HARD, CUT: CUT, USED: USED, ko: ko, n1: n1, n0: n0, kg: kgs, secs: secs };
root.GymCalc = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
