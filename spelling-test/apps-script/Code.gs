/**
 * 生字聽寫小勇士 — 老師後台（Google Apps Script）
 * 1. 到 https://script.google.com 新增專案，把這整份貼上（取代原本內容）。
 * 2. 改下面的 TEACHER_PIN（老師端登入密碼）。
 * 3. 右上「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *    執行身分：我　／　誰可以存取：所有人 → 部署 → 複製「網頁應用程式網址」(結尾是 /exec)。
 * 4. 把網址貼到老師端「設定」→「老師後台」→ 連線。
 * 資料會存在一份自動建立的 Google 試算表「生字聽寫小勇士_資料」（在你的雲端硬碟）。
 */
const TEACHER_PIN = '1234';

function getSS_() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty('SS_ID');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  const ss = SpreadsheetApp.create('生字聽寫小勇士_資料');
  props.setProperty('SS_ID', ss.getId());
  return ss;
}
const COLS = ['id','ts','student','sid','group','testId','testName','char','word','correct','override','firstTry','tries','cands','hints','puzzle','traceMiss','secs','img'];
function sheet_(name) {
  const ss = getSS_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (name === 'results') { sh.appendRow(COLS); sh.setFrozenRows(1); }
    if (name === 'config') sh.getRange('A1').setValue('{}');
  }
  return sh;
}
function readConfig_() {
  const sh = sheet_('config');
  const n = Math.max(1, sh.getLastRow());
  const raw = sh.getRange(1, 1, n, 1).getValues().map(r => r[0]).join('') || '{}';
  try { return JSON.parse(raw); } catch (e) { return {}; }
}
function writeConfig_(cfg) {
  const sh = sheet_('config');
  const s = JSON.stringify(cfg);
  const parts = [];
  for (let i = 0; i < s.length; i += 40000) parts.push([s.slice(i, i + 40000)]);
  sh.clearContents();
  sh.getRange(1, 1, parts.length, 1).setNumberFormat('@').setValues(parts);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doGet(e) {
  const p = e.parameter || {};
  try {
    if (p.action === 'ping') return json_({ ok: true });
    if (p.action === 'checkPin') return json_({ ok: p.pin === TEACHER_PIN });
    if (p.action === 'config') {
      return json_({ ok: true, config: readConfig_() });
    }
    if (p.action === 'island') return json_(islandGet_(String(p.stu || ''))); // 參數不能叫 sid，那是 Google 的保留字
    if (p.action === 'islands') {
      if (p.pin !== TEACHER_PIN) return json_({ ok: false, error: '密碼錯誤' });
      return json_({ ok: true, islands: islandAll_() });
    }
    if (p.action === 'results') {
      if (p.pin !== TEACHER_PIN) return json_({ ok: false, error: '密碼錯誤' });
      const sh = sheet_('results');
      const v = sh.getDataRange().getValues();
      const head = v.shift();
      const rows = v.map(r => { const o = {}; head.forEach((h, i) => { o[h] = r[i] instanceof Date ? r[i].toISOString() : r[i]; }); return o; });
      return json_({ ok: true, results: rows });
    }
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.action === 'results') {
      const sh = sheet_('results');
      const have = new Set(sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => r[0]) : []);
      const rows = (b.results || []).filter(r => !have.has(r.id)).map(r => COLS.map(c => {
        let v = r[c] == null ? '' : r[c];
        if (c === 'img' && String(v).length > 45000) v = '';
        return typeof v === 'string' && /^[=+\-@]/.test(v) && c !== 'img' ? "'" + v : v;
      }));
      if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, COLS.length).setValues(rows);
      return json_({ ok: true, added: rows.length });
    }
    if (b.action === 'saveIsland') return json_(islandSave_(String(b.sid || ''), b.island || {}));
    if (b.pin !== TEACHER_PIN) return json_({ ok: false, error: '密碼錯誤' });
    if (b.action === 'saveConfig') {
      writeConfig_(b.config || {});
      return json_({ ok: true });
    }
    if (b.action === 'override') {
      const sh = sheet_('results');
      const ids = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), 1).getValues().map(r => r[0]);
      const i = ids.indexOf(b.id);
      if (i < 0) return json_({ ok: false, error: '找不到這筆' });
      sh.getRange(i + 2, COLS.indexOf('override') + 1).setValue(b.correct ? 'Y' : 'N');
      return json_({ ok: true });
    }
    if (b.action === 'deleteResults') {
      const sh = sheet_('results');
      const set = new Set(b.ids || []);
      const ids = sh.getRange(2, 1, Math.max(1, sh.getLastRow() - 1), 1).getValues().map(r => r[0]);
      for (let i = ids.length - 1; i >= 0; i--) if (set.has(ids[i])) sh.deleteRow(i + 2);
      return json_({ ok: true });
    }
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally { lock.releaseLock(); }
}

/* ---------- 學生小島（跨載具同步） ---------- */
function islandSheet_() {
  const sh = sheet_('islands');
  if (!sh.getLastRow()) sh.appendRow(['sid', 'island', 'updated']);
  return sh;
}
function islandAll_() {
  const o = {};
  islandSheet_().getDataRange().getValues().slice(1).forEach(r => { try { o[r[0]] = JSON.parse(r[1]); } catch (e) {} });
  return o;
}
function islandGet_(sid) {
  if (!sid) return { ok: false, error: 'no sid' };
  const sh = sheet_('results');
  const n = sh.getLastRow() - 1;
  const at = c => COLS.indexOf(c);
  const rows = n > 0 ? sh.getRange(2, 1, n, at('hints') + 1).getValues().filter(r => String(r[at('sid')]) === sid)
    .map(r => ({ id: r[at('id')], char: r[at('char')], correct: r[at('correct')], override: r[at('override')], hints: r[at('hints')] })) : [];
  return { ok: true, rows: rows, island: islandAll_()[sid] || null };
}
// 兩台平板同時蓋小島時，逐件合併，以最後修改的為準
function islandSave_(sid, inc) {
  if (!(readConfig_().students || []).some(s => String(s.id) === sid)) return { ok: false, error: '找不到學生' };
  const sh = islandSheet_();
  const v = sh.getDataRange().getValues();
  let row = -1;
  for (let i = 1; i < v.length; i++) if (String(v[i][0]) === sid) row = i;
  let cur = {};
  if (row > 0) { try { cur = JSON.parse(v[row][1]); } catch (e) {} }
  const items = cur.items || {};
  Object.keys(inc.items || {}).slice(0, 300).forEach(k => {
    const a = inc.items[k];
    if (!items[k] || (+a.t || 0) >= (+items[k].t || 0)) items[k] = { k: String(a.k).slice(0, 20), x: +a.x || 0, y: +a.y || 0, t: +a.t || 0 };
  });
  const out = { items: items, who: cur.who || 0, whoT: cur.whoT || 0 };
  if ((+inc.whoT || 0) > out.whoT) { out.who = +inc.who || 0; out.whoT = +inc.whoT; }
  const s = JSON.stringify(out);
  if (s.length > 45000) return { ok: false, error: '小島太大了' };
  if (row > 0) sh.getRange(row + 1, 2, 1, 2).setValues([[s, new Date()]]);
  else sh.appendRow([sid, s, new Date()]);
  return { ok: true, island: out };
}
