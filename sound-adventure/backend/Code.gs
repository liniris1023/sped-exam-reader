/**
 * 生字冒險谷：聲音勇者大挑戰 — Google Apps Script 雲端後臺
 * 檔案組成（全部貼進同一個 Apps Script 專案）：
 *   Code.gs   ← 本檔：網路入口、試算表資料庫、私人雲端硬碟錄音、登入憑證
 *   Core.gs   ← 與網站共用的核心邏輯（由 js/core.js 壓縮產生）
 *   Judge.gs  ← 讀音判定（由 js/judge.js 壓縮產生）
 *   Dict.gs   ← 伺服器用精簡注音字典（常用字主要讀音）
 *
 * 第一次使用：在編輯器選 setup 執行一次 → 依 README 部署為網頁應用程式。
 * 指令碼屬性（專案設定 → 指令碼屬性）：
 *   SECRET          自動產生，用來簽發登入憑證，請勿外流
 *   SHEET_ID        自動產生的資料試算表
 *   FOLDER_ID       自動產生的私人錄音資料夾
 *   GEMINI_API_KEY  （選填）設定後，瀏覽器無法辨識時改由後臺用 Gemini 聽錄音
 *   RETENTION_DAYS  （選填）錄音保存天數，搭配 purgeOldRecordings 每日觸發條件自動刪除
 *   GEMINI_MODEL    （選填）Gemini 模型名稱，預設 gemini-3.5-flash-lite；請依 ai.google.dev/pricing 目前提供的模型調整
 */

function setup() {
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) props.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  var ss;
  if (props.getProperty('SHEET_ID')) ss = SpreadsheetApp.openById(props.getProperty('SHEET_ID'));
  else { ss = SpreadsheetApp.create('生字冒險谷資料庫'); props.setProperty('SHEET_ID', ss.getId()); }
  Object.keys(Core.TABLES).forEach(function (t) {
    var sh = ss.getSheetByName(t) || ss.insertSheet(t);
    var cols = Core.TABLES[t];
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  var s1 = ss.getSheetByName('工作表1') || ss.getSheetByName('Sheet1'); if (s1 && ss.getSheets().length > 1) ss.deleteSheet(s1);
  if (!props.getProperty('FOLDER_ID')) props.setProperty('FOLDER_ID', DriveApp.createFolder('生字冒險谷_學生錄音（私人）').getId());
  var seeded = Core.seed(sheetStore(), hash_);
  Logger.log('完成。試算表：' + ss.getUrl() + (seeded ? '\n已建立測試資料，老師帳號：老師／teacher123（請立即修改）' : ''));
}

/** 修改老師密碼或新增老師：在編輯器改好參數後執行 */
function setTeacherPassword() {
  var NAME = '老師', NEW_PASSWORD = '請改成新密碼';
  var st = sheetStore(), t = st.find('teachers', 'name', NAME);
  if (t) st.update('teachers', 'name', NAME, { passHash: hash_(NEW_PASSWORD) });
  else st.insert('teachers', { teacherId: Core.uid('tc_'), name: NAME, passHash: hash_(NEW_PASSWORD), createdAt: new Date().toISOString() });
  Logger.log('已更新 ' + NAME);
}

function doGet() {
  return json_({ ok: true, name: '生字冒險谷後臺', time: new Date().toISOString() });
}

function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, error: '資料格式錯誤' }); }
  var write = !/^(ping|studentList|me|myTasks|myWords|freeWords|listStudents|listWords|listTasks|progress|listAttempts|getAudio|overview|wordInfo)$/.test(body.action);
  var lock = write ? LockService.getScriptLock() : null;
  try {
    if (lock) lock.waitLock(25000);
    var core = Core.create({ store: sheetStore(), hash: hash_, sign: sign_, verify: verify_, putAudio: putAudio_, getAudio: getAudio_,
      serverAsr: serverAsr_, deleteAudio: deleteAudio_, mode: 'cloud' });
    var data = core.handle(body.action, body.payload || {});
    return json_({ ok: true, data: data });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err), code: err.code || 500 });
  } finally {
    if (lock) try { lock.releaseLock(); } catch (x) {}
  }
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- 安全 ----------
function hash_(s) {
  var salt = PropertiesService.getScriptProperties().getProperty('SECRET') || '';
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + s, Utilities.Charset.UTF_8));
}
function sign_(obj) {
  var body = Utilities.base64EncodeWebSafe(JSON.stringify(obj), Utilities.Charset.UTF_8);
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(body, PropertiesService.getScriptProperties().getProperty('SECRET')));
  return body + '.' + sig;
}
function verify_(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  var sig = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], PropertiesService.getScriptProperties().getProperty('SECRET')));
  if (sig !== parts[1]) return null;
  var obj = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString('UTF-8'));
  if (!obj.exp || obj.exp < Date.now()) return null;
  return obj;
}

// ---------- 試算表資料庫（每次請求快取一次） ----------
function sheetStore() {
  var ss = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  var cache = {};
  function load(t) {
    if (cache[t]) return cache[t];
    var sh = ss.getSheetByName(t), v = sh.getDataRange().getValues(), head = v[0], rows = [];
    for (var i = 1; i < v.length; i++) {
      var o = {}; for (var j = 0; j < head.length; j++) o[head[j]] = v[i][j] === '' ? '' : String(v[i][j]);
      o.__row = i + 1; rows.push(o);
    }
    cache[t] = { sh: sh, head: head, rows: rows };
    return cache[t];
  }
  function clean(r) { var o = {}; for (var k in r) if (k !== '__row') o[k] = r[k]; return o; }
  function raw(v) { if (v === true) return 'TRUE'; if (v === false) return 'FALSE'; if (v == null) return ''; if (typeof v === 'object') return JSON.stringify(v); return String(v); }
  function cell(v) { v = raw(v); return /^[=+\-@]|^\d/.test(v) ? "'" + v : v; } // 寫入試算表時前置 ' 保留原文字；快取裡存原值
  return {
    all: function (t) { return load(t).rows.map(clean); },
    find: function (t, k, v) { var r = load(t).rows.filter(function (x) { return x[k] === String(v); })[0]; return r ? clean(r) : null; },
    insert: function (t, row) {
      var d = load(t);
      d.sh.appendRow(d.head.map(function (h) { return cell(row[h]); }));
      var o = {}; d.head.forEach(function (h) { o[h] = raw(row[h]); }); o.__row = d.sh.getLastRow(); d.rows.push(o);
    },
    update: function (t, k, v, patch) {
      var d = load(t);
      d.rows.forEach(function (r) {
        if (r[k] !== String(v)) return;
        Object.keys(patch).forEach(function (f) {
          var c = d.head.indexOf(f); if (c < 0) return;
          r[f] = raw(patch[f]); d.sh.getRange(r.__row, c + 1).setValue(cell(patch[f]));
        });
      });
    },
    remove: function (t, k, v) {
      var d = load(t);
      d.rows.filter(function (r) { return r[k] === String(v); }).map(function (r) { return r.__row; }).sort(function (a, b) { return b - a; })
        .forEach(function (row) { d.sh.deleteRow(row); });
      delete cache[t];
    }
  };
}

// ---------- 私人錄音 ----------
// 邏輯路徑 recordings/classId/studentId/taskId/sessionId/attemptId；
// 實際存放：私人資料夾 / studentId / taskId_sessionId_attemptId.副檔名（每生一個資料夾，上傳較快）
function studentFolder_(path) {
  var parts = path.split('/'), sid = parts[2] || 'unknown';
  var root = DriveApp.getFolderById(PropertiesService.getScriptProperties().getProperty('FOLDER_ID'));
  var it = root.getFoldersByName(sid);
  return it.hasNext() ? it.next() : root.createFolder(sid);
}
function baseName_(path) { return path.split('/').slice(3).join('_'); }
function extOf_(mime) { return /mp4|m4a|aac/.test(mime) ? '.m4a' : /ogg/.test(mime) ? '.ogg' : /wav/.test(mime) ? '.wav' : /mpeg/.test(mime) ? '.mp3' : '.webm'; }
function putAudio_(path, b64, mime) {
  var folder = studentFolder_(path), name = baseName_(path) + extOf_(mime || '');
  if (folder.getFilesByName(name).hasNext()) return; // 同一 attemptId 不覆蓋、不重複
  folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), (mime || 'audio/webm').split(';')[0], name));
}
function getAudio_(path) {
  var folder = studentFolder_(path), base = baseName_(path), files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    if (f.getName().indexOf(base + '.') === 0) return { b64: Utilities.base64Encode(f.getBlob().getBytes()), mime: f.getMimeType() };
  }
  throw new Error('找不到音檔');
}

function deleteAudio_(path) {
  var folder = studentFolder_(path), base = baseName_(path), files = folder.getFiles();
  while (files.hasNext()) { var f = files.next(); if (f.getName().indexOf(base + '.') === 0) f.setTrashed(true); }
}
/** 依「RETENTION_DAYS」指令碼屬性刪除過期錄音；可在觸發條件設定每天執行一次 */
function purgeOldRecordings() {
  var days = Number(PropertiesService.getScriptProperties().getProperty('RETENTION_DAYS') || 0);
  if (!days) { Logger.log('未設定 RETENTION_DAYS，不刪除'); return; }
  var core = Core.create({ store: sheetStore(), hash: hash_, sign: sign_, verify: verify_, putAudio: putAudio_, getAudio: getAudio_, deleteAudio: deleteAudio_, mode: 'cloud' });
  var r = core.handle('purgeOldAudio', { token: sign_({ role: 'teacher', tid: 'system', name: '自動清理', exp: Date.now() + 60000 }), days: days });
  Logger.log('已刪除 ' + r.deleted + ' 個過期錄音');
}

// ---------- 後臺語音辨識（選用：Gemini 聽錄音） ----------
function serverAsr_(b64, mime, target) {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('GEMINI_API_KEY');
  if (!key || !b64) return null;
  var model = props.getProperty('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  var prompt = '這是臺灣國小學生唸一個國字的錄音（臺灣華語）。請只根據聲音判斷他實際唸出的音，不要猜測他想唸的字。' +
    '只輸出 JSON：{"text":"最像的一個繁體中文字","zhuyin":"含聲調的注音，例如 ㄈㄤˇ；聽不清楚就留空","clear":true或false}';
  try {
    var res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'x-goog-api-key': key },
      payload: JSON.stringify({ contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: (mime || 'audio/webm').split(';')[0], data: b64 } }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json' } })
    });
    var j = JSON.parse(res.getContentText());
    var out = JSON.parse(j.candidates[0].content.parts[0].text);
    if (!out.clear) return { text: '', zhuyin: '', confidence: 0.2 };
    return { text: out.text || '', zhuyin: out.zhuyin || '', confidence: 0.7 };
  } catch (e) { return null; }
}
