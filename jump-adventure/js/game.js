/* 生字跳跳冒險：學生端流程 */
(function () {
  var $ = function (s) { return document.querySelector(s); }, esc = Sheet.esc;
  var LS = { get: function (k, d) { try { var v = JSON.parse(localStorage.getItem('jp-' + k)); return v == null ? d : v; } catch (e) { return d; } }, set: function (k, v) { try { localStorage.setItem('jp-' + k, JSON.stringify(v)); } catch (e) {} } };
  var HN = ['', '狐狸劍士', '兔兔魔法師', '小熊大力士', '貓咪忍者', '小虎拳士', '企鵝騎士', '熊貓武士', '柴犬勇者'];
  var S = { me: null, token: '', hero: 1, bank: '', mine: {}, words: [], title: '', num: LS.get('num', 6), kind: '', lv: LS.get('lv', 2) }, G = null;
  // 難度：tries 幾次機會後示範、pic 圖片、sec 聽多久
  var LV = { 1: { n: '簡單', tries: 3, pic: 'auto', sec: 8, t: '有圖片提示，有 3 次機會' }, 2: { n: '普通', tries: 2, pic: 'btn', sec: 6, t: '想看圖再按，有 2 次機會' }, 3: { n: '困難', tries: 1, pic: '', sec: 5, t: '沒有圖片，5 秒內念出來，只有 1 次機會' } };
  function pick(a, k) { var i; do { i = Math.floor(Math.random() * a.length); } while (a.length > 1 && i === pick[k]); pick[k] = i; return i; }
  var YES = ['答對了！', '太棒了！', '好厲害！', '念得好清楚！', '你好會念！', '讚！繼續前進！'], NO = ['差一點點，再試一次！', '沒關係，慢慢念！', '加油，你可以的！', '看清楚，再念一次！'];
  var GRADE = { '四年級': ['四上', '基礎字'], '五年級': ['五上', '基礎字'] }, BN = { '四上': '四年級上', '五上': '五年級上', '基礎字': '基礎字' };

  // ---------- 小工具 ----------
  function show(id) { document.querySelectorAll('.scr').forEach(function (x) { x.classList.toggle('show', x.id === id); }); $('#' + id).scrollTop = 0; }
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 3200); }
  function dlg(html) { $('#dlg').innerHTML = html; $('#ov').hidden = false; }
  $('#ov').onclick = function (e) { if (e.target === this || e.target.dataset.x != null) this.hidden = true; };
  function face(i) { return 'img/face' + i + '.webp'; }
  function drawHero(cv, i, f, bob) {
    var c = cv.getContext('2d'), I = Engine.load('img/hero' + i + '.webp'); I.then(function (im) { if (!im) return; var A = ATLAS['hero' + i], q = A.f[f], s = cv.height * .78 / A.ref; c.clearRect(0, 0, cv.width, cv.height); c.save(); c.translate(cv.width / 2, cv.height - 6 - (bob || 0)); c.drawImage(im, q[0], q[1], q[2], q[3], -(q[4] * .5 + q[2] * .25) * s, -q[3] * s, q[2] * s, q[3] * s); c.restore(); });
  }
  function mark(w) { return esc(w.p).split(w.c).join('<em>' + w.c + '</em>'); }
  document.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { Snd.unlock(); if (b.id !== 'bMic') Snd.fx('tap'); } var g = e.target.closest('[data-go]'); if (g) { if (g.dataset.go === 'login') loadWho(); show(g.dataset.go); } }, true);
  document.querySelectorAll('.cn').forEach(function (e) { var f = ATLAS.items.f[0], k = 36 / f[2]; e.style.background = 'url(img/items.webp) ' + (-f[0] * k) + 'px ' + (-f[1] * k) + 'px/' + ATLAS.items.w * k + 'px ' + ATLAS.items.h * k + 'px no-repeat'; });

  // ---------- 1 選名字 ----------
  function loadWho() {
    render(LS.get('who', []));
    API.call('studentList', {}).then(function (l) { l = l.filter(function (s) { return GRADE[s.grade] || s.nickname === '測試者'; }); LS.set('who', l); render(l); }, function () { if (!LS.get('who', []).length) $('#who').innerHTML = '<p style="text-align:center;padding:20px">連不上網路，請檢查 Wi-Fi 再試一次。<br><button class="btn sm" onclick="location.reload()">重新整理</button></p>'; });
    function render(l) {
      if (!l.length) { $('#who').innerHTML = '<p style="text-align:center;padding:24px">名單讀取中…</p>'; return; }
      $('#who').innerHTML = ['四年級', '五年級', ''].map(function (g) {
        var m = l.filter(function (s) { return g ? s.grade === g : !GRADE[s.grade]; }); if (!m.length) return '';
        return '<div class="gr">' + (g || '老師試玩') + '</div><div class="nms">' + m.map(function (s, k) { return '<button class="nm" data-id="' + esc(s.studentId) + '">' + '<img src="' + face(LS.get('hero-' + s.studentId, (l.indexOf(s) % 8) + 1)) + '" width="60" height="60" alt="">' + esc(s.nickname) + '</button>'; }).join('') + '</div>';
      }).join('');
      document.querySelectorAll('.nm').forEach(function (b) { b.onclick = function () { login(l.filter(function (s) { return s.studentId === b.dataset.id; })[0], b); }; });
    }
  }
  function login(s, b) {
    if (login.busy) return; login.busy = true; b.style.opacity = .5; toast('正在讀取 ' + s.nickname + ' 的冒險紀錄…');
    var code = s.needCode ? prompt('請輸入登入碼') : '';
    API.call('studentLogin', { studentId: s.studentId, code: code || '' }).then(function (r) {
      $('#toast').classList.remove('on'); S.token = r.token; S.me = r.me; S.me.grade = s.grade; S.hero = LS.get('hero-' + s.studentId, 1); S.bank = ''; S.mine = {}; refresh(); heroes(); show('pick');
    }).catch(function (e) { toast(e.message); }).then(function () { login.busy = false; b.style.opacity = 1; });
  }
  $('#qrBtn').onclick = function () { dlg('<h2>掃描開始冒險</h2><img class="qr" src="qr.png" alt="學生端 QR 碼"><div class="row"><button class="btn sm" data-x>關閉</button></div>'); };

  // ---------- 2 選角色 ----------
  var pvT = 0;
  function heroes() {
    $('#heroes').innerHTML = HN.slice(1).map(function (n, i) { return '<button class="hc" data-h="' + (i + 1) + '" aria-label="' + n + '"><canvas width="180" height="180"></canvas></button>'; }).join('');
    document.querySelectorAll('.hc').forEach(function (b) { drawHero(b.querySelector('canvas'), +b.dataset.h, 3); b.onclick = function () { S.hero = +b.dataset.h; Snd.fx('jump'); sel(); }; });
    function sel() { document.querySelectorAll('.hc').forEach(function (b) { b.classList.toggle('on', +b.dataset.h === S.hero); }); $('#pvN').textContent = HN[S.hero]; pose = 0; }
    var pose = 0; clearInterval(pvT); sel();
    pvT = setInterval(function () { if (!$('#pick').classList.contains('show')) return; pose++; var p = pose % 24, f = p < 12 ? p % 2 : p < 18 ? 2 : p < 21 ? 4 : 3; drawHero($('#pv'), S.hero, f, p >= 12 && p < 18 ? Math.sin((p - 12) / 6 * 3.14) * 34 : p < 12 ? Math.abs(Math.sin(p * 1.5)) * 12 : 0); }, 110);
  }
  $('#pickOk').onclick = function () { LS.set('hero-' + S.me.studentId, S.hero); toMap(); };

  // ---------- 3 地圖 ----------
  function refresh() { // 從雲端讀最新進度（換載具也一樣）
    var t = S.token;
    return Promise.all([API.call('myWords', { token: t }), API.call('me', { token: t })]).then(function (r) {
      if (t !== S.token) return; S.mine = {}; r[0].forEach(function (x) { S.mine[x.char] = x; }); var g = S.me.grade; S.me = r[1]; S.me.grade = g; if ($('#map').classList.contains('show')) map();
    }).catch(function () {});
  }
  function OK(c) { var m = S.mine[c]; return m && m.independent > 0 && m.last !== 'wrong' && m.last !== 'retry'; }
  function weakList() { var B = banks(), seen = {}; return WORDS.filter(function (w) { var m = S.mine[w.c]; if (!m || B.indexOf(w.b) < 0 || seen[w.c] || !m.wrong || OK(w.c)) return false; seen[w.c] = 1; return true; }); }
  function banks() { return GRADE[S.me.grade] || ['四上', '五上', '基礎字']; }
  function toMap() { map(); show('map'); }
  function map() {
    $('#mpFace').src = face(S.hero); $('#mpName').textContent = S.me.nickname + ' 的冒險地圖'; $('#mpCoin').textContent = S.me.wallet.coins;
    var B = banks(); if (B.indexOf(S.bank) < 0) S.bank = LS.get('bank-' + S.me.studentId, B[0]); if (B.indexOf(S.bank) < 0) S.bank = B[0];
    $('#banks').innerHTML = B.map(function (b) { return '<button class="tab' + (b === S.bank ? ' on' : '') + '" data-b="' + b + '">' + BN[b] + '</button>'; }).join('');
    document.querySelectorAll('.tab').forEach(function (b) { b.onclick = function () { S.bank = b.dataset.b; LS.set('bank-' + S.me.studentId, S.bank); map(); }; });
    var wk = weakList();
    $('#weakBar').innerHTML = wk.length ? '<div class="weak"><div class="cs"><small>再練一下就會了（' + wk.length + ' 個字）</small>' + wk.slice(0, 16).map(function (w) { return w.c; }).join('') + '</div><button class="btn go sm" id="wkGo">特訓關卡</button><button class="btn y sm" id="wkPr">描寫學習單</button></div>' : '';
    if (wk.length) { $('#wkGo').onclick = function () { choose(wk, '特訓關卡'); }; $('#wkPr').onclick = function () { prn(wk); }; }
    var L = [], by = {}; WORDS.forEach(function (w) { if (w.b !== S.bank) return; if (!by[w.l]) { by[w.l] = []; L.push(w.l); } by[w.l].push(w); });
    $('#lessons').innerHTML = L.map(function (l) { var ws = by[l], d = ws.filter(function (w) { return OK(w.c); }).length, st = d === ws.length ? '★' : ''; return '<button class="lc" data-l="' + l + '"><b>' + l + '</b><div class="cs">' + ws.slice(0, 5).map(function (w) { return w.c; }).join('') + '</div><div class="pb"><i style="width:' + d / ws.length * 100 + '%"></i></div><small>會念 ' + d + '／' + ws.length + '</small><span class="st" style="color:#ffcb2e">' + st + '</span></button>'; }).join('');
    document.querySelectorAll('.lc').forEach(function (b) { b.onclick = function () { choose(by[b.dataset.l], (S.bank === '基礎字' ? '' : BN[S.bank] + ' ') + b.dataset.l); }; });
  }
  function prn(ws) { toast('學習單準備中…'); Sheet.print([{ name: S.me.nickname, items: ws }], LS.get('sheet', {})); }
  $('#setBtn').onclick = function () {
    dlg('<h2>設定</h2><label>音效<input type="checkbox" id="s1"></label><label>背景音樂<input type="checkbox" id="s2"></label><label>走到生字自動開始聽<input type="checkbox" id="s3"></label><p id="mt"></p><div class="row"><button class="btn y sm" id="s4">麥克風測試</button><button class="btn sm" data-x>完成</button></div>');
    $('#s1').checked = Snd.cfg.sfx; $('#s2').checked = Snd.cfg.bgm; $('#s3').checked = LS.get('auto', true);
    $('#s1').onchange = function () { Snd.cfg.sfx = this.checked; Snd.save(); }; $('#s2').onchange = function () { Snd.cfg.bgm = this.checked; Snd.save(); }; $('#s3').onchange = function () { LS.set('auto', this.checked); };
    $('#s4').onclick = function () { Voice.prime(); $('#mt').innerHTML = '請念「沙灘」…<span class="vu"><i id="vu"></i></span>'; Voice.start({ maxSec: 5, onLevel: function (v) { var e = $('#vu'); if (e) e.style.width = v * 100 + '%'; } }).then(function (r) { var a = r.alternatives.map(function (x) { return x.text; }).join('、'); $('#mt').textContent = '瀏覽器聽到：' + (a || '（沒有）') + '，AI 再聽一次…'; return hear({ c: '灘', p: '沙灘' }, r).then(function (x) { $('#mt').innerHTML = '音量：' + (r.silent ? '沒有收到聲音 ❌' : r.quiet ? '有點小，請靠近一點 ⚠' : '清楚 ✔') + '<br>瀏覽器聽到：' + esc(a || '（沒有）') + '<br>AI 聽到：' + esc(x && x.text || (hear.err || '（沒有）')) + '<br><button class="btn sm" id="mtP">播放錄到的聲音</button>'; $('#mtP').onclick = function () { r.audio.then(function (a) { new Audio(URL.createObjectURL(a.blob)).play(); }); }; }); }).catch(function (e) { $('#mt').textContent = e.message; }).then(function () { Voice.leave(); }); };
  };

  // ---------- 4 選場景 ----------
  function choose(ws, title) {
    S.words = ws; S.title = title;
    $('#scenes').innerHTML = Object.keys(Engine.SCENES).map(function (k) { return '<button class="sc2" data-s="' + k + '"><div style="background-image:url(img/th' + k + '.webp)"></div><span>' + Engine.SCENES[k].n + '</span></button>'; }).join('');
    document.querySelectorAll('.sc2').forEach(function (b) { b.onclick = function () { begin(+b.dataset.s); }; });
    var N = [6, 10, 0]; if (N.indexOf(S.num) < 0) S.num = 6;
    $('#nums').innerHTML = N.map(function (n) { return n && n >= ws.length ? '' : '<button data-n="' + n + '">' + (n ? n + ' 個字' : '全部 ' + ws.length + ' 個') + '</button>'; }).join('');
    function mk() { var bs = [].slice.call(document.querySelectorAll('#nums button')), hit = bs.filter(function (b) { return +b.dataset.n === S.num; })[0] || bs[bs.length - 1]; bs.forEach(function (b) { b.classList.toggle('on', b === hit); b.onclick = function () { S.num = +b.dataset.n; LS.set('num', S.num); mk(); }; }); }
    mk();
    S.kind = LS.get('kind-' + S.me.studentId, '') || ((S.me.settings || {}).readMode === 'char' ? 'c' : 'p');
    function cfg() {
      document.querySelectorAll('#kinds button').forEach(function (b) { b.classList.toggle('on', b.dataset.k === S.kind); b.onclick = function () { S.kind = b.dataset.k; LS.set('kind-' + S.me.studentId, S.kind); cfg(); }; });
      document.querySelectorAll('#lvs button').forEach(function (b) { b.classList.toggle('on', +b.dataset.v === S.lv); b.onclick = function () { S.lv = +b.dataset.v; LS.set('lv', S.lv); cfg(); }; });
      $('#lvTip').textContent = (S.kind === 'c' ? '念生字：只看一個字。' : '念語詞：把整個語詞念出來。') + LV[S.lv].n + '：' + LV[S.lv].t + '。';
    }
    cfg(); show('scene');
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }

  // ---------- 5 遊戲 ----------
  Engine.init($('#cv'));
  function begin(sc) {
    // 還不會念的字先出現，再補其他字
    var ws = shuffle(S.words), a = ws.filter(function (w) { return !OK(w.c); }), b = ws.filter(function (w) { return OK(w.c); }); ws = a.concat(b); if (S.num && S.num < ws.length) ws = ws.slice(0, S.num); ws = shuffle(ws);
    var st = S.me.settings || {};
    var g = G = { id: uid('jump_' + S.kind + S.lv + '_'), lv: LV[S.lv], ws: ws, i: 0, sc: sc, coins: 0, shown: 0, combo: 0, max: 0, streak: 0, t0: Date.now(), per: ws.map(function () { return { n: 0, wrong: 0, demo: false, res: '' }; }), state: 'load', phrase: S.kind === 'p', strict: st.strictness || 'normal', maxSec: LV[S.lv].sec, end: false };
    $('#gCoin').textContent = 0; $('#gBar').style.width = 0; $('#gFace').src = face(S.hero); $('#gFace').style.left = 0; $('#gCombo').hidden = true; $('#card').hidden = $('#ctl').hidden = $('#picpop').hidden = true; $('#say').textContent = '';
    show('play'); Voice.prime(); Snd.mute(false);
    API.call('startSession', { token: S.token, sessionId: g.id, taskId: '', mode: 'jump', totalWords: ws.length }).catch(function () {});
    var mic = Voice.ensureMic().catch(function (e) { micErr(e.message); });
    Promise.all([Engine.start({ hero: S.hero, scene: sc, words: ws, label: function (w) { return g.phrase ? w.p : w.c; }, onCoin: function () { if (G !== g) return; g.shown = Math.min(g.coins, g.shown + 1); $('#gCoin').textContent = g.shown; } }), mic, document.fonts ? document.fonts.load('60px Iansui', '生') : 0]).then(function () {
      if (G !== g) return; Engine.setHud($('#hudCoin .cn')); return countdown(g);
    }).then(function () { if (G !== g) return; Snd.bgm(sc); next(g); });
  }
  function countdown(g) {
    var c = $('#cnt'); c.hidden = false; Snd.fx('go');
    return ['預備', '出發！'].reduce(function (p, t, i) { return p.then(function () { if (G !== g) return; c.innerHTML = '<span>' + t + '</span>'; return new Promise(function (r) { setTimeout(r, i ? 650 : 600); }); }); }, Promise.resolve()).then(function () { c.hidden = true; });
  }
  function say(t) { $('#say').textContent = t || ''; }
  function mic(m) { $('#bMic').className = 'mic ' + m; }
  function prog(g) { var k = g.i / g.ws.length * 100; $('#gBar').style.width = k + '%'; $('#gFace').style.left = k + '%'; }
  function next(g) {
    if (G !== g || g.end) return; prog(g);
    $('#card').hidden = $('#ctl').hidden = $('#picpop').hidden = $('#gTm').hidden = true; say('');
    if (g.i >= g.ws.length) return over(g);
    g.state = 'run';
    Engine.approach(g.i).then(function () {
      if (G !== g || g.end) return; var w = g.ws[g.i];
      $('#gChar').innerHTML = g.phrase ? mark(w) : w.c; $('#gPh').innerHTML = ''; $('#card').className = 'card' + (g.phrase ? ' pw n' + Math.min(4, Array.from(w.p).length) : ''); $('#card').hidden = false; $('#ctl').hidden = false; $('#bNo').hidden = false; $('#bPic').hidden = g.lv.pic !== 'btn'; if (g.lv.pic === 'auto') { g.per[g.i].pic = true; pic(w, true); } g.shownAt = Date.now(); g.quiet = 0;
      ask(g);
    });
  }
  function ask(g) { g.state = 'ready'; if (LS.get('auto', true) && !g.noMic) listen(g); else { mic('idle'); say(g.phrase ? '按麥克風，念出整個語詞' : '按麥克風，念出這個字'); } }
  function listen(g) {
    if (G !== g || g.state !== 'ready') return; var w = g.ws[g.i], t0 = Date.now(), p = g.per[g.i];
    Snd.stop(); Snd.fx('listen'); g.state = 'rec'; mic('rec'); say(p.demo ? '換你念一次' : g.phrase ? '我在聽，念出整個語詞！' : '我在聽，念出這個字！'); if (g.lv === LV[3] && !p.demo) { $('#gTm').hidden = false; $('#gTm').innerHTML = '<i style="animation-duration:' + g.maxSec + 's"></i>'; }
    g.token = {}; var tk = g.token; Voice.prime();
    pause(300).then(function () { if (g.token !== tk || G !== g) return new Promise(function () {}); Snd.mute(true); return Voice.start({ maxSec: g.maxSec, onLevel: function (v) { $('#bMic').style.setProperty('--lv', 1 + v * .5); }, onSpeech: function () { if (g.token === tk && g.state === 'rec') say('有聽到你的聲音！'); },
      onInterim: function (t) { return !short(g, w, [{ text: t }]) && Judge.isCorrect(Judge.judge(w.c, w.a, [{ text: t, confidence: .9 }], { strictness: g.strict, phrase: w.p }).result); } }); })
      .then(function (r) { if (g.token !== tk) return; Snd.mute(false); heard(g, r, t0 - g.shownAt); })
      .catch(function (e) { Snd.mute(false); if (G !== g) return; g.noMic = true; g.state = 'ready'; mic('idle'); micErr(e.message); });
  }
  // 念語詞時，只念到一個字不算念完：還要聽到語詞裡的其他字（音近就算）
  function short(g, w, alts) {
    if (!g.phrase) return false; var o = Array.from(w.p).filter(function (c) { return c !== w.c; }); if (!o.length) return false;
    return !alts.some(function (a) { return Array.from(String(a.text || '')).filter(function (c) { return /[一-鿿]/.test(c); }).length >= Array.from(w.p).length && o.some(function (c) { return Judge.judge(c, null, [{ text: a.text, confidence: .9 }], { strictness: 'normal' }).result !== 'wrong'; }); });
  }
  function hear(w, r) { // 瀏覽器沒聽到或判錯時，請雲端 AI 再聽一次
    if (API.mode !== 'cloud') return Promise.resolve(null); var n = Array.from(w.p).length, k = n > 1 && (!G || G.phrase) ? 'phrase' : 'char';
    return r.audio.then(function (a) { return a.b64 ? Promise.race([API.call('asr', { token: S.token, b64: a.b64, mime: a.mime, target: w.c, kind: k, n: k === 'phrase' ? n : 1 }), new Promise(function (r) { setTimeout(r, 9000); })]) : null; })
      .then(function (x) { hear.err = x && x.error ? (/429|quota/i.test(x.error) ? '（AI 今天的免費次數用完了）' : '（AI 暫時連不上）') : ''; if (!x || x.disabled || x.error || !(x.text || x.zhuyin)) return null; var z = String(x.zhuyin || '').trim().split(/\s+/); return { text: x.text || '', z: z.length === 1 ? z[0] : z.length === n ? z[Array.from(w.p).indexOf(w.c)] : '' }; }, function () { return null; });
  }
  function heard(g, r, resp) {
    if (G !== g || g.end) return; var w = g.ws[g.i], p = g.per[g.i], opt = { strictness: g.strict, phrase: w.p }, j = Judge.judge(w.c, w.a, r.alternatives, opt);
    g.state = 'judge'; mic('busy'); $('#gTm').hidden = true;
    var att = { attemptId: uid('a_') + Math.random().toString(36).slice(2, 6), sessionId: g.id, taskId: 'free', mode: 'jump', wordId: w.id, char: w.c, alternatives: r.alternatives, asrError: r.asrError, silent: r.silent, usedZhuyin: false, usedAudio: p.demo, usedImage: !!p.pic, responseMs: resp, totalWords: g.ws.length, clientAt: new Date().toISOString() };
    function done(res) {
      if (res !== 'no_speech') r.audio.then(function (a) { att.audioMime = a.mime; att.audioMs = a.durMs; if (a.b64) att.audioB64 = a.b64; return API.queueAttempt(S.token, att); }).catch(function () {});
      result(g, res);
    }
    function part(res, alts) { if (Judge.isCorrect(res) && !p.demo && short(g, w, alts) && !p.part) { p.part = 1; r.audio.catch(function () {}); g.state = 'ready'; mic('idle'); Snd.fx('retry'); say('念對一個字了！把整個語詞念完'); setTimeout(function () { if (G === g && g.state === 'ready') ask(g); }, 1500); return true; } }
    // 音近：簡單、普通直接算對；困難再請他念一次。紀錄會標「音近」，老師可以聽錄音確認
    function near(alts, z) {
      var h = Near.hit(w, alts, z, g.phrase); if (!h) return false;
      if (g.lv === LV[3] && !p.demo && !p.near) { p.near = 1; g.state = 'ready'; mic('idle'); Snd.fx('retry'); say('很接近了！再念清楚一次'); setTimeout(function () { if (G === g && g.state === 'ready') ask(g); }, 1300); return true; }
      att.alternatives = [{ text: g.phrase ? w.p : w.c, confidence: .6, engine: 'near', heard: h }].concat(alts).slice(0, 6); done('homophone'); return true;
    }
    if (Judge.isCorrect(j.result) && !short(g, w, r.alternatives)) return done(j.result);
    if (r.silent && !r.alternatives.length) return done('no_speech'); g.soft = r.quiet;
    say('仔細聽一聽…');
    hear(w, r).then(function (x) {
      if (G !== g || g.end) return;
      if (x) { att.alternatives = r.alternatives.concat(x.text ? [{ text: x.text, confidence: .75, engine: 'gemini' }] : []); var jr = Judge.judge(w.c, w.a, att.alternatives, Object.assign({ heardZhuyin: x.z }, opt)).result; if (part(jr, att.alternatives)) return; if (!Judge.isCorrect(jr) && near(att.alternatives, x.z)) return; return done(jr); }
      if (part(j.result, r.alternatives)) return;
      if (!Judge.isCorrect(j.result) && near(r.alternatives, '')) return;
      done(r.alternatives.length ? j.result : r.levelKnown ? 'uncertain' : 'no_speech');
    });
  }
  function result(g, res) {
    if (G !== g || g.end) return; var w = g.ws[g.i], p = g.per[g.i];
    if (Judge.isCorrect(res)) { p.n++; return good(g, false); }
    if (res === 'no_speech' || res === 'uncertain') { // 沒聽清楚：不算錯
      g.quiet++; if (p.demo && g.quiet >= 2) return good(g, true);
      g.state = 'ready'; mic('idle'); say(res === 'no_speech' ? '沒有聽到聲音，按麥克風再念一次' : '沒有聽清楚，按麥克風再念一次'); if (g.quiet === 1 && LS.get('auto', true)) { say(res === 'no_speech' ? '沒有聽到聲音，靠近平板再念一次' : g.soft ? '聲音有點小，靠近一點再念一次' : '沒有聽清楚，再念一次'); setTimeout(function () { if (G === g && g.state === 'ready') listen(g); }, 1300); } return;
    }
    p.n++; p.wrong++; g.combo = g.streak = 0; $('#gCombo').hidden = true; Engine.setCombo(0);
    if (p.demo) return good(g, true); // 跟念過了就往前走，仍記成還不會
    $('#card').classList.remove('no'); void $('#card').offsetWidth; $('#card').classList.add('no'); Engine.wrong(); Snd.fx('retry');
    if (p.wrong >= g.lv.tries) return demo(g);
    var ni = pick(NO, 'n'); cheer(NO[ni], 0); say('還有 ' + (g.lv.tries - p.wrong) + ' 次機會'); g.state = 'demo'; mic('busy'); g.quiet = 0;
    pause(420).then(function () { if (G === g) return Snd.ui('no' + ni, NO[ni]); }).then(function () { if (G === g && g.state === 'demo') ask(g); });
  }
  function demo(g) { // 示範：先聽，再跟著念
    var w = g.ws[g.i], p = g.per[g.i]; p.demo = true; g.quiet = 0; g.state = 'demo'; mic('busy'); say('聽老師念'); cheer('沒關係，我們一起學！', 0); $('#bNo').hidden = true; if (!g.phrase) $('#gPh').innerHTML = mark(w); pic(w, true);
    pause(420).then(function () { if (G === g) return Snd.ui('together', '沒關係，我們一起學'); }).then(function () { if (G === g) return Snd.word(w); }).then(function () { if (G !== g) return; return Snd.ui('follow', '跟著我念一次'); }).then(function () { if (G === g && g.state === 'demo') ask(g); });
  }
  function good(g, soft) {
    var p = g.per[g.i], n = p.demo || soft ? 3 : p.n <= 1 ? 10 : 8; p.res = p.demo || soft ? 'need' : p.wrong ? 'ok2' : 'ok'; g.state = 'act'; g.coins += soft ? 0 : n;
    $('#ctl').hidden = $('#picpop').hidden = true; $('#card').classList.remove('no'); $('#card').classList.add('ok'); if (!g.phrase) $('#gPh').innerHTML = mark(w0(g)); say('');
    if (!p.demo && !soft) { g.combo++; g.max = Math.max(g.max, g.combo); if (p.n === 1) { g.streak++; if (g.streak % 3 === 0) { g.coins += 10; n = 16; } } else g.streak = 0; }
    // 答對音效＋鼓勵語音
    var yi = pick(YES, 'y'), vk = 'yes' + yi, vt = YES[yi]; if (p.demo || soft) { vk = 'follow_ok'; vt = '有進步！記住它喔！'; } else if (p.wrong) { vk = 'retry_ok'; vt = '你做到了！再試一次就成功！'; } else if (g.combo && g.combo % 3 === 0) { vk = 'combo'; vt = '連續答對，太強了！'; }
    Snd.fx(vk === 'combo' ? 'super' : 'correct'); cheer(vt, 1); pause(480).then(function () { if (G === g) Snd.ui(vk, vt); });
    var c = g.combo; if (c >= 2 && !p.demo) { $('#gCombo').hidden = false; $('#gCombo').textContent = c + ' 連對'; }
    Engine.setCombo(c); g.state = 'act';
    if (c >= 3 && c % 3 === 0 && !p.demo) Engine.pop(c + ' 連對！', '#ffcb2e', true);
    pause(750).then(function () { if (G !== g) return; $('#card').hidden = true; return Engine.perform(g.i, n); }).then(function () { if (G !== g) return; g.shown = g.coins; $('#gCoin').textContent = g.coins; g.i++; next(g); });
  }
  function w0(g) { return g.ws[g.i]; }
  function pause(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function cheer(t, ok) { var e = $('#cheer'); clearTimeout(cheer.t); e.hidden = false; e.className = 'cheer ' + (ok ? 'y' : 'n'); e.innerHTML = '<img src="' + face(S.hero) + '" alt=""><span>' + t + '</span>' + (ok ? '<b class="s1">★</b><b class="s2">★</b><b class="s3">★</b>' : ''); void e.offsetWidth; e.classList.add('go'); cheer.t = setTimeout(function () { e.hidden = true; }, ok ? 1500 : 2300); }
  function pic(w, on) { var b = $('#picpop'); b.innerHTML = '<img src="' + w.im + '" alt="' + esc(w.ip || w.p) + '">'; b.hidden = !on; }
  $('#bMic').onclick = function () { var g = G; if (!g) return; Voice.prime(); if (g.state === 'rec') return Voice.stop(); if (g.state === 'ready') { g.noMic = false; listen(g); } };
  $('#bPic').onclick = function () { if (!G) return; G.per[G.i].pic = true; pic(G.ws[G.i], $('#picpop').hidden); };
  $('#bNo').onclick = function () { // 我不會念：記錄後直接示範
    var g = G; if (!g || (g.state !== 'ready' && g.state !== 'rec')) return; var w = g.ws[g.i], p = g.per[g.i];
    g.token = null; $('#gTm').hidden = true; Voice.stop(); Snd.mute(false); p.n++; p.wrong++; g.combo = g.streak = 0; $('#gCombo').hidden = true; Engine.setCombo(0);
    API.queueAttempt(S.token, { attemptId: uid('a_') + 'no', sessionId: g.id, taskId: 'free', mode: 'jump', wordId: w.id, char: w.c, alternatives: [{ text: '不不不', confidence: 1 }], usedAudio: false, usedImage: !!p.pic, responseMs: Date.now() - g.shownAt, totalWords: g.ws.length, clientAt: new Date().toISOString() }).catch(function () {});
    demo(g);
  };
  function micErr(m) { dlg('<h2>麥克風還沒打開</h2><p>' + esc(m) + '</p><div class="row"><button class="btn sm" data-x>知道了</button></div>'); }
  function leave() { var g = G; $('#cheer').hidden = true; if (g) g.end = true; G = null; Engine.stop(); Snd.bgm(0); Snd.mute(false); Snd.stop(); Voice.leave(); }
  $('#quit').onclick = function () { dlg('<h2>要離開這一關嗎？</h2><div class="row"><button class="btn go sm" id="qY">離開</button><button class="btn sm" data-x>繼續玩</button></div>'); $('#qY').onclick = function () { $('#ov').hidden = true; leave(); refresh(); toMap(); }; };

  // ---------- 6 結果 ----------
  function over(g) {
    g.state = 'end'; $('#gBar').style.width = '100%'; $('#gFace').style.left = '100%'; Snd.bgm(0); Voice.leave();
    Engine.finish().then(function () {
      if (G !== g) return; leave();
      var need = g.ws.filter(function (w, i) { return g.per[i].res === 'need'; }), ok = g.ws.filter(function (w, i) { return g.per[i].res !== 'need'; }), r = ok.length / g.ws.length, st = r >= .9 ? 3 : r >= .6 ? 2 : 1;
      Snd.fx('super'); Snd.ui('end' + st, ['', '完成冒險！練習就會進步！', '過關成功！你好棒！', '太厲害了！你是生字大勇士！'][st]);
      $('#rTitle').textContent = st === 3 ? '太厲害了！' : st === 2 ? '過關成功！' : '完成冒險！'; $('#rStars').innerHTML = '★'.repeat(st) + '<s>' + '★'.repeat(3 - st) + '</s>'; $('#rCoin').textContent = '+' + (g.coins + 20); drawHero($('#rv'), S.hero, 3);
      function wd(w, s) { return '<div class="wd' + (s ? ' s' : '') + '">' + (s ? '' : '<img src="' + w.im + '" alt="">') + '<b>' + w.c + '</b>' + (s ? '' : '<span>' + Sheet.mark(w) + '</span>') + '</div>'; }
      $('#rNeed').innerHTML = need.length ? '<div class="box n"><h3>這些字再練一練<button class="btn y sm" id="rPr">描寫學習單</button><button class="btn go sm" id="rTr">特訓這些字</button></h3><div class="wds">' + need.map(function (w) { return wd(w); }).join('') + '</div></div>' : '';
      $('#rOk').innerHTML = ok.length ? '<div class="box"><h3>我會念 ' + ok.length + ' 個字</h3><div class="wds">' + ok.map(function (w) { return wd(w, 1); }).join('') + '</div></div>' : '';
      if (need.length) { $('#rPr').onclick = function () { prn(need); }; $('#rTr').onclick = function () { choose(need, '特訓關卡'); }; }
      $('#rAgain').onclick = function () { begin(g.sc); }; $('#rMap').onclick = function () { refresh(); toMap(); };
      $('#rKind').textContent = (g.phrase ? '念語詞' : '念生字') + '・' + g.lv.n; show('result'); sync(g);
    });
  }
  function sync(g) { // 等作答都上傳後再結算，老師端才會完整
    var n = 0; (function chk() { API.pending().then(function (k) {
      $('#rSync').textContent = k ? '正在存到雲端…還有 ' + k + ' 筆' : '✔ 已存到雲端'; if (k && n++ < 40) { setTimeout(chk, 1500); return; }
      API.call('finishSession', { token: S.token, sessionId: g.id, maxCombo: g.max, elapsedSec: Math.round((Date.now() - g.t0) / 1000) }).then(refresh, function () {});
    }); })();
  }
  loadWho(); API.flush();
  [['#lgA', 1], ['#lgB', 8]].forEach(function (x) { var c = document.createElement('canvas'); c.width = c.height = 420; Engine.load('img/hero' + x[1] + '.webp').then(function () { drawHero(c, x[1], 2); setTimeout(function () { var e = $(x[0]); e.src = c.toDataURL(); e.classList.add('on'); }, 50); }); });
  window.addEventListener('beforeunload', function () { Voice.leave(); });
  window.__jp = { S: S, get G() { return G; }, heard: heard };
})();
