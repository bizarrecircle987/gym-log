/* 말 한마디 → 추천 루틴. window.GymCoach — 순수 계산만. 화면, 저장, 인터넷 없음. data.js와 parser.js 다음에 불러요 (pics.js가 있으면 그림 있는 운동만 추천).
   understand(text, {today, lastEx, routines:[이름], routine: 깔린 루틴|null}) → 아래 모양 | null(루틴 말이 아님 → 지금처럼 기록으로 읽기)
     intent  make 새로 짜기 · load 저장한 것 열기(name = 맞는 이름|null) · again 지난번 그대로
             swap · shorter · longer · drop · add · order · light · hard · pain · undo 는 깔린 루틴을 바꿔요(needs:'routine')
     parts   가슴 등 어깨 후면(=후면 삼각근만) 이두 삼두 하체 둔근 복근 유산소. 안 말했으면 [] → make가 쉰 부위로 골라요
     split   push pull legs upper full | null · days N분할 · focus [{muscle|part, weight}] weight = 그 부위 세트에서 차지할 몫, 1 = 그것만
     avoid   [{part|muscle|exercise|equipment|joint}] · minutes · by(더/덜 분) · count(운동 몇 개) · equipment [dumbbell barbell machine smith cable bodyweight home]
     level   beginner | light | hard | null · goal 'strength'|null · exercises [id] 이름을 말한 운동 · to {exercise|equipment} · place first|last · sure · heard · unused
   make(req, records, today) → {items:[{ex,name,part,slot,focus,c,sets,reps:[낮,높],sec,kg|null,rest,min}], minutes, sets, title, notes, req, prev}   같은 날 같은 말이면 늘 같은 답
   change(routine, req, records, today) → 새 루틴 (원래 것은 그대로 둠). did = 한 일 한 줄, changed = 바뀐 운동, ok = 바뀌었는지. 세트를 한 운동은 items[i].done = 한 세트 수
   next(routine|null, req, records, today) → make나 change를 알아서. '다시 짜줘', '덤벨로만 다시 짜줘'는 깔린 루틴의 부위를 그대로 써요
   question(text, ctx) → 못 알아들었을 때 물을 한마디. answer(묻기 전 말, 대답, ctx) → 둘을 이어 읽은 req | null
     바꾸는 말의 대상 sel = [{equip|move|comp|part|muscle|ex|nth|all}] (한 묶음 안은 모두 맞아야, 묶음끼리는 하나만 맞아도). spare = 건드리지 않을 것, one = 몇 개만, then = 이어서 할 일
     intent가 더 있어요: keep 그것만 남기기 · sets 세트 수(n 또는 by)
   toPlan(routine) → 앱의 루틴 items [{ex, sets:[{kg,reps,sec}]}] */
(function (root) {
'use strict';
var node = typeof require !== 'undefined' && typeof module !== 'undefined';
var D = root.GymData || (node ? require('../../site/js/data.js') : null), P = root.GymParser || (node ? require('../../site/js/parser.js') : null);
function pics() { return root.GymPics || null; }
function has(a, x) { return a.indexOf(x) >= 0; }
function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
function copy(x) { return JSON.parse(JSON.stringify(x)); }
function flat(a) { return [].concat.apply([], a); }

/* ═════════ 1. 운동 지도 ═════════
   자리(slot) = 움직임 하나. 한 루틴에 한 자리는 한 번만 → 같은 동작이 겹치지 않아요. 앞에 적힌 운동이 기본.
   기구 글자: b 바벨 d 덤벨 m 머신 s 스미스 c 케이블 w 맨몸(철봉 포함) h 집에서도 됨 */
var EQ = {};
function eq(k, s) { s.split(' ').forEach(function (i) { EQ[i] = k; }); }
eq('b', 'bench_press incline_bench_press decline_bench_press barbell_row tbar_row meadows_row squat front_squat sumo_deadlift rack_pull good_morning overhead_press barbell_curl reverse_curl close_grip_bench hip_thrust landmine_press deadlift trapbar_deadlift pendlay_row');
eq('d', 'db_bench_press incline_db_press decline_db_press incline_db_fly db_fly db_row db_pullover goblet_squat lunge bulgarian_split_squat step_up single_leg_rdl sumo_squat db_shoulder_press arnold_press lateral_raise rear_delt_raise db_curl incline_db_curl hammer_curl concentration_curl triceps_kickback farmers_walk side_bend chest_supported_db_row y_raise curtsy_lunge');
eq('bd', 'rdl stiff_leg_deadlift skull_crusher shrug spider_curl seal_row wrist_curl reverse_wrist_curl');
eq('m', 'chest_press incline_machine_press decline_machine_press pec_deck machine_row assisted_pullup assisted_dips leg_press one_leg_press hack_squat belt_squat leg_extension leg_curl seated_leg_curl seated_calf_raise leg_press_calf_raise abduction adduction machine_shoulder_press machine_lateral_raise triceps_machine reverse_pec_deck machine_pulldown pullover_machine running walking incline_walk cycling stairmaster elliptical rowing');
eq('md', 'standing_calf_raise'); eq('bdm', 'preacher_curl');
eq('s', 'smith_bench_press smith_incline_press smith_decline_press smith_squat smith_row');
eq('mc', 'lat_pulldown'); eq('c', 'cable_fly low_cable_fly close_grip_pulldown one_arm_pulldown seated_cable_row one_arm_cable_row arm_pulldown face_pull cable_rear_fly cable_lateral_raise cable_pushdown one_arm_pushdown cable_curl high_cable_curl cable_crunch cable_kickback wood_chop cable_pull_through');
eq('cd', 'overhead_triceps_ext front_raise'); eq('bdc', 'upright_row');
eq('w', 'dips pullup chinup inverted_row back_extension hanging_leg_raise nordic_curl handstand_pushup sissy_squat reverse_hyper glute_ham_raise ab_rollout dragon_flag dead_hang');
eq('wh', 'pushup diamond_pushup bench_dips superman bodyweight_squat bodyweight_lunge glute_bridge crunch situp leg_raise russian_twist dead_bug plank side_plank hollow_hold wall_sit');
// 초보 추천에서 빼는 어려운 운동
var HARDONE = 'nordic_curl sissy_squat handstand_pushup dragon_flag pullup chinup dips barbell_row tbar_row meadows_row deadlift rack_pull good_morning front_squat hanging_leg_raise skull_crusher close_grip_bench bulgarian_split_squat landmine_press sumo_deadlift pendlay_row spider_curl single_leg_rdl stiff_leg_deadlift hack_squat belt_squat'.split(' ');
var NOPIC_OK = ['deadlift', 'rdl'];     // 그림이 없어도 추천 (사용자 허락, 2027-01-01)

// 자리: [부위, 복합 1 / 고립 0, 근육 이름표, 운동들]
var SLOT = {
  flat:  ['가슴', 1, 'chest_mid', 'bench_press db_bench_press chest_press smith_bench_press pushup'],
  inc:   ['가슴', 1, 'chest_upper', 'incline_bench_press incline_db_press smith_incline_press incline_machine_press'],
  low:   ['가슴', 1, 'chest_lower', 'dips decline_machine_press decline_db_press decline_bench_press assisted_dips smith_decline_press'],
  fly:   ['가슴', 0, 'chest_mid', 'cable_fly pec_deck db_fly'],
  upfly: ['가슴', 0, 'chest_upper', 'low_cable_fly incline_db_fly'],
  pull:  ['등', 1, 'back_wide', 'lat_pulldown close_grip_pulldown pullup assisted_pullup chinup machine_pulldown one_arm_pulldown'],
  row:   ['등', 1, 'back_thick', 'barbell_row tbar_row db_row meadows_row inverted_row pendlay_row chest_supported_db_row seal_row smith_row'],
  row2:  ['등', 1, 'back_thick', 'seated_cable_row machine_row one_arm_cable_row'],
  arm:   ['등', 0, 'back_wide', 'arm_pulldown db_pullover pullover_machine'],
  dead:  ['등', 1, 'back_low', 'deadlift rack_pull'],
  ext:   ['등', 0, 'back_low', 'back_extension superman good_morning'],
  shrug: ['등', 0, 'traps', 'shrug'],
  carry: ['등', 0, 'traps', 'farmers_walk'],
  press: ['어깨', 1, 'delt_front', 'db_shoulder_press overhead_press machine_shoulder_press arnold_press handstand_pushup'],
  side:  ['어깨', 0, 'delt_side', 'lateral_raise machine_lateral_raise cable_lateral_raise'],
  side2: ['어깨', 0, 'delt_side', 'upright_row'],
  rear:  ['어깨', 0, 'delt_rear', 'rear_delt_raise reverse_pec_deck cable_rear_fly'],
  rear2: ['어깨', 0, 'delt_rear', 'face_pull y_raise'],
  front: ['어깨', 0, 'delt_front', 'front_raise landmine_press'],
  squat: ['하체', 1, 'quads', 'squat hack_squat smith_squat goblet_squat front_squat belt_squat bodyweight_squat'],
  lpress:['하체', 1, 'quads', 'leg_press one_leg_press'],
  hinge: ['하체', 1, 'hamstrings', 'rdl stiff_leg_deadlift single_leg_rdl'],
  uni:   ['하체', 1, 'quads', 'lunge bulgarian_split_squat step_up bodyweight_lunge'],
  lcurl: ['하체', 0, 'hamstrings', 'leg_curl seated_leg_curl nordic_curl glute_ham_raise'],
  lext:  ['하체', 0, 'quads', 'leg_extension sissy_squat'],
  calf:  ['하체', 0, 'calves', 'standing_calf_raise leg_press_calf_raise'],
  calf2: ['하체', 0, 'calves', 'seated_calf_raise'],
  sumo:  ['하체', 1, 'adductors', 'sumo_squat'],
  adduct:['하체', 0, 'adductors', 'adduction'],
  thrust:['둔근', 1, 'glute_max', 'hip_thrust glute_bridge one_leg_hip_thrust'],
  gdead: ['둔근', 1, 'glute_max', 'sumo_deadlift trapbar_deadlift'],
  guni:  ['둔근', 1, 'glute_max', 'bulgarian_split_squat lunge step_up curtsy_lunge bodyweight_lunge'],
  kick:  ['둔근', 0, 'glute_max', 'cable_kickback cable_pull_through'],
  abd:   ['둔근', 0, 'glute_med', 'abduction'],
  curl:  ['이두', 0, 'biceps', 'barbell_curl db_curl cable_curl'],
  curl2: ['이두', 0, 'biceps', 'incline_db_curl preacher_curl concentration_curl spider_curl high_cable_curl'],
  hammer:['이두', 0, 'brachialis', 'hammer_curl'],
  rcurl: ['이두', 0, 'forearm', 'reverse_curl'],
  wrist: ['이두', 0, 'forearm', 'wrist_curl'],
  wrist2:['이두', 0, 'forearm', 'reverse_wrist_curl'],
  down:  ['삼두', 0, 'triceps_lateral', 'cable_pushdown triceps_machine one_arm_pushdown triceps_kickback bench_dips'],
  over:  ['삼두', 0, 'triceps_long', 'overhead_triceps_ext skull_crusher'],
  tpress:['삼두', 1, 'triceps_lateral', 'close_grip_bench diamond_pushup'],
  crunch:['복근', 0, 'abs_upper', 'cable_crunch crunch situp'],
  raise: ['복근', 0, 'abs_lower', 'hanging_leg_raise leg_raise'],
  brace: ['복근', 0, 'core', 'plank dead_bug hollow_hold ab_rollout'],
  twist: ['복근', 0, 'obliques', 'russian_twist side_plank wood_chop side_bend'],
  cardio:['유산소', 0, 'cardio', 'incline_walk cycling running stairmaster elliptical rowing walking']
};
// 부위마다 자리를 넣는 차례 (중요한 것부터)
var ORDER = {
  '가슴': 'flat inc fly low upfly', '등': 'pull row row2 arm ext shrug', '어깨': 'press side rear side2 rear2 front', '후면': 'rear rear2',
  '하체': 'squat hinge lpress lcurl calf lext uni calf2 adduct sumo', '둔근': 'thrust guni kick abd gdead',
  '이두': 'curl hammer curl2 rcurl wrist wrist2', '삼두': 'down over tpress', '복근': 'crunch raise brace twist', '유산소': 'cardio'
};
// 근육 이름표 → 부위, 자리(첫 각도, 둘째 각도, …), 화면에 쓸 말
var TAG = {
  chest_upper: ['가슴', 'inc upfly', '윗가슴'], chest_mid: ['가슴', 'flat fly', '가슴 안쪽'], chest_lower: ['가슴', 'low fly', '아랫가슴'],
  back_wide: ['등', 'pull arm', '등 넓이'], back_thick: ['등', 'row row2', '등 두께'], back_low: ['등', 'dead ext', '허리'], traps: ['등', 'shrug carry', '승모'],
  delt_front: ['어깨', 'press front', '어깨 전면'], delt_side: ['어깨', 'side side2', '어깨 측면'], delt_rear: ['어깨', 'rear rear2', '어깨 후면'],
  quads: ['하체', 'squat lext lpress uni', '앞벅지'], hamstrings: ['하체', 'hinge lcurl', '햄스트링'], calves: ['하체', 'calf calf2', '종아리'], adductors: ['하체', 'sumo adduct', '내전근'],
  glute_max: ['둔근', 'thrust guni kick', '둔근'], glute_med: ['둔근', 'abd', '중둔근'],
  biceps: ['이두', 'curl curl2', '이두'], brachialis: ['이두', 'hammer', '상완근'], forearm: ['이두', 'rcurl wrist wrist2', '전완'],
  triceps_lateral: ['삼두', 'down tpress', '삼두 외측'], triceps_long: ['삼두', 'over', '삼두 장두'],
  abs_upper: ['복근', 'crunch', '윗배'], abs_lower: ['복근', 'raise', '아랫배'], obliques: ['복근', 'twist', '옆구리'], core: ['복근', 'brace', '코어']
};
var SMALL = ['calves', 'forearm', 'traps', 'adductors', 'glute_med', 'brachialis', 'obliques'];   // '종아리 루틴'은 종아리만
var SPLIT = { push: ['가슴', '어깨', '삼두'], pull: ['등', '후면', '이두'], legs: ['하체'], upper: ['가슴', '등', '어깨', '이두', '삼두'], full: ['하체', '가슴', '등', '어깨'] };
var SHARE = { push: [.5, .33, .17], pull: [.6, .15, .25], legs: [1], upper: [.24, .3, .24, .11, .11], full: [.38, .22, .25, .15] };
var BULK = { '가슴': 1, '등': 1, '하체': 1.2, '어깨': .7, '둔근': .7, '이두': .45, '삼두': .45, '복근': .35, '후면': .3, '유산소': 0 };
var TITLE = { push: '푸쉬', pull: '풀데이', legs: '하체', upper: '상체', full: '전신' };
var CODE = { barbell: 'b', dumbbell: 'd', machine: 'ms', smith: 's', cable: 'c', bodyweight: 'w', home: 'h', free: 'bd' };
var EQKO = { barbell: '바벨', dumbbell: '덤벨', machine: '머신', smith: '스미스', cable: '케이블', bodyweight: '맨몸', home: '집', free: '프리웨이트' };
var HOME = {}; Object.keys(SLOT).forEach(function (s) { var x = SLOT[s]; SLOT[s] = { id: s, part: x[0], c: x[1], tag: x[2], ex: x[3].split(' ') }; SLOT[s].ex.forEach(function (e) { if (!HOME[e]) HOME[e] = s; }); });
Object.keys(ORDER).forEach(function (p) { ORDER[p] = ORDER[p].split(' '); });
Object.keys(TAG).forEach(function (t) { TAG[t] = { part: TAG[t][0], slots: TAG[t][1].split(' '), ko: TAG[t][2] }; });
function slotOf(ex) { return HOME[ex] || null; }
function partOf(ex) { var s = slotOf(ex), e = D.byId(ex), m = e.muscles || {}; return s ? SLOT[s].part : e.group === '팔' ? ((m.triceps_lateral || 0) + (m.triceps_long || 0) > (m.biceps || 0) + (m.brachialis || 0) ? '삼두' : '이두') : e.group; }
function uses(ex, codes) { var k = EQ[ex] || ''; for (var i = 0; i < codes.length; i++) if (k.indexOf(codes[i]) >= 0) return true; return false; }

/* ═════════ 2. 말 알아듣기 ═════════ */
// 잘못 들리기 쉬운 말과 여러 표기 → 한 가지로
var FIX = [
  [/[푸뿌부]\s?[시쉬씨쒸슈싀](?=\s?(?:데이|대이|때이|day|날|루[틴팅]|위주|운동|로|랑|\s|$))/g, '푸쉬'], [/푸[시씨쒸슈싀]/g, '푸쉬'], [/push/g, '푸쉬'], [/pull/g, '풀'], [/legs?(?=\s?day)/g, '레그'], [/ppl|피피엘/g, '3분할'],
  [/full\s?body|풀\s?[바보]디|풀\s?빠디/g, '전신'], [/\s?(?:day|대이|때이)(?=\s|$|루|로|에|는|도|랑)/g, '데이'], [/[불플폴]\s?데이/g, '풀데이'],
  [/[루르로누]\s?[팅띤킨친]|[르누로]틴|루 틴/g, '루틴'], [/둥근|둔군|둔건|등근(?!육)|둔 근/g, '둔근'], [/위[조쥬즈]로?(?=\s|$)|이주로|위 주로/g, '위주로'],
  [/[윗웃위]\s?[가까]슴|윗과슴/g, '윗가슴'], [/아[랫래]\s?[가까]슴|밑\s?가슴|아래쪽? ?가슴/g, '아랫가슴'], [/가슴\s?(?:의 )?(?:위쪽|윗쪽|윗부분|상부|상단)/g, '윗가슴'], [/가슴\s?(?:의 )?(?:아래쪽|아랫부분|하부|하단)/g, '아랫가슴'],
  [/(^|\s)정신(?=\s?(?:루틴|운동|으로))/g, '$1전신'], [/전 신(?=\s|$)/g, '전신'], [/2두/g, '이두'], [/3두/g, '삼두'], [/삼도(?=\s|랑|를|도|$)/g, '삼두'], [/이도(?=\s?(?:위주|운동|랑|루틴))/g, '이두'],
  [/[함헴]스트링|햄스트\s?링|햄스트림|햄 스트링/g, '햄스트링'], [/(?:래그|네그|레그|렉)\s?데이/g, '레그데이'], [/두깨|두케/g, '두께'], [/널비|넙이/g, '넓이'],
  [/맨 몸/g, '맨몸'], [/덤[밸블]|댐벨/g, '덤벨'], [/마신|머쉰|메신(?=\s|으로|만)/g, '머신'], [/무 분할|무분 할/g, '무분할'], [/빡\s?[쎄세시새쌔]게?|박세게/g, '빡세게'], [/호면/g, '후면'], [/측 면|즉면/g, '측면'], [/잉클/g, '인클'],
  [/[캐게개]이블|케이불|케이플(?=\s|$)|케블|테이블(?=\s?(?:운동|머신|말고|빼|자리|대신|쪽|기구))/g, '케이블'], [/대[처채]\s?(?=해|할|하|가능|운동)|데체\s?(?=해|할|하)/g, '대체'], [/바까/g, '바꿔'],
  [/뒤로\s?빼/g, '뒤로 보내'], [/(덤벨|아령|바벨|케이블|머신|기구|원판)(이|가|은|도)?\s?다\s?(?:나갔|나가)/g, '$1 다 찼'], [/구성(?=\s?[을를]?\s?(?:좀\s)?바[꿔꾸])/g, ''],
  [/(?:빼|바꾸)지\s?말고(?=\s.*(?:바꿔|바꾸|대체|교체|변경|빼|다른|딴))/g, ''],
  [/(\d)\s?h(?=\s|$)|(\d)\s?hour/g, '$1$2시간'], [/(\d)\s?min/g, '$1분']
];
function norm(t) {
  var s = String(t == null ? '' : t).normalize('NFC').toLowerCase().replace(/[()\[\]{}"'“”‘’.,!?;:~…·/+&@#*\n\t，。、]/g, ' ').replace(/ㄱㄱ|고고/g, ' 가자 ').replace(/[ㄱ-ㅎㅏ-ㅣ]+/g, ' ').replace(/\s+/g, ' ').trim();
  FIX.forEach(function (f) { s = s.replace(f[0], f[1]); });
  return s.replace(/\s+/g, ' ').trim();
}
var NUM = '(?:\\d+|[일이삼사오육칠팔구십백]+|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열)', NAT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
function num(t) { if (!t) return null; t = t.replace(/\s/g, ''); if (/^\d+$/.test(t)) return +t; var i = NAT.indexOf(t); if (i > 0) return i; var v = 0, d = 0; for (var k = 0; k < t.length; k++) { var n = '일이삼사오육칠팔구'.indexOf(t[k]) + 1; if (n) d = n; else { v += (d || 1) * (t[k] === '십' ? 10 : 100); d = 0; } } return v + d; }
// 낱말 사전. 위에서부터 먼저. [종류, 값, 식]. w = 시키는 말과 그냥 하는 말(ok)
var APPROX = '(?:한\\s(?=\\d|[일이삼사오육칠팔구십]))?';
var LEX = [
  ['nth', 0, '(?:(뒤|끝|밑|아래)에서\\s?)?(?:(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\\d+|[일이삼사오육칠팔])\\s?번\\s?[째쨰](?!\\s?세트)|(첫|(?:\\d+|[일이삼사오육칠팔])\\s?번)\\s?(?=운동|거\\s|것\\s|(?:은|을|이랑|빼|바꿔|교체|대체|말고)))(?:\\s?에?\\s?(?:있는\\s?)?(?:거|것|건|걸|꺼|운동|종목))?'],
  ['nth', -1, '(?:맨\\s?|제일\\s?|젤\\s?)?(?:마지막|끝|뒤|밑|아래)\\s?에?\\s?(?:있는\\s?)?(?:거|것|건|걸|꺼|운동|종목)(?![가-힣]{3})'], ['nth', 1, '(?:맨\\s?|제일\\s?|젤\\s?)(?:위|앞|처음)\\s?에?\\s?(?:있는\\s?)?(?:거|것|건|걸|꺼|운동|종목)'], ['nth', 'next', '(?:그\\s?)?다음\\s?(?:거|것|건|걸|꺼|운동|종목)'],
  ['nth', 'new', '(?:방금|아까|새로)\\s?(?:넣은|추가한|바꾼|들어온|생긴|나온)\\s?(?:거|것|건|걸|꺼|운동)(?=\\s?(?:을|를|은|는|도)?\\s?(?:빼|말고|다른|싫|별로|또))'],
  ['comp', 1, '복합(?:\\s?관절)?|다\\s?관절|다중\\s?관절|컴파운드|큰\\s?(?=운동|동작)'], ['comp', 0, '단\\s?관절|단일\\s?관절|고립|아이솔레이션|작은\\s?(?=운동|동작)'],
  ['move', 'press', '프레스(?:류|\\s?계열|\\s?종류)?'], ['move', 'fly', '플라이(?:류|\\s?계열|\\s?종류)'], ['move', 'curl', '컬(?:류|\\s?계열|\\s?종류)?(?=[은는을를이도만\\s]|$)'], ['move', 'row', '로우(?:류|\\s?계열|\\s?종류)?(?=[은는를도만\\s]|$)(?!\\s(?:케이블|풀리))'], ['move', 'raise', '레이즈(?:류|\\s?계열|\\s?종류)?'], ['move', 'ext', '익스텐션(?:류|\\s?계열|\\s?종류)?'],
  ['time', 0, APPROX + '(' + NUM + ')\\s?시간(?:\\s?(반)(?=\\s|$|으로|만|짜리|동안|이|에|정도|쯤|루틴)|\\s?(' + NUM + ')\\s?분)?'], ['time', 30, '반\\s?시간'],
  ['days', 0, '(' + NUM + ')\\s?분할'], ['time', 1, APPROX + '(' + NUM + ')\\s?분'],
  ['freq', 0, '(?:일?주일?에?|매주)\\s?(' + NUM + ')\\s?(?:회|번|일)'],
  ['count', 0, '(?:운동|종목)(?:은|을)?\\s(' + NUM + ')\\s?(?:개|가지)'], ['count', 0, '(' + NUM + ')\\s?(?:가지|종목|개\\s?(?:운동|종목))'],
  ['kg', 0, '(?:[\\d.]+|[일이삼사오육칠팔구십백]+)(?:\\s점\\s?[오이]+)*\\s?(?:킬로(?:그램)?|키로|kg|케이지)'], ['sets', 0, NUM + '\\s?(?:세트|셋트|셋)'],
  ['w', 'more', '하나\\s?(?:만\\s?)?(?:더|추가)|한\\s?(?:개|종목)\\s?더'], ['reps', 0, '(' + NUM + '|스무|열\\s?[가-힣]{1,2})\\s?(?:개|회|번)(?![가-힣]{2})'],
  ['ex', 0, null],
  ['tag', 'chest_upper', '윗가슴|상부\\s?가슴|위쪽 가슴|쇄골\\s?쪽?'], ['tag', 'chest_lower', '아랫가슴|하부\\s?가슴'], ['tag', 'chest_mid', '(?:안쪽|가운데|중앙|중간)\\s?가슴|가슴\\s?(?:안쪽|가운데|중앙|중간|골)'],
  ['tag', 'back_thick', '(?:등\\s?)?(?:두께감?|두껍게|두꺼운|두꺼워지게)|(?:등\\s?(?:중앙|가운데|안쪽))|능형근'], ['tag', 'back_wide', '(?:등\\s?|광배근?\\s?)?(?:넓이|너비|넓게|프레임)|등\\s?넓어지게|광배근?|브이\\s?라인'], ['tag', 'back_low', '(?:척추)?기립근|하부\\s?등|등\\s?(?:하부|아래쪽?)|허리\\s?(?:운동|근육|강화)'], ['tag', 'traps', '승모근?'],
  ['tag', 'delt_side', '어깨\\s?(?:측면|옆쪽?|사이드|넓게|넓어지게|너비)|(?:측면|옆|사이드)\\s?(?:어깨|삼각근)|측면'], ['tag', 'delt_rear', '어깨\\s?(?:후면|뒤쪽?|뒷쪽)|(?:후면|뒷|뒤쪽|뒤)\\s?(?:어깨|삼각근)|후면|후삼각'], ['tag', 'delt_front', '어깨\\s?(?:전면|앞쪽?)|(?:전면|앞)\\s?(?:어깨|삼각근)|전면'],
  ['tag', 'adductors', '내전근|안쪽\\s?허벅지|허벅지\\s?안쪽'], ['tag', 'quads', '앞\\s?(?:허)?벅지|허벅지\\s?앞쪽?|대퇴\\s?사두근?|사두근?|쿼드'], ['tag', 'hamstrings', '햄스트링|햄스|햄(?!머|버|스)|(?:뒷|뒤|뒤쪽)\\s?(?:허)?벅지|허벅지\\s?뒤쪽?'], ['tag', 'calves', '종아리|카프(?!레)|비복근'],
  ['tag', 'glute_med', '중둔근|옆\\s?엉덩이|엉덩이\\s?옆쪽?'], ['tag', 'forearm', '전완근?|팔뚝'], ['tag', 'brachialis', '상완근'], ['tag', 'triceps_long', '(?:삼두\\s?)?장두'],
  ['tag', 'abs_upper', '윗배|상복부|상부\\s?복근|복근\\s?상부'], ['tag', 'abs_lower', '아랫배|하복부|하부\\s?복근|복근\\s?하부'], ['tag', 'obliques', '옆구리|외?복사근'],
  ['half', 'up', '상부'], ['half', 'down', '하부'], ['half', 'in', '안쪽'],
  ['split', 'full', '전신|무분할|온\\s?몸|몸\\s?전체'], ['split', 'push', '푸쉬\\s?(?:데이|날)?|미는\\s?(?:날|운동|거|동작)?|밀기'], ['split', 'pull', '풀\\s?(?:데이|날)|당기는\\s?(?:날|운동|거|동작)?|당기기|풀(?=\\s?(?:루틴|운동|위주)|이랑|\\s(?!로)|$)'], ['split', 'upper', '상체'],
  ['part', '하체', '하체|다리|레그데이|허벅지|레그(?=\\s)'], ['part', '둔근', '대?둔근|엉덩이|힙업|애플힙|힙(?=\\s|이|을|도|이랑|$)'],
  ['part', '가슴', '대?흉근|가슴|체스트(?=\\s|$)|까슴'], ['part', '등', '등(?:짝|판|근육)?(?![산신록장])'], ['part', '어깨', '어깨|삼각근|숄더'], ['part', '이두', '이두근?'], ['part', '삼두', '삼두근?'], ['part', '팔', '팔(?!꿈치|목|[십월로])|암\\s?데이'], ['part', '복근', '복근|코어|복부|식스팩|뱃살|배(?=\\s?(?:운동|쪽))'], ['part', '유산소', '유산소|카디오'],
  ['joint', '무릎', '무릎'], ['joint', '허리', '허리'], ['joint', '손목', '손목'], ['joint', '팔꿈치', '팔꿈치|엘보'], ['joint', '목', '목(?=\\s|이|도|$)'], ['joint', '발목', '발목'], ['joint', '고관절', '고관절|골반'],
  ['equip', 'dumbbell', '덤벨|아령'], ['equip', 'free', '프리\\s?웨이트|프리\\s?중량|프리(?=로|\\s?운동)|프리\\s?웨잇'], ['equip', 'smith', '스미스(?:\\s?머신)?'], ['equip', 'barbell', '바벨|봉(?=으로|만)'], ['equip', 'cable', '케이블(?:\\s?(?:머신|기계|기구))?'], ['equip', 'machine', '머신|기계'], ['equip', 'bodyweight', '맨몸|프리\\s?핸드'], ['equip', 'home', '집(?:에서|에|용)?(?=\\s|$|할)|홈\\s?트(?:레이닝)?|방에서|호텔(?:에서)?|기구\\s?(?:없이도?|없는)'],
  ['level', 'beginner', '초보자?용?|입문자?용?|초심자|헬린이|처음\\s?(?:하는|시작|이라|인데|이야|해보)|왕초보|쉬운|쉽게|운동\\s?처음'], ['level', 'light', '가볍게|가벼운|가벼(?=\\s)|살살|쉬엄\\s?쉬엄|쉬엄|약하게|널널하게|컨디션(?:이|도)?\\s?(?:구[려리린려]|안|별로|나쁘|꽝|난조|최악)(?:\\s?좋(?:아|은데|아서)?)?|피곤(?:해서?|한데)?|회복'], ['level', 'hard', '빡세게|빡센|하드하?게?(?=\\s|$)|강하게|제대로|힘들게|고강도|조져\\s?[줘주보]|죽여|불태|털리게|털어|세게|볼륨\\s?많이'],
  ['goal', 'strength', '스트렝스|근력|힘\\s?(?=위주|중심|키우|기르)|고중량|파워'],
  ['w', 'undoall', '처음\\s?(?:걸로|거로|대로|상태)|맨\\s?처음(?:으로)?'], ['w', 'undo', '원래\\s?(?:대로|걸로|거로|루틴|껄로)|원상\\s?복구|되\\s?돌려|되돌리|바꾸기\\s?전(?:으로|걸로)?|(?:방금|아까)\\s?바꾼\\s?(?:거|것|건)?|다시\\s?돌려|이전\\s?(?:걸로|으로|거로)|아까\\s?(?:걸로|거로|그걸로|대로)'],
  ['w', 'pain', '(?:아파|아프|아픈|아팠|불편|쑤[시셔]|통증|결려|결리|삐[었끗]|뻐근|시큰|저려|저리|다[쳤친]|안\\s?좋(?:아|은)|나갔)[가-힣]*'],
  ['w', 'keep', '(?:놔|냅|내버려|남겨|그대로|그냥|남기고|가만히)\\s?[두둬둔뒀][가-힣]*|남[기겨][가-힣]*|유지[가-힣]*|살려[가-힣]*|건드리지[가-힣]*(?:\\s?말고)?|손대지[가-힣]*(?:\\s?말고)?|두고'], ['w', 'rest', '나머지[가-힣]*|그\\s?외[가-힣]*|그\\s?밖[가-힣]*'],
  ['w', 'again', '그대로|똑같이|똑같은|같은\\s?걸로|했던\\s?(?:거|것|걸|대로)|한\\s?거(?=\\s(?:다시|또|불러))'], ['w', 'last', '(?:지난|저번|어제|그저께|그제|엊그제)\\s?(?:번|주)?(?:에)?'],
  ['w', 'weak', '(?:부족한|약한|뒤처진|안\\s?한|덜\\s?한|밀린)\\s?(?:데|곳|부위|부분|근육|거)'], ['w', 'what', '뭐\\s?(?:할까|하지|해야|하면|할지|하는\\s?게|가\\s?좋|를?\\s?해)[가-힣]*|뭘?\\s?(?:할까|하지)|아무\\s?거나|알아서|니가|네가\\s?정'],
  ['w', 'taken', '자리(?:가|도|는)?\\s?(?:없|꽉|안\\s?나|찼|다)[가-힣]*|쓰고\\s?있[가-힣]*|쓰는\\s?중[가-힣]*|쓰네|(?:다|꽉)\\s?[찼차][가-힣]*|만석[가-힣]*|사용\\s?중[가-힣]*|줄이?\\s?(?:너무|엄청|진짜|좀|많이|왜\\s?이렇게)?\\s?(?:길|서|있|미[쳤친])[가-힣]*|누가\\s?(?:쓰|써|하)[가-힣]*(?:\\s?있[가-힣]*)?|기다려야[가-힣]*|안\\s?비[가-힣]*|사람(?:이)?\\s?있[가-힣]*'], ['w', 'who', '누가|사람(?:이)?(?:\\s?많[가-힣]*)?|누군가|다들'],
  ['w', 'none', '없(?!이(?:\\s|$))[가-힣]*|고장[가-힣]*|안\\s?[돼되](?=[가-힣\\s]|$)[가-힣]*'], ['w', 'hate', '질[려린렸리][가-힣]*|지겨[가-힣]*|지겹[가-힣]*|지루[가-힣]*|별로[가-힣]*|재미\\s?없[가-힣]*|안\\s?맞[가-힣]*|안\\s?(?:좋아해|땡[겨기]|내[키켜]|끌[리려])[가-힣]*|어려[워운][가-힣]*|어렵[가-힣]*|무서[워운][가-힣]*|부담[가-힣]*|(?:마음|맘)에\\s?안\\s?[가-힣]+'],
  ['w', 'swap', '대신(?:에|할[가-힣]*|하는)?|바[꿔꾸꿀꿨꼈][가-힣]*|교체[가-힣]*|교환[가-힣]*|대체[가-힣]*|대안[가-힣]*|변경[가-힣]*|갈아[가-힣]*|체인지[가-힣]*'], ['w', 'other', '다른\\s?(?:거|걸|것|건|운동|종목|루틴|버전|기구|종류|방법|동작|기계|머신)[가-힣]*|딴\\s?(?:거|걸|건|운동|기구|종류|동작)[가-힣]*|비슷한\\s?(?:거|걸|것|운동|동작)?[가-힣]*|종류(?:를|만)?|딴\\s?걸로'],
  ['w', 'notime', '시간(?:이|도)?\\s?(?:별로\\s?|얼마\\s?|많이\\s?)?(?:없|부족|촉박|안\\s?되|모자라)[가-힣]*|빨리\\s?(?:끝|하고|가|마)[가-힣]*|바빠[가-힣]*|바쁜데|급해[가-힣]*|얼른\\s?끝[가-힣]*'],
  ['w', 'moretime', '시간(?:이)?\\s?(?:더|많|남|좀\\s?더|여유|넉넉)[가-힣]*(?:\\s?있[가-힣]*)?|여유\\s?있[가-힣]*'], ['w', 'only', '밖에(?:\\s?(?:없|못|안)[가-힣]*)?|뿐[가-힣]*'],
  ['w', 'less', '줄[여이일][가-힣]*|짧게[가-힣]*|단축[가-힣]*'], ['w', 'within', '(?:안|내|이내)(?:에|로)(?:\\s?끝[가-힣]*)?'], ['w', 'grow', '늘[려리릴][가-힣]*|길게[가-힣]*|연장[가-힣]*'],
  ['w', 'focus', '(?:좀\\s?)?더\\s?(?:많이|신경|집중|챙[겨기]|비중)[가-힣]*(?:\\s?써[가-힣]*)?|위주[가-힣]*|중심(?:으로|인)?|집중[가-힣]*(?:\\s?(?:공략|조[지져]|해)[가-힣]*)?|포커스[가-힣]*|메인(?:으로)?|비중\\s?(?:높|크|많|있)[가-힣]*|강조[가-힣]*|신경\\s?써[가-힣]*|챙[겨기길][가-힣]*|중점[가-힣]*|타[겟깃][가-힣]*|초점[가-힣]*|키우[가-힣]*|키워[가-힣]*|키울[가-힣]*|우선(?:으로)?|보강[가-힣]*|강화[가-힣]*|특히|많이|부족[가-힣]*|약해[가-힣]*|약한데|몰빵[가-힣]*|올인[가-힣]*|뿌[시셔][가-힣]*|조[지질져][가-힣]*'],
  ['w', 'avoid', '빼[고자줘서는줄버라면도]*(?:\\s?(?:줘|주[가-힣]+|버려))?|뺀|뺄[가-힣]*|제외[가-힣]*|말고|없이|제[끼낄][가-힣]*|(?:안|못)\\s?(?:할|하|해|쓰|들어가)[가-힣]*|하지\\s?(?:말|마)[가-힣]*|건너\\s?[뛰띄뛸뛴][가-힣]*|스킵[가-힣]*|생략[가-힣]*|없애[가-힣]*|제거[가-힣]*|쉴[가-힣]+|쉬자|쉬고\\s?싶[가-힣]*|쉬어야[가-힣]*|날려[가-힣]*|날리[가-힣]*|치워[가-힣]*|덜어[가-힣]*|뺐[가-힣]*|싫[가-힣]*|패스[가-힣]*|됐고|됐어|넘어가[가-힣]*|넘기[가-힣]*'],
  ['w', 'add', '(?:더\\s?)?(?:넣|추가|끼워|끼어|더해|붙여|섞어|포함|곁들)[가-힣]*'], ['w', 'more', '더(?=\\s|$)'], ['w', 'one', '하나(?!도\\s?(?:없|안|못))(?:씩만|씩|만|를|은|정도)?'],
  ['w', 'last1', '맨\\s?(?:뒤|마지막|끝)(?:에|으로|로)?|나중에?|마지막(?:에|으로)?|제일\\s?(?:뒤|끝|마지막)[가-힣]*|뒤로(?=\\s|$)|끝(?:에|으로)'], ['w', 'first1', '맨\\s?(?:앞|먼저)(?:에|으로)?|제일\\s?(?:먼저|앞)[가-힣]*|먼저|처음(?:에|으로)|앞(?:으로|에)|부터'],
  ['w', 'make', '짜(?:\\s?(?:줘|주|줄|봐|볼|달|죠|조|저|져)[가-힣]*|라|자|서|고|면|놔|줬[가-힣]*)?(?=\\s|$)|[자차]\\s?(?:줘|죠)(?:요)?(?=\\s|$)|만들[가-힣]*|만드[가-힣]*|추천[가-힣]*|구성[가-힣]*|뽑아[가-힣]*|골라[가-힣]*|정해\\s?[줘주][가-힣]*|세워[가-힣]*|설계[가-힣]*|짤[가-힣]*|생성[가-힣]*'],
  ['w', 'show', '(?:알려|보여)\\s?[줘주][가-힣]*'], ['w', 'load', '(?:불러|가져|꺼내|열어|켜|틀어|띄워|깔아|시작|펼쳐)(?:\\s?(?:와|오|줘|주|봐|볼|놔))?[가-힣]*'],
  ['w', 'do', '(?:하자|갈래|할래|할게|할께|할\\s?거|할꺼|해\\s?줘|해주|해보자|하고\\s?싶|해야|진행|가자|갈게|달리자|부탁)[가-힣]*'],
  ['w', 'routine', '루틴|프로그램|스케줄|운동표|메뉴|코스|하는\\s?날(?=\\s|$)'], ['w', 'saved', '저장(?:한|해\\s?둔|해둔|된)?'], ['w', 'my', '내(?=\\s|가슴|등|어깨|하체|이두|삼두|팔|푸쉬|풀|루틴|상체|전신|윗|복근|둔근)|나의|제(?=\\s)'],
  ['w', 'this', '(?:이|그|저|지금)\\s?(?:거|건|것|운동|기구|걸|종목)'], ['w', 're', '다시|새로운?|또(?=\\s)'],
  ['w', 'ok', '(?:오늘|지금|이번|요즘|내일|이제)(?:은|의|엔|도)?|그냥|좀|조금|한번|한\\s?번|제발|일단|그럼|그러면|근데|그리고|자(?=\\s)|음+(?=\\s)|어+(?=\\s)|아(?=\\s)|저기|야(?=\\s)|혹시|빨리|정도[가-힣]*|쯤|약|대략|짜리[가-힣]*|동안|시간[가-힣]?|운동[가-힣]{0,2}|데이|날|쪽[가-힣]{0,2}|부위[가-힣]?|부분[가-힣]?|있[가-힣]*|싶[가-힣]*|나(?:는|도|한테)?(?=\\s)|저(?:는|한테)?(?=\\s)|것[가-힣]?|거[가-힣]?(?=\\s|$)|걸로?|수(?=\\s)|할(?=\\s)|하는|하기|해서|하게|해(?=\\s|$)|하고|하면[가-힣]*|되[가-힣]*|으로|로(?=\\s|$)|만(?=\\s|$)|도(?=\\s|$)|및|그리구|랑(?=\\s|$)|이랑|와(?=\\s)|과(?=\\s)|줘[가-힣]*|주[라세][가-힣]*|줄래[가-힣]*|요(?=\\s|$)|에서|매일|맨날|코치님?|클로드|너무|진짜|딱|전부|다(?=\\s|$)|모두|전체[가-힣]*|모든|하나도|보내[가-힣]*|옮[겨기길][가-힣]*|미[뤄루룰][가-힣]*|맞[춰추출][가-힣]*|싹\\s?다|몽땅|모조리|들어[가간][가-힣]*|헬스장[가-힣]*|우리|여기[가-힣]*|저희|계열|종목[가-힣]*|그런|이런|말이?야|[돼되][가-힣]*|해도|했으면[가-힣]*|좋겠[가-힣]*|가능[가-힣]*|위한|용(?=\\s|$)|괜찮은|좋은|간단[가-힣]*|기본|느낌[가-힣]*|스타일[가-힣]*|싹|완전|확실[가-힣]*|확(?=\\s)|보통|적당[가-힣]*|안(?=\\s)|못(?=\\s)|쓰[가-힣]+|사용[가-힣]*|많은|세트|볼륨|이(?=\\s)|그(?=\\s)|기구[가-힣]?|랙[가-힣]?|남[가-힣]*']
].map(function (l) { return { t: l[0], v: l[1], r: l[2] && new RegExp(l[2], 'y') }; });
var PART = /(?:이랑|하고|랑|과|와|도|만으로|만|으로|로|에다가?|에는?|은|는|을|를|이|가|의|쪽|까지)+(?=\s|$|빼|위주|루틴|짜|중심|집중|말고|추가|넣|대신|먼저|자리)/y;
var TAIL = /\s?(?:운동|쪽|부위|부분|근육|데이|날)(이랑|하고|랑|도|만으로|만|으로|로|은|는|을|를|이|가|에)?(?=\s|$|부터)/y;
// 기구 + 조사('덤벨로')와 부위 + 기구('이두 머신')는 운동 이름이 아니에요
var NOTEX = ['덤벨로', '바벨로', '머신로', '케이블로', '스미스로', '이두머신', '삼두머신', '삼두케이블', '케이블삼두', '케이블후면', '목운동', '복근운동', '등운동', '어깨운동', '가슴운동', '하체운동', '이두운동', '삼두운동', '목뒤운동', '넥', '실로', '하이로', '운동', '그립', '유산소'];
var BARE = { '인클라인': 1, '인클': 1, '디클라인': 1, '디클': 1 };   // 각도만 말한 것. 운동 하나로 못 박지 않아요
function exAt(s, i) {
  var w = s.slice(i).split(' '), best = null, acc = '', pos = i, m, id;
  for (var n = 0; n < Math.min(5, w.length); n++) {
    pos += (n ? 1 : 0) + w[n].length; acc += w[n];
    var tries = [acc]; m = /(이랑|하고|랑|과|와|도|으로만|만|으로|로|은|는|을|를|이|가|부터|에다가?|의)$/.exec(acc); if (m && w[n].length > m[0].length) tries.push(acc.slice(0, -m[0].length));
    m = /(은|는|을|를|이|가)?(빼|대신|말고|넣|추가|먼저|자리|부터|위주|루틴|안할|나중|바꿔|랙).*$/.exec(acc); if (m && m.index && w[n].length > m[0].length) tries.push(acc.slice(0, m.index));
    for (var k = 0; k < tries.length; k++) { var raw = tries[k]; if (raw.length < 2 || has(NOTEX, raw)) continue; id = P.known(raw); if (id) { best = { id: id, end: pos - (acc.length - raw.length), raw: raw }; break; } }
  }
  return best;
}
function fuzzyEx(w) { // 살짝 틀린 이름. 소리가 아주 가까울 때만
  w = w.replace(/(이랑|하고|랑|도|만|으로|로|은|는|을|를)$/, ''); if (w.length < 3 || !/^[가-힣]+$/.test(w)) return null;
  var g = P.near(w, 2); return g[0] && g[0].d <= .22 && (!g[1] || g[1].d > g[0].d) ? g[0].id : null;
}
function lex(s) {
  var i = 0, out = [], bad = [];
  while (i < s.length) {
    if (s[i] === ' ') { i++; continue; }
    var hit = null, k, m, e, w, start = i === 0 || s[i - 1] === ' ';
    for (k = 0; k < LEX.length && !hit; k++) {
      var L = LEX[k];
      if (!L.r) { var x = exAt(s, i); if (x) hit = { t: 'ex', v: x.id, raw: x.raw, end: x.end }; continue; }
      L.r.lastIndex = i; m = L.r.exec(s); if (!m || !m[0]) continue;
      hit = { t: L.t, v: L.t === 'time' ? (L.v === 30 ? 30 : L.v === 1 ? num(m[1]) : num(m[1]) * 60 + (m[2] ? 30 : m[3] ? num(m[3]) : 0)) : m[1] && /count|days|freq|reps/.test(L.t) ? num(m[1]) : L.v, end: i + m[0].length };
    }
    e = s.indexOf(' ', i); e = e < 0 ? s.length : e; w = s.slice(i, e);
    if (!hit && start) { var f = fuzzyEx(w); if (f) hit = { t: 'ex', v: f, raw: w, fuzzy: true, end: e }; }
    if (!hit) { bad.push(w); out.push({ t: 'bad', v: w, at: i, end: e, p: '' }); i = e; continue; }
    hit.at = i; i = hit.end; hit.p = '';
    if (hit.t !== 'w' && hit.t !== 'level') { PART.lastIndex = i; m = PART.exec(s); if (m) { hit.p = m[0]; i += m[0].length; } }
    if (!hit.p && /^(split|part|tag|half|equip|move|comp)$/.test(hit.t)) { TAIL.lastIndex = i; m = TAIL.exec(s); if (m && !(/운동/.test(m[0]) && new RegExp('^\\s' + NUM + '\\s?(개|가지)').test(s.slice(TAIL.lastIndex)))) { i += m[0].length; hit.p = m[1] || ''; if (/날|데이/.test(m[0])) hit.day = true; } }
    out.push(hit);
  }
  return { T: out, bad: bad };
}
var ENT = { tag: 1, part: 1, split: 1, ex: 1, half: 1, equip: 1, joint: 1, move: 1, comp: 1 };
function entParts(e) { return e.t === 'split' ? SPLIT[e.v] : e.t === 'part' ? (e.v === '팔' ? ['이두', '삼두'] : [e.v]) : e.t === 'tag' ? [TAG[e.v].part] : e.t === 'ex' ? [partOf(e.v)] : []; }

function understand(text, ctx) { // 바꾸는 말은 루틴이 깔려 있을 때만. ctx.routine을 아예 안 주면 그냥 알려 줘요
  ctx = ctx || {}; var r = read(text, ctx); return r && r.needs && 'routine' in ctx && !ctx.routine ? null : r;
}
function read(text, ctx) {
  var s = norm(text); if (!s) return null;
  var lx = lex(s), T = lx.T, W = {};
  T.forEach(function (t, k) { if (t.t === 'w' && !(t.v in W)) W[t.v] = k; if (t.t === 'ex' && FAM[t.raw]) t.mv = FAM[t.raw]; });
  T.forEach(function (t, k) { var a = T[k - 1]; if (a && ENT[a.t] && !/로$/.test(a.p) && t.t === 'w' && t.v === 'this' && W.this === k) { t.v = 'ok'; delete W.this; } });   // '스쿼트 그거 빼요'
  function w(v) { return v in W; }
  function any(t) { return T.filter(function (x) { return x.t === t; }); }
  function ok(t) { return t && t.t === 'w' && t.v === 'ok'; }
  var make = w('make') && !(ctx.routine !== null && !T.some(function (t) { return /^(part|split)$/.test(t.t); }) && /^(추천|골라|정해|뽑아|만들)/.test(s.slice(T[W.make].at)) && (w('swap') || w('other') || w('taken') || w('none') || w('hate'))), E = T.filter(function (t) { return ENT[t.t]; });

  // ── '상부', '하부', '안쪽'은 함께 말한 부위로 정해요
  var base = E.filter(function (e) { return e.t === 'part' || e.t === 'split'; }).map(function (e) { return e.v; });
  T.forEach(function (t) { if (t.t !== 'half') return; t.t = 'tag'; var abs = has(base, '복근') && !has(base, '가슴'), back = has(base, '등') && !has(base, '가슴'); t.v = t.v === 'in' ? (has(base, '하체') ? 'adductors' : 'chest_mid') : t.v === 'up' ? (abs ? 'abs_upper' : 'chest_upper') : abs ? 'abs_lower' : back ? 'back_low' : 'chest_lower'; });

  // ── 기록하는 말은 건드리지 않아요
  var ed = !make && ctx.routine !== null && !any('kg').length ? edit(s, T, W, ctx) : null; if (ed === 'ask') return null; if (ed && ed !== 'new') return ed;
  if (any('kg').length || (any('sets').length && !make) || (any('reps').length && any('ex').length && !make)) return null;
  if (/(?:했(?:어|다|음|습니다|네|지|고|는데)|끝냈|끝났|완료|쳤어|들었어|뛰었|탔어|걸었)(?:요)?(?:\s|$)/.test(s) && !make && !w('again') && !w('pain')) return null;
  if (/(?:방금|마지막|아까)\s?(?:거|세트|것|기록|저장)|지워|삭제/.test(s) && !w('undo') && !make) return null;
  if (/^취소/.test(s)) return null;


  // (깔린 루틴에서 종류, 차례, 여럿을 골라 바꾸는 말은 edit에서)
  // ── 이어 말한 것끼리 묶기: '어깨랑 이두 빼고', '더 많이 윗가슴'
  function joined(a, b) { return /(이랑|랑|하고|과|와)$/.test(a.p) || /^(및|이랑|랑|하고|과|와|그리고|또)$/.test(s.slice(a.end + a.p.length, b.at).trim()); }
  function before(k, wide) { // k번째 낱말 바로 앞에 이어진 것들. wide면 '어깨 이두 빼고'처럼 그냥 늘어놓은 것도
    var g = [], z = k - 1, y; while (z >= 0 && (ok(T[z]) || T[z].t === 'w' && T[z].v === 'more')) z--;
    while (z >= 0 && ENT[T[z].t]) { g.unshift(T[z]); y = z - 1; while (y >= 0 && ok(T[y])) y--; if (y < 0 || !ENT[T[y].t] || !(joined(T[y], T[z]) || wide && y === z - 1 && !T[y].p)) break; z = y; }
    return g;
  }
  function after(k) { var z = k + 1, g = [], n; while (z < T.length && (ok(T[z]) || T[z].t === 'w' && T[z].v === 'more')) z++; while (z < T.length && ENT[T[z].t]) { g.push(T[z]); n = z + 1; while (n < T.length && ok(T[n])) n++; if (n >= T.length || !ENT[T[n].t] || !joined(T[z], T[n])) break; z = n; } return g; }
  T.forEach(function (t, k) {
    if (t.t !== 'w') return; var g;
    if (t.v === 'avoid') { g = before(k); var near = before(k, true), rest = E.filter(function (e) { return near.indexOf(e) < 0 && !e.out; }); if (rest.length && near.length > g.length && near.every(function (e) { return e.t !== 'split'; })) g = near; g.forEach(function (e) { e.out = true; }); }
    if (t.v === 'pain') before(k).forEach(function (e) { if (e.t === 'part' || e.t === 'joint' || e.t === 'tag') e.out = e.hurt = true; });
  });
  T.forEach(function (t, k) {
    if (t.t !== 'w') return; var g, strong = /위주|중심|집중|메인|포커스|몰빵|올인|타[겟깃]|중점|초점|많이|특히|비중|강조/.test(s.slice(t.at, t.end)) ? .6 : .5;
    if (t.v === 'focus') { g = before(k).filter(function (e) { return !e.out && !e.foc; }); if (!g.length) g = after(k).filter(function (e) { return !e.out; }); g.forEach(function (e) { if (e.t !== 'split' || e.v === 'upper') e.foc = strong; }); }
    if (t.v === 'first1' && make) before(k).forEach(function (e) { if (!e.out && e.t !== 'split') e.foc = e.foc || .5; });
    if (t.v === 'add' || t.v === 'more') before(k).forEach(function (e) { e.plus = true; });
  });

  var R = { intent: null, parts: [], split: null, focus: [], avoid: [], minutes: null, equipment: [], level: null, exercises: [], sure: true, heard: s };
  var pos = E.filter(function (e) { return !e.out; }), out = E.filter(function (e) { return e.out; });
  out.forEach(function (e) {
    if (e.hurt) R.avoid.push({ joint: e.t === 'tag' ? TAG[e.v].part : e.v });
    else if (e.t === 'split' || e.t === 'part') entParts(e).forEach(function (p) { R.avoid.push({ part: p }); });
    else if (e.t === 'tag') R.avoid.push({ muscle: e.v }); else if (e.t === 'ex') R.avoid.push({ exercise: e.v }); else if (e.t === 'equip') R.avoid.push({ equipment: e.v });
  });
  var time = any('time'); time.forEach(function (t) { var b = T[T.indexOf(t) - 1]; if (b && b.t === 'part' && b.v === '유산소' && (time.length > 1 || pos.length > 1)) R.cardio = t.v; else R.minutes = t.v; }); // '유산소 이십 분'은 유산소의 시간
  any('level').forEach(function (l) { if (R.level !== 'beginner') R.level = l.v; });
  if (any('goal').length) R.goal = 'strength';
  if (any('count').length) R.count = any('count')[0].v; else if (any('reps').length && any('reps')[0].v > 1 && make && !any('ex').length) R.count = any('reps')[0].v;
  if (any('days').length) R.days = any('days')[0].v;
  pos.forEach(function (e) { if (e.t === 'equip') R.equipment.push(e.v); if (e.fuzzy) R.sure = false; });
  R.equipment = uniq(R.equipment); if (R.equipment.length) R.avoid = R.avoid.filter(function (a) { return a.equipment !== 'free'; });

  var parts = pos.filter(function (e) { return e.t === 'part' || e.t === 'split' || e.t === 'tag'; }), exs = pos.filter(function (e) { return e.t === 'ex'; });
  var routine = w('routine') || w('saved'), laid = !!ctx.routine, M = make || (w('show') && routine && !w('saved') && !w('my'));
  function done(intent) {
    R.intent = intent; if (!has(['make', 'load', 'again'], intent)) R.needs = 'routine';
    var junk = lx.bad.filter(function (x) { return x.length > 1; }).length; if (junk > 1 || (junk && T.length - lx.bad.length < 3)) R.sure = !!(ctx.routine && R.needs && E.length && junk < 4); if (lx.bad.length) R.unused = lx.bad.join(' ');
    if (intent === 'make') whole(); else {
      R.exercises = uniq(exs.map(function (e) { return e.v; })); parts.forEach(function (e) { if (e.t === 'split') R.split = e.v; if (e.t === 'tag') R.focus.push({ muscle: e.v, weight: 1 }); R.parts = R.parts.concat(entParts(e)); }); R.parts = uniq(R.parts);
    }
    return R;
  }
  function whole() { // 새로 짜기: 부위, 분할, 위주를 정리
    var S = parts.filter(function (e) { return e.t === 'split'; }), plain = parts.filter(function (e) { return e.t === 'part' && !e.foc; }), all = [], give = [], more = [], kinds = uniq(S.map(function (e) { return e.v; }));
    S.forEach(function (e) { all = all.concat(SPLIT[e.v]); });
    if (kinds.length === 1) R.split = kinds[0];
    else if (has(kinds, 'push') && has(kinds, 'pull') && plain.some(function (e) { return e.v === '하체'; })) { R.days = 3; all = []; plain = []; }
    else if (has(kinds, 'full')) { R.split = 'full'; all = SPLIT.full; } else if (kinds.length) { R.split = 'upper'; all = SPLIT.upper; }
    plain.forEach(function (e) { var p = entParts(e); if (e.plus || /도$/.test(e.p)) more = more.concat(p); else give = give.concat(p); });
    var allow = uniq(all.concat(has(all, '후면') ? ['어깨'] : []));
    if (!all.length) R.parts = give.concat(more); else if (!give.length) R.parts = all.concat(more);
    else if (R.split === 'upper' && has(give, '하체')) { R.split = 'full'; R.parts = SPLIT.full.concat(more); }
    else if (give.every(function (p) { return has(allow, p); })) R.parts = give.concat(more); else R.parts = all.concat(give, more); // '푸쉬(어깨 및 가슴)'은 그 둘만
    if (R.split === 'pull') R.parts = R.parts.map(function (p) { return p === '어깨' ? '후면' : p; });
    var tags = parts.filter(function (e, i) { return e.t === 'tag' && !parts.some(function (x, j) { return j !== i && x.t === 'tag' && x.v === e.v && (j < i ? x.foc || !e.foc : x.foc && !e.foc); }); }), hadParts = R.parts.length > 0, loose = tags.filter(function (e) { return !e.foc; });
    exs.forEach(function (e) { // 이름을 말한 운동 + 위주 = 그 운동의 근육
      var sl = slotOf(e.v), tg = sl && TAG[SLOT[sl].tag] ? SLOT[sl].tag : null;
      if (tg && (e.foc || BARE[e.raw] && hadParts && !e.plus)) { R.focus.push({ muscle: tg, weight: e.foc || .5 }); if (!hadParts) R.parts.push(SLOT[sl].part); if (!BARE[e.raw]) R.exercises.push(e.v); } else R.exercises.push(e.v);
    });
    tags.forEach(function (e) {
      var p = TAG[e.v].part, wgt = e.foc; if (wgt && !hadParts && tags.length === 1 && has(SMALL, e.v)) wgt = 1;
      if (e.v === 'delt_rear' && R.split === 'pull') { if (e.foc) R.focus.push({ part: '후면', weight: wgt }); if (!has(R.parts, '후면')) R.parts.push('후면'); return; }
      if (!wgt) wgt = /만/.test(e.p) || (!R.split && has(SMALL, e.v) && !has(give, p)) || (!hadParts && loose.length > 1) || (hadParts && !has(R.parts, p)) ? 1 : .6; // '가슴이랑 후면 어깨' = 어깨는 후면만
      R.focus.push({ muscle: e.v, weight: wgt }); if (!has(R.parts, p)) R.parts.push(p);
    });
    parts.forEach(function (e) { if (e.t === 'part' && e.foc) entParts(e).forEach(function (p) { if (p === '어깨' && R.split === 'pull') p = '후면'; R.focus.push({ part: p, weight: e.foc }); if (!has(R.parts, p)) R.parts.push(p); }); });
    R.parts = uniq(R.parts); if (R.split) { var so = SPLIT[R.split]; R.parts = so.filter(function (p) { return has(R.parts, p); }).concat(R.parts.filter(function (p) { return !has(so, p); })); } if (R.parts.length === 1) { R.focus = R.focus.filter(function (f) { return f.part !== R.parts[0]; }); if (R.parts[0] === '하체' && !R.split) R.split = 'legs'; }
    if (!R.parts.length && exs.length) R.parts = uniq(R.exercises.map(partOf));
    var cut = R.avoid.filter(function (a) { return a.part; }).map(function (a) { return a.part; }); if (has(cut, '어깨')) cut.push('후면'); R.parts = R.parts.filter(function (p) { return !has(cut, p); });
    R.focus = R.focus.filter(function (f, k) { return !(f.part && has(cut, f.part)) && R.focus.findIndex(function (g) { return g.part === f.part && g.muscle === f.muscle; }) === k; });
    if (R.days === 1) { R.split = 'full'; delete R.days; R.parts = SPLIT.full.slice(); }
    if (w('weak') && !R.parts.length) R.weak = true; if (w('re') || w('other')) R.reroll = true;
  }

  // ── 갈래. 위에서부터 먼저
  if (ed === 'new' || (ctx.routine && !M && parts.length && !out.length && !w('add') && !w('more') && (any('time').length || w('less') || w('notime')) && !sameParts(ctx.routine, parts))) { if (!R.minutes && (w('less') || w('notime'))) R.minutes = 30; return done('make'); } // 다른 부위를 말하면 새 루틴
  if ((w('undo') || w('undoall')) && !(make && parts.length)) { R.intent = 'undo'; R.needs = 'routine'; if (w('undoall')) R.all = true; return R; }
  if (w('pain') && !M) { if (!R.avoid.some(function (a) { return a.joint; }) || exs.length || lx.bad.length) return null; return done(parts.length && !laid && (w('do') || routine) ? 'make' : 'pain'); }
  if (ctx.routine && !M && !routine && !any('time').length && w('do') && parts.length && !out.length && parts.every(function (e) { return /도$|까지$/.test(e.p); })) return done('add'); // '이두도 하자'
  if (!M && w('again') && (w('last') || w('load') || w('re') || routine)) return done('again');
  if (!M && w('last') && w('load')) return done('again');
  if (!M && (w('taken') || ((exs.length || w('this') || any('equip').length) && /(?:랙|기구|머신|벤치|자리)[이가]?\s?없(?:어|네|다|는데)/.test(s)))) { done('swap'); R.taken = true; var rt = pos.filter(function (e) { return e.t === 'equip' && /로$|로만$/.test(e.p); })[0]; if (rt) R.to = { equipment: rt.v }; else if (R.equipment.length && !R.exercises.length) R.busy = R.equipment; R.equipment = []; return R; }
  if (!M && (w('swap') || w('other') || (out.length && /말고/.test(s) && (exs.length || R.equipment.length))) && !(parts.length && !exs.length && !out.length && !laid)) {
    var from = out.filter(function (e) { return e.t === 'ex'; }), pre = exs; // '벤치 말고 체프로', '벤치 대신 덤벨로', '이거 머신으로'
    if (!from.length) { from = exs.filter(function (e) { return !/로$/.test(e.p); }).slice(0, 1); pre = exs.filter(function (e) { return from.indexOf(e) < 0; }); }
    var be = pos.filter(function (e) { return e.t === 'equip'; }), fe = out.filter(function (e) { return e.t === 'equip'; })[0];
    done('swap'); R.avoid = []; R.equipment = []; R.exercises = from.map(function (e) { return e.v; });
    if (pre.length) R.to = { exercise: pre[pre.length - 1].v }; else if (be.length) R.to = { equipment: be[be.length - 1].v }; if (fe) R.busy = [fe.v]; return R;
  }
  if (!M && !(parts.length && !laid && !out.length) && !(any('time').length && lx.bad.length)) { // 시간 말은 모르는 낱말이 섞이면 안 들어요 ('10분 뒤에 알려줘')
    var T0 = R.minutes, fit = /맞[춰추출]/.test(s), minus = w('less') || (fit && T0) || w('notime') || w('only') || w('within'), plus = w('moretime') || w('grow') || (T0 && w('more'));
    if (T0 && plus && !w('only')) { done('longer'); if (w('more') || !/(?:시간|분|반)\s?(?:으로|까지)/.test(s)) { R.by = T0; R.minutes = null; } return R; }
    if ((minus && (T0 || w('notime') || w('less') || R.count)) || (T0 && laid && T.every(function (x) { return x.t === 'time' || ok(x) || x.t === 'w' && x.v === 'do'; }))) { done('shorter'); if (fit) R.fit = true; if (T0 && w('less') && !/(?:시간|분|반)\s?(?:으로|까지|안)|짧게|밖에/.test(s)) { R.by = T0; R.minutes = null; } return R; }
    if (plus || (!E.length && /(?:조금|좀)\s?더\s?(?:하|할)/.test(s))) return done('longer');
  }
  if (!M && !routine && (exs.length || parts.length || w('this')) && (w('last1') || w('first1')) && !w('avoid')) { done(w('add') ? 'add' : 'order'); if (w('this')) R.current = true; R.place = w('last1') && !(w('first1') && W.first1 > W.last1) ? 'last' : 'first'; return R; }
  if (!M && w('avoid') && (out.length || w('this')) && !(parts.length && (routine || w('do') || R.split || !laid)) && !(pos.length && routine)) { done('drop'); if (!out.length) R.current = true; return R; }
  if (!M && !routine && (w('add') || w('more')) && (parts.length || exs.length)) return done('add');
  // 저장한 루틴: '내 가슴 루틴', '가슴 루틴 시작'. 이름이 맞는 것이 있으면 name
  var found = saved(parts, s, ctx.routines || []), bare = !R.focus.length && !R.minutes && !R.equipment.length && !out.length && !R.level && !parts.some(function (e) { return e.foc; });
  if (!M && ((routine && (w('my') || w('load') || w('saved') || w('show'))) || (w('load') && parts.length && !exs.length) || (bare && parts.length && found && (routine || w('do'))))) { done('load'); R.name = found; return R; }
  if (!M && R.level && !E.length && !routine) return R.level === 'beginner' ? null : done(R.level);
  if (M || w('what') || (w('weak') && w('do'))) return done('make');
  if (routine && (parts.length || R.days || R.equipment.length || R.level || R.minutes)) return done('make');
  if (parts.length && (w('do') || R.minutes || R.equipment.length || R.level || out.length || parts.some(function (e) { return e.foc || e.t === 'split' || e.day; }))) { done('make'); if (!w('do') && !R.minutes) R.sure = false; return R; }
  if (R.days) return done('make');
  return null;
}
// '컬', '로우'처럼 한 무리를 부르는 말 → 이름으로 가르기
var FAM = { '플라이': 'fly', '풀다운': 'pulldown', '레그레이즈': null };
var MOVE = { press: ['프레스', /프레스/, /레그/], fly: ['플라이', /플라이|펙덱/, /리어|리버스/], curl: ['컬', /컬$/, /레그컬|노르딕/], row: ['로우', /로우$|하이로우/, /업라이트/], raise: ['레이즈', /레이즈$/, /레그|카프|햄/], ext: ['익스텐션', /익스텐션$/, null], pulldown: ['풀다운', /풀다운$/, /암풀/] };
function moveOf(ex, mv, strict) { var n = D.byId(ex).name, m = MOVE[mv]; return m[1].test(n) && !(strict && m[2] && m[2].test(n)); }
function sameParts(r, es) { if (!r.parts) return false; var a = uniq(flat(es.map(entParts))); return a.length === r.parts.length && a.every(function (p) { return has(r.parts, p); }); }
var KIND = { equip: 1, ex: 1, move: 1, comp: 1, nth: 1, part: 1, split: 1, tag: 1 }, SAY1 = ['', '하나', '둘', '셋', '넷'];
/* 깔린 루틴에서 골라 바꾸는 말. 무엇을(from) · 무엇으로(to) · 건드리지 않을 것(spare) · 어떻게(동사)를 따로 찾아서 말의 차례가 달라도 돼요.
   지금까지 하던 말(운동 하나, 부위 빼기)은 null → 아래 갈래가 그대로 맡아요. 'new' = 다른 부위로 새로 */
function edit(s, T, W, ctx) {
  function w(v) { return v in W; }
  function txt(t) { return s.slice(t.at, t.end); }
  if (/(?:했(?:어|다|음|습니다|네|지|고|는데)|끝냈|끝났|완료|쳤어|들었어|뛰었|탔어|걸었)(?:요)?(?:\s|$)/.test(s)) return null;
  if (/(?:빼|바꾸|줄이|없애|건드리)지\s?(?:마|말아|않)/.test(s) && !w('rest')) return 'ask';                 // '빼지 마'를 빼라는 말로 듣지 않게
  if (w('undo') || w('undoall') || w('pain') && !((w('swap') || w('other')) && T.some(function (t) { return /^(ex|equip|move|nth)$/.test(t.t); }))) return null;
  var laid = ctx.routine, K = T.filter(function (t, k, all) { return KIND[t.t] && !(w('pain') && /^(part|tag)$/.test(t.t)) && !(t.t === 'equip' && t.v === 'home' && all.some(function (x) { return x.t === 'equip' && x.v !== 'home'; })); }), time = T.some(function (t) { return t.t === 'time'; }), junk = T.filter(function (t) { return t.t === 'bad' && t.v.length > 1; }).length;
  if (junk > 3) return null;
  if (!K.length && !time && !w('make') && !w('swap') && (!w('this') || /많|길|짧/.test(s)) && /너무|좀|많이|벌써|운동이|루틴이|이거|오늘|양이|개수/.test(s)) { // 느낌으로 하는 말
    var feel = /힘들(?!게)|지[쳤친치]|빡[세센](?!게)|벅[차찬]|무리/.test(s) ? 'light' : /많(?:아|은|네|다|지)|길(?:어|다|네|은)/.test(s) && !/사람|시간/.test(s) ? 'shorter' : /짧(?:아|다|네|은)|적(?:어|다|네|은)/.test(s) ? 'longer' : /쉬[워운]|쉽(?:다|네)|널널/.test(s) ? 'hard' : null; if (feel) return base(feel);
  }
  if (junk > 1 && !K.length) return null;

  // ── 두 마디: '어깨 빼고 이두 넣어줘', '케이블 바꾸고 이십 분으로 줄여줘'
  var cut = !ctx.half && /^(.+?(?:빼|바꾸|줄이|늘리|넣|추가하|교체하|대체하|변경하|없애|올리|보내|미루)고)\s(?:그리고\s)?(.+)$/.exec(s);
  if (cut && !/^(?:다|전부|나머지|싹|모두|그)(?:\s|$)/.test(cut[2])) {
    var sub = Object.assign({}, ctx, { half: true }), one = read(cut[1], sub), two = read(cut[2], sub), kinds = function (q) { return uniq(lex(q).T.filter(function (t) { return KIND[t.t]; }).map(function (t) { return t.t === 'part' || t.t === 'tag' ? 'part' : t.t; })); }, k1 = kinds(cut[1]), k2 = kinds(cut[2]);
    if (one && two && one.needs && two.needs && (k2.length || /shorter|longer|light|hard|sets/.test(two.intent)) && !(one.intent === 'drop' && two.intent === 'add' && k1.some(function (x) { return x !== 'part' && has(k2, x); })) && !(one.intent === 'drop' && two.intent === 'swap')) { one.then = two; one.heard = s; return one; }
  }

  // ── 세트 수: '벤치 한 세트 줄여줘', '다 세 세트로'
  var sm = new RegExp('(' + NUM + ')\\s?(?:세트|셋트)(씩)?(으로|로)?').exec(s), less = w('less') || w('avoid') && /빼|덜|없애/.test(s), up = w('grow') || w('more') || w('add');
  if ((sm || /세트/.test(s)) && !time && !/방금|아까|마지막\s?세트|몇\s?세트/.test(s) && (less || up || sm && (sm[3] || sm[2] && (w('do') || /만/.test(s)) || K.length && /할래|할게|하자|해\s?줘|해주/.test(s)) && (w('swap') || w('do') || K.length || /통일|맞[춰추]|전부|모두|다\s|^\S+\s\S+$/.test(s)) || /세트[가는]?\s?(?:수가?\s?)?(?:너무|좀)?\s?많/.test(s)) && !T.some(function (t) { return t.t === 'reps'; })) {
    var q0 = base('sets'); q0.sel = groups(K.filter(function (t) { return t.t !== 'split'; })); if (sm && (sm[3] || !less && !up)) q0.n = num(sm[1]); else q0.by = (up && !less ? 1 : -1) * (sm ? Math.min(3, num(sm[1])) : 1);
    if (q0.n > 8 || q0.n < 1) return null; return q0;
  }
  if (sm) return null;

  // ── 동사
  function avoidKind(x) { return /^(?:빼|뺀|뺄|뺐|제외|제거|없애|생략|스킵|건너|패스|넘|제[끼낄껴]|날[려리]|쉴|쉬|치워|덜|됐)/.test(x) ? 'drop' : /^(?:말고|없이)/.test(x) ? 'not' : /^(?:싫|못)/.test(x) ? 'hate' : 'dont'; }
  function verb(t) { return t.t !== 'w' ? null : t.v === 'avoid' ? avoidKind(txt(t)) : t.v === 'swap' ? (/^(?:대신(?:에)?|대체(?:로)?)$/.test(txt(t)) && T.indexOf(t) < T.length - 1 ? 'not' : 'swap') : t.v === 'other' ? 'swap' : /^(?:none|hate|taken|keep|who)$/.test(t.v) ? (t.v === 'who' ? null : t.v) : null; }
  var V = {}, last = null; T.forEach(function (t, k) { var v = verb(t); if (v) { V[v] = V[v] === undefined ? k : V[v]; if (v !== 'keep') last = v; } });
  if (/지워|삭제/.test(s) && !/방금|마지막|아까/.test(s) && K.length) { V.drop = T.length; last = 'drop'; }
  if (w('first1') || w('last1')) { if (!K.some(function (t) { return t.t === 'nth' || t.t === 'move' || t.t === 'comp' || t.t === 'equip'; }) && !/순서/.test(s) || w('add') || V.swap !== undefined || V.drop !== undefined) { /* 아래로 */ } else { var qo = base('order'); qo.sel = groups(K); qo.place = w('last1') ? 'last' : 'first'; return qo.sel.length ? qo : null; } }
  if (/순서|자리\s?바[꿔꾸]/.test(s) && K.length === 2 && w('swap')) { var qs = base('order'); qs.sel = groups(K); qs.place = 'switch'; return qs; }
  if (/순서|거꾸로/.test(s)) return null;

  // ── 무엇을, 무엇으로, 그대로 둘 것
  var spare = [], from = [], to = [], sep = -1, all = /(?:^|\s)(?:다|전부|모두|싹\s?다|싹|모조리|몽땅|전체|전체적으로|통째로)(?=\s|$)/.test(s) || w('rest');
  function pos(t) { return T.indexOf(t); }
  if (V.keep !== undefined) { for (var z = V.keep - 1; z >= 0 && (KIND[T[z].t] || T[z].t === 'w' && /^(ok|one)$/.test(T[z].v) || T[z].t === 'reps' || T[z].t === 'bad' && T[z].v.length < 2); z--) if (KIND[T[z].t]) spare.unshift(T[z]); }
  var ex1 = /^(.*?)\s?(?:빼고|말고|제외하고|빼고는|제외하고는|외에)\s(?:나머지|전부|다(?=\s|$)|싹|모두|모조리|그\s?외)/.exec(s);   // '벤치 빼고 다 바꿔줘'
  if (ex1 && (V.swap !== undefined || w('rest') || /바[꿔꾸]/.test(s))) { spare = K.filter(function (t) { return t.at < ex1[1].length; }); all = true; if (last !== 'swap' && /빼[^고]*$/.test(s.slice(ex1[0].length))) last = 'drop'; }
  var F = K.filter(function (t) { return spare.indexOf(t) < 0; });
  function isTo(t) { var nx = K[K.indexOf(t) + 1]; if (nx && !t.mv && nx.t === t.t && /(?:랑|하고|과|와)$/.test(t.p) && isTo(nx)) return true; if (/로$/.test(t.p) && /^\s?(?:하는|할\s?수\s?있는|되는|할)\s?(?:거|걸|것|운동)?(?:으로|로)(?:\s|$)/.test(s.slice(t.end + t.p.length))) return true; return /(?:로|로만)$/.test(t.p) && !/^\s?(?:하는|하던|된|되는|있는|할\s수\s있는|할(?!\s수))\s/.test(s.slice(t.end + t.p.length)); }
  T.forEach(function (t, k) { var v = verb(t); if (sep < 0 && /^(?:drop|not|none|hate|taken|dont)$/.test(v) && F.some(function (x) { return pos(x) < k; }) && F.some(function (x) { return pos(x) > k; })) sep = k; });
  F.forEach(function (t) { if (isTo(t) || (sep >= 0 && pos(t) > sep && !(last === 'drop' && verb(T[sep]) !== 'not' && V.drop !== sep) && !(/^(?:none|hate|taken)$/.test(last) && V[last] !== sep))) to.push(t); else from.push(t); });
  if (sep < 0 && V.not !== undefined && !from.length && to.length > 1) from = [to.shift()];
  var one = K.length || all || w('this') ? countOf() : 0, only = K.length && !V.keep && K.some(function (t) { return /만$/.test(t.p) && !/로만$/.test(t.p); }), ownly = F.length === 1 && F[0].t === 'equip' && (/로만$|만$/.test(F[0].p) || w('only'));
  function countOf() { var c = T.filter(function (t) { return t.t === 'reps' || t.t === 'count' || t.t === 'w' && t.v === 'one'; }).pop(); if (c && c.t !== 'w') return c.t === 'reps' && !c.v ? 0 : null !== c.v && c.v < 9 ? c.v : 0; return w('one') ? 1 : 0; }
  if (T.some(function (t) { return t.t === 'reps' && !/개|번/.test(txt(t)); })) return null;
  function base(i) { return { intent: i, needs: 'routine', parts: [], split: null, focus: [], avoid: [], minutes: null, equipment: [], level: null, exercises: [], sure: !K.some(function (t) { return t.fuzzy; }), heard: s }; }
  function group1(t) { return t.t === 'equip' ? { equip: t.v } : t.t === 'move' ? { move: t.v } : t.mv ? { move: t.mv } : t.t === 'ex' ? { ex: t.v } : t.t === 'comp' ? { comp: t.v } : t.t === 'nth' ? { nth: nthOf(t) } : t.t === 'tag' ? { muscle: t.v } : { parts: entParts(t) }; }
  function nthOf(t) { if (t.v) return t.v; var m = /(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\d+|[일이삼사오육칠팔])/.exec(txt(t).replace(/^.*에서/, '')), v = m[1] === '첫' ? 1 : num(m[1]); return /에서/.test(txt(t)) ? -v : v; }
  function groups(ts) { // 붙여 말한 '가슴 케이블 운동'은 둘 다 맞는 것, '벤치랑 플라이'는 둘 중 하나
    var g = []; ts.forEach(function (t, i) { var a = ts[i - 1], x = group1(t), k = Object.keys(x)[0], cur = g[g.length - 1]; if (a && cur && !(k in cur) && k !== 'nth' && k !== 'ex' && !cur.ex && !cur.nth && pos(t) === pos(a) + 1 && !/(?:이랑|랑|하고|과|와|도|은|는)$/.test(a.p)) cur[k] = x[k]; else g.push(x); }); return g;
  }
  var plain = from.length && from.every(function (t) { return (t.t === 'ex' || t.t === 'part' || t.t === 'tag' || t.t === 'split') && !t.mv; }) && groups(from).every(function (g) { return Object.keys(g).length === 1; }), exOnly = from.length && from.every(function (t) { return t.t === 'ex' && !t.mv; }), partTo = to.filter(function (t) { return t.t === 'part' || t.t === 'split'; });
  var many = /(?:너무|좀|이렇게|개수가?|운동이)\s?많(?:아|은|네|다|지)/.test(s);

  if (V.swap !== undefined && from.length && !to.length && from.every(function (t) { return /part|split|tag/.test(t.t); }) && /(?:루틴|하는\s?날|프로그램|코스)(?:으로|로)/.test(s)) return 'new';
  // ── 부위를 바꾸기: '하체로 바꿔줘', '가슴 말고 등'
  if (partTo.length && (V.swap !== undefined || V.not !== undefined || w('do')) && !from.some(function (t) { return !/part|split|tag/.test(t.t); })) {
    var fp = uniq(flat(from.map(entParts))), rp = laid && laid.parts || [];
    if (fp.length && V.not === undefined && rp.length > fp.length && fp.every(function (p) { return has(rp, p); })) { var d = base('drop'); d.avoid = fp.map(function (p) { return { part: p }; }); d.sel = [{ parts: fp }]; d.then = base('add'); d.then.parts = uniq(flat(partTo.map(entParts))); d.then.kind = { parts: d.then.parts }; d.then.one = 'same'; return d; }
    from.forEach(function (e) { e.out = true; }); return 'new';
  }
  if (w('focus') && from.length === 1 && from[0].t === 'equip' && !to.length && (!last || last === 'swap')) { to = from; from = []; }
  var act = null;
  if (V.keep !== undefined && !from.length && !to.length && !all && (spare.length || one) && /^(?:남|살)/.test(txt(T[V.keep]))) act = 'keep';
  else if (to.length && (last || from.length || w('do') || w('add') || sep >= 0 || ownly || w('focus') || w('ok') && !K.some(function (t) { return t.t === 'part' || t.t === 'split'; }))) act = 'swap';
  else if (V.swap !== undefined) act = 'swap';
  else if (V.drop !== undefined && w('add') && V.drop < W.add && !to.length) act = 'swap';                 // '케이블 빼고 채워 넣어줘'
  else if (V.drop !== undefined) act = 'drop';
  else if (last === 'dont') act = from.length && from.every(function (t) { return t.t === 'equip'; }) ? 'swap' : 'drop';
  else if (last) act = 'swap';
  else if (ownly) { act = 'swap'; to = from.length ? from : to; from = []; }
  else if (only && !time && !w('add') && !w('less')) act = 'keep';
  else if (!time && (w('less') || many) && (from.length || one)) act = 'drop';
  else if (!time && (w('add') || w('more') || w('grow')) && K.length) act = 'add';
  else if (w('focus') && from.length === 1 && from[0].t === 'equip') { act = 'swap'; to = from; from = []; }
  if (!act) return null;

  // 하던 말은 하던 대로
  var R;
  if (act === 'add') {
    if (from.every(function (t) { return t.t === 'part' || t.t === 'tag' || t.t === 'split' || t.t === 'ex' && !t.mv; }) && groups(from).every(function (g) { return Object.keys(g).length === 1; })) return null;
    R = base('add'); R.kind = Object.assign.apply(null, [{}].concat(groups(from.concat(to)))); R.one = one || 1; R.parts = R.kind.parts || []; if (R.kind.ex) return null; if (w('last1')) R.place = 'last'; else if (w('first1')) R.place = 'first'; return R;
  }
  if (act === 'keep') { R = base('keep'); R.sel = groups(spare.length ? spare : from); if (!R.sel.length) R.sel = [{ all: 1 }]; R.one = one; if (R.sel.every(function (g) { return g.parts && !g.comp && !g.equip && !g.move; }) && !spare.length) return null; return R; }
  if (act === 'drop' && plain && exOnly && (w('less') || many) && V.drop === undefined) { R = base('sets'); R.sel = groups(from); R.by = -1; return R; }
  if (act === 'drop' && plain && !one && !all && !spare.length && !/지워|삭제/.test(s) && V.drop !== undefined || act === 'drop' && plain && last === 'dont' && !one) return null;
  if (!K.length && (w('taken') || w('none'))) return null;
  if (act === 'swap' && V.none !== undefined && /고장/.test(s) && !w('swap') && !w('other') && from.every(function (t) { return t.t === 'ex'; })) return null;   // '레그프레스 고장 났어'는 물어봐요
  if (w('this') && !from.length && !all && !one && !spare.length && to.length === 1 && to[0].v !== 'free' && to[0].t !== 'move') return null;
  if (!from.length && !to.length && !all && !one && !spare.length) {
    if (laid && act === 'swap' && V.swap !== undefined && !w('other') && !w('this') && !w('taken') && !w('hate') && !/루틴|프로그램/.test(s)) return 'ask';
    if (w('this') || w('other') || w('taken')) return w('hate') || V.hate !== undefined || V.none !== undefined ? Object.assign(base('swap'), { current: true }) : null;
    return /루틴|프로그램/.test(s) && V.swap !== undefined ? Object.assign(base('make'), { needs: null, reroll: true }) : null;
  }
  if (act === 'swap' && !spare.length && !all && !one && from.length === 1 && exOnly && !junk && (!to.length || to[to.length - 1].t === 'ex' || to[to.length - 1].t === 'equip' && to[to.length - 1].v !== 'free') && (w('swap') || w('other') || w('taken') || V.not !== undefined) && !w('pain')) return null;
  if (act === 'swap' && all && !from.length && !to.length && !spare.length && !one) return Object.assign(base('make'), { needs: null, reroll: true });

  R = base(act); R.one = one; R.sel = groups(from); R.spare = groups(spare);
  if (!R.sel.length && !(w('this') && !all)) R.sel = [{ all: 1 }]; else if (!R.sel.length) R.current = true;
  if (act === 'drop') { from.forEach(function (t) { if (t.t === 'ex') R.avoid.push({ exercise: t.v }); else if (t.t === 'equip') R.avoid.push({ equipment: t.v }); else if (t.t === 'tag') R.avoid.push({ muscle: t.v }); else if (t.t === 'part' || t.t === 'split') entParts(t).forEach(function (p) { R.avoid.push({ part: p }); }); }); if (V.drop === undefined && !one && last !== 'dont') R.one = 1; if (R.one || R.sel.some(function (g) { return Object.keys(g).length > 1; })) R.avoid = []; if (!from.length && !one && !spare.length) return null; return R; }
  R.exercises = from.filter(function (t) { return t.t === 'ex'; }).map(function (t) { return t.v; });
  var eqf = uniq(from.filter(function (t) { return t.t === 'equip'; }).map(function (t) { return t.v; })); if (eqf.length) R.busy = eqf;
  if (V.taken !== undefined || V.none !== undefined && exOnly) R.taken = true; else if (eqf.length && !one && R.sel.every(function (g) { return !g.equip || Object.keys(g).length === 1; })) R.gone = true;
  to.forEach(function (t) { R.to = R.to || {}; if (t.t === 'ex' && !t.mv) R.to.exercise = t.v; else if (t.t === 'equip') R.to.equipment = t.v; else if (t.t === 'move' || t.mv) R.to.move = t.mv || t.v; else if (t.t === 'comp') R.to.comp = t.v; else if (t.t === 'tag') R.to.muscle = t.v; else if (t.t === 'part') R.to.parts = entParts(t); });
  if (R.to && R.to.move && R.sel.some(function (g) { return g.move === R.to.move; })) { delete R.to.move; if (!Object.keys(R.to).length) delete R.to; }
  if (w('pain')) R.hurt = true;
  if (ownly && !from.length) R.just = true;
  return R;
}
function saved(parts, s, names) {
  function k(x) { return norm(x).replace(/\s|루틴|하는날|데이|날/g, '').replace(/다리/g, '하체').replace(/엉덩이|힙/g, '둔근').replace(/코어/g, '복근'); }
  function ents(n) { return lex(norm(n)).T.filter(function (t) { return t.t === 'part' || t.t === 'split' || t.t === 'tag'; }); }
  var f = k(s), hit = names.filter(function (n) { return k(n).length > 1 && f.indexOf(k(n)) >= 0; }).sort(function (a, b) { return b.length - a.length; });
  if (hit.length) return hit[0]; if (!parts.length) return names.length === 1 ? names[0] : null;
  hit = names.filter(function (n) { var e = ents(n); return parts.every(function (p) { return e.some(function (x) { return x.t === p.t && x.v === p.v; }); }); });
  return hit.sort(function (a, b) { return ents(a).length - ents(b).length; })[0] || null;
}

/* ═════════ 3. 루틴 만들기 ═════════ */
function dayNo(d) { var a = String(d).split('-'); return Math.round(Date.UTC(+a[0], a[1] - 1, +a[2]) / 864e5); }
var REP = { main: [6, 10], second: [8, 12], iso: [10, 15], high: [12, 20] };
function repsOf(ex, slot, c, first, req) {
  var e = D.byId(ex); if (e.type === 'time') return null;
  if (req.goal === 'strength' && c && first && slot !== 'uni' && slot !== 'guni') return [3, 5];
  if (slot === 'dead' || slot === 'gdead') return [5, 8];
  if (ex === 'pullup' || ex === 'chinup') return [5, 10];
  if (/h/.test(EQ[ex] || '')) return REP.high;
  if (/^(side|calf|calf2|abd|adduct|kick|rear2|crunch|raise|twist|wrist|wrist2|ext)$/.test(slot)) return REP.high;
  return c ? (first && req.level !== 'beginner' ? REP.main : REP.second) : REP.iso;
}
function restOf(slot, c, reps) { return reps && reps[1] <= 5 || slot === 'dead' || slot === 'gdead' ? 180 : c ? 120 : /^(crunch|raise|brace|twist|calf|calf2|wrist|wrist2)$/.test(slot) ? 60 : 75; }
function itemMin(it) { if (it.slot === 'cardio') return it.done ? 0 : Math.round(it.sec / 60) + 1; var left = it.sets - (it.done || 0); return left <= 0 ? 0 : (it.done ? 0 : 1) + left * (Math.max(40, it.sec || 0) + it.rest) / 60; }
function started(items) { return items.some(function (i) { return i.done; }); }
function total(items) { return (started(items) ? 0 : 5) + items.reduce(function (a, i) { return a + itemMin(i); }, 0); }   // 준비 5분 + 운동마다 1분 + 세트마다 (40초 + 쉬기)
function credit(items) { var o = {}; items.forEach(function (i) { var m = D.byId(i.ex).muscles; for (var k in m) o[k] = (o[k] || 0) + (m[k] >= .8 ? 1 : m[k] >= .4 ? .5 : 0) * i.sets; }); return o; }
var WIDE = { lats_upper: 3, lats_lower: 3, rhomboids: 3, traps_mid: 3, glute_max: 5, quads_lateral: 2, quads_medial: 2 };   // 거의 모든 등·하체 운동이 함께 쓰는 근육은 조금 더 허락
function over(items, lim) { var c = credit(items); for (var k in c) if (c[k] > lim + (WIDE[k] || 0)) return true; return false; }

// 기록에서 아는 것: 운동마다 마지막 날, 부위마다 마지막 날과 어제 세트 수
function history(rec, today) {
  var t = dayNo(today), h = { ex: {}, part: {}, yest: {}, month: {}, n: 0 };
  (rec || []).forEach(function (s) { var d = dayNo(s.date), e = D.byId(s.ex); if (!e || d > t) return; h.n++; var p = partOf(s.ex), x = h.ex[s.ex] = h.ex[s.ex] || { last: 0, sets: [] }; x.last = Math.max(x.last, d); x.sets.push(s); if (d < t) h.part[p] = Math.max(h.part[p] || 0, d); if (d === t - 1) h.yest[p] = (h.yest[p] || 0) + 1; if (d > t - 28) h.month[p] = (h.month[p] || 0) + 1; });
  return h;
}
function weight(ex, reps, h, t) { // PLAN 3장 5, 6번. 모르면 null (지어내지 않아요)
  var x = h.ex[ex], e = D.byId(ex); if (!x || t - x.last > 180) return e.type === 'bodyweight' ? 0 : null;
  var ago = t - x.last, last = x.sets.filter(function (s) { return dayNo(s.date) === x.last; }), g = EQ[ex] === 'd' ? 1 : 2.5, v;
  if (e.type !== 'weight') return last[last.length - 1].kg || 0;
  if (!reps) return null;
  var off = ago >= 28 ? .8 : ago >= 14 ? .9 : 1, inr = last.filter(function (s) { return s.kg > 0 && s.reps >= reps[0] && s.reps <= reps[1]; });
  if (inr.length) { v = Math.max.apply(null, inr.map(function (s) { return s.kg; })); if (off === 1) return v; v *= off; }
  else {
    var from = ago > 42 ? x.last : t - 42, use = x.sets.filter(function (s) { return s.kg > 0 && s.reps > 0 && dayNo(s.date) >= from; }); if (!use.length) return null;
    v = Math.max.apply(null, use.map(function (s) { return s.kg * (1 + Math.min(s.reps, 12) / 30); })) / (1 + (Math.round((reps[0] + reps[1]) / 2) + 2) / 30) * off;
    v = Math.min(v, Math.max.apply(null, use.map(function (s) { return s.kg; })) + g);
  }
  v = Math.floor(v / g + 1e-6) * g; return v > 0 ? v : null;
}

function codesOf(req) { return uniq(flat((req.equipment || []).map(function (e) { return CODE[e].split(''); }))); }
function banned(ex, req) { // 빼 달라고 한 것, 숨긴 것
  var sl = slotOf(ex);
  return D.byId(ex).off || has(req.hidden || [], ex) || (req.avoid || []).some(function (a) {
    if (a.exercise) return a.exercise === ex; if (a.equipment) { var k = (EQ[ex] || '').split(''), c = CODE[a.equipment].split(''); return EQ[ex] && k.every(function (x) { return has(c, x); }); }
    if (a.muscle) return sl && SLOT[sl].tag === a.muscle; if (a.part) return partOf(ex) === a.part; return a.joint ? hurts(ex, a.joint) : false;
  });
}
function hurts(ex, j) { // 그곳에 힘이 많이 가는 운동
  var m = D.byId(ex).muscles, sl = slotOf(ex), q = function (ids, v) { return ids.split(' ').some(function (i) { return (m[i] || 0) >= v; }); };
  if (j === '어깨') return q('delt_front delt_side delt_rear', .45) || sl === 'low' || sl === 'pull'; if (j === '무릎') return q('quads_rectus quads_lateral quads_medial', .3);
  if (j === '허리') return q('erectors', .25) || sl === 'squat'; if (j === '팔꿈치') return q('biceps brachialis triceps_long triceps_lateral forearm_flexors forearm_extensors', .5);
  if (j === '손목') return q('forearm_flexors forearm_extensors', .3) || /^(flat|inc|low|press|tpress|over)$/.test(sl) && !/m/.test(EQ[ex] || ''); if (j === '목') return q('traps_upper', .3);
  if (j === '발목') return q('calves_gastro calves_soleus', .2); if (j === '고관절') return q('glute_max adductors glute_med', .5);
  return q({ '가슴': 'chest_upper chest_mid chest_lower', '등': 'lats_upper lats_lower rhomboids traps_mid erectors', '이두': 'biceps', '삼두': 'triceps_long triceps_lateral', '하체': 'quads_lateral hamstrings calves_gastro', '둔근': 'glute_max', '복근': 'abs_upper abs_lower obliques' }[j] || '', .4);
}
function shown(ex, h, t) { var p = pics(); return !p || p[ex] || has(NOPIC_OK, ex) || (h.ex[ex] && t - h.ex[ex].last <= 56); }
function rankB(ex) { var k = EQ[ex] || ''; return /m/.test(k) ? 0 : /c/.test(k) ? 1 : /s/.test(k) ? 1.5 : /d/.test(k) ? 2 : /w/.test(k) ? 3 : 4; } // 입문: 머신 먼저
var STEADY = ['flat', 'squat', 'pull', 'dead', 'hinge', 'thrust', 'ext'];   // 기본이 되는 큰 운동은 기록이 없으면 늘 첫째 것
/* 이 자리의 오늘 운동 하나. 이름을 말한 것 → 최근 8주에 한 것 → 정해 둔 차례.
   큰 운동은 4주 동안 그대로(바뀌는 주는 자리마다 달라요), 작은 운동은 주마다 둘을 번갈아. '다시 짜줘'(turn)면 다음 것 */
function pick(slot, req, h, t, lowback) {
  var S = SLOT[slot], codes = codesOf(req), beg = req.level === 'beginner', named = req.exercises || [], eqs = req.equipment || [];
  function good(cs) { return S.ex.filter(function (ex) {
    if (banned(ex, req)) return false; if (has(named, ex)) return true;
    if (slot === 'dead' && (req.avoid || []).some(function (a) { return a.exercise === 'deadlift'; })) return false;   // '데드 빼고'면 랙풀도
    if (!shown(ex, h, t) && S.tag !== 'forearm') return false; if (beg && has(HARDONE, ex)) return false;
    if (ex === 'handstand_pushup' && req.level !== 'hard') return false; if (S.tag === 'cardio') return !has(eqs, 'home');
    if ((ex === 'sissy_squat' || ex === 'nordic_curl') && !has(cs, 'w')) return false;
    if (cs.length) return uses(ex, cs); return !/h/.test(EQ[ex] || '') || S.part === '복근';
  }); }
  var all = good(codes), nm = named.filter(function (ex) { return has(all, ex); }); if (nm.length) return nm[0];
  if (!all.length && has(eqs, 'machine')) all = good(['c']);                                           // 머신에 없으면 케이블까지
  if (!all.length && has(eqs, 'home') && (S.part === '등' || S.part === '이두') && S.tag !== 'forearm') all = good(['d']);   // 집에서 당기기는 덤벨이라도 있어야 해요
  if (!all.length) return null;
  if (slot === 'fly' && (req.focus || []).some(function (f) { return f.muscle === 'chest_lower'; }) && has(all, 'cable_fly')) all = ['cable_fly'];   // 위에서 아래로 당기는 케이블이 아랫가슴의 둘째 각도
  if (beg) all.sort(function (x, y) { return rankB(x) - rankB(y); });
  else if (has(eqs, 'machine')) all.sort(function (x, y) { return (/m/.test(EQ[y]) ? 1 : 0) - (/m/.test(EQ[x]) ? 1 : 0); });
  var mine = all.filter(function (ex) { return h.ex[ex] && t - h.ex[ex].last <= 56; }), turn = req.turn || 0, week = Math.floor((t + 3) / 7), list = mine.length ? mine : all.slice(0, has(STEADY, slot) && !turn ? 1 : 2);
  if (mine.length === 1 && turn) list = mine.concat(all.filter(function (x) { return x !== mine[0]; }).slice(0, 1));
  if (lowback && !mine.length && list.some(function (x) { return (D.byId(x).muscles.erectors || 0) >= .3; })) { var easy = all.filter(function (x) { return (D.byId(x).muscles.erectors || 0) < .3; }).slice(0, 2); if (easy.length) list = easy; }  // 데드리프트 날에 바벨로우까지 겹치지 않게
  return list[((beg ? 0 : S.c ? Math.floor((week + slot.length + slot.charCodeAt(0)) / 4) : week) + turn) % list.length];
}

// 세트 n개를 몫대로 나누기 (큰 나머지부터)
function share(n, w) { var sum = w.reduce(function (a, b) { return a + b; }, 0) || 1, raw = w.map(function (x) { return n * x / sum; }), out = raw.map(Math.floor), left = n - out.reduce(function (a, b) { return a + b; }, 0); raw.map(function (x, i) { return [x - out[i], i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).slice(0, left).forEach(function (x) { out[x[1]]++; }); return out; }
function spread(n, k) { var a = []; for (var i = 0; i < k; i++) a.push(Math.floor(n / k) + (i < n % k ? 1 : 0)); return a; }
function kFor(n) { return n <= 4 ? 1 : n <= 7 ? 2 : n <= 10 ? 3 : n <= 13 ? 4 : n <= 17 ? 5 : 6; }

function bodyOnly(req) { var e = req.equipment || []; return e.length > 0 && e.every(function (x) { return x === 'home' || x === 'bodyweight'; }); }
function plan(req, h, today) { // 오늘 할 부위와 몫
  var parts = req.parts.slice(), w, notes = [], split = req.split, t = dayNo(today), cut = (req.avoid || []).filter(function (a) { return a.part; }).map(function (a) { return a.part; });
  function open(p) { return !has(cut, p) && !(p === '후면' && has(cut, '어깨')); }
  if (!parts.length && req.weak && h.n) { parts = ['가슴', '등', '하체', '어깨'].filter(open).sort(function (a, b) { return (h.month[a] || 0) - (h.month[b] || 0); }).slice(0, 2); notes.push('요즘 적게 한 부위로 골랐어요'); split = null; }
  if (!parts.length) {
    var days = req.days === 2 ? ['upper', 'legs'] : req.days === 4 ? [['가슴', '삼두'], ['등', '이두'], ['하체'], ['어깨', '복근']] : req.days >= 5 ? [['가슴'], ['등'], ['하체'], ['어깨'], ['이두', '삼두']] : h.n || req.days ? ['push', 'pull', 'legs'] : ['full'];
    days = days.map(function (x, i) { var l = typeof x === 'string' ? SPLIT[x] : x; return { x: x, l: l, i: i, a: h.part[l[0]] ? t - h.part[l[0]] : 99 }; }).filter(function (b) { return b.l.some(open); }).sort(function (a, b) { return b.a - a.a || a.i - b.i; });
    var b = days[(req.turn || 0) % (days.length || 1)] || { l: ['복근'] }; parts = b.l.filter(open); split = typeof b.x === 'string' && parts.length === b.l.length ? b.x : null;
    if (req.days) notes.push(req.days + '분할 가운데 오늘 할 것이에요'); else if (h.n) notes.push('가장 오래 쉰 부위로 골랐어요');
  }
  var swapAbs = false, whole = split && SPLIT[split].every(function (q) { return has(parts, q); });
  w = parts.map(function (p) { var i = whole ? SPLIT[split].indexOf(p) : -1; return i >= 0 ? SHARE[split][i] * 2.6 : BULK[p]; });
  if (whole && split === 'full' && bodyOnly(req) && !req.focus.length) { parts = ['하체', '가슴', '등', '복근'].filter(open); w = [1, .8, .8, .6].slice(0, parts.length); swapAbs = true; }   // 맨몸으로는 어깨 대신 복근
  // 위주: 근육이면 그 부위를 조금 더, 부위면 전체의 절반쯤
  var foc = (req.focus || []).filter(function (f) { return f.weight < 1; }), fp = foc.filter(function (f) { return f.part && has(parts, f.part); }).map(function (f) { return f.part; });
  foc.forEach(function (f) { var i = f.muscle ? parts.indexOf(TAG[f.muscle].part) : -1; if (i >= 0 && parts.length > 1) w[i] *= 1.3; });
  (req.focus || []).forEach(function (f) { var i = f.muscle && f.weight >= 1 && parts.length > 1 ? parts.indexOf(TAG[f.muscle].part) : -1; if (i >= 0) w[i] = Math.min(w[i], has(SMALL, f.muscle) ? .3 : .45) * 1; });
  if (fp.length && fp.length < parts.length) { var rest = 0, mine = 0, goal = fp.every(function (p) { return BULK[p] < .6; }) ? .45 : .54; parts.forEach(function (p, i) { if (has(fp, p)) mine += w[i]; else rest += w[i]; }); if (mine / (mine + rest) < goal) w = w.map(function (x, i) { return has(fp, parts[i]) ? x * goal / (1 - goal) * rest / mine : x; }); }
  return { parts: parts, w: w, split: split, whole: whole, notes: notes, fp: fp, hide: swapAbs ? '복근' : null };
}
function buildAt(n, pl, req, h, t) { // 세트 n개로 한 번 짜 보기
  var parts = pl.parts, sets = share(n, pl.w), items = [], used = {}, usedEx = {}, low = false, missing = [], most = req.level === 'beginner' ? 3 : req.level === 'hard' ? 5 : 4, named = (req.exercises || []).filter(function (e) { return !banned(e, req); }), wk = Math.floor((t + 3) / 7) + (req.turn || 0);
  parts.forEach(function (p, i) { if (!BULK[p] || sets[i] > 1) return; if (pl.whole && !sets[i]) return; if (pl.whole && n >= 7) sets[sets.indexOf(Math.max.apply(null, sets))]--; sets[i] = pl.whole && n < 7 ? 0 : 2; });
  function can(sl) { return !used[sl] && !(sl === 'guni' && used.uni) && !(sl === 'uni' && used.guni) && !!pick(sl, req, h, t, low); }
  function put(sl, p, k, foc, ex) {
    ex = ex || pick(sl, req, h, t, low); if (used[sl] || !ex || usedEx[ex]) return false;
    used[sl] = usedEx[ex] = 1; if ((D.byId(ex).muscles.erectors || 0) >= .5) low = true; items.push({ ex: ex, part: p, slot: sl, c: SLOT[sl] ? SLOT[sl].c : 1, focus: !!foc, sets: k }); return true;
  }
  parts.forEach(function (p, i) {
    var left = sets[i], list = ORDER[p], z; if (p === '유산소' || !left) return;
    var f = (req.focus || []).filter(function (x) { return x.muscle && TAG[x.muscle].part === p; }), only = f.length && f.every(function (x) { return x.weight >= 1; }), big = p === '등' && !has(parts, '하체') && pl.split !== 'upper';
    if (pl.split === 'push' && p === '어깨') list = ['press', 'side', 'side2', 'front'];          // 후면은 당기는 날에
    if (pl.split === 'full' && p === '하체') list = wk % 2 ? ['squat', 'hinge', 'lpress', 'lcurl', 'calf'] : ['squat', 'hinge', 'lcurl', 'lpress', 'calf'];
    if (pl.split === 'full' && p === '등' && wk % 2) list = ['row2', 'pull', 'arm', 'row'];
    if (p === '하체' && has(parts, '둔근')) list = ['squat', 'hinge', 'lcurl', 'lpress', 'calf', 'lext'];
    if (p === '가슴' && !f.length && wk % 2 && req.level !== 'beginner' && left <= 4 && parts.length > 2) list = ['inc', 'flat', 'fly', 'low', 'upfly'];
    // 데드리프트: 당기는 날과 등 하는 날 한 주 걸러. 입문, 가볍게, 짧은 날에는 안 넣어요
    if (big && !(req.focus || []).length && req.level !== 'beginner' && req.level !== 'light' && left >= 9 && wk % 2 === 0 && can('dead')) list = ['dead', 'pull', 'row2', 'arm', 'row'];
    if (req.level === 'beginner' && p === '하체') list = pl.split === 'full' ? ['lpress', 'lcurl', 'squat', 'calf'] : ['lpress', 'lcurl', 'lext', 'squat', 'calf', 'hinge'];   // 입문은 머신부터
    if (req.level === 'beginner' && p === '등') list = ['pull', 'row2', 'arm'];
    if (bodyOnly(req) && p === '하체' && !f.length) list = ['squat', 'uni', 'calf'];
    var own = named.filter(function (e) { return partOf(e) === p || p === '후면' && partOf(e) === '어깨'; }), fs = f.map(function (x) { return TAG[x.muscle].slots.filter(can); }), F = [];
    if (f.length && !fs.some(function (x) { return x.length; })) { missing.push(TAG[f[0].muscle].ko); f = []; only = false; }
    if (f.length) {
      for (z = 0; z < 4; z++) fs.forEach(function (x) { if (x[z] && !has(F, x[z])) F.push(x[z]); });
      F.sort(function (a, b) { return own.some(function (e) { return slotOf(e) === b; }) - own.some(function (e) { return slotOf(e) === a; }); });
      list = only ? [] : list.filter(function (sl) { return !has(F, sl) && can(sl) && !f.some(function (x) { return SLOT[sl].tag === x.muscle; }); });
      var str = Math.max.apply(null, f.map(function (x) { return x.weight; })), N = only ? left : left === 3 ? 3 : Math.round(left * (str >= .6 ? .57 : .51));
      N = Math.max(2, Math.min(N, F.length * most + (only ? 0 : 1)));
      var kf = Math.min(F.length, only ? Math.max(kFor(N), f.length) : f.length > 1 && N >= 4 ? Math.max(f.length, N > 8 ? 3 : 2) : N >= 5 ? (N > 8 ? 3 : 2) : 1); while (kf > 1 && N / kf < 2) kf--;
      spread(N, kf).forEach(function (c, q) { put(F[q], p, Math.min(c, q ? most : most + 1), true); });
      left = only ? 0 : Math.min(left - N, parts.length === 1 ? items.reduce(function (a, x) { return a + x.sets; }, 0) : 99); if (left === 1) { items[items.length - 1].sets++; left = 0; }
    }
    own.forEach(function (e) { if (usedEx[e]) return; var sl = slotOf(e) || 'x:' + e, k = Math.max(2, Math.min(left, 3)); if (left - k === 1) k = left; if (put(sl, p, k, false, e)) left -= k; });
    list = list.filter(can); if (left < 2) return;
    var k = Math.min(kFor(p === '복근' && parts.length === 1 ? left + 2 : pl.split === 'upper' && p === '어깨' && left === 4 ? 5 : p === '어깨' ? Math.min(left, 17) : left), list.length); if (!k) { if (!own.length && !f.length) missing.push(p === '후면' ? '후면 어깨' : p); return; }
    spread(Math.min(left, k * most), k).forEach(function (c, q) { if (c > 1) put(list[q], p, c, has(pl.fp, p)); });
  });
  return { items: items, missing: uniq(missing) };
}
var LATE = ['이두', '삼두', '복근', '유산소'];
function arrange(items, pl, req) { // 차례: 위주로 한 것 → 큰 운동 → 작은 운동 → 팔 → 종아리 → 복근 → 유산소
  var mix = pl.split === 'full' || pl.split === 'upper' || pl.parts.filter(function (p) { return !has(LATE, p) && p !== '후면'; }).length > 2, foc = (req.focus || []).filter(function (f) { return f.weight < 1; }), lead = foc.length ? items.filter(function (x) { return x.focus; }).sort(function (a, b) { return b.c - a.c; })[0] : null;
  var twin = has(pl.parts, '하체') && has(pl.parts, '둔근'), base = mix ? ['하체', '둔근', '가슴', '등', '어깨', '후면'] : pl.parts;
  function rank(p) { var i = base.indexOf(p); if (i < 0) i = pl.parts.indexOf(p); if (twin && (p === '하체' || p === '둔근')) return foc.length ? -10 : 0; return foc.some(function (f) { return f.part === p || f.muscle && TAG[f.muscle].part === p; }) ? i - 10 : (has(LATE, p) ? 50 + LATE.indexOf(p) * 2 : p === '후면' ? 30 : 0) + i; }
  function key(x, i) {
    if (x === lead) return -1e6; if (x.slot === 'cardio') return 1e6; if (x.part === '복근' && !has(pl.fp, '복근') && pl.parts.length > 1) return 9e5 + i;
    var r = rank(x.part), calf = /^calf/.test(x.slot) ? (pl.parts.length > 1 ? 8e5 : 300) : 0;
    return calf + i * .1 + (mix ? (x.c ? 0 : 1000) + (has(LATE, x.part) && r > 0 ? 3000 : 0) + r * 10 : r * 1000 + (x.c ? 0 : 20) + (twin && foc.length && !x.focus ? 1 : 0) - (x.focus ? 3 : 0) - (x.slot === 'dead' ? 60 : 0));
  }
  return items.map(function (x, i) { return [key(x, i), x]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
}
function fill(it, req, h, t, first) { // 횟수, 쉬기, 무게
  it.name = D.byId(it.ex).name; it.reps = repsOf(it.ex, it.slot, it.c, first, req); it.sec = it.reps ? null : it.slot === 'cardio' ? (req.cardio || 15) * 60 : 40;
  it.rest = it.slot === 'cardio' ? 0 : restOf(it.slot, it.c, it.reps); it.kg = weight(it.ex, it.reps, h, t); return it;
}
function firstBig(items, i) { for (var k = 0; k < i; k++) if (items[k].part === items[i].part && items[k].c) return false; return true; }
function defMin(pl, req) { // 시간을 안 말했을 때
  var a = pl.parts.filter(function (p) { return p !== '유산소'; }), f = req.focus || [], p = a[0];
  if (a.length === 1 && p === '복근') return 20; if (req.level === 'beginner') return 45;
  if (a.length === 1 && f.length && f.every(function (x) { return x.weight >= 1; })) return has(SMALL, f[0].muscle) ? 20 : 40;
  if (a.length === 1) return p === '어깨' || p === '둔근' ? 50 : has(['이두', '삼두', '후면'], p) ? 30 : req.level === 'hard' ? 75 : 60;
  return a.every(function (x) { return BULK[x] < .6; }) ? 45 : req.level === 'hard' ? 75 : 60;
}
function make(req, records, today) {
  req = Object.assign({ parts: [], split: null, focus: [], avoid: [], equipment: [], exercises: [], level: null, minutes: null, turn: 0 }, copy(req));
  var h = history(records, today), t = dayNo(today), pl = plan(req, h, today), notes = pl.notes, best = null, lv = req.level, n;
  req.exercises.forEach(function (e) { var p = partOf(e); if (!banned(e, req) && !has(pl.parts, p) && !(p === '어깨' && has(pl.parts, '후면'))) { pl.parts.push(p); pl.w.push(BULK[p] * .5); } });
  var lim = req.minutes || (req.count ? 150 : defMin(pl, req)), cardio = has(pl.parts, '유산소') || !!req.cardio, onlyC = cardio && pl.parts.every(function (p) { return p === '유산소'; });
  if (cardio) { req.cardio = req.cardio || (onlyC ? Math.min(60, req.minutes || 30) : Math.min(20, Math.max(10, Math.round(lim / 20) * 5))); if (!onlyC) lim = Math.max(12, lim - req.cardio - 1); }
  var cap = lv === 'hard' ? 15 : lv === 'light' ? 8 : lv === 'beginner' ? 9 : 12, top = lv === 'hard' ? 28 : lv === 'light' ? 12 : lv === 'beginner' ? 16 : 24;   // 한 근육의 하루 한계, 하루 전체 한계
  if (!onlyC) for (n = top; n >= 2; n--) { // 시간과 한계에 드는 가장 많은 세트
    var b = buildAt(n, pl, req, h, t); if (!b.items.length) { best = best || b; continue; }
    if (req.count && b.items.length > req.count) { var drop = b.items.length - req.count; if (drop > 2 && n > 4) continue; b.items = trim(b.items, req.count); }
    b.items = arrange(b.items, pl, req); b.items.forEach(function (x, i) { fill(x, req, h, t, firstBig(b.items, i)); });
    if (n > 4 && (total(b.items) > lim + .4 || over(b.items, cap))) continue;
    if (total(b.items) > lim + .4 && best && best.items.length) continue;
    if (req.count) { if (!best || !best.items.length || b.items.length > best.items.length) best = b; if (b.items.length === req.count) break; continue; }
    best = b; if (total(b.items) <= lim + .4) break;
  }
  best = best || { items: [], missing: [] };
  if (cardio) { var ce = req.exercises.filter(function (e) { return slotOf(e) === 'cardio'; })[0] || pick('cardio', req, h, t); if (ce) best.items.push(fill({ ex: ce, part: '유산소', slot: 'cardio', c: 0, focus: false, sets: 1 }, req, h, t, false)); }
  best.missing.forEach(function (m) { notes.push(josa(m, '은', '는') + ' 말한 기구로 할 운동이 없어요'); });
  if (has(req.equipment, 'home') && best.items.some(function (i) { return uses(i.ex, ['d']); }) && !has(req.equipment, 'dumbbell')) notes.push('당기는 운동에는 덤벨이 있어야 해요');
  Object.keys(h.yest).forEach(function (p) { if (h.yest[p] >= 4 && best.items.some(function (i) { return i.part === p; })) notes.push('어제 ' + josa(p, '을', '를') + ' ' + h.yest[p] + '세트 했어요'); });
  if (req.avoid.some(function (a) { return a.joint; })) notes.push('아프면 전문가와 상의하세요');
  if (!best.items.length) notes.push('이 조건으로는 짤 운동이 없어요');
  return seal({ items: best.items, title: title(pl, req), notes: uniq(notes), req: req, parts: pl.parts, split: pl.split, tried: {}, prev: null });
}
function trim(items, n) { // 운동 수를 맞출 때: 부위마다 첫 운동과 위주 운동부터 남겨요
  var seen = {}, r = items.map(function (x, i) { var f = !seen[x.part]; seen[x.part] = 1; return [(f ? 0 : 20) - (x.focus ? 10 : 0) + i, x]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(0, n).map(function (x) { return x[1]; }); return items.filter(function (x) { return r.indexOf(x) >= 0; });
}
function josa(w, a, b) { var c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c % 28 > 0 ? a : b); }
function seal(r) { r.items.forEach(function (i) { i.min = Math.round(itemMin(i) * 10) / 10; }); r.minutes = Math.round(total(r.items)); r.sets = r.items.reduce(function (a, i) { return a + (i.slot === 'cardio' ? 0 : i.sets); }, 0); return r; }
function title(pl, req) {
  var f = (req.focus || []), name = function (x) { return x.muscle ? TAG[x.muscle].ko : x.part === '후면' ? '후면 어깨' : x.part; }, soft = uniq(f.filter(function (x) { return x.weight < 1; }).map(name)), ps = pl.parts.slice(), head = [];
  if (pl.whole) { head = [TITLE[pl.split]]; ps = ps.filter(function (p) { return !has(SPLIT[pl.split], p) && p !== pl.hide; }); }
  ps = flat(ps.map(function (p) { var o = f.filter(function (x) { return x.weight >= 1 && x.muscle && TAG[x.muscle].part === p; }); return o.length ? o.map(name) : [p === '후면' ? '후면 어깨' : p]; }));
  return (soft.length ? soft.join('·') + ' 위주 ' : '') + head.concat(ps).join('·').replace('이두·삼두', '팔');
}

/* ═════════ 4. 짠 루틴 바꾸기 ═════════ */
function sim(a, b) { var x = D.byId(a).muscles, y = D.byId(b).muscles, n = 0, p = 0, q = 0, k; for (k in x) { p += x[k] * x[k]; n += x[k] * (y[k] || 0); } for (k in y) q += y[k] * y[k]; return p && q ? n / Math.sqrt(p * q) : 0; }
// 같은 자리를 쓰는 기구인지: 벤치나 랙이 찼으면 바벨 운동끼리, 케이블이 찼으면 케이블끼리, 랫풀다운은 랫풀다운끼리
function spot(ex) { var k = EQ[ex] || ''; return /pulldown$/.test(ex) && ex !== 'arm_pulldown' && ex !== 'machine_pulldown' ? 'lat' : /cable_row$/.test(ex) ? 'longpull' : /b/.test(k) ? 'b' : /^(c|s)$/.test(k) ? k : ex; }
function samePlace(a, b) { return spot(a) === spot(b); }
function change(r0, q, records, today) { // 두 마디면 차례로 하고, 원래대로는 한 번에
  if (!q.then) return change1(r0, q, records, today);
  var a = change1(r0, q, records, today), th = q.then.one === 'same' ? Object.assign({}, q.then, { one: Math.max(1, a.changed.length) }) : q.then, b = change1(a, th, records, today), both = a.ok && b.ok; if (!b.ok) { if (a.ok) a.did += '. ' + b.did; else a.did += '. ' + b.did; return a; }
  if (both) b.did = a.did + '. ' + b.did; else b.did = a.did + '. ' + b.did; b.changed = uniq(a.changed.concat(b.changed)).filter(function (e) { return b.items.some(function (z) { return z.ex === e; }); }); b.prev = copy(r0); return b;
}
function next(r, q, records, today) {
  if (q.intent !== 'make') return change(r, q, records, today);
  var own = q.parts.length || (q.exercises || []).length || q.days || q.weak, more = q.avoid.length || q.equipment.length || q.level || q.minutes || q.goal || q.count;
  if (!r || own || !(more || q.reroll)) return make(q, records, today);
  var b = copy(r.req); b.parts = r.parts.slice(); b.split = r.split; if (q.reroll) b.turn = (b.turn || 0) + 1; b.avoid = b.avoid.concat(q.avoid); b.exercises = []; if (q.equipment.length) { b.equipment = q.equipment; b.avoid = b.avoid.filter(function (a) { return !has(q.equipment, a.equipment); }); } ['level', 'minutes', 'goal', 'count'].forEach(function (k) { if (q[k]) b[k] = q[k]; });
  var z = make(b, records, today); z.prev = copy(r); z.changed = z.items.filter(function (i) { return !r.items.some(function (o) { return o.ex === i.ex; }); }).map(function (i) { return i.ex; }); return z;
}
// 못 알아들었을 때: 들은 데까지 써서 한 가지만 물어요
function question(text, ctx) {
  ctx = ctx || {}; var s = norm(text), T = lex(s).T, K = T.filter(function (t) { return KIND[t.t]; }), laid = ctx.routine, t = K[0], n, v = function (x) { return T.some(function (y) { return y.t === 'w' && y.v === x; }); };
  if (!laid) { if (t && (t.t === 'part' || t.t === 'tag' || t.t === 'split')) return (t.t === 'tag' ? TAG[t.v].ko : t.t === 'split' ? TITLE[t.v] : t.v) + ' 루틴을 짤까요?'; return v('swap') || v('avoid') || v('add') || v('other') ? '바꿀 루틴이 아직 없어요. 어느 부위를 먼저 짤까요?' : '어느 부위를 할까요? (예: 가슴 루틴 짜줘)'; }
  if (/무게|무거|무겁|가벼|kg|킬로/.test(s)) return '무게는 기록할 때 바꿀 수 있어요. 대신 다른 운동으로 바꿀까요?';
  if (/순서/.test(s)) return '어떤 운동을 먼저 할까요?';
  if (t) { n = t.t === 'equip' ? EQKO[t.v] + ' 운동' : t.t === 'move' || t.mv ? MOVE[t.mv || t.v][0] : t.t === 'ex' ? D.byId(t.v).name : t.t === 'comp' ? (t.v ? '복합 운동' : '단관절 운동') : t.t === 'nth' ? '그 운동' : t.t === 'tag' ? TAG[t.v].ko : t.t === 'split' ? TITLE[t.v] : t.v;
    if (/^(part|tag|split)$/.test(t.t) && !entParts(t).some(function (p) { return has(laid.parts || [], p); })) return josa(n, '을', '를') + ' 더 넣을까요, 새로 짤까요?'; return josa(n, '을', '를') + ' 다른 걸로 바꿀까요, 뺄까요?'; }
  if (v('swap') || v('other')) return '어떤 운동을 바꿀까요?'; if (v('avoid')) return '어떤 운동을 뺄까요?'; if (v('add') || v('more')) return '무엇을 더 넣을까요?'; if (v('less')) return '몇 분으로 줄일까요?';
  return '무엇을 바꿀까요? (예: 케이블 말고 다른 걸로)';
}
function answer(before, text, ctx) { // '케이블' → 바꿀까요, 뺄까요? → '바꿔줘'
  if (!before) return null; if (!ctx.routine && /^(?:응|어|네|예|그래|좋아|ㅇㅇ|그렇게)(?:요)?(?:\s|$)/.test(String(text).trim())) return understand(before + ' 루틴 짜줘', ctx); var a = lex(norm(before)).T, b = lex(norm(text)).T, k = function (T) { return T.some(function (t) { return KIND[t.t] || t.t === 'time'; }); };
  if (b.length > 4 || k(a) === k(b)) return null; return understand(k(a) ? before + ' ' + text : text + ' ' + before, ctx);
}
function change1(r0, q, records, today) {
  today = today || '2000-01-01'; q = Object.assign({ parts: [], focus: [], avoid: [], exercises: [], equipment: [] }, q);
  var r = copy(r0), h = history(records, today), t = dayNo(today), req = r.req, i, x; r.changed = []; r.ok = true; r.did = ''; r.notes = [];
  function no(why) { var z = copy(r0); z.ok = false; z.did = why; z.changed = []; return z; }
  function end(did) { r.did = did; r.prev = copy(r0); return seal(r); }
  function nm(ex) { return D.byId(ex).name; }
  function idx(ex) { var sl = slotOf(ex), k; for (k = 0; k < r.items.length; k++) if (r.items[k].ex === ex) return k; for (k = 0; k < r.items.length; k++) if (sl && r.items[k].slot === sl) return k; return -1; }
  function open(z) { return (z.done || 0) < z.sets; }
  function cur() { var k = q.at ? idx(q.at) : -1; if (k >= 0) return k; for (k = 0; k < r.items.length; k++) if (open(r.items[k])) return k; return -1; }
  function part(z) { return z.part === '후면' ? '어깨' : z.part; }
  function refill(z) { return fill(z, req, h, t, !!z.reps && z.reps[0] === 6); }
  var tm = function (l) { return (started(r0.items) ? 0 : 5) + l.reduce(function (a, z) { return a + itemMin(z); }, 0); };

  if (q.intent === 'undo') {
    if (!r0.prev) return no('바꾼 것이 없어요'); x = r0.prev; while (q.all && x.prev) x = x.prev; x = copy(x);
    x.items.forEach(function (n) { r0.items.forEach(function (o) { if (o.ex === n.ex && o.done) n.done = o.done; }); });   // 그사이 끝낸 세트는 남아요
    x.ok = true; x.changed = []; x.did = q.all ? '처음 짠 대로 돌렸어요' : '바꾸기 전으로 돌렸어요'; return seal(x);
  }
  // ── 고르기: 말한 종류에 맞는 운동들의 차례
  function onlyOf(ex, codes) { var k = (EQ[ex] || '?').split(''); return k.every(function (x) { return has(codes, x) || x === 'h'; }); }
  function fit(z, k, g) {
    return (!g.equip || onlyOf(z.ex, CODE[g.equip].split(''))) && (!g.parts || has(g.parts, z.part) || has(g.parts, part(z))) && (!g.muscle || SLOT[z.slot] && SLOT[z.slot].tag === g.muscle) && (g.comp === undefined || z.slot !== 'cardio' && !!z.c === !!g.comp) &&
      (!g.move || moveOf(z.ex, g.move, r.items.some(function (y) { return moveOf(y.ex, g.move, true); }))) && (!g.ex || k === idx(g.ex)) && (!g.nth || k === nthAt(g.nth));
  }
  function nthAt(n) { return n === 'next' ? cur() + 1 : n === 'new' ? idx([].concat(r0.changed || [])[0]) : n < 0 ? r.items.length + n : n - 1; }
  function choose(gs) { return r.items.map(function (z, k) { return k; }).filter(function (k) { return gs.some(function (g) { return fit(r.items[k], k, g); }); }); }
  function either(gs) { return r.items.filter(function (z) { return gs.some(function (g) { return g.equip && uses(z.ex, CODE[g.equip].split('')) && !onlyOf(z.ex, CODE[g.equip].split('')) && fit(z, 0, Object.assign({}, g, { equip: null })); }); }); }
  function sayOf(gs) { return gs.map(function (g) { var o = []; if (g.parts) o.push(g.parts.join('·')); if (g.muscle) o.push(TAG[g.muscle].ko); if (g.equip) o.push(EQKO[g.equip]); if (g.comp !== undefined) o.push(g.comp ? '복합' : '단관절'); if (g.move) o.push(MOVE[g.move][0]); if (g.ex) return nm(g.ex); if (g.nth) return g.nth > 0 ? g.nth + '번째 운동' : '그 운동'; return o.join(' ') + ' 운동'; }).join(', '); }
  function none(gs) { var n = gs.filter(function (g) { return g.nth; })[0], e = either(gs)[0]; if (n && typeof n.nth === 'string') return n.nth === 'new' ? '방금 넣은 운동이 없어요' : '다음 운동이 없어요'; return n && !e ? '운동이 ' + r.items.length + '개뿐이에요' : e ? josa(nm(e.ex), '은', '는') + ' ' + other(e.ex, gs) + ' 할 수 있어서 그대로 뒀어요' : josa(sayOf(gs), '은', '는') + ' 이 루틴에 없어요'; }
  function other(ex, gs) { var c = flat(gs.map(function (g) { return g.equip ? CODE[g.equip].split('') : []; })), k = (EQ[ex] || '').split('').filter(function (x) { return !has(c, x) && x !== 'h'; })[0], n = { b: '바벨', d: '덤벨', m: '머신', s: '스미스', c: '케이블', w: '맨몸' }[k] || '다른 기구'; return n + josaRo(n) + '도'; }
  function pickN(list, n, tail) { list = list.filter(function (k) { return open(r.items[k]); }); return n && n < list.length ? (tail ? list.slice(-n) : list.slice(0, n)) : list; }
  function spareOut(list) { if (!q.spare || !q.spare.length) return list; var keep = choose(q.spare); return list.filter(function (k) { return !has(keep, k); }); }

  if (q.intent === 'swap') {
    var T1 = q.to || {}, to = T1.exercise, want = T1.equipment ? CODE[T1.equipment].split('') : null, wide = !!(T1.move || T1.muscle || T1.parts || T1.comp !== undefined), busy = q.busy ? flat(q.busy.map(function (e) { return CODE[e].split(''); })) : null, list, whole = (q.sel || []).some(function (g) { return g.all; });
    if (q.sel && q.sel.length) {
      list = spareOut(choose(q.sel)); if (whole && q.at && !q.just && want && !(q.spare && q.spare.length)) list = [cur()]; if (want && !(q.sel.length === 1 && (q.sel[0].ex || q.sel[0].nth))) { x = list.filter(function (k) { return !uses(r.items[k].ex, want) && r.items[k].slot !== 'cardio'; }); if (list.length && !x.length) return no('이미 ' + EQKO[T1.equipment] + josaRo(EQKO[T1.equipment]) + ' 할 수 있는 운동이에요'); list = x; }
      if (!list.length && q.exercises.length && q.sel.length === 1 && q.sel[0].ex) return no(josa(nm(q.exercises[0]), '은', '는') + ' 이 루틴에 없어요');
      if (!list.length) return no(whole ? (want ? '이미 모두 ' + EQKO[T1.equipment] + josaRo(EQKO[T1.equipment]) + ' 할 수 있어요' : '바꿀 운동이 없어요') : none(q.sel));
      x = pickN(list, q.one); if (!x.length) return no('이미 끝낸 운동이에요'); list = x;
      if (busy) busy = busy.filter(function (c) { return !want || !has(want, c); });
    } else {
      i = q.exercises.length ? idx(q.exercises[0]) : -1;
      if (i < 0 && q.exercises.length) { for (x = 0; x < r.items.length && i < 0; x++) if (open(r.items[x]) && part(r.items[x]) === partOf(q.exercises[0]) && EQ[r.items[x].ex] === EQ[q.exercises[0]] && r.items[x].c) i = x; if (i < 0) return no(josa(nm(q.exercises[0]), '은', '는') + ' 이 루틴에 없어요'); }
      if (i < 0 && !q.taken && r0.swapped && !q.at) { list = [].concat(r0.swapped).map(idx).filter(function (k) { return k >= 0 && open(r.items[k]); }); if (!list.length) i = -1; }      // '다른 거' = 방금 바꾼 것
      if (!list || !list.length) { if (i < 0) i = cur(); if (i < 0) return no('바꿀 운동이 없어요'); list = [i]; }
    }
    if (want) req.avoid = req.avoid.filter(function (a) { return a.equipment !== T1.equipment; });
    if (q.gone) q.busy.forEach(function (e) { if (!req.avoid.some(function (a) { return a.equipment === e; })) req.avoid.push({ equipment: e }); });
    if (q.just && want) req.equipment = [T1.equipment];
    var did = [], stay = [], later = [], objs = list.map(function (k) { return r.items[k]; });
    objs.forEach(function (it, n) { var res = swapOne(it, n ? null : to); if (res.to) did.push([res.was, res.to]); else if (res.later) later.push(res.was); else stay.push([it.ex, res.why]); });
    var e2 = q.sel ? either(q.sel).filter(function (z) { return !did.some(function (d) { return d[1] === z.ex; }); }) : []; r.changed = did.map(function (d) { return d[1]; }).concat(later); if (!r.changed.length) return no(stay.length === 1 ? stay[0][1] : josa(sayOf(q.sel || []), '은', '는') + ' 바꿀 만한 운동이 없어서 그대로예요');
    if (did.length) r.swapped = did.length > 1 ? did.map(function (d) { return d[1]; }) : did[0][1];
    var names = function (a) { return a.map(nm).join(', '); }, line = did.length > 2 ? '운동 ' + did.length + '개를 바꿨어요' : did.map(function (d) { return nm(d[0]) + ' → ' + nm(d[1]); }).join(', '); if (later.length) line += (line ? '. ' : '') + josa(names(later), '을', '를') + ' 뒤로 미뤘어요';
    if (stay.length) line += '. ' + josa(names(stay.map(function (x) { return x[0]; })), '은', '는') + ' 맞는 운동이 없어 그대로예요'; if (e2.length && q.gone) line += '. ' + josa(names(e2.map(function (z) { return z.ex; })), '은', '는') + ' ' + other(e2[0].ex, q.sel) + ' 할 수 있어 그대로예요';
    if (q.hurt) r.notes.push('아프면 전문가와 상의하세요');
    return end(line);
  }
  function swapOne(it, to) { // 운동 하나를 같은 자리의 다른 운동으로. 세트 수는 그대로
    var i = r.items.indexOf(it), was = it.ex, key = it.key || was, tried = r.tried[key] = uniq((r.tried[key] || []).concat(was)), have = r.items.map(function (z) { return z.ex; });
    if (it.done >= it.sets) return { why: josa(nm(was), '은', '는') + ' 이미 끝냈어요' }; if (to && has(have, to)) return { why: josa(nm(to), '은', '는') + ' 이미 루틴에 있어요' };
    if (!to) {
      var place = has(req.equipment, 'home') || has(req.equipment, 'bodyweight') ? codesOf(req) : null, slots = r.items.map(function (z) { return z.slot; }), lim = Object.assign({}, req, { exercises: [] });
      var ok = function (e) { return !has(have, e) && !banned(e, lim) && shown(e, h, t) && (!want || uses(e, want)) && (!q.taken || !samePlace(e, was)) && !(busy && (q.taken ? uses(e, busy) : onlyOf(e, busy))) && !(req.level === 'beginner' && has(HARDONE, e)) && (want ? true : place ? uses(e, place) : !/h/.test(EQ[e]) || SLOT[HOME[e]].part === '복근') && e !== 'handstand_pushup' && e !== 'sissy_squat' && e !== 'nordic_curl' &&
        (!T1.move || moveOf(e, T1.move, true)) && (!T1.muscle || SLOT[HOME[e]].tag === T1.muscle) && (!T1.parts || has(T1.parts, partOf(e))) && (T1.comp === undefined || !!SLOT[HOME[e]].c === !!T1.comp); };
      var near = function (a, b) { return (busy ? uses(a, busy) - uses(b, busy) : 0) || (EQ[a] === EQ[was]) - (EQ[b] === EQ[was]) || (q.taken ? /m/.test(EQ[b]) - /m/.test(EQ[a]) : 0) || (h.ex[b] ? 1 : 0) - (h.ex[a] ? 1 : 0) || Math.round((sim(was, b) - sim(was, a)) * 25); };
      var kin = function (e) { var c = !!SLOT[HOME[e]].c === !!it.c ? 1 : 0; return c + (Object.keys(MOVE).some(function (m) { return moveOf(was, m, true) && moveOf(e, m, true); }) ? 2 : 0); };   // 플라이는 플라이로, 단관절은 단관절로
      var pool = (SLOT[it.slot] ? SLOT[it.slot].ex : []).filter(ok).sort(near);
      if (!pool.length) pool = Object.keys(HOME).filter(function (e) { return ok(e) && HOME[e] !== 'cardio' && (wide ? true : part(it) === partOf(e) && sim(was, e) >= .7) && (HOME[e] === it.slot || !has(slots, HOME[e])); }).sort(function (a, b) { return wide ? (partOf(b) === part(it)) - (partOf(a) === part(it)) || (T1.parts ? ORDER[partOf(a)].indexOf(HOME[a]) - ORDER[partOf(b)].indexOf(HOME[b]) : 0) || sim(was, b) - sim(was, a) : kin(b) - kin(a) || sim(was, b) - sim(was, a); });
      if (!pool.length && wide) pool = Object.keys(HOME).filter(function (e) { return ok(e) && (T1.parts || partOf(e) === part(it)); });
      to = pool.filter(function (e) { return !has(tried, e); })[0]; if (!to && pool.length) { to = pool[0]; r.tried[key] = [was]; }
      if (!to && q.taken && i < r.items.length - 1) { r.items.push(r.items.splice(i, 1)[0]); return { later: true, was: was }; }
      if (!to) return { why: josa(nm(was), '은', '는') + ' ' + (want ? EQKO[T1.equipment] + josaRo(EQKO[T1.equipment]) + ' 바꿀 운동이 없어 그대로예요' : '바꿀 만한 운동이 없어 그대로예요') };
    }
    if (it.done) { x = Object.assign({}, it, { sets: it.sets - it.done }); delete x.done; it.sets = it.done; r.items.splice(i + 1, 0, x); it = x; }
    it.ex = to; it.key = key; if (slotOf(to) && !(SLOT[it.slot] && has(SLOT[it.slot].ex, to))) { it.slot = slotOf(to); it.c = SLOT[it.slot].c; if (it.part !== '후면' || SLOT[it.slot].part !== '어깨') it.part = SLOT[it.slot].part; if (it.focus) it.focus = req.focus.some(function (f) { return f.part === it.part || f.muscle === SLOT[it.slot].tag; }); }
    refill(it); return { to: to, was: was };
  }
  if (q.intent === 'keep') {
    var left = choose(q.sel); if (!left.length) return no(none(q.sel)); var k9 = r.items.filter(function (z, k) { return (q.one ? !has(left, k) || left.indexOf(k) < q.one : has(left, k)) || z.done; }), out9 = r.items.filter(function (z) { return k9.indexOf(z) < 0; });
    if (!out9.length) return no('이미 그것만 있어요'); r.items = k9; r.changed = out9.map(function (z) { return z.ex; }); return end(out9.length > 1 ? '운동 ' + out9.length + '개를 뺐어요' : josa(nm(out9[0].ex), '을', '를') + ' 뺐어요');
  }
  if (q.intent === 'sets') {
    var sl9 = q.sel.length ? choose(q.sel) : q.current ? [cur()] : r.items.map(function (z, k) { return k; }); if (!sl9.length) return no(none(q.sel));
    sl9.forEach(function (k) { var z = r.items[k]; if (!z || z.slot === 'cardio' || !open(z)) return; var v = Math.max(1, z.done || 0, Math.min(8, q.n || z.sets + q.by)); if (v !== z.sets) { z.sets = v; r.changed.push(z.ex); } });
    return r.changed.length ? end((r.changed.length > 1 ? '' : nm(r.changed[0]) + ' ') + (q.n ? q.n + '세트로 맞췄어요' : SAY1[Math.abs(q.by)].replace('하나', '한').replace('둘', '두').replace('셋', '세') + ' 세트' + (r.changed.length > 1 ? '씩 ' : ' ') + (q.by > 0 ? '늘렸어요' : '줄였어요'))) : no('세트를 더 바꿀 수 없어요');
  }
  if (q.intent === 'drop' || q.intent === 'pain') {
    var hurt = q.avoid.some(function (a) { return a.joint; }), gone = [], name = q.avoid.filter(function (a) { return a.exercise; })[0];
    if (q.sel && q.sel.length) { x = spareOut(choose(q.sel)); if (!x.length) return no(none(q.sel)); gone = pickN(x, q.one, true).map(function (k) { return r.items[k].ex; }); var w9 = either(q.sel); if (w9.length) r.notes.push(josa(nm(w9[0].ex), '은', '는') + ' ' + other(w9[0].ex, q.sel) + ' 할 수 있어 남겼어요'); }
    else if (q.current || !q.avoid.length) { i = cur(); if (i >= 0) gone = [r.items[i].ex]; }
    else gone = r.items.filter(function (z) { return open(z) && (banned(z.ex, { avoid: q.avoid }) || q.avoid.some(function (a) { return a.part && (a.part === part(z) || a.part === z.part); })); }).map(function (z) { return z.ex; });
    if (!gone.length && name) { i = idx(name.exercise); if (i >= 0) gone = [r.items[i].ex]; }
    if (!gone.length) return no(hurt ? '뺄 운동이 없어요. 아프면 전문가와 상의하세요' : '뺄 운동이 없어요');
    var keep = r.items.filter(function (z) { return !has(gone, z.ex) || z.done; }); if (!keep.length && !hurt) return no('다 빼면 남는 운동이 없어요');
    keep.forEach(function (z) { if (has(gone, z.ex)) z.sets = z.done; }); r.items = keep; r.changed = gone; req.avoid = req.avoid.concat(q.avoid.length ? q.avoid : gone.map(function (e) { return { exercise: e }; })); req.exercises = req.exercises.filter(function (e) { return !has(gone, e); });
    if (hurt) r.notes.push('아프면 전문가와 상의하세요'); return end(gone.length > 1 ? '운동 ' + gone.length + '개를 뺐어요' : josa(nm(gone[0]), '을', '를') + ' 뺐어요');
  }
  if (q.intent === 'order') {
    var c0 = r.items[cur()], mv = r.items.filter(function (z, k) { return q.sel ? has(choose(q.sel), k) : q.exercises.length ? z === r.items[idx(q.exercises[0])] : q.parts.length ? (has(q.parts, z.part) || has(q.parts, part(z))) && (!q.focus.length || q.focus.some(function (f) { return SLOT[z.slot] && SLOT[z.slot].tag === f.muscle; })) : z === c0; }); if (!mv.length) return no('그 운동은 이 루틴에 없어요');
    if (q.place === 'switch') { if (mv.length !== 2) return no('두 운동이 모두 있어야 해요'); var ia = r.items.indexOf(mv[0]), ib = r.items.indexOf(mv[1]); r.items[ia] = mv[1]; r.items[ib] = mv[0]; r.changed = mv.map(function (z) { return z.ex; }); return end('순서를 바꿨어요'); }
    var rest = r.items.filter(function (z) { return mv.indexOf(z) < 0; }); r.items = q.place === 'last' ? rest.concat(mv) : rest.filter(function (z) { return z.done; }).concat(mv, rest.filter(function (z) { return !z.done; })); r.changed = mv.map(function (z) { return z.ex; });
    return end(nm(mv[0].ex) + (q.place === 'last' ? ' 뒤로' : ' 먼저'));
  }
  if (q.intent === 'add') {
    var add = [];
    if (q.kind) { // '컬 하나 더', '케이블 운동 하나 넣어줘': 이 루틴의 부위에서, 아직 안 쓴 자리부터
      var g = q.kind, c9 = g.equip ? CODE[g.equip].split('') : null, ps = g.parts || (g.muscle ? [TAG[g.muscle].part] : r.parts), lim9 = Object.assign({}, req, { exercises: [], avoid: req.avoid.filter(function (a) { return !(a.equipment && a.equipment === g.equip); }) });
      var can9 = function (e) { var S = SLOT[HOME[e]]; return !banned(e, lim9) && shown(e, h, t) && (!c9 || uses(e, c9)) && (!g.move || moveOf(e, g.move, true)) && (g.comp === undefined || !!S.c === !!g.comp) && (!g.muscle || S.tag === g.muscle) && !(req.level === 'beginner' && has(HARDONE, e)) && !/^(handstand_pushup|sissy_squat|nordic_curl)$/.test(e) && (g.equip || !/h/.test(EQ[e]) || S.part === '복근') && S.part !== '유산소'; };
      for (var n9 = 0; n9 < Math.min(3, q.one); n9++) {
        var got = null, full9 = [ps, Object.keys(ORDER)];
        [0, 1, 2].forEach(function (pass) { if (got) return; (full9[pass === 2 && !g.parts && !g.muscle ? 1 : 0]).forEach(function (p) { ORDER[p].forEach(function (sl) { if (got || pass !== 1 && r.items.concat(add).some(function (z) { return z.slot === sl; })) return; var e = SLOT[sl].ex.filter(function (e) { return can9(e) && !r.items.concat(add).some(function (z) { return z.ex === e; }); }).sort(function (a, b) { return (h.ex[b] ? 1 : 0) - (h.ex[a] ? 1 : 0); })[0]; if (e) got = { ex: e, part: p, slot: sl, c: SLOT[sl].c, focus: false, sets: 3 }; }); }); });
        if (got) add.push(got);
      }
      if (!add.length) return no('더 넣을 만한 운동이 없어요');
    }
    else q.exercises.forEach(function (e) { if (!r.items.some(function (z) { return z.ex === e; })) add.push({ ex: e, part: partOf(e), slot: slotOf(e) || 'x:' + e, c: slotOf(e) ? SLOT[slotOf(e)].c : 1, focus: false, sets: slotOf(e) === 'cardio' ? 1 : 3 }); });
    if (!q.exercises.length && !q.kind) q.parts.forEach(function (p) {
      var used = r.items.map(function (z) { return z.slot; }), fm = q.focus.filter(function (f) { return TAG[f.muscle].part === p; }), list = fm.length ? TAG[fm[0].muscle].slots : ORDER[p], free = Object.assign({}, req, { exercises: [], avoid: req.avoid.filter(function (a) { return a.part !== p; }) }), e = null, sl;
      for (var k = 0; k < list.length && !e; k++) { sl = list[k]; e = has(used, sl) ? null : pick(sl, free, h, t); if (e && r.items.some(function (z) { return z.ex === e; })) e = null; }
      if (e) add.push({ ex: e, part: p, slot: sl, c: SLOT[sl].c, focus: false, sets: p === '유산소' ? 1 : 3 });
    });
    if (!add.length) { i = q.exercises.length ? idx(q.exercises[0]) : -1; if (i >= 0) { r.items[i].sets++; r.changed = [r.items[i].ex]; return end(nm(r.items[i].ex) + ' 한 세트 더'); } return no('더 넣을 운동이 없어요'); }
    if (q.cardio || q.minutes) req.cardio = q.cardio || q.minutes;
    add.forEach(function (z) { refill(z); var at = -1; if (q.place === 'last' || z.slot === 'cardio') at = r.items.length; else if (q.place === 'first') at = r.items.filter(function (y) { return y.done; }).length; else { r.items.forEach(function (y, k) { if (part(y) === part(z)) at = k + 1; }); if (at < 0) { at = r.items.length; while (at > 0 && (r.items[at - 1].part === '복근' && z.part !== '복근' || r.items[at - 1].slot === 'cardio')) at--; } } r.items.splice(at, 0, z); });
    r.changed = add.map(function (z) { return z.ex; }); return end(josa(add.map(function (z) { return z.name; }).join(', '), '을', '를') + ' 넣었어요');
  }
  if (q.intent === 'light' || q.intent === 'hard') {
    r.items.forEach(function (z) { if (z.slot === 'cardio' || !open(z)) return; var n = q.intent === 'light' ? Math.max(z.done || 0, Math.ceil(z.sets / 2)) : Math.min(6, z.sets + 1); if (n !== z.sets) { z.sets = n; r.changed.push(z.ex); } });
    return r.changed.length ? end(q.intent === 'light' ? '세트를 반으로 줄였어요. 무게는 그대로예요' : '한 세트씩 늘렸어요') : no('더 바꿀 것이 없어요');
  }
  var now = total(r.items);
  if (q.intent === 'shorter') {
    if (q.fit && q.minutes > now + 3) return change1(r0, Object.assign({}, q, { intent: 'longer' }), records, today);
    var goal = Math.max(8, q.minutes || (q.by ? now - q.by : q.count ? 999 : now * .65)), todo = r.items.filter(open); if (!(q.count && q.count < todo.length) && now <= goal + .5) return no('지금도 ' + Math.round(now) + '분이면 끝나요');
    // 하던 운동, 첫 운동, 부위마다 첫 운동이 먼저 남고 뒤 운동부터 빠져요. 세트는 2까지
    var seen = {}, full = {}, took = [], grew = true; todo = todo.map(function (z, k) { var f = !seen[z.part]; seen[z.part] = 1; return [(z.done ? -100 : 0) + (k ? 0 : -50) + (f ? 0 : 12) + (z.c ? 0 : 6) + (z.slot === 'cardio' ? 60 : 0) + k, z]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (z) { return z[1]; });
    todo.forEach(function (z) { full[z.ex] = z.sets; if (q.count && took.length >= q.count) return; z.sets = Math.min(z.sets, (z.done || 0) + 2); if (!took.length && full[z.ex] > 2) z.sets = Math.min(full[z.ex], (z.done || 0) + 3); if (!took.length || tm(took.concat(z)) <= goal + .5) took.push(z); });
    while (grew) { grew = false; took.forEach(function (z) { if (z.sets < full[z.ex]) { z.sets++; if (tm(took) > goal + .5) z.sets--; else grew = true; } }); }
    r.items = r.items.filter(function (z) { var stay = todo.indexOf(z) < 0 || took.indexOf(z) >= 0; if (!stay) r.changed.push(z.ex); return stay; }); req.minutes = Math.round(Math.min(goal, 180)); return end(Math.round(total(r.items)) + '분으로 줄였어요');
  }
  if (q.intent === 'longer') {
    var end1 = q.minutes || now + (q.by || 15), on = {}, go = true, n0 = r.items.length; if (end1 <= now + 1) return no('지금도 ' + Math.round(now) + '분이에요'); r.items.forEach(function (z) { on[z.slot] = 1; });
    var fits = function () { return total(r.items) <= end1 + .5 && !over(r.items, 15); };
    while (go) { go = false; // 세트를 4까지, 그다음 새 운동
      r.items.forEach(function (z) { if (z.slot === 'cardio' || z.sets >= 4 || !open(z)) return; z.sets++; if (fits()) { go = true; r.changed.push(z.ex); } else z.sets--; });
      for (var d = 0; d < 8 && !go; d++) r.parts.forEach(function (p) {
        var sl = ORDER[p][d]; if (go || !sl || on[sl] || sl === 'cardio' || (sl === 'uni' && on.guni) || (sl === 'guni' && on.uni) || (r.split === 'push' && /^rear/.test(sl)) || (sl === 'row' && on.dead)) return; on[sl] = 1;
        var only = req.focus.filter(function (f) { return f.weight >= 1 && TAG[f.muscle].part === p; }); if (only.length && !only.some(function (f) { return has(TAG[f.muscle].slots, sl); })) return;
        var e = pick(sl, Object.assign({}, req, { exercises: [] }), h, t, on.dead); if (!e || r.items.some(function (z) { return z.ex === e; })) return;
        var z = refill({ ex: e, part: p, slot: sl, c: SLOT[sl].c, focus: false, sets: 2 }); r.items.push(z); if (fits()) { go = true; r.changed.push(e); } else r.items.pop();
      });
    }
    if (!r.changed.length) return no('지금도 충분해요'); var extra = r.items.splice(n0); extra.forEach(function (z) { var at = -1; r.items.forEach(function (y, k) { if (part(y) === part(z)) at = k + 1; }); r.items.splice(at < 0 ? r.items.length : at, 0, z); });
    r.changed = uniq(r.changed); req.minutes = Math.round(end1); return end(Math.round(total(r.items)) + '분으로 늘렸어요');
  }
  return no('아직 못 하는 말이에요');
}
function josaRo(w) { var c = w.charCodeAt(w.length - 1) - 0xAC00; return c >= 0 && c % 28 > 0 && c % 28 !== 8 ? '으로' : '로'; }

function goalRep(i) { return i.reps ? Math.min(15, Math.round((i.reps[0] + i.reps[1]) / 2)) : null; }
function toPlan(r) { return r.items.map(function (i) { var a = []; for (var k = 0; k < i.sets; k++) a.push({ kg: i.sec ? 0 : i.kg, reps: goalRep(i), sec: i.sec }); return { ex: i.ex, sets: a }; }); }
function text(r) { return r.items.map(function (i) { return i.name + ' ' + (i.slot === 'cardio' ? Math.round(i.sec / 60) + '분' : i.sets + '세트 × ' + (i.reps ? i.reps.join('~') + '회' : i.sec + '초')); }); }

var api = { understand: understand, make: make, change: change, next: next, question: question, answer: answer, EQKO: EQKO, MOVE: MOVE, toPlan: toPlan, text: text, norm: norm, partOf: partOf, slotOf: slotOf, credit: credit, uses: uses, SLOT: SLOT, TAG: TAG, SPLIT: SPLIT, EQ: EQ, CODE: CODE };
root.GymCoach = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
