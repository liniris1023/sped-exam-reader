/**
 * 生字挑戰賽 — 後台（Google Apps Script）第 1 版
 * 學生端：送每回合成績與每題對錯、存角色、讀老師設定（名單／指定字／遊戲設定）、讀自己的錯字統計
 * 老師端：第一次登入時在網頁上設定密碼；看所有回合紀錄、刪除紀錄、改設定與指定字
 * 資料存在 Google 試算表「生字挑戰賽紀錄」（第一次執行時自動建立在雲端硬碟）
 */
const SS_NAME = '生字挑戰賽紀錄';

function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    const a = p.action || '';
    if (a === 'round') return json_(saveRound_(p));
    if (a === 'avatar') return json_(setAvatar_(p));
    if (a === 'setpass') return json_(setPass_(p));
    if (!okKey_(p.key)) return json_({ ok: false, error: '密碼不對' });
    if (a === 'setcfg') return json_(setCfg_(p.cfg));
    if (a === 'delround') return json_(delRound_(p.id));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  const q = (e && e.parameter) || {};
  const a = q.action || 'ping';
  try {
    if (a === 'ping') return json_({ ok: true, ver: 1, msg: '生字挑戰賽 後台運作中' });
    if (a === 'config') return json_({ ok: true, cfg: getCfg_() });
    if (a === 'mystats') return json_({ ok: true, stats: myStats_(q.student) });
    if (a === 'login' && !getPass_()) return json_({ ok: false, needSetup: true });
    if (!okKey_(q.key)) return json_({ ok: false, error: '密碼不對' });
    if (a === 'login') return json_({ ok: true });
    if (a === 'rounds') return json_({ ok: true, rounds: listRounds_(Number(q.days) || 0) });
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/* ---------- 試算表 ---------- */
function ss_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create(SS_NAME);
  props.setProperty('SHEET_ID', ss.getId());
  ss.getSheets()[0].setName('回合紀錄');
  return ss;
}
function sheet_(name, head) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(head);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#ffe9c7');
  }
  return sh;
}
const R_HEAD = ['時間', '學生', '字組', '玩法', '題數', '一次答對', '答錯的字', '回合ID', '時間戳', '每題(請勿修改)'];
const rSheet_ = () => sheet_('回合紀錄', R_HEAD);

/* ---------- 回合 ---------- */
function saveRound_(p) {
  const r = p.round || {};
  const student = String(r.name || '').slice(0, 20);
  if (!student || !r.id) return { ok: false, error: 'bad round' };
  const sh = rSheet_();
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const n = sh.getLastRow();
    if (n > 1) {
      const ids = sh.getRange(Math.max(2, n - 300), 8, Math.min(n - 1, 301), 1).getValues().map(x => x[0]);
      if (ids.indexOf(String(r.id)) >= 0) return { ok: true, dup: true };
    }
    const t = new Date(Number(r.ts) || Date.now());
    const det = (r.detail || []).slice(0, 200).map(d => ({ c: String(d.c || '').slice(0, 2), ok: !!d.ok, g: String(d.g || '').slice(0, 8), n: Number(d.n) || 0 }));
    sh.appendRow([Utilities.formatDate(t, 'Asia/Taipei', 'yyyy/MM/dd HH:mm'), student, String(r.set || '').slice(0, 40), String(r.game || ''),
      Number(r.total) || 0, Number(r.ok) || 0, det.filter(d => !d.ok).map(d => d.c).join(' '), String(r.id), t.getTime(), JSON.stringify(det)]);
  } finally { lock.releaseLock(); }
  return { ok: true };
}
function readRounds_() {
  const sh = rSheet_();
  const n = sh.getLastRow();
  if (n < 2) return [];
  const start = Math.max(2, n - 5000 + 1);
  return sh.getRange(start, 1, n - start + 1, 10).getValues().map((v, i) => {
    let det = []; try { det = JSON.parse(v[9]); } catch (e) {}
    return { row: start + i, name: v[1], set: v[2], game: v[3], total: Number(v[4]), ok: Number(v[5]), id: String(v[7]), ts: Number(v[8]), detail: det };
  });
}
function listRounds_(days) {
  const since = days ? Date.now() - days * 86400000 : 0;
  return readRounds_().filter(r => !since || r.ts >= since).map(r => { delete r.row; return r; });
}
function delRound_(id) {
  const sh = rSheet_();
  const rs = readRounds_().filter(r => r.id === String(id));
  rs.reverse().forEach(r => sh.deleteRow(r.row));
  return { ok: true, n: rs.length };
}
function myStats_(student) {
  const m = {};
  if (!student) return m;
  readRounds_().filter(r => r.name === student).slice(-30).forEach(r => (r.detail || []).forEach(d => {
    m[d.c] = m[d.c] || { w: 0, o: 0, g: d.g };
    if (d.ok) m[d.c].o++; else m[d.c].w++;
  }));
  return m;
}

/* ---------- 設定（學生名單、角色、指定字、遊戲設定） ---------- */
function getCfg_() {
  const v = PropertiesService.getScriptProperties().getProperty('CFG');
  try { return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function setCfg_(cfg) {
  if (!cfg || typeof cfg !== 'object') return { ok: false };
  const s = JSON.stringify(cfg);
  if (s.length > 8500) return { ok: false, error: '設定太大' };
  PropertiesService.getScriptProperties().setProperty('CFG', s);
  return { ok: true };
}
function setAvatar_(p) {
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const cfg = getCfg_();
    if (!cfg || !Array.isArray(cfg.students)) return { ok: false, error: 'no cfg' };
    const s = cfg.students.filter(x => x.name === String(p.student))[0];
    if (!s) return { ok: false, error: 'no student' };
    s.avatar = String(p.avatar || '').slice(0, 8);
    PropertiesService.getScriptProperties().setProperty('CFG', JSON.stringify(cfg));
  } finally { lock.releaseLock(); }
  return { ok: true };
}

/* ---------- 老師密碼（存在指令碼屬性） ---------- */
function getPass_() { return PropertiesService.getScriptProperties().getProperty('TPASS') || ''; }
function setPass_(p) {
  const cur = getPass_();
  if (cur && String(p.key || '') !== cur) return { ok: false, error: '舊密碼不對' };
  const np = String(p.newpass || '');
  if (np.length < 4) return { ok: false, error: '密碼至少 4 個字' };
  PropertiesService.getScriptProperties().setProperty('TPASS', np);
  return { ok: true };
}
function okKey_(k) { const p = getPass_(); return !!p && String(k || '') === p; }

/** 第一次部署前先按一次「執行」這個函式，授權並建立試算表 */
function setup() { rSheet_(); Logger.log('完成！試算表：' + ss_().getUrl()); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
