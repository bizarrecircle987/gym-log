/* 운동 기록 화면. GymData / GymParser / GymStats / Body3D 를 엮어요.
   저장: 휴대폰(localStorage 'gym.v1')에 먼저, 이어서 온라인 사본(data/users/<id>, 한 달에 문서 하나). */
(() => {
'use strict';
const D = window.GymData, P = window.GymParser, T = window.GymStats;
const $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SOLO = window.GYM_SOLO === true; // Claude 없이 혼자 쓰는 웹사이트
const KEY = 'gym.v1', DRAFT = 'gym.draft', THREE_SRC = 'vendor/three.min.js';
const LV = ['없음', '적음', '보통', '충분', '많음'], WD = '일월화수목금토';
const DEF = { quick: false, body: null, sync: true, backup: 0, nag: 0, range: { key: '1m', from: '', to: '' }, alias: {} };
const ico = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = { x: ico('<path d="M5 5l14 14M19 5L5 19"/>'), plus: ico('<path d="M12 5v14M5 12h14"/>'), minus: ico('<path d="M5 12h14"/>'), info: ico('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.100"/>'), cv: '<svg class="cv" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4l8 8-8 8"/></svg>' };

// ── 날짜와 숫자
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const shift = (s, n) => { const d = at(s); d.setDate(d.getDate() + n); return iso(d); };
const okDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && iso(at(s)) === s;
const md = s => { const d = at(s); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };
const mdy = s => (s.slice(0, 4) === today().slice(0, 4) ? '' : s.slice(0, 4) + '년 ') + md(s);
const n0 = v => Math.round(v).toLocaleString('ko-KR');
const n1 = v => (Math.round(v * 10) / 10).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
const kgf = v => (Math.round(v * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
const secf = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return [h && h + '시간', m && m + '분', (r || !s) && r + '초'].filter(Boolean).join(' '); };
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
const blank = () => ({ v: 1, sets: [], custom: [], settings: structuredClone(DEF), deleted: {}, batches: [], st: {} });
/* id마다 가장 나중(u) 것이 이겨요. 지운 표시가 더 나중이면 지워진 채로 남아요. */
function merge(to, from) {
  let changed = 0;
  for (const [k, v] of Object.entries(from.deleted || {})) if (!to.deleted[k] || to.deleted[k].u < v.u) { to.deleted[k] = v; changed++; }
  for (const f of ['sets', 'custom']) {
    const m = new Map(to[f].map(x => [x.id, x]));
    for (const x of from[f] || []) {
      const y = m.get(x.id); if (!y) { m.set(x.id, x); changed++; continue; }
      const n = y.u < x.u ? x : y, r = Math.max(x.r || 0, y.r || 0);
      if (n !== y || r !== (y.r || 0)) { m.set(x.id, r ? { ...n, r } : n); changed++; }
    }
    const used = f === 'custom' ? new Set(to.sets.map(s => s.ex)) : null;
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
const FIELDS = ['quick', 'body', 'sync', 'range', 'alias', 'backup', 'nag'];
function parseStore(raw) {
  const o = JSON.parse(raw);
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.sets)) throw Error('format');
  const r = blank(), g = o.settings || {}, cs = Array.isArray(o.custom) ? o.custom : [];
  r.sets = o.sets.map(cleanSet).filter(Boolean); r.custom = cs.map(cleanEx).filter(Boolean); r.deleted = cleanDel(o.deleted);
  r.batches = (Array.isArray(o.batches) ? o.batches : []).filter(Array.isArray).slice(-20);
  Object.assign(r.settings, { quick: g.quick === true, body: num(g.body, 20, 400) ? g.body : null, sync: g.sync !== false, backup: num(g.backup, 0, 1e14) ? g.backup : 0, nag: num(g.nag, 0, 1e14) ? g.nag : 0 });
  if (g.range && ['1w', '1m', '3m', '1y', 'custom'].includes(g.range.key)) r.settings.range = { key: g.range.key, from: okDate(g.range.from) ? g.range.from : '', to: okDate(g.range.to) ? g.range.to : '' };
  if (g.alias && typeof g.alias === 'object') for (const k of Object.keys(g.alias)) if (typeof g.alias[k] === 'string') r.settings.alias[k] = g.alias[k];
  for (const k of [...FIELDS, 'batches']) if (num(o.st?.[k], 1, 1e14)) r.st[k] = o.st[k];
  return { r, lost: r.sets.length !== o.sets.length || r.custom.length !== cs.length };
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
function changed() { D.setCustom(S.custom); if (!demo) { persist(); cloud.touch(); solo.saved(); } render(); }
const cfg = () => real.settings, body = () => cfg().body || 70;
const known = () => S.sets.filter(s => D.byId(s.ex));
const exName = id => D.byId(id)?.name || '이름을 모르는 운동';
const setById = id => S.sets.find(s => s.id === id);
const bump = x => Math.max(Date.now(), x.u + 1, (x.r || 0) + 1);

function addSets(list) { // [{ex,date,kg,reps,sec}]
  if (!demo) pull();
  const now = Date.now(), ids = [];
  list.forEach((x, i) => {
    const t = at(x.date), c = new Date(); t.setHours(c.getHours(), c.getMinutes(), c.getSeconds());
    const s = cleanSet({ id: rid('s_'), ts: (x.date === today() ? now : t.getTime()) + i, date: x.date, ex: x.ex, kg: x.kg || 0, reps: x.reps, sec: x.sec, u: now });
    if (s) { S.sets.push(s); ids.push(s.id); }
  });
  if (ids.length) { S.batches = [...S.batches, ids].slice(-20); if (!demo) stamp('batches'); }
  changed(); return ids;
}
function removeIds(ids) {
  if (!demo) pull();
  const gone = S.sets.filter(s => ids.includes(s.id));
  gone.forEach(s => { S.deleted[s.id] = { u: bump(s), m: s.date.slice(0, 7) }; });
  S.sets = S.sets.filter(s => !ids.includes(s.id)); changed(); return gone;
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
  const canon = d => JSON.stringify({ sets: arr(d.sets).map(cleanSet).filter(Boolean).sort(byId), custom: arr(d.custom).map(cleanEx).filter(Boolean).sort(byId), deleted: Object.fromEntries(Object.entries(cleanDel(d.deleted)).map(([k, v]) => [k, { u: v.u, m: v.m }]).sort((a, b) => a[0] < b[0] ? -1 : 1)) });
  const EMPTY = canon({});
  function docs(st) { // 달마다 문서 하나, 200KB가 넘으면 나눠요
    const months = {}, m = k => months[k] ||= [];
    [...st.sets].sort(byId).forEach(s => m(s.date.slice(0, 7)).push(['sets', s]));
    [...st.custom].sort(byId).forEach(e => m(iso(new Date(e.u || 0)).slice(0, 7)).push(['custom', e]));
    Object.keys(st.deleted).sort().forEach(k => m(st.deleted[k].m).push(['deleted', k, st.deleted[k]]));
    const out = {}, enc = new TextEncoder();
    for (const k of Object.keys(months).sort()) {
      let part = 1, size = 0, d = null;
      for (const [f, a, b] of months[k]) {
        const w = enc.encode(JSON.stringify([a, b])).length;
        if (!d || size + w > 2e5) { d = out[part === 1 ? k : `${k}.${part}`] = { sets: [], custom: [], deleted: {} }; part++; size = 0; }
        size += w; if (f === 'deleted') d.deleted[a] = b; else d[f].push(a);
      }
    }
    return out;
  }
  /* 온라인 사본 읽기. 확인되지 않은(fromCache) 사본은 믿지 않아요. 읽지 못한 세트(extra)는 그대로 돌려 써요. */
  async function read() {
    const snap = await lim(col.get()); if (snap.metadata?.fromCache) throw { code: 'cached' };
    const r = { docs: {}, extra: {}, all: { sets: [], custom: [], deleted: {} } };
    for (const d of snap.docs) {
      if (!MONTH.test(d.id)) continue;
      const raw = d.data() || {}, c = canon(raw), o = JSON.parse(c), x = arr(raw.sets).filter(s => !cleanSet(s));
      r.docs[d.id] = c; if (x.length) r.extra[d.id] = x;
      r.all.sets.push(...o.sets); r.all.custom.push(...o.custom); for (const k in o.deleted) if (!(r.all.deleted[k]?.u >= o.deleted[k].u)) r.all.deleted[k] = o.deleted[k];
    }
    return r;
  }
  function absorb(r) {
    const up = f => revive ? f.map(x => real.deleted[x.id]?.w ? { ...x, r: revive } : x) : f;
    if (merge(real, { sets: up(r.all.sets), custom: up(r.all.custom), deleted: r.all.deleted })) { persist(); if (!demo) { D.setCustom(real.custom); render(); } }
  }
  function plan(r) { // 온라인과 다른 문서만
    const want = docs(real), out = [];
    for (const id of new Set([...Object.keys(want), ...Object.keys(r.docs)])) {
      const c = want[id] ? canon(want[id]) : r.extra[id] ? EMPTY : null;
      if (c === (r.docs[id] ?? null)) continue;
      if (c === null) { out.push([id, null]); continue; }
      const o = JSON.parse(c); if (!o.custom.length) delete o.custom; if (!Object.keys(o.deleted).length) delete o.deleted; if (r.extra[id]) o.sets.push(...r.extra[id]);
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
        const left = r.all.sets.filter(s => real.deleted[s.id]?.w), more = r.all.custom.some(s => real.deleted[s.id]?.w);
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
function toast(msg, undo) {
  const t = $('#toast'), b = t.lastElementChild; t.firstElementChild.textContent = msg; b.hidden = !undo;
  b.onclick = () => { hideToast(); undo(); toast('되돌렸어요'); };
  hideToast(); const c = $('#composer').getBoundingClientRect(); t.style.bottom = (c.height ? innerHeight - c.top + 8 : 74) + 'px'; // 마이크를 가리지 않게
  try { t.showPopover(); } catch { } toastT = setTimeout(hideToast, undo ? 8000 : 4000);
}
function paintBanner() {
  const b = $('#banner'), k = !demo && !storeBad && unseen(), m = demo ? '예시 데이터예요. 저장되지 않아요.' : storeBad || (k ? '읽지 못한 기록이 있어요. 원본은 지우지 않고 따로 보관했어요.' : '');
  b.hidden = !m; b.innerHTML = m ? `<span>${esc(m)}</span>${demo ? '<button data-act="demo-off">나가기</button>' : k ? '<button data-act="seen">확인</button>' : ''}` : '';
}
function paintSync() { $('#d-sub').textContent = `${WD[at(day).getDay()]}요일${cloud.label ? ', ' + cloud.label : ''}`; const w = $('#sync-why'); if (w) w.textContent = `${cloud.label}. ${cloud.why}`; }

// ── 시트
function sheet(title, html, foot = '', o = {}) {
  const d = document.createElement('dialog'); d.setAttribute('aria-label', title);
  d.innerHTML = `<div class="h"><h2 tabindex="-1" autofocus>${esc(title)}</h2><button class="ic" data-x aria-label="닫기">${I.x}</button></div><div class="b">${html}</div><div class="f">${foot}</div>`;
  hideToast(); document.body.append(d); d.showModal(); d.querySelector('h2').focus({ preventScroll: true });
  d.addEventListener('close', () => { d.remove(); o.onclose?.(); });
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
  if (!s.kg) return `${s.reps}회`;
  return `${sign(e, s.kg)}${kgf(Math.abs(s.kg))}kg × ${s.reps}`;
}
function setHtml(s) {
  const e = D.byId(s.ex);
  if (s.sec != null) return `${s.kg ? `${kgf(s.kg)}<small>kg</small><i>·</i>` : ''}${secf(s.sec).replace(/(시간|분|초)/g, '<small>$1</small>')}`;
  if (!s.kg) return `${s.reps}<small>회</small>`;
  return `${s.kg < 0 ? '<small>보조</small> ' : sign(e, s.kg)}${kgf(Math.abs(s.kg))}<small>kg</small><i>×</i>${s.reps}`;
}
const BAR = new Set('bench_press incline_bench_press decline_bench_press close_grip_bench squat front_squat deadlift sumo_deadlift rdl stiff_leg_deadlift rack_pull barbell_row pendlay_row overhead_press hip_thrust good_morning power_clean snatch thruster barbell_curl'.split(' '));
const PL = [[25, '#d3222a', 44, 9], [20, '#1f62cf', 44, 8], [15, '#f0c000', 38, 7], [10, '#1f9148', 32, 6], [5, '#f4f4f0', 24, 5], [2.5, '#d3222a', 19, 4], [1.25, '#a9adb5', 15, 3]];
function plates(kg) { let r = (kg - 20) / 2; const a = []; for (const p of PL) while (r >= p[0] - 1e-9) { a.push(p); r -= p[0]; } return { a, exact: Math.abs(r) < .01 }; }
function barSvg(ex, kg) {
  if (!BAR.has(ex) || kg < 22.5) return '';
  const { a, exact } = plates(kg); if (!exact || a.length > 9) return '';
  let x = 22; const r = a.map(p => { const s = `<rect x="${x}" y="${24 - p[2] / 2}" width="${p[3]}" height="${p[2]}" rx="1.5" fill="${p[1]}" stroke="${p[0] === 5 ? '#8c9099' : 'none'}"/>`; x += p[3] + 1.5; return s; }).join('');
  return `<svg class="bar" viewBox="0 0 74 48" role="img" aria-label="20kg 봉 한쪽에 ${a.map(p => p[0]).join(', ')}kg"><g stroke="none" fill="#8c9099"><rect x="0" y="22.5" width="17" height="3"/><rect x="16" y="17" width="5" height="14" rx="1"/><rect x="21" y="21" width="53" height="6" rx="1"/></g><g stroke-width="1">${r}</g></svg>`;
}

// ── 기록 화면
let day = today(), tab = 'log', born = today();
const byEx = list => { const m = new Map(); [...list].sort((a, b) => a.ts - b.ts).forEach(s => m.has(s.ex) ? m.get(s.ex).push(s) : m.set(s.ex, [s])); return m; };
const EG = ['벤치프레스 60kg 10개 3세트', '스쿼트 100에 5개 5세트, 레그프레스 180에 10개 4세트', '턱걸이 10개 8개 6개, 플랭크 1분 3세트'];
const POSTER = `<svg class="poster" viewBox="0 0 360 150" role="img" aria-label="원판을 끼운 바벨"><g stroke="none"><rect x="0" y="69" width="196" height="12" fill="#a4a8b0"/><rect x="0" y="69" width="196" height="4" fill="#c7cad0"/><rect x="20" y="69" width="70" height="12" fill="#8b8f98"/><rect x="190" y="56" width="16" height="38" rx="3" fill="#7b7f88"/><rect x="204" y="65" width="156" height="20" fill="#a4a8b0"/><rect x="204" y="65" width="156" height="6" fill="#c7cad0"/><rect x="208" y="2" width="30" height="146" rx="5" fill="#d3222a"/><rect x="232" y="2" width="6" height="146" rx="3" fill="#a5161d"/><rect x="241" y="2" width="26" height="146" rx="5" fill="#1f62cf"/><rect x="261" y="2" width="6" height="146" rx="3" fill="#154a9f"/><rect x="270" y="18" width="22" height="114" rx="5" fill="#f0c000"/><rect x="286" y="18" width="6" height="114" rx="3" fill="#c79f00"/><rect x="295" y="36" width="18" height="78" rx="4" fill="#1f9148"/><rect x="308" y="36" width="5" height="78" rx="2.5" fill="#156d35"/><rect x="317" y="55" width="14" height="40" rx="3" fill="#5d616a"/></g></svg>`;
// 이름을 한 번 눌러 보면 안내는 사라져요
let tipSeen = false;
const tipDone = () => { try { return tipSeen || !!localStorage.getItem('gym.tip'); } catch { return tipSeen; } };
const tipUsed = () => { tipSeen = true; try { localStorage.setItem('gym.tip', '1'); } catch { } $('#tip')?.remove(); };
const look = ex => D.byId(ex) ? `<button type="button" class="link look" data-look="${esc(ex)}">${I.info}쓰는 근육 보기</button>` : '';
function renderDay() {
  const t = today(), list = S.sets.filter(s => s.date === day), diff = Math.round((at(t) - at(day)) / 864e5);
  $('#d-main').textContent = diff === 0 ? '오늘' : diff === 1 ? '어제' : (day.slice(0, 4) === t.slice(0, 4) ? '' : day.slice(2, 4) + '년 ') + md(day);
  notice(); paintSync(); $('#d-next').disabled = day >= t;
  $('#draft').placeholder = day === t ? '예) 벤치 60에 10개 3세트' : `${md(day)}에 한 운동을 적어요`;
  const el = $('#day');
  if (!S.sets.length) {
    el.innerHTML = `<div class="empty">${POSTER}<h2>말하거나 적으면<br>기록이 돼요</h2><p>운동 이름, 무게, 횟수, 세트를 편하게 이어 말해요.</p><div class="eg">${EG.map(e => `<button data-eg="${esc(e)}">${esc(e)}</button>`).join('')}</div><p><button class="link" data-act="demo-on">예시 데이터로 둘러보기</button></p></div>`; return;
  }
  if (!list.length) {
    const prev = S.sets.reduce((m, s) => s.date < day && s.date > m ? s.date : m, '');
    el.innerHTML = `<div class="restday"><h2>${diff ? '이날은 기록이 없어요' : '아직 오늘 기록이 없어요'}</h2>${prev ? `<p>마지막 운동은 ${mdy(prev)}이에요. ${esc([...byEx(S.sets.filter(s => s.date === prev)).keys()].slice(0, 3).map(exName).join(', '))} 등을 했어요.</p><p><button class="link" data-go="${prev}">그날 기록 보기</button></p>` : ''}</div>`; return;
  }
  const r = { from: day, to: day }, g = byEx(list), v = T.summary(list, r, body()).volume;
  el.innerHTML = `<div class="sum"><p><b>${list.length}<small>세트</small></b><span>${g.size}가지 운동</span></p>${v ? `<p><b>${n0(v)}<small>kg</small></b><span>총 든 무게</span></p>` : ''}</div>` + (tipDone() ? '' : `<p class="hint" id="tip">${I.info}<span>이름을 누르면 쓰는 근육이 보이고, 숫자를 누르면 고쳐요.</span></p>`) +
    [...g].map(([ex, ss]) => {
      const e = D.byId(ex), nm = `<h2>${esc(exName(ex))}</h2>`;
      return `<section class="ex"><header>${e ? `<button class="exn" data-exi="${esc(ex)}" aria-label="${esc(e.name)}, 쓰는 근육 보기">${nm}${I.info}</button>` : `<div class="exn">${nm}</div>`}${barSvg(ex, Math.max(...ss.map(s => s.kg)))}</header><div class="chips">${ss.map((s, i) => `<button class="chip" data-set="${s.id}" aria-label="${i + 1}세트 ${esc(setText(s))} 고치기">${setHtml(s)}</button>`).join('')}${e ? `<button class="chip more" data-more="${esc(ex)}" aria-label="${esc(exName(ex))} 세트 더하기">${I.plus}</button>` : ''}</div></section>`;
    }).join('');
}
/* 켜 둔 채 자정이 지나면 '오늘'을 따라가요. 쓰기 직전과 20초마다 봐요. */
function rollover() { const t = today(); if (born === t) return; if (day === born) day = t; born = t; render(); }
function go(d) { if (!okDate(d) || d > today()) return; day = d; renderDay(); $('#day').scrollTop = 0; }

// 숫자 칸
const numIn = (id, v, unit, mode, label, bad) => `<label class="un${bad ? ' bad' : ''}"><input id="${id}" inputmode="${mode}" autocomplete="off" aria-label="${esc(label)}" value="${v ?? ''}"><em>${unit}</em></label>`;
const read = (el, int) => { const v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) && v >= 0 ? (int ? Math.round(v) : Math.round(v * 100) / 100) : null; };
const stepper = (k, label, v, unit, step) => `<div class="stp"><span>${label}</span><button type="button" data-st="${k}" data-d="${-step}" aria-label="${label} ${step}${unit} 줄이기">${I.minus}</button>${numIn('st-' + k, v, unit, k === 'kg' ? 'decimal' : 'numeric', label)}<button type="button" data-st="${k}" data-d="${step}" aria-label="${label} ${step}${unit} 늘리기">${I.plus}</button></div>`;
function bindSteps(d) {
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-st]'); if (!b) return;
    const i = d.querySelector('#st-' + b.dataset.st), min = b.dataset.st === 'kg' ? 0 : 1; i.value = Math.round(Math.max(min, (read(i) ?? 0) + +b.dataset.d) * 100) / 100; i.closest('.un').classList.remove('bad');
  });
}
const steps = (e, s) => {
  const timed = s.sec != null || (s.reps == null && e?.type === 'time');
  return timed ? (s.kg || e?.id === 'farmers_walk' ? stepper('kg', '무게', s.kg, 'kg', 2.5) : '') + stepper('sec', '시간', s.sec ?? 60, '초', 10) : stepper('kg', assisted(e, s.kg) ? '보조' : e?.type === 'bodyweight' ? '추가' : '무게', Math.abs(s.kg), 'kg', 2.5) + stepper('reps', '횟수', s.reps ?? 10, '회', 1);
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
  const d = sheet(exName(s.ex), `${look(s.ex)}${steps(e, s)}<label class="fld"><span>날짜</span><input type="date" id="st-date" value="${s.date}" max="${today()}"></label><button class="btn line wide" id="dup">똑같이 한 세트 더</button>`, `<button class="btn line" id="del">지우기</button><button class="btn act grow" id="ok">저장</button>`);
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
function picker(title, cb, q = '') {
  const d = sheet(title, `<div class="stick"><input type="search" id="pk-q" placeholder="운동 이름으로 찾기" aria-label="운동 이름으로 찾기" autocomplete="off" value="${esc(q)}"></div><div class="plist"></div>`);
  const list = d.querySelector('.plist'), inp = d.querySelector('#pk-q');
  const cnt = {}, lastD = {}; S.sets.forEach(s => { cnt[s.ex] = (cnt[s.ex] || 0) + 1; if (!(lastD[s.ex] > s.date)) lastD[s.ex] = s.date; });
  const row = e => `<div class="pr"><button data-ex="${esc(e.id)}">${esc(e.name)}<span>${esc(e.group)}</span></button><button class="inf" data-pi="${esc(e.id)}" aria-label="${esc(e.name)}, 쓰는 근육 보기">${I.info}</button></div>`;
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
    if ('pi' in b.dataset) { const id = b.dataset.pi; exSheet(id, () => { d.close(); cb(id); }); } else if ('ex' in b.dataset) { d.close(); cb(b.dataset.ex); } else exForm(null, inp.value.trim(), id => { d.close(); cb(id); });
  };
}
function exForm(e, name, cb) {
  const m = e ? Object.fromEntries(Object.entries(e.muscles).map(([k, v]) => [k, v >= .75 ? 1 : 2])) : {}; let type = e?.type || 'weight';
  const d = sheet(e ? '운동 고치기' : '새 운동 등록', `<label class="fld"><span>이름</span><input type="text" id="ne-name" maxlength="40" autocomplete="off" value="${esc(name)}"></label><div class="fld"><span>기록하는 방식</span><div class="seg" id="ne-type">${[['weight', '무게'], ['bodyweight', '맨몸'], ['time', '시간']].map(([k, t]) => `<button type="button" data-t="${k}" aria-pressed="${k === type}">${t}</button>`).join('')}</div></div><div class="fld"><span>쓰는 근육</span><p class="note">한 번 누르면 주로 쓰는 근육, 두 번 누르면 거드는 근육이에요.</p>${D.GROUPS.map(g => { const a = D.MUSCLES.filter(x => x.group === g); return a.length ? `<h3 class="note">${esc(g)}</h3><div class="mus">${a.map(x => `<button type="button" data-m="${x.id}"></button>`).join('')}</div>` : ''; }).join('')}</div>`, `<button class="btn act grow" id="ok">${e ? '저장' : '등록'}</button>`, { keep: true });
  const paint = () => $$('[data-m]', d).forEach(b => { const v = m[b.dataset.m]; b.className = v ? 'm' + v : ''; b.textContent = MID[b.dataset.m].name + (v === 1 ? ' (주)' : v === 2 ? ' (보조)' : ''); }); paint();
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
  const d = sheet(e.name, `${l ? `<p class="note">${l[0].date === day ? '이날' : '지난번 ' + mdy(l[0].date)}: ${esc(l.map(setText).join(', '))}</p>` : '<p class="note">처음 적는 운동이에요.</p>'}${steps(e, p)}${stepper('n', '세트', one ? 1 : Math.min(l?.length || 3, 20), '세트', 1)}${e.type === 'bodyweight' ? bodyAsk() : ''}`, `<button class="btn act grow" id="ok">${day === today() ? '오늘' : md(day)} 기록에 적기</button>`);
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
function setDraft(t) { draft.value = t; saveDraft(); grow(); }
function saveDraft() { if (demo) return; draftMem = draft.value; try { draft.value ? localStorage.setItem(DRAFT, draft.value) : localStorage.removeItem(DRAFT); } catch { } }
function grow() { draft.style.height = 'auto'; draft.style.height = Math.min(132, draft.scrollHeight) + 'px'; $('#b-write').disabled = !draft.value.trim(); }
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
  return { items, leftovers: (r.leftovers || '').trim(), command: r.command, count: r.count, ex: r.ex };
}
function write() {
  rollover(); const text = draft.value.trim(); if (!text) return;
  let r; try { r = understand(text); } catch (e) { console.error(e); r = { items: [], leftovers: text }; }
  const undo = () => r.command === 'undoSet' ? lastSets(r.count || 1, r.ex) : lastBatch();
  if (r.command && !r.items.length) { setDraft(''); undoLast(undo()); return; }
  if (!r.items.length) {
    const d = sheet('운동을 알아듣지 못했어요', `<p>“${esc(text)}”</p><p style="margin-top:12px">운동 이름과 숫자를 아래처럼 이어서 적어 보세요. 적은 글은 그대로 남아 있어요.</p><ul class="eg" style="font-weight:700">${EG.map(e => `<li style="padding:10px 0;border-bottom:1px solid var(--line)">${esc(e)}</li>`).join('')}</ul>`, `<button class="btn line grow" id="man">목록에서 고르기</button><button class="btn act grow" id="fix">고쳐 적기</button>`);
    d.querySelector('#man').onclick = () => { d.close(); picker('운동 고르기', id => manual(id)); };
    d.querySelector('#fix').onclick = () => { d.close(); draft.focus(); }; return;
  }
  const zero = i => D.byId(i.ex)?.type === 'weight' && i.sets.some(s => !s.kg);
  if (cfg().quick && !r.command && !r.leftovers && r.items.every(i => i.ex && !i.unsure && !i.old && i.sets.length && !i.sets.some(badSet) && !zero(i))) {
    const ids = addSets(r.items.flatMap(i => i.sets.map(s => ({ ex: i.ex, date: i.date, ...s })))); setDraft('');
    toast(`${onDate(r.items.map(i => i.date))}${what(ids.map(setById))} 기록을 적었어요`, () => { removeIds(ids); setDraft(text); }); return;
  }
  preview(r, r.command ? undo() : []);
}
function preview(r, old) { // old: '취소하고 …'처럼 말했을 때 저장하면서 지울 세트
  const items = r.items, d = sheet('이렇게 적을까요?', '<div id="pv"></div>', `<button class="btn line" data-x>고쳐 적기</button><button class="btn act grow" id="ok"></button>`, { keep: true });
  const box = d.querySelector('#pv');
  const foot = () => {
    const b = d.querySelector('#ok'), n = items.reduce((a, i) => a + i.sets.length, 0), open = items.some(i => !i.ex), miss = items.some(i => i.sets.some(badSet));
    b.disabled = !n || open || miss; b.textContent = open ? '운동을 먼저 골라 주세요' : miss ? '노란 칸을 채워 주세요' : `${n}세트 저장`;
  };
  const draw = () => {
    const keepBody = d.querySelector('#ask-body')?.value;
    box.innerHTML = (old.length ? `<p style="margin-bottom:12px"><span class="flag">바꾸기</span> 저장하면 마지막에 적은 ${esc(what(old.map(setById).filter(Boolean)))} 기록은 지워져요.</p>` : '') + (r.leftovers ? `<p style="margin-bottom:12px"><span class="flag">적지 않은 말:</span> ${esc(r.leftovers)}</p>` : '') + items.map((it, a) => {
      const e = D.byId(it.ex), noKg = e?.type === 'weight' && it.sets.some(s => !s.kg);
      const why = it.ex && (it.unsure ? '맞는지 봐 주세요' : noKg ? '무게가 0kg이에요. 맞으면 그대로 두세요' : '');
      return `<div class="it"><div class="nm"><button data-pick="${a}">${esc(it.ex ? exName(it.ex) : it.rawName || '운동 이름이 없어요')}</button><button class="ic" data-rmi="${a}" aria-label="이 운동 빼기">${I.x}</button></div>${it.date !== today() ? `<p${it.old ? '' : ' class="note"'}>${it.old ? '<span class="flag">날짜 확인</span> ' : ''}${mdy(it.date)}에 적어요${it.old ? '. 두 달도 더 지난 날이에요' : ''}</p>` : ''}${why ? `<p><span class="flag">확인</span> ${why}${it.unsure && it.rawName && norm(it.rawName) !== norm(exName(it.ex)) ? ` (들은 말: ${esc(it.rawName)})` : ''}</p>` : ''}${it.ex ? '' : `<p><span class="flag">모르는 운동</span> 어떤 운동인지 알려 주세요.</p><div class="ask"><button class="btn line" data-pick="${a}">목록에서 고르기</button><button class="btn line" data-reg="${a}">새로 등록</button></div>`}${it.sets.map((s, b) => {
        const timed = s.sec != null || s.timed, id = `p-${a}-${b}-`, bad = badSet(s);
        return `<div class="row${timed ? ' t' : ''}"><span>${b + 1}</span>${timed ? numIn(id + 'sec', s.sec, s.sec >= 60 ? `초 (${secf(s.sec)})` : '초', 'numeric', `${b + 1}세트 시간`, bad) : numIn(id + 'kg', Math.abs(s.kg), assisted(e, s.kg) ? 'kg 보조' : 'kg', 'decimal', `${b + 1}세트 ${assisted(e, s.kg) ? '보조 무게' : '무게'}`, noKg && !s.kg) + numIn(id + 'reps', s.reps, '회', 'numeric', `${b + 1}세트 횟수`, bad)}<button class="ic" data-rms="${a},${b}" aria-label="${b + 1}세트 빼기">${I.x}</button></div>`;
      }).join('')}<div class="itf"><button class="btn plain" data-adds="${a}">${I.plus}세트 더하기</button>${look(it.ex)}</div></div>`;
    }).join('') + (items.some(i => D.byId(i.ex)?.type === 'bodyweight') ? bodyAsk() : '');
    if (keepBody) { const i = d.querySelector('#ask-body'); if (i) i.value = keepBody; }
    foot();
  };
  const chose = (a, id) => {
    const it = items[a]; if (it.rawName && it.ex !== id) { pull(); setCfg('alias', { ...cfg().alias, [norm(it.rawName)]: id }); }
    it.ex = id; it.unsure = false; const timed = D.byId(id)?.type === 'time'; it.sets.forEach(s => { if (s.reps == null && s.sec == null) s.timed = timed; }); draw();
  };
  box.addEventListener('input', e => {
    const m = /^p-(\d+)-(\d+)-(\w+)$/.exec(e.target.id); if (!m) return; const s = items[m[1]].sets[m[2]];
    const neg = m[3] === 'kg' && assisted(D.byId(items[m[1]].ex), s.kg);
    s[m[3]] = read(e.target, m[3] !== 'kg') ?? (m[3] === 'kg' ? 0 : null); if (neg) s.kg = -s.kg || 0; if (m[3] === 'sec') s.timed = true;
    e.target.closest('.un').classList.toggle('bad', m[3] === 'kg' ? s.kg > 1000 : badSet(s)); foot();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const q = b.dataset;
    if (q.pick) picker('운동 고르기', id => chose(+q.pick, id), items[q.pick].ex ? '' : items[q.pick].rawName);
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
  const btn = $('#b-mic'), msg = $('#mic-msg'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, base = '', mode = '', speechOff = !SR, dict = null, dictOff = false, heard = false, wired = false, fin = '';
  const FALL = '이 앱 안에서는 마이크 버튼을 쓸 수 없어요. 키보드의 마이크로 말하거나 Chrome에서 열어 주세요.';
  const HOW = () => solo.installed() ? '마이크가 막혀 있어요. 휴대폰 설정 → 앱 → Chrome → 권한에서 마이크를 허용한 뒤 다시 눌러 주세요.' : '마이크가 막혀 있어요. 주소창 왼쪽 아이콘 → 권한 → 마이크를 허용한 뒤 다시 눌러 주세요.';
  const NOSR = '이 브라우저는 말로 적기를 할 수 없어요. Chrome에서 열거나 키보드의 마이크로 말해 주세요.';
  const known = v => { try { if (v) localStorage.setItem('gym.mic', '1'); return localStorage.getItem('gym.mic'); } catch { return '1'; } };
  const ready = use('dictation').then(d => { dict = d; return d; });
  const say = (t, ms) => { clearTimeout(say.t); if (t) hideToast(); msg.textContent = t; msg.hidden = !t; if (ms) say.t = setTimeout(() => { msg.hidden = true; }, ms); };
  const paint = m => { mode = m; btn.classList.toggle('on', m === 'on'); btn.setAttribute('aria-pressed', m === 'on'); btn.setAttribute('aria-label', m ? '그만 듣기' : '말로 적기'); };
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
  function done() { paint(''); say(''); if (heard && draft.value.trim() && !document.hidden && tab === 'log' && !document.querySelector('dialog')) write(); }
  function fallback() { paint(''); draft.focus(); say(SOLO ? NOSR : FALL, 12e3); }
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
  return { join, drop };
})();

// ── 기간
const KEYS = [['1w', '1주'], ['1m', '1달'], ['3m', '3달'], ['1y', '1년'], ['custom', '직접']];
const RNAME = { '1w': '1주', '1m': '1달', '3m': '3달', '1y': '1년', custom: '이 기간' };
const range = () => { const r = cfg().range; return T.range(r.key, today(), r); };
function paintRange(el) {
  const r = cfg().range, f = el.id;
  el.innerHTML = `<div class="seg" role="group" aria-label="기간">${KEYS.map(([k, t]) => `<button data-rk="${k}" aria-pressed="${r.key === k}">${t}</button>`).join('')}</div>${r.key === 'custom' ? `<div class="days"><input type="date" id="${f}-from" aria-label="시작 날짜" max="${today()}" value="${r.from}"><span>부터</span><input type="date" id="${f}-to" aria-label="끝 날짜" max="${today()}" value="${r.to}"></div>` : ''}`;
}
$$('.range').forEach(el => {
  el.addEventListener('click', e => { const b = e.target.closest('[data-rk]'); if (!b) return; setRange({ ...(b.dataset.rk === 'custom' && !cfg().range.from ? range() : {}), key: b.dataset.rk }); render(); });
  el.addEventListener('change', e => { const k = /-(from|to)$/.exec(e.target.id)?.[1]; if (!k || !okDate(e.target.value)) return; const r = { ...cfg().range }; r[k] = e.target.value > today() ? today() : e.target.value; if (r.from > r.to) r[k === 'from' ? 'to' : 'from'] = r[k]; setRange(r); render(); });
});

// ── 그래프 화면
const M = { maxKg: ['무게', 'kg', '그날 가장 무거운 세트'], totalReps: ['횟수', '회', '하루에 한 횟수 합계'], volume: ['총 무게', 'kg', '하루에 든 무게를 모두 더한 값(볼륨)'], e1rm: ['최대(추정)', 'kg', '한 번에 들 수 있는 최대 무게(추정, 1RM)'], totalSec: ['시간', '', '하루에 한 시간 합계'] };
const fm = (k, v) => k === 'maxKg' && v < 0 ? `보조 ${n1(-v)}kg` : k === 'totalSec' ? secf(v) : (k === 'volume' || k === 'totalReps' ? n0(v) : n1(v)) + M[k][1];
let gEx = null, gM = 'maxKg', openTbl = false; const openGrp = new Set();
function metricsOf(ex, sets) {
  const own = sets.filter(s => s.ex === ex);
  if (own.length && own.every(s => s.sec != null)) return ['totalSec'];
  return own.some(s => s.kg) ? ['maxKg', 'totalReps', 'volume', 'e1rm'] : D.byId(ex).bw ? ['totalReps', 'volume'] : ['totalReps'];
}
function renderGraph() {
  paintRange($('#r-graph')); const el = $('#graph'), r = range(), all = known(), sets = T.inRange(all, r), y = el.scrollTop;
  if (!all.length) { el.innerHTML = `<div class="restday"><h2>아직 그릴 기록이 없어요</h2><p>기록이 쌓이면 무게와 횟수가 어떻게 늘었는지 여기에 나와요.</p><p><button class="link" data-act="demo-on">예시 데이터로 둘러보기</button></p></div>`; return; }
  if (!sets.length) { const l = all.reduce((m, s) => s.date > m ? s.date : m, ''); el.innerHTML = `<div class="restday"><h2>이 기간에는 기록이 없어요</h2><p>마지막 기록은 ${mdy(l)}이에요. 기간을 더 길게 골라 보세요.</p></div>`; return; }
  const u = T.summary(all, r, body()), cnt = {}; sets.forEach(s => { cnt[s.ex] = (cnt[s.ex] || 0) + 1; });
  const ids = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || (exName(a) < exName(b) ? -1 : 1)); if (!ids.includes(gEx)) gEx = ids[0];
  const ms = metricsOf(gEx, sets); if (!ms.includes(gM)) gM = ms[0];
  const vol = u.volume >= 1e4 ? [n1(u.volume / 1000), '톤'] : [n0(u.volume), 'kg'];
  const st = T.stress(all, all, r, body()), gt = T.groupTotals(st), mx = Math.max(...gt.map(g => g.perWeek), .01);
  el.innerHTML = `<div class="big3"><div><b>${u.days}<small>일</small></b><span>운동한 날</span></div><div><b>${n0(u.setCount)}</b><span>세트</span></div><div><b>${vol[0]}<small>${vol[1]}</small></b><span>총 든 무게</span></div></div>
<section class="sec"><h2>운동별 변화</h2><select id="g-ex" aria-label="운동">${ids.map(i => `<option value="${esc(i)}"${i === gEx ? ' selected' : ''}>${esc(exName(i))} (${cnt[i]}세트)</option>`).join('')}</select><button class="link" data-exi="${esc(gEx)}">이 운동이 쓰는 근육 보기</button>${ms.length > 1 ? `<div class="seg" role="group" aria-label="보는 값">${ms.map(k => `<button data-gm="${k}" aria-pressed="${k === gM}">${M[k][0]}</button>`).join('')}</div>` : ''}<div id="g-one"></div></section>
<section class="sec"><h2>무엇이 늘었나</h2>${changes(ids, all, sets, r)}</section>
<section class="sec"><h2>부위별 운동량</h2><p class="note" style="margin:-4px 0 10px">한 주에 한 유효 세트 수예요. 가벼운 세트와 거드는 근육은 덜 세요. 부위를 누르면 자세히 나와요.</p>${gt.map(g => { const ml = D.MUSCLES.filter(m => m.group === g.group); return `<details class="grp" data-g="${esc(g.group)}"${openGrp.has(g.group) ? ' open' : ''}><summary><b>${esc(g.group)}</b><span class="track">${g.perWeek ? `<i style="width:${g.perWeek / mx * 100}%"></i>` : ''}</span><span class="val">${n1(g.perWeek)}<small>세트</small></span>${I.cv}</summary><div class="sub">${ml.map(m => { const b = st.byMuscle[m.id]; return `<div class="mrow"><span>${esc(m.name)}</span><span class="track">${b.perWeek ? `<i class="l${b.level}" style="width:${Math.min(100, b.perWeek / mx * 100)}%"></i>` : ''}</span><span class="val">${n1(b.perWeek)} <small>${LV[b.level]}</small></span></div>`; }).join('')}</div></details>`; }).join('')}</section>`;
  one(all, r); el.scrollTop = y;
}
function delta(k, c) { // 처음 1/3 → 마지막 1/3
  const x = c?.[k]; if (!x || x.from == null || x.to == null) return null; const q = k === 'totalReps' || k === 'volume' || k === 'totalSec' ? 1 : 10, d = Math.round((Math.round(x.to * q) - Math.round(x.from * q)) / q * 10) / 10; // 보이는 두 수의 차이와 맞게
  return { ...x, d, flat: Math.abs(d) < (k === 'totalSec' || k === 'totalReps' || k === 'volume' ? .5 : .05) };
}
function changes(ids, all, sets, r) {
  const rows = ids.map(id => { const c = T.compare(all, id, r, body()), ms = metricsOf(id, sets), key = ms.includes('e1rm') ? 'e1rm' : ms[0]; return { id, c, ms, days: T.progress(all, id, r, body()).length, sort: c ? delta(key, c)?.pct ?? 0 : -1e9 }; }).sort((a, b) => b.sort - a.sort);
  const ok = rows.filter(x => x.c), no = rows.filter(x => !x.c);
  return (ok.length ? `<p class="note" style="margin:-4px 0 10px">기간의 처음 3분의 1과 마지막 3분의 1 평균을 견줬어요.</p>` : '') + ok.map(x => `<div class="chg"><div class="ch"><button class="exn" data-exi="${esc(x.id)}"><h3>${esc(exName(x.id))}</h3>${I.info}</button><span>${x.days}일</span></div><dl>${x.ms.map(k => { const d = delta(k, x.c); return `<div><dt>${M[k][0]}</dt>${!d ? '<dd>-</dd>' : `<dd class="${!d.flat && d.d > 0 ? 'up' : ''}">${d.flat ? '그대로' : `${d.d > 0 ? '+' : '−'}${fm(k, Math.abs(d.d))}<small>${d.pct == null ? '' : `${d.pct > 0 ? '+' : '−'}${n1(Math.abs(d.pct))}%`}</small>`}</dd>`}</div>`; }).join('')}</dl></div>`).join('') +
    (no.length ? `<p class="note" style="margin-top:10px">하루만 해서 아직 견줄 수 없어요: ${esc(no.map(x => exName(x.id)).join(', '))}</p>` : '');
}
function one(all, r) {
  const box = $('#g-one'); if (!box) return; const pts = T.progress(all, gEx, r, body()).filter(p => p[gM] != null), c = delta(gM, T.compare(all, gEx, r, body())), n = Math.max(1, Math.round(pts.length / 3));
  let say = '하루 기록뿐이라 아직 변화를 말할 수 없어요.';
  if (c) { const a = fm(gM, c.from), b = fm(gM, c.to); say = c.flat ? `${RNAME[cfg().range.key]} 동안 평균 ${b}, 그대로예요.` : `처음 ${n}일 평균 ${a}, 최근 ${n}일 평균 ${b}. ${fm(gM, Math.abs(c.d))} ${c.d > 0 ? '늘었어요' : '줄었어요'}${c.pct == null ? '' : ` (${c.pct > 0 ? '+' : '−'}${n1(Math.abs(c.pct))}%)`}.`; }
  box.innerHTML = `<p class="say">${esc(say)}</p><p class="note">${esc(M[gM][2])}${gM === 'volume' && D.byId(gEx).bw ? `. 몸무게 ${kgf(body())}kg${cfg().body ? '' : '(기본값)'}을 넣어 계산했어요` : ''}</p><div class="plot" id="plot" tabindex="0" role="img" aria-label="${esc(exName(gEx))} ${M[gM][0]} 그래프. ${esc(say)}"></div><details id="g-tbl"${openTbl ? ' open' : ''}><summary>${I.cv}표로 보기</summary>${table(pts, metricsOf(gEx, T.inRange(all, r)))}</details>`;
  chart($('#plot'), pts); $('#g-tbl').ontoggle = e => { openTbl = e.target.open; };
}
const table = (pts, ms) => `<table><thead><tr><th>날짜</th>${ms.map(k => `<th>${M[k][0]}</th>`).join('')}</tr></thead><tbody>${[...pts].reverse().map(p => `<tr><td>${md(p.date)}</td>${ms.map(k => `<td>${p[k] == null ? '-' : k === 'totalSec' ? secf(p[k]) : k === 'volume' || k === 'totalReps' ? n0(p[k]) : n1(p[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
function ticks(lo, hi) {
  if (hi - lo < 1e-9) { lo = Math.max(0, lo * .9); hi = hi * 1.1 || 1; }
  const raw = (hi - lo) / 3, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw - 1e-9), a = [];
  let v = Math.floor(lo / s + 1e-9) * s; a.push(v); while (v < hi - 1e-9) { v += s; a.push(Math.round(v * 100) / 100); } return a;
}
let plotRO = null;
function chart(el, pts) {
  plotRO?.disconnect(); if (!pts.length) return;
  const draw = () => {
    const W = el.clientWidth, H = 220; if (!W) return; const v = pts.map(p => p[gM]), tk = ticks(Math.min(...v), Math.max(...v)), lo = tk[0], hi = tk[tk.length - 1], last = pts.length - 1;
    const lab = x => gM === 'totalSec' ? (hi >= 120 ? n1(x / 60) + '분' : x + '초') : hi >= 1e4 ? (x ? n1(x / 1e4) + '만' : '0') : n1(x), L = Math.max(...tk.map(x => lab(x).length)) * 8 + 12;
    const d0 = +at(pts[0].date), d1 = +at(pts[last].date), X = p => d1 > d0 ? L + 6 + (+at(p.date) - d0) / (d1 - d0) * (W - L - 16) : (W + L) / 2, Y = x => 188 - (x - lo) / (hi - lo) * 156;
    const xs = pts.map(X), ys = v.map(Y), c = (xs[0] + xs[last]) / 2, mid = xs.reduce((b, x, i) => Math.abs(x - c) < Math.abs(xs[b] - c) ? i : b, 0);
    const ax = last ? [0, ...(xs[mid] - xs[0] > 62 && xs[last] - xs[mid] > 62 ? [mid] : []), ...(xs[last] - xs[0] > 50 ? [last] : [])] : [0];
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true">${tk.map(t => `<line class="g" x1="${L}" x2="${W}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${L - 6}" y="${Y(t) + 4.5}" text-anchor="end">${lab(t)}</text>`).join('')}${ax.map(i => `<text x="${xs[i]}" y="${H - 8}" text-anchor="${!last || i === mid ? 'middle' : i ? 'end' : 'start'}">${at(pts[i].date).getMonth() + 1}/${at(pts[i].date).getDate()}</text>`).join('')}<polyline class="ln" points="${xs.map((x, i) => `${x},${ys[i]}`).join(' ')}"/>${xs.map((x, i) => pts.length > 30 && i !== last ? '' : `<circle class="pt" cx="${x}" cy="${ys[i]}" r="${i === last ? 6 : 4.5}"/>`).join('')}<text class="end" x="${last ? W : xs[0]}" y="${ys[last] - 14}" text-anchor="${last ? 'end' : 'middle'}">${esc(fm(gM, v[last]))}</text><line class="cx" y1="20" y2="188" visibility="hidden"/><circle class="pt hv" r="6" visibility="hidden"/></svg><div class="tip" hidden></div>`;
    const tip = el.querySelector('.tip'), cx = el.querySelector('.cx'), hv = el.querySelector('.hv'), end = el.querySelector('.end'); let cur = last;
    const show = i => {
      cur = i; const p = pts[i]; cx.setAttribute('x1', xs[i]); cx.setAttribute('x2', xs[i]); hv.setAttribute('cx', xs[i]); hv.setAttribute('cy', ys[i]); [cx, hv].forEach(q => q.setAttribute('visibility', 'visible')); end.setAttribute('visibility', 'hidden');
      tip.hidden = false; tip.innerHTML = `<b>${esc(fm(gM, p[gM]))}</b>${md(p.date)}, ${p.setCount}세트`; const w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(W - w, xs[i] - w / 2)) + 'px'; tip.style.top = (ys[i] < 78 ? ys[i] + 18 : ys[i] - 72) + 'px';
    };
    const hide = () => { [cx, hv].forEach(q => q.setAttribute('visibility', 'hidden')); end.setAttribute('visibility', 'visible'); tip.hidden = true; };
    const near = e => { const x = e.clientX - el.getBoundingClientRect().left; show(xs.reduce((b, q, i) => Math.abs(q - x) < Math.abs(xs[b] - x) ? i : b, 0)); };
    el.onpointerdown = near; el.onpointermove = near; el.onpointerleave = e => { if (e.pointerType === 'mouse') hide(); }; el.onblur = hide;
    el.onkeydown = e => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); show(Math.max(0, Math.min(last, cur + (tip.hidden ? 0 : k)))); } };
  };
  draw(); let w = el.clientWidth; plotRO = new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; draw(); } }); plotRO.observe(el);
}
$('#graph').addEventListener('change', e => { if (e.target.id === 'g-ex') { gEx = e.target.value; renderGraph(); } });
$('#graph').addEventListener('click', e => { const b = e.target.closest('[data-gm]'); if (b) { gM = b.dataset.gm; renderGraph(); } });
$('#graph').addEventListener('toggle', e => { const g = e.target.dataset?.g; if (g) openGrp[e.target.open ? 'add' : 'delete'](g); }, true);

// ── 몸 화면
const rig = $('#rig'); // 3D 몸이 든 상자. 몸 화면과 운동 설명 시트 사이를 옮겨 다녀요
let b3 = null, b3state = '', sel = null, openAll = false;
const BACK = new Set('traps_upper traps_mid traps_lower rhomboids lats_upper lats_lower erectors rotator_cuff delt_rear triceps_long triceps_lateral forearm_extensors glute_max glute_med hamstrings calves_gastro calves_soleus'.split(' '));
const dark = () => window.GYM_THEME.dark();
const stageMsg = h => { rig.querySelector('#b3d-msg').innerHTML = h; };
const frame = () => new Promise(r => { const t = setTimeout(r, 300); requestAnimationFrame(() => { clearTimeout(t); r(); }); });
function loadThree() {
  if (window.THREE) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement('script'), t = setTimeout(() => { s.remove(); no(); }, 25e3); s.src = THREE_SRC; s.onload = () => { clearTimeout(t); window.THREE ? ok() : no(); }; s.onerror = () => { clearTimeout(t); s.remove(); no(); }; document.head.append(s); });
}
async function boot3d() {
  if (b3state) return; b3state = 'loading'; const box = () => rig.parentElement; box().classList.remove('off'); stageMsg('<p>3D 몸을 불러오는 중이에요</p>');
  try { await loadThree(); } catch { b3state = ''; box().classList.add('off'); stageMsg('<p>3D 몸을 불러오지 못했어요.<br>아래 목록으로는 볼 수 있어요.</p><button class="btn line" id="b3-retry">다시 불러오기</button>'); rig.querySelector('#b3-retry').onclick = boot3d; openAll = true; if (tab === 'body') paintBody(); return; }
  stageMsg('<p>3D 몸을 그리는 중이에요</p>'); await frame(); await frame(); // 안내가 먼저 보이게
  let v = null; try { v = window.Body3D.create(rig.querySelector('#b3d'), { theme: dark() ? 'dark' : 'light', onPick: id => exOpen ? exOpen.pick(id) : pick(id) }); } catch (e) { console.error(e); }
  stageMsg('');
  if (!v?.ok) { b3state = 'none'; box().classList.add('off'); if (!v) stageMsg('<p>이 휴대폰에서는 3D를 그릴 수 없어요.<br>아래 목록으로 봐 주세요.</p>'); openAll = true; if (tab === 'body') paintBody(); return; }
  b3 = v; b3state = 'ok'; rig.querySelector('#fb').hidden = false; if (exOpen) paintEx(); else { b3.select(sel); if (tab === 'body') paintBody(); else b3.pause(); }
}
function pick(id, turn) { sel = id; b3?.select(id); if (id && turn) { b3?.view(BACK.has(id) ? 'back' : 'front'); faced(BACK.has(id) ? 'back' : 'front'); } paintBody(); $('#stage').classList.toggle('sel', !!id); if (id) $('#bodyscroll').scrollTop = 0; }
const pickClear = () => { sel = null; b3?.select(null); $('#stage').classList.remove('sel'); };
const faced = v => $$('#fb button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
function paintBody() {
  const all = known(), r = range(), st = T.stress(all, all, r, body()), by = st.byMuscle;
  if (!exOpen) b3?.setValues(Object.fromEntries(D.MUSCLES.map(m => [m.id, by[m.id].perWeek])), Object.fromEntries(D.MUSCLES.map(m => [m.id, by[m.id].level])));
  const sort = [...D.MUSCLES].sort((a, b) => by[b.id].perWeek - by[a.id].perWeek), any = by[sort[0].id].perWeek > 0;
  const row = m => `<button class="rowb" data-mu="${m.id}"><span>${esc(m.name).replace('·', '·<wbr>')}</span><span class="lv val"><i class="l${by[m.id].level}"></i>${LV[by[m.id].level]}</span></button>`;
  const per = v => v < .95 ? '한 주에 1세트도 안 돼요' : `한 주에 ${n0(v)}세트쯤 했어요`;
  let h;
  if (sel) {
    const m = MID[sel], b = by[sel];
    h = `<div class="pick"><div class="hd"><h2>${esc(m.name)}</h2><button class="ic" data-mu="" aria-label="선택 풀기">${I.x}</button></div><p style="font-size:19px;margin:2px 0 6px"><span class="lv"><i class="l${b.level}"></i>${LV[b.level]}</span>, ${b.perWeek ? per(b.perWeek) : '이 기간에는 안 썼어요'}</p>${b.top.map(t => `<button class="rowb" data-exi="${esc(t.ex)}" aria-label="${esc(exName(t.ex))} ${Math.round(t.share * 100)}%, 쓰는 근육 보기"><span class="nmi">${esc(exName(t.ex))}${I.info}</span><span class="val">${Math.round(t.share * 100)}%</span></button>`).join('')}<button class="go" data-grow="${m.id}">이 근육 키우는 운동${I.cv}</button></div>`;
  } else if (!any) h = `<div class="restday" style="padding-top:12px"><h2>${all.length ? '이 기간에는 운동이 없어요' : '아직 색칠할 기록이 없어요'}</h2><p>${all.length ? '기간을 더 길게 골라 보세요.' : '운동을 적으면 많이 쓴 근육부터 붉어져요.'}</p>${all.length ? '' : '<p><button class="link" data-act="demo-on">예시 데이터로 둘러보기</button></p>'}</div>`;
  else h = `<p class="big">${esc(josa(sort[0].name, '을', '를'))} 많이 썼어요</p><div class="two"><div><h3>많이 쓴 근육</h3>${sort.slice(0, 3).map(row).join('')}</div><div><h3>덜 쓴 근육</h3>${sort.slice(-3).reverse().map(row).join('')}</div></div>`;
  $('#muscle').innerHTML = h + `<details id="mu-all"${openAll ? ' open' : ''}><summary>${I.cv}근육 전체 보기</summary>${D.GROUPS.map(g => { const a = D.MUSCLES.filter(m => m.group === g); return a.length ? `<h3 class="note" style="padding-top:12px;font-weight:700">${esc(g)}</h3>${a.map(row).join('')}` : ''; }).join('')}</details><p class="note">기록으로 계산한 추정이에요.</p>`;
  $('#mu-all').ontoggle = e => { openAll = e.target.open; };
}
$('#muscle').addEventListener('click', e => { const w = e.target.closest('[data-grow]'); if (w) return guideList(MID[w.dataset.grow].group, w.dataset.grow); const b = e.target.closest('[data-mu]'); if (b) pick(b.dataset.mu || null, !!b.dataset.mu); });
$('#fb').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) { b3?.view(b.dataset.view); faced(b.dataset.view); } });
$('#b3d').addEventListener('pointermove', e => { if (e.buttons) faced(''); });
function reTheme() {
  const d = dark(); b3?.setTheme(d ? 'dark' : 'light');
  $$('.th').forEach(b => { b.classList.toggle('night', d); b.setAttribute('aria-label', d ? '화면 밝게' : '화면 어둡게'); });
  $$('[data-tm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tm === window.GYM_THEME.pick));
}
addEventListener('gym-theme', reTheme); reTheme();

// ── 운동 설명: 이 운동이 어떤 근육을 쓰는지
const STEP = v => v >= .7 ? 3 : v >= .4 ? 2 : 1, HEAT = [0, 1, 2, 4]; // 세 칸 표시와 몸 색을 같은 단계로
const dots = v => { const n = STEP(v); return `<span class="dots" role="img" aria-label="세 칸 중 ${n}칸">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on l' + HEAT[n] : ''}"></i>`).join('')}</span>`; };
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
const side = id => BACK.has(id) ? 'back' : 'front';
let exOpen = null; // {id, sel} 운동 설명을 보는 동안에는 3D 몸이 그 시트로 옮겨 와요 (몸은 하나만 만들어요)
function moveRig(host) { const from = rig.parentElement; if (from === host) return; const off = from.classList.contains('off'); from.classList.remove('off'); host.append(rig); host.classList.toggle('off', off); b3?.resize(); }
function paintEx() {
  if (!b3 || !exOpen) return; const m = D.byId(exOpen.id)?.muscles || {};
  b3.setValues({}, Object.fromEntries(D.MUSCLES.map(x => [x.id, m[x.id] ? HEAT[STEP(m[x.id])] : 0]))); b3.select(exOpen.sel); if (exOpen.face) { b3.view(exOpen.face); faced(exOpen.face); }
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
  const all = mainOf(e), g = [all.filter(x => x[1] >= .7), all.filter(x => x[1] >= .2 && x[1] < .7), all.filter(x => x[1] < .2)];
  const row = ([m, v]) => `<button data-xm="${m}" aria-pressed="false"><span>${esc(MID[m].name)}</span>${dots(v)}</button>`;
  const a = S.sets.filter(s => s.ex === id), dt = a.reduce((m, s) => s.date > m ? s.date : m, ''), l = a.filter(s => s.date === dt).sort((x, y) => x.ts - y.ts), b = bestSet(id);
  const d = sheet(e.name, `<div class="stage mini"></div><div class="mg">${g[0].length ? `<h3>주로 쓰는 근육</h3><div class="m">${g[0].map(row).join('')}</div>` : ''}${g[1].length ? `<h3>같이 쓰는 근육</h3><div class="s">${g[1].map(row).join('')}</div>` : ''}${g[2].length ? `<details><summary>${I.cv}조금 쓰는 근육 ${g[2].length}곳</summary><div class="s">${g[2].map(row).join('')}</div></details>` : ''}${all.length ? '<p class="hint">근육을 누르면 몸에서 어디인지 보여요.</p>' : '<p>등록된 근육이 없어요.</p>'}</div>
<dl class="rec">${l.length ? `<dt>지난번</dt><dd>${brief(l)}<small>${mdy(dt)}</small></dd><dt>${b.t}</dt><dd>${esc(setText(b.s))}<small>${mdy(b.s.date)}</small></dd>` : '<dt>내 기록</dt><dd>아직 없어요</dd>'}</dl>`,
    `<button class="btn act grow" id="ex-go">${peek ? '돌아가기' : choose ? '이 운동 고르기' : '이 운동 기록하기'}</button>`, { onclose: () => { exOpen = null; moveRig($('#stage')); b3?.select(sel); const v = sel ? side(sel) : 'front'; b3?.view(v); faced(b3 ? v : ''); if (tab === 'body') paintBody(); else b3?.pause(); } });
  const f = g[0].length ? g[0] : all.slice(0, 1), back = f.reduce((s, [m, v]) => s + (BACK.has(m) ? v : -v), 0);
  exOpen = { id, sel: null, face: back > 0 ? 'back' : 'front' }; moveRig(d.querySelector('.stage'));
  const mark = () => $$('[data-xm]', d).forEach(x => x.setAttribute('aria-pressed', x.dataset.xm === exOpen.sel));
  exOpen.pick = m => { if (m && !e.muscles[m]) { toast(`${josa(MID[m].name, '은', '는')} 이 운동에서 거의 안 써요`); m = null; } exOpen.sel = m; b3?.select(m); mark(); const x = m && d.querySelector(`[data-xm="${m}"]`); if (x) { const t = x.closest('details'); if (t) t.open = true; } };
  d.querySelector('.mg').onclick = ev => { const x = ev.target.closest('[data-xm]'); if (!x) return; const m = x.dataset.xm === exOpen.sel ? null : x.dataset.xm; exOpen.pick(m); if (m) { exOpen.face = side(m); b3?.view(exOpen.face); faced(exOpen.face); d.querySelector('.b').scrollTop = 0; } };
  d.querySelector('#ex-go').onclick = () => { if (peek) return d.close(); closeAll(d); if (choose) choose(); else { if (tab !== 'log') show('log'); manual(id); } };
  function closeAll(x) { if (!choose) $$('dialog[open]').forEach(y => y.close()); else x.close(); }
  if (b3) { b3.resume(); b3.resize(); paintEx(); } else boot3d();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-exi],[data-look]'); if (b) b.dataset.look ? exSheet(b.dataset.look, null, true) : exSheet(b.dataset.exi); });

/* 운동 찾아보기: 부위 → 그 부위를 가장 많이 쓰는 운동부터 */
function guide() {
  const d = sheet('어디를 키울까요?', `<div class="parts">${D.GROUPS.filter(g => D.MUSCLES.some(m => m.group === g)).map(g => `<button data-g="${esc(g)}">${esc(g)}</button>`).join('')}</div>`);
  d.querySelector('.parts').onclick = e => { const b = e.target.closest('[data-g]'); if (b) guideList(b.dataset.g); };
}
function guideList(group, only) {
  const ms = D.MUSCLES.filter(m => m.group === group), cnt = {}; S.sets.forEach(s => { cnt[s.ex] = (cnt[s.ex] || 0) + 1; });
  const d = sheet(only ? `${MID[only].name} 키우는 운동` : `${group} 운동`, `<div class="filt" role="group" aria-label="자세한 부위"><button data-f="">전체</button>${ms.map(m => `<button data-f="${m.id}">${esc(m.name)}</button>`).join('')}</div><div class="xl"></div>`);
  const draw = f => {
    $$('[data-f]', d).forEach(b => b.setAttribute('aria-pressed', b.dataset.f === (f || '')));
    const ids = f ? [f] : ms.map(m => m.id), top = e => mainOf(e)[0]?.[1] || 0;
    const xs = D.all().filter(e => !e.hidden).map(e => ({ e, v: Math.max(0, ...ids.map(i => e.muscles[i] || 0)) })).filter(x => x.v >= .4).sort((a, b) => b.v - a.v || (b.v >= top(b.e)) - (a.v >= top(a.e)) || (cnt[b.e.id] || 0) - (cnt[a.e.id] || 0));
    const row = ({ e, v }) => `<button data-exi="${esc(e.id)}"><b>${esc(e.name)}</b><span>${esc(mainOf(e).filter(x => x[1] >= .7).slice(0, 3).map(x => MID[x[0]].name).join(', '))}</span>${dots(v)}</button>`;
    const a = xs.filter(x => x.v >= .7), b = xs.filter(x => x.v < .7), nm = f ? MID[f].name : group;
    d.querySelector('.xl').innerHTML = (a.length ? `<h3>${esc(josa(nm, '을', '를'))} 주로 쓰는 운동</h3>${a.map(row).join('')}` : `<p style="padding:14px 0">${esc(josa(nm, '을', '를'))} 주로 쓰는 운동은 목록에 없어요.</p>`) + (b.length ? `<h3>${esc(josa(nm, '을', '를'))} 같이 쓰는 운동</h3>${b.map(row).join('')}` : ''); d.querySelector('.b').scrollTop = 0;
  };
  d.querySelector('.filt').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { draw(b.dataset.f); d.querySelector('h2').textContent = b.dataset.f ? `${MID[b.dataset.f].name} 키우는 운동` : `${group} 운동`; } };
  draw(only); if (only) d.querySelector(`[data-f="${only}"]`).scrollIntoView({ inline: 'center', block: 'nearest' });
}

// ── 화면 바꾸기
function render() { if (tab === 'log') renderDay(); else if (tab === 'graph') renderGraph(); else { paintRange($('#r-body')); paintBody(); } }
function show(t) {
  if (!['log', 'graph', 'body'].includes(t)) t = 'log'; tab = t; if (t !== 'log') mic.drop();
  for (const k of ['log', 'graph', 'body']) $('#v-' + k).hidden = k !== t;
  $$('#tabs button').forEach(b => b.dataset.tab === t ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  render(); if (t === 'body') { if (b3) { b3.resume(); b3.resize(); } else boot3d(); } else if (!exOpen) b3?.pause();
}

// ── 설정
const backupJson = () => JSON.stringify({ app: 'gym', v: 1, exported: new Date().toISOString(), sets: real.sets, custom: real.custom, deleted: real.deleted, settings: { body: real.settings.body, alias: real.settings.alias } });
// 공유는 .json을 받지 않는 휴대폰이 많아, 안 되면 .txt로 보내요 (불러오기는 둘 다 돼요)
function shareFile() {
  for (const [x, type] of [['json', 'application/json'], ['txt', 'text/plain']]) try { const f = new File([backupJson()], `운동기록-${today()}.${x}`, { type }); if (navigator.canShare?.({ files: [f] })) return f; } catch { }
  return null;
}
function settings() {
  const c = cfg(), sw = (id, on, t, n) => `<button class="sw" id="${id}" role="switch" aria-checked="${on}"><b>${t}</b><i></i></button><p class="note">${n}</p>`;
  const d = sheet('설정', `<div class="set"><h3>화면 밝기</h3><div class="seg" id="s-theme" role="group" aria-label="화면 밝기" style="margin-top:8px">${[['light', '밝게'], ['dark', '어둡게'], ['auto', '휴대폰 설정대로']].map(([k, t]) => `<button data-tm="${k}" aria-pressed="${window.GYM_THEME.pick === k}">${t}</button>`).join('')}</div></div>
${SOLO ? `<div class="set" id="s-solo"${solo.installed() ? ' hidden' : ''}><h3>앱으로 설치</h3><p class="note">홈 화면에서 바로 열고, 인터넷이 없어도 써요. 버튼이 안 보이면 Chrome 메뉴(⋮)의 ‘홈 화면에 추가’를 눌러 주세요.</p><button class="btn act" id="s-inst"${window.GYM_INSTALL ? '' : ' hidden'}>앱으로 설치</button></div>` : `<div class="set">${sw('s-sync', c.sync, '온라인 저장', 'Chrome과 Claude 앱 어디서 열어도 같은 기록이 보여요. 이 앱 페이지를 지우면 온라인 기록도 함께 지워져요.')}<p id="sync-why" style="margin-top:6px;font-weight:700"></p><button class="link" id="s-wipe" ${c.sync ? 'hidden' : ''}>온라인에 올린 기록 지우기</button></div>`}
<div class="set">${sw('s-quick', c.quick, '확실하면 바로 저장', '모두 알아들었을 때는 확인 화면 없이 바로 적어요.')}</div>
<div class="set"><h3>몸무게</h3><p class="note">턱걸이 같은 맨몸 운동을 계산할 때 써요. 비워 두면 70kg으로 계산해요. 이 휴대폰에만 남아요.</p>${numIn('s-body', c.body, 'kg', 'decimal', '몸무게')}</div>
<div class="set"><h3>백업</h3><p class="note">지금 내 기록은 ${n0(real.sets.length)}세트예요. ${SOLO ? '기록은 이 휴대폰의 Chrome 안에만 있어요. Chrome 데이터를 지우거나 휴대폰을 바꾸면 사라지니 파일로 남겨 두세요.' : '가끔 파일로 남겨 두면 안심돼요.'}</p><button class="btn line" id="s-save">백업 파일 저장</button>${SOLO && shareFile() ? '<button class="btn line" id="s-share">다른 앱으로 보내기</button>' : ''}<button class="btn line" id="s-load">백업 불러오기</button>${kept().length ? '<button class="btn line" id="s-kept">읽지 못한 원본 보기</button>' : ''}<div id="s-io"></div><input type="file" id="s-file" class="sr" tabindex="-1" aria-label="백업 파일" accept=".json,application/json,text/plain"></div>
<div class="set" id="s-custom"></div>
<div class="set"><h3>예시 데이터</h3><button class="btn line" id="s-demo">${demo ? '예시 나가기' : '예시 데이터로 둘러보기'}</button></div>
${SOLO ? '<div class="set"><h3>말로 적기</h3><p class="note">말한 소리는 글로 바꾸려고 Chrome이 Google에 보내요. 이 앱은 소리를 저장하지 않아요. 글로 적으면 아무것도 보내지 않아요.</p></div>' : ''}
<div class="set"><h3>전체 삭제</h3><p class="note">기록과 내가 만든 운동을 모두 지워요. 되돌릴 수 없어요.</p><button class="btn line" id="s-del">전체 삭제</button><div id="s-delbox"></div></div>`);
  const q = s => d.querySelector(s), io = q('#s-io'); paintSync();
  q('#s-theme').onclick = e => { const b = e.target.closest('[data-tm]'); if (b) window.GYM_THEME.set(b.dataset.tm); };
  if (SOLO) { q('#s-inst').onclick = () => solo.install(); if (q('#s-share')) q('#s-share').onclick = async () => { try { await navigator.share({ files: [shareFile()], title: '운동 기록 백업' }); setCfg('backup', Date.now()); notice(); toast('백업을 보냈어요'); } catch (e) { if (e?.name !== 'AbortError') toast('보내지 못했어요. 백업 파일 저장을 눌러 주세요'); } }; }
  else q('#s-sync').onclick = () => { setCfg('sync', !cfg().sync); cloud.apply(); };
  if (!SOLO) q('#s-wipe').onclick = () => confirmSheet('온라인 기록을 지울까요?', '온라인 사본만 지워요. 휴대폰 기록은 그대로 남아요. 다른 기기에서 온라인 저장이 켜져 있으면 그 기기의 기록이 다시 올라갈 수 있어요.', '온라인에서 지우기', () => (toast('온라인 기록을 지우고 있어요'), cloud.wipe().then(n => toast(n ? '온라인 기록을 지웠어요' : '온라인에 올린 기록이 없어요'), e => toast(e instanceof Error ? e.message : '지우지 못했어요. 잠시 뒤 다시 해 주세요.'))));
  q('#s-quick').onclick = e => { setCfg('quick', !cfg().quick); e.currentTarget.setAttribute('aria-checked', cfg().quick); };
  q('#s-body').onchange = e => { const v = read(e.target); if (e.target.value.trim() && !(v >= 20 && v <= 400)) { toast('20에서 400 사이로 적어 주세요'); e.target.value = cfg().body ?? ''; return; } setCfg('body', v || null); render(); };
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
  const customList = () => { const b = q('#s-custom'); if (!b) return; const mine = S.custom.filter(e => !e.hidden); b.hidden = !mine.length; b.innerHTML = `<h3>내가 만든 운동</h3>${mine.map(e => `<div class="rowb"><button data-ce="${e.id}" style="flex:1;text-align:start">${esc(e.name)}</button><button class="link" data-cd="${e.id}">지우기</button></div>`).join('')}`; }; customList();
  q('#s-custom').onclick = e => {
    const a = e.target.closest('[data-ce]'), b = e.target.closest('[data-cd]'), x = S.custom.find(c => c.id === (a?.dataset.ce || b?.dataset.cd)); if (!x) return;
    if (a) return exForm(x, x.name, customList); const n = S.sets.filter(s => s.ex === x.id).length;
    if (n) return toast(`이 운동으로 적은 ${n}세트가 있어 지울 수 없어요`);
    S.custom = S.custom.filter(c => c !== x); S.deleted[x.id] = { u: bump(x), m: today().slice(0, 7) }; changed(); customList();
    toast(`${x.name} 운동을 지웠어요`, () => { const u = (S.deleted[x.id]?.u || 0) + 1; delete S.deleted[x.id]; S.custom = S.custom.filter(c => c.id !== x.id).concat({ ...x, u: Math.max(bump(x), u) }); changed(); customList(); });
  };
  q('#s-demo').onclick = () => { d.close(); setDemo(!demo); };
  q('#s-del').onclick = () => {
    if (demo) { toast('예시에서 나간 뒤에 할 수 있어요'); return; }
    q('#s-delbox').innerHTML = `<label class="fld"><span>정말 지우려면 ‘삭제’라고 적어 주세요</span><input type="text" id="s-word" autocomplete="off"></label><p class="note">${SOLO ? '백업 파일이 없으면 다시 가져올 수 없어요.' : cfg().sync ? '온라인에 올린 기록도 함께 지워져요.' : '온라인에 올린 적이 있다면 그 기록은 남아요. 온라인 저장을 다시 켤 때 어떻게 할지 물어볼게요.'}</p><button class="btn ink" id="s-delgo" disabled>${n0(real.sets.length)}세트 모두 지우기</button>`;
    q('#s-word').oninput = e => { q('#s-delgo').disabled = e.target.value.trim() !== '삭제'; };
    q('#s-delgo').onclick = () => {
      pull(); const w = SOLO || cfg().sync ? {} : { w: 1 }; [...real.sets, ...real.custom].forEach(s => { real.deleted[s.id] = { u: bump(s), m: (s.date || today()).slice(0, 7), ...w }; });
      real.sets = []; real.custom = []; real.batches = []; stamp('batches'); real.settings.alias = {}; stamp('alias'); changed(); d.close(); toast('모두 지웠어요');
    };
    q('#s-delbox').scrollIntoView({ block: 'end' });
  };
}
function importText(t) {
  let o; try { o = JSON.parse(String(t).trim()); } catch { return { msg: '백업 글이 아니에요. 처음부터 끝까지 복사했는지 봐 주세요.' }; }
  if (!o || o.v !== 1 || !Array.isArray(o.sets)) return { msg: '이 앱의 백업이 아니에요. 아무것도 바꾸지 않았어요.' };
  const sets = o.sets.map(cleanSet).filter(Boolean), custom = (Array.isArray(o.custom) ? o.custom : []).map(cleanEx).filter(Boolean), bad = o.sets.length - sets.length, have = new Set(real.sets.map(s => s.id));
  // 직접 불러온 것이니, 온라인을 포함해 전에 남은 '지운 표시'보다 우선해요(r). 고친 내용은 더 나중 것이 그대로 이겨요
  const live = f => f.map(x => ({ ...x, r: Math.max(Date.now(), (real.deleted[x.id]?.u || 0) + 1) }));
  pull(); merge(real, { sets: live(sets), custom: live(custom), deleted: {} }); if (!cfg().body && num(o.settings?.body, 20, 400)) setCfg('body', o.settings.body);
  // 배운 운동 이름: 아는 운동만 받고, 이 휴대폰에서 고른 것은 그대로 둬요
  D.setCustom(real.custom); const al = o.settings?.alias, mine = cfg().alias, more = {};
  if (al && typeof al === 'object' && !Array.isArray(al)) for (const [k, v] of Object.entries(al).slice(0, 1000)) { const n = norm(k); if (n && n.length <= 60 && typeof v === 'string' && !Object.hasOwn(mine, n) && D.byId(v) && !D.byId(v).hidden) more[n] = v; }
  if (Object.keys(more).length) setCfg('alias', { ...more, ...mine });
  const add = sets.filter(s => !have.has(s.id)).length; if (SOLO) setCfg('nag', Date.now()); changed();
  return { ok: true, msg: `${n0(add)}세트를 새로 넣었어요.${sets.length - add ? ` ${n0(sets.length - add)}세트는 이미 있었어요.` : ''}${bad ? ` ${n0(bad)}세트는 읽지 못해 뺐어요.` : ''}` };
}

// ── 예시 데이터: 메모리에만 있고 저장·백업·온라인 어디에도 가지 않아요
function sample() {
  let x = 20241; const rnd = () => (x = x * 16807 % 2147483647) / 2147483647, out = [], end = today(), N = 122;
  const plan = [ // [운동, 시작 무게, 횟수, 세트, 증가폭, 며칠마다]
    [['bench_press', 60, 8, 4, 2.5, 17], ['incline_db_press', 18, 10, 3, 2, 30], ['cable_fly', 15, 12, 3, 2.5, 40], ['cable_pushdown', 25, 12, 3, 2.5, 35], ['pushup', 0, 15, 2, 0, 0]],
    [['deadlift', 90, 5, 3, 5, 18], ['pullup', 0, 7, 3, 0, 0], ['barbell_row', 50, 9, 3, 2.5, 25], ['lat_pulldown', 50, 11, 3, 5, 45], ['barbell_curl', 25, 10, 3, 2.5, 45]],
    [['squat', 80, 6, 4, 5, 20], ['leg_press', 140, 10, 3, 10, 28], ['leg_curl', 35, 12, 3, 5, 50], ['standing_calf_raise', 50, 15, 3, 5, 60], ['plank', 0, 0, 2, 0, 0]],
    [['overhead_press', 37.5, 7, 4, 2.5, 40], ['lateral_raise', 8, 13, 4, 1, 45], ['reverse_pec_deck', 30, 14, 3, 5, 70], ['face_pull', 22.5, 14, 2, 2.5, 60], ['hanging_leg_raise', 0, 10, 3, 0, 0]]
  ];
  let k = 0;
  for (let i = N; i >= 0; i--) {
    const date = shift(end, -i), wd = at(date).getDay(), trip = i > 62 && i < 71; if (i && (![1, 3, 5, 6].includes(wd) || trip || rnd() < .17)) continue;
    const t0 = at(date).getTime() + 7 * 36e5, gone = N - i; let n = 0;
    plan[k++ % 4].forEach(([ex, kg, reps, sets, inc, every]) => {
      if (rnd() < .1) return;
      const up = every ? Math.floor(gone / every) * inc : 0, drop = ex === 'overhead_press' && i < 45 ? 7.5 : 0, off = i > 55 && i <= 62 ? .9 : 1, g = inc && inc < 2.5 ? inc : 2.5, w = Math.round((kg + up - drop) * off / g) * g, more = every ? 0 : Math.floor(gone / 30);
      for (let s = 0; s < sets; s++) {
        const o = ex === 'plank' ? { reps: null, sec: 50 + Math.floor(gone / 20) * 10 - s * 10 } : { reps: Math.max(3, reps + more + (rnd() < .3 ? 1 : 0) - Math.floor(s * (.4 + rnd() * .8))), sec: null }, ts = t0 + n++ * 15e4;
        out.push({ id: 'x_' + out.length, ts, date, ex, kg: w, ...o, u: ts });
      }
    });
  }
  return { ...blank(), sets: out };
}
function setDemo(on) {
  rollover(); if (on === demo) return; mic.drop(); hideToast();
  if (on) { saveDraft(); demo = true; S = sample(); draft.value = ''; } else { demo = false; S = real; draft.value = draftMem; toast('내 기록으로 돌아왔어요'); }
  D.setCustom(S.custom); gEx = null; pickClear(); day = today(); grow(); paintBanner(); render(); $$('.scroller').forEach(e => { e.scrollTop = 0; }); if (!on) cloud.wake();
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
  const b = e.target.closest('[data-act],[data-tab],[data-set],[data-more],[data-eg],[data-go]'); if (!b || b.closest('dialog')) return; const q = b.dataset;
  if (q.tab) show(q.tab); else if (q.set) editSet(q.set); else if (q.more) manual(q.more, true); else if (q.go) go(q.go);
  else if (q.eg) { setDraft(q.eg); write(); }
  else ({ settings, guide, theme: () => window.GYM_THEME.set(dark() ? 'light' : 'dark'), manual: () => picker('운동 고르기', id => manual(id)), 'demo-on': () => setDemo(true), 'demo-off': () => setDemo(false), seen: () => { try { localStorage.setItem('gym.seen', unseen()); } catch { } paintBanner(); } })[q.act]?.();
});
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
  if (e.key !== KEY || !e.newValue || e.newValue === lastRaw) return; pull(); if (!demo) { D.setCustom(real.custom); render(); }
  $('#s-quick')?.setAttribute('aria-checked', cfg().quick); const b = $('#s-body'); if (b && b !== document.activeElement) b.value = cfg().body ?? ''; cloud.apply();
});
addEventListener('online', () => cloud.wake());
setInterval(() => { if (document.hidden) return; rollover(); cloud.wake(6e4); }, 2e4);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { b3?.pause(); return; } if (tab === 'body' || exOpen) b3?.resume();
  rollover(); cloud.wake();
});
addEventListener('hashchange', () => show({ '#graph': 'graph', '#body': 'body' }[location.hash] || 'log'));

function start(hot) {
  load(); const h = hot && typeof hot === 'object' ? hot : {};
  if (h.data) try { mergeStore(real, parseStore(h.data).r); } catch { }
  let dr = ''; try { dr = localStorage.getItem(DRAFT) || ''; } catch { } draft.value = draftMem = typeof h.draft === 'string' && h.draft ? h.draft : dr;
  if (okDate(h.day) && h.day <= today()) day = h.day;
  D.setCustom(S.custom); paintBanner(); grow(); show(h.tab || { '#graph': 'graph', '#body': 'body' }[location.hash] || 'log'); cloud.run();
}
try { window.claude?.hot?.snapshot?.(() => ({ tab, day, draft: demo ? draftMem : draft.value, data: canWrite ? null : JSON.stringify(real) })); } catch { }
window.__gym = { mic, merge, cloud, get S() { return S; }, get real() { return real; }, get b3() { return b3; } }; // 시험용
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
})();
