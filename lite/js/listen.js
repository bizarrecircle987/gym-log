/* 말한 것 → 정돈된 기록. window.GymListen
   흐름: 들린 말 → (말하는 중이면 끝의 덜 끝난 말을 떼어 둠) → 잘못 들린 말 고치기 → GymParser → 기록인지 잡담인지 가르기 → 칸 채우기
   순수 함수예요. 화면·저장·마이크는 건드리지 않아요. 자세한 쓰임은 INTEGRATE.md */
(function (root) {
  'use strict';
  var node = typeof require !== 'undefined' && typeof module !== 'undefined';
  var D = root.GymData || (node ? require('./data.js') : null), P = root.GymParser || (node ? require('./parser.js') : null);

  // ───────────────────────── 글자
  var B = '(?<![가-힣a-z0-9.])', E = '(?![가-힣a-z0-9])';
  var ONE = '(?:하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉)', DG = '[일이삼사오육칠팔구]';
  var HNUM = '(?:' + DG + '?\\s?백(?:\\s?' + DG + '?십)?(?:\\s?' + DG + ')?|' + DG + '?십(?:\\s?' + DG + ')?|(?:열|스물|서른|마흔|쉰)(?:\\s?' + ONE + ')?|스무|' + ONE + '|' + DG + ')';
  var NUM = '(?:\\d+(?:\\.\\d+)?|' + HNUM + ')';
  var KG = '(?:kg|킬로그램|킬로|키로)', UNIT = '(?:kg|킬로|키로|파운드|회|번|개|세트|셋트|분|초)';
  // 숫자 바로 뒤의 조사는 '끝'으로 봐요
  var JOSA = '(?=(?:으로|로|에|씩|이랑|하고|만|은|는|이고|했어|했어요|했고|요)?(?:\\s|\\d|$))';
  function rx(s, f) { return new RegExp(s, f === undefined ? 'g' : f); }

  function clean(t) {
    return String(t == null ? '' : t).normalize('NFC').replace(/[A-Z]/g, function (c) { return c.toLowerCase(); })
      .replace(/㎏/g, 'kg').replace(/[，。、]/g, ' ').replace(/([^\d]|^)[.,]|[.,](?!\d)/g, '$1 ').replace(/[!;:'"“”‘’()\[\]{}…·_|\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // ───────────────────────── 1. 숫자가 잘못 들린 것
  var NUMFIX = [
    [rx('(?<![\\d.])([1-9])\\s?십\\s?(\\d|' + DG + ')?(?=\\s|에|으로|' + UNIT + '|$)'), function (m, a, b) { return String(+a * 10 + (b ? (/\d/.test(b) ? +b : '일이삼사오육칠팔구'.indexOf(b) + 1) : 0)); }],
    [rx('(?:유|륙|뉵|6)\\s?[십씹싶](?=\\s|에|으로|' + DG + '|' + UNIT + '|$)'), '육십'],
    [rx(B + '(백\\s?)?(' + DG + ')\\s?[심씹싶](?=\\s?(?:' + DG + '\\s?)?' + UNIT + '|에\\s|으로\\s|\\s' + NUM + ')'), '$1$2십'],
    [rx(B + '(백\\s?)?삽[십씹](?=\\s|에|으로|' + DG + '|' + UNIT + ')'), '$1삼십'],
    [rx(B + '[배백뱅]\\s?[기]\\s?십(?=\\s|에|으로|' + UNIT + ')'), '백이십'],
    [rx(B + '[배백]\\s?고\\s?십(?=\\s|에|으로|' + UNIT + ')'), '백오십'],
    [rx(B + '[배뱅]\\s?(' + DG + '십)(?=\\s?(?:' + DG + '\\s?)?' + KG + ')'), '백$1'],
    [rx(B + '[심씹]\\s?(?=회(?:\\s|$)|' + DG + '\\s?(?:회|킬로|키로|kg))'), '십'],
    [rx(B + '시([비보팔])(?=\\s?(?:회|킬로|키로|kg))'), function (m, a) { return '십' + { 비: '이', 보: '오', 팔: '팔' }[a]; }],
    [rx('여[덜덞덥덮덟덣](?=\\s?' + UNIT + '|\\s|$)'), '여덟'], [rx('(?:아옵|아흡|아홉|아호)(?=\\s?' + UNIT + ')'), '아홉'],
    [rx('(?:다섣|다썻|다섰|다석|다섭|다셧|다서)(?=\\s?' + UNIT + '|\\s\\S)'), '다섯'], [rx('(?:여섣|여섰|여석|여서)(?=\\s?' + UNIT + ')'), '여섯'],
    [rx('(?:일곡|일급|일곱)(?=\\s?' + UNIT + ')'), '일곱'],
    [rx('(?<=' + KG + '(?:로|에|으로)?\\s|[회번개]씩?\\s)(?:새|쎄|쉐)\\s?(?=세트|셋트|새트|번|개)'), '세 '], [rx('(?<=[회번개]씩?\\s|' + KG + '\\s)내\\s?(?=세트|셋트|새트|번|개)'), '네 '],
    [rx('(?<=[회번개]씩?\\s)투\\s?(?=세트|셋트)'), '두 ']
  ];
  // ───────────────────────── 2. 단위가 잘못 들린 것 (숫자 바로 뒤에서만)
  var UNITFIX = [
    [rx('(' + NUM + ')\\s?(?:기로|키오|킬러|길로|킬로우|키러|키록|킬록|클로|키로우|키노|기러|킥로|킬로로(?=\\s\\d)|케이\\s?지|캐이지|k\\s?지)' + JOSA), '킬로'],
    [rx('(' + NUM + ')\\s?(?:새트|쎄트|쌔트|세 트|새 트|셋 트|세투|세드|새드|세튼|세크|새크|섹트|색트|쎗트|세츠|세뜨|세스|체트|셀트|시트|셋뜨|테트|제트|세프|섹스|세\\*+|섹\\*+|셋트)' + JOSA), '세트'],
    [rx('(' + NUM + ')(?:\\s?(?:외|홰|훼|휘|회애|해애|훠|웨)|해|왜|애)(?=(?:씩|를|을|로)?(?:\\s|\\d|$))'), '회'],
    [rx('(' + NUM + ')\\s(?:해|왜|애)(?=\\s' + NUM + '\\s?세트)'), '회'],
    [rx('(열|스무|스물|서른|한|두|세|네|다섯|여섯|일곱|여덟|아홉)\\s?(?:본|변|뻔|범|벙|봉)' + JOSA), '번'],
    [rx('(' + NUM + ')\\s?(?:게|계|걔|깨|괘|께|캐)(?=씩|\\s|\\d|$)'), '개']
  ];

  // ───────────────────────── 3. 운동 이름 조각. 앞뒤 말 덕분에 뜻이 하나뿐인 것
  var ROWPRE = '바벨|덤벨|케이블|시티드|씨티드|시티|머신|티바|원암|한팔|벤트오버|벤트 오버|업라이트|펜들레이|인버티드|메도우|하이';
  var PIECE = [
    [/(?<![가-힣])(?:시티|씨티|시트|시디드|시티트)(?=\s?(?:로우|노우|노|로|케이블|숄더|카프|레그)(?:\s|\d|$|컬|프|레))/g, '시티드'],
    [/덤밸|댐벨|덤블(?=\s|컬|로우|프레스|플라이)|덤벌|던벨|담벨|텀벨|덤\s벨|덤뱉/g, '덤벨'], [/바밸|바벌|빠벨|파벨|바\s벨|바벳/g, '바벨'],
    [/캐이블|케이불|게이블|케이\s블|테이블(?=\s?(?:플라이|로우|노우|푸[시쉬]|컬|크로스|사레레))/g, '케이블'],
    [/잉클라인|인클\s라인|인크라인|인글라인|인클나인|잉크라인|(?<![가-힣])(?:온라인|인라인|클라인|이클라인)(?=\s?(?:벤치|배치|덤벨|프레스|체스트))/g, '인클라인'],
    [/오버\s?(?:해드|헤드|해도|헤더|햇|해더)|오바\s?[헤해]드/g, '오버헤드'], [/(?:솔더|쏠더|쇼울더|숄드|숄도|숄덜|숄더|soldier|shoulder)(?=\s?(?:프|플|브))/g, '숄더'],
    [/(?:채스트|제스트|테스트|체스|췌스트)(?=\s?(?:프[레래]|플레|브레))/g, '체스트'],
    [/((?:벤치|배치|숄더|체스트|레그|래그|덤벨|바벨|인클라인|디클라인|오버헤드|밀리터리|아놀드|스미스)\s?)(?:프래스|프레쓰|프레쉬|프레시|플레스|브레스|프레스트|프렛스|프레이스|푸레스|플러스|프랜스|프레즈|프레소)/g, '$1프레스'],
    [/((?:인클라인|디클라인|스미스|덤벨|클로즈그립|바벨|플랫)\s?)(?:배치|펜치|벤지|밴치|벤츠|번지|뱅치|벤취|멘치)/g, '$1벤치'], [/(?:배치|펜치|벤지|밴치|벤츠|뱅치|멘치)(?=\s?프레스)/g, '벤치'],
    [rx('((?:' + ROWPRE + ')\\s?)(?:노우|노오|로오|로\\s우|누우|러우|로유|보우|로울|노|로|오우|low|row|no)(?=\\s|$|\\d)'), '$1로우'],
    [/(?:티비|tv|티브이|티버|티\s바|디바|t\s바|t바)(?=\s?(?:로우|노우))/g, '티바'],
    [/((?:프론트|프런트|핵|헥|고블릿|고블렛|스플릿|스미스|맨몸|바벨|덤벨|불가리안|스모|와이드|벨트|시시)\s?)(?:스커트|스퀘어|스카트|스쿼시|스쿠터|스쿼드|스코트|스쿨|스카우트|스퀏)/g, '$1스쿼트'], [/(?:헥|해|햇)(?=\s?스쿼트)/g, '핵'],
    [/((?:루마니안|루마니아|로마니안|스모|스티프|컨벤셔널|트랩바|스티프레그)\s?)(?:대드|때드|뎃|데도|대두|댄드|dead)/g, '$1데드'], [/(?:대드|때드|데이드|dead|대들|데들)\s?(?=[리립])/g, '데드'],
    [/데드\s?(?:리프트|립트|리트|리프드|이프트|리프|리프터|리스트|립|lift)(?=\s|\d|$|를|는|로)/g, '데드리프트'],
    [/((?:바벨|덤벨|해머|이두|케이블|레그|래그|프리처|프리쳐|리스트|인클라인|이지바|라잉|시티드|삼두|스파이더|하이케이블)\s?)(?:걸|칼|컬러|콜|껄|컷|카|커|클|컵|cool|curl|call|girl)(?=\s|\d|$|을|은)/g, '$1컬'],
    [/(?:헤머|함머|해마|햄머|햄버|에머|해먼|해멀|험머)(?=\s?컬|걸|칼)/g, '해머'],
    [/(?<![가-힣])넥\s?(?:익스|엑스)\s?(?:[텐탠테]\S*?[션숀손전쇼]|텐|펜션)(?![가-힣])/g, '넥익스텐션'], [/(?:래그|렉|넥(?!\s?(?:익스|엑스))|레고|레드|랙|내그|레크|네그|leg)(?=\s?(?:프레스|익스|컬|레이즈|엑스|걸|칼))/g, '레그'], [/익스[텐탠]\s?[션숀손전쇼]|익스텐셔(?=\s)/g, '익스텐션'], [/레그\s?(?:익스탠[션전]|익스텐전|엑스텐션|엑스탠션|익스테이션|익스텐션스|익스펜션|스텐션|익스텐|이스텐션|텐션|엑스테이션|익스 텐션|extension)(?![가-힣])/g, '레그익스텐션'],
    [/사이드\s?(?:레터[럴를널런]|래터[럴를]|레트[럴로를]?|네터럴|네트로|리터럴|레토르|래트럴|레더럴|레털|레토럴)?\s?(?:레이[즈스지저져]|래이[즈스]|네이[즈스]|내이즈|레즈|race|raise)/g, '사이드레터럴레이즈'],
    [/((?:프론트|프런트|카프|리어|레그|레터럴|벤트오버)\s?)(?:레이[스지저져]|래이[즈스]|네이[즈스])/g, '$1레이즈'], [/(?:카페|카푸|까프|카포|캎|칼프|가프)\s?(?:레이[즈스지]|래이즈|라이즈)|카프라이즈/g, '카프레이즈'],
    [/((?:덤벨|케이블|펙덱|인클라인|머신|리어델트|체스트|팩덱)\s?)(?:후라이|플레이|프라이|플라워|플라잉|플라이스|플라임|플라스|플라)(?![가-힣])/g, '$1플라이'],
    [/푸[시쉬]\s?(?:다운|따운|타운|나운|down)|쿠시다운|푸시댄/g, '푸쉬다운'], [/푸[시쉬]\s?(?:업|옵|없|엎|압|up)|푸셥|푸숍|push\s?up/g, '푸쉬업'],
    [/페이스\s?(?:북|불|플|폴|푸|뿔|룰|full|pull|풀)(?=\s|\d|$)/g, '페이스풀'],
    [/(?:힙|집|입|히프|힘)\s?(?:쓰|스|트|드|츠|수)\s?(?:러|로|라|트러|트레)\s?(?:스트|스|스터|쓰트|써트|스크)(?=\s|\d|$)/g, '힙쓰러스트'],
    [/(?:팩|펙|패|벡|백|팹|펩)\s?(?:덱|댁|텍|데크|택|덕|뎃|댄)(?=\s|\d|$|플라이|머신)/g, '펙덱'],
    [/(?:불가리아|볼가리안|불가리|불가리언|불가사리)(?=\s?(?:스플릿|스쿼트|스커트|스쿼드))/g, '불가리안'],
    [/(?:알\s?디\s?[엘앨l]|아르디엘|r\s?d\s?l|알지엘|알티엘)/g, 'rdl'], [/오\s?에이치\s?피|5\s?h\s?p|o\s?h\s?p|오에치피/g, 'ohp']
  ];
  // 그 자체로 운동 말고는 뜻이 없는 소리
  var STRONG = {
    bench_press: '밴치 배찌 뱃치 벤찌 밴취 밴지 뱅치 벤칭 밴찌 벤치프로스 벤치브라스 벤티프레스 벤치푸시 밴치프래스 빈치프레스 벤스프레스',
    deadlift: '대드 때드 되드 데드립 대들이프트 대들리프트 댄드리프트 뎃리프트 데드맆트 댓리프트 데드리프트 데드이프트 대드맆트 베드리프트 레드리프트 테드리프트 데드리버트',
    lat_pulldown: '래풀 랫플 렛불 렛플 넷풀 라풀 랩풀 냇풀 랫불 랫폴 래불 레풀 래프풀 렛폴 내풀 네풀 랫불다운 렛불다운 넷풀다운 넷플다운 레플다운 래플다운 랫풀따운 렛풀따운 래풀따운 랫풀타운 내풀다운 네풀다운 랫플따운 렛플다운 애플다운 라풀다운 넥플다운',
    squat: '스콰트 스쿼 스콰드 스쿼터 스퀘트 스퀏 스쿳 스큇 스쿼드 스킷 스킷트 스쿠웟 스크와트 스쿼스 스퀘엇 스쿼트트 스쿼트를',
    lateral_raise: '4레레 사랠레 살레레 사레라 세레레 사네레 사사레레 4래래 사례레 사리레 4레 사레네 사레내 사래네 사레데 사래래',
    pullup: '풀렵 불업 플업 푸렵 풀럽 떡걸이 턱껄이 텃걸이 턱걸 덕걸이 풀옵', dips: '딮스 디푸스 딥쓰 딥스스', lunge: '런쥐 론지 럼지 넌지 렁지 러지',
    plank: '플랭그 플랜크 블랭크 플랭커 플램크 풀랭크 플랭 플랙크 프랭크', shrug: '슈로그 쓔러그 쉬러그 슈라그 슈럭그 스러그', crunch: '클런치 크런키 크런지 크런취 크런츠 크랜치',
    pec_deck: '팩덱 펙텍', arm_pulldown: '안풀다운 암불다운 암플다운', running: '런닝머쉰 러닝머쉰 러닝멋신 런닝 러닝머싱'
  };
  // 평소에도 쓰는 말. 바로 뒤에 무게·횟수·세트가 이어질 때만 운동으로 봐요
  var WORDS = {
    bench_press: '배치 펜치 벤지 벤츠 번지 뺀치 뻰치 멘치 편치 벤처 펀치 벤티 변치 대치 런칭 맨치 빈치 bench bend vench',
    deadlift: '뎃 대두 데도 대도 되도 댓 dead 데드라인 데뷔 데이트 레드 배드 베드 테드 데드맨 헤드', lat_pulldown: '넷플 레플 래플 래퍼 네플 넷플릭스 냇물 랩풀 라플 렛츠 레벨풀 랫',
    squat: '스커트 스퀘어 스카트 스쿼시 스쿠터 스코트 스카우트 스컷 스퀴드 스크트 스케치 스쿨 스콧 스컹크 스코어 스카치 squad square skirt', lateral_raise: '사례 사레 사래 살래 사려래 사례로',
    lunge: '런치 렌지 원지 린지 런치를 lunch 렁지', pullup: '플럽 푸럽 푸릅', dips: '팁스 립스 칩스 디스 디프스 팁', leg_press: '레프레스', plank: '플랜 프랑크 플랭킹', shrug: '슈거 슈그', pec_deck: '팩트 백댁', leg_curl: '레걸 레글 내걸', crunch: '브런치', arnold_press: '아놀드'
  };
  var strongMap = Object.create(null), wordMap = Object.create(null);
  function load(src, map) { for (var id in src) src[id].split(' ').forEach(function (w) { map[w] = id; }); }
  load(STRONG, strongMap); load(WORDS, wordMap);
  function alt(map) { return Object.keys(map).sort(function (a, b) { return b.length - a.length; }).join('|'); }
  var SFX = '(?:는|은|를|을|로|에)?', FILLER = '(?:\\s(?:음|어|그|한|오늘|무게|이번에|이번엔|방금))*';
  var spaced = [[/(?<![가-힣a-z0-9.])[사4]\s?[레래례]\s?[레래](?![가-힣])/g, '사레레'], [/(?<![가-힣])[랫렛넷랩래레냇내네라]\s?[풀플불폴]\s?[다따타]운/g, '랫풀다운'], [/(?<![가-힣])[랫렛넷]\s[풀플불]/g, '랫풀'], [/(?<![가-힣])스쿼\s트/g, '스쿼트'], [/(?<![가-힣])턱\s걸이/g, '턱걸이'], [/(?<![가-힣])벤\s치(?![가-힣])/g, '벤치'], [/(?<![가-힣])풀\s업/g, '풀업'], [/(딥스|풀업|턱걸이)\s?(?:어시스트|어시스티드|보조)(?=\s|\d|$)/g, '어시스트 $1']];
  var STRONG_RX = rx(B + '(' + alt(strongMap) + ')' + SFX + '(?=\\s|\\d|$|' + HNUM + '\\s?' + UNIT + ')');
  // 무게(kg)거나, 숫자가 둘 이상이거나, '회/세트'가 있어야 해요
  var PROOF = '(?:' + NUM + '\\s?(?:' + KG + '|회|세트)|(?:\\d+|' + HNUM + ')(?:에|으로|로)?\\s?(?:개|번)?(?:씩)?\\s?(?:\\d+|' + HNUM + ')(?:\\s|$|개|번|회|세트))';
  var WORD_RX = rx(B + '(' + alt(wordMap) + ')' + SFX + '(?=' + FILLER + '\\s?' + PROOF + ')');

  // ───────────────────────── 4. 붙어 버린 숫자: 1555 → 15 5 5
  var RC = {}; [8, 10, 12, 15, 20].forEach(function (n) { RC[n] = 0; }); [5, 6].forEach(function (n) { RC[n] = .2; }); [3, 4, 7, 9, 11].forEach(function (n) { RC[n] = .6; }); [1, 2, 13, 14, 16, 18, 25, 30].forEach(function (n) { RC[n] = 1; });
  function costK(v) { return v < 5 || v > 400 ? 9 : (v % 10 === 0 ? 0 : v % 5 === 0 ? .3 : v % 2 === 0 ? .6 : 1.2) + (v > 220 ? 1 : 0); }
  function costR(v) { return v in RC ? RC[v] : v > 30 ? 9 : 2; }
  function costS(v) { return v < 1 || v > 10 ? 9 : v >= 3 && v <= 5 ? 0 : v === 2 ? .3 : v < 7 ? .7 : 1.5; }
  var COST = { k: costK, r: costR, s: costS };
  function split(d, roles, bonus) { // roles 'krs' → [{parts, c}] 싼 것부터
    var out = [];
    (function go(rest, i, parts, c) {
      if (c >= 6) return;
      if (i === roles.length) { if (!rest) out.push({ parts: parts, c: c + (bonus || 0) }); return; }
      for (var n = 1; n <= 3 && n <= rest.length; n++) if (rest[0] !== '0') go(rest.slice(n), i + 1, parts.concat(+rest.slice(0, n)), c + COST[roles[i]](+rest.slice(0, n)));
    })(d, 0, [], 0);
    return out;
  }
  function unglue(s, fixed) {
    return s.replace(/(?<![\d.\/])(\d{2,8})(?![\d.\/]|\s?년)(?:\s?(kg|킬로|키로|회|번|개|세트))?/g, function (m, d, u, at) {
      var v = +d, L = s.slice(0, at), k = rx(NUM + '\\s?' + KG + '(?:에|로|으로)?\\s?$', '').test(L), r = rx(NUM + '\\s?(?:회|번|개)(?:씩)?\\s?$', '').test(L), bare = !k && !r && /(?:^|[^\d.])\d+(?:에|로|으로)?\s$/.test(L);
      var c = [], W = { 회: 'r', 번: 'r', 개: 'r', 세트: 's' }[u], next = /^\s?(?:\d|회|번|개|세트|kg|킬로)/.test(s.slice(at + m.length));
      if (u && !W) return m;                                     // 60kg는 그대로
      if (r || (bare && W !== 's')) return m;
      if (W === 's') { if (v <= 10) return m; c = k || bare ? split(d, 'rs') : split(d, 'krs').concat(split(d, 'ks', 1.5)); }
      else if (W === 'r') { if (k || v <= 100) return m; c = split(d, 'kr'); }
      else if (k) { if (v <= 30 || next) return m; c = split(d, 'rs'); }
      else { if (v <= 400 && (v % 5 === 0 || v < 100) || next && v <= 400) return m; c = next ? split(d, 'kr') : split(d, 'krs').concat(split(d, 'kr', .8)); }
      c.sort(function (a, b) { return a.c - b.c; });
      if (!c.length) return m;
      var n = c[0].parts.length, t = W === 's' && n > 1 ? c[0].parts.slice(0, -2).concat(c[0].parts[n - 2] + (k || bare || n > 2 ? '회' : '킬로'), c[0].parts[n - 1] + '세트').join(' ') : c[0].parts.join(' ') + (u || '');
      if (k && !W) t = c[0].parts[0] + '회 ' + c[0].parts[1] + '세트';
      fixed.push({ heard: m.trim(), meant: t, num: 1, risky: c.length > 1 && c[1].c - c[0].c < .4 });
      return t;
    });
  }

  // ───────────────────────── 고치기
  // 결과: {text, fixed:[{heard, meant, ex?, num?, word?}]}
  function repair(s, gym) {
    var fixed = [];
    function note(h, m, o) { h = h.trim(); m = m.trim(); if (h.replace(/\s/g, '') === m.replace(/\s/g, '')) return; o = o || {}; o.heard = h; o.meant = m; fixed.push(o); }
    function num(list, whole) {
      list.forEach(function (p) {
        s = s.replace(p[0], function (m, a) {
          var args = arguments, r = typeof p[1] === 'function' ? p[1].apply(null, args) : whole ? a + p[1] : p[1].replace(/\$(\d)/g, function (x, i) { return args[i] || ''; });
          note(m, r, { num: 1 }); return r + (/\s$/.test(m) && !/\s$/.test(r) ? ' ' : '');
        });
      });
    }
    s = s.replace(rx(B + '백\\s(' + DG + '?십)'), '백$1').replace(rx(B + '(백?' + DG + ')\\s십(?=\\s|에|' + DG + '|' + UNIT + '|$)'), '$1십');
    s = s.replace(/(?<![가-힣])(오늘|어제|어재|그제|그저께)(?=아침|점심|저녁|밤|새벽|오전|오후)/g, '$1 ');
    s = s.replace(/(?<=^|\s)(?:아침|점심|저녁|새벽|오전|오후|밤)(?:에|에는|때)?\s/g, '');
    s = s.replace(rx('(?<=' + NUM + '\\s?(?:' + KG + '|회|번|개)(?:로|에|으로)?\\s|^)(?:덤벨|바벨|머신|케이블)로\\s(?=' + NUM + ')'), ''); // '7킬로 덤벨로 15회'의 덤벨로는 로우가 아니에요
    s = s.replace(/(?<![가-힣])어재(?![가-힣])/g, '어제').replace(/(?<![가-힣])그재(?![가-힣])/g, '그제').replace(/(?<![가-힣])오눌/g, '오늘');
    if (/십|씹|싶|심|시[비보팔]|덜|덞|덥|덮|덣|섣|섰|썻|셧|석|섭|다서|여서|옵|흡|아호|곡|급|새|쎄|쉐|내|투/.test(s)) num(NUMFIX);
    num(UNITFIX, true);
    spaced.concat(PIECE).forEach(function (p) {
      s = s.replace(p[0], function (m) {
        var r = p[1], args = arguments; r = r.replace(/\$1/g, function () { return args[1] || ''; });
        note(m, r, { ex: 1 }); return r;
      });
    });
    s = s.replace(STRONG_RX, function (m, w) { var id = strongMap[w], n = D.byId(id).name; note(w, n, { ex: id }); return n + ' '; });
    s = s.replace(WORD_RX, function (m, w) { var id = wordMap[w], n = D.byId(id).name; note(w, n, { ex: id, word: 1 }); return n + ' '; });
    // '여덟 번 세 번' → 8회 3세트 ('열 번 여덟 번 여섯 번'은 세트마다 다른 횟수)
    s = s.replace(rx('(?<!번\\s?)' + B + '(' + NUM + ')\\s?번\\s(두|세|네|다섯)\\s?번(?=\\s|$)(?!\\s?' + NUM + '\\s?번)'), function (m, a, b) { var x = P.number(a), y = { 두: 2, 세: 3, 네: 4, 다섯: 5 }[b]; if (!(x >= y + 3)) return m; note(b + ' 번', b + ' 세트', { num: 1 }); return a + '번 ' + b + ' 세트'; });
    // '100 20킬로' → 120킬로, '60 5킬로' → 65킬로
    s = s.replace(rx('(?<![\\d.]\\s?|' + UNIT + '\\s?)([1-3]00) ([1-9]\\d?)(?=\\s?' + KG + ')'), function (m, a, b) { var r = String(+a + +b); note(m, r, { num: 1 }); return r; });
    s = s.replace(rx('(?<![\\d.]\\s?|' + UNIT + '\\s?)([2-9]0) ([1-9])(?=\\s?' + KG + ')'), function (m, a, b) { var r = String(+a + +b); note(m, r, { num: 1 }); return r; });
    if (gym || fixed.some(function (f) { return f.ex; })) s = unglue(s, fixed);
    return { text: s.replace(/\s+/g, ' ').trim(), fixed: fixed };
  }

  // ───────────────────────── 잡담 가르기
  // 하지 않은 일·묻는 말·남의 말은 숫자가 있어도 기록이 아니에요
  var NOTDONE = /(?:^|\s)(?:저\s?(?:분|사람|아저씨)|쟤|걔)[이가은는]?\s|(?:친|든)다(?:네|며|더라)?(?:\s|$)|(?:할|들|칠|칠\s?수|갈|해볼|들어볼|뛸|탈)\s?(?:거야|거예요|거에요|거임|건데|까요?(?:\s|$|\?)|래(?:요)?(?:\s|$)|게요?(?:\s|$)|예정|생각|계획|수\s?있|수\s?없|줄\s?알|만\s?한|려고)|하고\s?싶|들고\s?싶|치고\s?싶|하려고|해야\s?(?:돼|되|지|겠|하)|하자(?:\s|$)|해\s?볼까|못\s?(?:했|들|하|쳤)|안\s?(?:했|들|할|하)|하지\s?(?:마|말|않)|어떻게|어때|얼마나|얼마야|몇\s?(?:킬로|키로|kg|개|번|회|세트|분|일|시)|언제|(?<![\d열번]\s?)왜\s|뭐(?:야|지|가|를|하|\s?먹)|무슨|누가|어디|인가요|나요(?:\s|$|\?)|있을까|될까|좋을까|맞아\s?\?|알려\s?줘|추천|가르쳐|찾아\s?줘|검색|\?\s*$|샀|사야|살까|팔았|팔아|주문|결제|배송|예약|든대|한대(?:\s|$)|했대|들었대|든다고|한다고|한다던데|라면\s?(?:좋|어떨)|했으면/;
  var SOFT = /목표|무리(?:야|다|였|인)|사이즈|고장|남았|비었|끝나고\s?보|영상|유튜브|경기|뉴스|티비|영화|드라마|친구[가는]|형[이은]|누나|오빠|언니|선생님|트레이너|회원|가격|만\s?원|천\s?원/;
  // 운동과 상관없는 '숫자+단위'
  var AWAY = rx('(?:오전|오후|아침|저녁|밤|새벽)?\\s?' + NUM + '\\s?(?:시(?!트)\\s?(?:' + NUM + '\\s?분|반)?(?:에|쯤|부터|까지)?|(?:만|천|백)\\s?원|만\\s?' + NUM + '?\\s?천?\\s?원|원|명|살|층|호|잔|병|마리|권|점(?!\\s?[\\d영공일이삼사오육칠팔구])|위|등|페이지|퍼센트|프로|대|곡|판|조각|그릇|인분|월달|학년|교시|호선|정거장)(?:에|이|을|를|은|는|만|쯤|정도|짜리)?(?=\\s|$)');
  var LATER = rx(NUM + '\\s?(?:분|초|시간)\\s?(?:뒤|후|전|만에|안에|남|걸|지나|늦|일찍|타이머|알람|동안\\s?(?:쉬|기다|이야기|얘기))[가-힣]*');
  var KIND = /^(?:숄더|체스트|레그|힙|백|암|넥|로프|카프|트라이셉스?|바이셉스?|글루트|랫|리어|사이드|프론트|하이|로우|파워|행|싱글|투암|수평|버티컬|점프|박스|워킹|리버스)$/;
  var FILLW = /^(?:음+|어+|아+|그+|저|뭐|막|좀|딱|자|네|예|응|오늘|방금|지금|이제|그리고|그다음|다음|에|은|는|을|를|이|가|도|로|요|했어요?|했습니다|했다|했고|함|끝|완료|기록|기록해|기록해줘|적어줘|저장|해줘|부탁해|아니|아니다|정정|킬로|키로|kg|회|개|번|세트)$/;

  // ───────────────────────── 덜 끝난 말 (말하는 중일 때만)
  // 끝이 숫자면 '백' → '백이십'처럼 자랄 수 있어서 단위나 다음 말이 올 때까지 기다려요
  var DTAIL = /(?:^|[^\d.])((?:[1-3]00\s(?=[1-9]\d?$)|[2-9]0\s(?=[1-9]$))?\d+(?:\.\d*)?(?:\s?[점쩜]|\s?십\s?[\d일이삼사오육칠팔구]?)?)$/;
  var HALF = rx('(' + NUM + '(?:\\s?[점쩜]\\s?' + DG + ')?)\\s?(?:킬|키|기|길|k|파|파운|세|새|쎄|셋|초|[점쩜](?:\\s?' + DG + ')?)$', ''); // '60 킬', '3 세' 단위를 말하는 중
  var LAST = rx(B + '(?:' + DG + '\\s십|' + HNUM + '(?:\\s?[점쩜]\\s?' + DG + '?)?)$', ''), GLUED = rx('(' + HNUM + ')$', '');
  function tail(s) {
    var u = HALF.exec(s), t = null, add = '';
    if (u && !(/초$/.test(s))) { add = s.slice(u.index + u[1].length); t = tail0(s.slice(0, s.length - add.length)); if (t) { t.text = t.text + add; t.num = t.text.slice(0, t.text.length - add.length); return t; } }
    t = tail0(s); if (t) t.num = t.text; return t;
  }
  function tail0(s) {
    var m = DTAIL.exec(s);
    if (m) return { text: m[1], rest: s.slice(0, s.length - m[1].length).trim() };
    m = LAST.exec(s); // 낱말째 숫자
    if (!m) { var g = GLUED.exec(s); if (g && g[1].length > 1 && /[십백열]/.test(g[1]) && P.number(g[1]) !== null) m = g; }
    if (!m) return null;
    return { text: m[0], rest: s.slice(0, m.index).trim() };
  }

  // ───────────────────────── 보여 주는 글
  function trim0(v) { return String(Math.round(v * 100) / 100); }
  function secText(t) { if (t === null) return '?초'; if (t < 60 || t % 60 && t < 120) return t + '초'; if (t >= 3600) return Math.floor(t / 3600) + '시간' + (t % 3600 ? ' ' + Math.round(t % 3600 / 60) + '분' : ''); return Math.floor(t / 60) + '분' + (t % 60 ? ' ' + t % 60 + '초' : ''); }
  function lineOf(it) {
    var e = it.exId ? D.byId(it.exId) : null, type = e ? e.type : 'weight', isT = type === 'time', S = it.sets, parts = [], groups = [];
    function kgT(k) { return k === null ? '?kg' : k ? (type !== 'weight' && k > 0 ? '+' : '') + trim0(k) + 'kg' : type === 'weight' ? '맨몸' : ''; }
    S.forEach(function (x) { var g = groups[groups.length - 1]; if (!g || g.kg !== x.kg) groups.push(g = { kg: x.kg, v: [] }); g.v.push(isT || (x.reps === null && x.sec !== null) ? secText(x.sec) : x.reps === null ? '?회' : x.reps + '회'); });
    function vals(v) { return v.every(function (x) { return x === v[0]; }) ? v[0] : v.map(function (x) { return x.replace(/회$/, ''); }).join(', ') + (/회$/.test(v[0]) ? '회' : ''); }
    if (groups.length < 2) { var g = groups[0] || { kg: null, v: ['?회'] }, k = kgT(g.kg); if (k) parts.push(k); parts.push(vals(g.v)); if (S.length > 1 || it.missing.indexOf('sets') < 0) parts.push(S.length + '세트'); }
    else groups.forEach(function (g) { var k = kgT(g.kg), same = g.v.every(function (x) { return x === g.v[0]; }); parts.push((k ? k + ' ' : '') + vals(g.v) + (same && g.v.length > 1 ? '씩 ' + g.v.length + '세트' : '')); });
    return ((it.name || '무슨 운동?') + ' ' + parts.join(' · ')).trim();
  }
  var ASK = { ex: '무슨 운동?', kg: '몇 kg?', reps: '몇 회?', sec: '몇 초?', sets: '몇 세트?' };
  function askText(it, a) { var e = it && D.byId(it.exId); return a === 'sec' && e && e.group === '유산소' ? '몇 분?' : ASK[a] || ''; }
  function need(it) { // 꼭 있어야 하는 칸 가운데 첫 번째. 세트 수는 안 말하면 1세트로 봐요
    if (!it.exId) return 'ex';
    for (var i = 0, o = ['kg', 'reps', 'sec']; i < 3; i++) if (it.missing.indexOf(o[i]) >= 0) return o[i];
    return null;
  }
  function finish(it) { it.missing = holes(it); it.line = lineOf(it); it.ask = need(it); return it; }
  function holes(it) {
    var e = it.exId ? D.byId(it.exId) : null, isT = e && e.type === 'time', m = [];
    if (it.sets.some(function (s) { return s.kg === null; })) m.push('kg');
    if (it.sets.some(function (s) { return isT ? s.sec === null : s.reps === null && s.sec === null; })) m.push(isT ? 'sec' : 'reps');
    if (!it.setSaid) m.push('sets');
    return m;
  }

  // 나중에 더한 운동. 그 전에 이 이름을 다른 운동으로 가르쳐 두었으면(배운 이름) 배운 쪽을 따라요: 기록이 둘로 갈라지지 않게
  var LATE = ' decline_db_press smith_decline_press one_arm_pulldown pullover_machine smith_row chest_supported_db_row seal_row one_arm_cable_row neck_extension cable_rear_fly y_raise spider_curl high_cable_curl wrist_roller hand_gripper one_arm_pushdown sumo_squat belt_squat sissy_squat one_leg_press seated_leg_curl single_leg_rdl leg_press_calf_raise glute_ham_raise one_leg_hip_thrust curtsy_lunge dragon_flag ';

  // ───────────────────────── 한 후보 읽기
  function key(x) { return String(x || '').toLowerCase().replace(/[\s.,\-_]/g, ''); }
  // 말하는 중: 끝 낱말이 아직 뜻이 없으면('벤치 프', '벤치프') 그 낱말만 잠깐 빼고 읽어요
  function read(text, o) {
    var r = read0(text, o); if (!o.partial || r.command || r.notDone) return r;
    if (r.hold) { // '배치 60…' 숫자가 이어지기 시작했으면 옅게 보여 줘요. 확정은 단위까지 듣고 나서
      var y = !r.tidy.length && /(\S+)$/.exec(r.text), id = y && wordMap[y[1]]; if (!id) return r;
      var z = read0(clean(text).replace(y[1], D.byId(id).name), o), la = z.tidy[z.tidy.length - 1]; if (!la || la.exId !== id) return r;
      la.soft = true; la.heard = y[1]; la.fixed = []; return z;
    }
    var t = clean(text), m = /^(.*?)(\S+)$/.exec(t); if (!m) return r;
    var w = m[2], loose = !r.tidy.length || r.chat.indexOf(w) >= 0;
    if (!loose) return r;
    for (var n = 3; n > 0; n--) { // 이름을 말하는 중
      var x = new RegExp('(?:^|\\s)((?:\\S+\\s){' + (n - 1) + '}\\S+)$').exec(t), g = x && P.guess(repair(x[1], false).text);
      if (g) { var q = read0(t.slice(0, t.length - x[1].length) + ' ' + D.byId(g).name, o); if (q.tidy.length && q.tidy[q.tidy.length - 1].exId === g) { var L = q.tidy[q.tidy.length - 1]; L.soft = true; L.heard = x[1]; L.fixed = []; return q; } }
    }
    if (!m[1].trim()) return r;
    var c = read0(m[1], o); if (!c.tidy.length) return r;
    c.hold = c.hold || { text: w, value: null }; return c;
  }
  function read0(text, o) {
    var raw = clean(text), hold = null, away = [];
    if (o.partial) { var tl = tail(raw); if (tl) { hold = { text: tl.text, value: P.number(tl.num) }; raw = tl.rest; } }
    var notDone = NOTDONE.test(raw), soft = SOFT.test(raw), body = P.labels(raw.replace(/\?/g, ' '));
    [LATER, AWAY].forEach(function (r) { body = body.replace(r, function (m) { away.push(m.trim()); return ' '; }); });
    var ctx = { lastEx: o.lastEx, today: o.today, routines: o.routines, ahead: !past(raw) }, f = repair(P.perSet(body), !!o.gym), r = P.parse(f.text, ctx);
    if (!f.again && r.items.some(function (i) { return i.ex; }) && /\d{3}|\d\d\s?세트/.test(f.text)) { var fx = []; var t2 = unglue(f.text, fx); if (fx.length) { f.text = t2; f.fixed = f.fixed.concat(fx); r = P.parse(t2, ctx); } }
    // '벤치 60킬로 열분' → 열 번
    if (r.items.some(function (i) { var e = D.byId(i.ex); return e && e.type !== 'time' && i.sets.some(function (s) { return s.sec !== null && s.sec % 60 === 0 && s.sec <= 1800; }); })) {
      f.text = f.text.replace(rx('(' + NUM + ')\\s?분(?=\\s|$|씩)'), function (m, a) { f.fixed.push({ heard: m, meant: a + ' 번', num: 1 }); return a + '번'; });
      r = P.parse(f.text, ctx);
    }
    var out = { tidy: [], command: r.command || null, name: r.name, count: r.count, bare: r.bare, commandEx: r.ex, hold: hold, notDone: notDone, unused: [r.leftovers].concat(away).filter(Boolean).join(' ').trim(), text: raw };
    if (r.command === 'routine') return out;
    var chat = out.unused.split(/\s+/).filter(function (w) { return w && !FILLW.test(w); }), used = {};
    out.chat = chat;
    if (notDone) { if (!r.command) out.unused = raw; return out; }
    // 이어서 말한 운동('바벨컬이랑 삼두 푸시다운 슈퍼세트')은 무게가 없어도 함께 둬요
    function joined(at) {
      var a = r.items[at], b = r.items[at + 1], p = a && b && a.ex && b.ex && a.named && b.named ? f.text.indexOf(a.rawName.trim()) : -1; if (p < 0) return false;
      p += a.rawName.trim().length; var q = f.text.indexOf(b.rawName.trim(), p); return q >= 0 && /^\s*(?:(?:운동)?(?:이랑|하고|랑|와|과)|그리고|[+,&]|\s)*\s*$/.test(f.text.slice(p, q));
    }
    r.items.forEach(function (i, at) {
      var e = i.ex ? D.byId(i.ex) : null, id = i.ex, doubt = i.doubt, viaAlias = false;
      if (o.aliases && i.named && (!id || i.unsure || LATE.indexOf(' ' + id + ' ') >= 0)) { var a = o.aliases[key(i.rawName)]; if (a && D.byId(a) && !D.byId(a).hidden) { id = a; e = D.byId(a); viaAlias = true; doubt = false; } }
      var S = i.sets.map(function (s) { return { kg: s.kg, reps: s.reps, sec: s.sec }; }), any = S.some(function (s) { return s.kg || s.reps !== null || s.sec !== null; }) || i.setSaid;
      if (i.gaps.kg) S.forEach(function (s) { if (!s.kg) s.kg = null; });
      var full = S.every(function (s) { return s.reps !== null || s.sec !== null; }), hasKg = S.some(function (s) { return s.kg; });
      // ── 기록으로 볼 근거가 있는지
      if (!id) {
        if (o.partial && !(hasKg && full)) return;                       // 말하는 중에는 모르는 이름을 서둘러 띄우지 않아요
        if (!i.named) { if (chat.length || !(hasKg && full) && !(/킬로|키로|kg|회|세트/.test(f.text))) return; }
        else if (!(hasKg && (full || i.setSaid)) && !(full && i.setSaid) || soft) return;
        if (i.named && !/(?:kg|킬로|키로|회|세트|번|개)/.test(f.text)) return;
      } else if (!any) { // 이름만 말함
        if (soft) return;
        if (chat.length || at < r.items.length - 1 && !o.partial) { if (chat.length && !joined(at) && !(out.tidy.length && joined(at - 1))) return; }
        if (o.partial && i.unsure && i.doubt) return;
      } else if (!full && !hasKg && chat.length) return;                 // '스커트 하나 샀어'
      else if (i.named && wordMap[key(i.rawName)] && !P.known(i.rawName)) return; // '스커트 66': 평소에 쓰는 말인데 근거가 없어요
      else if (doubt && i.named && !viaAlias && chat.length && !/(?:kg|킬로|키로|회|번|개|세트|분|초)/.test(f.text)) return;
      else if (soft && !(hasKg && full)) return;
      else if (!i.named && !full && !hasKg) { if (!i.setSaid) return; }
      else if (!i.named && chat.length && !(hasKg && full)) return;
      else if (doubt && i.named && !viaAlias && chat.length > 1 && !hasKg) return;
      // 소리가 거의 같고 다른 운동과 헷갈리지 않으면 확실한 것으로 봐요 ('레그 익스텐숀')
      if (doubt && i.nameOnly && !viaAlias && i.rawName.replace(/\s/g, '').length >= 4 && (hasKg || full && i.setSaid)) { var nr = P.near(i.rawName, 2); if (nr[0] && nr[0].id === id && nr[0].d <= .13 && (!nr[1] || nr[1].d - nr[0].d >= .06)) doubt = false; }
      // '숄더 플라이'처럼 이름 앞에 모르는 말이 붙으면 다른 운동일 수 있어요
      if (i.named && !viaAlias) { var pre = chat.filter(function (w) { return KIND.test(w) && f.text.indexOf(w + ' ' + i.rawName.trim()) >= 0; })[0]; if (pre) { doubt = true; i.rawName = pre + ' ' + i.rawName.trim(); } }
      // ── 고친 말
      var fx = [];
      f.fixed.forEach(function (x, n) {
        if (used[n]) return;
        var mine = x.num ? (r.items.length === 1 || at === r.items.length - 1 || !o.partial && f.text.indexOf(x.meant) <= f.text.indexOf(key(i.rawName).slice(0, 2)) + 40) : typeof x.ex === 'string' ? x.ex === id : key(i.rawName).indexOf(key(x.meant).slice(0, 3)) >= 0;
        if (!mine) return;
        used[n] = 1; if (x.risky) doubt = true; if (x.word && !hasKg && !(full && i.setSaid)) doubt = true;
        fx.push({ heard: x.heard, meant: x.num ? x.meant : e ? e.name : x.meant });
      });
      var names = fx.filter(function (x) { return e && x.meant === e.name; });
      if (names.length > 1) { var h = names.map(function (x) { return x.heard; }); fx = fx.filter(function (x) { return x !== names[0] && names.indexOf(x) < 0 }); fx.unshift({ heard: h.sort(function (a, b) { return b.length - a.length; })[0], meant: e.name }); }
      if (e && i.named && !names.length && !viaAlias && (i.doubt && !P.known(i.rawName) && !subseq(key(e.name), key(i.rawName)) || misheard(i.rawName, e.name))) fx.unshift({ heard: i.rawName.trim(), meant: e.name });
      var it = { exId: id || null, name: e ? e.name : i.rawName || '', heard: i.rawName || '', date: i.date, dateSaid: !!i.dateSaid, sets: S, setSaid: !!i.setSaid, sure: !!id && !doubt, fixed: fx, lead: !i.named };
      fx.sort(function (a, b) { return (e && b.meant === e.name ? 1 : 0) - (e && a.meant === e.name ? 1 : 0); }); // 운동 이름 먼저
      if (o.partial && !any && i.named && at === r.items.length - 1 && P.opens(i.rawName, id)) it.soft = true; // '인클라인' … 이름이 더 길어질 수 있어요
      if (!it.sure && i.named) it.close = P.near(i.rawName, 4).filter(function (c) { return c.d < .56; }).map(function (c) { return { exId: c.id, name: D.byId(c.id).name }; }).filter(function (c) { return !D.byId(c.exId).hidden && c.exId !== id; }).slice(0, id ? 2 : 3);
      out.tidy.push(finish(it));
    });
    // 이름을 말했는데 싣지 못한 운동은 말없이 빠지지 않게 '적지 않은 말'에 보여 줘요
    if (!o.partial && out.tidy.length) r.items.forEach(function (i) { var n = (i.rawName || '').trim(); if (i.named && n && !out.tidy.some(function (x) { return x.heard === i.rawName || i.ex && x.exId === i.ex; }) && out.unused.indexOf(n) < 0) out.unused = (n + ' ' + out.unused).trim(); });
    if (hold && out.tidy.length) { var last = out.tidy[out.tidy.length - 1]; hold.slot = P.labelEnd(raw) || nextSlot(last); }
    return out;
  }
  // 지난 일로 말했는지: 했어, 밀었어, 당겼음(받침 ㅆ), '1월 3일에 한 벤치', 지난, 작년 … ('있어', '하겠어'는 아니에요)
  function past(s) {
    if (DID.test(s) || /지난|저번|작년|했던|[일에날]\s?한\s(?!세트|번|개|팔|손|쪽|시)/.test(s)) return true;
    return (s.match(/[가-힣](?=어|다|음|습|고|네|지|는|던|거|으)/g) || []).some(function (c) { return (c.charCodeAt(0) - 0xAC00) % 28 === 20 && !/[있겠]/.test(c); });
  }
  function subseq(a, b) { var i = 0; for (var j = 0; j < b.length && i < a.length; j++) if (a[i] === b[j]) i++; return i === a.length; }
  function misheard(h, n) { // 줄임말('숄프')이나 다른 이름('밀프')이 아니라 소리가 틀린 것만
    h = key(h); n = key(n); if (!h || !/[가-힣]/.test(h) || subseq(h, n) || subseq(n, h)) return false;
    if (h.length < n.length) n = n.slice(0, h.length);
    var a = P.jamo(h), b = P.jamo(n); return P.dist(a, b, 3) <= Math.min(3, a.length * .34);
  }
  function nextSlot(it) { return it.missing.filter(function (m) { return m !== 'sets'; })[0] || 'sets'; }

  // ───────────────────────── 여러 후보 가운데 가장 좋은 기록
  function score(r) {
    if (r.command) return 6;
    var s = 0;
    r.tidy.forEach(function (i) { s += (i.exId ? 3 : -1) + (i.sure ? 2 : 0) - (i.missing.indexOf('kg') >= 0 ? 1 : 0) - (i.missing.indexOf('reps') >= 0 ? 1 : 0) - i.fixed.length * .4; });
    if (r.tidy.length) s = s / r.tidy.length + .1;
    return s - (r.chat ? r.chat.length * .5 : 0);
  }

  // ───────────────────────── 빈칸 채우기
  function fill(open, text, o) { // open: 빈칸이 있는 tidy 하나. 못 채우면 null
    var a = open.ask || need(open), s = P.labels(clean(text)), hold = null; if (!a) a = open.missing[0]; if (!a) return null;
    if (o.partial) { var tl = tail(s); if (tl) { hold = { text: tl.text, value: P.number(tl.num), slot: a }; s = tl.rest; } }
    var it = JSON.parse(JSON.stringify(open)), got = [], fx = [];
    s = s.replace(/(?:^|\s)(?:음+|어+|아+|그|한|약|아마|네|예|응|무게는?|횟수는?|세트는?)(?=\s|$)/g, ' ').replace(/\s?(?:정도|쯤|이요|이에요|예요|이야|요|야|했어요?|입니다|이었어요?)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!s) return hold ? { it: open, got: [], hold: hold } : null;
    if (NOTDONE.test(s)) return null;
    function set(slot, v) {
      if (slot === 'kg' && v > 0 && it.exId && D.byId(it.exId).assist) v = -v; // 덜어 주는 무게
      if (slot === 'kg') it.sets.forEach(function (x) { if (x.kg === null || !open.sets.some(function (y) { return y.kg === null; })) x.kg = v; });
      else if (slot === 'reps') { if (v % 1 || v < 1 || v > 200) return; it.sets.forEach(function (x) { if (x.reps === null) x.reps = v; }); }
      else if (slot === 'sec') it.sets.forEach(function (x) { if (x.sec === null) x.sec = v; });
      else if (slot === 'sets') { if (v % 1 || v < 1 || v > 30) return; while (it.sets.length < v) it.sets.push(Object.assign({}, it.sets[0])); it.setSaid = true; }
      got.push(slot);
    }
    var f = repair(s, true), n = P.number(f.text), e = it.exId && D.byId(it.exId);
    if (n !== null && a !== 'ex') { fx = f.fixed; set(a, a === 'sec' && e && e.group === '유산소' ? n * 60 : n); }
    else if (a === 'kg' && /^맨\s?몸(?:으로)?$/.test(s)) set('kg', 0);
    else if (a === 'ex') {
      var x = P.parse(f.text, { today: o.today }).items; if (x.length !== 1 || !x[0].ex) return null;
      it.exId = x[0].ex; it.name = D.byId(x[0].ex).name; it.heard = x[0].rawName; it.sure = !x[0].doubt; delete it.close; got.push('ex'); fx = f.fixed.filter(function (y) { return y.ex; }).map(function (y) { return { heard: y.heard, meant: it.name }; });
    } else {
      var r = P.parse(f.text, { today: o.today, lastEx: it.exId }); if (r.command || r.items.length !== 1 || r.items[0].named || r.items[0].ex !== it.exId || r.leftovers.trim()) return null;
      var i = r.items[0], q = i.sets[0], miss = open.missing;
      if (!i.gaps.kg && miss.indexOf('kg') >= 0 && q.kg) set('kg', q.kg);
      if (q.reps !== null && miss.indexOf('reps') >= 0) set('reps', q.reps); if (q.sec !== null && miss.indexOf('sec') >= 0) set('sec', q.sec);
      if (i.setSaid && miss.indexOf('sets') >= 0) set('sets', i.sets.length);
      // 빈칸이 아닌 것까지 새로 말했으면 새 기록이에요
      if ((q.kg && miss.indexOf('kg') < 0) || (q.reps !== null && miss.indexOf('reps') < 0) || !got.length) return null;
      fx = f.fixed;
    }
    if (!got.length) return null;
    it.fixed = it.fixed.concat(fx.map(function (y) { return { heard: y.heard, meant: y.meant }; }));
    return { it: finish(it), got: got, hold: hold };
  }

  // 이미 끝낸 운동을 말한 것인지 ('했어', '끝냈어', '방금 … 했다'). 아니면 할 운동으로 넣어요
  var DID = /(?:했(?:어|다|음|습니다|네|지|고|는데|거든|더니)|끝냈|끝났|끝\s*$|마쳤|완료|성공|들었(?:어|다|음|습|고|네)|쳤(?:어|다|음|습|고)|탔|뛰었|뛰고\s?왔|걸었|버텼)/;
  // ───────────────────────── 본체
  /* '내일 벤치 60 10개 5세트', '내일 가슴 루틴': 맨 앞에서 앞날을 말했을 때만. 날짜가 더 나오거나 했다는 말이면 예전처럼 확실하지 않은 것으로 둬요 */
  var SOON = /^(내일\s?모레|모레|내일|글피|(?:다음|담)\s?주\s?([월화수목금토일])요일)(?:에는|에|은|는|의)?\s+(.+)$/, DAYS = /(?:^|\s)(?:오늘|어제|그저께|그제|엊그제|내일|모레|글피|[월화수목금토일]요일|(?:지난|이번|다음)\s?주)/;
  var WILL = /\s*(?:할\s?(?:거야|거예요|거에요|거임|거|게요?|래요?|예정이?야?)|하자|해야지|하려고)\s*[.!]*$/, RTN = /^(.{1,24}?)\s*(루틴|하는\s?날)(?:\s*(?:을|를|으로|로|이야|이에요))?(?:\s*(?:좀\s*)?(?:넣어|불러\s?와|불러|추가해?|해|잡아)\s*(?:줘|줘요|주세요|놔)?)?\s*[.!]*$/;
  function soon(text, o) {
    var said = clean(text), back = /^(.+?)\s+(내일\s?모레|모레|내일|글피)(?:에)?[.!]*$/.exec(said), m = o.today && !o.open && SOON.exec(back ? back[2] + ' ' + back[1] : said); if (!m) return null; var w = m[1], rest = m[3].replace(/^(?:아침|점심|저녁|밤|새벽|오전|오후)(?:에는|에|은)?\s+/, '').replace(/^할\s?(?:운동|거)(?:은|는)?\s+/, ''), last = rest.replace(WILL, '').trim(), t = o.today.split('-').map(Number), wd = new Date(Date.UTC(t[0], t[1] - 1, t[2])).getUTCDay();
    if (!last || DID.test(rest)) return null;
    var n = m[2] ? 7 - (wd + 6) % 7 + ('일월화수목금토'.indexOf(m[2]) + 6) % 7 : /모레/.test(w) ? 2 : w === '글피' ? 3 : 1, date = new Date(Date.UTC(t[0], t[1] - 1, t[2] + n)).toISOString().slice(0, 10);
    var alt0 = (o.names || o.alternatives || []).map(function (a) { var x = SOON.exec(clean(a)); return x && x[1] === w ? x[3].replace(WILL, '') : ''; }).filter(Boolean), nm = named(last, o, alt0); if (!nm && DAYS.test(last)) return null;
    var q = RTN.exec(last); if (nm || q && !/\d|[,，]|kg|킬로|세트|회/.test(q[1])) return { tidy: [], command: 'routine', name: !q ? nm.name : q[2] === '루틴' ? q[1] : q[1] + ' 하는 날', at: nm ? nm.at : undefined, date: date, unused: '', hold: null, filled: [], picked: 0, state: 'command', ask: null, askText: '', did: false, base: clean(text) };
    var alt = (o.alternatives || []).map(function (a) { var x = SOON.exec(clean(a)); return x && x[1] === w ? x[3].replace(WILL, '') : ''; }).filter(Boolean), r = hear1(last, Object.assign({}, o, { alternatives: alt }));
    if (r.command && r.command !== 'routine') { if (r.bare) return r; r.command = null; r.state = 'lost'; r.tidy = []; r.unused = clean(text); return r; } // '내일 … 지워줘'가 오늘 기록을 지우지 않게
    if (!r.tidy.length || r.tidy.some(function (i) { return i.dateSaid; })) return o.partial && !r.tidy.length ? r : null;
    r.tidy.forEach(function (i) { i.date = date; i.dateSaid = true; }); return r;
  }
  /* 루틴 이름만 말했는지. 이름 그대로면 운동 이름과 같아도 루틴, 비슷하기만 하면 운동이 먼저예요. at이 여럿이면 화면이 골라 달라고 해요 */
  function named(text, o, alts) {
    if (!o.routines || !o.routines.length || o.open || !clean(text)) return null;
    var r = read(text, o), ex = r.tidy.length > 0, m = P.routineAt(text, o.routines), got = null; if (r.command && r.command !== 'routine' || m && !m.loose && o.partial && ex) return null;
    if (m && !m.loose) got = m;
    else {
      if (!ex && !r.notDone && !DID.test(clean(text)) && !DAYS.test(clean(text).replace(/^오늘(?:은)?\s+/, ''))) (alts || []).slice(0, 4).forEach(function (a) { var x = P.routineAt(a, o.routines); if (!x || x.loose) return; if (!got) got = { at: x.at.slice(), loose: true }; else x.at.forEach(function (i) { if (got.at.indexOf(i) < 0) got.at.push(i); }); });
      if (!got && m && (!ex || m.said && m.tier === 3)) got = m;
      if (!got && !ex && !r.notDone && !DID.test(clean(text)) && !o.partial) (alts || []).slice(0, 4).some(function (a) { return got = P.routineAt(a, o.routines); });
    }
    if (!got || r.command === 'routine' && got.at.length === 1 && o.routines.indexOf(r.name) >= 0) return null; // '가슴 하는 날 불러와'는 예전 그대로
    return { at: got.at, name: o.routines[got.at[0]] };
  }
  /* '어제 가슴 하는 날 (했어)': 저장한 루틴 이름과 맞을 때만. 화면이 그날 것으로 물어보고 적어요. 운동 문장은 건드리지 않아요 */
  var AGO = /^(어제|그제|그저께|엊그제)(?:에는|에|는)?\s+(.+)$/, DONE = /\s*했(?:어요?|다|음|습니다)\s*[.!]*$/;
  function ago(text, o) {
    var said = clean(text), m = o.today && !o.open && o.routines && AGO.exec(said); if (!m || P.routineAt(said, o.routines)) return null;
    var alts = (o.names || o.alternatives || []).map(function (a) { var x = AGO.exec(clean(a)); return x && x[1] === m[1] ? x[2].replace(DONE, '') : ''; }).filter(Boolean), nm = named(m[2].replace(DONE, ''), o, alts); if (!nm) return null;
    var t = o.today.split('-').map(Number), date = new Date(Date.UTC(t[0], t[1] - 1, t[2] - (m[1] === '어제' ? 1 : 2))).toISOString().slice(0, 10);
    return { tidy: [], command: 'routine', name: nm.name, at: nm.at, date: date, unused: '', hold: null, filled: [], picked: 0, state: 'command', ask: null, askText: '', did: false, base: said };
  }
  function understand(text, o) { o = o || {}; return soon(text, o) || ago(text, o) || hear1(text, o); }
  function hear1(text, o) {
    o = o || {};
    var list0 = text, list = [text].concat(o.alternatives || []), seen = {}, best = null, res = { tidy: [], command: null, unused: '', hold: null, filled: [], picked: 0, state: 'empty', ask: null, askText: '' };
    if (o.open && clean(text)) {
      for (var k = 0; k < list.length; k++) { var g = fill(o.open, list[k], o); if (g) { res.tidy = [g.it]; res.filled = g.got; res.hold = g.hold; res.picked = k; return state(res, o); } }
    }
    // '취소', '아니야'는 지금 말하던 것만 비워요. 그 뒤에 한 말부터 새로 읽어요
    var cut = P.cancelled(text); if (cut.cleared) { if (!cut.rest) { res.command = 'undo'; res.bare = true; res.cleared = true; res.heard = ''; res.base = ''; return state(res, o, clean(text)); } list = [cut.rest]; res.cleared = true; } else if (cut.drop !== undefined) list = [cut.rest];
    else if (cut.rest !== clean(text)) list[0] = cut.rest;
    text = list[0]; res.heard = text;
    var nm = named(cut.cleared || cut.drop !== undefined ? text : list0, o, cut.cleared ? [] : o.names || o.alternatives); if (nm) { res.command = 'routine'; res.name = nm.name; res.at = nm.at; res.base = clean(text); return state(res, o, clean(text)); }
    list.forEach(function (t, n) {
      var c = clean(t); if (seen[c] || n > 4) return; seen[c] = 1;
      var r = read(t, o), s = score(r) - n * .3; if (n && best && best.r.notDone || n && r.command) return; // 다른 후보만 보고 지우거나 루틴을 바꾸지 않아요
      if (!best || s > best.s + .5) best = { r: r, s: s, n: n };
    });
    var b = best.r, p = o.prev;
    // 낱말 하나가 덜 끝나서 잠깐 못 알아본 것이면, 앞서 보이던 것을 그대로 둬요
    if (o.partial && p && p.tidy.length && !b.notDone && !b.command && b.tidy.length < p.tidy.length && clean(text).indexOf(p.base) === 0 && clean(text).slice(p.base.length).trim().split(' ').length <= 2) {
      res.tidy = p.tidy; res.hold = b.hold || { text: clean(text).slice(p.base.length).trim(), value: null }; res.base = p.base; res.kept = true;
      return state(res, o, clean(text));
    }
    res.base = clean(text);
    res.tidy = b.tidy; res.command = b.command; res.unused = b.unused; res.hold = b.hold; res.picked = best.n;
    if (b.name !== undefined) res.name = b.name; if (b.count !== undefined) res.count = b.count; if (b.commandEx) res.commandEx = b.commandEx;
    res.notDone = b.notDone; res.did = !b.notDone && DID.test(clean(text)); if (b.bare) res.bare = true;
    if (cut.drop && !o.partial) for (var z = cut.drop; z > 0 && res.tidy.length; z--) { var lt = res.tidy[res.tidy.length - 1]; if (lt.sets.length > 1) { lt.sets.pop(); lt.setSaid = true; finish(lt); } else res.tidy.pop(); }
    return state(res, o, clean(text));
  }
  // empty 아직 없음 · hearing 듣는 중 · ok 이해했어요 · ask 빈칸 · unsure 확인 · lost 못 알아들음 · command 취소·루틴
  function state(r, o, heard) {
    var T = r.tidy, i, un = T.filter(function (t) { return !t.sure; })[0];
    if (r.command && !T.length) r.state = 'command';
    else if (!T.length) r.state = !heard ? 'empty' : o.partial ? 'hearing' : 'lost';
    else {
      for (i = 0; i < T.length && !r.ask; i++) if (T[i].ask) { r.ask = T[i].ask; r.askAt = i; r.askText = askText(T[i], T[i].ask); }
      r.state = un && (un.exId || un.name) ? 'unsure' : r.ask ? 'ask' : 'ok';
      if (o.partial && (r.hold || r.ask)) r.state = 'hearing'; // 말하는 중에는 묻지 않아요. 잠깐 멈추면 화면이 r.askText를 보여 줘요
    }
    return r;
  }

  // ───────────────────────── 인식기 결과 묶기 (app.js join()과 같은 규칙 + 다른 후보)
  function norm(s) { return s.replace(/\s+/g, ''); }
  function fromResults(res, android) {
    var out = [], fin = true;
    for (var i = 0; i < res.length; i++) {
      var h = res[i], t = (h[0] && h[0].transcript || '').trim(), k = norm(t), c = h[0] && h[0].confidence || 0, alts = []; if (!k) continue;
      for (var a = 1; a < h.length; a++) if (h[a] && h[a].transcript) alts.push(h[a].transcript.trim());
      fin = !!h.isFinal; var e = { t: t, k: k, c: c, a: alts }, p = out[out.length - 1];
      if (android && p) {
        var all = norm(out.map(function (x) { return x.t; }).join(''));
        if (k.length > all.length && k.indexOf(all) === 0) { out = [e]; continue; }
        if (k.length > p.k.length && k.indexOf(p.k) === 0) { out[out.length - 1] = e; continue; }
        if ((k === p.k || k === all) && (!c || !p.c)) { p.c = c || p.c; if (alts.length) p.a = alts; continue; }
      }
      out.push(e);
    }
    var head = out.slice(0, -1).map(function (x) { return x.t; }).join(' '), L = out[out.length - 1];
    return { text: out.map(function (x) { return x.t; }).join(' '), alternatives: L ? L.a.map(function (x) { return (head + ' ' + x).trim(); }).slice(0, 4) : [], partial: !!L && !fin };
  }

  // 마이크를 한 번 누른 동안. start()는 늘 빈 상태에서 시작해요
  function session(ctx) {
    var kept = '', cur = '', open = null, last = null, alts = [];
    var get = typeof ctx === 'function' ? ctx : function () { return ctx || {}; };
    function run(text, o) { return understand(text, Object.assign({}, get(), o)); }
    return {
      start: function (gap) { kept = cur = ''; alts = []; open = gap || null; last = run('', {}); return last; },                       // gap: 화면에서 빈칸을 눌러 다시 말할 때만
      hear: function (h) { cur = h.text; alts = (h.alternatives || []).map(function (a) { return (kept + ' ' + a).trim(); }); last = run((kept + ' ' + h.text).trim(), { partial: h.partial, open: open, prev: last, alternatives: alts }); return last; },
      restart: function () { kept = (kept + ' ' + cur).trim(); cur = ''; alts = []; },                                      // 인식기가 혼자 끊겨 다시 켤 때
      end: function () { last = run((kept + ' ' + cur).trim(), { open: open, names: alts }); return last; }, // names: 다른 후보는 루틴 이름에만 써요
      get heard() { return (kept + ' ' + cur).trim(); }, get result() { return last; }
    };
  }

  var api = { understand: understand, session: session, fromResults: fromResults, line: lineOf, ask: need, askText: askText, finish: finish, repair: function (t) { return repair(clean(t), true); } };
  root.GymListen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
