/**
 * 生字練習網站 — 後台（Google Apps Script）第 3 版
 * 學生端：送錄音、跨裝置同步學習進度、每題對錯紀錄、讀取老師開放的組別、看老師評分
 * 老師端：第一次登入時在網頁上設定密碼；聽錄音評分、看進度、看練習紀錄、設定開放組別
 * （密碼存在這個專案的「指令碼屬性」，不用改程式碼）
 */

const ROOT_FOLDER_NAME = '基礎字錄音';
const SHEET_NAME = '錄音紀錄';
const PROG_SHEET = '學習進度';
const LOG_SHEET = '練習紀錄';
const HEAD = ['時間', '學生', '組別', '字', '注音', '錄音', '備註', '老師評語', '檔案ID', '評分'];

/* ---------- 入口 ---------- */
function doPost(e) {
  try {
    const p = JSON.parse(e.postData.contents);
    const a = p.action || 'rec';
    if (a === 'rec') return json_(saveRec_(p));
    if (a === 'progress') return json_(saveProgress_(p));
    if (a === 'log') return json_(saveLog_(p));
    if (a === 'setpass') return json_(setPass_(p));
    if (!okKey_(p.key)) return json_({ ok: false, error: '密碼不對' });
    if (a === 'grade') return json_(grade_(p));
    if (a === 'setopen') return json_(setOpen_(p.open));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  const q = (e && e.parameter) || {};
  const a = q.action || 'ping';
  try {
    if (a === 'config') return json_({ ok: true, open: getOpen_() });
    if (a === 'mygrades') return json_({ ok: true, grades: myGrades_(q.student) });
    if (a === 'myprogress') return json_({ ok: true, data: myProgress_(q.student) });
    if (a === 'ping') return json_({ ok: true, ver: 3, msg: '生字練習網站 後台運作中（第3版）' });
    if (a === 'login' && !getPass_()) return json_({ ok: false, needSetup: true });
    if (!okKey_(q.key)) return json_({ ok: false, error: '密碼不對' });
    if (a === 'login') return json_({ ok: true });
    if (a === 'logs') return json_({ ok: true, rows: listLogs_(q.student, Number(q.days) || 0) });
    if (a === 'list') return json_({ ok: true, rows: listRecs_() });
    if (a === 'progress') return json_({ ok: true, rows: listProgress_() });
    if (a === 'audio') return json_(audio_(q.id));
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/* ---------- 錄音 ---------- */
function saveRec_(p) {
  const student = String(p.student || '未知').slice(0, 20);
  const ch = String(p.char || '').slice(0, 4);
  const mime = String(p.mime || 'audio/webm');
  const ext = mime.indexOf('mp4') >= 0 ? 'm4a' : mime.indexOf('ogg') >= 0 ? 'ogg' : mime.indexOf('wav') >= 0 ? 'wav' : 'webm';
  const now = new Date();
  const stamp = Utilities.formatDate(now, 'Asia/Taipei', 'yyyyMMdd_HHmmss');
  const file = getFolder_(student).createFile(
    Utilities.newBlob(Utilities.base64Decode(p.data), mime.split(';')[0], `${student}_${ch}_${stamp}.${ext}`));
  const sh = getSheet_();
  sh.appendRow([
    Utilities.formatDate(now, 'Asia/Taipei', 'yyyy/MM/dd HH:mm'), student, String(p.group || ''), ch,
    String(p.zhuyin || ''), `=HYPERLINK("${file.getUrl()}","▶ 播放")`, student === '測試者' ? '測試' : '', '', file.getId(), ''
  ]);
  return { ok: true };
}

function listRecs_() {
  const sh = getSheet_();
  const n = sh.getLastRow();
  if (n < 2) return [];
  const rng = sh.getRange(2, 1, n - 1, 10);
  const v = rng.getDisplayValues(), f = rng.getFormulas();
  const out = [];
  for (let i = 0; i < v.length; i++) {
    let id = v[i][8];
    if (!id) { const m = String(f[i][5]).match(/\/d\/([\w-]+)/); id = m ? m[1] : ''; }
    out.push({ row: i + 2, time: v[i][0], student: v[i][1], group: v[i][2], char: v[i][3], zhuyin: v[i][4],
      note: v[i][6], comment: v[i][7], id: id, mark: v[i][9] });
  }
  return out.reverse();
}

function audio_(id) {
  const f = DriveApp.getFileById(id);
  const b = f.getBlob();
  return { ok: true, mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()) };
}

function grade_(p) {
  const sh = getSheet_();
  const r = Number(p.row);
  if (!(r >= 2)) return { ok: false, error: 'row' };
  if (p.mark !== undefined) sh.getRange(r, 10).setValue(String(p.mark));
  if (p.comment !== undefined) sh.getRange(r, 8).setValue(String(p.comment));
  return { ok: true };
}

function myGrades_(student) {
  if (!student) return [];
  return listRecs_().filter(x => x.student === student && (x.mark || x.comment))
    .map(x => ({ time: x.time, group: x.group, char: x.char, mark: x.mark, comment: x.comment }));
}

/* ---------- 進度 ---------- */
function progSheet_() {
  const ss = getSheet_().getParent();
  let sh = ss.getSheetByName(PROG_SHEET);
  if (!sh) {
    sh = ss.insertSheet(PROG_SHEET);
    sh.appendRow(['學生', '更新時間', '金幣', '寵物', '星星總數', '資料(請勿修改)']);
    sh.setFrozenRows(1);
    sh.getRange('A1:F1').setFontWeight('bold').setBackground('#ffe9c7');
  }
  return sh;
}

function saveProgress_(p) {
  const student = String(p.student || '').slice(0, 20);
  if (!student) return { ok: false };
  const d = p.data || {};
  const sh = progSheet_();
  const names = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => r[0]) : [];
  let row = names.indexOf(student);
  row = row < 0 ? sh.getLastRow() + 1 : row + 2;
  let stars = 0;
  Object.values(d.stars || {}).forEach(g => Object.values(g).forEach(s => stars += Number(s) || 0));
  const pet = d.pet ? `${d.petName || d.pet.kind} Lv.${d.petLv || ''}` : '';
  sh.getRange(row, 1, 1, 6).setValues([[student, Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy/MM/dd HH:mm'),
    d.coins || 0, pet, stars, JSON.stringify(d).slice(0, 45000)]]);
  return { ok: true };
}

function myProgress_(student) {
  if (!student) return null;
  const r = listProgress_().filter(x => x.student === String(student))[0];
  return r ? r.data : null;
}

function listProgress_() {
  const sh = progSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getDisplayValues().map(r => {
    let data = {}; try { data = JSON.parse(r[5]); } catch (e) {}
    return { student: r[0], time: r[1], coins: r[2], pet: r[3], stars: r[4], data: data };
  });
}

/* ---------- 練習紀錄（每題對錯） ---------- */
function logSheet_() {
  const ss = getSheet_().getParent();
  let sh = ss.getSheetByName(LOG_SHEET);
  if (!sh) {
    sh = ss.insertSheet(LOG_SHEET);
    sh.appendRow(['時間', '學生', '組別', '關卡', '字', '結果', '說明', '時間戳']);
    sh.setFrozenRows(1);
    sh.getRange('A1:H1').setFontWeight('bold').setBackground('#ffe9c7');
  }
  return sh;
}

function saveLog_(p) {
  const student = String(p.student || '').slice(0, 20);
  const ev = (p.events || []).slice(0, 300);
  if (!student || !ev.length) return { ok: true, n: 0 };
  const rows = ev.map(e => {
    const t = new Date(Number(e.t) || Date.now());
    return [Utilities.formatDate(t, 'Asia/Taipei', 'yyyy/MM/dd HH:mm:ss'), student, String(e.g || ''), String(e.l || ''),
      String(e.c || ''), e.ok === true ? '✔' : e.ok === false ? '✘' : '', String(e.d || '').slice(0, 80), t.getTime()];
  });
  const sh = logSheet_();
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { sh.getRange(sh.getLastRow() + 1, 1, rows.length, 8).setValues(rows); } finally { lock.releaseLock(); }
  return { ok: true, n: rows.length };
}

function listLogs_(student, days) {
  const sh = logSheet_();
  const n = sh.getLastRow();
  if (n < 2) return [];
  const since = days ? Date.now() - days * 86400000 : 0;
  const start = Math.max(2, n - 20000 + 1);
  const v = sh.getRange(start, 1, n - start + 1, 8).getValues();
  const out = [];
  for (const r of v) {
    if (student && r[1] !== student) continue;
    if (since && Number(r[7]) < since) continue;
    out.push({ ts: Number(r[7]), time: String(r[0]), student: r[1], group: r[2], level: r[3], char: r[4], res: r[5], note: r[6] });
  }
  return out;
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

/* ---------- 開放組別 ---------- */
function getOpen_() {
  const v = PropertiesService.getScriptProperties().getProperty('OPEN');
  try { return v ? JSON.parse(v) : null; } catch (e) { return null; }
}
function setOpen_(open) {
  PropertiesService.getScriptProperties().setProperty('OPEN', JSON.stringify(open || null));
  return { ok: true };
}

/* ---------- 共用 ---------- */
function okKey_(k) { const p = getPass_(); return !!p && String(k || '') === p; }

function getFolder_(student) {
  const it0 = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  const root = it0.hasNext() ? it0.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);
  const it = root.getFoldersByName(student);
  return it.hasNext() ? it.next() : root.createFolder(student);
}

function getSheet_() {
  const props = PropertiesService.getScriptProperties();
  let ss = null;
  const id = props.getProperty('SHEET_ID');
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('基礎字錄音紀錄（生字練習網站）');
    props.setProperty('SHEET_ID', ss.getId());
    const sh0 = ss.getSheets()[0];
    sh0.setName(SHEET_NAME);
    sh0.appendRow(HEAD);
    sh0.setFrozenRows(1);
    const it0 = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
    DriveApp.getFileById(ss.getId()).moveTo(it0.hasNext() ? it0.next() : DriveApp.createFolder(ROOT_FOLDER_NAME));
  }
  const sh = ss.getSheetByName(SHEET_NAME) || ss.getSheets()[0];
  // 舊版只有 8 欄：補上「檔案ID」「評分」欄標題
  if (sh.getRange(1, 9).getValue() !== '檔案ID') {
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#ffe9c7');
  }
  return sh;
}

/** 更新後先按一次「執行」這個函式，補齊新欄位與「學習進度」「練習紀錄」分頁 */
function setup() {
  getSheet_();
  progSheet_();
  logSheet_();
  Logger.log('完成！');
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
