/* 화면에 쓸 말과 숫자. 계산은 stats.js가 하고, 여기서는 고르고 쉬운 말로 바꿔요. window.GymCalc
   make(sets, {body, today}) → 한 번 만든 뒤에는 결과를 기억해요. 기록이 바뀌면 새로 만드세요. */
(function (root) {
'use strict';
var node = typeof require !== 'undefined' && !root.GymData, D = root.GymData || require('./data.js'), T = root.GymStats || require('./stats.js');
var KO = { calves_gastro: '종아리', calves_soleus: '종아리', glute_med: '엉덩이 옆쪽', adductors: '허벅지 안쪽', rotator_cuff: '어깨 뒤 안쪽', delt_rear: '어깨 뒤쪽', delt_side: '어깨 옆쪽', delt_front: '어깨 앞쪽', forearm_extensors: '팔뚝 바깥쪽', forearm_flexors: '팔뚝 안쪽', erectors: '허리', traps_upper: '승모 위쪽', traps_mid: '승모 가운데', traps_lower: '승모 아래쪽', rhomboids: '날개뼈 사이', lats_upper: '광배 위쪽', lats_lower: '광배 아래쪽', quads_rectus: '앞허벅지 가운데', quads_lateral: '앞허벅지 바깥쪽', quads_medial: '앞허벅지 안쪽', hamstrings: '뒤허벅지', glute_max: '엉덩이', triceps_long: '삼두 안쪽', triceps_lateral: '삼두 바깥쪽', brachialis: '이두 아래쪽' };
var MU = {}; D.MUSCLES.forEach(function (m) { MU[m.id] = m; });
var ALL = '0000-01-01';
function ko(id) { return KO[id] || MU[id].name; }
function n1(v) { return (Math.round(v * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 }); }
function n0(v) { return Math.round(v).toLocaleString('ko-KR'); }
function kgs(v) { return (Math.round(v * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 }); }
function secs(s) { s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return [h && h + '시간', m && m + '분', (r || !s) && r + '초'].filter(Boolean).join(' '); }
var M = {
  maxKg: { n: '무게', f: function (v) { return (v < 0 ? '보조 ' : '') + n1(Math.abs(v)) + 'kg'; }, h: '그날 든 가장 무거운 무게예요.' },
  maxReps: { n: '횟수', f: function (v) { return n0(v) + '회'; }, h: '한 세트에 가장 많이 한 횟수예요.' },
  volume: { n: '총 든 무게', f: function (v) { return n0(v) + 'kg'; }, h: '무게와 횟수를 곱해 하루치를 모두 더했어요.' },
  maxSec: { n: '시간', f: secs, h: '한 번에 가장 오래 한 시간이에요.' }
};
function median(v) { v = v.slice().sort(function (a, b) { return a - b; }); var n = v.length; return n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : 0; }
var CUT = [.8, 1.12, 1.3], HARD = ['쉬는 날이에요', '평소보다 가벼웠어요', '평소만큼 했어요', '평소보다 힘들었어요', '아주 힘든 날이었어요'];
var USED = ['', '조금', '같이', '주로'];          // 이날 한 것끼리 견준 순서

/* 이름 줄이기. 셋 다 있으면 '가슴', 일부면 '앞허벅지(바깥쪽, 안쪽)' */
var FAM = [['가슴', ['윗가슴', '가운데 가슴', '아랫가슴']], ['배', ['윗배', '아랫배']]], PRE = { '앞허벅지': 3, '광배': 2, '승모': 3, '삼두': 2, '팔뚝': 2 };
function short(a) {
  FAM.forEach(function (f) { if (f[1].every(function (n) { return a.indexOf(n) >= 0; })) { var i = Math.min.apply(0, f[1].map(function (n) { return a.indexOf(n); })); a[i] = f[0]; a = a.filter(function (n) { return f[1].indexOf(n) < 0; }); } });
  Object.keys(PRE).forEach(function (p) { var m = a.filter(function (n) { return n.indexOf(p + ' ') === 0; }); if (m.length < 2) return; var i = a.indexOf(m[0]); a[i] = m.length === PRE[p] ? p : p + '(' + m.map(function (n) { return n.slice(p.length + 1); }).join(', ') + ')'; a = a.filter(function (n) { return m.indexOf(n) < 0; }); });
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
function metrics(ex, own) {
  var e = D.byId(ex); own = own || [];
  if (own.length ? own.every(function (s) { return s.sec != null; }) : e.type === 'time') return ['maxSec'];
  if (own.length ? own.some(function (s) { return s.kg; }) : e.type === 'weight') return ['maxKg', 'maxReps', 'volume'];
  return e.bw ? ['maxReps', 'volume'] : ['maxReps'];
}

/* 그래프의 기간과 막대. 한 막대 = 하루 | 7일 | 달력의 한 달. 막대끼리 길이가 같아야 견줄 수 있어서
   1달은 오늘까지 4주, 3달은 13주예요. prev = 바로 앞의 같은 길이. */
function period(key, today, custom) {
  var add = T.addDays, bins = [], unit = 'week', from, to = today, i, mo = function (d, n) { return T.addMonths(d.slice(0, 7) + '-01', n); };
  if (key === 'custom') { var c = T.range('custom', today, custom); from = c.from; to = c.to; } else from = key === '1y' ? mo(today, -11) : add(today, key === '1w' ? -6 : key === '1m' ? -27 : -90);
  var len = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
  if (key === '1y' || (key === 'custom' && len > 182)) { unit = 'month'; for (i = mo(from, 0); i <= to; i = mo(i, 1)) { var e = add(mo(i, 1), -1); bins.push({ from: i < from ? from : i, to: e > to ? to : e }); } }
  else if (len <= 14) { unit = 'day'; for (i = from; i <= to; i = add(i, 1)) bins.push({ from: i, to: i }); }
  else for (i = to; i >= from; i = add(i, -7)) { var a = add(i, -6); bins.unshift({ from: a < from ? from : a, to: i }); }
  return { key: key, from: from, to: to, len: len, unit: unit, bins: bins, prev: key === '1y' ? { from: mo(from, -12), to: T.addMonths(to, -12) } : { from: add(from, -len), to: add(from, -1) } };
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
    label(d).forEach(function (g) { own[g] = 1; }); if (own['다리']) own['엉덩이'] = 1; if (own['엉덩이']) own['다리'] = 1;
    for (id in b) max = Math.max(max, b[id]);
    for (id in b) { var r = b[id] / max; if (b[id] >= Math.min(1, max) && r >= (own[MU[id].group] ? .15 : .35) || r > .999) tier[id] = r >= .66 ? 3 : r >= .36 ? 2 : 1; }
    D.MUSCLES.forEach(function (m) { if (!tier[m.id] && b[m.id] > 0 && Object.keys(tier).some(function (x) { return ko(x) === ko(m.id); })) tier[m.id] = 1; });   // 이름이 같은 짝(종아리)은 함께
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
  /* 막대그래프: 세트 수와 힘든 정도(그 안의 운동한 날들의 평균). 앞 기간은 기록이 처음부터 있을 때만 견줘요. */
  function bars(p) {
    var n = function (r) { return days.reduce(function (a, d) { return d >= r.from && d <= r.to ? a + by[d].length : a; }, 0); };
    var b = p.bins.map(function (x) { var ds = days.filter(function (d) { return d >= x.from && d <= x.to; }), v = ds.length ? ds.reduce(function (a, d) { return a + hard(d).r; }, 0) / ds.length : 0; return { from: x.from, to: x.to, days: ds, sets: n(x), l: !ds.length ? 0 : ds.length === 1 ? hard(ds[0]).l : grade(v) }; });
    var old = days.length > 0 && days[0] <= p.prev.from, prev = old ? n(p.prev) : null;
    return { p: p, bars: b, total: b.reduce(function (a, x) { return a + x.sets; }, 0), days: b.reduce(function (a, x) { return a + x.days.length; }, 0), prev: prev, avg: prev == null ? null : prev / p.bins.length };
  }
  /* 부위마다 몇 세트 했는지. 운동 하나는 부위 하나로만 세서, 모두 더하면 막대의 합과 같아요. */
  function parts(p) { var n = {}; sets.forEach(function (s) { if (s.date >= p.from && s.date <= p.to) { var g = D.byId(s.ex).group; n[g] = (n[g] || 0) + 1; } }); return Object.keys(n).map(function (g) { return { group: g, sets: n[g] }; }).sort(function (a, b) { return b.sets - a.sets || D.GROUPS.indexOf(a.group) - D.GROUPS.indexOf(b.group); }); }
  /* 몸 화면의 목록: parts()와 같은 세트 수를 한 주로 나눈 것 + 그 안의 근육(많이 쓴 순, 색은 stress의 단계).
     helped = 그 부위 운동은 안 했지만 다른 운동이 한 주 한 세트 넘게 쓴 부위. rest = 안 한 부위와, 한 부위 안에서 전혀 안 쓴 근육 */
  function perPart(p) {
    var st = stress(p), b = st.byMuscle, own = {}, rows = [], rest = { groups: [], ids: [] }; parts(p).forEach(function (x) { own[x.group] = x.sets; });
    D.GROUPS.forEach(function (g, i) {
      var ms = D.MUSCLES.filter(function (m) { return m.group === g; }).map(function (m) { return m.id; }).sort(function (x, y) { return b[y].perWeek - b[x].perWeek; }), n = own[g] || 0;
      if (!ms.length) return;   // 유산소는 부위가 아니에요
      if (!n && !b[ms[0]].level) {   // 3D에 색이 켜지면(level 1부터) 거들기라도 한 부위예요
        rest.groups.push(g); rest.ids = rest.ids.concat(ms); return; }
      rows.push({ group: g, i: i, sets: n, perWeek: n / st.weeks, helped: !n, level: b[ms[0]].level, muscles: ms.filter(function (id) { return b[id].sets > 0; }) });
      rest.ids = rest.ids.concat(ms.filter(function (id) { return !(b[id].sets > 0); }));
    });
    rows.sort(function (x, y) { return y.sets - x.sets || (x.sets ? 0 : b[y.muscles[0]].perWeek - b[x.muscles[0]].perWeek) || x.i - y.i; });
    var seen = {}, names = rest.ids.filter(function (id) { return own[MU[id].group]; }).map(ko).filter(function (n) { return seen[n] ? 0 : (seen[n] = 1); });
    rest.names = rest.groups.map(function (g) { return g === '엉덩이' ? '힙' : g; }).concat(short(names));
    return { weeks: st.weeks, rows: rows, rest: rest };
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
  /* 기간 동안의 변화. 3번 넘게 했으면 처음 3분의 1과 최근 3분의 1을, 아니면 바로 전 운동과 견줘요. */
  function change(ex, r) {
    var inr = T.progress(sets, ex, r, BODY), hist = T.progress(sets, ex, { from: ALL, to: r.to }, BODY), q = r, n = inr;
    if (inr.length < 3 && hist.length > 1) { n = hist.slice(-2); q = { from: n[0].date, to: r.to }; }
    var x = n.length > 1 ? T.compare(sets, ex, q, BODY) : null, ms = metrics(ex, sets.filter(function (s) { return s.ex === ex; })), v = { ex: ex, name: D.byId(ex).name, days: inr, ms: ms, c: x, st: 'new', k: ms[0], n: Math.max(1, Math.round(n.length / 3)) };
    if (!x) return v;
    var p = (x[ms[0] === 'maxKg' ? 'e1rm' : ms[0]] || {}).pct || 0; v.st = p >= 3 ? 'up' : p <= -3 ? 'down' : 'flat';
    var w = ms[0] === 'maxKg' ? x.maxKg.pct || 0 : 0; if (Math.abs(w) >= 1 && w * p > -Math.abs(w) * 3) v.st = w > 0 ? 'up' : 'down';
    if (v.st !== 'flat') {
      var sg = v.st === 'up' ? 1 : -1, ok = ms.filter(function (k) { if (k === 'volume') return false; var y = diff(x, k); return y * sg > 0 && Math.abs(y) >= (k === 'maxKg' ? .1 : 1); })[0];
      if (ok) v.k = ok; else v.st = 'flat';
    }
    v.d = diff(x, v.k); return v;
  }
  function diff(x, k) { var y = x[k]; if (!y || y.from == null || y.to == null) return 0; var q = k === 'maxKg' ? 10 : 1; return (Math.round(y.to * q) - Math.round(y.from * q)) / q; }
  function delta(v) { return v.st === 'new' ? '한 번 했어요' : v.st === 'flat' ? '비슷해요' : (v.d > 0 ? '+' : '−') + M[v.k].f(Math.abs(v.d)); }
  function model(r) {
    var key = r.from + r.to; c.model = c.model || {}; if (c.model[key]) return c.model[key];
    var cnt = {}, inr = T.inRange(sets, r), m = { r: r, sets: inr, up: [], flat: [], down: [], new: [] }; inr.forEach(function (s) { cnt[s.ex] = (cnt[s.ex] || 0) + 1; });
    Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a] || (a < b ? -1 : 1); }).forEach(function (id) { var v = change(id, r); m[v.st].push(v); });
    var big = function (a, b) { return (b.k === 'maxKg') - (a.k === 'maxKg') || Math.abs(b.d) - Math.abs(a.d); }; m.up.sort(big); m.down.sort(big);
    m.ex = m.up.concat(m.flat, m.down, m.new); m.sum = T.summary(sets, r, BODY);
    var u = m.up.length, d = m.down.length, k = u + d + m.flat.length;
    // 견줄 기록이 적어도(운동 3개, 6일 미만) 달라진 것은 달라졌다고 말해요. early는 견줄 것이 하나도 없을 때만
    m.few = days.length < 6 || k < 3;
    m.verdict = !k ? 'early' : m.few ? (u && d ? 'mixed' : u ? 'up' : d ? 'down' : 'flat') : u > k / 2 ? 'up' : d > k / 2 || (d > u && d >= k / 3) ? 'down' : 'flat';
    return (c.model[key] = m);
  }
  function stress(r) { var key = r.from + r.to; c.st = c.st || {}; return c.st[key] || (c.st[key] = T.stress(sets, sets, r, BODY, TODAY)); }
  return { sets: sets, days: days, daySets: daySets, load: load, label: label, main: main, used: used, hard: hard, bars: bars, parts: parts, perPart: perPart, muscle: muscle, versus: versus, change: change, diff: diff, delta: delta, model: model, stress: stress, points: function (ex, r) { return T.progress(sets, ex, r, BODY); } };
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
var api = { make: make, period: period, blocks: blocks, byTier: byTier, metrics: metrics, M: M, HARD: HARD, CUT: CUT, USED: USED, ko: ko, n1: n1, n0: n0, kg: kgs, secs: secs };
root.GymCalc = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
