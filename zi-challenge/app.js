/* 生字挑戰賽 主程式 */
(function () {
'use strict';
const WORDS = window.WORDS, LINES = window.LINES || {};
const API_URL = ((window.ZC_CONFIG || {}).API_URL || '').trim();
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
const AV = ['av1', 'av2', 'av3', 'av4', 'av5', 'av6'];
const avSrc = a => `img/${AV.includes(a) ? a : 'av1'}.png`;
const LS = { get(k, d) { try { const v = localStorage.getItem('zc_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('zc_' + k, JSON.stringify(v)); } catch (e) {} } };

/* ---------- 字庫 ---------- */
const GROUPS = [...WORDS.basic.map(g => ({ ...g, set: '基礎字' })), ...WORDS.g4.map(g => ({ ...g, set: '小四生字' })), ...WORDS.g5.map(g => ({ ...g, set: '小五生字' }))];
const WORD = {};
for (const g of GROUPS) for (const it of g.items) (WORD[it.c] ??= []).push({ w: it.w, g: g.id });
const wordOf = (c, gid) => { const l = WORD[c] || []; return (l.find(x => x.g === gid) || l[0] || { w: c }).w; };
const ALLCH = [...new Set(GROUPS.flatMap(g => g.items.map(i => i.c)))];

/* ---------- 設定與資料 ---------- */
const GRADES = ['四年級', '五年級'];
const BANKS = { '四年級': ['basic', 'g4'], '五年級': ['basic', 'g5'] };          // 每個年級看得到的字庫；沒設年級（測試者）全部都有
const TABN = { basic: '基礎字', g4: '小四生字', g5: '小五生字' }, ALLN = { basic: '全部基礎字', g4: '小四全部生字', g5: '小五全部生字' };
const RV = 2;                                                                    // 名單版本：第 2 版加入年級與四年級學生
const G4_STU = ['宥峯', '語宸', '軒銘'], G5_STU = ['政維', '侑秀', '偲嘉'];
const DEF = { students: [...G5_STU, '測試者'].map(name => ({ name })),
  settings: { choices: 4, per: 10, monT: 14, race: 2 }, assign: {} };
const clone = o => JSON.parse(JSON.stringify(o));
let cfg = normCfg(LS.get('cfg', null));
let local = LS.get('rounds', []);          // 本機紀錄（含尚未上傳）
let outbox = LS.get('outbox', []);
let serverStats = {};
function normCfg(c) { c = c && typeof c === 'object' ? clone(c) : clone(DEF); c.students = Array.isArray(c.students) && c.students.length ? c.students : clone(DEF.students); c.settings = { ...DEF.settings, ...(c.settings || {}) }; c.assign = c.assign || {}; return upRoster(c); }
function upRoster(c) {
  if ((c.rv || 0) >= RV) return c;
  c.students.forEach(s => { if (!s.grade) s.grade = G4_STU.includes(s.name) ? '四年級' : G5_STU.includes(s.name) ? '五年級' : ''; });
  c.students = [...G4_STU.filter(n => !c.students.some(s => s.name === n)).map(name => ({ name, grade: '四年級' })), ...c.students];
  c.rv = RV; return c;
}
const setMode = t => { $('#mode').textContent = t; $('#tMode').textContent = t; };
async function apiGet(params) {
  const u = new URL(API_URL); for (const k in params) u.searchParams.set(k, params[k]);
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 20000);
  try { const r = await fetch(u, { signal: ctl.signal }); return await r.json(); } finally { clearTimeout(tm); }
}
async function apiPost(body) {
  const r = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
  return r.json();
}
async function loadCfg() {
  if (!API_URL) { setMode('本機模式（紀錄只存在這台裝置）'); return; }
  setMode('連線中…');
  try {
    const j = await apiGet({ action: 'config' });
    if (j.ok) {
      if (j.cfg) {
        cfg = normCfg(j.cfg); LS.set('cfg', cfg);
        for (const s of cfg.students) { const a = LS.get('av_' + s.name, ''); if (a && !s.avatar) { s.avatar = a; apiPost({ action: 'avatar', student: s.name, avatar: a }).catch(() => {}); } }
      }
      setMode('雲端同步 ✓');
    }
    else setMode('雲端連線失敗，先用本機');
  } catch (e) { setMode('離線中，紀錄會先存在這台裝置'); }
  flush(); refresh();
}
async function flush() {
  if (!API_URL || !outbox.length) return;
  const keep = [];
  for (const r of outbox) { try { const j = await apiPost({ action: 'round', round: r }); if (!j.ok) keep.push(r); } catch (e) { keep.push(r); } }
  outbox = keep; LS.set('outbox', outbox);
}
function saveRound(r) { local.push(r); local = local.slice(-500); LS.set('rounds', local); if (API_URL) { outbox.push(r); LS.set('outbox', outbox); flush(); } }
async function loadMyStats(n) {
  serverStats = {};
  if (!API_URL) return;
  try { const j = await apiGet({ action: 'mystats', student: n }); if (j.ok) serverStats = j.stats || {}; } catch (e) {}
}
function statsOf(rounds) { const m = {}; for (const r of rounds) for (const d of r.detail || []) { m[d.c] ??= { w: 0, o: 0, g: d.g }; d.ok ? m[d.c].o++ : m[d.c].w++; } return m; }
function myStats(n) {
  if (!API_URL) return statsOf(local.filter(r => r.name === n).slice(-30));
  const m = clone(serverStats); const pend = statsOf(outbox.filter(r => r.name === n));
  for (const c in pend) { m[c] ??= { w: 0, o: 0, g: pend[c].g }; m[c].w += pend[c].w; m[c].o += pend[c].o; }
  return m;
}
const myWrong = n => { const m = myStats(n); return Object.keys(m).filter(c => m[c].w > 0 && m[c].w >= m[c].o).sort((a, b) => m[b].w - m[a].w); };
const stu = n => cfg.students.find(s => s.name === n);
const gradeOf = n => (stu(n) || {}).grade || '';
const banksOf = n => BANKS[gradeOf(n)] || ['basic', 'g4', 'g5'];
const asgOf = n => [...new Set([...(cfg.assign[n] || []), ...(cfg.assign['__' + gradeOf(n)] || []), ...(cfg.assign.__all || [])])];
const TGTS = () => [['__all', '全部學生'], ...GRADES.map(g => ['__' + g, g + '全部']), ...cfg.students.map(s => [s.name, s.name])];
const tgtName = k => (TGTS().find(x => x[0] === k) || [k, k])[1];
const byGrade = () => [...GRADES, ''].map(g => [g, cfg.students.map((s, i) => ({ ...s, i })).filter(s => (GRADES.includes(s.grade) ? s.grade : '') === g)]).filter(x => x[1].length);
const avatarOf = n => (stu(n) || {}).avatar || LS.get('av_' + n, '');

/* ---------- 語音：曉臻 mp3，失敗時用裝置語音 ---------- */
const isTab = /iPad|Android|Tablet/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const AU = new Audio(); AU.preload = 'auto';
let auQueue = [], auCb = null, auTok = 0;
let voices = [];
function loadVoices() { try { voices = speechSynthesis.getVoices().filter(v => /^zh|cmn/i.test(v.lang)); } catch (e) { voices = []; } }
try { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; } catch (e) {}
function pickVoice() {
  const want = LS.get('voice', 'auto');
  if (want !== 'auto') { const v = voices.find(v => v.name === want); if (v) return v; }
  const tw = voices.filter(v => /TW|Hant|台|臺/i.test(v.lang + v.name)), f = (re, l = voices) => l.find(v => re.test(v.name));
  if (isTab) return f(/Google/i, tw) || f(/HsiaoChen|曉臻/i) || tw[0] || voices[0];
  return f(/HsiaoChen|曉臻/i) || f(/Google/i, tw) || tw[0] || voices[0];
}
function speakText(t, cb) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t), v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
    u.rate = 0.85 * (+LS.get('rate', 1)); let d = false; const fin = () => { if (!d) { d = true; cb && cb(); } };
    u.onend = fin; u.onerror = fin; setTimeout(fin, Math.max(2500, t.length * 420)); speechSynthesis.speak(u);
  } catch (e) { cb && cb(); }
}
function stopVoice() { auTok++; auQueue = []; try { AU.pause(); } catch (e) {} try { speechSynthesis.cancel(); } catch (e) {} $('#sayBtn').classList.remove('talk'); }
function say(keys, cb) {
  stopVoice(); const tok = auTok; auQueue = [...keys]; auCb = cb;
  $('#sayBtn').classList.add('talk');
  const next = () => {
    if (tok !== auTok) return;
    const k = auQueue.shift();
    if (!k) { $('#sayBtn').classList.remove('talk'); const c = auCb; auCb = null; c && c(); return; }
    const text = LINES[k] || '';
    if (LS.get('vmode', 'mp3') === 'device') { speakText(text, next); return; }
    let done = false; const fin = () => { if (!done) { done = true; next(); } };
    AU.onended = fin; AU.onerror = () => { if (!done) { done = true; speakText(text, next); } };
    AU.src = 'audio/' + encodeURIComponent(k) + '.mp3'; AU.playbackRate = +LS.get('rate', 1);
    const p = AU.play(); if (p && p.catch) p.catch(() => { if (!done) { done = true; speakText(text, next); } });
  };
  next();
}

/* ---------- 音效（Web Audio 合成） ---------- */
let ac = null, master = null;
function actx() { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = .9; master.connect(ac.destination); } catch (e) {} } if (ac && ac.state === 'suspended') ac.resume(); return ac; }
function osc(type, f0, f1, dur, vol = .2, delay = 0) {
  const a = actx(); if (!a) return; const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, vol = .3, f = 1200, type = 'bandpass', delay = 0, q = 1) {
  const a = actx(); if (!a) return; const t = a.currentTime + delay, n = a.sampleRate * dur | 0, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = vol;
  s.connect(fl).connect(g).connect(master); s.start(t);
}
const SFX = {
  shoot() { noise(.12, .5, 2500, 'highpass'); osc('square', 900, 180, .14, .12); },
  ding() { osc('triangle', 1320, 0, .25, .22); osc('triangle', 1980, 0, .35, .14, .06); },
  clank() { osc('square', 300, 160, .12, .12); noise(.08, .25, 3500, 'bandpass', 0, 4); },
  pop() { noise(.07, .8, 1800, 'bandpass', 0, .8); osc('sine', 700, 1500, .08, .2); },
  boing() { osc('sine', 180, 520, .25, .25); osc('sine', 520, 200, .2, .15, .12); },
  coin() { osc('square', 988, 0, .08, .1); osc('square', 1319, 0, .3, .1, .08); },
  boost() { noise(.5, .25, 600, 'lowpass'); osc('sawtooth', 120, 420, .5, .08); },
  crash() { noise(.45, .7, 500, 'lowpass'); osc('square', 140, 50, .35, .15); },
  boom() { noise(.35, .8, 400, 'lowpass'); osc('sine', 180, 40, .4, .4); },
  roar() { osc('sawtooth', 110, 70, .6, .12); osc('sawtooth', 115, 75, .6, .1); noise(.5, .15, 300, 'lowpass'); },
  step(v = .3) { osc('sine', 90, 45, .14, v); },
  hurt() { osc('square', 400, 120, .35, .15); noise(.2, .4, 800); },
  magic() { for (let i = 0; i < 5; i++) osc('sine', 800 + i * 220, 0, .12, .08, i * .04); },
  bad() { osc('sine', 260, 200, .22, .22); },
  win() { [523, 659, 784, 1047, 1319].forEach((f, i) => osc('triangle', f, 0, .25, .18, i * .11)); },
  tick() { osc('sine', 1000, 0, .04, .05); }
};
let engine = null;
function engineOn() { const a = actx(); if (!a || engine) return; const o = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain(), fl = a.createBiquadFilter(); o.type = 'sawtooth'; o2.type = 'square'; fl.type = 'lowpass'; fl.frequency.value = 500; g.gain.value = .045; o.frequency.value = 55; o2.frequency.value = 27.5; o.connect(fl); o2.connect(fl); fl.connect(g).connect(master); o.start(); o2.start(); engine = { o, o2, g }; }
function engineSet(f) { if (engine && ac) { engine.o.frequency.setTargetAtTime(f, ac.currentTime, .15); engine.o2.frequency.setTargetAtTime(f / 2, ac.currentTime, .15); } }
function engineOff() { if (engine) { try { engine.g.gain.setTargetAtTime(0, ac.currentTime, .05); engine.o.stop(ac.currentTime + .3); engine.o2.stop(ac.currentTime + .3); } catch (e) {} engine = null; } }

/* ---------- 畫面切換 ---------- */
function go(id) {
  $$('.screen').forEach(s => s.classList.toggle('on', s.id === id));
  if (id !== 'play') endGameLoop();
  if (id === 'home') renderHome();
  if (id === 'hub') renderHub();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) { stopVoice(); go(b.dataset.go); } });
function msg(t, h) { $('#msgT').textContent = t; $('#msgB').innerHTML = h || ''; $('#msgM').classList.add('on'); }
$('#msgOk').onclick = () => $('#msgM').classList.remove('on');
function refresh() { if ($('#home').classList.contains('on')) renderHome(); if ($('#hub').classList.contains('on')) renderHub(); }

/* ---------- 首頁、角色 ---------- */
let me = null;
function renderHome() {
  $('#kids').innerHTML = byGrade().map(([g, l]) => `<div class="kg"><span class="kgt">${g || '其他'}</span><div class="kl">${l.map(s => { const a = avatarOf(s.name); return `<button class="kid" data-i="${s.i}">${a ? `<img src="${avSrc(a)}" alt="">` : '<div class="noav">?</div>'}${esc(s.name)}</button>`; }).join('')}</div></div>`).join('');
}
$('#kids').onclick = e => {
  const b = e.target.closest('.kid'); if (!b) return; actx();
  me = cfg.students[+b.dataset.i].name; hubTab = gradeOf(me) === '四年級' ? 'g4' : 'basic'; loadMyStats(me).then(() => { if ($('#hub').classList.contains('on')) renderHub(); });
  if (!avatarOf(me)) openAv(); else go('hub');
};
function openAv() {
  $('#avTitle').textContent = `${me}，選一個你的角色`; const cur = avatarOf(me);
  $('#avs').innerHTML = AV.map(a => `<button data-a="${a}" class="${a === cur ? 'sel' : ''}"><img src="${avSrc(a)}" alt=""></button>`).join(''); go('avatar');
}
$('#avs').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a, s = stu(me);
  if (s) s.avatar = a; LS.set('av_' + me, a); LS.set('cfg', cfg); SFX.ding();
  if (API_URL) apiPost({ action: 'avatar', student: me, avatar: a }).catch(() => {});
  go('hub');
};
$('#chAv').onclick = openAv;

/* ---------- 大廳 ---------- */
let hubTab = 'basic';
function renderHub() {
  if (!me) { go('home'); return; }
  const a = avatarOf(me);
  $('#me').innerHTML = `${a ? `<img src="${avSrc(a)}" alt="">` : ''}<b>${esc(me)}</b>`;
  const st = local.filter(r => r.name === me).reduce((s, r) => s + (r.ok || 0), 0); $('#hubStars').textContent = `★ ${st}`;
  const asg = asgOf(me), banks = banksOf(me);
  const wr = myWrong(me), myCh = [...new Set(myGroups().flatMap(g => g.items.map(i => i.c)))];
  const tabs = [...banks.map(k => [k, TABN[k]]), ['asg', `老師指定${asg.length ? '（' + asg.length + '）' : ''}`], ['wrong', `我的錯字${wr.length ? '（' + wr.length + '）' : ''}`], ['mix', '自己挑字']];
  $('#hubTabs').innerHTML = tabs.map(([k, t]) => `<button class="tab ${k === hubTab ? 'on' : ''}" data-t="${k}">${t}</button>`).join('');
  const card = (id, t, chars, n) => `<button class="card" data-set="${id}"><span class="t">${esc(t)}</span><span class="c kai">${esc(chars.join(''))}</span><span class="n">${n}</span></button>`;
  let h = '';
  if (TABN[hubTab]) {
    const gs = WORDS[hubTab];
    h = `<div class="grid cards">${gs.map(g => card(g.id, g.name, g.items.map(i => i.c), `${g.items.length} 個字`)).join('')}${card('all_' + hubTab, ALLN[hubTab], gs.flatMap(g => g.items.map(i => i.c)).slice(0, 12), `${gs.reduce((s, g) => s + g.items.length, 0)} 個字・可自己挑`)}</div>`;
  } else if (hubTab === 'asg') h = asg.length ? `<div class="grid cards">${card('asg', '老師指定的字', asg, `${asg.length} 個字`)}</div>` : '<div class="empty">老師還沒有指定字喔！</div>';
  else if (hubTab === 'wrong') h = wr.length ? `<div class="grid cards">${card('wrong', '我的錯字複習', wr, `${wr.length} 個字`)}</div>` : '<div class="empty">太棒了，目前沒有錯字！</div>';
  else h = `<div class="grid cards">${card('mix', '自己挑字', myCh.slice(0, 12), `從 ${myCh.length} 個字裡挑`)}</div>`;
  $('#hubBody').innerHTML = h;
}
$('#hubTabs').onclick = e => { const b = e.target.closest('.tab'); if (b) { hubTab = b.dataset.t; renderHub(); } };
$('#hubBody').onclick = e => { const b = e.target.closest('.card'); if (b) openPick(b.dataset.set); };

const myGroups = () => { const n = banksOf(me).map(k => TABN[k]); return GROUPS.filter(g => n.includes(g.set)); };

/* ---------- 選字與選遊戲 ---------- */
let pick = { title: '', groups: [], sel: new Set(), set: '' }, gameKey = LS.get('game', 'shoot');
const GAME_INFO = [
  ['shoot', '射擊靶場', '移動的靶子，瞄準正確的字開槍！', `<svg viewBox="0 0 100 100"><circle cx="50" cy="44" r="36" fill="#ff6b4a"/><circle cx="50" cy="44" r="25" fill="#fff"/><circle cx="50" cy="44" r="14" fill="#ff6b4a"/><rect x="46" y="78" width="8" height="20" fill="#8a5a2b"/><circle cx="50" cy="44" r="40" fill="none" stroke="#e33" stroke-width="4" stroke-dasharray="10 8"/></svg>`],
  ['race', '開跑車', '左右操控跑車，衝進正確的字！', `<svg viewBox="0 0 100 100"><rect x="20" y="10" width="60" height="80" rx="22" fill="#ff6b4a"/><rect x="28" y="26" width="44" height="18" rx="6" fill="#bdeaf7"/><rect x="10" y="18" width="12" height="20" rx="4" fill="#333"/><rect x="78" y="18" width="12" height="20" rx="4" fill="#333"/><rect x="10" y="62" width="12" height="20" rx="4" fill="#333"/><rect x="78" y="62" width="12" height="20" rx="4" fill="#333"/></svg>`],
  ['mon', '打怪獸', '怪獸越走越近，快用魔法打退牠！', '<img src="img/m5.png" alt="">'],
  ['bub', '打泡泡', '戳破有正確生字的泡泡！', `<svg viewBox="0 0 100 100"><circle cx="40" cy="58" r="30" fill="#bdeaf7" stroke="#58c4ea" stroke-width="4"/><circle cx="30" cy="46" r="7" fill="#fff"/><circle cx="76" cy="28" r="16" fill="#bdeaf7" stroke="#58c4ea" stroke-width="4"/><circle cx="72" cy="23" r="4" fill="#fff"/></svg>`]
];
function openPick(id) {
  let groups = [], title = '', pre = null;
  const fake = (n, a) => [{ id: 'x', name: n, items: a.map(c => ({ c, w: wordOf(c) })) }];
  if (id.startsWith('all_')) { const k = id.slice(4); groups = WORDS[k]; title = ALLN[k]; }
  else if (id === 'mix') { groups = myGroups(); title = '自己挑字'; pre = []; }
  else if (id === 'asg') { groups = fake('老師指定', asgOf(me)); title = '老師指定'; }
  else if (id === 'wrong') { groups = fake('我的錯字', myWrong(me)); title = '錯字複習'; }
  else { const g = GROUPS.find(g => g.id === id); groups = [g]; title = g.set + '・' + g.name; }
  pick = { title, groups, set: id, sel: new Set(pre ?? groups.flatMap(g => g.items.map(i => i.c))) };
  $('#pickTitle').textContent = title; renderPick(); go('pick');
}
function renderPick() {
  const multi = pick.groups.length > 1;
  $('#pickChars').innerHTML = pick.groups.map(g => `${multi ? `<div class="grp">${esc((g.set ? g.set + '・' : '') + g.name)} <button class="btn sm" data-ga="${esc(g.id)}">這組全選</button></div>` : ''}<div class="chars kai">${g.items.map(i => `<button class="ch ${pick.sel.has(i.c) ? 'on' : ''}" data-c="${esc(i.c)}">${esc(i.c)}</button>`).join('')}</div>`).join('');
  $('#pickCount').textContent = `已選 ${pick.sel.size} 個字`;
  $('#games').innerHTML = GAME_INFO.map(([k, t, d, ic]) => `<button class="game ${k === gameKey ? 'on' : ''}" data-g="${k}">${ic}${t}<small>${d}</small></button>`).join('');
}
$('#pickChars').onclick = e => {
  const ga = e.target.closest('[data-ga]'); if (ga) { pick.groups.find(g => g.id === ga.dataset.ga).items.forEach(i => pick.sel.add(i.c)); renderPick(); return; }
  const b = e.target.closest('.ch'); if (!b) return; const c = b.dataset.c; pick.sel.has(c) ? pick.sel.delete(c) : pick.sel.add(c); b.classList.toggle('on'); $('#pickCount').textContent = `已選 ${pick.sel.size} 個字`;
};
$('#pAll').onclick = () => { pick.groups.forEach(g => g.items.forEach(i => pick.sel.add(i.c))); renderPick(); };
$('#pNone').onclick = () => { pick.sel.clear(); renderPick(); };
$('#games').onclick = e => { const b = e.target.closest('.game'); if (b) { gameKey = b.dataset.g; LS.set('game', gameKey); $$('.game').forEach(x => x.classList.toggle('on', x === b)); } };
$('#start').onclick = () => { if (!pick.sel.size) { msg('還沒選字', '請先點選要練習的字'); return; } startGame([...pick.sel], gameKey); };

/* ---------- 遊戲引擎 ---------- */
let G = null, raf = 0, timers = [], parts = [];
const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
const stage = () => $('#stage');
function gidOf(c) {
  const has = g => g.items.some(i => i.c === c), g = pick.groups.find(has);
  if (g && g.id !== 'x') return g.id;
  const own = TABN[banksOf(me)[1]], m = GROUPS.find(g => g.set === own && has(g)) || GROUPS.find(has); return m ? m.id : null;
}
const sayKey = c => { const g = gidOf(c); return g && g[0] === 'h' && LINES['p4_' + c] ? 'p4_' + c : 'p_' + c; };   // 小四語詞和基礎字／小五不同時，用小四的錄音
function endGameLoop() { cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers = []; engineOff(); if (G && G.game && G.game.destroy) G.game.destroy(); parts = []; }
function startGame(chars, mode) {
  endGameLoop(); actx();
  const per = +cfg.settings.per || 0; let qs = shuffle(chars); if (per && qs.length > per) qs = qs.slice(0, per);
  G = { mode, qs, i: 0, ok: 0, detail: [], chars, set: pick.title, q: null, t: 0, last: performance.now() };
  go('play');
  const st = stage(); st.className = 'stage st-' + mode; st.innerHTML = '';
  G.game = GAMES[mode](); G.game.build(st);
  say(['ui_start']);
  raf = requestAnimationFrame(loop);
  later(nextQ, 1900);
}
function loop(now) {
  const dt = Math.min(.05, (now - G.last) / 1000); G.last = now; G.t += dt;
  if (G.game.frame) G.game.frame(dt);
  const W = stage().clientWidth;
  parts = parts.filter(p => { p.life -= dt; if (p.life <= 0) { p.el.remove(); return false; } p.vy += (p.g ?? 900) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.el.style.transform = `translate(${p.x}px,${p.y}px) scale(${Math.max(.2, p.life / p.max)})`; p.el.style.opacity = Math.min(1, p.life / p.max * 1.5); return p.x > -50 && p.x < W + 50; });
  raf = requestAnimationFrame(loop);
}
function burst(x, y, colors, n = 16, size = 14, speed = 380, g = 900) {
  for (let i = 0; i < n; i++) {
    const el = document.createElement('div'); el.className = 'pt'; const s = size * rnd(.6, 1.3);
    el.style.cssText = `width:${s}px;height:${s}px;left:0;top:0;background:${colors[i % colors.length]}`;
    stage().appendChild(el); const a = rnd(0, Math.PI * 2), v = rnd(.4, 1) * speed;
    parts.push({ el, x: x - s / 2, y: y - s / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * .3, life: rnd(.5, .9), max: .9, g });
  }
}
function popText(x, y, t) { const p = document.createElement('div'); p.className = 'pop'; p.textContent = t; p.style.left = (x - 20) + 'px'; p.style.top = (y - 40) + 'px'; stage().appendChild(p); later(() => p.remove(), 1000); }
function rel(el) { const s = stage().getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height / 2, w: r.width, h: r.height }; }
function nChoices() { let n = Math.max(2, +cfg.settings.choices || 4); if (G.mode === 'race') n = Math.min(n, 4); return n; }
function makeOpts(c) {
  const n = nChoices(); let pool = G.chars.filter(x => x !== c);
  if (pool.length < n - 1) { const id = gidOf(c), g = GROUPS.find(g => g.id === id); pool = [...new Set([...pool, ...(g ? g.items.map(i => i.c) : []), ...myGroups().flatMap(g => g.items.map(i => i.c))])].filter(x => x !== c); }
  return shuffle([c, ...shuffle(pool).slice(0, n - 1)]);
}
function renderChances() { const left = 2 - (G.q ? G.q.tries : 0); $('#chances').innerHTML = `<span>${'♥'.repeat(left)}</span><span class="off">${'♥'.repeat(2 - left)}</span>`; }
function prompt() { if (G && G.q) say([sayKey(G.q.c)]); }
$('#sayBtn').onclick = () => { actx(); prompt(); };
function nextQ() {
  if (!G) return;
  if (G.i >= G.qs.length) { finish(); return; }
  const c = G.qs[G.i];
  G.q = { c, tries: 0, busy: false, opts: makeOpts(c) };
  $('#progBar').style.width = (G.i / G.qs.length * 100) + '%';
  $('#pStars').textContent = `★ ${G.ok}　第 ${G.i + 1} / ${G.qs.length} 題`;
  renderChances();
  G.game.setQ(G.q);
  later(prompt, 350);
}
function pickChar(c, el) {
  const q = G && G.q; if (!q || q.busy) return;
  if (c === q.c) {
    q.busy = true; const first = q.tries === 0; if (first) G.ok++;
    G.detail.push({ c: q.c, ok: first, g: gidOf(q.c), n: q.tries + 1 });
    $('#pStars').textContent = `★ ${G.ok}　第 ${G.i + 1} / ${G.qs.length} 題`;
    G.game.onOk(el);
    later(() => say(['ui_ok' + (1 + (Math.random() * 4 | 0))]), 250);
    later(() => { G.i++; nextQ(); }, G.game.okDelay || 1700);
  } else wrong(el);
}
function wrong(el, why) {
  const q = G && G.q; if (!q || q.busy) return;
  q.tries++; renderChances(); G.game.onBad(el, why);
  if (q.tries < 2) { later(() => say(why === 'time' ? ['ui_hurt', sayKey(q.c)] : ['ui_bad', sayKey(q.c)]), why === 'time' ? 400 : 250); return; }
  q.busy = true; G.detail.push({ c: q.c, ok: false, g: gidOf(q.c), n: 2 });
  later(() => {
    G.game.onMiss(q.c);
    const r = document.createElement('div'); r.className = 'reveal kai';
    r.innerHTML = `<b>${esc(q.c)}</b><span>${esc(wordOf(q.c, gidOf(q.c)))}</span>`; stage().appendChild(r);
    say(['ui_miss', sayKey(q.c)]);
    later(() => { r.remove(); G.i++; nextQ(); }, 4200);
  }, 500);
}
$('#quit').onclick = () => { stopVoice(); endGameLoop(); go('hub'); };
function finish() {
  endGameLoop(); $('#progBar').style.width = '100%';
  const wrongs = G.detail.filter(d => !d.ok).map(d => d.c);
  const r = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: me, ts: Date.now(), set: G.set, game: G.mode, total: G.qs.length, ok: G.ok, detail: G.detail };
  saveRound(r); SFX.win();
  const pct = G.ok / G.qs.length;
  $('#resStars').textContent = '★'.repeat(pct >= .9 ? 3 : pct >= .6 ? 2 : 1);
  const name = { shoot: '射擊靶場', race: '開跑車', mon: '打怪獸', bub: '打泡泡' }[G.mode];
  $('#resTitle').textContent = `${name}完成！${me} 一次就答對 ${G.ok} / ${G.qs.length} 題`;
  $('#resList').innerHTML = G.detail.map(d => `<span class="${d.ok ? '' : 'w'}">${esc(d.c)}</span>`).join('');
  $('#again').style.display = wrongs.length ? '' : 'none'; $('#resWs').style.display = wrongs.length ? '' : 'none';
  G.wrongList = wrongs; go('result');
  later(() => say([pct >= .9 ? 'ui_win' : 'ui_done']), 300);
}
$('#again').onclick = () => startGame(G.wrongList, G.mode);
$('#same').onclick = () => startGame(G.chars, G.mode);
$('#other').onclick = () => { stopVoice(); renderPick(); go('pick'); };
$('#resWs').onclick = () => printWs(me, G.wrongList.map(c => ({ c, w: wordOf(c, gidOf(c)) })));

/* ---------- 遊戲 1：射擊靶場 ---------- */
const GAMES = {};
GAMES.shoot = () => {
  let st, tg = [], gun, cross, W, H;
  const g = {
    okDelay: 1800,
    build(s) {
      st = s; s.innerHTML = `<div class="tip">聽一聽，瞄準正確的字開槍！</div><div class="rail" style="top:41%"></div><div class="rail" style="top:76%"></div><div class="cross" id="cross"></div>
      <svg class="gun" id="gun" viewBox="0 0 110 130"><rect x="40" y="0" width="30" height="78" rx="10" fill="#5b6ee1"/><rect x="34" y="-2" width="42" height="18" rx="8" fill="#ffc83d"/><circle cx="55" cy="104" r="34" fill="#ff6b4a"/><circle cx="55" cy="104" r="16" fill="#fff8e7"/></svg>`;
      gun = s.querySelector('#gun'); cross = s.querySelector('#cross');
      s.onpointermove = e => { const r = s.getBoundingClientRect(); cross.style.display = e.pointerType === 'mouse' ? 'block' : 'none'; cross.style.left = (e.clientX - r.left) + 'px'; cross.style.top = (e.clientY - r.top) + 'px'; };
      s.onpointerdown = e => { const t = e.target.closest('.tgt'); if (!t || t.classList.contains('down')) return; fire(t); };
    },
    setQ(q) {
      W = st.clientWidth; H = st.clientHeight; tg.forEach(t => t.el.remove()); tg = [];
      const rows = [[], []]; q.opts.forEach((c, i) => rows[i % 2].push(c));
      rows.forEach((row, ri) => {
        const cyc = W + 160, sp = cyc / row.length, off = rnd(0, sp);
        row.forEach((c, k) => {
          const el = document.createElement('div'); el.className = 'tgt kai'; el.dataset.c = c;
          el.innerHTML = `<div class="face"><span>${esc(c)}</span></div><div class="pole"></div>`; st.appendChild(el);
          tg.push({ el, c, x: k * sp + off - 140, row: ri, dir: ri ? -1 : 1, y: ri ? H * .76 - 152 : H * .41 - 152 });
        });
      });
      g.speed = 46; g.frame(0);
    },
    frame(dt) {
      if (!W) return; const cyc = W + 160;
      for (const t of tg) { t.x += t.dir * g.speed * dt; if (t.x > W + 20) t.x -= cyc; if (t.x < -140) t.x += cyc; t.el.style.left = t.x + 'px'; t.el.style.top = t.y + 'px'; }
    },
    onOk(el) { const p = rel(el.querySelector('.face')); el.classList.add('down'); SFX.ding(); burst(p.x, p.y, ['#ffc83d', '#ff6b4a', '#fff', '#6cbf4a'], 26, 16, 480); popText(p.x, p.y - 40, '★'); g.speed = 0; },
    onBad(el) { if (!el) return; const p = rel(el.querySelector('.face')); el.classList.remove('wob'); void el.offsetWidth; el.classList.add('wob'); SFX.clank(); burst(p.x, p.y, ['#ffe36b', '#fff'], 10, 8, 300); },
    onMiss(c) { g.speed = 0; const t = tg.find(t => t.c === c); t && t.el.classList.add('hint'); },
    destroy() { if (st) { st.onpointermove = st.onpointerdown = null; } }
  };
  function fire(t) {
    if (!G.q || G.q.busy) return;
    const p = rel(t.querySelector('.face')), gx = st.clientWidth / 2, gy = st.clientHeight - 100;
    const ang = Math.atan2(p.x - gx, gy - p.y); gun.style.transform = `translateX(-50%) rotate(${ang}rad)`;
    const mx = gx + Math.sin(ang) * 100, my = gy - Math.cos(ang) * 100;
    const f = document.createElement('div'); f.className = 'flash'; f.style.left = (mx - 35) + 'px'; f.style.top = (my - 35) + 'px'; st.appendChild(f); setTimeout(() => f.remove(), 200);
    const sh = document.createElement('div'); sh.className = 'shot'; const len = Math.hypot(p.x - mx, p.y - my);
    sh.style.cssText = `left:${mx}px;top:${my - 4}px;width:${len}px;transform:rotate(${Math.atan2(p.y - my, p.x - mx)}rad)`; st.appendChild(sh); setTimeout(() => sh.remove(), 240);
    SFX.shoot(); setTimeout(() => pickChar(t.dataset.c, t), 110);
  }
  return g;
};

/* ---------- 遊戲 2：打泡泡 ---------- */
GAMES.bub = () => {
  let st, bs = [], W, H, frozen = false;
  const g = {
    okDelay: 1700,
    build(s) { st = s; s.innerHTML = '<div class="tip">戳破有正確生字的泡泡！</div>'; s.onpointerdown = e => { const b = e.target.closest('.bub'); if (b && !b.classList.contains('gone')) pickChar(b.dataset.c, b); }; },
    setQ(q) {
      W = st.clientWidth; H = st.clientHeight; frozen = false; bs.forEach(b => b.el.remove()); bs = [];
      const n = q.opts.length, col = (W - 140) / n;
      shuffle(q.opts).forEach((c, k) => {
        const el = document.createElement('div'); el.className = 'bub kai'; el.dataset.c = c; el.textContent = c; st.appendChild(el);
        bs.push({ el, c, bx: 70 + col * (k + .5), y: H * rnd(.45, 1.05), vy: -rnd(38, 58), ph: rnd(0, 6), amp: rnd(14, 30) });
      });
    },
    frame(dt) {
      if (!W) return;
      for (const b of bs) {
        if (!frozen) { b.y += b.vy * dt; if (b.y < -70) b.y = H + 70; }
        const x = b.bx + Math.sin(G.t * 1.3 + b.ph) * b.amp; b.x = x;
        b.el.style.left = x + 'px'; b.el.style.top = b.y + 'px';
      }
    },
    onOk(el) { const p = rel(el); el.classList.add('gone'); el.style.visibility = 'hidden'; SFX.pop(); setTimeout(SFX.ding, 120);
      const r = document.createElement('div'); r.className = 'ring'; r.style.cssText = `left:${p.x - 63}px;top:${p.y - 63}px;width:126px;height:126px`; st.appendChild(r); setTimeout(() => r.remove(), 460);
      burst(p.x, p.y, ['#ffffff', '#bdeaf7', '#7fd0f0', '#ffc83d'], 24, 14, 420, 600); popText(p.x, p.y - 50, '★'); frozen = true; },
    onBad(el) { if (!el) return; el.classList.remove('boing'); void el.offsetWidth; el.classList.add('boing'); SFX.boing(); const b = bs.find(b => b.el === el); if (b) b.y += 40; },
    onMiss(c) { frozen = true; const b = bs.find(b => b.c === c); b && b.el.classList.add('hint'); },
    destroy() { if (st) st.onpointerdown = null; }
  };
  return g;
};

/* ---------- 遊戲 3：開跑車 ---------- */
GAMES.race = () => {
  let st, road, car, W, H, L = 4, lane = 1, cx = 0, rowEls = null, rowY = -200, trees = [], scroll = 0, boost = 0, resolved = false, spawnAt = 0, lanesEl = [];
  const speeds = [0, 62, 82, 108];
  const base = () => speeds[+cfg.settings.race || 2] || 82;
  const g = {
    okDelay: 2000,
    build(s) {
      st = s; W = s.clientWidth; H = s.clientHeight;
      const av = avSrc(avatarOf(me));
      s.innerHTML = `<div class="road" id="road"></div><div class="flag" id="flag">🏁 0</div>
        <div class="pcar" id="pcar"><svg viewBox="0 0 96 150" width="96" height="150"><rect x="10" y="6" width="76" height="138" rx="30" fill="#ff6b4a"/><rect x="20" y="22" width="56" height="20" rx="8" fill="#bdeaf7"/><rect x="22" y="110" width="52" height="16" rx="6" fill="#bdeaf7"/><rect x="0" y="22" width="14" height="30" rx="5" fill="#333"/><rect x="82" y="22" width="14" height="30" rx="5" fill="#333"/><rect x="0" y="98" width="14" height="30" rx="5" fill="#333"/><rect x="82" y="98" width="14" height="30" rx="5" fill="#333"/><rect x="40" y="6" width="16" height="138" fill="#fff" opacity=".5"/></svg><img class="head" src="${av}" alt=""><div class="fire"></div></div>
        <button class="steer l" id="stL" aria-label="向左">◀</button><button class="steer r" id="stR" aria-label="向右">▶</button>`;
      road = s.querySelector('#road'); car = s.querySelector('#pcar');
      for (let i = 0; i < 8; i++) { const t = document.createElement('div'); t.className = 'tree'; s.insertBefore(t, road.nextSibling); trees.push({ el: t, y: i * 140, side: i % 2 }); }
      s.querySelector('#stL').onpointerdown = e => { e.stopPropagation(); steer(-1); };
      s.querySelector('#stR').onpointerdown = e => { e.stopPropagation(); steer(1); };
      s.onpointerdown = e => { if (e.target.closest('.steer')) return; const r = road.getBoundingClientRect(); const x = e.clientX - r.left; if (x >= 0 && x <= r.width) { setLane(Math.floor(x / (r.width / L))); } else steer(x < 0 ? -1 : 1); };
      let sx = null; s.ontouchstart = e => { sx = e.touches[0].clientX; }; s.ontouchend = e => { if (sx == null) return; const d = e.changedTouches[0].clientX - sx; if (Math.abs(d) > 50) steer(d > 0 ? 1 : -1); sx = null; };
      g.key = e => { if (e.key === 'ArrowLeft') steer(-1); if (e.key === 'ArrowRight') steer(1); };
      window.addEventListener('keydown', g.key);
      engineOn(); layout();
    },
    setQ(q) { L = q.opts.length; layout(); lane = Math.min(lane, L - 1); spawn(q.opts); },
    frame(dt) {
      W = st.clientWidth; H = st.clientHeight;
      boost = Math.max(0, boost - dt); car.classList.toggle('boost', boost > 0);
      const v = base() * (boost > 0 ? 2.6 : 1) * (G.q && G.q.busy && !rowEls ? 1.6 : 1);
      engineSet(48 + v * .45);
      scroll += v * dt * 2.2;
      lanesEl.forEach(l => { l.style.backgroundPosition = `0 ${scroll}px`; });
      for (const t of trees) { t.y += v * dt * 2.2; if (t.y > H + 60) t.y -= 8 * 140; const rr = road.offsetLeft; t.el.style.left = (t.side ? rr + road.offsetWidth + 12 + (t.y % 30) : rr - 70 - (t.y % 30)) + 'px'; t.el.style.top = t.y + 'px'; }
      const target = laneX(lane); cx += (target - cx) * Math.min(1, dt * 12); car.style.left = cx + 'px'; car.style.top = (H - 220) + 'px';
      if (rowEls) {
        rowY += v * dt * (resolved ? 2.5 : 1); rowEls.forEach(el => el.style.top = rowY + 'px');
        if (!resolved && rowY + 100 >= H - 220) { resolved = true; const el = rowEls[lane]; pickChar(el.dataset.c, el); }
        if (rowY > H + 30) { rowEls.forEach(el => el.remove()); rowEls = null; if (G.q && !G.q.busy) spawn(shuffle(G.q.opts)); }
      }
    },
    onOk(el) { el.classList.add('hit'); boost = 1.6; SFX.coin(); SFX.boost(); const p = rel(el); burst(p.x, p.y, ['#ffc83d', '#fff', '#6cbf4a'], 24, 14, 420); popText(p.x, p.y - 40, '★'); setTimeout(() => el.classList.add('boom'), 150); $('#flag').textContent = '🏁 ' + G.ok; },
    onBad(el) { if (!el) return; el.classList.add('bad'); car.classList.remove('spin'); void car.offsetWidth; car.classList.add('spin'); SFX.crash(); const p = rel(car); burst(p.x, p.y - 40, ['#999', '#666', '#ffc83d'], 14, 18, 260); st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake'); },
    onMiss(c) { if (rowEls) rowEls.forEach(el => { if (el.dataset.c === c) el.classList.add('hint'); }); },
    destroy() { window.removeEventListener('keydown', g.key); engineOff(); if (st) { st.onpointerdown = st.ontouchstart = st.ontouchend = null; } }
  };
  function layout() {
    W = st.clientWidth; const rw = Math.min(W * .78, L * 180); road.style.width = rw + 'px'; road.style.left = ((W - rw) / 2) + 'px';
    lanesEl.forEach(l => l.remove()); lanesEl = [];
    for (let i = 1; i < L; i++) { const l = document.createElement('div'); l.className = 'lane'; l.style.cssText = `left:${rw / L * i - 3}px;width:6px;border:0;background:repeating-linear-gradient(#fff 0 44px,transparent 44px 90px)`; road.appendChild(l); lanesEl.push(l); }
    if (!cx) cx = laneX(lane);
  }
  function laneX(i) { const rw = road.offsetWidth; return road.offsetLeft + rw / L * (i + .5); }
  function setLane(i) { const n = Math.max(0, Math.min(L - 1, i)); if (n !== lane) { lane = n; SFX.tick(); } }
  function steer(d) { setLane(lane + d); }
  function spawn(opts) {
    if (rowEls) rowEls.forEach(el => el.remove());
    const rw = road.offsetWidth; rowY = -130; resolved = false;
    rowEls = opts.map((c, i) => { const el = document.createElement('div'); el.className = 'gate kai'; el.dataset.c = c; el.style.cssText = `left:${road.offsetLeft + rw / L * i}px;width:${rw / L}px;top:${rowY}px`; el.innerHTML = `<div class="sg">${esc(c)}</div>`; st.appendChild(el); return el; });
  }
  return g;
};

/* ---------- 遊戲 4：打怪獸 ---------- */
GAMES.mon = () => {
  let st, monEl, hero, danger, timerI, W, H, z = 0, hp = 0, hpMax = 0, walking = false, stepT = 0, kb = 0, mi = Math.random() * 6 | 0, ball = null, gemsEl;
  const T = () => Math.max(6, +cfg.settings.monT || 14);
  const g = {
    okDelay: 2100,
    build(s) {
      st = s; s.innerHTML = `<div class="path"></div><div class="timer"><i id="mt"></i></div><div class="danger" id="danger"></div>
        <div class="mon" id="mon"><div class="hp"><i id="mhp"></i></div><img id="mimg" src="img/m${mi + 1}.png" alt=""></div>
        <img class="hero" id="hero" src="${avSrc(avatarOf(me))}" alt=""><div class="gems kai" id="gems"></div>`;
      monEl = s.querySelector('#mon'); hero = s.querySelector('#hero'); danger = s.querySelector('#danger'); timerI = s.querySelector('#mt'); gemsEl = s.querySelector('#gems');
      gemsEl.onpointerdown = e => { const b = e.target.closest('.gem'); if (b) { if (!G.q || G.q.busy) return; cast(b); } };
      newMon(); later(() => { SFX.roar(); }, 300);
    },
    setQ(q) { gemsEl.innerHTML = q.opts.map(c => `<button class="gem" data-c="${esc(c)}">${esc(c)}</button>`).join(''); walking = false; later(() => { walking = true; }, 1600); },
    frame(dt) {
      W = st.clientWidth; H = st.clientHeight;
      if (kb > 0) { const d = Math.min(kb, dt * 2.2); z = Math.max(0, z - d); kb -= d; }
      else if (walking && G.q && !G.q.busy) {
        z += dt / T();
        stepT += dt; const iv = .62 - z * .25; if (stepT > iv) { stepT = 0; SFX.step(.15 + z * .35); }
        if (z >= 1) { z = .35; hurt(); }
      }
      const sc = lerp(.42, 1.3, z), bob = walking && kb <= 0 ? Math.abs(Math.sin(G.t * 9)) * -10 * sc : 0, sway = walking ? Math.sin(G.t * 9) * 4 : 0;
      const bottom = lerp(H * .30, H * .78, z);
      monEl.style.top = (bottom - 240 * sc) + 'px';
      if (!monEl.classList.contains('die')) monEl.style.transform = `translateY(${bob}px) scale(${sc}) rotate(${sway}deg)`;
      monEl.style.zIndex = z > .6 ? 13 : 8;
      danger.style.boxShadow = `inset 0 0 ${80 * z}px ${40 * z}px rgba(255,40,20,${Math.max(0, z - .45) * .9})`;
      timerI.style.width = (Math.max(0, 1 - z) * 100) + '%';
      if (ball) { ball.t += dt / .38; const k = Math.min(1, ball.t); const x = lerp(ball.x0, ball.x1, k), y = lerp(ball.y0, ball.y1, k) - Math.sin(k * Math.PI) * 120; ball.el.style.left = x + 'px'; ball.el.style.top = y + 'px'; if (k >= 1) { ball.el.remove(); const cb = ball.cb; ball = null; cb(); } }
    },
    onOk() {},
    onBad(el, why) { if (why === 'time') return; if (el) { el.classList.remove('bad'); void el.offsetWidth; el.classList.add('bad'); } SFX.roar(); z = Math.min(.95, z + .18); },
    onMiss(c) { walking = false; const b = gemsEl.querySelector(`[data-c="${CSS.escape(c)}"]`); b && b.classList.add('hint'); },
    destroy() {}
  };
  function newMon() { const left = G.qs.length - G.i; hpMax = hp = Math.max(1, Math.min(4, left)); z = 0; kb = 0; monEl.classList.remove('die'); monEl.style.opacity = 1; monEl.querySelector('#mimg').src = `img/m${mi + 1}.png`; monEl.querySelector('#mhp').style.width = '100%'; }
  function cast(b) {
    const c = b.dataset.c;
    if (c !== G.q.c) { pickChar(c, b); return; }
    G.q.busy = true; b.classList.add('good'); SFX.magic();
    const h = rel(hero), m = rel(monEl.querySelector('img'));
    const el = document.createElement('div'); el.className = 'ball'; st.appendChild(el);
    ball = { el, t: 0, x0: h.x, y0: h.y, x1: m.x, y1: m.y, cb: () => {
      SFX.boom(); burst(m.x, m.y, ['#ffe36b', '#ff7a2f', '#fff'], 30, 18, 520);
      monEl.classList.remove('hit'); void monEl.offsetWidth; monEl.classList.add('hit'); kb = Math.min(z, .55);
      hp--; monEl.querySelector('#mhp').style.width = (hp / hpMax * 100) + '%'; popText(m.x, m.y - 60, '★');
      if (hp <= 0) { walking = false; monEl.classList.add('die'); monEl.style.transform = `scale(.1) rotate(540deg)`; later(() => say(['ui_boss']), 900); later(() => { mi = (mi + 1) % 6; newMon(); SFX.roar(); }, 1500); }
    } };
    G.q.busy = false; pickChar(c, b);
  }
  function hurt() { SFX.hurt(); hero.classList.remove('ouch'); void hero.offsetWidth; hero.classList.add('ouch'); st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake'); const h = rel(hero); burst(h.x, h.y, ['#ff6b4a', '#fff'], 12, 14, 300); wrong(null, 'time'); }
  return g;
};

/* ---------- 學習單（列印） ---------- */
function tzg(ch, trace) { return `<td class="z">${ch ? `<span style="color:${trace ? '#c8c8c8' : '#000'}">${esc(ch)}</span>` : ''}</td>`; }
function wsHTML(name, items) {
  const d = new Date(), ds = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  const pages = []; for (let i = 0; i < items.length; i += 6) pages.push(items.slice(i, i + 6));
  const circ = items.map(it => { const opts = shuffle([it.c, ...shuffle(ALLCH.filter(x => x !== it.c)).slice(0, 3)]); return `<div class="cr"><span class="cw">${esc(it.w.split(it.c).join('○'))}</span>${opts.map(o => `<span class="co">${esc(o)}</span>`).join('')}</div>`; }).join('');
  return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><title>生字複習學習單 ${esc(name)}</title>
<link href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&display=swap" rel="stylesheet">
<style>@page{size:A4;margin:12mm}body{font-family:"LXGW WenKai TC","DFKai-SB","標楷體",serif;color:#000;margin:0}
h1{font-size:26px;margin:0 0 4px;text-align:center}.hd{display:flex;justify-content:space-between;font-size:18px;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:10px}
table{border-collapse:collapse;width:100%}td,th{border:1.5px solid #444}th{font-size:15px;padding:3px;background:#f3f3f3}
.z{width:19mm;height:19mm;text-align:center;font-size:52px;line-height:1;background:linear-gradient(#bbb,#bbb) center/100% 1px no-repeat,linear-gradient(#bbb,#bbb) center/1px 100% no-repeat}
.w{font-size:20px;text-align:center;width:28mm}.big{font-size:60px;text-align:center;width:22mm;font-weight:700}
.pg{page-break-after:always}.tip{font-size:15px;margin:6px 0}
.cr{display:flex;align-items:center;gap:14px;font-size:30px;margin:8px 0;padding:6px 10px;border:1.5px dashed #888;border-radius:10px;break-inside:avoid}.cw{font-size:20px;width:150px}.co{width:48px;height:48px;display:inline-grid;place-items:center}
.bar{position:fixed;right:12px;top:12px}.bar button{font-size:18px;padding:8px 16px}
@media screen{body{padding:16px;max-width:900px;margin:auto}}@media print{.bar{display:none}}</style></head><body>
<div class="bar"><button onclick="print()">列印</button></div>
${pages.map((p, pi) => `<div class="pg"><h1>生字複習學習單</h1><div class="hd"><span>姓名：${esc(name)}</span><span>日期：${ds}</span><span>家長簽名：＿＿＿＿＿</span></div>
<div class="tip">一、先念一念語詞，再照著灰色的字描一描，最後自己寫兩次。</div>
<table><tr><th>生字</th><th>語詞</th><th colspan="3">描一描</th><th colspan="2">自己寫</th></tr>
${p.map(it => `<tr><td class="big">${esc(it.c)}</td><td class="w">${esc(it.w)}</td>${tzg(it.c, 1)}${tzg(it.c, 1)}${tzg(it.c, 1)}${tzg('')}${tzg('')}</tr>`).join('')}</table>
${pi === pages.length - 1 ? `<div class="tip" style="margin-top:14px">二、請大人念出語詞（例：「天空的天」），把正確的生字圈起來。</div>${circ}` : ''}</div>`).join('')}
<script>window.onload=()=>setTimeout(()=>print(),700)<\/script></body></html>`;
}
function printWs(name, items) {
  if (!items.length) { msg('沒有字', '請先選擇要印的字'); return; }
  const html = wsHTML(name, items);
  const w = window.open('', '_blank');
  if (w) { w.document.open(); w.document.write(html); w.document.close(); return; }
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  f.contentDocument.open(); f.contentDocument.write(html.replace('window.onload=()=>setTimeout(()=>print(),700)', '')); f.contentDocument.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {} setTimeout(() => f.remove(), 60000); }, 900);
}

/* ---------- 老師後台 ---------- */
let tKey = sessionStorage.getItem('zc_tkey') || '', tRounds = [], tTab = 'rec', tStu = '', tSel = new Set(), tTarget = '__all', setupMode = false;
const GN = { shoot: '射擊靶場', race: '開跑車', mon: '打怪獸', bub: '打泡泡', dart: '射飛鏢' };
$('#tbtn').onclick = async () => {
  if (tKey && API_URL) { openTeacher(); return; }
  setupMode = false; $('#pinIn').value = ''; $('#pinIn2').value = ''; $('#pinIn2').style.display = 'none'; $('#pinT').textContent = '老師密碼'; $('#pinOk').textContent = '進入';
  $('#pinMsg').textContent = API_URL ? '輸入老師密碼' : '本機模式，預設密碼 1234';
  if (API_URL) { try { const j = await apiGet({ action: 'login', key: '' }); if (j.needSetup) { setupMode = true; $('#pinT').textContent = '第一次使用：設定老師密碼'; $('#pinIn2').style.display = 'block'; $('#pinOk').textContent = '設定'; $('#pinMsg').textContent = '至少 4 個字，之後用這組密碼登入'; } } catch (e) { $('#pinMsg').textContent = '目前連不上雲端'; } }
  $('#pinM').classList.add('on'); setTimeout(() => $('#pinIn').focus(), 60);
};
$('#pinNo').onclick = () => $('#pinM').classList.remove('on');
async function tryPin() {
  const v = $('#pinIn').value.trim();
  if (!API_URL) { if (v === String(cfg.settings.pin || '1234')) { $('#pinM').classList.remove('on'); tKey = v; openTeacher(); } else $('#pinMsg').textContent = '密碼不對，再試一次'; return; }
  $('#pinMsg').textContent = '確認中…';
  try {
    if (setupMode) {
      if (v.length < 4 || v !== $('#pinIn2').value.trim()) { $('#pinMsg').textContent = '兩次輸入要一樣，至少 4 個字'; return; }
      const j = await apiPost({ action: 'setpass', newpass: v }); if (!j.ok) { $('#pinMsg').textContent = j.error || '設定失敗'; return; }
    }
    const j = await apiGet({ action: 'login', key: v });
    if (j.ok) { tKey = v; sessionStorage.setItem('zc_tkey', v); $('#pinM').classList.remove('on'); openTeacher(); } else $('#pinMsg').textContent = '密碼不對，再試一次';
  } catch (e) { $('#pinMsg').textContent = '連不上雲端，請檢查網路'; }
}
$('#pinOk').onclick = tryPin; $('#pinIn').onkeydown = $('#pinIn2').onkeydown = e => { if (e.key === 'Enter') tryPin(); };
async function openTeacher() { go('teacher'); renderT(); await loadRounds(); }
async function loadRounds() {
  if (!API_URL) { tRounds = local.slice(); renderT(); return; }
  $('#tMode').textContent = '載入紀錄中…';
  try {
    const j = await apiGet({ action: 'rounds', key: tKey });
    if (j.ok) { tRounds = (j.rounds || []).concat(outbox.filter(o => !(j.rounds || []).some(r => r.id === o.id))); setMode('雲端同步 ✓'); }
    else if (/密碼/.test(j.error || '')) { tKey = ''; sessionStorage.removeItem('zc_tkey'); go('home'); msg('請重新登入', '老師密碼已變更'); return; }
    // 第一次：雲端還沒有設定就寫入預設值
    const c = await apiGet({ action: 'config' });
    if (c.ok && (!c.cfg || (c.cfg.rv || 0) < RV)) { if (c.cfg) cfg = normCfg(c.cfg); await saveCfg(); }
  } catch (e) { setMode('連不上雲端'); tRounds = local.slice(); }
  tRounds.sort((a, b) => a.ts - b.ts); renderT();
}
$('#tReload').onclick = loadRounds;
async function saveCfg() {
  LS.set('cfg', cfg);
  if (!API_URL) return true;
  try { const j = await apiPost({ action: 'setcfg', key: tKey, cfg }); return j.ok; } catch (e) { return false; }
}
const fmt = ts => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const stuOpts = (v, all) => `${all ? '<option value="">全部學生</option>' : ''}${byGrade().map(([g, l]) => `<optgroup label="${g || '其他'}">${l.map(s => `<option value="${esc(s.name)}" ${s.name === v ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</optgroup>`).join('')}`;
const tStats = n => statsOf(tRounds.filter(r => r.name === n));
let tSet = '小四生字';
function charPicker() { return `<div class="tabs">${Object.values(TABN).map(n => { const k = new Set(GROUPS.filter(g => g.set === n).flatMap(g => g.items.map(i => i.c)).filter(c => tSel.has(c))).size; return `<button class="tab ${n === tSet ? 'on' : ''}" data-ts="${n}">${n}${k ? `（${k}）` : ''}</button>`; }).join('')}</div>` + GROUPS.filter(g => g.set === tSet).map(g => `<div class="grp">${esc(g.set + '・' + g.name)} <button class="btn sm" data-tga="${g.id}">全選</button><button class="btn sm" data-tgn="${g.id}">清除</button></div><div class="chars kai">${g.items.map(i => `<button class="ch ${tSel.has(i.c) ? 'on' : ''}" data-tc="${esc(i.c)}">${esc(i.c)}</button>`).join('')}</div>`).join(''); }
function renderT() {
  const tabs = [['rec', '練習紀錄'], ['stat', '錯字統計'], ['asg', '指定練習'], ['ws', '列印學習單'], ['set', '學生與設定']];
  $('#tTabs').innerHTML = tabs.map(([k, t]) => `<button class="tab ${k === tTab ? 'on' : ''}" data-t="${k}">${t}</button>`).join('');
  let h = '';
  if (tTab === 'rec') {
    const list = tRounds.filter(r => !tStu || r.name === tStu).slice().reverse();
    h = `<div class="fld">學生 <select id="tStu">${stuOpts(tStu, 1)}</select><span class="note">共 ${list.length} 回合${API_URL ? '（所有裝置）' : '（只有這台裝置）'}</span></div>
    <div class="panel scroll">${list.length ? `<table><tr><th>時間</th><th>學生</th><th>字組</th><th>遊戲</th><th>一次答對</th><th>答錯的字（第幾次才對）</th><th></th></tr>${list.slice(0, 400).map(r => `<tr><td>${fmt(r.ts)}</td><td>${esc(r.name)}</td><td>${esc(r.set)}</td><td>${esc(GN[r.game] || r.game)}</td><td>${+r.ok} / ${+r.total}</td><td class="kai">${(r.detail || []).filter(d => !d.ok).map(d => `<span class="wc">${esc(d.c)}</span>`).join('') || '—'}</td><td><button class="btn sm" data-del="${esc(r.id)}">刪除</button></td></tr>`).join('')}</table>` : '<div class="empty">還沒有練習紀錄</div>'}</div>`;
  } else if (tTab === 'stat') {
    const n = tStu || (cfg.students[0] || {}).name || ''; const m = tStats(n); const ks = Object.keys(m).filter(c => m[c].w > 0).sort((a, b) => m[b].w - m[a].w || m[a].o - m[b].o);
    h = `<div class="fld">學生 <select id="tStu">${stuOpts(n)}</select><span class="note">每個字：✘ 答錯次數　✔ 一次答對次數</span></div>
    <div class="panel">${ks.length ? `<div class="kai">${ks.map(c => `<span class="wc" style="font-size:34px">${esc(c)}<sub> ✘${m[c].w} ✔${m[c].o}</sub></span>`).join('')}</div>
    <div class="row left" style="margin-top:12px"><button class="btn go" id="statWs">這些錯字印學習單</button><button class="btn" id="statAsg">指定給${esc(n)}練習</button></div>` : '<div class="empty">這位學生目前沒有錯字紀錄</div>'}</div>`;
  } else if (tTab === 'asg') {
    h = `<div class="fld">指定給 <select id="tTarget">${TGTS().map(([k, t]) => `<option value="${esc(k)}" ${k === tTarget ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
    <span class="note">已選 <b id="tCnt">${tSel.size}</b> 字</span><button class="btn go sm" id="asgSave">儲存指定</button><button class="btn sm" id="asgLoad">載入目前指定</button><button class="btn sm" id="tClr">全部清除</button></div>
    <div class="note">目前指定：${TGTS().map(([k, t]) => `${esc(t)}（${(cfg.assign[k] || []).length} 字）`).join('、')}</div>
    <div class="panel mt" id="tPick">${charPicker()}</div>`;
  } else if (tTab === 'ws') {
    h = `<div class="fld">學生 <select id="tStu">${stuOpts(tStu || (cfg.students[0] || {}).name)}</select><button class="btn sm" id="wsWrong">帶入此學生錯字</button><button class="btn sm" id="tClr">全部清除</button><span class="note">已選 <b id="tCnt">${tSel.size}</b> 字</span><button class="btn go" id="wsDl">列印學習單</button></div>
    <div class="note">學習單：一、生字＋語詞＋描寫 3 次＋自己寫 2 次（田字格）；二、聽語詞圈出正確生字。每頁 6 字，A4。</div>
    <div class="panel mt" id="tPick">${charPicker()}</div>`;
  } else {
    const vs = voices.map(v => `<option value="${esc(v.name)}" ${LS.get('voice', 'auto') === v.name ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('');
    const S = cfg.settings;
    h = `<div class="panel"><h2>學生名單</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(350px,1fr))">${cfg.students.map((s, i) => `<div class="fld" style="background:#fff;border-radius:16px;padding:8px">${avatarOf(s.name) ? `<img src="${avSrc(avatarOf(s.name))}" style="width:44px;height:44px;border-radius:50%" alt="">` : ''}<b style="font-weight:400;flex:1">${esc(s.name)}</b><select data-gr="${i}" aria-label="年級">${[...GRADES, ''].map(g => `<option value="${g}" ${(s.grade || '') === g ? 'selected' : ''}>${g || '不分年級'}</option>`).join('')}</select><button class="btn sm" data-rav="${i}">重選角色</button><button class="btn sm red" data-rm="${i}">移除</button></div>`).join('')}</div>
    <div class="fld"><input id="newStu" placeholder="新學生名字" maxlength="10"><select id="newGr">${[...GRADES, ''].map(g => `<option value="${g}">${g || '不分年級'}</option>`).join('')}</select><button class="btn sm go" id="addStu">加入</button></div></div>
    <div class="panel mt"><h2>遊戲設定（所有裝置）</h2>
    <div class="fld">每題選項數 <select id="sCh">${[2, 3, 4, 5, 6].map(n => `<option ${+S.choices === n ? 'selected' : ''}>${n}</option>`).join('')}</select><span class="note">開跑車最多 4 條車道</span></div>
    <div class="fld">每回合最多題數 <select id="sPer">${[5, 8, 10, 15, 20, 0].map(n => `<option value="${n}" ${+S.per === n ? 'selected' : ''}>${n || '全部'}</option>`).join('')}</select></div>
    <div class="fld">怪獸走到面前的時間 <select id="sMon">${[8, 10, 14, 18, 25].map(n => `<option value="${n}" ${+S.monT === n ? 'selected' : ''}>${n} 秒</option>`).join('')}</select>
    跑車速度 <select id="sRace">${[[1, '慢'], [2, '中'], [3, '快']].map(([v, t]) => `<option value="${v}" ${+S.race === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    ${API_URL ? '' : `<div class="fld">本機老師密碼 <input id="sPin" value="${esc(S.pin || '1234')}" maxlength="8" style="width:120px"></div>`}
    <div class="fld"><button class="btn go sm" id="sSave">儲存設定</button><span class="note" id="sMsg"></span></div></div>
    <div class="panel mt"><h2>語音（只影響這台裝置）</h2>
    <div class="fld">語音來源 <select id="sVm"><option value="mp3" ${LS.get('vmode', 'mp3') === 'mp3' ? 'selected' : ''}>曉臻（edge-tts 錄好的語音，建議）</option><option value="device" ${LS.get('vmode', 'mp3') === 'device' ? 'selected' : ''}>裝置語音（平板用 Google 國語）</option></select></div>
    <div class="fld">裝置語音 <select id="sVoice"><option value="auto">自動（電腦：曉臻 HsiaoChen／平板：Google 國語）</option>${vs}</select></div>
    <div class="fld">語速 <input type="range" id="sRate" min="0.7" max="1.3" step="0.05" value="${LS.get('rate', 1)}" style="width:200px"> <span id="sRateV">${LS.get('rate', 1)}</span><button class="btn sm" id="sTest">試聽</button></div>
    <div class="note">曉臻語音播放失敗時，會自動改用裝置語音。這台裝置的裝置語音：${esc((pickVoice() || {}).name || '系統預設中文')}${isTab ? '（判定為平板）' : ''}</div></div>`;
  }
  $('#tBody').innerHTML = h;
}
$('#tTabs').onclick = e => { const b = e.target.closest('.tab'); if (b) { tTab = b.dataset.t; renderT(); } };
$('#tBody').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'tStu') { tStu = t.value; renderT(); }
  if (t.id === 'tTarget') tTarget = t.value;
  if (t.dataset.gr) { cfg.students[+t.dataset.gr].grade = t.value; saveCfg().then(ok => { if (!ok) msg('儲存失敗', '請檢查網路後再試一次'); }); }
  if (t.id === 'sVoice') LS.set('voice', t.value);
  if (t.id === 'sVm') LS.set('vmode', t.value);
  if (t.id === 'sRate') LS.set('rate', +t.value);
});
$('#tBody').addEventListener('input', e => { if (e.target.id === 'sRate') $('#sRateV').textContent = e.target.value; });
$('#tBody').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const cnt = () => { const x = $('#tCnt'); if (x) x.textContent = tSel.size; };
  if (b.dataset.del) { const id = b.dataset.del; tRounds = tRounds.filter(r => r.id !== id); local = local.filter(r => r.id !== id); LS.set('rounds', local); renderT(); if (API_URL) apiPost({ action: 'delround', key: tKey, id }).catch(() => {}); return; }
  if (b.dataset.tc) { const c = b.dataset.tc; tSel.has(c) ? tSel.delete(c) : tSel.add(c); $$(`#tPick [data-tc="${CSS.escape(c)}"]`).forEach(x => x.classList.toggle('on', tSel.has(c))); cnt(); return; }
  if (b.dataset.ts) { tSet = b.dataset.ts; renderT(); return; }
  if (b.dataset.tga || b.dataset.tgn) { const g = GROUPS.find(g => g.id === (b.dataset.tga || b.dataset.tgn)); g.items.forEach(i => b.dataset.tga ? tSel.add(i.c) : tSel.delete(i.c)); renderT(); return; }
  if (b.dataset.rm) { const s = cfg.students[+b.dataset.rm]; $('#msgT').textContent = `移除 ${s.name}？`; $('#msgB').innerHTML = '<div class="note">練習紀錄會保留。</div><div class="row"><button class="btn red" id="rmYes">確定移除</button></div>'; $('#msgM').classList.add('on'); $('#rmYes').onclick = async () => { cfg.students.splice(+b.dataset.rm, 1); $('#msgM').classList.remove('on'); renderT(); await saveCfg(); }; return; }
  if (b.dataset.rav) { const s = cfg.students[+b.dataset.rav]; delete s.avatar; LS.set('av_' + s.name, ''); renderT(); saveCfg(); return; }
  switch (b.id) {
    case 'tClr': tSel.clear(); renderT(); break;
    case 'asgSave': { cfg.assign[tTarget] = [...tSel]; const ok = await saveCfg(); msg(ok ? '已儲存' : '儲存失敗', ok ? `已指定 ${tSel.size} 個字給${esc(tgtName(tTarget))}，學生在「老師指定」分頁就能練習。` : '請檢查網路後再試一次'); renderT(); break; }
    case 'asgLoad': tSel = new Set(cfg.assign[tTarget] || []); renderT(); break;
    case 'statWs': { const n = tStu || cfg.students[0].name, m = tStats(n); printWs(n, Object.keys(m).filter(c => m[c].w > 0).sort((a, c) => m[c].w - m[a].w).map(c => ({ c, w: wordOf(c, m[c].g) }))); break; }
    case 'statAsg': { const n = tStu || cfg.students[0].name, m = tStats(n); cfg.assign[n] = Object.keys(m).filter(c => m[c].w > 0); const ok = await saveCfg(); msg(ok ? '已指定' : '儲存失敗', `${esc(n)} 的「老師指定」換成 ${cfg.assign[n].length} 個錯字。`); break; }
    case 'wsWrong': { const n = $('#tStu').value; tStu = n; const m = tStats(n); Object.keys(m).filter(c => m[c].w > 0).forEach(c => tSel.add(c)); renderT(); break; }
    case 'wsDl': { const n = $('#tStu').value, own = TABN[banksOf(n)[1]]; printWs(n, [...tSel].map(c => ({ c, w: wordOf(c, (GROUPS.find(g => g.set === own && g.items.some(i => i.c === c)) || {}).id) }))); }; break;
    case 'addStu': { const v = $('#newStu').value.trim(); if (v && !stu(v)) { cfg.students.push({ name: v, grade: $('#newGr').value }); renderT(); await saveCfg(); } break; }
    case 'sSave': { const S = cfg.settings; S.choices = +$('#sCh').value; S.per = +$('#sPer').value; S.monT = +$('#sMon').value; S.race = +$('#sRace').value; if ($('#sPin')) S.pin = $('#sPin').value.trim() || '1234'; const ok = await saveCfg(); $('#sMsg').textContent = ok ? '✔ 已儲存' : '儲存失敗，請檢查網路'; break; }
    case 'sTest': actx(); say(['p_天', 'ui_ok1']); break;
  }
});

renderHome(); loadCfg();
window.__zc = { q: () => G && G.q, mode: () => G && G.mode };
window.addEventListener('online', flush);
})();
