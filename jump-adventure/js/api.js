/* 生字冒險谷：前端連線層
 * - 有設定 APP_CONFIG.API_URL → 正式雲端版（Apps Script 後臺，跨裝置同步）
 * - 沒設定 → 本機展示版（資料只存在這台裝置的瀏覽器）
 * - 作答與錄音先寫入本機待上傳佇列（IndexedDB），上傳成功才移除；斷線時自動重試，伺服器以 attemptId 防重複。
 */
var IDB = (function () {
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r = indexedDB.open('sv-adventure', 2);
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('outbox')) d.createObjectStore('outbox', { keyPath: 'attemptId' });
        if (!d.objectStoreNames.contains('audio')) d.createObjectStore('audio');
      };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), s = t.objectStore(store), out = fn(s);
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }
  return {
    put: function (store, val, key) { return tx(store, 'readwrite', function (s) { return key != null ? s.put(val, key) : s.put(val); }); },
    get: function (store, key) { return tx(store, 'readonly', function (s) { return s.get(key); }); },
    del: function (store, key) { return tx(store, 'readwrite', function (s) { return s.delete(key); }); },
    all: function (store) { return tx(store, 'readonly', function (s) { return s.getAll(); }); },
    keys: function (store) { return tx(store, 'readonly', function (s) { return s.getAllKeys(); }); }
  };
})();

var API = (function () {
  var cfg = window.APP_CONFIG || {};
  var url = (cfg.API_URL || '').trim();
  var mode = url ? 'cloud' : 'local';
  var localCore = null, localReady = null;

  // ---------- 本機展示版的資料庫 ----------
  function localStore() {
    var P = 'sv-local-';
    function load(t) { try { return JSON.parse(localStorage.getItem(P + t) || '[]'); } catch (e) { return []; } }
    function save(t, rows) { localStorage.setItem(P + t, JSON.stringify(rows)); }
    function cell(v) { if (v != null && typeof v === 'object') return JSON.stringify(v); return v; }
    function norm(row) { var o = {}; for (var k in row) o[k] = cell(row[k]); return o; }
    return {
      all: function (t) { return load(t); },
      find: function (t, k, v) { return load(t).filter(function (r) { return r[k] === v; })[0] || null; },
      insert: function (t, row) { var r = load(t); r.push(norm(row)); save(t, r); },
      update: function (t, k, v, patch) { var r = load(t); r.forEach(function (x) { if (x[k] === v) Object.assign(x, norm(patch)); }); save(t, r); },
      remove: function (t, k, v) { save(t, load(t).filter(function (x) { return x[k] !== v; })); }
    };
  }
  function simpleHash(s) { var h = 5381; s = 'sv|' + s; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return 'L' + h.toString(36); }
  function initLocal() {
    if (localReady) return localReady;
    var audio = {};
    localReady = IDB.keys('audio').then(function (keys) {
      return Promise.all(keys.map(function (k) { return IDB.get('audio', k).then(function (v) { audio[k] = v; }); }));
    }).then(function () {
      var store = localStore();
      Core.seed(store, simpleHash);
      localCore = Core.create({
        store: store, hash: simpleHash, mode: 'local',
        sign: function (o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))); },
        verify: function (t) { try { var o = JSON.parse(decodeURIComponent(escape(atob(t)))); return o.exp > Date.now() ? o : null; } catch (e) { return null; } },
        putAudio: function (path, b64, mime) { audio[path] = { b64: b64, mime: mime }; IDB.put('audio', audio[path], path); },
        getAudio: function (path) { if (!audio[path]) throw new Error('找不到音檔'); return audio[path]; },
        deleteAudio: function (path) { delete audio[path]; IDB.del('audio', path); },
        serverAsr: null
      });
    });
    return localReady;
  }

  function call(action, payload) {
    payload = payload || {};
    if (mode === 'local') {
      return initLocal().then(function () {
        try { return localCore.handle(action, JSON.parse(JSON.stringify(payload))); }
        catch (e) { throw e; }
      });
    }
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 45000) : null;
    return fetch(url, { method: 'POST', redirect: 'follow', signal: ctl ? ctl.signal : undefined,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: action, payload: payload }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (timer) clearTimeout(timer);
        if (!j.ok) { var e = new Error(j.error || '伺服器錯誤'); e.code = j.code; e.server = true; throw e; }
        return j.data;
      }, function (e) { if (timer) clearTimeout(timer); var x = new Error('網路連線異常'); x.network = true; throw x; });
  }

  // ---------- 待上傳佇列 ----------
  var listeners = [], syncing = false;
  function onQueue(fn) { listeners.push(fn); }
  function emit(ev) { listeners.forEach(function (f) { try { f(ev); } catch (e) {} }); }
  function queueAttempt(token, attempt) {
    var item = { attemptId: attempt.attemptId, token: token, attempt: attempt, status: 'pending', tries: 0, queuedAt: Date.now() };
    return IDB.put('outbox', item).then(function () { emit({ type: 'queued', attemptId: attempt.attemptId }); return sendOne(item); });
  }
  function sendOne(item) {
    item.status = 'uploading'; emit({ type: 'uploading', attemptId: item.attemptId });
    return call('submitAttempt', { token: item.token, attempt: item.attempt }).then(function (res) {
      return IDB.del('outbox', item.attemptId).then(function () { emit({ type: 'uploaded', attemptId: item.attemptId, result: res }); return res; });
    }, function (e) {
      item.tries++; item.status = e.network ? 'pending' : 'failed'; item.error = e.message;
      return IDB.put('outbox', item).then(function () { emit({ type: e.network ? 'offline' : 'failed', attemptId: item.attemptId, error: e.message }); throw e; });
    });
  }
  function flush() {
    if (syncing) return Promise.resolve();
    syncing = true;
    return IDB.all('outbox').then(function (items) {
      var chain = Promise.resolve();
      items.sort(function (a, b) { return a.queuedAt - b.queuedAt; }).forEach(function (it) {
        if (it.status === 'failed' && it.tries > 5) return;
        chain = chain.then(function () { return sendOne(it).catch(function () {}); });
      });
      return chain;
    }).then(function () { syncing = false; emit({ type: 'flushed' }); }, function () { syncing = false; });
  }
  function pending() { return IDB.all('outbox').then(function (x) { return x.length; }); }
  window.addEventListener('online', function () { flush(); });
  setInterval(function () { if (navigator.onLine !== false) flush(); }, 20000);

  return { mode: mode, call: call, queueAttempt: queueAttempt, flush: flush, pending: pending, onQueue: onQueue };
})();
