/* 이 운동 대신 무엇을: 같은 움직임, 다른 기구 먼저. window.GymSwap. 계산만 해요.
   자리와 기구 표, 닮은 정도는 routine/engine/coach.js의 바꾸기에서 가져온 것 (거기서 필요한 만큼만) */
(function (root) {
'use strict';
var D = root.GymData || (typeof require !== 'undefined' ? require('./data.js') : null);
var EQ = {}; function eq(k, s) { s.split(' ').forEach(function (i) { EQ[i] = k; }); }
// b 바벨 d 덤벨 m 머신 s 스미스 c 케이블 w 맨몸 h 집에서도 됨
eq('b', 'bench_press incline_bench_press decline_bench_press barbell_row tbar_row meadows_row squat front_squat sumo_deadlift rack_pull good_morning overhead_press barbell_curl reverse_curl close_grip_bench hip_thrust landmine_press deadlift trapbar_deadlift pendlay_row');
eq('d', 'db_bench_press incline_db_press decline_db_press incline_db_fly db_fly db_row db_pullover goblet_squat lunge bulgarian_split_squat step_up single_leg_rdl sumo_squat db_shoulder_press arnold_press lateral_raise rear_delt_raise db_curl incline_db_curl hammer_curl concentration_curl triceps_kickback farmers_walk side_bend chest_supported_db_row y_raise curtsy_lunge');
eq('bd', 'rdl stiff_leg_deadlift skull_crusher shrug spider_curl seal_row wrist_curl reverse_wrist_curl');
eq('m', 'chest_press incline_machine_press decline_machine_press pec_deck machine_row assisted_pullup assisted_dips leg_press one_leg_press hack_squat belt_squat leg_extension leg_curl seated_leg_curl seated_calf_raise leg_press_calf_raise abduction adduction machine_shoulder_press machine_lateral_raise triceps_machine reverse_pec_deck machine_pulldown pullover_machine running walking incline_walk cycling stairmaster elliptical rowing');
eq('md', 'standing_calf_raise'); eq('bdm', 'preacher_curl'); eq('s', 'smith_bench_press smith_incline_press smith_decline_press smith_squat smith_row'); eq('mc', 'lat_pulldown');
eq('c', 'cable_fly low_cable_fly close_grip_pulldown one_arm_pulldown seated_cable_row one_arm_cable_row arm_pulldown face_pull cable_rear_fly cable_lateral_raise cable_pushdown one_arm_pushdown cable_curl high_cable_curl cable_crunch cable_kickback wood_chop cable_pull_through');
eq('cd', 'overhead_triceps_ext front_raise'); eq('bdc', 'upright_row');
eq('w', 'dips pullup chinup inverted_row back_extension hanging_leg_raise nordic_curl handstand_pushup sissy_squat reverse_hyper glute_ham_raise ab_rollout dragon_flag dead_hang');
eq('wh', 'pushup diamond_pushup bench_dips superman bodyweight_squat bodyweight_lunge glute_bridge crunch situp leg_raise russian_twist dead_bug plank side_plank hollow_hold wall_sit');
// 움직임 하나 = 한 줄. 앞에 적힌 것이 흔한 것
var KIN = [
  'bench_press db_bench_press chest_press smith_bench_press pushup', 'incline_bench_press incline_db_press smith_incline_press incline_machine_press', 'dips decline_machine_press decline_db_press decline_bench_press assisted_dips smith_decline_press',
  'cable_fly pec_deck db_fly', 'low_cable_fly incline_db_fly',
  'lat_pulldown close_grip_pulldown pullup assisted_pullup chinup machine_pulldown one_arm_pulldown', 'barbell_row seated_cable_row machine_row db_row tbar_row chest_supported_db_row one_arm_cable_row smith_row seal_row pendlay_row meadows_row inverted_row',
  'arm_pulldown db_pullover pullover_machine', 'deadlift rack_pull trapbar_deadlift sumo_deadlift', 'back_extension superman good_morning',
  'db_shoulder_press overhead_press machine_shoulder_press arnold_press', 'lateral_raise machine_lateral_raise cable_lateral_raise upright_row', 'rear_delt_raise reverse_pec_deck cable_rear_fly face_pull y_raise',
  'squat leg_press hack_squat smith_squat goblet_squat front_squat belt_squat bodyweight_squat', 'rdl stiff_leg_deadlift single_leg_rdl', 'lunge bulgarian_split_squat step_up one_leg_press curtsy_lunge bodyweight_lunge', 'leg_curl seated_leg_curl glute_ham_raise nordic_curl',
  'standing_calf_raise leg_press_calf_raise seated_calf_raise', 'hip_thrust glute_bridge one_leg_hip_thrust cable_pull_through cable_kickback',
  'barbell_curl db_curl cable_curl preacher_curl incline_db_curl concentration_curl spider_curl high_cable_curl', 'cable_pushdown triceps_machine one_arm_pushdown triceps_kickback bench_dips', 'overhead_triceps_ext skull_crusher close_grip_bench diamond_pushup',
  'cable_crunch crunch situp', 'hanging_leg_raise leg_raise', 'plank dead_bug hollow_hold ab_rollout', 'russian_twist side_plank wood_chop side_bend', 'incline_walk cycling running stairmaster elliptical rowing walking'
].map(function (s) { return s.split(' '); });
var ODD = ['handstand_pushup', 'sissy_squat', 'nordic_curl', 'dragon_flag', 'glute_ham_raise']; // 해 본 적이 있을 때만
function has(a, x) { return a.indexOf(x) >= 0; }
function kit(e) { return EQ[e.id] || (/smith/.test(e.id) ? 's' : /cable/.test(e.id) || /케이블/.test(e.name) ? 'c' : /(^|_)db_/.test(e.id) || /덤벨/.test(e.name) ? 'd' : /machine/.test(e.id) || /머신/.test(e.name) ? 'm' : /바벨/.test(e.name) ? 'b' : e.type === 'bodyweight' ? 'w' : ''); }
function sim(a, b) { var x = a.muscles, y = b.muscles, n = 0, p = 0, q = 0, k; for (k in x) { p += x[k] * x[k]; n += x[k] * (y[k] || 0); } for (k in y) q += y[k] * y[k]; return p && q ? n / Math.sqrt(p * q) : 0; }
/* id 대신 할 만한 운동 4~6개. have: 오늘 벌써 있는 것(빼요), seen: {해 본 운동: 1} */
function near(id, have, seen) {
  var e = D.byId(id); if (!e) return []; have = have || []; seen = seen || {}; var k0 = kit(e).replace('h', '');
  var kin = KIN.filter(function (l) { return has(l, id); })[0] || [], timed = e.type === 'time';
  function other(x) { var k = kit(x); return k0 && k.split('').some(function (c) { return has(k0, c); }) ? 0 : 1; }
  var all = D.all().filter(function (x) { return x.id !== id && !x.hidden && !x.off && !has(have, x.id) && (seen[x.id] || !has(ODD, x.id)); }).map(function (x) { var at = kin.indexOf(x.id); return { id: x.id, kin: at >= 0, at: at, o: other(x), s: seen[x.id] ? 1 : 0, h: /h/.test(kit(x)) && !/h/.test(kit(e)) ? 1 : 0, v: sim(e, x), same: x.group === e.group && (x.type === 'time') === timed }; });
  var a = all.filter(function (x) { return x.kin; }).sort(function (x, y) { return y.o - x.o || y.s - x.s || x.h - y.h || x.at - y.at; }).slice(0, 6);
  // 같은 움직임이 모자라면 같은 근육을 쓰는 것으로 넷까지
  if (a.length < 4) a = a.concat(all.filter(function (x) { return !x.kin && x.same && x.v >= .5; }).sort(function (x, y) { return x.h - y.h || Math.round((y.v - x.v) * 8) || y.o - x.o || y.s - x.s || y.v - x.v; }).slice(0, 4 - a.length));
  return a.map(function (x) { return x.id; });
}
var api = { near: near, kit: kit }; if (typeof module !== 'undefined') module.exports = api; root.GymSwap = api;
})(typeof window !== 'undefined' ? window : globalThis);
