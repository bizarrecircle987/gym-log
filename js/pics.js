/* 그림이 있는 운동. window.GymPics[id] = {n: 자세 수, v: 비슷한 변형일 때 덧붙이는 말}
   그림 파일과 출처는 img/exercises/ (CC BY-SA 4.0). 여기 없는 운동은 3D 근육과 '자세 보기'만 보여요. */
(function () {
'use strict';
var TWO = 'bench_press incline_bench_press decline_bench_press db_bench_press incline_db_press chest_press incline_machine_press decline_machine_press smith_bench_press smith_incline_press pec_deck cable_fly low_cable_fly incline_db_fly pushup diamond_pushup dips sumo_deadlift trapbar_deadlift rack_pull lat_pulldown close_grip_pulldown arm_pulldown pullup chinup assisted_pullup inverted_row barbell_row db_row tbar_row seated_cable_row machine_row meadows_row db_pullover back_extension superman good_morning shrug farmers_walk overhead_press db_shoulder_press machine_shoulder_press arnold_press landmine_press lateral_raise machine_lateral_raise front_raise rear_delt_raise face_pull upright_row handstand_pushup barbell_curl db_curl incline_db_curl hammer_curl preacher_curl cable_curl concentration_curl reverse_curl cable_pushdown overhead_triceps_ext skull_crusher close_grip_bench triceps_kickback triceps_machine bench_dips squat front_squat smith_squat hack_squat goblet_squat bodyweight_squat leg_press leg_extension leg_curl stiff_leg_deadlift bulgarian_split_squat lunge bodyweight_lunge step_up adduction standing_calf_raise seated_calf_raise nordic_curl glute_bridge cable_kickback abduction crunch cable_crunch situp leg_raise hanging_leg_raise russian_twist side_bend wood_chop dead_bug rowing decline_db_press spider_curl one_arm_pushdown seated_leg_curl sissy_squat belt_squat sumo_squat single_leg_rdl leg_press_calf_raise dragon_flag',
  ONE = 'wall_sit hip_thrust plank side_plank hollow_hold dead_hang running walking incline_walk cycling stairmaster elliptical',
  NOTE = { 'low_cable_fly': '인클라인 벤치에 누워서 하는 그림', 'rack_pull': '랙 없이 그린 그림', 'barbell_row': '손바닥이 위로 가게 잡는 그림', 'overhead_triceps_ext': '케이블로 하는 그림', 'cable_crunch': '앉아서 하는 그림', 'situp': '디클라인 벤치에서 하는 그림' }, P = {};
TWO.split(' ').forEach(function (i) { P[i] = { n: 2 }; }); ONE.split(' ').forEach(function (i) { P[i] = { n: 1 }; });
for (var k in NOTE) P[k].v = NOTE[k];
if (typeof window !== 'undefined') window.GymPics = P;
if (typeof module !== 'undefined') module.exports = P;
})();
