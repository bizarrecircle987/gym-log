/* 맨 먼저 실행돼요. window.claude가 없으면 혼자 쓰는 웹사이트(SOLO)로 움직여요. */
(() => {
'use strict';
const solo = !window.claude;
// 화면 밝기: 'light' | 'dark' | 'auto'(휴대폰 설정대로). 첫 그림 전에 정해서 하얗게 번쩍이지 않아요.
// 직접 고른 값은 Claude 화면이 정한 data-theme보다 우선해요.
const root = document.documentElement, night = matchMedia('(prefers-color-scheme:dark)');
let pick = 'auto', host = root.dataset.theme || '', seen = null;
const read = () => { try { const v = localStorage.getItem('gym.theme'); return v === 'light' || v === 'dark' ? v : 'auto'; } catch { return pick; } };
const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : night.matches;
function apply() {
  const want = pick === 'auto' ? host : pick;
  if ((root.dataset.theme || '') !== want) { if (want) root.dataset.theme = want; else delete root.dataset.theme; }
  seen?.takeRecords(); // 내가 바꾼 것은 빼고, Claude 화면이 바꾼 것만 지켜봐요
  const d = dark(); document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = d ? '#33393c' : '#dfe5e7'; });
  const c = document.querySelector('meta[name=color-scheme]'); if (c) c.content = pick === 'auto' && !host ? 'light dark' : d ? 'dark' : 'light';
  dispatchEvent(new Event('gym-theme'));
}
window.GYM_THEME = { get pick() { return pick; }, dark, set(v) { pick = v; try { v === 'auto' ? localStorage.removeItem('gym.theme') : localStorage.setItem('gym.theme', v); } catch { } apply(); } };
pick = read(); apply();
seen = new MutationObserver(() => { host = root.dataset.theme || ''; apply(); });
seen.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
night.addEventListener('change', apply);
addEventListener('storage', e => { if (e.key === 'gym.theme' || e.key === null) { pick = read(); apply(); } });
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
