/* 원판 소리. window.GymClack. 전부 진짜 녹음을 잘라 쓴 소리예요. 만들어 낸 소리는 없어요. 출처: snd/LICENSES.md
   Web Audio라서 듣던 음악을 멈추지 않고, 크기는 휴대폰의 미디어 볼륨을 따라가요.
   A.ogg: 꽂기(L M H V) · 빼기(l h) · 했어요(d). kung.ogg: 무게를 올릴 때 한 칸마다 작은 쿵(t), 손을 떼면 큰 쿵!(k) */
(() => {
'use strict';
const IDLE = 3e4, VOICES = 10, KINDS = 3, REF = 60, LOUD = 1.25;
const VOL = [.3, .6, 1, 1.35, 1.8]; // 설정의 세기 1~5. 3이 원래 크기
/* 이름: [시작, 길이] 초. L 가벼움 · M 중간 · H 무거움 · V 아주 무거움 */
const MAP = {"A":{"L0":[0.1,0.42],"L1":[0.55,0.42],"L2":[1.0,0.42],"M0":[1.45,0.55],"M1":[2.03,0.55],"M2":[2.61,0.55],"H0":[3.19,0.72],"H1":[3.94,0.72],"H2":[4.69,0.72],"V0":[5.44,0.9],"V1":[6.37,0.9],"V2":[7.3,0.9],"l0":[8.23,0.46],"l1":[8.72,0.46],"l2":[9.21,0.46],"h0":[9.7,0.6],"h1":[10.33,0.6],"h2":[10.96,0.6],"d0":[11.59,0.3]},"kung":{"kL0":[0.1,0.44],"kL1":[0.57,0.44],"kL2":[1.04,0.44],"kM0":[1.51,0.6],"kM1":[2.14,0.6],"kM2":[2.77,0.6],"kH0":[3.4,0.78],"kH1":[4.21,0.78],"kH2":[5.02,0.78],"kV0":[5.83,1.0],"kV1":[6.86,1.0],"kV2":[7.89,1.0],"tL0":[8.92,0.15],"tL1":[9.1,0.15],"tL2":[9.28,0.15],"tM0":[9.46,0.18],"tM1":[9.67,0.18],"tM2":[9.88,0.18],"tH0":[10.09,0.21],"tH1":[10.33,0.21],"tH2":[10.57,0.21],"tV0":[10.81,0.24],"tV1":[11.08,0.24],"tV2":[11.35,0.24]}};
const OF = {}; for (const f in MAP) for (const n in MAP[f]) OF[n] = f; // 어느 파일에 있는지
const HIT = [['L', 5], ['M', 20], ['H', 60], ['V', 140]], SLIDE = [['l', 10], ['h', 90]], ANCHOR = HIT.map(q => q[1]);
const clampKg = kg => Math.min(300, Math.max(1, Math.abs(+kg) || REF));
const near = (set, kg) => { const l = Math.log(clampKg(kg)); return set.reduce((a, b) => Math.abs(Math.log(b[1]) - l) < Math.abs(Math.log(a[1]) - l) ? b : a); };
const rate = (kg, x = .5, ref = REF) => Math.pow(clampKg(kg) / ref, -.07) * (.985 + .03 * x); // 묶음 안에서도 무거울수록 조금 낮게
function plan(kg, x = .5, set = HIT) { const [k, ref] = near(set, kg); return { i: k, speed: rate(kg, x, ref), gain: Math.min(1.12, Math.max(.88, Math.pow(clampKg(kg) / ref, .06))) }; }
/* 잇달아 꽂히면 앞소리의 울림과 겹치는 만큼 조금 작게 */
const soft = gap => gap >= .16 ? 1 : .66 + .34 * Math.max(0, gap) / .16;
/* 겹쳐도 찌그러지지 않는 마지막 문: .7까지는 그대로, 그 위는 부드럽게 눌러 .97을 넘지 않아요 */
const RANGE = 4; function gate(v) { const a = Math.abs(v); return a <= .7 ? v : Math.sign(v) * (.7 + .27 * Math.tanh((a - .7) / .27)); }
const curve = () => Float32Array.from({ length: 8193 }, (_, i) => gate((i / 4096 - 1) * RANGE));
const HERE = (typeof document !== 'undefined' && document.currentScript?.src || '').replace(/[^/]*\/[^/]*$/, 'snd/');

let on = () => true, vol = () => 3, ac = null, bus = null, last = -1, lastKg = REF, idle = 0, live = [];
const bufs = {}, wait = {}, prev = {};
/* 미리 내려받고 풀어 둬요. 첫 터치 전에도 돼요. 실패하면 다음에 다시 해요 */
const load = () => Promise.all(Object.keys(MAP).map(get)).then(a => a.every(Boolean));
function get(k) {
  if (bufs[k]) return Promise.resolve(true);
  return wait[k] ||= (async () => {
    try {
      const r = await fetch(`${HERE}${k}.ogg`); if (!r.ok) throw 0; const data = await r.arrayBuffer(), O = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      bufs[k] = await new O(1, 1, 48000).decodeAudioData(data); return true;
    } catch { return false; } finally { delete wait[k]; }
  })();
}
/* 첫 터치에 소리 장치를 켜요. 30초 동안 안 쓰면 쉬게 해요 */
function wake() {
  if (!on()) return;
  try {
    if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); const pre = ac.createGain(), w = ac.createWaveShaper(); pre.gain.value = LOUD / RANGE; w.curve = curve(); pre.connect(w).connect(ac.destination); bus = pre; }
    if (ac.state !== 'running') ac.resume().catch(() => { }); clearTimeout(idle); idle = setTimeout(sleep, IDLE); if (!full()) load();
  } catch { }
}
const full = () => Object.keys(MAP).every(k => bufs[k]);
function sleep() { clearTimeout(idle); if (ac?.state === 'running') ac.suspend().catch(() => { }); }
function play(name, ms, speed, gain) { // ms 뒤에 귀에 들리게: 소리 장치가 늦는 만큼 먼저 보내요
  bus.gain.value = LOUD * (VOL[vol() - 1] || 1) / RANGE;
  const lag = Math.min(.12, ac.outputLatency || ac.baseLatency || 0), t = ac.currentTime + Math.max(0, ms / 1000 - lag), s = ac.createBufferSource(), g = ac.createGain(), f = OF[name], [at, len] = MAP[f][name];
  s.buffer = bufs[f]; s.playbackRate.value = speed; g.gain.value = gain; s.connect(g).connect(bus);
  const v = { t, name, stop(q) { try { const e = Math.max(ac.currentTime, q || 0); g.gain.setTargetAtTime(0, e, .006); s.stop(e + .04); } catch { } } };
  s.onended = () => { live = live.filter(q => q !== v); g.disconnect(); }; live.push(v); while (live.length > VOICES) live.shift().stop(t); // 너무 많으면 가장 오래된 울림부터 접어요
  s.start(t, at, len); return v;
}
const ready = (f = 'A') => { if (!on()) return false; wake(); return ac?.state === 'running' && !!bufs[f]; };
const pick = k => k + (prev[k] = prev[k] === undefined ? Math.floor(Math.random() * KINDS) : (prev[k] + 1 + Math.floor(Math.random() * (KINDS - 1))) % KINDS); // 같은 녹음이 잇달아 나오지 않아요
function hit(kg, ms = 0) {
  if (!ready()) return null; const t = ac.currentTime + ms / 1000, gap = last < 0 ? 1 : Math.abs(t - last), p = plan(kg, Math.random()); last = t; lastKg = clampKg(kg);
  api.log.push(['hit', Math.round(performance.now() + ms), kg]); return play(pick(p.i), ms, p.speed, p.gain * soft(gap) * (.93 + .07 * Math.random()));
}
function slide(ms = 0, kg = lastKg) { // 무게를 안 알려 주면 마지막에 꽂은 무게로
  if (!ready()) return null; const p = plan(kg, Math.random(), SLIDE); api.log.push(['slide', Math.round(performance.now() + ms), kg]); return play(pick(p.i), ms, p.speed, p.gain);
}
function done(ms = 0) { if (!ready()) return null; api.log.push(['done', Math.round(performance.now() + ms)]); return play('d0', ms, .97 + .06 * Math.random(), 1); }
/* 무게 바꾸기. 한 칸마다 짧고 작게: 앞 칸의 울림은 접어서 빨리 바꿔도 뭉치지 않아요. 얼마나 자주 부를지는 앱이 정해요 */
let tick = null; const hush = () => { tick?.stop(); tick = null; }, STEP = HIT.map(([k, r]) => ['t' + k, r]), BIG = HIT.map(([k, r]) => ['k' + k, r]);
function step(kg, up) {
  if (!ready(up ? 'kung' : 'A')) return null; hush(); const p = plan(kg, Math.random(), up ? STEP : SLIDE); api.log.push([up ? 'up' : 'down', Math.round(performance.now()), kg]);
  return tick = play(pick(p.i), 0, p.speed * (.98 + .04 * Math.random()), p.gain * (up ? .85 + .15 * Math.random() : .3 + .06 * Math.random()));
}
/* 손을 떼면 바뀐 무게로 한 번. 올렸으면 쿵!, 내렸으면 살짝 빠지는 소리. 첫 손짓이라 소리 장치가 막 켜지는 중이면 조금 기다려요 */
function drop(kg, up, t0 = performance.now()) {
  if (!ready(up ? 'kung' : 'A')) { if (on() && ac && bufs.kung && ac.state !== 'running' && performance.now() - t0 < 250) setTimeout(() => drop(kg, up, t0), 30); return null; }
  hush(); const p = plan(kg, Math.random(), up ? BIG : SLIDE); api.log.push([up ? 'kung' : 'off', Math.round(performance.now()), kg]); return play(pick(p.i), 0, p.speed, p.gain * (up ? 1 : .55));
}
/* 바벨이 떠나고 앉는 소리(snatch.js): ms 뒤에, g 크기로. kind = hit 꽂힘·부딪힘 | slide 쇠 빠짐 | kung 큰 쿵 */
function at(kind, kg, ms = 0, g = 1) { const big = kind === 'kung'; if (!ready(big ? 'kung' : 'A')) return null; const p = plan(kg, Math.random(), big ? BIG : kind === 'slide' ? SLIDE : HIT); api.log.push([kind, Math.round(performance.now() + ms), kg]); return play(pick(p.i), ms, p.speed, p.gain * g); }
function init(f, v) { on = f || on; vol = v || vol; if (on()) load(); for (const k of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, wake, { capture: true, passive: true }); document.addEventListener('visibilitychange', () => { if (document.hidden) sleep(); }); }
const api = { init, at, hit, slide, done, step, drop, load, MAP, plan, rate, soft, gate, ANCHOR, KINDS, VOL, get loaded() { return full(); }, get state() { return ac ? ac.state : 'none'; }, get voices() { return live.length; }, log: { a: [], push(x) { this.a.push(x); if (this.a.length > 60) this.a.shift(); } } };
if (typeof window !== 'undefined') window.GymClack = api; if (typeof module !== 'undefined') module.exports = api;
})();
