/* 운동 그림. window.GymMotion   멈춘 그림(img/still/)이 먼저, 창에서는 그 자리에서 3D 몸이 움직여요 (move.js는 처음 쓸 때만 받아요)
   src(e) 그림 주소: 운동마다 한 장. 내가 만든 운동과 뺀 운동은 주로 쓰는 근육의 그림 '_근육.webp'
   thumb(e) 목록의 작은 그림 · side(muscles) 뒤쪽 근육이 더 많으면 true
   mount(box, e, {load, before, theme, calm}) → {live, pick(근육|null), theme(t), dispose()}
     load() 3D에 쓸 파일 받기, before() 다른 3D 몸 치우기(WebGL은 늘 하나), calm = 저절로 움직이지 않기.
     3D가 없는 운동은 서 있는 몸(ex/stand.js)이에요: 돌려 볼 수만 있어요. 못 받거나 WebGL이 없으면 멈춘 그림 그대로 */
(function () {
'use strict';
var MV = window.GymMoves || {}, D = window.GymData, OWN = {}, DIR = 'img/still/', STAND = [.95, 1.92, 2, 0, 0]; // STAND = 서 있는 몸의 담은 자리 (moves.js와 같은 뜻)
D.EXERCISES.forEach(function (e) { if (!e.off) OWN[e.id] = 1; });
var DG = location.hash === '#3d'; // 주소 끝에 #3d 를 붙여 열면 그림 자리에 휴대폰의 3D 상태가 글로 나와요 (app.js가 운동 창을 열어요)
var BACK = /^(traps|rhom|lats|erec|rota|delt_rear|tri|forearm_ext|glute|ham|calves)/;
function side(m) { var s = 0; for (var k in m) s += (BACK.test(k) ? 1 : -1) * m[k] * m[k]; return s > 0; }
function main(e) { var b = 'none', v = 0; for (var k in e.muscles) if (e.muscles[k] > v) { v = e.muscles[k]; b = k; } return b; }
function src(e) { return DIR + (OWN[e.id] ? e.id : '_' + main(e)) + '.webp'; }
function thumb(e) { return e ? '<img class="th" src="' + src(e) + '" width="64" height="64" loading="lazy" decoding="async" alt="">' : '<i class="th"></i>'; }
/* 멈춘 그림과 같은 자세가 되는 때 (move3d/src/sheets.py still과 같은 셈) */
function pose(m, h) { var u = h.hold ? .5 : .62, k = h.hold ? 0 : h.first === 'down' ? 2 : 0, T = m.len(), best = 0, bd = 9; for (var s = 0; s < T; s += .01) { var q = m.time(s), d = Math.abs(q.u - u) + (q.k !== k ? 5 : 0); if (d < bd - 1e-4) { bd = d; best = s; } } return best; }
function mount(box, e, o) {
  var has = MV[e.id], m = null, gone = false, on = false, slow = false, picked = null, T = 0;
  box.innerHTML = '<div class="mv"></div><img class="stl" alt="" decoding="async"><button class="pl" hidden></button><button class="slo" aria-pressed="false" hidden><span>느리게</span></button>';
  var img = box.querySelector('img'), mv = box.querySelector('.mv'), pl = box.querySelector('.pl'), sl = box.querySelector('.slo');
  img.src = src(e); box.setAttribute('role', 'group'); box.setAttribute('aria-label', e.name + (has ? ' 동작' : ' 쓰는 근육'));
  (function () { var c = has || STAND, h = box.clientHeight, k = h && h / Math.max(c[1], c[0] * h / box.clientWidth); if (k) img.style.cssText = 'width:' + (c[2] * k).toFixed(1) + 'px;height:' + (c[2] * k).toFixed(1) + 'px;transform:translate(-50%,-50%) translate(' + (c[3] * k).toFixed(1) + 'px,' + (c[4] * k).toFixed(1) + 'px)'; })(); // 3D의 몸과 같은 자리, 같은 크기
  function play(v) { on = v; m.play(v); pl.setAttribute('aria-label', v ? '멈추기' : '이어 보기'); pl.classList.toggle('on', !v); }
  pl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2.5v19L21 12z"/></svg>';
  pl.onclick = function () { play(!on); }; sl.onclick = function () { slow = !slow; m.slow(slow); sl.setAttribute('aria-pressed', slow); if (slow && !on) play(true); };
  mv.addEventListener('pointerdown', function (ev) { T = { x: ev.clientX, y: ev.clientY, t: ev.timeStamp, id: ev.pointerId }; });
  mv.addEventListener('pointerup', function (ev) { var t = T; T = 0; if (m && has && t && ev.pointerId === t.id && ev.timeStamp - t.t < 700 && Math.hypot(ev.clientX - t.x, ev.clientY - t.y) < 8) play(!on); });
  function stop() { if (DG && m) note(m.report() + '\n멈춘 그림'); me.live = false; img.hidden = false; pl.hidden = sl.hidden = true; if (m) { m.dispose(); m = null; } } // 몸이 안 그려지면 빈 무대 대신 멈춘 그림
  function note(t) { var p = box.querySelector('pre') || box.appendChild(document.createElement('pre')); p.style.cssText = 'position:absolute;inset:0;z-index:5;margin:0;padding:8px 12px;overflow:auto;font:12px/1.45 monospace;white-space:pre-wrap;word-break:break-all;color:#fff;background:#000c;user-select:text;-webkit-user-select:text'; p.textContent = t; }
  var me = {
    live: false, m: function () { return m; }, on: function () { return on; },
    pick: function (k) { picked = k; if (!me.live) return; var w = {}; if (k) w[k] = 1; m.heat(k ? w : e.muscles); if (k) m.face(BACK.test(k)); },
    theme: function (t) { o.theme = t; if (m) m.theme(t); },
    dispose: function () { if (gone) return; gone = true; me.live = false; if (m) m.dispose(); m = null; }
  };
  me.ready = Promise.resolve(o.load()).then(function () {
    if (gone) return; o.before(); m = window.Move3D.create(mv, { onFail: stop, fresh: DG, way: DG ? 'rich' : '' }); m.theme(o.theme); m.hold = true;
    return m.show(has ? e.id : 'stand', e.muscles).then(function (h) {
      if (gone || !h) return; if (has) { var y = m.yaw(), x = has[5] || 0; m.cam(y, null, { w: has[0], h: has[1], at: [h.at[0] + Math.cos(y) * x, h.at[1], h.at[2] - Math.sin(y) * x] }); } // 몸이 안 잘리게 담는 자리는 moves.js가 정해요
      if (!has && side(e.muscles)) m.cam(3.49); m.at(has ? pose(m, h) : .6); m.play(false);
      requestAnimationFrame(function () { if (gone) return; img.hidden = true; me.live = true; m.hold = false; if (has) { pl.hidden = sl.hidden = false; play(!o.calm); } else m.play(!o.calm); if (DG) { note(m.report()); setTimeout(function () { if (m) note(m.report()); }, 4000); } if (picked) me.pick(picked); });
    });
  }).catch(function (x) { console.warn('3D', x && x.message || x); if (DG && !gone) note('3D 실패: ' + (x && x.message || x) + (m ? '\n' + m.report() : '')); if (m) { m.dispose(); m = null; } });
  return me;
}
window.GymMotion = { src: src, thumb: thumb, side: side, mount: mount, STAND: STAND };
})();
