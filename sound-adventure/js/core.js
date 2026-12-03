/* 生字冒險谷：後臺核心邏輯
 * 同一份程式同時用於：
 *   (1) Google Apps Script 正式雲端後臺（Core.gs），資料存 Google 試算表、錄音存私人 Google 雲端硬碟
 *   (2) 本機展示版（瀏覽器 localStorage + IndexedDB），僅供單機試玩，不跨裝置
 * 所有獎勵、權限、判定都在這裡計算，前端不能自行改金幣。
 */
var Core = (function () {
  var TABLES = {
    students: ['studentId', 'nickname', 'codeHash', 'abilityLevel', 'heroId', 'petId', 'settings', 'active', 'consent', 'createdAt'],
    teachers: ['teacherId', 'name', 'passHash', 'createdAt'],
    words: ['wordId', 'char', 'zhuyin', 'accepted', 'phrase', 'bank', 'lesson', 'group', 'confirmed', 'createdAt'],
    tasks: ['taskId', 'title', 'assigned', 'words', 'mode', 'settings', 'dueAt', 'createdBy', 'active', 'createdAt'],
    sessions: ['sessionId', 'studentId', 'taskId', 'mode', 'startedAt', 'finishedAt', 'totalWords', 'completedWords', 'maxCombo', 'bossResult', 'elapsedSec', 'status'],
    attempts: ['attemptId', 'sessionId', 'studentId', 'taskId', 'wordId', 'char', 'target', 'attemptNumber', 'recognizedText', 'alternatives', 'recognizedPron', 'aiResult', 'confidence', 'engine', 'usedZhuyin', 'usedAudio', 'usedImage', 'responseMs', 'audioMs', 'audioPath', 'audioMime', 'uploadStatus', 'teacherResult', 'finalResult', 'comment', 'reviewedBy', 'reviewedAt', 'coins', 'clientAt', 'createdAt'],
    rewards: ['txId', 'studentId', 'attemptId', 'sessionId', 'wordId', 'type', 'amount', 'exp', 'idemKey', 'createdAt'],
    reviews: ['reviewId', 'attemptId', 'teacherId', 'previous', 'revised', 'comment', 'createdAt']
  };
  var JSON_FIELDS = { settings: 1, assigned: 1, words: 1, accepted: 1, alternatives: 1 };
  var DEFAULT_REWARDS = { first: 10, second: 8, third: 6, zhuyin: 5, audio: 3, streak3: 10, complete: 20 };
  var DEFAULT_STUDENT_SETTINGS = { modes: ['treasure', 'boss'], zhuyinHint: false, audioHint: true, recordMode: 'manual', readMode: 'phrase',
    strictness: 'normal', needReview: false, lowStim: false, freePractice: true, maxRecordSec: 6 };
  var TITLES = [[1, '生字初心者'], [5, '森林冒險家'], [10, '金幣勇者'], [15, '生字魔法師'], [20, '發音勇者'], [30, '識字冒險王'], [50, '傳奇生字大師']];

  function levelOf(exp) {
    var lv = Math.floor(Math.sqrt((exp || 0) / 15)) + 1;
    var title = TITLES[0][1];
    TITLES.forEach(function (t) { if (lv >= t[0]) title = t[1]; });
    var cur = Math.pow(lv - 1, 2) * 15, next = Math.pow(lv, 2) * 15;
    return { level: lv, title: title, expInLevel: exp - cur, expToNext: next - cur };
  }
  function now() { return new Date().toISOString(); }
  function uid(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function parse(row) {
    var o = {};
    for (var k in row) {
      var v = row[k];
      if (JSON_FIELDS[k] && typeof v === 'string' && v) { try { v = JSON.parse(v); } catch (e) {} }
      if (v === 'TRUE' || v === 'true') v = true; if (v === 'FALSE' || v === 'false') v = false;
      o[k] = v;
    }
    return o;
  }
  function err(msg, code) { var e = new Error(msg); e.code = code || 400; throw e; }

  /** env: { store, hash(s), sign(obj)->token, verify(token)->obj|null, putAudio(path,b64,mime), getAudio(path)->{b64,mime}, serverAsr(b64,mime,target)->{text,zhuyin}|null, judge } */
  function create(env) {
    var S = env.store;
    function all(t) { return S.all(t).map(parse); }
    function find(t, k, v) { var r = S.find(t, k, v); return r ? parse(r) : null; }
    function ins(t, row) { S.insert(t, row); return row; }
    function upd(t, k, v, patch) { S.update(t, k, v, patch); }

    // ---------- 權限 ----------
    function auth(token, role) {
      var p = token ? env.verify(token) : null;
      if (!p) err('請重新登入', 401);
      if (role && p.role !== role) err('沒有權限', 403);
      if (p.role === 'student') {
        var st = find('students', 'studentId', p.sid);
        if (!st || st.active === false) err('帳號已停用', 403);
        p.student = st;
      }
      return p;
    }

    // ---------- 金幣帳本（以交易紀錄為準） ----------
    function wallet(studentId) {
      var coins = 0, exp = 0;
      all('rewards').forEach(function (r) { if (r.studentId === studentId) { coins += Number(r.amount) || 0; exp += Number(r.exp) || 0; } });
      var lv = levelOf(exp);
      return { coins: coins, exp: exp, level: lv.level, title: lv.title, expInLevel: lv.expInLevel, expToNext: lv.expToNext };
    }
    function grant(o) {
      var exist = find('rewards', 'idemKey', o.idemKey);
      if (exist) return null; // 防重複發放
      return ins('rewards', { txId: uid('tx_'), studentId: o.studentId, attemptId: o.attemptId || '', sessionId: o.sessionId || '',
        wordId: o.wordId || '', type: o.type, amount: o.amount, exp: o.exp != null ? o.exp : Math.max(o.amount, 0),
        idemKey: o.idemKey, createdAt: now() });
    }
    function rulesOf(task) { var r = {}; var t = (task && task.settings && task.settings.rewards) || {};
      for (var k in DEFAULT_REWARDS) r[k] = t[k] != null ? Number(t[k]) : DEFAULT_REWARDS[k]; return r; }
    function wordAmount(rules, att) {
      if (att.usedAudio) return { amount: rules.audio, kind: 'audio' };
      if (att.usedZhuyin) return { amount: rules.zhuyin, kind: 'zhuyin' };
      var n = Number(att.attemptNumber) || 1;
      return { amount: n === 1 ? rules.first : n === 2 ? rules.second : rules.third, kind: n === 1 ? 'independent1' : 'independent' };
    }
    function netWordReward(sessionId, wordId) {
      var sum = 0, n = 0;
      all('rewards').forEach(function (r) { if (r.sessionId === sessionId && r.wordId === wordId && (r.type === 'word' || r.type === 'word_reverse')) { sum += Number(r.amount); n++; } });
      return { sum: sum, n: n };
    }
    /** 依本題實際最高提示程度計算；同一場同一字只發一次 */
    function rewardForAttempt(att, task) {
      var res = att.finalResult || att.aiResult;
      if (!Judge.isCorrect(res)) return [];
      var net = netWordReward(att.sessionId, att.wordId);
      if (net.sum > 0) return [];
      // 本題在同一場中使用過的提示（任一次嘗試用過就算）
      var prior = all('attempts').filter(function (a) { return a.sessionId === att.sessionId && a.wordId === att.wordId; });
      var hint = { usedAudio: att.usedAudio, usedZhuyin: att.usedZhuyin, attemptNumber: att.attemptNumber };
      prior.forEach(function (a) { if (a.usedAudio === true) hint.usedAudio = true; if (a.usedZhuyin === true) hint.usedZhuyin = true; });
      var rules = rulesOf(task), w = wordAmount(rules, hint), out = [];
      var tx = grant({ studentId: att.studentId, attemptId: att.attemptId, sessionId: att.sessionId, wordId: att.wordId,
        type: 'word', amount: w.amount, idemKey: 'w:' + att.sessionId + ':' + att.wordId + ':' + net.n });
      if (tx) out.push(tx);
      // 連續獨立（第一次、無提示）唸對三字
      if (w.kind === 'independent1') {
        var streak = currentStreak(att.sessionId);
        if (streak > 0 && streak % 3 === 0) {
          var b = grant({ studentId: att.studentId, attemptId: att.attemptId, sessionId: att.sessionId, type: 'streak3',
            amount: rules.streak3, idemKey: 'streak:' + att.sessionId + ':' + streak });
          if (b) out.push(b);
        }
      }
      return out;
    }
    function currentStreak(sessionId) {
      var tx = all('rewards').filter(function (r) { return r.sessionId === sessionId && r.type === 'word' && Number(r.amount) > 0; });
      tx.sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; });
      var atts = {}; all('attempts').forEach(function (a) { if (a.sessionId === sessionId) atts[a.attemptId] = a; });
      var s = 0;
      for (var i = tx.length - 1; i >= 0; i--) {
        var a = atts[tx[i].attemptId];
        if (a && Number(a.attemptNumber) === 1 && a.usedAudio !== true && a.usedZhuyin !== true) s++; else break;
      }
      return s;
    }

    // ---------- 公開 ----------
    var api = {};
    api.ping = function () { return { ok: true, mode: env.mode || 'cloud', time: now() }; };
    api.studentList = function () {
      return all('students').filter(function (s) { return s.active !== false; })
        .map(function (s) { return { studentId: s.studentId, nickname: s.nickname, heroId: s.heroId || 'hero1', needCode: !!s.codeHash, grade: (s.settings && s.settings.grade) || '' }; });
    };
    api.studentLogin = function (p) {
      var st = find('students', 'studentId', p.studentId);
      if (!st || st.active === false) err('找不到這位冒險者');
      // 老師沒有設定登入碼的學生：點名字就能進入
      if (st.codeHash && st.codeHash !== env.hash(String(p.code || '').trim())) err('登入碼不對，再試一次');
      return { token: env.sign({ role: 'student', sid: st.studentId, exp: Date.now() + 1000 * 3600 * 24 * 30 }), me: api.me({ __auth: { role: 'student', student: st } }) };
    };
    api.teacherLogin = function (p) {
      var t = find('teachers', 'name', String(p.name || '').trim());
      if (!t || t.passHash !== env.hash(String(p.password || ''))) err('帳號或密碼錯誤');
      return { token: env.sign({ role: 'teacher', tid: t.teacherId, name: t.name, exp: Date.now() + 1000 * 3600 * 12 }), name: t.name };
    };
    api.wordInfo = function (p) { return Judge.splitInput(p.text || '', !!p.keepDuplicates).map(Judge.suggest); };

    // ---------- 學生 ----------
    api.me = function (p) {
      var st = p.__auth.student, w = wallet(st.studentId);
      var settings = Object.assign({}, DEFAULT_STUDENT_SETTINGS, st.settings || {});
      return { studentId: st.studentId, nickname: st.nickname, heroId: st.heroId || 'hero1', petId: st.petId || 'pet_rabbit',
        abilityLevel: st.abilityLevel || 'mid', settings: settings, consent: st.consent === true, wallet: w };
    };
    api.saveLook = function (p) {
      var st = p.__auth.student, patch = {};
      if (/^hero[1-6]$/.test(p.heroId || '')) patch.heroId = p.heroId;
      if (/^pet_[a-z]+$/.test(p.petId || '')) patch.petId = p.petId;
      upd('students', 'studentId', st.studentId, patch);
      return { ok: true };
    };
    api.myTasks = function (p) {
      var sid = p.__auth.student.studentId, atts = all('attempts').filter(function (a) { return a.studentId === sid; });
      return all('tasks').filter(function (t) {
        return t.active !== false && (t.assigned === 'all' || (Array.isArray(t.assigned) && t.assigned.indexOf(sid) >= 0));
      }).map(function (t) {
        var done = {};
        atts.forEach(function (a) { if (a.taskId === t.taskId && Judge.isCorrect(a.finalResult || a.aiResult)) done[a.wordId] = 1; });
        var total = (t.words || []).length, d = Object.keys(done).length;
        return { taskId: t.taskId, title: t.title, mode: t.mode, words: t.words, settings: t.settings || {}, dueAt: t.dueAt,
          done: d, total: total, status: d >= total && total ? 'done' : d ? 'doing' : 'new' };
      }).sort(function (a, b) { return a.status === 'done' ? 1 : b.status === 'done' ? -1 : 0; });
    };
    api.startSession = function (p) {
      var st = p.__auth.student;
      var task = p.taskId ? find('tasks', 'taskId', p.taskId) : null;
      if (p.taskId && !task) err('找不到任務');
      var existing = p.sessionId ? find('sessions', 'sessionId', p.sessionId) : null;
      if (existing) return existing;
      var s = { sessionId: p.sessionId || uid('s_'), studentId: st.studentId, taskId: p.taskId || 'free', mode: p.mode || 'treasure',
        startedAt: now(), finishedAt: '', totalWords: p.totalWords || (task ? task.words.length : 0), completedWords: 0,
        maxCombo: 0, bossResult: '', elapsedSec: 0, status: 'playing' };
      ins('sessions', s);
      return s;
    };
    /** 一次唸讀＝一筆紀錄＋一個獨立音檔；以 attemptId 防重複 */
    api.submitAttempt = function (p) {
      var st = p.__auth.student, a = p.attempt || {};
      if (!a.attemptId || !/^[a-zA-Z0-9_-]{6,64}$/.test(a.attemptId)) err('attemptId 格式錯誤');
      var old = find('attempts', 'attemptId', a.attemptId);
      if (old) return { duplicate: true, attempt: old, rewards: [], wallet: wallet(st.studentId) };
      var session = find('sessions', 'sessionId', a.sessionId);
      if (!session) session = api.startSession({ __auth: p.__auth, sessionId: a.sessionId, taskId: a.taskId === 'free' ? '' : a.taskId, mode: a.mode, totalWords: Number(a.totalWords) || 0 });
      if (session.studentId !== st.studentId) err('沒有權限', 403);
      var task = session.taskId && session.taskId !== 'free' ? find('tasks', 'taskId', session.taskId) : null;
      // 以任務快照中的老師確認讀音為準（自由練習則用題庫讀音）
      var w = null;
      if (task) (task.words || []).forEach(function (x) { if (x.wordId === a.wordId) w = x; });
      if (!w) { var bw = find('words', 'wordId', a.wordId); if (bw) w = bw; }
      if (!w) w = { wordId: a.wordId, char: a.char, zhuyin: Judge.suggest(a.char).zhuyin, accepted: [] };
      var accepted = (w.accepted && w.accepted.length) ? w.accepted : [w.zhuyin];
      var settings = Object.assign({}, DEFAULT_STUDENT_SETTINGS, st.settings || {}, (task && task.settings) || {});
      // 音檔：私人儲存，路徑不含姓名
      var path = '', mime = a.audioMime || '', uploadStatus = 'none';
      if (a.audioB64) {
        path = ['recordings', 'class1', st.studentId, session.taskId, session.sessionId, a.attemptId].join('/');
        env.putAudio(path, a.audioB64, mime);
        uploadStatus = 'uploaded';
      }
      var alts = Array.isArray(a.alternatives) ? a.alternatives.slice(0, 6) : [];
      var engine = alts.length ? 'browser' : 'none', heard = '';
      if (settings.engine === 'gemini' || (!alts.length && a.audioB64)) {
        var srv = env.serverAsr ? env.serverAsr(a.audioB64, mime, w.char) : null;
        if (srv) { engine = alts.length ? 'browser+gemini' : 'gemini'; if (srv.text) alts.push({ text: srv.text, confidence: srv.confidence == null ? 0.7 : srv.confidence }); heard = srv.zhuyin || ''; }
      }
      var j = Judge.judge(w.char, accepted, alts, { strictness: settings.strictness, heardZhuyin: heard, phrase: w.phrase || '' });
      var ai = j.result;
      if (a.noise) ai = 'noise';
      // 瀏覽器辨識失敗（不是學生沒出聲）→ 交老師覆核，不判錯
      if (!alts.length && a.audioB64 && !a.silent && (a.asrError || engine === 'none')) ai = 'uncertain';
      var countBefore = all('attempts').filter(function (x) { return x.sessionId === session.sessionId && x.wordId === w.wordId; }).length;
      var rec = {
        attemptId: a.attemptId, sessionId: session.sessionId, studentId: st.studentId, taskId: session.taskId, wordId: w.wordId,
        char: w.char, target: accepted.join('/'), attemptNumber: countBefore + 1, recognizedText: j.text,
        alternatives: alts, recognizedPron: j.matchedZhuyin || heard, aiResult: ai, confidence: j.confidence,
        engine: engine, usedZhuyin: !!a.usedZhuyin, usedAudio: !!a.usedAudio, usedImage: !!a.usedImage,
        responseMs: Number(a.responseMs) || 0, audioMs: Number(a.audioMs) || 0, audioPath: path, audioMime: mime,
        uploadStatus: uploadStatus, teacherResult: '', finalResult: settings.needReview && Judge.isCorrect(ai) ? 'pending' : ai,
        comment: '', reviewedBy: '', reviewedAt: '', coins: 0, clientAt: a.clientAt || '', createdAt: now()
      };
      ins('attempts', rec);
      var rewards = rewardForAttempt(rec, task);
      var coins = rewards.reduce(function (s, r) { return s + Number(r.amount); }, 0);
      if (coins) upd('attempts', 'attemptId', rec.attemptId, { coins: coins });
      rec.coins = coins;
      // 更新場次進度
      var done = {};
      all('attempts').forEach(function (x) { if (x.sessionId === session.sessionId && Judge.isCorrect(x.finalResult || x.aiResult)) done[x.wordId] = 1; });
      upd('sessions', 'sessionId', session.sessionId, { completedWords: Object.keys(done).length });
      return { attempt: rec, rewards: rewards, wallet: wallet(st.studentId) };
    };
    api.finishSession = function (p) {
      var st = p.__auth.student, s = find('sessions', 'sessionId', p.sessionId);
      if (!s || s.studentId !== st.studentId) err('找不到場次');
      var task = s.taskId && s.taskId !== 'free' ? find('tasks', 'taskId', s.taskId) : null;
      var patch = { finishedAt: now(), status: 'finished', maxCombo: Math.max(Number(s.maxCombo) || 0, Number(p.maxCombo) || 0),
        bossResult: p.bossResult || s.bossResult || '', elapsedSec: Number(p.elapsedSec) || 0 };
      upd('sessions', 'sessionId', s.sessionId, patch);
      var out = [];
      var done = {}; all('attempts').forEach(function (x) { if (x.sessionId === s.sessionId && Judge.isCorrect(x.finalResult || x.aiResult)) done[x.wordId] = 1; });
      var total = Number(s.totalWords) || 0;
      if (total && Object.keys(done).length >= total) {
        var tx = grant({ studentId: st.studentId, sessionId: s.sessionId, type: 'complete', amount: rulesOf(task).complete, idemKey: 'complete:' + s.sessionId });
        if (tx) out.push(tx);
      }
      if (p.bossResult === 'win') {
        var bx = grant({ studentId: st.studentId, sessionId: s.sessionId, type: 'boss', amount: 15, idemKey: 'boss:' + s.sessionId });
        if (bx) out.push(bx);
      }
      return { rewards: out, wallet: wallet(st.studentId), completed: Object.keys(done).length, total: total };
    };
    api.freeWords = function (p) {
      var st = p.__auth.student;
      if ((Object.assign({}, DEFAULT_STUDENT_SETTINGS, st.settings || {})).freePractice === false) err('老師還沒開放自由練習');
      return all('words').filter(function (w) { return w.confirmed === true; })
        .map(function (w) { return { wordId: w.wordId, char: w.char, zhuyin: w.zhuyin, accepted: w.accepted, phrase: w.phrase, bank: w.bank, lesson: w.lesson, group: w.group }; });
    };
    api.myWords = function (p) {
      var sid = p.__auth.student.studentId, m = {};
      all('attempts').forEach(function (a) {
        if (a.studentId !== sid) return;
        var x = m[a.char] || (m[a.char] = { char: a.char, independent: 0, prompted: 0, wrong: 0, pending: 0, sessions: {}, last: '', lastAt: '' });
        var r = a.finalResult || a.aiResult;
        if (Judge.isCorrect(r)) { if (a.usedAudio || a.usedZhuyin) x.prompted++; else { x.independent++; x.sessions[a.sessionId] = 1; } }
        else if (r === 'wrong' || r === 'retry') x.wrong++; else x.pending++;
        if (a.createdAt > x.lastAt) { x.lastAt = a.createdAt; x.last = r; }
      });
      return Object.keys(m).map(function (k) { var x = m[k]; x.distinctSessions = Object.keys(x.sessions).length; delete x.sessions;
        x.mastery = x.distinctSessions >= 3 ? '已精熟' : x.independent ? '可獨立唸讀' : x.prompted ? '需要提示' : x.pending ? '待老師確認' : '練習中'; return x; });
    };

    // ---------- 老師 ----------
    api.listStudents = function () {
      return all('students').map(function (s) { s.needCode = !!s.codeHash; delete s.codeHash; s.wallet = wallet(s.studentId); return s; });
    };
    api.saveStudent = function (p) {
      var s = p.student || {};
      if (!s.nickname) err('請輸入冒險者代號');
      var row = { nickname: String(s.nickname).slice(0, 20), abilityLevel: s.abilityLevel || 'mid', heroId: s.heroId || 'hero1',
        petId: s.petId || 'pet_rabbit', settings: JSON.stringify(Object.assign({}, DEFAULT_STUDENT_SETTINGS, s.settings || {})),
        active: s.active !== false, consent: !!s.consent };
      var isNew = !(s.studentId && find('students', 'studentId', s.studentId));
      if (isNew) row.codeHash = '';
      if (s.code) row.codeHash = env.hash(String(s.code).trim());
      if (s.noCode) row.codeHash = '';
      if (s.studentId && find('students', 'studentId', s.studentId)) { upd('students', 'studentId', s.studentId, row); return { studentId: s.studentId }; }
      row.studentId = uid('st_'); row.createdAt = now();
      ins('students', row); return { studentId: row.studentId };
    };
    api.listWords = function () { return all('words'); };
    api.saveWords = function (p) {
      var out = [];
      (p.words || []).forEach(function (w) {
        if (!w.char || w.char.length !== 1) return;
        var acc = Array.isArray(w.accepted) && w.accepted.length ? w.accepted : [w.zhuyin];
        var row = { char: w.char, zhuyin: w.zhuyin || '', accepted: JSON.stringify(acc), phrase: w.phrase || '', bank: w.bank || '自訂',
          lesson: w.lesson || '', group: w.group || '', confirmed: !!w.confirmed };
        if (w.wordId && find('words', 'wordId', w.wordId)) { upd('words', 'wordId', w.wordId, row); out.push(w.wordId); }
        else { row.wordId = uid('w_'); row.createdAt = now(); ins('words', row); out.push(row.wordId); }
      });
      return { saved: out.length, ids: out };
    };
    api.deleteWord = function (p) { S.remove('words', 'wordId', p.wordId); return { ok: true }; };
    api.listTasks = function () { return all('tasks'); };
    api.saveTask = function (p) {
      var t = p.task || {};
      if (!t.title) err('請輸入任務名稱');
      var bank = {}; all('words').forEach(function (w) { bank[w.wordId] = w; });
      var snap = (t.wordIds || []).map(function (id) { var w = bank[id]; return w ? { wordId: w.wordId, char: w.char, zhuyin: w.zhuyin, accepted: w.accepted, phrase: w.phrase } : null; })
        .filter(Boolean);
      if (!snap.length) err('請至少選一個生字');
      var unconfirmed = snap.filter(function (w) { return !bank[w.wordId].confirmed; }).map(function (w) { return w.char; });
      if (unconfirmed.length && !t.ignoreUnconfirmed) err('以下生字讀音尚未確認：' + unconfirmed.join('、'));
      var row = { taskId: uid('t_'), title: t.title, assigned: JSON.stringify(t.assigned || 'all'), words: JSON.stringify(snap),
        mode: t.mode || 'treasure', settings: JSON.stringify(t.settings || {}), dueAt: t.dueAt || '', createdBy: p.__auth.tid,
        active: true, createdAt: now() };
      ins('tasks', row); return { taskId: row.taskId };
    };
    api.archiveTask = function (p) { upd('tasks', 'taskId', p.taskId, { active: !!p.active }); return { ok: true }; };
    api.progress = function () {
      var students = all('students'), tasks = all('tasks').filter(function (t) { return t.active !== false; });
      var atts = all('attempts'), sess = all('sessions'), out = [];
      students.forEach(function (s) {
        tasks.forEach(function (t) {
          if (!(t.assigned === 'all' || (Array.isArray(t.assigned) && t.assigned.indexOf(s.studentId) >= 0))) return;
          var mine = atts.filter(function (a) { return a.studentId === s.studentId && a.taskId === t.taskId; });
          var per = {};
          mine.forEach(function (a) {
            var x = per[a.wordId] || (per[a.wordId] = { ind: false, prm: false, wrong: false, pend: false });
            var r = a.finalResult || a.aiResult;
            if (Judge.isCorrect(r)) { if (a.usedAudio || a.usedZhuyin) x.prm = true; else x.ind = true; }
            else if (r === 'wrong' || r === 'retry') x.wrong = true; else x.pend = true;
          });
          var c = { ind: 0, prm: 0, wrong: 0, pend: 0 };
          Object.keys(per).forEach(function (k) { var x = per[k]; if (x.ind) c.ind++; else if (x.prm) c.prm++; else if (x.pend) c.pend++; else if (x.wrong) c.wrong++; });
          var total = (t.words || []).length, done = c.ind + c.prm;
          var ss = sess.filter(function (x) { return x.studentId === s.studentId && x.taskId === t.taskId; });
          var last = mine.reduce(function (m, a) { return a.createdAt > m ? a.createdAt : m; }, '');
          var overdue = t.dueAt && new Date(t.dueAt) < new Date() && done < total;
          var needReview = mine.filter(function (a) { return !a.teacherResult && (a.aiResult === 'uncertain' || a.finalResult === 'pending' || a.aiResult === 'no_speech' || a.aiResult === 'noise'); }).length;
          out.push({ studentId: s.studentId, nickname: s.nickname, abilityLevel: s.abilityLevel, taskId: t.taskId, title: t.title,
            mode: t.mode, total: total, done: done, independent: c.ind, prompted: c.prm, wrong: c.wrong, pending: c.pend,
            recordings: mine.filter(function (a) { return a.audioPath; }).length, attempts: mine.length, needReview: needReview,
            maxCombo: ss.reduce(function (m, x) { return Math.max(m, Number(x.maxCombo) || 0); }, 0),
            boss: ss.some(function (x) { return x.bossResult === 'win'; }) ? '已擊敗' : ss.some(function (x) { return x.bossResult; }) ? '挑戰中' : '',
            coins: atts.filter(function (a) { return a.studentId === s.studentId && a.taskId === t.taskId; }).reduce(function (m, a) { return m + (Number(a.coins) || 0); }, 0),
            lastAt: last, status: !mine.length ? (overdue ? '逾期未完成' : '未開始') : done >= total ? (needReview ? '待老師覆核' : '已完成') : overdue ? '逾期未完成' : needReview ? '待老師覆核' : '進行中' });
        });
      });
      return out;
    };
    api.listAttempts = function (p) {
      var f = p.filter || {}, studs = {};
      all('students').forEach(function (s) { studs[s.studentId] = s; });
      var tasks = {}; all('tasks').forEach(function (t) { tasks[t.taskId] = t; });
      return all('attempts').filter(function (a) {
        if (f.studentId && a.studentId !== f.studentId) return false;
        if (f.taskId && a.taskId !== f.taskId) return false;
        if (f.char && a.char !== f.char) return false;
        if (f.result && (a.finalResult || a.aiResult) !== f.result && a.aiResult !== f.result) return false;
        if (f.unreviewed && a.teacherResult) return false;
        if (f.hint === 'yes' && !(a.usedAudio || a.usedZhuyin)) return false;
        if (f.hint === 'no' && (a.usedAudio || a.usedZhuyin)) return false;
        if (f.first && Number(a.attemptNumber) !== 1) return false;
        if (f.from && a.createdAt < f.from) return false;
        if (f.to && a.createdAt > f.to + 'T99') return false;
        return true;
      }).map(function (a) { a.nickname = (studs[a.studentId] || {}).nickname || a.studentId; a.taskTitle = (tasks[a.taskId] || {}).title || '自由練習';
        a.mode = (tasks[a.taskId] || {}).mode || ''; return a; })
        .sort(function (x, y) { return x.createdAt < y.createdAt ? 1 : -1; });
    };
    api.getAudio = function (p) {
      var a = find('attempts', 'attemptId', p.attemptId);
      if (!a || !a.audioPath) err('沒有錄音');
      if (p.__auth.role === 'student' && a.studentId !== p.__auth.student.studentId) err('沒有權限', 403);
      var r = env.getAudio(a.audioPath);
      return { b64: r.b64, mime: a.audioMime || r.mime };
    };
    /** 刪除單筆錄音（保留作答紀錄，只移除音檔） */
    api.deleteAudio = function (p) {
      var ids = p.attemptIds || [p.attemptId], n = 0;
      ids.forEach(function (id) {
        var a = find('attempts', 'attemptId', id);
        if (!a || !a.audioPath) return;
        try { env.deleteAudio(a.audioPath); } catch (e) {}
        upd('attempts', 'attemptId', id, { audioPath: '', uploadStatus: 'deleted' }); n++;
      });
      return { deleted: n };
    };
    /** 刪除超過保存期限的錄音 */
    api.purgeOldAudio = function (p) {
      var days = Number(p.days) || 0; if (days < 1) err('保存天數不正確');
      var cut = new Date(Date.now() - days * 864e5).toISOString();
      var ids = all('attempts').filter(function (a) { return a.audioPath && a.createdAt < cut; }).map(function (a) { return a.attemptId; });
      return api.deleteAudio({ attemptIds: ids });
    };
    /** 人工覆核：保留 AI 原判、存老師判定、更新最終結果、依規則補發或修正金幣 */
    api.review = function (p) {
      var a = find('attempts', 'attemptId', p.attemptId);
      if (!a) err('找不到錄音');
      var ok = ['correct', 'wrong', 'acceptable', 'retry', 'unsure'];
      if (ok.indexOf(p.result) < 0) err('評閱結果不正確');
      var prev = a.finalResult || a.aiResult;
      var final = p.result === 'unsure' ? 'pending' : p.result;
      upd('attempts', 'attemptId', a.attemptId, { teacherResult: p.result, finalResult: final, comment: p.comment || '',
        reviewedBy: p.__auth.name || p.__auth.tid, reviewedAt: now() });
      ins('reviews', { reviewId: uid('rv_'), attemptId: a.attemptId, teacherId: p.__auth.tid, previous: prev, revised: final,
        comment: p.comment || '', createdAt: now() });
      a.finalResult = final;
      var task = a.taskId && a.taskId !== 'free' ? find('tasks', 'taskId', a.taskId) : null;
      var changes = [];
      if (Judge.isCorrect(final)) changes = rewardForAttempt(a, task);
      else {
        // 改判為不正確：若此筆曾發放獎勵且其他嘗試不支持，沖銷
        var net = netWordReward(a.sessionId, a.wordId);
        var fromThis = all('rewards').some(function (r) { return r.attemptId === a.attemptId && r.type === 'word' && Number(r.amount) > 0; });
        var otherOk = all('attempts').some(function (x) { return x.sessionId === a.sessionId && x.wordId === a.wordId && x.attemptId !== a.attemptId && Judge.isCorrect(x.finalResult || x.aiResult); });
        if (fromThis && net.sum > 0 && !otherOk) {
          var tx = grant({ studentId: a.studentId, attemptId: a.attemptId, sessionId: a.sessionId, wordId: a.wordId, type: 'word_reverse',
            amount: -net.sum, exp: -net.sum, idemKey: 'w:' + a.sessionId + ':' + a.wordId + ':' + net.n });
          if (tx) changes.push(tx);
        }
      }
      var coins = all('rewards').filter(function (r) { return r.attemptId === a.attemptId; }).reduce(function (m, r) { return m + Number(r.amount); }, 0);
      upd('attempts', 'attemptId', a.attemptId, { coins: coins });
      return { ok: true, rewardChanges: changes, wallet: wallet(a.studentId) };
    };
    api.overview = function () {
      var students = all('students'), atts = all('attempts'), today = now().slice(0, 10);
      var weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
      var first = atts.filter(function (a) { return Number(a.attemptNumber) === 1; });
      var firstOk = first.filter(function (a) { return Judge.isCorrect(a.finalResult || a.aiResult) && !a.usedAudio && !a.usedZhuyin; });
      var wrongBy = {};
      atts.forEach(function (a) { var r = a.finalResult || a.aiResult; if (r === 'wrong' || r === 'retry') wrongBy[a.char] = (wrongBy[a.char] || 0) + 1; });
      return {
        students: students.length,
        todayActive: Object.keys(atts.reduce(function (m, a) { if (a.createdAt.slice(0, 10) === today) m[a.studentId] = 1; return m; }, {})).length,
        weekAttempts: atts.filter(function (a) { return a.createdAt >= weekAgo; }).length,
        toReview: atts.filter(function (a) { return !a.teacherResult && a.audioPath; }).length,
        uncertain: atts.filter(function (a) { return a.aiResult === 'uncertain' || a.aiResult === 'no_speech' || a.aiResult === 'noise'; }).length,
        totalAttempts: atts.length,
        firstIndependent: { num: firstOk.length, den: first.length },
        commonWrong: Object.keys(wrongBy).map(function (k) { return { char: k, n: wrongBy[k] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 10)
      };
    };

    var ROLE = { ping: 0, studentList: 0, studentLogin: 0, teacherLogin: 0, wordInfo: 0,
      me: 'student', saveLook: 'student', myTasks: 'student', startSession: 'student', submitAttempt: 'student', finishSession: 'student', myWords: 'student', freeWords: 'student',
      getAudio: 'any', listStudents: 'teacher', saveStudent: 'teacher', listWords: 'teacher', saveWords: 'teacher', deleteWord: 'teacher',
      listTasks: 'teacher', saveTask: 'teacher', archiveTask: 'teacher', progress: 'teacher', listAttempts: 'teacher', review: 'teacher', overview: 'teacher', deleteAudio: 'teacher', purgeOldAudio: 'teacher' };
    function handle(action, p) {
      p = p || {};
      if (!(action in ROLE)) err('未知的動作');
      var r = ROLE[action];
      if (r) p.__auth = auth(p.token, r === 'any' ? null : r);
      return api[action](p);
    }
    return { handle: handle, TABLES: TABLES, levelOf: levelOf, uid: uid };
  }
  /** 測試題庫與虛構測試帳號 */
  var SEED_WORDS = [
    ['第九課', '', '訪', 'ㄈㄤˇ', '訪問'], ['第九課', '', '購', 'ㄍㄡˋ', '購買'], ['第九課', '', '協', 'ㄒㄧㄝˊ', '協助'], ['第九課', '', '挖', 'ㄨㄚ', '挖土'], ['第九課', '', '夠', 'ㄍㄡˋ', '足夠'],
    ['第八課', 'A', '撲', 'ㄆㄨ', '撲滿'], ['第八課', 'A', '螺', 'ㄌㄨㄛˊ', '螺絲'], ['第八課', 'A', '葵', 'ㄎㄨㄟˊ', '向日葵'], ['第八課', 'A', '蓋', 'ㄍㄞˋ', '蓋子'], ['第八課', 'A', '椒', 'ㄐㄧㄠ', '辣椒'],
    ['第八課', 'A', '鄉', 'ㄒㄧㄤ', '家鄉'], ['第八課', 'A', '旋', 'ㄒㄩㄢˊ', '旋轉'], ['第八課', 'A', '律', 'ㄌㄩˋ', '規律'], ['第八課', 'A', '麥', 'ㄇㄞˋ', '小麥'], ['第八課', 'A', '筋', 'ㄐㄧㄣ', '筋骨'],
    ['第八課', 'B', '鮭', 'ㄍㄨㄟ', '鮭魚'], ['第八課', 'B', '稠', 'ㄔㄡˊ', '濃稠'], ['第八課', 'B', '硬', 'ㄧㄥˋ', '硬幣'], ['第八課', 'B', '扁', 'ㄅㄧㄢˇ', '扁平'], ['第八課', 'B', '抗', 'ㄎㄤˋ', '抵抗'],
    ['基礎字', '', '虫', 'ㄔㄨㄥˊ', '毛毛虫'], ['基礎字', '', '羽', 'ㄩˇ', '羽毛'], ['基礎字', '', '魚', 'ㄩˊ', '小魚'], ['基礎字', '', '貝', 'ㄅㄟˋ', '貝殼']
  ];
  function seed(store, hash) {
    if (store.all('teachers').length) return false;
    var t = now();
    store.insert('teachers', { teacherId: 'tc_1', name: '老師', passHash: hash('teacher123'), createdAt: t });
    var ids = {};
    SEED_WORDS.forEach(function (w, i) {
      var id = 'w_seed' + i;
      var key = w[0] === '第八課' && (w[2] === '鄉' || w[2] === '旋' || w[2] === '律' || w[2] === '麥' || w[2] === '筋') && w[1] === 'A' ? w[2] : null;
      ids[w[0] + w[1] + w[2]] = id;
      // 第八課 A/B 共用字只存一次，B 組另行在任務中引用
      store.insert('words', { wordId: id, char: w[2], zhuyin: w[3], accepted: JSON.stringify([w[3]]), phrase: w[4], bank: w[0],
        lesson: w[0], group: w[1] || (key ? 'A' : ''), confirmed: w[2] !== '虫', createdAt: t });
    });
    [['st_demo1', '小勇', 'low', 'hero1', '1111'], ['st_demo2', '小星', 'mid', 'hero2', '2222'], ['st_demo3', '阿翔', 'high', 'hero3', '3333'], ['st_tester', '測試者', 'mid', 'hero6', '0000']]
      .forEach(function (s) {
        var st = Object.assign({}, DEFAULT_STUDENT_SETTINGS);
        if (s[2] === 'high') { st.recordMode = 'auto'; st.zhuyinHint = false; st.audioHint = false; }
        if (s[2] === 'low') { st.modes = ['treasure']; st.lowStim = false; }
        store.insert('students', { studentId: s[0], nickname: s[1], codeHash: hash(s[4]), abilityLevel: s[2], heroId: s[3], petId: 'pet_rabbit',
          settings: JSON.stringify(st), active: true, consent: true, createdAt: t });
      });
    var lesson9 = SEED_WORDS.map(function (w, i) { return w[0] === '第九課' ? { wordId: 'w_seed' + i, char: w[2], zhuyin: w[3], accepted: [w[3]], phrase: w[4] } : null; }).filter(Boolean);
    var l8a = SEED_WORDS.map(function (w, i) { return w[0] === '第八課' && w[1] === 'A' ? { wordId: 'w_seed' + i, char: w[2], zhuyin: w[3], accepted: [w[3]], phrase: w[4] } : null; }).filter(Boolean);
    store.insert('tasks', { taskId: 't_demo9', title: '第九課 生字尋寶', assigned: JSON.stringify('all'), words: JSON.stringify(lesson9), mode: 'treasure',
      settings: JSON.stringify({}), dueAt: '', createdBy: 'tc_1', active: true, createdAt: t });
    store.insert('tasks', { taskId: 't_demo8a', title: '第八課 A 組 魔王討伐', assigned: JSON.stringify(['st_demo3', 'st_tester']), words: JSON.stringify(l8a), mode: 'boss',
      settings: JSON.stringify({ timeLimit: 90 }), dueAt: '', createdBy: 'tc_1', active: true, createdAt: t });
    return true;
  }
  return { create: create, seed: seed, TABLES: TABLES, levelOf: levelOf, uid: uid, DEFAULT_STUDENT_SETTINGS: DEFAULT_STUDENT_SETTINGS };
})();
if (typeof module !== 'undefined') module.exports = Core;
