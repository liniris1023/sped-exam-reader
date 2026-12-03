/* 生字冒險谷：老師端（冒險公會管理中心） */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var T = { token: sessionStorage.getItem('sv-ttoken') || '', name: sessionStorage.getItem('sv-tname') || '', view: 'overview', cache: {} };
  var L = Judge.LABEL;
  var REVIEW = [['correct', '正確', 'ok', '1'], ['wrong', '錯誤', 'bad', '2'], ['acceptable', '構音可接受', 'blue', '3'], ['retry', '需再練習', 'warn', '4'], ['unsure', '無法確認', 'alt', '5']];
  var LEVEL = { low: '低組', mid: '中組', high: '高組' };
  var MODE = { treasure: '金幣尋寶', boss: '魔王討伐' };

  function call(a, p) { p = p || {}; p.token = T.token; return API.call(a, p).catch(function (e) { if (e.code === 401) logout(); throw e; }); }
  function toast(m) { var t = document.createElement('div'); t.className = 'toastT'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }
  function fail(e) { toast('⚠️ ' + (e && e.message || e)); }
  function dlg(html) { $('#dlgBody').innerHTML = html; $('#dlg').classList.add('on'); }
  function closeDlg() { $('#dlg').classList.remove('on'); }
  $('#dlgX').onclick = closeDlg;
  function fmt(t) { if (!t) return ''; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function chip(r) { return r ? '<span class="chip r-' + esc(r) + '">' + esc(L[r] || r) + '</span>' : ''; }
  function pct(n, d) { return d ? Math.round(n / d * 100) + '%（' + n + '/' + d + '）' : '—'; }

  $('#tMode').textContent = API.mode === 'cloud' ? '☁️ 正式雲端版' : '🖥️ 本機展示版：只會看到「這台裝置」上的學生紀錄。測試帳號：老師／teacher123';
  // ---------- 登入 ----------
  $('#tLogin').onclick = function () {
    API.call('teacherLogin', { name: $('#tName').value, password: $('#tPass').value }).then(function (r) {
      T.token = r.token; T.name = r.name; sessionStorage.setItem('sv-ttoken', r.token); sessionStorage.setItem('sv-tname', r.name); enter();
    }).catch(function (e) { $('#tErr').textContent = e.message; });
  };
  $('#tPass').onkeydown = function (e) { if (e.key === 'Enter') $('#tLogin').click(); };
  function logout() { T.token = ''; sessionStorage.removeItem('sv-ttoken'); $('#app').classList.add('hidden'); $('#loginT').classList.remove('hidden'); }
  $('#tOut').onclick = logout;
  function enter() {
    $('#loginT').classList.add('hidden'); $('#app').classList.remove('hidden');
    $('#tFoot').innerHTML = '登入：' + esc(T.name) + '<br>' + (API.mode === 'cloud' ? '☁️ 雲端版' : '🖥️ 本機展示版');
    go(T.view);
  }
  $$('nav button[data-v]').forEach(function (b) { b.onclick = function () { go(b.dataset.v); }; });
  function go(v) {
    T.view = v; $$('nav button[data-v]').forEach(function (b) { b.classList.toggle('on', b.dataset.v === v); });
    stopPlay();
    var f = VIEWS[v]; $('#main').innerHTML = '<p>載入中…</p>'; f().catch(fail);
    refreshBadge();
  }
  function refreshBadge() { call('overview').then(function (o) { var n = $('#nRev'); n.textContent = o.toReview; n.classList.toggle('hidden', !o.toReview); }).catch(function () {}); }

  // ---------- 錄音播放 ----------
  var player = $('#player'), audioCache = {}, playing = null, queue = [], rate = 1;
  function loadAudio(id) {
    if (audioCache[id]) return Promise.resolve(audioCache[id]);
    return call('getAudio', { attemptId: id }).then(function (r) {
      var bin = atob(r.b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: (r.mime || 'audio/webm').split(';')[0] }));
      audioCache[id] = url; return url;
    });
  }
  function play(id, btn) {
    if (playing === id && !player.paused) { stopPlay(); return Promise.resolve(); }
    stopPlay(); playing = id; if (btn) btn.classList.add('on');
    return loadAudio(id).then(function (url) {
      player.src = url; player.playbackRate = rate;
      return new Promise(function (res) {
        player.onended = function () { if (btn) btn.classList.remove('on'); playing = null; res(); };
        player.onerror = function () { if (btn) btn.classList.remove('on'); toast('這個裝置無法播放此音檔格式，請按下載'); playing = null; res(); };
        player.play().catch(function () { res(); });
      });
    }).catch(function (e) { if (btn) btn.classList.remove('on'); fail(e); });
  }
  function stopPlay() { queue = []; try { player.pause(); } catch (e) {} playing = null; $$('.play.on').forEach(function (b) { b.classList.remove('on'); }); }
  function playAll(ids) {
    stopPlay(); queue = ids.slice();
    (function next() { if (!queue.length) return; var id = queue.shift(); var b = $('.play[data-id="' + id + '"]'); if (b) b.scrollIntoView({ block: 'nearest' }); play(id, b).then(function () { if (queue.length) setTimeout(next, 400); }); })();
  }
  function download(id, a) {
    loadAudio(id).then(function (url) {
      var x = document.createElement('a'); x.href = url; x.download = (a.nickname || a.studentId) + '_' + a.char + '_第' + a.attemptNumber + '次_' + a.attemptId + (/mp4|m4a/.test(a.audioMime) ? '.m4a' : '.webm'); x.click();
    }).catch(fail);
  }

  function lessonKeySort(keys) {
    var N = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    function num(k) {
      var m = /第([一二三四五六七八九十]+)課/.exec(k); if (!m) return 999;
      var t = m[1], v = 0;
      if (t.length === 1) v = N[t]; else if (t[0] === '十') v = 10 + (N[t[1]] || 0); else v = N[t[0]] * 10 + (N[t[2]] || 0);
      return v;
    }
    var ZYO = 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ', ZG = ['聲母一', '聲母二', '聲母三', '介音韻母一', '韻母二'];
    function grp(k) { return /^五上|^四上|^六上|^三上/.test(k) ? 0 : /^注音/.test(k) ? 1 : /^二拼/.test(k) ? 2 : /^三拼/.test(k) ? 3 : /基礎字/.test(k) ? 4 : 5; }
    function zn(k) { var m = /・(.+)$/.exec(k); if (!m) return 99; var i = ZG.indexOf(m[1]); return i >= 0 ? i : ZYO.indexOf(m[1]); }
    return keys.sort(function (a, b) { return grp(a) - grp(b) || num(a) - num(b) || zn(a) - zn(b) || (a < b ? -1 : a > b ? 1 : 0); });
  }
  var VIEWS = {};
  // ---------- 班級總覽 ----------
  VIEWS.overview = function () {
    return Promise.all([call('overview'), call('progress')]).then(function (r) {
      var o = r[0], p = r[1];
      var st = {}; p.forEach(function (x) { st[x.status] = (st[x.status] || 0) + 1; });
      $('#main').innerHTML = '<h1>📊 班級總覽</h1><div class="box" id="asrBox"><h3>🤖 AI 語音辨識（Gemini）</h3><p class="muted">讀取中…</p></div><div class="cards">' +
        kpi('學生人數', o.students) + kpi('今日練習人數', o.todayActive) + kpi('本週唸讀次數', o.weekAttempts) + kpi('待評閱錄音', o.toReview) +
        kpi('首次獨立正確率', pct(o.firstIndependent.num, o.firstIndependent.den), '分母＝每個字的第一次唸讀') +
        kpi('AI 無法辨識比例', pct(o.uncertain, o.totalAttempts), '含無法確認、沒收到聲音') +
        kpi('已完成任務', st['已完成'] || 0, '人次') + kpi('進行中／未開始', (st['進行中'] || 0) + '／' + (st['未開始'] || 0), '人次') +
        '</div><div class="box"><h3>常錯生字（AI 或老師判定錯誤的次數）</h3>' +
        (o.commonWrong.length ? o.commonWrong.map(function (x) { return '<span class="ch" style="margin-right:14px">' + esc(x.char) + '<small class="muted">×' + x.n + '</small></span>'; }).join('') : '<span class="muted">目前沒有</span>') +
        '</div><div class="box"><h3>各學生闖關進度</h3>' + progressTable(p) + '</div>';
      bindProgress(); asrBox();
    });
  };
  // 後臺 AI 語音辨識：平板瀏覽器聽不到或聽錯時，由 Gemini 再聽一次錄音（準確很多，約 2～4 秒）
  function asrBox() {
    var box = $('#asrBox'); if (!box) return;
    if (API.mode !== 'cloud') { box.innerHTML = '<h3>🤖 AI 語音辨識（Gemini）</h3><p class="muted">本機展示版不能使用，部署雲端後臺後才可以開啟。</p>'; return; }
    call('asrStatus').then(function (st) {
      box.innerHTML = '<h3>🤖 AI 語音辨識（Gemini）：' + (st.enabled ? '<span style="color:#2e8b3d">✅ 已開啟</span>' + (st.model ? ' <small class="muted">' + esc(st.model) + '</small>' : '') : '<span style="color:#c0392b">⚠️ 尚未開啟</span>') + '</h3>' +
        '<p style="margin:4px 0">開啟後，平板瀏覽器沒聽到或聽錯時，會把錄音交給 Gemini 再聽一次，辨識小朋友的聲音準確很多。</p>' +
        (st.enabled ? '' : '<ol style="margin:4px 0 8px 18px;line-height:1.7"><li>用老師自己的 Google 帳號開啟 <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a></li><li>按「Create API key／建立 API 金鑰」，複製那一長串金鑰</li><li>貼到下面的框，按「儲存並測試」</li></ol>') +
        '<div class="bar"><input id="asrKey" type="password" placeholder="' + (st.enabled ? '要更換金鑰再貼上；清空後儲存＝關閉' : '貼上 Gemini API 金鑰') + '" style="flex:1;min-width:260px"><button class="b" id="asrSave">儲存並測試</button></div><p class="muted" id="asrMsg">金鑰只存在你自己的 Apps Script 後臺（指令碼屬性），不會出現在網站上。</p>';
      $('#asrSave').onclick = function () {
        var k = $('#asrKey').value.trim(), m = $('#asrMsg');
        if (!k && !st.enabled) { m.textContent = '請先貼上金鑰'; return; }
        m.textContent = '測試中…'; this.disabled = true;
        call('setAsrKey', { key: k }).then(function (r) { m.textContent = r.enabled ? '✅ 已開啟（' + (r.model || '') + '）' : '已關閉'; setTimeout(asrBox, 1200); },
          function (e) { m.textContent = '❌ ' + e.message; $('#asrSave').disabled = false; });
      };
    }).catch(function (e) { box.innerHTML = '<h3>🤖 AI 語音辨識</h3><p class="muted">無法讀取：' + esc(e.message) + '</p>'; });
  }
  function kpi(t, v, s) { return '<div class="kpi"><small>' + t + '</small><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>'; }
  function progressTable(p) {
    if (!p.length) return '<p class="muted">還沒有派送任務。</p>';
    return '<div class="tw"><table><tr><th>學生</th><th>組別</th><th>任務</th><th>模式</th><th>完成</th><th>獨立唸對</th><th>提示後唸對</th><th>唸錯</th><th>待確認</th><th>錄音</th><th>待覆核</th><th>金幣</th><th>魔王</th><th>最高連擊</th><th>最近練習</th><th>狀態</th></tr>' +
      p.map(function (x) {
        return '<tr data-sid="' + esc(x.studentId) + '" data-tid="' + esc(x.taskId) + '" style="cursor:pointer"><td><b>' + esc(x.nickname) + '</b></td><td>' + (LEVEL[x.abilityLevel] || '') + '</td><td>' + esc(x.title) + '</td><td>' + (MODE[x.mode] || '') + '</td>' +
          '<td>' + x.done + '/' + x.total + '<div class="pbar"><i style="width:' + Math.round(x.done / Math.max(1, x.total) * 100) + '%"></i></div></td><td>' + x.independent + '</td><td>' + x.prompted + '</td><td>' + x.wrong + '</td><td>' + x.pending + '</td>' +
          '<td>' + x.recordings + '</td><td>' + x.needReview + '</td><td>' + x.coins + '</td><td>' + esc(x.boss) + '</td><td>' + x.maxCombo + '</td><td>' + fmt(x.lastAt) + '</td><td><span class="chip s-' + esc(x.status) + '">' + esc(x.status) + '</span></td></tr>';
      }).join('') + '</table></div><p class="muted">點一列可看該生這個任務的每一筆唸讀與錄音。字數以「字」計：同一字唸了很多次只算一次；獨立＝沒有用注音或示範提示。</p>';
  }
  function bindProgress() {
    $$('tr[data-sid]').forEach(function (tr) { tr.onclick = function () { T.filter = { studentId: tr.dataset.sid, taskId: tr.dataset.tid }; go('records'); }; });
  }
  // ---------- 闖關進度 ----------
  VIEWS.progress = function () {
    return call('progress').then(function (p) {
      $('#main').innerHTML = '<h1>🧭 學生闖關進度</h1><div class="bar"><button class="b alt" id="pRef">🔄 重新整理</button><label class="muted"><input type="checkbox" id="pAuto" checked> 每 30 秒自動更新（看學生在家／在校的即時紀錄）</label><button class="b alt" id="pCsv">⬇️ 匯出 CSV</button></div>' + progressTable(p);
      bindProgress();
      $('#pRef').onclick = function () { go('progress'); };
      $('#pCsv').onclick = function () { csv('闖關進度.csv', p, ['nickname', 'title', 'mode', 'done', 'total', 'independent', 'prompted', 'wrong', 'pending', 'recordings', 'needReview', 'coins', 'boss', 'maxCombo', 'lastAt', 'status']); };
      clearInterval(T.auto);
      T.auto = setInterval(function () { if (T.view === 'progress' && $('#pAuto') && $('#pAuto').checked) call('progress').then(function (q) { var tw = $('.tw'); if (tw) { tw.outerHTML = progressTable(q).replace(/<p class="muted">[\s\S]*$/, ''); bindProgress(); } }); }, 30000);
    });
  };
  function csv(name, rows, cols) {
    var lines = [cols.join(',')].concat(rows.map(function (r) { return cols.map(function (c) { var v = r[c]; if (typeof v === 'object') v = JSON.stringify(v); return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(','); }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })); a.download = name; a.click();
  }

  // ---------- 錄音評閱中心 ----------
  VIEWS.records = function () {
    return Promise.all([call('listStudents'), call('listTasks')]).then(function (r) {
      var studs = r[0], tasks = r[1], f = T.filter || { unreviewed: false };
      $('#main').innerHTML = '<h1>🎧 錄音評閱中心</h1><div class="box"><div class="bar">' +
        '<select id="fS"><option value="">全部學生</option>' + studs.map(function (s) { return '<option value="' + esc(s.studentId) + '">' + esc(s.nickname) + '</option>'; }).join('') + '</select>' +
        '<select id="fT"><option value="">全部任務</option><option value="free">自由練習</option>' + tasks.map(function (t) { return '<option value="' + esc(t.taskId) + '">' + esc(t.title) + '</option>'; }).join('') + '</select>' +
        '<input id="fC" placeholder="生字" style="width:70px">' +
        '<select id="fR"><option value="">全部判定</option><option value="correct">AI 判定正確</option><option value="homophone">同音正確</option><option value="wrong">AI 判定錯誤</option><option value="uncertain">AI 無法確認</option><option value="no_speech">未收到語音</option><option value="pending">等待覆核</option></select>' +
        '<select id="fH"><option value="">提示：全部</option><option value="yes">有用提示</option><option value="no">沒用提示</option></select>' +
        '<input type="date" id="fFrom"> ～ <input type="date" id="fTo">' +
        '<label><input type="checkbox" id="fFirst"> 只看第一次唸讀</label><label><input type="checkbox" id="fU"> 只看未覆核</label>' +
        '<button class="b" id="fGo">🔍 篩選</button></div></div><div id="recList"></div>';
      $('#fS').value = f.studentId || ''; $('#fT').value = f.taskId || ''; $('#fU').checked = !!f.unreviewed;
      $('#fGo').onclick = function () {
        T.filter = { studentId: $('#fS').value, taskId: $('#fT').value, char: $('#fC').value.trim(), result: $('#fR').value, hint: $('#fH').value, unreviewed: $('#fU').checked, first: $('#fFirst').checked, from: $('#fFrom').value, to: $('#fTo').value };
        loadRecs();
      };
      loadRecs();
    });
  };
  function loadRecs() {
    var f = T.filter || {};
    return call('listAttempts', { filter: f }).then(function (list) {
      T.list = list;
      var ids = list.filter(function (a) { return a.audioPath; }).map(function (a) { return a.attemptId; });
      var html = '<div class="bar"><b>' + list.length + ' 筆唸讀</b>（' + ids.length + ' 筆有錄音）<button class="b blue" id="pAll">▶ 連續播放全部</button><button class="b alt" id="pStop">⏹ 停止</button>' +
        '<label>播放速度 <select id="pRate"><option>0.75</option><option selected>1</option><option>1.25</option><option>1.5</option></select></label><button class="b alt" id="eCsv">⬇️ 匯出紀錄 CSV</button><button class="b alt" id="eAud">⬇️ 批次下載音檔</button><button class="b bad" id="eDel">🗑️ 刪除篩選結果的錄音</button><button class="b alt" id="ePurge">🗓️ 刪除超過保存期限的錄音</button></div>' +
        '<div class="tw"><table><tr><th>播放</th><th>時間</th><th>學生</th><th>任務</th><th>生字</th><th>標準注音</th><th>第幾次</th><th>長度</th><th>提示</th><th>AI 辨識文字</th><th>AI 判定</th><th>信心</th><th>老師覆核</th><th>評語</th><th></th></tr>' +
        list.map(function (a) {
          return '<tr data-id="' + a.attemptId + '"><td>' + (a.audioPath ? '<button class="play" data-id="' + a.attemptId + '">▶</button>' : '<span class="muted">' + (a.uploadStatus === 'none' ? '無錄音' : esc(a.uploadStatus)) + '</span>') + '</td>' +
            '<td>' + fmt(a.createdAt) + '</td><td>' + esc(a.nickname) + '</td><td>' + esc(a.taskTitle) + '</td><td class="ch">' + esc(a.char) + '</td><td>' + esc(a.target) + '</td><td>第 ' + a.attemptNumber + ' 次</td>' +
            '<td>' + (a.audioMs ? (a.audioMs / 1000).toFixed(1) + ' 秒' : '') + '</td><td>' + (a.usedZhuyin ? '注音 ' : '') + (a.usedAudio ? '示範 ' : '') + (a.usedImage ? '圖片' : '') + (!a.usedZhuyin && !a.usedAudio ? '—' : '') + '</td>' +
            '<td>' + esc(a.recognizedText || '') + (a.recognizedPron ? '<br><small class="muted">' + esc(a.recognizedPron) + '</small>' : '') + '<br><small class="muted">' + esc(a.engine) + '</small></td><td>' + chip(a.aiResult) + '</td><td>' + (a.confidence ? Math.round(a.confidence * 100) + '%' : '—') + '</td>' +
            '<td><div class="rv">' + REVIEW.map(function (r) { return '<button data-r="' + r[0] + '" class="' + (a.teacherResult === r[0] ? 'on' : '') + '">' + r[1] + '</button>'; }).join('') + '</div>' + (a.reviewedBy ? '<small class="muted">' + esc(a.reviewedBy) + ' ' + fmt(a.reviewedAt) + '</small>' : '') + '</td>' +
            '<td><input class="cm" value="' + esc(a.comment) + '" placeholder="評語" style="width:110px"></td><td>' + (a.audioPath ? '<button class="b alt dl" title="下載">⬇</button> <button class="b alt same" title="連續播放同一字的所有錄音">同字</button> <button class="b alt rm" title="刪除這筆錄音">🗑</button>' : '') + '</td></tr>';
        }).join('') + '</table></div>' +
        '<p class="muted">每一次唸讀都是獨立錄音（同一字唸三次就有三筆）。覆核後會保留 AI 原判、記錄覆核老師與時間，並依規則補發或修正金幣（不會重複發放）。AI 判定只是輔助，請以學生實際口語能力為準。瀏覽器辨識回傳的是「文字」，聲調由文字反推，並非量測音訊聲調。</p>';
      $('#recList').innerHTML = html;
      $('#pRate').onchange = function () { rate = Number(this.value); player.playbackRate = rate; };
      $('#pAll').onclick = function () { playAll(ids.slice().reverse()); };
      $('#pStop').onclick = stopPlay;
      $('#eCsv').onclick = function () { csv('唸讀紀錄.csv', list, ['createdAt', 'nickname', 'taskTitle', 'char', 'target', 'attemptNumber', 'audioMs', 'usedZhuyin', 'usedAudio', 'recognizedText', 'recognizedPron', 'aiResult', 'confidence', 'teacherResult', 'finalResult', 'comment', 'reviewedBy', 'reviewedAt', 'coins', 'attemptId']); };
      $('#eAud').onclick = function () {
        var withA = list.filter(function (a) { return a.audioPath; });
        if (withA.length > 40 && !confirm('共 ' + withA.length + ' 個音檔，瀏覽器會一個一個下載，確定嗎？')) return;
        withA.reduce(function (p, a) { return p.then(function () { download(a.attemptId, a); return new Promise(function (r) { setTimeout(r, 350); }); }); }, Promise.resolve());
      };
      $('#eDel').onclick = function () {
        var del = list.filter(function (a) { return a.audioPath; }).map(function (a) { return a.attemptId; });
        if (!del.length) return toast('沒有可刪除的錄音');
        if (!confirm('確定永久刪除這 ' + del.length + ' 個錄音檔？作答紀錄會保留，但音檔無法復原。')) return;
        call('deleteAudio', { attemptIds: del }).then(function (r) { toast('已刪除 ' + r.deleted + ' 個錄音'); loadRecs(); }).catch(fail);
      };
      $('#ePurge').onclick = function () {
        var d = prompt('刪除幾天以前的錄音？（例如 180）', '180'); if (!d) return;
        if (!confirm('確定永久刪除 ' + d + ' 天以前的所有錄音？')) return;
        call('purgeOldAudio', { days: Number(d) }).then(function (r) { toast('已刪除 ' + r.deleted + ' 個過期錄音'); loadRecs(); }).catch(fail);
      };
      $$('#recList tr[data-id]').forEach(function (tr) {
        var id = tr.dataset.id, a = list.filter(function (x) { return x.attemptId === id; })[0];
        var rm = $('.rm', tr); if (rm) rm.onclick = function () { if (confirm('永久刪除這筆「' + a.char + '」錄音？')) call('deleteAudio', { attemptId: id }).then(function () { toast('已刪除'); loadRecs(); }).catch(fail); };
        var pb = $('.play', tr); if (pb) pb.onclick = function () { play(id, pb); };
        var dl = $('.dl', tr); if (dl) dl.onclick = function () { download(id, a); };
        var same = $('.same', tr); if (same) same.onclick = function () { playAll(list.filter(function (x) { return x.char === a.char && x.studentId === a.studentId && x.audioPath; }).map(function (x) { return x.attemptId; }).reverse()); };
        $$('.rv button', tr).forEach(function (b) {
          b.onclick = function () { review(a, b.dataset.r, $('.cm', tr).value).then(function () { $$('.rv button', tr).forEach(function (x) { x.classList.toggle('on', x === b); }); }); };
        });
      });
    }).catch(fail);
  }
  function review(a, result, comment) {
    return call('review', { attemptId: a.attemptId, result: result, comment: comment || '' }).then(function (r) {
      a.teacherResult = result;
      var d = r.rewardChanges.reduce(function (m, x) { return m + Number(x.amount); }, 0);
      toast('已覆核「' + a.char + '」：' + L[result] + (d ? '，金幣 ' + (d > 0 ? '+' : '') + d : ''));
      refreshBadge(); return r;
    }).catch(function (e) { fail(e); throw e; });
  }

  // ---------- 快速評閱 ----------
  VIEWS.quick = function () {
    return call('listAttempts', { filter: { unreviewed: true } }).then(function (list) {
      var q = list.filter(function (a) { return a.audioPath; }).reverse(), i = 0;
      function render() {
        if (i >= q.length) { $('#main').innerHTML = '<h1>⚡ 快速評閱</h1><div class="quick"><div class="qcard"><p style="font-size:26px">🎉 全部評閱完成！</p></div></div>'; refreshBadge(); return; }
        var a = q[i];
        $('#main').innerHTML = '<h1>⚡ 快速評閱 <small class="muted">' + (i + 1) + ' / ' + q.length + '</small></h1><div class="quick"><div class="qcard">' +
          '<div class="muted">' + esc(a.nickname) + '・' + esc(a.taskTitle) + '・' + fmt(a.createdAt) + '</div><div class="ch">' + esc(a.char) + '</div><div class="zy">' + esc(a.target) + '</div>' +
          '<p style="font-size:18px">第 ' + a.attemptNumber + ' 次唸讀・提示：' + ((a.usedZhuyin ? '注音 ' : '') + (a.usedAudio ? '示範' : '') || '沒有') + '・AI：' + chip(a.aiResult) + ' 「' + esc(a.recognizedText || '—') + '」</p>' +
          '<button class="b blue big" id="qPlay">▶ 播放（空白鍵）</button> <button class="b alt big" id="qSkip">略過 →</button>' +
          '<div class="qbtns">' + REVIEW.map(function (r) { var c = { ok: '#2e8b4a', bad: '#c9463b', blue: '#2f6fb8', warn: '#c98400', alt: '#8a7458' }[r[2]]; return '<button data-r="' + r[0] + '" style="background:' + c + '">' + r[1] + '<kbd>鍵盤 ' + r[3] + '</kbd></button>'; }).join('') + '</div>' +
          '<input id="qCm" placeholder="評語（選填）" style="width:100%;margin-top:10px"></div></div>';
        $('#qPlay').onclick = function () { play(a.attemptId, $('#qPlay')); };
        $('#qSkip').onclick = function () { i++; render(); };
        $$('.qbtns button').forEach(function (b) { b.onclick = function () { review(a, b.dataset.r, $('#qCm').value).then(function () { i++; render(); }); }; });
        play(a.attemptId, $('#qPlay'));
      }
      T.quickKey = function (e) {
        if (T.view !== 'quick' || e.target.tagName === 'INPUT') return;
        if (e.code === 'Space') { e.preventDefault(); $('#qPlay') && $('#qPlay').click(); }
        var r = REVIEW.filter(function (x) { return x[3] === e.key; })[0]; if (r) { var b = $('.qbtns button[data-r="' + r[0] + '"]'); if (b) b.click(); }
      };
      render();
    });
  };
  document.addEventListener('keydown', function (e) { if (T.quickKey) T.quickKey(e); });

  // ---------- 生字題庫 ----------
  VIEWS.words = function () {
    return call('listWords').then(function (words) {
      T.words = words;
      var groups = {}; words.forEach(function (w) { var k = (w.lesson || w.bank || '未分類') + (w.group ? ' ' + w.group + ' 組' : ''); (groups[k] = groups[k] || []).push(w); });
      $('#main').innerHTML = '<h1>📚 生字題庫</h1><div class="box"><h3>方式 C：直接輸入生字</h3><div class="note">可以連續輸入（訪購協挖夠），或用空格、逗號、頓號、換行分開，系統會自動拆字、去掉標點。注音是字典建議，<b>派送前請老師確認讀音</b>；破音字請勾選本課要接受的讀音。</div>' +
        '<textarea id="wIn" rows="2" style="width:100%;font-family:var(--kai);font-size:28px" placeholder="例如：訪購協挖夠"></textarea><div class="bar" style="margin-top:8px">課次 <input id="wLesson" placeholder="第十課" style="width:110px"> 組別 <select id="wGroup"><option value="">不分組</option><option>A</option><option>B</option></select> 分類 <input id="wBank" placeholder="國語/基礎字/象形字" style="width:150px"><label><input type="checkbox" id="wDup"> 保留重複的字</label><button class="b" id="wSplit">✂️ 拆字並建議注音</button></div><div id="wPrev"></div></div>' +
        '<div class="box"><h3>題庫（' + words.length + ' 字）</h3><div class="bar"><button class="b alt" id="wExp">⬇️ 匯出題庫 CSV</button></div><div class="tw"><table><tr><th>課次</th><th>生字</th><th>注音</th><th>可接受讀音</th><th>語詞</th><th>讀音確認</th><th></th></tr>' +
        lessonKeySort(Object.keys(groups)).map(function (k) { return groups[k].map(function (w) {
          return '<tr data-id="' + w.wordId + '"><td>' + esc(k) + '</td><td class="ch">' + esc(w.char) + '</td><td><input class="zy" value="' + esc(w.zhuyin) + '" style="width:90px"></td><td><input class="acc" value="' + esc((w.accepted || []).join(' ')) + '" style="width:130px" title="多個讀音用空白分開"></td>' +
            '<td><input class="ph" value="' + esc(w.phrase) + '" style="width:100px"></td><td><label><input type="checkbox" class="cf" ' + (w.confirmed ? 'checked' : '') + '> ' + (w.confirmed ? '已確認' : '<b style="color:#c9463b">待確認</b>') + '</label></td>' +
            '<td><button class="b alt sv">儲存</button> <button class="b alt del">刪除</button></td></tr>'; }).join(''); }).join('') + '</table></div></div>';
      $('#wSplit').onclick = splitPreview;
      $('#wExp').onclick = function () { csv('生字題庫.csv', words, ['lesson', 'group', 'char', 'zhuyin', 'accepted', 'phrase', 'confirmed', 'wordId']); };
      $$('tr[data-id]').forEach(function (tr) {
        var w = words.filter(function (x) { return x.wordId === tr.dataset.id; })[0];
        $('.sv', tr).onclick = function () {
          var acc = $('.acc', tr).value.trim().split(/\s+/).filter(Boolean);
          call('saveWords', { words: [Object.assign({}, w, { zhuyin: $('.zy', tr).value.trim(), accepted: acc.length ? acc : [$('.zy', tr).value.trim()], phrase: $('.ph', tr).value.trim(), confirmed: $('.cf', tr).checked })] })
            .then(function () { toast('已儲存「' + w.char + '」'); go('words'); }).catch(fail);
        };
        $('.del', tr).onclick = function () { if (confirm('刪除「' + w.char + '」？已派送的任務不受影響（任務保存建立當下的版本）。')) call('deleteWord', { wordId: w.wordId }).then(function () { go('words'); }).catch(fail); };
      });
    });
  };
  function splitPreview() {
    Promise.resolve(Judge.splitInput($('#wIn').value, $('#wDup').checked).map(Judge.suggest)).then(function (list) {
      if (!list.length) return toast('沒有找到國字');
      var have = {}; (T.words || []).forEach(function (w) { have[w.char] = 1; });
      $('#wPrev').innerHTML = '<p>拆出 <b>' + list.length + '</b> 個字：' + list.map(function (x) { return esc(x.char); }).join('、') + '</p><div class="tw"><table><tr><th>加入</th><th>生字</th><th>建議注音</th><th>本課接受的讀音</th><th>破音字</th><th>語詞</th><th>讀音已確認</th></tr>' +
        list.map(function (x, i) {
          var opts = x.all.length ? x.all : [''];
          return '<tr data-i="' + i + '"><td><input type="checkbox" class="add" checked></td><td class="ch">' + esc(x.char) + (have[x.char] ? '<br><small class="muted">題庫已有</small>' : '') + '</td><td>' + esc(x.zhuyin) + '</td><td>' +
            opts.map(function (z, k) { return '<label style="margin-right:8px"><input type="checkbox" class="r" value="' + esc(z) + '" ' + (k === 0 ? 'checked' : '') + '> ' + esc(z) + '</label>'; }).join('') + '<br><input class="custom" placeholder="其他讀音" style="width:90px"></td><td>' + (x.polyphone ? '<b style="color:#c9463b">是</b>' : '否') + '</td>' +
            '<td><input class="ph" style="width:100px"></td><td><input type="checkbox" class="cf"></td></tr>';
        }).join('') + '</table></div><div class="bar" style="margin-top:8px"><button class="b alt" id="wCfAll">全部標為已確認</button><button class="b ok" id="wSave">💾 加入題庫</button></div>';
      $('#wCfAll').onclick = function () { $$('#wPrev .cf').forEach(function (c) { c.checked = true; }); };
      $('#wSave').onclick = function () {
        var out = [];
        $$('#wPrev tr[data-i]').forEach(function (tr) {
          if (!$('.add', tr).checked) return;
          var x = list[+tr.dataset.i], acc = $$('.r:checked', tr).map(function (c) { return c.value; }).filter(Boolean);
          var cu = $('.custom', tr).value.trim(); if (cu) acc.push(cu);
          if (!acc.length) acc = [x.zhuyin];
          out.push({ char: x.char, zhuyin: acc[0], accepted: acc, phrase: $('.ph', tr).value.trim(), lesson: $('#wLesson').value.trim() || '自訂', group: $('#wGroup').value, bank: $('#wBank').value.trim() || '國語', confirmed: $('.cf', tr).checked });
        });
        call('saveWords', { words: out }).then(function (r) { toast('已加入 ' + r.saved + ' 字'); go('words'); }).catch(fail);
      };
    }).catch(fail);
  }

  // ---------- 任務派送 ----------
  VIEWS.tasks = function () {
    return Promise.all([call('listWords'), call('listStudents'), call('listTasks')]).then(function (r) {
      var words = r[0], studs = r[1], tasks = r[2], sel = {};
      var groups = {}; words.forEach(function (w) { var k = (w.lesson || '未分類') + (w.group ? ' ' + w.group : ''); (groups[k] = groups[k] || []).push(w); });
      words = [].concat.apply([], lessonKeySort(Object.keys(groups)).map(function (k) { return groups[k]; }));
      $('#main').innerHTML = '<h1>📮 任務建立與派送</h1><div class="box"><h3>1. 選生字</h3><div class="muted">方式 A 整課：按課次一次加入；方式 B 個別勾選（可跨課）；方式 C 請到「生字題庫」先輸入。</div><div class="lessonbtns">' +
        lessonKeySort(Object.keys(groups)).map(function (k) { return '<button class="b alt" data-l="' + esc(k) + '">＋ ' + esc(k) + '（' + groups[k].length + '）</button>'; }).join('') + '<button class="b alt" id="kAll">全選</button><button class="b alt" id="kNone">取消全選</button><input id="kErr" placeholder="選擇某生易錯字：輸入學生代號" class="hidden"></div>' +
        '<div class="grid-ch" id="kGrid">' + words.map(function (w) { return '<label data-id="' + w.wordId + '"><input type="checkbox"><span class="ch">' + esc(w.char) + '</span><small>' + esc(w.lesson) + (w.group ? w.group : '') + (w.confirmed ? '' : ' ⚠️') + '</small></label>'; }).join('') + '</div><p>已選 <b id="kN">0</b> 字：<span id="kList" style="font-family:var(--kai);font-size:24px"></span></p></div>' +
        '<div class="box"><h3>2. 任務設定</h3><div class="form">' +
        '<label>任務名稱<input id="tTitle" placeholder="第九課生字尋寶"></label>' +
        '<label>遊戲模式<select id="tMode"><option value="treasure">金幣尋寶（中低組，無時間限制）</option><option value="boss">魔王討伐（高組，限時）</option></select></label>' +
        '<label>倒數秒數（魔王）<select id="tTime"><option>30</option><option>45</option><option>60</option><option selected>90</option><option>120</option><option>180</option><option value="c">自訂</option></select><input id="tTimeC" type="number" class="hidden" placeholder="秒"></label>' +
        '<label>錄音方式<select id="tRec"><option value="">依學生設定</option><option value="manual">手動（按鍵錄音）</option><option value="auto">自動（出題就收音）</option></select></label>' +
        '<label>辨識嚴格程度<select id="tStrict"><option value="">依學生設定</option><option value="lenient">寬鬆</option><option value="normal">一般</option><option value="strict">嚴格（聲調不同判錯）</option></select></label>' +
        '<label>完成期限<input id="tDue" type="date"></label>' +
        '<label class="chk"><input type="checkbox" id="tZy"> 提供注音提示（測驗建議不勾）</label><label class="chk"><input type="checkbox" id="tAu" checked> 提供語音示範</label>' +
        '<label class="chk"><input type="checkbox" id="tRand"> 隨機出題</label><label class="chk"><input type="checkbox" id="tSkip" checked> 允許先跳過</label><label class="chk"><input type="checkbox" id="tAuto" checked> 唸對後自動下一題</label>' +
        '<label>金幣：第一次獨立唸對<input type="number" id="r1" value="10"></label><label>第二次<input type="number" id="r2" value="8"></label><label>第三次以上<input type="number" id="r3" value="6"></label><label>看注音後唸對<input type="number" id="rz" value="5"></label><label>聽示範後唸對<input type="number" id="ra" value="3"></label><label>連續獨立唸對三字<input type="number" id="rs" value="10"></label><label>完成整組任務<input type="number" id="rc" value="20"></label>' +
        '</div></div><div class="box"><h3>3. 派送對象</h3><div class="bar"><label><input type="radio" name="as" value="all" checked> 全班</label><label><input type="radio" name="as" value="low"> 低組</label><label><input type="radio" name="as" value="mid"> 中組</label><label><input type="radio" name="as" value="high"> 高組</label><label><input type="radio" name="as" value="pick"> 指定學生：</label>' +
        studs.map(function (s) { return '<label><input type="checkbox" class="sp" value="' + esc(s.studentId) + '"> ' + esc(s.nickname) + '</label>'; }).join(' ') + '</div><button class="b ok big" id="tGo">📮 建立並派送任務</button></div>' +
        '<div class="box"><h3>已派送任務</h3><div class="tw"><table><tr><th>任務</th><th>生字（建立當下版本）</th><th>模式</th><th>對象</th><th>期限</th><th>狀態</th><th></th></tr>' +
        tasks.slice().reverse().map(function (t) {
          var who = t.assigned === 'all' ? '全班' : (t.assigned || []).map(function (id) { var s = studs.filter(function (x) { return x.studentId === id; })[0]; return s ? s.nickname : id; }).join('、');
          return '<tr><td><b>' + esc(t.title) + '</b><br><small class="muted">' + fmt(t.createdAt) + '</small></td><td class="ch" style="font-size:24px">' + esc((t.words || []).map(function (w) { return w.char; }).join('')) + '</td><td>' + MODE[t.mode] + (t.settings && t.settings.timeLimit && t.mode === 'boss' ? ' ' + t.settings.timeLimit + '秒' : '') + '</td><td>' + esc(who) + '</td><td>' + esc((t.dueAt || '').slice(0, 10)) + '</td><td>' + (t.active === false ? '已封存' : '進行中') + '</td>' +
            '<td><button class="b alt qr" data-id="' + t.taskId + '" data-t="' + esc(t.title) + '">📱 任務 QR</button> <button class="b alt cp" data-id="' + t.taskId + '">📋 複製</button> <button class="b alt ar" data-id="' + t.taskId + '" data-a="' + (t.active === false ? 1 : 0) + '">' + (t.active === false ? '恢復' : '封存') + '</button></td></tr>';
        }).join('') + '</table></div></div>';
      function upd() {
        var ids = Object.keys(sel); $('#kN').textContent = ids.length;
        $('#kList').textContent = ids.map(function (id) { return sel[id].char; }).join('');
        $$('#kGrid label').forEach(function (l) { l.classList.toggle('on', !!sel[l.dataset.id]); });
      }
      var byId = {}; words.forEach(function (w) { byId[w.wordId] = w; });
      $$('#kGrid label').forEach(function (l) { l.onclick = function (e) { e.preventDefault(); var id = l.dataset.id; if (sel[id]) delete sel[id]; else sel[id] = byId[id]; upd(); }; });
      $$('[data-l]').forEach(function (b) { b.onclick = function () { groups[b.dataset.l].forEach(function (w) { sel[w.wordId] = w; }); upd(); if (!$('#tTitle').value) $('#tTitle').value = b.dataset.l + ' 生字練習'; }; });
      $('#kAll').onclick = function () { words.forEach(function (w) { sel[w.wordId] = w; }); upd(); };
      $('#kNone').onclick = function () { sel = {}; upd(); };
      $('#tTime').onchange = function () { $('#tTimeC').classList.toggle('hidden', this.value !== 'c'); };
      $('#tMode').onchange = function () { if (this.value === 'boss') $('#tRand').checked = true; };
      $('#tGo').onclick = function () {
        var as = $('input[name=as]:checked').value, assigned = 'all';
        if (as === 'pick') assigned = $$('.sp:checked').map(function (c) { return c.value; });
        else if (as !== 'all') assigned = studs.filter(function (s) { return s.abilityLevel === as; }).map(function (s) { return s.studentId; });
        if (Array.isArray(assigned) && !assigned.length) return toast('請選派送對象');
        var tl = $('#tTime').value === 'c' ? Number($('#tTimeC').value) : Number($('#tTime').value);
        var settings = { timeLimit: tl, audioHint: $('#tAu').checked, random: $('#tRand').checked, allowSkip: $('#tSkip').checked, autoNext: $('#tAuto').checked,
          rewards: { first: +$('#r1').value, second: +$('#r2').value, third: +$('#r3').value, zhuyin: +$('#rz').value, audio: +$('#ra').value, streak3: +$('#rs').value, complete: +$('#rc').value } };
        if ($('#tZy').checked) settings.zhuyinHint = true; // 不勾 → 依學生個別設定（預設不給注音）
        if ($('#tRec').value) settings.recordMode = $('#tRec').value;
        if ($('#tStrict').value) settings.strictness = $('#tStrict').value;
        var task = { title: $('#tTitle').value.trim(), wordIds: Object.keys(sel), mode: $('#tMode').value, settings: settings, assigned: assigned, dueAt: $('#tDue').value };
        call('saveTask', { task: task }).then(function () { toast('任務已派送'); go('tasks'); }).catch(function (e) {
          if (/尚未確認/.test(e.message) && confirm(e.message + '\n\n仍要派送嗎？（建議先到生字題庫確認讀音）')) { task.ignoreUnconfirmed = true; call('saveTask', { task: task }).then(function () { toast('任務已派送'); go('tasks'); }).catch(fail); }
          else fail(e);
        });
      };
      $$('.qr').forEach(function (b) { b.onclick = function () { showQR(b.dataset.id, b.dataset.t); }; });
      $$('.ar').forEach(function (b) { b.onclick = function () { call('archiveTask', { taskId: b.dataset.id, active: b.dataset.a === '1' }).then(function () { go('tasks'); }).catch(fail); }; });
      $$('.cp').forEach(function (b) { b.onclick = function () {
        var t = tasks.filter(function (x) { return x.taskId === b.dataset.id; })[0];
        sel = {}; (t.words || []).forEach(function (w) { if (byId[w.wordId]) sel[w.wordId] = byId[w.wordId]; }); upd();
        $('#tTitle').value = t.title + '（複製）'; $('#tMode').value = t.mode; window.scrollTo(0, 0); toast('已帶入題目與模式，修改後再派送');
      }; });
    });
  };
  function showQR(id, title) {
    var url = location.href.replace(/teacher\.html.*$/, '') + 'index.html?task=' + encodeURIComponent(id);
    dlg('<h2>📱 ' + esc(title) + '</h2><div id="qrBox" style="display:flex;justify-content:center;padding:10px;background:#fff"></div><p style="word-break:break-all" class="muted">' + esc(url) + '</p><p class="note">QR Code 只是任務入口，學生掃描後點自己的名字、選挑戰人物就開始，資料存在雲端，換平板也接得上。</p>');
    if (window.QRCode) new QRCode($('#qrBox'), { text: url, width: 260, height: 260 }); else $('#qrBox').textContent = '（QR 產生器載入失敗，請直接分享網址）';
  }

  // ---------- 學生管理 ----------
  var BANK_LIST = ['注音', '二拼', '三拼', '四上', '五上', '基礎字'];
  var GRADE_BANKS = { '一年級': ['注音', '二拼', '三拼'], '四年級': ['四上'], '五年級': ['五上', '基礎字'] };
  VIEWS.students = function () {
    return call('listStudents').then(function (list) {
      $('#main').innerHTML = '<h1>👥 學生管理</h1><div class="note">學生登入：點自己的名字 → 選挑戰人物就開始，不需要登入碼。每次唸讀都會保存錄音，老師可在「錄音紀錄」播放。</div><div class="bar"><button class="b ok" id="sAdd">＋ 新增學生</button></div>' +
        '<div class="tw"><table><tr><th>代號</th><th>年級／題庫</th><th>組別</th><th>遊戲模式</th><th>錄音方式</th><th>提示</th><th>嚴格度</th><th>老師覆核</th><th>金幣</th><th>等級</th><th>帳號</th><th></th></tr>' +
        list.map(function (s) {
          var st = Object.assign({}, Core.DEFAULT_STUDENT_SETTINGS, s.settings || {});
          return '<tr><td><img src="img/' + esc(s.heroId) + '.png" style="height:40px;vertical-align:middle"> <b>' + esc(s.nickname) + '</b></td><td>' + esc(st.grade || '—') + '<br><small class="muted">' + esc((st.banks && st.banks.length ? st.banks : (GRADE_BANKS[st.grade] || ['全部'])).join('、')) + '</small></td><td>' + LEVEL[s.abilityLevel] + '</td><td>' + st.modes.map(function (m) { return MODE[m]; }).join('、') + '</td><td>' + (st.recordMode === 'auto' ? '自動' : '手動') + '</td>' +
            '<td>' + (st.zhuyinHint ? '注音 ' : '') + (st.audioHint ? '示範' : '') + '</td><td>' + ({ lenient: '寬鬆', normal: '一般', strict: '嚴格' })[st.strictness] + '</td><td>' + (st.needReview ? '需要' : '—') + '</td><td>' + s.wallet.coins + '</td><td>Lv.' + s.wallet.level + '</td><td>' + (s.active === false ? '停用' : '啟用') + '</td>' +
            '<td><button class="b alt ed" data-id="' + esc(s.studentId) + '">編輯</button> <button class="b alt rec" data-id="' + esc(s.studentId) + '">紀錄</button></td></tr>';
        }).join('') + '</table></div>';
      $('#sAdd').onclick = function () { editStudent({}); };
      $$('.ed').forEach(function (b) { b.onclick = function () { editStudent(list.filter(function (s) { return s.studentId === b.dataset.id; })[0]); }; });
      $$('.rec').forEach(function (b) { b.onclick = function () { T.filter = { studentId: b.dataset.id }; go('records'); }; });
    });
  };
  function editStudent(s) {
    var st = Object.assign({}, Core.DEFAULT_STUDENT_SETTINGS, s.settings || {});
    dlg('<h2>' + (s.studentId ? '編輯學生' : '新增學生') + '</h2><div class="form">' +
      '<label>冒險者代號<input id="eN" value="' + esc(s.nickname || '') + '" maxlength="20"></label>' +
      '<label>年級<select id="eG"><option value="">（未設定）</option>' + ['一年級', '二年級', '三年級', '四年級', '五年級', '六年級'].map(function (g) { return '<option>' + g + '</option>'; }).join('') + '</select></label>' +
      '<div class="chkrow" style="grid-column:1/-1"><b>可練習的題庫</b>（不勾＝依年級預設）：' + BANK_LIST.map(function (b) { return '<label class="chk" style="display:inline-flex;margin-right:10px"><input type="checkbox" class="eBk" value="' + b + '" ' + ((st.banks || []).indexOf(b) >= 0 ? 'checked' : '') + '> ' + b + '</label>'; }).join('') + '</div>' +
      '<label>唸讀方式<select id="eRM"><option value="phrase">唸語詞（目標字標紅）</option><option value="char">只唸單字</option></select></label>' +
      '<label>能力組別<select id="eL"><option value="low">低組</option><option value="mid">中組</option><option value="high">高組</option></select></label>' +
      '<label>角色<select id="eH">' + [1, 2, 3, 4, 5, 6].map(function (i) { return '<option value="hero' + i + '">角色 ' + i + '</option>'; }).join('') + '</select></label>' +
      '<label>錄音方式<select id="eR"><option value="manual">手動</option><option value="auto">自動</option></select></label>' +
      '<label>AI 判定嚴格程度<select id="eS"><option value="lenient">寬鬆</option><option value="normal">一般</option><option value="strict">嚴格</option></select></label>' +
      '<label>每次最長錄音秒數<input id="eM" type="number" value="' + st.maxRecordSec + '" min="3" max="15"></label>' +
      '<label class="chk"><input type="checkbox" id="eT" ' + (st.modes.indexOf('treasure') >= 0 ? 'checked' : '') + '> 可玩金幣尋寶</label><label class="chk"><input type="checkbox" id="eB" ' + (st.modes.indexOf('boss') >= 0 ? 'checked' : '') + '> 可玩魔王討伐</label>' +
      '<label class="chk"><input type="checkbox" id="eZ" ' + (st.zhuyinHint ? 'checked' : '') + '> 開放注音提示（測驗建議不開）</label><label class="chk"><input type="checkbox" id="eA" ' + (st.audioHint ? 'checked' : '') + '> 開放語音示範</label>' +
      '<label class="chk"><input type="checkbox" id="eF" ' + (st.freePractice !== false ? 'checked' : '') + '> 開放自由練習</label><label class="chk"><input type="checkbox" id="eQ" ' + (st.needReview ? 'checked' : '') + '> 唸對也要老師覆核才算</label>' +
      '<label class="chk"><input type="checkbox" id="eLow" ' + (st.lowStim ? 'checked' : '') + '> 低視覺負荷模式</label><label class="chk"><input type="checkbox" id="eSim" ' + (st.simpleHome ? 'checked' : '') + '> 簡化首頁</label>' +
      '<label class="chk"><input type="checkbox" id="eAc" ' + (s.active !== false ? 'checked' : '') + '> 帳號啟用</label>' +
      '</div><p><button class="b ok big" id="eSave">💾 儲存</button></p>');
    $('#eL').value = s.abilityLevel || 'mid'; $('#eH').value = s.heroId || 'hero1'; $('#eR').value = st.recordMode; $('#eS').value = st.strictness; $('#eRM').value = st.readMode || 'phrase'; $('#eG').value = st.grade || '';
    $('#eSave').onclick = function () {
      var modes = []; if ($('#eT').checked) modes.push('treasure'); if ($('#eB').checked) modes.push('boss'); if (!modes.length) modes = ['treasure'];
      var data = { studentId: s.studentId, nickname: $('#eN').value.trim(), abilityLevel: $('#eL').value, heroId: $('#eH').value, petId: s.petId,
        consent: true, active: $('#eAc').checked, noCode: true,
        settings: Object.assign({}, st, { modes: modes, recordMode: $('#eR').value, strictness: $('#eS').value, maxRecordSec: +$('#eM').value || 6, readMode: $('#eRM').value, grade: $('#eG').value, banks: $$('.eBk').filter(function (x) { return x.checked; }).map(function (x) { return x.value; }), zhuyinHint: $('#eZ').checked, audioHint: $('#eA').checked,
          freePractice: $('#eF').checked, needReview: $('#eQ').checked, lowStim: $('#eLow').checked, simpleHome: $('#eSim').checked }) };
      call('saveStudent', { student: data }).then(function () { closeDlg(); toast('已儲存'); go('students'); }).catch(fail);
    };
  }

  // ---------- 說明 ----------
  VIEWS.help = function () {
    $('#main').innerHTML = '<h1>📖 老師使用說明</h1><div class="box" style="text-align:center"><h3>📱 學生入口 QR Code</h3><img src="qr-card.png" alt="學生入口 QR Code" style="max-width:360px;width:100%;border:2px solid #e6d6b8;border-radius:12px"><p class="muted">可直接列印貼在教室，或用平板掃描。圖檔：qr-card.png</p></div><div class="box" style="line-height:1.8;font-size:16px">' +
      '<h3>每天的流程</h3><ol><li><b>生字題庫</b>：直接輸入生字（例如「訪購協挖夠」）→ 拆字 → 確認讀音（破音字勾選本課讀音）→ 加入題庫。</li><li><b>任務派送</b>：按課次整課加入或個別勾選 → 選模式（中低組金幣尋寶、高組魔王討伐）→ 選對象 → 派送。學生登入後會直接看到任務。</li>' +
      '<li><b>闖關進度</b>：即時看每位學生完成幾字、獨立／提示後唸對、待確認。</li><li><b>錄音評閱</b>：每一次唸讀都有獨立錄音，可逐筆或連續播放；按「正確／錯誤／構音可接受／需再練習／無法確認」覆核。<b>快速評閱</b>可用鍵盤 1～5 與空白鍵。</li></ol>' +
      '<h3>AI 判定方式（請務必了解限制）</h3><ul><li>使用瀏覽器內建的臺灣華語語音辨識（Chrome／Edge／Safari），它回傳的是「文字」。系統再用注音字典比對：辨識到目標字＝正確；辨識到同音字（例如「訪」聽成「仿」「紡」）＝同音正確。</li>' +
      '<li>只有聲調不同（例如聽成「方」「放」）→「AI 無法確認」，交給老師覆核（嚴格模式直接判錯）。聲調是由辨識文字反推，<b>不是</b>直接量測孩子的音高，構音與聲調請以老師耳朵為準。</li>' +
      '<li>沒聽到聲音→「未收到有效語音」，不算錯。瀏覽器無法辨識時（例如部分手機錄音與辨識衝突）→「AI 無法確認」，錄音照樣保存給老師聽。</li><li>雲端版可另外設定 Gemini 後臺聽錄音（選用，見部署說明）。</li></ul>' +
      '<h3>金幣規則</h3><p>第一次獨立唸對 10、第二次 8、第三次以上 6、看注音後 5、聽示範後 3（同一題依實際用過的最高提示計算，同一場同一字只發一次）；連續三字第一次就獨立唸對 +10；完成整組 +20。任務中可修改。金幣由後臺依交易紀錄計算，重新整理或重複送出不會重複發放；老師改判會自動補發或沖銷。</p>' +
      '<h3>本機展示版與雲端版</h3><p>目前版本：<b>' + (API.mode === 'cloud' ? '雲端版（跨裝置同步）' : '本機展示版：學生與老師要在同一台裝置、同一個瀏覽器才看得到紀錄') + '</b>。部署雲端版請看專案資料夾中的「部署說明.md」。</p></div>';
    return Promise.resolve();
  };

  if (T.token) call('overview').then(enter).catch(function () { logout(); });
})();
