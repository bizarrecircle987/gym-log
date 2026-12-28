/* 운동 사이 쉬는 시간. 남은 초를 세지 않고 '끝나는 시각'을 적어 둬서, 화면을 옮기거나 다시 열어도 맞아요. window.GymTimer
   소리·진동은 이 화면이 켜져 있을 때만 믿을 수 있어요. (예약 알림 API는 Chrome이 그만뒀고, 숨은 화면의 타이머는 늦춰지거나 멈춰요) */
(function () {
'use strict';
var KEY = 'gym.rest', LATE = 5000, KEEP = 15 * 6e4;
var s = null, cfg = function () { return {}; }, paint = function () { }, tick = 0, ac = null, lock = null, asking = false, mem = null;
function num(v) { return typeof v === 'number' && isFinite(v); }
function read() {
  var o = mem; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
  if (!o || !num(o.end) || !num(o.start) || !num(o.len) || o.start > Date.now() + 6e4) return null;
  return { start: o.start, end: o.end, len: Math.max(1, o.len), hold: num(o.hold) ? o.hold : null, rang: o.rang === true, prev: num(o.prev) ? o.prev : null, ready: o.ready === true, ended: num(o.ended) ? o.ended : null, ids: Array.isArray(o.ids) ? o.ids : [] };
}
function write() { mem = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) { } }
function view() { // 화면이 그릴 것만
  if (!s) return null; var now = Date.now(), left = s.hold != null ? s.hold : s.end - now;
  return { phase: s.ended != null ? 'ended' : s.ready ? 'ready' : s.hold != null ? 'hold' : left > 0 ? 'run' : 'over', left: Math.max(0, Math.ceil(left / 1000)), frac: Math.max(0, Math.min(1, left / 1000 / s.len)), rested: Math.max(0, Math.round((now - s.start) / 1000)), prev: s.prev };
}
function start(len, ids) {
  if (!cfg().on) return; var now = Date.now(), prev = s ? Math.round((now - s.start) / 1000) : null;
  s = { start: now, end: now + len * 1000, len: len, hold: null, rang: false, prev: prev, ids: ids || [] }; write(); go();
}
/* 세트를 적은 뒤: 길이만 정해 두고 기다려요. 누르면(begin) 그때부터 재요 */
function ready(len, ids) {
  if (!cfg().on) return; var now = Date.now();
  s = { start: now, end: now + len * 1000, len: len, hold: len * 1000, rang: false, prev: !s ? null : s.ready ? s.prev : Math.round((now - s.start) / 1000), ready: true, ids: ids || [] }; write(); go();
}
/* 운동 시작: 쉬기를 끝내요. 잘못 눌렀으면 5분 안에 남은 만큼 이어서 쉴 수 있어요 */
function end() {
  if (!s || s.ready || s.ended != null) return; var now = Date.now(), left = s.hold != null ? s.hold : s.end - now;
  if (left < 1000) { s = null; } else { s.hold = left; s.ended = now; } write(); go();
}
function resume() { if (!s || s.ended == null) return; s.end = Date.now() + s.hold; s.hold = null; s.ended = null; write(); go(); }
function begin() { if (!s || !s.ready) return; var now = Date.now(); s.start = now; s.end = now + s.len * 1000; s.hold = null; s.ready = false; write(); go(); }
function add(d) {
  if (!s || s.ready || s.ended != null) return; var now = Date.now();
  if (s.hold != null) s.hold = Math.max(1000, s.hold + d * 1000); else s.end = Math.max(now, Math.max(s.end, now) + d * 1000);
  s.len = Math.max(s.len, Math.ceil((s.hold != null ? s.hold : s.end - now) / 1000)); if (d > 0) s.rang = false; write(); go();
}
function toggle() { if (!s || s.ready || s.ended != null) return; var now = Date.now(); if (s.hold != null) { s.end = now + s.hold; s.hold = null; } else if (s.end > now) s.hold = s.end - now; write(); go(); }
function stop() { s = null; write(); go(); }
function go() { clearInterval(tick); if (s) tick = setInterval(step, 250); step(); }
function step() {
  if (s && (s.ready && Date.now() - s.start > KEEP || s.ended != null && Date.now() - s.ended > 3e5)) { s = null; write(); clearInterval(tick); }
  if (s && s.hold == null) {
    var over = Date.now() - s.end;
    if (over > KEEP) { s = null; write(); clearInterval(tick); }
    else if (over >= 0 && !s.rang && !(document.hidden && over < 1200)) { var end = s.end, o = read(); if (o && o.end === end && o.rang) s.rang = true; else { s.rang = true; if (over < LATE) once(); write(); } } // 보이는 창이 먼저 울려요
  }
  awake(); paint(view());
}
/* 소리: 듣던 음악을 멈추지 않는 짧은 Web Audio 소리. 화면을 한 번이라도 눌러야 켜져요 */
function unlock() { if (!cfg().on || !cfg().sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { } }
function beep() {
  unlock(); if (!ac) return; var t = ac.currentTime + .02;
  [0, .22, .44].forEach(function (d, i) {
    [i < 2 ? 880 : 1318, i < 2 ? 1760 : 2637].forEach(function (f, k) {
      var o = ac.createOscillator(), g = ac.createGain(), l = i < 2 ? .16 : .5; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(k ? .12 : .5, t + d + .01); g.gain.exponentialRampToValueAtTime(.001, t + d + l);
      o.connect(g).connect(ac.destination); o.start(t + d); o.stop(t + d + l + .02);
    });
  });
}
function buzz() { try { if (navigator.vibrate) navigator.vibrate([250, 120, 250, 120, 500]); } catch (e) { } }
/* 창을 여러 개 열어 둬도 하나만 울려요. 자물쇠를 잡은 창만 울리고, 다른 창이 '울렸음'을 읽을 때까지 잡고 있어요 */
function once() {
  if (!navigator.locks) return ring();
  try { navigator.locks.request('gym-ring', { ifAvailable: true }, function (l) { if (!l) return; ring(); return new Promise(function (r) { setTimeout(r, 3000); }); }).catch(ring); } catch (e) { ring(); }
}
function ring() { var c = cfg(); if (c.sound) beep(); if (c.vib) buzz(); }
/* 쉬는 동안 화면 켜 두기 (끝나고 20초까지). 화면이 가려지면 저절로 풀려서, 돌아오면 다시 부탁해요 */
function awake() {
  var c = cfg(), want = !!(s && s.hold == null && Date.now() - s.end < 2e4 && c.on && c.awake && !document.hidden && navigator.wakeLock);
  if (!want) { if (lock) { var l = lock; lock = null; l.release().catch(function () { }); } return; }
  if (lock || asking) return; asking = true;
  navigator.wakeLock.request('screen').then(function (l) { asking = false; lock = l; l.addEventListener('release', function () { if (lock === l) lock = null; }); }, function () { setTimeout(function () { asking = false; }, 1e4); });
}
function sync() { s = cfg().on ? read() : null; go(); }
function init(o) {
  cfg = o.cfg; paint = o.paint; sync();
  addEventListener('pointerdown', unlock, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && s) go(); });
  addEventListener('storage', function (e) { if (e.key === KEY) sync(); });
}
window.GymTimer = { try: function (k) { if (k === 'sound') beep(); else buzz(); }, init: init, start: start, ready: ready, begin: begin, end: end, resume: resume, add: add, toggle: toggle, stop: stop, ring: ring, view: view, has: function (ids) { return !!s && ids.some(function (i) { return s.ids.indexOf(i) >= 0; }); }, get lock() { return lock; } };
})();
