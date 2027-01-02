/* 한국어 음성 → 운동 기록. window.GymParser
   흐름: 글자 → 토큰(운동/숫자+단위/날짜/말) → 운동별로 묶기 → 단위 없는 숫자의 역할 추정 → 세트 만들기 */
(function (root) {
  'use strict';
  var DATA = root.GymData || (typeof require !== 'undefined' ? require('./data.js') : null);

  // ───────────────────────── 글자 다듬기
  // 자리수가 바뀌지 않는 치환만 해요 (원문 위치를 그대로 쓰기 위해)
  var CANON = [['렛', '랫'], ['래그', '레그'], ['밴치', '벤치'], ['푸시', '푸쉬'], ['프래스', '프레스'], ['푸레스', '프레스'],
    ['덤밸', '덤벨'], ['댐벨', '덤벨'], ['덤블', '덤벨'], ['래터럴', '레터럴'], ['레트럴', '레터럴'],
    ['케이불', '케이블'], ['캐이블', '케이블'], ['바밸', '바벨'], ['대드', '데드'], ['스쾃트', '스쿼트'], ['익스탠', '익스텐'],
    ['씨티드', '시티드'], ['레이스', '레이즈']]
    .filter(function (p) { return p[0] !== p[1] && p[0].length === p[1].length; });
  function canon(s) {
    CANON.forEach(function (p) { s = s.split(p[0]).join(p[1]); });
    return s;
  }
  function lower(s) { // 길이가 유지되는 소문자화
    return s.replace(/[A-Z]/g, function (c) { return c.toLowerCase(); });
  }
  function clean(text) {
    var s = String(text == null ? '' : text).normalize('NFC');
    s = s.replace(/㎏/g, 'kg').replace(/㎞/g, 'km').replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); });
    s = s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');            // 1,000
    s = s.replace(/(\d)\s*[~∼〜]\s*(?=\d)/g, '$1~');
    s = s.replace(/(\d)\s*[xX×✕*]\s*(?=\d)/g, '$1 ');          // 60x10x5
    s = s.replace(/(^|[^\d\/])(\d{1,3}(?:\/\d{1,3}){2,})(?![\d\/])/g, function (m, a, b) { return a + b.replace(/\//g, ' '); }); // 12/12/10회
    s = s.replace(/(kg|킬로|키로|회|개)\s*[xX×✕*]\s*(?=\d)/g, '$1 ');
    s = s.replace(/(^|[^\d])\.|\.(?!\d)/g, '$1 ');
    return s.replace(/[,!?;:'"“”‘’()\[\]{}…·×✕*=_|\n\r\t，。、@#]/g, ' ').replace(/-/g, ' ').replace(/ /g, ' ');
  }
  function key(s) { return canon(lower(String(s))).replace(/[\s\-_.]/g, ''); }

  var HAN = /[가-힣]/, DIG = /[0-9]/;
  function isWordCh(c) { return !!c && !/\s/.test(c); }

  // ───────────────────────── 자모 거리
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ',
    JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  function jamo(s) {
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i) - 0xAC00;
      if (c < 0 || c > 11171) { o += s[i]; continue; }
      var a = CHO[Math.floor(c / 588)];
      if (a !== 'ㅇ') o += a;
      o += JUNG[Math.floor(c % 588 / 28)] + JONG[c % 28];
    }
    return o;
  }
  var NEAR = {};
  ['ㅐㅔ', 'ㅒㅖ', 'ㅙㅚ', 'ㅙㅞ', 'ㅚㅞ', 'ㅓㅗ', 'ㅡㅜ', 'ㄱㅋ', 'ㄱㄲ', 'ㄷㅌ', 'ㄷㄸ', 'ㅂㅍ', 'ㅂㅃ', 'ㅅㅆ', 'ㅈㅊ', 'ㅈㅉ', 'ㄴㅇ', 'ㅁㄴ', 'ㅅㅈ'].forEach(function (p) {
    NEAR[p] = NEAR[p[1] + p[0]] = 1;
  });
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return 99;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var cur = [i], low = i;
      for (j = 1; j <= b.length; j++) {
        var sub = a[i - 1] === b[j - 1] ? 0 : NEAR[a[i - 1] + b[j - 1]] ? .5 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + sub);
        if (cur[j] < low) low = cur[j];
      }
      if (low > max) return 99;
      prev = cur;
    }
    return prev[b.length];
  }

  // 빠른 거르기: 서로 바꿔 쓸 수 없는 소리가 max개보다 많이 다르면 거리도 max보다 커요 (결과는 그대로, 계산만 줄어요)
  var CLS = Object.create(null), clsN = 0;
  'ㅐㅔ ㅒㅖ ㅙㅚㅞ ㅓㅗ ㅡㅜ ㄱㅋㄲ ㄷㅌㄸ ㅂㅍㅃ ㅅㅆㅈㅊㅉ ㄴㅇㅁ ㄹ ㅎ ㅏ ㅑ ㅕ ㅛ ㅘ ㅝ ㅟ ㅠ ㅢ ㅣ'.split(' ').forEach(function (g) { for (var i = 0; i < g.length; i++) CLS[g[i]] = 1 << clsN; clsN++; });
  function mask(j) { var m = 0; for (var i = 0; i < j.length; i++) m |= CLS[j[i]] || 0; return m; }
  function bits(x) { var n = 0; while (x) { x &= x - 1; n++; } return n; }
  function far(a, b, max) { return bits(a & ~b) > max || bits(b & ~a) > max; }

  // ───────────────────────── 별칭 색인
  var index = null, indexVer = -1;
  function getIndex() {
    var v = DATA.version ? DATA.version() : 0;
    if (index && indexVer === v) return index;
    var m = Object.create(null), first = Object.create(null), list = [];
    DATA.all().forEach(function (e) { if (e.hidden) return; // 사용자 운동이 뒤에 오므로 같은 별칭이면 우선해요
      [e.name].concat(e.aliases || []).forEach(function (a) { var k = key(a); if (k) m[k] = e.id; });
    });
    Object.keys(m).forEach(function (k) {
      (first[k[0]] || (first[k[0]] = [])).push(k);
      var jm = jamo(k); list.push({ k: k, j: jm, id: m[k], m: mask(jm), off: !!DATA.byId(m[k]).off });
    });
    for (var c in first) first[c].sort(function (a, b) { return b.length - a.length; });
    index = { map: m, first: first, list: list }; indexVer = v;
    return index;
  }

  // ───────────────────────── 숫자
  var SD = { 일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 륙: 6, 칠: 7, 팔: 8, 구: 9 }, SU = { 천: 1000, 백: 100, 십: 10 };
  var NT = [['스물', 20], ['스무', 20], ['서른', 30], ['설흔', 30], ['마흔', 40], ['쉰', 50], ['예순', 60], ['일흔', 70], ['여든', 80], ['아흔', 90], ['열', 10]];
  var NO = [['하나', 1], ['다섯', 5], ['다섣', 5], ['여섯', 6], ['여섣', 6], ['일곱', 7], ['여덟', 8], ['여덜', 8], ['여덥', 8], ['아홉', 9], ['둘', 2], ['셋', 3], ['넷', 4]];
  var ND = [['한', 1], ['두', 2], ['세', 3], ['네', 4], ['석', 3], ['넉', 4]]; // 단위가 꼭 붙는 꼴

  function skipSp(s, i) { while (i < s.length && s[i] === ' ') i++; return i; }

  // 결과: {v, end, cuts:[{at, head, tail}], spaced, bare1, needUnit}
  function sino(s, i) {
    var total = 0, digit = null, lastUnit = 1e9, p = i, end = i, cuts = [], n = 0, sp = false, st = i;
    while (p < s.length) {
      var q = n ? skipSp(s, p) : p, c = s[q];
      if (c in SU) {
        var u = SU[c];
        if (u >= lastUnit) break;
        if (q > p) { // 띄어 쓴 '육 십'
          if (digit !== null) sp = true; else { cuts.push({ at: p, head: total, tailAt: q }); sp = true; }
        }
        total += (digit === null ? 1 : digit) * u; digit = null; lastUnit = u; p = end = q + 1; n++;
        continue;
      }
      if (c in SD) {
        if (digit !== null || lastUnit === 1) break;
        var nx = s[skipSp(s, q + 1)];
        var isMul = nx in SU && SU[nx] < lastUnit && s[q + 1] === nx;
        if (lastUnit <= 10 || !isMul) { // 일의 자리
          if (n && lastUnit > 1e8) break;
          if (q > p) { cuts.push({ at: p, head: total, tailAt: q }); sp = true; }
          if (!n && nx in SU && s[q + 1] === ' ') { digit = SD[c]; p = q + 1; n++; continue; } // '육 십'
          total += SD[c]; lastUnit = 1; p = end = q + 1; n++;
          break;
        }
        if (q > p) { cuts.push({ at: p, head: total, tailAt: q }); sp = true; }
        digit = SD[c]; p = q + 1; n++;
        continue;
      }
      if (n && lastUnit === 100 && q === p && DIG.test(c)) { // '백20'
        var m = /^\d{1,2}(?!\d)/.exec(s.slice(q));
        if (m) { total += +m[0]; end = q + m[0].length; }
        break;
      }
      break;
    }
    if (end === i) {
      if (s[i] === '영' || s[i] === '공') return { v: 0, end: i + 1, cuts: [], one: true };
      return null;
    }
    var r = { v: total, end: end, cuts: cuts, spaced: sp, one: end - st === 1 };
    var d = /^\s*(?:점|쩜)\s*([영공일이삼사오육륙칠팔구]+|\d+)/.exec(s.slice(end));
    if (d) {
      var t = d[1].replace(/[^\d]/g, function (x) { return SD[x] || 0; });
      r.v = parseFloat(total + '.' + t); r.end = end + d[0].length; r.cuts = []; r.one = false;
    }
    return r;
  }
  function starts(s, i, tab) { for (var k = 0; k < tab.length; k++) if (s.startsWith(tab[k][0], i)) return tab[k]; return null; }
  function native(s, i) {
    var t = starts(s, i, NT), p = i, v = 0, cuts = [], sp = false, need = false;
    if (t) {
      p += t[0].length; v = t[1];
      var q = skipSp(s, p), o = starts(s, q, NO), d = o || starts(s, q, ND);
      if (t[0] !== '스무' && d) {
        if (!o && !unitAt(s, q + d[0].length, true)) d = null;
        if (d) {
          if (q > p) { cuts.push({ at: p, head: v, tailAt: q }); sp = true; }
          v += d[1]; p = q + d[0].length; need = !o;
        }
      }
      if (!d && t[0] === '스무') need = true;
      return { v: v, end: p, cuts: cuts, spaced: sp, needUnit: need };
    }
    var a = starts(s, i, NO);
    if (a) return { v: a[1], end: i + a[0].length, cuts: [] };
    a = starts(s, i, ND);
    if (a) return { v: a[1], end: i + a[0].length, cuts: [], needUnit: true };
    return null;
  }
  function numAt(s, i) {
    var m = /^\d+(?:\.\d+)?/.exec(s.slice(i));
    if (m) {
      var r = { v: parseFloat(m[0]), end: i + m[0].length, cuts: [], digit: true }, x;
      if ((x = /^~(\d+(?:\.\d+)?)/.exec(s.slice(r.end)))) { r.v = parseFloat(x[1]); r.end += x[0].length; r.fuzzy = true; }
      else if (m[0].indexOf('.') < 0 && (x = /^\s*(?:점|쩜)\s*(\d+|[영공일이삼사오육칠팔구])/.exec(s.slice(r.end)))) {
        r.v = parseFloat(m[0] + '.' + (x[1] in SD ? SD[x[1]] : /\d/.test(x[1]) ? x[1] : 0)); r.end += x[0].length;
      }
      return r;
    }
    return HAN.test(s[i] || '') ? (native(s, i) || sino(s, i)) : null;
  }

  // ───────────────────────── 단위
  var UNITS = [
    ['x', /^(?:km\/h|킬로미터|키로미터|킬로메타|키로메타|km|미터|칼로리|kcal|cal|단계|단(?=\s|$|에|으로|짜리)|레벨|층|바퀴|보(?=\s|$)|퍼센트|%|프로|도(?=\s|$|로|에)|분할|개월|주차|일차|년|살|명|번째|장(?=\s|$)|가지|종목|박스|칸|m(?![a-z]))/],
    ['kg', /^(?:킬로그[램람]|키로그[램람]|킬로\s그[램람]|키로\s그[램람]|kgs?|케이지|케이쥐|킬로|키로|길로|k(?![a-z]))/],
    ['lb', /^(?:파운드|파운즈|파운트|lbs?|pounds?)/],
    ['s', /^(?:세트|셋트|쎄트|쎄뜨|세뜨|새트|세드|셑|라운드|셋(?![가-힣])|쎗|sets?|set)/],
    ['r', /^(?:걸음|회(?!원|식|사|전근|수)|번(?!째|호|갈)|개(?!월|인)|렙스?|랩스?(?![가-힣])|reps?|r(?![a-z])|게(?=\s|$))/],
    ['h', /^시간/], ['m', /^(?:분|min(?:utes?)?)/], ['sec', /^(?:초(?!보)|sec(?:onds?)?)/]
  ];
  function unitAt(s, i, tight) {
    var j = skipSp(s, i), t = s.slice(j);
    for (var k = 0; k < UNITS.length; k++) {
      var m = UNITS[k][1].exec(t);
      if (m) return { u: UNITS[k][0], end: j + m[0].length, text: m[0] };
    }
    return null;
  }
  // 단위·숫자·운동 이름 뒤에 붙는 조사
  var PART = /^(?:에다가|에다|으로다가|로다가|이랑|씩만|씩은|씩을|씩으로|씩|에서|까지|부터|정도|짜리|으로|이었고|였고|했습니다|했어요|했는데|했다|했고|했어|했음|하고|할게|할께|해서|하기|하는데|하다가|후에|찍고|들고|달고|로|에|을|를|은|는|만|도|이|가|랑|와|과|함|요)+(?![가-힣])/;

  // ───────────────────────── 이름표를 먼저 말한 숫자: '무게 60 횟수 10 세트 3' → '60kg 10회 3세트'
  // 이름표는 바로 뒤 숫자의 것이에요. 단위를 뒤에 붙인 말('10회 3세트')은 그대로 둬요
  var LABEL = [['k', /^(?:무게|중량|웨이트)(?:는|은|가|를|을)?(?=\s|\d)\s*/], ['r', /^(?:횟수|회수|햇수|횟\s수|반복\s?(?:횟수|회수|수)|반복)(?:는|은|가|를|을)?(?=\s|\d)\s*/], ['s', /^(?:세트\s?수|셋트\s?수|세트|셋트|새트|쎄트)(?:는|은|가|를|을)?(?=\s|\d)\s*/]];
  var LUNIT = { k: 'kg', r: '회', s: '세트' }, LSKIP = /(?:마지막|막|첫|처음|다음|매|본|각|드[롭랍]|탑|웜업|워밍업|백오프|메인|번째|같은|똑같은|이번|저번|지난번|한|더)\s*$/;
  function labelAt(s, i) { for (var k = 0; k < 3; k++) { var m = LABEL[k][1].exec(s.slice(i)); if (m) return { r: LABEL[k][0], end: i + m[0].length }; } return null; }
  function bareAt(s, i) { // 단위 없이 끝나는 숫자인지. 뒤에 '세트'가 와도 그 뒤에 숫자가 또 오면 다음 숫자의 이름표예요
    var n = numAt(s, i); if (!n) return null; var u = n.needUnit ? null : unitAt(s, n.end);
    if (!n.needUnit && !u && (n.end >= s.length || s[n.end] === ' ')) return n;
    return null;
  }
  // '40 세트당 12개', '한 세트마다 10회', '4세트 한 세트에 8개': 세트 수가 아니라 '한 세트에 몇 개'예요. '매'로 바꿔 앞 숫자가 세트로 붙지 않게
  function perSet(text) {
    return text.replace(/(?:(^|[^\d.])(?:한|1|일|매|각)\s*)?(?:세트|셋트|쎄트|새트)\s*(?:당|마다|별로|별)(?:에|은|는)?(?=\s|\d|$)/g, function (m, a) { return (a || '') + ' 매 '; })
      .replace(/((?:[2-9]|[1-3]\d|두|세|네|다섯|여섯|일곱|여덟|아홉|열)\s*(?:세트|셋트))((?:를|을|로|는|은|씩|인데|했는데|했고)?[\s,]+)(?:한|1)\s*(?:세트|셋트)에(?:는)?\s+(?!.*(?:세트|셋트)에)/, '$1$2매 ');
  }
  function labels(text) {
    var s = lower(text), out = '', i = 0, seen = false, rep = false, e0;
    if (!/무게|중량|웨이트|횟수|회수|햇수|횟 수|반복|세트|셋트|새트|쎄트/.test(s)) return text;
    while (i < s.length) {
      var start = !i || s[i - 1] === ' ', l = start && !LSKIP.test(s.slice(0, i)) ? labelAt(s, i) : null, n, u, v;
      if (l && !(l.r === 'r' && rep) && (n = numAt(s, l.end))) {
        u = unitAt(s, n.end); v = u && u.u; var pm = PART.exec(s.slice(n.end)), ends = n.end >= s.length || s[n.end] === ' ' || !!pm;
        var nl0 = v === 's' && s[n.end] === ' ' && labelAt(s, skipSp(s, n.end)), end = -1;
        if (nl0 && numAt(s, nl0.end)) { u = v = null; ends = true; } // '횟수 10 세트 3'의 세트는 3의 것
        if (l.r === 'k') end = v === 'kg' || v === 'lb' ? u.end : !u && ends ? n.end : -1;
        else if (l.r === 'r') end = v === 'r' ? u.end : v === 's' ? (s[n.end] === ' ' && u.end >= s.length ? n.end : -1) : !u && ends && n.v % 1 === 0 ? n.end : -1;
        else end = v === 's' || (v === 'r' && u.text !== '회' && n.v <= 10) ? u.end : !u && !n.needUnit && n.v >= 1 && n.v <= 20 && n.v % 1 === 0 && !/^(?:에|로|으로|씩)/.test(pm ? pm[0] : '') && (n.end >= s.length || s[n.end] === ' ' || pm) ? n.end : -1;
        if (end > 0) {
          out += v === 'lb' ? text.slice(l.end, end) : n.v + LUNIT[l.r]; i = end; seen = true; rep = l.r === 'r';
          if (v === 's' && l.r === 'r' && end === n.end) i = s.length; // 말하는 중: '횟수 10 세트'
          continue;
        }
      }
      if ((start || (DIG.test(s[i]) && !DIG.test(s[i - 1]) && s[i - 1] !== '.')) && (n = numAt(s, i))) {
        u = unitAt(s, n.end);
        if (u && u.u === 's' && s[n.end] === ' ' && !n.needUnit) { // '60 10 세트 3'
          var nl = labelAt(s, skipSp(s, n.end)), b = nl && bareAt(s, nl.end);
          if (b && b.v <= 10 && !bareAt(s, skipSp(s, b.end)) && n.v > b.v && (seen || n.v >= 6)) { out += n.v + '회'; i = n.end; rep = true; continue; }
        }
        if (u && !/[가-힣a-z]/.test(s[u.end] || '')) { out += text.slice(i, u.end); i = u.end; rep = u.u === 'r'; continue; }
        if (n.digit || u) { e0 = u ? u.end : n.end; out += text.slice(i, e0); i = e0; rep = !!u && u.u === 'r'; continue; }
      }
      if (s[i] !== ' ' && start) rep = rep && /^(?:반복|씩)/.test(s.slice(i));
      out += text[i++];
    }
    return out;
  }
  // 말하는 중: 글이 이름표로 끝나면 이어질 숫자의 칸 ('… 횟수' → reps)
  function labelEnd(text) { var m = /(?:^|\s)(무게|중량|웨이트|횟수|회수|햇수|반복|세트|세트수|셋트)(?:는|은)?\s*$/.exec(lower(text)); return !m || LSKIP.test(text.slice(0, m.index + 1)) ? null : /무게|중량|웨이트/.test(m[1]) ? 'kg' : /세트|셋트/.test(m[1]) ? 'sets' : 'reps'; }

  // ───────────────────────── 날짜
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function parts(s) { return s.split('-').map(Number); }
  function shift(s, n) { var p = parts(s), d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n)); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
  function shiftM(s, n) {
    var p = parts(s), m = p[0] * 12 + p[1] - 1 + n, y = Math.floor(m / 12), mo = m - y * 12;
    return ymd(y, mo + 1, Math.min(p[2], new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()));
  }
  function valid(y, m, d) { return m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate(); }
  function wday(s) { var p = parts(s); return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay(); }
  function localToday() { var d = new Date(); return ymd(d.getFullYear(), d.getMonth() + 1, d.getDate()); }

  var N = '(\\d+|[일이삼사오육륙칠팔구십시유]+)';
  function kn(t) { if (/^\d+$/.test(t)) return +t; t = t.replace(/^시$/, '십').replace(/^유$/, '육').replace(/시/g, '십').replace(/유/g, '육'); var r = sino(t, 0); return r && r.end === t.length ? r.v : NaN; }
  var DTAIL = '(?:에는|에도|에|은|는|날|꺼|거|자)*(?![가-힣])';
  var DATE = [
    [new RegExp('^(?:오늘|금일)' + DTAIL), function () { return 0; }],
    [new RegExp('^(?:그끄저께|그끄제)' + DTAIL), function () { return -3; }],
    [new RegExp('^(?:엊그저께|엊그제|그저께|그제|그적께|그저깨|그져께)' + DTAIL), function () { return -2; }],
    [new RegExp('^(?:어제|어저께|어젯밤)' + DTAIL), function () { return -1; }],
    [new RegExp('^(하루|이틀|사흘|나흘|닷새|엿새|일주일|열흘|보름)\\s*전' + DTAIL), function (m) { return -{ 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 일주일: 7, 열흘: 10, 보름: 15 }[m[1]]; }],
    [new RegExp('^' + N + '\\s*일\\s*전' + DTAIL), function (m) { var n = kn(m[1]); return n >= 0 ? -n : null; }],
    [new RegExp('^(\\d+|[일이삼사오육칠팔구십]+|한|두|세|네)\\s*주일?\\s*전' + DTAIL), function (m) { var n = { 한: 1, 두: 2, 세: 3, 네: 4 }[m[1]] || kn(m[1]); return n ? -7 * n : null; }],
    [new RegExp('^(\\d+|한|두|세|네)\\s*(?:개월|달)\\s*전' + DTAIL), function (m, t) { return shiftM(t, -({ 한: 1, 두: 2, 세: 3, 네: 4 }[m[1]] || +m[1])); }],
    [new RegExp('^(?:(지지난|저저번|지난|저번|이번)\\s*주\\s*|(지난|저번)\\s*)?([월화수목금토일])요일' + DTAIL), function (m, t) {
      var w = '일월화수목금토'.indexOf(m[3]), mon = -((wday(t) + 6) % 7), off = mon + (w + 6) % 7; // 월요일 시작 주
      if (m[2]) return off >= 0 ? off - 7 : off;
      if (!m[1]) return off > 0 ? off - 7 : off;
      if (m[1] === '이번') return off > 0 ? null : off;
      return off - (/지지난|저저번/.test(m[1]) ? 14 : 7);
    }],
    [new RegExp('^(?:(\\d{4}|2\\d)\\s*년\\s*|(작년|올해)\\s*)?' + N + '\\s*월\\s*' + N + '\\s*일' + DTAIL), function (m, t, ah) { return md(m[1] || m[2], kn(m[3]), kn(m[4]), t, ah); }],
    [/^(?:(\d{4})\s*[\/.]\s*)?(\d{1,2})\/(\d{1,2})(?![\d\/])(?:에|일)?(?=\s|$)/, function (m, t, ah) { return md(m[1], +m[2], +m[3], t, ah); }],
    [/^(\d{4}) (\d{1,2}) (\d{1,2})(?=\s|$)/, function (m, t) { return +m[1] >= 2000 && +m[1] < 2100 ? md(m[1], +m[2], +m[3], t) : null; }],
    [new RegExp('^' + N + '\\s*일(?:에는|에|날)(?![가-힣])'), function (m, t) { return dayOnly(kn(m[1]), t); }],
    [/^(\d{1,2})\s*일(?![가-힣])/, function (m, t) { return dayOnly(+m[1], t); }]
  ];
  var SOON = 60; // 해를 말하지 않은 날짜가 이만큼 안에 오면 지난해가 아니라 앞날이에요 (ahead: 했다는 말이 없을 때만)
  function md(y, m, d, t, ahead) {
    var ty = parts(t)[0], i;
    if (y === '작년') y = ty - 1; else if (y === '올해') y = ty; else if (y && y.length === 2) y = '20' + y; // '26년 1월 3일'
    if (y) return valid(+y, m, d) ? ymd(+y, m, d) : false;
    if (ahead) for (i = 0; i < 2; i++) if (valid(ty + i, m, d) && ymd(ty + i, m, d) > t && ymd(ty + i, m, d) <= shift(t, SOON)) return ymd(ty + i, m, d);
    for (i = 0; i < 9; i++) if (valid(ty - i, m, d) && ymd(ty - i, m, d) <= t) return ymd(ty - i, m, d);
    return false;
  }
  function dayOnly(d, t) {
    var p = parts(t);
    for (var i = 0; i < 3; i++) {
      var m = p[0] * 12 + p[1] - 1 - i, y = Math.floor(m / 12), mo = m - y * 12 + 1;
      if (valid(y, mo, d) && ymd(y, mo, d) <= t) return ymd(y, mo, d);
    }
    return false;
  }
  function dateAt(s, i, today, ahead) {
    var t = s.slice(i);
    for (var k = 0; k < DATE.length; k++) {
      var m = DATE[k][0].exec(t);
      if (!m) continue;
      var r = DATE[k][1](m, today, ahead);
      if (r === null) continue;
      return { end: i + m[0].length, date: typeof r === 'number' ? shift(today, r) : r, text: m[0].trim() };
    }
    return null;
  }

  // ───────────────────────── 취소
  var CANCEL = '(?:취소|지워|지우|삭제|없던\\s*걸로|빼\\s*줘|빼줘)';
  var CTAIL = '(?:하고|해\\s*줘요?|해\\s*주세요|해라|해요|해|시켜\\s*줘|줘요?|주세요|줄래|고|기|할게|할래|해\\s*줄래)?';
  var SAVED = '(?:(?:저장|기록|입력|추가)(?:한|했던|된|해\\s*둔)|적은|적었던|넣은)';
  var UNDO0 = new RegExp('(?:^|\\s)' + SAVED + '\\s*(?:거|것|꺼|건|걸|기록|세트|셋트|운동)(?:은|는|를|을)?\\s*(?:다시|좀|그냥)?\\s*' + CANCEL + '\\s*' + CTAIL);
  var UNDO1 = new RegExp('(?:방금|아까|마지막|직전|이전|바로\\s*전|금방)(?:에|에\\s*한|\\s*전|\\s*말한|\\s*한)?\\s*(?:' + SAVED + '\\s*)?(?:거|것|꺼|건|걸|기록|세트|셋트|운동|말|입력)?(?:은|는|를|을)?\\s*(?:다시|좀|그냥)?\\s*' + CANCEL + '\\s*' + CTAIL);
  var UNDO2 = new RegExp('^\\s*(?:아니|아|야|어|음|잠깐|잠깐만|그거|이거|저거|그건|이건|그것|한\\s*세트|잘못\\s*(?:말했어|했어|들었어|입력했어))*\\s*(?:다시|좀)?\\s*(?:' + CANCEL + '\\s*' + CTAIL + '|실행\\s*취소' + CTAIL + '|되돌려\\s*(?:줘|주세요)?|되돌리기|undo)\\s*$', 'i');

  // '마지막 세트 지워줘', '한 세트 취소', '방금 두 세트 빼줘' — 묶음이 아니라 세트만 지워요
  var WHEN = '(?:방금|아까|마지막|직전|이전|바로\\s*전|금방)', UCNT = '(?:(한|하나|두|세|네|다섯|여섯|일곱|여덟|아홉|열|\\d{1,2})\\s*)?';
  var USET = '(?:세트|셋트)(?:만)?(?:은|는|를|을)?\\s*(?:다시|좀|그냥)?\\s*' + CANCEL + '\\s*' + CTAIL;
  var UNDOS1 = new RegExp(WHEN + '(?:에)?(?:\\s*(?:한|했던|말한|' + SAVED + '))?\\s*' + UCNT + USET);
  var UNDOS2 = new RegExp('^\\s*(?:(?:아니|아|야|어|음|잠깐만?|그거|이거|그|이|저)\\s*)*' + UCNT + USET + '\\s*$');
  var UN = { 한: 1, 하나: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10 };

  /* 지금 하던 말만 지우는 말: '취소', '지워', '아니야'. 저장된 기록은 '방금 거 취소', '방금 저장한 거 지워줘'처럼 콕 집어 말해야 지워요.
     → {rest: 그 뒤에 새로 한 말, cleared: 지울 말을 했는지} */
  var STOP1 = new RegExp('(?:^|\\s)(?:(?:다|전부|모두|싹|그냥|그거|이거|그건|이건|아니)\\s*)*(?:취소|지워|지우|삭제|없던\\s*걸로)\\s*' + CTAIL + '(?![가-힣])', 'g');
  var STOP2 = /(?:^|\s)(?:아니야|아니에요|아니예요|아냐|아니다|아닌데)\s*$/, SOFTNO = /(^|\s)(?:아니야|아냐|아니에요|아니예요)(?=\s)/g;
  function cancelled(text) {
    var s = clean(text), at = 0, m, exp = null;
    function pick(x) { if (x && (!exp || x.index + x[0].length > exp.index + exp[0].length)) exp = x; }
    pick(UNDOS1.exec(s)); pick(UNDO1.exec(s)); pick(UNDO0.exec(s));
    if (exp) { // 말하던 것 바로 뒤의 '방금 거 취소'는 그 말을 두고 한 거예요. '저장한 거'라고 하면 저장된 기록이에요
      var head = s.slice(0, exp.index).trim(), tail = s.slice(exp.index + exp[0].length).trim(), sets = UNDOS1.exec(s);
      if (!/\d|(?:킬로|키로|회|번|개|세트|분|초)(?:\s|$)/.test(head) || new RegExp(SAVED + '|기록').test(exp[0])) return { rest: s.trim(), cleared: false };
      if (sets) return { rest: (head + ' ' + tail).trim(), cleared: false, drop: tail ? 0 : sets[1] ? UN[sets[1]] || Math.max(1, +sets[1]) : 1 };
      return { rest: tail, cleared: true };
    }
    STOP1.lastIndex = 0;
    while ((m = STOP1.exec(s))) at = m.index + m[0].length;
    if (STOP2.test(s)) at = s.length;
    return { rest: s.slice(at).replace(SOFTNO, '$1아니').trim(), cleared: at > 0 };
  }

  // ───────────────────────── 말
  var FILL = {};
  ('음 어 아 야 자 네 예 응 엄 흠 그 저 뭐 막 좀 딱 또 더 다 총 전부 모두 합쳐서 그리고 그리구 그다음 그다음에 그담에 그담 다음 다음에 다음은 다음엔 담에 이어서 이제 그럼 그래서 근데 그런데 그냥 이번엔 이번에는 이번에 ' +
    '했어 했어요 했다 했고 했음 했습니다 했는데 했지 했네 했거든 했거든요 하고 하고서 한 하고나서 함 해 해서 해줘 하나 들고 들었어 들었고 들었다 들어서 쳤어 쳤고 쳤다 뛰었어 뛰었고 뛰었다 뛰고 뛴 탔어 탔고 타고 탔다 걸었어 걸었고 버텼어 버텼고 버티기 버티고 달고 매달고 달아서 차고 추가 추가로 추가해서 추가해줘 ' +
    '기록 기록해 기록해줘 기록해줘요 저장 저장해 저장해줘 입력 입력해줘 적어줘 적어 써줘 넣어줘 부탁해 끝 끝났어 끝냈어 완료 마무리 마무리로 이렇게 이런식으로 먼저 처음 처음에 처음엔 처음에는 시작 시작해서 시작은 마지막 마지막에 마지막으로 마지막은 마지막엔 마지막에는 ' +
    '세트 세트는 세트당 세트에 세트마다 세트로 셋트 매세트 각 각각 각각은 매 씩 정도 약 대략 한번에 무게 무게는 무게로 무게를 중량 중량은 횟수 횟수는 회수 햇수 웨이트 반복 반복수 세트수 세트수는 같은 똑같은 진행 진행했어 진행했습니다 성공 성공했어 번갈아서 같은 같은무게로 같은무게 똑같이 올려서 올리고 올렸어 내려서 내리고 낮춰서 증량 증량해서 감량해서 바꿔서 ' +
    '한쪽 한쪽에 양쪽 양쪽에 양쪽다 한손 한손에 양손 양손에 한팔 한팔에 손에 팔에 쪽 쪽에 짜리 짜리로 덤벨로 바벨로 머신으로 기구로 워밍업 워밍업으로 웜업 웜업으로 본세트 본세트는 나머지 나머지는 나머지도 탑세트 탑세트는 탑셋 백오프 백오프세트 드롭세트 드랍세트 드롭셋 휴식 쉬고 쉬었다가 ' +
    '운동 운동했어 운동은 루틴 루틴은 헬스 헬스장 오늘의 나 나는 내가 진짜 완전 겨우 간신히 가볍게 무겁게 천천히 빨리 힘들게 회 개 번 킬로 키로 kg reps sets 으로 로 에 는 은 을 를 도 이 가 랑 이랑 와 과 요 x and 곱하기 도합 연속 쭉 계속 이거 그거 저거 저기 이 오케이 오키 좋아 인가 이었나 였나 였어 이었어 이야 이고 까지 이상 밴드 보조 어시스트 어시 도움 도움받아서')
    .split(' ').forEach(function (w) { FILL[w] = 1; });
  // 운동 앞의 기구·자세 말. 뜻이 달라질 수 있는 기구는 확인을 받아요
  var MOD_SAFE = /^(?:와이드|와이드그립|시티드|스탠딩|플랫|스트릭트|고중량|저중량|중량|바벨|올림픽|정지|퍼즈|포즈|템포|풀|딥|머신)$/;
  var MOD_ASK = /^(?:덤벨|케이블|스미스|스미스머신|해머|클로즈|클로즈그립|내로우|언더그립|리버스|원암|원레그|싱글레그|싱글암|한팔|한손|한다리|케틀벨|밴드|랜드마인|트랩바|이지바|로프|하프|데피싯|인클라인|디클라인)$/;
  var BODY = /^(?:가슴|등|어깨|팔|하체|상체|복근|코어|엉덩이|둔근|다리|햄스트링|종아리|이두|삼두|전완|승모|광배|전신)(?:운동|은|는|이랑|하고|날)*$/;
  var COMMENT = /(?:게|고|는데|지만|다|면서|아서|어서|해서|네요?|어요|아요|에요|했어|었어|았어|겠어|처럼|까지|부터|느낌|입니다|거든|거야|더라|듯|때문에|라서|니까|동안|바람에|너무|많이|조금|약간|아주|정말|벌써|드디어|역시|아마|기분|최고|컨디션|갔어|왔어|았고|었고|때|만에|내일|모레|아침|점심|저녁|새벽|오전|오후|밤|집에서|헬스장에서)$/;

  // ───────────────────────── 토큰
  function wordEnd(s, i) { var j = i; while (j < s.length && s[j] !== ' ') j++; return j; }

  function aliasAt(s, i, idx) { // s: 정규화된 글, 별칭은 띄어쓰기를 무시하고 가장 긴 것
    var c = idx.first[s[i]], out = [];
    if (!c) return null;
    for (var k = 0; k < c.length; k++) {
      var a = c[k], p = i, q = 0, ok = true;
      while (q < a.length) {
        if (q) while (s[p] === ' ' || s[p] === '-') p++;
        if (s[p] !== a[q]) { ok = false; break; }
        p++; q++;
      }
      if (ok) out.push({ key: a, id: idx.map[a], end: p });
    }
    return out.length ? out : null;
  }
  var EXTRA = /^(?:머신|기구|운동|세트)/;
  // 별칭 뒤가 단어 경계인지. 조사·숫자·다른 운동이 이어지면 통과
  function boundary(s, e, idx, latin) {
    if (e >= s.length || s[e] === ' ' || DIG.test(s[e])) return e;
    if (latin && /[a-z]/.test(s[e])) return -1;
    if (!HAN.test(s[e])) return /[a-z]/.test(s[e]) && !latin ? e : e;
    var x = EXTRA.exec(s.slice(e)); if (x) { var b = boundary(s, e + x[0].length, idx); if (b >= 0) return b; }
    var m = PART.exec(s.slice(e)); if (m) return e + m[0].length;
    var n = numAt(s, e);
    if (n && (unitAt(s, n.end) || (!n.one && !n.needUnit && (n.end >= s.length || s[n.end] === ' ' || numAt(s, n.end) || PART.test(s.slice(n.end)))))) return e;
    var a = aliasAt(s, e, idx);
    if (a) for (var k = 0; k < a.length; k++) if (boundary(s, a[k].end, idx) >= 0) return e;
    m = /^(?:에다가?|에|로|으로|은|는)(?=[가-힣])/.exec(s.slice(e)); // '벤치에육십키로'
    if (m && (n = numAt(s, e + m[0].length)) && unitAt(s, n.end)) return e + m[0].length;
    m = /^(?:이랑|하고|랑|와|과)(?=[가-힣])/.exec(s.slice(e)); // '벤치프레스하고랫풀다운'
    if (m && (a = aliasAt(s, e + m[0].length, idx))) for (k = 0; k < a.length; k++) if (boundary(s, a[k].end, idx) >= 0) return e + m[0].length;
    return -1;
  }

  // 소리가 max 안에서 가장 가까운 별칭. 말이 자라는 동안 같은 낱말을 다시 재지 않게 기억해 둬요
  var closeMemo = Object.create(null), closeN = 0, closeOf = null;
  function closest(idx, j, max) {
    if (closeOf !== idx || closeN > 4000) { closeMemo = Object.create(null); closeN = 0; closeOf = idx; }
    if (j in closeMemo) return closeMemo[j];
    var b = null, jm = mask(j);
    for (var k = 0; k < idx.list.length; k++) {
      var a = idx.list[k];
      if (a.off || a.j.length < 5 || Math.abs(a.j.length - j.length) > max || far(jm, a.m, max)) continue;
      var d = dist(j, a.j, max);
      if (d <= max && (!b || d < b.d)) b = { id: a.id, d: d };
    }
    closeN++; return (closeMemo[j] = b);
  }

  function fuzzyAt(s, i, idx, minEnd) { // i에서 시작하는 1~5단어를 별칭과 비교
    var e = i, best = null;
    for (var w = 0; w < 5; w++) {
      if (w) e = skipSp(s, e);
      if (e >= s.length || DIG.test(s[e])) break;
      if (w) { // 숫자나 다른 확실한 낱말을 넘어가지 않아요
        var n = numAt(s, e), we = wordEnd(s, e), word = s.slice(e, we);
        if (n && !n.needUnit && (n.end >= we || unitAt(s, n.end) || PART.test(s.slice(n.end)))) break;
        if (n && n.needUnit && unitAt(s, n.end)) break;
        if (FILL[word] && !/^(?:머신|밴드|어시스트)$/.test(word)) break;
      }
      var st = e;
      while (e < s.length && s[e] !== ' ' && !DIG.test(s[e])) e++;
      if (e === st) break;
      var raw = s.slice(i, e), forms = [[raw, e]], pm;
      for (var c = 1; c <= 4 && c < e - st; c++) if ((pm = PART.exec(s.slice(e - c, e))) && pm[0].length === c) forms.push([s.slice(i, e - c), e]);
      if (e <= minEnd) continue;
      forms.forEach(function (f) {
        var j = jamo(key(f[0])), L = j.length;
        if (L < 5) return;
        var max = L < 6 ? .5 : L < 10 ? 1 : L < 16 ? 2 : 3;
        var h = closest(idx, j, max);
        if (!h) return;
        var score = h.d - L * .25;
        if (!best || score < best.score) best = { id: h.id, end: f[1], score: score, d: h.d };
      });
    }
    return best;
  }

  // '마지막은', '마지막 세트만', '마지막 두 세트는', '첫 세트는'. 세트 수를 이미 말했으면 그 안의 그 세트예요
  var ORD = /^(?:첫\s*번째|첫|처음|마지막|막)\s*(?:(한|두|세|네|[1-9])\s*(?=세트|셋트))?(세트|셋트|셋)?(에는|에|엔|는|은|만)?(?=\s|\d|$)\s*/;
  function tokenize(s, raw, today, idx, ahead) {
    var T = [], i = 0, L = s.length;
    function prev() { return T[T.length - 1]; }
    function push(t, a, b) { t.text = raw.slice(a, b).trim(); T.push(t); }
    function qty(n, st) { // 숫자 n 뒤의 단위·조사까지 읽어 토큰을 넣어요. 실패하면 -1
      var u = unitAt(s, n.end), e, p;
      // '팔십 오 회' → 80, 5회 / '열 다섯 세트' → 10, 5세트
      if (u && n.cuts.length) {
        var cut = n.cuts[n.cuts.length - 1], pv = prev(), afterEx = pv && pv.t === 'ex' && (DATA.byId(pv.id) || {}).type === 'weight';
        if ((u.u === 'r' && (n.v > 30 || (afterEx && cut.head >= 20))) || (u.u === 's' && n.v > 10)) {
          var head = cut.head;
          if (head > 0) push({ t: 'q', v: head, u: null }, st, cut.at);
          var tail = numAt(s, cut.tailAt);
          return qty(tail, cut.tailAt);
        }
      }
      if (u && u.text === '셋' && s[n.end] === ' ' && !n.needUnit) { // '칠십 여덟 셋' = 70, 8, 3
        var p1 = prev(), p2 = T[T.length - 2];
        if (!(p1 && p1.t === 'q' && (p1.u === 'r' || (p1.u === null && p2 && p2.t === 'q')))) u = null;
      }
      if (n.needUnit && !u) return -1;
      if (n.needUnit && u && u.u === 'x' && !/^(?:번째|시간|바퀴|층|개월|종목|가지|박스|칸)/.test(u.text)) return -1;
      if (!u) {
        e = n.end;
        var rest = s.slice(e), pm = PART.exec(rest), nx = e < L ? s[e] : ' ';
        if (!n.digit && nx !== ' ' && !DIG.test(nx) && !pm) {
          var gl = /^(?:에|으로|로|에다가?)(?=[가-힣])/.exec(rest), n2 = numAt(s, e + (gl ? gl[0].length : 0));
          if (!(n2 && (unitAt(s, n2.end) || gl)) || (n.one && !n2)) return -1;
          if (gl) pm = gl;
        }
        if (n.digit && !pm && HAN.test(nx)) { pm = /^(?:에|으로|로|에다가?)(?=[가-힣])/.exec(rest); if (pm && !numAt(s, e + pm[0].length)) pm = null; }
        if (!n.digit && (n.one || /^하나/.test(s.slice(st))) ) { // '이', '오' 같은 한 글자는 문맥이 맞을 때만
          var pr = prev(), a2 = skipSp(s, e + (pm ? pm[0].length : 0));
          var okPrev = pr && (pr.t === 'q' || pr.t === 'ex') && !/^(?:[이가])$/.test(pm ? pm[0] : '');
          var okNext = a2 >= L || numAt(s, a2) || (aliasAt(s, a2, idx)) || FILL[s.slice(a2, wordEnd(s, a2))];
          if (s[st] === '백' || s[st] === '십' || s[st] === '천') okPrev = okPrev || !T.length || pr.t !== 'word';
          if (!okPrev || !okNext) return -1;
        }
        p = pm ? pm[0] : '';
        push({ t: 'q', v: n.v, u: null, part: p, one: n.spaced, fz: n.fuzzy }, st, e + p.length);
        return e + p.length;
      }
      e = u.end;
      var half = u.u === 'kg' ? /^\s*반(?=\s|$|에|으로|\d)/.exec(s.slice(e)) : /^\s*반(?=\s|$|동안|\d|씩)/.exec(s.slice(e));
      if (half && /^(?:kg|h|m|lb)$/.test(u.u)) { n.v += .5; e += half[0].length; }
      if (u.u === 'x' && u.text === '번째') { e += (/^\s*(?:세트|셋트)?(?:에는|에|는|은|만)?/.exec(s.slice(e)) || [''])[0].length; push({ t: 'ord', at: n.v - 1, n: 1, said: 0 }, st, e); return e; }
      if (u.u === 's') { var o = /^\s*째(?:에는|에|는|은)?/.exec(s.slice(e)); if (o) { e += o[0].length; push({ t: 'ord', at: n.v - 1, n: 1, said: 0 }, st, e); return e; } }
      var pt = PART.exec(s.slice(e)) || /^(?:에다가|에다|으로|로|에|씩)/.exec(s.slice(e));
      p = pt ? pt[0] : '';
      if (pt && !/(?![가-힣])$/.test('') && HAN.test(s[e + p.length] || '') && aliasAt(s, e, idx) && !numAt(s, e + p.length)) p = ''; // '10회이두컬', '60kg로우머신'
      push({ t: 'q', v: n.v, u: u.u, ut: u.text, part: p, sp: n.spaced, fz: n.fuzzy }, st, e + p.length);
      return e + p.length;
    }

    while (i < L) {
      if (s[i] === ' ') { i++; continue; }
      var rest = s.slice(i), m, e;
      // 쉬는 시간은 기록이 아니에요
      if ((m = /^(?:(?:\d+|[일이삼사오육칠팔구십]+|한|두|세)\s*(?:분|초)\s*(?:반\s*|삼십\s*초\s*|30\s*초\s*)?(?:정도\s*|씩\s*)?(?:휴식|쉬고|쉬었|쉬면서|쉼|쉰)[가-힣]*|(?:휴식|쉬는\s*시간)(?:은|는)?\s*(?:\d+|[일이삼사오육칠팔구십]+|한|두|세)\s*(?:분|초)(?:\s*(?:\d+|[일이삼사오육칠팔구십]+)\s*초)?[가-힣]*)/.exec(rest))) { push({ t: 'skip' }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^(?:rpe|알피이|알피E|rir|속도|경사도?|스피드|레벨|강도|심박수?)(?:는|은)?\s*(?:\d+(?:\.\d+)?|[일이삼사오육칠팔구십]+(?![가-힣]))(?:\s*(?:에서|으로|에|로|도|단계|정도))?(?![가-힣])/.exec(rest))) { push({ t: 'skip' }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^(?:1\s*rm|원\s*알엠|일\s*알엠)(?:은|는|으로)?/.exec(rest))) { push({ t: 'q', v: 1, u: 'r' }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^빈\s*(?:바벨|바|봉)(?:으로|로|에)?(?=\s|\d|$)/.exec(rest))) { push({ t: 'q', v: 20, u: 'kg', empty: 1 }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = ORD.exec(rest)) && (m[1] || m[2] || m[3] || DIG.test(rest[m[0].length] || ''))) {
        var oc = m[1] ? { 한: 1, 두: 2, 세: 3, 네: 4 }[m[1]] || +m[1] : 0;
        push({ t: 'ord', at: /^[첫처]/.test(m[0]) ? 0 : -1, n: oc || 1, said: oc, only: /만$/.test(m[3] || '') }, i, i + m[0].length); i += m[0].length; continue;
      }
      if ((m = /^(?:첫|마지막|다음|매|본|각|드[롭랍]|탑|웜업|워밍업|백오프|메인)\s*(?:번째\s*)?(?:세트|셋트)(?:에는|에|는|은|만|마다|로)?(?=\s|\d|$)/.exec(rest))) { push({ t: 'fill', ord: 1 }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^첫\s*번째(?:는|에)?/.exec(rest))) { push({ t: 'fill', ord: 1 }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^(?:무게|중량|웨이트)(?:는|은|를|을)?\s*(?=\d)/.exec(rest))) { push({ t: 'hint', r: 'k' }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^(?:횟수|반복|반복수)(?:는|은|를|을)?\s*(?=\d)/.exec(rest))) { push({ t: 'hint', r: 'r' }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^(?:세트\s?수)(?:는|은|를|을)?\s*(?=\d)/.exec(rest))) { push({ t: 'hint', r: 's' }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^(?:총|도합|합쳐서|전부|모두)\s*(?=\d|[가-힣]+\s*(?:세트|셋트))/.exec(rest))) { push({ t: 'fill', total: 1 }, i, i + m[0].length); i += m[0].length; continue; }
      if ((m = /^(?:아니다|아니아니|아니고|아니라|아니|정정)(?=\s|\d|$)/.exec(rest))) { push({ t: 'not' }, i, i + m[0].length); i += m[0].length; continue; }

      var al = aliasAt(s, i, idx), ex = null;
      var d = dateAt(s, i, today, ahead);
      if (!d && !T.some(function (x) { return x.t === 'ex' || x.t === 'q'; }) && (m = /^([이삼]?십[일이삼사오육칠팔구]?)일(?=\s|$)/.exec(rest)) && !unitAt(s, i + m[0].length)) { // '이십오일 스쿼트'
        var dn = dayOnly(kn(m[1]), today); if (dn) d = { end: i + m[0].length, date: dn };
      }
      if (d && /^\d+\//.test(d.text || '') && T.length && prev().t === 'q') d = null; // '12/10' = 횟수
      if (d && !(al && al[0].end > d.end)) { push({ t: 'date', date: d.date }, i, d.end); i = d.end; continue; }

      if (al) for (var k = 0; k < al.length && !ex; k++) {
        var b = boundary(s, al[k].end, idx, /[a-z]$/.test(al[k].key));
        if (b >= 0) ex = { id: al[k].id, end: b, nameEnd: al[k].end };
      }
      var num = numAt(s, i);
      if (ex && num && ex.nameEnd - i <= 1) ex = null;
      if (!ex && num) {
        e = qty(num, i);
        if (e >= 0) { i = e; continue; }
      }
      var we = wordEnd(s, i), word = s.slice(i, we), fz = null;
      var isFill = FILL[word] || COMMENT.test(word) && !al || BODY.test(word);
      if (!DIG.test(s[i]) && (ex || !isFill || MOD_ASK.test(word))) {
        fz = fuzzyAt(s, i, idx, ex ? ex.end : 0);
        if (ex && fz) { // 확실한 별칭보다 더 길게 맞아야 하고, 이어진 낱말이 다른 운동이면 안 돼요
          var after = skipSp(s, ex.end), a3 = aliasAt(s, after, idx), other = a3 && a3.some(function (x) { return boundary(s, x.end, idx) >= 0; });
          if (fz.id === ex.id || fz.end - ex.end < 2 || (other && fz.d > .5) || FILL[s.slice(after, wordEnd(s, after))]) fz = null;
        }
        if (fz && !ex) { // 뒤쪽에 확실한 별칭이 있으면 그 앞말은 수식어예요
          var nw = skipSp(s, we), a4 = nw < fz.end ? aliasAt(s, nw, idx) : null;
          if (a4 && fz.d > 1 && a4.some(function (x) { return boundary(s, x.end, idx) >= 0 && x.end >= fz.end - 1; })) fz = null;
        }
      }
      if (fz) { push({ t: 'ex', id: fz.id, unsure: true, fuzz: true }, i, fz.end); i = fz.end; continue; }
      if (ex) { push({ t: 'ex', id: ex.id }, i, ex.nameEnd); i = ex.end; continue; }
      if (al && al[0].key.length >= 3) { // '레그프레스신형머신' — 앞부분은 확실해요
        push({ t: 'ex', id: al[0].id, unsure: true }, i, we); i = we; continue;
      }
      // 모르는 말: 숫자가 나오기 전까지
      e = i + 1;
      while (e < L && s[e] !== ' ' && !DIG.test(s[e])) {
        e++;
      }
      word = s.slice(i, e);
      if (/^째/.test(word)) { i = e; continue; }
      if (word.length > 2 && !FILL[word]) { // '몬스터로우육십키로' 처럼 뒤에 붙은 한글 숫자+단위 떼기
        for (k = i + 2; k < e; k++) { var g = numAt(s, k), gu = g && unitAt(s, g.end); if (g && gu && gu.end <= e + 3 && /^(?:kg|lb|s)$/.test(gu.u)) { e = k; word = s.slice(i, e); break; } }
      }
      if (FILL[word] || !/[가-힣a-z0-9]/.test(word)) push({ t: 'fill', w: word }, i, e);
      else push({ t: 'word', w: word, comment: COMMENT.test(word), body: BODY.test(word) }, i, e);
      i = e;
    }
    return T;
  }

  // ───────────────────────── 단위 없는 숫자의 역할 정하기 (비용 최소 경로)
  // 역할: k 무게, r 횟수, s 세트, t 시간(초)
  function assign(Q, type, cardio) {
    var isT = type === 'time', body = type === 'bodyweight';
    var each = Q.some(function (q) { return q.role === 'r' && /씩/.test(q.part || ''); });
    var states = [{ c: 0, last: null, k: null, path: [], rr: 0, ks: false }];
    Q.forEach(function (q) {
      var cand = q.role ? [q.role] : isT ? ['t', 's', 'k'] : ['k', 'r', 's'], next = [];
      if (!q.role) {
        if (q.hint) cand = [q.hint];
        else if (/씩/.test(q.part || '')) cand = [isT ? 't' : 'r'];
        else if (/^(?:에다?가?|으?로)/.test(q.part || '') && !cardio) cand = isT ? ['k', 't'] : ['k'];
      }
      states.forEach(function (st) {
        cand.forEach(function (r) {
          var c = st.c, v = q.v, free = !q.role, p = st.last, W = r === 't' ? 'r' : r;
          if (free) {
            if (r === 'k') { if (v < 5 || (body && v <= 5)) c += 1; if (st.k && (v > st.k * 2.2 || v < st.k / 2.2)) c += 1.5; if (isT) c += cardio ? 9 : 2; }
            if (r === 'r') { if (v % 1 || v < 1) return; c += body ? (v > 100 ? 4 : v > 60 ? .5 : 0) : v > 60 ? 4 : v > 30 ? 2 : v > 20 ? .6 : 0; if (st.k && v >= st.k && !body) c += .5; }
            if (r === 's') { if (v % 1 || v < 1 || v > 10) return; c += v > 6 ? 1 : 0; if (st.rr > 1) c += 1; }
          }
          if (p === null) c += W === 'k' ? (body ? 1.8 : 0) : W === 'r' ? (body || isT ? 0 : 1) : 1.5;
          else if (p === 'k') c += W === 'k' ? (each && v > st.k ? .5 : 2) : W === 's' ? 1 : 0;
          else if (p === 'r') c += W === 's' ? .2 : W === 'r' ? .8 : body && (free || !st.ks) ? (free ? 2 : 1.2) : .3;
          else c += W === 'k' ? (free && body ? 1.2 : .1) : W === 'r' ? (free ? 1.6 : .8) : 3;
          next.push({ c: c, last: W, k: r === 'k' ? v : st.k, path: st.path.concat(r), rr: W === 'r' ? st.rr + 1 : 0, ks: st.ks || W === 'k' });
        });
      });
      next.sort(function (a, b) { return a.c - b.c; });
      states = next.length ? next.slice(0, 60) : states.map(function (st) { return { c: st.c + 5, last: 'r', k: st.k, path: st.path.concat(isT ? 't' : 'r'), rr: 1, ks: st.ks }; });
    });
    states.forEach(function (st) { if (st.last === 'k' && Q.length > 1) st.c += /^rs?k$/.test(st.path.join('')) ? .2 : 1.2; });
    states.sort(function (a, b) { return a.c - b.c; });
    return states[0].path;
  }

  function round5(v) { return Math.round(v * 2) / 2; }
  function round2(v) { return Math.round(v * 100) / 100; }

  function build(seg) {
    var e = seg.id ? DATA.byId(seg.id) : null, type = e ? e.type : 'weight', cardio = !!e && e.group === '유산소', isT = type === 'time';
    var un = !!seg.unsure || !e, gap = false, left = [], Q = [], i, q; // gap: 말하지 않은 칸 (헷갈림 un 과 따로 세요)
    // 1) 단위 → 역할
    var src = seg.q.slice(), hasRep = src.some(function (x) { return x.u === 'r'; });
    var hasTime = src.some(function (x) { return x.u === 'h' || x.u === 'm' || x.u === 'sec'; });
    for (i = 0; i < src.length; i++) {
      q = src[i];
      if (q.fz) un = true;
      if (q.u === 'x') { left.push(q.text); continue; }
      if (q.u === 'kg' || q.u === 'lb') {
        if (cardio) { left.push(q.text); continue; } // 러닝 5킬로 = 거리
        Q.push({ role: 'k', v: q.u === 'lb' ? round5(q.v * .45359237) : round2(q.v), part: q.part, empty: q.empty }); continue;
      }
      if (q.u === 'h' || q.u === 'm' || q.u === 'sec') {
        var sec = q.v * (q.u === 'h' ? 3600 : q.u === 'm' ? 60 : 1), txt = q.text, rank = { h: 3, m: 2, sec: 1 }, r0 = rank[q.u], part = q.part;
        while (src[i + 1] && rank[src[i + 1].u] < r0 && !/씩/.test(src[i].part || '')) { q = src[++i]; r0 = rank[q.u]; sec += q.v * (q.u === 'm' ? 60 : 1); txt += ' ' + q.text; part = q.part; }
        if (!isT && hasRep) { left.push(txt); continue; } // '1분에 40개'의 1분
        if (!isT && e) un = true;
        Q.push({ role: 't', v: Math.round(sec), part: part }); continue;
      }
      if (q.u === 's') { Q.push({ role: 's', v: q.v, part: q.part, total: q.total, ut: 1 }); continue; }
      if (q.u === 'r') {
        var pr = Q[Q.length - 1], asSet = false;
        if (isT && hasTime && q.v <= 20 && !(e && e.id === 'jump_rope')) asSet = true;                // 30초 3번
        else if (pr && pr.role === 'r' && q.ut === '번' && q.v <= 10 && (/씩/.test(pr.part || '') || pr.ut !== '번')) { asSet = true; if (!/씩/.test(pr.part || '')) un = true; } // 10개씩 세 번
        Q.push({ role: asSet ? 's' : 'r', v: q.v, part: q.part, ut: q.ut }); continue;
      }
      if (cardio && !hasTime && !hasRep) { // 러닝 30 → 30분으로 짐작
        un = true;
        if (Q.length && Q[Q.length - 1].role === 't') Q.push({ role: null, v: q.v, part: q.part }); else Q.push({ role: 't', v: q.v * 60, part: q.part });
        continue;
      }
      if (cardio && !hasRep && Q.length === 0) { left.push(q.text); continue; } // 러닝 8에 30분 (속도)
      if (q.v === 0 && !q.hint) { left.push(q.text); continue; }
      if (q.one) un = true;
      Q.push({ role: null, v: q.v, part: q.part, hint: q.hint });
    }
    if (seg.bodyw && !Q.some(function (x) { return x.role === 'k'; })) Q.unshift({ role: 'k', v: 0 });
    // 빈바 다음에 진짜 무게를 말하면 무게가 우선
    for (i = 0; i + 1 < Q.length; i++) if (Q[i].empty && Q[i + 1].role === 'k') Q.splice(i--, 1);
    // '1세트 60에 10개 2세트 70에 8개' → 차례 번호
    var ss = Q.filter(function (x) { return x.role === 's' && x.ut; });
    if (ss.length >= 2 && Q[0] === ss[0] && ss.every(function (x, n) { return x.v === n + 1; })) Q = Q.filter(function (x) { return ss.indexOf(x) < 0; });

    var hadBare = Q.filter(function (x) { return !x.role; }).length, bareTime = isT && !cardio && Q.some(function (x) { return !x.role; }) && !hasTime;
    if (bareTime) un = true;
    var roles = Q.length ? assign(Q, type, cardio) : [];
    Q.forEach(function (x, n) { x.r = roles[n] || x.role; if (type === 'bodyweight' && !x.role && x.r === 'k' && !/에|로/.test(x.part || '')) un = true; });

    // 2) 순서대로 세트 만들기
    var sets = [], cur = null, ks = [], group = [], count = null, singles = 0, sealed = true;
    var main = Q.filter(function (x) { return x.r !== 's'; });
    var reversed = main.length > 1 && main[0].r !== 'k' && main[main.length - 1].r === 'k';
    var ksUsed = true, kNow = null;
    function add(k, x) {
      var o = { kg: k, reps: x && x.r === 'r' ? x.v : null, sec: x && x.r === 't' ? x.v : null };
      if (k === null) { o.kg = 0; o.nokg = true; }
      sets.push(o); return o;
    }
    function flushKs() { if (!ksUsed) { ks.forEach(function (k) { for (var n = 0; n < Math.min(count || 1, 30); n++) add(k, null); }); count = null; } ksUsed = true; }
    for (i = 0; i < Q.length; i++) {
      q = Q[i];
      if (q.r === 'k') {
        if (reversed) { group.forEach(function (o) { o.kg = q.v; delete o.nokg; }); group._k = true; kNow = q.v; continue; }
        if (!ksUsed && Q[i - 1] && Q[i - 1].r === 'k') { ks.push(q.v); un = un || ks.length > 1; }
        else { flushKs(); ks = [q.v]; }
        kNow = q.v; ksUsed = false; singles = 0; continue;
      }
      if (q.r === 'r' || q.r === 't') {
        if (reversed && group._k) group = [];
        var use = !ksUsed && ks.length > 1 ? ks : [reversed ? null : kNow];
        var run = 0; // 'N세트 10개 8개 6개'
        if (count) { var j = i; while (Q[j] && (Q[j].r === 'r' || Q[j].r === 't')) { run++; j++; } }
        var rep = 1;
        if (count) {
          if (run > 1) { if (run !== count) un = true; count = null; } else rep = count;
        }
        if (rep > 30) { un = true; rep = 30; }
        cur = [];
        use.forEach(function (k) { for (var n = 0; n < rep; n++) { var o = add(k, q); cur.push(o); group.push(o); } });
        singles = rep === 1 && use.length === 1 ? singles + 1 : 0;
        sealed = rep > 1; count = null; ksUsed = true; continue;
      }
      // 세트 수
      var n1 = Math.round(q.v), allSingle = sets.length > 1 && sets.length === n1 && !sets._mul;
      var sameKg = sets.every(function (o) { return o.kg === sets[0].kg; });
      if (!(n1 >= 1)) { un = true; continue; }
      if (cur && !sealed && ksUsed) {
        if (allSingle && (q.total || i === Q.length - 1)) { if (!q.total) un = true; if (q.total || sameKg) { sealed = true; continue; } } // 이미 말한 세트의 합계
        if (q.total && sets.length > 1) { un = true; sealed = true; continue; }
        if (singles > 1 && Q[i].ut) un = true;
        var times = n1; if (times > 30) { un = true; times = 30; }
        cur.forEach(function (o) { for (var n = 1; n < times; n++) { var c = { kg: o.kg, reps: o.reps, sec: o.sec }; if (o.nokg) c.nokg = true; sets.splice(sets.indexOf(o) + 1, 0, c); group.push(c); } });
        if (times > 1) sets._mul = true;
        sealed = true; singles = 0;
      } else if (cur && sealed && ksUsed && q.total) { if (sets.length !== n1) un = true; }
      else count = n1;
    }
    flushKs();
    if (count) { // 횟수 없이 세트만 말함
      gap = true;
      for (i = 0; i < Math.min(count, 30); i++) add(kNow, null);
    }
    if (!sets.length) { gap = true; if (kNow !== null) add(kNow, null); else add(null, null); }

    // 3) 검사
    var gaps = {};
    if (hadBare >= 4 && roles.join('').indexOf('rr') >= 0) un = true;
    var out = sets.map(function (o) {
      var r = o.reps, t = o.sec, k = o.kg;
      if (o.nokg && type === 'weight') gap = gaps.kg = true;
      if (r !== null && (r % 1 || r < 1)) { un = true; r = r >= 1 ? Math.floor(r) : null; }
      if (isT ? t === null : r === null && t === null) gap = gaps[isT ? 'sec' : 'reps'] = true;
      if (r > 100 || k > 500 || (r > 50 && k > 0) || t > 14400 || t === 0) un = true;
      if (k > 0 && k < 1) un = true;
      if (e && e.assist && k > 0) k = -k;
      return { kg: k, reps: r, sec: t };
    });
    if (out.length > 20) un = true;
    return { sets: out, unsure: un || gap, doubt: un, gaps: gaps, setSaid: out.length > 1 || Q.some(function (x) { return x.r === 's'; }), left: left, mult: Q.some(function (x) { return x.r === 's' && x.v > 1; }), saidK: Q.some(function (x) { return x.r === 'k'; }) };
  }

  // 세트 수를 말한 뒤 그중 몇 세트만 다르게 말한 것까지: '60에 10개 4세트 마지막은 6개' = 10 10 10 6
  function buildAll(seg) {
    if (!seg.ov) return build(seg);
    var b = build(seg), whole = function () { return build(Object.assign({}, seg, { q: seg.all })); };
    if (!b.mult || b.sets.length < 2) return whole();
    var L = b.sets.length, plan = [], i;
    for (i = 0; i < seg.ov.length; i++) {
      var o = seg.ov[i], q = o.q.slice(), r0 = b.sets[0].reps, at = o.at < 0 ? L - o.n : o.at; if (!q.length) { if (o.said) return whole(); continue; }
      if (at < 0 || at + o.n > L) return whole();
      if (q.length === 1 && !q[0].u && !q[0].hint) q[0] = Object.assign({}, q[0], { hint: q[0].v <= 30 && !/^(?:에|으?로)/.test(q[0].part || '') && (r0 === null || q[0].v <= 2 * r0) ? 'r' : 'k' }); // '마지막은 6'
      var x = build(Object.assign({}, seg, { q: q, bodyw: false, unsure: false })); if (x.sets.length !== 1 && x.sets.length !== o.n) return whole();
      plan.push({ at: at, n: o.n, x: x });
    }
    plan.forEach(function (p) {
      for (var k = 0; k < p.n; k++) { var t = b.sets[p.at + k], f = p.x.sets[k] || p.x.sets[0]; if (p.x.saidK) t.kg = f.kg; if (f.reps !== null || f.sec !== null) { t.reps = f.reps; t.sec = f.sec; } }
      b.doubt = b.doubt || p.x.doubt; b.left = b.left.concat(p.x.left);
    });
    ['reps', 'sec'].forEach(function (k) { if (b.gaps[k] && b.sets.every(function (x) { return x.reps !== null || x.sec !== null; })) delete b.gaps[k]; });
    b.unsure = b.doubt || !!Object.keys(b.gaps).length; return b;
  }

  // ───────────────────────── 본체
  function stripName(w) { return w.length > 2 ? w.replace(/(?:으로|에서|은|는|을|를|에)$/, '') : w; }

  // '가슴 루틴 불러와', '하체 하는 날 루틴 시작하자', '루틴 불러와 줘'. 문장 전체가 이 말일 때만 알아들어요
  var ROUTINE = /^\s*(.*?)\s*루틴\s*(?:을|를|으로|좀)?\s*(?:좀\s*)?(?:불러\s*(?:와|오기|오자|줘|봐)?|가져\s*와|꺼내|열어|시작(?:해|하자|할게|할래)?|켜)\s*(?:줘|줄래|주세요|줘요|요|봐)?\s*[.!?]*\s*$/;
  var ROUTINE_PRE = /^(?:(?:오늘은|오늘|자|음|그럼|이제|내|저장한|만들어\s*둔)(?=\s|$)\s*)+/;
  // 만들어 둔 루틴 이름을 그대로 부르면 '루틴'이라는 말이 없어도 알아들어요. '가슴 하는 날 불러와', '가슴 불러와'
  var CALL = /\s*(?:좀\s*)?(?:불러\s*(?:와|오기|오자|줘|봐)|가져\s*와|꺼내|열어|시작(?:해|하자|할게|할래)?)\s*(?:줘|줄래|주세요|줘요|요|봐)?\s*[.!?]*\s*$/;
  function ownRoutine(text, names) {
    var t = String(text || '').replace(ROUTINE_PRE, ''), m = CALL.exec(t); if (!m || !m.index || !names || !names.length) return null;
    function k(x) { return String(x).toLowerCase().replace(/[\s.,!?]+/g, '').replace(/다리/g, '하체').replace(/엉덩이|힙/g, '둔근').replace(/코어/g, '복근'); } // 옛 부위 말로 불러도 같아요
    var full = k(t.slice(0, m.index)), said = full.replace(/(?:을|를|으로|로)$/, ''), i, bare = function (x) { return k(x).replace(/루틴$/, ''); }, core = function (x) { return bare(x).replace(/(?:하는)?날$/, ''); };
    if (!said) return null;
    for (i = 0; i < names.length; i++) if (k(names[i]) === said || k(names[i]) === full) return names[i];
    for (i = 0; i < names.length; i++) if (bare(names[i]) && bare(names[i]) === bare(said)) return names[i];
    var c = names.filter(function (n) { return core(n) && core(n) === core(said); }); return c.length === 1 ? c[0] : null;
  }
  /* 루틴 이름만 말해도: 받아쓰기마다 다르게 적는 것(띄어쓰기, 숫자, 영어, 조사, '할게', '시작')을 한 모양으로 맞춰 견줘요.
     routineAt(들은 말, 이름들) → null | {at:[몇째 이름], loose, said:'루틴'이라고 했는지}. 문장에 다른 말이 남으면 null */
  var ABC = '에이 비 시 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 제트'.split(' '), EN = { day: '데이', push: '푸시', pull: '풀', leg: '레그', legs: '레그', upper: '어퍼', lower: '로어', full: '풀', body: '바디', chest: '체스트', back: '백', arm: '암', routine: '루틴' };
  var R_PRE = /^(?:(?:오늘은|오늘|자|음|어|아|그럼|이제|내|저장한|만들어\s*둔)\s+)+/, R_END = [/루틴$/, /(?:으로|로|을|를|은|는|이요|요|이야|야|이에요|예요|이다|입니다|좀)$/, /(?:해|하자|할게요?|할께요?|할래요?|할거야|할거예요|해줘요?|해주세요|가자|부탁해요?)$/, /시작(?:해|하자|할게|할래|할게요|해줘|해주세요)?$/, /(?:불러|꺼내|가져|넣어|추가해?|열어|켜)(?:와|오자|봐)?(?:줘|주세요|줘요|요)?$/];
  var R_PART = /상하체|상체|하체|전신|가슴|어깨|이두|삼두|전완|복근|둔근|허벅지|종아리|승모|유산소|스트레칭|푸시|레그|상부|하부|오전|오후|아침|저녁|[월화수목금토일]요일|[등팔풀윗밑앞뒤옆안못위]|아래|아랫|중간/g;
  function rNum(d) { var n = +d, o = ''; if (d.length > 4) return d.split('').map(function (c) { return '영일이삼사오육칠팔구'[+c]; }).join(''); if (!n) return '영'; ['천', '백', '십', ''].forEach(function (u, i) { var q = Math.floor(n / [1000, 100, 10, 1][i]) % 10; if (q) o += (q > 1 || !u ? ' 일이삼사오육칠팔구'[q] : '') + u; }); return o; }
  function rRaw(x) { return String(x || '').normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎ×*\s]+/g, ' '); }
  function rKey(x) {
    return x.replace(/(\d)\s*(?:[x×*]|by|바이|곱하기)\s*(?=\d)/g, '$1바이').replace(/[a-z]+/g, function (w) { return EN[w] || w; }).replace(/[\s×*]+/g, '')
      .replace(/데이(원|투|쓰리)/g, function (m, a) { return '데이' + { 원: '일', 투: '이', 쓰리: '삼' }[a]; }).replace(/\d+/g, rNum).replace(/[a-z]/g, function (c) { return ABC[c.charCodeAt(0) - 97]; })
      .replace(/푸쉬/g, '푸시').replace(/씨/g, '시').replace(/다리/g, '하체').replace(/엉덩이|힙/g, '둔근').replace(/코어/g, '복근');
  }
  // 한 글자만 잘못 들은 것인지. 숫자나 부위가 다르면 다른 루틴이에요
  function rNear(a, b) {
    if (a === b || Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, pa = a.match(R_PART) || [], pb = b.match(R_PART) || [], num = /[영공일이삼사오육칠팔구십백비시디지피티]/;
    while (i < a.length && a[i] === b[i]) i++; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    var x = a.slice(i, a.length - j), y = b.slice(i, b.length - j); if (x.length > 1 || y.length > 1 || num.test(x) || num.test(y)) return false;
    if (!x || !y) return i > 0 && j > 0 && pa.join() === pb.join();
    if (pa.some(function (w) { return pb.indexOf(w) < 0; })) return false;
    var p = x.charCodeAt(0) - 44032, q = y.charCodeAt(0) - 44032; if (p < 0 || q < 0) return false;
    return (Math.floor(p / 588) !== Math.floor(q / 588)) + (Math.floor(p % 588 / 28) !== Math.floor(q % 588 / 28)) + (p % 28 !== q % 28) <= 2;
  }
  function routineAt(text, names) {
    var t = rRaw(text).trim(), V = [], said = false; if (!t || t.length > 60 || !names || !names.length) return null;
    (function add(x, r, n) { var s = x.replace(/\s+/g, ''); if (!s || V.some(function (v) { return v.s === s && v.r === r; })) return; V.push({ s: s, k: rKey(x), r: r }); if (n < 5) R_END.forEach(function (e, i) { var y = s.replace(e, ''); if (y && y !== s) add(x.replace(new RegExp(s.slice(y.length).split('').join('\\s*') + '\\s*$'), ''), r || !i, n + 1); }); })(t, false, 0);
    var u = t.replace(R_PRE, ''); if (u !== t && u) { var w = routineAt(u, names); }
    V.sort(function (a, b) { return b.s.length - a.s.length; }); said = V.some(function (v) { return v.r; });
    var N = names.map(function (n) { var x = rRaw(n), k = rKey(x), b = k.replace(/루틴$/, ''); return { s: x.replace(/\s+/g, ''), k: k, b: b, c: b.replace(/(?:하는)?(?:날|데이)$/, '') }; });
    function core(v) { return v.k.replace(/루틴$/, '').replace(/(?:하는)?(?:날|데이)$/, ''); } function day(v) { return v.r || /(?:날|데이)$/.test(v.k); }
    var T = [function (v, n) { return n.s === v.s; }, function (v, n) { return n.k === v.k; }, function (v, n) { return n.b && n.b === v.k; }, function (v, n) { return day(v) && n.c && n.c === core(v); }, function (v, n) { return day(v) && v.k.length > 1 && n.b.indexOf(v.k) === 0; }, function (v, n) { return rNear(v.k, n.k) || rNear(v.k, n.b); }];
    for (var i = 0; i < T.length; i++) {
      if (w && !w.loose && i > 2 || w && w.tier <= i) return w;
      for (var j = 0; j < V.length; j++) { var at = []; N.forEach(function (n, a) { if (n.s && (V[j].r || !/^\d+$/.test(n.s)) && T[i](V[j], n)) at.push(a); }); if (at.length) return { at: at, loose: i > 2, said: said, tier: i }; }
    }
    return w || null;
  }
  function parse(text, ctx) {
    ctx = ctx || {};
    var today = ctx.today || localToday(), idx = getIndex(), command = null;
    var raw = clean(labels(perSet(clean(text)))), s, bare = false;
    var own = ownRoutine(text, ctx.routines); if (own) return { items: [], leftovers: '', command: 'routine', name: own };
    var rt = ROUTINE.exec(raw); if (rt && (rt[1] || '').length <= 24 && !/[,，]|(?:kg|킬로|세트|회)/.test(rt[1] || '')) return { items: [], leftovers: '', command: 'routine', name: (rt[1] || '').replace(ROUTINE_PRE, '').trim() };
    var us = UNDOS1.exec(raw) || (bare = !!UNDOS2.exec(raw), UNDOS2.exec(raw)), count = null, um;
    if (us) { command = 'undoSet'; count = us[1] ? UN[us[1]] || Math.max(1, +us[1]) : 1; raw = raw.slice(0, us.index) + ' ' + raw.slice(us.index + us[0].length); if (!raw.trim()) return { items: [], leftovers: '', command: command, count: count, bare: bare }; }
    else if (UNDO2.test(raw)) return { items: [], leftovers: '', command: 'undo', bare: true };
    else if ((um = UNDO0.exec(raw) && !UNDO1.exec(raw) ? UNDO0.exec(raw) : UNDO1.exec(raw))) { command = 'undo'; raw = raw.slice(0, um.index) + ' ' + raw.slice(um.index + um[0].length); }
    s = canon(lower(raw));
    var T = tokenize(s, raw, today, idx, ctx.ahead), segs = [], left = [], cur = null, date = null, firstDate = null, dateBad = false;
    var pend = [], mods = [], i, t, hint = null, total = false, bodyw = false, neg = false, ov = null;

    function open(o) { ov = null; cur = { id: o.id, raw: o.raw, q: [], date: date, unsure: o.unsure, fuzz: o.fuzz, lead: o.lead }; segs.push(cur); if (dateBad) cur.unsure = cur.odd = true; if (bodyw) { cur.bodyw = true; bodyw = false; } }
    function dumpPend() { pend.forEach(function (w) { left.push(w.text); }); pend = []; }

    for (i = 0; i < T.length; i++) {
      t = T[i];
      if (t.t === 'ord') { // 그 세트만 다르게. 정말 그런지는 세트를 다 만든 뒤에 봐요 (buildAll)
        dumpPend(); var cnt = t.said ? { t: 'q', v: t.said, u: 's', ut: '세트', text: t.text } : null;
        if (cur) { cur.all = cur.all || cur.q.slice(); cur.ov = cur.ov || []; cur.ov.push(ov = { at: t.at, n: t.n, said: t.said, only: t.only, q: [], reps: 0 }); if (cnt) cur.all.push(cnt); }
        else if (cnt) T.splice(i + 1, 0, cnt);
        continue;
      }
      if (t.t === 'fill') {
        if (ov && /^나머지/.test(t.w || '')) ov = null;
        if (t.total || /^(?:총|도합|합쳐서|전부|모두)$/.test(t.w || '')) total = true;
        if (/^(?:맨몸|맨몸으로)$/.test(t.w || '')) bodyw = true;
        if (/^(?:보조|어시스트|어시|밴드|도움)$/.test(t.w || '')) left.push(t.text);
        continue;
      }
      if (t.t === 'skip') { left.push(t.text); continue; }
      if (t.t === 'hint') { hint = t.r; continue; }
      if (t.t === 'not') { neg = true; continue; }
      if (t.t === 'date') {
        dumpPend();
        if (t.date === false) { left.push(t.text); dateBad = true; segs.forEach(function () {}); }
        else { date = t.date; dateBad = false; if (firstDate === null) firstDate = { date: t.date, at: segs.length }; }
        cur = null; ov = null; neg = false; continue;
      }
      if (t.t === 'word') {
        if (/^맨몸(?:으로|에|은)?$/.test(t.w)) { if (cur && !cur.q.length) cur.bodyw = true; else bodyw = true; continue; }
        pend.push(t); continue;
      }
      if (t.t === 'ex') {
        var ask = false, pre = [];
        while (pend.length && (MOD_ASK.test(pend[pend.length - 1].w) || MOD_SAFE.test(pend[pend.length - 1].w))) { var w = pend.pop(); if (MOD_ASK.test(w.w)) ask = true; pre.unshift(w.text); }
        // 숫자를 이미 받은 운동 뒤의 모르는 말은 그냥 남겨 둬요
        dumpPend();
        if (neg && cur && !cur.q.length) segs.pop();
        neg = false;
        open({ id: t.id, raw: pre.concat(t.text).join(' '), unsure: t.unsure || ask, fuzz: t.fuzz && !ask });
        hint = null; continue;
      }
      // 숫자
      if (pend.length) {
        var last = pend[pend.length - 1];
        if (cur && !cur.q.length && !cur.lead) { // '벤치 스트릭트하게 60'
          if (pend.some(function (w) { return !w.comment && !w.body && !MOD_SAFE.test(w.w); })) cur.unsure = cur.odd = true;
          dumpPend();
        } else if (last.comment) dumpPend();
        else {
          var name = [];
          while (pend.length && !pend[pend.length - 1].comment) name.unshift(pend.pop());
          if (name.length > 1 && name[0].body) left.push(name.shift().text);
          dumpPend();
          var nm = name.map(function (w) { return w.text; }).join(' ');
          open({ id: null, raw: stripName(nm), unsure: true });
        }
      }
      if (!cur) open({ id: ctx.lastEx && DATA.byId(ctx.lastEx) ? ctx.lastEx : null, raw: '', lead: true });
      if (neg) { // '60 아니 70킬로'
        var nq = ov && ov.q.length ? ov.q : cur.q;
        for (var z = nq.length - 1; z >= 0; z--) if (nq[z].u === t.u || !t.u || !nq[z].u) { if (cur.all) cur.all = cur.all.filter(function (y) { return y !== nq[z]; }); if (nq === (ov && ov.q) && nq[z].u !== 'kg') ov.reps = Math.max(0, ov.reps - 1); nq.splice(z, 1); cur.unsure = cur.odd = true; break; }
        neg = false;
      }
      if (bodyw && !cur.q.length) { cur.bodyw = true; bodyw = false; }
      t.hint = hint; hint = null; t.total = total; total = false;
      if (cur.all) cur.all.push(t);
      if (ov) {
        var main = build(cur), full = ov.reps >= ov.n, many = t.u === 's' && t.v > 1;
        if (many && !main.mult) { ov = null; } // '10개 마지막은 6개 총 4세트'
        else if (full && t.u !== 's' && (main.mult ? !!cur.id : ov.only)) { // 그 세트 말이 끝나고 다음 무리가 시작됨
          if (main.mult) { cur.all.pop(); open({ id: cur.id, raw: '' }); } else ov = null;
        }
      }
      if (ov) { ov.q.push(t); if (!/^(?:kg|lb|s|x)$/.test(t.u || '') && !(t.u === null && /^(?:에|으?로)/.test(t.part || '')) && t.hint !== 'k') ov.reps++; }
      else cur.q.push(t);
    }
    dumpPend();
    segs.forEach(function (g) { if (g.ov && !g.q.length) { g.q = g.all; delete g.ov; } });

    // '60킬로로 10회 벤치' — 숫자를 먼저 말하고 운동을 나중에 말함
    var n = segs.length;
    if (n > 1 && segs[0].lead && segs[0].q.length && segs[n - 1].id && !segs[n - 1].q.length) {
      for (i = n - 1; i > 0; i--) { segs[i].q = segs[i - 1].q; if (n > 2) segs[i].unsure = true; }
      if (segs[1].date === null) segs[1].date = segs[0].date;
      segs.shift();
    }
    // '빈바로 벤치 20개', '60킬로 벤치 10개' — 무게만 먼저 말함
    n = segs.length;
    if (n > 1 && segs[0].lead && segs[1].id && segs[0].q.length === 1 && segs[1].q.length && /^(?:kg|lb|s)$/.test(segs[0].q[0].u) && !segs[1].q.some(function (x) { return x.u === segs[0].q[0].u || (x.u === 'kg' && segs[0].q[0].u === 'lb'); })) {
      segs[1].q.unshift(segs[0].q[0]); segs[1].date = segs[1].date || segs[0].date; segs.shift();
    }
    // 끝에 말한 날짜는 전체에 적용
    if (firstDate && firstDate.at === segs.length) segs.forEach(function (g) { g.date = firstDate.date; });

    // 같은 운동을 이어 말하면 합치기
    var merged = [];
    segs.forEach(function (g) {
      var p = merged[merged.length - 1];
      g.said = !!g.date; g.date = g.date || today; // 날짜를 말했는지
      if (g.id && !g.q.length && !g.bodyw && segs.some(function (o) { return o !== g && o.id === g.id && o.q.length && (o.date || today) === g.date; })) return;
      if (p && g.id && p.id === g.id && p.date === g.date) { p.parts.push(g); p.said = p.said || g.said; return; }
      merged.push({ id: g.id, raw: g.raw, date: g.date, said: g.said, parts: [g] });
    });

    var items = merged.map(function (g) {
      var sets = [], un = false, dbt = false, gaps = {}, ss = false, fuzz = false, rest = false;
      g.parts.forEach(function (p) {
        var b = buildAll(p);
        sets = sets.concat(b.sets); un = un || b.unsure; dbt = dbt || b.doubt; if (p.fuzz) { fuzz = true; rest = rest || buildAll(Object.assign({}, p, { unsure: !!p.odd })).doubt; } else rest = rest || b.doubt; ss = ss || b.setSaid; for (var gk in b.gaps) gaps[gk] = true; left = left.concat(b.left);
      });
      if (g.date > today && !ctx.ahead || /(?:^|\s)(?:내일|모레)/.test(raw)) un = dbt = rest = true;
      return { ex: g.id, rawName: g.raw || (g.id ? DATA.byId(g.id).name : ''), sets: sets, date: g.date, dateSaid: g.said, unsure: un,
        doubt: dbt, nameOnly: fuzz && !rest, gaps: gaps, setSaid: ss || sets.length > 1, named: !!g.raw }; // listen.js가 써요: 헷갈림 / 안 말한 칸 / 세트 수를 말했는지 / 운동 이름을 말했는지
    });

    // '벤치 마지막 세트 지워줘' — 그 운동의 마지막 세트
    if (command === 'undoSet' && items.length === 1 && items[0].ex && items[0].sets.every(function (x) { return x.reps === null && x.sec === null && !x.kg; })) {
      return { items: [], leftovers: left.filter(Boolean).join(' '), command: command, count: count, ex: items[0].ex };
    }
    // '벤치 취소해줘'
    if (!command && new RegExp(CANCEL).test(s) && items.every(function (it) { return it.ex && it.sets.every(function (x) { return x.reps === null && x.sec === null && !x.kg; }); }) && (!items.length || (items.length === 1 && items[0].ex === ctx.lastEx))) {
      return { items: [], leftovers: '', command: 'undo', bare: true };
    }
    var out = { items: items, leftovers: left.filter(Boolean).join(' '), command: command };
    if (count !== null) out.count = count;
    return out;
  }

  // ───────────────────────── listen.js가 쓰는 도구
  // 글 전체가 숫자 하나일 때만 그 값
  function number(text) {
    var t = clean(text).trim(), n = t && numAt(t, 0);
    return n && n.end === t.length ? n.v : null;
  }
  // 소리가 가까운 운동 n개. [{id, d}] d는 0(같음)~1(전혀 다름)
  var nearMemo = Object.create(null), nearVer = -1;
  function near(name, n) {
    var idx = getIndex(), k = key(name), j = jamo(k), by = {}, out = [];
    if (nearVer !== indexVer) { nearMemo = Object.create(null); nearVer = indexVer; }
    if (!nearMemo[k]) {
      idx.list.forEach(function (a) {
        if (a.off) return;
        var L = Math.max(j.length, a.j.length), d = dist(j, a.j, Math.floor(L * .75)) / L;
        if (d < .72 && (!(a.id in by) || d < by[a.id])) by[a.id] = d;
      });
      for (var id in by) out.push({ id: id, d: by[id] });
      nearMemo[k] = out.sort(function (a, b) { return a.d - b.d; }).slice(0, 6);
    }
    return nearMemo[k].slice(0, n || 3);
  }
  // 이 말이 다른 운동 이름의 앞부분이기도 한지 ('인클라인' → '인클라인 덤벨프레스'). 말하는 중에만 써요
  function opens(name, id) {
    var k = key(name); return getIndex().list.some(function (a) { return a.id !== id && a.k.length > k.length && a.k.indexOf(k) === 0; });
  }

  // 말하는 중인 이름의 앞부분으로 짐작: 가장 짧은 별칭의 운동 ('벤치프' → 벤치프레스)
  function guess(name) {
    var k = key(name), b = null; if (k.length < 2) return null;
    (getIndex().first[k[0]] || []).forEach(function (a) { if (a.indexOf(k) === 0 && !DATA.byId(index.map[a]).off && (!b || a.length < b.length)) b = a; });
    return b && index.map[b];
  }
  // 별칭과 똑같은 이름이면 그 운동 id
  function known(name) { return getIndex().map[key(name)] || null; }
  var api = { routineAt: routineAt, labels: labels, perSet: perSet, labelEnd: labelEnd, cancelled: cancelled, parse: parse, number: number, known: known, guess: guess, near: near, opens: opens, jamo: jamo, dist: dist };
  root.GymParser = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
