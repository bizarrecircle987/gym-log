/* 근육·운동 데이터. window.GymData */
(function (root) {
  'use strict';

  var MUSCLES = [
    ['chest_upper', '상부 가슴', '가슴'], ['chest_mid', '중앙 가슴', '가슴'], ['chest_lower', '하부 가슴', '가슴'],
    ['traps_upper', '상부 승모', '등'], ['traps_mid', '중앙 승모', '등'], ['traps_lower', '하부 승모', '등'],
    ['rhomboids', '능형근', '등'], ['lats_upper', '상부 광배', '등'], ['lats_lower', '하부 광배', '등'],
    ['erectors', '기립근', '등'], ['rotator_cuff', '대원근·회전근개', '등'],
    ['delt_front', '전면 삼각근', '어깨'], ['delt_side', '측면 삼각근', '어깨'], ['delt_rear', '후면 삼각근', '어깨'],
    ['biceps', '이두', '팔'], ['brachialis', '상완근', '팔'], ['triceps_long', '삼두 장두', '팔'],
    ['triceps_lateral', '삼두 외측두', '팔'], ['forearm_flexors', '전완 굴곡근', '팔'], ['forearm_extensors', '전완 신전근', '팔'],
    ['abs_upper', '상복부', '복근'], ['abs_lower', '하복부', '복근'], ['obliques', '외복사근', '복근'],
    ['glute_max', '대둔근', '둔근'], ['glute_med', '중둔근', '둔근'],
    ['quads_rectus', '대퇴직근', '하체'], ['quads_lateral', '외측광근', '하체'], ['quads_medial', '내측광근', '하체'],
    ['hamstrings', '햄스트링', '하체'], ['adductors', '내전근', '하체'], ['calves_gastro', '비복근', '하체'], ['calves_soleus', '가자미근', '하체']
  ].map(function (m) { return { id: m[0], name: m[1], group: m[2] }; });

  // '유산소'에는 근육이 없고, 운동 분류에만 쓰여요.
  var GROUPS = ['가슴', '등', '어깨', '팔', '복근', '둔근', '하체', '유산소'];
  /* 분류의 옛 이름. 저장(gym.v1·백업·온라인)에는 옛 이름을 그대로 둬서 옛 앱과 새 앱이 서로 읽어요. 화면에는 새 이름만.
     groupName: 저장된 것 → 화면, storedGroup: 화면 → 저장, routineName: 옛 이름으로 저절로 지어진 루틴 이름 */
  var NEW = { '코어': '복근', '엉덩이': '둔근', '다리': '하체' };
  function groupName(g) { return Object.prototype.hasOwnProperty.call(NEW, g) ? NEW[g] : g; }
  function storedGroup(g) { for (var k in NEW) if (NEW[k] === g) return k; return g; }
  function routineName(n) { return String(n).replace(/^(코어|엉덩이|다리)(?= 하는 날(?: \d+)?$)/, function (g) { return NEW[g]; }); }

  // 근육 약어
  var K = {
    cu: 'chest_upper', cm: 'chest_mid', cl: 'chest_lower', tu: 'traps_upper', tm: 'traps_mid', tw: 'traps_lower',
    rh: 'rhomboids', lu: 'lats_upper', ll: 'lats_lower', er: 'erectors', rc: 'rotator_cuff',
    df: 'delt_front', ds: 'delt_side', dr: 'delt_rear', bi: 'biceps', br: 'brachialis', to: 'triceps_long', ta: 'triceps_lateral',
    ff: 'forearm_flexors', fe: 'forearm_extensors', au: 'abs_upper', al: 'abs_lower', ob: 'obliques', gx: 'glute_max', gm: 'glute_med',
    qr: 'quads_rectus', ql: 'quads_lateral', qm: 'quads_medial', hs: 'hamstrings', ad: 'adductors', cg: 'calves_gastro', cs: 'calves_soleus'
  };

  // [id, 이름, 분류, 타입(w/b/t), bw, 근육 기여도, 별칭(쉼표 구분, 띄어쓰기는 무시됨)]
  var RAW = [
    // ── 가슴
    ['bench_press', '벤치프레스', '가슴', 'w', 0, 'cm1 cl.6 cu.5 df.5 ta.6 to.35 rc.15', '벤치,바벨벤치,바벨벤치프레스,플랫벤치,플랫벤치프레스,평벤치,벤치프레쓰,벤치프레,벤프,벤취,벤취프레스,벤치프레이스,밴치프레스,바벨프레스,바벨체스트프레스,flat bench,bench press,bench'],
    ['incline_bench_press', '인클라인 벤치프레스', '가슴', 'w', 0, 'cu1 cm.55 df.65 ta.5 to.3 cl.1 rc.15', '인클라인,인클라인벤치,인클라인프레스,인클라인바벨프레스,인클라인바벨벤치프레스,인클라인바벨,인클벤치,인클,인클벤치프레스,잉클라인벤치프레스,잉클라인벤치,인클라인벤치프레쓰,윗가슴벤치,incline bench press,incline bench,incline press'],
    ['decline_bench_press', '디클라인 벤치프레스', '가슴', 'w', 0, 'cl1 cm.7 ta.6 to.35 df.3 cu.1 rc.15', '디클라인,디클라인벤치,디클라인프레스,디클라인바벨프레스,디클벤치,decline bench press,decline bench'],
    ['db_bench_press', '덤벨 벤치프레스', '가슴', 'w', 0, 'cm1 cl.55 cu.5 df.5 ta.45 to.25 rc.2 bi.1', '덤벨프레스,덤벨벤치,덤벨체스트프레스,플랫덤벨프레스,플랫덤벨벤치프레스,덤벨플랫프레스,덤프,덤벨프레쓰,아령벤치프레스,dumbbell bench press,dumbbell press'],
    ['incline_db_press', '인클라인 덤벨프레스', '가슴', 'w', 0, 'cu1 cm.5 df.6 ta.4 to.25 rc.2 cl.1', '인클라인덤벨,인클라인덤벨벤치프레스,인클라인덤벨벤치,인클덤벨프레스,인클덤벨,인덤프,잉클라인덤벨프레스,덤벨인클라인프레스,덤벨인클라인벤치프레스,덤벨인클라인,incline dumbbell press'],
    ['decline_db_press', '디클라인 덤벨프레스', '가슴', 'w', 0, 'cl1 cm.65 ta.45 to.3 df.3 cu.1 rc.2', '디클라인덤벨,디클라인덤벨벤치프레스,디클라인덤벨벤치,디클덤벨프레스,디클덤벨,덤벨디클라인프레스,decline dumbbell press'],
    ['chest_press', '체스트프레스 머신', '가슴', 'w', 0, 'cm1 cl.5 cu.4 df.45 ta.5 to.3', '체스트프레스,췌스트프레스,채스트프레스,머신체스트프레스,머신벤치프레스,벤치프레스머신,해머체스트프레스,해머스트렝스체스트프레스,체스트머신,가슴프레스,체프,chest press'],
    ['incline_machine_press', '인클라인 체스트프레스 머신', '가슴', 'w', 0, 'cu1 cm.5 df.55 ta.45 to.3', '인클라인체스트프레스,인클라인머신프레스,인클라인머신,인클라인프레스머신,머신인클라인프레스,해머인클라인프레스,인클라인해머프레스,인클라인체스트머신'],
    ['decline_machine_press', '디클라인 체스트프레스 머신', '가슴', 'w', 0, 'cl1 cm.6 ta.5 to.3 df.3', '디클라인체스트프레스,디클라인머신프레스,디클라인머신,디클라인프레스머신,와이드체스트프레스,와이드체스트'],
    ['smith_bench_press', '스미스 벤치프레스', '가슴', 'w', 0, 'cm1 cl.55 cu.5 df.5 ta.55 to.3', '스미스벤치,스미스머신벤치프레스,스미스머신벤치,스미스프레스'],
    ['smith_incline_press', '스미스 인클라인 프레스', '가슴', 'w', 0, 'cu1 cm.5 df.6 ta.45 to.3', '스미스인클라인,스미스인클라인벤치프레스,스미스인클라인벤치,스미스머신인클라인벤치프레스,스미스머신인클라인프레스,스미스머신인클라인,인클라인스미스,인클라인스미스프레스,인클라인스미스벤치프레스'],
    ['smith_decline_press', '스미스 디클라인 프레스', '가슴', 'w', 0, 'cl1 cm.6 ta.5 to.3 df.3', '스미스디클라인,스미스디클라인벤치프레스,스미스디클라인벤치,스미스머신디클라인벤치프레스,스미스머신디클라인프레스,스미스머신디클라인,디클라인스미스'],
    ['pec_deck', '펙덱 플라이', '가슴', 'w', 0, 'cm1 cl.5 cu.45 df.3 bi.1', '펙덱,펙덱플라이,팩덱,팩덱플라이,팩덱플라이머신,펙댁,팩댁,펙댁플라이,펙데크,펙데크플라이,백덱플라이,체스트플라이,체스트플라이머신,머신플라이,플라이머신,버터플라이머신,버터플라이,가슴플라이,pec deck'],
    ['cable_fly', '케이블 플라이', '가슴', 'w', 0, 'cm1 cl.6 cu.4 df.3 bi.1 ob.1', '케이블크로스오버,크로스오버,케이블체스트플라이,케이블크로스,크로스오버플라이,하이케이블플라이,케이블플라이스,cable fly,cable crossover'],
    ['low_cable_fly', '로우 케이블 플라이', '가슴', 'w', 0, 'cu1 cm.5 df.45 bi.15', '로우투하이플라이,로우투하이케이블플라이,로케이블플라이,인클라인케이블플라이,로우풀리플라이'],
    ['db_fly', '덤벨 플라이', '가슴', 'w', 0, 'cm1 cl.5 cu.45 df.35 bi.15', '플라이,덤벨플라이스,덤벨후라이,플랫덤벨플라이,dumbbell fly'],
    ['incline_db_fly', '인클라인 덤벨플라이', '가슴', 'w', 0, 'cu1 cm.5 df.4 bi.15', '인클라인플라이,인클라인덤벨플라이스,incline fly'],
    ['pushup', '푸쉬업', '가슴', 'b', .64, 'cm1 cl.6 cu.4 df.5 ta.55 to.3 au.2 al.15', '푸샵,푸쉬엎,팔굽혀펴기,팔굽혀피기,팔굽혀 펴기,팔굽,푸쉬없,푸숍,와이드푸쉬업,push up,pushup,push-up'],
    ['diamond_pushup', '다이아몬드 푸쉬업', '팔', 'b', .64, 'ta1 to.7 cm.6 cl.4 df.4 au.2', '다이아몬드푸쉬업,내로우푸쉬업,클로즈그립푸쉬업,다이아푸쉬업'],
    ['dips', '딥스', '가슴', 'b', .95, 'cl1 ta.8 cm.6 to.5 df.45 rh.1', '딥,체스트딥스,딥쓰,디입스,평행봉,중량딥스,중딥,가슴딥스,dips,dip'],
    ['assisted_dips', '어시스트 딥스', '가슴', 'b', .95, 'cl1 ta.8 cm.6 to.5 df.45', '어시스트딥,딥스머신,머신딥스,어시스티드딥스,보조딥스'],
    // ── 등
    ['deadlift', '데드리프트', '등', 'w', 0, 'er1 gx.85 hs.7 tu.5 tm.4 lu.3 ll.4 ff.5 ad.4 ql.35 qm.35 qr.2 rh.3 au.2', '데드,컨벤데드,컨벤셔널데드,컨벤셔널데드리프트,컨벤셔널,바벨데드,바벨데드리프트,데드리프,데드리프드,데들리프트,데드맆,데드립트,데드리프터,대드리프트,deadlift,dead lift'],
    ['sumo_deadlift', '스모 데드리프트', '둔근', 'w', 0, 'gx1 ad.8 er.7 ql.55 qm.55 hs.5 qr.3 tu.45 tm.35 ff.5 gm.4', '스모데드,스모대드,수모데드리프트,수모데드,스모,sumo deadlift'],
    ['trapbar_deadlift', '트랩바 데드리프트', '하체', 'w', 0, 'gx1 ql.85 qm.85 qr.45 er.7 hs.5 tu.5 ff.5 ad.4', '트랩바데드,트랩바,헥스바데드리프트,헥스바데드'],
    ['rack_pull', '랙풀', '등', 'w', 0, 'er1 tu.7 tm.6 gx.6 rh.4 ll.35 lu.3 ff.5 hs.3', '렉풀,락풀,랙풀데드,부분데드리프트,rack pull'],
    ['lat_pulldown', '랫풀다운', '등', 'w', 0, 'lu1 ll.7 rc.5 bi.5 br.35 rh.4 tw.4 tm.3 dr.25 ff.3', '랫풀,렛풀,렛풀다운,랫풀다운머신,와이드랫풀다운,와이드그립랫풀다운,랫다운,랏풀다운,랫폴다운,랫플다운,래풀다운,레풀다운,랩풀다운,랜풀다운,레프풀다운,풀다운,넥풀다운,프론트랫풀다운,비하인드넥랫풀다운,lat pulldown,lat pull down'],
    ['close_grip_pulldown', '클로즈그립 랫풀다운', '등', 'w', 0, 'll1 lu.7 bi.6 br.4 rc.4 rh.35 tw.35 tm.3 ff.3 dr.2', '내로우랫풀다운,내로우그립랫풀다운,브이바랫풀다운,브이바풀다운,클로즈랫풀다운,언더그립랫풀다운,언더그립풀다운,리버스그립랫풀다운,리버스랫풀다운,맥그립랫풀다운,패러럴그립랫풀다운'],
    ['one_arm_pulldown', '원암 랫풀다운', '등', 'w', 0, 'll1 lu.7 rc.4 bi.5 br.35 rh.3 tw.3 dr.2 ff.3 ob.15', '원암풀다운,원암랫풀,원암렛풀다운,싱글암랫풀다운,싱글암풀다운,한팔랫풀다운,한손랫풀다운,원암케이블풀다운,원암케이블랫풀다운,one arm lat pulldown'],
    ['machine_pulldown', '하이로우 머신', '등', 'w', 0, 'll1 lu.8 rh.5 tm.45 tw.45 rc.4 bi.45 br.3 dr.35 ff.25', '하이로우,하이로,하이로우머신,해머하이로우,하이풀리로우,머신풀다운,머신랫풀다운,해머풀다운,high row,버티컬트랙션,프론트풀다운머신'],
    ['arm_pulldown', '암풀다운', '등', 'w', 0, 'll1 lu.8 rc.45 to.35 tw.2 cl.15 au.2', '스트레이트암풀다운,스트레이트암,스트레이트암랫풀다운,케이블암풀다운,케이블풀오버,로프풀오버,암플다운,straight arm pulldown'],
    ['pullover_machine', '풀오버 머신', '등', 'w', 0, 'll1 lu.85 rc.4 to.3 cl.2 tw.2 au.2', '머신풀오버,랫풀오버머신,머신랫풀오버,랫풀오버,너틸러스풀오버,노틸러스풀오버,pullover machine'],
    ['pullup', '풀업', '등', 'b', 1, 'lu1 ll.7 rc.5 bi.55 br.45 tw.45 rh.4 tm.3 dr.25 ff.4 au.15', '턱걸이,턱거리,턱걸리,풀엎,풀없,푸럽,중량풀업,중량턱걸이,중풀,와이드풀업,맨몸풀업,pull up,pullup,pull-up'],
    ['chinup', '친업', '등', 'b', 1, 'll1 lu.7 bi.8 br.5 rc.4 rh.35 tw.35 tm.3 ff.4 cl.15 au.15', '언더그립풀업,언더그립턱걸이,친엎,중량친업,chin up,chinup,chin-up'],
    ['assisted_pullup', '어시스트 풀업', '등', 'b', 1, 'lu1 ll.7 rc.5 bi.55 br.4 tw.4 rh.4 tm.3 dr.25 ff.3', '어시스트풀업머신,어시스티드풀업,어시스트턱걸이,어시스트친업,풀업머신,턱걸이머신,풀업어시스트,보조풀업,보조턱걸이,밴드풀업,밴드턱걸이'],
    ['inverted_row', '인버티드 로우', '등', 'b', .6, 'rh1 tm.9 lu.6 ll.6 dr.5 bi.5 br.3 tw.4 ff.3 rc.35', '인버티드로,인버티드로우,오스트레일리안풀업,수평풀업,바디로우'],
    ['barbell_row', '바벨로우', '등', 'w', 0, 'll.9 lu.8 rh1 tm.85 tw.5 tu.3 dr.5 rc.4 bi.45 br.35 er.5 ff.35 hs.15', '바벨로,벤트오버로우,벤트오버바벨로우,밴트오버로우,벤트오버로,벤트오버바벨로,바벨벤트오버로우,바벨노우,바벨노,바벨로오,언더그립바벨로우,언더바벨로우,barbell row,bent over row'],
    ['pendlay_row', '펜들레이 로우', '등', 'w', 0, 'lu1 rh.9 tm.8 ll.7 dr.5 rc.4 bi.4 br.3 er.5 tw.45 ff.35', '팬들레이로우,펜들레이로,펜들레이,팬들레이,pendlay row'],
    ['smith_row', '스미스 바벨로우', '등', 'w', 0, 'll.9 lu.8 rh1 tm.85 tw.5 tu.25 dr.5 rc.4 bi.45 br.35 er.35 ff.3', '스미스로우,스미스로,스미스머신로우,스미스머신바벨로우,스미스벤트오버로우,스미스바벨로,smith machine row'],
    ['db_row', '덤벨로우', '등', 'w', 0, 'll1 lu.75 rh.6 tm.55 rc.4 dr.45 bi.45 br.35 tw.35 ff.35 ob.15 er.15', '덤벨로,원암덤벨로우,원암덤벨로,원암로우,원암로,한팔덤벨로우,한팔로우,한손덤벨로우,싱글암덤벨로우,덤벨원암로우,덤벨벤트오버로우,벤트오버덤벨로우,dumbbell row'],
    ['chest_supported_db_row', '체스트 서포티드 덤벨로우', '등', 'w', 0, 'rh1 tm.9 lu.7 ll.7 tw.5 dr.5 rc.35 bi.4 br.35 ff.3', '인클라인덤벨로우,인클덤벨로우,체스트서포트덤벨로우,체스트서포티드덤벨로,체스트서포트덤벨로,인클라인벤치덤벨로우,엎드려덤벨로우,chest supported dumbbell row'],
    ['seal_row', '실로우', '등', 'w', 0, 'rh1 tm.9 lu.75 ll.75 tw.5 dr.5 rc.35 bi.45 br.35 ff.3', '씰로우,실로,바벨실로우,덤벨실로우,벤치풀,프론로우,seal row'],
    ['tbar_row', '티바로우', '등', 'w', 0, 'rh1 tm.95 lu.75 ll.7 dr.5 tw.5 rc.4 bi.45 br.35 er.35 ff.35 tu.3', '티바,티바로,t바로우,t바로,t바,티바아로우,티발로우,티빠로우,티바로우머신,티바머신,t-bar row,t bar row,tbar row'],
    ['seated_cable_row', '시티드 케이블 로우', '등', 'w', 0, 'll1 lu.7 rh.9 tm.8 tw.45 dr.4 rc.35 bi.45 br.35 er.25 ff.3', '시티드로우,시티드로,시티드케이블로,시티드케이블로우,케이블로우,케이블로,롱풀,롱풀로우,롱풀머신,씨티드로우,씨티드로,씨티드케이블로우,시티드로우케이블,시티드롱풀,케이블시티드로우,seated row,cable row'],
    ['one_arm_cable_row', '원암 케이블 로우', '등', 'w', 0, 'll1 lu.7 rh.75 tm.65 tw.4 dr.4 rc.35 bi.45 br.35 ff.3 ob.2', '원암케이블로,원암시티드로우,원암시티드로,원암롱풀,싱글암케이블로우,싱글암시티드로우,한팔케이블로우,한손케이블로우,one arm cable row'],
    ['machine_row', '머신 로우', '등', 'w', 0, 'rh1 tm.9 ll.8 lu.75 tw.45 dr.45 rc.35 bi.4 br.3 ff.25', '머신로,시티드로우머신,시티드머신로우,로우머신,로우로우,로우로우머신,해머로우,해머스트렝스로우,체스트서포티드로우,체스트서포트로우,아이소래터럴로우,시티드머신로,machine row'],
    ['meadows_row', '메도우 로우', '등', 'w', 0, 'lu1 rc.6 ll.7 rh.6 tm.6 dr.5 bi.4 br.3 ff.3', '메도우즈로우,메도우로,메도우스로우,랜드마인로우'],
    ['db_pullover', '덤벨 풀오버', '등', 'w', 0, 'll1 lu.7 cm.4 cl.4 to.4 rc.35 cu.2', '풀오버,바벨풀오버,pullover'],
    ['back_extension', '백 익스텐션', '등', 'b', .5, 'er1 gx.6 hs.55 ad.15', '백익스텐션,백익스텐션머신,하이퍼익스텐션,하이퍼,45도백익스텐션,로만체어,로만체어백익스텐션,등신전,허리신전,back extension,hyperextension'],
    ['reverse_hyper', '리버스 하이퍼', '둔근', 'b', .35, 'gx1 er.6 hs.6', '리버스하이퍼익스텐션'],
    ['superman', '슈퍼맨', '등', 'b', .3, 'er1 gx.5 hs.3 tw.3 dr.2', '슈퍼맨운동,수퍼맨'],
    ['good_morning', '굿모닝', '등', 'w', 0, 'er1 hs.85 gx.6 ad.25', '굿모닝엑서사이즈,바벨굿모닝,굳모닝,good morning'],
    ['shrug', '슈러그', '등', 'w', 0, 'tu1 tm.35 ff.4 rh.15', '바벨슈러그,덤벨슈러그,스미스슈러그,머신슈러그,슈럭,쉬러그,슈러크,승모슈러그,shrug,케이블슈러그'],
    ['neck_extension', '목 익스텐션', '등', 'w', 0, 'tu1', '목운동,목뒤운동,목신전,넥익스텐션,넥익스텐션머신,넥머신,넥하네스,neck extension'],
    ['farmers_walk', '파머스워크', '등', 't', 0, 'ff1 tu.7 ob.4 er.4 gm.4 au.25 al.25 cs.3', '파머스캐리,파머워크,파머스워킹,파머캐리,farmers walk,farmer walk'],
    // ── 어깨
    ['overhead_press', '오버헤드프레스', '어깨', 'w', 0, 'df1 ds.6 ta.6 to.5 cu.3 tu.35 tw.25 rc.2 au.15 er.15', '밀리터리프레스,밀프,밀리터리,바벨숄더프레스,바벨숄프,오버헤드,오에이치피,스탠딩프레스,바벨오버헤드프레스,밀리터리프레쓰,밀리터리푸레스,스탠딩바벨프레스,스탠딩오버헤드프레스,시티드밀리터리프레스,ohp,overhead press,military press'],
    ['db_shoulder_press', '덤벨 숄더프레스', '어깨', 'w', 0, 'df1 ds.65 ta.5 to.4 cu.25 tu.3 rc.25 tw.2', '숄더프레스,숄프,덤벨숄프,덤숄프,덤벨오버헤드프레스,시티드덤벨프레스,시티드덤벨숄더프레스,쇼울더프레스,덤벨쇼울더프레스,숄더프레쓰,어깨프레스,솔더프레스,덤벨솔더프레스,shoulder press'],
    ['machine_shoulder_press', '머신 숄더프레스', '어깨', 'w', 0, 'df1 ds.55 ta.55 to.4 cu.25 tu.25', '숄더프레스머신,숄프머신,머신숄프,해머숄더프레스,쇼울더프레스머신,머신쇼울더프레스,스미스숄더프레스,스미스머신숄더프레스,스미스오버헤드프레스,스미스밀리터리프레스,비하인드넥프레스,솔더프레스머신'],
    ['arnold_press', '아놀드프레스', '어깨', 'w', 0, 'df1 ds.7 ta.45 to.35 cu.25 tu.25 rc.25', '아놀드,아널드프레스,덤벨아놀드프레스,아놀드덤벨프레스,arnold press'],
    ['landmine_press', '랜드마인 프레스', '어깨', 'w', 0, 'df1 cu.7 ta.5 to.35 ob.25 ds.3', '랜드마인프레스,랜드마인'],
    ['lateral_raise', '사이드 레터럴 레이즈', '어깨', 'w', 0, 'ds1 tu.3 df.2 dr.2 rc.2 fe.1', '사레레,사래레,사레래,사래래,싸레레,사이드레이즈,사이드레터럴,사이드레트럴레이즈,사이드레터널레이즈,사이드레터레이즈,레터럴레이즈,레트럴레이즈,레터널레이즈,덤벨사레레,덤벨레터럴레이즈,덤벨사이드레터럴레이즈,사이드레터럴레이스,사이드래터럴,래터럴,레터럴,lateral raise,side lateral raise'],
    ['cable_lateral_raise', '케이블 레터럴 레이즈', '어깨', 'w', 0, 'ds1 tu.25 df.15 dr.2 rc.25 fe.1', '케이블사레레,케이블사이드레터럴레이즈,케이블사이드레이즈,케이블레터럴,케이블사이드레터럴,케이블사래레'],
    ['machine_lateral_raise', '머신 레터럴 레이즈', '어깨', 'w', 0, 'ds1 tu.25 df.15 dr.15', '머신사레레,사레레머신,머신사이드레터럴레이즈,레터럴레이즈머신,머신사이드레이즈,사이드레터럴레이즈머신,머신사래레'],
    ['front_raise', '프론트 레이즈', '어깨', 'w', 0, 'df1 cu.3 ds.35 tu.2', '프레레,프런트레이즈,프론트레이스,덤벨프론트레이즈,바벨프론트레이즈,케이블프론트레이즈,원판프론트레이즈,플레이트프론트레이즈,프론트레터럴레이즈,front raise'],
    ['rear_delt_raise', '벤트오버 레터럴 레이즈', '어깨', 'w', 0, 'dr1 rh.4 tm.45 rc.35 ds.3 tw.2', '벤레레,벤트오버레이즈,벤트오버사이드레터럴레이즈,밴트오버레터럴레이즈,벤트오버레터럴,리어레터럴레이즈,리어델트레이즈,리어레이즈,후면레이즈,벤오레,벤트오버사레레,rear delt raise'],
    ['reverse_pec_deck', '리버스 펙덱', '어깨', 'w', 0, 'dr1 rh.5 tm.5 rc.35 ds.2 tw.2', '리버스펙덱플라이,리버스팩덱,리버스팩덱플라이,리버스펙덱머신,리어델트플라이,리어델트,리어델트머신,리버스플라이,리버스머신플라이,리어플라이,리어델트플라이머신,후면삼각근머신,reverse pec deck,rear delt fly'],
    ['cable_rear_fly', '케이블 리어델트 플라이', '어깨', 'w', 0, 'dr1 rh.4 tm.45 rc.4 ds.3 tw.25', '케이블리어델트,케이블리버스플라이,케이블리어플라이,케이블후면,케이블후면플라이,케이블벤트오버레터럴레이즈,케이블벤오레,리버스케이블플라이,리버스케이블크로스오버,cable rear delt fly'],
    ['y_raise', 'Y 레이즈', '어깨', 'w', 0, 'tw1 dr.7 ds.6 tm.5 rc.4 rh.3', '와이레이즈,케이블와이레이즈,덤벨와이레이즈,인클라인와이레이즈,와이래이즈,y raise'],
    ['face_pull', '페이스풀', '어깨', 'w', 0, 'dr1 rc.65 tm.6 rh.5 tw.4 bi.2 ds.2', '페이스폴,페이스플,케이블페이스풀,로프페이스풀,훼이스풀,face pull'],
    ['upright_row', '업라이트로우', '어깨', 'w', 0, 'ds1 tu.8 df.35 bi.35 br.3 ff.2 dr.2', '업라이트로,업라이트,바벨업라이트로우,덤벨업라이트로우,케이블업라이트로우,upright row'],
    ['external_rotation', '익스터널 로테이션', '어깨', 'w', 0, 'rc1 dr.35 tw.2', '익스터널로테이션,외회전,회전근개운동,케이블외회전,밴드외회전,external rotation'],
    ['handstand_pushup', '핸드스탠드 푸쉬업', '어깨', 'b', .95, 'df1 ds.6 ta.7 to.5 tu.4 cu.3 tw.3 au.2', '물구나무푸쉬업,물구나무팔굽혀펴기,핸드스탠딩푸쉬업,파이크푸쉬업,hspu'],
    // ── 팔
    ['barbell_curl', '바벨컬', '팔', 'w', 0, 'bi1 br.5 ff.35 fe.15 df.1', '바벨이두컬,이지바컬,이지바이두컬,이지바바이셉스컬,이지바바벨컬,이지컬,ez바컬,ez바이두컬,스탠딩바벨컬,바벨바이셉스컬,바벨걸,barbell curl,ez bar curl'],
    ['db_curl', '덤벨컬', '팔', 'w', 0, 'bi1 br.5 ff.3 fe.15', '이두컬,이두덤벨컬,덤벨이두컬,바이셉컬,바이셉스컬,덤벨바이셉스컬,얼터네이트덤벨컬,얼터네이트컬,스탠딩덤벨컬,시티드덤벨컬,암컬,이두칼,덤벨칼,덤벨걸,이두걸,dumbbell curl,biceps curl,bicep curl'],
    ['incline_db_curl', '인클라인 덤벨컬', '팔', 'w', 0, 'bi1 br.4 ff.25 fe.1', '인클라인컬,인클라인이두컬,인클라인덤벨이두컬,인클라인덤벨걸,incline curl'],
    ['hammer_curl', '해머컬', '팔', 'w', 0, 'br1 bi.65 fe.55 ff.2', '해머덤벨컬,덤벨해머컬,로프해머컬,케이블해머컬,크로스바디해머컬,햄머컬,함마컬,해머걸,해머칼,hammer curl'],
    ['preacher_curl', '프리처컬', '팔', 'w', 0, 'bi1 br.65 ff.3 fe.1', '프리쳐컬,프리쳐,프리처,프리처컬머신,프리쳐컬머신,머신프리처컬,머신프리쳐컬,암컬머신,이두머신,이두컬머신,머신컬,머신이두컬,덤벨프리처컬,덤벨프리쳐컬,스콧컬,preacher curl'],
    ['spider_curl', '스파이더컬', '팔', 'w', 0, 'bi1 br.6 ff.3', '스파이더,스파이더바벨컬,스파이더덤벨컬,덤벨스파이더컬,바벨스파이더컬,스파이더걸,스파이더칼,스파이더이두컬,spider curl'],
    ['cable_curl', '케이블컬', '팔', 'w', 0, 'bi1 br.5 ff.3 fe.1', '케이블이두컬,케이블바이셉스컬,케이블암컬,바이케이블컬,베이지안컬,베이지안케이블컬,케이블걸,cable curl'],
    ['high_cable_curl', '하이 케이블컬', '팔', 'w', 0, 'bi1 br.4 ff.3', '하이케이블이두컬,케이블하이컬,하이풀리컬,더블바이셉스컬,더블바이셉스케이블컬,케이블크로스오버컬,오버헤드케이블컬,high cable curl'],
    ['concentration_curl', '컨센트레이션컬', '팔', 'w', 0, 'bi1 br.5 ff.25', '컨센트레이션,컨센컬,컨센트레이트컬,concentration curl'],
    ['reverse_curl', '리버스컬', '팔', 'w', 0, 'fe1 br.8 bi.4', '리버스바벨컬,바벨리버스컬,리버스이지바컬,reverse curl,케이블리버스컬'],
    ['wrist_curl', '리스트컬', '팔', 'w', 0, 'ff1', '손목컬,덤벨리스트컬,바벨리스트컬,전완컬,리스트걸,wrist curl'],
    ['reverse_wrist_curl', '리버스 리스트컬', '팔', 'w', 0, 'fe1', '리버스손목컬,리스트익스텐션'],
    ['wrist_roller', '리스트 롤러', '팔', 'w', 0, 'fe1 ff.85', '손목롤러,전완롤러,전완말기,손목말기,리스트롤링,리스트로울러,wrist roller'],
    ['hand_gripper', '악력기', '팔', 'w', 0, 'ff1', '핸드그리퍼,그리퍼,악력,악력운동,완력기,앙력기,hand gripper,gripper'],
    ['cable_pushdown', '케이블 푸쉬다운', '팔', 'w', 0, 'ta1 to.5 ff.1', '푸쉬다운,삼두푸쉬다운,트라이셉스푸쉬다운,트라이셉푸쉬다운,로프푸쉬다운,케이블로프푸쉬다운,케이블프레스다운,프레스다운,케이블삼두,삼두케이블,삼두케이블푸쉬다운,케이블삼두푸쉬다운,푸시따운,트라이셉스프레스다운,케이블트라이셉스익스텐션,케이블삼두익스텐션,pushdown,push down,triceps pushdown'],
    ['one_arm_pushdown', '원암 케이블 푸쉬다운', '팔', 'w', 0, 'ta1 to.5 ff.1', '원암푸쉬다운,싱글암푸쉬다운,싱글암케이블푸쉬다운,한팔푸쉬다운,한손푸쉬다운,원암프레스다운,원암케이블프레스다운,원암케이블익스텐션,원암삼두푸쉬다운,one arm pushdown'],
    ['overhead_triceps_ext', '오버헤드 트라이셉스 익스텐션', '팔', 'w', 0, 'to1 ta.6 ff.1', '오버헤드익스텐션,오버헤드트라이셉익스텐션,오버헤드삼두익스텐션,오버헤드케이블익스텐션,케이블오버헤드익스텐션,케이블오버헤드트라이셉스익스텐션,트라이셉스익스텐션,트라이셉익스텐션,삼두익스텐션,덤벨트라이셉스익스텐션,덤벨오버헤드익스텐션,덤벨삼두익스텐션,원암트라이셉스익스텐션,프렌치프레스,overhead triceps extension,triceps extension'],
    ['skull_crusher', '라잉 트라이셉스 익스텐션', '팔', 'w', 0, 'to1 ta.75 ff.1', '스컬크러셔,스컬크러쉬,스컬크래셔,라잉트라이셉스익스텐션,라잉트라이셉익스텐션,라잉익스텐션,라잉삼두익스텐션,라트익,이지바스컬크러셔,skull crusher'],
    ['close_grip_bench', '클로즈그립 벤치프레스', '팔', 'w', 0, 'ta1 to.6 cm.65 cl.45 cu.35 df.5', '클로즈그립벤치,클로즈그립프레스,내로우벤치프레스,내로우그립벤치프레스,내로우벤치,클그벤,close grip bench press'],
    ['triceps_kickback', '덤벨 킥백', '팔', 'w', 0, 'ta1 to.7 dr.15', '트라이셉스킥백,트라이셉킥백,삼두킥백,케이블삼두킥백,킥백,덤벨삼두킥백,triceps kickback'],
    ['triceps_machine', '트라이셉스 머신', '팔', 'w', 0, 'ta1 to.6 cl.2', '삼두머신,트라이셉스익스텐션머신,딥스프레스머신,시티드딥스,시티드딥,시티드딥스머신,삼두익스텐션머신'],
    ['bench_dips', '벤치 딥스', '팔', 'b', .5, 'ta1 to.6 df.4 cl.4', '벤치딥,의자딥스,삼두딥스'],
    // ── 다리
    ['squat', '스쿼트', '하체', 'w', 0, 'ql1 qm1 qr.55 gx.8 ad.6 er.5 hs.3 gm.3 cs.25 au.2', '바벨스쿼트,백스쿼트,바벨백스쿼트,로우바스쿼트,하이바스쿼트,로우바,하이바,스쾃,스쿼드,스퀏,스퀏트,스쿠트,스꽛,스쿼,스퀴트,스쿼트바벨,squat,back squat,squats'],
    ['front_squat', '프론트 스쿼트', '하체', 'w', 0, 'ql1 qm1 qr.65 gx.6 ad.45 er.5 tm.25 au.3 cs.25 gm.25', '프런트스쿼트,바벨프론트스쿼트,프론트스쾃,프스쿼트,front squat'],
    ['smith_squat', '스미스 스쿼트', '하체', 'w', 0, 'ql1 qm1 qr.6 gx.7 ad.5 er.25 hs.25 cs.2', '스미스머신스쿼트,스미스스쾃,smith squat'],
    ['hack_squat', '핵스쿼트', '하체', 'w', 0, 'ql1 qm1 qr.65 gx.55 ad.45 cs.2', '핵스쿼트머신,핵스쾃,헥스쿼트,헥스쾃,핵스쿼드,브이스쿼트,브이스쿼트머신,v스쿼트,펜듈럼스쿼트,파워스쿼트,리버스핵스쿼트,hack squat'],
    ['goblet_squat', '고블릿 스쿼트', '하체', 'w', 0, 'ql1 qm1 qr.6 gx.65 ad.55 au.25 er.25 gm.25', '고블렛스쿼트,고블릿,고블렛,고블린스쿼트,덤벨스쿼트,케틀벨스쿼트,덤벨고블릿스쿼트,goblet squat'],
    ['sumo_squat', '스모 스쿼트', '하체', 'w', 0, 'ad1 gx.85 ql.8 qm.85 qr.4 gm.35 hs.3 er.25', '와이드스쿼트,와이드스탠스스쿼트,스모스쾃,와이드스쾃,덤벨스모스쿼트,케틀벨스모스쿼트,바벨와이드스쿼트,플리에스쿼트,수모스쿼트,sumo squat'],
    ['belt_squat', '벨트 스쿼트', '하체', 'w', 0, 'ql1 qm1 qr.55 gx.7 ad.5 gm.25 hs.2 cs.2', '벨트스쾃,벨트스쿼트머신,벨트스쿼드,belt squat'],
    ['sissy_squat', '시시 스쿼트', '하체', 'b', .75, 'qr1 ql.9 qm.9 al.15', '시시스쾃,시시스쿼트머신,씨씨스쿼트,시시스쿼드,씨시스쿼트,sissy squat'],
    ['bodyweight_squat', '맨몸 스쿼트', '하체', 'b', .65, 'ql1 qm1 qr.5 gx.6 ad.4 hs.2 gm.25 cs.2', '맨몸스쾃,에어스쿼트,점프스쿼트,air squat'],
    ['leg_press', '레그프레스', '하체', 'w', 0, 'ql1 qm1 qr.5 gx.65 ad.5 hs.25 cs.15', '래그프레스,레그프레스머신,레그푸레스,레그프레쓰,레프,파워레그프레스,시티드레그프레스,45도레그프레스,수평레그프레스,핵프레스,leg press'],
    ['one_leg_press', '원레그 프레스', '하체', 'w', 0, 'ql1 qm1 qr.5 gx.7 ad.5 gm.35 hs.25 cs.15', '원레그레그프레스,싱글레그프레스,싱글레그레그프레스,한발레그프레스,한다리레그프레스,외발레그프레스,single leg press'],
    ['leg_extension', '레그 익스텐션', '하체', 'w', 0, 'qr1 ql.95 qm.95', '레익,레그익스텐션머신,레그익스,레그익스텐,레그익스텐전,레그엑스텐션,레그익스탠션,래그익스텐션,래그익스탠션,leg extension'],
    ['leg_curl', '레그컬', '하체', 'w', 0, 'hs1 cg.35 gx.1', '라잉레그컬,레그컬머신,래그컬,레그칼,레그걸,스탠딩레그컬,햄스트링컬,프론레그컬,라잉레그컬머신,leg curl'],
    ['seated_leg_curl', '시티드 레그컬', '하체', 'w', 0, 'hs1 cg.3', '시티드레그컬머신,씨티드레그컬,시티드래그컬,시티드레그칼,시티드레그걸,시티드햄스트링컬,앉아서하는레그컬,seated leg curl'],
    ['rdl', '루마니안 데드리프트', '하체', 'w', 0, 'hs1 gx.85 er.65 ad.4 ff.4 ll.2 tu.2 tm.2', '루마니안데드,루마니안,루데리,루데,알디엘,루마니안대드리프트,루마니아데드리프트,루마니아데드,로마니안데드리프트,로마니안데드,덤벨루마니안데드리프트,덤벨루마니안데드,덤벨데드리프트,덤벨데드,스미스루마니안데드리프트,rdl,romanian deadlift'],
    ['stiff_leg_deadlift', '스티프 레그 데드리프트', '하체', 'w', 0, 'hs1 er.75 gx.7 ad.3 ff.4 tu.2', '스티프레그데드,스티프데드,스티프데드리프트,스티프,스티프레그드데드리프트,스티프레그드,덤벨스티프데드리프트,stiff leg deadlift'],
    ['single_leg_rdl', '원레그 데드리프트', '하체', 'w', 0, 'hs1 gx.9 gm.65 er.45 ad.35 ff.3', '원레그데드,싱글레그데드리프트,싱글레그데드,원레그루마니안데드리프트,원레그루마니안,싱글레그루마니안데드리프트,한발데드리프트,한다리데드리프트,외발데드리프트,single leg deadlift'],
    ['bulgarian_split_squat', '불가리안 스플릿 스쿼트', '하체', 'w', 0, 'ql1 qm1 gx.85 qr.5 gm.6 ad.5 hs.3 cs.2', '불가리안,불스스,불가리안스쿼트,불가리안스플릿,불가리안스플릿스쾃,스플릿스쿼트,덤벨불가리안스플릿스쿼트,덤벨스플릿스쿼트,스미스불가리안스플릿스쿼트,스미스스플릿스쿼트,bulgarian split squat'],
    ['lunge', '런지', '하체', 'w', 0, 'ql.95 qm.95 gx1 qr.5 gm.55 ad.5 hs.35 cs.25', '덤벨런지,바벨런지,워킹런지,덤벨워킹런지,리버스런지,스미스런지,포워드런지,사이드런지,백런지,런찌,lunge,lunges'],
    ['bodyweight_lunge', '맨몸 런지', '하체', 'b', .65, 'ql.95 qm.95 gx1 qr.45 gm.55 ad.45 hs.3 cs.25', '맨몸워킹런지,점프런지'],
    ['step_up', '스텝업', '하체', 'w', 0, 'gx1 ql.9 qm.9 qr.4 gm.55 hs.3 cs.3', '덤벨스텝업,박스스텝업,스탭업,step up'],
    ['adduction', '힙 어덕션', '하체', 'w', 0, 'ad1', '이너타이,이너타이머신,어덕션,어덕션머신,힙어덕션머신,이너싸이,내전근머신,안쪽허벅지머신,hip adduction'],
    ['standing_calf_raise', '카프레이즈', '하체', 'w', 0, 'cg1 cs.6', '스탠딩카프레이즈,카프,카프레이즈머신,스미스카프레이즈,덤벨카프레이즈,종아리레이즈,까프레이즈,카프레이스,카푸레이즈,동키카프레이즈,calf raise'],
    ['seated_calf_raise', '시티드 카프레이즈', '하체', 'w', 0, 'cs1 cg.35', '시티드카프,시티드카프머신,씨티드카프레이즈,시티드카프레이즈머신,seated calf raise'],
    ['leg_press_calf_raise', '레그프레스 카프레이즈', '하체', 'w', 0, 'cg1 cs.5', '레그프레스카프,레그프레스종아리,카프프레스,카프프레스머신,레그프레스까프레이즈,leg press calf raise,calf press'],
    ['nordic_curl', '노르딕 컬', '하체', 'b', .6, 'hs1 cg.3 gx.2 er.2', '노르딕햄스트링컬,노르딕햄컬,노르딕,nordic curl'],
    ['glute_ham_raise', '글루트 햄 레이즈', '하체', 'b', .6, 'hs1 gx.6 er.4 cg.35', '글루트햄,글룻햄레이즈,글루트햄머신,지에이치알,지에이치디,ghr,ghd,glute ham raise'],
    ['wall_sit', '월싯', '하체', 't', 0, 'ql1 qm1 qr.6 gx.35 ad.3', '벽스쿼트,월시트,투명의자,wall sit'],
    // ── 엉덩이
    ['hip_thrust', '힙쓰러스트', '둔근', 'w', 0, 'gx1 hs.4 gm.35 ad.3 ql.25 qm.25 er.2', '힙쓰러스트머신,힙스러스트,힙쓰러스터,힙스러스터,힙쓰,바벨힙쓰러스트,바벨힙스러스트,스미스힙쓰러스트,힙드러스트,힙트러스트,힙쓰러스,힙스러스,hip thrust,글루트드라이브,힙쓰러스트드라이브'],
    ['one_leg_hip_thrust', '원레그 힙쓰러스트', '둔근', 'w', 0, 'gx1 gm.6 hs.45 ql.25 qm.25 ad.2', '싱글레그힙쓰러스트,원레그힙스러스트,싱글레그힙스러스트,한발힙쓰러스트,한다리힙쓰러스트,single leg hip thrust'],
    ['curtsy_lunge', '커트시 런지', '둔근', 'w', 0, 'gx1 gm.85 ql.75 qm.75 ad.55 qr.35 hs.3', '커트시,커시런지,커치런지,커티시런지,커트시런찌,덤벨커트시런지,스미스커트시런지,크로스런지,curtsy lunge'],
    ['glute_bridge', '글루트 브릿지', '둔근', 'b', .5, 'gx1 hs.45 gm.3 er.2 ad.2', '브릿지,힙브릿지,글룻브릿지,글루트브리지,힙브리지,브리지,바벨글루트브릿지,싱글레그브릿지,glute bridge'],
    ['cable_kickback', '글루트 킥백', '둔근', 'w', 0, 'gx1 gm.45 hs.3', '글룻킥백,케이블킥백,힙킥백,케이블힙킥백,케이블글루트킥백,킥백머신,힙익스텐션,힙익스텐션머신,글루트킥백머신,글루트머신,몬스터글루트,몬스터글룻,덩키킥,동키킥,힙킥,glute kickback'],
    ['abduction', '힙 어브덕션', '둔근', 'w', 0, 'gm1 gx.45', '아웃타이,아웃타이머신,어브덕션,어브덕션머신,힙어브덕션머신,힙어브덕션케이블,아웃싸이,힙아웃,사이드레그레이즈,중둔근머신,케이블어브덕션,밴드어브덕션,클램쉘,hip abduction'],
    ['cable_pull_through', '케이블 풀스루', '둔근', 'w', 0, 'gx1 hs.65 er.35 ad.25', '풀스루,케이블풀쓰루,풀쓰루,pull through'],
    ['kettlebell_swing', '케틀벨 스윙', '둔근', 'w', 0, 'gx1 hs.75 er.6 ff.35 df.2 au.2 tu.2', '케틀벨,스윙,케틀벨스윙스,캐틀벨스윙,덤벨스윙,kettlebell swing'],
    // ── 코어
    ['crunch', '크런치', '복근', 'b', .3, 'au1 al.4 ob.25', '복근크런치,크런취,바이시클크런치,바이시클,복근운동,크런치운동,crunch'],
    ['cable_crunch', '케이블 크런치', '복근', 'w', 0, 'au1 al.5 ob.3', '케이블복근,크런치머신,머신크런치,복근머신,복부머신,앱도미널머신,애브도미널크런치,cable crunch'],
    ['situp', '윗몸일으키기', '복근', 'b', .4, 'au1 al.6 ob.3 qr.3', '싯업,윗몸 일으키기,윗몸,싵업,씻업,윗몸일으끼기,디클라인싯업,디클라인크런치,sit up,situp,sit-up'],
    ['leg_raise', '레그레이즈', '복근', 'b', .35, 'al1 au.5 qr.4 ob.25', '래그레이즈,레그레이스,라잉레그레이즈,누워서다리들기,리버스크런치,브이업,레그래이즈,leg raise'],
    ['dragon_flag', '드래곤 플래그', '복근', 'b', .6, 'al1 au.95 ob.45 lu.25 ll.25 qr.3', '드래곤플래그,드래곤플레그,드래곤,드래건플래그,용깃발,dragon flag'],
    ['hanging_leg_raise', '행잉 레그레이즈', '복근', 'b', .4, 'al1 au.6 qr.45 ob.35 ff.35', '행레레,행잉레그레이스,행잉니레이즈,행잉래그레이즈,행잉레이즈,니레이즈,캡틴체어,토즈투바,토투바,행깅레그레이즈,hanging leg raise'],
    ['plank', '플랭크', '복근', 't', 0, 'au1 al.9 ob.6 er.25 df.2 gx.2', '플랭크운동,풀랭크,플랑크,프랭크,프랑크,플랜크,플렝크,플랭킹,엘보우플랭크,하이플랭크,plank'],
    ['side_plank', '사이드 플랭크', '복근', 't', 0, 'ob1 gm.5 al.4 au.35 er.2', '사이드플랑크,옆플랭크,사이드플랜크,side plank'],
    ['hollow_hold', '할로우 홀드', '복근', 't', 0, 'al1 au.95 ob.4 qr.3', '할로우바디,할로우바디홀드,할로우,hollow hold'],
    ['dead_hang', '데드행', '등', 't', 0, 'ff1 lu.35 ll.3 rc.3', '행잉,철봉매달리기,매달리기,dead hang'],
    ['russian_twist', '러시안 트위스트', '복근', 'b', .25, 'ob1 au.5 al.5', '러시안트위스,트위스트,러시안트위스터,russian twist'],
    ['side_bend', '사이드 밴드', '복근', 'w', 0, 'ob1 er.35 ff.2', '사이드벤드,덤벨사이드밴드,덤벨사이드벤드,덤벨사이드밴딩,사이드벤딩,side bend'],
    ['wood_chop', '우드찹', '복근', 'w', 0, 'ob1 au.4 al.35 df.2', '케이블우드찹,우드촙,케이블우드촙,케이블트위스트,토르소로테이션,로터리토르소,토르소머신,wood chop'],
    ['ab_rollout', 'AB 롤아웃', '복근', 'b', .5, 'au1 al.9 ob.4 ll.35 to.2 er.2', '에이비롤아웃,에이비롤러,에이비휠,ab슬라이드,ab휠,ab롤러,복근롤러,롤아웃,앱휠,앱롤러,휠롤아웃,에이비슬라이드,ab rollout,ab wheel'],
    ['dead_bug', '데드버그', '복근', 'b', .2, 'al1 au.7 ob.4 qr.2', '대드버그,데드벅,dead bug'],
    ['mountain_climber', '마운틴클라이머', '복근', 't', 0, 'al1 au.7 ob.5 qr.5 df.3 cs.2', '마운틴클라이밍,마운틴,mountain climber'],
    // ── 전신·역도
    ['power_clean', '파워클린', '등', 'w', 0, 'tu1 gx.85 er.8 ql.7 qm.7 hs.6 tm.5 df.4 ds.35 cg.4 ff.45 qr.35', '클린,행클린,행파워클린,클린앤저크,클린앤져크,power clean,clean'],
    ['snatch', '스내치', '등', 'w', 0, 'tu1 gx.85 er.8 ql.7 qm.7 hs.6 ds.6 df.5 tm.5 rc.4 cg.4 ff.4', '파워스내치,스내취,덤벨스내치,케틀벨스내치,snatch'],
    ['thruster', '쓰러스터', '하체', 'w', 0, 'ql1 qm1 gx.75 df.8 ds.5 ta.5 to.4 qr.5 er.35 au.25', '스러스터,바벨쓰러스터,덤벨쓰러스터,thruster'],
    ['burpee', '버피', '복근', 'b', .64, 'ql.6 qm.6 cm.5 gx.45 df.4 ta.4 au.5 al.5 cg.35 qr.35', '버피테스트,버핏테스트,버핏,버피점프,burpee,burpees'],
    // ── 유산소
    ['running', '러닝', '유산소', 't', 0, 'cg.3 cs.3 ql.2 qm.2 qr.2 hs.25 gx.2 gm.15', '런닝,러닝머신,런닝머신,트레드밀,달리기,조깅,뛰기,유산소,런닝머쉰,러닝머쉰,인터벌러닝,인터벌,러링,런링,running,treadmill,run'],
    ['walking', '걷기', '유산소', 't', 0, 'cs.25 cg.2 gx.15 gm.1 hs.1', '워킹,빠르게걷기,산책,파워워킹,walking,walk'],
    ['incline_walk', '인클라인 걷기', '유산소', 't', 0, 'gx.3 cg.3 cs.3 hs.25 ql.15 qm.15', '경사걷기,인클라인워킹,마이마운틴,경사도걷기,등산,incline walk'],
    ['cycling', '사이클', '유산소', 't', 0, 'ql.3 qm.3 qr.25 gx.2 hs.15 cg.15 cs.1', '싸이클,실내자전거,자전거,스피닝,바이크,실내사이클,에어바이크,어썰트바이크,좌식사이클,로잉바이크,cycle,cycling,bike'],
    ['stairmaster', '천국의 계단', '유산소', 't', 0, 'gx.35 ql.3 qm.3 qr.2 cg.25 cs.25 gm.2 hs.15', '스텝밀,스탭밀,스테어마스터,스텝퍼,스태퍼,스테퍼,계단오르기,천계,천국에계단,천국계단,계단,stairmaster'],
    ['elliptical', '일립티컬', '유산소', 't', 0, 'ql.2 qm.2 gx.2 hs.15 cs.15 lu.1 ll.1 df.1', '엘립티컬,일립티칼,엘립티칼,크로스트레이너,elliptical'],
    ['rowing', '로잉머신', '유산소', 't', 0, 'll.3 lu.25 rh.25 tm.25 er.25 ql.25 qm.25 gx.25 hs.2 bi.15 ff.15', '로잉,로윙머신,로윙,로잉에르고,조정머신,rowing'],
    ['jump_rope', '줄넘기', '유산소', 't', 0, 'cg.35 cs.3 ql.15 qm.15 ff.15', '줄넘끼,쌩쌩이,이단뛰기,이단줄넘기,jump rope'],
    ['swimming', '수영', '유산소', 't', 0, 'lu.35 ll.35 rc.2 df.2 dr.2 to.2 er.15 gx.15 au.15 al.15', '자유형,swimming,swim'],
    ['battle_rope', '배틀로프', '유산소', 't', 0, 'df.35 ds.3 ff.3 ob.2 au.2 al.2 lu.2 bi.15', '배틀로우프,베틀로프,battle rope']
  ];

  // 보디빌딩 운동이 아니라 고르기, 찾아보기, 비슷한 이름 추천에서 뺐어요(off). 지우지 않아서 예전 기록, 루틴, 백업은 이름 그대로고, 이름을 정확히 말하면 알아들어요.
  var OFF = ' power_clean snatch thruster burpee mountain_climber kettlebell_swing battle_rope swimming jump_rope ';

  var TYPE = { w: 'weight', b: 'bodyweight', t: 'time' };

  function muscles(s) {
    var o = {};
    s.split(' ').forEach(function (t) {
      var id = K[t.slice(0, 2)];
      o[id] = parseFloat(t.slice(2));
    });
    return o;
  }

  var EXERCISES = RAW.map(function (r) {
    var e = {
      id: r[0], name: r[1], aliases: r[6].split(',').map(function (a) { return a.trim(); }).filter(Boolean),
      group: r[2], muscles: muscles(r[5]), type: TYPE[r[3]], bw: r[4]
    };
    if (OFF.indexOf(' ' + e.id + ' ') >= 0) e.off = true;
    if (/^assisted_/.test(e.id)) e.assist = true; // 말한 무게는 '덜어 주는' 무게라 kg를 음수로 저장해요
    return e;
  });

  var custom = [], version = 0, map = null;

  function setCustom(arr) {
    custom = (Array.isArray(arr) ? arr : []).filter(function (e) { return e && e.id && e.name; }).map(function (e) {
      var o = {};
      for (var k in e) o[k] = e[k];
      o.aliases = Array.isArray(e.aliases) ? e.aliases.slice() : [];
      o.muscles = e.muscles || {};
      o.type = e.type || 'weight';
      o.bw = +e.bw || 0;
      o.group = groupName(e.group || '');
      return o;
    });
    version++; map = null;
  }
  function all() {
    var ids = {};
    custom.forEach(function (e) { ids[e.id] = 1; });
    return EXERCISES.filter(function (e) { return !ids[e.id]; }).concat(custom);
  }
  function byId(id) {
    if (!map) { map = Object.create(null); all().forEach(function (e) { map[e.id] = e; }); }
    return map[id] || null;
  }

  var api = {
    MUSCLES: MUSCLES, GROUPS: GROUPS, EXERCISES: EXERCISES, byId: byId, setCustom: setCustom, all: all, groupName: groupName, storedGroup: storedGroup, routineName: routineName,
    version: function () { return version; }
  };
  root.GymData = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
