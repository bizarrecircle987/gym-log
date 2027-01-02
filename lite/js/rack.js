/* 덤벨 걸이. window.GymRack — GymBar의 자매. 화면을 건드리지 않는 종류·자리·크기·한 칸 계산만.
   lay()는 GymBar.lay()와 같은 모양을 돌려줘요: 원판 하나 = 선반에 세워 둔 덤벨 하나. 그림은 icons/bell.webp 한 장이고 머리는 키의 36.5%씩 */
(() => {
'use strict';
const B = typeof window !== 'undefined' && window.GymBar || require('./bar.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = v => Math.round(v * 10) / 10, HEAD = .365, SHELF = 16; // 덤벨이 서는 선반 윗면(봉 자리 바닥에서)
/* 종류: kinds.json을 줄인 것. 맨몸·시간은 여기에 없고 바벨 그대로 */
const set = s => new Set(s.split(' '));
const DB = set('db_bench_press incline_db_press decline_db_press db_fly incline_db_fly db_row chest_supported_db_row db_pullover farmers_walk db_shoulder_press arnold_press lateral_raise front_raise rear_delt_raise y_raise db_curl incline_db_curl hammer_curl concentration_curl overhead_triceps_ext triceps_kickback goblet_squat sumo_squat side_bend'), BAR = set('bench_press incline_bench_press decline_bench_press smith_bench_press smith_incline_press smith_decline_press deadlift sumo_deadlift trapbar_deadlift rack_pull barbell_row pendlay_row smith_row meadows_row good_morning overhead_press landmine_press barbell_curl close_grip_bench squat front_squat smith_squat hip_thrust power_clean snatch'), START = set('shrug single_leg_rdl bulgarian_split_squat lunge step_up curtsy_lunge kettlebell_swing'), HAND = set('db_bench_press incline_db_press decline_db_press db_fly incline_db_fly db_row chest_supported_db_row seal_row shrug farmers_walk db_shoulder_press arnold_press lateral_raise front_raise rear_delt_raise y_raise upright_row external_rotation db_curl incline_db_curl hammer_curl preacher_curl spider_curl concentration_curl reverse_curl wrist_curl reverse_wrist_curl skull_crusher triceps_kickback rdl stiff_leg_deadlift single_leg_rdl bulgarian_split_squat lunge step_up curtsy_lunge side_bend thruster');
/* 'bar' 바벨 | 'db' 덤벨 | 'sw' 바꿀 수 있음 | '' 맨몸·시간. 직접 만든 운동은 이름에 덤벨·케틀벨이 있으면 덤벨로 시작하고 바꿀 수 있어요 */
const kind = e => !e ? '' : DB.has(e.id) ? 'db' : BAR.has(e.id) ? 'bar' : e.type === 'weight' ? 'sw' : '';
const start = e => kind(e) === 'db' || kind(e) === 'sw' && (START.has(e.id) || /덤벨|케틀벨/.test(e.name || '')) ? 'db' : 'bar';
const look = (e, mine) => kind(e) === 'sw' && (mine === 'db' || mine === 'bar') ? mine : start(e);
const hand = e => !!e && (HAND.has(e.id) || !DB.has(e.id) && /덤벨/.test(e.name || '')); // 덤벨 모습일 때 무게가 한 손의 것인지
/* 크기 0~1. 진짜 덤벨은 무게마다 정해진 크기(1~60kg)와 지난번보다 무거운 만큼을 반씩, 머신은 지난번과 견준 것만 */
const abs = kg => clamp(Math.log((Math.max(1, kg) + 4) / 5) / Math.log(64 / 5), 0, 1);
const size = (kg, ref, real) => real ? .5 * abs(kg) + .5 * B.size(kg, ref) : B.size(kg, ref);
const wide = (t, fs) => [...t].reduce((a, c) => a + (/[0-9]/.test(c) ? .47 : /[:.]/.test(c) ? .26 : .95 * 18 / fs), 0) * fs;
function lay(sets, { W, ref = 0, name, big, real }) {
  const out = B.lay(sets, { W, ref, name, big }), H = big - SHELF - 6;
  out.forEach(b => {
    if (!b.plates.length) return; const room = b.plates[0].w, k = Math.min(1, .65 + .35 * room / 66), txt = b.plates.map(p => B.face(sets[p.i]).join('')); // 자리가 좁으면 키도 조금 줄여 덤벨답게
    b.plates.forEach(p => { p.h = r1(H * k * (.68 + .32 * size(sets[p.i].kg, ref, real))); const w = r1(Math.min(room - (p.thin ? 0 : 3), Math.max(44, p.h * .385))); p.x = r1(p.x + (room - w) / 2); p.w = w; });
    let fs = Math.min(42, Math.floor(H * k * .68 * HEAD * .94)); const fits = f => b.plates.every((p, j) => wide(txt[j], f) <= p.w - (p.thin ? 5 : 8)); while (fs > 13 && !fits(fs)) fs--; const rot = !fits(fs); if (rot) fs = 15; b.plates.forEach(p => { p.fs = fs; p.rot = rot; }); // 한 선반의 숫자는 크기도 방향도 같게
  });
  return out;
}
/* 걸이의 옆 덤벨: 10kg까지 1kg씩, 그 위는 2kg씩. 걸이에 없는 22.5kg은 가까운 덤벨부터 */
function near(kg, d) { const s = 2; if (d > 0) return kg < 10 ? Math.floor(kg + 1e-9) + 1 : Math.min(Math.max(200, kg), 10 + (Math.floor((kg - 10) / s + 1e-9) + 1) * s); return kg > 10 ? 10 + (Math.ceil((kg - 10) / s - 1e-9) - 1) * s : Math.max(0, Math.ceil(kg - 1e-9) - 1); }
function walkKg(kg, n) { const d = Math.sign(n); let v = kg, k = 0; for (; k < Math.abs(n); k++) { const x = near(v, d); if (x === v) break; v = x; } return { v, n: d * k }; }
const GymRack = { HEAD, SHELF, kind, start, look, hand, size, lay, near, walkKg };
if (typeof window !== 'undefined') window.GymRack = GymRack;
if (typeof module !== 'undefined') module.exports = GymRack;
})();
