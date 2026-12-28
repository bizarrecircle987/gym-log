/* 맨 먼저 실행돼요. window.claude가 없으면 혼자 쓰는 웹사이트(SOLO)로 움직여요. */
(() => {
'use strict';
const solo = !window.claude;
window.GYM_SOLO = solo;
if (!solo) return;
// 이 사이트의 파일만 써요. 다른 곳으로는 아무것도 보내거나 받지 않아요.
const m = document.createElement('meta');
m.httpEquiv = 'Content-Security-Policy';
m.content = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; form-action 'none'; base-uri 'none'";
document.head.append(m);
// 설치 안내는 일찍 올 수 있어서 여기서 받아 둬요
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.GYM_INSTALL = e; dispatchEvent(new Event('gym-install')); });
addEventListener('appinstalled', () => { window.GYM_INSTALL = null; dispatchEvent(new Event('gym-install')); });
})();
