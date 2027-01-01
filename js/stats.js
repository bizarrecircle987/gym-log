/* 통계 계산. window.GymStats — 순수 함수, 날짜는 모두 로컬 'YYYY-MM-DD' 문자열 */
(function (root) {
  'use strict';
  var DATA = root.GymData || (typeof require !== 'undefined' ? require('./data.js') : null);

  // ── 날짜: 일수 계산은 UTC 자정으로만 해서 시간대·서머타임 영향을 받지 않아요
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function parts(s) { var a = String(s).split('-'); return [+a[0], +a[1], +a[2]]; }
  function dayNo(s) { var p = parts(s); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5); }
  function fromDayNo(n) { var d = new Date(n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function addDays(s, n) { return fromDayNo(dayNo(s) + n); }
  function addMonths(s, n) {
    var p = parts(s), m = p[0] * 12 + (p[1] - 1) + n, y = Math.floor(m / 12), mo = m - y * 12;
    var last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    return y + '-' + pad(mo + 1) + '-' + pad(Math.min(p[2], last));
  }
  function localToday() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  function range(key, today, custom) {
    today = today || localToday();
    if (key === 'custom') {
      var c = custom || {}, f = c.from || c.to || today, t = c.to || (f > today ? f : today);
      return f <= t ? { from: f, to: t } : { from: t, to: f };
    }
    if (key === '1m') return { from: addDays(addMonths(today, -1), 1), to: today };
    if (key === '3m') return { from: addDays(addMonths(today, -3), 1), to: today };
    if (key === '1y') return { from: addDays(addMonths(today, -12), 1), to: today };
    return { from: addDays(today, -6), to: today };
  }
  function inRange(sets, r) {
    return (sets || []).filter(function (s) { return s && s.date >= r.from && s.date <= r.to; });
  }

  function load(s, bodyKg) {
    var e = DATA.byId(s.ex);
    return Math.max(0, (+s.kg || 0) + ((e && e.bw) || 0) * (+bodyKg || 0));
  }
  function e1rm(s, bodyKg) {
    if (!s || s.sec != null || !(s.reps > 0)) return null;
    var w = load(s, bodyKg);
    return w * (1 + Math.min(s.reps, 12) / 30);
  }
  function setVolume(s, bodyKg) { return s.sec != null ? 0 : load(s, bodyKg) * (s.reps || 0); }

  function level(pw) { return pw < .25 ? 0 : pw < 4 ? 1 : pw < 10 ? 2 : pw < 20 ? 3 : 4; }

  /* 세트 하나의 세기: 최근 90일 최고 e1RM에 견준 값 */
  function makeEffort(allSets, bodyKg) {
    // 운동별·날짜별 최고 e1RM
    var best = Object.create(null);
    allSets.forEach(function (s) {
      var v = s && e1rm(s, bodyKg);
      if (v == null) return;
      var d = best[s.ex] || (best[s.ex] = {}), n = dayNo(s.date);
      if (!(d[n] >= v)) d[n] = v;
    });
    var memo = {};
    function bestFor(ex, date) {
      var key = ex + '|' + date;
      if (key in memo) return memo[key];
      var d = best[ex] || {}, n = dayNo(date), m = 0;
      for (var i = n - 90; i <= n; i++) if (d[i] > m) m = d[i];
      return (memo[key] = m);
    }
    function effort(s) {
      if (s.sec != null) return Math.min(1.5, Math.max(0, s.sec) / 40);
      var v = e1rm(s, bodyKg);
      if (v == null) return .3; // 횟수를 모르는 세트
      var b = Math.max(bestFor(s.ex, s.date), v);
      if (!(b > 0)) return 1;   // 무게 정보가 없으면 강도를 비교할 수 없어요
      return Math.min(1, Math.max(.3, Math.pow(v / b, 2)));
    }
    return effort;
  }
  /* 날마다 근육이 받은 유효 세트. {date: {by:{근육:세트}, sum}} — stress()를 하루씩 부른 것과 같은 값 */
  function daily(allSets, bodyKg) {
    var effort = makeEffort(allSets, bodyKg), out = {}, known = {};
    DATA.MUSCLES.forEach(function (m) { known[m.id] = 1; });
    allSets.forEach(function (s) {
      var e = s && DATA.byId(s.ex); if (!e) return;
      var d = out[s.date] || (out[s.date] = { by: {}, sum: 0 }), ef = effort(s);
      for (var id in e.muscles) { var c = +e.muscles[id]; if (!known[id] || !(c > 0)) continue; d.by[id] = (d.by[id] || 0) + c * ef; d.sum += c * ef; }
    });
    return out;
  }

  function stress(sets, allSets, r, bodyKg, today) {
    today = today || localToday();
    allSets = allSets || sets || [];
    var end = r.to < today ? r.to : today;
    var first = null;
    allSets.forEach(function (s) { if (s && s.date && (first === null || s.date < first)) first = s.date; });
    var start = first !== null && first > r.from ? first : r.from;
    var weeks = Math.max(1, (dayNo(end) - dayNo(start) + 1) / 7);

    var effort = makeEffort(allSets, bodyKg);

    var by = {}, src = {}, groupOf = {}, byGroup = {};
    DATA.MUSCLES.forEach(function (m) {
      by[m.id] = { sets: 0, perWeek: 0, volume: 0, level: 0, top: [] };
      src[m.id] = {}; groupOf[m.id] = m.group; byGroup[m.group] = 0;
    });
    inRange(sets, r).forEach(function (s) {
      var e = DATA.byId(s.ex);
      if (!e || s.date > end) return;
      var ef = effort(s), vol = setVolume(s, bodyKg), g = {};
      for (var id in e.muscles) {
        var c = +e.muscles[id];
        if (!by[id] || !(c > 0)) continue;
        by[id].sets += c * ef;
        by[id].volume += c * vol;
        src[id][s.ex] = (src[id][s.ex] || 0) + c * ef;
        g[groupOf[id]] = Math.max(g[groupOf[id]] || 0, c);
      }
      for (var k in g) byGroup[k] += g[k] * ef;
    });
    Object.keys(by).forEach(function (id) {
      var b = by[id];
      b.perWeek = b.sets / weeks;
      b.level = level(b.perWeek + 1e-9);
      if (b.sets > 0) b.top = Object.keys(src[id]).map(function (ex) { return { ex: ex, share: src[id][ex] / b.sets }; })
        .sort(function (a, c) { return c.share - a.share; }).slice(0, 5);
    });
    return { weeks: weeks, byMuscle: by, byGroup: byGroup };
  }

  // 그룹 세트 = 세트마다 그 그룹에서 가장 큰 기여도만 셈 (벤치 1세트가 가슴 2세트로 부풀지 않게)
  function groupTotals(res) {
    var out = [], idx = {};
    DATA.MUSCLES.forEach(function (m) {
      if (!(m.group in idx)) { idx[m.group] = out.length; out.push({ group: m.group, sets: 0, perWeek: 0 }); }
      if (res.byGroup) return;
      var g = out[idx[m.group]];
      g.sets = Math.max(g.sets, (res.byMuscle[m.id] || {}).sets || 0);
    });
    out.forEach(function (g) {
      if (res.byGroup) g.sets = res.byGroup[g.group] || 0;
      g.perWeek = g.sets / (res.weeks || 1);
    });
    return out;
  }

  function progress(sets, exId, r, bodyKg) {
    var days = {};
    inRange(sets, r).forEach(function (s) {
      if (s.ex !== exId) return;
      var d = days[s.date] || (days[s.date] = { date: s.date, maxKg: null, maxReps: 0, totalReps: 0, volume: 0, e1rm: null, setCount: 0, maxSec: 0, totalSec: 0 });
      var v = e1rm(s, bodyKg), kg = +s.kg || 0;
      d.setCount++;
      d.maxKg = d.maxKg === null ? kg : Math.max(d.maxKg, kg);
      d.maxReps = Math.max(d.maxReps, s.reps || 0);
      d.totalReps += s.reps || 0;
      d.maxSec = Math.max(d.maxSec, s.sec || 0);
      d.totalSec += s.sec || 0;
      d.volume += setVolume(s, bodyKg);
      if (v != null && (d.e1rm === null || v > d.e1rm)) d.e1rm = v;
    });
    return Object.keys(days).sort().map(function (k) { return days[k]; });
  }

  function compare(sets, exId, r, bodyKg) {
    var p = progress(sets, exId, r, bodyKg);
    if (p.length < 2) return null;
    var n = Math.max(1, Math.round(p.length / 3)), out = {};
    function mean(a, k) {
      var v = a.map(function (d) { return d[k]; }).filter(function (x) { return x != null; });
      return v.length ? v.reduce(function (x, y) { return x + y; }, 0) / v.length : null;
    }
    ['maxKg', 'maxReps', 'totalReps', 'volume', 'e1rm', 'setCount', 'maxSec', 'totalSec'].forEach(function (k) {
      var a = mean(p.slice(0, n), k), b = mean(p.slice(-n), k);
      out[k] = { from: a, to: b, pct: a == null || b == null ? null : a === b ? 0 : a === 0 ? null : Math.round((b - a) / Math.abs(a) * 1000) / 10 };
    });
    return out;
  }

  function summary(sets, r, bodyKg) {
    var days = {}, v = 0, a = inRange(sets, r);
    a.forEach(function (s) { days[s.date] = 1; v += setVolume(s, bodyKg); });
    return { days: Object.keys(days).length, setCount: a.length, volume: v };
  }

  var api = { range: range, inRange: inRange, e1rm: e1rm, stress: stress, daily: daily, progress: progress, compare: compare, groupTotals: groupTotals, summary: summary, dayNo: dayNo, addDays: addDays, addMonths: addMonths };
  root.GymStats = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
