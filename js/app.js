/* 운동 기록 화면. GymData / GymParser / GymStats / GymCalc / GymTimer / Body3D 를 엮어요.
   저장: 휴대폰(localStorage 'gym.v1')에 먼저, 이어서 온라인 사본(data/users/<id>, 한 달에 문서 하나). */
(() => {
'use strict';
const D = window.GymData, P = window.GymParser, T = window.GymStats, C = window.GymCalc, A = window.GymArt, RT = window.GymTimer;
const $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SOLO = window.GYM_SOLO === true; // Claude 없이 혼자 쓰는 웹사이트
const KEY = 'gym.v1', DRAFT = 'gym.draft', PLAN = 'gym.plan', THREE_SRC = 'vendor/three.min.js';
const LV = ['없음', '적음', '보통', '충분', '많음'], WD = '일월화수목금토';
const DEF = { quick: false, body: null, sync: true, backup: 0, nag: 0, range: { key: '1m', from: '', to: '' }, alias: {}, rest: { on: true, sec: 90, ex: {}, sound: true, vib: true, awake: true }, lastw: true };
const ico = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = { x: ico('<path d="M5 5l14 14M19 5L5 19"/>'), plus: ico('<path d="M12 5v14M5 12h14"/>'), minus: ico('<path d="M5 12h14"/>'), info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.100"/>'), cv: '<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4l8 8-8 8"/></svg>', back: ico('<path d="M22 12H4M12 4l-8 8 8 8"/>'), prev: ico('<path d="M15 4l-8 8 8 8"/>'), next: ico('<path d="M9 4l8 8-8 8"/>'), up: ico('<path d="M12 20V5M5 12l7-7 7 7"/>'), down: ico('<path d="M12 4v15M5 12l7 7 7-7"/>'), pen: ico('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'), dn: '<svg class="dn" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 5l6 6 6-6"/></svg>' };

// ── 날짜와 숫자
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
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
  return { id: e.id, name: e.name.trim().slice(0, 40), aliases: (Array.isArray(e.aliases) ? e.aliases : []).filter(a => typeof a === 'string').slice(0, 20).map(a => a.slice(0, 40)), group: D.GROUPS.includes(e.group) ? e.group : D.GROUPS[0], muscles, type: ['weight', 'bodyweight', 'time'].includes(e.type) ? e.type : 'weight', bw: num(e.bw, 0, 1) ? e.bw : 0, u: num(e.u, 0, 1e14) ? e.u : 0, ...(num(e.r, 1, 1e14) && { r: e.r }), ...(e.hidden === true && { hidden: true }) };
}
function cleanDel(d) {
  const o = {};
  if (d && typeof d === 'object') for (const k of Object.keys(d)) {
    const v = d[k]; if (/^[\w-]{1,64}$/.test(k) && v && num(v.u, 0, 1e14)) o[k] = { u: v.u, m: /^\d{4}-\d\d$/.test(v.m) ? v.m : today().slice(0, 7), ...(v.w === 1 && { w: 1 }) }; // w: 온라인 저장을 끈 채 전체 삭제한 것
  }
  return o;
}
/* 루틴 = {id, name, items:[{ex, sets:[{kg,reps,sec}]}], u, r?} */
function cleanRoutine(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !/^r_[\w-]{1,60}$/.test(r.id) || typeof r.name !== 'string' || !r.name.trim()) return null;
  const one = x => { const reps = num(x?.reps, 1, 999) ? Math.round(x.reps) : null, sec = num(x?.sec, 1, 86400) ? Math.round(x.sec) : null; return reps === null && sec === null ? null : { kg: num(x.kg, -500, 1000) ? x.kg : 0, reps, sec }; };
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, 40).filter(i => i && typeof i.ex === 'string' && i.ex && i.ex.length <= 64).map(i => ({ ex: i.ex, sets: (Array.isArray(i.sets) ? i.sets : []).slice(0, 30).map(one).filter(Boolean) })).filter(i => i.sets.length);
  return { id: r.id, name: r.name.trim().slice(0, 40), items, u: num(r.u, 0, 1e14) ? r.u : 0, ...(num(r.r, 1, 1e14) && { r: r.r }) };
}
function cleanRest(o) {
  const d = DEF.rest; if (!o || typeof o !== 'object') return structuredClone(d); const ex = {};
  if (o.ex && typeof o.ex === 'object') for (const [k, v] of Object.entries(o.ex).slice(0, 300)) if (k.length <= 64 && num(v, 30, 300)) ex[k] = v;
  return { on: o.on !== false, sec: num(o.sec, 30, 300) ? o.sec : d.sec, ex, sound: o.sound !== false, vib: o.vib !== false, awake: o.awake !== false };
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
    const used = f === 'custom' ? new Set([...to.sets.map(s => s.ex), ...to.routines.flatMap(r => r.items.map(i => i.ex)), ...(from.routines || []).flatMap(r => r.items.map(i => i.ex))]) : null;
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
const FIELDS = ['quick', 'body', 'sync', 'range', 'alias', 'backup', 'nag', 'rest', 'lastw'];
function parseStore(raw) {
  const o = JSON.parse(raw);
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.sets)) throw Error('format');
  const r = blank(), g = o.settings || {}, cs = Array.isArray(o.custom) ? o.custom : [], rs = Array.isArray(o.routines) ? o.routines : [];
  r.sets = o.sets.map(cleanSet).filter(Boolean); r.custom = cs.map(cleanEx).filter(Boolean); r.routines = rs.map(cleanRoutine).filter(Boolean); r.deleted = cleanDel(o.deleted);
  r.batches = (Array.isArray(o.batches) ? o.batches : []).filter(Array.isArray).slice(-20);
  Object.assign(r.settings, { quick: g.quick === true, body: num(g.body, 20, 400) ? g.body : null, sync: g.sync !== false, backup: num(g.backup, 0, 1e14) ? g.backup : 0, nag: num(g.nag, 0, 1e14) ? g.nag : 0, rest: cleanRest(g.rest), lastw: g.lastw !== false });
  if (g.range && ['1w', '1m', '3m', '1y', 'custom'].includes(g.range.key)) r.settings.range = { key: g.range.key, from: okDate(g.range.from) ? g.range.from : '', to: okDate(g.range.to) ? g.range.to : '' };
  if (g.alias && typeof g.alias === 'object') for (const k of Object.keys(g.alias)) if (typeof g.alias[k] === 'string') r.settings.alias[k] = g.alias[k];
  for (const k of [...FIELDS, 'batches']) if (num(o.st?.[k], 1, 1e14)) r.st[k] = o.st[k];
  return { r, lost: r.sets.length !== o.sets.length || r.custom.length !== cs.length || r.routines.length !== rs.length };
}
/* 다른 탭이 저장한 것까지 합쳐요. 설정은 항목마다 나중에 바꾼 쪽이 이겨요. */
function mergeStore(to, from) {
  merge(to, from);
  for (const k of [...FIELDS, 'batches']) if ((from.st[k] || 0) > (to.st[k] || 0)) { to.st[k] = from.st[k]; if (k === 'batches') to.batches = from.batches; else to.settings[k] = from.settings[k]; }
}
// 읽지 못한 원본은 같은 내용이면 하나만 보관해요
const kept = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(KEY + '.unreadable.')).sort(); } catch { return []; } };
function keepRaw(raw) { try { if (!kept().some(k => localStorage.getItem(k) === raw)) localStorage.setItem(`${KEY}.unreadable.${Date.now()}`, raw); return true; } catch { return false; } }
const unseen = () => { const k = kept().pop(); try { return k && localStorage.getItem('gym.seen') !== k ? k : ''; } catch { return ''; } };
function load() {
  let raw;
  try { raw = localStorage.getItem(KEY); } catch { canWrite = false; storeBad = '이 화면에서는 휴대폰에 저장할 수 없어요. 닫으면 기록이 사라질 수 있어요.'; return; }
  if (raw === null) return;
  try {
    const { r, lost } = parseStore(raw); real = r; S = r; lastRaw = raw;
    if (lost && !keepRaw(raw)) { canWrite = false; storeBad = '읽지 못한 기록이 있어 저장을 멈췄어요. 설정에서 백업해 주세요.'; }
  } catch {
    if (keepRaw(raw)) lastRaw = raw;
    else { canWrite = false; storeBad = '전에 저장한 기록을 읽지 못했어요. 원본을 지키려고 새로 저장하지 않아요.'; }
  }
}
const FULL = '휴대폰에 저장하지 못했어요. 저장 공간을 비우거나 설정에서 백업해 주세요.';
function pull() { // 다른 탭이 저장한 것이 있으면 먼저 합쳐요
  if (!canWrite) return; let now = null; try { now = localStorage.getItem(KEY); } catch { return; }
  if (!now || now === lastRaw) return;
  try { const p = parseStore(now); if (p.lost && !keepRaw(now)) return; mergeStore(real, p.r); } catch { if (!keepRaw(now)) return; }
  lastRaw = now;
}
function persist() { // real에는 예시 기록이 들어가지 않아요
  let ok = false;
  if (canWrite) try {
    pull(); const raw = JSON.stringify(real); if (raw !== lastRaw) { localStorage.setItem(KEY, raw); lastRaw = raw; } ok = true;
    if (storeBad === FULL) storeBad = '';
  } catch { storeBad = FULL; }
  paintBanner(); return ok;
}
const stamp = k => { real.st[k] = Math.max(Date.now(), (real.st[k] || 0) + 1); };
function setCfg(k, v) { pull(); real.settings[k] = v; stamp(k); persist(); }
const setRange = o => setCfg('range', { ...cfg().range, ...o });
/* 기록이 바뀐 뒤에는 늘 이걸 불러요. */
let kc = null; // 그래프·달력 계산. 기록이 바뀌면 새로 만들어요
const K = () => kc ||= C.make(S.sets, { body: body(), today: today() });
const useCustom = x => { D.setCustom(x); kc = null; };
function changed() { useCustom(S.custom); if (!demo) { persist(); cloud.touch(); solo.saved(); } render(); }
const cfg = () => real.settings, body = () => cfg().body || 70;
const exName = id => D.byId(id)?.name || '이름을 모르는 운동';
const setById = id => S.sets.find(s => s.id === id);
const bump = x => Math.max(Date.now(), x.u + 1, (x.r || 0) + 1);

function addSets(list, slot) { // [{ex,date,kg,reps,sec}], slot: 눌러서 채운 루틴 칸
  if (!demo) pull();
  const now = Date.now(), ids = [];
  list.forEach((x, i) => {
    const t = at(x.date), c = new Date(); t.setHours(c.getHours(), c.getMinutes(), c.getSeconds());
    const s = cleanSet({ id: rid('s_'), ts: (x.date === today() ? now : t.getTime()) + i, date: x.date, ex: x.ex, kg: x.kg || 0, reps: x.reps, sec: x.sec, u: now });
    if (s) { S.sets.push(s); ids.push(s.id); }
  });
  if (ids.length) { S.batches = [...S.batches, ids].slice(-20); if (!demo) stamp('batches'); }
  if (slot && ids.length) slot.id = ids[0]; else fillPlan(ids);
  changed(); rest(ids); return ids;
}
function removeIds(ids) {
  if (!demo) pull();
  const gone = S.sets.filter(s => ids.includes(s.id));
  gone.forEach(s => { S.deleted[s.id] = { u: bump(s), m: s.date.slice(0, 7) }; });
  S.sets = S.sets.filter(s => !ids.includes(s.id)); if (RT.has(ids)) RT.stop(); changed(); return gone;
}
function restore(list) {
  if (!demo) pull();
  list.forEach(s => {
    const u = Math.max(bump(s), (S.deleted[s.id]?.u || 0) + 1, (setById(s.id)?.u || 0) + 1);
    delete S.deleted[s.id]; S.sets = S.sets.filter(x => x.id !== s.id); S.sets.push({ ...s, u });
  });
  changed();
}
const lastBatch = () => { for (let i = S.batches.length - 1; i >= 0; i--) { const a = S.batches[i].filter(setById); if (a.length) return a; } return []; };
function lastSets(n, ex) { // 가장 나중에 적은 세트 n개
  const q = S.batches.flat().filter(i => { const s = setById(i); return s && (!ex || s.ex === ex); }); return q.slice(-n);
}
const onDate = ds => { const a = [...new Set(ds)]; return a.length > 1 ? '여러 날짜에 ' : a[0] && a[0] !== today() ? mdy(a[0]) + '에 ' : ''; };
const what = a => { const n = [...new Set(a.map(s => exName(s.ex)))]; return a.length === 1 ? `${n[0]} ${setText(a[0])}` : `${n[0]}${n.length > 1 ? ` 외 ${n.length - 1}종목` : ''} ${a.length}세트`; };
function undoLast(ids = lastBatch()) {
  if (!ids.length) { toast('지울 기록이 없어요'); return false; }
  const g = removeIds(ids); toast(`${onDate(g.map(s => s.date))}${onDate(g.map(s => s.date)) ? '적은 ' : ''}${what(g)} 기록을 지웠어요`, () => restore(g)); return true;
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
let toastT = 0;
const hideToast = () => { clearTimeout(toastT); try { $('#toast').hidePopover(); } catch { } };
function toast(msg, undo, label) { // label: '되돌리기' 말고 다른 단추
  const t = $('#toast'), b = t.lastElementChild; t.firstElementChild.textContent = msg; b.hidden = !undo; b.textContent = label || '되돌리기';
  b.onclick = () => { hideToast(); undo(); if (!label) toast('되돌렸어요'); };
  hideToast(); ($$('dialog[open]').pop() || document.body).append(t); // 창이 떠 있으면 그 안에 있어야 눌려요
  const tops = [$('#composer'), $('#rest'), $('#tabs')].map(e => e.getBoundingClientRect()).filter(c => c.height).map(c => c.top); t.style.bottom = innerHeight - Math.min(...tops, innerHeight) + 8 + 'px'; // 마이크와 쉬는 시간을 가리지 않게
  try { t.showPopover(); } catch { } toastT = setTimeout(hideToast, undo ? 8000 : 4000);
}
function paintBanner() {
  const b = $('#banner'), k = !demo && !storeBad && unseen(), m = demo ? '예시 데이터예요. 저장되지 않아요.' : storeBad || (k ? '읽지 못한 기록이 있어요. 원본은 지우지 않고 따로 보관했어요.' : '');
  b.hidden = !m; b.innerHTML = m ? `<span>${esc(m)}</span>${demo ? '<button data-act="demo-off">나가기</button>' : k ? '<button data-act="seen">확인</button>' : ''}` : '';
}
function paintSync() { $('#d-sub').textContent = cloud.label; const w = $('#sync-why'); if (w) w.textContent = `${cloud.label}. ${cloud.why}`; }

// ── 시트
function sheet(title, html, foot = '', o = {}) {
  const d = document.createElement('dialog'); d.setAttribute('aria-label', title); if (o.cls) d.className = o.cls;
  d.innerHTML = `<div class="h"><h2 tabindex="-1" autofocus>${esc(title)}</h2><button class="ic" data-x aria-label="닫기">${I.x}</button></div><div class="b">${html}</div><div class="f">${foot}</div>`;
  hideToast(); document.body.append(d); d.showModal(); d.querySelector('h2').focus({ preventScroll: true });
  d.addEventListener('close', () => { const t = $('#toast'); if (d.contains(t)) { const on = t.matches(':popover-open'); ($$('dialog[open]').pop() || document.body).append(t); if (on) try { t.showPopover(); } catch { } } d.remove(); o.onclose?.(); });
  d.addEventListener('click', e => { if (e.target.closest('[data-x]') || (e.target === d && !o.keep)) d.close(); });
  return d;
}
function confirmSheet(title, text, yes, fn) {
  const d = sheet(title, `<p>${esc(text)}</p>`, `<button class="btn line grow" data-x>그만두기</button><button class="btn ink grow" id="yes">${esc(yes)}</button>`);
  d.querySelector('#yes').onclick = () => { d.close(); fn(); };
}

// ── 세트 표기 (보조 턱걸이·딥스의 보조 무게는 음수로 저장돼요)
const assisted = (e, kg) => kg < 0 || (/^assisted_/.test(e?.id || '') && !(kg > 0));
const sign = (e, kg) => kg < 0 ? '보조 ' : e?.type === 'bodyweight' ? '+' : '';
function setText(s) {
  const e = D.byId(s.ex);
  if (s.sec != null) return `${s.kg ? kgf(s.kg) + 'kg, ' : ''}${secf(s.sec)}`;
  if (!s.kg) return `${s.reps}번`;
  return `${sign(e, s.kg)}${kgf(Math.abs(s.kg))}kg × ${s.reps}`;
}
const BAR = new Set('bench_press incline_bench_press decline_bench_press close_grip_bench squat front_squat deadlift sumo_deadlift rdl stiff_leg_deadlift rack_pull barbell_row pendlay_row overhead_press hip_thrust good_morning power_clean snatch thruster barbell_curl'.split(' '));
// 봉에 한쪽씩 끼울 원판. 20kg 봉 기준
function barText(ex, kg) {
  if (!BAR.has(ex) || !(kg >= 22.5)) return ''; let r = (kg - 20) / 2; const a = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (r >= p - 1e-9 && a.length < 12) { a.push(p); r -= p; }
  return Math.abs(r) < .01 ? `20kg 봉 한쪽에 ${a.join(' + ')}` : '';
}

// ── 기록 화면
let day = today(), tab = 'log', born = today();
const byEx = list => { const m = new Map(); [...list].sort((a, b) => a.ts - b.ts).forEach(s => m.has(s.ex) ? m.get(s.ex).push(s) : m.set(s.ex, [s])); return m; };
const EG = ['벤치프레스 60kg 10개 3세트', '스쿼트 100에 5개 5세트, 레그프레스 180에 10개 4세트', '턱걸이 10개 8개 6개, 플랭크 1분 3세트'];
// 이름을 한 번 눌러 보면 안내는 사라져요
let tipSeen = false;
const tipDone = () => { try { return tipSeen || !!localStorage.getItem('gym.tip'); } catch { return tipSeen; } };
const tipUsed = () => { tipSeen = true; try { localStorage.setItem('gym.tip', '1'); } catch { } $('#tip')?.remove(); };
const look = ex => D.byId(ex) ? `<button type="button" class="link look" data-look="${esc(ex)}">${I.info}쓰는 근육 보기</button>` : '';

/* 오늘 할 루틴(계획). 기록과 따로 두고, 하지 않은 칸은 절대 기록이 되지 않아요. 날이 바뀌면 사라져요.
   {date, name, items:[{ex, sets:[{kg,reps,sec,id}]}]}  id = 그 칸을 채운 세트 */
let plan = null, planDemo = null;
function loadPlan() {
  let o = null; try { o = JSON.parse(localStorage.getItem(PLAN)); } catch { return; }
  const r = o && okDate(o.date) && cleanRoutine({ id: 'r_plan', name: o.name, items: o.items });
  plan = r ? { date: o.date, name: r.name, items: r.items.map((it, a) => ({ ex: it.ex, sets: it.sets.map((x, b) => { const id = o.items[a]?.sets?.[b]?.id; return { ...x, id: typeof id === 'string' ? id : null }; }) })) } : null;
}
const getPlan = () => { const p = demo ? planDemo : plan; return p && p.date === today() ? p : null; };
function setPlan(p) { if (demo) { planDemo = p; return; } plan = p; try { p ? localStorage.setItem(PLAN, JSON.stringify(p)) : localStorage.removeItem(PLAN); } catch { } }
const done = x => !!(x.id && setById(x.id));
const openSlots = p => p ? p.items.flatMap((it, a) => it.sets.map((x, b) => ({ x, a, b, ex: it.ex }))).filter(o => !done(o.x)) : [];
function fillPlan(ids) { // 말하거나 적은 세트도 계획한 운동이면 그 칸을 채워요
  const p = getPlan(); if (!p) return;
  for (const id of ids) { const s = setById(id); if (s?.date !== p.date) continue; const o = openSlots(p).find(q => q.ex === s.ex); if (o) o.x.id = id; }
  setPlan(p);
}
function rest(ids) { // 오늘, 한 가지 운동을 적었을 때만 쉬는 시간을 재요 (지난 운동을 몰아 적을 때는 빼고)
  const a = ids.map(setById).filter(Boolean), r = cfg().rest, p = getPlan(); if (!r.on || !a.length || a.some(s => s.date !== today() || s.ex !== a[0].ex)) return;
  if (p && !openSlots(p).length && p.items.some(i => i.ex === a[0].ex)) { RT.stop(); return; }
  RT.start(r.ex[a[0].ex] || r.sec, ids);
}

const unit = (v, u) => `<b class="nu">${v}</b><small>${u}</small>`;
const short = s => s < 100 ? [s, '초'] : s % 60 ? [`${Math.floor(s / 60)}:${pad(s % 60)}`, ''] : [s / 60, '분'];
function kgHtml(e, kg, timed) {
  if (!kg) return e?.type === 'weight' && !timed ? unit(0, 'kg') : `<span class="bw">${timed ? '시간' : '맨몸'}</span>`;
  return (assisted(e, kg) ? '<small class="as">보조</small>' : '') + unit((e?.type === 'bodyweight' && kg > 0 && !assisted(e, kg) ? '+' : '') + kgf(Math.abs(kg)), 'kg');
}
const plateNum = x => { if (x.sec == null) return `<b class="nu">${x.reps}</b>`; const [v, u] = short(x.sec); return `<b class="nu t">${v}</b>${u && `<small>${u}</small>`}`; };
function exHtml(ex, ss, todo, next) { // ss: 한 세트, todo: 아직 안 한 루틴 칸
  const e = D.byId(ex), nm = `<h2>${esc(exName(ex))}</h2>`, rows = [];
  for (const q of [...ss.map(s => ({ s, x: s })), ...todo.map(o => ({ o, x: o.x }))]) { const l = rows[rows.length - 1]; if (l && l.kg === q.x.kg && l.t === (q.x.sec != null)) l.q.push(q); else rows.push({ kg: q.x.kg, t: q.x.sec != null, q: [q] }); }
  return `<section class="ex${todo.length ? ' todo' : ''}"><header>${e ? `<button class="exn" data-exi="${esc(ex)}" aria-label="${esc(e.name)}, 쓰는 근육 보기">${nm}<span>근육${I.cv}</span></button>` : `<div class="exn">${nm}</div>`}</header>${rows.map((r, i) => {
    const p = r.q.find(q => q.o)?.o, w = kgHtml(e, r.kg, r.t);
    return `<div class="ln">${p ? `<button class="kg" data-plan="${p.a}" aria-label="${esc(exName(ex))} ${kgf(Math.abs(r.kg))}kg, 할 세트 바꾸기">${w}</button>` : `<span class="kg">${w}</span>`}<div class="sts">${r.q.map(q => q.s
      ? `<button class="st" data-set="${q.s.id}" aria-label="${esc(setText(q.s))} 고치기">${plateNum(q.s)}</button>`
      : `<button class="st off${q.o === next ? ' next' : ''}" data-slot="${q.o.a},${q.o.b}" aria-label="${esc(setText({ ...q.x, ex }))} 했어요">${plateNum(q.x)}</button>`).join('')}${i === rows.length - 1 && !todo.length && e ? `<button class="st more" data-more="${esc(ex)}" aria-label="${esc(exName(ex))} 세트 더하기">${I.plus}</button>` : ''}</div></div>`;
  }).join('')}</section>`;
}
function renderDay() {
  const t = today(), list = S.sets.filter(s => s.date === day).sort((a, b) => a.ts - b.ts), diff = Math.round((at(t) - at(day)) / 864e5), p = day === t ? getPlan() : null, todo = openSlots(p), el = $('#day');
  $('#d-main').textContent = diff === 0 ? '오늘' : diff === 1 ? '어제' : (day.slice(0, 4) === t.slice(0, 4) ? '' : day.slice(2, 4) + '년 ') + md(day);
  $('#d-main').classList.toggle('far', diff > 1); $('#d-full').textContent = diff > 1 ? `${WD[at(day).getDay()]}요일` : `${md(day)} ${WD[at(day).getDay()]}요일`;
  $('#d-cnt').innerHTML = list.length || todo.length ? unit(list.length, todo.length ? `/${list.length + todo.length}세트` : '세트') : '';
  notice(); paintSync(); $('#d-next').disabled = day >= t;
  draft.placeholder = day === t ? '예) 벤치 60에 10개 3세트' : `${md(day)}에 한 운동을 적어요`;
  if (!list.length && !todo.length) {
    if (!S.sets.length) el.innerHTML = `<div class="empty"><div class="bar0" aria-hidden="true"></div><h2>첫 세트를 말해 보세요</h2><p>운동, 무게, 횟수면 돼요.</p><div class="eg">${EG.map(e => `<button data-eg="${esc(e)}">“${esc(e)}”</button>`).join('')}</div><button class="btn line wide" data-act="routines">${S.routines.length ? '루틴 불러오기' : '루틴 만들기'}</button><button class="btn plain wide" data-act="demo-on">예시 데이터로 둘러보기</button></div>`;
    else {
      const prev = S.sets.reduce((m, s) => s.date < day && s.date > m ? s.date : m, '');
      el.innerHTML = `<div class="empty"><div class="bar0" aria-hidden="true"></div>${diff ? '<h2>이날은 기록이 없어요</h2><button class="btn line wide" data-act="manual">골라서 적기</button>' : `<button class="btn act wide huge" data-act="routines">루틴 불러오기</button>`}${prev ? `<button class="go" data-go="${prev}"><span>지난 운동 보기<em>${mdy(prev)}, ${esc([...byEx(S.sets.filter(s => s.date === prev)).keys()].slice(0, 2).map(exName).join(', '))} 등</em></span>${I.cv}</button>` : ''}</div>`;
    }
    return;
  }
  const g = byEx(list), lastEx = list[list.length - 1]?.ex, next = todo.find(o => o.ex === lastEx) || todo[0], seen = new Set(), out = [];
  if (p) for (const it of p.items) if (!seen.has(it.ex)) { seen.add(it.ex); const q = todo.filter(o => o.ex === it.ex); if (g.has(it.ex) || q.length) out.push(exHtml(it.ex, g.get(it.ex) || [], q, next)); }
  for (const [ex, ss] of g) if (!seen.has(ex)) out.push(exHtml(ex, ss, []));
  const tip = todo.length ? (list.length ? '' : '흐린 원판은 할 세트예요. 끝낸 세트를 누르면 적혀요. 왼쪽 무게를 누르면 바꿔요.') : tipDone() ? '' : '이름을 누르면 쓰는 근육, 원판을 누르면 고치기';
  el.innerHTML = (tip ? `<p id="tip">${tip}</p>` : '') + out.join('') + `<div class="after"><button class="btn line" data-act="manual">${I.plus}운동 추가</button><button class="btn line" data-act="routines">루틴</button></div>${todo.length ? `<button class="btn plain wide" data-act="plan-off">남은 루틴 ${todo.length}세트 치우기</button>` : ''}`;
}
/* 켜 둔 채 자정이 지나면 '오늘'을 따라가요. 쓰기 직전과 20초마다 봐요. */
function rollover() { const t = today(); if (born === t) return; if (day === born) day = t; born = t; kc = null; if (plan && plan.date !== t) setPlan(null); render(); }
function go(d) { if (!okDate(d) || d > today()) return; day = d; renderDay(); $('#logscroll').scrollTop = 0; }

// 루틴 칸 누르기
let tapped = 0;
function doSlot(a, b, v) {
  rollover(); const p = getPlan(), x = p?.items[a]?.sets[b]; if (!x || done(x)) return; tapped = Date.now();
  if (v) Object.assign(x, v); const ex = p.items[a].ex, ids = addSets([{ ex, date: today(), kg: x.kg, reps: x.reps, sec: x.sec }], x); if (!ids.length) return;
  const left = openSlots(p); setPlan(p); if (!left.length) toast(`${p.name} 루틴을 다 했어요`); else toast(`${setText(setById(ids[0]))} 적었어요`, () => removeIds(ids));
  const n = $('.st.next')?.closest('.ex'), box = $('#logscroll'); if (n) { const r = n.getBoundingClientRect(), v = box.getBoundingClientRect(); if (r.bottom > v.bottom - 70 || r.top < v.top) box.scrollBy({ top: r.top - v.top - Math.max(12, (v.height - r.height) / 2), behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
}
function slotSheet(a, b) { // b가 있으면 그 세트만, 없으면 남은 세트 모두
  const p = getPlan(), it = p?.items[a]; if (!it) return; const e = D.byId(it.ex), one = b != null, left = it.sets.filter(x => !done(x)), x = one ? it.sets[b] : left[0]; if (!x || done(x)) return;
  const d = sheet(exName(it.ex), `<p class="note">${one ? '이 세트만 바꿔서 적어요.' : `남은 ${left.length}세트를 모두 바꿔요.`}</p>${steps(e, x, it.ex)}${one ? '' : `<button class="btn line wide" id="sl-off">오늘은 이 운동 빼기</button>`}`, `<button class="btn act grow" id="ok">${one ? '했어요' : `남은 ${left.length}세트 바꾸기`}</button>`);
  bindSteps(d);
  d.querySelector('#ok').onclick = () => { const v = readSteps(d, assisted(e, x.kg)); if (!v) return; d.close(); if (one) return doSlot(a, b, v); left.forEach(y => Object.assign(y, v)); setPlan(p); renderDay(); };
  if (!one) d.querySelector('#sl-off').onclick = () => { d.close(); const old = structuredClone(p); it.sets = it.sets.filter(done); setPlan(p); renderDay(); toast(`오늘 루틴에서 ${josa(exName(it.ex), '을', '를')} 뺐어요`, () => { setPlan(old); renderDay(); }); };
}
function planOff() { const p = getPlan(); if (!p) return; const old = structuredClone(p); setPlan(null); renderDay(); toast('남은 루틴을 치웠어요', () => { setPlan(old); renderDay(); }); }

// ── 루틴
const rname = r => r.name.replace(/\s*루틴$/, '');
const exs = r => r.items.map(i => exName(i.ex)).join(', ');
function setsText(ss) { // 60kg × 10번 × 3세트
  const u = new Set(ss.map(s => s.kg)), v = new Set(ss.map(s => s.sec ?? s.reps)), f = ss[0], k = [...u], lo = Math.min(...k), hi = Math.max(...k);
  return `${u.size > 1 ? `${kgf(lo)}~${kgf(hi)}kg, ` : f.kg ? `${f.kg < 0 ? '보조 ' : ''}${kgf(Math.abs(f.kg))}kg, ` : ''}${v.size === 1 ? `${f.sec != null ? secf(f.sec) : f.reps + '번'}씩 ${ss.length}세트` : ss.map(s => s.sec ?? s.reps).join(', ') + (f.sec != null ? '초' : '번')}`;
}
const freeName = n => { const has = new Set(S.routines.map(r => r.name)); let x = n, i = 2; while (has.has(x)) x = `${n} ${i++}`; return x; };
function saveRoutine(r) {
  if (!demo) pull(); const old = S.routines.find(x => x.id === r.id), x = cleanRoutine({ ...r, u: old ? bump(old) : Date.now() }); if (!x) return null;
  S.routines = old ? S.routines.map(y => y.id === x.id ? x : y) : [...S.routines, x]; changed(); return x;
}
function dropRoutine(r) {
  if (!demo) pull(); S.routines = S.routines.filter(x => x.id !== r.id); S.deleted[r.id] = { u: bump(r), m: today().slice(0, 7) }; changed();
  toast(`${rname(r)} 루틴을 지웠어요`, () => { const u = Math.max(bump(r), (S.deleted[r.id]?.u || 0) + 1); delete S.deleted[r.id]; S.routines = [...S.routines.filter(x => x.id !== r.id), { ...r, u }].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); changed(); });
  const order = [...S.routines.map(x => x.id)]; order.splice(Math.max(0, dropRoutine.at), 0, r.id);
}
function fromDay(dt) { // 그날 운동을 그대로 루틴으로
  const g = byEx(S.sets.filter(s => s.date === dt)); if (!g.size) return; const l = K().label(dt);
  const r = saveRoutine({ id: rid('r_'), name: freeName(l.length ? `${l.length > 1 ? josa(l[0], '과', '와') + ' ' + l[1] : l[0]} 하는 날` : '내 루틴'), items: [...g].map(([ex, ss]) => ({ ex, sets: ss.map(s => ({ kg: s.kg, reps: s.reps, sec: s.sec })) })) });
  if (r) toast(`‘${rname(r)}’ 루틴을 만들었어요`, () => dropQuiet(r));
}
function dropQuiet(r) { S.routines = S.routines.filter(x => x.id !== r.id); S.deleted[r.id] = { u: bump(S.routines.find(x => x.id === r.id) || r), m: today().slice(0, 7) }; changed(); }
function loadRoutine(r) {
  rollover(); const t = today(), old = structuredClone(getPlan());
  const items = r.items.filter(i => D.byId(i.ex)).map(i => {
    const l = cfg().lastw ? S.sets.filter(s => s.ex === i.ex && s.date < t).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts - b.ts) : [], ld = l.length ? l.filter(s => s.date === l[l.length - 1].date) : [];
    return { ex: i.ex, sets: i.sets.map((x, n) => ({ kg: ld.length && x.sec == null ? (ld[n] || ld[ld.length - 1]).kg : x.kg, reps: x.reps, sec: x.sec, id: null })) };
  });
  if (!items.length) { toast('이 루틴에는 운동이 없어요. 먼저 운동을 넣어 주세요'); return; }
  setPlan({ date: t, name: rname(r), items }); fillPlan(S.sets.filter(s => s.date === t).sort((a, b) => a.ts - b.ts).map(s => s.id)); // 오늘 이미 한 세트는 채워 둬요
  $$('dialog[open]').forEach(x => x.close()); if (tab !== 'log') show('log'); go(t); if (!openSlots(getPlan()).length) toast('오늘 이미 다 한 루틴이에요'); else if (old) toast(`${rname(r)} 루틴으로 바꿨어요`, () => { setPlan(old); renderDay(); });
}
/* '가슴 루틴 불러와': 이름이 하나로 정해지면 바로, 아니면 고르게 해요 */
function sayRoutine(name) {
  const k = x => norm(x).replace(/루틴|하는날|[x×]/g, ''), n = k(name || ''), a = S.routines, hit = n ? [a.filter(r => k(r.name) === n), a.filter(r => k(r.name).includes(n)), a.filter(r => k(r.name) && n.includes(k(r.name)))].find(x => x.length) || [] : a;
  if (hit.length === 1) return loadRoutine(hit[0]); routines(); if (n && !hit.length && a.length) toast(`‘${name}’ 루틴을 찾지 못했어요. 골라 주세요`);
}
function routines() {
  const here = S.sets.some(s => s.date === day), d = sheet('루틴', '<div id="rl"></div>', '<button class="btn act grow" id="r-new">새 루틴 만들기</button>', { cls: 'tall' });
  const box = d.querySelector('#rl'), last = r => { const ids = new Set(r.items.map(i => i.ex)), c = {}; for (const s of S.sets) if (ids.has(s.ex)) (c[s.date] ||= new Set()).add(s.ex); return Object.keys(c).filter(x => c[x].size >= Math.max(1, ids.size * .6)).sort().pop(); };
  const draw = () => {
    box.innerHTML = S.routines.length ? `${S.routines.map(r => { const l = last(r); return `<div class="rt"><button data-rl="${r.id}"><b>${esc(r.name)}</b><span>${esc(exs(r)) || '운동을 넣어 주세요'}</span><em>${l ? `지난번 ${mdy(l)}` : '아직 안 했어요'}</em></button><button class="ic" data-re="${r.id}" aria-label="${esc(r.name)} 고치기">${I.pen}</button></div>`; }).join('')}<button class="sw" id="r-last" role="switch" aria-checked="${cfg().lastw}"><b>지난번에 든 무게로</b><i></i></button><p class="note">끄면 루틴에 적어 둔 무게로 불러와요.</p>` : `<p class="lead">자주 하는 운동을 묶어 두면 한 번에 불러와요. 세트를 끝낼 때마다 원판만 누르면 돼요.</p>`;
    if (here) box.insertAdjacentHTML('beforeend', `<button class="btn line wide" id="r-day">${day === today() ? '오늘' : md(day)} 운동을 루틴으로</button>`);
  }; draw();
  box.onclick = e => {
    const a = e.target.closest('[data-rl]'), b = e.target.closest('[data-re]'), f = x => S.routines.find(r => r.id === x);
    if (a) { const r = f(a.dataset.rl); if (r) loadRoutine(r); } else if (b) editRoutine(f(b.dataset.re), draw); else if (e.target.closest('#r-day')) { fromDay(day); draw(); }
    else if (e.target.closest('#r-last')) { setCfg('lastw', !cfg().lastw); e.target.closest('#r-last').setAttribute('aria-checked', cfg().lastw); }
  };
  d.querySelector('#r-new').onclick = () => editRoutine(null, draw);
}
const firstSets = ex => { const l = S.sets.filter(s => s.ex === ex), dt = l.reduce((m, s) => s.date > m ? s.date : m, ''), e = D.byId(ex); return dt ? l.filter(s => s.date === dt).sort((a, b) => a.ts - b.ts).map(s => ({ kg: s.kg, reps: s.reps, sec: s.sec })) : Array.from({ length: 3 }, () => ({ kg: e.type === 'weight' ? 20 : /^assisted_/.test(ex) ? -20 : 0, reps: e.type === 'time' ? null : 10, sec: e.type === 'time' ? 60 : null })); };
function editRoutine(r, back, kept) {
  const o = kept || (r ? structuredClone(r) : { id: rid('r_'), name: '', items: [] }), was = JSON.stringify(r || { ...o, name: '', items: [] }); let open = -1, ok = false;
  const d = sheet(r ? '루틴 고치기' : '새 루틴', `<label class="fld"><span>이름</span><input type="text" id="re-name" maxlength="40" autocomplete="off" placeholder="가슴 하는 날" value="${esc(o.name)}"></label><div id="re-list"></div><button class="btn line wide" id="re-add">${I.plus}운동 넣기</button>${r ? '<div class="pair"><button class="btn line" id="re-copy">복사</button><button class="btn line" id="re-del">지우기</button></div>' : ''}`, '<button class="btn act grow" id="ok">저장</button>', { keep: true, cls: 'tall', onclose: () => { back?.(); if (!ok && JSON.stringify(o) !== was) toast('저장하지 않고 닫았어요', () => editRoutine(r, back, o), '이어서 고치기'); } });
  const box = d.querySelector('#re-list'), nm = d.querySelector('#re-name'); nm.oninput = () => { o.name = nm.value; };
  const all = (ss, k) => { const v = new Set(ss.map(s => Math.abs(s[k] ?? 0))); return v.size === 1 ? { v: [...v][0], p: '' } : { v: '', p: `${kgf(Math.min(...v))}~${kgf(Math.max(...v))}` }; };
  const draw = () => {
    box.innerHTML = o.items.map((it, i) => {
      const e = D.byId(it.ex), f = it.sets[0], t = f.sec != null, on = i === open, st = (k, u, step) => { const q = all(it.sets, k); return stepper(k, { kg: '무게', reps: '횟수', sec: '시간' }[k], q.v, u, step, q.p); };
      return `<div class="ri${on ? ' on' : ''}"><button data-ro="${i}" aria-expanded="${on}"><span><b>${esc(exName(it.ex))}</b><em>${esc(setsText(it.sets))}</em></span>${I.dn}</button>${on ? `<div class="rb" data-fine="${BAR.has(it.ex) ? '' : 1}">${!t || f.kg ? st('kg', assisted(e, f.kg) ? 'kg 보조' : 'kg', 2.5) : ''}${t ? st('sec', '초', 10) : st('reps', '번', 1)}${stepper('n', '세트', it.sets.length, '세트', 1)}<div class="tri"><button class="btn line" data-rm="-1"${i ? '' : ' disabled'}>${I.up}위로</button><button class="btn line" data-rm="1"${i < o.items.length - 1 ? '' : ' disabled'}>${I.down}아래로</button><button class="btn line" data-rx>빼기</button></div></div>` : ''}</div>`;
    }).join('');
  }; draw();
  const label = () => { const e = box.querySelector('.ri.on em'); if (e) e.textContent = setsText(o.items[open].sets); };
  const put = (k, v, by) => {
    const it = o.items[open], ss = it.sets, neg = ss.some(s => s.kg < 0);
    if (k === 'n') { const n = Math.max(1, Math.min(30, by ? ss.length + by : v || 1)); while (ss.length > n) ss.pop(); while (ss.length < n) ss.push({ ...ss[ss.length - 1] }); }
    else ss.forEach(s => { let x = by ? Math.abs(s[k] ?? 0) + by : v; x = k === 'kg' ? Math.max(0, Math.min(1000, x ?? 0)) : Math.max(1, Math.min(k === 'sec' ? 86400 : 999, x || 1)); s[k] = k === 'kg' && neg ? -x || 0 : x; });
    label();
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    if (q.ro) { open = +q.ro === open ? -1 : +q.ro; draw(); box.querySelector('.ri.on')?.scrollIntoView({ block: 'nearest' }); }
    else if (q.st) { e.stopPropagation(); put(q.st, null, stepOf(b)); const i = d.querySelector('#st-' + q.st); if (q.st === 'n') i.value = o.items[open].sets.length; else { const z = all(o.items[open].sets, q.st); i.value = z.v; i.placeholder = z.p; } }
    else if (q.rm) { const j = open + +q.rm, [x] = o.items.splice(open, 1); o.items.splice(j, 0, x); open = j; draw(); }
    else if ('rx' in q) { const [x] = o.items.splice(open, 1), at = open; open = -1; draw(); toast(`${josa(exName(x.ex), '을', '를')} 뺐어요`, () => { o.items.splice(at, 0, x); draw(); }); }
  });
  box.addEventListener('input', e => { const k = /^st-(\w+)$/.exec(e.target.id)?.[1], v = k && read(e.target, k !== 'kg'); if (v != null && k) put(k, v); });
  d.querySelector('#re-add').onclick = () => picker('운동 넣기', ids => { ids.forEach(ex => { if (o.items.length < 40) o.items.push({ ex, sets: firstSets(ex) }); }); draw(); }, '', true);
  d.querySelector('#ok').onclick = () => {
    if (!o.items.length) { toast('운동을 하나는 넣어 주세요'); return; }
    if (!o.name.trim()) { const g = {}; o.items.forEach(i => { const x = D.byId(i.ex)?.group; if (x) g[x] = (g[x] || 0) + i.sets.length; }); const t = Object.keys(g).sort((a, b) => g[b] - g[a])[0]; o.name = freeName(t ? `${t} 하는 날` : '내 루틴'); }
    ok = true; saveRoutine(o); d.close(); toast(`‘${o.name.trim()}’ 루틴을 저장했어요`);
  };
  if (r) {
    d.querySelector('#re-copy').onclick = () => { ok = true; const x = saveRoutine({ ...structuredClone(o), id: rid('r_'), name: freeName(`${(o.name.trim() || r.name).slice(0, 34)} 복사`) }); d.close(); toast(`‘${x.name}’ 루틴을 만들었어요`); };
    d.querySelector('#re-del').onclick = () => { ok = true; dropRoutine.at = S.routines.findIndex(x => x.id === r.id); d.close(); dropRoutine(r); back?.(); };
  }
}

// 숫자 칸
const numIn = (id, v, unit, mode, label, bad, ph) => `<label class="un${bad ? ' bad' : ''}"><input id="${id}" inputmode="${mode}" autocomplete="off" aria-label="${esc(label)}" value="${v ?? ''}"${ph ? ` placeholder="${esc(ph)}"` : ''}><em>${unit}</em></label>`;
const read = (el, int) => { const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) && v >= 0 ? (int ? Math.round(v) : Math.round(v * 100) / 100) : null; };
const stepper = (k, label, v, unit, step, ph, pre = 'st-') => `<div class="stp"><button type="button" data-st="${k}" data-d="${-step}" aria-label="${label} 줄이기">${I.minus}</button>${numIn(pre + k, v, unit, k === 'kg' ? 'decimal' : 'numeric', label, false, ph)}<button type="button" data-st="${k}" data-d="${step}" aria-label="${label} 늘리기">${I.plus}</button></div>`;
/* 봉을 쓰지 않는 운동은 10kg 아래에서 1kg씩 */
const stepOf = b => { const d = +b.dataset.d, f = b.dataset.st === 'kg' && b.closest('[data-fine="1"]'), v = f && read(b.closest('.stp').querySelector('input')); return f && v != null && (d > 0 ? v < 10 : v <= 10) ? Math.sign(d) : d; };
function bindSteps(d) {
  const side = () => { const t = d.querySelector('#barside'), i = d.querySelector('#st-kg'); if (t && i) t.textContent = barText(t.dataset.ex, read(i)); }; side();
  d.addEventListener('input', side);
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    const i = d.querySelector('#st-' + b.dataset.st), min = b.dataset.st === 'kg' ? 0 : 1; i.value = Math.round(Math.max(min, (read(i) ?? 0) + stepOf(b)) * 100) / 100; i.closest('.un').classList.remove('bad'); side();
  });
}
const steps = (e, s, ex) => {
  const timed = s.sec != null || (s.reps == null && e?.type === 'time');
  return `<div class="steps" data-fine="${BAR.has(e?.id) ? '' : 1}">` + (timed ? (s.kg || e?.id === 'farmers_walk' ? stepper('kg', '무게', s.kg, 'kg', 2.5) : '') + stepper('sec', '시간', s.sec ?? 60, '초', 10) : stepper('kg', assisted(e, s.kg) ? '보조 무게' : e?.type === 'bodyweight' ? '더한 무게' : '무게', Math.abs(s.kg), assisted(e, s.kg) ? 'kg 보조' : e?.type === 'bodyweight' ? 'kg 추가' : 'kg', 2.5) + (BAR.has(e?.id) ? `<p class="note mid" id="barside" data-ex="${e.id}"></p>` : '') + stepper('reps', '횟수', s.reps ?? 10, '번', 1)) + '</div>';
};
function readSteps(d, neg) {
  const g = (k, int) => { const i = d.querySelector('#st-' + k); return i ? read(i, int) : undefined; }, o = { kg: g('kg') ?? 0, reps: g('reps', 1) ?? null, sec: g('sec', 1) ?? null };
  const lim = [['kg', o.kg > 1000], ['reps', d.querySelector('#st-reps') && !(o.reps >= 1 && o.reps <= 999)], ['sec', d.querySelector('#st-sec') && !(o.sec >= 1 && o.sec <= 86400)]].filter(x => x[1]);
  lim.forEach(([k]) => d.querySelector('#st-' + k)?.closest('.un').classList.add('bad'));
  if (neg) o.kg = -o.kg || 0;
  return lim.length ? null : o;
}
function editSet(id) {
  const s = setById(id); if (!s) return; const e = D.byId(s.ex);
  const d = sheet(exName(s.ex), `${steps(e, s)}<div class="pair"><button class="btn line" id="dup">한 세트 더</button><button class="btn line" id="del">지우기</button></div><details class="more"><summary>${I.cv}날짜 바꾸기</summary><input type="date" id="st-date" aria-label="날짜" value="${s.date}" max="${today()}"></details>${look(s.ex)}`, `<button class="btn act grow" id="ok">고치기</button>`);
  bindSteps(d);
  d.querySelector('#del').onclick = () => { d.close(); const g = removeIds([id]); toast(`${setText(s)} 세트를 지웠어요`, () => restore(g)); };
  d.querySelector('#dup').onclick = () => { d.close(); const n = addSets([{ ...s }]); toast(`${setText(s)} 세트를 하나 더 적었어요`, () => removeIds(n)); };
  d.querySelector('#ok').onclick = () => {
    const v = readSteps(d, assisted(e, s.kg)), dt = d.querySelector('#st-date').value; if (!v) return;
    if (!okDate(dt) || dt > today()) { toast('오늘까지의 날짜로 골라 주세요'); return; }
    const cur = setById(id); d.close(); if (!cur) return; const old = { ...cur };
    Object.assign(cur, v, { date: dt, u: Math.max(Date.now(), cur.u + 1) }); if (dt !== old.date) cur.ts = at(dt).getTime() + cur.ts % 1000;
    changed(); toast('고쳤어요', () => restore([old]));
  };
}

// 운동 고르기
const norm = s => String(s).toLowerCase().replace(/\s+/g, '');
function picker(title, cb, q = '', many = false) { // many: 여러 개를 골라 한 번에
  const d = sheet(title, `<div class="stick"><input type="search" id="pk-q" placeholder="운동 이름으로 찾기" aria-label="운동 이름으로 찾기" autocomplete="off" value="${esc(q)}"></div><div class="plist"></div>`, many ? '<button class="btn act grow" id="pk-ok" disabled>운동을 골라 주세요</button>' : '', { cls: 'tall' });
  const got = new Set(), ok = d.querySelector('#pk-ok'), take = id => { if (!many) { d.close(); return cb(id); } got.has(id) ? got.delete(id) : got.add(id); ok.disabled = !got.size; ok.textContent = got.size ? `${got.size}개 넣기` : '운동을 골라 주세요'; $$('[data-ex]', d).forEach(b => b.setAttribute('aria-pressed', got.has(b.dataset.ex))); };
  if (ok) ok.onclick = () => { d.close(); cb([...got]); };
  const list = d.querySelector('.plist'), inp = d.querySelector('#pk-q');
  const cnt = {}, lastD = {}; S.sets.forEach(s => { cnt[s.ex] = (cnt[s.ex] || 0) + 1; if (!(lastD[s.ex] > s.date)) lastD[s.ex] = s.date; });
  const row = e => `<div class="pr"><button data-ex="${esc(e.id)}"${many ? ` aria-pressed="${got.has(e.id)}"` : ''}>${esc(e.name)}<span>${esc(e.group)}</span></button><button class="inf" data-pi="${esc(e.id)}" aria-label="${esc(e.name)}, 쓰는 근육 보기">근육</button></div>`;
  const draw = () => {
    const k = norm(inp.value), all = D.all().filter(e => !e.hidden); let h = '';
    if (k) {
      const hit = all.map(e => { const names = [e.name, ...e.aliases].map(norm), n = norm(e.name); return [e, n === k ? 0 : names.includes(k) ? 1 : n.startsWith(k) ? 2 : names.some(x => x.includes(k)) ? 3 : 9]; }).filter(x => x[1] < 9).sort((a, b) => a[1] - b[1] || (cnt[b[0].id] || 0) - (cnt[a[0].id] || 0));
      h = hit.slice(0, 40).map(x => row(x[0])).join('') + `<button data-new>‘${esc(inp.value.trim())}’<span>새 운동으로 등록</span></button>`;
    } else {
      const rec = Object.keys(lastD).filter(x => D.byId(x) && !D.byId(x).hidden).sort((a, b) => lastD[b] < lastD[a] ? -1 : 1).slice(0, 8);
      if (rec.length) h += `<h3>최근에 한 운동</h3>${rec.map(x => row(D.byId(x))).join('')}`;
      h += D.GROUPS.map(g => { const a = all.filter(e => e.group === g); return a.length ? `<h3>${esc(g)}</h3>${a.map(row).join('')}` : ''; }).join('') + `<button data-new>목록에 없는 운동<span>새로 등록</span></button>`;
    }
    list.innerHTML = h;
  };
  inp.oninput = draw; draw();
  list.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if ('pi' in b.dataset) { const id = b.dataset.pi; exSheet(id, () => many ? got.has(id) || take(id) : take(id)); } else if ('ex' in b.dataset) take(b.dataset.ex); else exForm(null, inp.value.trim(), id => { draw(); take(id); });
  };
}
function exForm(e, name, cb) {
  const m = e ? Object.fromEntries(Object.entries(e.muscles).map(([k, v]) => [k, v >= .75 ? 1 : 2])) : {}; let type = e?.type || 'weight';
  const d = sheet(e ? '운동 고치기' : '새 운동 등록', `<label class="fld"><span>이름</span><input type="text" id="ne-name" maxlength="40" autocomplete="off" value="${esc(name)}"></label><div class="fld"><span>기록하는 방식</span><div class="two" id="ne-type">${[['weight', '무게'], ['bodyweight', '맨몸'], ['time', '시간']].map(([k, t]) => `<button type="button" data-t="${k}" aria-pressed="${k === type}">${t}</button>`).join('')}</div></div><div class="fld"><span>쓰는 근육</span><p class="note">한 번 누르면 주로 쓰는 근육, 두 번 누르면 거드는 근육이에요.</p>${D.GROUPS.map(g => { const a = D.MUSCLES.filter(x => x.group === g); return a.length ? `<h3>${esc(g)}</h3><div class="mus">${a.map(x => `<button type="button" data-m="${x.id}"></button>`).join('')}</div>` : ''; }).join('')}</div>`, `<button class="btn act grow" id="ok">${e ? '저장' : '등록'}</button>`, { keep: true });
  const paint = () => $$('[data-m]', d).forEach(b => { const v = m[b.dataset.m]; b.className = v ? 'm' + v : ''; b.textContent = muName(b.dataset.m) + (v === 1 ? ' (주)' : v === 2 ? ' (보조)' : ''); }); paint();
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-m],[data-t]'); if (!b) return;
    if (b.dataset.m) { const k = b.dataset.m; m[k] = ((m[k] || 0) + 1) % 3; if (!m[k]) delete m[k]; paint(); } else { type = b.dataset.t; $$('[data-t]', d).forEach(x => x.setAttribute('aria-pressed', x === b)); }
  });
  d.querySelector('#ok').onclick = () => {
    const nm = d.querySelector('#ne-name').value.trim(), main = Object.keys(m).filter(k => m[k] === 1);
    if (!nm) { toast('운동 이름을 적어 주세요'); return; }
    const same = D.all().find(x => !x.hidden && x.id !== e?.id && [x.name, ...x.aliases].some(a => norm(a) === norm(nm)));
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
function manual(ex, one) {
  rollover(); const e = D.byId(ex); if (!e) return; const l = lastOf(ex), p = l ? l[one ? l.length - 1 : 0] : { kg: e.type === 'weight' ? 20 : /^assisted_/.test(e.id) ? -20 : 0, reps: e.type === 'time' ? null : 10, sec: e.type === 'time' ? 60 : null };
  const d = sheet(e.name, `${l ? `<p class="note">${l[0].date === day ? '이날' : '지난번 ' + mdy(l[0].date)}: ${brief(l)}</p>` : '<p class="note">처음 적는 운동이에요.</p>'}${steps(e, p)}${stepper('n', '세트', one ? 1 : Math.min(l?.length || 3, 20), '세트', 1)}${e.type === 'bodyweight' ? bodyAsk() : ''}`, `<button class="btn act grow" id="ok">${day === today() ? '' : md(day) + '에 '}적기</button>`);
  bindSteps(d);
  d.querySelector('#ok').onclick = () => {
    const v = readSteps(d, assisted(e, p.kg)), n = read(d.querySelector('#st-n'), 1); if (!v) return;
    if (!(n >= 1 && n <= 50)) { d.querySelector('#st-n').closest('.un').classList.add('bad'); return; }
    rollover(); takeBody(d); d.close(); saved(addSets(Array.from({ length: n }, () => ({ ex, date: day, ...v }))));
  };
}
const bodyAsk = () => cfg().body ? '' : `<label class="fld"><span>몸무게 (안 적어도 돼요)</span><span class="un" style="width:150px"><input id="ask-body" inputmode="decimal" autocomplete="off" aria-label="몸무게"><em>kg</em></span></label><p class="note">맨몸 운동의 총 든 무게를 계산할 때 써요. 비워 두면 70kg으로 계산해요.</p>`;
function takeBody(d) { const i = d.querySelector('#ask-body'), v = i && read(i); if (v >= 20 && v <= 400) setCfg('body', v); }
function saved(ids, gone = []) { const w = onDate(ids.map(i => setById(i)?.date)); if (ids.length) toast(!demo && (storeBad === FULL || !canWrite) ? `${ids.length}세트를 화면에만 적었어요. 휴대폰에는 저장하지 못했어요` : demo ? `예시에 ${ids.length}세트를 넣어 봤어요` : `${w}${ids.length}세트를 적었어요`, () => { removeIds(ids); if (gone.length) restore(gone); }); }

// ── 적기: 글 → 확인 → 저장
const draft = $('#draft');
let draftMem = '';
function openType(focus = true) { $('#write').hidden = false; $('#app').classList.add('typing'); grow(); if (focus) draft.focus(); }
function closeType() { $('#app').classList.remove('typing'); if (!mic.on) $('#write').hidden = true; $('#b-type').textContent = draft.value.trim() ? '쓰던 글 보기' : '글로 적기'; draft.blur(); restPos(); }
$('#b-type').onclick = () => openType(); $('#b-close').onclick = () => closeType();
function setDraft(t) { draft.value = t; saveDraft(); grow(); if (!t.trim()) closeType(); }
function saveDraft() { if (demo) return; draftMem = draft.value; try { draft.value ? localStorage.setItem(DRAFT, draft.value) : localStorage.removeItem(DRAFT); } catch { } }
function grow() { restPos(); draft.style.height = 'auto'; draft.style.height = Math.min(132, draft.scrollHeight) + 'px'; $('#b-write').disabled = !draft.value.trim(); }
const badSet = s => !(s.reps >= 1 && s.reps <= 999) && !(s.sec >= 1 && s.sec <= 86400) || Math.abs(s.kg) > 1000;
function understand(text) {
  const t = today(), todays = S.sets.filter(s => s.date === day).sort((a, b) => a.ts - b.ts), r = P.parse(text, { lastEx: todays.length ? todays[todays.length - 1].ex : null, today: t }) || { items: [] };
  const items = (r.items || []).map(i => {
    let ex = i.ex && D.byId(i.ex) && !D.byId(i.ex).hidden ? i.ex : null, unsure = !!i.unsure;
    if (!ex && i.rawName) { const a = cfg().alias[norm(i.rawName)]; if (a && D.byId(a) && !D.byId(a).hidden) { ex = a; unsure = false; } }
    let date = i.dateSaid && okDate(i.date) ? i.date : day; if (date > t) { date = t; unsure = true; }
    const timed = D.byId(ex)?.type === 'time', sets = (i.sets || []).map(s => ({ kg: s.kg || 0, reps: s.reps ?? null, sec: s.sec ?? null }));
    return { ex, rawName: i.rawName || '', date, follow: !i.dateSaid && date === t, old: date < shift(t, -60), unsure, sets: sets.length ? sets : [{ kg: 0, reps: null, sec: null, timed }] };
  });
  return { items, leftovers: (r.leftovers || '').trim(), command: r.command, count: r.count, ex: r.ex, name: r.name };
}
function write() {
  rollover(); const text = draft.value.trim(); if (!text) return;
  let r; try { r = understand(text); } catch (e) { console.error(e); r = { items: [], leftovers: text }; }
  if (r.command === 'routine') { setDraft(''); return sayRoutine(r.name); }
  const undo = () => r.command === 'undoSet' ? lastSets(r.count || 1, r.ex) : lastBatch();
  if (r.command && !r.items.length) { setDraft(''); undoLast(undo()); return; }
  if (!r.items.length) {
    const d = sheet('운동을 알아듣지 못했어요', `<p>“${esc(text)}”</p><p style="margin-top:12px">운동 이름과 숫자를 아래처럼 이어서 적어 보세요. 적은 글은 그대로 남아 있어요.</p><ul class="eg">${EG.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`, `<button class="btn line grow" id="man">목록에서 고르기</button><button class="btn act grow" id="fix">고쳐 적기</button>`);
    d.querySelector('#man').onclick = () => { d.close(); picker('운동 고르기', id => manual(id)); };
    d.querySelector('#fix').onclick = () => { d.close(); openType(); }; return;
  }
  const zero = i => D.byId(i.ex)?.type === 'weight' && i.sets.some(s => !s.kg);
  if (cfg().quick && !r.command && !r.leftovers && r.items.every(i => i.ex && !i.unsure && !i.old && i.sets.length && !i.sets.some(badSet) && !zero(i))) {
    const ids = addSets(r.items.flatMap(i => i.sets.map(s => ({ ex: i.ex, date: i.date, ...s })))); setDraft('');
    toast(`${onDate(r.items.map(i => i.date))}${what(ids.map(setById))} 기록을 적었어요`, () => { removeIds(ids); setDraft(text); }); return;
  }
  preview(r, r.command ? undo() : []);
}
function preview(r, old) { // old: '취소하고 …'처럼 말했을 때 저장하면서 지울 세트
  const items = r.items, d = sheet('이렇게 적을까요?', '<div id="pv"></div>', `<button class="btn line" data-x>고쳐 적기</button><button class="btn act grow" id="ok"></button>`, { keep: true, onclose: () => { if (draft.value.trim() && tab === 'log') openType(false); } });
  const each = new Set(items.filter(i => !i.sets.every((s, _, a) => s.kg === a[0].kg && s.reps === a[0].reps && s.sec === a[0].sec) || i.sets.some(s => badSet(s))));
  const box = d.querySelector('#pv');
  const foot = () => {
    const b = d.querySelector('#ok'), n = items.reduce((a, i) => a + i.sets.length, 0), open = items.some(i => !i.ex), miss = items.some(i => i.sets.some(badSet));
    b.disabled = !n || open || miss; b.textContent = open ? '운동을 먼저 골라 주세요' : miss ? '빈칸을 채워 주세요' : `${n}세트 적기`;
  };
  const draw = () => {
    const keepBody = d.querySelector('#ask-body')?.value;
    box.innerHTML = (old.length ? `<p style="margin-bottom:12px"><span class="flag">바꾸기</span> 저장하면 마지막에 적은 ${esc(what(old.map(setById).filter(Boolean)))} 기록은 지워져요.</p>` : '') + (r.leftovers ? `<p style="margin-bottom:12px"><span class="flag">적지 않은 말:</span> ${esc(r.leftovers)}</p>` : '') + items.map((it, a) => {
      const e = D.byId(it.ex), noKg = e?.type === 'weight' && it.sets.some(s => !s.kg);
      const why = it.ex && (it.unsure ? '맞는지 봐 주세요' : noKg ? '무게가 0kg이에요. 맞으면 그대로 두세요' : '');
      return `<div class="it"><div class="nm"><button data-pick="${a}">${esc(it.ex ? exName(it.ex) : it.rawName || '운동 이름이 없어요')}</button><button class="ic" data-rmi="${a}" aria-label="이 운동 빼기">${I.x}</button></div>${it.date !== today() ? `<p${it.old ? '' : ' class="note"'}>${it.old ? '<span class="flag">날짜 확인</span> ' : ''}${mdy(it.date)}에 적어요${it.old ? '. 두 달도 더 지난 날이에요' : ''}</p>` : ''}${why ? `<p><span class="flag">확인</span> ${why}${it.unsure && it.rawName && norm(it.rawName) !== norm(exName(it.ex)) ? ` (들은 말: ${esc(it.rawName)})` : ''}</p>` : ''}${it.ex ? '' : `<p><span class="flag">모르는 운동</span> 어떤 운동인지 알려 주세요.</p><div class="ask"><button class="btn line" data-pick="${a}">목록에서 고르기</button><button class="btn line" data-reg="${a}">새로 등록</button></div>`}${!each.has(it) ? (() => { const s = it.sets[0], t = s.sec != null, u = (k, l, v, un, st) => stepper(k, l, v, un, st, '', `u-${a}-`); return `<div class="steps" data-u="${a}" data-fine="${BAR.has(it.ex) ? '' : 1}">${!t || s.kg ? u('kg', '무게', Math.abs(s.kg), assisted(e, s.kg) ? 'kg 보조' : e?.type === 'bodyweight' ? 'kg 추가' : 'kg', 2.5) : ''}${t ? u('sec', '시간', s.sec, '초', 10) : u('reps', '횟수', s.reps, '번', 1)}${u('n', '세트', it.sets.length, '세트', 1)}</div><div class="itf"><button class="btn plain" data-each="${a}">세트마다 다르게</button>${look(it.ex)}</div></div>`; })() : it.sets.map((s, b) => {
        const timed = s.sec != null || s.timed, id = `p-${a}-${b}-`, bad = badSet(s);
        return `<div class="row${timed ? ' t' : ''}"><span>${b + 1}</span>${timed ? numIn(id + 'sec', s.sec, s.sec >= 60 ? `초 (${secf(s.sec)})` : '초', 'numeric', `${b + 1}세트 시간`, bad) : numIn(id + 'kg', Math.abs(s.kg), assisted(e, s.kg) ? 'kg 보조' : 'kg', 'decimal', `${b + 1}세트 ${assisted(e, s.kg) ? '보조 무게' : '무게'}`, noKg && !s.kg) + numIn(id + 'reps', s.reps, '번', 'numeric', `${b + 1}세트 횟수`, bad)}<button class="ic" data-rms="${a},${b}" aria-label="${b + 1}세트 빼기">${I.x}</button></div>`;
      }).join('') + `<div class="itf"><button class="btn plain" data-adds="${a}">${I.plus}세트 더하기</button>${look(it.ex)}</div></div>`}`;
    }).join('') + (items.some(i => D.byId(i.ex)?.type === 'bodyweight') ? bodyAsk() : '');
    if (keepBody) { const i = d.querySelector('#ask-body'); if (i) i.value = keepBody; }
    foot();
  };
  const chose = (a, id) => {
    const it = items[a]; if (it.rawName && it.ex !== id) { pull(); setCfg('alias', { ...cfg().alias, [norm(it.rawName)]: id }); }
    it.ex = id; it.unsure = false; const timed = D.byId(id)?.type === 'time'; it.sets.forEach(s => { if (s.reps == null && s.sec == null) s.timed = timed; }); draw();
  };
  const unify = (a, k, v) => { // 한 번에 고치기
    const it = items[a], ss = it.sets, neg = ss[0].kg < 0 || assisted(D.byId(it.ex), ss[0].kg);
    if (k === 'n') { const n = Math.max(1, Math.min(50, v || 1)); while (ss.length > n) ss.pop(); while (ss.length < n) ss.push({ ...ss[0] }); } else ss.forEach(s => { s[k] = k === 'kg' ? (neg ? -(v || 0) || 0 : v || 0) : v; }); foot();
  };
  box.addEventListener('input', e => {
    const w = /^u-(\d+)-(\w+)$/.exec(e.target.id); if (w) { unify(+w[1], w[2], read(e.target, w[2] !== 'kg')); e.target.closest('.un').classList.toggle('bad', badSet(items[w[1]].sets[0])); return; }
    const m = /^p-(\d+)-(\d+)-(\w+)$/.exec(e.target.id); if (!m) return; const s = items[m[1]].sets[m[2]];
    const neg = m[3] === 'kg' && assisted(D.byId(items[m[1]].ex), s.kg);
    s[m[3]] = read(e.target, m[3] !== 'kg') ?? (m[3] === 'kg' ? 0 : null); if (neg) s.kg = -s.kg || 0; if (m[3] === 'sec') s.timed = true;
    e.target.closest('.un').classList.toggle('bad', m[3] === 'kg' ? s.kg > 1000 : badSet(s)); foot();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    if (q.st) { const a = +b.closest('[data-u]').dataset.u, i = d.querySelector(`#u-${a}-${q.st}`), v = Math.round(Math.max(q.st === 'kg' ? 0 : 1, (read(i) ?? 0) + stepOf(b)) * 100) / 100; i.value = v; i.closest('.un').classList.remove('bad'); unify(a, q.st, v); }
    else if (q.each) { each.add(items[q.each]); draw(); }
    else if (q.pick) picker('운동 고르기', id => chose(+q.pick, id), items[q.pick].ex ? '' : items[q.pick].rawName);
    else if (q.reg) exForm(null, items[q.reg].rawName, id => chose(+q.reg, id));
    else if (q.rmi) { items.splice(+q.rmi, 1); draw(); }
    else if (q.rms) { const [a, c] = q.rms.split(',').map(Number); items[a].sets.splice(c, 1); if (!items[a].sets.length) items.splice(a, 1); draw(); }
    else if (q.adds) { const s = items[q.adds].sets; s.push({ ...s[s.length - 1] }); draw(); }
  });
  d.querySelector('#ok').onclick = () => {
    rollover(); items.forEach(i => { if (i.follow) i.date = today(); }); takeBody(d); d.close(); const gone = old.length ? removeIds(old) : [], ids = addSets(items.flatMap(i => i.sets.map(s => ({ ex: i.ex, date: i.date, kg: s.kg, reps: s.reps, sec: s.sec })))); setDraft('');
    const dt = items[0].date; if (dt !== day && items.every(i => i.date === dt)) go(dt); saved(ids, gone);
  };
  draw();
}

// ── 말하기
const mic = (() => {
  const btn = $('#b-mic'); btn.innerHTML = A.plate(); const msg = $('#mic-msg'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, base = '', mode = '', speechOff = !SR, dict = null, dictOff = false, heard = false, wired = false, fin = '';
  const FALL = '이 앱 안에서는 마이크 버튼을 쓸 수 없어요. 키보드의 마이크로 말하거나 Chrome에서 열어 주세요.';
  const HOW = () => solo.installed() ? '마이크가 막혀 있어요. 휴대폰 설정 → 앱 → Chrome → 권한에서 마이크를 허용한 뒤 다시 눌러 주세요.' : '마이크가 막혀 있어요. 주소창 왼쪽 아이콘 → 권한 → 마이크를 허용한 뒤 다시 눌러 주세요.';
  const NOSR = '이 브라우저는 말로 적기를 할 수 없어요. Chrome에서 열거나 키보드의 마이크로 말해 주세요.';
  const known = v => { try { if (v) localStorage.setItem('gym.mic', '1'); return localStorage.getItem('gym.mic'); } catch { return '1'; } };
  const ready = use('dictation').then(d => { dict = d; return d; });
  const say = (t, ms) => { clearTimeout(say.t); if (t) hideToast(); msg.textContent = t; msg.hidden = !t; if (ms) say.t = setTimeout(() => { msg.hidden = true; }, ms); };
  const paint = m => { mode = m; btn.classList.toggle('on', m === 'on'); btn.setAttribute('aria-pressed', m === 'on'); btn.setAttribute('aria-label', m ? '그만 듣기' : '말로 적기'); $('#app').classList.toggle('hearing', !!m); if (m) { $('#app').classList.remove('typing'); $('#write').hidden = false; } else if (!$('#app').classList.contains('typing')) $('#write').hidden = true; if (typeof restPos === 'function') restPos(); };
  const put = t => { draft.value = (base && t ? base.replace(/\s+$/, '') + ' ' : base) + t; saveDraft(); grow(); draft.scrollTop = 1e6; };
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
  function done() { paint(''); say(''); if (heard && draft.value.trim() && !document.hidden && tab === 'log' && !document.querySelector('dialog')) write(); else if (draft.value.trim()) closeType(); }
  function fallback() { paint(''); openType(); say(SOLO ? NOSR : FALL, 12e3); }
  async function blocked(err) { // 이 브라우저의 음성 인식이 막힘
    if (SOLO) { paint(''); if (/^language|^start/.test(err)) { speechOff = true; return fallback(); } return say(err === 'audio-capture' ? '마이크를 찾지 못했어요. 다른 앱이 쓰고 있는지 봐 주세요.' : HOW()); } // 허용한 뒤 바로 다시 눌러 볼 수 있게 막아 두지 않아요
    speechOff = true; paint(''); if (dictOff) return fallback();
    const d = await Promise.race([ready, new Promise(r => setTimeout(r, 2500))]);
    if (d) say('마이크를 켜지 못했어요. 한 번 더 누르면 다른 방법으로 들어 볼게요.'); else fallback();
  }
  function startSR() {
    let err = ''; heard = false; base = draft.value; const r = rec = new SR(); r.lang = 'ko-KR'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 1;
    r.onstart = () => { if (rec === r) { known(1); paint('on'); say('듣고 있어요. 다 말했으면 한 번 더 누르세요.'); } };
    r.onresult = e => { if (rec !== r) return; const t = join(e.results); if (t) { heard = true; put(t); } };
    r.onerror = e => { err = e.error || 'unknown'; };
    r.onend = () => {
      if (rec !== r) return; rec = null;
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'language-unavailable'].includes(err)) return void blocked(err);
      done(); if (!heard) say(err === 'network' ? '인터넷이 없으면 말로 적을 수 없어요. 글로 적어 주세요.' : '들린 말이 없어요. 다시 눌러 말해 주세요.', 6000);
    };
    paint('wait'); say(SOLO && !known() ? 'Chrome이 마이크를 써도 되는지 물으면 ‘허용’을 눌러 주세요.' : '마이크를 켜고 있어요.');
    try { r.start(); } catch { rec = null; blocked('start'); }
  }
  function startDict() {
    heard = false; base = draft.value; fin = '';
    if (!wired) {
      wired = true;
      dict.onFinal(({ text }) => { if (mode && text) { heard = true; fin += text; put(fin.trim()); } });
      dict.onPartial(({ text }) => { if (mode && text) { heard = true; put((fin + ' ' + text).trim()); } });
      dict.onState(({ state, reason }) => {
        if (state === 'listening') { paint('on'); say('듣고 있어요. 다 말했으면 한 번 더 누르세요.'); }
        else if (state === 'idle' && mode) {
          if (['not_granted', 'unavailable'].includes(reason)) { dictOff = true; fallback(); }
          else { const h = heard; done(); if (!h) say(reason === 'dismissed' ? '마이크를 허락하면 말로 적을 수 있어요.' : '들린 말이 없어요. 다시 눌러 말해 주세요.', 6000); }
        }
      });
    }
    paint('wait'); say('마이크를 켜고 있어요.');
    dict.start({ language: 'ko' }).catch(e => { if (!mode) return; if (['not_granted', 'unavailable'].includes(e?.code)) { dictOff = true; fallback(); } else { paint(''); say('마이크를 켜지 못했어요. 잠시 뒤 다시 눌러 주세요.', 6000); } });
  }
  function drop() { if (rec) { const r = rec; rec = null; try { r.abort(); } catch { } } else if (dict && mode) dict.stop().catch(() => { }); if (mode) { paint(''); say(''); } }
  function stop() { if (rec && mode === 'on') try { rec.stop(); } catch { drop(); } else if (rec) drop(); else if (dict && mode) dict.stop().catch(() => { }); }
  btn.onclick = () => { if (mode) return stop(); if (!speechOff) return startSR(); if (dict && !dictOff) return startDict(); fallback(); };
  draft.addEventListener('input', () => { if (mode) drop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && mode) drop(); });
  return { join, drop, get on() { return !!mode; } };
})();

// ── 기간: 단추 하나, 누르면 고르는 창
const KEYS = [['1w', '1주'], ['1m', '1달'], ['3m', '3달'], ['1y', '1년'], ['custom', '직접']];
const range = () => { const r = cfg().range; return T.range(r.key, today(), r); };
const md2 = s => `${+s.slice(5, 7)}.${+s.slice(8)}`;
const perText = () => { const r = range(), k = cfg().range.key; return k === 'custom' ? `${r.from.slice(0, 4) !== today().slice(0, 4) ? r.from.slice(2, 4) + '.' : ''}${md2(r.from)}~${md2(r.to)}` : `최근 ${KEYS.find(x => x[0] === k)[1]}`; };
function period() {
  const r = cfg().range, x = range(), d = sheet('언제부터 볼까요?', `<div class="pk">${KEYS.map(([k, t]) => `<button data-rk="${k}" aria-pressed="${r.key === k}">${t}${k === 'custom' ? ' 고르기' : ''}</button>`).join('')}</div><div class="days"${r.key === 'custom' ? '' : ' hidden'}><input type="date" id="r-from" aria-label="시작 날짜" max="${today()}" value="${x.from}"><span>부터</span><input type="date" id="r-to" aria-label="끝 날짜" max="${today()}" value="${x.to}"></div>`, `<button class="btn act grow" id="ok"${r.key === 'custom' ? '' : ' hidden'}>보기</button>`);
  const q = s => d.querySelector(s);
  q('.pk').onclick = e => { const b = e.target.closest('[data-rk]'); if (!b) return; if (b.dataset.rk !== 'custom') { setRange({ key: b.dataset.rk }); d.close(); return render(); } $$('[data-rk]', d).forEach(y => y.setAttribute('aria-pressed', y === b)); q('.days').hidden = false; q('#ok').hidden = false; };
  q('#ok').onclick = () => { let a = q('#r-from').value, b = q('#r-to').value; if (!okDate(a) || !okDate(b)) { toast('날짜를 골라 주세요'); return; } if (a > b) [a, b] = [b, a]; const t = today(); setRange({ key: 'custom', from: a > t ? t : a, to: b > t ? t : b }); d.close(); render(); };
}
const perBtn = () => `<button class="per" data-act="period">${perText()}${I.dn}</button>`;

// ── 그래프 화면: 달력 | 운동, 그 위에 쌓이는 '그날'과 '운동 하나'
let gMode = 'cal', ym = today().slice(0, 7), gPart = '', gM = null, gPt = null, openTbl = false, dayMu = null, watcher = null; const stack = []; // [['day','2026-12-01'],['one','bench_press']]
const TOOLS = $('#v-body .tools').innerHTML;
const dl = o => `<span class="dl ${o.st}">${/^[+−]/.test(o.txt) ? o.txt.replace(/^([+−](?:보조 )?[\d,.]+)(.*)$/, '<b class="nu">$1</b><small>$2</small>') : o.txt}</span>`;
const VERDICT = { early: '이제 시작이에요', up: '강해지고 있어요', flat: '그대로 지키고 있어요', down: '요즘 힘이 줄었어요' };
function push(k, v) { stack.push([k, v]); gM = null; gPt = null; dayMu = null; if (tab !== 'graph') show('graph'); else renderGraph(); $('#graph').scrollTop = 0; watch(); }
function back() { stack.pop(); gM = null; gPt = null; dayMu = null; renderGraph(); $('#graph').scrollTop = 0; watch(); }
function watch() { // 휴대폰의 뒤로 가기로 한 겹 닫기
  if (!window.CloseWatcher) return; if (!stack.length || tab !== 'graph') { watcher?.destroy(); watcher = null; return; }
  if (!watcher) try { const w = watcher = new CloseWatcher(); w.onclose = () => { if (watcher === w) watcher = null; if (stack.length && tab === 'graph') back(); }; } catch { }
}
const heroBack = (t, p) => `<header class="hero sub"><button class="ic back" data-back aria-label="뒤로">${I.back}</button><div class="tx"><h1>${t}</h1><p>${p}</p></div></header>`;
function renderGraph() {
  parkRig(); const el = $('#graph'), v = stack[stack.length - 1], y = el.scrollTop;
  if (v && v[0] === 'day' && !K().daySets(v[1]).length) { stack.pop(); return renderGraph(); }
  el.innerHTML = v ? { day: vDay, one: vOne }[v[0]](v[1]) : vGraph(); el.scrollTop = y; icons();
  if (v?.[0] === 'day') stageDay(v[1]); else b3?.pause();
}
function vGraph() {
  const k = K(), none = !k.days.length, m = none ? null : k.model(range()), h = none ? '아직 기록이 없어요' : !m.sets.length ? '이 기간에는 쉬었어요' : VERDICT[m.verdict];
  const p = none ? '운동을 적으면 달력에 색이 켜져요.' : !m.sets.length ? `마지막 운동은 ${mdy(k.days[k.days.length - 1])}이에요` : m.verdict === 'early' ? '기록이 더 쌓이면 변화를 알려 드려요' : `${perText()} 동안 ${m.ex.length}개 중 ${m.up.length}개가 늘었어요`;
  return `<header class="hero"><div class="tx"><h1>${h}</h1></div><div class="tools">${TOOLS}</div></header><p class="under">${p}</p><div class="two" role="tablist">${[['cal', '달력'], ['ex', '운동']].map(([x, t]) => `<button role="tab" data-mode="${x}" aria-selected="${gMode === x}">${t}</button>`).join('')}</div>${gMode === 'cal' ? vCal(k) : none ? '<p class="lead pad">같은 운동을 두 번 하면 얼마나 늘었는지 여기에 나와요.</p>' : vList(k, m)}${none ? '<div class="pad"><button class="btn plain wide" data-act="demo-on">예시 데이터로 둘러보기</button></div>' : ''}`;
}
const partName = g => g === '엉덩이' ? '힙' : g;
function vCal(k) {
  const t = today(), first = (k.days[0] || t).slice(0, 7), a = at(ym + '-01'), n = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(); let h = '<span></span>'.repeat(a.getDay());
  for (let i = 1; i <= n; i++) {
    const d = `${ym}-${pad(i)}`, l = k.hard(d).l, now = d === t ? ' td' : '';
    if (l) { const p = k.label(d).map(partName); h += `<button class="d h${l}${now}" data-day="${d}" aria-label="${md(d)}, ${p.join(' ')}, ${C.HARD[l]}"><b class="nu">${i}</b><span class="p">${p.map(g => `<i>${g}</i>`).join('')}</span></button>`; }
    else h += d > t ? `<span class="d fu"><b class="nu">${i}</b></span>` : `<button class="d no${now}" data-off="${d}" aria-label="${md(d)}, ${d === t ? '아직 기록이 없어요' : '쉬는 날'}"><b class="nu">${i}</b></button>`;
  }
  return `<section class="cal"><div class="mo"><button class="ic" data-mo="-1" aria-label="이전 달"${ym <= first ? ' disabled' : ''}>${I.prev}</button><h2>${ym.slice(0, 4) === t.slice(0, 4) ? '' : `<b class="nu yr">${ym.slice(0, 4)}</b>년 `}<b class="nu">${+ym.slice(5, 7)}</b>월</h2><button class="ic" data-mo="1" aria-label="다음 달"${ym >= t.slice(0, 7) ? ' disabled' : ''}>${I.next}</button></div><div class="wk" aria-hidden="true">${[...WD].map(x => `<span>${x}</span>`).join('')}</div><div class="gr">${h}</div><button class="key" data-act="key"><span class="ks">가벼운 날<i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i>아주 힘든 날</span><span class="kn">같은 부위를 한 평소 날과 견준 색이에요</span></button></section>`;
}
function calKey() {
  sheet('색이 뜨거울수록 힘든 날', `<div class="kx">${[['h1', '가벼운 날', '평소보다 5분의 1 넘게 적게 했어요'], ['h2', '평소 같은 날', '평소와 비슷해요'], ['h3', '힘든 날', '평소보다 많이 했어요'], ['h4', '아주 힘든 날', '평소의 1.3배가 넘어요']].map(([c, a, b]) => `<p><i class="${c}"></i><b>${a}</b><span>${b}</span></p>`).join('')}</div><p class="lead">다리 날은 다리 날끼리, 가슴 날은 가슴 날끼리 견줘요. 그래서 큰 근육을 쓰는 날이라고 늘 힘든 날이 되지 않아요.</p><p class="note">세트 수에 무게를 함께 봐요. 내 최고 무게에 가까운 세트일수록 크게 쳐요. 평소는 앞뒤 90일의 한가운데 값이고, 같은 부위를 한 날이 3일이 안 되면 모든 날과 견줘요.</p>`);
}
function vList(k, m) {
  const l = m.ex.filter(o => !gPart || D.byId(o.ex).group === gPart), v = m.sum.volume;
  return `<section class="exl"><div class="bar1">${perBtn()}<button class="per" data-act="part">${gPart || '모든 부위'}${I.dn}</button></div>${l.map(o => `<button class="er" data-one="${esc(o.ex)}"><span class="nm">${esc(o.name)}</span>${dl({ st: o.st === 'flat' ? 'same' : o.st, txt: k.delta(o) })}</button>`).join('') || `<p class="lead">${gPart ? `이 기간에는 ${gPart} 운동이 없어요.` : '기간을 더 길게 골라 보세요.'}</p>`}${m.sets.length ? `<p class="note">기간의 처음 3분의 1과 마지막 3분의 1을 견줬어요. 세 번이 안 되면 바로 전과 견줬어요.</p><p class="tot">운동한 날 ${m.sum.days}일, ${n0(m.sum.setCount)}세트${v ? `, 모두 ${v >= 1e4 ? n1(v / 1000) + '톤' : n0(v) + 'kg'}` : ''}</p>` : ''}</section>`;
}
function partPick() {
  const has = new Set(K().sets.map(s => D.byId(s.ex).group)), d = sheet('어느 부위를 볼까요?', `<div class="pk"><button data-pt="" aria-pressed="${!gPart}">모든 부위</button>${D.GROUPS.filter(g => has.has(g)).map(g => `<button data-pt="${esc(g)}" aria-pressed="${gPart === g}">${esc(g)}</button>`).join('')}</div>`);
  d.querySelector('.pk').onclick = e => { const b = e.target.closest('[data-pt]'); if (b) { gPart = b.dataset.pt; d.close(); renderGraph(); } };
}

// 고른 날: 그날 쓴 부위만 3D로
const mday = (l, w) => l.length > 1 ? `${josa(l[0], '과', '와')} ${l[1]}${w}` : (l[0] || '') + w;
function vDay(d) {
  const k = K(), ds = k.days, i = ds.indexOf(d), h = k.hard(d), u = k.used(d);
  return heroBack(`${mday(k.label(d), ' 운동')}<br>${h.base ? C.HARD[h.l] : '잘했어요'}`, `${mdy(d)} ${WD[at(d).getDay()]}요일${h.base === 'part' ? `, 다른 ${h.part} 날과 견줬어요` : ''}`) +
    `<div class="stage" id="dstage"><div class="pn"><button data-to="${ds[i - 1] || ''}" aria-label="이전 운동한 날"${i < 1 ? ' disabled' : ''}>${I.prev}</button><button data-to="${ds[i + 1] || ''}" aria-label="다음 운동한 날"${i >= ds.length - 1 ? ' disabled' : ''}>${I.next}</button></div></div><p id="d-mu" role="status">근육을 누르면 몇 세트쯤 했는지 나와요</p>
<dl class="lv">${u.groups.map(g => `<div><dt><i class="m${g.lv}"></i>${C.USED[g.t]}</dt><dd>${esc(g.names.join(', '))}</dd></div>`).join('')}</dl>
<section class="dex"><h2>이날 한 운동</h2>${[...byEx(k.daySets(d))].map(([ex, ss]) => `<button class="er" data-one="${esc(ex)}"><span class="nm">${esc(exName(ex))}<em>${brief(ss)}</em></span>${dl(k.versus(ex, d))}</button>`).join('')}<p class="note">오른쪽은 지난번과 견준 거예요.</p><button class="btn line wide" data-mk="${d}">이날 운동을 루틴으로</button><button class="btn plain wide" data-go="${d}">기록 고치러 가기</button></section>`;
}
function pickDay(id) {
  const d = stack[stack.length - 1]?.[1], p = $('#d-mu'); if (!p) return; const u = K().used(d); if (id && !u.tier[id]) id = null; dayMu = id; b3?.select(id);
  if (!id) { p.textContent = '근육을 누르면 몇 세트쯤 했는지 나와요'; p.className = ''; return; }
  const m = K().muscle(d, id), s = v => v < 1 ? '한 세트가 안 되게' : `${n0(v)}세트쯤`; p.className = 'on'; p.innerHTML = `<i class="m${u.lv[id]}"></i><b>${esc(muName(id))}</b> ${s(m.sets)} 했어요${m.usual != null && Math.round(m.usual) !== Math.round(m.sets) && m.usual >= 1 ? `. 평소엔 ${n0(m.usual)}세트쯤` : ''}`;
}
function stageDay(d) {
  const u = K().used(d); moveRig($('#dstage')); if (!b3) return boot3d(); b3.resume(); b3.resize(); const key = d + JSON.stringify(u.lv);
  b3.select(null); b3.setValues({}, lvAll(u.lv)); b3.setParts(u.ids, { instant: rigKey === '' }); facing(sideOf(u.ids, u.lv)); rigKey = key;
}

// 운동 하나
const RNAME = () => cfg().range.key === 'custom' ? '이 기간' : `${perText()} 동안`;
function vOne(ex) {
  const k = K(), r = range(), o = k.change(ex, r), pts = k.points(ex, r), e = D.byId(ex), ms = o.ms; if (!ms.includes(gM)) gM = o.st === 'up' || o.st === 'down' ? o.k : ms[0];
  const v = pts.filter(p => p[gM] != null), f = C.M[gM].f, df = o.c ? k.diff(o.c, gM) : 0, st = !o.c ? 'new' : gM === o.k ? o.st : !df || Math.abs(o.c[gM]?.pct ?? 100) < 3 ? 'flat' : df > 0 ? 'up' : 'down';
  const t = !v.length ? '이 기간에는 안 했어요' : st === 'new' ? '한 번 했어요' : st === 'flat' ? '비슷해요' : `${gM === 'maxKg' && o.c.maxKg.to < 0 ? n1(Math.abs(df)) + 'kg 힘이' : f(Math.abs(df))} ${df > 0 ? '늘었어요' : '줄었어요'}`;
  const i = gPt == null || gPt >= v.length ? v.length - 1 : gPt, c = v[i];
  return heroBack(t, `${esc(e.name)}, ${RNAME()}`) + `<section class="one"><div class="bar1">${perBtn()}</div>${ms.length > 1 ? `<div class="two" role="group" aria-label="보는 값">${ms.map(x => `<button data-gm="${x}" aria-pressed="${x === gM}">${C.M[x].n}</button>`).join('')}</div>` : ''}${c ? `<p class="rd"><span>${mdy(c.date)}</span>${rdv(gM, c)}</p><div id="plot">${chart(v, i)}</div><p class="note">${C.M[gM].h}${v.length > 2 ? ` 처음 ${o.n}번과 최근 ${o.n}번의 평균을 견줬어요.` : ''}${gM === 'volume' && e.bw ? ` 몸무게 ${kgf(body())}kg${cfg().body ? '' : '(기본값)'}을 넣었어요.` : ''}</p><details id="g-tbl"${openTbl ? ' open' : ''}><summary>${I.cv}표로 보기</summary>${table(pts, ms)}</details>` : '<p class="lead">기간을 더 길게 골라 보세요.</p>'}</section><button class="go" data-exi="${esc(ex)}">쓰는 근육 보기${I.cv}</button>`;
}
const rdv = (k, p) => k === 'maxSec' ? `<b class="bw">${secf(p.maxSec)}</b>` : k === 'maxKg' ? `${p.maxKg < 0 ? '<small class="as">보조</small>' : ''}${unit(n1(Math.abs(p.maxKg)), 'kg')} ${unit(p.maxReps, '번')}` : unit(n0(p[k]), k === 'volume' ? 'kg' : '번');
const table = (pts, ms) => `<table><thead><tr><th>날짜</th>${ms.map(k => `<th>${C.M[k].n}</th>`).join('')}</tr></thead><tbody>${[...pts].reverse().map(p => `<tr><td>${md2(p.date)}</td>${ms.map(k => `<td>${p[k] == null ? '-' : C.M[k].f(p[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function ticks(lo, hi) {
  if (hi - lo < 1e-9) { const g = Math.max(1, Math.abs(lo) * .05); lo -= g; hi += g; }
  const raw = Math.max((hi - lo) / 3, gM === 'maxKg' ? 0 : 1), p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw - 1e-9), a = [];
  let v = Math.floor(lo / s + 1e-9) * s; a.push(Math.round(v * 100) / 100); while (v < hi - 1e-9) { v += s; a.push(Math.round(v * 100) / 100); } return a;
}
let plotX = [];
function chart(v, pi) {
  const W = Math.min(innerWidth, 720), H = 240, n = v.length - 1, y = v.map(d => d[gM]), tk = ticks(Math.min(...y), Math.max(...y)), lo = tk[0], hi = tk[tk.length - 1];
  const lab = x => gM === 'maxSec' ? (hi >= 120 ? n1(x / 60) + '분' : x + '초') : hi >= 1e4 ? (x ? n1(x / 1e4) + '만' : '0') : n1(x), L = Math.max(...tk.map(x => lab(x).length)) * 9 + 20, R = 26;
  const a = +at(v[0].date), b = +at(v[n].date), X = d => b > a ? L + 10 + (+at(d) - a) / (b - a) * (W - L - R - 10) : (W + L) / 2, Y = z => H - 36 - (z - lo) / (hi - lo) * (H - 56), p = v.map(d => [X(d.date), Y(d[gM])]); plotX = p.map(q => q[0]);
  const yr = v[0].date.slice(0, 4) !== v[n].date.slice(0, 4), dt = d => yr ? `${d.slice(2, 4)}.${md2(d)}` : md(d);
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="${v.length}번의 기록, ${C.M[gM].f(y[0])}에서 ${C.M[gM].f(y[n])}">${tk.map(z => `<path class="gl" d="M${L} ${Y(z).toFixed(1)}H${W - 12}"/><text x="${L - 8}" y="${Y(z) + 5}" text-anchor="end">${lab(z)}</text>`).join('')}<path class="gd" d="M${p[pi][0]} 16V${H - 36}"/><path class="li" d="M${p.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L')}"/>${p.map((q, i) => i === pi || n > 30 ? '' : `<circle class="pt" cx="${q[0]}" cy="${q[1]}" r="5"/>`).join('')}<circle class="pt" cx="${p[pi][0]}" cy="${p[pi][1]}" r="13"/><circle class="ph" cx="${p[pi][0]}" cy="${p[pi][1]}" r="4"/><text x="${L}" y="${H - 9}">${dt(v[0].date)}</text>${n ? `<text x="${W - 12}" y="${H - 9}" text-anchor="end">${dt(v[n].date)}</text>` : ''}</svg>`;
}
$('#graph').addEventListener('click', e => {
  const b = e.target.closest('button'), q = b?.dataset;
  if (!b) { if (e.target.closest('.ch')) { const r = e.target.closest('.ch').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * Math.min(innerWidth, 720); gPt = plotX.reduce((m, p, i) => Math.abs(p - x) < Math.abs(plotX[m] - x) ? i : m, 0); renderGraph(); } return; }
  if (q.mode) { gMode = q.mode; renderGraph(); } else if (q.mo) month(+q.mo); else if (q.day) push('day', q.day); else if (q.one) push('one', q.one); else if ('back' in q) back(); else if (q.gm) { gM = q.gm; gPt = null; renderGraph(); }
  else if (q.to) { stack[stack.length - 1] = ['day', q.to]; dayMu = null; renderGraph(); } else if (q.mk) fromDay(q.mk);
  else if (q.off) toast(q.off === today() ? '오늘은 아직 기록이 없어요' : `${md(q.off)}, 쉬는 날이에요`, () => { show('log'); go(q.off); }, '적기');
});
const month = n => { const a = at(ym + '-01'); a.setMonth(a.getMonth() + n); const x = iso(a).slice(0, 7), lo = (K().days[0] || today()).slice(0, 7); if (x >= lo && x <= today().slice(0, 7)) { ym = x; renderGraph(); } };
$('#graph').addEventListener('toggle', e => { if (e.target.id === 'g-tbl') openTbl = e.target.open; }, true);
let swipe = null; // 달력을 옆으로 밀면 달이 바뀌어요
$('#graph').addEventListener('touchstart', e => { swipe = e.target.closest('.gr') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
$('#graph').addEventListener('touchend', e => { if (!swipe) return; const x = e.changedTouches[0].clientX - swipe[0], y = e.changedTouches[0].clientY - swipe[1]; swipe = null; if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) month(x < 0 ? 1 : -1); });

// ── 몸 화면
const rig = $('#rig'); // 3D 몸이 든 상자. 몸·그날·운동 설명 사이를 옮겨 다녀요 (WebGL은 하나만)
let b3 = null, b3state = '', sel = null, openAll = false, rigKey = '', face = 'front';
const BACK = new Set('traps_upper traps_mid traps_lower rhomboids lats_upper lats_lower erectors rotator_cuff delt_rear triceps_long triceps_lateral forearm_extensors glute_max glute_med hamstrings calves_gastro calves_soleus'.split(' '));
const PAL = { // base 안 쓴 몸, line 근육 사이 선, levels 0~4. css의 --m0, --h1~4와 같은 색
  dark: { base: '#3a4246', line: '#101415', levels: ['#3a4246', '#9d4d3a', '#d5602f', '#fb9950', '#ffe0a6'], ghost: '#3a4246', select: '#ffffff', rim: '#aeb8bd' },
  light: { base: '#cad3d6', line: '#56636a', levels: ['#cad3d6', '#ec9d80', '#d0603c', '#9c2c0e', '#4c0d02'], ghost: '#cad3d6', select: '#0d1112', rim: '#ffffff' }
};
const muName = id => ({ calves_gastro: '종아리 위쪽', calves_soleus: '종아리 아래쪽' })[id] || C.ko(id);
const dark = () => window.GYM_THEME.dark();
const lvAll = l => Object.fromEntries(D.MUSCLES.map(m => [m.id, l[m.id] || 0]));
const sideOf = (ids, w) => ids.reduce((s, i) => s + (BACK.has(i) ? 1 : -1) * (w[i] || 0), 0) > 0 ? 'back' : 'front';
const stageMsg = h => { rig.querySelector('#b3d-msg').innerHTML = h; };
const frame = () => new Promise(r => { const t = setTimeout(r, 300); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
function facing(f) { face = f; const b = $('#fb'); b.textContent = f === 'back' ? '앞 보기' : '뒤 보기'; b.dataset.face = f; }
function turn(f) { facing(f); b3?.view(f); }
function loadThree() {
  if (window.THREE) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'), t = setTimeout(() => { s.remove(); no(); }, 25e3); s.src = THREE_SRC; s.onload = () => { clearTimeout(t); window.THREE ? ok() : no(); }; s.onerror = () => { clearTimeout(t); s.remove(); no(); }; document.head.append(s); });
}
function repaint() { rigKey = ''; if (exOpen) paintEx(); else if (tab === 'graph' && stack[stack.length - 1]?.[0] === 'day') renderGraph(); else if (tab === 'body') paintBody(); else b3?.pause(); }
async function boot3d() {
  if (b3state) return; b3state = 'loading'; const box = () => rig.parentElement; box().classList.remove('off'); stageMsg('<p>3D 몸을 불러오는 중이에요</p>');
  try { await loadThree(); } catch { b3state = ''; box().classList.add('off'); stageMsg('<p>3D 몸을 불러오지 못했어요.<br>아래 목록으로는 볼 수 있어요.</p><button class="btn line" id="b3-retry">다시 불러오기</button>'); rig.querySelector('#b3-retry').onclick = boot3d; openAll = true; if (tab === 'body') paintBody(); return; }
  stageMsg('<p>3D 몸을 그리는 중이에요</p>'); await frame(); await frame(); // 안내가 먼저 보이게
  let v = null; try { v = window.Body3D.create(rig.querySelector('#b3d'), { theme: dark() ? 'dark' : 'light', spin: false, palette: PAL, onPick: id => exOpen ? exOpen.pick(id) : tab === 'graph' ? pickDay(id) : pick(id) }); } catch (e) { console.error(e); }
  stageMsg('');
  if (!v?.ok) { b3state = 'none'; box().classList.add('off'); if (!v) stageMsg('<p>이 휴대폰에서는 3D를 그릴 수 없어요.<br>아래 목록으로 봐 주세요.</p>'); openAll = true; if (tab === 'body') paintBody(); return; }
  b3 = v; b3state = 'ok'; $('#fb').hidden = false; repaint();
}
function pick(id, go) { sel = id; b3?.select(id); if (id && go) turn(BACK.has(id) ? 'back' : 'front'); paintBody(); if (id && go) $('#bodyscroll').scrollTop = 0; }
const pickClear = () => { sel = null; b3?.select(null); $('#stage').classList.remove('sel'); };
function paintBody() {
  const k = K(), r = range(), st = k.stress(r), by = st.byMuscle, any = D.MUSCLES.some(m => by[m.id].perWeek > 0), sort = [...D.MUSCLES].sort((a, b) => by[b.id].perWeek - by[a.id].perWeek);
  $$('#v-body [data-act=period]').forEach(b => { b.innerHTML = perText() + I.dn; });
  if (!exOpen && b3) { b3.setValues({}, lvAll(Object.fromEntries(D.MUSCLES.map(m => [m.id, by[m.id].level])))); if (rigKey !== 'body') { b3.setParts(null, { view: 'front', instant: true }); rigKey = 'body'; facing('front'); } b3.select(sel); }
  $('#b-head').innerHTML = any ? `${esc(josa(C.ko(sort[0].id), '을', '를'))}<br>가장 많이 썼어요` : k.days.length ? '이 기간에는<br>쉬었어요' : '아직 쓴 근육이<br>없어요';
  const row = m => `<button class="rowb" data-mu="${m.id}"><i class="m${by[m.id].level}"></i><span>${esc(muName(m.id))}</span><em>${LV[by[m.id].level]}</em></button>`; let h;
  $('#stage').classList.toggle('sel', !!sel);
  if (sel) {
    const b = by[sel];
    h = `<div class="pick"><div class="hd"><h2>${esc(muName(sel))}</h2><button class="ic" data-mu="" aria-label="선택 풀기">${I.x}</button></div><p class="lead"><i class="m${b.level}"></i>${LV[b.level]}. ${b.perWeek ? b.perWeek < .95 ? '한 주에 한 세트가 안 돼요' : `한 주에 ${n0(b.perWeek)}세트쯤 했어요` : '이 기간에는 안 썼어요'}</p>${b.top.length ? '<h3>이 운동으로 썼어요</h3>' : ''}${b.top.map(t => `<button class="er" data-exi="${esc(t.ex)}"><span class="nm">${esc(exName(t.ex))}</span><span class="dl"><b class="nu">${Math.round(t.share * 100)}</b><small>%</small></span></button>`).join('')}<button class="go" data-grow="${sel}">이 근육 키우는 운동${I.cv}</button></div>`;
  } else if (!any) h = `<div class="pad"><p class="lead">${k.days.length ? '기간을 더 길게 골라 보세요.' : '운동을 적으면 쓴 곳에 색이 켜져요.'}</p>${k.days.length ? '' : '<button class="btn plain wide" data-act="demo-on">예시 데이터로 둘러보기</button>'}</div>`;
  else h = sort.slice(0, 4).map(row).join('');
  const gt = Object.fromEntries(T.groupTotals(st).map(g => [g.group, g.perWeek]));
  $('#muscle').innerHTML = `${h}<details id="mu-all"${openAll ? ' open' : ''}><summary>${I.cv}근육 모두 보기</summary>${D.GROUPS.map(g => { const a = D.MUSCLES.filter(m => m.group === g); return a.length ? `<h3><span>${esc(g)}</span><em>한 주 ${n0(gt[g])}세트</em></h3>${a.map(row).join('')}` : ''; }).join('')}<p class="note">기록으로 계산한 추정이에요. 가벼운 세트와 거드는 근육은 덜 세요.</p></details>`;
  $('#mu-all').ontoggle = e => { openAll = e.target.open; };
}
$('#muscle').addEventListener('click', e => { const w = e.target.closest('[data-grow]'); if (w) return guideList(MID[w.dataset.grow].group, w.dataset.grow); const b = e.target.closest('[data-mu]'); if (b) pick(b.dataset.mu || null, !!b.dataset.mu); });
$('#fb').onclick = () => turn(face === 'back' ? 'front' : 'back');
function reTheme() {
  b3?.setTheme(dark() ? 'dark' : 'light'); icons();
  $$('[data-tm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tm === window.GYM_THEME.pick));
}
function icons() {
  const d = dark(); $$('.th').forEach(b => { b.classList.toggle('night', d); b.setAttribute('aria-label', d ? '화면 밝게' : '화면 어둡게'); });
}
addEventListener('gym-theme', reTheme); reTheme();

// ── 운동 설명: 이 운동이 어떤 근육을 쓰는지
const STEP = v => v >= .7 ? 3 : v >= .4 ? 2 : 1, HEAT = [0, 1, 3, 4]; // 주로·같이·조금을 몸 색과 같은 단계로
const dots = v => { const n = STEP(v); return `<span class="dots" role="img" aria-label="세 칸 중 ${n}칸">${[1, 2, 3].map(i => `<i class="${i <= n ? 'm' + HEAT[n] : ''}"></i>`).join('')}</span>`; };
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
let exOpen = null; // {id, sel, pick} 운동 설명을 보는 동안에는 3D 몸이 그 시트로 옮겨 와요
function moveRig(host) { const from = rig.parentElement; if (from === host) return; const off = from.classList.contains('off'); from.classList.remove('off'); host.append(rig); host.classList.toggle('off', off); b3?.resize(); }
const parkRig = () => moveRig($('#stage'));
function paintEx() {
  if (!b3 || !exOpen) return; const m = D.byId(exOpen.id)?.muscles || {}, ids = Object.keys(m).filter(i => m[i] >= .3 || i === exOpen.sel || !Object.values(m).some(v => v >= .3));
  b3.resume(); b3.resize(); b3.select(null); b3.setValues({}, lvAll(Object.fromEntries(ids.map(i => [i, HEAT[STEP(m[i])]])))); b3.setParts(ids, { instant: !exOpen.drawn }); if (!exOpen.drawn) facing(sideOf(ids, m)); exOpen.drawn = 1; b3.select(exOpen.sel); rigKey = 'ex';
}
const mainOf = e => Object.entries(e.muscles).sort((a, b) => b[1] - a[1]);
function bestSet(ex) { // 무게를 드는 운동은 가장 무거운 세트, 맨몸은 가장 많이 한 세트, 시간 운동은 가장 오래 한 세트
  const a = S.sets.filter(s => s.ex === ex); if (!a.length) return null; const kg = a.some(s => s.kg), key = s => s.sec != null ? [s.sec, s.kg] : kg ? [s.kg, s.reps] : [s.reps, 0];
  return { s: a.reduce((m, s) => { const x = key(s), y = key(m); return x[0] > y[0] || x[0] === y[0] && x[1] > y[1] ? s : m; }), t: a.some(s => s.sec != null) ? '가장 오래' : kg ? '가장 무겁게' : '가장 많이' };
}
// 같은 무게면 '60kg × 10, 10, 8'처럼 짧게
const brief = l => { const nw = t => `<span style="white-space:nowrap">${esc(t)}</span>`; return l.length > 1 && l[0].kg && l.every(s => s.reps && s.kg === l[0].kg) ? nw(setText(l[0])) + l.slice(1).map(s => ', ' + s.reps).join('') : l.map(s => nw(setText(s))).join(', '); };
function exSheet(id, choose, peek) { // peek: 적던 시트 위에 잠깐 열기. 닫으면 적던 것이 그대로 있어요
  const e = D.byId(id); if (!e || exOpen) return; tipUsed();
  const all = mainOf(e), g = [all.filter(x => x[1] >= .7), all.filter(x => x[1] >= .3 && x[1] < .7), all.filter(x => x[1] < .3)];
  const row = ([m, v]) => `<button data-xm="${m}" aria-pressed="false"><span>${esc(muName(m))}</span>${dots(v)}</button>`;
  const a = S.sets.filter(s => s.ex === id), dt = a.reduce((m, s) => s.date > m ? s.date : m, ''), l = a.filter(s => s.date === dt).sort((x, y) => x.ts - y.ts), b = bestSet(id);
  const d = sheet(e.name, `<div class="stage mini"></div><div class="mg">${g[0].length ? `<h3>주로 써요</h3><div class="m">${g[0].map(row).join('')}</div>` : ''}${g[1].length ? `<h3>같이 써요</h3><div class="s">${g[1].map(row).join('')}</div>` : ''}${g[2].length ? `<details class="little"><summary>${I.cv}조금 쓰는 곳 ${g[2].length}개</summary><div class="s">${g[2].map(row).join('')}</div></details>` : ''}${all.length ? '<p class="hint">근육을 누르면 몸에서 어디인지 보여요.</p>' : '<p>등록된 근육이 없어요.</p>'}</div>
<dl class="rec">${l.length ? `<dt>지난번</dt><dd>${brief(l)}<small>${mdy(dt)}</small></dd><dt>${b.t}</dt><dd>${esc(setText(b.s))}<small>${mdy(b.s.date)}</small></dd>` : '<dt>내 기록</dt><dd>아직 없어요</dd>'}</dl>${l.length && !peek && !choose ? `<button class="go" id="ex-one">얼마나 늘었는지 보기${I.cv}</button>` : ''}`,
    `<button class="btn act grow" id="ex-go">${peek ? '돌아가기' : choose ? '이 운동 고르기' : '이 운동 기록하기'}</button>`, { cls: 'tall', onclose: () => { exOpen = null; rigKey = ''; parkRig(); if (tab === 'body') { paintBody(); if (sel) turn(BACK.has(sel) ? 'back' : 'front'); } else if (tab === 'graph') renderGraph(); else b3?.pause(); } });
  exOpen = { id, sel: null }; moveRig(d.querySelector('.stage'));
  const mark = () => $$('[data-xm]', d).forEach(x => x.setAttribute('aria-pressed', x.dataset.xm === exOpen.sel));
  exOpen.pick = m => { if (m && !e.muscles[m]) { toast(`${josa(muName(m), '은', '는')} 이 운동에서 거의 안 써요`); m = null; } exOpen.sel = m; paintEx(); mark(); const x = m && d.querySelector(`[data-xm="${m}"]`); if (x) { const t = x.closest('details'); if (t) t.open = true; } };
  d.querySelector('.mg').onclick = ev => { const x = ev.target.closest('[data-xm]'); if (!x) return; const m = x.dataset.xm === exOpen.sel ? null : x.dataset.xm; exOpen.pick(m); if (m) { turn(BACK.has(m) ? 'back' : 'front'); d.querySelector('.b').scrollTop = 0; } };
  d.querySelector('#ex-go').onclick = () => { if (peek) return d.close(); closeAll(d); if (choose) choose(); else { if (tab !== 'log') show('log'); manual(id); } };
  const one = d.querySelector('#ex-one'); if (one) one.onclick = () => { $$('dialog[open]').forEach(y => y.close()); push('one', id); };
  function closeAll(x) { if (!choose) $$('dialog[open]').forEach(y => y.close()); else x.close(); }
  if (b3) paintEx(); else boot3d();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-exi],[data-look]'); if (b) b.dataset.look ? exSheet(b.dataset.look, null, true) : exSheet(b.dataset.exi); });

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
    const xs = D.all().filter(e => !e.hidden).map(e => ({ e, v: Math.max(0, ...ids.map(i => e.muscles[i] || 0)) })).filter(x => x.v >= .4).sort((a, b) => b.v - a.v || (b.v >= top(b.e)) - (a.v >= top(a.e)) || (cnt[b.e.id] || 0) - (cnt[a.e.id] || 0));
    const row = ({ e, v }) => `<button data-exi="${esc(e.id)}"><b>${esc(e.name)}</b><span>${esc(mainOf(e).filter(x => x[1] >= .7).slice(0, 3).map(x => muName(x[0])).join(', '))}</span>${dots(v)}</button>`;
    const a = xs.filter(x => x.v >= .7), b = xs.filter(x => x.v < .7), nm = f ? muName(f) : group;
    d.querySelector('.xl').innerHTML = (a.length ? `<h3>${esc(josa(nm, '을', '를'))} 주로 쓰는 운동</h3>${a.map(row).join('')}` : `<p style="padding:14px 0">${esc(josa(nm, '을', '를'))} 주로 쓰는 운동은 목록에 없어요.</p>`) + (b.length ? `<h3>${esc(josa(nm, '을', '를'))} 같이 쓰는 운동</h3>${b.map(row).join('')}` : ''); d.querySelector('.b').scrollTop = 0;
  };
  d.querySelector('.filt').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { draw(b.dataset.f); d.querySelector('h2').textContent = b.dataset.f ? `${muName(b.dataset.f)} 키우는 운동` : `${group} 운동`; } };
  draw(only); if (only) d.querySelector(`[data-f="${only}"]`).scrollIntoView({ inline: 'center', block: 'nearest' });
}

// ── 화면 바꾸기
function render() { if (tab === 'log') renderDay(); else if (tab === 'graph') renderGraph(); else paintBody(); }
function show(t) {
  if (!['log', 'graph', 'body'].includes(t)) t = 'log'; if (t !== tab) hideToast(); if (t === 'graph' && tab === 'graph' && stack.length) stack.length = 0; tab = t; if (t !== 'log') { mic.drop(); if ($('#app').classList.contains('typing')) closeType(); }
  for (const k of ['log', 'graph', 'body']) $('#v-' + k).hidden = k !== t;
  $$('#tabs button').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#app').dataset.v = t; if (t !== 'graph' && !exOpen) { parkRig(); rigKey = ''; } render(); watch(); restPos();
  if (t === 'body') { if (b3) { b3.resume(); b3.resize(); } else boot3d(); } else if (t === 'log' && !exOpen) b3?.pause();
}

// ── 쉬는 시간 그리기. 늘 왼쪽 아래 같은 자리예요 (기록 화면에서는 원판 왼쪽)
$('#rest').innerHTML = `<div class="rt1"><button id="rest-t"><b></b><span></span></button><button class="ic" id="rest-k" aria-label="글로 적기">${ico('<rect x="2.5" y="6" width="19" height="12"/><path d="M6 10h.1M10 10h.1M14 10h.1M18 10h.1M8 14.500h8"/>')}</button></div><div class="rt2"><button data-r="-30" aria-label="30초 줄이기">−30</button><button data-r="30" aria-label="30초 늘리기">+30</button><button data-r="0" aria-label="쉬는 시간 넘기기">넘기기</button></div>`;
const mmss = v => `${Math.floor(v / 60)}:${pad(v % 60)}`;
function paintRest(v) {
  const el = $('#rest'), was = el.hidden; el.hidden = !v; $('#app').classList.toggle('resting', !!v); $('#app').classList.toggle('over', v?.phase === 'over'); if (!v) { if (!was) restPos(); return; }
  const b = $('#rest-t'), t = v.phase === 'over' ? '다음 세트' : mmss(v.left), p = v.phase === 'over' ? `${secf(v.rested)} 쉬었어요` : v.phase === 'hold' ? '멈췄어요' : v.prev && v.prev < 900 ? `아까 ${secf(v.prev)} 쉼` : '쉬는 중';
  if (b.children[0].textContent !== t) b.children[0].textContent = t; if (b.children[1].textContent !== p) b.children[1].textContent = p;
  b.setAttribute('aria-label', v.phase === 'over' ? '다음 세트. 누르면 닫혀요' : `남은 시간 ${secf(v.left)}, 누르면 ${v.phase === 'hold' ? '이어 가요' : '멈춰요'}`); el.dataset.ph = v.phase;
  $('#b-mic .rg').style.strokeDashoffset = v.phase === 'over' ? 0 : 100 - v.frac * 100; if (was) restPos();
}
function restPos() { const ty = $('#app').classList.contains('typing'); $('#rest').style.bottom = ty ? $('#composer').offsetHeight + 'px' : ''; }
$('#rest').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'rest-k') return openType(); if (b.id === 'rest-t') return $('#rest').dataset.ph === 'over' ? RT.stop() : RT.toggle(); const v = +b.dataset.r; v ? RT.add(v) : RT.stop(); };

// ── 설정
const backupJson = () => JSON.stringify({ app: 'gym', v: 1, exported: new Date().toISOString(), sets: real.sets, custom: real.custom, routines: real.routines, deleted: real.deleted, settings: { body: real.settings.body, alias: real.settings.alias, rest: real.settings.rest, lastw: real.settings.lastw } });
// 공유는 .json을 받지 않는 휴대폰이 많아, 안 되면 .txt로 보내요 (불러오기는 둘 다 돼요)
function shareFile() {
  for (const [x, type] of [['json', 'application/json'], ['txt', 'text/plain']]) try { const f = new File([backupJson()], `운동기록-${today()}.${x}`, { type }); if (navigator.canShare?.({ files: [f] })) return f; } catch { }
  return null;
}
function settings() {
  const c = cfg(), sw = (id, on, t, n) => `<button class="sw" id="${id}" role="switch" aria-checked="${on}"><b>${t}</b><i></i></button><p class="note">${n}</p>`;
  const d = sheet('설정', `<div class="set"><h3>화면 밝기</h3><div class="two" id="s-theme" role="group" aria-label="화면 밝기">${[['light', '낮'], ['dark', '밤'], ['auto', '휴대폰대로']].map(([k, t]) => `<button data-tm="${k}" aria-pressed="${window.GYM_THEME.pick === k}">${t}</button>`).join('')}</div></div>
<div class="set" id="s-rest"></div>
${SOLO ? `<div class="set" id="s-solo"${solo.installed() ? ' hidden' : ''}><h3>앱으로 설치</h3><p class="note">홈 화면에서 바로 열고, 인터넷이 없어도 써요. 버튼이 안 보이면 Chrome 메뉴(⋮)의 ‘홈 화면에 추가’를 눌러 주세요.</p><button class="btn act" id="s-inst"${window.GYM_INSTALL ? '' : ' hidden'}>앱으로 설치</button></div>` : `<div class="set">${sw('s-sync', c.sync, '온라인 저장', 'Chrome과 Claude 앱 어디서 열어도 같은 기록이 보여요. 이 앱 페이지를 지우면 온라인 기록도 함께 지워져요.')}<p id="sync-why" style="margin-top:6px;font-weight:700"></p><button class="link" id="s-wipe" ${c.sync ? 'hidden' : ''}>온라인에 올린 기록 지우기</button></div>`}
<div class="set">${sw('s-quick', c.quick, '확실하면 바로 저장', '모두 알아들었을 때는 확인 화면 없이 바로 적어요.')}</div>
<div class="set"><h3>몸무게</h3><p class="note">턱걸이 같은 맨몸 운동을 계산할 때 써요. 비워 두면 70kg으로 계산해요. 이 휴대폰에만 남아요.</p>${numIn('s-body', c.body, 'kg', 'decimal', '몸무게')}</div>
<div class="set"><h3>백업</h3><p class="note">지금 내 기록은 ${n0(real.sets.length)}세트예요. ${SOLO ? '기록은 이 휴대폰의 Chrome 안에만 있어요. Chrome 데이터를 지우거나 휴대폰을 바꾸면 사라지니 파일로 남겨 두세요.' : '가끔 파일로 남겨 두면 안심돼요.'}</p><button class="btn line" id="s-save">백업 파일 저장</button>${SOLO && shareFile() ? '<button class="btn line" id="s-share">다른 앱으로 보내기</button>' : ''}<button class="btn line" id="s-load">백업 불러오기</button>${kept().length ? '<button class="btn line" id="s-kept">읽지 못한 원본 보기</button>' : ''}<div id="s-io"></div><input type="file" id="s-file" class="sr" tabindex="-1" aria-label="백업 파일" accept=".json,application/json,text/plain"></div>
<div class="set" id="s-custom"></div>
<div class="set"><h3>예시 데이터</h3><button class="btn line" id="s-demo">${demo ? '예시 나가기' : '예시 데이터로 둘러보기'}</button></div>
${SOLO ? '<div class="set"><h3>말로 적기</h3><p class="note">말한 소리는 글로 바꾸려고 Chrome이 Google에 보내요. 이 앱은 소리를 저장하지 않아요. 글로 적으면 아무것도 보내지 않아요.</p></div>' : ''}
<div class="set"><h3>전체 삭제</h3><p class="note">기록과 루틴, 내가 만든 운동을 모두 지워요. 되돌릴 수 없어요.</p><button class="btn line" id="s-del">전체 삭제</button><div id="s-delbox"></div></div>`, '', { cls: 'tall' }); restSet(d.querySelector('#s-rest'));
  const q = s => d.querySelector(s), io = q('#s-io'); paintSync();
  q('#s-theme').onclick = e => { const b = e.target.closest('[data-tm]'); if (b) window.GYM_THEME.set(b.dataset.tm); };
  if (SOLO) { q('#s-inst').onclick = () => solo.install(); if (q('#s-share')) q('#s-share').onclick = async () => { try { await navigator.share({ files: [shareFile()], title: '운동 기록 백업' }); setCfg('backup', Date.now()); notice(); toast('백업을 보냈어요'); } catch (e) { if (e?.name !== 'AbortError') toast('보내지 못했어요. 백업 파일 저장을 눌러 주세요'); } }; }
  else q('#s-sync').onclick = () => { setCfg('sync', !cfg().sync); cloud.apply(); };
  if (!SOLO) q('#s-wipe').onclick = () => confirmSheet('온라인 기록을 지울까요?', '온라인 사본만 지워요. 휴대폰 기록은 그대로 남아요. 다른 기기에서 온라인 저장이 켜져 있으면 그 기기의 기록이 다시 올라갈 수 있어요.', '온라인에서 지우기', () => (toast('온라인 기록을 지우고 있어요'), cloud.wipe().then(n => toast(n ? '온라인 기록을 지웠어요' : '온라인에 올린 기록이 없어요'), e => toast(e instanceof Error ? e.message : '지우지 못했어요. 잠시 뒤 다시 해 주세요.'))));
  q('#s-quick').onclick = e => { setCfg('quick', !cfg().quick); e.currentTarget.setAttribute('aria-checked', cfg().quick); };
  q('#s-body').onchange = e => { const v = read(e.target); if (e.target.value.trim() && !(v >= 20 && v <= 400)) { toast('20에서 400 사이로 적어 주세요'); e.target.value = cfg().body ?? ''; return; } setCfg('body', v || null); kc = null; render(); };
  const copyBox = (why, raw) => { io.innerHTML = `<p class="note" style="margin-top:10px">${esc(why)} 아래 글을 복사해 메모장 같은 곳에 붙여 두세요.</p><textarea id="s-out" readonly aria-label="백업 글"></textarea><button class="btn line" id="s-copy">복사</button>`; q('#s-out').value = raw || backupJson(); q('#s-copy').onclick = () => { const t = q('#s-out'); (navigator.clipboard?.writeText(t.value) || Promise.reject()).then(() => toast('복사했어요'), () => { t.focus(); t.select(); toast('글을 길게 눌러 복사해 주세요'); }); }; };
  if (q('#s-kept')) q('#s-kept').onclick = () => copyBox('읽지 못해 따로 보관한 원본이에요.', kept().map(k => localStorage.getItem(k)).join('\n'));
  const dl = use('downloads');
  q('#s-save').onclick = async () => {
    if (SOLO) {
      const u = URL.createObjectURL(new Blob([backupJson()], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = `운동기록-${today()}.json`; d.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4);
      setCfg('backup', Date.now()); notice(); toast('백업 파일을 내려받아요. 다운로드 폴더를 봐 주세요'); return;
    }
    const x = await Promise.race([dl, new Promise(r => setTimeout(r, 4000))]); if (!x) return copyBox('여기서는 파일로 저장할 수 없어요.');
    try { await x.save({ filename: `운동기록-${today()}.json`, data: backupJson() }); toast('백업 파일을 내보냈어요'); } catch (e) { if (e?.code === 'declined') toast('저장하지 않았어요'); else copyBox('파일로 저장하지 못했어요.'); }
  };
  q('#s-load').onclick = () => {
    if (demo) { toast('예시에서 나간 뒤에 불러와 주세요'); return; }
    io.innerHTML = `<button class="btn line" id="s-pick">파일 고르기</button><textarea id="s-in" aria-label="백업 글" placeholder="또는 복사해 둔 백업 글을 여기에 붙여 넣어요"></textarea><button class="btn ink" id="s-go">붙여 넣은 글 불러오기</button><p id="s-err" role="status" style="margin-top:10px;font-weight:700"></p>`;
    const run = t => { const m = importText(t); q('#s-err').textContent = m.msg; if (m.ok) { q('#s-in').value = ''; customList(); } };
    q('#s-pick').onclick = () => q('#s-file').click(); q('#s-go').onclick = () => run(q('#s-in').value);
    q('#s-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; const t = f.size > 3e7 ? '' : await f.text(); e.target.value = ''; run(t); };
  };
  const customList = () => { const b = q('#s-custom'); if (!b) return; const mine = S.custom.filter(e => !e.hidden); b.hidden = !mine.length; b.innerHTML = `<h3>내가 만든 운동</h3>${mine.map(e => `<div class="rowb"><button class="grow" data-ce="${e.id}">${esc(e.name)}</button><button class="link" data-cd="${e.id}">지우기</button></div>`).join('')}`; }; customList();
  q('#s-custom').onclick = e => {
    const a = e.target.closest('[data-ce]'), b = e.target.closest('[data-cd]'), x = S.custom.find(c => c.id === (a?.dataset.ce || b?.dataset.cd)); if (!x) return;
    if (a) return exForm(x, x.name, customList); const n = S.sets.filter(s => s.ex === x.id).length;
    if (n) return toast(`이 운동으로 적은 ${n}세트가 있어 지울 수 없어요`); const ro = S.routines.find(r => r.items.some(i => i.ex === x.id)); if (ro) return toast(`‘${ro.name}’ 루틴에 들어 있어 지울 수 없어요`);
    S.custom = S.custom.filter(c => c !== x); S.deleted[x.id] = { u: bump(x), m: today().slice(0, 7) }; changed(); customList();
    toast(`${x.name} 운동을 지웠어요`, () => { const u = (S.deleted[x.id]?.u || 0) + 1; delete S.deleted[x.id]; S.custom = S.custom.filter(c => c.id !== x.id).concat({ ...x, u: Math.max(bump(x), u) }); changed(); customList(); });
  };
  q('#s-demo').onclick = () => { d.close(); setDemo(!demo); };
  q('#s-del').onclick = () => {
    if (demo) { toast('예시에서 나간 뒤에 할 수 있어요'); return; }
    q('#s-delbox').innerHTML = `<label class="fld"><span>정말 지우려면 ‘삭제’라고 적어 주세요</span><input type="text" id="s-word" autocomplete="off"></label><p class="note">${SOLO ? '백업 파일이 없으면 다시 가져올 수 없어요.' : cfg().sync ? '온라인에 올린 기록도 함께 지워져요.' : '온라인에 올린 적이 있다면 그 기록은 남아요. 온라인 저장을 다시 켤 때 어떻게 할지 물어볼게요.'}</p><button class="btn ink" id="s-delgo" disabled>${n0(real.sets.length)}세트 모두 지우기</button>`;
    q('#s-word').oninput = e => { q('#s-delgo').disabled = e.target.value.trim() !== '삭제'; };
    q('#s-delgo').onclick = () => {
      pull(); const w = SOLO || cfg().sync ? {} : { w: 1 }; [...real.sets, ...real.custom, ...real.routines].forEach(s => { real.deleted[s.id] = { u: bump(s), m: (s.date || today()).slice(0, 7), ...w }; });
      real.sets = []; real.custom = []; real.routines = []; setPlan(null); RT.stop(); real.batches = []; stamp('batches'); real.settings.alias = {}; stamp('alias'); changed(); d.close(); toast('모두 지웠어요');
    };
    q('#s-delbox').scrollIntoView({ block: 'end' });
  };
}
// 운동 사이 쉬는 시간
const restCfg = () => { if (!cfg().rest.on) RT.stop(); };
function restSet(box) {
  const set = o => { setCfg('rest', { ...cfg().rest, ...o }); restCfg(); draw(); };
  const clock = (k, v, name) => `<div class="stp"><button type="button" data-rs="${esc(k)}" data-d="-15" aria-label="${esc(name)} 15초 줄이기"${v <= 30 ? ' disabled' : ''}>${I.minus}</button><p class="nu">${mmss(v)}</p><button type="button" data-rs="${esc(k)}" data-d="15" aria-label="${esc(name)} 15초 늘리기"${v >= 300 ? ' disabled' : ''}>${I.plus}</button></div>`;
  const sw = (k, on, t) => `<button class="sw sm" data-rw="${k}" role="switch" aria-checked="${on}"><b>${t}</b><i></i></button>`;
  const draw = () => {
    const r = cfg().rest, own = Object.keys(r.ex).filter(x => D.byId(x));
    box.innerHTML = `<button class="sw" data-rw="on" role="switch" aria-checked="${r.on}"><b>쉬는 시간 재기</b><i></i></button><p class="note">세트를 적으면 저절로 시작해요.</p>` + (!r.on ? '' : `${clock('', r.sec, '쉬는 시간')}${own.map(x => `<div class="own"><b>${esc(exName(x))}</b><button class="link" data-rx="${esc(x)}">빼기</button></div>${clock(x, r.ex[x], exName(x))}`).join('')}<button class="btn line wide" data-radd>${I.plus}운동마다 다르게</button>${sw('sound', r.sound, '끝나면 소리')}${sw('vib', r.vib, '끝나면 진동')}${navigator.wakeLock ? sw('awake', r.awake, '쉬는 동안 화면 켜 두기') : ''}<p class="note warn">화면을 끄거나 다른 앱을 보면 소리가 안 날 수 있어요. 돌아오면 남은 시간은 맞아요.</p>`);
  }; draw();
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset, r = cfg().rest;
    if (q.rw) { set({ [q.rw]: !r[q.rw] }); if (cfg().rest[q.rw] && (q.rw === 'sound' || q.rw === 'vib')) RT.try(q.rw); box.querySelector(`[data-rw=${q.rw}]`)?.focus(); }
    else if ('rs' in q) { const v = Math.max(30, Math.min(300, (q.rs ? r.ex[q.rs] : r.sec) + +q.d)); set(q.rs ? { ex: { ...r.ex, [q.rs]: v } } : { sec: v }); }
    else if (q.rx) { const x = { ...r.ex }; delete x[q.rx]; set({ ex: x }); }
    else if ('radd' in q) picker('어떤 운동을 다르게 쉴까요?', id => set({ ex: { ...cfg().rest.ex, [id]: cfg().rest.ex[id] || Math.min(300, cfg().rest.sec + 30) } }));
  };
}
function importText(t) {
  let o; try { o = JSON.parse(String(t).trim()); } catch { return { msg: '백업 글이 아니에요. 처음부터 끝까지 복사했는지 봐 주세요.' }; }
  if (!o || o.v !== 1 || !Array.isArray(o.sets)) return { msg: '이 앱의 백업이 아니에요. 아무것도 바꾸지 않았어요.' };
  const sets = o.sets.map(cleanSet).filter(Boolean), custom = (Array.isArray(o.custom) ? o.custom : []).map(cleanEx).filter(Boolean), routines = (Array.isArray(o.routines) ? o.routines : []).map(cleanRoutine).filter(Boolean), newR = routines.filter(r => !real.routines.some(x => x.id === r.id)).length, bad = o.sets.length - sets.length, have = new Set(real.sets.map(s => s.id));
  // 직접 불러온 것이니, 온라인을 포함해 전에 남은 '지운 표시'보다 우선해요(r). 고친 내용은 더 나중 것이 그대로 이겨요
  const live = f => f.map(x => ({ ...x, r: Math.max(Date.now(), (real.deleted[x.id]?.u || 0) + 1) }));
  pull(); merge(real, { sets: live(sets), custom: live(custom), routines: live(routines), deleted: {} }); if (!cfg().body && num(o.settings?.body, 20, 400)) setCfg('body', o.settings.body);
  if (!real.st.rest && o.settings?.rest) { setCfg('rest', cleanRest(o.settings.rest)); restCfg(); } if (!real.st.lastw && typeof o.settings?.lastw === 'boolean') setCfg('lastw', o.settings.lastw);
  // 배운 운동 이름: 아는 운동만 받고, 이 휴대폰에서 고른 것은 그대로 둬요
  useCustom(real.custom); const al = o.settings?.alias, mine = cfg().alias, more = {};
  if (al && typeof al === 'object' && !Array.isArray(al)) for (const [k, v] of Object.entries(al).slice(0, 1000)) { const n = norm(k); if (n && n.length <= 60 && typeof v === 'string' && !Object.hasOwn(mine, n) && D.byId(v) && !D.byId(v).hidden) more[n] = v; }
  if (Object.keys(more).length) setCfg('alias', { ...more, ...mine });
  const add = sets.filter(s => !have.has(s.id)).length; if (SOLO) setCfg('nag', Date.now()); changed();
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
  return { ...blank(), sets: out, routines: [ro('r_x1', '가슴 하는 날', 'bench incl fly push'), ro('r_x2', '등 하는 날', 'pd row pull curl'), ro('r_x3', '다리 하는 날', 'sq lp lc calf plank')] };
}
function setDemo(on) {
  rollover(); if (on === demo) return; mic.drop(); hideToast();
  if (on) { saveDraft(); demo = true; S = sample(); planDemo = null; draft.value = ''; } else { demo = false; S = real; draft.value = draftMem; toast('내 기록으로 돌아왔어요'); }
  useCustom(S.custom); RT.stop(); stack.length = 0; gPart = ''; ym = today().slice(0, 7); pickClear(); day = today(); closeType(); grow(); paintBanner(); render(); $$('.scroller').forEach(e => { e.scrollTop = 0; }); if (!on) cloud.wake(); watch();
}

// ── 혼자 쓰는 웹사이트(SOLO)일 때: 설치, 오프라인, 백업 알림
const solo = (() => {
  if (!SOLO) return { saved() { }, notice: () => null };
  let reg = null, wait = null, going = false, asked = false;
  const installed = () => matchMedia('(display-mode: standalone)').matches;
  const offer = w => { if (!w || !navigator.serviceWorker.controller) return; wait = w; notice(); };
  if ('serviceWorker' in navigator && isSecureContext && top === self) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => {
      reg = r; offer(r.waiting);
      r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); });
    }).catch(e => console.warn('오프라인 준비 실패', e));
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (going) location.reload(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg?.update().catch(() => { }); });
  }
  addEventListener('gym-install', () => { const b = $('#s-inst'); if (b) b.hidden = !window.GYM_INSTALL; });
  const DAY = 864e5;
  return {
    installed,
    saved() { if (asked || !real.sets.length) return; asked = true; navigator.storage?.persist?.().catch(() => { }); }, // 브라우저가 기록을 함부로 치우지 않게 부탁해요
    async install() { const e = window.GYM_INSTALL; if (!e) return; window.GYM_INSTALL = null; e.prompt(); const r = await e.userChoice; $('#s-inst')?.toggleAttribute('hidden', true); if (r?.outcome === 'accepted') toast('홈 화면에 앱을 만들고 있어요'); },
    notice() { // 한 줄로, 가장 중요한 것 하나만
      if (wait && canWrite && storeBad !== FULL) return { t: '새 버전이 나왔어요.', b: '바꾸기', go() { saveDraft(); going = true; wait.postMessage('go'); } };
      const base = Math.max(cfg().backup || 0, cfg().nag || 0), fresh = real.sets.filter(s => s.u > base); if (!fresh.length) return null;
      const from = base || Math.min(...fresh.map(s => s.u)); if (fresh.length < 30 && Date.now() - from < 14 * DAY) return null;
      return { t: '기록을 파일로 백업해 두세요.', b: '백업', go: settings, x() { setCfg('nag', Date.now()); notice(); } };
    }
  };
})();
function notice() {
  const n = demo ? null : solo.notice(), p = $('#notice'); p.hidden = !n; if (!n) { p.innerHTML = ''; return; }
  p.innerHTML = `<span>${esc(n.t)}</span><button class="link">${esc(n.b)}</button>${n.x ? `<button class="ic" aria-label="알림 닫기">${I.x}</button>` : ''}`;
  p.children[1].onclick = n.go; if (n.x) p.children[2].onclick = n.x;
}

// ── 연결
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act],[data-tab],[data-set],[data-slot],[data-plan],[data-more],[data-eg],[data-go]'); if (!b || b.closest('dialog')) return; const q = b.dataset;
  if (held) { held = 0; return; } if ((q.set || q.slot || q.more) && Date.now() - tapped < 350) return; // 두 번 누른 것은 한 번으로
  if (q.tab) show(q.tab); else if (q.set) editSet(q.set); else if (q.more) manual(q.more, true); else if (q.go) { if (tab !== 'log') show('log'); go(q.go); }
  else if (q.slot) doSlot(...q.slot.split(',').map(Number)); else if (q.plan) slotSheet(+q.plan);
  else if (q.eg) { setDraft(q.eg); write(); }
  else ({ settings, guide, period, routines, key: calKey, part: partPick, 'plan-off': planOff, theme: () => window.GYM_THEME.set(dark() ? 'light' : 'dark'), manual: () => picker('운동 고르기', id => manual(id)), 'demo-on': () => setDemo(true), 'demo-off': () => setDemo(false), seen: () => { try { localStorage.setItem('gym.seen', unseen()); } catch { } paintBanner(); } })[q.act]?.();
});
let held = 0, holdT = 0; // 흐린 원판을 길게 누르면 숫자를 바꿔서 적어요
$('#day').addEventListener('pointerdown', e => { held = 0; clearTimeout(holdT); const b = e.target.closest('[data-slot]'); if (!b) return; const x = e.clientX, y = e.clientY, off = () => { clearTimeout(holdT); removeEventListener('pointermove', mv); }, mv = v => { if (Math.hypot(v.clientX - x, v.clientY - y) > 10) off(); }; addEventListener('pointermove', mv); ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, off, { once: true })); holdT = setTimeout(() => { off(); held = 1; addEventListener('pointerup', () => setTimeout(() => { held = 0; }, 50), { once: true }); slotSheet(...b.dataset.slot.split(',').map(Number)); }, 450); });
$('#day').addEventListener('contextmenu', e => { if (e.target.closest('[data-slot]')) e.preventDefault(); });
$('#d-prev').onclick = () => go(shift(day, -1)); $('#d-next').onclick = () => go(shift(day, 1));
$('#d-pick').onclick = () => {
  const ds = [...new Set(S.sets.map(s => s.date))].sort().reverse(), d = sheet('날짜 고르기', `<input type="date" id="dp" aria-label="날짜" max="${today()}" value="${day}"><button class="btn line wide" style="margin-top:10px" id="dp-t">오늘로 가기</button><div class="plist">${ds.length ? '<h3>운동한 날</h3>' : ''}${ds.slice(0, 60).map(x => { const g = [...byEx(S.sets.filter(s => s.date === x)).keys()]; return `<button data-d="${x}">${mdy(x)} (${WD[at(x).getDay()]})<span>${esc(exName(g[0]))}${g.length > 1 ? ` 외 ${g.length - 1}` : ''}</span></button>`; }).join('')}</div>`);
  d.querySelector('#dp').onchange = e => { if (okDate(e.target.value) && e.target.value <= today()) { d.close(); go(e.target.value); } };
  d.querySelector('#dp-t').onclick = () => { d.close(); go(today()); }; d.querySelector('.plist').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { d.close(); go(b.dataset.d); } };
};
draft.addEventListener('input', () => { saveDraft(); grow(); });
draft.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); write(); } });
$('#b-write').onclick = () => { mic.drop(); write(); };
addEventListener('storage', e => { // 다른 탭이 저장했을 때
  if (e.key === PLAN) { loadPlan(); if (!demo && tab === 'log') renderDay(); return; }
  if (e.key !== KEY || !e.newValue || e.newValue === lastRaw) return; pull(); if (!demo) { useCustom(real.custom); render(); }
  $('#s-quick')?.setAttribute('aria-checked', cfg().quick); const b = $('#s-body'); if (b && b !== document.activeElement) b.value = cfg().body ?? ''; cloud.apply(); restCfg();
});
addEventListener('online', () => cloud.wake());
setInterval(() => { if (document.hidden) return; rollover(); cloud.wake(6e4); }, 2e4);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { b3?.pause(); return; } if (tab === 'body' || exOpen || $('#dstage #rig')) b3?.resume();
  rollover(); cloud.wake();
});
addEventListener('hashchange', () => show({ '#graph': 'graph', '#body': 'body' }[location.hash] || 'log'));

function start(hot) {
  load(); loadPlan(); if (plan && plan.date !== today()) setPlan(null); const h = hot && typeof hot === 'object' ? hot : {};
  if (h.data) try { mergeStore(real, parseStore(h.data).r); } catch { }
  let dr = ''; try { dr = localStorage.getItem(DRAFT) || ''; } catch { } draft.value = draftMem = typeof h.draft === 'string' && h.draft ? h.draft : dr;
  if (okDate(h.day) && h.day <= today()) day = h.day;
  useCustom(S.custom); paintBanner(); if (draft.value.trim()) openType(false); else grow(); RT.init({ cfg: () => cfg().rest, paint: paintRest }); show(h.tab || { '#graph': 'graph', '#body': 'body' }[location.hash] || 'log'); cloud.run();
}
try { window.claude?.hot?.snapshot?.(() => ({ tab, day, draft: demo ? draftMem : draft.value, data: canWrite ? null : JSON.stringify(real) })); } catch { }
window.__gym = { mic, merge, cloud, get S() { return S; }, get real() { return real; }, get b3() { return b3; }, get plan() { return getPlan(); }, get K() { return K(); }, get stack() { return stack; } }; // 시험용
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
})();
