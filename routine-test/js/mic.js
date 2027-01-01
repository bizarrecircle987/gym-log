/* 말하기. 인식기를 다루는 법은 앱(site/js/app.js의 mic)과 같아요: ko-KR, 말하는 동안 보여 주기, 다시 누르면 그만.
   BoardMic(버튼, 글, {start, hear(들린 말), done([들린 말, 비슷한 말…]), paint}) → {ready, on, drop}. 쓸 수 없는 곳(허락 없는 틀 안 등)에서는 버튼을 숨겨요 */
window.BoardMic = function (btn, msg, on) {
  'use strict';
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition, and = /Android/i.test(navigator.userAgent), framed = true, rec = null, got = [], ended = 0, api = { ready: false, on: false, drop: drop };
  try { framed = window.top !== window.self; } catch (e) { }
  function allowed() { // 틀 안에서 마이크가 막혀 있는지
    var p = document.permissionsPolicy || document.featurePolicy; if (window.isSecureContext === false) return false;
    try { if (p && p.allowsFeature) return p.allowsFeature('microphone'); } catch (e) { } return !framed;
  }
  function say(t) { msg.textContent = t || ''; msg.hidden = !t; }
  function paint(m) { api.on = !!m; btn.classList.toggle('on', m === 'on'); btn.classList.toggle('hear', !!m); btn.setAttribute('aria-pressed', String(!!m)); btn.setAttribute('aria-label', m ? '그만 듣기' : '말로 적기'); on.paint(); }
  function hide(t) { api.ready = false; btn.hidden = true; say(t); paint(''); }
  function key(t) { return t.replace(/\s/g, ''); }
  /* 안드로이드 Chrome은 같은 말을 늘려 가며 여러 결과로 줘요. 이어 붙이지 않고 바꿔 써요 */
  function join(res, n) {
    var out = [];
    for (var i = 0; i < res.length; i++) {
      var a = res[i][i === res.length - 1 ? n : 0] || res[i][0], t = (a && a.transcript || '').trim(), k = key(t), p = out[out.length - 1]; if (!k) continue;
      if (and && p) { var all = key(out.join('')); if (k.indexOf(all) === 0) { out = [t]; continue; } if (k.indexOf(key(p)) === 0) { out[out.length - 1] = t; continue; } }
      out.push(t);
    }
    return out.join(' ');
  }
  function finish() { var g = got; got = []; if (g.length) { say(''); on.done(g); } paint(''); return g.length > 0; }
  function start() {
    var r, err = ''; got = []; ended = 0; on.start();
    try { r = rec = new SR(); r.lang = 'ko-KR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 5; } catch (e) { rec = null; return hide('이 브라우저에서는 말할 수 없어요. 글로 적어 주세요.'); }
    paint('wait'); say('마이크를 켜고 있어요');
    r.onstart = function () { if (rec === r) { paint('on'); say('듣고 있어요. 다 말하면 바로 짜요'); } };
    r.onresult = function (e) {
      if (rec !== r) return; var res = e.results, last = res[res.length - 1], t = join(res, 0); if (!t) return;
      got = []; for (var n = 0; n < last.length; n++) { var x = join(res, n); if (x && got.indexOf(x) < 0) got.push(x); }
      on.hear(t); if (last.isFinal) { rec = null; try { r.stop(); } catch (x2) { } finish(); }   // 말이 끝나면 바로
    };
    r.onerror = function (e) { err = e.error || 'unknown'; };
    r.onend = function () {
      if (rec !== r) return; rec = null;
      if (/^(not-allowed|service-not-allowed)$/.test(err)) { got = []; if (framed || err === 'service-not-allowed') return hide('여기서는 마이크를 쓸 수 없어요. 글로 적어 주세요.'); paint(''); return say('마이크가 막혀 있어요. 주소창 왼쪽 아이콘에서 마이크를 허용한 뒤 다시 눌러 주세요.'); }
      if (/^language/.test(err)) { got = []; return hide('이 브라우저는 한국어를 들을 수 없어요. 글로 적어 주세요.'); }
      if (finish()) return;
      say(err === 'audio-capture' ? '마이크를 찾지 못했어요. 다른 앱이 쓰고 있는지 봐 주세요.' : err === 'network' ? '인터넷이 끊겨서 들을 수 없어요. 글로 적어 주세요.' : ended ? '' : '들린 말이 없어요. 다시 눌러 말해 주세요.');
    };
    try { r.start(); } catch (e) { rec = null; paint(''); say('마이크를 켜지 못했어요. 잠시 뒤 다시 눌러 주세요.'); }
  }
  function drop() { if (!rec) return; var r = rec; rec = null; got = []; try { r.abort(); } catch (e) { } say(''); paint(''); } // 들은 것을 버리고 끄기
  function stop() { if (ended) { rec = null; return void (finish() || say('')); } ended = 1; try { rec.stop(); } catch (e) { drop(); } } // 한 번 더 눌러도 안 꺼지면 들은 데까지
  btn.onclick = function () { if (rec) stop(); else start(); };
  document.addEventListener('visibilitychange', function () { if (document.hidden) drop(); });
  if (SR && allowed()) { btn.innerHTML = window.GymArt.plate(); btn.hidden = false; api.ready = true; }
  return api;
};
