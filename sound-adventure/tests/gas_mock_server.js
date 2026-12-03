// 以模擬的 Google Apps Script 環境執行真正的 backend/*.gs，並提供 HTTP 介面給網站測試雲端版流程
const fs = require('fs'), http = require('http'), crypto = require('crypto'), vm = require('vm');
const DIR = '/home/claude/site/backend/';
const props = {};
function coerce(v) { // 模擬 Google 試算表輸入值的自動轉換
  if (typeof v !== 'string') return v;
  if (v.startsWith("'")) return v.slice(1);
  if (v === 'TRUE') return true; if (v === 'FALSE') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v);
  return v;
}
function Sheet(name) { this.name = name; this.rows = []; }
Sheet.prototype = {
  getDataRange() { const s = this; return { getValues: () => s.rows.length ? s.rows.map(r => r.slice()) : [[]] }; },
  appendRow(v) { this.rows.push(v.map(coerce)); },
  getLastRow() { return this.rows.length; },
  deleteRow(r) { this.rows.splice(r - 1, 1); },
  setFrozenRows() {}, getMaxRows() { return 1000; },
  getRange(r, c, nr, nc) {
    const s = this;
    return {
      setValue(v) { while (s.rows.length < r) s.rows.push([]); s.rows[r - 1][c - 1] = coerce(v); return this; },
      setValues(vs) { vs.forEach((row, i) => row.forEach((v, j) => { while (s.rows.length < r + i) s.rows.push([]); s.rows[r - 1 + i][c - 1 + j] = v; })); return this; },
      setFontWeight() { return this; }, setNumberFormat() { return this; }
    };
  }
};
const ss = { sheets: {}, getSheetByName(n) { return this.sheets[n] || null; }, insertSheet(n) { return this.sheets[n] = new Sheet(n); },
  getSheets() { return Object.values(this.sheets); }, deleteSheet(s) { delete this.sheets[s.name]; }, getId() { return 'SHEET1'; }, getUrl() { return 'mock://sheet'; } };
const files = {};
function Folder(path) { this.path = path; }
Folder.prototype = {
  getFoldersByName(n) { const p = this.path + '/' + n, ex = Object.keys(files).some(k => k.startsWith(p + '/')) || folders[p]; let used = false;
    return { hasNext: () => !used && !!ex, next: () => { used = true; return new Folder(p); } }; },
  createFolder(n) { folders[this.path + '/' + n] = 1; return new Folder(this.path + '/' + n); },
  getFilesByName(n) { const k = this.path + '/' + n; let used = false; return { hasNext: () => !used && !!files[k], next: () => { used = true; return fileObj(k); } }; },
  getFiles() { const ks = Object.keys(files).filter(k => k.slice(0, k.lastIndexOf('/')) === this.path); let i = 0; return { hasNext: () => i < ks.length, next: () => fileObj(ks[i++]) }; },
  createFile(blob) { files[this.path + '/' + blob.name] = blob; return fileObj(this.path + '/' + blob.name); },
  getId() { return 'FOLDER1'; }
};
const folders = {};
function fileObj(k) { const b = files[k]; return { setTrashed: () => { delete files[k]; }, getName: () => k.split('/').pop(), getBlob: () => ({ getBytes: () => b.bytes }), getMimeType: () => b.mime }; }
const b64ws = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
const G = {
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
  SpreadsheetApp: { create: () => ss, openById: () => ss },
  DriveApp: { createFolder: () => new Folder('root'), getFolderById: () => new Folder('root'), getFileById: () => ({ getBlob: () => ({ getDataAsString: () => fs.readFileSync(DIR + 'zhuyin-groups.json', 'utf8') }) }) },
  CacheService: { getScriptCache: () => ({ get: () => null, put() {} }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
  Logger: { log: m => console.log('[GAS]', m) },
  UrlFetchApp: { fetch: () => { throw new Error('no network'); } },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    getUuid: () => crypto.randomUUID(),
    computeDigest: (a, s) => [...crypto.createHash('sha256').update(s, 'utf8').digest()],
    computeHmacSha256Signature: (v, k) => [...crypto.createHmac('sha256', k).update(v).digest()],
    base64EncodeWebSafe: (x, cs) => b64ws(typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map(n => n & 255))),
    base64DecodeWebSafe: s => [...Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')],
    base64Encode: bytes => Buffer.from(bytes).toString('base64'),
    base64Decode: s => [...Buffer.from(s, 'base64')],
    newBlob: (data, mime, name) => ({ bytes: data, mime, name, getDataAsString: () => Buffer.from(data).toString('utf8') })
  }
};
const ctx = vm.createContext(Object.assign({ console }, G));
['Dict.gs', 'Judge.gs', 'Core.gs', 'Code.gs'].forEach(f => vm.runInContext(fs.readFileSync(DIR + f, 'utf8'), ctx, { filename: f }));
vm.runInContext('setup()', ctx);
let offline = false;
http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/__offline/1') { offline = true; return res.end('off'); }
  if (req.url === '/__offline/0') { offline = false; return res.end('on'); }
  if (req.url === '/__dump') { res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({ sheets: Object.fromEntries(Object.entries(ss.sheets).map(([k, v]) => [k, v.rows.length - 1])), files: Object.keys(files) })); }
  if (offline) { req.socket.destroy(); return; }
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', '*'); return res.end(); }
  let body = ''; req.on('data', d => body += d); req.on('end', () => {
    if (req.method === 'GET') { const o = ctx.doGet(); return res.end(o.t); }
    ctx.__e = { postData: { contents: body } };
    const o = vm.runInContext('doPost(__e)', ctx);
    res.setHeader('Content-Type', 'application/json'); res.end(o.t);
  });
}).listen(8770, () => console.log('mock GAS on 8770'));
