/* 바벨이 움직이는 모습. window.GymSnatch. 그림만 움직이고 저장은 하지 않아요. transform·opacity만, 휴대폰의 합성기가 돌려요(WAAPI).
   out = 운동 지우기(거치대에서 채어 올라가요) · next = 다 한 바벨이 채어 올라가 한 줄이 되고 다음 바벨이 거치대에 앉아요 ·
   hop = 원판을 빼 가벼워진 봉이 거치대에서 튀었다 앉아요 · flip = 한 줄 ↔ 크게. again = 도중에 다시 그려도 이어 가요 */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], CL = window.GymClack;
let day, box, fx, buzz = () => { };
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

// ── 도구
const E = { l: x => x, i: x => x * x, o: x => 1 - (1 - x) ** 2, io: x => x < .5 ? 2 * x * x : 1 - 2 * (1 - x) ** 2 };
const kf = (t, a) => { if (t <= a[0][0]) return a[0][1]; for (let i = 1; i < a.length; i++) if (t <= a[i][0]) { const [p, q] = [a[i - 1], a[i]]; return p[1] + (q[1] - p[1]) * E[q[2] || 'l']((t - p[0]) / (q[0] - p[0])); } return a[a.length - 1][1]; };
/* f(t ms) → 키프레임. 미리 뽑아 두면 화면이 바빠도 끊기지 않아요. at: 이미 지난 시간 */
let step = 8; function run(el, T, f, pseudoElement, at = 0) { if (!el || at >= T) return {}; const n = Math.ceil(T / step), k = []; for (let i = 0; i <= n; i++) k.push(f(T * i / n)); const a = el.animate(k, { duration: T, fill: 'both', pseudoElement }); if (at) a.currentTime = at; return a; }
const free = e => e.target.cancel(), tf = (x, y, r = 0) => `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${r.toFixed(3)}deg)`, num = (e, k) => parseFloat(e.style.getPropertyValue(k)) || 0;
const fade = (el, a, b) => run(el, b, t => ({ opacity: kf(t, [[a, 1], [b, 0]]) }));
/* [[언제, 얼마나]] → 진동 무늬 */
function beat(l) { const o = [0]; let t = 0; for (const [at, len] of l) { o.push(Math.max(0, Math.round(at - t)), len); t = at + len; } return o[1] === 0 ? o.slice(2) : o; }

// ── 지금 보이는 자리 (움직이는 중이면 움직이는 그 자리)
const rect = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
const NAME = '.exn h2,.mn', KG = '.kg,.mk', DOT = '.st[data-key],.pips i', BLOCK = '.sts,.wl,.fold', own = (s, x) => $$(s, x).filter(e => !e.closest('.was'));
const fs = e => parseFloat(getComputedStyle($('.nu,.bw', e) || e).fontSize) * (e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1), secs = () => $$('.ex', day);
/* 무게는 글자마다: 숫자와 kg의 크기 비가 한 줄과 큰 것에서 달라요 */
const bits = k => [...k.children].filter(e => !e.classList.contains('hs')).map(e => { const r = rect(e), c = getComputedStyle(e), z = e.offsetHeight ? r.h / e.offsetHeight : 1, pad = (parseFloat(c.paddingTop) - parseFloat(c.paddingBottom)) / 2; return { e, x: r.cx, y: r.cy + pad * z, pad, f: parseFloat(c.fontSize) * z }; });
const shot = () => Object.assign(new Map(secs().map(x => { const n = $(NAME, x), k = $(KG, x), min = x.classList.contains('min'); return [x.dataset.ex, { min, at: rect(x), n: { ...rect(n), f: fs(n) }, k: { ...rect(k), f: fs(k), b: bits(k) }, p: own(DOT, x).map(rect), pad: parseFloat(getComputedStyle(n).paddingTop), ...(min ? { row: $('button', x) } : { s: $$(BLOCK, x).map(rect) }) }]; })), { put: day.nextElementSibling?.offsetHeight ? rect(day.nextElementSibling).y : null });

// ── 옛 자리 → 새 자리
/* m = {T, q(t) 0→1, late(t) 늦게 나타나는 것, bar(t) 봉, y(t) 줄의 흔들림, hold 줄이 움직이기 시작하는 때, rack 옛 거치대의 자리, up 다 한 운동, land 그것이 한 줄이 되는 때, down 다음 바벨이 앉는 때} */
const ease = (() => { const c = (a, b, t) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3; return x => { let l = 0, h = 1; for (let i = 0; i < 18; i++) { const t = (l + h) / 2; c(.3, .25, t) < x ? l = t : h = t; } return c(.85, 1, l); }; })();
const OPEN = { T: 300, q: t => ease(t / 300), late: t => kf(t, [[120, 0], [300, 1]]), bar: t => kf(t, [[60, 0], [200, 1]]), hold: 0 }; // 줄을 눌러 크게 볼 때, 접을 때
/* 닫힘: a부터 점점 빨라져 b에 부딪고, 살짝 되튀어 멈춰요 */
const shutter = (a, b) => ({ T: b + 84, hold: a, q: t => kf(t, [[a, 0], [b, 1, 'i'], [b + 30, .982, 'o'], [b + 84, 1, 'io']]), late: t => kf(t, [[b - 20, 0], [b + 50, 1]]), bar: t => kf(t, [[a + (b - a) * .45, 0], [b - 20, 1]]) });
let live = null; // 지금 도는 flip 하나
function flip(was, m = OPEN, at = 0) {
  const list = secs(), move = (el, f, ps) => { run(el, m.T, f, ps, at).onfinish = free; }; live = { was, m, t0: performance.now() - at }; step = $$(DOT, day).length > 40 ? 16 : 8;
  const P = day.nextElementSibling, pd = P?.offsetHeight && was.put != null ? was.put - rect(P).y : 0; if (Math.abs(pd) > 1) move(P, t => ({ transform: `translateY(${(pd * (1 - m.q(t))).toFixed(2)}px)` })); // 목록 아래의 운동 넣기
  list.map(x => { // 먼저 다 재고, 그다음에 움직여요
    const a = was.get(x.dataset.ex), n = $(NAME, x), k = $(KG, x), min = x.classList.contains('min'); return a ? { x, a, min, n, k, S: rect(x), N: rect(n), Q: rect(k), B: bits(k), sn: a.n.f / fs(n), sk: a.k.f / fs(k), pad: parseFloat(getComputedStyle(n).paddingTop), dots: own(DOT, x).map(e => [e, rect(e)]), blocks: min ? [] : $$(BLOCK, x).map(e => [e, rect(e)]) } : { x };
  }).forEach(({ x, a, min, n, k, S, N, Q, B, sn, sk, pad, dots, blocks }) => {
    if (!a) return move(x, t => ({ opacity: m.q(t) })); const up = m.up === x.dataset.ex, down = m.down && !min && a.min, q = up ? m.rise : m.q;
    if (a.min === min && !(min && Math.abs(a.at.h - S.h) > 1)) {
      const d = a.at.y - S.y; if (Math.abs(d) > .5) move(x, t => ({ transform: `translateY(${(d * (1 - q(t))).toFixed(2)}px)` }));
      if (!min && a.s?.length === blocks.length) blocks.forEach(([e, r], i) => { const c = a.s[i].cy - a.at.y - r.cy + S.y; if (Math.abs(c) > 1) move(e, t => ({ transform: `translateY(${(c * (1 - q(t))).toFixed(2)}px)` })); }); return; // 다른 운동이 빠져 봉의 키가 달라졌어요
    }
    const swap = m.hold > 0 && a.row && !min; // 움직이기 전까지는 한 줄 모습 그대로
    const part = (el, dx, dy, s, o) => { el.style.transformOrigin = o; move(el, t => { const u = 1 - q(t); return { transform: `translate3d(${(dx * u).toFixed(2)}px,${(dy * u).toFixed(2)}px,0) scale(${1 + (s - 1) * u})`, opacity: swap && t < m.hold ? 0 : 1 }; }); };
    part(n, a.n.x - N.x, a.n.y + (a.pad - pad * sn) - N.y, sn, '0 0'); if (B.length === a.k.b.length) B.forEach((v, i) => { const o = a.k.b[i]; part(v.e, o.x - v.x, o.y - v.y, o.f / v.f, `50% calc(50% + ${v.pad}px)`); }); else part(k, a.k.r - Q.r, a.k.y - Q.y, sk, '100% 0');
    if (swap) { const p = document.createElement('span'); p.className = 'was min'; p.setAttribute('aria-hidden', 'true'); a.row.tabIndex = -1; plain(a.row); p.append(a.row); p.style.top = a.at.y - S.y + 'px'; p.style.setProperty('--rh', a.at.h + 'px'); x.append(p); run(p, m.hold + 16, t => ({ opacity: t < m.hold ? 1 : 1 - (t - m.hold) / 16 }), undefined, at).onfinish = () => p.remove(); if (at >= m.hold + 16) p.remove(); }
    if (up) return dots.forEach(([e]) => move(e, t => ({ opacity: t < m.land ? 0 : 1, transform: `scale(${kf(t, [[m.land, 1.16], [m.land + 100, 1, 'o']])})` }))); // 바벨 그림이 날아와 이 칸들이 돼요
    /* 다음 바벨: 줄에서 들려 거치대 위로 갔다가 뚝 내려앉아요 */
    const D = m.down, g = down ? t => kf(t, [[m.hold + 70, 0], [D - 72, 1, 'io']]) : q, high = down ? Math.min(24, Math.max(15, ...dots.map(([, r]) => (blocks[0][1].h - r.h) / 2))) : 0, J = down ? t => kf(t, [[m.hold, 0], [D - 72, -high, 'io'], [D, 0, 'i'], [D + 32, -high * .14, 'o'], [D + 64, 0, 'i']]) : () => 0;
    dots.forEach(([e, r], i) => { const f = a.p[i]; if (!f) return; const X = num(e, '--x'), low = !min && x.classList.contains('dbl') ? (r.h - f.h) / 2 : 0; /* 덤벨은 발밑이 기준점 */ move(e, t => { const u = 1 - g(t), z = { transform: `translate3d(${(X + (f.cx - r.cx) * u).toFixed(2)}px,${((f.cy - r.cy - low) * u + J(t)).toFixed(2)}px,0) scale(${1 + (f.w / r.w - 1) * u},${1 + (f.h / r.h - 1) * u})` }; if (swap) z.opacity = t < m.hold ? 0 : 1; return z; }); });
    if (min) return; const late = t => ({ opacity: m.late(t) });
    $$('.sts', x).forEach((s, i) => { const c = rect(s).cy, from = a.p.length ? a.p[0].cy - c : a.n.cy - c, db = x.classList.contains('dbl'), keep = db && m.rackDb && m.rack && !i ? m.rack.cy + m.rack.h / 2 - rect(s).y - rect(s).h : null; if (db) ['::before', '::after'].forEach(p => move(s, t => ({ opacity: keep == null ? m.bar(t) : 1, transform: `translateY(${((keep || 0) * (1 - m.q(t)) + (down ? kf(t, [[D, 0], [D + 14, 3, 'o'], [D + 56, 0, 'io']]) : 0)).toFixed(2)}px)` }), p)); else ['::before', '::after'].forEach(p => move(s, t => ({ opacity: m.bar(t), transform: `translateY(${(from * (1 - g(t)) + J(t)).toFixed(2)}px)` }), p));
      const d = m.rack && !i ? m.rack.cy - c : null; $$('.post,.cup', s).forEach(e => move(e, d == null ? late : t => ({ transform: `translateY(${((d + (e.className === 'cup' && m.rackDb !== x.classList.contains('dbl') ? (m.rackDb ? 1 : -1) * (s.offsetHeight / 2 - 10) : 0)) * (1 - m.q(t)) + (down && e.className === 'cup' ? kf(t, [[D, 0], [D + 14, 3, 'o'], [D + 56, 0, 'io']]) : 0)).toFixed(2)}px)` }))); });
    [$('.cv', x), $('.hs', x), $('.fold', x), ...$$('.wl', x)].forEach(e => e && move(e, late));
  });
}
/* 움직이는 도중에 다시 그렸으면 그 자리부터 이어 가요 */
function again(moved) { const t = performance.now(); if (!moved && live && t - live.t0 < live.m.T && !calm()) flip(live.was, live.m, t - live.t0); if (H && t - H.t0 < H.T) paint(); }

// ── 떠나는 그림: 화면 위의 다른 층. 손가락은 통과하고, 넘기면 함께 넘어가요
const plain = e => { [e, ...$$('*', e)].forEach(x => { Object.keys(x.dataset).forEach(k => delete x.dataset[k]); x.removeAttribute('aria-label'); if (x.tagName === 'BUTTON') x.tabIndex = -1; }); return e; };
function take(el, kg) { // 다시 그리기 전에 떠 둬요
  const g = el.cloneNode(true), at = rect(el), big = el.classList.contains('big'); $$('.was', g).forEach(x => x.remove()); plain(g); g.classList.remove('hold', 'busy'); g.classList.add('gh'); $$('.did', g).forEach(x => x.classList.remove('did')); $$('.next', g).forEach(x => { x.style.zIndex = 0; }); $$('.inc', g).forEach(x => x.remove());
  return { g, at, big, kg: Math.max(...kg.map(k => Math.abs(k) || 40), 1), vars: ['--rh', '--rk'].map(k => [k, day.style.getPropertyValue(k)]), airy: day.classList.contains('airy'), db: el.classList.contains('dbl'), rack: big && rect($('.sts', el)), stay: !!kg.length };
}
function lay(o, T) { const { g, at, vars } = o; fx.style.transform = ''; base = box.scrollTop; const f = rect(fx); vars.forEach(([k, v]) => v && g.style.setProperty(k, v)); g.classList.toggle('airy', o.airy); g.style.cssText += `;left:${at.x - f.x}px;top:${at.y - f.y}px;width:${at.w}px;height:${at.h}px`; fx.append(g); setTimeout(() => g.remove(), T); }
let base = 0;
/* 봉과 원판을 따로 떼어 놓아요. keep: 거치대를 다음 운동이 이어받지 않으면 여기서 옅어져요 */
/* 덤벨: 선반은 남고 덤벨만 하나씩 채어 올라가요. 다음도 덤벨이면 선반을 그대로 이어받아요 */
function parts(g, rack) {
  const db = g.classList.contains('dbl'); if (db && !$('.ex.big.dbl', day)) { g.classList.add('sh'); $$('.sts', g).forEach(s => ['::before', '::after'].forEach(p => run(s, 220, t => ({ opacity: kf(t, [[80, 1], [220, 0]]) }), p))); }
  if (rack) $$('.post,.cup', g).forEach(q => q.remove()); else $$('.post,.cup', g).forEach(q => fade(q, 80, 220)); fade($('.fold', g), 0, 50); $$('.wl', g).forEach(e => fade(e, 0, 50));
  return $$('.sts', g).map(s => { const bar = document.createElement('i'), col = document.createElement('i'); bar.className = 'gb'; col.className = 'gc'; s.prepend(bar, col); const p = $$('.st', s); return { db, s, bar, col, p, x: p.map(e => num(e, '--x')), w: p.map(e => num(e, '--w')), h: s.offsetHeight, W: s.offsetWidth, top: s.offsetTop }; });
}
const tilt = t => kf(t, [[0, 0], [60, .8, 'o'], [125, 3.2, 'io'], [215, -2.5, 'io'], [300, -4]]), DIP = 75, dip = t => 5 * E.o(Math.min(1, t / 60)), rattle = (i, t) => kf(t, [[75, 0], [108 + i * 4, 4 + i, 'o'], [140 + i * 5, -1, 'io'], [165 + i * 5, 0]]), spread = (i, t) => kf(t, [[60, 0], [110, i * 1.2, 'o'], [165, 0, 'io']]);
const grab = kg => { CL.at('hit', kg, 0, .4); CL.at('slide', kg, 70); };

/* 운동 지우기. 저장하고 다시 그린 뒤에 불러요: 큰 것은 살짝 앉았다가 통째로 채어 올라가고, 한 줄은 작은 바벨이 짧게 */
function out(o, was) {
  const { g, big, kg } = o; if (calm()) { CL.at('hit', 60, 0, .8); buzz(15); return; }
  const a = big ? 205 : 120, b = big ? 375 : 240, m = shutter(a, b), rack = big && !!$('.ex.big', day) && o.rack; lay(o, 640);
  if (big) {
    fade($('header', g), 60, 110); const G = .0125, Y = t => t < DIP ? dip(t) : 5 - G * (t - DIP) ** 2;
    parts(g, rack).forEach(({ db, bar, col, p, x, w, h, top }) => { const T = Math.min(620, DIP + Math.sqrt((o.at.y + top + h + 80) / G));
      if (db) return p.forEach((e, i) => { const q = i * 16, side = i % 2 ? 1 : -1; run(e, T + q, t => { const u = Math.max(0, t - q); return { transform: tf(x[i], u < 45 ? 3 * E.o(u / 45) : 3 - G * (u - 45) ** 2, kf(u, [[0, 0], [60, side * 1.5, 'io'], [300, -side * 7, 'o']])) }; }); }); const on = (cx, t) => Y(t) + Math.sin(tilt(t) * Math.PI / 180) * cx; if (!(T > 0)) return;
      run(bar, T, t => ({ transform: tf(0, Y(t), tilt(t)) })); run(col, T, t => ({ transform: tf(0, on(33, t), tilt(t)) })); p.forEach((e, i) => run(e, T, t => ({ transform: tf(x[i] + spread(i, t), on(x[i] + w[i] / 2, t) + rattle(i, t), tilt(t)) }))); });
    grab(kg); CL.at('kung', kg, b, 1); buzz(beat([[70, 14], [b, 28]]));
  } else {
    const p = $('.pips', g), bar = document.createElement('b'); bar.className = 'pb'; p.prepend(bar); fade($('.mn', g), 20, 120); fade($('.mk', g), 0, 70);
    run(p, 190, t => ({ transform: tf(0, t < 45 ? 3 * E.o(t / 45) : 3 - .0068 * (t - 45) ** 2, kf(t, [[0, 0], [45, 1.5], [90, 5, 'io'], [190, -7, 'io']])), opacity: kf(t, [[95, 1], [165, 0]]) })); run(bar, 16, t => ({ opacity: t / 16 }));
    CL.at('slide', 15, 40, .8); CL.at('kung', 10, b, .7); buzz(beat([[40, 8], [b, 14]]));
  }
  if (secs().length) flip(was, { ...m, rack, rackDb: o.db }); else run(day.firstElementChild, b, t => ({ opacity: kf(t, [[a, 0], [b, 1]]) })).onfinish = free;
}
/* 한 운동을 다 하면: 그 바벨이 채어 올라가며 작아져 제 줄의 칸이 되고, 다음 바벨이 거치대에 탁. 다음이 없으면 조용한 목록만 */
const LAND = 300, CLACK = 460;
function next(o, ex, was, kg2) {
  const to = secs().find(x => x.dataset.ex === ex), big = $('.ex.big', day); if (calm()) { if (big) CL.at('hit', kg2, 0, .8); return; }
  const pips = to ? $$('.pips i', to).map(rect) : [], rise = t => t < DIP ? 0 : Math.min(1, ((t - DIP) / (LAND - DIP)) ** 2); $('header', o.g).style.visibility = 'hidden'; lay(o, LAND + 34);
  const f = rect(o.g), end = pips.length ? { x: Math.min(...pips.map(r => r.x)) - 9, r: Math.max(...pips.map(r => r.r)) + 9, y: pips.reduce((s, r) => s + r.cy, 0) / pips.length } : null; let n = 0;
  if (end) parts(o.g, big).forEach(({ db, bar, col, p, x, w, h, W, top }) => {
    const C = f.y + top + h / 2, c = C, near = t => 1 - rise(t), R = t => tilt(t) * near(t), J = (cx, t) => (dip(t) + (db ? 0 : Math.sin(R(t) * Math.PI / 180) * cx)) * near(t);
    const to = (e, x0, wd, ht, r, extra, c = C) => run(e, LAND, t => { const u = rise(t), v = u ** .65; /* 먼저 작아져 무게 숫자를 비켜 가요 */ return { transform: `translate3d(${(x0 + (r.cx - f.x - wd / 2 - x0) * v + (extra ? spread(extra - 1, t) : 0)).toFixed(2)}px,${((r.cy - c) * u + J(x0 + wd / 2, t) + (extra ? rattle(extra - 1, t) * near(t) : 0)).toFixed(2)}px,0) rotate(${R(t).toFixed(3)}deg) scale(${1 + (r.w / wd - 1) * v},${1 + (r.h / ht - 1) * v})`, opacity: extra ? 1 : Math.min(1, (1 - u) * 4) }; });
    p.forEach((e, i) => { const r = pips[n++]; if (r) { const ht = num(e, '--h'); if (db) e.style.transformOrigin = '50% 50%'; to(e, x[i], w[i], ht, r, i + 1, db ? f.y + top + h - 10 - ht / 2 : C); fade($('.c', e), 70, 190); } });
    const L = -60, wd = W - 34 + 60; bar.style.cssText = `left:0;right:auto;width:${wd}px;transform-origin:50% 50%`; to(bar, L, wd, 20, { cx: (end.x + end.r) / 2, cy: end.y, w: end.r - end.x, h: 4 }); col.style.left = 0; run(col, LAND, t => { const u = rise(t), v = u ** .65; return { transform: `translate3d(${(26 + (end.x - f.x + 4 - 26) * v).toFixed(2)}px,${((end.y - c) * u + J(33, t)).toFixed(2)}px,0) rotate(${R(t).toFixed(3)}deg) scale(${1 - .8 * v})`, opacity: 1 - u * u }; });
  });
  grab(o.kg); if (big) { if (big.classList.contains('dbl')) { CL.at('kung', kg2, CLACK, .8); CL.at('hit', kg2, CLACK, .4); } else CL.at('hit', kg2, CLACK, 1); buzz(beat([[70, 14], [CLACK, 28]])); } else buzz(beat([[70, 14]]));
  const m = big ? { ...shutter(140, 320), T: CLACK + 84, rack: o.rack, rackDb: o.db, down: CLACK, late: t => kf(t, [[340, 0], [CLACK, 1]]), bar: t => kf(t, [[290, 0], [385, 1]]) } : { T: 420, hold: 0, q: t => kf(t, [[120, 0], [400, 1, 'io']]), late: OPEN.late, bar: OPEN.bar };
  flip(was, { ...m, up: end && ex, rise, land: LAND });
}

// ── 원판을 빼면 가벼워진 봉이 튀었다 앉아요. 빠르게 잇달아 빼도 지금 자리에서 이어지고, 쌓이지 않아요
let H = null; // {get → .sts, A 높이, k 빠르기, y0 r0 이어받은 자리, t0, T}
function at(h, t) { const { A, k } = h, v = t / k, d = kf(t, [[0, 1], [70, 0, 'o']]), q = A / 15; return { y: kf(v, [[0, 0], [90, -A, 'o'], [180, 0, 'i'], [235, -A / 3, 'o'], [290, 0, 'i']]) + h.y0 * d, r: kf(v, [[0, 0], [95, -3.4 * q, 'o'], [180, .7 * q, 'i'], [240, -q, 'o'], [300, .2 * q, 'i'], [335, 0]]) + h.r0 * d }; }
function paint() {
  const h = H, s = h.get(), t = performance.now() - h.t0; if (!s || calm()) return; const f = t => { const p = at(h, t); return { translate: `0 ${p.y.toFixed(2)}px`, rotate: `${p.r.toFixed(3)}deg` }; }, go = (e, ps) => { run(e, h.T, f, ps, t).onfinish = free; };
  if (s.closest('.dbl')) { step = 8; const L = $$('.st:not(.inc)', s); L.forEach((e, i) => { const q = (L.length - 1 - i) * 12, m = h.A * .28 * .8 ** (L.length - 1 - i); run(e, h.T, t => ({ rotate: `${kf(t - q, [[0, 0], [60, -m, 'o'], [150, m * .5, 'io'], [230, 0, 'io']]).toFixed(3)}deg`, translate: `0 ${kf(t - q, [[0, 0], [60, -m * .8, 'o'], [120, 0, 'i']]).toFixed(2)}px` }), undefined, t).onfinish = free; });
    ['::before', '::after'].forEach(p => run(s, h.T, t => ({ transform: `translateY(${kf(t, [[0, 2], [60, -h.A * .3, 'o'], [150, .8, 'io'], [230, 0, 'io']]).toFixed(2)}px)` }), p, t).onfinish = free); return; } // 한 개를 들어 올리면 눌렸던 선반이 살짝 올라와요
  step = 8; go(s, '::before'); go(s, '::after'); $$('.st:not(.inc)', s).forEach(e => go(e)); const b = 180 * h.k; run($('.cup', s), h.T, t => ({ translate: `0 ${kf(t, [[b, 0], [b + 15, h.A / 5, 'o'], [b + 55, 0, 'io']]).toFixed(2)}px` }), undefined, t).onfinish = free;
}
/* get: 그 봉(.sts), share: 뺀 원판이 전체에서 차지한 몫 0~1. 남은 원판이 이름과 숫자에 닿지 않을 만큼만 튀어요 */
function hop(get, share) { // 소리는 원판이 빠지는 것 하나뿐. 앉을 때는 진동만
  const s = get(); if (!s) return; const left = $$('.st:not(.inc)', s); let A = 15 * Math.min(1, share) ** .6; if (left.length) for (const e of left) A = Math.min(A, ((s.offsetHeight - num(e, '--h')) / 2 + 5) / (1 + .004 * (num(e, '--x') + num(e, '--w')))); A = Math.max(3, A);
  const now = performance.now(), key = s.closest('.ex')?.dataset.ex, old = H?.key === key && now - H.t0 < H.T ? at(H, now - H.t0) : { y: 0, r: 0 };
  const k = Math.max(.6, Math.sqrt(A / 15)); H = { get, key, A, k, y0: old.y, r0: old.r, t0: now, T: 335 * k }; if (calm()) { H = null; return buzz(12); }
  buzz(beat([[0, 12], [180 * k, left.length ? 6 : 16]])); paint();
}
function init(o) {
  day = o.day; box = o.box; buzz = o.buzz; fx = Object.assign(document.createElement('div'), { id: 'fx' }); fx.setAttribute('aria-hidden', 'true'); box.after(fx);
  box.addEventListener('scroll', () => { if (fx.firstChild) fx.style.transform = `translateY(${base - box.scrollTop}px)`; }, { passive: true });
}
/* 다른 날을 열면 떠나던 그림도 바로 치워요 */
const clear = () => { fx?.replaceChildren(); live = H = null; };
window.GymSnatch = { init, clear, shot, flip, again, take, out, next, hop, get busy() { return !!live && performance.now() - live.t0 < live.m.T; } };
})();
