/* 生字跳跳冒險：老師端 */
(function () {
  var $ = function (s) { return document.querySelector(s); }, esc = Sheet.esc, D = { st: [], at: [] }, T = sessionStorage.getItem('jp-tt') || '', tab = 'ov', sel = '', wsState = null;
  var WB = {}; WORDS.forEach(function (w) { (WB[w.c] = WB[w.c] || []).push(w); });
  var GR = ['四年級', '五年級'], BY = { '四年級': '四上', '五年級': '五上' }, BN = { '四上': '四上', '五上': '五上', '基礎字': '基礎字' };
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 3000); }
  function call(a, p) { return API.call(a, Object.assign({ token: T }, p || {})).catch(function (e) { if (e.code === 401) { T = ''; sessionStorage.removeItem('jp-tt'); $('#main').hidden = true; $('#lg').hidden = false; } throw e; }); }
  $('#lf').onsubmit = function (e) { e.preventDefault(); $('#le').textContent = '登入中…'; API.call('teacherLogin', { name: $('#u').value, password: $('#p').value }).then(function (r) { T = r.token; sessionStorage.setItem('jp-tt', T); $('#p').value = ''; $('#le').textContent = ''; start(); }, function (e) { $('#le').textContent = e.message; }); };
  function start() { $('#lg').hidden = true; $('#main').hidden = false; $('#pg').innerHTML = '<div class="em">讀取學生紀錄中…</div>'; return load(); }
  function load() { $('#upd').textContent = '更新中…'; return Promise.all([call('listStudents'), call('listAttempts', { filter: {} })]).then(function (r) { D.st = r[0].filter(function (s) { return s.active !== false; }); D.at = r[1]; var d = new Date(); $('#upd').textContent = '更新時間 ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); draw(); }).catch(function (e) { $('#upd').textContent = ''; $('#pg').innerHTML = '<div class="em">讀取失敗：' + esc(e.message) + '</div>'; }); }
  $('#rf').onclick = load; $('#fSrc').onchange = $('#fDay').onchange = function () { wsState = null; draw(); };
  $('#nav').onclick = function (e) { if (e.target.dataset.t) { tab = e.target.dataset.t; draw(); } };
  setInterval(function () { if (T && !document.hidden && (tab === 'ov' || tab === 'ch')) load(); }, 60000);

  // ---------- 統計 ----------
  function grade(s) { return (s.settings && s.settings.grade) || ''; }
  function studs() { return D.st.filter(function (s) { return GR.indexOf(grade(s)) >= 0 || s.nickname === '測試者'; }); }
  function atts(sid) { var src = $('#fSrc').value, day = +$('#fDay').value, cut = day ? new Date(Date.now() - day * 864e5).toISOString() : ''; return D.at.filter(function (a) { return (!sid || a.studentId === sid) && (src === 'all' || (src === 'jump' ? /^jump_/ : src === 'c' ? /^jump_c/ : /^jump_p/).test(a.sessionId)) && a.createdAt >= cut && WB[a.char]; }); }
  function res(a) { return a.finalResult || a.aiResult; }
  /** 每個字的狀態：w 不會念、m 不穩（錯過但最近唸對）、o 會念、q 沒聽清楚待確認 */
  function chars(sid) {
    var m = {}; atts(sid).slice().sort(function (a, b) { return a.createdAt < b.createdAt ? -1 : 1; }).forEach(function (a) {
      var x = m[a.char] || (m[a.char] = { c: a.char, wrong: 0, ok: 0, q: 0, n: 0, last: '', list: [], wid: a.wordId }), r = res(a); x.n++; x.list.push(a); x.at = a.createdAt;
      if (r === 'wrong' || r === 'retry') { x.wrong++; x.last = 'w'; } else if (Judge.isCorrect(r)) { if (a.usedAudio !== true) { x.ok++; x.last = 'o'; } else x.help = 1; } else x.q++;
    });
    return Object.keys(m).map(function (k) { var x = m[k]; x.s = x.last === 'w' ? 'w' : x.last === 'o' ? (x.wrong ? 'm' : 'o') : x.help ? 'w' : 'q'; return x; }).sort(function (a, b) { var o = 'wmqo'; return o.indexOf(a.s) - o.indexOf(b.s) || b.wrong - a.wrong; });
  }
  function word(c, s, wid) { var l = WB[c], b = BY[grade(s || {})]; return l.filter(function (w) { return w.id === wid; })[0] || l.filter(function (w) { return w.b === b; })[0] || l[0]; }
  var SN = { w: '不會念', m: '進步中', o: '會念', q: '待確認' };
  function when(t) { if (!t) return '還沒玩過'; var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2); }
  function stuSel(all) { return '<select id="ss">' + (all ? '<option value="">全部學生</option>' : '') + GR.concat('').map(function (g) { var l = studs().filter(function (s) { return g ? grade(s) === g : GR.indexOf(grade(s)) < 0; }); return l.length ? '<optgroup label="' + (g || '試玩') + '">' + l.map(function (s) { return '<option value="' + s.studentId + '"' + (s.studentId === sel ? ' selected' : '') + '>' + esc(s.nickname) + '</option>'; }).join('') + '</optgroup>' : ''; }).join('') + '</select>'; }
  function draw() { document.querySelectorAll('#nav button').forEach(function (b) { b.classList.toggle('on', b.dataset.t === tab); }); $('#flt').style.display = tab === 'st' ? 'none' : ''; PG[tab](); }
  function goto(t, id) { sel = id; tab = t; wsState = null; draw(); }
  document.addEventListener('click', function (e) { var b = e.target.closest('[data-goto]'); if (b) goto(b.dataset.goto, b.dataset.id); });

  var PG = {
    ov: function () {
      $('#pg').innerHTML = GR.concat('').map(function (g) {
        var l = studs().filter(function (s) { return g ? grade(s) === g : GR.indexOf(grade(s)) < 0; }); if (!l.length) return '';
        return '<h2 class="gt">' + (g || '試玩帳號') + '</h2><div class="cards">' + l.map(function (s) {
          var C = chars(s.studentId), n = { w: 0, m: 0, o: 0, q: 0 }, last = ''; C.forEach(function (x) { n[x.s]++; if (x.at > last) last = x.at; }); var wk = C.filter(function (x) { return x.s === 'w'; });
          return '<div class="cd"><h3>' + esc(s.nickname) + '<small>' + when(last) + '</small></h3><div class="ns"><div><b>' + n.o + '</b>會念</div><div class="m"><b>' + n.m + '</b>進步中</div><div class="w"><b>' + n.w + '</b>不會念</div></div><div class="cs">' + (wk.slice(0, 14).map(function (x) { return x.c; }).join('') || '') + '</div>' + (C.length ? '' : '<p class="mut" style="margin:0">還沒有紀錄。學生玩過一關就會出現在這裡。</p>') +
            '<div class="ac"><button class="b s" data-goto="ch" data-id="' + s.studentId + '">看每個字</button><button class="b s" data-goto="rc" data-id="' + s.studentId + '">聽錄音</button>' + (wk.length ? '<button class="b s red" data-goto="ws" data-id="' + s.studentId + '">印描寫學習單</button>' : '') + '</div></div>';
        }).join('') + '</div>';
      }).join('');
    },
    ch: function () {
      var s = D.st.filter(function (x) { return x.studentId === sel; })[0], h = '<div class="row"><label>學生 ' + stuSel(true) + '</label>' + (s ? '<button class="b red" data-goto="ws" data-id="' + sel + '">印描寫學習單</button><button class="b" id="csv">下載表格</button>' : '') + '</div>';
      if (!s) {
        var m = {}; studs().forEach(function (st) { chars(st.studentId).forEach(function (x) { if (x.s === 'w') (m[x.c] = m[x.c] || []).push(st.nickname); }); });
        var k = Object.keys(m).sort(function (a, b) { return m[b].length - m[a].length; });
        h += k.length ? '<h2 class="gt">全部學生不會念的字（共 ' + k.length + ' 個，越前面越多人不會）</h2><div class="heat">' + k.map(function (c) { return '<div class="ht"><b>' + c + '</b><small>' + m[c].map(esc).join('、') + '</small></div>'; }).join('') + '</div>' : '<div class="em">目前沒有不會念的字紀錄。</div>';
      } else {
        var C = chars(sel); h += C.length ? '<div class="tw"><table><tr><th>生字</th><th>圖</th><th>語詞</th><th>課次</th><th>狀況</th><th>念錯</th><th>念對</th><th>最近聽到</th><th>最近練習</th><th>錄音</th></tr>' + C.map(function (x) {
          var w = word(x.c, s, x.wid), l = x.list[x.list.length - 1], au = x.list.filter(function (a) { return a.audioPath; }).pop(), hd = x.list.filter(function (a) { return a.recognizedText; }).pop();
          return '<tr><td class="c">' + x.c + '</td><td><img src="' + w.im + '" alt="" loading="lazy"></td><td>' + Sheet.mark(w) + '</td><td>' + BN[w.b] + ' ' + w.l + '</td><td><span class="tg ' + x.s + '">' + SN[x.s] + '</span></td><td>' + x.wrong + '</td><td>' + x.ok + '</td><td>' + (hd ? txt(hd) : '') + '</td><td>' + when(l.createdAt) + '</td><td>' + (au ? '<button class="b s" data-play="' + au.attemptId + '">▶ 聽</button>' : '') + '</td></tr>'; }).join('') + '</table></div>' : '<div class="em">' + esc(s.nickname) + ' 還沒有紀錄。</div>';
      }
      $('#pg').innerHTML = h; $('#ss').onchange = function () { sel = this.value; draw(); };
      if ($('#csv')) $('#csv').onclick = function () { var r = [['生字', '語詞', '課次', '狀況', '念錯', '念對', '最近練習']].concat(chars(sel).map(function (x) { var w = word(x.c, s, x.wid); return [x.c, w.p, BN[w.b] + w.l, SN[x.s], x.wrong, x.ok, when(x.at)]; })); var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + r.map(function (l) { return l.join(','); }).join('\n')], { type: 'text/csv' })); a.download = s.nickname + '_生字唸讀.csv'; a.click(); };
    },
    ws: function () {
      var s = D.st.filter(function (x) { return x.studentId === sel; })[0] || studs()[0]; if (!s) { $('#pg').innerHTML = '<div class="em">沒有學生</div>'; return; } sel = s.studentId;
      if (!wsState || wsState.id !== sel) wsState = { id: sel, items: chars(sel).filter(function (x) { return x.s !== 'o'; }).map(function (x) { return { w: word(x.c, s, x.wid), on: x.s === 'w' }; }) };
      var o = JSON.parse(localStorage.getItem('jp-sheet') || 'null') || { size: 2, trace: 3, phrase: true, zy: false };
      $('#pg').innerHTML = '<div class="ws"><div class="wsl"><label>學生 ' + stuSel() + '</label><div>要練的字 <span class="mut">點一下加入或拿掉</span></div><div class="chs" id="cs"></div><div class="row" style="margin:0"><input class="in" id="ad" placeholder="自己加字，例如 灘愈" style="flex:1"><button class="b s" id="adb">加入</button></div>' +
        '<label>從課次加入 <select id="ls"><option value="">選擇課次</option></select></label><label>格子大小 <select id="o1"><option value="1.7">小 1.7 公分</option><option value="2">中 2 公分</option><option value="2.3">大 2.3 公分</option><option value="2.75">特大 2.75 公分</option></select></label><label>描灰字的次數 <select id="o2"><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label><label>加寫語詞 <input type="checkbox" id="o3"></label><label>加注音 <input type="checkbox" id="o4"></label><button class="b pri" id="pr">列印／存成 PDF</button><span class="mut" id="pc"></span></div><div class="prev" id="pv"></div></div>';
      $('#ss').onchange = function () { sel = this.value; draw(); };
      var ls = {}; WORDS.forEach(function (w) { ls[w.b + '|' + w.l] = 1; }); $('#ls').innerHTML += Object.keys(ls).map(function (k) { return '<option value="' + k + '">' + k.replace('|', ' ') + '</option>'; }).join('');
      $('#ls').onchange = function () { var k = this.value.split('|'); add(WORDS.filter(function (w) { return w.b === k[0] && w.l === k[1]; })); this.value = ''; };
      $('#adb').onclick = function () { var no = []; add(Array.from($('#ad').value).filter(function (c) { return /[一-鿿]/.test(c); }).map(function (c) { if (WB[c]) return word(c, s); no.push(c); return { c: c, p: c, im: '', z: '' }; })); $('#ad').value = ''; if (no.length) toast('「' + no.join('') + '」不在字庫，沒有配圖和語詞'); };
      function add(ws) { ws.forEach(function (w) { var h = wsState.items.filter(function (x) { return x.w.c === w.c; })[0]; if (h) h.on = true; else wsState.items.push({ w: w, on: true }); }); ren(); }
      $('#o1').value = o.size; $('#o2').value = o.trace; $('#o3').checked = o.phrase; $('#o4').checked = o.zy;
      ['o1', 'o2', 'o3', 'o4'].forEach(function (i) { $('#' + i).onchange = function () { o = { size: +$('#o1').value, trace: +$('#o2').value, phrase: $('#o3').checked, zy: $('#o4').checked }; localStorage.setItem('jp-sheet', JSON.stringify(o)); ren(); }; });
      function grp() { return [{ name: s.nickname, items: wsState.items.filter(function (x) { return x.on; }).map(function (x) { return x.w; }) }]; }
      function ren() { $('#cs').innerHTML = wsState.items.map(function (x, i) { return '<button class="' + (x.on ? 'on' : '') + '" data-i="' + i + '">' + x.w.c + '</button>'; }).join('') || '<span class="mut">這位學生目前沒有不會念的字，可以從下面自己加。</span>';
        document.querySelectorAll('#cs button').forEach(function (b) { b.onclick = function () { var x = wsState.items[b.dataset.i]; x.on = !x.on; ren(); }; }); var h = Sheet.html(grp(), o); $('#pv').innerHTML = h || '<div class="em">選字後會在這裡預覽</div>'; $('#pc').textContent = grp()[0].items.length + ' 個字，' + document.querySelectorAll('#pv .sp').length + ' 張 A4'; }
      $('#pr').onclick = function () { if (!grp()[0].items.length) return toast('請先選字'); Sheet.print(grp(), o); }; ren();
    },
    rc: function () {
      var l = atts(sel).slice(0, 150), nm = {}; D.st.forEach(function (s) { nm[s.studentId] = s.nickname; });
      $('#pg').innerHTML = '<div class="row"><label>學生 ' + stuSel(true) + '</label><span class="mut">AI 判斷不對時，按「念對」或「念錯」就會改過來。「音近算對」是 AI 聽到很像的音（例如鷹、音），建議聽一下。最多顯示最近 150 筆。</span></div>' + (l.length ? '<div class="tw"><table><tr><th>時間</th><th>學生</th><th>生字</th><th>語詞</th><th>挑戰</th><th>AI 聽到</th><th>結果</th><th>錄音</th><th>老師改判</th></tr>' + l.map(function (a) {
        var r = res(a), w = word(a.char, null, a.wordId), k = Judge.isCorrect(r) ? (a.usedAudio === true ? ['m', '跟念正確'] : ['', '念對']) : r === 'wrong' || r === 'retry' ? ['w', '念錯'] : ['q', '待確認'];
        var nr = nearOf(a); if (nr && Judge.isCorrect(r) && !a.teacherResult && a.usedAudio !== true) k = ['m', '音近算對'];
        return '<tr><td>' + when(a.createdAt) + '</td><td>' + esc(nm[a.studentId]) + '</td><td class="c">' + a.char + '</td><td>' + esc(w.p) + '</td><td>' + kind(a) + '</td><td>' + txt(a) + '</td><td><span class="tg ' + k[0] + '">' + k[1] + '</span>' + (a.teacherResult ? ' <span class="mut">老師已改</span>' : '') + '</td><td>' + (a.audioPath ? '<button class="b s" data-play="' + a.attemptId + '">▶ 聽</button>' : '') + '</td><td style="white-space:nowrap"><button class="b s" data-rv="correct" data-id2="' + a.attemptId + '">念對</button> <button class="b s" data-rv="wrong" data-id2="' + a.attemptId + '">念錯</button></td></tr>'; }).join('') + '</table></div>' : '<div class="em">還沒有錄音紀錄。</div>');
      $('#ss').onchange = function () { sel = this.value; draw(); };
    },
    st: function () {
      $('#pg').innerHTML = '<div class="qr"><img src="qr.png" alt="學生端 QR 碼"><div><h2>學生端入口</h2><p>平板掃描就能玩，換哪一台都會讀到同一份進度。</p><p><a href="./" target="_blank">' + location.href.replace(/teacher\.html.*/, '') + '</a></p></div></div><h2 class="gt">學生</h2><div class="tw"><table><tr><th>姓名</th><th>年級</th><th>預設挑戰</th><th>金幣</th></tr>' + studs().map(function (s) {
        return '<tr><td>' + esc(s.nickname) + '</td><td>' + (grade(s) || '試玩') + '</td><td><select data-rm="' + s.studentId + '"><option value="phrase">念語詞</option><option value="char"' + ((s.settings || {}).readMode === 'char' ? ' selected' : '') + '>念生字</option></select></td><td>' + s.wallet.coins + '</td></tr>'; }).join('') + '</table></div><p class="mut">學生每次出發前都可以自己改挑戰和難度，這裡是第一次的預設，也會套用到生字冒險谷。單一個字的發音很短，AI 比較容易聽錯，「念生字」建議搭配聽錄音。</p><div class="row"><input class="in" id="nn" placeholder="新學生姓名"><select id="ng"><option>四年級</option><option>五年級</option></select><button class="b" id="na">新增學生</button></div>';
      document.querySelectorAll('[data-rm]').forEach(function (e) { e.onchange = function () { var s = D.st.filter(function (x) { return x.studentId === e.dataset.rm; })[0]; s.settings = Object.assign({}, s.settings, { readMode: e.value }); call('saveStudent', { student: s }).then(function () { toast('已更新 ' + s.nickname); }, function (x) { toast(x.message); }); }; });
      $('#na').onclick = function () { var n = $('#nn').value.trim(); if (!n) return toast('請輸入姓名'); call('saveStudent', { student: { nickname: n, consent: true, settings: { grade: $('#ng').value } } }).then(function () { toast('已新增 ' + n); return load(); }, function (x) { toast(x.message); }); };
    }
  };
  function kind(a) { var m = /^jump_([cp])([123])_/.exec(a.sessionId); return m ? (m[1] === 'c' ? '念生字' : '念語詞') + '<br><span class="mut">' + ['', '簡單', '普通', '困難'][m[2]] + '</span>' : ''; }
  function nearOf(a) { var l = Array.isArray(a.alternatives) ? a.alternatives : []; return l[0] && l[0].engine === 'near' ? l[0] : null; }
  function txt(a) { var nr = nearOf(a); if (nr) return esc(nr.heard) + '<br><span class="mut">音近，請聽錄音</span>'; return a.recognizedText === '不不不' ? '（按了「我不會念」）' : esc(a.recognizedText || '（沒有聽到）'); }
  var pl = new Audio();
  document.addEventListener('click', function (e) {
    var n = e.target.closest('[data-play]'), b; if (n) { n.textContent = '讀取中'; call('getAudio', { attemptId: n.dataset.play }).then(function (r) { pl.src = 'data:' + String(r.mime).split(';')[0] + ';base64,' + r.b64; n.textContent = '▶ 播放中'; pl.onended = function () { n.textContent = '▶ 聽'; }; return pl.play(); }).catch(function (x) { n.textContent = '▶ 聽'; toast('播放失敗：' + x.message); }); }
    b = e.target.closest('[data-rv]'); if (b) { b.disabled = true; call('review', { attemptId: b.dataset.id2, result: b.dataset.rv }).then(function () { D.at.forEach(function (a) { if (a.attemptId === b.dataset.id2) { a.finalResult = a.teacherResult = b.dataset.rv; } }); toast('已改判'); draw(); }, function (x) { b.disabled = false; toast(x.message); }); }
  });
  if (T) start();
})();
