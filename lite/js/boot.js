/* 맨 먼저 실행돼요. window.claude가 없으면 혼자 쓰는 웹사이트(SOLO)로 움직여요. */
(() => {
'use strict';
const solo = !window.claude;
/* 가벼운 버전(L)의 저장 칸은 모두 'gymlite.'이에요. 원래 앱의 칸('gym.')은 읽기만 하고 절대 쓰거나 지우지 않아요.
   처음 열 때 한 번만 베껴요. 다 쓰고 읽어서 맞으면 마지막에 도장(gymlite.from)을 찍어요. 도장이 없으면 중간에 끊긴 것이니 처음부터 다시 베껴요.
   안 되면 빈 채로 시작하지 않고 말해 줘요: 도장 없이는 app.js가 켜지지 않아서, 다시 베낄 때 덮어쓸 새 기록도 없어요 */
const OLD = 'gym.', NEW = 'gymlite.', FROM = NEW + 'from', PROBE = NEW + 'probe', SPARE = 3e5; // SPARE: 베낀 뒤에도 두 앱이 계속 저장할 자리(글자 수)
const COPY = ['v1', 'plan', 'late', 'theme', 'going', 'laid', 'big', 'lateday', 'lateoff', 'hand', 'tip', 'mic', 'noteoff', 'noteask', '3d'];
function copyOnce() {
  let ls; try { ls = localStorage; if (ls.getItem(FROM)) return true; } catch { return true; } // 저장을 못 쓰는 화면이면 app.js가 말해 줘요
  const read = () => COPY.map(k => ls.getItem(OLD + k)), wipe = () => { for (const k of [...COPY.map(k => NEW + k), PROBE]) try { ls.removeItem(k); } catch { } };
  let had = false;
  try {
    for (let n = 0; n < 3; n++) {
      const a = read(); had = a.some(v => v !== null); if (had) wipe();
      ls.setItem(PROBE, 'x'.repeat(SPARE + a.reduce((s, v) => s + (v === null ? 0 : v.length + 20), 0))); ls.removeItem(PROBE); // 자리가 되는지 먼저
      a.forEach((v, i) => { if (v !== null) ls.setItem(NEW + COPY[i], v); });
      const b = read(); if (b.some((v, i) => v !== a[i])) continue; // 베끼는 사이 원래 앱이 저장했어요
      if (a.some((v, i) => v !== null && ls.getItem(NEW + COPY[i]) !== v)) break;
      const t = JSON.stringify({ v: 1, t: Date.now() }); ls.setItem(FROM, t); if (ls.getItem(FROM) === t) return true; break;
    }
  } catch { }
  try { ls.removeItem(FROM); } catch { } if (had) wipe(); return false;
}
if (!copyOnce()) {
  window.GYM_STOP = true;
  addEventListener('DOMContentLoaded', () => {
    const d = document.createElement('div'); d.id = 'nocopy'; d.setAttribute('role', 'alert'); d.style.cssText = 'max-width:480px;margin:0 auto;padding:72px 24px 24px;display:grid;gap:16px';
    d.innerHTML = '<h1 style="font-size:28px;line-height:1.3">원래 앱 기록을 가져오지 못했어요</h1><p>저장할 자리가 모자라요. 기록은 원래 앱에 그대로 있어요. 휴대폰 저장 공간을 비우고 다시 해 보거나, 원래 앱을 계속 써 주세요.</p><button class="btn act">다시 해 보기</button><a class="btn line" href="../" style="color:inherit;text-decoration:none">원래 앱 열기</a>';
    document.getElementById('app').replaceWith(d); d.querySelector('button').onclick = () => location.reload();
  });
}
// 화면 밝기: 'light' | 'dark' | 'auto'(휴대폰 설정대로). 첫 그림 전에 정해서 하얗게 번쩍이지 않아요.
// 직접 고른 값은 Claude 화면이 정한 data-theme보다 우선해요.
const root = document.documentElement, night = matchMedia('(prefers-color-scheme:dark)');
let pick = 'auto', host = root.dataset.theme || '', seen = null;
const read = () => { try { const v = localStorage.getItem('gymlite.theme'); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return pick; } };
const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : night.matches;
function apply() {
  const want = pick === 'auto' ? host : pick;
  if ((root.dataset.theme || '') !== want) { if (want) root.dataset.theme = want; else delete root.dataset.theme; }
  seen?.takeRecords(); // 내가 바꾼 것은 빼고, Claude 화면이 바꾼 것만 지켜봐요
  const d = dark(); document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = d ? '#33393c' : '#dfe5e7'; });
  const c = document.querySelector('meta[name=color-scheme]'); if (c) c.content = pick === 'auto' && !host ? 'light dark' : d ? 'dark' : 'light';
  dispatchEvent(new Event('gym-theme'));
}
window.GYM_THEME = { get pick() { return pick; }, dark, set(v) { pick = v; try { v === 'auto' ? localStorage.removeItem('gymlite.theme') : localStorage.setItem('gymlite.theme', v); } catch { } apply(); } };
pick = read(); apply();
seen = new MutationObserver(() => { host = root.dataset.theme || ''; apply(); });
seen.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
night.addEventListener('change', apply);
addEventListener('storage', e => { if (e.key === 'gymlite.theme' || e.key === null) { pick = read(); apply(); } });
// 한 세트에 칠한 띠의 색. 기록(gymlite.v1)의 설정에서 바로 꺼내, 첫 그림부터 그 색이에요. 색은 css의 [data-band]
const BANDS = { white: '흰색', red: '빨강', orange: '주황', yellow: '노랑', green: '초록', blue: '파랑', purple: '보라' };
window.GYM_BAND = { all: BANDS, ok: v => Object.hasOwn(BANDS, v) ? v : 'white', set(v) { root.dataset.band = this.ok(v); } };
let band = ''; try { band = /"band":"([a-z]+)"/.exec((localStorage.getItem('gymlite.v1') || '').split('"settings":{').pop())?.[1]; } catch { }
window.GYM_BAND.set(band);
window.GYM_SOLO = solo;
if (!solo) return;
// 이 사이트의 파일만 써요. 다른 곳으로는 아무것도 보내거나 받지 않아요.
const m = document.createElement('meta');
m.httpEquiv = 'Content-Security-Policy';
m.content = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; media-src blob:; worker-src 'self'; form-action 'none'; base-uri 'none'";
document.head.append(m);
// 설치 안내는 일찍 올 수 있어서 여기서 받아 둬요
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.GYM_INSTALL = e; dispatchEvent(new Event('gym-install')); });
addEventListener('appinstalled', () => { window.GYM_INSTALL = null; dispatchEvent(new Event('gym-install')); });
})();
