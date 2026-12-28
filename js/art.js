/* 손으로 그린 무쇠 원판: 말로 적기 버튼이자 쉬는 시간 눈금. window.GymArt */
(function () {
'use strict';
var MIC = '<path d="M-9 -24a9 9 0 0 1 18 0v18a9 9 0 0 1-18 0zM-17 -8a17 17 0 0 0 34 0M0 9V20M-9 20H9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="square"/>';
function notches() { var s = ''; for (var i = 0; i < 60; i++) { var a = i * 6 * Math.PI / 180, x = Math.cos(a), y = Math.sin(a); s += 'M' + (150 + x * 60).toFixed(1) + ' ' + (150 + y * 60).toFixed(1) + 'L' + (150 + x * 66).toFixed(1) + ' ' + (150 + y * 66).toFixed(1); } return s; }
function arc(cls, t) { return '<g class="' + cls + '"' + (cls === 'cast sh' ? ' transform="translate(0 2.5)"' : '') + '><text text-anchor="middle"><textPath href="#arc" startOffset="50%">' + t + '</textPath></text></g>'; }
/* .rg = 쉬는 동안 줄어드는 테두리 (보이는 위쪽 반만) */
function plate() {
  return '<svg class="plate" viewBox="0 0 300 300" aria-hidden="true"><defs><path id="arc" d="M54 150A96 96 0 0 1 246 150"/></defs>' +
    '<circle cx="150" cy="150" r="148" class="lo"/><circle cx="150" cy="148.5" r="146" class="ir"/><circle cx="150" cy="150" r="130" class="lo"/><circle cx="150" cy="151.5" r="129" class="ir"/>' +
    '<path class="rg0" d="M12 150A138 138 0 0 1 288 150" pathLength="100"/><path class="rg" d="M12 150A138 138 0 0 1 288 150" pathLength="100"/>' +
    '<circle cx="150" cy="150" r="71" class="lo"/><circle cx="150" cy="148.5" r="70" class="ir"/><path d="' + notches() + '" class="nk"/><circle cx="150" cy="150" r="53" class="hub"/>' +
    '<g class="say">' + arc('cast sh', '말로 적기') + arc('cast', '말로 적기') + '</g><g class="hear">' + arc('cast sh', '듣고 있어요') + arc('cast', '듣고 있어요') + '</g>' +
    '<g transform="translate(150 146) scale(1.15)" class="mic">' + MIC + '</g><rect class="stop" x="132" y="132" width="36" height="36"/></svg>';
}
window.GymArt = { plate: plate };
})();
