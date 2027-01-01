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
const GymBar = { L, END, PER, size, height, face, lay, stepKg, walkKg, walkRep };
if (typeof window !== 'undefined') window.GymBar = GymBar;
if (typeof module !== 'undefined') module.exports = GymBar;
})();
