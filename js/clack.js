/* 쇠 소리. window.GymClack — 녹음한 소리는 쓰지 않아요. 두꺼운 쇠 원판이 떨리는 방식(원판의 고유 진동)을 여기서 계산해서 만들어요.
   Web Audio라서 듣던 음악을 멈추지 않고, 크기는 휴대폰의 미디어 볼륨을 따라가요.
   소리 성격 셋: A 쨍 · B 철컹 · C 달군 쇠 → GymClack.character('B') */
(() => {
'use strict';
const SR = 48000, TAU = Math.PI * 2, IDLE = 3e4, VOICES = 10, KINDS = 2, REF = 60;
const ANCHOR = [2, 7, 20, 45, 85, 145, 240]; // 이 무게들만 미리 만들고, 사이는 재생 속도로 맞춰요
/* pitch 음높이 · tau 울림(초) · damp 이 주파수부터 빨리 잦아듦 · tilt 클수록 높은 소리가 적음 · body 1.2kHz 아래 몸통 · pair 겹치는 두 번째 원판 · tc 닿는 시간(초)
   click 닿는 순간 · drive 달군 정도 · again 다시 부딪는 횟수와 세기 · room 체육관 울림 */
const CHARS = {
  A: { name: '쨍', pitch: 1.2, tau: .1, damp: 9000, tilt: .02, body: 2.3, pair: .35, tc: 5e-5, click: .8, drive: 1.3, again: 1, bounce: .28, room: .1 },
  B: { name: '철컹', pitch: .88, tau: .085, damp: 7000, tilt: .12, body: 2, pair: .8, tc: 6e-5, click: .75, drive: 1.8, again: 3, bounce: .5, room: .14 },
  C: { name: '달군 쇠', pitch: 1, tau: .14, damp: 7500, tilt: .08, body: 2.1, pair: .55, tc: 5e-5, click: .9, drive: 3.2, again: 2, bounce: .36, room: .16 },
};
/* 가장자리가 자유로운 원판의 진동수 비 (Leissa). 정수배가 아니라서 종이 아니라 쇠판으로 들려요 */
const DISC = [1, 1.73, 2.33, 3.91, 4.11, 6.3, 6.71, 7.34, 8.8, 10.07, 11.4];
const seeded = n => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const clampKg = kg => Math.min(300, Math.max(1, Math.abs(+kg) || REF));
const heavy = kg => Math.log(clampKg(kg)) / Math.log(300); // 1kg 0 … 300kg 1
const base = kg => 610 * Math.pow(clampKg(kg) / REF, -.36); // 가장 낮은 진동. 5kg 1.5kHz, 20kg 900Hz, 60kg 610Hz, 140kg 450Hz

const EASE = [.75, .85, 1]; // 맨 아래 진동 하나만 튀면 종소리가 돼서 조금 눌러요
function modes(f1, c, seed, o) { // o: {n, tau, pair, tilt}. 난수는 무게와 상관없이 같아서 무게를 올리면 고르게 낮아져요
  const dm = c.damp * Math.pow(f1 / c.pitch / 610, .6), out = [], put = (f, a, d) => { if (f > 230 && f < 14500) out.push([f, a, d]); };
  const plate = (f0, g, n, r) => {
    let q = 0; for (let k = 0; k < n; k++) {
      const v = [r(), r(), r(), r(), r()]; q = k < DISC.length ? DISC[k] : q + .9 + v[0] * .7;
      const f = f0 * q / (1 + .006 * q) * (1 + (v[1] - .5) * .02); // 두꺼운 판은 높은 진동이 조금 낮아져요
      if (f > 14500) break;
      const a = g * (EASE[k] || 1) * Math.min(1, n - k) * Math.pow(f / 1000, -o.tilt) * (1 + (c.body - 1) / (1 + (f / 1300) ** 4)) * (.9 + .2 * v[2]), d = o.tau / (1 + f / dm) * (.9 + .2 * v[3]);
      if (k < 7) { const s = (4 + v[4] * 11) / f; put(f * (1 - s / 2), a * .62, d); put(f * (1 + s / 2), a * .5, d * .9); } else put(f, a, d); // 살짝 어긋난 두 진동이 겹쳐 우웅우웅
    }
  };
  plate(f1, 1, o.n, seeded(seed)); if (o.pair > .05) plate(f1 * 1.115, o.pair, o.n / 2, seeded(seed + 77)); return out;
}
/* 때린 신호 x를 진동들에 통과시켜요. 다 잦아든 진동은 일찍 멈춰서 계산이 가벼워요 */
function ring(x, last, ms, sr, out) {
  const N = x.length, end = d => Math.min(N, last + Math.ceil(d * sr * 6)), z = ms.sort((a, b) => b[2] - a[2]); while (z.length % 4) z.push([1000, 0, z[z.length - 1][2]]);
  for (let q = 0; q < z.length; q += 4) { // 넷씩 묶어서 빠르게
    const c = z.slice(q, q + 4).map(([f, a, d]) => { const w = TAU * f / sr, R = Math.exp(-1 / (d * sr)); return [2 * R * Math.cos(w), R * R, a * Math.sin(w)]; }), e = end(z[q][2]);
    const [[a1, a2, ag], [b1, b2, bg], [c1, c2, cg], [d1, d2, dg]] = c; let p = 0, pp = 0, r = 0, rr = 0, s = 0, ss = 0, t = 0, tt = 0;
    for (let i = 0; i < e; i++) {
      const v = i < last ? x[i] : 0, y0 = ag * v + a1 * p - a2 * pp, y1 = bg * v + b1 * r - b2 * rr, y2 = cg * v + c1 * s - c2 * ss, y3 = dg * v + d1 * t - d2 * tt;
      pp = p; p = y0; rr = r; r = y1; ss = s; s = y2; tt = t; t = y3; out[i] += y0 + y1 + y2 + y3;
    }
  }
}
function strike(x, sr, t, g, tc, click, r) { // 쇠끼리 닿는 1~2ms. 짧고 단단해요
  const i0 = Math.round(t * sr), W = Math.max(2, tc * sr), n = Math.ceil(W), p = i => i < W ? Math.sin(Math.PI * i / W) ** 2 : 0; let s = 0;
  for (let i = 0; i <= n; i++) s += p(i + .5);
  for (let i = 0; i <= n && i0 + i < x.length; i++) x[i0 + i] += g * p(i + .5) / s;
  const m = Math.round(.0022 * sr); for (let i = 0; i < m && i0 + i < x.length; i++) x[i0 + i] += g * click * .09 * (r() * 2 - 1) * Math.exp(-i / (.0005 * sr));
  return Math.min(x.length, i0 + m);
}
/* 달구기 → 낮은 웅웅거림 빼기 → 첫 부딪힘 세우기 → 체육관 울림 → 귀에 들리는 크기 맞추기(loud: 가장 큰 50ms, dB) */
function finish(a, sr, drive, room, loud, tail, at = 0) {
  const n = a.length; let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(a[i])); if (!m) return a;
  const k = drive / m, h = Math.exp(-TAU * 190 / sr), i0 = Math.round(at * sr), punch = Math.exp(-1 / (.011 * sr)); let x1 = 0, y1 = 0, e = 0;
  for (let i = 0; i < n; i++) { const v = a[i] * k, u = v + .1 * v * v / (1 + v * v), x = u / Math.sqrt(1 + u * u); y1 = h * (y1 + x - x1); x1 = x; e = i === i0 ? 1 : e * punch; a[i] = y1 * (1 + 1.1 * e); }
  if (room) { // 벽에서 돌아오는 소리 몇 번. 되먹임이 있어 짧게 번져요
    const dry = a.slice(); for (const [ms, g] of [[7.3, .7], [13.7, -.6], [22.9, .45]]) { const d = Math.round(ms * sr / 1000), b = new Float32Array(n); let l = 0; for (let i = d; i < n; i++) { l += (dry[i - d] + .62 * b[i - d] - l) * .55; b[i] = l; a[i] += l * g * room * 1.6; } }
  }
  const w = Math.round(.05 * sr), c = 1 - Math.exp(-TAU * 500 / sr), sq = new Float32Array(n); let lp = 0, sum = 0, top = 0;
  for (let i = 0; i < n; i++) { lp += (a[i] - lp) * c; const v = a[i] - lp; sum += sq[i] = v * v; if (i >= w) sum -= sq[i - w]; if (sum > top) top = sum; }
  const g = Math.pow(10, loud / 20) / Math.sqrt(top / w), f = Math.round(sr * tail); for (let i = 0; i < n; i++) a[i] = gate(a[i] * g) * Math.min(1, (n - 1 - i) / f) ** 2; return a;
}
/* 꽂히는 소리: 쾅 + 곧바로 한두 번 더 덜그럭. 무거울수록 낮고 길고 빽빽하고, 옆 원판이 같이 떨려요 */
function hitWave(sr, seed = 0, kg = REF, ch = cur) {
  const c = CHARS[ch] || CHARS.B, h = heavy(kg), id = seed * 7919 + ch.charCodeAt(0) * 101, r = seeded(id), tau = c.tau * (.55 + .95 * h), f1 = base(kg) * c.pitch;
  const x = new Float32Array(Math.round(sr * Math.min(1.05, 0.1 + tau * 5.2))), out = new Float32Array(x.length);
  const ms = modes(f1, c, id + 1, { n: 13 + 11 * h, tau, pair: c.pair * (.15 + 1.05 * h), tilt: c.tilt + .28 * h * h }), low = ms.slice().sort((a, b) => a[0] - b[0]).slice(0, 8);
  const meet = t => { let b = t, v = -1e9; for (let q = -.004; q <= .004; q += .0001) { const s = low.reduce((z, [f, a]) => z + a * Math.cos(TAU * f * (t + q)), 0); if (s > v) { v = s; b = t + q; } } return b; }; // 다시 부딪힐 때 몸통 진동을 지우지 않고 밀어 주는 순간을 골라요
  let last = strike(x, sr, 0, 1, c.tc * (.8 + .6 * h), c.click, r), t = .026 + .02 * h + .008 * r(), g = c.bounce * (.55 + .75 * h);
  for (let i = 0; i < c.again; i++) { last = strike(x, sr, meet(t), g * (.85 + .3 * r()), c.tc, c.click, r); t += (.016 + .014 * h) * (.8 + .5 * r()); g *= .55; }
  ring(x, last, ms, sr, out);
  for (let i = 0; i < last; i++) out[i] += x[i] * .7;
  return finish(out, sr, c.drive * (.8 + .5 * h), c.room, -18.5 + 6 * h, .06);
}
/* 빠지는 소리: 쇠가 봉을 긁으며 떠는 짧은 그르릉(작은 부딪힘의 연속) → 봉 끝을 떠나는 챙 */
function slideWave(sr, seed = 0, kg = REF, ch = cur) {
  const c = CHARS[ch] || CHARS.B, h = heavy(kg), id = seed * 104729 + ch.charCodeAt(0) * 211 + 5, r = seeded(id), f1 = base(kg) * c.pitch, len = .13 + .05 * h, tau = c.tau * (.5 + .6 * h);
  const n = Math.round(sr * Math.min(.8, len + .05 + tau * 5)), x = new Float32Array(n), y = new Float32Array(n), out = new Float32Array(n); let t = .001, last = 0;
  while (t < len) { const p = t / len, g = (.45 + .6 * p) * (.35 + r()); last = strike(x, sr, t, g, c.tc * 1.2, .1, r); t += (1 / (120 + 170 * p)) * (.55 + .9 * r()) * (1 + .5 * h); }
  ring(x, last, modes(f1 * 1.25, c, id + 1, { n: 13, tau: .017 + .012 * h, pair: 0, tilt: .25 }), sr, out); // 봉에 닿아 있는 동안은 울림이 짧아요
  last = strike(y, sr, len + .006, 1, c.tc, c.click * .7, r); last = strike(y, sr, len + .032 + .014 * h, .3, c.tc, c.click * .5, r);
  ring(y, last, modes(f1 * 1.12, c, id + 2, { n: 16, tau, pair: .3 * h, tilt: c.tilt }), sr, out); // 떠나면서 자유롭게 울려요
  return finish(out, sr, c.drive * .7, c.room * .8, -23 + 4 * h, .05, len + .006);
}
/* 한 세트 끝: 망치로 쇠를 톡. 작고 짧고 뜨겁게 */
function doneWave(sr, seed = 0, ch = cur) {
  const c = CHARS[ch] || CHARS.B, id = seed * 6151 + ch.charCodeAt(0) * 307 + 9, r = seeded(id), x = new Float32Array(Math.round(sr * .42)), out = new Float32Array(x.length), last = strike(x, sr, 0, 1, 5e-5, .8, r);
  ring(x, last, modes(1180 * c.pitch, c, id + 1, { n: 10, tau: c.tau * .7, pair: .25, tilt: .1 }), sr, out); return finish(out, sr, c.drive, c.room, -25, .05);
}
const rate = (kg, x = .5) => base(kg) / base(REF) * (.982 + .036 * x); // 60kg을 1로 본 음높이
const near = kg => { const l = Math.log(clampKg(kg)); let b = 0; ANCHOR.forEach((a, i) => { if (Math.abs(Math.log(a) - l) < Math.abs(Math.log(ANCHOR[b]) - l)) b = i; }); return b; };
/* 실제로 울릴 모습: 어떤 소리를 어떤 속도와 크기로 */
function plan(kg, x = .5) { const i = near(kg); return { i, speed: base(kg) / base(ANCHOR[i]) * (.982 + .036 * x), gain: Math.pow(10, .3 * (heavy(kg) - heavy(ANCHOR[i]))) }; }
/* 잇달아 꽂히면 앞소리의 울림과 겹치는 만큼 조금 작게 */
const soft = gap => gap >= .16 ? 1 : .62 + .38 * Math.max(0, gap) / .16;
/* 겹쳐도 찌그러지지 않는 마지막 문: .7까지는 그대로, 그 위는 부드럽게 눌러 .97을 넘지 않아요. 늦어지지 않아요 */
const RANGE = 4; function gate(v) { const a = Math.abs(v); return a <= .7 ? v : Math.sign(v) * (.7 + .27 * Math.tanh((a - .7) / .27)); }
const curve = () => Float32Array.from({ length: 8193 }, (_, i) => gate((i / 4096 - 1) * RANGE));

let on = () => true, cur = 'B', ac = null, bus = null, last = -1, prev = -1, lastKg = REF, idle = 0, gen = 0, live = [];
const waves = {}, bufs = {};
const JOBS = ANCHOR.length * (KINDS + 1) + 1, order = [3, 2, 4, 5, 1, 6, 0]; // 자주 쓰는 무게부터
const made = (key, f) => waves[key] ||= f();
const hitKey = (i, k) => made(`${cur}h${i}${k}`, () => hitWave(SR, k, ANCHOR[i])) && `${cur}h${i}${k}`;
const slideKey = (i, k) => made(`${cur}s${i}${k}`, () => slideWave(SR, k, ANCHOR[i])) && `${cur}s${i}${k}`;
const doneKey = k => made(`${cur}d${k}`, () => doneWave(SR, k)) && `${cur}d${k}`;
function job(j) { const n = ANCHOR.length; if (j < n * KINDS) return hitKey(order[j % n], j / n | 0); j -= n * KINDS; return j < n ? slideKey(order[j], 0) : doneKey(0); }
/* 화면이 쉬는 틈에 하나씩 만들어 둬요. 아직 없는 소리는 필요할 때 그것만 바로 만들어요 */
function early(j = 0, g = gen) { if (j >= JOBS || g !== gen || typeof window === 'undefined') return; (window.requestIdleCallback || setTimeout)(() => { if (g !== gen) return; if (on()) job(j); early(j + 1, g); }); }
function buildAll() { for (let j = 0; j < JOBS; j++) job(j); }
function buffer(key) { if (bufs[key]) return bufs[key]; const a = waves[key], b = ac.createBuffer(1, a.length, SR); b.getChannelData(0).set(a); return bufs[key] = b; }
function character(k) { if (k && CHARS[k] && k !== cur) { cur = k; gen++; for (const o of [waves, bufs]) for (const q in o) if (q[0] !== k) delete o[q]; early(); } return cur; }
/* 첫 터치에 소리 장치를 켜요. 30초 동안 안 쓰면 쉬게 해요 */
function wake() {
  if (!on()) return;
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const pre = ac.createGain(), w = ac.createWaveShaper(); pre.gain.value = 1 / RANGE; w.curve = curve(); pre.connect(w).connect(ac.destination); bus = pre; }
    if (ac.state !== 'running') ac.resume().catch(() => { }); clearTimeout(idle); idle = setTimeout(sleep, IDLE);
  } catch { }
}
function sleep() { clearTimeout(idle); if (ac?.state === 'running') ac.suspend().catch(() => { }); }
function play(key, ms, speed, gain) { // ms 뒤에 귀에 들리게: 소리 장치가 늦는 만큼 먼저 보내요
  const lag = Math.min(.12, ac.outputLatency || ac.baseLatency || 0), t = ac.currentTime + Math.max(0, ms / 1000 - lag), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buffer(key); s.playbackRate.value = speed; g.gain.value = gain; s.connect(g).connect(bus);
  const v = { t, stop(at) { try { const e = Math.max(ac.currentTime, at || 0); g.gain.setTargetAtTime(0, e, .006); s.stop(e + .04); } catch { } } };
  s.onended = () => { live = live.filter(q => q !== v); g.disconnect(); }; live.push(v); while (live.length > VOICES) live.shift().stop(t); // 너무 많으면 가장 오래된 울림부터 접어요
  s.start(t); return v;
}
const ready = () => { if (!on()) return false; wake(); return ac?.state === 'running'; };
const pick = () => prev = prev < 0 ? Math.floor(Math.random() * KINDS) : (prev + 1) % KINDS;
function hit(kg, ms = 0) {
  if (!ready()) return null; const t = ac.currentTime + ms / 1000, gap = last < 0 ? 1 : Math.abs(t - last), p = plan(kg, Math.random()); last = t; lastKg = clampKg(kg);
  api.log.push(['hit', Math.round(performance.now() + ms), kg]); return play(hitKey(p.i, pick()), ms, p.speed, p.gain * soft(gap) * (.94 + .06 * Math.random()));
}
function slide(ms = 0, kg = lastKg) { // 무게를 안 알려 주면 마지막에 꽂은 무게로
  if (!ready()) return null; const p = plan(kg, Math.random()); api.log.push(['slide', Math.round(performance.now() + ms), kg]); return play(slideKey(p.i, 0), ms, p.speed * (.975 + .05 * Math.random()), p.gain);
}
function done(ms = 0) { if (!ready()) return null; api.log.push(['done', Math.round(performance.now() + ms)]); return play(doneKey(0), ms, .97 + .06 * Math.random(), 1); }
function init(f, ch) { on = f || on; if (CHARS[ch]) cur = ch; early(); for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, wake, { capture: true, passive: true }); document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); }); }
const api = { init, hit, slide, done, character, CHARS, hitWave, slideWave, doneWave, plan, rate, soft, gate, buildAll, ANCHOR, KINDS, get state() { return ac ? ac.state : 'none'; }, get voices() { return live.length; }, log: { a: [], push(x) { this.a.push(x); if (this.a.length > 60) this.a.shift(); } } };
if (typeof window !== 'undefined') window.GymClack = api; if (typeof module !== 'undefined') module.exports = api;
})();
