/**
 * 報讀網站 作答 PDF 上傳服務（Google Apps Script 網頁應用程式）
 * 學生交卷後，網站會把「簡要版」「精細版」PDF 送到這裡，存進老師的雲端資料夾：
 *   報讀作答結果（FOLDER_ID）／<考試名稱>／姓名_考試_簡要版_時間.pdf
 *   測試版的作答會放在 ／測試版／<考試名稱>／
 * 部署：部署 → 新增部署作業 → 類型「網頁應用程式」→ 執行身分「我」→ 存取權「所有人」。
 */
const FOLDER_ID = '1WuNUMyN5rID8lUBLb58BLSZg1CB-Gm2h';
// 老師端密碼：部署前改成自己的（老師端網頁要輸入這組密碼才看得到學生成績）
const TEACHER_KEY = '請改成老師們的密碼';
const SHEET_NAME = '作答紀錄';
const HEAD = ['更新時間', '考試', '回', '版本', '姓名', '分數', '滿分', '作答分鐘', '已答題數', '交卷時間', '各大題', '作答連結', '唯一碼'];
const MAX_BYTES = 25 * 1024 * 1024;

function doGet(e) {
  const a = (e && e.parameter && e.parameter.action) || '';
  if (a === 'list') {
    if (String(e.parameter.key || '') !== TEACHER_KEY || TEACHER_KEY === '請改成老師們的密碼') return out_({ ok: false, error: '密碼不對' });
    const sh = sheet_();
    const n = sh.getLastRow() - 1;
    const rows = n > 0 ? sh.getRange(2, 1, Math.min(n, 3000), HEAD.length).getValues() : [];
    return out_({ ok: true, rows: rows.map(function (r) {
      return { updated: String(r[0]), exam: r[1], r: String(r[2]), test: r[3] === '測試版', name: r[4], score: r[5], max: r[6], mins: r[7], answered: r[8], submitted: String(r[9]), secs: r[10], link: r[11] };
    }) });
  }
  return out_({ ok: true, msg: '報讀網站上傳服務運作中', folder: DriveApp.getFolderById(FOLDER_ID).getName() });
}
function sheet_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SHEET_ID'), ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (x) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('報讀作答紀錄');
    DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(FOLDER_ID));
    props.setProperty('SHEET_ID', ss.getId());
  }
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) { sh = ss.getSheets()[0]; sh.setName(SHEET_NAME); }
  if (sh.getLastRow() === 0) { sh.appendRow(HEAD); sh.setFrozenRows(1); }
  return sh;
}
function saveResult_(d) {
  const sh = sheet_();
  const uid = [d.test ? 'T' : 'F', d.exam, d.r, d.name, d.t1].join('|');
  const row = [new Date(), d.exam || '', d.r || '', d.test ? '測試版' : '正式版', d.name || '', Number(d.score) || 0, Number(d.max) || 0,
    d.mins || '', d.answered || '', d.submitted || '', JSON.stringify(d.secs || []), d.link || '', uid];
  const last = sh.getLastRow();
  if (last > 1) {
    const ids = sh.getRange(2, HEAD.length, last - 1, 1).getValues();
    for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === uid) { sh.getRange(i + 2, 1, 1, HEAD.length).setValues([row]); return; }
  }
  sh.appendRow(row);
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (d && d.action === 'result') {
      lock.waitLock(30000);
      saveResult_(d);
      return out_({ ok: true });
    }
    if (!d || !Array.isArray(d.files) || !d.files.length || d.files.length > 4) throw new Error('沒有檔案');
    lock.waitLock(30000);
    let folder = DriveApp.getFolderById(FOLDER_ID);
    if (d.test) folder = sub_(folder, '測試版');
    folder = sub_(folder, clean_(d.exam || '報讀作答'));
    const saved = [];
    d.files.forEach(function (f) {
      const bytes = Utilities.base64Decode(String(f.data || ''));
      if (!bytes.length || bytes.length > MAX_BYTES) throw new Error('檔案大小不對');
      const name = clean_(f.name || 'answer.pdf').replace(/(\.pdf)?$/i, '.pdf');
      const file = folder.createFile(Utilities.newBlob(bytes, 'application/pdf', name));
      file.setDescription([d.title, '姓名：' + (d.name || ''), '交卷：' + (d.submitted || ''), d.site || ''].join('\n'));
      saved.push({ name: name, id: file.getId() });
    });
    return out_({ ok: true, folder: folder.getName(), files: saved });
  } catch (err) {
    return out_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function sub_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}
function clean_(s) { return String(s).replace(/[\\\/:*?"<>|\n\r]/g, '').slice(0, 120) || '未命名'; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
