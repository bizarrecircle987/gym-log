/* 루틴 짜기 시험판의 화면 */
(function () {
'use strict';
var C = window.GymCoach, KEY = 'coachboard.v1';
function $(id) { return document.getElementById(id); }
function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function ago(n) { var d = new Date(); d.setDate(d.getDate() - n); return ymd(d); }
/* 연습용 기록: [며칠 전, 운동, kg, 횟수, 세트] */
var REC = [];
[[2,'lat_pulldown',55,10,4],[2,'seated_cable_row',50,10,3],[2,'barbell_curl',30,10,3],[2,'hammer_curl',12,12,3],
 [4,'squat',90,8,4],[4,'rdl',80,10,3],[4,'leg_press',160,10,3],[4,'leg_curl',40,12,3],
 [6,'bench_press',70,8,4],[6,'incline_bench_press',55,10,3],[6,'db_shoulder_press',20,8,3],[6,'lateral_raise',8,15,3],[6,'cable_pushdown',25,12,3],[6,'cable_fly',15,12,3],
 [9,'barbell_row',60,8,4],[9,'deadlift',110,5,3],[11,'chest_press',55,10,3],[11,'incline_db_press',24,10,3]
].forEach(function (x) { for (var i = 0; i < x[4]; i++) REC.push({ date: ago(x[0]), ex: x[1], kg: x[2], reps: x[3], sec: null }); });

var R = null, last = null, odd = [];
try { odd = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
var EQKO = C.EQKO, pending = '', spoken = null; // pending 되물은 말 · spoken 말로 들은 문장과 그 전의 루틴 (고쳐 쓰면 거기서 다시)
function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }

/* 고른 운동: {equip:'cable'} → '케이블 운동' */
function picked(g) {
  var name = g.ex && window.GymData.byId(g.ex).name; if (name) return name; if (g.all) return '전부'; if (g.nth) return g.nth === 'new' ? '방금 넣은 것' : g.nth === 'next' ? '다음 운동' : g.nth === -1 ? '마지막 운동' : g.nth < 0 ? '뒤에서 ' + -g.nth + '번째' : g.nth + '번째 운동';
  return [g.parts && g.parts.join('·'), g.muscle && C.TAG[g.muscle].ko, g.equip && EQKO[g.equip], g.comp === undefined ? '' : g.comp ? '복합' : '단관절', g.move && C.MOVE[g.move][0]].filter(Boolean).join(' ') + ' 운동';
}
/* 알아들은 것: 부위, 위주, 시간, 기구 */
function heard(q, r) {
  var o = [], sel = (q.sel || []).concat(q.kind || []), parts = sel.length ? [] : q.intent === 'make' ? r.parts : q.parts, out = (q.avoid || []).map(function (a) { return a.part || a.joint || (a.muscle && C.TAG[a.muscle].ko) || (a.equipment && EQKO[a.equipment]) || (a.exercise && window.GymData.byId(a.exercise).name); }).filter(Boolean);
  if (sel.length) { o.push('고른 것 ' + sel.map(picked).join(', ')); out = []; }
  if (q.spare && q.spare.length) o.push('그대로 ' + q.spare.map(picked).join(', '));
  if (parts.length) o.push('부위 ' + uniq(parts).join('·'));
  var foc = uniq((q.focus || []).map(function (f) { return f.muscle ? C.TAG[f.muscle].ko : f.part; })); if (foc.length) o.push('위주 ' + foc.join('·'));
  if (out.length) o.push('빼기 ' + uniq(out).join('·'));
  var min = q.minutes || q.by; if (min) o.push('시간 ' + min + '분');
  var eq = (q.equipment || []).concat(sel.length ? [] : q.busy || [], q.to && q.to.equipment || []); if (eq.length) o.push('기구 ' + uniq(eq).map(function (e) { return EQKO[e]; }).join('·'));
  return (o.length ? '알아들은 것: ' + o.join(' / ') : '') + (q.then ? (o.length ? ' · 이어서 ' : '') + heard(q.then, r).replace('알아들은 것: ', '') : '');
}
function detail(i) { return i.slot === 'cardio' ? Math.round(i.sec / 60) + '분' : i.sets + '세트 × ' + (i.reps ? i.reps.join('~') + '회' : i.sec + '초'); }
function weight(i) { if (i.slot === 'cardio' || (i.sec && !i.kg)) return ''; if (i.kg === 0) return '맨몸'; return i.kg == null ? '처음' : i.kg + 'kg'; }
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

function draw(changed) {
  $('out').hidden = !R; if (!R) return;
  $('title').textContent = R.title; $('sum').textContent = R.minutes + '분 · ' + R.sets + '세트 · 운동 ' + R.items.length + '개';
  $('undo').hidden = !R.prev; $('notes').textContent = R.notes.join(' · ');
  var ul = $('rows'); ul.textContent = '';
  R.items.forEach(function (i) {
    var li = el('li'), nm = el('div', 'nm'), pips = el('div', 'pips'), kg = el('div', 'kg'), w = weight(i);
    nm.append(el('b', '', i.name), el('span', '', detail(i)));
    if (i.slot !== 'cardio') for (var k = 0; k < i.sets; k++) pips.append(el('i'));
    pips.setAttribute('aria-hidden', 'true');
    if (/kg$/.test(w)) kg.append(el('span', 'n', w.slice(0, -2)), el('small', '', 'kg')); else kg.append(el('span', 'w', w));
    li.append(nm, pips, kg); ul.append(li);
    if (changed && changed.indexOf(i.ex) >= 0) { li.className = 'lit'; setTimeout(function () { li.className = ''; }, 2200); }
  });
}
function ask(text, sentence) {
  var a = $('ask'); a.hidden = !text; a.textContent = '';
  if (text) { a.append(el('small', '', '“' + sentence + '”'), document.createTextNode(text)); last = { say: sentence, answer: text }; }
}
function result() { // 지금 화면을 글로
  return R ? R.title + ' · ' + R.minutes + '분 · ' + R.sets + '세트\n' + R.items.map(function (i) { return '- ' + i.name + ' ' + detail(i) + (weight(i) ? ' ' + weight(i) : ''); }).join('\n') : '(루틴 없음)';
}
function ok(q, r, say, did) {
  R = r; ask('', say); $('did').textContent = '“' + say + '”' + (did ? ' → ' + did : ''); $('heard').textContent = heard(q, r);
  last = { say: say, answer: did || '' }; draw(r.changed);
}
function run(say) {
  say = say.trim(); if (!say) return;
  var today = ymd(new Date()), ctx = { today: today, routines: [], routine: R }, before = pending, q = C.answer(before, say, ctx) || C.understand(say, ctx);
  pending = ''; $('odd').textContent = '이상해요';
  if (!q) { pending = say; return fail(C.question(say, ctx), say); }
  if (!q.sure && q.unused) return fail('“' + q.unused + '”은 못 알아들었어요. 다시 말해 줄래요?', say);
  if (q.intent === 'load' || q.intent === 'again') return fail('시험판에는 저장한 루틴이 없어요. 새로 짤까요?', say);
  var z = C.next(R, q, REC, today);
  if (q.intent === 'make') { if (!z.items.length) return fail(z.notes[0] || '어느 부위를 할까요?', say); z.changed = z.changed || []; return ok(q, z, say, ''); }
  if (!z.ok) return fail(z.did, say);
  ok(q, z, say, z.did);
}
function fail(text, say) { ask(text, say); if (R) $('odd').textContent = '이상해요'; else addOddButton(); }
function addOddButton() { var b = el('button', '', '이상해요'); b.type = 'button'; b.id = 'odd2'; b.style.cssText = 'display:block;margin-top:8px;color:var(--soft);font-size:15px'; b.onclick = function () { keep(b); }; $('ask').append(b); }

function keep(btn) {
  if (!last) return;
  var t = '말: ' + last.say + (last.answer ? '\n대답: ' + last.answer : '') + '\n' + result();
  if (odd.indexOf(t) < 0) odd.push(t);
  save(); list(); btn.textContent = '담았어요 (' + odd.length + ')';
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(odd)); } catch (e) {} }
function list() {
  $('box').hidden = !odd.length; $('cnt').textContent = odd.length + '개'; $('raw').hidden = true; $('copy').textContent = '복사';
  var ul = $('list'); ul.textContent = ''; odd.forEach(function (t) { ul.append(el('li', '', t)); });
}
function copy() {
  var text = odd.map(function (t, i) { return (i + 1) + ') ' + t; }).join('\n\n'), raw = $('raw');
  function done() { $('copy').textContent = '복사했어요'; }
  function old() {
    raw.value = text; raw.hidden = false; raw.focus(); raw.select(); var yes = false; try { yes = document.execCommand('copy'); } catch (e) {}
    if (yes) { raw.hidden = true; done(); } else $('copy').textContent = '아래 글을 길게 눌러 복사하세요';
  }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
}

// 적기. 말로 들은 문장을 고쳤으면 그 말을 하기 전으로 돌아가서 다시 해요
function submit() {
  var v = $('say').value.trim(); if (!v) { $('say').focus(); return; } mic.drop();
  if (spoken && v !== spoken.say) { R = spoken.from; pending = spoken.pending; draw(); }
  if (!spoken || v !== spoken.say) { spoken = null; $('say').value = ''; $('say').blur(); run(v); } else $('say').blur();
  tidy();
}
function tidy() { var t = $('say').value.trim(); $('go').hidden = mic.ready && (!t || mic.on || !!spoken && t === spoken.say); $('go').textContent = spoken ? '고친 말로 다시' : '짜기'; } // 마이크가 있으면 적은 글이 있을 때만
var mic = window.BoardMic($('mic'), $('micmsg'), {
  start: function () { spoken = null; $('say').value = ''; },
  hear: function (t) { $('say').value = t; },
  done: function (list) { // 첫 번째로 들린 말을 못 알아들으면 비슷하게 들린 다른 말도 봐요
    var ctx = { today: ymd(new Date()), routines: [], routine: R }, good = list.filter(function (t) { var q = C.understand(t, ctx) || C.answer(pending, t, ctx); return q && (q.sure || !q.unused); })[0] || list[0];
    $('say').value = good; spoken = { say: good, from: R, pending: pending }; run(good);
  },
  paint: function () { tidy(); }
});
$('go').onclick = submit;
$('say').addEventListener('input', function () { mic.drop(); if (!$('say').value.trim()) spoken = null; tidy(); });
$('say').addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit(); } });
$('undo').onclick = function () { mic.drop(); spoken = null; $('say').value = ''; run('원래대로'); tidy(); };
$('odd').onclick = function () { keep($('odd')); };
$('copy').onclick = copy;
var armed = 0;
$('clear').onclick = function () { var b = $('clear'); if (!armed) { b.textContent = '정말 지울까요?'; armed = setTimeout(function () { armed = 0; b.textContent = '모두 지우기'; }, 3000); return; } clearTimeout(armed); armed = 0; b.textContent = '모두 지우기'; odd = []; save(); list(); };
['윗가슴 위주 푸쉬 루틴 짜줘', '풀데이 루틴 짜줘', '케이블 운동 대체해줘', '벤치 자리 없어', '어깨 빼줘', '이십 분밖에 없어'].forEach(function (s) {
  var b = el('button', '', s); b.type = 'button'; b.onclick = function () { mic.drop(); spoken = null; $('say').value = ''; run(s); tidy(); window.scrollTo(0, 0); }; $('eg').append(b);
});
list(); tidy();
})();
