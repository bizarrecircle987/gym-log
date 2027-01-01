/* 지하 헬스장에서도 열리게 앱 파일을 통째로 담아 둬요. 운동 기록은 여기 담지 않아요.
   파일을 고친 뒤에는 `node tools/stamp.js`로 VERSION과 FILES를 새로 써 주세요. */
const VERSION = 'b2f3f6df6240';
const PICS = '8814826b';
const FILES = ["./","css/app.css","fonts/anton.woff2","fonts/black-han-sans.woff2","fonts/noto-sans-kr-500.woff2","fonts/noto-sans-kr-800.woff2","icons/bell.webp","icons/cast.webp","icons/icon-192.png","icons/icon-512.png","icons/maskable-192.png","icons/maskable-512.png","img/exercises/thumb/abduction.webp","img/exercises/thumb/adduction.webp","img/exercises/thumb/arm_pulldown.webp","img/exercises/thumb/arnold_press.webp","img/exercises/thumb/assisted_pullup.webp","img/exercises/thumb/back_extension.webp","img/exercises/thumb/barbell_curl.webp","img/exercises/thumb/barbell_row.webp","img/exercises/thumb/belt_squat.webp","img/exercises/thumb/bench_dips.webp","img/exercises/thumb/bench_press.webp","img/exercises/thumb/bodyweight_lunge.webp","img/exercises/thumb/bodyweight_squat.webp","img/exercises/thumb/bulgarian_split_squat.webp","img/exercises/thumb/cable_crunch.webp","img/exercises/thumb/cable_curl.webp","img/exercises/thumb/cable_fly.webp","img/exercises/thumb/cable_kickback.webp","img/exercises/thumb/cable_pushdown.webp","img/exercises/thumb/chest_press.webp","img/exercises/thumb/chinup.webp","img/exercises/thumb/close_grip_bench.webp","img/exercises/thumb/close_grip_pulldown.webp","img/exercises/thumb/concentration_curl.webp","img/exercises/thumb/crunch.webp","img/exercises/thumb/cycling.webp","img/exercises/thumb/db_bench_press.webp","img/exercises/thumb/db_curl.webp","img/exercises/thumb/db_pullover.webp","img/exercises/thumb/db_row.webp","img/exercises/thumb/db_shoulder_press.webp","img/exercises/thumb/dead_bug.webp","img/exercises/thumb/dead_hang.webp","img/exercises/thumb/decline_bench_press.webp","img/exercises/thumb/decline_db_press.webp","img/exercises/thumb/decline_machine_press.webp","img/exercises/thumb/diamond_pushup.webp","img/exercises/thumb/dips.webp","img/exercises/thumb/dragon_flag.webp","img/exercises/thumb/elliptical.webp","img/exercises/thumb/face_pull.webp","img/exercises/thumb/farmers_walk.webp","img/exercises/thumb/front_raise.webp","img/exercises/thumb/front_squat.webp","img/exercises/thumb/glute_bridge.webp","img/exercises/thumb/goblet_squat.webp","img/exercises/thumb/good_morning.webp","img/exercises/thumb/hack_squat.webp","img/exercises/thumb/hammer_curl.webp","img/exercises/thumb/handstand_pushup.webp","img/exercises/thumb/hanging_leg_raise.webp","img/exercises/thumb/hip_thrust.webp","img/exercises/thumb/hollow_hold.webp","img/exercises/thumb/incline_bench_press.webp","img/exercises/thumb/incline_db_curl.webp","img/exercises/thumb/incline_db_fly.webp","img/exercises/thumb/incline_db_press.webp","img/exercises/thumb/incline_machine_press.webp","img/exercises/thumb/incline_walk.webp","img/exercises/thumb/inverted_row.webp","img/exercises/thumb/landmine_press.webp","img/exercises/thumb/lat_pulldown.webp","img/exercises/thumb/lateral_raise.webp","img/exercises/thumb/leg_curl.webp","img/exercises/thumb/leg_extension.webp","img/exercises/thumb/leg_press.webp","img/exercises/thumb/leg_press_calf_raise.webp","img/exercises/thumb/leg_raise.webp","img/exercises/thumb/low_cable_fly.webp","img/exercises/thumb/lunge.webp","img/exercises/thumb/machine_lateral_raise.webp","img/exercises/thumb/machine_row.webp","img/exercises/thumb/machine_shoulder_press.webp","img/exercises/thumb/meadows_row.webp","img/exercises/thumb/nordic_curl.webp","img/exercises/thumb/one_arm_pushdown.webp","img/exercises/thumb/overhead_press.webp","img/exercises/thumb/overhead_triceps_ext.webp","img/exercises/thumb/pec_deck.webp","img/exercises/thumb/plank.webp","img/exercises/thumb/preacher_curl.webp","img/exercises/thumb/pullup.webp","img/exercises/thumb/pushup.webp","img/exercises/thumb/rack_pull.webp","img/exercises/thumb/rear_delt_raise.webp","img/exercises/thumb/reverse_curl.webp","img/exercises/thumb/rowing.webp","img/exercises/thumb/running.webp","img/exercises/thumb/russian_twist.webp","img/exercises/thumb/seated_cable_row.webp","img/exercises/thumb/seated_calf_raise.webp","img/exercises/thumb/seated_leg_curl.webp","img/exercises/thumb/shrug.webp","img/exercises/thumb/side_bend.webp","img/exercises/thumb/side_plank.webp","img/exercises/thumb/single_leg_rdl.webp","img/exercises/thumb/sissy_squat.webp","img/exercises/thumb/situp.webp","img/exercises/thumb/skull_crusher.webp","img/exercises/thumb/smith_bench_press.webp","img/exercises/thumb/smith_incline_press.webp","img/exercises/thumb/smith_squat.webp","img/exercises/thumb/spider_curl.webp","img/exercises/thumb/squat.webp","img/exercises/thumb/stairmaster.webp","img/exercises/thumb/standing_calf_raise.webp","img/exercises/thumb/step_up.webp","img/exercises/thumb/stiff_leg_deadlift.webp","img/exercises/thumb/sumo_deadlift.webp","img/exercises/thumb/sumo_squat.webp","img/exercises/thumb/superman.webp","img/exercises/thumb/tbar_row.webp","img/exercises/thumb/trapbar_deadlift.webp","img/exercises/thumb/triceps_kickback.webp","img/exercises/thumb/triceps_machine.webp","img/exercises/thumb/upright_row.webp","img/exercises/thumb/walking.webp","img/exercises/thumb/wall_sit.webp","img/exercises/thumb/wood_chop.webp","js/app.js","js/art.js","js/bar.js","js/body3d.js","js/boot.js","js/calc.js","js/clack.js","js/data.js","js/grown-data.js","js/grown.js","js/lines.js","js/listen.js","js/parser.js","js/pics.js","js/rack.js","js/snatch.js","js/stats.js","js/swap.js","js/timer.js","manifest.webmanifest","snd/A.ogg","snd/kung.ogg","vendor/three.min.js"];
const PRE = 'gym:' + self.registration.scope + ':', NAME = PRE + VERSION, PNAME = PRE + 'pics-' + PICS;
const BIG = self.registration.scope + 'img/exercises/'; // 큰 그림은 처음 볼 때 받아서, 그림이 바뀔 때까지 버전과 따로 둬요
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
// 새 버전은 화면에서 '바꾸기'를 눌렀을 때만 켜요 (적던 글을 잃지 않게)
/* 앞 버전은 맡은 알림이 있거나 막 말을 들은 뒤면 안 물러나요(말 한 번에 30초, 알림은 5분까지). 그래서 앞 버전의 화면이 말을 다 할 때까지
   기다렸다가, 알림을 거두게 하고 켜요. 그 사이 다른 말이 끼어들면 다시 해요. 쉬는 시간은 gym.rest에 있어서 새 화면이 다시 맡겨요 */
let live = false, taking = null; const nap = ms => new Promise(f => setTimeout(f, ms));
async function take() {
  await nap(500);
  for (let i = 0; i < 10 && !live; i++) { self.registration.active?.postMessage({ rest: 'off' }); await nap(300); self.skipWaiting(); for (let k = i % 5 < 4 ? 25 : 350; k && !live; k--) await nap(100); } // 네 번 안 되면 35초 동안 말을 걸지 않고 저절로 물러나게 둬요
  taking = null;
}
self.addEventListener('message', e => {
  if (e.data === 'go') return e.waitUntil(taking ||= take());
  if (e.data?.rest === 'arm') e.waitUntil(arm(e.data)); else if (e.data?.rest === 'off') { disarm(); e.waitUntil(clean()); }
});
/* 쉬는 시간 알림. 여기서만 띄워요: 화면의 타이머가 늦어져도 울리고, 창이 여럿이어도 하나만, 보고 있는 창이 있으면 그 화면에 맡겨요.
   안드로이드가 Chrome을 통째로 멈추면 이 타이머도 멈춰요. 3분 넘게 늦으면 띄우지 않아요. */
const TAG = 'gym-rest'; let alarm = null, rung = 0;
const clean = () => self.registration.getNotifications({ tag: TAG }).then(l => l.forEach(n => n.close()));
const mine = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.filter(c => c.url.startsWith(self.registration.scope)));
const seen = l => l.some(c => c.visibilityState === 'visible');
function disarm() { if (alarm) { clearTimeout(alarm.t); alarm.done(); alarm = null; } }
function arm(r) {
  if (rung === r.end) return Promise.resolve(); disarm(); if (r.end > Date.now()) clean();
  return new Promise(done => { alarm = { done, t: setTimeout(() => { alarm = null; ring(r).catch(() => { rung = 0; return tell({ rest: 'self', end: r.end }); }).then(done, done); }, Math.max(0, r.end - Date.now())) }; });
}
const tell = m => mine().then(l => l.forEach(c => c.postMessage(m)));
async function ring(r) {
  if (rung === r.end) return; rung = r.end; const late = Date.now() - r.end; if (late > 18e4) return;
  if (late > 5000) await new Promise(f => setTimeout(f, 1500)); // 돌아오면서 깨어난 것이면 화면이 곧 보여요
  if (seen(await mine())) return tell({ rest: 'self', end: r.end });
  if ((await self.registration.getNotifications({ tag: TAG })).some(n => n.data?.end === r.end)) return;
  const o = { tag: TAG, renotify: true, body: r.body, icon: 'icons/icon-192.png', lang: 'ko', timestamp: r.end, data: r, actions: [{ action: 'start', title: '운동 시작' }, { action: 'more', title: '+30초' }] };
  if (r.mute) { o.silent = true; delete o.renotify; } else if (r.vib) o.vibrate = [250, 120, 250, 120, 500];
  await self.registration.showNotification('다 쉬었어요', o);
  if (seen(await mine())) await clean(); // 띄우는 사이에 돌아왔어요
}
self.addEventListener('notificationclick', e => {
  const r = e.notification.data || {}, a = e.action || 'open'; e.notification.close();
  e.waitUntil((async () => {
    const l = await mine(), w = l.find(c => c.focused) || l[0], end = Date.now() + 3e4;
    if (a === 'more' && w) { const next = { ...r, end }; l.forEach(c => c.postMessage({ rest: 'more', from: r.end, end })); if (r.keep) return arm(next); arm(next); return w.focus(); } // 조용한 소리가 없으면 앱을 열어 둬야 30초 뒤에 울려요
    if (!w) return self.clients.openWindow(a === 'open' ? './' : `./#rest-${a}-${r.end}`);
    l.forEach(c => c.postMessage({ rest: a, from: r.end })); return w.focus();
  })());
});
self.addEventListener('activate', e => { live = true; e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(PRE) && n !== NAME && n !== PNAME).map(n => caches.delete(n))))); });
self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  if (u.href.startsWith(BIG) && /^[a-z_]+\.webp$/.test(u.pathname.split('/exercises/')[1])) {
    e.respondWith(caches.open(PNAME).then(c => c.match(q, { ignoreSearch: true }).then(r => r || fetch(q).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(c.put(q, k).catch(() => { })); } return r; }))));
    return;
  }
  const home = q.mode === 'navigate' && [self.registration.scope, self.registration.scope + 'index.html'].includes(u.origin + u.pathname);
  e.respondWith(caches.open(NAME).then(c => c.match(home ? './' : q, { ignoreSearch: true })).then(r => r || fetch(q)));
});
