/* 운동 사이 쉬는 시간. 남은 초를 세지 않고 '끝나는 시각'을 적어 둬서, 화면을 옮기거나 다시 열어도 맞아요. window.GymTimer
   보고 있으면 이 화면이 울리고, 가려져 있으면 sw.js가 휴대폰 알림을 띄워요(허락했을 때만). 끝나는 시각은 sw.js에도 맡겨 둬요.
   그래도 약속은 못 해요: 안드로이드는 뒤로 간 Chrome을 10초쯤 뒤부터 통째로 멈출 수 있고, 예약 알림 API는 Chrome이 그만뒀어요.
   '화면이 꺼져도 울리기'(keep)는 아주 조용한 소리를 틀어 Chrome이 멈추지 않게 부탁해요. 대신 듣던 음악이 멈출 수 있어서 처음엔 꺼 둬요. */
(function () {
'use strict';
var KEY = 'gymlite.rest', LATE = 5000, KEEP = 15 * 6e4, BACK = 6e4;
var VOL = [.3, .6, 1, 1.25, 1.55], vol = function () { return 3; }, out = null; // 설정의 알람 세기 1~5. 3이 원래 크기
var s = null, cfg = function () { return {}; }, paint = function () { }, tick = 0, ac = null, lock = null, asking = false, mem = null, label = function () { return {}; }, act = function () { }, armed = '', sent = 0, looking = false, hum = null, humFor = 0, hush = false;
function num(v) { return typeof v === 'number' && isFinite(v); }
function read() {
  var o = mem; try { o = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
  if (!o || !num(o.end) || !num(o.start) || !num(o.len) || o.start > Date.now() + 6e4) return null;
  return { start: o.start, end: o.end, len: Math.max(1, o.len), hold: num(o.hold) ? o.hold : null, rang: o.rang === true, prev: num(o.prev) ? o.prev : null, ready: o.ready === true, ended: num(o.ended) ? o.ended : null, ids: Array.isArray(o.ids) ? o.ids : [] };
}
function write() { mem = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) { } }
function view() { // 화면이 그릴 것만
  if (!s) return null; var now = Date.now(), left = s.hold != null ? s.hold : s.end - now;
  return { phase: s.ended != null ? 'ended' : s.ready ? 'ready' : s.hold != null ? 'hold' : left > 0 ? 'run' : 'over', left: Math.max(0, Math.ceil(left / 1000)), frac: Math.max(0, Math.min(1, left / 1000 / s.len)), rested: Math.max(0, Math.round((now - s.start) / 1000)), prev: s.prev, since: Math.max(0, Math.round((now - (s.ended != null ? s.ended : s.ready ? s.start : s.end)) / 1000)) }; // since: 이 상태가 된 지 몇 초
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
/* 운동 시작: 쉬기를 끝내요. 잘못 눌렀으면 1분 안에 남은 만큼 이어서 쉴 수 있어요 */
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
  if (s && (s.ready && Date.now() - s.start > KEEP || s.ended != null && Date.now() - s.ended > BACK)) { s = null; write(); clearInterval(tick); }
  if (s && s.hold == null) {
    var over = Date.now() - s.end;
    if (over > KEEP) { s = null; write(); clearInterval(tick); }
    else if (over >= 0 && !s.rang && !looking && !hush && !(document.hidden && over < 1200)) { var end = s.end, o = read(); if (o && o.end === end && o.rang) s.rang = true; else { s.rang = true; if (document.hidden && can()) { sent = end; post(card()); } else if (over < LATE) once(); write(); } } // 보이는 창이 먼저 울려요
  }
  arm(); keep(); awake(); paint(view());
}
/* 휴대폰 알림. 띄우고 치우는 일은 sw.js 한 곳에서만 해요 (창이 여럿이어도 하나, 보는 창이 있으면 안 띄움) */
function able() { return !!(window.GYM_SOLO && window.Notification && navigator.serviceWorker && isSecureContext && window.top === window); }
function can() { return able() && Notification.permission === 'granted' && cfg().note !== false; }
/* 원래 앱의 워커(/gym-log/)가 이 주소도 품어서 serviceWorker.ready·controller는 그쪽 것일 수 있어요. register()가 돌려준 내 등록만 쓰고, 내 워커의 말만 들어요 */
var SW = new URL('sw.js', location.href).href, gotReg = null, own = new Promise(function (f) { gotReg = f; }).then(function (r) {
  return new Promise(function (f) { function see() { if (r.active) return f(r); var w = r.installing || r.waiting; if (w) w.addEventListener('statechange', see); } r.addEventListener('updatefound', see); see(); });
});
function post(m) { if (able() && !hush) own.then(function (r) { if (r.active) r.active.postMessage(m); }).catch(function () { }); }
function card() { var c = cfg(), l = label() || {}; return { rest: 'arm', end: s.end, body: l.body || '', vib: c.vib !== false, mute: c.sound === false && c.vib === false, keep: !!(hum && !hum.paused) }; }
/* 끝나는 시각이나 다음 세트가 바뀌면 다시 맡겨요. 서비스 워커는 한 번에 5분까지만 일해서 1분마다 새로 맡겨요 */
function arm() {
  var k = '', now = Date.now(), m;
  if (s && s.hold == null && can()) { if (s.end <= now) return; m = card(); k = JSON.stringify(m) + Math.floor((now - s.start) / 6e4); }
  if (hush || k === armed) return; armed = k; post(k ? m : { rest: 'off' });
}
/* 돌아왔을 때: 알림이 이미 울렸으면 또 울리지 않고, 남은 알림은 치워요 */
function back() {
  if (!able()) return go(); looking = true; go(); var done = false, end = s && s.end;
  function fin(rang) { if (done) return; done = true; looking = false; if (rang && s && s.end === end) { s.rang = true; write(); } go(); }
  setTimeout(fin, 600);
  own.then(function (r) { return r.getNotifications({ tag: 'gymlite-rest' }); }).then(function (l) { l.forEach(function (n) { n.close(); }); fin(l.some(function (n) { return n.data && n.data.end === end; })); }).catch(function () { fin(); });
}
function heard(e) { // sw.js가 보낸 말
  if (e.source && e.source.scriptURL && e.source.scriptURL !== SW) return; var m = e.data || {};
  if (m.rest === 'self') { if (s && sent === m.end && s.end === m.end) { sent = 0; if (Date.now() - m.end < LATE) once(); } } // 알림 대신 이 화면이 울려요
  else if (m.rest === 'more') more(m.from, m.end); else if (m.rest === 'start' || m.rest === 'open') { if (m.rest === 'start' && s && s.end === m.from) end(); act(); }
}
function more(from, to) { if (!s || s.end !== from || s.hold != null) return; s.end = to; s.len = Math.max(1, Math.min(s.len, Math.ceil((to - Date.now()) / 1000))); s.rang = false; write(); go(); }
/* 화면이 꺼져도 울리기: 쉬는 동안만 거의 들리지 않는 소리. 다른 앱이 소리를 가져가면 그대로 양보하고 다시 뺏지 않아요 */
function tone() { // 12초, 40Hz, 최대 크기의 0.2%
  var r = 8000, n = r * 12, b = new DataView(new ArrayBuffer(44 + n * 2)), t = function (o, x) { for (var i = 0; i < 4; i++) b.setUint8(o + i, x.charCodeAt(i)); };
  t(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); t(8, 'WAVE'); t(12, 'fmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, r, true); b.setUint32(28, r * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, n * 2, true);
  for (var i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * 40 * i / r) * 66), true);
  return URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
}
function keep() {
  var c = cfg(), want = !!(window.GYM_SOLO && c.on && c.keep && s && s.hold == null && Date.now() - s.end < 3e4);
  if (!want) { humFor = 0; if (hum && !hum.paused) { hum.pause(); try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch (e) { } } return; }
  if (humFor === s.start) return; humFor = s.start; // 한 번 쉴 때 한 번만 틀어요
  try {
    if (!hum) { hum = new Audio(tone()); hum.loop = true; }
    if (navigator.mediaSession) navigator.mediaSession.metadata = new MediaMetadata({ title: '쉬는 중', artist: '운동 기록' });
    hum.play().catch(function () { });
  } catch (e) { }
}
/* 소리: 듣던 음악을 멈추지 않는 짧은 Web Audio 소리. 화면을 한 번이라도 눌러야 켜져요 */
function unlock() { if (!cfg().on || !cfg().sound) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { } }
function beep() {
  unlock(); if (!ac) return; var t = ac.currentTime + .02;
  if (out) out.gain.setTargetAtTime(0, ac.currentTime, .01); // 앞 소리는 접어요: 겹쳐서 깨지지 않게
  out = ac.createGain(); out.gain.value = VOL[vol() - 1] || 1; out.connect(ac.destination);
  [0, .22, .44].forEach(function (d, i) {
    [i < 2 ? 880 : 1318, i < 2 ? 1760 : 2637].forEach(function (f, k) {
      var o = ac.createOscillator(), g = ac.createGain(), l = i < 2 ? .16 : .5; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(k ? .12 : .5, t + d + .01); g.gain.exponentialRampToValueAtTime(.001, t + d + l);
      o.connect(g).connect(out); o.start(t + d); o.stop(t + d + l + .02);
    });
  });
}
function buzz() { try { if (navigator.vibrate) navigator.vibrate([250, 120, 250, 120, 500]); } catch (e) { } }
/* 창을 여러 개 열어 둬도 하나만 울려요. 자물쇠를 잡은 창만 울리고, 다른 창이 '울렸음'을 읽을 때까지 잡고 있어요 */
function once() {
  if (!navigator.locks) return ring();
  try { navigator.locks.request('gymlite-ring', { ifAvailable: true }, function (l) { if (!l) return; ring(); return new Promise(function (r) { setTimeout(r, 3000); }); }).catch(ring); } catch (e) { ring(); }
}
function ring() { var c = cfg(); if (c.sound) beep(); if (c.vib) buzz(); }
/* 쉬는 동안 화면 켜 두기 (끝나고 20초까지). 화면이 가려지면 저절로 풀려서, 돌아오면 다시 부탁해요 */
function awake() {
  var c = cfg(), want = !!(s && s.hold == null && Date.now() - s.end < 2e4 && c.on && c.awake && !document.hidden && navigator.wakeLock);
  if (!want) { if (lock) { var l = lock; lock = null; l.release().catch(function () { }); } return; }
  if (lock || asking) return; asking = true;
  navigator.wakeLock.request('screen').then(function (l) { asking = false; lock = l; l.addEventListener('release', function () { if (lock === l) lock = null; }); }, function () { setTimeout(function () { asking = false; }, 1e4); });
}
/* 화면을 새로 연 뒤에는 한 번 눌러야 소리를 틀 수 있어요 */
function touch() { unlock(); if (hum && hum.paused && humFor && !hum.currentTime) hum.play().catch(function () { }); }
function sync() { s = cfg().on ? read() : null; go(); }
function init(o) {
  cfg = o.cfg; vol = o.vol || vol; paint = o.paint; label = o.label || label; act = o.open || act;
  s = cfg().on ? read() : null; var h = /^#rest-(start|more)-(\d+)$/.exec(location.hash); // 닫혀 있던 앱을 알림에서 열었을 때
  if (h) { history.replaceState(null, '', location.pathname + location.search); if (h[1] === 'start') { if (s && s.end === +h[2]) end(); } else more(+h[2], Date.now() + 3e4); }
  if (document.hidden) go(); else back();
  if (able()) { navigator.serviceWorker.addEventListener('message', heard); navigator.serviceWorker.startMessages(); }
  addEventListener('pointerdown', touch, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) back(); else if (s) step(); });
  addEventListener('storage', function (e) { if (e.key === KEY) sync(); });
}
window.GymTimer = { get able() { return able(); }, quiet: function (on) { hush = on; armed = '-'; if (!on) go(); }, try: function (k) { if (k === 'sound') beep(); else buzz(); }, init: init, reg: function (r) { gotReg(r); }, start: start, ready: ready, begin: begin, end: end, resume: resume, add: add, toggle: toggle, stop: stop, ring: ring, view: view, has: function (ids) { return !!s && ids.some(function (i) { return s.ids.indexOf(i) >= 0; }); }, get lock() { return lock; } };
})();
