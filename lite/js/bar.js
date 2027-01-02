/* 옆에서 본 바벨. window.GymBar — 화면을 건드리지 않는 자리·크기·한 칸 계산만 (손짓은 app.js의 bars) */
(() => {
'use strict';
const L = 46, END = 42, PER = 15; // 첫 원판 자리, 오른쪽 여백(뒤로 가기 40px 밖), 봉 하나에 꽂는 수
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => Math.round(v * 10) / 10;
/* 지난번 무게(ref)와 견준 크기 0~1. 2.5kg도 눈에 보이게 조금 부풀려요 */
const size = (kg, ref) => .5 + .5 * Math.tanh((kg - ref) / Math.max(Math.abs(ref), 14) * 3);
const height = (kg, ref) => r1(48 + 46 * size(kg, ref));
/* 원판에 적을 숫자. [숫자, 단위] */
const face = x => x.sec == null ? [String(x.reps), ''] : x.sec < 100 ? [String(x.sec), '초'] : x.sec % 60 ? [`${Math.floor(x.sec / 60)}:${String(x.sec % 60).padStart(2, '0')}`, ''] : [String(x.sec / 60), '분'];
/* sets → 봉마다 {plates:[{i,x,w,h,fs,rot,n,u}], labels:[{x,row,t}], right}. 자리가 좁으면 얇게, 그래도 안 되면 숫자를 세워요 */
function lay(sets, { W, ref = 0, name = x => String(x.kg), big = 0 }) { // big: 크게 볼 때 봉이 서는 높이(px). 원판도 숫자도 그만큼 커지고, 봉 하나에 8개까지
  const out = [], PER = big ? 8 : 15, PITCH = big ? 72 : 46, top = big ? Math.round(Math.min(42, big * .25)) : 22, u = big ? 18 : 14, tall = kg => big ? r1(big * (.5 + .46 * size(kg, ref))) : height(kg, ref), mixed = new Set(sets.map(name)).size > 1, wide = (t, fs) => [...t].reduce((a, c) => a + (/[0-9]/.test(c) ? .47 : /[:.]/.test(c) ? .26 : .95 * u / fs), 0) * fs; // 숫자는 Anton, 단위는 14px(크게 볼 때 18px)
  for (let a = 0; a < Math.max(1, sets.length); a += PER) {
    const part = sets.slice(a, a + PER), p = Math.min(PITCH, (W - L - END) / (big && sets.length > PER ? PER : Math.max(1, part.length))), w = r1(p - (p > 30 ? 2.5 : .5)), room = w - (p > 30 ? 7 : 3);
    let fs = top; const fits = f => part.every(s => wide(face(s).join(''), f) <= room); while (fs > 14 && !fits(fs)) fs--; const rot = !fits(fs); if (rot) fs = big ? Math.min(24, top) : 16; // 한 봉의 숫자는 크기도 방향도 같게
    const plates = part.map((s, j) => { const [n, u] = face(s); return { i: a + j, x: r1(L + p * j), w, h: tall(s.kg), fs, rot, thin: p <= 30, n, u }; });
    const runs = []; part.forEach((s, j) => { const c = plates[j].x + w / 2, t = name(s), l = runs[runs.length - 1]; if (l && l.t === t) l.b = c; else runs.push({ t, a: c, b: c }); });
    const end = [-1e9, -1e9], labels = []; if (runs.length > 1 || (big ? mixed : sets.length > PER)) for (const r of runs) { const half = [...r.t].reduce((q, c) => q + (/[0-9.]/.test(c) ? 7 : 13) * (big ? 1.25 : 1), 0) / 2 + 2, x = r1((r.a + r.b) / 2), row = x - half >= end[0] ? 0 : x - half >= end[1] ? 1 : -1; if (row < 0) continue; end[row] = x + half; labels.push({ x, row, t: r.t }); }
    out.push({ plates, labels, right: Math.max(...end) });
  }
  return out;
}
/* 무게 한 칸: 봉 2.5kg, 덤벨은 10kg까지 1kg 그 위 2kg, 나머지는 10kg 아래에서 1kg */
const stepKg = (kg, d, kind) => kind === 'bar' ? 2.5 : (d > 0 ? Math.abs(kg) < 10 : Math.abs(kg) <= 10) ? 1 : kind === 'db' ? 2 : 2.5;
function walkKg(kg, n, kind) { const lo = kg < 0 ? -300 : 0, hi = kg < 0 ? 0 : 500, d = Math.sign(n); let v = kg, k = 0; for (; k < Math.abs(n); k++) { const x = clamp(Math.round((v + d * stepKg(v, kg < 0 ? -d : d, kind)) * 100) / 100, lo, hi); if (x === v) break; v = x; } return { v: v || 0, n: d * k }; }
/* 횟수 한 칸: 1회, 시간은 5초 (2분부터 10초, 10분부터 1분) */
function walkRep(x, n) { const t = x.sec != null, d = Math.sign(n); let v = t ? x.sec : x.reps; for (let k = 0; k < Math.abs(n); k++) v = clamp(v + d * (!t ? 1 : (d > 0 ? v >= 600 : v > 600) ? 60 : (d > 0 ? v >= 120 : v > 120) ? 10 : 5), 1, t ? 14400 : 999); return t ? { reps: x.reps, sec: v } : { reps: v, sec: null }; }
/* 꾹 눌러 끌기 한 번에서 가로(x, 오른쪽 +)와 세로(y, 위 +)를 따로 세요. 손가락을 안 떼고 둘 다 바꿀 수 있어요.
   지금 움직이는 쪽만 세고, 다른 쪽은 12px을 뚜렷이(1.3배 넘게) 가야 켜져요. 그 꺾인 곳부터는 앞의 쪽에서 센 것을 되돌려요. 비스듬하면 둘 다.
   엄지의 둥근 길과 떨림은 어느 창으로 봐도 뚜렷하지 않아서 안 켜져요 */
const STEPS = [18, 16, 14, 12, 11, 10, 9]; // 한 칸마다 px. 멀리 갈수록 촘촘해져요. 7칸부터 9px
const wOf = k => STEPS[Math.min(Math.abs(k), STEPS.length) - 1], reach = k => { let s = 0; for (let j = 1; j <= Math.abs(k); j++) s += wOf(j); return Math.sign(k) * s; };
/* 칸 사이의 턱: 한 번 넘은 칸은 그 폭의 40%를 되돌아와야 풀려요 */
function level(u, k) { while (u >= reach(k + 1) && k >= 0) k++; while (u <= reach(k - 1) && k <= 0) k--; while (k > 0 && u < reach(k) - .4 * wOf(k)) k--; while (k < 0 && u > reach(k) + .4 * wOf(k)) k++; return k; }
const TURN = 12, SURE = 1.3, SLANT = .7, LONG = 26, FLAT = .4, FAR = 24;
function tracer(first = TURN) { // first: 들린 뒤 처음 움직임만 이만큼(한 것은 더 크게)
  const s = { on: '', x: { u: 0, lv: 0 }, y: { u: 0, lv: 0 } }, T = [{ t: 0, x: 0, y: 0, ux: 0, uy: 0, lx: 0, ly: 0 }], an = {}; let seg = 0, rest = 0; // rest: 손가락이 마지막으로 머문 점. 거기서 본 숫자는 되돌리지 않아요
  const back = (k, j) => { s[k].u = T[j]['u' + k]; s[k].lv = T[j]['l' + k]; }, fit = a => a.u = a.b + Math.sign(a.e) * Math.max(0, Math.abs(a.e) - a.g), gain = (k, d, gap) => { const a = s[k]; a.b = a.u; a.e = d; a.g = gap; fit(a); }; // 켜지는 데 쓴 gap은 안 세요. 켜진 자리로 돌아오면 숫자도 그대로
  /* 지금부터 거슬러 꺾인 곳까지, 창을 넓혀 가며 봐요. see(j, 가로 폭, 세로 폭)가 참이면 멈춰요 */
  function scan(see) { const p = T[T.length - 1]; let x0 = p.x, x1 = p.x, y0 = p.y, y1 = p.y; for (let j = T.length - 2; j >= seg; j--) { const q = T[j]; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); if (see(j, { x: x1 - x0, y: y1 - y0 }) || Math.max(x1 - x0, y1 - y0) > 160) return; } }
  function feed(t, x, y) {
    const l = T[T.length - 1], p = { t, x, y }; for (const k of s.on) { s[k].e += p[k] - l[k]; fit(s[k]); } T.push(p); let doubt = false;
    if (!s.on) { const ax = Math.abs(x), ay = Math.abs(y), far = Math.hypot(x, y), hi = Math.max(ax, ay), lo = Math.min(ax, ay); if (far >= first && (hi >= 1.4 * lo || far >= first + 8)) { const m = ax > ay ? 'x' : 'y', o = m === 'x' ? 'y' : 'x'; s.on = m; gain(m, p[m], Math.min(20, hi)); if (hi < 1.4 * lo) { s.on = 'xy'; gain(o, p[o], Math.min(20, lo)); } } }
    else if (s.on !== 'xy') { const m = s.on, o = m === 'x' ? 'y' : 'x'; let c = 0, best = -1e9, go = ''; scan((j, r) => {
      const d = p[o] - T[j][o], off = Math.abs(d); if (off >= TURN / 2 && off >= SURE * r[m]) doubt = true;
      if (off - r[m] > best + 2) { best = off - r[m]; c = j; } // 꺾인 곳: 거기까지는 한쪽만, 거기부터는 다른 쪽만 간 점
      if (off >= TURN && off >= SURE * r[m]) go = o; else if (go) return true; else if (off >= SLANT * r[m] && Math.hypot(off, r[m]) >= LONG) { go = 'xy'; c = j; return true; }
    }); if (go) { const d = p[o] - T[c][o]; if (go === o) back(m, Math.max(c, rest)); gain(o, d, go === o ? Math.min(16, Math.abs(d)) : TURN); s.on = go; seg = c; doubt = false; } }
    else scan((j, r) => { const m = r.x > r.y ? 'x' : 'y', o = m === 'x' ? 'y' : 'x'; if (r[m] >= FAR && r[o] <= FLAT * r[m]) { back(o, Math.max(j, rest)); s.on = m; seg = j; return true; } });
    for (const k of ['x', 'y']) { // 150ms 넘게 머문 손가락은 7px을 벗어나야 다시 움직인 것으로 쳐요. 꺾는 중인지 아직 모르면 잠깐 기다려요
      if (t - l.t >= 120) an[k] = l; if (!an[k] || Math.abs(p[k] - an[k][k]) >= 7) an[k] = p;
      if (s.on.includes(k) && !doubt && t - an[k].t < 150) s[k].lv = level(s[k].u, s[k].lv); p['u' + k] = s[k].u; p['l' + k] = s[k].lv;
    }
    if (t - l.t >= 120) rest = T.length - 2; else if (t - an.x.t >= 150 && t - an.y.t >= 150) rest = T.length - 1;
    if (T.length > 1200) { T.splice(0, 600); seg = Math.max(0, seg - 600); rest = Math.max(0, rest - 600); } return s;
  }
  /* 끝(0kg, 1회)에 닿으면 거기서부터 다시 세요 */
  function stop(k, lv) { const p = T[T.length - 1]; s[k].b += reach(lv) - s[k].u; s[k].u = p['u' + k] = reach(lv); s[k].lv = p['l' + k] = lv; }
  return { feed, stop, s };
}
const GymBar = { L, END, PER, size, height, face, lay, stepKg, walkKg, walkRep, STEPS, reach, tracer };
if (typeof window !== 'undefined') window.GymBar = GymBar;
if (typeof module !== 'undefined') module.exports = GymBar;
})();
