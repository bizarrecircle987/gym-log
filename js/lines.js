/* 그래프의 셈만. window.GymLines: make(sets,{body,today}) → {period, parts, rows, line}
   볼륨 = (무게 + 맨몸 몫×몸무게)×횟수의 한 주 합. 무게 = 추정 1회 최대(12회 이하 세트), 부위의 무게 = 운동마다 바뀐 비율의 평균(%만).
   시간으로 재는 운동은 안 세요. 끝난 주(일~토)만 그려요. 한두 주 가볍게 하거나 쉰 것은 거르고 부드럽게 이어요.
   늘고 준 값 = 그려진 선의 처음과 끝이라서 선, %, 두 숫자가 늘 같은 말을 해요. */
(function (root) {
'use strict';
const D = root.GymData || require('./data.js'), T = root.GymStats || require('./stats.js');
const N = { '1m': 5, '3m': 13, '1y': 52 }, no = T.dayNo, wk = n => Math.floor((n + 4) / 7), sun = w => w * 7 - 4; // 1970-01-04가 일요일
const mid = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (s[(n - 1) >> 1] + s[n >> 1]) / 2 : 0; };

/* 둘레를 가우스로 달아 곧은 선을 대요. 혼자 튀는 주는 점점 가볍게(로버스트). 띄엄띄엄 하는 운동은 그냥 평균 */
function smooth(o, xs, sparse, typ, lax) {
  const S = sparse ? Math.max(3, 2.5 * typ) : 3, pos = o.map(q => q.v).filter(v => v > 0), lo = Math.min(...pos) * .8, hi = Math.max(...pos) * 1.1; let w = o.map(() => 1);
  const at = x => {
    let a = 0, b = 0, c = 0, d = 0, e = 0; o.forEach((q, i) => { const t = q.x - x, g = w[i] * Math.exp(-t * t / 2 / S / S); a += g; b += g * t; c += g * t * t; d += g * q.v; e += g * t * q.v; });
    if (sparse) return d / a; const k = a * c - b * b; return Math.min(hi, Math.max(lo, k > 1e-9 * a * c ? (c * d - b * e) / k : d / a));
  };
  if (!sparse && lax > .1 && o.length > 2) { const n = o.length - 1, m = mid(o.slice(Math.max(0, n - 3), n).map(q => q.v)); if (o[n].v < .7 * m || o[n].v > 1.5 * m) o = o.slice(0, n), w.pop(); } // 마지막 한 주만 뚝 떨어지거나 튀면 다음 주까지 지켜봐요
  if (!sparse && o.length > 3) for (let k = 0; k < 4; k++) { const few = o.length < 6 && !k, r = o.map(q => Math.abs(q.v - (few ? mid(pos) : at(q.x)))), m = Math.max(4 * mid(r), lax * mid(pos)), z = r.map(v => v < m ? (1 - (v / m) ** 2) ** 2 : 0); if (z.filter(v => v > .05).length < 3) break; w = z; }
  return soft(xs.map(at));
}
// 잔물결만 지워요. 두 끝은 그대로
function soft(v) { for (let k = 0; k < 3; k++) v = v.map((z, i) => i && i < v.length - 1 ? (v[i - 1] + 2 * z + v[i + 1]) / 4 : z); return v; }

function make(all, o) {
  const B = o.body || 70, now = no(o.today), by = {}, memo = {}; let first = null;
  const day = (m, d) => m[d] || (m[d] = { vol: 0, kg: 0, top: 0 });
  // 12회를 넘겨서만 하거나 시간으로 재는 운동은 1회 최대를 몰라요: 든 가장 무거운 무게, 무게가 없으면 가장 많은 횟수, 그것도 없으면 가장 긴 시간(top)
  const tops = {}, longest = {}; all.forEach(s => { const t = s.kg > 0 ? 'kg' : s.reps > 0 ? 'reps' : 'sec', o = ['sec', 'reps', 'kg']; if (!(o.indexOf(tops[s.ex]) >= o.indexOf(t))) tops[s.ex] = t; longest[s.ex] = Math.max(longest[s.ex] || 0, s.sec || 0); });
  all.forEach(s => {
    const e = D.byId(s.ex), d = no(s.date); if (!e || d > now) return; if (first === null || d < first) first = d;
    const x = day(by[s.ex] = by[s.ex] || {}, d); x.top = Math.max(x.top, (tops[s.ex] === 'kg' ? s.kg : s[tops[s.ex]]) || 0); if (s.sec != null || !(s.reps > 0)) return; x.vol += Math.max(0, (+s.kg || 0) + (e.bw || 0) * B) * s.reps; if (s.reps <= 12) x.kg = Math.max(x.kg, T.e1rm(s, B) || 0);
  });
  // 부위: 가슴, 등, 하체(둔근까지)를 크게, 나머지는 작게. 이름은 data.js에서
  const gOf = id => D.MUSCLES.find(m => m.id === id).group, legs = [gOf('quads_rectus'), gOf('glute_max')], big = [gOf('chest_mid'), gOf('lats_upper')], cardio = D.byId('running').group;
  const parts = [...big.map(g => ({ name: g, groups: [g], big: true })), { name: '하체', groups: legs, big: true }, ...D.GROUPS.filter(g => ![...big, ...legs, cardio].includes(g)).map(g => ({ name: g, groups: [g] }))].map((p, i) => ({ ...p, id: 'p:' + i }));
  const exs = p => Object.keys(by).filter(e => !p || p.groups.includes(D.byId(e).group)), part = id => parts.find(p => p.id === id);
  const days = id => memo[id] = memo[id] || (part(id) ? exs(part(id)).reduce((m, e) => { for (const d in by[e]) day(m, d).vol += by[e][d].vol; return m; }, {}) : by[id] || {});

  /* 1주와 두 주가 안 되는 기간은 날마다 '그날까지 7일', 나머지는 주마다 */
  function period(key, c) {
    let to = now, from;
    if (key === 'custom') { [from, to] = [no(c.from || o.today), no(c.to || o.today)].sort((a, b) => a - b); to = Math.min(to, now); from = Math.min(from, to); if (to - from < 14) return { key, by: 'day', n: Math.max(7, to - from), to: Math.min(to, now - 1) }; }
    else if (key === '1w') return { key, by: 'day', n: 7, to: now - 1 };
    const b = wk(to + 1) - 1; return { key, by: 'week', a: key === 'custom' ? Math.min(wk(from), b - 1) : b - N[key] + 1, b };
  }
  const val = (m, k, a, b) => { let v = 0; for (let d = a; d <= b; d++) if (m[d]) v = k === 'vol' ? v + m[d].vol : Math.max(v, m[d].kg); return v; };

  function daily(id, k, p) {
    const m = days(id), has = Object.keys(m).map(Number).filter(d => m[d][k] > 0); let e = p.to; if (!val(m, k, e - 6, e) && p.to === now - 1 && m[now]?.[k]) e = now;
    const old = has.some(d => d < e - 6), b = val(m, k, e - 6, e), a = val(m, k, e - p.n - 6, e - p.n); if (!has.some(d => d <= e)) return { kind: 'none', pts: [] };
    if (!b) return { kind: 'rest', pts: [] }; if (!a || first > e - p.n - 5) return { kind: old && first <= e - p.n - 5 ? 'again' : 'start', pts: [{ x: e, v: b }] };
    const q = []; for (let d = e - p.n; d <= e; d++) { const v = val(m, k, d - 6, d); if (v) q.push({ x: d, v }); }
    const s = q.map(z => { let g = 0, t = 0; q.forEach(y => { const w = Math.exp(-((y.x - z.x) ** 2) / 4.5); g += w; t += w * y.v; }); return t / g; }), n = q.length - 1, u = a - s[0], w = b - s[n]; // 두 끝은 그 주의 값 그대로
    return { kind: 'line', pts: q.map((z, i) => ({ x: z.x, v: Math.max(Math.min(a, b) * .5, s[i] + u + (w - u) * i / n) })) };
  }

  function weekly(id, k, p) {
    const m = days(id), W = {}; for (const d in m) if (m[d][k] > 0) { const w = wk(+d); W[w] = k === 'vol' ? (W[w] || 0) + m[d].vol : Math.max(W[w] || 0, m[d][k]); }
    const f = wk(first) + ((first + 4) % 7 > 1 ? 1 : 0), ever = Object.keys(W).map(Number).sort((a, b) => a - b), t = ever.filter(w => w >= f && w <= p.b), open = p.b === wk(now + 1) - 1 && W[p.b + 1]; // 첫 주가 화요일 뒤에 시작됐으면 반쪽이라 빼요
    const only = ever.filter(w => w <= p.b).pop(); if (!t.length && only != null && p.b + 1 - only > 3) return open ? { kind: 'again', pts: [{ x: sun(p.b), v: open }] } : { kind: 'rest', pts: [], out: only < p.a }; // 반쪽 첫 주뿐이고 오래됐으면 시작이 아니라 쉬는 중
    if (!t.length) return open || ever.some(w => w <= p.b) ? { kind: 'start', pts: [{ x: sun(p.b), v: open || W[ever[0]] }] } : { kind: 'none', pts: [] };
    const typ = mid(t.slice(1).map((w, i) => w - t[i])) || 1, gap = n => n > 3 && n > 2.5 * typ, L = [[t[0]]]; let rare = false; t.slice(1).forEach((w, i) => gap(w - t[i]) ? L.push([w]) : L[L.length - 1].push(w)); // 3주 넘게 비면 쉰 것
    const last = t[t.length - 1], rest = gap(p.b + 1 - last), pts = [];
    L.forEach((l, i) => {
      const a = l[0], z = l[l.length - 1], end = i === L.length - 1 && !rest ? p.b : z; if (end < p.a) return; const obs = [], xs = [];
      for (let w = Math.max(a, p.a - 12); w <= end; w++) if (W[w] || k === 'vol') obs.push({ x: w, v: W[w] || 0 });
      for (let w = Math.max(a, p.a); w <= end; w++) xs.push(k === 'vol' ? w : Math.min(w, z)); if (!obs.some(q => q.v)) return;
      if (pts.length && k === 'vol') pts.push({ x: (pts[pts.length - 1].x + sun(a)) / 2, v: 0 }); // 쉰 동안은 가운데에서 0까지 내려갔다 와요
      const few = k === 'vol' && l.length < .6 * (end - a + 1); rare = rare || few;
      (k === 'top' ? xs.map(x => W[l.filter(w => w <= x).pop()]) : smooth(obs, xs, few, typ, k === 'vol' ? .12 : .05)).forEach((v, j) => pts.push({ x: sun(Math.max(a, p.a) + j), v }));
    });
    const seen = t.filter(w => w >= p.a);
    if (rest || !pts.length) return { kind: open && rest ? 'again' : 'rest', pts: pts.length > 1 ? pts : [], out: !seen.length && !open };
    return pts.length < 2 ? { kind: L.length > 1 ? 'again' : 'start', pts } : { kind: 'line', pts, seen, rare };
  }

  function index(pt, p) { // 부위의 무게: 기간의 앞과 뒤에 모두 한 운동들의 비율 평균
    const own = line(pt.id, 'vol', p); if (own.kind === 'none' || own.kind === 'rest' || own.kind === 'again' || own.kind === 'start') return { kind: own.kind, pts: [] };
    const l = exs(pt).map(e => line(e, 'kg', p)).filter(r => r.cmp); if (!l.length) return { kind: 'few', pts: [] };
    const a = Math.min(...l.map(r => r.pts[0].x)), z = Math.max(...l.map(r => r.pts[r.pts.length - 1].x)), h = (a + z) / 2, u = l.filter(r => !r.seen || r.seen.some(w => sun(w) <= h) && r.seen.some(w => sun(w) > h)); if (!u.length) return { kind: 'few', pts: [] };
    const at = (q, x) => { if (x <= q[0].x) return q[0].v; for (let i = 1; i < q.length; i++) if (x <= q[i].x) return q[i - 1].v + (q[i].v - q[i - 1].v) * (x - q[i - 1].x) / (q[i].x - q[i - 1].x); return q[q.length - 1].v; };
    const pts = []; for (let x = a; x <= z; x += p.by === 'day' ? 1 : 7) pts.push({ x, v: u.reduce((s, r) => s + at(r.pts, x) / r.pts[0].v, 0) / u.length });
    soft(pts.map(q => q.v)).forEach((v, i) => { pts[i].v = v; });
    return { kind: 'line', pts, used: u.map(r => r.id) };
  }

  const num = (v, f) => { const z = v < 199.5 ? 1 : v < 995 ? 10 : f; return [(Math.round(v / z) * z).toLocaleString('ko-KR'), 'kg']; }, raw = q => +q[0].replace(/,/g, '');
  function words(r, k, isPart) { // 숫자와 방향은 선의 두 끝에서만 나와요
    const a = r.pts[0], b = r.pts[r.pts.length - 1]; r.cmp = r.kind === 'line'; if (!r.cmp) { if (r.kind === 'start' && b && !(isPart && k === 'kg')) r.to = k === 'vol' ? num(b.v, 100) : [String(Math.round(b.v)), 'kg']; r.r = null; return r; }
    r.r = b.v / a.v - 1;
    if (k === 'vol') { const f = Math.abs(raw(num(b.v, 100)) / raw(num(a.v, 100)) - 1 - r.r) > .02 ? 10 : 100; r.from = num(a.v, f); r.to = num(b.v, f); r.r = raw(r.to) / raw(r.from) - 1; } // %는 보이는 두 숫자로
    const pc = r.d = Math.round(r.r * 100); r.u = '%';
    if (k === 'vol') { r.kind = Math.abs(pc) < (r.rare ? 10 : 5) ? 'same' : pc > 0 ? 'up' : 'down'; }
    else if (isPart) r.kind = Math.abs(pc) < 2 ? 'same' : pc > 0 ? 'up' : 'down';
    else { const x = Math.round(a.v), y = Math.round(b.v); r.from = [String(x), 'kg']; r.to = [String(y), 'kg']; r.d = y - x; r.u = 'kg'; r.kind = !r.d || Math.abs(r.r) < .015 ? 'same' : r.d > 0 ? 'up' : 'down'; }
    return r;
  }
  function best(r) { // top의 숫자: 그 주에 든 그대로
    const t = tops[r.id], min = t === 'sec' && longest[r.id] >= 600, one = v => Math.round((min ? v / 60 : v) * 10) / 10, a = r.pts[0], b = r.pts[r.pts.length - 1]; r.top = true; r.u = t === 'kg' ? 'kg' : t === 'reps' ? '회' : min ? '분' : '초'; r.r = null;
    r.cmp = r.kind === 'line'; if (!r.cmp) { if (r.kind === 'start' && b) r.to = [String(one(b.v)), r.u]; return r; }
    r.from = [String(one(a.v)), r.u]; r.to = [String(one(b.v)), r.u]; r.d = Math.round((one(b.v) - one(a.v)) * 10) / 10; r.r = b.v / a.v - 1; r.kind = !r.d ? 'same' : r.d > 0 ? 'up' : 'down'; return r;
  }
  const lines = {};
  function line(id, k, p) {
    const key = [id, k, p.by, p.a, p.b, p.n, p.to].join(); if (lines[key]) return lines[key]; const pt = part(id);
    const r = pt && k === 'kg' ? index(pt, p) : p.by === 'day' ? daily(id, k, p) : weekly(id, k, p);
    if (!pt && k === 'kg' && r.kind !== 'line' && weekly(id, 'top', p).kind !== r.kind) return (lines[key] = best({ ...weekly(id, 'top', p), id, name: D.byId(id)?.name || '', part: false })); // 하고는 있지만 12회 이하로 한 세트가 모자라요
    return (lines[key] = words({ ...r, id, name: pt ? pt.name : D.byId(id)?.name || '', part: !!pt }, k, !!pt));
  }
  /* 운동 줄: 많이 는 것부터, 견줄 수 없는 것은 뒤에. 이 기간에 안 한 운동은 빼요 */
  function rows(k, p, pid) {
    const s = r => !r.cmp ? -1e9 : k !== 'kg' ? r.r : r.u === 'kg' ? r.d : r.r - 1e6;
    return exs(part(pid)).map(e => line(e, k, p)).filter(r => r.kind !== 'none' && !r.out && !(p.by === 'day' && r.kind === 'rest')).sort((a, b) => s(b) - s(a) || (b.r || 0) - (a.r || 0) || (a.name < b.name ? -1 : 1));
  }
  return { period, parts, part, rows, line, can: id => !!part(id) || !!by[id] };
}

/* 점들을 부드럽게. 넘치지 않는 곡선이라 없는 봉우리가 안 생겨요 */
function curve(q) {
  const n = q.length, s = [], m = []; for (let i = 1; i < n; i++) s.push((q[i][1] - q[i - 1][1]) / (q[i][0] - q[i - 1][0]));
  for (let i = 0; i < n; i++) m.push(!i ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]));
  let d = `M${q[0][0].toFixed(1)} ${q[0][1].toFixed(1)}`; for (let i = 1; i < n; i++) { const h = (q[i][0] - q[i - 1][0]) / 3; d += `C${[q[i - 1][0] + h, q[i - 1][1] + m[i - 1] * h, q[i][0] - h, q[i][1] - m[i] * h, ...q[i]].map(v => v.toFixed(1)).join(' ')}`; }
  return d;
}
const api = { make, curve }; root.GymLines = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
