/* 운동 기록 화면. GymData / GymParser / GymStats / GymCalc / GymTimer / Body3D 를 엮어요.
   저장: 휴대폰(localStorage 'gym.v1')에 먼저, 이어서 온라인 사본(data/users/<id>, 한 달에 문서 하나). */
(() => {
'use strict';
const D = window.GymData, P = window.GymParser, L = window.GymListen, T = window.GymStats, C = window.GymCalc, A = window.GymArt, RT = window.GymTimer, MO = window.GymMotion, GUIDE = window.GymHow || {}, B = window.GymBar, RK = window.GymRack, CL = window.GymClack, LN = window.GymLines;
const $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SOLO = window.GYM_SOLO === true; // Claude 없이 혼자 쓰는 웹사이트
const KEY = 'gym.v1', DRAFT = 'gym.draft', PLAN = 'gym.plan', LATE = 'gym.late', THREE_SRC = 'vendor/three.min.js', GROWN_SRC = 'js/grown-data.js';
const LV = ['없음', '적음', '보통', '충분', '많음'], WD = '일월화수목금토';
const DEF = { quick: false, buzz: true, clack: true, band: 'white', body: null, sync: true, backup: 0, nag: 0, range: { key: '1m', from: '', to: '' }, alias: {}, look: {}, rest: { on: true, go: true, sec: 90, ex: {}, sound: true, vib: true, awake: true, note: true, keep: false }, lastw: true };
const ico = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = { out: ico('<path d="M9 5H5v14h14v-4M13 4h7v7M20 4l-9 9"/>'), x: ico('<path d="M5 5l14 14M19 5L5 19"/>'), plus: ico('<path d="M12 5v14M5 12h14"/>'), minus: ico('<path d="M5 12h14"/>'), info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.100"/>'), to: ico('<path d="M4 12h15M13 6l6 6-6 6"/>'), cv: '<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4l8 8-8 8"/></svg>', back: ico('<path d="M15 4l-8 8 8 8"/>'), prev: ico('<path d="M15 4l-8 8 8 8"/>'), next: ico('<path d="M9 4l8 8-8 8"/>'), up: ico('<path d="M12 20V5M5 12l7-7 7 7"/>'), down: ico('<path d="M12 4v15M5 12l7 7 7-7"/>'), pen: ico('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'), dn: '<svg class="dn" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5l6 6 6-6"/></svg>' };

// ── 날짜와 숫자
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/* 오늘 = 달력의 날짜. 하던 운동이 자정을 넘기면 마지막 세트(또는 시작)부터 3시간까지는 시작한 날 그대로예요. going = {d: 그날, t: 마지막으로 움직인 때}, 이 휴대폰에만 */
const GOING = 'gym.going', STAY = 108e5; let going = null;
const today = () => { const n = new Date(), c = iso(n), a = n - going?.t; return going && going.d < c && a >= 0 && a < STAY && going.d === shift(c, -1) ? going.d : c; };
const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const shift = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
const okDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(at(s)) === s;
const md = s => { const d = at(s); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const mdy = s => (s.slice(0, 4) === today().slice(0, 4) ? '' : s.slice(0, 4) + '년 ') + md(s);
const n0 = C.n0, n1 = C.n1, kgf = C.kg, secf = C.secs;
const rid = p => p + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));

// ── 자료 검사와 합치기
const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
function cleanSet(s) {
  if (!s || typeof s !== 'object' || typeof s.id !== 'string' || !/^[\w-]{1,64}$/.test(s.id) || typeof s.ex !== 'string' || !s.ex || s.ex.length > 64 || !okDate(s.date)) return null;
  const reps = num(s.reps, 1, 9999) ? Math.round(s.reps) : null, sec = num(s.sec, 1, 86400) ? Math.round(s.sec) : null;
  if (reps === null && sec === null) return null;
  const ts = num(s.ts, 0, 1e14) ? s.ts : at(s.date).getTime();
  return { id: s.id, ts, date: s.date, ex: s.ex, kg: num(s.kg, -500, 2000) ? s.kg : 0, reps, sec, u: num(s.u, 0, 1e14) ? s.u : ts, ...(num(s.r, 1, 1e14) && { r: s.r }) }; // r: 백업에서 되살린 때
}
const MID = Object.fromEntries(D.MUSCLES.map(m => [m.id, m]));
function cleanEx(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !/^my_[\w-]{1,60}$/.test(e.id) || typeof e.name !== 'string' || !e.name.trim()) return null;
  const muscles = {};
  for (const id of Object.keys(e.muscles || {}).sort()) if (MID[id] && num(e.muscles[id], .01, 1)) muscles[id] = e.muscles[id];
  return { id: e.id, name: e.name.trim().slice(0, 40), aliases: (Array.isArray(e.aliases) ? e.aliases : []).filter(a => typeof a === 'string').slice(0, 20).map(a => a.slice(0, 40)), group: D.GROUPS.includes(D.groupName(e.group)) ? D.storedGroup(D.groupName(e.group)) : D.GROUPS[0], muscles, type: ['weight', 'bodyweight', 'time'].includes(e.type) ? e.type : 'weight', bw: num(e.bw, 0, 1) ? e.bw : 0, u: num(e.u, 0, 1e14) ? e.u : 0, ...(num(e.r, 1, 1e14) && { r: e.r }), ...(e.hidden === true && { hidden: true }) };
}
function cleanDel(d) {
  const o = {};
  if (d && typeof d === 'object') for (const k of Object.keys(d)) {
    const v = d[k]; if (/^[\w-]{1,64}$/.test(k) && v && num(v.u, 0, 1e14)) o[k] = { u: v.u, m: /^\d{4}-\d\d$/.test(v.m) ? v.m : today().slice(0, 7), ...(v.w === 1 && { w: 1 }) }; // w: 온라인 저장을 끈 채 전체 삭제한 것
  }
  return o;
}
/* 루틴 = {id, name, items:[{ex, sets:[{kg,reps,sec}], each?}], u, r?}. each = 세트마다 다르게 정한 운동. 없어도 되고, 옛 버전은 그냥 지나쳐요 */
const varied = ss => ss.some(s => s.kg !== ss[0].kg || s.reps !== ss[0].reps || s.sec !== ss[0].sec);
function cleanRoutine(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^r_[\w-]{1,60}$/.test(r.id) || typeof r.name !== 'string' || !r.name.trim()) return null;
  const one = x => { const reps = num(x?.reps, 1, 999) ? Math.round(x.reps) : null, sec = num(x?.sec, 1, 86400) ? Math.round(x.sec) : null; return reps === null && sec === null ? null : { kg: num(x.kg, -500, 1000) ? x.kg : 0, reps, sec }; };
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, 40).filter(i => i && typeof i.ex === 'string' && i.ex && i.ex.length <= 64).map(i => ({ ex: i.ex, sets: (Array.isArray(i.sets) ? i.sets : []).slice(0, 30).map(one).filter(Boolean), each: i.each === true })).filter(i => i.sets.length).map(({ each, ...i }) => each && varied(i.sets) ? { ...i, each } : i);
  return { id: r.id, name: D.routineName(r.name.trim()).slice(0, 40), items, u: num(r.u, 0, 1e14) ? r.u : 0, ...(num(r.r, 1, 1e14) && { r: r.r }), ...cleanRep(r.rep) };
}
/* 반복: rep = {d:[요일 0~6], to?: 마지막 날} 또는 {all:true} 늘 이 루틴. 없어도 되고, 옛 버전은 그냥 지나쳐요 */
function cleanRep(o) {
  if (!o || typeof o !== 'object') return {}; if (o.all === true) return { rep: { all: true } };
  const d = [0, 1, 2, 3, 4, 5, 6].filter(n => Array.isArray(o.d) && o.d.includes(n)); return d.length ? { rep: { d, ...(okDate(o.to) && { to: o.to }) } } : {};
}
/* 앞날의 예정: gym.v1의 days = {날짜: 그날 것}. 없어도 되는 칸이라 옛 버전은 그냥 지나쳐요.
   그날 것 = {u, r?, name, items:[{ex, sets:[{kg,reps,sec,k?,own?}], last?}]} 짜 둔 운동 | {u, off:true} 쉬는 날 | {u} 치운 것(요일 루틴이 다시 보여요)
   r = 그대로 넣은 루틴(고치면 여기서도 고쳐져요), own = 무게를 직접 정한 세트. 여기 있는 것은 어디에서도 세지 않아요 */
const AHEAD = 366;
function cleanDays(o) {
  const out = {}, from = shift(today(), -7); if (!o || typeof o !== 'object' || Array.isArray(o)) return; const one = x => cleanRoutine({ id: 'r_x', name: '-', items: [{ ex: 'x', sets: [x] }] })?.items[0]?.sets[0];
  for (const [d, v] of Object.entries(o)) {
    if (!okDate(d) || d < from || !v || typeof v !== 'object') continue; const u = num(v.u, 0, 1e14) ? v.u : 0; if (v.off === true) { out[d] = { u, off: true }; continue; }
    const items = (Array.isArray(v.items) ? v.items : []).slice(0, 80).filter(i => i && typeof i.ex === 'string' && i.ex && i.ex.length <= 64).map(i => ({ ex: i.ex, sets: (Array.isArray(i.sets) ? i.sets : []).slice(0, 60).map(x => { const c = one(x); return c && { ...c, ...(typeof x.k === 'string' && /^p_[\w-]{1,60}$/.test(x.k) && { k: x.k }), ...(x.own === true && { own: true }) }; }).filter(Boolean), ...(i.each === true && { each: true }), ...(i.last && one(i.last) && { last: one(i.last) }) })).filter(i => i.sets.length || i.last);
    out[d] = items.length ? { u, ...(typeof v.r === 'string' && /^r_[\w-]{1,60}$/.test(v.r) && { r: v.r }), name: typeof v.name === 'string' ? D.routineName(v.name.trim()).slice(0, 40) : '', items } : { u };
  }
  return Object.keys(out).length ? out : undefined;
}
const mergeDays = (to, from) => { for (const [d, v] of Object.entries(from || {})) if (!(to.days?.[d]?.u >= v.u)) to.days = { ...to.days, [d]: v }; };
function cleanRest(o) {
  const d = DEF.rest; if (!o || typeof o !== 'object') return structuredClone(d); const ex = {};
  if (o.ex && typeof o.ex === 'object') for (const [k, v] of Object.entries(o.ex).slice(0, 300)) if (k.length <= 64 && num(v, 30, 300)) ex[k] = v;
  return { on: o.on !== false, go: o.go !== false, sec: num(o.sec, 30, 300) ? o.sec : d.sec, ex, sound: o.sound !== false, vib: o.vib !== false, awake: o.awake !== false, note: o.note !== false, keep: o.keep === true };
}
const LISTS = ['sets', 'custom', 'routines'];
const blank = () => ({ v: 1, sets: [], custom: [], routines: [], settings: structuredClone(DEF), deleted: {}, batches: [], st: {} });
/* id마다 가장 나중(u) 것이 이겨요. 지운 표시가 더 나중이면 지워진 채로 남아요. */
function merge(to, from) {
  let changed = 0;
  for (const [k, v] of Object.entries(from.deleted || {})) if (!to.deleted[k] || to.deleted[k].u < v.u) { to.deleted[k] = v; changed++; }
  for (const f of LISTS) {
    const m = new Map(to[f].map(x => [x.id, x]));
    for (const x of from[f] || []) {
      const y = m.get(x.id); if (!y) { m.set(x.id, x); changed++; continue; }
      const n = y.u < x.u ? x : y, r = Math.max(x.r || 0, y.r || 0);
      if (n !== y || r !== (y.r || 0)) { m.set(x.id, r ? { ...n, r } : n); changed++; }
    }
    const used = f === 'custom' ? new Set([...to.sets.map(s => s.ex), ...to.routines.flatMap(r => r.items.map(i => i.ex)), ...(from.routines || []).flatMap(r => r.items.map(i => i.ex)), ...Object.values(to.days || {}).flatMap(e => (e.items || []).map(i => i.ex))]) : null;
    for (const [id, x] of m) {
      const t = to.deleted[id]; if (!t) continue;
      if (t.u < Math.max(x.u, x.r || 0)) delete to.deleted[id];
      else if (used?.has(id)) { m.set(id, { ...x, hidden: true, u: t.u + 1 }); delete to.deleted[id]; changed++; } // 지운 운동이라도 기록이 남아 있으면 이름은 숨겨서 지켜요
      else m.delete(id);
    }
    to[f] = [...m.values()];
  }
  return changed;
}

// ── 휴대폰에 저장
let real = blank(), S = real, demo = false, lastRaw = null, storeBad = '', canWrite = true;
const FIELDS = ['quick', 'buzz', 'clack', 'band', 'body', 'sync', 'range', 'alias', 'backup', 'nag', 'rest', 'lastw', 'look', 'clackVol', 'alarmVol'];
const volOf = k => num(cfg()[k], 1, 5) ? Math.round(cfg()[k]) : 3; // 소리 세기 1~5 (없으면 3 = 원래 크기)
/* 운동마다 고른 모습. 모르는 값은 버려요 */
const cleanLook = o => Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {}).slice(0, 1000).filter(([k, v]) => k.length <= 60 && (v === 'db' || v === 'bar')));
function parseStore(raw) {
  const o = JSON.parse(raw);
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.sets)) throw Error('format');
  const r = blank(), g = o.settings || {}, cs = Array.isArray(o.custom) ? o.custom : [], rs = Array.isArray(o.routines) ? o.routines : [];
  r.sets = o.sets.map(cleanSet).filter(Boolean); r.custom = cs.map(cleanEx).filter(Boolean); r.routines = rs.map(cleanRoutine).filter(Boolean); r.deleted = cleanDel(o.deleted); const days = cleanDays(o.days); if (days) r.days = days;
  r.batches = (Array.isArray(o.batches) ? o.batches : []).filter(Array.isArray).slice(-20);
  Object.assign(r.settings, { quick: g.quick === true, buzz: g.buzz !== false, clack: g.clack !== false || !num(o.st?.clack, 1, 1e14), /* 직접 끈 적이 있을 때만 꺼요 */ band: window.GYM_BAND.ok(g.band), body: num(g.body, 20, 400) ? g.body : null, sync: g.sync !== false, backup: num(g.backup, 0, 1e14) ? g.backup : 0, nag: num(g.nag, 0, 1e14) ? g.nag : 0, rest: cleanRest(g.rest), lastw: g.lastw !== false });
  if (g.range && ['1w', '1m', '3m', '1y', 'custom'].includes(g.range.key)) r.settings.range = { key: g.range.key, from: okDate(g.range.from) ? g.range.from : '', to: okDate(g.range.to) ? g.range.to : '' };
  if (g.alias && typeof g.alias === 'object') for (const k of Object.keys(g.alias)) if (typeof g.alias[k] === 'string') r.settings.alias[k] = g.alias[k];
  r.settings.look = cleanLook(g.look);
  for (const k of ['clackVol', 'alarmVol']) if (num(g[k], 1, 5)) r.settings[k] = Math.round(g[k]);
  for (const k of [...FIELDS, 'batches']) if (num(o.st?.[k], 1, 1e14)) r.st[k] = o.st[k];
  const lost = { sets: o.sets.filter(x => !cleanSet(x)), custom: cs.filter(x => !cleanEx(x)), routines: rs.filter(x => !cleanRoutine(x)) };
  for (const f of LISTS) if (Array.isArray(o.unread?.[f])) lost[f] = joinRaw(lost[f], o.unread[f]);
  return { r, lost: LISTS.some(f => lost[f].length) ? lost : null };
}
const joinRaw = (a, b) => [...new Map([...a, ...b].map(x => [JSON.stringify(x), x])).values()];
/* 다른 탭이 저장한 것까지 합쳐요. 설정은 항목마다 나중에 바꾼 쪽이 이겨요. */
function mergeStore(to, from) {
  merge(to, from); mergeDays(to, from.days);
  for (const k of [...FIELDS, 'batches']) if ((from.st[k] || 0) > (to.st[k] || 0)) { to.st[k] = from.st[k]; if (k === 'batches') to.batches = from.batches; else to.settings[k] = from.settings[k]; }
}
// 읽지 못한 원본은 같은 내용이면 하나만 보관해요
const kept = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(KEY + '.unreadable.')).sort(); } catch { return []; } };
function keepRaw(raw) { try { if (!kept().some(k => localStorage.getItem(k) === raw)) localStorage.setItem(`${KEY}.unreadable.${Date.now()}`, raw); return true; } catch { return false; } }
/* 읽지 못한 것만 따로 보관해요(기록 전체를 한 벌 더 두면 몇 년치에서 자리가 모자라요). 그 자리조차 없으면 gym.v1 안의 unread에 그대로 지녀요. 어느 쪽이든 저장은 멈추지 않아요 */
function setAside(lost) {
  const all = kept().map(k => localStorage.getItem(k)), left = Object.fromEntries(LISTS.map(f => [f, lost[f].filter(x => !(x && typeof x === 'object' && all.some(t => t.includes(JSON.stringify(x)))))])); if (!LISTS.some(f => left[f].length)) return;
  if (!keepRaw(JSON.stringify({ v: 1, ...left }))) real.unread = Object.fromEntries(LISTS.map(f => [f, joinRaw(real.unread?.[f] || [], left[f])]));
}
/* 옛 버전이 통째로 보관한 사본: 지금 기록에 그대로 있는 것은 빼고, 못 읽은 것과 여기 없는 것만 남겨요 */
function slimKept() {
  const ok = { sets: cleanSet, custom: cleanEx, routines: cleanRoutine }, now = {};
  for (const k of kept()) try {
    const raw = localStorage.getItem(k), o = JSON.parse(raw); if (o?.v !== 1 || !Array.isArray(o.sets)) continue;
    const slim = { v: 1 }; for (const f of LISTS) { const m = now[f] ||= new Map(real[f].map(x => [x.id, x.u])); slim[f] = (Array.isArray(o[f]) ? o[f] : []).filter(x => { const y = ok[f](x); return !y || !(m.get(y.id) >= y.u || real.deleted[y.id]); }); }
    const s = JSON.stringify(slim); if (s.length < raw.length) localStorage.setItem(k, s);
  } catch { }
}
/* 통째로 못 읽는데 한 벌 더 둘 자리가 없으면 이름만 바꿔 옮겨요. 안 되면 제자리로 */
function moveRaw(raw) { try { localStorage.removeItem(KEY); localStorage.setItem(`${KEY}.unreadable.${Date.now()}`, raw); return true; } catch { try { localStorage.setItem(KEY, raw); } catch { } return false; } }
const unseen = () => { const k = kept().pop() || (real.unread ? 'in' : ''); try { return k && localStorage.getItem('gym.seen') !== k ? k : ''; } catch { return ''; } };
function load() {
  let raw;
  try { raw = localStorage.getItem(KEY); } catch { canWrite = false; storeBad = '이 화면에서는 휴대폰에 저장할 수 없어요. 닫으면 기록이 사라질 수 있어요.'; return; }
  if (raw === null) return;
  try {
    const { r, lost } = parseStore(raw); real = r; S = r; lastRaw = raw;
    slimKept(); if (lost) setAside(lost);
  } catch {
    if (keepRaw(raw) || moveRaw(raw)) lastRaw = raw;
    else { canWrite = false; storeBad = '전에 저장한 기록을 읽지 못했어요. 원본을 지키려고 새로 저장하지 않아요.'; }
  }
}
const FULL = '휴대폰에 저장하지 못했어요. 저장 공간을 비우거나 설정에서 백업해 주세요.';
function pull() { // 다른 탭이 저장한 것이 있으면 먼저 합쳐요
  if (!canWrite) return; let now = null; try { now = localStorage.getItem(KEY); } catch { return; }
  if (!now || now === lastRaw) return;
  try { const p = parseStore(now); mergeStore(real, p.r); if (p.lost) setAside(p.lost); paintBand(); } catch { if (!keepRaw(now) && !moveRaw(now)) return; }
  lastRaw = now;
}
let holding = false; // 백업을 불러오는 동안은 아무것도 쓰지 않고 모아 둬요
function persist() { // real에는 예시 기록이 들어가지 않아요
  if (holding) return true; let ok = false;
  if (canWrite) try {
    pull(); const raw = JSON.stringify(real); if (raw !== lastRaw) { localStorage.setItem(KEY, raw); lastRaw = raw; } ok = true;
    if (storeBad === FULL) storeBad = '';
  } catch { storeBad = FULL; }
  paintBanner(); return ok;
}
const stamp = k => { real.st[k] = Math.max(Date.now(), (real.st[k] || 0) + 1); };
const paintBand = () => { window.GYM_BAND.set(real.settings.band); $$('#s-band button').forEach(b => b.setAttribute('aria-pressed', b.dataset.band === real.settings.band)); };
function setCfg(k, v) { pull(); real.settings[k] = v; stamp(k); persist(); }
const setRange = o => setCfg('range', { ...cfg().range, ...o });
/* 기록이 바뀐 뒤에는 늘 이걸 불러요. */
let kc = null; // 그래프·달력 계산. 기록이 바뀌면 새로 만들어요
const K = () => kc ||= C.make(S.sets, { body: body(), today: today() });
const useCustom = x => { D.setCustom(x); kc = null; };
let drawRoutines = null; // 열려 있는 루틴 목록
function changed() { useCustom(S.custom); tidyRest(); drawRoutines?.(); if (!demo) { persist(); cloud.touch(); solo.saved(); } render(); }
const cfg = () => real.settings, body = () => cfg().body || 70;
const exName = id => D.byId(id)?.name || '이름을 모르는 운동';
const setById = id => S.sets.find(s => s.id === id);
const bump = x => Math.max(Date.now(), x.u + 1, (x.r || 0) + 1);

function onGoing(d) { if (demo || d !== today()) return; going = { d, t: Date.now() }; try { localStorage.setItem(GOING, JSON.stringify(going)); } catch { } }
function loadGoing() { // 닫았다 다시 열어도. 적어 둔 것이 없으면 어제의 기록과 불러온 루틴을 보고 알아요
  const o = readKey(GOING), p = readKey(PLAN), c = iso(new Date()), y = shift(c, -1), now = Date.now(), ok = t => num(t, 1, now); if (o?.d === c && ok(o.t)) { going = { d: c, t: o.t }; return; }
  const l = readKey(LATE); if (p?.date === c && p.items?.length || Array.isArray(l) && l.some(q => q?.date === y)) { going = null; return; } // 이미 새날로 넘어간 뒤예요(옛 버전이 넘겼을 때도). 되돌아가면 새날의 예정과 남겨 둔 세트가 사라져요
  let t = o?.d === y && ok(o.t) ? o.t : 0; if (p?.date === y && ok(p.t)) t = Math.max(t, p.t); for (const s of real.sets) { if (s.date === c) { going = null; return; } if (s.date === y && ok(s.ts)) t = Math.max(t, s.ts); } going = t ? { d: y, t } : null;
}
const endTs = (ex, d) => S.sets.reduce((m, s) => s.ex === ex && s.date === d ? Math.max(m, s.ts + 1) : m, 0); // 새 세트는 언제나 그 운동의 맨 뒤에
function addSets(list, slot, go) { // [{ex,date,kg,reps,sec}], slot: 눌러서 채운 루틴 칸, go: 예정한 세트를 끝낸 것
  if (!demo) pull();
  const now = Date.now(), ids = []; if (list.some(x => x.date === today())) onGoing(today());
  list.forEach((x, i) => {
    const t = at(x.date), c = new Date(); t.setHours(c.getHours(), c.getMinutes(), c.getSeconds());
    const s = cleanSet({ id: rid('s_'), ts: Math.max((x.date === today() ? now : t.getTime()) + i, endTs(x.ex, x.date)), date: x.date, ex: x.ex, kg: x.kg || 0, reps: x.reps, sec: x.sec, u: now });
    if (s) { S.sets.push(s); ids.push(s.id); }
  });
  if (ids.length) { S.batches = [...S.batches, ids].slice(-20); if (!demo) stamp('batches'); }
  place(ids, slot);
  changed(); rest(ids, go); return ids;
}
function removeIds(ids, keep) { // keep: 재던 쉬는 시간은 그대로 둬요
  if (!demo) pull();
  const gone = S.sets.filter(s => ids.includes(s.id));
  gone.forEach(s => { S.deleted[s.id] = { u: bump(s), m: s.date.slice(0, 7) }; });
  S.sets = S.sets.filter(s => !ids.includes(s.id)); if (!keep && RT.has(ids)) RT.stop(); changed(); return gone;
}
const thing = i => setById(i) || slotByKey(i); // 끝낸 세트나, 아직 예정인 세트(p_…)
const lastBatch = () => { for (let i = S.batches.length - 1; i >= 0; i--) { const a = S.batches[i].filter(thing); if (a.length) return a; } return []; };
function lastSets(n, ex) { // 가장 나중에 적은 세트 n개
  const q = S.batches.flat().filter(i => { const s = thing(i); return s && (!ex || s.ex === ex); }); return q.slice(-n);
}
const onDate = ds => { const a = [...new Set(ds)]; return a.length > 1 ? '여러 날짜에 ' : a[0] && a[0] !== today() ? mdy(a[0]) + '에 ' : ''; };
const what = a => { const n = [...new Set(a.map(s => exName(s.ex)))]; return a.length === 1 ? `${n[0]} ${setText(a[0])}` : `${n[0]}${n.length > 1 ? ` 외 ${n.length - 1}종목` : ''} ${a.length}세트`; };
function undoLast(ids = lastBatch()) { // 말로 한 '방금 거 지워줘'. 무엇이 지워지는지 보고 한 번 더 눌러야 지워요
  const a = ids.map(thing).filter(Boolean); if (!a.length) return toast('지울 기록이 없어요');
  confirmSheet('지울까요?', `${onDate(a.map(s => s.date))}${what(a)}`, '지우기', () => { const ids = a.filter(x => !x.plan).map(x => x.id); dropSlots(a.filter(x => x.plan).map(x => x.k)); keepEx(ids); removeIds(ids); });
}

// ── 온라인 사본
const use = async n => { try { return window.claude?.use ? await window.claude.use(n) : null; } catch { return null; } };
const cloud = (() => {
  const me = rid('t_'), LOCK = 'lock', MONTH = /^\d{4}-\d\d(\.\d+)?$/, wait = ms => new Promise(r => setTimeout(r, ms));
  let col = null, state = 'wait', detail = '', dirty = true, busy = false, wiping = false, timer = 0, back = 0, opening = null, last = 0, running = Promise.resolve(), asking = false, revive = 0;
  const set = (s, d = '') => { state = s; detail = d; paintSync(); };
  const open = () => opening ||= (async () => {
    const [db, user] = await Promise.all([use('db'), use('user')]);
    if (!db || !user) return '이 화면에서는 온라인 저장을 쓸 수 없어요. 휴대폰에는 그대로 저장돼요.';
    let id = null; try { id = await user.id(); } catch { }
    if (!id) return '누구의 기록인지 확인할 수 없어 온라인에 올리지 못해요. 로그인했는지 봐 주세요.';
    col = db.collection('data/users/' + id); return '';
  })();
  const lim = p => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no({ code: 'unavailable' }), 15e4); })]).finally(() => clearTimeout(t)); };
  const byId = (a, b) => a.id < b.id ? -1 : 1, arr = a => Array.isArray(a) ? a : [];
  const canon = d => JSON.stringify({ sets: arr(d.sets).map(cleanSet).filter(Boolean).sort(byId), custom: arr(d.custom).map(cleanEx).filter(Boolean).sort(byId), routines: arr(d.routines).map(cleanRoutine).filter(Boolean).sort(byId), deleted: Object.fromEntries(Object.entries(cleanDel(d.deleted)).map(([k, v]) => [k, { u: v.u, m: v.m }]).sort((a, b) => a[0] < b[0] ? -1 : 1)) });
  const EMPTY = canon({});
  function docs(st) { // 달마다 문서 하나, 200KB가 넘으면 나눠요
    const months = {}, m = k => months[k] ||= [];
    [...st.sets].sort(byId).forEach(s => m(s.date.slice(0, 7)).push(['sets', s]));
    [...st.custom].sort(byId).forEach(e => m(iso(new Date(e.u || 0)).slice(0, 7)).push(['custom', e]));
    [...st.routines].sort(byId).forEach(e => m(iso(new Date(e.u || 0)).slice(0, 7)).push(['routines', e]));
    Object.keys(st.deleted).sort().forEach(k => m(st.deleted[k].m).push(['deleted', k, st.deleted[k]]));
    const out = {}, enc = new TextEncoder();
    for (const k of Object.keys(months).sort()) {
      let part = 1, size = 0, d = null;
      for (const [f, a, b] of months[k]) {
        const w = enc.encode(JSON.stringify([a, b])).length;
        if (!d || size + w > 2e5) { d = out[part === 1 ? k : `${k}.${part}`] = { sets: [], custom: [], routines: [], deleted: {} }; part++; size = 0; }
        size += w; if (f === 'deleted') d.deleted[a] = b; else d[f].push(a);
      }
    }
    return out;
  }
  /* 온라인 사본 읽기. 확인되지 않은(fromCache) 사본은 믿지 않아요. 읽지 못한 세트(extra)는 그대로 돌려 써요. */
  async function read() {
    const snap = await lim(col.get()); if (snap.metadata?.fromCache) throw { code: 'cached' };
    const r = { docs: {}, extra: {}, all: { sets: [], custom: [], routines: [], deleted: {} } };
    for (const d of snap.docs) {
      if (!MONTH.test(d.id)) continue;
      const raw = d.data() || {}, c = canon(raw), o = JSON.parse(c), x = arr(raw.sets).filter(s => !cleanSet(s));
      r.docs[d.id] = c; if (x.length) r.extra[d.id] = x;
      r.all.sets.push(...o.sets); r.all.custom.push(...o.custom); r.all.routines.push(...o.routines); for (const k in o.deleted) if (!(r.all.deleted[k]?.u >= o.deleted[k].u)) r.all.deleted[k] = o.deleted[k];
    }
    return r;
  }
  function absorb(r) {
    const up = f => revive ? f.map(x => real.deleted[x.id]?.w ? { ...x, r: revive } : x) : f;
    if (merge(real, { sets: up(r.all.sets), custom: up(r.all.custom), routines: up(r.all.routines), deleted: r.all.deleted })) { persist(); if (!demo) { useCustom(real.custom); render(); } }
  }
  function plan(r) { // 온라인과 다른 문서만
    const want = docs(real), out = [];
    for (const id of new Set([...Object.keys(want), ...Object.keys(r.docs)])) {
      const c = want[id] ? canon(want[id]) : r.extra[id] ? EMPTY : null;
      if (c === (r.docs[id] ?? null)) continue;
      if (c === null) { out.push([id, null]); continue; }
      const o = JSON.parse(c); if (!o.custom.length) delete o.custom; if (!o.routines.length) delete o.routines; if (!Object.keys(o.deleted).length) delete o.deleted; if (r.extra[id]) o.sets.push(...r.extra[id]);
      out.push([id, o]);
    }
    return out;
  }
  /* 두 기기가 한꺼번에 쓰지 않게, 읽고 합치고 쓰는 동안 자물쇠 문서를 잡아요. 세트가 달을 옮길 수 있어 달마다가 아니라 하나로 잡아요. */
  async function locked(fn) {
    const ref = col.doc(LOCK); if (typeof ref.acquire !== 'function') return fn(async () => { });
    let got = 0;
    const hold = async () => {
      if (Date.now() - got < 5e3) return;
      const r = await lim(ref.acquire({ holder: me, ttlMs: 15e3 })); if (!r.acquired) throw { code: 'busy', at: Date.parse(r.expiresAt) || 0 }; got = Date.now();
    };
    await hold();
    try { return await fn(hold); } finally { ref.acquire({ holder: me, ttlMs: 1000 }).catch(() => { }); } // 짧게 줄여 바로 놓아요
  }
  const marked = () => Object.keys(real.deleted).filter(k => real.deleted[k].w);
  const unmark = () => { const m = marked(); m.forEach(k => { delete real.deleted[k].w; }); if (m.length) persist(); };
  function ask(n) { // 온라인 저장을 끈 채 전체 삭제한 뒤 다시 켰을 때
    if (asking) return; asking = true; let done = false;
    const d = sheet('온라인에 기록이 남아 있어요', `<p>이 휴대폰에서는 지웠지만 온라인에는 ${n0(n)}세트가 남아 있어요. 어떻게 할까요?</p><p class="note" style="margin-top:8px">고르기 전에는 아무것도 지우지 않아요. 닫으면 온라인 저장을 꺼 둬요.</p>`, `<button class="btn line grow" id="ask-del">온라인 기록도 지우기</button><button class="btn act grow" id="ask-load">다시 불러오기</button>`, { keep: true, onclose: () => { asking = false; if (!done) setCfg('sync', false); else { dirty = true; run(); } api.apply(); } });
    d.querySelector('#ask-del').onclick = () => { done = true; unmark(); d.close(); };
    d.querySelector('#ask-load').onclick = () => { done = true; revive = Date.now(); d.close(); };
  }
  function run() {
    clearTimeout(timer); timer = 0; if (SOLO) return running; pull();
    if (demo || busy || wiping || asking || !cfg().sync) return running;
    return running = go();
  }
  async function go() {
    busy = true; if (!last || dirty) set('up'); let next = 0;
    const late = setTimeout(() => state === 'up' && set('local', '아직 온라인에 닿지 못했어요.'), 12e3), on = () => cfg().sync && !wiping;
    try {
      const why = await open();
      if (why) { opening = null; set('local', why); if (window.claude?.use) next = -1; return; }
      let r = await read(); if (!on()) return;
      if (marked().length) {
        const left = r.all.sets.filter(s => real.deleted[s.id]?.w), more = [...r.all.custom, ...r.all.routines].some(s => real.deleted[s.id]?.w);
        if ((left.length || more) && !revive) { set('local', '온라인에 남은 기록을 어떻게 할지 골라 주세요.'); ask(left.length); return; }
        absorb(r); revive = 0; unmark();
      }
      dirty = false; absorb(r);
      if (plan(r).length) await locked(async hold => {
        r = await read(); if (!on()) return; dirty = false; absorb(r);
        for (const [id, o] of plan(r)) { await hold(); if (!on()) return; await lim(o ? col.doc(id).set(o) : col.doc(id).delete()); }
        r = await read(); if (!on()) return; absorb(r); // 정말 올라갔는지 다시 읽어 봐요
        if (!dirty && plan(r).length) throw { code: 'busy', at: 0 };
      });
      if (!on()) return;
      back = 0; last = Date.now(); set(dirty ? 'up' : 'ok');
    } catch (e) {
      dirty = true;
      if (e?.code === 'busy') next = Math.min(Math.max(300, e.at - Date.now()), 16e3) + Math.random() * 500;
      else { next = -1; set('local', e?.code === 'quota_exceeded' ? '온라인 저장 공간이 가득 찼어요.' : e?.code === 'invalid_argument' ? '온라인에 쓸 권한이 없어요.' : '온라인에 닿지 못했어요. 연결되면 다시 올려요.'); }
    } finally {
      clearTimeout(late); busy = false; clearTimeout(timer);
      if (!cfg().sync) set('off');
      else if (!asking && !wiping) { if (next < 0) { back = Math.min(back ? back * 2 : 15e3, 3e5); next = back; } if (next || dirty) timer = setTimeout(run, next || 1200); }
    }
  }
  const api = {
    run,
    touch() { dirty = true; if (SOLO || !cfg().sync || busy) return; if (state === 'ok') set('up'); clearTimeout(timer); timer = setTimeout(run, 1200); },
    wake(ms = 2e4) { if (cfg().sync && !busy && (dirty || Date.now() - last > ms)) { back = 0; run(); } },
    apply() { if (SOLO) return; // 스위치가 바뀌었을 때 (다른 탭에서 바뀐 것도)
      const on = cfg().sync; $('#s-sync')?.setAttribute('aria-checked', on); const w = $('#s-wipe'); if (w) w.hidden = on;
      if (on) { if (state === 'off') { dirty = true; back = 0; opening = null; run(); } } else { clearTimeout(timer); if (!busy) set('off'); }
    },
    async wipe() { // 온라인 사본만 지우기 (스위치가 꺼져 있을 때만). 올리던 것이 끝난 뒤, 다른 기기도 막고 지워요
      wiping = true;
      try {
        clearTimeout(timer); await running; const why = await open(); if (why) { opening = null; throw Error(why); }
        for (let n = 0; ; n++) try {
          return await locked(async hold => {
            const s = await lim(col.get()); if (s.metadata?.fromCache) throw Error('온라인에 닿지 못했어요.'); let c = 0;
            for (const d of s.docs) if (d.id !== LOCK) { await hold(); await lim(col.doc(d.id).delete()); c++; } return c;
          });
        } catch (e) { if (e?.code !== 'busy' || n > 20) throw e; await wait(Math.min(Math.max(300, e.at - Date.now()), 3e3)); }
      } finally { wiping = false; if (cfg().sync) { dirty = true; run(); } }
    },
    get label() { return demo ? '예시' : SOLO ? (storeBad && (!canWrite || storeBad === FULL) ? '저장 안 됨' : '') : state === 'ok' ? '저장됨' : state === 'up' ? '온라인에 올리는 중' : storeBad && (!canWrite || storeBad === FULL) ? '저장 안 됨' : '폰에만 저장됨'; },
    get why() { return state === 'ok' ? `${new Date(last).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}에 온라인과 맞췄어요.` : detail; }, get state() { return state; }
  };
  return api;
})();

// ── 알림
let toastT = 0, wide0 = innerWidth;
const hideToast = () => { clearTimeout(toastT); try { $('#toast').hidePopover(); } catch { } };
function toast(msg) { // 못 한 일만 알려요. 한 일은 화면에 그대로 보여요
  const t = $('#toast'); t.firstElementChild.textContent = msg; hideToast(); ($$('dialog[open]').pop() || document.body).append(t); // 창이 떠 있으면 그 안에 있어야 보여요
  try { t.showPopover(); } catch { } placeToast(); toastT = setTimeout(hideToast, 4000);
}
/* 알림 자리: 아래 막대(세트 끝·쉬기)는 어떤 때에도 가리지 않아요. 바로 위가 비어 있으면 거기, 원판이 있으면 맨 위 '오늘' 줄(누를 것이 없는 줄),
   창에서는 창 바로 위. 아래 줄이 바뀌거나 창이 닫히면 다시 자리를 잡아요 */
function placeToast() {
  const t = $('#toast'); if (!t.matches(':popover-open')) return; const d = t.closest('dialog'), H = innerHeight, h = t.offsetHeight, top = e => { const c = e?.getBoundingClientRect(); return c?.height ? c.top : H; };
  let y; if (d) { const f = top(d.querySelector('.f')), a = d.getBoundingClientRect().top; y = d.classList.contains('say') || a < h + 16 ? f - h - 8 : a - h - 8; }
  else {
    const app = $('#app'), up = app.classList.contains('up'); y = Math.min(top($('#rest')), top($('#tabs')), up ? top($('#pull')) : H) - h - 8;
    const free = v => ![...$$('main:not([hidden]) :is(button,summary,a,input)')].some(b => { const c = b.getBoundingClientRect(); return c.height && c.top < v + h && c.bottom > v; });
    if (!up && tab === 'log' && !free(y)) { const c = $('#d-main').getBoundingClientRect(), v = Math.max(4, c.bottom - h); if (c.top >= 0 && free(v)) y = v; }
  }
  t.style.top = Math.max(4, y) + 'px';
}
addEventListener('resize', () => { if (tab === 'log' && innerWidth !== wide0) { wide0 = innerWidth; renderDay(); } placeToast(); });
$('#logscroll').addEventListener('scroll', () => placeToast(), { passive: true });
function paintBanner() {
  const b = $('#banner'), k = !demo && !storeBad && unseen(), m = demo ? '예시 데이터예요. 저장되지 않아요.' : storeBad || (k ? '읽지 못한 기록이 있어요. 원본은 지우지 않고 따로 보관했어요.' : '');
  b.hidden = !m; b.innerHTML = m ? `<span>${esc(m)}</span>${demo ? '<button data-act="demo-off">나가기</button>' : k ? '<button data-act="seen">확인</button>' : ''}` : '';
}
function paintSync() { const b = $('#d-sub'); b.textContent = cloud.label; b.className = cloud.label === '저장 안 됨' ? '' : 'sr'; /* 잘못됐을 때만 보여요. 나머지는 설정에 */ const w = $('#sync-why'); if (w) w.textContent = `${cloud.label}. ${cloud.why}`; }

// ── 시트
function sheet(title, html, foot = '', o = {}) {
  const d = document.createElement('dialog'); d.setAttribute('aria-label', title); if (o.cls) d.className = o.cls;
  d.innerHTML = `<div class="h"><h2 tabindex="-1" autofocus>${esc(title)}</h2><button class="ic" data-x aria-label="닫기">${I.x}</button></div><div class="b">${html}</div><div class="f">${foot}</div>`;
  hideToast(); document.body.append(d); d.showModal(); d.querySelector('h2').focus({ preventScroll: true });
  d.addEventListener('close', () => { const t = $('#toast'); if (d.contains(t)) { const on = t.matches(':popover-open'); ($$('dialog[open]').pop() || document.body).append(t); if (on) try { t.showPopover(); } catch { } } d.remove(); placeToast(); o.onclose?.(); });
  d.addEventListener('click', e => { if (e.target.closest('[data-x]') || (e.target === d && !o.keep)) d.close(); });
  return d;
}
function confirmSheet(title, text, yes, fn) {
  const d = sheet(title, `<p>${esc(text)}</p>`, `<button class="btn line grow" data-x>그만두기</button><button class="btn act grow" id="yes">${esc(yes)}</button>`);
  d.querySelector('#yes').onclick = () => { d.close(); fn(); }; return d;
}
/* 여러 세트를 한꺼번에 지우는 단추: 한 번 누르면 묻고, 잠깐 뒤에 한 번 더 눌러야 지워요 */
function sure(b, fn, more = '') { let t = 0; const was = b.innerHTML; b.onclick = () => { if (!t) { t = performance.now(); setTimeout(() => { t = 0; b.classList.remove('sure'); b.innerHTML = was; }, 4000); b.classList.add('sure'); b.textContent = '한 번 더 누르면 지워요' + more; } else if (performance.now() - t > 400) fn(); }; }

// ── 세트 표기 (보조 턱걸이·딥스의 보조 무게는 음수로 저장돼요)
const assisted = (e, kg) => kg < 0 || (/^assisted_/.test(e?.id || '') && !(kg > 0));
const sign = (e, kg) => kg < 0 ? '보조 ' : e?.type === 'bodyweight' ? '+' : '';
function setText(s) {
  const e = D.byId(s.ex);
  if (s.sec != null) return `${s.kg ? kgf(s.kg) + 'kg, ' : ''}${secf(s.sec)}`;
  if (!s.kg) return `${s.reps}회`;
  return `${sign(e, s.kg)}${kgf(Math.abs(s.kg))}kg × ${s.reps}`;
}
const BAR = new Set('bench_press incline_bench_press decline_bench_press close_grip_bench squat front_squat deadlift sumo_deadlift rdl stiff_leg_deadlift rack_pull barbell_row pendlay_row overhead_press hip_thrust good_morning power_clean snatch thruster barbell_curl'.split(' '));
// 봉에 한쪽씩 끼울 원판. 20kg 봉 기준
function barText(ex, kg) {
  if (!BAR.has(ex) || !(kg >= 22.5)) return ''; let r = (kg - 20) / 2; const a = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (r >= p - 1e-9 && a.length < 12) { a.push(p); r -= p; }
  return Math.abs(r) < .01 ? `20kg 봉 한쪽에 ${a.join(' + ')}` : '';
}

// ── 쓰고 난 것은 남지 않게 (wip/left). 모두 기록에서 바로 알아내서, 쓰던 사람은 따로 적어 둔 것이 없어도 처음 보는 사람이 아니에요
/* 한 번이라도 넣거나 적은 사람: 기록, 루틴, 만든 운동, 지운 흔적, 넣은 적(batches 도장), 읽지 못한 원본 가운데 하나라도 있으면 */
const used = () => demo || !!(real.sets.length || real.routines.length || real.custom.length || real.days || real.st.batches || Object.keys(real.deleted).length || kept().length || real.unread);
/* 쓰는 법 한 줄은 오늘 말고 사흘을 쓰기 전까지만. 지운 날도 쓴 날이에요 */
const seasoned = () => { const t = today(), a = new Set(); for (const s of real.sets) if (s.date !== t) { a.add(s.date); if (a.size > 2) return true; } for (const k in real.deleted) { const d = iso(new Date(real.deleted[k].u)); if (d !== t) a.add(d); if (a.size > 2) return true; } return false; };
const hasToday = () => S.sets.some(s => s.date === today()) || !!getPlan()?.items.length;
const tidyRest = () => { if (RT.view() && !hasToday()) RT.stop(); }; // 오늘이 비면 쉴 것도 없어요
const lately = (min = 30) => { const t = today(); return S.sets.some(s => s.date === t && Date.now() - s.ts < min * 6e4); }; // 마지막 세트를 한 지 얼마 안 됐나

// ── 첫 화면: 오늘 할 루틴을 깔아 둬요. 보여 주기만 하고, '시작'을 눌러야 예정이 돼요 (test first)
/* 끝난 기간은 반복이 아니에요 */
const repOf = r => r.rep && (r.rep.all || !r.rep.to || r.rep.to >= today()) ? r.rep : null;
const LAID = 'gym.laid'; let laidOff = ''; // 오늘 무엇이든 넣었으면 그날은 다시 깔지 않아요
function laid() {
  const t = today(), key = (demo ? 'demo ' : '') + t; if (!demo && laidOff !== key) try { if (localStorage.getItem(LAID) === t) laidOff = key; } catch { }
  if (hasToday()) { if (laidOff !== key) { laidOff = key; if (!demo) try { localStorage.setItem(LAID, t); } catch { } } return null; } if (laidOff === key) return null;
  const one = ownDay(t); if (one) { const r = one.off ? null : dayR(t), items = r ? r.items.filter(i => i.sets.length && D.byId(i.ex)) : []; return items.length ? { ...r, items } : null; } // 이 날만 따로 짠 것이 먼저예요
  const w = at(t).getDay(), a = S.routines.filter(r => repOf(r) && r.items.some(i => D.byId(i.ex))).sort((x, y) => y.u - x.u); return a.find(r => r.rep.d?.includes(w)) || a.find(r => r.rep.all) || null;
}
function laidHtml(r) {
  const l = new Map(); routineItems(r).forEach(i => l.set(i.ex, [...(l.get(i.ex) || []), ...i.sets])); const rh = Math.max(56, Math.min(104, Math.floor((roomOf() - 72) / l.size) - 1));
  return `<div id="lay" class="${rh >= 72 ? 'airy' : ''}" style="--rh:${rh}px;--rk:${Math.min(innerWidth < 400 ? 1 : 1.5, (rh - 56) / 32)}"><div class="lh"><b>${esc(rname(r) || partsOf(r.items))}</b><button data-act="routines">다른 루틴</button></div><ul>${[...l].map(([ex, ss], n) => {
    const e = D.byId(ex), per = Math.ceil(ss.length / Math.ceil(ss.length / 15)), rows = []; for (let i = 0; i < ss.length; i += per) rows.push(`<span>${ss.slice(i, i + per).map((x, j) => `<i${n + i + j ? '' : ' class="nx"'}></i>`).join('')}</span>`);
    return `<li class="${isDb(e) ? 'dbl' : ''}"><b class="mn">${esc(exName(ex))}</b><span class="pips${ss.length > 15 ? ' two' : ''}" style="--n:${per}" aria-hidden="true">${rows.join('')}</span><span class="sr">${ss.length}세트</span><span class="mk">${headKg(e, ss[0])}</span></li>`;
  }).join('')}</ul></div>`;
}
/* 다 하고 나서 한 줄: 세트, 첫 세트부터 마지막 세트까지의 분, 새 기록. 모르는 것은 말하지 않아요 */
function dayLine(n) {
  const a = n.map(s => s.ts).sort((x, y) => x - y), m = Math.round((a[a.length - 1] - a[0]) / 6e4), split = a.some((v, i) => i && v - a[i - 1] > 54e5), t = today(), top = new Map(); // split: 한 시간 반 넘게 비면 두 번에 나눠 한 날이라 시간을 몰라요
  for (const s of S.sets) if (s.date < t && (s.kg || D.byId(s.ex)?.type !== 'weight')) top.set(s.ex, Math.max(top.get(s.ex) ?? -1e9, s.kg)); // 무게를 안 적은 세트는 견줄 것이 없어요
  const best = new Set(n.filter(s => top.has(s.ex) && s.kg > top.get(s.ex)).map(s => s.ex)).size;
  return [`${n.length}세트`, m >= 5 && !split && `${m}분`, best && `새 기록 ${best}개`].filter(Boolean).join(' · ');
}

// ── 기록 화면
/* 운동의 차례는 새로 적어 두는 것이 없어요. 오늘 = gym.plan의 items 차례(한 것도 자리가 생겨요), 기록끼리는 늘 그랬듯 ts 차례. 그래서 지난 날, 백업, 다른 기기, 옛 버전이 모두 같은 차례로 읽어요 */
let reseat = false, lineup = null; // reseat: 이번에 그릴 때는 보이던 차례를 지키지 않아요. lineup: 그리는 도중의 새 차례
function settle(p, order) { // 오늘의 모든 운동에 자리를 주고 이 차례로. 세트와 원판은 그대로
  if (!p.ah) seat(p, S.sets.filter(s => s.date === p.date).map(s => s.ex)); const at = i => { const k = order.indexOf(i.ex); return k < 0 ? 1e3 : k; };
  p.items = p.items.map((i, n) => [at(i), n, i]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(([, , { ts, ...i }]) => i); return p;
}
function retime(d, order) { // 그날 기록의 ts를 모아 새 차례대로 다시 나눠 줘요. 한 운동 안의 차례는 그대로. 벌써 그 차례면 아무것도 안 바꿔요
  const g = byEx(S.sets.filter(s => s.date === d)), now = [...g.keys()], want = [...order.filter(x => g.has(x)), ...now.filter(x => !order.includes(x))]; if (now.join() === want.join()) return false;
  const t = [...g.values()].flat().map(s => s.ts).sort((x, y) => x - y); for (let i = 1; i < t.length; i++) t[i] = Math.max(t[i], t[i - 1] + 1);
  want.flatMap(x => g.get(x)).forEach((s, i) => { if (s.ts !== t[i]) Object.assign(s, { ts: t[i], u: Math.max(Date.now(), s.u + 1) }); }); return true;
}
const QUICK = { T: 170, q: t => 1 - (1 - Math.min(1, t / 170)) ** 3, late: () => 1, bar: () => 1, hold: 0 };
function reorder(order, ex) { // 끌어 놓은 뒤. 재던 쉬는 시간, 크게 열린 운동, 저장한 루틴은 그대로
  if (born !== today()) return rollover(); if (!demo) pull(); const t = today(), l = order.map(x => [x, ghosts.get(x)]);
  if (day === t) setPlan(settle(getPlan() || { date: t, name: '', items: [] }, order)); else if (day > t && planOn(day)) setPlan(settle(planOn(day), order)); const moved = retime(day, order);
  if (day !== t) { const g = byEx(S.sets.filter(s => s.date === day)); let at = Math.max(0, ...S.sets.filter(s => s.date === day).map(s => s.ts)) + 1; for (const [x, o] of l.reverse()) if (g.has(x)) at = g.get(x)[0].ts; else if (o) o.ts = at -= .01; } // 맨 봉은 다음 운동 바로 앞에
  else if (folded(t)) { const k = bigOf(t), todo = openSlots(getPlan()); if (todo.length && !(todo.some(o => o.ex === k) && S.sets.some(s => s.date === t && s.ex === k))) setBig(order.find(x => todo.some(o => o.ex === x)) || todo[0].ex, t, true); } // 접어 두었으면 차례는 위에서부터. 하던 운동은 마저
  reseat = true; scene = calm() ? null : was => SN.flip(was, QUICK); openAt = performance.now(); moved ? changed() : render(); scene = null;
  const el = rowEl(ex); if (el) { el.classList.add('landed'); setTimeout(() => el.classList.remove('landed'), 200); }
}
/* 다른 운동으로: 안 한 세트만 그 자리에서 새 운동의 것이 돼요. 횟수와 세트 수는 그대로, 무게는 새 운동의 지난번. 한 세트는 원래 운동에 남고, 새 운동은 바로 밑에 */
function swapEx(ex, to) {
  rollover(); const t = day, e = D.byId(to), p = planOn(t); if (!e || to === ex) return;
  if (t < today()) { // 지난 날: 잘못 적은 운동의 이름만 바로잡아요. 무게와 횟수는 그날 한 그대로
    if (!demo) pull(); const a = S.sets.filter(s => s.date === t && s.ex === ex); if (a.some(s => (s.sec != null) !== (e.type === 'time'))) return toast(e.type === 'time' ? '횟수로 적은 기록이라 시간을 재는 운동으로는 못 바꿔요' : '시간으로 적은 기록이라 횟수를 세는 운동으로는 못 바꿔요');
    a.forEach(s => { s.ex = to; s.u = Math.max(Date.now(), s.u + 1); }); if (bigOf(t) === ex) setBig(to, t, folded(t)); buzz(14); return changed();
  }
  if (!p) return; const order = $$('#day .ex').map(x => x.dataset.ex), its = () => p.items.filter(i => i.ex === ex); settle(p, order);
  const isDone = x => done(x) || isMirror(x), bare = its().find(i => i.last)?.last, left = its().flatMap(i => i.sets.filter(x => !isDone(x))); if (!left.length && !bare) return;
  const ref = firstSets(to), fit = (x, n) => { const r = ref[Math.min(n, ref.length - 1)], timed = r.sec != null; return { kg: r.kg || 0, reps: timed ? null : x.reps ?? r.reps ?? 10, sec: timed ? x.sec ?? r.sec : null }; };
  const sets = left.map((x, n) => ({ ...x, ...fit(x, n), id: null, ...(p.ah && { own: undefined }) })), have = p.items.findLast(i => i.ex === to), was = bigOf(t) === ex, f = folded(t);
  its().forEach(i => { i.sets = i.sets.filter(isDone); delete i.last; }); const at = p.items.findLastIndex(i => i.ex === ex);
  if (have) { have.sets.push(...sets); if (have.sets.length) delete have.last; } else p.items.splice(at + 1, 0, sets.length ? { ex: to, sets } : { ex: to, sets, last: fit(bare, 0) });
  p.items = p.items.filter(i => i.sets.length || i.last); if (was) { hopT = clearTimeout(hopT); setBig(to, t, f); } setPlan(p); buzz(14); reseat = true; openAt = performance.now(); render();
}
function swapSheet(ex) {
  const seen = {}; S.sets.forEach(s => { seen[s.ex] = 1; }); const have = $$('#day .ex').map(x => x.dataset.ex), kgs = id => { const s = lastOf(id)?.pop(), e = D.byId(id); return !s ? '' : s.kg ? `${sayKg(e, s)}${kgName(e, s)}kg` : setText(s); };
  const d = sheet('다른 운동으로', `<div class="plist swp">${window.GymSwap.near(ex, have, seen).map(id => `<div class="pr"><button data-ex="${esc(id)}">${thumb(id)}<b>${esc(exName(id))}</b><span>${esc(kgs(id))}</span></button></div>`).join('')}</div><button class="go" id="sw-all"><span>모든 운동</span>${I.cv}</button>`, '', { cls: 'tall' });
  d.querySelector('.plist').onclick = e => { const b = e.target.closest('[data-ex]'); if (b) { d.close(); swapEx(ex, b.dataset.ex); } }; d.querySelector('#sw-all').onclick = () => { d.close(); picker('다른 운동으로', id => swapEx(ex, id)); };
}
let day = today(), tab = 'log', born = today();
const byEx = list => { const m = new Map(); [...list].sort((a, b) => a.ts - b.ts).forEach(s => m.has(s.ex) ? m.get(s.ex).push(s) : m.set(s.ex, [s])); return m; };
const EG = ['벤치프레스 60kg 10회 3세트', '턱걸이 10회 8회 6회', '플랭크 1분 3세트'];
// 이름을 한 번 눌러 보면 안내는 사라져요
let tipSeen = false;
const tipDone = () => { try { return tipSeen || !!localStorage.getItem('gym.tip'); } catch { return tipSeen; } };
const tipUsed = () => { tipSeen = true; try { localStorage.setItem('gym.tip', '1'); } catch { } if (/^이름을/.test($('#tip')?.textContent)) $('#tip').remove(); };


/* 할 운동(예정). 넣은 것은 한 것이 아니에요: 말한 세트도 루틴도 여기 먼저 들어오고, 원판을 눌러 끝낸 세트만 기록(S.sets)이 돼요.
   {date, name, items:[{ex, sets:[{kg,reps,sec,id,k,own}]}]}  id = 그 칸을 채운 기록, k = 칸 이름표, own = 루틴이 아니라 직접 넣은 것
   세트를 다 뺀 운동은 {ex, sets:[], last:{kg,reps,sec}, ts?}로 남아요: 이름과 무게와 맨 봉. 오늘만, 어디에서도 세지 않고, 옛 버전은 그냥 지나쳐요. ts = 예정에 없던 운동의 차례.
   날이 바뀌면 안 한 것만 LATE로 옮겨 이레 동안 물어봐요. 그동안에도 어디에서도 세지 않아요. */
let plan = null, planDemo = null, late = [];
const KEEPD = 7;
function cleanPlan(o) {
  const r = o && okDate(o.date) && cleanRoutine({ id: 'r_plan', name: String(o.name || '') || '-', items: o.items }); if (!r) return null;
  const one = (ex, x) => cleanRoutine({ id: 'r_x', name: '-', items: [{ ex, sets: [x] }] })?.items[0]?.sets[0], now = o.date === today();
  const items = (Array.isArray(o.items) ? o.items : []).slice(0, 80).filter(i => i && typeof i.ex === 'string' && i.ex && i.ex.length <= 64).map(i => ({ ex: i.ex, sets: (Array.isArray(i.sets) ? i.sets : []).slice(0, 60).map(x => { const c = one(i.ex, x); return c && { ...c, id: typeof x.id === 'string' ? x.id : null, k: typeof x.k === 'string' && /^p_[\w-]{1,60}$/.test(x.k) ? x.k : rid('p_'), ...(x.own === true && { own: true }) }; }).filter(Boolean), ...(now && i.last && one(i.ex, i.last) && { last: one(i.ex, i.last) }), ...(now && num(i.ts, 1, 1e14) && { ts: i.ts }) })).filter(i => i.sets.length || i.last);
  return { date: o.date, name: typeof o.name === 'string' ? D.routineName(o.name.trim()).slice(0, 40) : '', items, ...(num(o.t, 1, 1e14) && { t: o.t }) };
}
const readKey = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
function loadPlan() { plan = cleanPlan(readKey(PLAN)); const a = readKey(LATE); late = (Array.isArray(a) ? a : []).map(cleanPlan).filter(Boolean); }
/* 앞날: 그날 짠 것(days)이 요일 루틴보다 먼저. 요일 루틴은 날마다 적어 두지 않고 볼 때마다 만들어요. 손대면 그날 것이 돼요.
   planOn(d) = 그날의 예정. 앞날 것에는 ah가 붙고, setPlan은 그것을 언제나 days에만 저장해요 (gym.plan에는 절대 안 가요) */
const ownDay = d => { const e = S.days?.[d]; return e && (e.off || e.items) ? e : null; };
const weekly = d => { const w = at(d).getDay(); return S.routines.filter(r => r.rep?.d?.includes(w) && (!r.rep.to || r.rep.to >= d) && r.items.some(i => D.byId(i.ex))).sort((a, b) => b.u - a.u)[0] || null; };
const dayR = d => { const e = ownDay(d), r = e?.r && S.routines.find(x => x.id === e.r && x.items.length); return e ? { ...(r || { id: '', name: e.name, items: e.items }), day: d } : null; };
const penned = d => { const e = ownDay(d); return e ? e.off ? null : dayR(d) : weekly(d); };
const aheadC = new Map();
function aheadPlan(d) {
  const r = penned(d), items = r ? routineItems(r, d) : []; if (!items.length) { aheadC.delete(d); return null; }
  const key = JSON.stringify([ownDay(d)?.u, r.id, items.map(i => [i.ex, i.last, i.each, i.sets.map(x => [x.kg, x.reps, x.sec])])]), c = aheadC.get(d); if (c?.key === key) return c.p;
  const p = { ah: true, date: d, name: rname(r), items }; aheadC.set(d, { key, p }); return p;
}
const planOn = d => { const t = today(); return d === t ? getPlan() : d > t ? aheadPlan(d) : null; };
function putDay(d, e) { if (!demo) pull(); S.days = { ...S.days, [d]: { u: Math.max(Date.now(), (S.days?.[d]?.u || 0) + 1), ...e } }; aheadC.delete(d); if (!demo) persist(); }
const dropDay = d => { if (S.days?.[d]) putDay(d, {}); };
function setAhead(p) { // 다 빼면 그날은 비어요: 요일 루틴이 있는 날이면 쉬는 날
  if (p.date < today()) return; if (!p.items.length) return weekly(p.date) ? putDay(p.date, { off: true }) : dropDay(p.date);
  putDay(p.date, { name: p.name, items: p.items.map(i => ({ ex: i.ex, sets: i.sets.map(x => ({ ...shape(x), k: x.k, ...(x.own && { own: true }) })), ...(i.each && { each: true }), ...(!i.sets.length && i.last && { last: shape(i.last) }) })) });
}
const handMade = d => { const e = ownDay(d); return e && !e.off && !e.r ? e.items.reduce((a, i) => a + i.sets.length, 0) : 0; };
/* 치우기: 그날 짠 것을 치우면 요일 루틴이, 요일 루틴을 치우면 그날만 쉬는 날 */
function clearDay(d) { ownDay(d) ? dropDay(d) : weekly(d) && putDay(d, { off: true }); dayFresh = true; render(); }
const aheadHave = ks => [...new Set([day, ...Object.keys(S.days || {})])].filter(d => d > today()).map(planOn).filter(p => p?.items.some(i => i.sets.some(x => ks.includes(x.k))));
const partsOf = items => mday(C.make(items.flatMap(i => i.sets.map(() => ({ ex: i.ex, date: '2000-01-01', ts: 0, kg: 0, reps: 1, sec: null }))), { body: 70, today: '2000-01-01' }).label('2000-01-01'), '');
const near = d => d === shift(today(), 1) ? '내일' : md(d), nearD = d => `${d === shift(today(), 1) ? '내일, ' : ''}${mdy(d)}`;
const getPlan = () => { const p = demo ? planDemo : plan; return p && p.date === today() ? p : null; };
function setPlan(p) { if (p?.ah) return setAhead(p); if (p && !p.items.length) p = null; if (demo) { planDemo = p; return; } plan = p; if (holding) return; try { p ? localStorage.setItem(PLAN, JSON.stringify(p)) : localStorage.removeItem(PLAN); } catch { } }
function setLate(a) { late = a; if (holding) return; try { a.length ? localStorage.setItem(LATE, JSON.stringify(a)) : localStorage.removeItem(LATE); } catch { } }
const done = x => !!(x.id && setById(x.id));
/* 원판은 넣은 차례 그대로: 오늘 기록마다 plan에 자리가 있어요. 예정 없이 바로 적은 세트의 자리는 k = 'p_'+기록 id (mirror): 기록이 없어지면 함께 없어지고 예정이 되지 않아요 */
const isMirror = x => !!x.id && x.k === 'p_' + x.id, mirror = s => ({ ...shape(s), id: s.id, k: 'p_' + s.id, own: true });
function seat(p, exs, skip = []) { // 자리 없는 오늘 기록에 자리를. exs: 운동이 plan에 없어도 만들어요 (ts = 그 운동의 차례)
  p.items.forEach(i => { i.sets = i.sets.filter(x => !isMirror(x) || setById(x.id)); }); const have = new Set(p.items.flatMap(i => i.sets.map(x => x.id)));
  for (const s of S.sets.filter(s => s.date === p.date && !have.has(s.id) && !skip.includes(s.id)).sort((a, b) => a.ts - b.ts)) {
    let it = p.items.find(i => i.ex === s.ex); if (!it) { if (!exs?.includes(s.ex)) continue; p.items.push(it = { ex: s.ex, sets: [], ts: s.ts }); }
    it.sets.splice(it.sets.findLastIndex(x => setById(x.id)?.ts <= s.ts) + 1, 0, mirror(s)); delete it.last;
  }
}
/* 지난 날과 다른 기기는 ts 차례로 보여요. 순서를 건너뛰어 끝냈으면 그 운동 안에서 ts만 자리 차례로 바꿔 끼워요 */
function inOrder(p) {
  for (const ex of new Set(p.items.map(i => i.ex))) {
    const a = p.items.filter(i => i.ex === ex).flatMap(i => i.sets).map(x => setById(x.id)).filter(s => s?.date === p.date), t = a.map(s => s.ts); if (t.every((v, i) => !i || v >= t[i - 1])) continue;
    t.sort((x, y) => x - y).forEach((v, i) => { if (a[i].ts !== v) Object.assign(a[i], { ts: v, u: Math.max(Date.now(), a[i].u + 1) }); });
  }
}
const openSlots = p => p ? p.items.flatMap((it, a) => it.sets.map((x, b) => ({ x, a, b, ex: it.ex }))).filter(o => !done(o.x) && !isMirror(o.x)) : [];
const leftOver = p => ({ ...p, items: p.items.map(i => ({ ex: i.ex, sets: i.sets.filter(x => !isMirror(x) && !(x.id && real.sets.some(s => s.id === x.id))), ...(p.date === today() && i.last && !i.sets.length && !real.sets.some(s => s.date === p.date && s.ex === i.ex) && { last: i.last, ...(i.ts && { ts: i.ts }) }) })).filter(i => i.sets.length || i.last) }); // 안 한 것만. 빈 운동은 오늘 것만
/* 세트를 다 빼도 운동은 남아요. 기록을 지우기 바로 전에 불러요. drop: 그 세트가 채운 칸도 함께 빼기. 지난 날의 빈 운동은 보고 있는 동안만(ghosts) */
const ghosts = new Map();
function keepEx(ids, drop) {
  const t = today(), a = ids.map(setById).filter(Boolean), p = getPlan() || { date: t, name: '', items: [] };
  for (const s of a) {
    const more = S.sets.some(q => q.date === s.date && q.ex === s.ex && !ids.includes(q.id)); if (s.date !== t) { if (!more && s.date === day) ghosts.set(s.ex, { last: shape(s), ts: s.ts }); continue; }
    seat(p, [s.ex]); const all = p.items.filter(i => i.ex === s.ex); all.forEach(i => { i.sets = i.sets.filter(x => x.id !== s.id || !drop && !isMirror(x)); });
    if (!more && all.every(i => !i.sets.length)) all[0].last = shape(s);
  }
  p.items = p.items.filter(i => i.sets.length || i.last); setPlan(p);
}
function retire() { // 지난 날의 예정은 따로 두고, 이레가 지나면 치워요
  const t = today(); let a = late.filter(p => p.date < t && p.date >= shift(t, -KEEPD));
  if (plan && plan.date !== t) { const o = leftOver(plan); if (o.items.length && o.date < t && o.date >= shift(t, -KEEPD)) a = [...a.filter(p => p.date !== o.date), o]; plan = null; try { localStorage.removeItem(PLAN); } catch { } }
  if (JSON.stringify(a) !== JSON.stringify(late)) setLate(a);
}
const slotByKey = k => { for (const p of [getPlan(), ...(/^p_/.test(k) ? aheadHave([k]) : [])]) { const o = openSlots(p).find(o => o.x.k === k); if (o) return { ...o.x, ex: o.ex, date: p.date, plan: true }; } return null; };
function addPlan(list, stay) { // [{ex,date,kg,reps,sec}] → 그날(오늘이나 앞날) 할 운동에 넣기. stay: 손가락 밑의 화면을 밀지 않게 안내 줄은 그대로
  const ks = []; for (const d of new Set(list.map(x => x.date))) { const mine = list.filter(x => x.date === d), ah = d > today(), p = planOn(d) || { ...(ah && { ah }), date: d, name: '', items: [] };
  if (!ah) seat(p, mine.map(x => x.ex)); for (const x of mine) { let it = p.items.findLast(i => i.ex === x.ex); if (!it) p.items.push(it = { ex: x.ex, sets: [] }); const k = rid('p_'); it.sets.push({ kg: x.kg || 0, reps: x.reps, sec: x.sec, id: null, k, own: true }); delete it.last; ks.push(k); }
  if (!ah) onGoing(d); setPlan(p); } if (ks.length) { if (!demo) pull(); S.batches = [...S.batches, ks].slice(-20); if (!demo) { stamp('batches'); persist(); } } if (!stay) dayFresh = true; render(); return ks;
}
function dropSlots(ks, gone) { // gone: 비게 된 운동까지 (예정 치우기, 잘못 들은 것 바꾸기). 아니면 맨 봉으로 남아요
  if (!ks.length) return; for (const p of [getPlan(), ...aheadHave(ks)].filter(Boolean)) {
  p.items.forEach(i => { const x = i.sets.filter(x => ks.includes(x.k)).pop(); if (!x) return; i.sets = i.sets.filter(x => !ks.includes(x.k)); if (!gone && !i.sets.length && !S.sets.some(s => s.date === p.date && s.ex === i.ex)) i.last = shape(x); });
  p.items = p.items.filter(i => i.sets.length || i.last); setPlan(p); } tidyRest(); render();
}
/* 넣기의 한 길: 지난 날의 것과 이미 한 것은 기록으로, 나머지는 할 운동으로. 앞날 것은 무엇이라고 말했든 예정이에요 */
function enter(list, did) {
  const t = today(), rec = list.filter(x => x.date < t || did && x.date === t), todo = list.filter(x => !rec.includes(x)), was = iron.keys(), here = list.find(x => x.date === day), want = here && !openSlots(day === t ? getPlan() : null).some(o => o.ex === bigOf(day)) && here.ex;
  const ids = rec.length ? addSets(rec) : [], ks = todo.length ? addPlan(todo) : []; if (want && bigOf(day) !== want) { setBig(want, day, folded()); if (tab === 'log') renderDay(); } const ah = !rec.length && todo[0]?.date; if (ah > t && ah !== day && tab === 'log' && todo.every(x => x.date === ah)) go(ah); /* 앞날에 넣었으면 그날을 보여 줘요 */ iron.land([...ids, ...ks], was); return { ids, ks };
}
/* 넣은 것은 화면에 바로 보여요. 저장하지 못했을 때만 알려요 */
function entered(r) {
  if (r.ids.length + r.ks.length && !demo && (storeBad === FULL || !canWrite)) toast(`${r.ids.length + r.ks.length}세트를 화면에만 적었어요. 휴대폰에는 저장하지 못했어요`);
}
/* 적은 세트마다 자리를 정해요. slot: 눌러서 채운 칸. 없으면 이미 했다고 적은 것: 예정한 운동이면 그 칸을, 빈 칸이 없으면(slot이 []일 때도) 그 운동의 맨 끝에 */
function place(ids, slot) {
  if (slot) [].concat(slot).forEach((x, i) => { if (ids[i]) x.id = ids[i]; }); const p = getPlan(); if (!p) return;
  for (const s of ids.map(setById)) {
    if (s?.date !== p.date || p.items.some(i => i.sets.some(x => x.id === s.id))) continue; seat(p, null, ids);
    const o = !slot && openSlots(p).find(q => q.ex === s.ex), it = p.items.findLast(i => i.ex === s.ex); if (o) o.x.id = s.id; else if (it) { it.sets.push(mirror(s)); delete it.last; }
  }
  setPlan(p); inOrder(p);
}
/* 끝낸 원판을 다시 예정으로. 그 자리, 그 무게와 횟수 그대로. 그 세트가 시작한 쉬기는 조용히 멈춰요 */
function toPlan(id) {
  const s = setById(id), t = today(); if (!s || s.date !== t) return; const p = getPlan() || { date: t, name: '', items: [] }; seat(p, [s.ex]);
  const x = p.items.flatMap(i => i.sets).find(x => x.id === id); if (!x) return; Object.assign(x, shape(s), { id: null }); onGoing(t); setPlan(p);
  if (bigOf(t) === s.ex && !folded(t)) { hopT = clearTimeout(hopT); keepBig(s.ex, t); } removeIds([id]); // 다 한 운동이었으면 다시 이 운동 차례
}
function doAll(ex) {
  rollover(); const p = getPlan(), o = openSlots(p).filter(o => o.ex === ex); if (!o.length) return;
  addSets(o.map(q => ({ ex, date: today(), kg: q.x.kg, reps: q.x.reps, sec: q.x.sec })), o.map(q => q.x)); setPlan(p); hopSoon();
}
const LATEOFF = 'gym.lateoff', LATEDAY = 'gym.lateday', jot = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }; let lateSeen = ''; // LATEOFF: 예전 버전에서 닫아 둔 날까지. LATEDAY: 이 줄이 나온 날 (그날은 백업 줄을 안 보여요)
function lateLine(tidy = true) { // 아침의 한 줄 '어제 남은 11세트 ›'. tidy: 줄을 치워도 되는 때. 누르는 도중에는 화면을 밀지 않아요
  const el = $('#late'), t = today(), p = !demo && day === t && late.length ? late[late.length - 1] : null, was = el.hidden;
  el.hidden = !p || jot(LATEOFF) >= p.date || hasToday() && (tidy || el.hidden); if (el.hidden) { el.innerHTML = ''; if (!was) notice(); return; }
  const say = `${p.date === shift(t, -1) ? '어제' : mdy(p.date) + '에'} 남은 ${p.items.reduce((a, i) => a + i.sets.length, 0)}세트`; if (lateSeen !== t) { lateSeen = t; try { localStorage.setItem(LATEDAY, t); } catch { } }
  el.innerHTML = oneLine(say); notice();
  el.firstChild.onclick = () => {
    const off = () => { setLate(late.filter(q => q !== p)); lateLine(); };
    pair(say, [...new Set(p.items.filter(i => i.sets.length).map(i => exName(i.ex)))].join(', '), '했어요', '지우기', () => { addSets(p.items.flatMap(i => i.sets.map(x => ({ ex: i.ex, date: p.date, kg: x.kg, reps: x.reps, sec: x.sec })))); off(); }, off);
  };
}
/* 첫 화면의 한 줄과 그 창: 큰 단추 하나, 그 밑에 글자 하나 */
const oneLine = t => `<button class="ol"><span>${esc(t)}</span>${I.cv}</button>`;
function pair(title, text, yes, no, a, b) { const d = sheet(title, `<p class="lead">${esc(text)}</p>`, `<button class="btn act" id="yes">${yes}</button><button class="quiet" id="no">${no}</button>`, { cls: 'ask' }); d.querySelector('#yes').onclick = () => { d.close(); a(); }; d.querySelector('#no').onclick = () => { d.close(); b(); }; }
/* 예정한 세트를 끝내면(go) 바로 쉬어요. 재고 있었어도 처음부터. 예정이 더 없으면 시작하지 않고 단추만 */
function rest(ids, go) { // 오늘, 한 가지 운동을 적었을 때만 쉬기 단추를 내놓아요 (지난 운동을 몰아 적을 때는 빼고). 이미 재고 있으면 그대로 둬요
  const a = ids.map(setById).filter(Boolean), r = cfg().rest; if (!r.on || !a.length || a.some(s => s.date !== today() || s.ex !== a[0].ex)) return;
  go = go && r.go; if (!go && ['run', 'hold'].includes(RT.view()?.phase)) return;
  const p = getPlan(); RT[go && (openSlots(p).length || !p?.t) ? 'start' : 'ready']( /* 루틴이나 짜 둔 날(t)은 마지막 세트로 끝. 그때그때 적는 날에만 마지막 뒤에도 쉬어요 */ r.ex[a[0].ex] || r.sec, ids);
}

const unit = (v, u) => `<b class="nu">${v}</b><small>${u}</small>`;
const short = s => s < 100 ? [s, '초'] : s % 60 ? [`${Math.floor(s / 60)}:${pad(s % 60)}`, ''] : [s / 60, '분'];
function kgHtml(e, kg, timed) {
  if (!kg) return e?.type === 'weight' && !timed ? unit(0, 'kg') : `<span class="bw">${timed ? '시간' : '맨몸'}</span>`;
  return (assisted(e, kg) ? '<small class="as">보조</small>' : '') + unit((e?.type === 'bodyweight' && kg > 0 && !assisted(e, kg) ? '+' : '') + kgf(Math.abs(kg)), 'kg');
}
const plateNum = x => { if (x.sec == null) return `<b class="nu">${x.reps}</b>`; const [v, u] = short(x.sec); return `<b class="nu t">${v}</b>${u && `<small>${u}</small>`}`; };
/* 기록 화면: 지금 하는 운동 하나는 크게(옆에서 본 봉, 원판 하나 = 한 세트), 나머지는 같은 자리에 한 줄로(이름, 세트마다 작은 칸, 무게).
   원판은 무게만큼 크고, 숫자는 횟수, 무게는 바뀌는 곳 아래에. 예정도 한 것도 속이 찬 쇠, 한 것에는 띠를 칠해요: <html data-band> = 설정의 띠 색 (boot.js, css).
   손짓은 큰 것에만. rows = 지금 화면의 운동들 (손짓이 읽어요) */
const rows = new Map(), bk = (d, ex) => `${d}|${ex}`;
/* 무엇이 큰가: 날마다 하나. {날짜: 운동 | '' 모두 한 줄 | '-운동' 직접 접어 둠: 할 차례는 그 운동이지만 아무것도 저절로 안 열려요}. 휴대폰에만, 요즘 열흘 것만 */
const BIG = 'gym.big'; let focus = {}, focusDemo = {}, hopT = 0;
const bigRaw = d => (demo ? focusDemo : focus)[d], folded = (d = day) => bigRaw(d)?.[0] === '-', bigOf = (d = today()) => bigRaw(d)?.replace(/^-/, '');
function keepBig(ex, d) { if (demo || d > today()) return; const o = { ...focus, [d]: ex }; if (ex == null) delete o[d]; const k = Object.keys(o).sort().slice(-10); try { localStorage.setItem(BIG, JSON.stringify(Object.fromEntries(k.map(x => [x, o[x]])))); } catch { } }
function setBig(ex, d = day, fold) { if (fold) ex = '-' + (ex || ''); const o = demo ? focusDemo : focus; if (ex == null) delete o[d]; else o[d] = ex; keepBig(ex, d); }
function loadBig() { const o = readKey(BIG); focus = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (okDate(k) && typeof v === 'string' && v.length <= 65) focus[k] = v; }
function pickBig(l, todo) { // l: 이 날의 운동들. 하나뿐이면 언제나 크게
  const k = bigOf(day), f = folded(), v = l.length === 1 ? l[0] : k && l.includes(k) ? k : todo.length ? nextSlot().ex : ''; if (v !== k) setBig(v, day, f); return f ? '' : v;
}
const box = $('#logscroll'), rectOf = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; };
const SN = window.GymSnatch; // 움직임은 모두 js/snatch.js
const rowEl = ex => $$('#day .ex').find(x => x.dataset.ex === ex), lifted = ex => { const el = tab === 'log' && rowEl(ex); return el && rows.has(ex) ? SN.take(el, rows.get(ex).qs.map(q => q.x.kg)) : null; };
/* 다른 운동을 크게. 누른 줄은 손가락 밑에 그대로 있고, 다 보일 만큼만 움직여요. auto: 저절로 넘어갈 때는 보던 자리를 지켜요 */
/* hand: 다 한 운동에서 다음 운동으로 넘어갈 때(저절로, 다음 운동)만 바벨이 채어 올라가고 다음 바벨이 앉아요 */
function openBig(ex, auto, fold, key, hand) { // fold: 그 운동을 한 줄로 접기. 그 줄이 있던 자리에 남아요
  hopT = clearTimeout(hopT); const from = folded() ? '' : bigOf(day); if (from === ex && !fold) return; const o = hand && !fold && from && rowEl(from)?.classList.contains('big') ? lifted(from) : null; setBig(ex, day, fold); openAt = performance.now();
  renderDay(was => {
    const v = rectOf(box), top = v.y + 8, end = v.y + v.h - 8, el = ex && $$('#day .ex').find(x => x.dataset.ex === ex), seen = (a, m = 0) => a && a.at.y + a.at.h > v.y + m && a.at.y < v.y + v.h;
    if (el && (!auto || seen(was.get(from), 72))) { const r = rectOf(el); let y = auto || o && seen(was.get(from)) ? r.y : was.get(ex)?.at.y ?? r.y; y = Math.max(top, Math.min(y, end - r.h)); box.scrollTop += r.y - y; }
    else { const x = $$('#day .ex').find(x => x.dataset.ex !== ex && (!auto || x.dataset.ex !== from) && seen(was.get(x.dataset.ex))); if (x) box.scrollTop += rectOf(x).y - was.get(x.dataset.ex).at.y; }
    if (fold) { const z = $$('#day .ex').pop(); if (rectOf(z).y + rectOf(z).h + box.scrollTop <= v.y + v.h) box.scrollTop = 0; } // 접어서 다 들어오면 하루를 처음부터
  }, o && (was => SN.next(o, from, was, rows.get(ex)?.last.kg)));
  cycle(); if (key) $$('#day .ex').find(x => x.dataset.ex === ex)?.querySelector('[data-big],.fold')?.focus({ preventScroll: true }); // 자판으로 눌렀으면 초점도 그 자리에
}
/* 화면을 새로 열 때와 세트 끝을 누를 때만: 큰 운동이 잘려 있으면 다 보이게 */
function seeBig(soft, ex = bigOf(day)) { const el = $('#day .ex.big') || folded() && $$('#day .ex').find(x => x.dataset.ex === ex); if (!el) return; const r = rectOf(el), v = rectOf(box); const d = r.y + r.h > v.y + v.h - 8 ? Math.min(r.y + r.h - v.y - v.h + 8, r.y - v.y - 8) : r.y < v.y ? r.y - v.y - 8 : 0; if (d) box.scrollBy({ top: d, behavior: soft && !calm() ? 'smooth' : 'instant' }); }
/* 큰 운동의 세트를 다 하면: 띠가 칠해진 것을 보고 나서(쉬기가 시작될 때) 다음 운동이 커져요. 다 끝났으면 모두 한 줄로.
   손가락이 닿아 있거나 화면이 넘어가는 중이거나 창이 떠 있으면 기다려요. 새로고침해도 다음 것이 커요 */
const REST1 = 1100; let fingers = 0, stirAt = -1e9;
/* 막 바뀐 화면(400ms)에 닿은 손가락은 바뀌기 전 것을 누르려던 거예요: 원판·무게·세트 끝에 안 들어요. 저절로 바뀌었으면 줄도 안 열려요 */
let openAt = -1e9, early = false;
addEventListener('pointerdown', () => { early = performance.now() - openAt < 400; }, true);
['touchstart', 'touchend', 'touchcancel'].forEach(t => addEventListener(t, e => { fingers = e.touches.length; stirAt = performance.now(); }, { capture: true, passive: true }));
['pointerdown', 'pointerup', 'pointercancel'].forEach(t => addEventListener(t, e => { if (e.pointerType === 'mouse') { fingers = +(t === 'pointerdown'); stirAt = performance.now(); } }, true));
box.addEventListener('scroll', () => { stirAt = performance.now(); }, { passive: true });
function hopSoon(ms = REST1) {
  hopT = clearTimeout(hopT); const t = today(), ex = bigOf(t), todo = openSlots(getPlan()); if (!ex || todo.some(o => o.ex === ex)) return;
  const to = nextSlot()?.ex || ''; if (folded(t)) { setBig(to, t, true); openAt = performance.now(); if (!to && tab === 'log' && day === t) { sweep = true; renderDay(); } return cycle(); } /* 접어 두었으면 차례만 넘어가요 */ keepBig(to, t);
  hopT = setTimeout(() => {
    hopT = 0; if (t !== today() || bigOf(t) !== ex || folded(t)) return; if (openSlots(getPlan()).some(o => o.ex === ex) || !S.sets.some(s => s.date === t && s.ex === ex)) return keepBig(ex, t);
    if (fingers || performance.now() - stirAt < 500 || document.querySelector('dialog[open]')) return hopSoon(300);
    const n = nextSlot()?.ex || ''; if (tab === 'log' && day === t) { sweep = true; openBig(n, true, false, false, true); } else { setBig(n, t); cycle(); }
  }, ms);
}
new Image().src = 'icons/bell.webp'; // 첫 덤벨이 늦게 나타나지 않게 미리 받아요
/* 바벨로 볼까 덤벨로 볼까: 종류와 처음 모습은 js/rack.js, 바꾼 것은 설정의 look {운동: 'db'|'bar'} */
const isDb = e => !!e && RK.look(e, cfg().look?.[e.id]) === 'db', handed = e => isDb(e) && RK.hand(e), HANDT = '한 손';
const onBar = e => !!e && BAR.has(e.id) && !isDb(e);
const walkKg = (e, kg, n) => handed(e) || RK.kind(e) === 'db' ? RK.walkKg(kg, n).v : B.walkKg(kg, n, barKind(e)).v;
const sayKg = (e, x) => (x.kg && handed(e) ? HANDT + ' ' : ''); // 말로 적는 곳에서 무게 앞에
const shape = x => ({ kg: x.kg || 0, reps: x.reps ?? null, sec: x.sec ?? null });
const barKind = e => !e ? '' : BAR.has(e.id) ? 'bar' : /(^|_)db_|kettlebell|goblet|kickback|hammer_curl|arnold|lateral_raise|front_raise/.test(e.id) || /덤벨|케틀벨/.test(e.name) ? 'db' : '';
const kgName = (e, x) => !x.kg ? (e?.type === 'weight' && x.sec == null ? '0' : x.sec != null ? '무게 없음' : '맨몸') : (assisted(e, x.kg) ? '보조 ' : e?.type === 'bodyweight' ? '+' : '') + kgf(Math.abs(x.kg));
function refKg(ex, x) { let d = '', m = 0; for (const s of S.sets) if (s.ex === ex && s.date < day && s.date >= d) { m = s.date > d ? s.kg : Math.max(m, s.kg); d = s.date; } if (d) return m; const k = bk(day, ex); if (!refKg.first.has(k)) refKg.first.set(k, x.kg); return refKg.first.get(k); }
refKg.first = new Map(); // 처음 하는 운동은 처음 본 무게가 기준
const plateIn = q => q.u ? `<b class="nu">${q.n}</b><small>${q.u}</small>` : `<b class="nu">${q.n}</b>`;
const plateVars = q => `--x:${q.x}px;--w:${q.w}px;--h:${q.h}px;--fs:${q.fs}px`;
const labelHtml = b => b.labels.map(l => `<span${l.row ? ' class="r2"' : ''} style="left:${l.x}px">${esc(l.t)}</span>`).join('');
const PERB = 8, layRow = (r, sets) => (r.db ? RK : B).lay(sets, { W: box.clientWidth, ref: r.ref, name: x => kgName(r.e, x), big: r.bh, real: handed(r.e) || RK.kind(r.e) === 'db' });
/* 큰 봉의 키: 다른 줄들이 쓰고 남은 자리만큼. 자판이나 안내 줄 때문에 바뀌지 않게 가장 컸던 화면으로 재요 */
let tall = [0, 0]; const roomOf = () => { if (tall[0] !== innerWidth) tall = [innerWidth, 0]; return (tall[1] = Math.max(tall[1], innerHeight)) - 176 - 100; }, bhOf = (n, sets, db) => { const free = roomOf() - (n - 1) * 57 - 200, b = Math.ceil(sets / PERB); return Math.round(b > 1 ? Math.max(db ? 146 : 120, Math.min(200, free / b)) : Math.max(156, Math.min(224, free))); };
const headKg = (e, x) => x.sec != null && !x.kg ? unit(...short(x.sec)) : kgHtml(e, x.kg, x.sec != null); // 시간만 재는 운동은 시간이 가장 큰 글자
function exHtml(ex, ss, todo, last, isBig, n, nx) { // ss: 한 세트, todo: 아직 안 한 칸, last: 세트를 다 뺀 운동의 무게와 횟수, n: 이 날의 운동 수, nx: 접어 두었을 때 다음 칸
  const e = D.byId(ex), name = exName(ex), rec = new Map(ss.map(s => [s.id, s])), open = new Map(todo.map(o => [o.x, o])), seats = planOn(day)?.items.filter(i => i.ex === ex).flatMap(i => i.sets) || []; // 넣은 차례
  const at0 = seats.map(x => { const s = rec.get(x.id), o = open.get(x); if (s) { rec.delete(x.id); return { s, x: s, key: x.k }; } return o && { o, x, key: x.k }; }).filter(Boolean), qs = [...[...rec.values()].map(s => ({ s, x: s, key: 'p_' + s.id })), ...at0], x0 = todo[0]?.x || ss[ss.length - 1] || last;
  const db = isDb(e), cls = db ? ' dbl' : '', hd = x0.kg && handed(e) ? `<small class="as hs">${HANDT}</small>` : ''; const r = { ex, e, db, qs, last: shape(qs[qs.length - 1]?.x || last), ref: refKg(ex, qs[0]?.x || last), bh: bhOf(n, qs.length, db) }; rows.set(ex, r); const w = headKg(e, x0), wt = `${sayKg(e, x0)}${kgName(e, x0)}${x0.kg ? 'kg' : ''}`;
  if (!isBig) { const all = qs.length, per = Math.ceil(all / Math.ceil(all / 15)) || 1, pips = []; for (let i = 0; i < all; i += per) pips.push(`<span>${qs.slice(i, i + per).map(q => `<i data-pip="${q.key}"${q.s ? ` data-id="${q.s.id}" class="on"` : q.key === nx ? ' class="nx"' : ''}></i>`).join('')}</span>`);
    return `<section class="ex min${cls}${todo.length ? ' todo' : ''}" data-ex="${esc(ex)}"><button data-big="${esc(ex)}" aria-expanded="false" aria-label="${esc(name)}, ${esc(x0.sec != null && !x0.kg ? secf(x0.sec) : wt)}, ${all ? `${all}세트 중 ${ss.length}세트 했어요` : '세트가 없어요'}. 누르면 크게 봐요"><b class="mn">${esc(name)}</b><span class="pips${all > 15 ? ' two' : ''}" style="--n:${per}">${pips.join('')}</span><span class="mk">${w}</span></button></section>`; }
  const at = layRow(r, qs.map(q => q.x)), nl = [...name], nm = `<h2>${e ? `${esc(nl.slice(0, -1).join(''))}<span class="nb">${esc(nl.at(-1) || '')}${I.cv}</span>` : esc(name)}</h2>`, next = day === today() && todo[0];
  return `<section class="ex big${cls}${todo.length ? ' todo' : ''}" data-ex="${esc(ex)}" style="--bh:${r.bh}px"><header>${e ? `<button class="exn" data-exi="${esc(ex)}" aria-label="${esc(e.name)}, 쓰는 근육 보기">${nm}</button>` : `<div class="exn">${nm}</div>`}${todo.length ? `<button class="kg" data-plan="${todo[0].a}" aria-label="${esc(name)} ${esc(wt)}, 할 세트 바꾸기">${hd}${w}</button>` : ss.length ? `<button class="kg" data-all="${esc(ex)}" aria-label="${esc(name)} ${esc(wt)}, 한 세트 모두 바꾸기">${hd}${w}</button>` : `<span class="kg">${hd}${w}</span>`}</header>${at.map(b => `<div class="bbl"><div class="sts"><i class="post"></i>${b.plates.map(p => {
    const q = qs[p.i], c = `<span class="c${p.rot ? ' rot' : ''}">${plateIn(p)}</span>`;
    return q.s ? `<button class="st${p.thin ? ' thin' : ''}" data-set="${q.s.id}" data-i="${p.i}" data-key="${q.key}" style="${plateVars(p)}" aria-label="${p.i + 1}세트, ${sayKg(e, q.s)}${esc(setText(q.s))} 했어요. ${day === today() ? '누르면 안 한 것이 되고, 꾹 누르면 고쳐요' : '누르면 고치거나 지워요'}">${c}</button>`
      : `<button class="st off${next && q.o === next ? ' next' : ''}${p.thin ? ' thin' : ''}" data-slot="${q.o.a},${q.o.b}" data-i="${p.i}" data-key="${q.key}" style="${plateVars(p)}" aria-label="${p.i + 1}세트, ${sayKg(e, q.x)}${esc(setText({ ...q.x, ex }))} 예정. ${day > today() ? '누르면 고치거나 빼요' : '누르면 한 걸로 적어요'}">${c}</button>`;
  }).join('')}<i class="cup"></i></div><div class="wl">${labelHtml(b)}</div></div>`).join('')}<button class="fold" data-fold="${esc(ex)}" aria-expanded="true" aria-label="${esc(name)}, 한 줄로 접기"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15l7-7 7 7"/></svg></button></section>`;
}
/* 다음 세트: 큰 운동의 것. 그 운동이 끝났으면 화면 차례로 위에서부터 처음 안 끝난 운동의 첫 세트 */
function nextSlot() {
  const todo = openSlots(getPlan()), t = today(), k = bigOf(t), o = k && todo.find(o => o.ex === k); if (o || !todo.length) return o || null;
  const l = S.sets.filter(s => s.date === t).sort((a, b) => a.ts - b.ts).pop(), m = !k && l && todo.find(o => o.ex === l.ex); if (m) return m;
  const ord = lineup || (tab === 'log' && day === t && $('#day .ex') ? $$('#day .ex').map(x => x.dataset.ex) : [...new Set(getPlan().items.map(i => i.ex))]), far = o => { const i = ord.indexOf(o.ex); return i < 0 ? 1e3 : i; };
  return todo.reduce((a, o) => far(o) < far(a) ? o : a);
}
let scene = null; // 다음 그리기 뒤에 보여 줄 움직임 (운동 지우기)
let sweep = false; // 다음 운동으로 넘어가며 줄이 바뀔 때: 다 쓴 루틴 이름과 안내 줄도 함께 치워요
let dayFresh = true; // 날짜·화면을 새로 열 때만 안내 줄을 넣고 빼요. 누르는 도중에 화면이 밀리지 않게
function renderDay(moved, play = scene) { // moved: 다시 그린 뒤, 움직이기 전에 화면 자리를 맞추는 일. play: 늘 하던 움직임 대신
  if (bars.wait()) return; // 손짓하는 동안에는 미뤄요
  const anew = reseat; reseat = false; const lay = day === today() ? laid() : null, fresh = dayFresh || !$('#day .ex'), tidy = sweep; scene = null; sweep = false; const open = new Set($$('#day .st.off[data-key],#day .pips i:not(.on)').map(x => x.dataset.key || 'i' + x.dataset.pip)); if (dayFresh) SN.clear(); dayFresh = false;
  const t = today(), list = S.sets.filter(s => s.date === day).sort((a, b) => a.ts - b.ts), diff = Math.round((at(t) - at(day)) / 864e5), p = planOn(day), el = $('#day'); if (p && !p.ah) seat(p); const todo = openSlots(p);
  $('#d-main').textContent = diff === 0 ? '오늘' : diff === 1 ? '어제' : diff === -1 ? '내일' : (day.slice(0, 4) === t.slice(0, 4) ? '' : day.slice(2, 4) + '년 ') + md(day);
  $('#d-main').classList.toggle('far', Math.abs(diff) > 1); $('#d-full').textContent = Math.abs(diff) > 1 ? `${WD[at(day).getDay()]}요일` : `${md(day)} ${WD[at(day).getDay()]}요일`;
  $('#d-cnt').innerHTML = p?.ah && !list.length ? todo.length ? `<i class="nu">${todo.length}</i><small>세트</small><span class="sr">예정</span>` : '' : list.length || todo.length ? `<b class="nu">${list.length}</b>${todo.length ? `<i class="nu" aria-hidden="true">/${list.length + todo.length}</i>` : ''}<small>세트</small>${todo.length ? `<span class="sr">했어요, 예정 ${todo.length}</span>` : ''}` : lay ? `<b class="nu">0</b><i class="nu">/${routineItems(lay).reduce((a, i) => a + i.sets.length, 0)}</i><small>세트</small>` : ''; // 한 것/오늘 모두
  if (fresh || !$('#late').hidden) lateLine(fresh || tidy); if (fresh || !$('#notice').hidden) notice(); paintSync(); $('#d-now').hidden = day === t;
  rows.clear(); const g = byEx(list), seen = new Set(), l = [], loose = [], pre = [];
  if (p) for (const it of p.items) if (!seen.has(it.ex)) { seen.add(it.ex); const q = todo.filter(o => o.ex === it.ex), ss = g.get(it.ex) || [], x = [it.ex, ss, q, it.last]; if (ss.length || q.length || it.last) it.ts ? loose.push([it.ts, x]) : l.push(x); }
  for (const [ex, ss] of g) if (!seen.has(ex)) loose.push([ss[0].ts, [ex, ss, []]]); if (day !== t) for (const [ex, x] of ghosts) if (!g.has(ex)) loose.push([x.ts, [ex, [], [], x.last]]);
  loose.sort((a, b) => a[0] - b[0]).forEach(([ts, x]) => (p?.t && ts < p.t ? pre : l).push(x)); l.unshift(...pre); // 루틴을 부르기 전에 한 운동은 그 위에
  if (!l.length) {
    cycle();
    if (diff < 0) { const off = ownDay(day)?.off, rs = S.routines.filter(r => r.items.some(i => D.byId(i.ex))); // 앞날: 짜 둔 루틴을 누르면 바로 들어가요
      el.innerHTML = `<div class="empty">${off ? '<h2>쉬는 날</h2>' : ''}${rs.length ? `<h3>루틴</h3><div class="rows">${rs.map(r => `<button class="go" data-put="${r.id}"><span>${esc(r.name)}<em>${esc(exs(r))}</em></span></button>`).join('')}</div>` : ''}</div>`; }
    else if (!used()) el.innerHTML = `<div class="empty"><h2>할 운동을 말해 보세요</h2><p>아래 막대를 위로 밀고 이렇게 말해요</p><div class="eg">${EG.slice(0, 2).map(e => `<button data-eg="${esc(e)}">${esc(e)}</button>`).join('')}</div><button class="btn line wide" data-act="demo-on">예시 기록 둘러보기</button></div>`;
    else if (lay) el.innerHTML = laidHtml(lay);
    else {
      const prev = S.sets.reduce((m, s) => s.date < day && s.date > m ? s.date : m, '');
      el.innerHTML = `<div class="empty">${diff ? `<h2>${prev ? '이날은 쉬었어요' : '기록이 없어요'}</h2>` : ''}${diff && prev ? `<button class="go" data-go="${prev}"><span>지난 운동<em>${mdy(prev)}, ${esc([...byEx(S.sets.filter(s => s.date === prev)).keys()].slice(0, 2).map(exName).join(', '))}</em></span>${I.cv}</button>` : ''}</div>`;
    }
    play?.(new Map()); return;
  }
  const n = new Set(l.map(x => x[0])); if (anew) lineup = [...n];
  const old0 = fresh && !moved ? null : SN.shot(), was0 = fresh || calm() && !play ? null : old0, top = pickBig([...n], p?.ah ? [] : todo); cycle(); const nx = folded() && day === t && nextSlot()?.x.k, out = l.map(([ex, ss, q, last]) => exHtml(ex, ss, q, last, ex === top, n.size, nx));
  /* 모두 한 줄이면 남는 자리만큼 줄을 키워 하루가 한눈에 */
  const rh = top ? 56 : Math.max(56, Math.min(104, Math.floor((roomOf() - 24) / n.size) - 1)); el.style.setProperty('--rh', rh + 'px'); el.style.setProperty('--rk', Math.min(innerWidth < 400 ? 1 : 1.5, (rh - 56) / 32)); el.classList.toggle('airy', rh >= 72);
  const had = $('#tip'), tip = (fresh || had) && day === t && todo.length && top && !seasoned() ? handTip() : ''; // 지금 할 수 있는 손짓일 때만
  const named = !p?.ah && todo.length && p.name && todo.some(o => !o.x.own), head = p?.ah ? `<div id="plh"><b>${esc(p.name || partsOf(p.items))}</b><button data-act="plan-off">치우기</button></div>` : fresh && named || $('#plh') && (named || !fresh && !tidy) ? `<div id="plh"><b>${esc(p?.name || '')}</b>${todo.length ? '<button data-act="plan-off">치우기</button>' : ''}</div>` : '';
  /* 누르는 도중에는 줄의 차례가 바뀌지 않고, 원판은 있던 자리에서 미끄러져요 */
  const old = new Map(fresh || anew ? [] : $$('.ex', el).map((x, i) => [x.dataset.ex, i])), was = new Map(fresh ? [] : $$('[data-key]', el).map(x => [x.dataset.key, ['x', 'w', 'h', 's'].map(k => x.style.getPropertyValue('--' + k))]));
  if (old.size) { const exOf = h => h.match(/data-ex="([^"]*)"/)[1], key = new Map(); let k = -1; out.forEach((h, i) => { const o = old.get(exOf(h)); k = o ?? k; key.set(h, [k, o == null ? 1 : 0, i]); }); out.sort((p, q) => { const x = key.get(p), y = key.get(q); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; }); }
  el.innerHTML = head + (tip || (had && !fresh && !tidy) ? `<p id="tip">${tip || '&nbsp;'}</p>` : '') + out.join(''); lineup = null;
  const mv = []; $$('[data-key]', el).forEach(x => { const o = was.get(x.dataset.key); if (!o) return; const n = ['x', 'w', 'h', 's'].map(k => x.style.getPropertyValue('--' + k)); if (o.join() !== n.join()) { mv.push([x, n]); ['x', 'w', 'h', 's'].forEach((k, i) => x.style.setProperty('--' + k, o[i] || 1)); } });
  if (mv.length) { void el.offsetWidth; mv.forEach(([x, n]) => ['x', 'w', 'h', 's'].forEach((k, i) => n[i] ? x.style.setProperty('--' + k, n[i]) : x.style.removeProperty('--' + k))); }
  const changed = anew || !was0 || was0.size !== n.size || $$('#day .ex').some(x => was0.get(x.dataset.ex)?.min !== x.classList.contains('min')); if (changed) { moved?.(was0 || old0); if (was0) (play || SN.flip)(was0); } SN.again(changed);
  iron.again(); const now = $$('.st[data-set][data-key]', el).filter(x => open.has(x.dataset.key)).concat($$('.pips i.on', el).filter(x => open.has('i' + x.dataset.pip))); if (now.length) iron.stamp(now);
}
let awayAt = 0; // 화면이 가려진 때
/* 켜 둔 채 자정이 지나면 '오늘'을 따라가요. 쓰기 직전과 20초마다 봐요. */
function rollover() { if (going && going.d < iso(new Date()) && !real.sets.some(s => s.date === going.d) && !(plan?.date === going.d && plan.items.length)) going = null; /* 다 지웠으면 이어 갈 것이 없어요 */ const t = today(); if (born === t) return; if (day === born) day = t; born = t; kc = null; ghosts.clear(); aheadC.clear(); delete focus[t]; /* 짤 때 펴거나 접어 둔 것은 그날까지 안 가요 */ retire(); dayFresh = true; render(); }
function go(d) { if (!okDate(d) || d > shift(today(), AHEAD)) return; if (d !== day) ghosts.clear(); day = d; dayFresh = true; renderDay(); box.scrollTop = 0; seeBig(); }

// 루틴 칸 누르기
function doSlot(a, b, v) {
  rollover(); const p = getPlan(), x = p?.items[a]?.sets[b]; if (!x || done(x)) return;
  if (v) Object.assign(x, v); const ex = p.items[a].ex, ids = addSets([{ ex, date: today(), kg: x.kg, reps: x.reps, sec: x.sec }], x, true); if (!ids.length) return;
  setPlan(p); hopSoon();
}
function slotSheet(a, b, dt = day) { // b가 있으면 그 세트만, 없으면 남은 세트 모두. 한 세트를 끝내는 것은 원판을 누르는 일이라 여기엔 없어요
  const p = planOn(dt), it = p?.items[a]; if (!it) return; const e = D.byId(it.ex), one = b != null, left = it.sets.filter(x => !done(x)), x = one ? it.sets[b] : left[0]; if (!x || done(x)) return;
  const at0 = one && dt === day ? rows.get(it.ex)?.qs.findIndex(q => q.key === x.k) ?? -1 : -1, d = sheet(one ? `${(at0 < 0 ? b : at0) + 1}세트째` : exName(it.ex), `${steps(e, x)}${one || p.ah ? '' : `${left.length > 1 ? `<button class="btn line wide" id="sl-all">남은 ${left.length}세트 모두 했어요</button>` : ''}`}`, `<button class="btn act grow" id="ok">${one ? '바꾸기' : `${p.ah ? '' : '남은 '}${left.length}세트 바꾸기`}</button>`);
  bindForm(d);
  d.querySelector('#ok').onclick = () => { const v = readSteps(d, assisted(e, x.kg)); if (!v) return; d.close(); if (p.ah) { const ks = (one ? [x] : left).map(y => y.k), q = planOn(dt); if (!q?.ah) return; q.items.forEach(i => i.sets.forEach(y => { if (ks.includes(y.k)) Object.assign(y, v, v.kg !== y.kg && { own: true }); })); setPlan(q); return renderDay(); } (one ? [x] : left).forEach(y => Object.assign(y, v)); setPlan(p); renderDay(); };
  if (d.querySelector('#sl-all')) d.querySelector('#sl-all').onclick = () => { d.close(); doAll(it.ex); };
}
/* 다 한 운동의 무게를 누르면: 한 세트 모두. 바꾼 칸만 바뀌어요 (무게만 고치면 세트마다 다른 횟수는 그대로) */
function allSheet(ex) {
  const d0 = day, its = () => S.sets.filter(s => s.date === d0 && s.ex === ex).sort((a, b) => a.ts - b.ts), e = D.byId(ex), x = its().pop(); if (!x) return; const n = its().length, x0 = shape(x);
  const d = sheet(exName(ex), steps(e, x), `<button class="btn act grow" id="ok">${n > 1 ? `${n}세트 모두 바꾸기` : '바꾸기'}</button>`); bindForm(d);
  d.querySelector('#ok').onclick = () => { const v = readSteps(d, assisted(e, x0.kg)); if (!v) return; d.close(); const c = Object.fromEntries(Object.entries(v).filter(([k, y]) => y != null && y !== x0[k])); if (!Object.keys(c).length) return; if (!demo) pull(); its().forEach(s => { const y = Object.fromEntries(Object.entries(c).filter(([k]) => k === 'kg' || s[k] != null)); Object.assign(s, y, { u: Math.max(Date.now(), s.u + 1) }); }); changed(); };
}
/* 꾹 눌러 지우기: 한 세트는 여기서 고르면 바로, 운동 하나나 하루는 같은 단추를 한 번 더 눌러야 지워요. ex가 없으면 그날 전부, id가 있으면 그 세트만 지우는 것도 */
const countOf = (d, ex) => { const n = S.sets.filter(s => s.date === d && (!ex || s.ex === ex)).length, m = d >= today() ? openSlots(planOn(d)).filter(o => !ex || o.ex === ex).length : 0; return { n, m, all: n + m, text: n && m ? `한 것 ${n}, 예정 ${m}` : m ? `예정 ${m}세트` : `${n}세트` }; };
function wipe(d, ex) { // 운동 하나(세트와 자리 모두)나 하루. 운동 지우기는 언제나 여기로 와요
  rollover(); const o = ex && d === day ? lifted(ex) : null, p = d >= today() ? planOn(d) : null, ids = S.sets.filter(s => s.date === d && (!ex || s.ex === ex)).map(s => s.id);
  if (d === day) ex ? ghosts.delete(ex) : ghosts.clear(); if (p?.ah && !ex) clearDay(d); else if (p) setPlan({ ...p, items: p.items.filter(it => ex && it.ex !== ex) }); if (!ex) dayFresh = true;
  if (o) { scene = was => SN.out(o, was); openAt = performance.now(); } removeIds(ids, true); scene = null; // 저장이 먼저, 그림은 그다음
}
function dropSet(id) { // 그 세트가 채운 칸까지. 재던 쉬는 시간은 그대로
  keepEx([id], true); removeIds([id], true);
}
/* 원판 누르기. 예정 → 했어요, 한 것 → 다시 예정(그 자리 그대로). 숫자는 꾹 눌러 고쳐요. 지난 날의 원판은 창만 열어요.
   떨려서 두 번 눌린 것(같은 원판, 0.7초 안)은 한 번으로 쳐요 */
let plateAt = { t: -1e9, k: '' };
function tapPlate(b, e) {
  if (e.detail && (strayed >= 10 || early)) return; const q = b.dataset, k = `${day}|${b.closest('.ex').dataset.ex}|${q.i}`; if (e.detail && plateAt.k === k && pressAt(e) - plateAt.t < 700) return; plateAt = { t: pressAt(e), k }; if (q.slot && day > today()) return askWipe(b.closest('.ex').dataset.ex, null, { k: q.key, title: `${+q.i + 1}세트째` }); /* 앞날의 것은 아직 못 해요 */ if (q.set) tapDone(b); else doSlot(...q.slot.split(',').map(Number));
}
function tapDone(b) {
  rollover(); const { set: id, i } = b.dataset, s = setById(id); if (!s || s.date !== day) return; if (day !== today()) return askWipe(s.ex, id, { title: `${+i + 1}세트째` }); // 지난 날에는 예정이 없어요
  handSet('x'); toPlan(id); CL.at('slide', s.kg, 0, .4); buzz(8); const el = rowEl(s.ex)?.querySelector(`.st.off[data-i="${i}"]`); if (el && !calm()) { el.classList.add('undid'); setTimeout(() => el.classList.remove('undid'), 150); }
}
/* 원판이 빠진 봉: 뺀 무게의 몫만큼 거치대에서 튀었다 앉아요 */
const shareOf = (ex, i) => { const a = (rows.get(ex)?.qs || []).map(q => Math.abs(q.x.kg || 0) + 5); return a.length ? a[i] / a.reduce((x, y) => x + y, 0) : 1; };
function lighter(ex, part) { SN.hop(() => rowEl(ex)?.classList.contains('big') ? $$('.big .sts', $('#day')).pop() : null, part); }
function askWipe(ex, id, o = {}) { // o: {k 예정한 칸, title}. 지우기는 언제나 맨 아래 글자로
  const d0 = day, c = countOf(d0, ex); if (!c.all && !(ex && rows.has(ex))) return;
  const one = id ? setById(id) : o.k && slotByKey(o.k);
  const bt = (id, t, c = 'btn line') => `<button class="${c}" id="${id}">${t}</button>`, swap = ex && (d0 < today() ? c.n : c.m || !c.all), did = ex && c.m && d0 === today();
  const d = sheet(o.title || (ex ? exName(ex) : '지울까요?'), '', one ? bt('x-fix', '숫자 고치기', 'btn act') + bt('x-set', '이 세트 지우기', 'quiet')
    : ex ? (swap ? bt('x-swap', '다른 운동으로', 'btn act') : '') + (did ? bt('x-did', '모두 했어요') : '') + bt('x-all', '운동 지우기', 'quiet')
      : bt('x-all', d0 > today() && !c.n ? `이날 예정 치우기 (${c.m}세트)` : `이날 기록 지우기 (${c.text})`, 'btn act'), { cls: 'ask' }), on = (q, f) => { const x = d.querySelector(q); if (x) x.onclick = () => { d.close(); f(); }; };
  const all = d.querySelector('#x-all'); if (all) sure(all, () => { d.close(); wipe(d0, ex); }); on('#x-set', () => id ? dropSet(id) : dropSlots([o.k])); on('#x-did', () => doAll(ex)); on('#x-swap', () => swapSheet(ex));
  on('#x-fix', () => { if (id) return editSet(id); const s = openSlots(planOn(d0)).find(y => y.x.k === o.k); if (s) slotSheet(s.a, s.b, d0); });
}
/* 꾹 누르기는 모두 여기로 와요. find(누른 곳) → {el: 눌린 티를 낼 것, run} 또는 null. 10px 넘게 움직이거나 손가락이 더 닿으면 그만둬요 */
const HOLD = 450; let holdOff = () => { };
function holdable(root, find) {
  root.addEventListener('pointerdown', e => {
    holdOff(); const h = e.isPrimary && !e.button && find(e.target); if (!h) return; const x = e.clientX, y = e.clientY;
    const mv = v => { if (Math.hypot(v.clientX - x, v.clientY - y) > 10) off(); }, t1 = setTimeout(() => h.el.classList.add('hold'), 120);
    const off = holdOff = () => { clearTimeout(t1); clearTimeout(t2); h.el.classList.remove('hold'); removeEventListener('pointermove', mv); ['pointerup', 'pointercancel'].forEach(k => removeEventListener(k, off)); };
    const t2 = setTimeout(() => { off(); buzz(15); eatUp = true; addEventListener('pointerup', () => setTimeout(() => { eatUp = false; }, 400), { once: true }); h.run(); }, HOLD); // 손을 떼는 것은 아무것도 누르지 않아요
    addEventListener('pointermove', mv); ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, off));
  });
  root.addEventListener('contextmenu', e => { if (find(e.target)) e.preventDefault(); });
}
const buzz = p => { if (cfg().buzz) try { navigator.vibrate?.(p); } catch { } };
/* 무게 바꾸는 느낌. 한 칸마다 작게(빨리 바꾸면 70ms에 한 번), 손을 떼면 바뀐 무게로 한 번 크게. 진동도 소리와 같은 때, 무거울수록 길게 */
const heft = (() => {
  let at = -1e9, run = null; const load = kg => Math.abs(kg) || 1;
  const o = {
    step(kg, up) { const now = performance.now(); if (now - at < 70) return; at = now; buzz(up ? 10 : 6); CL.step(load(kg), up); },
    end(kg, up) { at = performance.now(); buzz(up ? Math.round(24 + 22 * Math.min(1, load(kg) / 140)) : 12); CL.drop(load(kg), up); },
    /* −/+ 단추: 잇달아 누르는 동안은 한 번의 움직임. 마지막으로 누르고 조금 뒤에 처음과 견줘요. less: 보조 무게는 늘수록 가벼워요 */
    tap(el, was, kg, less) {
      if (run?.el !== el) { if (run) { clearTimeout(run.tm); run.end(); } run = { el, from: was }; } const q = run; clearTimeout(q.tm); if (kg !== was) o.step(kg, kg > was !== less);
      q.end = () => { run = null; if (kg !== q.from) o.end(kg, kg > q.from !== less); }; q.tm = setTimeout(q.end, 240);
    }
  }; return o;
})();
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
/* 원판이 꽂히는 맛. 봉을 타고 점점 빨라지다(70~115ms) 옆 원판에 부딪히면, 줄이 살짝 밀렸다가 자리를 잡아요(95ms).
   닿는 순간에 소리·진동·밀림이 함께 와요. 세트는 손을 뗀 때 벌써 들어가 있어서, 움직임은 다음 밀기를 막지 않아요: 화면을 다시 그려도 날던 원판은 그 자리에서 이어져요. */
const iron = (() => {
  const SET = 95, live = new Set(), xOf = el => parseFloat(el.style.getPropertyValue('--x')), T = (x, a = 1, b = 1) => `translate3d(${x}px,0,0) scale(${a},${b})`;
  const find = k => $$('#day .st').find(x => x.dataset.key === k || x.dataset.set === k);
  /* 덤벨은 위에서 내려와 선반에 놓여요 */
  const onRack = el => !!el?.closest('.dbl'), put = (kg, ms) => { const l = [CL.at('kung', kg, ms, .8), CL.at('hit', kg, ms, .4)]; return { stop() { l.forEach(s => s?.stop()); } }; };
  function thud(f) { const el = f.get(), box = el?.parentElement; if (!box || calm()) return; const x = xOf(el), a = 1.5 + 2.5 * f.heft; $$('.st:not(.inc)', box).filter(q => q !== el).forEach(q => { const n = Math.abs(xOf(q) - x) / 72, d = a * .72 ** (n - 1); if (d > .5) q.animate([{ translate: '0' }, { translate: `0 ${-d}px`, offset: .4, easing: 'ease-in' }, { translate: '0' }], { duration: 110, delay: n * 7, easing: 'ease-out' }); }); box.classList.remove('clk'); void box.offsetWidth; box.classList.add('clk'); setTimeout(() => box.classList.remove('clk'), 170); }
  function knock(f) { // 옆 원판들이 차례로 밀리고, 멀수록 덜 밀려요
    const el = f.get(), box = el?.parentElement; if (!box || calm()) return; const a = 2.5 + 2 * f.heft, x = xOf(el), near = [...box.querySelectorAll('.st:not(.inc)')].filter(q => q !== el && xOf(q) < x).sort((p, q) => xOf(q) - xOf(p));
    near.forEach((q, i) => { const d = a * .8 ** i; if (d > .4) q.animate([{ translate: '0' }, { translate: `${-d}px`, offset: .32, easing: 'ease-in-out' }, { translate: `${d * .25}px`, offset: .72 }, { translate: '0' }], { duration: SET, delay: Math.min(i, 6) * 5, easing: 'ease-out' }); });
    box.classList.remove('clk'); void box.offsetWidth; box.classList.add('clk'); setTimeout(() => box.classList.remove('clk'), 160);
  }
  function paint(f) {
    const el = f.get(); if (!el || calm()) return; const to = xOf(el), a = 2.5 + 2 * f.heft, d = f.fly + SET, c = f.fly / d, k = q => c + (1 - c) * q;
    if (onRack(el)) { const h = f.high ?? 14, V = (x, y, r = 0, s = 1) => `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) rotate(${r}deg) scale(1,${s})`, dx = f.from - to, tip = Math.min(5, Math.abs(dx) / 20) * Math.sign(dx); // 들고 와서, 놓으면 뚝
      f.an = el.animate([{ transform: V(f.from, -h, tip), easing: 'cubic-bezier(.3,.1,.5,1)' }, { transform: V(to + dx * .05, -h - 4, tip * .4), offset: c * .55, easing: 'cubic-bezier(.6,0,1,.7)' }, { transform: V(to, 0), filter: 'brightness(1)', offset: c, easing: 'ease-out' }, { transform: V(to, 1.5, 0, .975), filter: 'brightness(1.35)', offset: k(.25), easing: 'ease-in-out' }, { transform: V(to, -1 - f.heft, 0, 1.005), offset: k(.62), easing: 'ease-in' }, { transform: V(to, 0), filter: 'brightness(1)' }], { duration: d, delay: f.wait, fill: 'backwards' });
    } else f.an = el.animate([{ transform: T(f.from), easing: 'cubic-bezier(.45,0,.9,.5)' }, { transform: T(to), filter: 'brightness(1)', offset: c, easing: 'ease-out' }, { transform: T(to - a, .93, 1.02), filter: 'brightness(1.5)', offset: k(.3), easing: 'ease-in-out' }, { transform: T(to + a * .25), filter: 'brightness(1.1)', offset: k(.72) }, { transform: T(to), filter: 'brightness(1)' }], { duration: d, delay: f.wait, fill: 'backwards' });
    f.an.currentTime = performance.now() - f.t0; el.style.zIndex = 3; f.an.onfinish = () => { el.style.zIndex = ''; };
  }
  function slam(get, from, kg, wait = 0, mute) {
    const el = get(); if (!el) return null; const far = Math.abs(from - xOf(el)), still = calm(), f = { get, from, kg, wait: still ? 0 : wait, t0: performance.now(), fly: still ? 0 : onRack(el) ? Math.max(130, Math.min(190, 110 + far * .25)) : Math.max(70, Math.min(115, 60 + far * .25)), heft: Math.min(1, Math.abs(kg || 0) / 140) }; live.add(f);
    if (!mute) f.snd = onRack(el) ? put(kg, f.wait + f.fly) : CL.hit(kg, f.wait + f.fly); f.tm = setTimeout(() => { f.on = true; if (!mute) buzz(onRack(f.get()) ? 24 : 18); (onRack(f.get()) ? thud : knock)(f); f.end = setTimeout(() => live.delete(f), SET + 60); }, f.wait + f.fly); paint(f); return f;
  }
  const off = f => { if (!f) return; live.delete(f); clearTimeout(f.tm); if (!f.on) f.snd?.stop(); f.an?.cancel(); };
  return {
    slam, off, move(f, get) { f.get = get; paint(f); }, again() { live.forEach(f => { if (!f.an?.effect?.target?.isConnected) paint(f); }); },
    keys: () => new Set($$('#day .st,.pips i').flatMap(x => [x.dataset.key || x.dataset.pip, x.dataset.set || x.dataset.id])),
    land(ks, was = new Set()) { // 여러 장은 차례로 탁탁탁. 다 합쳐 0.7초를 넘지 않고, 보이는 것만
      if (tab !== 'log') return; const v = $('#logscroll').getBoundingClientRect(), a = ks.map(k => [k, find(k) || $$('.pips i').find(x => x.dataset.pip === k || x.dataset.id === k)]).filter(([k, el]) => { if (!el || was.has(k) || was.has(el.dataset.key || el.dataset.pip)) return false; const c = el.getBoundingClientRect(); return c.bottom > v.top && c.top < v.bottom; }), gap = Math.min(80, 700 / a.length), from = v.width + 6; let heard = -1e3;
      a.forEach(([k, el], i) => { const w = i * gap, mute = calm() ? i > 0 : w - heard < 45; if (!mute) heard = w; if (el.dataset.pip) { if (!mute) { CL.hit((thing(k) || {}).kg, w + 110); setTimeout(() => buzz(18), w + 110); } if (!calm()) el.animate([{ transform: 'translateX(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 110, delay: w, fill: 'backwards', easing: 'cubic-bezier(.45,0,.9,.5)' }); return; } slam(() => find(k), from, (thing(k) || {}).kg, w, mute); });
    },
    stamp(a) { if (!document.hidden) CL.done(); buzz(a.length > 1 ? [14, 30, 14] : 14); if (!calm()) a.forEach((x, i) => { x.style.setProperty('--sd', Math.min(i * 45, 400) + 'ms'); x.classList.add('did'); setTimeout(() => x.classList.remove('did'), 260 + i * 45); }); }
  };
})();
/* 바벨 손짓. 꾹 누르기(holdable)와 한곳에 있어요: 원판 위는 여기, 운동 이름·봉·날짜는 holdable.
   왼쪽으로 밀기 = 한 세트 꽂기, 오른쪽 = 안 한 원판을 뒤에서부터 하나 빼기(끝낸 것은 절대 안 빠져요. 그것만 있으면 살짝 밀렸다 돌아와요), 원판을 꾹 누른 채 옆으로 = 그 원판의 횟수, 위아래 = 무게(한 번에 둘 다), 그대로 떼면 지우기·고치기 창.
   한 것도 예정도 같아요(한 것은 조금 더 눌러야 들려요). 들리기 전에 움직이면 화면 넘기기. 헷갈리면 언제나 화면 넘기기가 이겨요.
   운동의 차례: 한 줄이나 큰 운동의 이름 줄을 꾹 누르면 들리고, 그대로 위아래로 끌면 다른 운동이 자리를 비켜요. 움직이지 않고 떼면 꾹 누르기 창.
   손을 떼기 전에는 아무것도 저장하지 않아요. 그래서 끊기면(취소) 원래대로. 그동안 다른 그리기는 미뤄요 */
const HAND = [['s', '왼쪽으로 밀면 세트가 하나 늘어요'], ['h', '원판을 꾹 누른 채 옆으로 끌면 횟수예요'], ['k', '꾹 누른 채 위아래로 끌면 무게도 함께 바뀌어요'], ['x', '끝낸 원판을 다시 누르면 안 한 것이 돼요'], ['d', '아래 막대를 위로 밀면 바로 들어요']]; let handMem = '';
const handDid = () => { try { return localStorage.getItem('gym.hand') || handMem; } catch { return handMem; } };
const handSet = k => { const h = handDid(); if (!h.includes(k)) { handMem = h + k; try { localStorage.setItem('gym.hand', handMem); } catch { } } };
const handTip = () => HAND.find(([k]) => !handDid().includes(k) && (k !== 'x' || day === today() && S.sets.some(s => s.date === day)))?.[1].replace('원판', isDb(D.byId(bigOf(day))) ? '덤벨' : '원판') || (tipDone() ? '' : '이름을 누르면 쓰는 근육을 봐요');
const bars = (() => {
  const EDGE = 40, SLOP = 10, ARM = 72, FLICK = 36, FAST = .3, LIFT = 400, LIFTD = 450, STILL = 6, MAX = 30;
  const root = $('#day'), ro = document.createElement('div'); ro.id = 'ro'; ro.hidden = true; ro.setAttribute('aria-hidden', 'true'); ro.innerHTML = '<p></p><b></b><small></small>'; document.body.append(ro);
  let g = null, later = false; // g: 지금 손짓 하나
  const rowOf = ex => $$('.ex', root).find(e => e.dataset.ex === ex), sts = el => $$('.sts', el).pop(), plate = (el, i) => el.querySelector(`.st[data-i="${i}"]:not(.inc)`);
  const re = (el, c) => { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), 240); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), put = (el, o) => { for (const k in o) el.style.setProperty('--' + k, o[k]); };
  const setsOf = h => h.r.qs.map((q, i) => i === h.i ? { ...shape(q.x), ...h.v } : q.x);

  // ── 손가락 위 숫자: 횟수 × 무게를 늘 같은 자리에. 바꾸는 쪽만 크고 밝아요. 원판도 손가락도 가리지 않아요: 위 → 옆 → 구석 → 작게. 한번 잡은 자리는 지켜요. 운동 이름과 겹치면 이름이 비켜요
  function readout(h, cap, big, small, on) {
    ro.hidden = false; const [p, b, s] = ro.children; p.textContent = cap; s.textContent = small; if (h.big !== big) b.innerHTML = h.big = big; b.dataset.on = on;
    const c = plate(h.el, h.i).parentElement.getBoundingClientRect(), mx = c.left + h.X + h.W / 2, n = $('#d-cnt').getBoundingClientRect(), pt = h.r.db ? c.bottom - RK.SHELF - h.H : c.top + c.height / 2 - h.H / 2;
    const F = { left: h.p.x - 30, right: h.p.x + 30, top: h.p.y - 32, bottom: h.p.y + 30 }, O = { left: mx - h.W / 2, right: mx + h.W / 2, top: pt, bottom: pt + h.H }, N = { left: n.left - 8, right: n.right, top: n.top, bottom: n.width ? n.bottom + 4 : -1 }, min = h.mw || (h.mw = [0, 0, 0]);
    for (let sm = h.sm || 0; sm < 3; sm++) {
      ro.classList.toggle('sm', sm > 0); ro.classList.toggle('xs', sm > 1); ro.style.minWidth = min[sm] ? min[sm] + 'px' : ''; const w = min[sm] = Math.max(min[sm], ro.offsetWidth), t = ro.offsetHeight, up = Math.min(F.top, O.top) - t - 10, R = innerWidth - w - 8, low = N.bottom + 2;
      const at = { u: [clamp(mx - w / 2, 8, Math.max(8, R)), up], v: [N.left - w, up], l: [Math.min(F.left, O.left) - w - 8, 8], r: [Math.max(F.right, O.right) + 8, 8], a: [8, 8], b: [R, 8], c: [8, low], d: [R, low] }, hits = ([x, y]) => [F, O, N].some(q => x < q.right && x + w > q.left && y < q.bottom && y + t > q.top), fits = k => { const [x, y] = at[k]; return x >= 8 && x <= R && y >= 8 && !hits(at[k]); };
      const keep = h.spot && fits(h.spot) && (/[uv]/.test(h.spot) || up < 32), k = keep ? h.spot : Object.keys(at).find(fits) || (sm === 2 ? h.p.x > innerWidth / 2 ? 'c' : 'd' : ''); if (!k) continue;
      const [x, y] = at[k]; h.sm = sm; h.spot = k; ro.style.left = x + 'px'; ro.style.top = y + 'px';
      const m = $('.exn', h.el).getBoundingClientRect(), q = document.createRange(); q.selectNodeContents($('h2', h.el)); if (x < q.getBoundingClientRect().right && x + w > m.left && y < m.bottom && y + t > m.top) h.el.classList.add('cov'); return;
    }
  }
  const repBig = x => x.sec == null ? `${x.reps}<i>회</i>` : x.sec < 100 ? `${x.sec}<i>초</i>` : x.sec % 60 ? `${mmss(x.sec)}` : `${x.sec / 60}<i>분</i>`;
  const kgBig = (e, kg) => !kg && e?.type !== 'weight' ? '<em>맨몸</em>' : `${kg < 0 || assisted(e, kg) ? '<i class="as">보조</i>' : e?.type === 'bodyweight' ? '+' : ''}${kgf(Math.abs(kg))}<i>kg</i>`;
  /* 손을 떼기 전 미리 보기: 이 줄의 자리와 숫자만 다시 놓아요 */
  function preview(h) { const at = layRow(h.r, setsOf(h)); at.forEach((b, j) => { b.plates.forEach(q => { const el = plate(h.el, q.i); if (!el) return; put(el, { x: q.x + 'px', w: q.w + 'px', h: q.h + 'px', fs: q.fs + 'px' }); el.classList.toggle('thin', q.thin); const c = el.firstElementChild, t = plateIn(q); if (c.innerHTML !== t) c.innerHTML = t; c.className = 'c' + (q.rot ? ' rot' : ''); }); const wl = $$('.wl', h.el)[j]; $$('span', wl).forEach(x => x.remove()); wl.insertAdjacentHTML('afterbegin', labelHtml(b)); }); h.at = at.flatMap(b => b.plates)[h.i]; }
  function grab(h, i) { holdOff(); clearTimeout(h.t); h.i = i; h.x0 = shape(h.r.qs[i].x); h.v = {}; h.used = true; h.el.classList.add('busy'); plate(h.el, i).classList.add('hold'); hideToast(); buzz(14); preview(h); }
  function clearToast(h) { const t = $('#toast'); if (!t.matches(':popover-open')) return; const a = t.getBoundingClientRect(), b = h.el.getBoundingClientRect(); if (a.top < b.bottom && a.bottom > b.top) hideToast(); }

  // ── 꾹 눌러 끌기: 옆으로 횟수, 위아래로 무게. 손가락을 안 떼고 둘 다(가르는 일은 GymBar.tracer)
  const isDone = h => !!h.r.qs[+h.st.dataset.i]?.s, RIM = 24, GRACE = 110;
  function lift(h, i) {
    grab(h, i); const now = performance.now(), bh = h.r.bh; for (const k of ['x', 'y']) h[k] = { k, n: 0, extra: 0, hist: [[now, 0]], pos: [] }; Object.assign(h, { m: 'lift', dn: isDone(h), t1: now, ax: '', tr: B.tracer(isDone(h) ? 16 : 10), none: h.x0.sec != null && !h.x0.kg, H0: h.r.db ? Math.min((bh - RK.SHELF) * .97, h.at.h * 1.05) : Math.min(bh, h.at.h * 1.06), W0: h.r.db ? h.at.w : Math.max(60, h.at.w) });
    $$('.wl', h.el).forEach(x => { x.style.height = x.offsetHeight + 'px'; }); grow(h); liftDraw(h); // 무게 글자가 늘어도 봉이 손가락 밑에서 밀리지 않게
  }
  /* 손을 놓아 줘요: 이제부터 이 손가락은 화면 넘기기 */
  function letgo(h) { clearTimeout(h.t); quiet(h); h.m = 'dead'; h.used = false; h.el.classList.remove('busy'); ro.hidden = true; }
  /* 든 원판의 크기: 무게 한 칸마다 눈에 보이게, 위아래 줄을 덮지 않을 만큼만(봉 높이 --bh에 맞춰요). 원판의 숫자는 늘 횟수 */
  function grow(h) {
    const el = plate(h.el, h.i), db = h.r.db, bh = h.r.bh - (db ? RK.SHELF : 0), n = h.none ? 0 : h.y.n, t = Math.tanh(Math.abs(n) / 6), top = db ? bh * 1.06 : Math.max(bh * 1.14, h.H0 + bh * .18), H = n > 0 ? h.H0 + (top - h.H0) * t : h.H0 - (h.H0 - bh * .44) * (db ? .75 : 1) * t, w = db ? clamp(h.W0 * 1.05 * (H / h.H0) ** .8, 46, 84) : clamp(h.W0 * 1.1 * Math.sqrt(H / h.H0), 54, 92), W = $('#logscroll').clientWidth;
    const [s, u] = B.face({ ...h.x0, ...h.v }), fs = Math.min(db ? Math.min(44, H * RK.HEAD * .84) : Math.min(42, bh * .25) * 1.08, (w - 12 - (u ? 18 : 0)) / [...s].reduce((q, c) => q + (/[.:]/.test(c) ? .26 : .47), 0)), c = el.firstElementChild;
    c.className = 'c'; c.innerHTML = plateIn({ n: s, u }); el.classList.remove('thin');
    h.H = H; h.W = w; h.X = clamp(h.at.x + h.at.w / 2, w / 2 + 8, W - w / 2 - 8) - w / 2; put(el, { w: w.toFixed(1) + 'px', h: H.toFixed(1) + 'px', fs: fs.toFixed(1) + 'px', x: h.X.toFixed(1) + 'px' });
  }
  function liftDraw(h) {
    const e = h.r.e, x0 = h.x0, x = { ...x0, ...h.v }, t = x.sec != null, two = (r, k) => h.none ? r : `${r} × ${k}`, kgs = `${kgName(e, x0)}${x0.kg ? 'kg' : ''}`; if (!h.none && h.ax.includes('y')) h.el.classList.add('kgd');
    readout(h, `${h.i + 1}세트${!h.none && x0.kg && handed(e) ? ', ' + HANDT : ''}`, `<span>${repBig(x)}</span>${h.none ? '' : `<i class="by">×</i><span>${kgBig(e, x.kg)}</span>`}`,
      h.none ? h.ax === 'y' ? '무게가 없는 운동이에요' : x.sec === x0.sec ? '옆으로 시간' : `${secf(x0.sec)}에서` : x.kg === x0.kg && x.reps === x0.reps && x.sec === x0.sec ? `옆으로 ${t ? '시간' : '횟수'}, 위아래로 무게` : `${two(t ? secf(x0.sec) : x0.reps + '회', kgs)}에서`, h.none || h.ax.length !== 1 ? '' : h.ax);
  }
  const at = (h, k, n) => k === 'x' ? B.walkRep(h.x0, n) : { kg: walkKg(h.r.e, h.x0.kg, n) }, key = v => 'kg' in v ? v.kg : v.sec ?? v.reps;
  /* k쪽으로 n칸 옮겨요. 끝(0kg, 1회)이면 갈 수 있는 데까지만 가고 그 칸 수를 돌려줘요 */
  function step(h, k, n, ts) {
    const a = h[k]; let e = n; const d = Math.sign(n); while (e && key(at(h, k, e)) === key(at(h, k, e - d))) e -= d;
    if (e !== n) { if (!a.end) { a.end = 1; buzz([16, 24, 16]); re(ro, 'shk'); } } else a.end = 0;
    if (e !== a.n) { const up = e > a.n; a.n = e; Object.assign(h.v, at(h, k, e)); a.hist.push([ts, e]); if (k === 'y') heft.step(h.v.kg, up); else buzz(8); preview(h); grow(h); } return e;
  }
  function liftMove(h, ts) { // 들린 뒤에는 화면이 절대 안 넘어가요
    const D = { x: h.p.x - h.p0.x, y: h.p0.y - h.p.y };
    if (!h.ax && Math.hypot(D.x, D.y) >= 6 && ts - h.t1 < GRACE) { h.m = 'cut'; ro.hidden = true; h.el.classList.remove('busy', 'cov'); preview(h); plate(h.el, h.i).classList.remove('hold'); h.free = true; return false; } // 들리자마자 움직이면 화면을 넘기려던 손가락: 아무것도 안 바꾸고 화면을 넘겨요 (크롬은 처음 15px을 안 알려 줘서, 천천히 밀면 누르고 있는 것처럼 보여요)
    const s = h.tr.feed(ts, D.x, D.y); h.ax = s.on; if (!h.ax) return true; h.moved = true;
    for (const k of h.none ? ['x'] : ['x', 'y']) {
      const a = h[k], d = D[k]; a.pos.push([ts, d]); if (a.pos.length > 60) a.pos.shift();
      const lv = s[k].lv; if (lv + a.extra !== a.n) { const e = step(h, k, lv + a.extra, ts) - a.extra; if (e !== lv) h.tr.stop(k, e); }
      /* 화면 끝에 닿으면 손가락을 멈춰도 한 칸씩 계속 가요. 지금 움직이는 쪽만 */
      const rim = !h.ax.includes(k) ? 0 : k === 'x' ? (h.p.x < RIM && d < 0 ? -1 : h.p.x > innerWidth - RIM && d > 0 ? 1 : 0) : (h.p.y < RIM && d > 0 ? 1 : h.p.y > innerHeight - RIM && d < 0 ? -1 : 0);
      if (rim !== (a.rim || 0)) { a.rim = rim; clearTimeout(a.rt); if (rim) { const go = () => { if (g !== h || h.m !== 'lift' || a.rim !== rim) return; const w = a.n + rim, e = step(h, k, w, performance.now()); a.extra = e - s[k].lv; liftDraw(h); if (e === w) a.rt = setTimeout(go, 200); }; a.rt = setTimeout(go, 300); } }
    }
    liftDraw(h); return true;
  }
  /* 손을 떼는 순간의 흔들림: 마지막 90ms 안에 바뀐 것은, 그 전에 120ms 넘게 머문 값이 있고 손가락이 10px 안에 있었으면 되돌려요 */
  function steady(h, ts) {
    for (const k of ['x', 'y']) {
      const a = h[k], H = a.hist, i = H.findLastIndex(q => q[0] <= ts - 90); if (i < 0 || i === H.length - 1 || H[i + 1][0] - H[i][0] < 120) continue; const p = a.pos.findLast(q => q[0] <= Math.max(ts - 90, H[i][0])), l = a.pos[a.pos.length - 1]; if (p && l && Math.abs(l[1] - p[1]) > 10) continue;
      a.n = H[i][1]; Object.assign(h.v, at(h, k, a.n));
    }
  }

  // ── 운동의 차례: 꾹 눌러 들고 위아래로
  const MOVE = 8, RUB = 110, FLING = 150, REACH = 72, quiet = h => { clearTimeout(h.tt); h.el.classList.remove('hold'); };
  function carry(h) {
    if (SN.busy) { h.t = setTimeout(() => { if (g === h && h.m === 'pend') carry(h); }, 50); return; } // 화면이 아직 움직이는 중이면 다 멈춘 뒤에
    const el = rowOf(h.ex); if (!el) return letgo(h); holdOff(); quiet(h); hideToast(); const l = $$('.ex', root), i = l.indexOf(el);
    Object.assign(h, { m: 'carry', used: true, el, l, i, to: i, at: l.map(x => ({ y: x.offsetTop, h: x.offsetHeight })), s0: box.scrollTop, o: h.p, t1: performance.now(), moved: false }); root.classList.add('sorting'); el.classList.add('carry'); buzz(15);
  }
  function carryMove(h, ts) {
    const far = Math.hypot(h.p.x - h.o.x, h.p.y - h.o.y); if (!h.moved && far >= 6 && ts - h.t1 < RUB) { carryOff(h); h.m = 'dead'; h.free = true; return false; } // 들리자마자 움직이면 화면을 넘기려던 손가락
    if (!h.moved && Math.abs(h.p.y - h.o.y) >= MOVE) { h.moved = true; h.tm = ts; h.rt = requestAnimationFrame(() => roll(h, performance.now())); } carryDraw(h); return true;
  }
  function carryDraw(h) {
    const a = h.at, me = a[h.i], z = a[a.length - 1], dy = clamp(h.p.y - h.o.y + box.scrollTop - h.s0, a[0].y - me.y - 6, z.y + z.h - me.y - me.h + 6), top = me.y + dy, end = top + me.h; h.dy = dy; h.el.style.transform = `translate3d(0,${dy.toFixed(1)}px,0)`; if (!h.moved) return;
    /* 끄는 줄의 앞선 끝이 이웃의 한가운데를 넘으면 그 이웃이 비켜요. 되돌아올 때는 6px 더 */
    let to = h.i; for (let j = h.i + 1; j < a.length; j++) if (end > a[j].y + a[j].h / 2 + (h.to >= j ? -6 : 0)) to = j; if (to === h.i) for (let j = h.i - 1; j >= 0; j--) if (top < a[j].y + a[j].h / 2 + (h.to <= j ? 6 : 0)) to = j;
    if (to === h.to) return; h.to = to; buzz(8); h.l.forEach((x, j) => { if (j !== h.i) x.style.transform = j > h.i && j <= to ? `translateY(${-me.h}px)` : j < h.i && j >= to ? `translateY(${me.h}px)` : ''; });
  }
  function roll(h, was) { // 위아래 끝 가까이에서는 목록이 저절로 넘어가요. 가까울수록 빨리
    if (g !== h || h.m !== 'carry') return; const now = performance.now(), v = box.getBoundingClientRect(), dy = h.p.y - h.o.y, k = dy < 0 ? -clamp(1 - (h.p.y - v.top) / REACH, 0, 1) : clamp(1 - (v.bottom - h.p.y) / REACH, 0, 1);
    if (k) { const s = box.scrollTop; box.scrollTop = s + Math.sign(k) * Math.max(1, Math.abs(k) * .75 * Math.min(34, now - was)); if (box.scrollTop !== s) carryDraw(h); } h.rt = requestAnimationFrame(() => roll(h, now));
  }
  /* 그만두기: 모두 제자리로 미끄러져요 */
  function carryOff(h) { cancelAnimationFrame(h.rt); const l = h.l; l.forEach(x => { x.style.transform = ''; }); h.el.classList.add('back'); setTimeout(() => { if (g?.m === 'carry') return; root.classList.remove('sorting'); l.forEach(x => x.classList.remove('carry', 'back')); }, calm() ? 0 : 170); }
  function carryEnd(h, ok, ts) {
    if (ok && !h.moved) { carryOff(h); renderDay(); return askWipe(h.ex); } if (!ok || h.to === h.i || ts - h.tm < FLING) return carryOff(h); // 튕긴 것은 끈 것이 아니에요
    cancelAnimationFrame(h.rt); const o = h.l.map(x => x.dataset.ex); o.splice(h.to, 0, o.splice(h.i, 1)[0]); h.el.classList.remove('carry'); root.classList.remove('sorting'); buzz(14); reorder(o, h.ex);
  }

  // ── 밀기: 꽂기와 빼기
  function swipe(h) {
    clearTimeout(h.t); quiet(h); holdOff(); clearToast(h); const n = h.r.qs.length, box = sts(h.el);
    if (h.m === 'add') {
      if (n >= MAX) { h.m = 'dead'; h.used = true; re(box, 'shk'); toast(`한 운동에 ${MAX}세트까지 넣어요`); return; }
      const seat = layRow(h.r, [...h.r.qs.map(q => q.x), h.r.last]).pop().plates.pop(), W = $('#logscroll').clientWidth, el = document.createElement('div'); el.className = 'st inc off mv' + (seat.thin ? ' thin' : ''); el.innerHTML = `<span class="c${seat.rot ? ' rot' : ''}">${plateIn(seat)}</span>`; h.sx = W + 6; put(el, { x: h.sx + 'px', w: seat.w + 'px', h: seat.h + 'px', fs: seat.fs + 'px' });
      box.append(el); h.inc = el; h.seat = seat; h.W = W;
    } else {
      h.i = h.r.qs.findLastIndex(q => q.o); h.all = (h.i < 0 ? h.r.qs.map((q, i) => i) : [h.i]).map(i => { const el = plate(h.el, i); el.classList.add('mv'); return [el, parseFloat(el.style.getPropertyValue('--x'))]; }); [h.pl, h.at] = h.all[0]; // 끝낸 것만 있으면(h.i < 0) 모두 함께 조금만
    }
    h.used = true;
  }
  const arm = (h, el, v) => { if (h.arm === v) return; h.arm = v; el.classList.toggle('arm', v); if (v) buzz(10); };
  function swipeMove(h) {
    const dx = h.p.x - h.p0.x;
    if (h.m === 'add') { arm(h, h.inc, -dx >= (h.arm ? ARM - 16 : ARM)); const fx = h.p.x - h.el.getBoundingClientRect().left - h.seat.w / 2, x = Math.max(h.seat.x, h.sx + (fx - h.sx) * clamp(-dx / 56, 0, 1)), snap = !!h.arm && x - h.seat.x < 56; // 가까우면 자석처럼
      if (snap !== !!h.snap) { h.snap = snap; h.inc.classList.toggle('sat', snap); if (snap) h.fly = iron.slam(() => h.inc, x, h.r.last.kg); else { iron.off(h.fly); h.fly = null; } } put(h.inc, { x: (snap ? h.seat.x : x) + 'px' }); }
    else if (h.i < 0) h.all.forEach(([el, x]) => put(el, { x: x + 20 * Math.tanh(Math.max(0, dx) / 90) + 'px' })); else { const d = Math.max(0, dx); arm(h, h.pl, d >= (h.arm ? ARM - 16 : ARM)); put(h.pl, { x: h.at + d + 'px' }); }
  }
  const spring = h => h.all.forEach(([el, x]) => { void el.offsetWidth; el.classList.remove('mv', 'arm'); put(el, { x: x + 'px' }); });
  /* 짧아도 빠르게 튕기면 한 번. 되돌아오던 손가락은 그만둔 것 */
  function enough(h) { const T = h.trail, l = T[T.length - 1], a = T.find(q => l[0] - q[0] <= 90) || l, s = h.m === 'add' ? -1 : 1, v = l[0] > a[0] ? s * (l[1] - a[1]) / (l[0] - a[0]) : 0, d = s * (h.p.x - h.p0.x); return h.arm ? v > -.5 : d >= FLICK && (v > FAST || v > -.05 && d / Math.max(1, l[0] - T[0][0]) > FAST); }

  // ── 저장하는 곳
  function addOne(h) {
    const { ex, r } = h, v = r.last, n = r.qs.length + 1, from = parseFloat(h.inc.style.getPropertyValue('--x')); rollover(); h.inc.remove(); handSet('s');
    if (day >= today()) addPlan([{ ex, date: day, ...v }], true); else addSets([{ ex, date: day, ...v }]);
    const at = () => { const el = rowOf(ex); return el && plate(el, n - 1); }; if (h.fly) iron.move(h.fly, at); else iron.slam(at, from, v.kg); // 손가락 밑에서 이미 날고 있었으면 그대로 이어서
  }
  function takeOne(h) {
    const { ex, r } = h, q = r.qs[h.i], gone = h.pl.cloneNode(true), x = parseFloat(h.pl.style.getPropertyValue('--x')), part = shareOf(ex, h.i); dropSlots([q.o.x.k]);
    if (r.db) CL.at('slide', q.x.kg, 0, .75); else CL.slide(0, q.x.kg); lighter(ex, part); const up = r.db && r.qs.length === 1;
    const el = rowOf(ex); if (!el || calm()) return; gone.classList.add('inc', 'mv'); gone.classList.remove('arm', 'next', 'hold'); gone.removeAttribute('data-i'); gone.removeAttribute('data-key'); gone.removeAttribute('data-set'); gone.setAttribute('aria-hidden', 'true'); sts(el).append(gone); gone.animate(r.db ? [{ transform: `translate3d(${x}px,-14px,0)` }, up ? { transform: `translate3d(${x + 14}px,${-rectOf(sts(el)).y - r.bh}px,0) rotate(7deg)` } : { transform: `translate3d(${$('#logscroll').clientWidth + 10}px,-34px,0) rotate(9deg)` }] : [{ transform: `translate3d(${x}px,0,0)` }, { transform: `translate3d(${$('#logscroll').clientWidth + 10}px,0,0)` }], { duration: up ? 260 : 150, easing: 'cubic-bezier(.4,0,.9,.6)', fill: 'forwards' }).onfinish = () => gone.remove();
  }
  function change(h) { // 원판 하나의 무게나 횟수, 또는 둘 다
    const { ex, r, x0 } = h, q = r.qs[h.i], v = Object.fromEntries(Object.entries(h.v).filter(([k, n]) => n !== x0[k])); if (!Object.keys(v).length) return renderDay(); if ('kg' in v) { handSet('k'); heft.end(v.kg, v.kg > x0.kg); } if ('reps' in v || 'sec' in v) handSet('h');
    if (q.o) { const p = planOn(day), x = p && openSlots(p).find(y => y.x.k === q.o.x.k)?.x; if (x) { Object.assign(x, v, p.ah && 'kg' in v && { own: true }); setPlan(p); } return render(); }
    if (!demo) pull(); const cur = setById(q.s.id); if (!cur) return renderDay(); Object.assign(cur, v, { u: Math.max(Date.now(), cur.u + 1) }); changed();
  }
  function finish(ok, ts = performance.now()) {
    const h = g; if (!h) return; g = null; clearTimeout(h.t); quiet(h); if (h.m === 'carry') { const l = later; later = false; carryEnd(h, ok, ts); if (l) renderDay(); return; } clearTimeout(h.x?.rt); clearTimeout(h.y?.rt); ro.hidden = true; h.el.classList.remove('busy', 'cov', 'kgd'); const kind = h.m; if (ok && kind === 'lift' && h.moved) steady(h, ts);
    if (kind === 'add') { if (ok && enough(h)) addOne(h); else if (h.inc) { const el = h.inc; iron.off(h.fly); void el.offsetWidth; el.classList.remove('mv', 'arm'); put(el, { x: h.sx + 'px' }); setTimeout(() => el.remove(), 200); } }
    else if (kind === 'del') { if (ok && h.i >= 0 && enough(h)) takeOne(h); else spring(h); }
    else if (kind === 'cut') renderDay();
    else if (kind === 'lift') { if (!ok) renderDay(); else if (h.moved) change(h); else { renderDay(); const q = h.r.qs[h.i]; if (q) askWipe(h.ex, q.s?.id, { k: q.o?.x.k, title: `${h.i + 1}세트째` }); } }
    if (later) { later = false; renderDay(); }
  }
  function move(p, ts) { // true면 화면이 넘어가지 않게 막아요
    const h = g; if (!h) return false; h.p = p; const dx = p.x - h.p0?.x, dy = p.y - h.p0?.y, ax = Math.abs(dx), ay = Math.abs(dy); if (h.trail) { h.trail.push([ts, p.x]); if (h.trail.length > 14) h.trail.splice(1, 1); }
    if (h.m === 'pend') {
      if (Math.hypot(dx, dy) > (h.st ? STILL : SLOP)) { clearTimeout(h.t); quiet(h); } if (ax < SLOP && ay < SLOP) return false; if (h.row) { h.m = 'dead'; return false; }
      if (h.edge || ay > ax * .8 || dx > 0 && !h.r.qs.length) { h.m = 'dead'; return false; } // 위아래는 언제나 화면 넘기기
      h.m = dx < 0 ? 'add' : 'del'; swipe(h);
    }
    if (h.m === 'add' || h.m === 'del') { swipeMove(h); return true; } if (h.m === 'lift') return liftMove(h, ts); if (h.m === 'carry') return carryMove(h, ts); return h.used && !h.free;
  }
  function down(p, t, ts) { if (early) return; const el = t.closest?.('.ex'), r = el && rows.get(el.dataset.ex); if (!r) return; const row = el.classList.contains('min'), st = t.closest('.st'), h = g = { m: 'pend', row, el, r, ex: el.dataset.ex, st, p0: p, p, trail: [[ts, p.x]], edge: p.x < EDGE || p.x > innerWidth - EDGE }; if (st) h.t = setTimeout(() => { if (g === h && h.m === 'pend') lift(h, +st.dataset.i); }, isDone(h) ? LIFTD : LIFT); else if (row || t.closest('header')) { h.tt = setTimeout(() => el.classList.add('hold'), 120); h.t = setTimeout(() => { if (g === h && h.m === 'pend') carry(h); }, HOLD); } }
  // 터치
  const P = t => ({ x: t.clientX, y: t.clientY, id: t.identifier }), O = { passive: false }, stop = e => { if (e.cancelable) e.preventDefault(); };
  root.addEventListener('touchstart', e => { const T = e.touches; if (T.length === 1) { if (g) finish(false); down(P(T[0]), T[0].target, e.timeStamp); } else if (g?.m === 'pend') letgo(g); else if (g?.used) { stop(e); if (g.m === 'carry') { carryOff(g); g.m = 'dead'; } } }, O);
  root.addEventListener('touchmove', e => {
    if (!g) return;
    const t = [...e.touches].find(q => q.identifier === g.p0.id); if (t && move(P(t), e.timeStamp)) stop(e); // 처음 닿은 손가락만 따라가요
  }, O);
  root.addEventListener('touchend', e => { if (!g) return; if (g.used) stop(e); if ([...e.touches].some(t => t.identifier === g.p0.id)) return; g.trail?.push([e.timeStamp, g.p.x]); finish(true, e.timeStamp); }, O);
  root.addEventListener('touchcancel', () => finish(false));
  root.addEventListener('contextmenu', e => { if (e.target.closest('.ex')) e.preventDefault(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(false); });
  // 마우스
  let ms = false; root.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button) return; ms = true; down({ x: e.clientX, y: e.clientY }, e.target, e.timeStamp); });
  addEventListener('pointermove', e => { if (ms && e.pointerType === 'mouse') move({ x: e.clientX, y: e.clientY }, e.timeStamp); });
  addEventListener('pointerup', e => { if (!ms || e.pointerType !== 'mouse') return; ms = false; if (g?.used) { eatUp = true; setTimeout(() => { eatUp = false; }, 400); } g?.trail?.push([e.timeStamp, g.p.x]); finish(true, e.timeStamp); });
  addEventListener('blur', () => { if (ms) { ms = false; finish(false); } });
  return { wait: () => g && (!g.row || g.m === 'carry') ? later = true : false };
})();
/* 바벨 쓰는 법: 움직이는 작은 보기 하나. 줄을 누르면 그 손짓을 다시 보여 줘요. 움직임을 줄인 휴대폰에서는 멈춘 그림 */
function barGuide() {
  const L = [['왼쪽으로 밀기', '한 세트 넣기. 앞 원판과 같은 무게로'], ['한 번 누르기', '끝낸 세트로 바꾸기. 띠가 붙어요'], ['끝낸 원판 누르기', '안 한 세트로 되돌리기. 자리는 그대로'], ['꾹 누른 채 옆으로', '횟수. 오른쪽으로 많이, 왼쪽으로 적게'], ['그대로 위아래로', '무게. 위로 무겁게, 아래로 가볍게. 손을 안 떼고 둘 다 바꿔요'], ['오른쪽으로 밀기', '안 한 세트 하나 빼기. 끝낸 것은 안 빠져요']], calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const d = sheet('바벨 쓰는 법', `<div id="bg" aria-hidden="true"><div class="bbl"><div class="sts"></div></div><p id="bg-n"></p></div><div class="rows">${L.map(([a, b], i) => `<button class="go" data-g="${i}" aria-pressed="${!i}"><span>${a}<em>${b}</em></span></button>`).join('')}</div><p class="note" style="padding-top:16px;border-top:1px solid var(--line)">꾹 눌렀다 그대로 떼면 숫자를 적거나 지울 수 있어요. 운동 이름을 꾹 누른 채 위아래로 끌면 운동 순서가 바뀌고, 그대로 떼면 다른 운동으로 바꿀 수 있어요. 밀지 않고 넣으려면 운동 이름을 눌러 ‘이 운동 기록하기’. 덤벨도 똑같이 움직여요. 맨 아래 막대는 누르면 운동 넣기, 위로 밀면 바로 듣기예요. 소리와 진동은 설정에서 꺼요.</p>`, '', { cls: 'tall' });
  const box = d.querySelector('.sts'), say = d.querySelector('#bg-n'); let k = 0, k0 = 0, t0 = performance.now(); const KEY = [0, 1, 5, 2, 3, 4]; // 줄 → 그림
  const draw = t => { k = KEY[k0]; // t 0~1: 그 손짓의 처음부터 끝까지. 순서대로 이어지는 한 이야기예요
    const W = box.clientWidth, e = clamp01((t - .15) / .5), z = e * e * (3 - 2 * e), drop = clamp01((t - .15) / .34) * .55 + Math.pow(clamp01((t - .49) / .05), 2) * .45, n = 3, w = k === 3 ? 60 + 2.5 * Math.round(z * 4) : 60, r = k === 2 ? 10 + Math.round(z * 3) : 10, solid = k === 5 && t < .45 || k === 1 && t > .45, nd = solid ? 3 : 2, sets = [10, 10, 10].map((v, i) => ({ kg: i === 2 ? w : 60, reps: i === 2 ? r : v, sec: null })), bar = B.lay(sets, { W: W + 24, ref: 60 })[0], at = bar.plates, l = at[n - 1], out = [];
    const x = k === 0 ? W + 10 + (l.x - W - 10) * drop : k === 4 ? l.x + (W + 10 - l.x) * z : l.x, s = k === 2 && t > .1 && t < .85 ? 1.12 : k === 3 && t > .1 && t < .85 ? 1.08 + z * .2 : 1, bump = k === 0 && t > .54 && t < .58 ? -3 : 0;
    at.forEach((q, i) => out.push(`<div class="st mv${i < nd ? '' : ' off'}${i === 2 && s > 1 ? ' hold' : ''}" style="${plateVars({ ...q, x: (i === 2 ? x : q.x) + bump })};--s:${i === 2 ? s : 1}"><span class="c">${plateIn(q)}</span></div>`));
    const cx = x + l.w / 2, dot = (a, b, on = 1) => `<i class="dot" style="left:${a}px;top:${b}px;opacity:${on}"></i>`, on = t < .8 ? 1 : 0;
    if (k === 0 || k === 4) out.push(dot(cx, 60, on)); if (k === 1 || k === 5) out.push(dot(cx, 60, t > .3 && t < .6 ? 1 : .35)); if (k === 2) out.push(dot(cx + z * 52, 60, on)); if (k === 3) out.push(dot(cx, 66 - z * 48, on));
    box.innerHTML = out.join(''); say.textContent = k === 2 ? `${r}회` : k === 3 ? `${kgf(w)}kg` : k === 1 || k === 5 ? (solid ? '했어요' : '예정') : L[k0][0];
  }, clamp01 = v => Math.max(0, Math.min(1, v));
  const pick = i => { k0 = i; t0 = performance.now(); $$('[data-g]', d).forEach(b => b.setAttribute('aria-pressed', +b.dataset.g === i)); if (calm) draw(.6); };
  d.querySelector('.rows').onclick = e => { const b = e.target.closest('[data-g]'); if (b) pick(+b.dataset.g); }; pick(0); if (calm) return;
  const f = now => { if (!d.isConnected) return; const t = (now - t0) / 2600; if (t >= 1) pick((k0 + 1) % L.length); draw(clamp01(t >= 1 ? 0 : t)); requestAnimationFrame(f); }; requestAnimationFrame(f);
}
function planOff() { if (day > today()) { const d = day, n = handMade(d); return n ? confirmSheet('예정을 치울까요?', `${nearD(d)}에 짜 둔 ${n}세트`, '치우기', () => clearDay(d)) : clearDay(d); } const o = openSlots(getPlan()); if (o.length) confirmSheet('예정을 치울까요?', `안 한 ${o.length}세트`, '치우기', () => { dayFresh = true; dropSlots(openSlots(getPlan()).map(o => o.x.k), true); }); }

// ── 루틴
const rname = r => r.name.replace(/\s*루틴$/, '');
const exs = r => r.items.map(i => exName(i.ex)).join(', ');
function setsText(ss) { // 60kg × 10번 × 3세트
  const u = new Set(ss.map(s => s.kg)), v = new Set(ss.map(s => s.sec ?? s.reps)), f = ss[0], k = [...u], lo = Math.min(...k), hi = Math.max(...k);
  return `${u.size > 1 ? `${kgf(lo)}~${kgf(hi)}kg, ` : f.kg ? `${f.kg < 0 ? '보조 ' : ''}${kgf(Math.abs(f.kg))}kg, ` : ''}${v.size === 1 ? `${f.sec != null ? secf(f.sec) : f.reps + '회'}씩 ${ss.length}세트` : ss.some(s => s.sec > 120) ? ss.map(s => secf(s.sec)).join(', ') : ss.map(s => s.sec ?? s.reps).join(', ') + (f.sec != null ? '초' : '회')}`;
}
const freeName = n => { const has = new Set(S.routines.map(r => r.name)); let x = n, i = 2; while (has.has(x)) x = `${n} ${i++}`; return x; };
function saveRoutine(r) {
  if (!demo) pull(); const old = S.routines.find(x => x.id === r.id), x = cleanRoutine({ ...r, u: old ? bump(old) : Date.now() }); if (!x) return null;
  S.routines = old ? S.routines.map(y => y.id === x.id ? x : y) : [...S.routines, x]; changed(); return x;
}
function dropRoutine(r) {
  if (!demo) pull(); for (const [d, e] of Object.entries(S.days || {})) if (e.r === r.id) S.days = { ...S.days, [d]: { ...e, items: structuredClone(r.items), name: rname(r) } }; /* 벌써 넣어 둔 날은 그대로 */ S.routines = S.routines.filter(x => x.id !== r.id); S.deleted[r.id] = { u: bump(r), m: today().slice(0, 7) }; changed();
}
/* 그날과 똑같은 루틴이 벌써 있나 */
const madeOf = dt => { const k = l => JSON.stringify(l.map(i => [i.ex, i.sets.map(s => [s.kg || 0, s.reps ?? null, s.sec ?? null])])), me = k(dayItems(dt)); return S.routines.some(r => k(r.items) === me); };
/* 그날 화면에 보이는 운동 모두: 한 것과 아직 안 한 것 */
function dayItems(dt) {
  const a = S.sets.filter(s => s.date === dt), q = planOn(dt); if (!q) return [...byEx(a)].map(([ex, ss]) => ({ ex, sets: ss.map(shape) }));
  const p = structuredClone(q), m = new Map(), by = f => p.items.filter(f).sort((x, y) => (x.ts || 0) - (y.ts || 0)), pre = i => i.ts && i.ts < (p.t || 0); if (!p.ah) seat(p, a.map(s => s.ex));
  for (const i of [...by(pre), ...by(i => !i.ts), ...by(i => i.ts && !pre(i))]) m.set(i.ex, [...(m.get(i.ex) || []), ...i.sets.map(x => shape(setById(x.id) || x))]); return [...m].map(([ex, sets]) => ({ ex, sets })).filter(i => i.sets.length);
}
/* 루틴으로 만들 것이 있는 날: 한 것이 있거나, 직접 짜 둔 것이 있을 때. 루틴을 그대로 넣기만 한 날은 아니에요 */
const makeable = dt => S.sets.some(s => s.date === dt) || (dt > today() ? !!handMade(dt) : openSlots(planOn(dt)).some(o => o.x.own));
function fromDay(dt) { // 그날 운동을 그대로 루틴으로
  const g = dayItems(dt), l = partsOf(g); if (!g.length) return;
  saveRoutine({ id: rid('r_'), name: freeName(l ? `${l} 하는 날` : '내 루틴'), items: g.map(i => ({ ...i, each: true })) });
}
/* 세트마다 다르게 정한 운동의 지난번 무게: 세트마다 그 차례의 지난번 것. 지난번에 못 한 세트는 앞 세트와 같은 무게로 정했으면 앞 세트를 따라요.
   그러고도 정해 둔 오르내림과 맞을 때만 써요: 다른 날 60kg만 했다고 20, 40, 60이 모두 60이 되면 안 돼요 */
function eachKg(ss, ld) {
  const v = []; ss.forEach((x, n) => { v.push(x.sec != null || x.own ? x.kg : ld[n] ? ld[n].kg : n && x.kg === ss[n - 1].kg ? v[n - 1] : x.kg); });
  return v.every((k, n) => { const d = n && ss[n].kg - ss[n - 1].kg; return !d || d * (k - v[n - 1]) > 0; }) ? v : ss.map(x => x.kg);
}
/* 루틴 → 그날 들 세트. 미리보기와 불러오기가 같은 것을 써요. own = 그날 것으로 무게를 직접 정한 세트 */
function routineItems(r, t = today()) {
  return r.items.filter(i => D.byId(i.ex)).map(i => {
    const l = cfg().lastw ? S.sets.filter(s => s.ex === i.ex && s.date < t).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts - b.ts) : [], ld = l.length ? l.filter(s => s.date === l[l.length - 1].date) : [], kgs = i.each && ld.length ? eachKg(i.sets, ld) : null;
    return { ex: i.ex, sets: i.sets.map((x, n) => ({ kg: kgs ? kgs[n] : ld.length && x.sec == null && !x.own ? (ld[n] || ld[ld.length - 1]).kg : x.kg, reps: x.reps, sec: x.sec, id: null, k: x.k || rid('p_'), ...(x.own && { own: true }) })), ...(i.each && { each: true }), ...(!i.sets.length && i.last && { last: i.last }) };
  });
}
/* 반복 정하기. 한 요일에는 루틴 하나, '늘 이 루틴'도 하나: 새로 고른 쪽으로 옮겨요. 루틴 안의 운동은 그대로예요 */
function setRep(r, rep) {
  if (!demo) pull(); const d = rep?.d || [], put = (x, v) => { const y = { ...x, u: bump(x) }; delete y.rep; return { ...y, ...cleanRep(v) }; };
  S.routines = S.routines.map(x => x.id === r.id ? put(x, rep) : !x.rep ? x : rep?.all && x.rep.all ? put(x) : x.rep.d?.some(n => d.includes(n)) ? put(x, { ...x.rep, d: x.rep.d.filter(n => !d.includes(n)) }) : x); changed();
}
const repText = p => !p ? '반복' : p.all ? '늘 이 루틴' : `${p.d.length === 7 ? '날마다' : '매주 ' + p.d.map(n => WD[n]).join(' ')}${p.to ? ` · ${mdy(p.to)}까지` : ''}`;
const monthOn = () => { const a = at(today()), d = new Date(a.getFullYear(), a.getMonth() + 1, 1), n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(a.getDate(), n + 1) - 1); return iso(d); }; // 오늘부터 한 달: 1월 15일 → 2월 14일
function loadRoutine(r, yes) {
  rollover(); const cur = openSlots(getPlan()).filter(o => !o.x.own); // 안 끝난 다른 루틴이 있으면 먼저 물어요
  if (cur.length && !yes) return confirmSheet(`${rname(r)} 루틴으로 바꿀까요?`, `지금 루틴에서 안 한 ${cur.length}세트는 빠져요.`, '바꾸기', () => loadRoutine(r, true));
  const t = today(), was = iron.keys();
  const items = routineItems(r).filter(i => i.sets.length); items.forEach(i => { delete i.each; i.sets.forEach(x => { delete x.own; }); });
  if (!items.length) { toast('이 루틴에는 운동이 없어요. 먼저 운동을 넣어 주세요'); return; }
  /* 오늘 이미 넣었거나 한 운동이 먼저예요: 운동도 원판도 보이던 차례 그대로. 한 세트는 루틴 칸을 하나씩 대신하고, 직접 넣어 둔 칸은 남고, 루틴의 나머지는 그 뒤에 */
  const old = structuredClone(getPlan()) || { date: t, items: [] }; seat(old, S.sets.filter(s => s.date === t).map(s => s.ex)); const early0 = i => i.ts && i.ts < (old.t || 0), late0 = old.items.filter(i => i.ts).sort((a, b) => a.ts - b.ts), first = [];
  for (const ex of new Set([...late0.filter(early0), ...old.items.filter(i => !i.ts), ...late0.filter(i => !early0(i))].map(i => i.ex))) {
    const mine = old.items.filter(i => i.ex === ex), its = items.filter(i => i.ex === ex), sets = mine.flatMap(i => i.sets).filter(x => done(x) || x.own).map(x => { const y = done(x) && its.find(i => i.sets.length)?.sets.shift(); return y ? { ...y, id: x.id } : done(x) ? mirror(setById(x.id)) : x; }), last = !sets.length && !its.length && mine.find(i => i.last)?.last;
    if (!sets.length && !last) continue; if (its[0]) { sets.push(...its[0].sets); items.splice(items.indexOf(its[0]), 1); } first.push({ ex, sets, ...(last && { last }) });
  }
  onGoing(t); setPlan({ date: t, name: rname(r) || partsOf(r.items), items: [...first, ...items.filter(i => i.sets.length)], t: Date.now() }); if (r.day === t) dropDay(t); // 시작했으면 이제 오늘 것이에요
  $$('dialog[open]').forEach(x => x.close()); hopT = clearTimeout(hopT); folded(t) ? setBig('', t, true) : setBig(null, t); if (tab !== 'log') show('log'); go(t); iron.land(openSlots(getPlan()).map(o => o.x.k), was); if (!openSlots(getPlan()).length) toast('오늘 이미 다 한 루틴이에요');
}
/* 지난 날에 루틴 넣기: 예정이 없는 날이라 한 것으로 적어요. 몇 세트를 무슨 무게로 적는지 먼저 보여 주고 물어요. 그날 적은 것은 그대로 두고, 벌써 한 세트는 루틴의 세트를 하나씩 대신해서 두 번 넣어도 겹치지 않아요 */
function didRoutine(d, r) {
  const left = () => { const n = {}; S.sets.forEach(s => { if (s.date === d) n[s.ex] = (n[s.ex] || 0) + 1; }); return routineItems(r, d).map(i => ({ ex: i.ex, sets: i.sets.filter(() => !(n[i.ex]-- > 0)) })).filter(i => i.sets.length); };
  const its = left(), day1 = d > shift(today(), -300) ? md(d) : mdy(d); if (!its.length) return toast(`${day1}에 이미 다 한 루틴이에요`);
  const w = sheet(`${day1}에 한 것으로 적을까요?`, `<p class="lead">${esc(rname(r) || partsOf(r.items))}, ${its.reduce((a, i) => a + i.sets.length, 0)}세트</p><div class="rows">${its.map(i => `<p class="er"><span>${esc(exName(i.ex))}<em>${esc(setsText(i.sets))}</em></span></p>`).join('')}</div>${S.sets.some(s => s.date === d) ? '<p class="note" style="margin-top:16px">그날 적은 세트는 그대로 둬요.</p>' : ''}`, '<button class="btn line grow" data-x>그만두기</button><button class="btn act grow" id="yes">적기</button>');
  let once = false; w.querySelector('#yes').onclick = () => {
    if (once) return; once = true; const was = iron.keys(), ids = addSets(left().flatMap(i => i.sets.map(x => ({ ex: i.ex, date: d, ...shape(x) })))); $$('dialog[open]').forEach(x => x.close()); if (d === day) { if (tab !== 'log') show('log'); go(d); } iron.land(ids, was); entered({ ids, ks: [] }); // 말로 한 날짜는 그 말에만: '어제 …'라고 했으면 보던 날에 그대로 있어요
  };
}
/* 앞날에 루틴 넣기. 누르면 바로. 직접 짜 둔 것이 있을 때만 먼저 물어요. ask: 말이나 글로 시킨 것은 날짜를 보여 주고 */
function putRoutine(d, r, ask) {
  rollover(); if (d === today()) return loadRoutine(r); if (!r.items.some(i => D.byId(i.ex))) return toast('이 루틴에는 운동이 없어요. 먼저 운동을 넣어 주세요'); if (d < today()) return didRoutine(d, r);
  const n = handMade(d), put = () => {
    if (d <= today()) return; const was = iron.keys(); weekly(d)?.id === r.id ? dropDay(d) : putDay(d, { r: r.id, name: rname(r), items: structuredClone(r.items) });
    $$('dialog[open]').forEach(x => x.close()); setBig(null, d); if (tab !== 'log') show('log'); go(d); iron.land(openSlots(planOn(d)).map(o => o.x.k), was);
  }, gone = n ? `짜 둔 ${n}세트는 빠져요.` : '';
  if (ask) confirmSheet(`${rname(r)} 루틴`, `${nearD(d)}에 넣어요. ${gone}`.trim(), '넣기', put); else if (n) confirmSheet(`${rname(r)} 루틴으로 바꿀까요?`, gone, '바꾸기', put); else put();
}
/* '가슴 루틴 불러와': 이름이 하나로 정해지면 바로, 아니면 고르게 해요 */
function sayRoutine(name, d = day, at) { // at: 이름만 말했을 때 그 루틴(들). 하나면 보여 주고 한 번 눌러 넣어요. 언제나 보고 있는 날(날짜를 말했으면 그날)에
  const ago = /^(어제|그제|그저께|엊그제)\s+(?=\S)/.exec(name || ''); if (ago && !at && !S.routines.some(r => norm(r.name) === norm(name))) { d = shift(today(), ago[1] === '어제' ? -1 : -2); name = name.slice(ago[0].length); }
  const show = r => d !== today() ? putRoutine(d, r, true) : openSlots(getPlan()).some(o => !o.x.own) || !r.items.some(i => D.byId(i.ex)) ? loadRoutine(r) : confirmSheet(`${rname(r)} 루틴`, `${mdy(today())}에 넣어요.`, '넣기', () => loadRoutine(r));
  rollover(); if (at) { const h = at.map(i => S.routines[i]).filter(Boolean); if (h.length === 1) return show(h[0]); if (d !== day) go(d); return routines(); }
  const k = x => norm(x).replace(/루틴|하는날|[x×]/g, '').replace(/다리/g, '하체').replace(/엉덩이|힙/g, '둔근').replace(/코어/g, '복근'), n = k(name || ''), a = S.routines, hit = n ? [a.filter(r => norm(r.name) === norm(name)), a.filter(r => k(r.name) === n), a.filter(r => k(r.name).includes(n)), a.filter(r => k(r.name) && n.includes(k(r.name)))].find(x => x.length) || [] : a;
  if (hit.length === 1) return d !== today() || norm(hit[0].name) !== norm(name || '') && n && k(hit[0].name) !== n ? show(hit[0]) : loadRoutine(hit[0]); if (d !== day) go(d); routines(); if (n && !hit.length && a.length) toast(`‘${name}’ 루틴을 찾지 못했어요. 골라 주세요`);
}
function routines() {
  const here = makeable(day), d = sheet(day !== today() ? `${near(day)} 루틴` : '루틴', '<div id="rl"></div>', '<button class="btn line grow" id="r-new">새 루틴 만들기</button>', { cls: 'tall', onclose: () => { drawRoutines = null; } });
  const box = d.querySelector('#rl'), ran = r => { // 정말 한 날과 그날 한 만큼. 불러오기만 한 날은 나오지 않아요
    const need = {}, by = {}; let all = 0; r.items.forEach(i => { need[i.ex] = (need[i.ex] || 0) + i.sets.length; all += i.sets.length; });
    for (const s of S.sets) if (need[s.ex]) { const c = by[s.date] ||= {}; c[s.ex] = (c[s.ex] || 0) + 1; }
    const kinds = Object.keys(need).length; return Object.keys(by).filter(d => Object.keys(by[d]).length >= Math.max(1, kinds * .5)).sort().reverse().slice(0, 1).map(d => { const n = Object.keys(by[d]).reduce((a, x) => a + Math.min(by[d][x], need[x]), 0); return `${mdy(d)} ${n >= all ? '다 함' : `${all}세트 중 ${n}`}`; });
  };
  let openR = ''; // 반복을 펼친 루틴
  const repHtml = r => {
    const p = repOf(r), on = openR === r.id, seg = (k, t, v) => `<button data-sp="${k}" aria-pressed="${v}">${t}</button>`;
    return `<div class="rp${p ? ' rep' : ''}"><button data-rp="${r.id}" aria-expanded="${on}"><span class="sr">${esc(r.name)} </span>${repText(p)}${I.dn}</button>${on ? `<div class="wd" role="group" aria-label="요일">${[...WD].map((w, i) => `<button data-wd="${i}" aria-label="${w}요일" aria-pressed="${!!p?.d?.includes(i)}">${w}</button>`).join('')}</div>${p?.d ? `<div class="seg" role="group" aria-label="언제까지">${seg('m', '한 달', !!p.to)}${seg('', '계속', !p.to)}</div>` : `<button class="sw" data-rall role="switch" aria-checked="${!!p?.all}"><b>늘 이 루틴</b><i></i></button>`}</div>` : '</div>'}`;
  };
  const draw = () => {
    box.innerHTML = S.routines.length ? `<div class="rows">${S.routines.map(r => { const l = ran(r); return `<div class="rt"><button data-rl="${r.id}"><b>${esc(r.name)}</b><span>${esc(exs(r)) || '운동을 넣어 주세요'}</span>${l.length ? `<em>${l.join(', ')}</em>` : ''}</button><button class="ic" data-re="${r.id}" aria-label="${esc(r.name)} 고치기">${I.pen}</button></div>${repHtml(r)}`; }).join('')}<button class="sw" id="r-last" role="switch" aria-checked="${cfg().lastw}"><b>지난번에 든 무게로 불러오기</b><i></i></button></div>` : `<p class="lead">자주 하는 운동을 묶어 두면 한 번에 불러와요. 세트를 끝낼 때마다 원판만 누르면 돼요.</p>`;
    const mine = day === today() && hasToday() && !ownDay(day)?.off && dayR(day); if (mine && mine.items.some(i => i.sets.length)) box.insertAdjacentHTML('afterbegin', `<div class="rt" style="border-bottom:1px solid var(--line)"><button data-rday><b>오늘 하려던 운동</b><span>${esc(exs(mine))}</span></button></div>`); // 다른 것을 먼저 적어서 안 깔린 오늘 것
    if (here && !madeOf(day)) box.insertAdjacentHTML('beforeend', `<button class="go" id="r-day"><span>${day === today() ? '오늘' : md(day)} 운동을 루틴으로 만들기</span>${I.plus}</button>`);
  }; draw(); drawRoutines = draw;
  box.onclick = e => {
    const q = e.target.closest('.rp button'), me = q && S.routines.find(r => r.id === q.closest('.rp').querySelector('[data-rp]').dataset.rp);
    if (me) {
      const p = repOf(me), k = q.dataset, again = Object.keys(k)[0]; if (k.rp) { openR = openR === me.id ? '' : me.id; draw(); box.querySelector('.wd')?.parentNode.scrollIntoView({ block: 'nearest' }); }
      else if (k.wd) { const n = +k.wd, d = p?.d || []; setRep(me, { ...(p?.to && { to: p.to }), d: d.includes(n) ? d.filter(x => x !== n) : [...d, n] }); }
      else if ('sp' in k) setRep(me, { d: p.d, ...(k.sp && { to: p.to || monthOn() }) }); else setRep(me, p?.all ? null : { all: true });
      return [...box.querySelectorAll(`[data-${again}]`)].find(x => x.dataset[again] === k[again])?.focus({ preventScroll: true });
    }
    const a = e.target.closest('[data-rl]'), b = e.target.closest('[data-re]'), f = x => S.routines.find(r => r.id === x);
    if (e.target.closest('[data-rday]')) { const r = dayR(today()); if (r) loadRoutine(r); } else if (a) { const r = f(a.dataset.rl); if (r) putRoutine(day, r); } else if (b) editRoutine(f(b.dataset.re), draw); else if (e.target.closest('#r-day')) { fromDay(day); draw(); }
    else if (e.target.closest('#r-last')) { setCfg('lastw', !cfg().lastw); e.target.closest('#r-last').setAttribute('aria-checked', cfg().lastw); }
  };
  /* 이름을 꾹: 그 루틴으로 할 수 있는 일. 짧게 누르면 바로 불러오기 */
  holdable(box, t => { const el = t.closest('[data-rl]'), r = el && S.routines.find(x => x.id === el.dataset.rl); return r ? { el, run() {
    const m = sheet(r.name, '', `<button class="btn act" id="rh-go">${day < today() ? `${md(day)}에 적기` : `${day > today() ? near(day) : '오늘'} 하기`}</button><button class="btn line" id="rh-ed">고치기</button><button class="quiet" id="rh-del">루틴 지우기</button>`, { cls: 'ask' }), on = (q, f) => { m.querySelector(q).onclick = () => { m.close(); f(); }; };
    on('#rh-go', () => putRoutine(day, r)); on('#rh-ed', () => editRoutine(r, draw)); sure(m.querySelector('#rh-del'), () => { m.close(); dropRoutine(r); draw(); });
  } } : null; });
  d.querySelector('#r-new').onclick = () => { const d0 = day; editRoutine(null, draw, null, d0 !== today() && (r => putRoutine(d0, r))); }; // 다른 날에서 만든 루틴은 그날에도 바로
}
/* 세트마다 한 줄: 확인 화면과 루틴 고치기가 같이 써요. both: 시간 운동의 무게도 */
const setRow = (e, s, b, id, x, both) => { const bad = badSet(s), as = assisted(e, s.kg), t = s.timed && !(both && s.kg);
  const kg = () => numIn(id + 'kg', s.kg === null ? '' : Math.abs(s.kg), as ? 'kg 보조' : 'kg', 'decimal', `${b + 1}세트 ${as ? '보조 무게' : '무게'}`, s.kg === null), sec = u => numIn(id + 'sec', s.sec, u.mul || !(s.sec >= 60) ? u.unit : `초 (${secf(s.sec)})`, u.mul ? 'decimal' : 'numeric', `${b + 1}세트 시간`, bad, '', u.mul);
  return `<div class="row${t ? ' t' : ''}"><span>${b + 1}</span>${s.timed ? (t ? '' : kg()) + sec(secAs(e, s.sec)) : kg() + numIn(id + 'reps', s.reps, '회', 'numeric', `${b + 1}세트 횟수`, bad && s.kg !== null)}${x}</div>`; };
const firstSets = ex => { const l = S.sets.filter(s => s.ex === ex), dt = l.reduce((m, s) => s.date > m ? s.date : m, ''), e = D.byId(ex); return dt ? l.filter(s => s.date === dt).sort((a, b) => a.ts - b.ts).map(s => ({ kg: s.kg, reps: s.reps, sec: s.sec })) : Array.from({ length: 3 }, () => ({ kg: e.type === 'weight' ? 20 : /^assisted_/.test(ex) ? -20 : 0, reps: e.type === 'time' ? null : 10, sec: e.type === 'time' ? 60 : null })); };
function editRoutine(r, back, kept, made) {
  const o = kept || (r ? structuredClone(r) : { id: rid('r_'), name: '', items: [] }), sig = x => JSON.stringify(cleanRoutine({ ...x, name: x.name.trim() || '-' })), was = sig(r || { ...o, name: '', items: [] }), wide = new Set(); let open = -1, ok = false; // wide: 세트마다 펼친 운동
  const d = sheet(r ? '루틴 고치기' : '새 루틴', `<div class="fld"><input type="text" id="re-name" aria-label="루틴 이름" maxlength="40" autocomplete="off" placeholder="이름 (가슴 하는 날)" value="${esc(o.name)}"></div><div id="re-list" class="rows"></div><button class="go" id="re-add"><span>운동 넣기</span>${I.plus}</button>${r ? '<div class="tri" style="margin-top:24px"><button class="btn line" id="re-copy">루틴 복사</button><button class="btn line" id="re-del">루틴 지우기</button></div>' : ''}`, '<button class="btn act grow" id="ok">저장</button>', { keep: true, cls: 'tall', onclose: () => { back?.(); if (!ok && sig(o) !== was) confirmSheet('고친 것을 저장할까요?', o.name.trim() || '새 루틴', '이어서 고치기', () => editRoutine(r, back, o, made)).querySelector('.f [data-x]').textContent = '버리기'; } });
  const box = d.querySelector('#re-list'), nm = d.querySelector('#re-name'); nm.oninput = () => { o.name = nm.value; };
  const all = (ss, k, m) => { const v = new Set(ss.map(s => Math.abs(s[k] ?? 0))); return v.size === 1 ? { v: [...v][0], ph: '' } : { v: '', ph: `${kgf(inU(Math.min(...v), m))}~${kgf(inU(Math.max(...v), m))}` }; };
  const draw = () => {
    box.innerHTML = o.items.map((it, i) => {
      const e = D.byId(it.ex), f = it.sets[0], t = f.sec != null, on = i === open, c = (k, u, step) => ({ k, unit: u, step, free: k === 'kg' && e?.type === 'bodyweight', ...all(it.sets, k) }), u = secAs(e, f.sec);
      return `<div class="ri${on ? ' on' : ''}"><button data-ro="${i}" aria-expanded="${on}"><span>${esc(exName(it.ex))}<em>${esc(setsText(it.sets))}</em></span>${I.dn}</button>${on ? `<div class="rb">${wide.has(it) || it.each && varied(it.sets) ? it.sets.map((s, b) => setRow(e, { ...s, timed: s.sec != null }, b, `re-${b}-`, it.sets.length > 1 ? `<button class="ic" data-rms="${b}" aria-label="${b + 1}세트 빼기">${I.x}</button>` : '', true)).join('') + (it.sets.length < 30 ? `<div class="itf"><button data-adds>${I.plus}세트 더하기</button></div>` : '') : rform([...(!t || f.kg ? [c('kg', assisted(e, f.kg) ? 'kg 보조' : 'kg', 2.5)] : []), t ? { k: 'sec', ...u, ...all(it.sets, 'sec', u.mul) } : c('reps', '회', 1), { k: 'n', v: it.sets.length, unit: '세트', step: 1 }], { fine: !BAR.has(it.ex), on: 0 }) + '<div class="itf"><button data-each>세트마다 다르게</button></div>'}<div class="tri"><button class="btn line" data-rm="-1"${i ? '' : ' disabled'}>위로</button><button class="btn line" data-rm="1"${i < o.items.length - 1 ? '' : ' disabled'}>아래로</button><button class="btn line" data-rx>빼기</button></div></div>` : ''}</div>`;
    }).join('');
  }; draw(); bindForm(box, (k, v, by, i) => { put(k, by ? null : v, by); if (!by) return; if (k === 'n') i.value = o.items[open].sets.length; else { const m = k === 'sec' && mulOf(i), z = all(o.items[open].sets, k, m); i.value = inU(z.v, m); i.placeholder = z.ph; } }, { sets: () => o.items[open].sets, then: () => label() });
  const label = () => { const e = box.querySelector('.ri.on em'); if (e) e.textContent = setsText(o.items[open].sets); };
  const put = (k, v, by) => {
    if (!by && v == null) return;
    const it = o.items[open], ss = it.sets, neg = ss.some(s => s.kg < 0);
    if (k === 'n') { const n = Math.max(1, Math.min(30, by ? ss.length + by : v || 1)); while (ss.length > n) ss.pop(); while (ss.length < n) ss.push({ ...ss[ss.length - 1] }); }
    else ss.forEach(s => fit(s, k, by ? Math.abs(s[k] ?? 0) + by : v, neg, by));
    label();
  };
  const fit = (s, k, x, neg, by) => { x = k === 'kg' ? Math.max(0, Math.min(1000, x ?? 0)) : Math.max(by && k === 'sec' ? least1(by) : 1, Math.min(k === 'sec' ? 86400 : 999, x || 1)); s[k] = k === 'kg' && neg ? -x || 0 : x; };
  /* 세트마다 한 칸씩. 지우고 비워 두면 들어갈 때의 숫자로 */
  const one = e => { const m = /^re-(\d+)-(\w+)$/.exec(e.target.id); return m && { it: o.items[open], s: o.items[open]?.sets[m[1]], k: m[2] }; }; let in0 = null;
  box.addEventListener('focusin', e => { const q = one(e); if (q) in0 = q.s[q.k]; });
  box.addEventListener('input', e => { const q = one(e); if (!q) return; const v = read(e.target, q.k !== 'kg'); if (v == null) q.s[q.k] = in0; else fit(q.s, q.k, v, assisted(D.byId(q.it.ex), q.s.kg)); wide.add(q.it); q.it.each = true; label(); if (q.k === 'sec' && mulOf(e.target) === 1) e.target.closest('.un').querySelector('em').textContent = q.s.sec >= 60 ? `초 (${secf(q.s.sec)})` : '초'; });
  box.addEventListener('focusout', e => { const q = one(e); if (q?.s) e.target.value = inU(Math.abs(q.s[q.k]), mulOf(e.target)); });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    if (q.ro) { wide.clear(); open = +q.ro === open ? -1 : +q.ro; draw(); box.querySelector('.ri.on')?.scrollIntoView({ block: 'nearest' }); }
    else if (q.rm) { const j = open + +q.rm, [x] = o.items.splice(open, 1); o.items.splice(j, 0, x); open = j; draw(); }
    else if ('each' in q) { wide.add(o.items[open]); draw(); }
    else if (q.rms || 'adds' in q) { const it = o.items[open], ss = it.sets; wide.add(it); it.each = true; q.rms ? ss.splice(+q.rms, 1) : ss.push({ ...ss[ss.length - 1] }); draw(); }
    else if ('rx' in q) { o.items.splice(open, 1); open = -1; draw(); }
  });
  d.querySelector('#re-add').onclick = () => picker('운동 넣기', ids => { ids.forEach(ex => { if (o.items.length < 40) o.items.push({ ex, sets: firstSets(ex), each: true }); }); draw(); }, '', true);
  d.querySelector('#ok').onclick = () => {
    refill(box); if (!o.items.length) { toast('운동을 하나는 넣어 주세요'); return; }
    if (!o.name.trim()) { const g = {}; o.items.forEach(i => { const x = D.byId(i.ex)?.group; if (x) g[x] = (g[x] || 0) + i.sets.length; }); const t = Object.keys(g).sort((a, b) => g[b] - g[a])[0]; o.name = freeName(t ? `${t} 하는 날` : '내 루틴'); }
    ok = true; const x = saveRoutine(o); d.close(); if (x && made) made(x);
  };
  if (r) {
    d.querySelector('#re-copy').onclick = () => { ok = true; saveRoutine({ ...structuredClone(o), rep: null, id: rid('r_'), name: freeName(`${(o.name.trim() || r.name).slice(0, 34)} 복사`) }); d.close(); };
    sure(d.querySelector('#re-del'), () => { ok = true; d.close(); dropRoutine(r); back?.(); });
  }
}

// 숫자 칸
/* 칸에 처음 들어가면 옛 숫자를 골라 둬요: 바로 치면 갈아치워요. 누르는 중에는 커서가 나중에 놓이니 손을 뗀 뒤에 한 번 더. 이미 들어간 칸을 다시 누르면 커서만 */
let freshIn = null; const isNum = el => el.matches?.('input[inputmode=decimal],input[inputmode=numeric]');
document.addEventListener('pointerdown', () => { freshIn = null; }, true);
document.addEventListener('focusin', e => { if (isNum(e.target)) { freshIn = e.target; e.target.select(); } }, true);
document.addEventListener('click', e => { if (freshIn && freshIn === document.activeElement && freshIn.parentElement.contains(e.target)) freshIn.select(); else { const i = e.target; if (e.detail === 1 && isNum(i) && i.value && i.selectionStart === 0 && i.selectionEnd === i.value.length) i.setSelectionRange(i.value.length, i.value.length); } freshIn = null; }, true); // 숫자 옆 빈 곳을 누르면 커서는 끝에
/* 시간은 늘 초로 저장해요. 유산소와 2분이 넘는 것은 칸에서만 분으로(data-mul=60), −/+는 5분씩 */
const secAs = (e, s) => (s == null ? e?.group === '유산소' : s > 120 || s >= 60 && e?.group === '유산소') ? { unit: '분', step: 5, mul: 60 } : { unit: '초', step: 10 };
const inU = (v, m) => m && v != null && v !== '' ? Math.round(v / m * 100) / 100 : v, mulOf = el => +el.closest('[data-mul]')?.dataset.mul || 1;
const numIn = (id, v, unit, mode, label, bad, ph, mul) => `<label class="un${bad ? ' bad' : ''}"${mul ? ` data-mul="${mul}"` : ''}><input id="${id}" inputmode="${mode}" autocomplete="off" aria-label="${esc(label)}" value="${inU(v, mul) ?? ''}"${ph ? ` placeholder="${esc(ph)}"` : ''}><em>${unit}</em></label>`;
const read = (el, int) => { const v = parseFloat(String(el.value).replace(',', '.')) * mulOf(el); return isFinite(v) && v >= 0 ? (int ? Math.round(v) : Math.round(v * 100) / 100) : null; };
/* 숫자 칸: 말하기, 확인, 고치기, 고르기, 루틴이 모두 이걸 써요.
   cs = [{k, v, unit, step, ph, bad}]. 칸을 누르면 고르고, 아래 −/+로 바꿔요. 고른 칸을 한 번 더 누르면 자판이 떠요. */
const MOST = { kg: 1000, reps: 999, sec: 86400, n: 50 }; // 누르고 있어도 저장되는 끝까지만
const least1 = by => Math.abs(by) >= 60 ? 60 : 1; // 분으로 줄일 때는 1분까지
const NAME = { kg: '무게', reps: '횟수', sec: '시간', n: '세트' };
const cell = (c, pre, on) => `<div class="cell${on ? ' on' : ''}${c.bad ? ' bad' : ''}" data-k="${c.k}" data-step="${c.step}"${c.free ? ' data-free' : ''}${c.mul ? ` data-mul="${c.mul}"` : ''}>${c.hand ? `<em class="hnd">${HANDT}</em>` : ''}<input id="${pre + c.k}" inputmode="${c.k === 'kg' || c.mul ? 'decimal' : 'numeric'}" autocomplete="off" aria-label="${NAME[c.k]}" value="${inU(c.v, c.mul) ?? ''}"${c.ph ? ` placeholder="${esc(c.ph)}"` : ''}><em>${c.unit}</em></div>`;
const adjHtml = c => ['-', ''].map((g, i) => `<button type="button" data-st="${c.k}" data-d="${g}${c.step}" aria-label="${NAME[c.k]} ${i ? '늘리기' : '줄이기'}">${i ? I.plus : I.minus}<span>${c.step}</span></button>`).join('');
const rform = (cs, o = {}) => `<div class="rf" data-fine="${o.fine ? 1 : ''}"${o.a != null ? ` data-u="${o.a}"` : ''}><div class="cs">${cs.map((c, i) => cell(c, o.pre || 'st-', i === o.on)).join('')}</div><div class="adj"${o.on == null ? ' hidden' : ''}>${adjHtml(cs[o.on || 0])}</div></div>`;
/* 봉을 쓰지 않는 운동은 10kg 아래에서 1kg씩 */
const stepOf = b => { const d = +b.dataset.d, f = b.closest('.rf'), v = b.dataset.st === 'kg' && f.dataset.fine && read(f.querySelector('[data-k=kg] input')); return typeof v === 'number' && (d > 0 ? v < 10 : v <= 10) ? Math.sign(d) : d; };
const stepText = f => $$('.adj button', f).forEach(b => { b.lastElementChild.textContent = kgf(Math.abs(stepOf(b))); });
function choose1(c) {
  const f = c.closest('.rf'), a = f.querySelector('.adj'); if (c.classList.contains('on') && !a.hidden) return;
  const top = f.closest('.b') || f; $$('.rf', top).forEach(x => { if (x !== f) { $$('.cell.on', x).forEach(y => y.classList.remove('on')); x.querySelector('.adj').hidden = true; } });
  $$('.cell', f).forEach(x => x.classList.toggle('on', x === c)); a.innerHTML = adjHtml({ k: c.dataset.k, step: +c.dataset.step }); a.hidden = false; stepText(f);
}
/* 지우고 비워 둔 칸은 0이 아니라 안 고친 것: 칸에 들어갈 때의 숫자로 돌아가요. 0은 0이라고 적어야 해요. 맨몸 운동의 추가 무게(data-free)만 비우면 0 */
const wasIn = new WeakMap();
function refill(d) { $$('.cell input', d).forEach(i => { const w = wasIn.get(i); if (w?.hit && i.value === '' && (w.v || w.ph)) w.back(); }); }
function bindForm(d, fn, o = {}) { // fn(k, 값, 더한 만큼, 칸, 틀). o: {ask 빈칸은 물어요(확인 화면), sets 칸이 바로 고치는 세트들, then 되돌린 뒤 할 일}
  const mark = i => { const c = i.closest('.cell'), k = c.dataset.k, ss = o.sets?.(), old = ss?.map(s => s[k]); if (!o.ask && k !== 'n' && !('free' in c.dataset)) wasIn.set(i, { v: i.value, ph: i.placeholder, back() { this.hit = false; i.value = this.v; i.placeholder = this.ph; ss?.forEach((s, n) => { if (n < old.length) s[k] = old[n]; }); c.classList.remove('bad'); stepText(c.closest('.rf')); bar(); o.then?.(); } }); };
  d.addEventListener('focusin', e => { if (e.target.matches('.cell input') && (e.target.value || e.target.placeholder)) mark(e.target); });
  d.addEventListener('input', e => { const w = wasIn.get(e.target); if (w) w.hit = true; });
  d.addEventListener('focusout', e => { if (e.target.matches('.cell input')) refill(d); });
  const bar = () => { const t = d.querySelector('#barside'), i = d.querySelector('#st-kg'); if (t && i) t.textContent = barText(t.dataset.ex, read(i)); }; bar(); $$('.rf', d).forEach(stepText);
  /* −/+를 누르고 있으면 계속 바뀌어요. 천천히 시작해 조금씩 빨라지고, 손을 떼거나 벗어나거나 끝에 닿으면 멈춰요 */
  d.addEventListener('pointerdown', e => {
    const b = e.target.closest('[data-st]'); if (!b || e.button || !e.isPrimary || b.dataset.st === 'n') return; let wait = 200, n = 0, t = setTimeout(more, HOLD);
    const val = () => b.closest('.rf')?.querySelector(`[data-k="${b.dataset.st}"] input`)?.value, x = e.clientX, y = e.clientY, out = ['pointerup', 'pointercancel', 'blur'];
    function more() { const was = val(); if (!b.isConnected || !d.open || document.hidden) return off(); n++; b.click(); if (val() === was) return; wait = Math.max(70, wait * .93); t = setTimeout(more, wait); }
    const mv = v => { if (v.pointerId === e.pointerId && Math.hypot(v.clientX - x, v.clientY - y) > 24) off(); };
    const off = v => { if (v?.pointerId != null && v.pointerId !== e.pointerId) return; clearTimeout(t); removeEventListener('pointermove', mv); out.forEach(k => removeEventListener(k, off)); if (n) { eatUp = true; setTimeout(() => { eatUp = false; }, 400); } };
    addEventListener('pointermove', mv); out.forEach(k => addEventListener(k, off));
  });
  d.addEventListener('contextmenu', e => { if (e.target.closest('[data-st]')) e.preventDefault(); });
  d.addEventListener('focusin', e => { const c = e.target.matches('.cell input') && e.target.closest('.cell'); if (c) choose1(c); });
  d.addEventListener('input', e => { const c = e.target.closest('.cell'); if (!c) return; c.classList.remove('bad'); stepText(c.closest('.rf')); bar(); fn?.(c.dataset.k, read(e.target, c.dataset.k !== 'kg'), 0, e.target, c.closest('.rf')); });
  d.addEventListener('click', e => {
    const c = e.target.closest('.cell'); if (c) { if (c.classList.contains('on')) { if (e.target.tagName !== 'INPUT') c.querySelector('input').focus(); } else choose1(c); return; }
    const b = e.target.closest('[data-st]'); if (!b) return; const f = b.closest('.rf'), i = f.querySelector(`[data-k="${b.dataset.st}"] input`), mul = mulOf(i), was = read(i); let by = stepOf(b) * mul; if (mul > 1 && typeof was === 'number') by = by > 0 ? was < by ? by - was : by : was <= -by ? Math.min(0, mul - was) : by; // 1분 → 5분 → 10분
    if (i.value !== '' || !i.placeholder) i.value = Math.round(Math.min(MOST[b.dataset.st] || 999, Math.max(b.dataset.st === 'kg' ? 0 : 1, (was ?? 0) + by)) / mul * 100) / 100; if (b.dataset.st === 'kg' && typeof read(i) === 'number') heft.tap(i.id + (f.dataset.u || ''), typeof was === 'number' ? was : 0, read(i), /보조/.test(i.closest('.cell').textContent));
    i.closest('.cell').classList.remove('bad'); fn?.(b.dataset.st, read(i, b.dataset.st !== 'kg'), by, i, f); stepText(f); bar(); mark(i);
  });
}
const cellsOf = (e, s) => { const t = s.sec != null || (s.reps == null && e?.type === 'time'); return t ? [...(s.kg || e?.id === 'farmers_walk' ? [{ k: 'kg', v: s.kg, unit: 'kg', hand: handed(e), step: handed(e) ? 2 : 2.5 }] : []), { k: 'sec', v: s.sec ?? 60, ...secAs(e, s.sec ?? 60) }] : [{ k: 'kg', v: Math.abs(s.kg), free: e?.type === 'bodyweight', unit: assisted(e, s.kg) ? 'kg 보조' : e?.type === 'bodyweight' ? 'kg 추가' : 'kg', hand: handed(e), step: handed(e) || RK.kind(e) === 'db' ? 2 : 2.5 }, { k: 'reps', v: s.reps ?? 10, unit: '회', step: 1 }]; };
const steps = (e, s, n, cs = cellsOf(e, s)) => { if (n) cs.push({ k: 'n', v: n, unit: '세트', step: 1 }); return rform(cs, { fine: !onBar(e), on: e?.type === 'bodyweight' && !s.kg && cs.length > 1 ? 1 : 0 }) + (onBar(e) ? `<p class="note" id="barside" data-ex="${e.id}"></p>` : ''); };
function readSteps(d, neg) {
  refill(d); const g = (k, int) => { const i = d.querySelector('#st-' + k); return i ? read(i, int) : undefined; }, o = { kg: g('kg') ?? 0, reps: g('reps', 1) ?? null, sec: g('sec', 1) ?? null };
  const lim = [['kg', o.kg > 1000], ['reps', d.querySelector('#st-reps') && !(o.reps >= 1 && o.reps <= 999)], ['sec', d.querySelector('#st-sec') && !(o.sec >= 1 && o.sec <= 86400)]].filter(x => x[1]);
  lim.forEach(([k]) => d.querySelector('#st-' + k)?.closest('.cell').classList.add('bad'));
  if (neg) o.kg = -o.kg || 0;
  return lim.length ? null : o;
}
function editSet(id) {
  const s = setById(id); if (!s) return; const e = D.byId(s.ex);
  const nth = S.sets.filter(x => x.date === s.date && x.ex === s.ex).sort((x, y) => x.ts - y.ts).indexOf(s), at0 = s.date === day ? rows.get(s.ex)?.qs.findIndex(q => q.s?.id === id) ?? -1 : -1;
  const d = sheet(`${(at0 < 0 ? nth : at0) + 1}세트째`, `${steps(e, s)}<div class="tri"><button id="dup">한 세트 더</button><button id="mv">날짜 바꾸기</button></div><div id="mvb" hidden><input type="date" id="st-date" aria-label="날짜" value="${s.date}" max="${today()}" style="margin-top:8px"></div>`, `<button class="btn act grow" id="ok">바꾸기</button>`);
  bindForm(d); d.querySelector('#mv').onclick = () => { const x = d.querySelector('#mvb'); x.hidden = !x.hidden; if (!x.hidden) x.scrollIntoView({ block: 'nearest' }); };
  d.querySelector('#dup').onclick = () => { d.close(); const n = addSets([{ ...s }], []); /* 예정한 칸을 쓰지 않고 하나 더 */ iron.land(n); };
  d.querySelector('#ok').onclick = () => {
    const v = readSteps(d, assisted(e, s.kg)), dt = d.querySelector('#st-date').value; if (!v) return;
    if (!okDate(dt) || dt > today()) { toast('오늘까지의 날짜로 골라 주세요'); return; }
    const cur = setById(id); d.close(); if (!cur) return; const was = cur.date;
    const ts = dt === was ? cur.ts : Math.max(dt === today() ? Date.now() : at(dt).getTime() + cur.ts % 1000, endTs(cur.ex, dt)); Object.assign(cur, v, { date: dt, ts, u: Math.max(Date.now(), cur.u + 1) });
    if (dt !== was) { const p = getPlan(); if (p) { p.items.forEach(i => { i.sets = i.sets.filter(x => x.id !== id); }); p.items = p.items.filter(i => i.sets.length || i.last); setPlan(p); } place([id], []); } // 옮긴 날에서도 그 운동의 맨 뒤에
    changed();
  };
}

// 운동 그림은 모두 motion.js가 줘요 (3D로 찍은 멈춘 그림)
const thumb = id => MO.thumb(D.byId(id));
const web = (href, t, n) => `<a class="go" target="_blank" rel="noopener noreferrer" href="${href}"><span>${t}${n ? `<em>${n}</em>` : '<span class="sr">, 유튜브가 새 창으로 열려요</span>'}</span>${I.out}</a>`;
function credits() {
  sheet('소리 출처', `<p>원판 소리는 진짜 쇠를 녹음한 소리예요. Soundscape_Leuphana, ZusIsKing, mickyman5000, ldezem 님이 누구나 쓰도록(CC0) 공개했어요.</p><div class="rows" style="margin-top:16px">${web('snd/LICENSES.md', '소리마다 출처', '원본 주소와 녹음한 이')}</div>`, '', { cls: 'tall' });
}

// 운동 고르기
const norm = s => String(s).toLowerCase().replace(/\s+/g, '');
/* 운동 찾기: 칸 하나(이름이면 거르고, '벤치 60 10개 5세트'면 첫 줄에 알아들은 세트), 그 밑에 몸과 부위, 그 밑에 목록.
   운동을 고르는 곳은 모두 이 창이에요. cb가 없으면 보던 날에 넣기, many: 여러 개를 골라 한 번에 */
let fd = null; // 열려 있는 운동 찾기 {d, stage, off, wake}
const FQ = 'bench_press squat lat_pulldown incline_db_press barbell_row overhead_press lateral_raise leg_press cable_pushdown barbell_curl'.split(' '); // 기록이 없을 때만
let noBody = false, miss = 0; // 몸이 세 번 안 나왔으면 글자만 (한 번은 지하에서 파일을 못 받은 것일 수 있어요)
const thrift = () => { const c = navigator.connection; return !!(c && (c.saveData || /2g/.test(c.effectiveType || ''))); };
function picker(title, cb, q = '', many = false) {
  const up = fd?.d.open ? fd : null; up?.off(); const say = !cb, F = window.GymFind, ps = F.PARTS, d = sheet(title, `<div class="bd" hidden><div class="fb" aria-hidden="true"></div><div class="wds"></div></div><div class="plist"></div>`, many ? '<button class="btn act grow" id="pk-ok" disabled>운동을 골라 주세요</button>' : '', { cls: 'tall full fx', onclose: () => { st?.dispose(); st = null; if (fd?.d === d) { fd = up?.d.open ? up : null; fd?.wake(); } if (say && !done) keep(); if (!exOpen && !fd && tab === 'body') bootGrown(); } });
  d.querySelector('h2').className = 'sr'; d.querySelector('h2').insertAdjacentHTML('afterend', `<input type="search" id="pk-q" enterkeyhint="${say ? 'done' : 'search'}" placeholder="${say ? '벤치 또는 벤치 60 10개 5세트' : esc(title)}" aria-label="${say ? '운동 이름, 또는 무게와 횟수까지' : '운동 이름으로 찾기'}" autocomplete="off" value="${esc(q)}">`);
  let part = null, reg = null, st = null, r = null, done = false; const scr = d.querySelector('.b'), bd = d.querySelector('.bd'), wds = d.querySelector('.wds'), list = d.querySelector('.plist'), inp = d.querySelector('#pk-q');
  const got = new Set(), ok = d.querySelector('#pk-ok'), take = id => { if (!many) { done = true; if (say) setDraft(''); d.close(); unhide([id]); return (cb || manual)(id); } got.has(id) ? got.delete(id) : got.add(id); ok.disabled = !got.size; ok.textContent = got.size ? `${got.size}개 넣기` : '운동을 골라 주세요'; $$('[data-ex]', d).forEach(b => b.setAttribute('aria-pressed', got.has(b.dataset.ex))); };
  if (ok) ok.onclick = () => { d.close(); unhide([...got]); cb([...got]); };
  const cnt = {}, days = {}; S.sets.forEach(s => { cnt[s.ex] = (cnt[s.ex] || 0) + 1; (days[s.ex] ||= new Set()).add(s.date); }); const often = e => days[e.id]?.size || 0, seen = e => !e.hidden && !e.off;
  const row = e => `<div class="pr"><button data-ex="${esc(e.id)}"${many ? ` aria-pressed="${got.has(e.id)}"` : ''}>${thumb(e.id)}<b>${esc(e.name)}</b></button><button class="inf" data-pi="${esc(e.id)}" aria-label="${esc(e.name)}, 쓰는 근육 보기">${I.info}</button></div>`, sec = (t, a) => a.length ? (t ? `<h3>${t}</h3>` : '') + a.map(row).join('') : '';
  const inPart = (p, j) => D.all().filter(e => { const w = seen(e) && F.where(e); return w && w[0] === p && (j == null || w[1] === j); }).sort((a, b) => often(b) - often(a));
  /* 이름으로 찾기. 뺀 운동(off)과 숨긴 운동(hidden, 고르면 다시 목록에)은 기록이 있을 때 이름으로 찾아야만 나와요 */
  const named = t => { const k = norm(t); return !k ? [] : D.all().filter(e => seen(e) || cnt[e.id]).map(e => { const names = [e.name, ...e.aliases].map(norm), n = norm(e.name); return [e, n === k ? 0 : names.includes(k) ? 1 : n.startsWith(k) ? 2 : names.some(x => x.includes(k)) ? 3 : 9]; }).filter(x => x[1] < 9).sort((a, b) => (a[1] > 1) - (b[1] > 1) || (a[1] < 2 && a[1] - b[1]) || often(b[0]) - often(a[0]) || a[1] - b[1]).map(x => x[0]).slice(0, 40); };
  /* 적은 말을 알아들었으면 첫 줄. sure = 더 물을 것이 없어서 한 번에 넣어도 되는 것 */
  const heard = t => {
    r = null; if (!say || !t) return ''; let x; try { x = L.understand(t, hearCtx()); } catch (e) { console.error(e); return ''; }
    const line = (ex, a, b) => `<div class="hit1"><button data-see>${ex ? thumb(ex) : '<i class="th"></i>'}<span><b>${esc(a)}</b>${b ? `<em>${esc(b)}</em>` : ''}</span></button><button class="btn act" data-put1>넣기</button></div>`;
    if (x.command === 'routine') { const h = x.at ? x.at.map(i => S.routines[i]).filter(Boolean) : S.routines.filter(o => norm(o.name) === norm(x.name || '')); r = { x }; r.h = h.length === 1 && h[0]; return line(h[0]?.items[0]?.ex, h.map(o => o.name).join(', ') || '루틴', r.h ? exs(r.h) : ''); }
    if (x.command) { r = { x }; return ''; } const a = x.tidy; if (!a.length || a.length === 1 && a[0].sets.every(s => !s.kg && s.reps == null && s.sec == null)) return '';
    const its = a.map(itemOf), i = its[0], e = D.byId(i.ex), part1 = o => lineText(o).split(' ').filter(w => !w.includes('?')).join(' '), when = i.date === day ? '' : `${nearD(i.date)} `;
    r = { x, sure: its.length === 1 && x.state === 'ok' && !x.unused && i.date === day && e && !i.unsure && !i.sets.some(badSet) && !(e.type === 'bodyweight' && bodyAsk()), its };
    return its.length > 1 ? line(i.ex, its.map(o => o.ex ? exName(o.ex) : o.rawName).join(', '), when) : line(i.ex, e ? exName(i.ex) : i.rawName || '운동', when + part1(a[0]).replace(a[0].name || '', '').trim());
  };
  const paintWords = () => {
    const A = bd.classList.contains('txt'), p = part === null ? null : ps[part], b = (k, v, t, on) => `<button data-${k}="${v}" aria-pressed="${!!on}">${esc(t)}</button>`, regs = p ? p.r.map((x, j) => b('rg', j, x[0], j === reg)).join('') : '';
    wds.innerHTML = A ? `<div class="tabs">${ps.map((x, i) => b('pt', i, x.n, i === part)).join('')}</div>${regs ? `<div class="rg">${regs}</div>` : ''}` : p ? `<button class="bk" data-bk aria-label="${esc(p.n)}, 모든 부위로"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8"/></svg>${esc(p.n)}</button>${regs}` : ps.map((x, i) => b('pt', i, x.n)).join('');
  };
  const draw = () => {
    const t = inp.value.trim(), one = heard(t), ex = r?.its?.length === 1 && r.its[0].ex, word = t.replace(/\s*\d.*$/, ''); let h; bd.hidden = !!t;
    if (t) { const a = named(t), l = (a.length || !word || word === t ? a : named(word)).filter(e => !one || e.id !== ex); h = one + sec('', l) + (one ? '' : `<button data-new><b>‘${esc(t)}’</b><span>새 운동으로 등록</span></button>`); }
    else {
      const rec = D.all().filter(e => seen(e) && often(e)).sort((a, b) => often(b) - often(a)).slice(0, 10);
      h = part === null ? rec.length ? sec('자주 하는 운동', rec) : sec('많이 하는 운동', FQ.map(D.byId).filter(e => e && seen(e))) : reg !== null || !ps[part].r.length ? sec('', inPart(part, reg < 0 ? null : reg)) : ps[part].r.map((x, j) => sec(x[0], inPart(part, j))).join('');
      h += '<button data-new><b>목록에 없는 운동</b><span>새로 등록</span></button>';
    }
    list.innerHTML = h;
  };
  /* 부위와 자리. 같은 자리를 다시 누르면 그 부위 모두 */
  const look = (p, j = null, again = true) => { reg = p === part && j === reg && again ? null : j; part = p; paintWords(); draw(); scr.scrollTop = 0; st?.look(part, reg); };
  const words = () => { bd.classList.add('txt'); st?.dispose(); st = null; paintWords(); }; // 몸이 없을 때: 글자만으로 똑같이
  const wake = () => { if (st || noBody || !d.isConnected) return; st = F.stage(d.querySelector('.fb'), { theme: dark() ? 'dark' : 'light', calm: still(), before: () => { dropGrown(); dropRig(); }, load: load3d, onPick: ([p, j]) => part === p ? look(p, j) : look(p), onFail: () => { noBody = navigator.onLine !== false && ++miss > 2; words(); } }); if (part !== null) st.look(part, reg); };
  const go = () => { // 넣기
    if (!r) return; rollover(); if (r.x.command === 'routine') return rt(); if (!r.sure) return see(); const t = inp.value.trim(), x = L.understand(t, hearCtx()), i = x.tidy.length === 1 && itemOf(x.tidy[0]); if (!i || i.date !== day) return see(); done = true; setDraft(''); d.close(); entered(enter(i.sets.map(s => ({ ex: i.ex, date: i.date, kg: s.kg, reps: s.reps, sec: s.sec })), x.did));
  };
  const rt = () => { const { x, h } = r, d0 = x.date || day; done = true; setDraft(''); d.close(); h && !x.date ? putRoutine(day, h) : sayRoutine(x.name, d0, x.at); };
  const see = () => { const t = inp.value.trim(); if (!t || !r) return; if (r.x.command === 'routine') return rt(); inp.blur(); if (r.x.command) { done = true; d.close(); } draft.value = t; byHand = true; saveDraft(); write(); }; // 확인 창에서 보고 고치기. 저장하면 이 창도 닫혀요
  /* 다 못 넣은 문장은 오늘 안에는 칸에 남아요. 이름만 찾던 것은 안 남아요 */
  const keep = () => { const h = byHand; setDraft(r && inp.value.trim() || ''); if (draft.value === q) byHand = h; }; // 말한 것을 고치려고 연 글은 손대지 않았으면 손으로 쓴 글이 아니에요
  fd = { d, get stage() { return st; }, off: () => { st?.dispose(); st = null; }, wake, theme: t => st?.theme(t), text: t => { q = inp.value = t; draw(); scr.scrollTop = 0; }, put: () => { done = true; d.close(); } };
  inp.oninput = () => { draw(); scr.scrollTop = 0; if (say) { draft.value = r ? inp.value : ''; byHand = true; saveDraft(); } }; inp.onkeydown = e => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); inp.blur(); if (r?.x.command) see(); else if (r) go(); };
  noBody || thrift() ? bd.classList.add('txt') : wake(); paintWords(); draw();
  d.addEventListener('cancel', e => { if (e.target === d && part !== null && !inp.value.trim() && e.cancelable) { e.preventDefault(); look(null); } }); // 휴대폰의 뒤로 가기 = ‹
  wds.onclick = e => { const b = e.target.closest('button'), k = b?.dataset; if (!b) return; if ('bk' in k) look(null); else if (k.pt) look(+k.pt === part ? null : +k.pt); else look(part, +k.rg); };
  list.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const k = b.dataset;
    if ('put1' in k) go(); else if ('see' in k) see(); else if ('pi' in k) exSheet(k.pi, () => many ? got.has(k.pi) || take(k.pi) : take(k.pi)); else if ('ex' in k) take(k.ex); else exForm(null, inp.value.trim(), id => { draw(); take(id); });
  };
  return d;
}
/* 운동 찾기. 오늘 쓰다 만 문장이 있으면 칸에 남아 있어요 */
const finder = () => { let t = ''; try { t = localStorage.getItem(DRAFTAT) === today() ? draft.value : ''; } catch { } if (!t && draft.value) setDraft(''); return picker('운동 찾기', null, demo ? draft.value : t); };
/* 숨긴 운동을 이름으로 찾아 고르면 다시 목록에 */
function unhide(ids) {
  const it = c => c.hidden && ids.includes(c.id); if (!S.custom.some(it)) return; if (!demo) pull(); S.custom = S.custom.map(c => { if (!it(c)) return c; const { hidden, ...x } = c; return { ...x, u: bump(c) }; }); changed();
}
function exForm(e, name, cb) {
  const m = e ? Object.fromEntries(Object.entries(e.muscles).map(([k, v]) => [k, v >= .75 ? 1 : 2])) : {}; let type = e?.type || 'weight';
  const d = sheet(e ? '운동 고치기' : '새 운동 등록', `<label class="fld"><span>이름</span><input type="text" id="ne-name" maxlength="40" autocomplete="off" value="${esc(name)}"></label><div class="fld"><span>기록하는 방식</span><div class="seg" id="ne-type">${[['weight', '무게'], ['bodyweight', '맨몸'], ['time', '시간']].map(([k, t]) => `<button type="button" data-t="${k}" aria-pressed="${k === type}">${t}</button>`).join('')}</div></div><div class="fld"><span>쓰는 근육</span><p class="note" style="margin-bottom:16px">한 번 누르면 주로, 두 번 누르면 거드는 근육이에요.</p>${D.GROUPS.map(g => { const a = D.MUSCLES.filter(x => x.group === g); return a.length ? `<h3>${esc(g)}</h3><div class="mus">${a.map(x => `<button type="button" data-m="${x.id}"></button>`).join('')}</div>` : ''; }).join('')}</div>`, `<button class="btn act grow" id="ok">${e ? '저장' : '등록'}</button>`, { keep: true });
  const paint = () => $$('[data-m]', d).forEach(b => { const v = m[b.dataset.m]; b.className = v ? 'm' + v : ''; b.textContent = muName(b.dataset.m) + (v === 1 ? ' (주)' : v === 2 ? ' (보조)' : ''); }); paint();
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-m],[data-t]'); if (!b) return;
    if (b.dataset.m) { const k = b.dataset.m; m[k] = ((m[k] || 0) + 1) % 3; if (!m[k]) delete m[k]; paint(); } else { type = b.dataset.t; $$('[data-t]', d).forEach(x => x.setAttribute('aria-pressed', x === b)); }
  });
  d.querySelector('#ok').onclick = () => {
    const nm = d.querySelector('#ne-name').value.trim(), main = Object.keys(m).filter(k => m[k] === 1);
    if (!nm) { toast('운동 이름을 적어 주세요'); return; }
    const same = D.all().find(x => (!x.hidden && !x.off || S.sets.some(s => s.ex === x.id)) && x.id !== e?.id && [x.name, ...x.aliases].some(a => norm(a) === norm(nm)));
    if (same) { toast(`이미 있는 운동이에요: ${same.name}`); return; }
    if (!main.length) { toast('주로 쓰는 근육을 하나는 골라 주세요'); return; }
    const x = cleanEx({ id: e?.id || rid('my_'), name: nm, aliases: e?.aliases || [], group: MID[main[0]].group, muscles: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v === 1 ? 1 : .5])), type, bw: type === 'bodyweight' ? e?.bw || .6 : 0, u: Math.max(Date.now(), (e?.u || 0) + 1) });
    S.custom = S.custom.filter(c => c.id !== x.id).concat(x); changed(); d.close(); cb?.(x.id);
  };
}
// 직접 추가
function lastOf(ex) {
  const a = S.sets.filter(s => s.ex === ex && s.date <= day); if (!a.length) return null;
  const dt = a.reduce((m, s) => s.date > m ? s.date : m, ''); return a.filter(s => s.date === dt).sort((x, y) => x.ts - y.ts);
}
function manual(ex, one) { // 지난번 세트를 그대로 가져와요(처음이면 10회 3세트). 세트마다 다르면 '60~80'으로 보이고, −/+는 모두 함께 바꿔요
  rollover(); const e = D.byId(ex); if (!e) return; const l = lastOf(ex), p = one && rows.get(ex)?.last || l?.[l.length - 1], neg = p ? p.kg < 0 || assisted(e, p.kg) : /^assisted_/.test(ex), ss = (one ? [p] : l?.slice(0, 20) || firstSets(ex)).map(shape), t = ss[0].sec != null;
  if (ss.some(s => (s.sec != null) !== t)) ss.splice(1); const cs = cellsOf(e, ss[0]), span = k => { const v = ss.map(s => inU(Math.abs(s[k] ?? 0), cs.find(c => c.k === k)?.mul)), a = Math.min(...v), b = Math.max(...v); return a === b ? '' : `${kgf(a)}~${kgf(b)}`; };
  if (t && !cs.some(c => c.k === 'kg') && ss.some(s => s.kg)) cs.unshift({ k: 'kg', v: 0, unit: 'kg', step: 2.5 }); cs.forEach(c => { c.ph = span(c.k); if (c.ph) c.v = ''; });
  const d = sheet(e.name, `${l ? `<p class="note">${l[0].date === day ? '이날' : '지난번 ' + mdy(l[0].date)}: ${brief(l)}</p>` : S.sets.some(s => s.ex === ex) ? '' : '<p class="note">처음 적는 운동이에요.</p>'}${steps(e, ss[0], ss.length, cs)}${e.type === 'bodyweight' ? bodyAsk() : ''}`, day === today() ? '<button class="btn alt grow" id="ok">이미 했어요</button><button class="btn act grow" id="plan">할 운동에 넣기</button>' : day > today() ? `<button class="btn act grow" id="ok">${near(day)}에 넣기</button>` : `<button class="btn act grow" id="ok">${md(day)}에 적기</button>`), ah = day > today();
  bindForm(d, (k, v, by, i) => { if (k === 'n') return; if (by && i.value === '' && i.placeholder) { ss.forEach(s => { const x = Math.min(MOST[k] || 999, Math.max(k === 'kg' ? 0 : least1(by), Math.abs(s[k] ?? 0) + by)); s[k] = k === 'kg' && neg ? -x || 0 : x; }); i.placeholder = span(k); if (!i.placeholder) i.value = inU(Math.abs(ss[0][k]), mulOf(i)); } else if (v != null) { ss.forEach(s => { s[k] = k === 'kg' && neg ? -v || 0 : v; }); i.placeholder = ''; } }, { sets: () => ss });
  const put = did => {
    refill(d); const n = read(d.querySelector('#st-n'), 1), bad = cs.filter(c => { const i = d.querySelector('#st-' + c.k), v = read(i, c.k !== 'kg'); return !(i.value === '' && i.placeholder) && (c.k === 'kg' ? v > 1000 : !(v >= 1 && v <= (c.k === 'sec' ? 86400 : 999))); }).map(c => c.k); if (!(n >= 1 && n <= 50)) bad.push('n');
    if (bad.length) return bad.forEach(k => d.querySelector('#st-' + k).closest('.cell').classList.add('bad')); const k0 = d.querySelector('#st-kg'); if (k0 && k0.value === '' && !k0.placeholder) ss.forEach(s => { s.kg = 0; });
    const past = day !== today(); rollover(); takeBody(d); d.close(); entered(enter(Array.from({ length: n }, (_, i) => ({ ex, date: past ? day : today(), ...ss[Math.min(i, ss.length - 1)] })), did));
  };
  d.querySelector('#ok').onclick = () => put(!ah); if (d.querySelector('#plan')) d.querySelector('#plan').onclick = () => put(false);
}
/* 몸무게는 맨몸 운동을 처음 적을 때 한 번만 물어요. 그 뒤로는 설정에서 */
const bodyAsk = () => cfg().body || real.sets.some(s => D.byId(s.ex)?.type === 'bodyweight') ? '' : `<label class="kv" style="margin-top:24px"><b>내 몸무게<em>안 적으면 70kg으로 계산해요</em></b><span class="un"><input id="ask-body" inputmode="decimal" autocomplete="off" aria-label="몸무게"><em>kg</em></span></label>`;
function takeBody(d) { const i = d.querySelector('#ask-body'), v = i && read(i); if (v >= 20 && v <= 400) setCfg('body', v); }

// ── 적기: 글 → 확인 → 저장
const draft = $('#draft'), DRAFTAT = 'gym.draftat'; // 쓰던 문장은 그날만 운동 찾기의 칸에 남아요
let draftMem = '', byHand = false, typed0 = ''; // byHand: 손으로 적은 글, typed0: 말하는 동안 치워 둔 그 글. 말하기가 어떻게 끝나든 '쓰던 글'로 돌아와요
function openType() { drawer(false); if (fd?.d.open) fd.text(draft.value); else finder(); }
function closeType() { if (!mic.on) $('#mic-msg').hidden = true; }
function setDraft(t) { const k = !t && typed0; if (k) t = k; typed0 = ''; byHand = !!t; draft.value = t; saveDraft(); closeType(); }
function saveDraft() { if (demo) return; const v = draftMem = [typed0, draft.value].filter(Boolean).join('\n'); try { v ? localStorage.setItem(DRAFT, v) : localStorage.removeItem(DRAFT); v ? localStorage.setItem(DRAFTAT, today()) : localStorage.removeItem(DRAFTAT); } catch { } }
const badSet = s => !(s.reps >= 1 && s.reps <= 999) && !(s.sec >= 1 && s.sec <= 86400) || s.kg === null || Math.abs(s.kg) > 1000;
/* 들린 말·적은 글 → 정돈된 기록 (listen.js). 말하는 중에도, 다 말한 뒤에도, 글로 적을 때도 같은 길이에요 */
const hearCtx = () => { const a = S.sets.filter(s => s.date === day).sort((x, y) => x.ts - y.ts), l = day === today() ? lastBatch().map(thing).filter(s => s.date === day).pop() : null; return { today: today(), lastEx: day > today() ? planOn(day)?.items.at(-1)?.ex || null : l ? l.ex : a.length ? a[a.length - 1].ex : null, routines: S.routines.map(r => r.name), aliases: cfg().alias }; };
function itemOf(t) { // listen.js의 tidy 하나 → 확인 창의 한 항목. kg null = 아직 모름
  const now = today(); let date = t.dateSaid && okDate(t.date) ? t.date : day, unsure = !t.sure; if (date > shift(now, AHEAD)) { date = now; unsure = true; }
  const timed = D.byId(t.exId)?.type === 'time';
  return { ex: t.exId, rawName: t.heard || (t.exId ? '' : t.name) || '', tidy: t, date, follow: !t.dateSaid && date === now, old: date < shift(now, -60), unsure, close: t.close || [], fixed: t.fixed || [], setSaid: t.setSaid, sets: t.sets.map(s => ({ kg: s.kg, reps: s.reps ?? null, sec: s.sec ?? null, timed: s.sec != null || timed })) };
}
const lineText = t => t.line.replace(/ · /g, ' ');
function write() {
  rollover(); const text = draft.value.trim(); if (text) decide(L.understand(text, hearCtx()), text);
}
/* 다 듣고 나서: 취소·루틴은 바로, 확실하면(설정) 바로 저장, 아니면 확인 창 */
function decide(r, text, d) {
  const shut = () => { if (d?.open) { d.done = true; d.close(); } };
  if (r.command === 'routine') { shut(); setDraft(''); return sayRoutine(r.name, r.date || (/^오늘(?:은)?\s/.test((text || '').trim()) ? today() : day), r.at); } // 날짜를 말하면 그날, 아니면 보고 있는 날
  if (r.bare && r.command && !r.tidy.length) { shut(); setDraft(''); return; } // '취소'는 지금 하던 말만
  const undo = () => r.command === 'undoSet' ? lastSets(r.count || 1, r.commandEx) : lastBatch();
  if (r.command && !r.tidy.length) { shut(); setDraft(''); undoLast(undo()); return; }
  const items = r.tidy.map(itemOf);
  if (cfg().quick && r.state === 'ok' && !r.command && !r.unused && items.every(i => i.date === day && day <= today() /* 보고 있는 날이 아니면 꼭 보고 저장해요 */ && i.ex && !i.unsure && !i.old && !i.sets.some(badSet))) {
    const go1 = () => { shut(); fd?.put(); const e = enter(items.flatMap(i => i.sets.map(s => ({ ex: i.ex, date: i.date, kg: s.kg, reps: s.reps, sec: s.sec }))), r.did); setDraft(''); entered(e); };
    if (!d?.open) return go1(); d.show(r, text, []); d.wait = setTimeout(() => { if (d.open) go1(); }, 1300); return; // 무엇으로 알아들었는지 잠깐 보여 주고 적어요
  }
  if (!d?.open) d = sayBox(); d.show(r, text, r.command ? undo() : []);
}
const barRows = (e, ss) => { const g = []; for (const s of ss) { const l = g[g.length - 1], t = s.sec != null; if (l && l.kg === s.kg && l.t === t) l.q.push(s); else g.push({ kg: s.kg, t, q: [s] }); } return g.map(x => `<div class="ln"><span class="kg">${kgHtml(e, x.kg, x.t)}</span><div class="sts">${x.q.map(s => `<span class="st">${plateNum(s)}</span>`).join('')}</div></div>`).join(''); };
const micB = $('#b-mic');
let pv = null; // 말하기 창. 듣는 동안, 확인, 고치기가 모두 한 화면이고 저장 단추와 마이크는 늘 같은 자리예요
function sayBox(spoken) {
  if (pv?.open) return pv; drawer(false);
  const d = pv = sheet('듣고 있어요', `<div id="pv"></div>`, `<div class="dk"><div class="two"><button class="btn act" id="plan" disabled>넣기</button><button class="btn" id="ok" disabled>이미 했어요</button></div><div id="mic-in"></div></div><div class="ft"><button id="fix">글로 고치기</button><button id="man">운동 찾기</button></div>`, { keep: true, cls: 'say', onclose: () => { clearTimeout(d.wait); $('#dock').append(micB); if (pv === d) pv = null; const on = mic.on; mic.drop(); if (d.done) return; if (d.spoken || on) setDraft(''); } });
  d.spoken = spoken; d.querySelector('#mic-in').append(micB);
  const box = d.querySelector('#pv'), head = d.querySelector('h2'), ok = d.querySelector('#ok'), pl = d.querySelector('#plan'); let items = [], old = [], res = null, text = '', hearing = false, each = new Set(), rows = new Set(); // each: 세트마다 다른 것, rows: 그중 칸을 펼친 것
  const title = t => { if (head.textContent !== t) head.textContent = t; };
  const foot = () => {
    const n = items.reduce((a, i) => a + i.sets.length, 0), open = items.some(i => !i.ex), miss = items.some(i => i.sets.some(badSet)); ok.disabled = !n || open || miss || !!(hearing && res?.hold); const ah = n > 0 && items.every(i => i.date > today()), past = n > 0 && !ah && items.every(i => i.date !== today()), did = past || !ah && !!res?.did; ok.hidden = ah; pl.disabled = ok.disabled || past; pl.classList.toggle('act', !did); ok.classList.toggle('act', did); ok.textContent = past ? '적기' : '이미 했어요'; // 어느 날인지는 운동 이름 아래에 크게
    if (!hearing) title(!items.length ? '못 알아들었어요' : open ? '무슨 운동인가요?' : miss ? ask() : items.some(i => i.unsure) ? '이 운동이 맞나요?' : '이렇게 넣을까요?');
    d.dataset.say = hearing ? 'hear' : !items.length ? 'lost' : open || miss || items.some(i => i.unsure) ? 'unsure' : 'ok';
  };
  const ask = () => { const i = items.find(x => x.sets.some(badSet)), s = i.sets.find(badSet); return s.kg === null ? '몇 kg인가요?' : s.timed ? '얼마나 했나요?' : '몇 회인가요?'; };
  const ghost = '<div class="it ghost" aria-hidden="true"><div class="nm"><span>운동</span></div><p class="fx"></p>' + rform([{ k: 'kg', unit: 'kg', ph: '–' }, { k: 'reps', unit: '회', ph: '–' }, { k: 'n', unit: '세트', ph: '–' }].map(c => ({ ...c, step: 1 })), { pre: 'g-' }) + '</div>';
  const oneSet = it => it.ex && !it.setSaid && it.sets.length === 1 && D.byId(it.ex)?.group !== '유산소';
  const draw = () => {
    const keepBody = d.querySelector('#ask-body')?.value, H = hearing && res?.hold;
    box.className = items.length < 2 ? 'solo' : '';
    box.innerHTML = (old.length ? `<p class="note">저장하면 마지막에 적은 ${esc(what(old.map(thing).filter(Boolean)))} 기록은 지워져요.</p>` : '') + (items.length ? items.map((it, a) => {
      const e = D.byId(it.ex), last = a === (gapAt ?? items.length - 1), s0 = it.sets[0], uni = !each.has(it), t0 = s0.sec != null || s0.timed, miss = uni && badSet(s0) && (!hearing || a === gapAt);
      const cs = t0 ? [...(s0.kg ? [{ k: 'kg', v: Math.abs(s0.kg), unit: 'kg', hand: handed(e), step: handed(e) ? 2 : 2.5 }] : []), { k: 'sec', v: s0.sec, ...secAs(e, s0.sec) }] : [{ k: 'kg', v: s0.kg === null ? null : Math.abs(s0.kg), unit: assisted(e, s0.kg) ? 'kg 보조' : e?.type === 'bodyweight' ? 'kg 추가' : 'kg', hand: handed(e), step: handed(e) || RK.kind(e) === 'db' ? 2 : 2.5 }, { k: 'reps', v: s0.reps, unit: '회', step: 1 }]; cs.push({ k: 'n', v: hearing && !it.setSaid && it.sets.length === 1 ? null : it.sets.length, unit: '세트', step: 1 });
      cs.forEach(c => { if (c.v == null) c.ph = '–'; if (c.v == null && c.k !== 'n' && (!hearing || (a === gapAt && c.k === gapK))) c.bad = true; if (H && last && (H.slot === c.k || (H.slot === 'sets' && c.k === 'n')) && c.v == null && H.value != null) { c.v = H.value * (c.mul || 1); c.soft = true; } });
      const on = miss ? cs.findIndex(c => a === gapAt ? c.k === gapK : c.v == null) : null, when = it.old ? `${mdy(it.date)}, 두 달도 더 지난 날이에요. 날짜 확인` : it.date !== today() ? it.date > today() ? `${nearD(it.date)}에 넣어요` : `${it.date === shift(today(), -1) ? '어제, ' : ''}${mdy(it.date)}에 적어요` : day !== today() ? '오늘에 넣어요' : '';
      return `<div class="it${it.unsure || !it.ex ? ' un1' : ''}"><div class="nm">${hearing ? `<span${it.tidy.soft ? ' class="soft"' : ''}>${esc(it.ex ? exName(it.ex) : it.rawName || '운동')}</span>` : `<button data-pick="${a}" aria-label="${esc(it.ex ? exName(it.ex) : it.rawName || '')}, 다른 운동으로 바꾸기">${esc(it.ex ? exName(it.ex) : it.rawName || '운동 이름')}${I.dn}</button>${items.length > 1 ? `<button class="ic" data-rmi="${a}" aria-label="이 운동 빼기">${I.x}</button>` : ''}`}</div>${it.fixed.length || (items.length < 2 && d.spoken) ? `<p class="fx">${it.fixed.slice(0, 3).map(f => `<span><s>${esc(f.heard)}</s>${I.to}<b>${esc(f.meant)}</b></span>`).join('')}</p>` : ''}${when ? `<p class="when">${when}</p>` : ''}${hearing ? '' : !it.ex || it.unsure ? `<div class="chips">${it.unsure && it.ex ? `<button data-yes="${a}">네, ${esc(exName(it.ex))}</button>` : ''}${it.close.map(c => `<button data-is="${a}|${esc(c.exId)}">${esc(c.name)}</button>`).join('')}<button data-pick="${a}">목록에서 고르기</button>${it.ex ? '' : `<button data-reg="${a}">새 운동으로 등록</button>`}</div>` : ''}${uni ? rform(cs, { pre: `u-${a}-`, a, fine: !onBar(e), on: on < 0 ? null : on }) + (hearing ? '' : (oneSet(it) ? '<p class="note" data-one-set>세트 수를 안 말해서 1세트로 했어요</p>' : '') + (miss && it.ex && d.spoken ? '<p class="note">빈칸을 누르고 말하면 그 칸만 채워요. 한 번 더 누르면 자판이 떠요</p>' : '')) + (hearing || !it.ex ? '' : `<div class="itf"><button data-each="${a}">세트마다 다르게</button></div>`) : !rows.has(it) && !it.sets.some(badSet) ? barRows(e, it.sets) + (hearing ? '' : `<div class="itf"><button data-rows="${a}">세트마다 고치기</button></div>`) : it.sets.map((s, b) => setRow(e, s, b, `p-${a}-${b}-`, hearing ? '' : `<button class="ic" data-rms="${a},${b}" aria-label="${b + 1}세트 빼기">${I.x}</button>`)).join('') + (hearing ? '' : `<div class="itf"><button data-adds="${a}">${I.plus}세트 더하기</button></div>`)}</div>`;
    }).join('') : hearing ? ghost : handDid().includes('m') || seasoned() ? d.spoken ? '' : `<p class="lead">${esc(text)}</p>` : `<p class="lead">이렇게 말해 보세요</p><ul class="eg">${EG.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`) + (!hearing && items.some(i => D.byId(i.ex)?.type === 'bodyweight') ? bodyAsk() : '') +
      `<p class="heard">${!text ? hearing && !handDid().includes('m') ? `<span>이렇게 말해 보세요</span>${EG[0]}` : '' : hearing || d.spoken && (!items.length || items.some(i => !i.ex || i.unsure || i.sets.some(badSet))) ? `<span>들은 말</span>${esc(text)}` : ''}</p>${res?.unused && !hearing && items.length ? `<p class="heard"><span>적지 않은 말</span>${esc(res.unused)}</p>` : ''}`;
    if (hearing) $$('#pv input').forEach(i => { i.disabled = true; }); $$('#pv .cell').forEach(c => c.classList.toggle('soft', !!H && c.closest('.it') === $$('#pv .it')[gapAt ?? items.length - 1] && c.dataset.k === (H.slot === 'sets' ? 'n' : H.slot) && H.value != null));
    if (keepBody) { const i = d.querySelector('#ask-body'); if (i) i.value = keepBody; }
    foot(); $$('#pv .rf').forEach(stepText); if (hearing) { const b = d.querySelector('.b'); b.scrollTop = 1e6; }
  };
  const spread = () => { rows = new Set(); each = new Set(items.filter(i => i.sets.length > 1 && !i.sets.every(s => s.kg === i.sets[0].kg && s.reps === i.sets[0].reps && s.sec === i.sets[0].sec))); };
  d.hear = (r, t) => { hearing = true; clearTimeout(d.wait); res = r; text = r.cleared ? r.heard : t; if (gapAt != null) return hearGap(r); old = []; items = r.tidy.map(itemOf); spread(); title(r.command && !r.tidy.length ? r.command === 'routine' ? '루틴 불러오기' : r.bare ? '비웠어요' : '저장한 기록 지우기' : t ? '듣고 있어요' : '말해 보세요'); draw(); };
  d.show = (r, t, o) => { hearing = false; gapAt = null; res = r; text = r.cleared ? r.heard : t; old = o; items = r.tidy.map(itemOf); spread(); draw(); d.querySelector('.b').scrollTop = 0; };
  d.pause = () => { if (!hearing || gapAt != null || !res?.ask || !items[res.askAt]) return; title(res.askText); const c = $$('#pv .it')[res.askAt]?.querySelector(`[data-k=${res.ask}]`); c?.classList.add('bad'); }; // 말을 멈추면 빈칸을 물어요
  d.status = t => { if (!hearing || text) return; if (t.length < 14) { title(t); draw(); } else $('#pv .heard').textContent = t; }; // 긴 안내(마이크 허용)는 아래에
  /* 빈칸을 누르면 그 칸만 말로 채워요. 큰 마이크는 늘 처음부터예요 */
  let gapAt = null, gapK = '', heard0 = '', was = [];
  const hearGap = r => { const it = items[gapAt], t = r.filled?.length ? r.tidy[0] : null; it.sets = was; if (t) it.sets = t.sets.map(s => ({ ...s, timed: it.sets[0].timed })); if (t && r.filled.includes('sets')) it.setSaid = true; res = { ...r, tidy: items.map(i => i.tidy), hold: r.hold && r.hold.slot === gapK && !t ? r.hold : null, unused: '' }; text = (heard0 + ' ' + text).trim(); title(t ? '듣고 있어요' : GAPQ()); draw(); };
  const GAPQ = () => gapK === 'kg' ? '몇 kg인가요?' : gapK === 'sec' ? '얼마나 했나요?' : '몇 회인가요?';
  d.gap = (a, k) => { const it = items[a]; if (!it.ex) return false; gapAt = a; gapK = k; heard0 = text; was = it.sets; return { ...L.finish({ ...it.tidy, exId: it.ex, name: exName(it.ex), sure: true, sets: it.sets.map(s => ({ kg: s.kg, reps: s.reps, sec: s.sec })) }), ask: k }; };
  d.endGap = r => { if (gapAt == null) return; const a = gapAt; if (r) { text = r.heard || ''; hearGap(r); } gapAt = null; hearing = false; res = { ...res, hold: null }; const t = text; draw(); text = t; return a; };
  const slot = e => { const c = e.target.closest?.('.cell'), i = c?.querySelector('input'); return c && d.spoken && c.dataset.k !== 'n' && i.value === '' && !(hearing && gapAt == null) && c.closest('.rf').dataset.u != null ? c : null; };
  box.addEventListener('mousedown', e => { if (slot(e)) e.preventDefault(); }, true); // 자판보다 말하기가 먼저예요
  box.addEventListener('click', e => {
    const st = hearing && gapAt != null && e.target.closest('[data-st]'); if (st) { e.stopPropagation(); const q = `.rf[data-u="${gapAt}"] [data-st="${st.dataset.st}"][data-d="${st.dataset.d}"]`; mic.drop(); box.querySelector(q)?.click(); return; } // 듣다가 −/+를 누르면 듣기를 멈추고 바꿔요
    const c = slot(e); if (!c) return; e.stopPropagation(); const a = +c.closest('.rf').dataset.u, k = c.dataset.k, type = () => { const i = d.querySelector(`#u-${a}-${k}`); if (i) { choose1(i.closest('.cell')); i.focus(); } };
    if (hearing) { mic.drop(); return type(); } // 한 번 더 누르면 자판
    const g = d.gap(a, k); if (!g || !mic.slot(g)) { gapAt = null; type(); }
  }, true);
  const chose = (a, id) => {
    const it = items[a]; if (it.rawName && it.ex !== id) { pull(); setCfg('alias', { ...cfg().alias, [norm(it.rawName)]: id }); }
    it.ex = id; it.unsure = false; const timed = D.byId(id)?.type === 'time'; it.sets.forEach(s => { if (s.reps == null && s.sec == null) s.timed = timed; if (D.byId(id)?.type !== 'weight' && s.kg === null) s.kg = 0; }); draw();
  };
  const unify = (a, k, v) => { // 한 번에 고치기
    const it = items[a], ss = it.sets, neg = ss[0].kg < 0 || assisted(D.byId(it.ex), ss[0].kg);
    if (k === 'n') { const n = Math.max(1, Math.min(50, v || 1)); while (ss.length > n) ss.pop(); while (ss.length < n) ss.push({ ...ss[0] }); it.setSaid = true; $$('#pv .it')[a]?.querySelector('[data-one-set]')?.remove(); } else ss.forEach(s => { s[k] = k === 'kg' ? (v === null ? null : neg ? -v || 0 : v) : v; }); foot();
  };
  bindForm(box, (k, v, _, i, f) => { unify(+f.dataset.u, k, v); const s = items[f.dataset.u].sets[0]; i.closest('.cell').classList.toggle('bad', k !== 'n' && (k === 'kg' ? v === null || v > 1000 : !(s[k] >= 1 && s[k] <= (k === 'sec' ? 86400 : 999)))); }, { ask: true });
  box.addEventListener('input', e => {
    const m = /^p-(\d+)-(\d+)-(\w+)$/.exec(e.target.id); if (!m) return; const s = items[m[1]].sets[m[2]];
    const neg = m[3] === 'kg' && assisted(D.byId(items[m[1]].ex), s.kg);
    s[m[3]] = read(e.target, m[3] !== 'kg'); if (neg) s.kg = -s.kg || 0; if (m[3] === 'sec') s.timed = true;
    e.target.closest('.un').classList.toggle('bad', m[3] === 'kg' ? s.kg === null || s.kg > 1000 : badSet({ ...s, kg: 0 })); foot();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    if (q.each) { each.add(items[q.each]); rows.add(items[q.each]); draw(); } else if (q.rows) { rows.add(items[q.rows]); draw(); }
    else if (q.yes) { items[q.yes].unsure = false; draw(); } else if (q.is) { const [a, id] = q.is.split('|'); chose(+a, id); }
    else if (q.pick) picker('운동 찾기', id => chose(+q.pick, id), items[q.pick].ex ? '' : items[q.pick].rawName);
    else if (q.reg) exForm(null, items[q.reg].rawName, id => chose(+q.reg, id));
    else if (q.rmi) { items.splice(+q.rmi, 1); draw(); }
    else if (q.rms) { const [a, c] = q.rms.split(',').map(Number); items[a].sets.splice(c, 1); if (!items[a].sets.length) items.splice(a, 1); draw(); }
    else if (q.adds) { const s = items[q.adds].sets; rows.add(items[q.adds]); s.push({ ...s[s.length - 1] }); draw(); }
  });
  d.querySelector('#fix').onclick = () => { const t = draft.value; d.done = true; mic.drop(); d.close(); draft.value = [typed0, t].filter(Boolean).join('\n'); byHand = !!typed0; typed0 = ''; saveDraft(); openType(); fd?.d.querySelector('#pk-q').focus(); };
  d.querySelector('#man').onclick = () => { d.done = true; mic.drop(); d.close(); if (fd) fd.text(''); else { setDraft(''); finder(); } };
  const save = did => {
    if (d.spoken) handSet('m'); rollover(); mic.drop(); items.forEach(i => { if (i.follow) i.date = today(); }); takeBody(d); d.done = true; d.close(); fd?.put(); const olds = old.map(thing).filter(Boolean); if (olds.length) { removeIds(old.filter(setById)); dropSlots(olds.filter(x => x.plan).map(x => x.k), true); } const r = enter(items.flatMap(i => i.sets.map(s => ({ ex: i.ex, date: i.date, kg: s.kg, reps: s.reps, sec: s.sec }))), did); setDraft(''); entered(r);
  };
  ok.onclick = () => save(true); pl.onclick = () => save(false);
  return d;
}

// ── 말하기
const mic = (() => {
  const btn = micB; btn.innerHTML = A.plate(); const msg = $('#mic-msg'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const sess = L.session(hearCtx); let broken = false, rec = null, before = '', spoken = '', ending = 0, live = false, mode = '', speechOff = !SR, dict = null, dictOff = false, heard = false, wired = false, fin = '', gap = false, tries = 0;
  const FALL = '이 앱 안에서는 마이크 버튼을 쓸 수 없어요. 키보드의 마이크로 말하거나 Chrome에서 열어 주세요.';
  const HOW = () => solo.installed() ? '마이크가 막혀 있어요. 휴대폰 설정 → 앱 → Chrome → 권한에서 마이크를 허용한 뒤 다시 눌러 주세요.' : '마이크가 막혀 있어요. 주소창 왼쪽 아이콘 → 권한 → 마이크를 허용한 뒤 다시 눌러 주세요.';
  const NOSR = '이 브라우저는 말로 적기를 할 수 없어요. Chrome에서 열거나 키보드의 마이크로 말해 주세요.';
  const known = v => { try { if (v) localStorage.setItem('gym.mic', '1'); return localStorage.getItem('gym.mic'); } catch { return '1'; } };
  const ready = use('dictation').then(d => { dict = d; return d; });
  const say = (t, ms) => { clearTimeout(say.t); if (t) hideToast(); msg.textContent = t; msg.hidden = !t || !!mode; if (!msg.hidden) drawer(true); if (mode && t) pv?.status(t); if (ms) say.t = setTimeout(() => { msg.hidden = true; }, ms); };
  const paint = m => { mode = m; btn.classList.toggle('on', m === 'on'); btn.setAttribute('aria-pressed', m === 'on'); btn.setAttribute('aria-label', m ? '그만 듣기' : '말로 적기'); btn.classList.toggle('hear', !!m); if (m) sayBox(true).spoken = true; };
  const put = (t, h) => { draft.value = spoken = gap ? (pre + ' ' + t).trim() : t; saveDraft(); sayBox(true).hear(sess.hear(h || { text: t, partial: true }), sess.heard); clearTimeout(put.t); put.t = setTimeout(() => { if (mode) pv?.pause(); }, 1200); };
  /* 안드로이드 Chrome은 같은 말을 '벤치', '벤치 60', '벤치 60 10회'처럼 늘려 가며 여러 결과로 줘요. 이어 붙이지 않고 바꿔 써요. */
  function join(res) {
    const out = [], and = /Android/i.test(navigator.userAgent);
    for (let i = 0; i < res.length; i++) {
      const t = (res[i][0]?.transcript || '').trim(), k = norm(t), c = res[i][0]?.confidence || 0; if (!k) continue;
      const p = out[out.length - 1];
      if (and && p) {
        const all = norm(out.map(o => o.t).join(''));
        if (k.length > all.length && k.startsWith(all)) { out.length = 0; out.push({ t, k, c }); continue; }
        if (k.length > p.k.length && k.startsWith(p.k)) { out[out.length - 1] = { t, k, c }; continue; }
        if ((k === p.k || k === all) && (!c || !p.c)) { p.c = c || p.c; continue; }
      }
      out.push({ t, k, c });
    }
    return out.map(o => o.t).join(' ');
  }
  /* 새로 말하기: 앞에서 말한 것도 적던 글도 비우고 처음부터 */
  let pre = ''; // 빈칸 하나만 채우는 중이면 그 기록, 그전에 들은 말
  function begin(g) {
    heard = false; ending = 0; live = false; fin = ''; before = draft.value; if (g) { pre = before; gap = true; spoken = before; return sayBox(true).hear(sess.start(g), ''); }
    pre = ''; gap = false; spoken = '';
    pv?.endGap(); if (before) { const k = [typed0, byHand ? before : ''].filter(Boolean).join('\n'); typed0 = ''; setDraft(''); typed0 = k; saveDraft(); } sayBox(true).hear(sess.start(), '');
  }
  const undoClear = () => { if (before && !draft.value) setDraft(typed0 ? '' : before); before = ''; }; // 마이크가 켜지지도 않았으면 원래 글을 돌려놓아요
  const endGap = msg => { clearTimeout(put.t); const r = heard ? sess.end() : null, no = r && !r.filled.length; gap = false; if (no) { draft.value = spoken = pre; saveDraft(); } if (r) r.heard = no ? '' : sess.heard; paint(''); say(''); pv?.endGap(r); if (msg !== ' ' && (msg || no)) toast(msg || '그 칸에 맞는 말이 아니에요. 다시 누르고 말해 주세요'); };
  function done() { if (gap && pv?.open) return endGap(heard ? '' : '들린 말이 없어요. 칸을 다시 눌러 주세요'); before = ''; paint(''); say(''); const t = draft.value.trim(); if (heard && t && !document.hidden && tab === 'log' && pv?.open) { clearTimeout(put.t); rollover(); decide(sess.end(), t, pv); } else if (pv?.open) { pv.done = true; pv.close(); setDraft(''); } }
  const shut = () => { if (pv?.open) { pv.done = true; pv.close(); } };
  function fallback() { if (gap) return endGap('마이크를 켜지 못했어요. 칸을 한 번 더 누르면 자판이 떠요'); undoClear(); paint(''); shut(); openType(); fd?.d.querySelector('#pk-q').focus(); toast(SOLO ? NOSR : FALL); }
  async function blocked(err) { // 이 브라우저의 음성 인식이 막힘
    if (gap) { if (!SOLO) speechOff = true; broken = true; return endGap('마이크를 켜지 못했어요. 숫자로 적어 주세요'); }
    undoClear(); shut();
    if (SOLO) { paint(''); if (/^language|^start/.test(err)) { speechOff = true; return fallback(); } return say(err === 'audio-capture' ? '마이크를 찾지 못했어요. 다른 앱이 쓰고 있는지 봐 주세요.' : HOW()); } // 허용한 뒤 바로 다시 눌러 볼 수 있게 막아 두지 않아요
    speechOff = true; paint(''); if (dictOff) return fallback();
    const d = await Promise.race([ready, new Promise(r => setTimeout(r, 2500))]);
    if (d) say('마이크를 켜지 못했어요. 한 번 더 누르면 다른 방법으로 들어 볼게요.'); else fallback();
  }
  function startSR(g) {
    begin(g); tries = 0; paint('wait'); say(SOLO && !known() ? 'Chrome이 마이크를 써도 되는지 물으면 ‘허용’을 눌러 주세요.' : '마이크를 켜고 있어요.'); launch();
  }
  function launch() {
    let err = ''; const r = rec = new SR(); r.lang = 'ko-KR'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 5;
    r.onstart = () => { if (rec === r) { known(1); broken = false; paint('on'); say('듣고 있어요'); } };
    r.onresult = e => { if (rec !== r) return; const t = join(e.results); if (t) { heard = true; put(t, { ...L.fromResults(e.results, /Android/i.test(navigator.userAgent)), text: t }); } };
    r.onerror = e => { err = e.error || 'unknown'; };
    r.onend = () => {
      if (rec !== r) return; rec = null;
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'language-unavailable'].includes(err)) return void blocked(err);
      if (!ending && !err && heard && sess.result?.ask && tries++ < 3) { sess.restart(); launch(); return pv?.pause(); } // 혼자 끊겼는데 빈칸이 남았으면 이어서 들어요
      const wasGap = gap; done(); if (!heard && !wasGap) say(err === 'network' ? '인터넷이 없으면 말로 적을 수 없어요. 글로 적어 주세요.' : '들린 말이 없어요. 다시 눌러 말해 주세요.', 6000);
    };
    try { r.start(); } catch { rec = null; blocked('start'); }
  }
  function startDict(g) {
    const old = begin(g);
    if (!wired) {
      wired = true;
      dict.onFinal(({ text }) => { if (mode && live && text) { heard = true; fin += text; put(fin.trim()); } });
      dict.onPartial(({ text }) => { if (mode && live && text) { heard = true; put((fin + ' ' + text).trim()); } });
      dict.onState(({ state, reason }) => {
        if (state === 'listening') { live = true; paint('on'); say('듣고 있어요'); }
        else if (state === 'idle' && mode) {
          if (['not_granted', 'unavailable'].includes(reason)) { dictOff = true; fallback(); }
          else { const h = heard || gap; done(); if (!h) say(reason === 'dismissed' ? '마이크를 허락하면 말로 적을 수 있어요.' : '들린 말이 없어요. 다시 눌러 말해 주세요.', 6000); }
        }
      });
    }
    paint('wait'); say('마이크를 켜고 있어요.');
    dict.start({ language: 'ko' }).catch(e => { if (!mode) return; if (['not_granted', 'unavailable'].includes(e?.code)) { dictOff = true; fallback(); } else if (gap) fallback(); else { undoClear(); paint(''); shut(); say('마이크를 켜지 못했어요. 잠시 뒤 다시 눌러 주세요.', 6000); } });
  }
  function drop() { if (rec) { const r = rec; rec = null; try { r.abort(); } catch { } } else if (dict && mode) dict.stop().catch(() => { }); if (mode && gap) endGap(' '); else if (mode) { paint(''); say(''); if (pv?.open && !pv.done) heard ? pv.show(sess.end(), sess.heard, []) : shut(); } } // 화면이 꺼지거나 하면 들은 데까지 보여 줘요
  function stop() { ending = Date.now(); if (rec && mode === 'on') try { rec.stop(); } catch { drop(); } else if (rec) drop(); else if (dict && mode) dict.stop().catch(() => { }); }
  let onAt = -1e9; btn.onclick = () => { if (mode && performance.now() - onAt < 600) return; if (!mode) onAt = performance.now(); if (mode && ending && Date.now() - ending > 1500) drop(); if (mode) return stop(); if (!speechOff) return startSR(); if (dict && !dictOff) return startDict(); fallback(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode) drop(); });
  // 빈칸 하나만 듣기. 들을 수 없으면 false → 숫자 자판
  const slot = g => { if (mode || broken) return false; if (!speechOff) startSR(g); else if (dict && !dictOff) startDict(g); else return false; return true; };
  return { join, drop, slot, start: () => { if (!mode) btn.onclick(); }, get on() { return !!mode; } };
})();

// ── 기간: 단추 하나, 누르면 고르는 창
const KEYS = [['1w', '1주'], ['1m', '1달'], ['3m', '3달'], ['1y', '1년']];
const span = () => { const c = cfg().range; return C.period(c.key, today(), c); }, range = span; // 1달은 오늘까지 4주, 3달은 13주
const md2 = s => `${+s.slice(5, 7)}.${+s.slice(8)}`;
const yr2 = s => s.slice(0, 4) !== today().slice(0, 4) ? s.slice(2, 4) + '.' : '';
const perText = () => { const r = range(), k = cfg().range.key; return k === 'custom' ? `${yr2(r.from)}${md2(r.from)}~${yr2(r.to)}${md2(r.to)}` : `최근 ${KEYS.find(x => x[0] === k)[1]}`; };
const perSeg = (key = cfg().range.key) => `<div class="seg" role="group" aria-label="기간">${KEYS.map(([k, t]) => `<button data-rk="${k}" aria-pressed="${key === k}">${t}</button>`).join('')}</div>`;
const perRow = () => `<button class="go" data-act="period"><span>기간 직접 고르기${cfg().range.key === 'custom' ? `<em>${perText()}</em>` : ''}</span>${I.cv}</button>`;
function period() {
  const x = range(), d = sheet('언제부터 볼까요?', `<div class="days"><input type="date" id="r-from" aria-label="시작 날짜" max="${today()}" value="${x.from}"><span>부터</span><input type="date" id="r-to" aria-label="끝 날짜" max="${today()}" value="${x.to}"></div>`, '<button class="btn act grow" id="ok">보기</button>'), q = s => d.querySelector(s);
  q('#ok').onclick = () => { let a = q('#r-from').value, b = q('#r-to').value; if (!okDate(a) || !okDate(b)) { toast('날짜를 골라 주세요'); return; } if (a > b) [a, b] = [b, a]; const t = today(); setRange({ key: 'custom', from: a > t ? t : a, to: b > t ? t : b }); d.close(); reRange(); };
}
function reRange() { const c = cfg().range; gBig = ''; ym = (c.key === 'custom' ? c.to : today()).slice(0, 7); render(); $$('.scroller').forEach(s => { if (s.offsetParent) s.scrollTop = 0; }); }

// ── 그래프 화면: 그래프 | 달력, 그 위에 쌓이는 '그날'과 '부위나 운동 하나'
let gMode = 'graph', ym = today().slice(0, 7), gBig = '', gW = 'vol', dayMu = null, watcher = null; const stack = [], gY = []; // [['day','2026-12-01'],['one','bench_press' | 'p:0']], 그 밑 화면을 보던 자리
const dl = o => o.st === 'same' ? '<span class="dl same"><span class="sr">비슷해요</span></span>' : `<span class="dl ${o.st}">${/^[+−]/.test(o.txt) ? o.txt.replace(/^([+−](?:보조 )?[\d,.]+)(.*)$/, '<b class="nu">$1</b><small>$2</small>') : o.txt}</span>`;
function push(k, v) { gY[stack.length] = $('#graph').scrollTop; stack.push([k, v]); dayMu = null; if (tab !== 'graph') show('graph'); else renderGraph(); $('#graph').scrollTop = 0; watch(); }
function back() { stack.pop(); dayMu = null; renderGraph(); $('#graph').scrollTop = gY[stack.length] || 0; watch(); }
function watch() { // 휴대폰의 뒤로 가기로 한 겹 닫기
  if (!window.CloseWatcher) return; if (!(tab === 'graph' ? stack.length : tab === 'body' && gAll)) { watcher?.destroy(); watcher = null; return; }
  if (!watcher) try { const w = watcher = new CloseWatcher(); w.onclose = () => { if (watcher === w) watcher = null; if (tab === 'body') { if (gAll) details(false); } else if (stack.length && tab === 'graph') back(); }; } catch { }
}
const heroBack = (t, p) => `<header class="top sub"><button class="ic back" data-back aria-label="뒤로">${I.back}</button><h1>${t}</h1><p>${p}</p></header>`;
function renderGraph() {
  parkRig(); const el = $('#graph'), v = stack[stack.length - 1], y = el.scrollTop;
  if (v && v[0] === 'day' && !K().daySets(v[1]).length) { stack.pop(); return renderGraph(); }
  if (v && v[0] === 'one' && (!K().days.length || !GL().part(v[1]) && !S.sets.some(s => s.ex === v[1]))) { stack.pop(); return renderGraph(); } // 기록이 다 지워진 운동
  el.innerHTML = v ? { day: vDay, one: vOne }[v[0]](v[1]) : vGraph(); el.scrollTop = y;
  if (v?.[0] === 'day') stageDay(v[1]); else b3?.pause();
}
function vGraph() {
  const k = K(), cal = gMode === 'cal';
  if (!k.days.length && !(cal && (S.routines.length || Object.keys(S.days || {}).some(ownDay)))) return `${gTabs()}<div class="empty"><h2>${used() ? '' : '아직 '}기록이 없어요</h2>${used() ? '' : '<p>운동을 적으면 여기에 선이 그려져요.</p><button class="btn line wide" data-act="demo-on">예시 기록 둘러보기</button>'}</div>`;
  return cal ? gTabs() + vCal(k) + `<div class="sec">${perRow()}</div>` : gHead() + vLines();
}
const gTabs = (x = '') => `<header class="top tabs"><div role="tablist">${[['graph', '그래프'], ['cal', '달력']].map(([m, t]) => `<button role="tab" data-mode="${m}" aria-selected="${gMode === m}">${t}</button>`).join('')}</div>${x}</header>`;
const gHead = () => gTabs(`<div class="gw" role="group" aria-label="보는 값">${[['vol', '볼륨'], ['kg', '무게']].map(([w, t]) => `<button data-gw="${w}" aria-pressed="${gW === w}">${t}</button>`).join('')}</div>`) +
  `<div class="gper" role="group" aria-label="기간">${[...KEYS, ['custom', '직접']].map(([k, t]) => `<button ${k === 'custom' ? 'data-act="period"' : `data-rk="${k}"`} aria-pressed="${cfg().range.key === k}">${t}</button>`).join('')}</div>`;

/* 선 하나 = 늘었나 줄었나. 셈은 js/lines.js. 색은 늘 ▲▼나 말과 함께 */
let gl = null, glK = null; const GL = () => { const k = K(); if (glK !== k) { glK = k; gl = LN.make(k.sets, { body: body(), today: today() }); } return gl; };
const gSpan = () => GL().period(cfg().range.key, cfg().range);
const WORD = { same: '그대로', rest: '쉬는 중', again: '다시 시작', start: '이제 시작', few: '기록 부족', none: '기록 없음' };
const hue = r => r.kind === 'up' || r.kind === 'down' ? r.kind : 'same', big2 = q => `<b class="nu">${q[0]}</b><small>${q[1]}</small>`;
const chg = r => WORD[r.kind] ? `<span class="chg">${WORD[r.kind]}</span>` : `<span class="chg ${r.kind}${r.u === 'kg' ? ' ku' : ''}"><svg viewBox="0 0 100 84" aria-hidden="true"><path d="${r.kind === 'up' ? 'M50 0L100 84H0Z' : 'M0 0H100L50 84Z'}"/></svg><b>${Math.abs(r.d)}</b><small>${r.u}</small><span class="sr"> ${r.kind === 'up' ? '늘었어요' : '줄었어요'}</span></span>`;
const lrow = r => `<button class="lr" data-one="${esc(r.id)}"><span>${esc(r.name)}</span>${chg(r)}</button>`;
const gaps = r => r.pts.some(p => !p.v), spanOf = r => { const v = r.pts.map(p => p.v); return v.length > 1 && !gaps(r) ? Math.log(Math.max(...v) / Math.min(...v)) : 0; }, least = () => gW === 'vol' ? .4 : .14;
function spots(r, x0, x1, W, H, sp, pad) { // 같은 비율이면 같은 기울기. 쉰 주(0)가 있으면 그 선만 0부터
  const v = r.pts.map(p => p.v), hi = Math.max(...v), g = gaps(r), f = z => g ? z / hi : Math.log(z), a = f(hi), b = f(Math.min(...v)), s = g ? 1 : sp;
  return r.pts.map(p => [x1 > x0 ? pad + (p.x - x0) / (x1 - x0) * (W - 2 * pad) : W - pad, H / 2 - (f(p.v) - (a + b) / 2) / s * (H - 2 * pad)]);
}
const gsvg = (q, W, H, w, c, say) => { const z = q[q.length - 1]; return `<svg class="gl ${c}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" ${say ? `role="img" aria-label="${esc(say)}"` : 'aria-hidden="true"'}>${q.length > 1 ? `<path d="${LN.curve(q)}" stroke-width="${w}"/>` : ''}<circle cx="${z[0].toFixed(1)}" cy="${z[1].toFixed(1)}" r="${(w * 1.1).toFixed(1)}"/></svg>`; };
function when(x0, x1, W, pad) { // 달 이름 네 개까지. 두 달이 안 되면 처음과 끝 날짜만
  const d = x => shift('1970-01-01', x), out = [], X = x => pad + (x - x0) / (x1 - x0) * (W - 2 * pad); if (!(x1 > x0)) return '';
  if (x1 - x0 < 56) return `<div class="gx ends" style="width:${W}px">${[x0, gSpan().by === 'day' ? x1 : x1 + 6].map(x => `<span>${md(d(x))}</span>`).join('')}</div>`;
  for (let m = d(x0).slice(0, 7); m <= d(x1).slice(0, 7); m = iso(new Date(+m.slice(0, 4), +m.slice(5, 7), 1, 12)).slice(0, 7)) { const x = T.dayNo(m + '-15'); if (x >= x0 && x <= x1) out.push([x, m]); }
  const years = out.length > 30, l = years ? out.filter(o => o[1].endsWith('-07')) : out, st = Math.ceil(l.length / 4);
  return `<div class="gx" style="width:${W}px">${l.filter((_, i) => (l.length - 1 - i) % st === 0).map(([x, m]) => `<span style="left:${Math.min(W - 18, Math.max(18, X(x))).toFixed(1)}px">${years ? m.slice(0, 4) : +m.slice(5, 7) + '월'}</span>`).join('')}</div>`;
}
const told = r => `${r.to ? `${gW === 'vol' ? '한 주' : '1회 최대'} ${r.to.join('')}, ` : ''}${WORD[r.kind] || `${Math.abs(r.d)}${r.u} ${r.kind === 'up' ? '늘었어요' : '줄었어요'}`}`;
const gWide = () => Math.min(innerWidth, 720) - 40;
function vLines() { // 첫 화면: 큰 세 부위는 선으로, 나머지 부위와 운동은 밑에 줄로
  const g = GL(), p = gSpan(), a = g.parts.filter(x => x.big).map(x => g.line(x.id, gW, p)), W = Math.round(gWide() * (innerWidth < 400 ? .56 : .58)), h = Math.max(132, Math.min(190, (innerHeight - 236) / 3)) | 0, H = h - 34;
  const q = a.flatMap(r => r.pts.length > 1 ? r.pts.map(o => o.x) : []), x0 = Math.min(...q), x1 = q.length ? p.by === 'day' ? Math.max(...q) : p.b * 7 - 4 : x0, sp = Math.max(least(), ...a.map(spanOf)), list = g.rows(gW, p);
  return `<div class="lanes" style="--lh:${h}px;--lw:${W}px">${a.map(r => `<button class="lane" data-one="${r.id}" aria-label="${esc(`${r.name}, ${told(r)}`)}">${r.pts.length ? gsvg(spots(r, x0, x1, W, H, sp, 9), W, H, 8, hue(r)) : '<i></i>'}<span class="t"><em>${esc(r.name)}</em>${r.to ? `<span class="v">${big2(r.to)}</span>` : ''}${chg(r)}</span></button>`).join('')}</div>
<div class="gfoot">${when(x0, x1, W, 9) || `<div class="gx" style="width:${W}px"></div>`}<span>${gW === 'vol' ? '한 주 볼륨' : '1회 최대'}</span></div>
<div class="lrs">${g.parts.filter(x => !x.big).map(x => lrow(g.line(x.id, gW, p))).join('')}</div>${list.length ? `<div class="lrs">${list.map(lrow).join('')}</div>` : ''}`;
}
function beside() { // ‹ ›: 부위면 부위끼리, 운동이면 온 곳의 줄 차례로
  const g = GL(), id = stack[stack.length - 1][1], up = stack[stack.length - 2]; return g.part(id) ? g.parts.map(p => p.id) : g.rows(gW, gSpan(), up?.[0] === 'one' ? up[1] : '').map(r => r.id);
}
function vOne(id) { // 부위 하나나 운동 하나: 크게 ▲▼, 선 하나, 처음과 지금
  const g = GL(), p = gSpan(), r = g.line(id, gW, p), W = gWide(), H = Math.max(150, Math.min(260, innerHeight - 520)), n = beside().filter(x => x !== id).length, name = esc(r.name), c = hue(r);
  let plot = '';
  if (r.pts.length && (r.cmp || r.to || r.kind === 'rest' || r.kind === 'again')) {
    const one = r.pts.length < 2, h = one ? 40 : H, x0 = r.pts[0].x, x1 = Math.max(r.pts[r.pts.length - 1].x, r.kind === 'rest' || r.kind === 'again' ? (p.by === 'day' ? p.to : p.b * 7 - 4) : 0), q = spots(r, x0, x1, W, h, Math.max(least(), spanOf(r)), 13), near = (a, b, f) => f(...q.filter((z, i) => z[0] >= a && z[0] <= b || q[i + 1]?.[0] >= a && z[0] < a || q[i - 1]?.[0] <= b && z[0] > b).map(z => z[1]));
    const wd = r.to ? r.to[0].length * 17 + (gW === 'vol' ? 70 : 92) : 0, z = q[q.length - 1][1], ua = z - near(W - wd, W, Math.min), da = near(W - wd, W, Math.max) - z, low = Math.abs(ua - da) < 30 ? r.kind === 'down' : da < ua, e = !r.to ? 0 : low ? near(W - wd, W, Math.max) + 18 : near(W - wd, W, Math.min) - 58, s = r.from ? near(0, r.from[0].length * 11 + 28, Math.min) - 48 : 0, top = Math.max(0, -e, -s), bot = Math.max(0, low ? e + 44 - h : 0);
    plot = `<div class="plot" style="padding:${Math.ceil(top)}px 0 ${Math.ceil(bot)}px">${gsvg(q, W, h, 11, c, `${r.name}, ${r.from ? r.from.join('') + '에서 ' : ''}${told(r)}`)}${r.from ? `<span class="s" style="top:${(top + s).toFixed(0)}px">${big2(r.from)}</span>` : ''}${r.to ? `<span class="e" style="top:${(top + e).toFixed(0)}px"><i>${gW === 'vol' ? '한 주' : '1회 최대'}</i>${big2(r.to)}</span>` : ''}</div>${when(x0, x1, W, 13)}`;
  }
  const t = r.part ? `<h1>${name}</h1>` : `<h1><button data-exi="${esc(id)}">${name}</button></h1>`, l = r.part ? g.rows(gW, p, id) : [];
  return gHead() + `<section class="gone"><div class="gnm${r.name.length > 8 ? ' lg' : ''}"><button class="ic back" data-back aria-label="뒤로">${I.to}</button>${t}${n ? `<button class="ic" data-nb="-1" aria-label="앞의 것">${I.prev}</button><button class="ic" data-nb="1" aria-label="다음 것">${I.next}</button>` : ''}</div><p class="hu">${chg(r)}</p>${plot}</section>${l.length ? `<div class="lrs">${l.map(lrow).join('')}</div>` : ''}`;
}
const HOW = ['', '평소보다 가벼웠어요', '평소만큼 했어요', '평소보다 힘들었어요', '아주 힘들었어요'];
function dayCell(k, d, top, out) { // 달력 한 칸이자 한 주의 한 칸
  const t = today(), l = k.hard(d).l, now = d === t ? ' td' : '', x = out ? ' out' : '', n = `<b class="${typeof top === 'number' ? 'nu' : 'nu wd'}">${top}</b>`;
  if (l) { const p = k.label(d); return `<button class="d h${l}${now}${x}" data-day="${d}" aria-label="${md(d)}, ${p.join(' ')}, ${C.HARD[l]}">${n}<span class="p">${p.map(g => `<i>${g}</i>`).join('')}</span></button>`; }
  const q = d > t ? penned(d) : d === t && (openSlots(getPlan()).length ? getPlan() : laid()), g = q ? C.make(q.items.flatMap(i => i.sets.map(s => ({ ...s, ex: i.ex, date: d, ts: 0 }))), { body: 70, today: d }).label(d) : []; // 예정은 테두리만, 한 날은 속을 채워요
  if (g.length) return `<button class="d pl${now}${x}" data-off="${d}" aria-label="${md(d)}, ${g.join(' ')}, 예정">${n}<span class="p">${g.map(x => `<i>${x}</i>`).join('')}</span></button>`;
  return d > t ? `<button class="d fu" data-off="${d}" aria-label="${md(d)}, 예정 없음">${n}</button>` : `<button class="d no${now}${x}" data-off="${d}" aria-label="${md(d)}, ${d === t ? '아직 기록이 없어요' : '쉬는 날'}">${n}</button>`;
}
const lastYm = () => shift(today(), AHEAD - 31).slice(0, 7); // 한 해 앞까지
const monthOf = m => { const a = at(m + '-01'); return { lead: a.getDay(), n: new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate() }; };
const mTitle = m => `${yr2(m + '-01') ? `<b class="nu yr">${m.slice(0, 4)}</b>년 ` : ''}<b class="nu">${+m.slice(5, 7)}</b>월`;
/* 눌린 기간 단추, 그려진 날, '운동한 날' 수는 늘 같은 것: 1주 = 오늘까지 이레(앞달의 날도 앞 빈칸에), 1달 = 보이는 달, 3달·1년 = 그려진 달 모두, 직접 = 고른 날만 */
function vCal(k) { // 1주·1달은 한 달을 크게, 3달·1년은 달마다 작게. 작은 달을 누르면 크게
  const t = today(), p = span(), own = p.key === 'custom', mo = (m, n) => iso(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1, 12)).slice(0, 7), ends = [p.key === '3m' ? mo(t, -2) : p.from.slice(0, 7), p.to.slice(0, 7)], many = (own ? ends[0] < ends[1] : p.len > 45) && !gBig;
  const top = (key, has) => perSeg(key) + (many ? foot(has) : ''), foot = has => `<div class="calf"><span>운동한 날 ${k.days.filter(has).length}일</span><button class="key" data-act="key">가벼움<i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i>힘듦</button></div>`, mine = d => d >= p.from && d <= p.to;
  if (many) {
    const ms = [], f0 = (k.days[0] || t).slice(0, 7); for (let m = f0 > ends[0] ? f0 : ends[0]; m <= ends[1]; m = mo(m, 1)) ms.push(m);
    return top(p.key, d => own ? mine(d) : ms.includes(d.slice(0, 7))) + `<div class="ms" style="--n:${ms.length <= 6 ? 2 : 3}">${ms.map(m => { const { lead, n } = monthOf(m), c = '<i class="no"></i>'.repeat(lead) + Array.from({ length: n }, (_, i) => { const d = `${m}-${pad(i + 1)}`; return `<i class="${own && !mine(d) ? 'no' : 'h' + k.hard(d).l}"></i>`; }).join(''); return `<button data-big="${m}" aria-label="${+m.slice(5, 7)}월 크게 보기"><h2>${yr2(m + '-01') && (m === ms[0] || m.endsWith('-01')) ? m.slice(2, 4) + '년 ' : ''}${+m.slice(5, 7)}월</h2><div class="gr" aria-hidden="true">${c}</div></button>`; }).join('')}</div>`;
  }
  const first = (k.days[0] || t).slice(0, 7), { lead, n } = monthOf(ym), d1 = ym + '-01', week = p.key === '1w' && ym === t.slice(0, 7), part = week || own && ym >= ends[0] && ym <= ends[1], tail = week && p.from < d1 ? Math.round((at(d1) - at(p.from)) / 864e5) : 0, L = lead < tail ? lead + 7 : lead; let h = '';
  for (let i = -L; i < n; i++) { const d = shift(d1, i); h += i < -tail ? '<span></span>' : dayCell(k, d, +d.slice(8), part && d <= t && !mine(d)); }
  return top(week ? '1w' : part ? 'custom' : '1m') + `<section class="cal"><div class="mo"><button class="ic" data-mo="-1" aria-label="이전 달"${ym <= first ? ' disabled' : ''}>${I.prev}</button><h2>${mTitle(ym)}</h2><button class="ic" data-mo="1" aria-label="다음 달"${ym >= lastYm() ? ' disabled' : ''}>${I.next}</button></div><div class="wk" aria-hidden="true">${[...WD].map(x => `<span>${x}</span>`).join('')}</div><div class="gr">${h}</div></section>` + foot(d => week ? mine(d) : d.slice(0, 7) === ym && (!part || mine(d)));
}
function calKey() {
  sheet('색이 뜨거울수록 힘든 날', `<div class="kx">${[['h1', '가벼운 날', '평소보다 5분의 1 넘게 적게 했어요'], ['h2', '평소 같은 날', '평소와 비슷해요'], ['h3', '힘든 날', '평소보다 많이 했어요'], ['h4', '아주 힘든 날', '평소의 1.3배가 넘어요']].map(([c, a, b]) => `<p><i class="${c}"></i><b>${a}</b><span>${b}</span></p>`).join('')}</div><p class="lead">하체 날은 하체 날끼리, 가슴 날은 가슴 날끼리 견줘요. 그래서 큰 근육을 쓰는 날이라고 늘 힘든 날이 되지 않아요.</p><p class="note">세트 수에 무게를 함께 봐요. 내 최고 무게에 가까운 세트일수록 크게 쳐요. 평소는 앞뒤 90일의 한가운데 값이고, 같은 부위를 한 날이 3일이 안 되면 모든 날과 견줘요.</p>`);
}

// 고른 날: 그날 쓴 부위만 3D로
const mday = (l, w) => l.length > 1 ? `${josa(l[0], '과', '와')} ${l[1]}${w}` : (l[0] || '') + w;
function vDay(d) {
  const k = K(), vs = [...byEx(K().daySets(d))].map(([ex, ss]) => [ex, ss, k.versus(ex, d)]), ds = k.days, i = ds.indexOf(d), h = k.hard(d), u = k.used(d);
  return heroBack(mday(k.label(d), ' 운동'), `${mdy(d)} ${WD[at(d).getDay()]}요일, ${h.base ? HOW[h.l] : '잘했어요'}`) +
    `<div class="stage day" id="dstage"><div class="pn"><button data-to="${ds[i - 1] || ''}" aria-label="이전 운동한 날"${i < 1 ? ' disabled' : ''}>${I.prev}</button><button data-to="${ds[i + 1] || ''}" aria-label="다음 운동한 날"${i >= ds.length - 1 ? ' disabled' : ''}>${I.next}</button></div></div><p id="d-mu" role="status">${muTip()}</p>
<dl class="lv">${u.groups.map(g => `<div><dt><i class="m${g.lv}"></i>${C.USED[g.t]}</dt><dd>${esc(g.names.join(', '))}</dd></div>`).join('')}</dl>
<section class="sec dex"><h2>이날 한 운동</h2>${!seasoned() && vs.some(x => /^[+−]/.test(x[2].txt)) ? '<p>오른쪽은 지난번과 견준 거예요</p>' : ''}<div class="rows">${vs.map(([ex, ss, x]) => `<button class="er" ${GL().can(ex) ? 'data-one' : 'data-exi'}="${esc(ex)}"><span>${esc(exName(ex))}<em>${brief(ss)}</em></span>${dl(x)}</button>`).join('')}</div><div class="tri" style="margin-top:16px"><button class="btn line" data-go="${d}">기록 고치기</button>${madeOf(d) ? '' : `<button class="btn line" data-mk="${d}">루틴으로 만들기</button>`}</div></section>`;
}
const muTip = () => handDid().includes('u') || seasoned() ? '' : '근육을 누르면 몇 세트쯤 했는지 나와요';
function pickDay(id) {
  const d = stack[stack.length - 1]?.[1], p = $('#d-mu'); if (!p) return; const u = K().used(d); if (id && !u.tier[id]) id = null; dayMu = id; b3?.select(id);
  if (!id) { p.textContent = muTip(); p.className = ''; return; } handSet('u');
  const m = K().muscle(d, id), s = v => v < 1 ? '한 세트가 안 되게' : `${n0(v)}세트쯤`; p.className = 'on'; p.innerHTML = `<i class="m${u.lv[id]}"></i><b>${esc(muName(id))}</b> ${s(m.sets)} 했어요${m.usual != null && Math.round(m.usual) !== Math.round(m.sets) && m.usual >= 1 ? `. 평소엔 ${n0(m.usual)}세트쯤` : ''}`;
}
function stageDay(d) {
  const u = K().used(d); moveRig($('#dstage')); if (!b3) return exOpen || boot3d(); b3.resume(); b3.resize(); const key = d + JSON.stringify(u.lv);
  b3.select(null); b3.setValues({}, lvAll(u.lv)); b3.setParts(u.ids, { instant: rigKey === '' }); facing(sideOf(u.ids, u.lv)); rigKey = key;
}

$('#graph').addEventListener('click', e => {
  const b = e.target.closest('button'), q = b?.dataset;
  if (!b) return;
  if (q.mode) { stack.length = 0; gMode = q.mode; gBig = ''; ym = today().slice(0, 7); renderGraph(); $('#graph').scrollTop = 0; watch(); } else if (q.gw) { gW = q.gw; renderGraph(); } else if (q.nb) { const l = beside(), i = l.indexOf(stack[stack.length - 1][1]), n = l.length; stack[stack.length - 1] = ['one', l[i < 0 ? 0 : (i + +q.nb + n) % n]]; renderGraph(); $('#graph').scrollTop = 0; } else if (q.big) { gMode = 'cal'; gBig = ym = q.big; renderGraph(); $('#graph').scrollTop = 0; } else if (q.mo) month(+q.mo); else if (q.day) push('day', q.day); else if (q.one) push('one', q.one); else if ('back' in q) back();
  else if (q.to) { stack[stack.length - 1] = ['day', q.to]; dayMu = null; renderGraph(); } else if (q.mk) fromDay(q.mk);
  else if (q.off) { show('log'); go(q.off); }
});
const month = n => { const a = at(ym + '-01'); a.setMonth(a.getMonth() + n); const x = iso(a).slice(0, 7), lo = (K().days[0] || today()).slice(0, 7); if (x >= lo && x <= lastYm()) { ym = x; renderGraph(); } };
let swipe = null; // 달력을 옆으로 밀면 달이 바뀌어요
$('#graph').addEventListener('touchstart', e => { swipe = e.target.closest('.gr') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('#graph').addEventListener('touchend', e => { if (!swipe) return; const x = e.changedTouches[0].clientX - swipe[0], y = e.changedTouches[0].clientY - swipe[1]; swipe = null; if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) month(x < 0 ? 1 : -1); });

// ── 그날의 3D 몸 (쓴 부위만). 몸 화면의 자라는 몸과 운동 설명의 움직이는 몸은 아래에 따로 있어요. WebGL은 셋 가운데 하나만
const rig = $('#rig'); // 3D 몸이 든 상자. 그날을 보지 않을 때는 #park에 있어요
let exOpen = null; // {id, sel, mo} 운동 설명을 보는 동안. mo = 거기서 움직이는 몸 (motion.js)
let b3 = null, b3state = '', rigKey = '', face = 'front';
const BACK = new Set('traps_upper traps_mid traps_lower rhomboids lats_upper lats_lower erectors rotator_cuff delt_rear triceps_long triceps_lateral forearm_extensors glute_max glute_med hamstrings calves_gastro calves_soleus'.split(' '));
const PAL = { // base 안 쓴 몸, line 근육 사이 선, levels 0~4. css의 --m0, --h1~4와 같은 색
  dark: { base: '#3a4246', line: '#101415', levels: ['#3a4246', '#9d4d3a', '#d5602f', '#fb9950', '#ffe0a6'], ghost: '#3a4246', select: '#ffffff', rim: '#aeb8bd' },
  light: { base: '#cad3d6', line: '#56636a', levels: ['#cad3d6', '#ec9d80', '#d0603c', '#9c2c0e', '#4c0d02'], ghost: '#cad3d6', select: '#0d1112', rim: '#ffffff' }
};
const muName = id => C.ko(id);
const dark = () => window.GYM_THEME.dark();
const lvAll = l => Object.fromEntries(D.MUSCLES.map(m => [m.id, l[m.id] || 0]));
const sideOf = (ids, w) => ids.reduce((s, i) => s + (BACK.has(i) ? 1 : -1) * (w[i] || 0), 0) > 0 ? 'back' : 'front';
const stageMsg = h => { rig.querySelector('#b3d-msg').innerHTML = h; };
const frame = () => new Promise(r => { const t = setTimeout(r, 300); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
function facing(f) { face = f; const b = $('#fb'); b.textContent = f === 'back' ? '앞 보기' : '뒤 보기'; b.dataset.face = f; }
function turn(f) { facing(f); b3?.view(f); }
function script(src, have) {
  if (have()) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'), t = setTimeout(() => { s.remove(); no(); }, 25e3); s.src = src; s.onload = () => { clearTimeout(t); have() ? ok() : no(); }; s.onerror = () => { clearTimeout(t); s.remove(); no(); }; document.head.append(s); });
}
const loadThree = () => script(THREE_SRC, () => window.THREE), needRig = () => !exOpen && !!$('#dstage #rig');
const load3d = async () => { await new Promise(r => setTimeout(r, 260)); await loadThree(); await frame(); await script('js/props.js', () => window.Props); await script('js/move.js', () => window.Move3D); };
function dropRig() { if (!b3) return; b3.dispose(); b3 = null; b3state = ''; rigKey = ''; $('#fb').hidden = true; }
function repaint() { rigKey = ''; if (tab === 'graph' && stack[stack.length - 1]?.[0] === 'day') renderGraph(); else b3?.pause(); }
async function boot3d() {
  if (b3state) return; b3state = 'loading'; const box = () => rig.parentElement; box().classList.remove('off'); stageMsg('<p>3D 몸을 불러오는 중이에요</p>');
  try { await loadThree(); } catch { b3state = ''; box().classList.add('off'); stageMsg('<p>3D 몸을 불러오지 못했어요.<br>아래 목록으로는 볼 수 있어요.</p><button class="btn line" id="b3-retry">다시 불러오기</button>'); rig.querySelector('#b3-retry').onclick = boot3d; return; }
  stageMsg('<p>3D 몸을 그리는 중이에요</p>'); await frame(); await frame(); // 안내가 먼저 보이게
  if (!needRig()) { b3state = ''; stageMsg(''); return; } dropGrown();
  let v = null; try { v = window.Body3D.create(rig.querySelector('#b3d'), { theme: dark() ? 'dark' : 'light', spin: false, palette: PAL, onPick: pickDay }); } catch (e) { console.error(e); }
  stageMsg('');
  if (!v?.ok) { b3state = 'none'; box().classList.add('off'); if (!v) stageMsg('<p>이 휴대폰에서는 3D를 그릴 수 없어요.<br>아래 목록으로 봐 주세요.</p>'); return; }
  b3 = v; b3state = 'ok'; $('#fb').hidden = false; repaint();
}
// ── 몸 화면: 고른 기간에 한 만큼 붉어지고 커지는 몸. 막대로 기간의 처음부터 밀어 봐요 (모양은 grown.js, 숫자는 calc.js grown())
const muAt = id => D.MUSCLES.findIndex(m => m.id === id), still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
let gb = null, gbState = '', sel = null, side = 'front', yaw = null; // gb = 살아 있는 몸, sel = 누른 근육
let gAll = false, gPart = null, gWas = null; // 자세히를 열었는지, 거기서 고른 부위, 두 번 톡의 첫 톡 앞에 고른 것
let gDays = [], gT = 0, gDaily = false, gAt = null, gQ = '', gKey = '', gCellKey = '', gRun = null, gEase = null, gGrab = null, gRailW = 1, grewOnce = false; // gDays = 막대의 날들, gT = 막대 자리, gAt = 보고 있는 날(null = 지금)
const gL = () => gDays.length - 1, dayOf = n => new Date(n * 864e5), mdOf = n => { const d = dayOf(n); return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; }, wkOf = n => { const d = dayOf(n); return `${d.getUTCMonth() + 1}월 ${Math.ceil(d.getUTCDate() / 7)}주`; };
const growKey = () => cfg().range.key === 'custom' ? '1y' : cfg().range.key; // 그래프에서 기간을 직접 골랐으면 1년으로
function paintBody() {
  const g = K().grown(), none = g.first === null, key = growKey(), n = { '1w': 8, '1m': 5, '3m': 14, '1y': 53 }[key], by = key === '1w' ? 1 : 7;
  gDaily = by === 1; gDays = [g.last]; while (!none && gDays.length < n && gDays[0] >= g.first) gDays.unshift(gDays[0] - by); // 첫 칸 = 기간을 시작하기 전의 빈 몸. 기록이 짧으면 첫 기록 바로 앞부터
  $('#v-body').classList.toggle('none', none); gQ = ''; $('#g-rail').setAttribute('aria-valuemax', gL());
  $('#b-per').innerHTML = none ? '' : perSeg(); $$('#b-per button').forEach(b => b.setAttribute('aria-pressed', b.dataset.rk === key));
  if (none) { gStop(); gT = 0; sel = null; details(false); gb?.set(new Float32Array(32), new Float32Array(32)); $('#gd').textContent = used() ? '기록이 없어요' : '운동하면 몸이 자라요'; return; }
  if (key !== gKey) { gKey = key; gStop(); }
  gRailW = $('#g-rail').clientWidth || 1; if (gRun || gGrab) return growAt(gT);
  const i = gAt == null ? -1 : gDays.indexOf(gAt); gEase = null; growAt(i < 0 ? gL() : i);
}
const gSum = () => K().grown().since(gDays[0]), gNow = () => gSum().at(gDays[0] + gT * (gDaily ? 1 : 7)); // 기간의 처음부터 막대 자리까지 한 것
/* 몸의 색(0~1)과 크기: 색은 기간에 견주어, 크기는 쌓인 만큼. 막대 칸 사이는 다 셈한 값끼리 이어서 떨리지 않아요 */
function gLook() {
  const g = K().grown(), L = gL(), s = gSum(), days = gDays[L] - gDays[0], k = Math.min(L - 1, Math.floor(gT)), f = gT - k;
  const [a, b] = [k, k + 1].map(i => { const l = s.look(gDays[i]), m = s.at(gDays[i]).m; return { heat: Array.from(m, (x, j) => g.power(x, days) * l.keep[j]), size: window.GymGrown.mix(l.size, l.keep) }; }), to = (x, y) => x.map((v, j) => v + (y[j] - v) * f);
  return { heat: to(a.heat, b.heat), size: to(a.size, b.size) };
}
function growAt(v) { // v = 막대 자리. 칸 사이는 이어서
  if (!gL()) return; const L = gL(); gT = Math.max(0, Math.min(L, v)); const q = Math.round(gT), d = gDays[q], n = gNow();
  if (gb) { const w = gLook(); gb.set(w.heat.map(x => x * 20), w.size); }
  $('#g-knob').style.transform = `translateX(${gT / L * gRailW}px)`; $('#g-fill').style.transform = `scaleX(${gT / L})`; gAt = q === L ? null : d;
  if (q + '' !== gQ) { gQ = q + ''; const nm = gDaily ? mdOf(d) : wkOf(d), r = $('#g-rail'); $('#gd').textContent = nm; r.setAttribute('aria-valuenow', q); r.setAttribute('aria-valuetext', nm); }
  paintNums(n);
}
const gOpen = () => gAll || $('#stage').classList.contains('off'); // 3D가 없으면 늘 펼쳐 둬요
/* 처음 화면: 많이 한 부위 셋, 근육을 눌렀으면 그 근육 하나 */
function paintNums(n) {
  const box = $('#g-nums'); if (gOpen()) return paintList(n, box);
  const ids = sel ? [] : C.order(n.p).slice(0, 3), key = sel || ids.join(), v = sel ? [n.m[muAt(sel)]] : ids.map(i => n.p[i]);
  if (key !== gCellKey) {
    gCellKey = key; const cell = t => `<b>${esc(t)}${sel ? I.cv : ''}</b><span><em></em><u>세트</u></span>`; box.className = '';
    box.innerHTML = sel ? `<button id="g-mu">${cell(muName(sel))}</button>` : ids.map(i => `<div>${cell(C.GROWN[i].name)}</div>`).join(''); roomNums();
  }
  digits(box, v); box.querySelectorAll('em').forEach((e, j) => put(e, v[j]));
}
const put = (e, v) => { const x = Math.round(v), t = x < 1000 ? '' + x : n0(x); if (e.textContent !== t) e.textContent = t; };
const digits = (box, v) => { const m = Math.max(...v), d = m >= 999.5 ? 4 : m >= 99.5 ? 3 : 2; if (+box.dataset.dg !== d) box.dataset.dg = d; };
/* 자세히: 많이 한 부위부터 한 줄씩 → 누르면 그 부위의 근육 → 누르면 그 근육을 키운 운동. 막대의 길이는 세트 수, 색은 몸의 색(부위는 가장 붉은 근육) */
function paintList(n, box) {
  const L = gL(), days = gDays[L] - gDays[0], hot = gLook().heat, d = Math.floor(gDays[0] + gT * (gDaily ? 1 : 7) + 1e-6), q = [], R = Math.round;
  for (const i of C.order(n.p)) {
    const x = C.GROWN[i], open = gPart === i; q.push({ k: 'p', id: i, name: x.name, v: n.p[i], on: open && !sel, open, st: n.p[i] ? '' : x.ids.some(j => n.m[j] >= .5) ? '거들기만' : '안 함' });
    if (open) for (const j of [...x.ids].sort((a, b) => R(n.m[b]) - R(n.m[a]) || a - b)) {
      const id = D.MUSCLES[j].id, on = sel === id; q.push({ k: 'm', id, name: muName(id), v: n.m[j], on, st: R(n.m[j]) ? '' : n.m[j] > 0 ? '1 아래' : '안 함' });
      if (on) q.push(...gSum().top(d, j).filter(t => t.sets >= .5).map(t => ({ k: 'e', id: t.ex, name: exName(t.ex), v: t.sets, st: '' })), { k: 'go', id, name: '이 근육 키우는 운동' });
    }
  }
  q.push({ k: 'go', id: '', name: '운동 찾아보기' });
  const key = q.map(r => r.k + r.id + (r.st || '') + (r.on ? '+' : '') + (r.open ? '^' : '')).join('|');
  if (key !== gCellKey) {
    gCellKey = key; box.className = 'all'; const y = box.scrollTop, num = r => r.st ? `<span class="w">${r.st}</span>` : '<span class="n"><em></em><u>세트</u></span>', tr = '<i class="tr"><i></i></i>';
    box.innerHTML = q.map(r => r.k === 'go' ? `<button class="go" data-${r.id ? 'grow="' + r.id : 'guide="'}"><span>${r.name}</span>${I.cv}</button>` : r.k === 'e' ? `<button class="gr_ e" data-exi="${esc(r.id)}"><span>${esc(r.name)}</span>${num(r)}${I.cv}</button>` : r.k === 'm' ? `<button class="gr_ m${r.name.length > 6 ? ' lg' : ''}" data-mu="${r.id}" aria-pressed="${r.on}"><span>${esc(r.name)}</span>${tr}${num(r)}</button>` : `<button class="gr_ p" data-gp="${r.id}" aria-pressed="${r.on}" aria-expanded="${r.open}"><span>${r.name}</span>${tr}${num(r)}${I.dn}</button>`).join('');
    box.scrollTop = y; roomNums();
  }
  digits(box, n.p); const t = dark() ? 'dark' : 'light', top = Math.max(C.FULL * Math.max(1, days / 7), ...n.p, ...(gPart != null ? C.GROWN[gPart].ids.map(j => n.m[j]) : []));
  q.forEach((r, j) => { if (r.k === 'go') return; const c = box.children[j], e = c.querySelector('em'), w = c.querySelector('.tr>i'); if (e) put(e, r.v); if (w) { w.style.width = r.v / top * 100 + '%'; w.style.background = window.GymGrown.heat(t, Math.max(...(r.k === 'p' ? C.GROWN[r.id].ids : [muAt(r.id)]).map(j => hot[j])) * 20); } });
}
function roomNums() { const x = Math.max(0, $('#g-nums').getBoundingClientRect().height - 84); $('#bodyscroll').style.setProperty('--ex', x + 'px'); gb?.room(x, still()); } // 목록이 자리를 쓴 만큼 몸이 위로 비켜 작아져요. 그림판 크기는 그대로
new ResizeObserver(() => { if (tab === 'body') roomNums(); }).observe($('#g-nums'));
function gStop() { gRun = gEase = null; }
function glide(to) { gStop(); if (!gb || still()) return growAt(to); gEase = { a: gT, b: to, s: 0, ms: 220 }; gb.kick(); }
function replay(ms) { gStop(); if (!gb || !gL()) return; if (still() && ms < 3000) return growAt(gL()); gRun = { s: 0, ms }; growAt(0); gb.kick(); }
function growStep(now) { // 그리기 직전에 한 번
  const o = gRun || gEase; if (!o) return false; o.s ||= now; const p = Math.min(1, (now - o.s) / o.ms), L = gL();
  if (gRun) growAt(L * (p < .5 ? p + (2 * p * p - p) * .35 : p + (1 - 2 * (1 - p) * (1 - p) - p) * .35)); else growAt(o.a + (o.b - o.a) * (1 - (1 - p) ** 3));
  if (p >= 1) { gStop(); growAt(Math.round(gT)); return false; } return true;
}
{ // 막대는 엄지로 밀어요. 손잡이를 잡으면 튀지 않고, 떼면 가까운 칸으로
  const r = $('#g-rail'), at = e => { const b = r.getBoundingClientRect(); return (e.clientX - b.left) / b.width * gL(); }, near = v => Math.max(0, Math.min(gL(), Math.round(v)));
  r.addEventListener('pointerdown', e => { if (gGrab || e.button || !gL()) return; gStop(); gGrab = { id: e.pointerId, off: 0 }; gRailW = r.clientWidth; const p = at(e); if (Math.abs(p - gT) / gL() * gRailW < 26) gGrab.off = gT - p; else glide(p); try { r.setPointerCapture(e.pointerId); } catch { } });
  r.addEventListener('pointermove', e => { if (gGrab?.id === e.pointerId) { gStop(); growAt(at(e) + gGrab.off); } });
  const off = e => { if (gGrab?.id !== e.pointerId) return; const p = gEase ? gEase.b : gT; gGrab = null; glide(near(p)); }; r.addEventListener('pointerup', off); r.addEventListener('pointercancel', off);
  r.addEventListener('keydown', e => { const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -99, End: 99 }[e.key]; if (k) { e.preventDefault(); glide(near((gEase ? gEase.b : gT) + k)); } });
  $('#g-play').onclick = () => replay(4000);
  addEventListener('resize', () => { if (tab === 'body' && gL()) { gRailW = r.clientWidth || 1; growAt(gT); } });
}
function mark() { gb?.select(sel ? muAt(sel) : gPart != null ? C.GROWN[gPart].ids : -1); growAt(gT); }
function pick(id, row) { // 몸이나 목록에서 근육을 눌렀어요. 같은 것을 다시 누르면 놓아요
  if (K().grown().first === null) return; const again = !!id && id === sel; sel = again ? null : id;
  if (gOpen()) { if (!again) gPart = id ? C.GROWN.findIndex(g => g.ids.includes(muAt(id))) : null; } else gPart = null;
  mark(); if (!gOpen() || !sel) return; if (row && gb) { gb.whole(); face3(BACK.has(sel) ? 'back' : 'front'); } seeRow(`[data-mu="${sel}"]`);
}
function seeRow(q) { const b = $('#g-nums'), r = b.querySelector(q); if (r && b.classList.contains('all')) b.scrollTo({ top: Math.max(0, r.offsetTop - 52), behavior: still() ? 'auto' : 'smooth' }); }
function details(on) { if (on === gAll) return; gAll = on; gPart = on && sel ? C.GROWN.findIndex(g => g.ids.includes(muAt(sel))) : null; if (!on) sel = null; const b = $('#g-all'); b.textContent = on ? '닫기' : '자세히'; b.setAttribute('aria-expanded', on); $('#bodyscroll').classList.toggle('open', on); mark(); watch(); if (on) { $('#g-nums').scrollTop = 0; if (sel) seeRow(`[data-mu="${sel}"]`); } }
$('#g-all').onclick = () => details(!gAll);
/* 부위를 누르면 그 부위만 또렷하게, 그 부위가 잘 보이는 쪽으로 돌아요 */
function part(i) {
  const shut = gPart === i; sel = null; gPart = shut ? null : i; mark(); if (shut) return; seeRow(`[data-gp="${i}"]`); if (!gb) return;
  const m = gNow().m, w = C.GROWN[i].ids.reduce((a, k) => a + (BACK.has(D.MUSCLES[k].id) ? 1 : -1) * m[k], 0); gb.whole(); face3(w > 0 || (!w && C.GROWN[i].name === '등') ? 'back' : 'front');
}
function face3(f) { side = f; gb.turn(f === 'back', still()); gTurning = true; sideBtn(); }
function sideBtn() { const f = side === 'back' ? '앞 보기' : '뒤 보기', b = $('#g-turn'); if (b.textContent !== f) b.textContent = f; }
$('#g-turn').onclick = () => { if (!gb) return; face3(gb.face() === 'front' ? 'back' : 'front'); };
let gTurning = false; // 단추로 도는 동안에는 글자를 미리 바꿔 둬요
const growMsg = h => { $('#g3d-msg').innerHTML = h; };
function dropGrown() { gStop(); gGrab = null; if (!gb) return; yaw = gb.yaw(); gb.dispose(); gb = null; gbState = ''; $('#g-turn').hidden = $('#g-all').hidden = true; }
async function bootGrown() {
  if (gbState === 'none') return; if (gbState) return; gbState = 'loading'; const box = $('#stage'); if (box.classList.contains('off')) { box.classList.remove('off'); paintBody(); } growMsg('<p>잠깐만요</p>');
  const fail = (h, st) => { gbState = st; box.classList.add('off'); growMsg(h); if (tab === 'body') paintBody(); }, here = () => tab === 'body' && !exOpen && !fd;
  try { await Promise.all([loadThree(), window.GymGrown.ready || script(GROWN_SRC, () => window.GROWN_B64 || window.GymGrown.ready)]); }
  catch { fail('<p>3D 몸을 불러오지 못했어요.</p><button class="btn line" id="g3-retry">다시 불러오기</button>', ''); $('#g3-retry').onclick = bootGrown; return; }
  let v = null;
  try {
    if (!window.GymGrown.ready) { await window.GymGrown.load(window.GROWN_B64); delete window.GROWN_B64; }
    if (!here()) { gbState = ''; growMsg(''); return; } dropRig();
    v = window.GymGrown.create($('#g3d'), { theme: dark() ? 'dark' : 'light', yaw: yaw ?? (side === 'back' ? Math.PI + .3 : -.3), before: growStep, onPick: i => { const id = i < 0 ? null : D.MUSCLES[i].id; gWas = [sel, gPart]; pick(id); }, onTwice: () => { if (gWas) [sel, gPart] = gWas; gWas = null; mark(); }, onTurn: () => { const f = gb.face(); if (gTurning && f !== side) return; gTurning = false; side = f; sideBtn(); } });
  } catch (e) { console.warn('몸', e); return fail('<p>이 휴대폰에서는 3D를 그릴 수 없어요.</p>', 'none'); }
  gb = v; gbState = 'ok'; growMsg(''); side = gb.face(); sideBtn(); $('#g-turn').hidden = $('#g-all').hidden = false; roomNums(); gb.room(Math.max(0, $('#g-nums').getBoundingClientRect().height - 84), true); paintBody(); mark();
  if (!grewOnce && gL() && !sel && !gAll && gAt == null && !gGrab) { grewOnce = true; replay(1700); } // 앱을 켜고 처음 볼 때 한 번 자라요
}
/* 누른 근육의 이름과 숫자 → 막대 자리까지 무엇으로 했는지 */
function muscleSheet(id) {
  const a = gSum().top(gDays[Math.round(gT)], muAt(id)).filter(t => t.sets >= .5);
  const d = sheet(muName(id), `${a.length ? `<h3>이 운동으로 했어요</h3><div class="rows">${a.map(t => `<button class="er" data-exi="${esc(t.ex)}"><span>${esc(exName(t.ex))}</span><span class="dl"><b class="nu">${n0(t.sets)}</b><small>세트</small></span></button>`).join('')}</div>` : ''}<button class="go" data-grow><span>이 근육 키우는 운동</span>${I.cv}</button>`);
  d.querySelector('[data-grow]').onclick = () => guideList(MID[id].group, id);
}
$('#v-body').addEventListener('click', e => {
  const b = e.target.closest('button'), q = b?.dataset; if (!b) return;
  if (q.mu) pick(q.mu, true); else if (q.gp) part(+q.gp); else if (b.id === 'g-mu') muscleSheet(sel); else if (q.grow) guideList(MID[q.grow].group, q.grow); else if (q.guide != null) guide();
});
function reTheme() {
  exOpen?.mo.theme(dark() ? 'dark' : 'light'); fd?.theme(dark() ? 'dark' : 'light'); b3?.setTheme(dark() ? 'dark' : 'light'); gb?.theme(dark() ? 'dark' : 'light');
  $$('[data-tm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tm === window.GYM_THEME.pick));
}
addEventListener('gym-theme', reTheme); reTheme();

// ── 운동 설명: 이 운동이 어떤 근육을 쓰는지
const STEP = v => v >= .7 ? 3 : v >= .4 ? 2 : 1, HEAT = [0, 1, 3, 4]; // 주로·같이·조금을 몸 색과 같은 단계로
const dots = v => { const n = STEP(v); return `<span class="dots" role="img" aria-label="세 칸 중 ${n}칸">${[1, 2, 3].map(i => `<i class="${i <= n ? 'm' + HEAT[n] : ''}"></i>`).join('')}</span>`; };
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
function moveRig(host) { const from = rig.parentElement; if (from === host) return; const off = from.classList.contains('off'); from.classList.remove('off'); host.append(rig); host.classList.toggle('off', off); b3?.resize(); }
const parkRig = () => moveRig($('#park'));
const mainOf = e => Object.entries(e.muscles).sort((a, b) => b[1] - a[1]);
function bestSet(ex) { // 무게를 드는 운동은 가장 무거운 세트, 맨몸은 가장 많이 한 세트, 시간 운동은 가장 오래 한 세트
  const a = S.sets.filter(s => s.ex === ex); if (!a.length) return null; const kg = a.some(s => s.kg), key = s => s.sec != null ? [s.sec, s.kg] : kg ? [s.kg, s.reps] : [s.reps, 0];
  return { s: a.reduce((m, s) => { const x = key(s), y = key(m); return x[0] > y[0] || x[0] === y[0] && x[1] > y[1] ? s : m; }), t: a.some(s => s.sec != null) ? '가장 오래' : kg ? '가장 무겁게' : '가장 많이' };
}
// 같은 무게면 '60kg × 10, 10, 8'처럼 짧게
const brief = l => { const nw = t => `<span style="white-space:nowrap">${esc(t)}</span>`; return l.length > 1 && l[0].kg && l.every(s => s.reps && s.kg === l[0].kg) ? nw(setText(l[0])) + l.slice(1).map(s => ', ' + s.reps).join('') : l.map(s => nw(setText(s))).join(', '); };
const howTo = (h, yt) => `<details class="how"><summary>자세 설명${I.dn}</summary><dl>${['준비', '움직임', '이것만 조심'].map((t, i) => `<div><dt>${t}</dt><dd>${esc(h[i])}</dd></div>`).join('')}</dl><a target="_blank" rel="noopener noreferrer" href="${yt}">유튜브에서 자세 보기<span class="sr">, 새 창으로 열려요</span>${I.out}</a></details>`;
function exSheet(id, choose) {
  const e = D.byId(id); if (!e || exOpen) return; tipUsed();
  const all = mainOf(e), g = [all.filter(x => x[1] >= .7), all.filter(x => x[1] >= .3 && x[1] < .7), all.filter(x => x[1] < .3)];
  const chips = a => `<div class="chips">${a.map(([m, v]) => `<button data-xm="${m}" aria-pressed="false"><i class="m${HEAT[STEP(v)]}"></i>${esc(muName(m))}</button>`).join('')}</div>`;
  const a = S.sets.filter(s => s.ex === id), at0 = tab === 'log' ? day : tab === 'graph' && stack.findLast(x => x[0] === 'day')?.[1] || today(), dt = a.reduce((m, s) => s.date < at0 && s.date > m ? s.date : m, ''), l = a.filter(s => s.date === dt).sort((x, y) => x.ts - y.ts), b = bestSet(id);
  const here = !choose && tab === 'log' && rows.has(id), d0 = day, yt = `https://www.youtube.com/results?search_query=${encodeURIComponent(e.name + ' 자세')}`;
  const LK = RK.kind(e) === 'sw' && !choose ? `<div class="lk"><div class="seg" role="group" aria-label="보이는 모습">${[['bar', '바벨', '<path d="M1 11h22v2H1zM5 5h3v14H5zM16 5h3v14h-3zM2.500 8h2v8h-2zM19.500 8h2v8h-2z"/>'], ['db', '덤벨', '<path d="M9 11h6v2H9zM3 7l1-1h4l1 1v10l-1 1H4l-1-1zM15 7l1-1h4l1 1v10l-1 1h-4l-1-1z"/>']].map(([k, t, p]) => `<button data-lk="${k}" aria-pressed="${k === (isDb(e) ? 'db' : 'bar')}"><svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>${t}</button>`).join('')}</div></div>` : '';
  const d = sheet(e.name, `${LK}<div class="stage mo"></div>${GUIDE[id] ? howTo(GUIDE[id], yt) : ''}<div class="mg">${g[0].length ? `<h3>주로 써요</h3>${chips(g[0])}` : ''}${g[1].length ? `<h3>같이 써요</h3>${chips(g[1])}` : ''}${g[2].length ? `<details class="little"><summary>조금 쓰는 곳 ${g[2].length}개${I.dn}</summary>${chips(g[2])}</details>` : ''}${all.length ? '' : '<p class="note">등록된 근육이 없어요.</p>'}</div>
${a.length ? `<dl class="rec">${l.length ? `<div><dt>지난번</dt><dd>${brief(l)}</dd><small>${mdy(dt)}</small></div>` : ''}${l.some(s => setText(s) === setText(b.s)) ? '' : `<div><dt>${b.t}</dt><dd>${esc(setText(b.s))}</dd><small>${mdy(b.s.date)}</small></div>`}</dl>` : ''}${a.length && !choose && GL().can(id) ? `<button class="go" id="ex-one"><span>얼마나 늘었는지 보기</span>${I.cv}</button>` : ''}${GUIDE[id] ? '' : web(yt, '자세 보기', '')}${here ? `<button class="quiet" id="ex-del">운동 지우기</button>` : ''}`,
    `<button class="btn act grow" id="ex-go">${choose ? '이 운동 고르기' : '이 운동 기록하기'}</button>`, { cls: 'tall', onclose: () => { mo.dispose(); exOpen = null; rigKey = ''; if (fd?.d.open) fd.wake(); else if (tab === 'body') { paintBody(); bootGrown(); } else if (tab === 'graph') renderGraph(); } });
  const mo = MO.mount(d.querySelector('.stage'), e, { theme: dark() ? 'dark' : 'light', calm: still(), before: () => { fd?.off(); dropGrown(); dropRig(); }, load: load3d }); exOpen = { id, sel: null, mo };
  const mark = () => $$('[data-xm]', d).forEach(x => x.setAttribute('aria-pressed', x.dataset.xm === exOpen.sel));
  d.querySelector('.mg').onclick = ev => { const x = ev.target.closest('[data-xm]'); if (!x) return; const m = exOpen.sel = x.dataset.xm === exOpen.sel ? null : x.dataset.xm; mark(); mo.pick(m); if (m) d.querySelector('.stage').scrollIntoView({ block: 'nearest' }); };
  $$('[data-lk]', d).forEach(b => b.onclick = () => { if (b.getAttribute('aria-pressed') === 'true') return; $$('[data-lk]', d).forEach(x => x.setAttribute('aria-pressed', x === b)); setCfg('look', { ...cfg().look, [id]: b.dataset.lk }); buzz(10); if (tab === 'log') { dayFresh = true; renderDay(); } });
  d.querySelector('#ex-go').onclick = () => { closeAll(d); if (choose) choose(); else { const more = tab === 'log' && rows.has(id); if (tab !== 'log') { show('log'); go(at0); } manual(id, more); } }; // 오늘 줄에 있는 운동이면 한 세트 더
  if (here) sure(d.querySelector('#ex-del'), () => { closeAll(d); wipe(d0, id); });
  const one = d.querySelector('#ex-one'); if (one) one.onclick = () => { $$('dialog[open]').forEach(y => y.close()); push('one', id); };
  function closeAll(x) { if (!choose) $$('dialog[open]').forEach(y => y.close()); else x.close(); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-exi]'); if (b && !(e.detail && early && b.closest('#day'))) exSheet(b.dataset.exi); });

/* 운동 찾아보기: 부위 → 그 부위를 가장 많이 쓰는 운동부터 */
function guide() {
  const d = sheet('어디를 키울까요?', `<div class="pk parts">${D.GROUPS.filter(g => D.MUSCLES.some(m => m.group === g)).map(g => `<button data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>`);
  d.querySelector('.parts').onclick = e => { const b = e.target.closest('[data-g]'); if (b) guideList(b.dataset.g); };
}
function guideList(group, only) {
  const ms = D.MUSCLES.filter(m => m.group === group), cnt = {}; S.sets.forEach(s => { cnt[s.ex] = (cnt[s.ex] || 0) + 1; });
  const d = sheet(only ? `${muName(only)} 키우는 운동` : `${group} 운동`, `<div class="filt" role="group" aria-label="자세한 부위"><button data-f="">전체</button>${ms.map(m => `<button data-f="${m.id}">${esc(m.name)}</button>`).join('')}</div><div class="xl"></div>`);
  const draw = f => {
    $$('[data-f]', d).forEach(b => b.setAttribute('aria-pressed', b.dataset.f === (f || '')));
    const ids = f ? [f] : ms.map(m => m.id), top = e => mainOf(e)[0]?.[1] || 0;
    const xs = D.all().filter(e => !e.hidden && !e.off).map(e => ({ e, v: Math.max(0, ...ids.map(i => e.muscles[i] || 0)) })).filter(x => x.v >= .4).sort((a, b) => b.v - a.v || (b.v >= top(b.e)) - (a.v >= top(a.e)) || (cnt[b.e.id] || 0) - (cnt[a.e.id] || 0));
    const row = ({ e, v }) => `<button data-exi="${esc(e.id)}">${thumb(e.id)}<b>${esc(e.name)}<span>${esc(mainOf(e).filter(x => x[1] >= .7).slice(0, 3).map(x => muName(x[0])).join(', '))}</span></b>${dots(v)}</button>`;
    const a = xs.filter(x => x.v >= .7), b = xs.filter(x => x.v < .7), nm = f ? muName(f) : group;
    d.querySelector('.xl').innerHTML = (a.length ? `<h3>${esc(josa(nm, '을', '를'))} 주로 쓰는 운동</h3>${a.map(row).join('')}` : `<p style="padding:14px 0">${esc(josa(nm, '을', '를'))} 주로 쓰는 운동은 목록에 없어요.</p>`) + (b.length ? `<h3>${esc(josa(nm, '을', '를'))} 같이 쓰는 운동</h3>${b.map(row).join('')}` : ''); d.querySelector('.b').scrollTop = 0;
  };
  d.querySelector('.filt').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { draw(b.dataset.f); d.querySelector('h2').textContent = b.dataset.f ? `${muName(b.dataset.f)} 키우는 운동` : `${group} 운동`; } };
  draw(only); if (only) d.querySelector(`[data-f="${only}"]`).scrollIntoView({ inline: 'center', block: 'nearest' });
}

// ── 화면 바꾸기
function render() { cycle(); if (tab === 'log') renderDay(); else if (tab === 'graph') renderGraph(); else paintBody(); placeToast(); }
function show(t) {
  if (!['log', 'graph', 'body'].includes(t)) t = 'log'; if (t !== tab) hideToast(); if (t === 'graph' && tab === 'graph' && stack.length) stack.length = 0; tab = t; if (t !== 'log') mic.drop();
  for (const k of ['log', 'graph', 'body']) $('#v-' + k).hidden = k !== t;
  $$('#tabs button').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#app').dataset.v = t; if (t === 'log') dayFresh = true; if (t !== 'graph' && !exOpen) { parkRig(); rigKey = ''; } drawer(false); render(); if (t === 'log') seeBig(); watch();
  if (t === 'body') bootGrown(); else { dropGrown(); sel = gAt = gPart = null; if (gAll) details(false); if (t === 'log' && !exOpen) b3?.pause(); }
}

// ── 아래 막대. 한 바퀴는 세트 끝 → 쉬기 → 세트 끝: 세트가 남아 있으면 큰 단추는 쉬는 중에도 늘 '세트 끝'이에요.
//    막대의 빈 곳(#grip)을 누르면 운동 넣기, 위로 밀면 바로 듣기
$('#rest').innerHTML = `<button id="grip" aria-expanded="false" aria-controls="dock"></button><button id="rest-t"><b></b><span></span></button><button data-r="-30" aria-label="30초 줄이기">−30</button><button data-r="30" aria-label="30초 늘리기">+30</button><button id="c-sm"></button><button id="c-go"></button>`;
const mmss = v => `${Math.floor(v / 60)}:${pad(v % 60)}`;
/* 마지막 세트를 예정 없이 바로 적었나 */
const direct = n => { const l = n.reduce((a, s) => s.ts >= a.ts ? s : a); return !getPlan()?.items.some(i => i.sets.some(x => x.id === l.id && !isMirror(x))); };
const TWICE = 700; /* 같은 단추를 이 안에 또 누른 것은 떨린 손가락이에요. 세트 끝 두 번에 두 세트가 적히지 않게 */ let goP = -1e9, smP = -1e9, ltP = -1e9; // 큰 단추를 누른 때, 작은 단추를 누르거나 그 글자가 저절로 바뀐 때, 시간을 누른 때
let adj = 0; /* 시간을 누르면 나오는 ±30초. 4초 지나거나 다른 곳을 누르면 들어가요 */ const adjust = on => { clearTimeout(adj); adj = on ? setTimeout(() => adjust(false), 4000) : 0; if (!on) { smP = performance.now(); ltP = -1e9; } cycle(); };
addEventListener('pointerdown', e => { if (adj && !e.target.closest?.('#rest-t,#rest [data-r]')) { adjOff = performance.now(); adjust(false); } }, true); let adjOff = -1e9;
let cyc = {}; // 지금 큰 단추, 작은 단추, 왼쪽을 누르면 할 일
function cycle() {
  { const q = RT.view(); if (q && !document.hidden && !['run', 'hold'].includes(q.phase) && (q.phase !== 'over' && !hasToday() || !openSlots(getPlan()).length && (q.phase === 'ended' || (q.phase === 'over' ? hasToday() || q.since > 60 : q.since > 300)))) return RT.stop(); } // 할 세트가 없으면: 이어서 쉬기와 다 쉬었어요는 바로(한 번 울리고 하루의 줄로), 쉬기 권하기는 5분 뒤에 사라져요 (stop이 다시 그려요)
  gripTip(); const el = $('#rest'), v = RT.view(), on = cfg().rest.on, ph = v?.phase || 'none', live = ['run', 'hold', 'over'].includes(ph), o = nextSlot(), mine = tab === 'log' && day === today(), other = !live && tab === 'log' && !mine; // 다른 날: 운동 넣기 하나
  el.hidden = !(live || tab === 'log'); $('#app').classList.toggle('over', ph === 'over'); if (el.hidden) { el.dataset.at = ''; return; }
  const n = S.sets.filter(s => s.date === today()), nth = o ? n.filter(s => s.ex === o.ex).length + 1 : 0, len = o || n.length ? (cfg().rest.ex[(o && n[n.length - 1]?.ex) || o?.ex || n[n.length - 1]?.ex] || cfg().rest.sec) : cfg().rest.sec;
  const at0 = today(), lay = mine && !o && laid(), fin = !live && !o && n.length > 0 && lately(), one = fin && on && lately(5) && direct(n), DO = ['세트 끝', () => { doSlot(o.a, o.b); if (mine) seeBig(true, o.ex); }, 'do'], NEXT = ['다음 운동', () => { if (tab !== 'log') show('log'); if (day !== today()) go(today()); openBig(o.ex, false, false, false, true); }, 'next'], PUT = ['운동 넣기', () => { if (tab !== 'log') { show('log'); go(today()); } drawer(true); }, 'put'], own = o && (folded(today()) || o.ex === bigOf()), SOON = ['세트 끝', shiver, 'do'], main = own ? DO : o ? hopT && mine ? SOON : NEXT : lay ? ['시작', () => { rollover(); const r = laid(); if (at0 === today() && r?.id === lay.id) loadRoutine(r); }, 'begin'] : PUT;
  let t = o ? `${exName(o.ex)} ${nth}세트째` : ph === 'over' ? '다 쉬었어요' : fin ? dayLine(n) : '', p = o ? setText({ ...o.x, ex: o.ex }).replace(' × ', ' ') + (o.x.sec == null && o.x.kg ? '회' : '') : ph === 'over' ? `${secf(v.rested)} 쉬었어요` : '', big = main, sm = null, left = null;
  if (ph !== 'run' && adj) { clearTimeout(adj); adj = 0; }
  if (ph === 'run' || ph === 'hold') { t = mmss(v.left); p = ph === 'hold' ? '멈췄어요' : ''; if (!o) big = PUT; sm = adj ? null : ['그만 쉬기', RT.end, 'stop']; left = ph === 'hold' || adj ? RT.toggle : () => adjust(true); } // 시간을 한 번 누르면 ±30초, 그대로 한 번 더 누르면 멈춤, 멈춘 것을 누르면 이어 가요
  else if (other) { t = p = ''; big = PUT; }
  else if (fin) { sm = ['넣기', PUT[1], 'put']; big = one ? ['쉬기', () => RT.start(len, []), 'rest'] : null; } // 다 했어요. 예정 없이 세트마다 적는 사람에게만 작은 쉬기
  else if (ph === 'ready' && o) sm = ['쉬기', RT.begin, 'rest']; // 세트가 남아 있으면 큰 자리는 늘 세트 끝
  else if (ph === 'ended') sm = ['이어서 쉬기', RT.resume, 'resume'];
  else if (ph === 'over') sm = ['더 쉬기', () => RT.add(30), 'more'];
  else if (on && o && lately()) sm = ['쉬기', () => RT.start(len, []), 'rest'];
  const set = (b, x) => { b.hidden = !x; if (!x) return; if (b.textContent !== x[0]) b.textContent = x[0]; b.dataset.do = x[2]; }, L1 = $('#rest-t');
  if (sm && !$('#c-sm').hidden && $('#c-sm').dataset.do !== sm[2]) smP = performance.now(); cyc = { big, sm, left }; set($('#c-go'), big); set($('#c-sm'), sm); $('#c-go').classList.toggle('sm', !!one && !other); el.classList.toggle('fin', fin && !other); $$('#rest [data-r]').forEach(b => { b.hidden = !adj; });
  if (L1.children[0].textContent !== t) L1.children[0].innerHTML = o && t.endsWith(`${nth}세트째`) ? `<i${nth > 9 ? ' class=w' : ''}>${esc(exName(o.ex))}</i> ${nth}세트째` : esc(t); /* 긴 이름은 이름만 줄어요 */ if (L1.children[1].textContent !== p) L1.children[1].textContent = p; L1.children[1].hidden = !p; L1.hidden = !t;
  L1.setAttribute('aria-label', ph === 'run' || ph === 'hold' ? `남은 시간 ${secf(v.left)}, 누르면 ${ph === 'hold' ? '이어 가요' : adj ? '멈춰요' : '30초씩 바꿔요'}` : o ? `운동할 차례. ${t} ${p}` : `${t}. ${p}`); L1.tabIndex = left ? 0 : -1; L1.setAttribute('aria-disabled', !left);
  el.dataset.ph = ph; if (el.dataset.at !== `${tab}${ph}`) { el.dataset.at = `${tab}${ph}`; placeToast(); } el.style.setProperty('--f', live && ph !== 'over' ? v.frac : 1);
}
const paintRest = cycle;
const restLabel = () => { const o = nextSlot(); return { body: o ? `${exName(o.ex)} ${S.sets.filter(s => s.date === today() && s.ex === o.ex).length + 1}세트째` : '운동할 차례예요' }; }; // 알림에 적을 다음 세트
/* 알림 허락은 직접 켤 때만 물어요 */
const askNote = async () => { let p = Notification.permission; if (p === 'default') p = await Notification.requestPermission(); if (p === 'granted') setCfg('rest', { ...cfg().rest, note: true }); cycle(); notice(); return p; };
/* 대답 없이 사흘 보였으면 그만 물어요. 설정에서 언제든 켤 수 있어요 */
const askDays = () => { const t = today(); let n = 0, d = ''; try { [n, d] = (localStorage.getItem('gym.noteask') || '0|').split('|'); if (d === t) return true; if (+n >= 3) return false; localStorage.setItem('gym.noteask', `${+n + 1}|${t}`); } catch { } return true; };
const NOTEOFF = 'gym.noteoff', noteAsk = () => { let no = true; try { no = !!localStorage.getItem(NOTEOFF); } catch { } return !no && RT.able && Notification.permission === 'default' && cfg().rest.on && cfg().rest.note && real.sets.length > 0; };
const shiver = () => { if (!calm()) $('#c-go').animate?.([0, -4, 4, -2, 0].map(x => ({ transform: `translateX(${x}px)` })), 220); }; // 방금 끝낸 운동에서 다음 운동으로 넘어가는 1초: 안 적힌 것을 알게 살짝 흔들려요
$('#rest').onclick = e => {
  const b = e.target.closest('button'), t = pressAt(e); if (!b) return; if (b.dataset.r) { RT.add(+b.dataset.r); return adjust(true); }
  if (b.id === 'grip') { if (t - adjOff > 50) tapBar(); return; } if (b.id === 'rest-t') { const again = t - ltP < TWICE; ltP = t; if (!again) cyc.left?.(); return; } // ±30초를 닫으려고 누른 것은 거기까지
  if (b.id === 'c-go') { const again = t - goP < TWICE; goP = t; if (again || e.detail && early && b.dataset.do === 'do') return; return cyc.big[1](); }
  const again = t - smP < TWICE; smP = t; if (!again) cyc.sm?.[1]();
};

let pulled = false, gone = false; // 이번 손가락이 막대를 민 것인가, 누르던 단추를 벗어났나
/* 줄의 단추는 손가락이 미끄러져도 눌려요: 단추 둘레 16px(큰 단추의 위쪽은 40px) 안에서 떼면 누른 것, 한 번이라도 벗어나면 그만. 브라우저의 누름은 막고 여기서 한 번만 보내요(자판, 화면 읽기, 마우스는 그대로) */
{
  let p = null, sent = false; const el = $('#rest'), mine = e => p && [...e.changedTouches].find(t => t.identifier === p.id), near = t => { if (p.b.id === 'grip') return Math.hypot(t.clientX - p.x, t.clientY - p.y) < PULL; /* 막대는 어디든 눌러도 되니 움직인 거리로 */ const r = p.b.getBoundingClientRect(); return r.width && t.clientX >= r.left - 16 && t.clientX <= r.right + 16 && t.clientY >= r.top - (p.b.id === 'c-go' ? 40 : 16) && t.clientY <= r.bottom + 16; };
  el.addEventListener('touchstart', e => { sent = gone = false; const t = e.changedTouches[0], b = t.target.closest?.('button'); p = b && e.touches.length === 1 ? { id: t.identifier, b, on: true, x: t.clientX, y: t.clientY } : null; }, { passive: true });
  el.addEventListener('touchmove', e => { const t = mine(e); if (!t) return; if (e.cancelable) e.preventDefault(); if (!near(t)) { p.on = false; gone = true; } }, { passive: false });
  el.addEventListener('touchcancel', () => { p = null; gone = false; });
  el.addEventListener('touchend', e => {
    const t = mine(e); if (!t) return; const { b, on } = p, hit = on && !pulled && near(t); p = null; gone = false; if (e.cancelable) e.preventDefault(); sent = true; if (!hit) return;
    if (document.activeElement?.matches('input,textarea')) document.activeElement.blur(); b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: 1, clientX: t.clientX, clientY: t.clientY }));
  }, { passive: false });
  el.addEventListener('click', e => { if (sent && e.isTrusted && e.pointerType === 'touch') { sent = false; e.stopPropagation(); } }, true); // 그래도 브라우저가 보낸 것은 두 번째예요
}

// ── 아래 서랍. 막대를 누르면 열리고, 막대를 위로 밀면 따라 올라왔다가 손을 떼는 순간 바로 들어요.
//    단추(세트 끝, 그만 쉬기…)에서 시작한 손가락은 단추를 벗어나 길게 밀어야만 미는 것이에요
let dwatch = null, dg = null; const PULL = 40, LONG = 110, TALL = () => $('#pull').offsetHeight || 200;
function gripTip() { const e = $('#shut').lastElementChild, v = RT.view(), t = v && ['run', 'hold'].includes(v.phase) ? mmss(v.left) : ''; if (e.textContent !== t) e.textContent = t; } // 서랍이 막대를 덮는 동안에도 남은 시간은 손잡이에
const tapBar = () => { if (tab === 'log') drawer(!$('#app').classList.contains('up')); };
function drawer(on) {
  const app = $('#app'), was = app.classList.contains('up'); app.classList.remove('drag'); app.style.removeProperty('--dy'); app.classList.toggle('up', on); $('#dock').inert = !on;
  const g = $('#grip'); g.setAttribute('aria-expanded', on); g.setAttribute('aria-label', on ? '닫기' : '운동 넣기. 위로 밀면 말로 적기'); if (!on) $('#mic-msg').hidden = true;
  if (on === was) return; if (on) { hideToast(); paintDock(); }
  if (on && window.CloseWatcher) try { const w = dwatch = new CloseWatcher(); w.onclose = () => { if (dwatch === w) { dwatch = null; drawer(false); } }; } catch { } // 휴대폰의 뒤로 가기
  if (!on && dwatch) { const w = dwatch; dwatch = null; w.destroy(); }
}
/* 서랍의 왼쪽 줄: 그날 요일의 루틴 → 늘 이 루틴 → 많이 한 차례로 셋까지, 루틴 더 보기, 운동 찾기. 이름을 누르면 보고 있는 날에 바로 들어가요 */
function dockR() {
  const own = S.days?.[day]?.r, w = weekly(day)?.id, n = new Map(S.routines.map(r => { const need = new Set(r.items.map(i => i.ex)), by = {}; for (const s of S.sets) if (need.has(s.ex)) (by[s.date] ||= new Set()).add(s.ex); return [r.id, Object.values(by).filter(x => x.size >= Math.max(1, need.size * .5)).length]; })), k = r => r.id === own ? 3 : r.id === w ? 2 : repOf(r)?.all ? 1 : 0;
  return S.routines.filter(r => r.items.some(i => D.byId(i.ex))).sort((a, b) => k(b) - k(a) || n.get(b.id) - n.get(a.id)).slice(0, 3);
}
function paintDock() {
  const l = dockR(), box = $('#dock .left'), h = l.map(r => `<button data-dr="${esc(r.id)}"><span>${esc(r.name)}</span></button>`).join('') + `<button id="b-rt"><span>${S.routines.length ? '루틴 더 보기' : '루틴 만들기'}</span></button><button id="b-find"><span>운동 찾기</span></button>`;
  if (box.dataset.h !== h) { box.dataset.h = h; box.innerHTML = h; } const a = $$('button', box), N = a.length, H = Math.max(152, N * 48 + 16), R = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pl')) / 2 || 108, W = $('#app').clientWidth, cx = W - 16 - R, cy = H - 140 + R; $('#dock').style.height = H + 'px'; // 글자는 원판의 둥근 가장자리까지 쓰고 두 줄까지
  a.forEach((b, i) => { const t = H - 12 - 48 * (N - i), y = Math.max(t + 4, Math.min(cy, t + 44)), v = Math.abs(cy - y); b.style.width = (v >= R + 6 ? W - 20 : cx - Math.sqrt((R + 6) ** 2 - v * v) - 6) + 'px'; });
}
$('#dock .left').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; drawer(false); rollover(); const d0 = day;
  if (b.id === 'b-find') finder(); else if (b.dataset.dr) { const r = S.routines.find(r => r.id === b.dataset.dr); if (r) putRoutine(d0, r); } else if (S.routines.length || rows.size) routines(); else editRoutine(null, null, null, r => d0 === today() && hasToday() ? null : putRoutine(d0, r)); // 처음 만든 루틴은 비어 있는 그날에 바로. 그날 적은 것이 있으면 그것으로 만들 수도 있게 루틴 창으로
});
$('#dock').inert = true; drawer(false);
$('#shut').onclick = () => drawer(false);
$('#scrim').onclick = () => drawer(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && !window.CloseWatcher) drawer(false); });
['#rest', '#pull', '#tabs'].forEach(q => $(q).addEventListener('pointerdown', e => {
  pulled = false; const bar = q === '#tabs'; if (tab !== 'log' || bar && e.clientY > innerHeight - 12 - parseFloat(getComputedStyle($('#tabs')).paddingBottom)) return; /* 맨 끝 12px은 휴대폰의 홈 동작 자리 */ if (e.button || !e.isPrimary) return;
  const b = q === '#rest' && e.target.closest('button'); dg = { id: e.pointerId, bar, hard: !!b && !/^(grip|rest-t)$/.test(b.id) && b.dataset.do !== 'put', x: e.clientX, y: e.clientY, y0: e.clientY, from: $('#app').classList.contains('up') ? 0 : 1, on: false, log: [[e.timeStamp, e.clientY]] };
}));
addEventListener('pointermove', e => {
  if (!dg || e.pointerId !== dg.id) return; const d = e.clientY - dg.y, app = $('#app');
  if (!dg.on) { if (dg.hard && !(gone || e.pointerType === 'mouse' && Math.abs(d) > 72) || Math.abs(d) < 8 || Math.abs(e.clientX - dg.x) > Math.abs(d) || dg.from && d > 0) return; dg.on = true; if (dg.from) paintDock(); if (dg.hard) dg.y = e.clientY; /* 튀지 않게 여기서부터 따라가요 */ app.classList.add('drag'); try { $('#rest').setPointerCapture(dg.id); } catch { } }
  dg.log.push([e.timeStamp, e.clientY]); if (dg.log.length > 6) dg.log.shift(); app.style.setProperty('--dy', Math.max(0, Math.min(1, dg.from + (e.clientY - dg.y) / TALL())));
});
const letGo = e => {
  if (!dg || e.pointerId !== dg.id) return; const g = dg; dg = null; if (!g.on) return;
  const [t0, y0] = g.log[0], [t1, y1] = g.log[g.log.length - 1], v = (y1 - y0) / Math.max(1, Math.max(t1, e.timeStamp) - t0), d = e.clientY - g.y0, real = e.type === 'pointerup' && Math.abs(d) >= (g.hard ? LONG : PULL); // 그보다 짧은 것은 미끄러진 누름이에요
  if (real || g.hard) { pulled = true; eatUp = true; setTimeout(() => { eatUp = false; }, 400); }
  if (!real || !g.from) return drawer(real ? !(d > 0 && v > -.2) : !g.from);
  if (d > 0 || v > .2) return drawer(false); // 밀다가 도로 내린 것
  handSet('d'); mic.start(); if (!mic.on) drawer(true);
};
addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);

// ── 설정
const backupJson = () => JSON.stringify({ app: 'gym', v: 1, exported: new Date().toISOString(), sets: real.sets, custom: real.custom, routines: real.routines, days: real.days, deleted: real.deleted, planned: [plan, ...late].filter(Boolean).map(p => ({ ...leftOver(p), ...(p.date === today() && { order: [...new Set(p.items.filter(i => !i.ts).map(i => i.ex))] }) })).filter(p => p.items.length), settings: { body: real.settings.body, alias: real.settings.alias, rest: real.settings.rest, lastw: real.settings.lastw, band: real.settings.band, look: real.settings.look, clackVol: real.settings.clackVol, alarmVol: real.settings.alarmVol } });
// 공유는 .json을 받지 않는 휴대폰이 많아, 안 되면 .txt로 보내요 (불러오기는 둘 다 돼요)
function shareFile() {
  for (const [x, type] of [['json', 'application/json'], ['txt', 'text/plain']]) try { const f = new File([backupJson()], `운동기록-${today()}.${x}`, { type }); if (navigator.canShare?.({ files: [f] })) return f; } catch { }
  return null;
}
/* 백업 파일 내려받기: 설정의 줄과 첫 화면의 '백업'이 같이 써요 */
function saveFile() {
  const u = URL.createObjectURL(new Blob([backupJson()], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `운동기록-${today()}.json`; ($$('dialog[open]').pop() || document.body).append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
  setCfg('backup', Date.now()); notice();
}
function settings() {
  const c = cfg(), sw = (id, on, t, n) => `<button class="sw" id="${id}" role="switch" aria-checked="${on}"><b>${t}${n ? `<em>${n}</em>` : ''}</b><i></i></button>`, row = (id, t, n, x = '') => `<button class="go" id="${id}"${x}><span>${t}${n ? `<em>${n}</em>` : ''}</span>${I.cv}</button>`;
  const d = sheet('설정', `<div class="set"><div class="seg" id="s-theme" role="group" aria-label="화면 밝기">${[['light', '낮'], ['dark', '밤'], ['auto', '휴대폰대로']].map(([k, t]) => `<button data-tm="${k}" aria-pressed="${window.GYM_THEME.pick === k}">${t}</button>`).join('')}</div></div>
<div class="set" id="s-snd"></div>
<div class="set" id="s-rest"></div>
<div class="set"><h3>적기</h3>${sw('s-quick', c.quick, '확실하면 바로 저장', '모두 알아들었으면 확인하지 않고 적어요')}<label class="kv"><b>내 몸무게<em>맨몸 운동 계산에만 써요. 비우면 70kg</em></b>${numIn('s-body', c.body, 'kg', 'decimal', '몸무게').replace('<label', '<span').replace('</label>', '</span>')}</label><div id="s-names"></div></div>
<div class="set"><h3>바벨</h3>${row('s-bar', '바벨 쓰는 법')}<div class="kv" id="s-band" role="group" aria-labelledby="s-bandn"><b id="s-bandn">띠 색</b><div>${Object.entries(window.GYM_BAND.all).map(([k, t]) => `<button data-band="${k}" aria-label="${t}" aria-pressed="${c.band === k}"></button>`).join('')}</div></div></div>
<div class="set"><h3>내 기록</h3>${SOLO ? '' : `${sw('s-sync', c.sync, '온라인 저장', '다른 기기에서도 같은 기록이 보여요')}<p class="note" id="sync-why"></p>${row('s-wipe', '온라인에 올린 기록 지우기', '', c.sync ? ' hidden' : '')}`}${row('s-save', '백업 파일 저장', SOLO ? '기록은 이 휴대폰에만 있어요. 가끔 남겨 두세요' : '')}${SOLO && shareFile() ? row('s-share', '백업을 다른 앱으로 보내기') : ''}${row('s-load', '백업 불러오기')}${kept().length || real.unread ? row('s-kept', '읽지 못한 원본 보기') : ''}<div id="s-io"></div><input type="file" id="s-file" class="sr" tabindex="-1" aria-label="백업 파일" accept=".json,application/json,text/plain"></div>
<div class="set" id="s-custom"></div>
<div class="set"><h3>앱</h3>${SOLO ? `<div id="s-solo"${solo.installed() ? ' hidden' : ''}>${window.GYM_INSTALL ? '' : '<p class="note">홈 화면에 두려면 Chrome 메뉴(⋮)의 ‘홈 화면에 추가’를 눌러 주세요.</p>'}${row('s-inst', '앱으로 설치', '홈 화면에서 바로 열어요', window.GYM_INSTALL ? '' : ' hidden')}</div>` : ''}${row('s-pics', '소리 출처')}${row('s-del', '모두 지우기', '기록, 루틴, 내가 만든 운동')}<div id="s-delbox"></div>${SOLO ? '<p class="note" style="padding-top:16px;border-top:1px solid var(--line)">말한 소리는 글로 바꾸려고 Chrome이 Google에 보내요. 앱은 소리를 저장하지 않아요.</p>' : ''}</div>`, '', { cls: 'tall' }); restSet(d.querySelector('#s-rest')); sndSet(d.querySelector('#s-snd'));
  const q = s => d.querySelector(s), io = q('#s-io'); paintSync();
  q('#s-theme').onclick = e => { const b = e.target.closest('[data-tm]'); if (b) window.GYM_THEME.set(b.dataset.tm); };
  if (SOLO) { q('#s-inst').onclick = () => solo.install(); if (q('#s-share')) q('#s-share').onclick = async () => { try { await navigator.share({ files: [shareFile()], title: '운동 기록 백업' }); setCfg('backup', Date.now()); notice(); } catch (e) { if (e?.name !== 'AbortError') toast('보내지 못했어요. 백업 파일 저장을 눌러 주세요'); } }; }
  else q('#s-sync').onclick = () => { setCfg('sync', !cfg().sync); cloud.apply(); };
  if (!SOLO) q('#s-wipe').onclick = () => confirmSheet('온라인 기록을 지울까요?', '온라인 사본만 지워요. 휴대폰 기록은 그대로 남아요. 다른 기기에서 온라인 저장이 켜져 있으면 그 기기의 기록이 다시 올라갈 수 있어요.', '온라인에서 지우기', () => (cloud.wipe().then(n => { if (!n) toast('온라인에 올린 기록이 없어요'); }, e => toast(e instanceof Error ? e.message : '지우지 못했어요. 잠시 뒤 다시 해 주세요.'))));
  q('#s-quick').onclick = e => { setCfg('quick', !cfg().quick); e.currentTarget.setAttribute('aria-checked', cfg().quick); };
  q('#s-bar').onclick = () => barGuide(); q('#s-band').onclick = e => { const b = e.target.closest('button'); if (b) { setCfg('band', b.dataset.band); paintBand(); } };
  q('#s-body').onchange = e => { const v = read(e.target); if (e.target.value.trim() && !(v >= 20 && v <= 400)) { toast('20에서 400 사이로 적어 주세요'); e.target.value = cfg().body ?? ''; return; } setCfg('body', v || null); kc = null; render(); };
  const copyBox = (why, raw) => { io.innerHTML = `<p class="note" style="margin-top:8px">${esc(why)} 아래 글을 복사해 메모장 같은 곳에 붙여 두세요.</p><textarea id="s-out" readonly aria-label="백업 글"></textarea><button class="btn line" id="s-copy">복사</button>`; q('#s-out').value = raw || backupJson(); q('#s-copy').onclick = () => { const t = q('#s-out'); (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(() => { q('#s-copy').textContent = '복사했어요'; }, () => { t.focus(); t.select(); toast('글을 길게 눌러 복사해 주세요'); }); }; };
  if (q('#s-kept')) q('#s-kept').onclick = () => copyBox('읽지 못해 따로 보관한 원본이에요.', [...kept().map(k => localStorage.getItem(k)), ...(real.unread ? [JSON.stringify(real.unread)] : [])].join('\n'));
  const dl = use('downloads');
  q('#s-save').onclick = async () => {
    if (SOLO) {
      saveFile(d); return;
    }
    const x = await Promise.race([dl, new Promise(r => setTimeout(r, 4000))]); if (!x) return copyBox('여기서는 파일로 저장할 수 없어요.');
    try { await x.save({ filename: `운동기록-${today()}.json`, data: backupJson() }); } catch (e) { if (e?.code !== 'declined') copyBox('파일로 저장하지 못했어요.'); }
  };
  q('#s-load').onclick = () => {
    if (demo) { toast('예시에서 나간 뒤에 불러와 주세요'); return; }
    io.innerHTML = `<button class="btn line" id="s-pick">파일 고르기</button><textarea id="s-in" aria-label="백업 글" placeholder="또는 복사해 둔 백업 글을 여기에 붙여 넣어요"></textarea><button class="btn line" id="s-go">붙여 넣은 글 불러오기</button><p id="s-err" role="status" style="margin-top:10px;font-weight:700"></p>`;
    const run = t => { const m = importText(t); q('#s-err').textContent = m.msg; if (m.ok) { $$('button,textarea', io).forEach(x => x.remove()); customList(); names(); } };
    q('#s-pick').onclick = () => q('#s-file').click(); q('#s-go').onclick = () => run(q('#s-in').value);
    q('#s-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; const t = f.size > 3e7 ? '' : await f.text(); e.target.value = ''; run(t); };
  };
  const customList = () => { const b = q('#s-custom'); if (!b) return; const mine = S.custom.filter(e => !e.hidden); b.hidden = !mine.length; b.innerHTML = `<h3>내가 만든 운동</h3>${mine.map(e => `<div class="kv"><button class="grow" data-ce="${e.id}">${esc(e.name)}</button><button class="ic" data-cd="${e.id}" aria-label="${esc(e.name)} 지우기">${I.x}</button></div>`).join('')}`; }; customList();
  const taught = () => Object.entries(cfg().alias).filter(([, id]) => D.byId(id)), names = () => { q('#s-names').innerHTML = taught().length ? row('s-alias', '가르친 이름') : ''; }; names();
  q('#s-names').onclick = e => {
    if (!e.target.closest('#s-alias')) return; const w = sheet('가르친 이름', '<div id="al"></div>', '', { cls: 'tall', onclose: names }), box = w.querySelector('#al');
    const draw = () => { box.innerHTML = taught().map(([k, id]) => `<div class="kv"><p class="fx grow"><span><s>${esc(k)}</s>${I.to}<b>${esc(exName(id))}</b></span></p><button class="ic" data-al="${esc(k)}" aria-label="${esc(k)} 지우기" style="margin-right:-12px">${I.x}</button></div>`).join(''); }; draw();
    box.onclick = v => { const b = v.target.closest('[data-al]'); if (!b) return; pull(); const a = { ...cfg().alias }; delete a[b.dataset.al]; setCfg('alias', a); taught().length ? draw() : w.close(); };
  };
  q('#s-custom').onclick = e => {
    const a = e.target.closest('[data-ce]'), b = e.target.closest('[data-cd]'), x = S.custom.find(c => c.id === (a?.dataset.ce || b?.dataset.cd)); if (!x) return;
    if (a) return exForm(x, x.name, customList); const n = S.sets.filter(s => s.ex === x.id).length;
    const ro = S.routines.find(r => r.items.some(i => i.ex === x.id));
    if (n) return confirmSheet('목록에서 숨길까요?', `${x.name}. 적은 ${n}세트${ro ? '와 루틴은' : '는'} 그대로 남아요`, '숨기기', () => { if (!demo) pull(); S.custom = S.custom.map(c => c.id === x.id ? { ...c, hidden: true, u: bump(c) } : c); changed(); customList(); }); if (ro) return toast(`‘${ro.name}’ 루틴에 들어 있어 지울 수 없어요`); const pd = Object.keys(S.days || {}).sort().find(d => d >= today() && ownDay(d)?.items?.some(i => i.ex === x.id)); if (pd) return toast(`${mdy(pd)}에 넣어 둔 운동이라 지울 수 없어요`);
    const has = p => p?.items.some(i => i.ex === x.id);
    confirmSheet('운동을 지울까요?', x.name + (has(getPlan()) ? '. 오늘 할 운동에서도 빠져요' : ''), '지우기', () => {
      const cut = p => ({ ...p, items: p.items.filter(i => i.ex !== x.id) }); if (has(getPlan())) setPlan(cut(getPlan())); if (!demo && late.some(has)) setLate(late.map(cut).filter(p => p.items.length)); ghosts.delete(x.id); // 이름 없는 운동이 남지 않게
      S.custom = S.custom.filter(c => c.id !== x.id); S.deleted[x.id] = { u: bump(x), m: today().slice(0, 7) }; changed(); customList(); });
  };
  q('#s-pics').onclick = credits;
  q('#s-del').onclick = () => {
    if (demo) { toast('예시에서 나간 뒤에 할 수 있어요'); return; }
    q('#s-delbox').innerHTML = `<label class="fld" style="margin:16px 0 8px"><span>정말 지우려면 ‘삭제’라고 적어 주세요</span><input type="text" id="s-word" autocomplete="off"></label><p class="note">${SOLO ? '백업 파일이 없으면 다시 가져올 수 없어요.' : cfg().sync ? '온라인에 올린 기록도 함께 지워져요.' : '온라인에 올린 적이 있다면 그 기록은 남아요. 온라인 저장을 다시 켤 때 어떻게 할지 물어볼게요.'}</p><button class="btn act" id="s-delgo" disabled>${n0(real.sets.length)}세트 모두 지우기</button>`;
    q('#s-word').oninput = e => { q('#s-delgo').disabled = e.target.value.trim() !== '삭제'; };
    q('#s-delgo').onclick = () => {
      if (!canWrite) { canWrite = true; storeBad = ''; } /* 다 지우겠다고 적었으니 못 읽던 것을 지키느라 막아 두지 않아요 */ pull(); const w = SOLO || cfg().sync ? {} : { w: 1 }; [...real.sets, ...real.custom, ...real.routines].forEach(s => { real.deleted[s.id] = { u: bump(s), m: (s.date || today()).slice(0, 7), ...w }; });
      real.sets = []; real.custom = []; real.routines = []; if (real.days) real.days = Object.fromEntries(Object.entries(real.days).map(([k, v]) => [k, { u: Math.max(Date.now(), v.u + 1) }])); aheadC.clear(); setPlan(null); setLate([]); setBig(); ghosts.clear(); RT.stop(); real.batches = []; stamp('batches'); real.settings.alias = {}; stamp('alias'); changed(); d.close();
    };
    q('#s-delbox').scrollIntoView({ block: 'end' });
  };
}
// 운동 사이 쉬는 시간
const restCfg = () => { if (!cfg().rest.on) RT.stop(); cycle(); $('#s-snd')?.paint(); };
// 소리: 원판·알람 소리와 세기, 진동. 이름만 적고 설명은 두지 않아요. 알람 줄은 쉬는 시간을 잴 때만
function sndSet(box) {
  const sw = (a, on, t) => `<button class="sw" ${a} role="switch" aria-checked="${on}"><b>${t}</b><i></i></button>`;
  const vol = (k, on, t) => { const v = volOf(k); return `<label class="vol"><span>세기</span><input type="range" data-vol="${k}" min="1" max="5" step="1" value="${v}" style="--p:${(v - 1) / 4}" aria-label="${t} 세기" aria-valuetext="5단계 중 ${v}"${on ? '' : ' disabled'}></label>`; };
  box.paint = () => {
    const c = cfg(), r = c.rest;
    box.innerHTML = `<h3>소리</h3>${sw('id="s-clack"', c.clack, '원판 소리')}${vol('clackVol', c.clack, '원판 소리')}${r.on ? `${sw('data-rw="sound"', r.sound, '쉬는 시간 알람 소리')}${vol('alarmVol', r.sound, '쉬는 시간 알람')}` : ''}${sw('id="s-buzz"', c.buzz, '원판 진동')}${r.on ? sw('data-rw="vib"', r.vib, '쉬는 시간 진동') : ''}`;
  }; box.paint();
  const plate = () => CL.load().then(() => CL.hit(60));
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const k = b.dataset.rw, at = k ? `[data-rw=${k}]` : `#${b.id}`;
    if (k) { setCfg('rest', { ...cfg().rest, [k]: !cfg().rest[k] }); cycle(); } else setCfg(b.id.slice(2), !cfg()[b.id.slice(2)]);
    box.paint(); box.querySelector(at).focus({ preventScroll: true });
    if (k) { if (cfg().rest[k]) RT.try(k); } else if (b.id === 's-buzz') buzz(18); else if (cfg().clack) plate();
  };
  /* 세기를 옮기면 그 크기로 한 번 들려줘요. 빨리 밀어도 소리가 뭉치지 않게 */
  let last = 0, t = 0;
  box.oninput = e => {
    const i = e.target, k = i.dataset.vol, v = +i.value; if (!k || v === volOf(k)) return; setCfg(k, v); i.style.setProperty('--p', (v - 1) / 4); i.setAttribute('aria-valuetext', `5단계 중 ${v}`);
    clearTimeout(t); t = setTimeout(() => { last = performance.now(); if (k === 'clackVol') plate(); else RT.try('sound'); }, Math.max(0, last + 180 - performance.now()));
  };
}
function restSet(box) {
  const set = o => { setCfg('rest', { ...cfg().rest, ...o }); restCfg(); draw(); };
  const clock = (k, v, name, x) => `<div class="kv${k ? ' own' : ''}"><b>${esc(name)}</b><div class="stp"><button type="button" data-rs="${esc(k)}" data-d="-15" aria-label="${esc(name)} 15초 줄이기"${v <= 30 ? ' disabled' : ''}>${I.minus}</button><p class="nu">${mmss(v)}</p><button type="button" data-rs="${esc(k)}" data-d="15" aria-label="${esc(name)} 15초 늘리기"${v >= 300 ? ' disabled' : ''}>${I.plus}</button></div>${k ? `<button class="ic" data-rx="${esc(k)}" aria-label="${esc(name)} 빼기" style="margin-right:-12px">${I.x}</button>` : ''}</div>`;
  const sw = (k, on, t, n) => `<button class="sw" data-rw="${k}" role="switch" aria-checked="${on}"><b>${t}${n ? `<em>${n}</em>` : ''}</b><i></i></button>`;
  const draw = () => {
    const r = cfg().rest, own = Object.keys(r.ex).filter(x => D.byId(x)), was = box.querySelector('details')?.open;
    box.innerHTML = `<h3>쉬는 시간</h3>${sw('on', r.on, '쉬는 시간 재기')}` + (!r.on ? '' : `${sw('go', r.go, '세트 끝을 누르면 바로 쉬기')}${clock('', r.sec, '한 번에')}<details${was ? ' open' : ''}><summary>알림과 운동별 시간${I.dn}</summary>${own.map(x => clock(x, r.ex[x], exName(x))).join('')}<button class="go" data-radd><span>운동마다 다르게</span>${I.plus}</button>${navigator.wakeLock ? sw('awake', r.awake, '쉬는 동안 화면 켜 두기') : ''}${RT.able ? `${sw('note', r.note && Notification.permission === 'granted', '다른 앱을 볼 때 알림', Notification.permission === 'denied' ? '지금은 Chrome에서 막혀 있어요' : '휴대폰 알림으로 알려요')}${Notification.permission === 'denied' ? '<p class="note" id="note-how">홈 화면의 앱 아이콘(없으면 Chrome 아이콘)을 꾹 누르고 ⓘ → 알림에서 켜 주세요. 그래도 막혀 있으면 Chrome 메뉴(⋮) → 설정 → 사이트 설정 → 알림에서 이 사이트를 허용해 주세요.</p>' : ''}${sw('keep', r.keep, '화면이 꺼져도 울리기', '쉬는 동안 아주 조용한 소리를 틀어요. 듣던 음악이 멈출 수 있어요')}` : ''}<p class="note">화면을 끄거나 다른 앱을 오래 보면 휴대폰이 앱을 멈춰서, 늦게 울리거나 안 울릴 수 있어요. 가장 확실한 건 화면을 켜 두는 거예요.</p></details>`);
  }; draw();
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset, r = cfg().rest;
    if (q.rw === 'note' && !(r.note && Notification.permission === 'granted')) askNote().then(() => { if (!box.isConnected) return; draw(); box.querySelector('[data-rw=note]')?.focus(); });
    else if (q.rw) { set({ [q.rw]: !r[q.rw] }); box.querySelector(`[data-rw=${q.rw}]`)?.focus(); }
    else if ('rs' in q) { const v = Math.max(30, Math.min(300, (q.rs ? r.ex[q.rs] : r.sec) + +q.d)); set(q.rs ? { ex: { ...r.ex, [q.rs]: v } } : { sec: v }); }
    else if (q.rx) { const x = { ...r.ex }; delete x[q.rx]; set({ ex: x }); }
    else if ('radd' in q) picker('어떤 운동을 다르게 쉴까요?', id => set({ ex: { ...cfg().rest.ex, [id]: cfg().rest.ex[id] || Math.min(300, cfg().rest.sec + 30) } }));
  };
}
/* 백업 불러오기의 저장: 다 모은 것을 한 번에 쓰고, 정말 그대로 들어갔는지 읽어 봐요. 하나라도 안 들어갔으면 쓰기 전으로 모두 되돌려요 */
function allOrNone(fn) {
  pull(); const keys = [KEY, PLAN, LATE], get = k => { try { return localStorage.getItem(k); } catch { return null; } }, raw0 = keys.map(get), bad0 = storeBad, last0 = lastRaw;
  const real0 = { ...real, settings: { ...real.settings }, st: { ...real.st }, deleted: { ...real.deleted } }, plan0 = structuredClone(plan), late0 = structuredClone(late); let ok = false;
  holding = true; try { fn(); ok = true; } catch (e) { console.error(e); } finally { holding = false; }
  if (ok) { ok = persist(); if (ok) { setPlan(plan); setLate(late); ok = get(KEY) === JSON.stringify(real) && get(PLAN) === (plan ? JSON.stringify(plan) : null) && get(LATE) === (late.length ? JSON.stringify(late) : null); } }
  if (ok) return true;
  real = S = real0; plan = plan0; late = late0; lastRaw = last0; storeBad = bad0; aheadC.clear(); useCustom(real.custom);
  for (let n = 0; n < 2; n++) keys.forEach((k, i) => { /* 두 번: 뒤의 것이 줄어야 앞의 것이 들어갈 때도 있어요 */ try { if (get(k) !== raw0[i]) raw0[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, raw0[i]); } catch { } }); paintBanner(); return false;
}
function importText(t) {
  let o; try { o = JSON.parse(String(t).trim()); } catch { return { msg: '백업 글이 아니에요. 처음부터 끝까지 복사했는지 봐 주세요.' }; }
  if (!o || o.v !== 1 || !Array.isArray(o.sets)) return { msg: '이 앱의 백업이 아니에요. 아무것도 바꾸지 않았어요.' };
  const sets = o.sets.map(cleanSet).filter(Boolean), custom = (Array.isArray(o.custom) ? o.custom : []).map(cleanEx).filter(Boolean), routines = (Array.isArray(o.routines) ? o.routines : []).map(cleanRoutine).filter(Boolean), newR = routines.filter(r => !real.routines.some(x => x.id === r.id)).length, bad = o.sets.length - sets.length, have = new Set(real.sets.map(s => s.id));
  // 직접 불러온 것이니, 온라인을 포함해 전에 남은 '지운 표시'보다 우선해요(r). 고친 내용은 더 나중 것이 그대로 이겨요
  const live = f => f.map(x => ({ ...x, r: Math.max(Date.now(), (real.deleted[x.id]?.u || 0) + 1) }));
  let order = null, rested = false; const more = {}, stored = allOrNone(() => {
  // 백업할 때 보이던 오늘 운동의 차례 (옛 백업에는 없어요)
  // 예정은 예정으로 되돌려요. 그날 것이 이미 있으면 내 것을 그대로 둬요
  for (const p of (Array.isArray(o.planned) ? o.planned : []).map(cleanPlan).filter(Boolean)) if (p.items.length && p.date >= shift(today(), -KEEPD)) { if (p.date === today()) { if (!plan || plan.items.every(i => i.sets.every(isMirror))) { order = o.planned.find(q => q?.date === p.date)?.order; setPlan({ ...p, items: [...p.items, ...(plan?.items || []).filter(i => !p.items.some(q => q.ex === i.ex))] }); } } else if (p.date < today() && !late.some(q => q.date === p.date)) setLate([...late, p].sort((a, b) => a.date < b.date ? -1 : 1)); }
  for (const [d, v] of Object.entries(cleanDays(o.days) || {})) if ((v.off || v.items) && d >= today() && !(real.days?.[d]?.off || real.days?.[d]?.items)) real.days = { ...real.days, [d]: { ...v, u: Math.max(Date.now(), (real.days?.[d]?.u || 0) + 1) } }; // 앞날 짜 둔 것. 여기 있는 것이 먼저예요
  pull(); merge(real, { sets: live(sets), custom: live(custom), routines: live(routines), deleted: {} }); if (Array.isArray(order) && plan && !demo) setPlan(settle(plan, order)); if (!cfg().body && num(o.settings?.body, 20, 400)) setCfg('body', o.settings.body);
  if (!real.st.rest && o.settings?.rest) { setCfg('rest', cleanRest(o.settings.rest)); rested = true; } if (!real.st.lastw && typeof o.settings?.lastw === 'boolean') setCfg('lastw', o.settings.lastw);
  if (!real.st.band && o.settings?.band) { setCfg('band', window.GYM_BAND.ok(o.settings.band)); }
  if (!real.st.look && Object.keys(cleanLook(o.settings?.look)).length) setCfg('look', cleanLook(o.settings.look));
  for (const k of ['clackVol', 'alarmVol']) if (!real.st[k] && num(o.settings?.[k], 1, 5)) setCfg(k, Math.round(o.settings[k]));
  // 배운 운동 이름: 아는 운동만 받고, 이 휴대폰에서 고른 것은 그대로 둬요
  useCustom(real.custom); const al = o.settings?.alias, mine = cfg().alias;
  if (al && typeof al === 'object' && !Array.isArray(al)) for (const [k, v] of Object.entries(al).slice(0, 1000)) { const n = norm(k); if (n && n.length <= 60 && typeof v === 'string' && !Object.hasOwn(mine, n) && D.byId(v) && !D.byId(v).hidden) more[n] = v; }
  if (Object.keys(more).length) setCfg('alias', { ...more, ...mine });
  if (SOLO) setCfg('nag', Date.now());
  }); if (!stored) return { msg: '휴대폰에 저장할 자리가 모자라 넣지 못했어요. 지금 기록은 그대로예요.' };
  const add = sets.filter(s => !have.has(s.id)).length; if (rested) restCfg(); paintBand(); changed();
  return { ok: true, msg: `${n0(add)}세트를 새로 넣었어요.${sets.length - add ? ` ${n0(sets.length - add)}세트는 이미 있었어요.` : ''}${bad ? ` ${n0(bad)}세트는 읽지 못해 뺐어요.` : ''}${newR ? ` 루틴도 ${newR}개 넣었어요.` : ''}` };
}

// ── 예시 데이터: 메모리에만 있고 저장·백업·온라인 어디에도 가지 않아요
function sample() { // 넉 달. 무게가 조금씩 늘고, 두 부위를 함께 한 날과 가벼운 날이 섞여 있어요
  const X = { bench: ['bench_press', 60, 77.5, 2.5, 9, 4], incl: ['incline_db_press', 16, 22, 2, 10, 3], fly: ['cable_fly', 10, 15, 2.5, 12, 3], ohp: ['overhead_press', 40, 40, 2.5, 8, 3], lat: ['lateral_raise', 7, 9, 1, 14, 3], push: ['cable_pushdown', 20, 30, 2.5, 12, 3], curl: ['barbell_curl', 20, 27.5, 2.5, 10, 3], pd: ['lat_pulldown', 45, 57.5, 2.5, 10, 4], row: ['barbell_row', 45, 60, 2.5, 9, 4], pull: ['pullup', 5, 9, 1, 0, 3], sq: ['squat', 75, 95, 2.5, 8, 4], dl: ['deadlift', 110, 95, 5, 5, 3], lc: ['leg_curl', 30, 40, 2.5, 12, 3], lp: ['leg_press', 120, 160, 10, 10, 3], calf: ['standing_calf_raise', 50, 65, 5, 14, 3], plank: ['plank', 40, 75, 5, 0, 2] }; // [운동, 처음, 끝, 단위, 횟수, 세트]
  const G = { C: 'bench incl fly', c: 'bench fly', P: 'bench incl fly push', S: 'ohp lat push curl', s: 'lat curl', B: 'pd row pull', b: 'pd pull', D: 'dl pd row curl', L: 'sq lp lc calf', l: 'sq lc', X: 'bench incl sq lp lc', x: 'bench sq lc', Z: 'dl sq lp lc plank' };
  const days = 'c.b.l..C.B.l..C.B.L.sP.b.x..C.D..S.c.B.L..P.B.X..C..D.S.P.B.L..s.b....C.D.L.SP.B.X..C.BS.Z.c.B..l.P.D.L.SC.B.X..P.BsL.ZP', out = [], end = today(), N = days.length - 1; let n = 0;
  [...days].forEach((c, i) => {
    if (c === '.') return; const date = shift(end, i - N), t = i / N, t0 = i === N ? Math.max(at(date).setHours(0, 0, 1), Date.now() - 36e5) : at(date).setHours(19); let m = 0; n++;
    G[c].split(' ').forEach((key, j) => {
      const [ex, a, b, step, reps, sets] = X[key], v = Math.round((a + (b - a) * t) / step) * step, off = (n * 7 + j * 3) % 5;
      for (let s = 0; s < sets; s++) { const ts = t0 + m++ * 15e4; out.push({ id: 'x_' + out.length, ts, date, ex, kg: key === 'plank' || key === 'pull' ? 0 : v, reps: key === 'plank' ? null : key === 'pull' ? Math.max(2, v - s) : reps + (off === 0 ? 1 : off === 3 ? -1 : 0) - (s > 1 ? 1 : 0), sec: key === 'plank' ? v - s * 5 : null, u: ts }); }
    });
  });
  const ro = (id, name, k) => ({ id, name, u: 1, items: k.split(' ').map(q => { const [ex, , b, , reps, sets] = X[q]; return { ex, sets: Array.from({ length: sets }, () => ({ kg: q === 'plank' || q === 'pull' ? 0 : b, reps: q === 'plank' ? null : reps || 8, sec: q === 'plank' ? 60 : null })) }; }) });
  return { ...blank(), sets: out, routines: [ro('r_x1', '가슴 하는 날', 'bench incl fly push'), ro('r_x2', '등 하는 날', 'pd row pull curl'), ro('r_x3', '하체 하는 날', 'sq lp lc calf plank')] };
}
function setDemo(on) {
  ghosts.clear();
  rollover(); if (on === demo) return; mic.drop(); hideToast();
  if (on) { saveDraft(); typed0 = ''; demo = true; S = sample(); planDemo = null; draft.value = ''; } else { demo = false; S = real; draft.value = draftMem; byHand = true; }
  hopT = clearTimeout(hopT); focusDemo = {}; useCustom(S.custom); RT.stop(); stack.length = 0; ym = today().slice(0, 7); sel = null; gAt = null; day = today(); dayFresh = true; closeType(); paintBanner(); render(); $$('.scroller').forEach(e => { e.scrollTop = 0; }); if (!on) cloud.wake(); watch();
}

// ── 혼자 쓰는 웹사이트(SOLO)일 때: 설치, 오프라인, 백업 알림
const solo = (() => {
  if (!SOLO) return { saved() { }, notice: () => null };
  let reg = null, wait = null, going = false, asked = false, left = false;
  const installed = () => matchMedia('(display-mode: standalone)').matches;
  const offer = w => { if (!w || !navigator.serviceWorker.controller) return; wait = w; notice(); };
  const leave = () => { if (!left) { left = true; saveDraft(); location.reload(); } }; // 한 번만
  /* 새 버전으로 바꾸기. 바꾸는 동안 이 화면은 sw.js에 말을 걸지 않아요: 말을 들은 앞 버전은 30초쯤 더 버텨요. 다른 창이 이미 바꿨으면 새로 열기만 해요 */
  async function swap() {
    if (going) return; saveDraft(); going = true; RT.quiet(true); notice(); let told = null;
    for (let i = 0; i < 400; i++) {
      const w = reg?.waiting || wait; if (!reg?.waiting && ['activating', 'activated', 'redundant'].includes(w.state)) return leave();
      if (w !== told) { told = w; w.postMessage('go'); } await new Promise(f => setTimeout(f, 250));
    }
    going = false; RT.quiet(false); notice(); // 100초가 지나도 안 되면 다시 누를 수 있게
  }
  if ('serviceWorker' in navigator && isSecureContext && top === self) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
      reg = r; offer(r.waiting);
      const coming = () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); }; coming(); r.addEventListener('updatefound', coming);
    }).catch(e => console.warn('오프라인 준비 실패', e));
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (going) leave(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg?.update().catch(() => { }); });
  }
  addEventListener('gym-install', () => { const b = $('#s-inst'); if (b) b.hidden = !window.GYM_INSTALL; });
  const DAY = 864e5;
  return {
    installed,
    saved() { if (asked || !real.sets.length) return; asked = true; navigator.storage?.persist?.().catch(() => { }); }, // 브라우저가 기록을 함부로 치우지 않게 부탁해요
    async install() { const e = window.GYM_INSTALL; if (!e) return; window.GYM_INSTALL = null; e.prompt(); await e.userChoice; $('#s-inst')?.toggleAttribute('hidden', true); },
    notice() { // 한 줄로, 가장 중요한 것 하나만
      if (going) return { t: '새 버전으로 바꾸고 있어요.' };
      if (wait && canWrite && storeBad !== FULL) return { t: '새 버전이 나왔어요.', b: '바꾸기', go: swap };
      if (noteAsk() && day === today() && openSlots(getPlan()).length && askDays()) return { t: '다른 앱을 볼 때도 쉬기가 끝나면 알릴까요?', b: '켜기', go: askNote, x() { try { localStorage.setItem(NOTEOFF, '1'); } catch { } notice(); } };
      if (day !== today() || openSlots(getPlan()).length || ['run', 'hold', 'over'].includes(RT.view()?.phase)) return null; if (lateSeen === today() || jot(LATEDAY) === today()) return null; // 백업 말은 운동하는 중에도, 어제 남은 것을 물은 날에도 안 해요
      const base = Math.max(cfg().backup || 0, cfg().nag || 0), fresh = real.sets.filter(s => s.u > base); if (!fresh.length) return null;
      const from = base || Math.min(...fresh.map(s => s.u)); if (fresh.length < 30 && Date.now() - from < 14 * DAY) return null;
      return { t: '기록 백업하기', line: () => pair('기록 백업하기', '휴대폰을 잃어버려도 기록이 남게 파일로 저장해요.', '파일로 저장', '나중에', saveFile, () => { setCfg('nag', Date.now()); notice(); }) };
    }
  };
})();
let noticeAt = -1e9;
function notice() {
  const n = demo || !$('#late').hidden ? null : solo.notice(), p = $('#notice'); /* 줄은 언제나 하나만 */ if (n && (p.hidden || p.firstChild?.textContent !== n.t)) noticeAt = performance.now(); p.hidden = !n; if (!n) { p.innerHTML = ''; return; }
  if (n.line) { p.innerHTML = oneLine(n.t); p.firstChild.onclick = n.line; return; }
  p.innerHTML = `<span>${esc(n.t)}</span>${n.b ? `<button class="link"${n.go === askNote ? ' data-ask' : ''}>${esc(n.b)}</button>` : ''}${n.x ? `<button class="ic" aria-label="알림 닫기">${I.x}</button>` : ''}`;
  if (n.b) p.children[1].onclick = n.go; if (n.x) p.children[2].onclick = n.x;
}

// ── 연결
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rk],[data-act],[data-tab],[data-set],[data-slot],[data-plan],[data-all],[data-big],[data-fold],[data-eg],[data-go],[data-put]'); if (!b) return foldTap(e); if (b.closest('dialog')) return; const q = b.dataset; if (q.set || q.slot) return tapPlate(b, e);
  if (q.rk) { setRange({ key: q.rk }); reRange(); } else if (q.tab) show(q.tab); else if (q.go) { if (tab !== 'log') show('log'); go(q.go); }
  else if (q.put) { const r = S.routines.find(r => r.id === q.put); if (r && !early) putRoutine(day, r); }
  else if (q.plan) { if (!e.detail || !early) slotSheet(+q.plan); }
  else if (q.all) { if (!e.detail || !early) allSheet(q.all); }
  else if (q.big) { if (!e.detail || strayed < 10 && !early) openBig(q.big, false, false, !e.detail); } // 넘기다 스친 것은 누른 게 아니에요
  else if (q.fold) { if (!e.detail || strayed < 10 && !early && performance.now() - downAt < HOLD) openBig(q.fold, false, true, !e.detail); }
  else if (q.eg) { setDraft(q.eg); write(); }
  else ({ settings, period, routines, key: calKey, 'plan-off': planOff, manual: finder, 'demo-on': () => setDemo(true), 'demo-off': () => setDemo(false), seen: () => { try { localStorage.setItem('gym.seen', unseen()); } catch { } paintBanner(); } })[q.act]?.();
});
/* 길게 눌러 연 창이 손을 떼는 순간 닫히거나, 화면이 바뀐 뒤 같은 자리를 두 번 누른 것이 다른 단추로 가지 않게 */
/* 큰 운동의 빈 곳을 톡 눌러 접기. 이름·무게 줄, 원판과 그 둘레, 얹어 둔 손가락, 스친 손가락, 둘째 손가락, 멈추려고 짚은 손가락은 아니에요 */
let rolling = false, rollAt = -1e9, pairAt = -1e9; box.addEventListener('scroll', () => { rollAt = performance.now(); }, { passive: true });
addEventListener('pointerdown', e => { rolling = performance.now() - rollAt < 120; if (!e.isPrimary) pairAt = performance.now(); }, true);
function foldTap(e) {
  const el = e.target.closest?.('#day .ex.big'), now = performance.now(); if (!el || !e.detail || early || rolling || strayed >= 10 || now - downAt > 350 || now - pairAt < 600 || e.target.closest('header,.st') || $('#app').matches('.up')) return;
  const x = e.clientX, y = e.clientY, by = 12; for (const b of $$('.sts', el)) { const v = b.getBoundingClientRect(); if (y > v.top - by && y < v.bottom + by && $$('.st', b).some(q => { const r = q.getBoundingClientRect(); return x > r.left - by && x < r.right + by; })) return; }
  openBig(el.dataset.ex, false, true);
}
let eatUp = false, lastTap = { t: -1e9, x: 0, y: 0, k: '' };
let downAt = 0, downP = null; const pressAt = e => e.detail && performance.now() - downAt < 5000 ? downAt : performance.now(); /* 손가락이 닿은 때. 닿은 적 없이 온 누름(화면 읽기 등)은 지금 */ addEventListener('pointerdown', e => { eatUp = false; downAt = performance.now(); downP = e; }, true);
let strayed = 0; addEventListener('pointerdown', () => { strayed = 0; }, true); ['pointermove', 'pointerup'].forEach(t => addEventListener(t, e => { if (downP && e.pointerId === downP.pointerId) strayed = Math.max(strayed, Math.hypot(e.clientX - downP.clientX, e.clientY - downP.clientY)); }, true));
/* 알림 허락 창으로 가는 단추는 그 단추를 짧게 톡 눌렀을 때만. 얹어 둔 엄지, 길게 누르기, 근처를 누른 것, 방금 나타난 줄은 아니에요 */
const ASK = '#notice [data-ask],[data-rw=note]', inside = (r, p) => p && p.clientX >= r.left && p.clientX <= r.right && p.clientY >= r.top && p.clientY <= r.bottom, // Chrome은 근처를 눌러도 단추로 쳐 줘서 진짜 닿은 곳을 봐요
  realTap = b => performance.now() - downAt <= HOLD && inside(b.getBoundingClientRect(), downP) && performance.now() - noticeAt > 400;
addEventListener('click', e => {
  const stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  if (eatUp) { eatUp = false; return stop(); }
  if (e.detail && performance.now() - downAt > HOLD && e.target.closest?.('[data-act=plan-off]')) return stop(); // 얹어 둔 손가락이 여러 세트를 한꺼번에 바꾸지 않게
  const ask = e.target.closest?.(ASK); if (ask && (!e.isTrusted || e.detail && !realTap(ask))) return stop();
  if (!e.detail) return; // 키보드
  const b = e.target.closest?.('button,summary,input,textarea,a'), k = b ? b.dataset.key || b.id + JSON.stringify(b.dataset) : '', /* 원판은 했든 안 했든 같은 것 */ now = performance.now(), twice = now - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24;
  if (twice && k !== lastTap.k) return stop();
  lastTap = { t: now, x: e.clientX, y: e.clientY, k };
}, true);
addEventListener('input', () => { lastTap.t = -1e9; }, true); // 사이에 글을 적었으면 두 번 누른 게 아니에요
holdable($('#day'), t => { const x = t.closest('.ex'); return !x || t.closest('.st,header') || x.classList.contains('min') ? null : { el: x, run: () => askWipe(x.dataset.ex) }; }); // 원판, 한 줄, 이름 줄은 bars가 맡아요
holdable($('.top.log h1'), () => countOf(day).all ? { el: $('.top.log h1'), run: () => askWipe() } : null);
$('#d-now').onclick = () => go(today());
$('#d-pick').onclick = () => {
  const k = K(), t = today(); let m = day.slice(0, 7);
  const d0 = day, had = countOf(d0), d = sheet('어느 날을 볼까요?', '<div id="dp"></div>', (day === t ? '<button class="btn line grow" id="dp-n">내일로 가기</button>' : '<button class="btn line grow" id="dp-t">오늘로 가기</button>') + (had.n ? `<button class="quiet" id="dp-del">${day === t ? '오늘' : md(day)} 기록 지우기</button>` : '')), box = d.querySelector('#dp'); d.classList.add('tall');
  const draw = () => { const { lead, n } = monthOf(m); box.innerHTML = `<div class="mo"><button class="ic" data-m="-1" aria-label="이전 달">${I.prev}</button><h2>${mTitle(m)}</h2><button class="ic" data-m="1" aria-label="다음 달"${m >= lastYm() ? ' disabled' : ''}>${I.next}</button></div><div class="wk" aria-hidden="true">${[...WD].map(x => `<span>${x}</span>`).join('')}</div><div class="gr">${'<span></span>'.repeat(lead)}${Array.from({ length: n }, (_, i) => dayCell(k, `${m}-${pad(i + 1)}`, i + 1)).join('')}</div>`; };
  draw(); box.onclick = e => { const b = e.target.closest('button'); if (!b) return; const q = b.dataset, x = q.day || q.off; if (x) { d.close(); go(x); } else if (q.m) { m = iso(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + +q.m, 1, 12)).slice(0, 7); draw(); } };
  const del = d.querySelector('#dp-del'); if (del) sure(del, () => { d.close(); wipe(d0); }, ` (${had.text})`);
  const b = d.querySelector('#dp-t'); if (b) b.onclick = () => { d.close(); go(t); }; const n = d.querySelector('#dp-n'); if (n) n.onclick = () => { d.close(); go(shift(today(), 1)); };
};
addEventListener('storage', e => { // 다른 탭이 저장했을 때
  if (e.key === GOING) { loadGoing(); return rollover(); }
  if (e.key === PLAN || e.key === LATE) { loadPlan(); if (!demo && tab === 'log') renderDay(); return; }
  if (e.key !== KEY || !e.newValue || e.newValue === lastRaw) return; pull(); if (!demo) { useCustom(real.custom); render(); }
  $('#s-quick')?.setAttribute('aria-checked', cfg().quick); const b = $('#s-body'); if (b && b !== document.activeElement) b.value = cfg().body ?? ''; cloud.apply(); restCfg();
});
addEventListener('online', () => cloud.wake());
setInterval(() => { if (document.hidden) return; rollover(); cycle(); cloud.wake(6e4); }, 2e4);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { awayAt = Date.now(); b3?.pause(); return; } if (needRig()) b3?.resume();
  const was = born, far = awayAt && Date.now() - awayAt > 36e5; rollover(); cloud.wake(); cycle(); // 하루가 바뀌어 다시 열면 보던 지난 날이 아니라 오늘
  if (far && born !== was && !$('dialog[open]')) { stack.length = 0; if (tab !== 'log') show('log'); go(today()); }
});
addEventListener('hashchange', () => show({ '#graph': 'graph', '#body': 'body' }[location.hash] || 'log'));

function start(hot) {
  load(); loadGoing(); day = born = today(); ym = day.slice(0, 7); loadPlan(); loadBig(); retire(); const h = hot && typeof hot === 'object' ? hot : {};
  if (h.data) try { mergeStore(real, parseStore(h.data).r); } catch { } paintBand();
  let dr = '', dat = ''; try { dr = localStorage.getItem(DRAFT) || ''; dat = localStorage.getItem(DRAFTAT) || ''; if (dr && !okDate(dat)) localStorage.setItem(DRAFTAT, dat = today()); if (dr && dat < today()) { dr = ''; localStorage.removeItem(DRAFT); localStorage.removeItem(DRAFTAT); } } catch { } byHand = true; draft.value = draftMem = typeof h.draft === 'string' && h.draft ? h.draft : dr;
  if (okDate(h.day) && h.day <= today()) day = h.day;
  useCustom(S.custom); paintBanner(); RT.init({ cfg: () => cfg().rest, vol: () => volOf('alarmVol'), paint: paintRest, label: restLabel, open: () => { document.querySelectorAll('dialog[open]').length || (show('log'), go(today())); } }); CL.init(() => cfg().clack, () => volOf('clackVol')); show(h.tab || { '#graph': 'graph', '#body': 'body' }[location.hash] || 'log'); smP = -1e9; /* 처음 그린 것은 바뀐 게 아니에요 */ paintDock(); cloud.run(); if (location.hash === '#3d') exSheet('incline_bench_press'); // 휴대폰의 3D 상태 보기 (motion.js)
}
try { window.claude?.hot?.snapshot?.(() => ({ tab, day, draft: demo ? draftMem : [typed0, draft.value].filter(Boolean).join('\n'), data: canWrite ? null : JSON.stringify(real) })); } catch { }
SN.init({ day: $('#day'), box, buzz }); window.__gym = { mic, merge, cloud, get day() { return day; }, get S() { return S; }, get real() { return real; }, get b3() { return b3; }, get gb() { return gb; }, get mo() { return exOpen?.mo; }, get fd() { return fd; }, get grow() { return { t: gT, L: gL(), run: !!(gRun || gEase), sel, days: gDays, show: growAt, pick, part: gPart, all: gAll }; }, get plan() { return getPlan(); }, get late() { return late; }, planOn, enter, get guard() { return Math.max(0, Math.max(goP, smP) + TWICE - performance.now()); }, backup: backupJson, get K() { return K(); }, get stack() { return stack; } }; // 시험용
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
})();
