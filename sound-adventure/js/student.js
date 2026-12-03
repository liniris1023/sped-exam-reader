/* 生字冒險谷：學生端 */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var el = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var HEROES = ['hero1', 'hero2', 'hero3', 'hero4', 'hero5', 'hero6'];
  var HERO_NAMES = ['紅帽劍士', '星光魔法師', '森林弓箭手', '藍月法師', '火焰拳師', '黃雨衣探險家'];
  var PETS = [['pet_rabbit', '星星小兔', 1], ['pet_cat', '雲朵小貓', 2], ['pet_maple', '楓葉精靈', 3], ['pet_jelly', '彩虹果凍獸', 4], ['pet_dragon', '小火龍', 5], ['pet_penguin', '冰雪企鵝', 6]];
  var MONSTERS = [['mon_jelly', '果凍小怪'], ['mon_tree', '森林樹精'], ['mon_rock', '岩石巨人'], ['mon_dragon', '火焰魔龍'], ['mon_king', '黑夜城堡魔王']];
  var S = { token: localStorage.getItem('sv-token') || '', me: null, tasks: [], pendingTask: new URLSearchParams(location.search).get('task') };

  // ---------- 共用 ----------
  function show(id) { document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('on', s.id === id); }); document.body.classList.toggle('playing', id === 'game'); }
  function toast(msg, ms) { var t = el('div', 'toast', esc(msg)); document.body.appendChild(t); setTimeout(function () { t.remove(); }, ms || 2200); }
  function modal(html) { $('#modalBody').innerHTML = '<button class="close-x" data-close>✕</button>' + html; $('#modal').classList.add('on'); }
  function closeModal() { $('#modal').classList.remove('on'); }
  $('#modal').addEventListener('click', function (e) { if (e.target.id === 'modal' || e.target.hasAttribute('data-close')) closeModal(); });
  function call(a, p) { p = p || {}; p.token = S.token; return API.call(a, p); }
  function handleErr(e) {
    if (e && e.code === 401) { logout(); toast('請重新登入'); return; }
    toast(e && e.message || '發生錯誤');
  }
  var badge = $('#modeBadge');
  badge.textContent = API.mode === 'cloud' ? '☁️ 雲端版' : '🖥️ 本機展示版（資料只存在這台裝置）';
  badge.className = API.mode === 'cloud' ? 'cloud' : '';
  document.addEventListener('pointerdown', function once() { Sound.unlock(); document.removeEventListener('pointerdown', once); });

  // ---------- 登入 ----------
  var chosen = null, code = '';
  function loadWho() {
    API.call('studentList').then(function (list) {
      var box = $('#whoList'); box.innerHTML = '';
      if (!list.length) box.innerHTML = '<p>老師還沒有建立學生帳號</p>';
      var order = ['一年級', '二年級', '三年級', '四年級', '五年級', '六年級', ''];
      list.sort(function (a, b) { return order.indexOf(a.grade || '') - order.indexOf(b.grade || ''); });
      var lastG = null, multi = list.some(function (s) { return s.grade; });
      list.forEach(function (s) {
        if (multi && (s.grade || '') !== lastG) { lastG = s.grade || ''; box.appendChild(el('div', 'gradehead', esc(lastG || '其他'))); }
        var b = el('button', '', '<img src="img/' + esc(s.heroId) + '.png" alt="">' + esc(s.nickname));
        b.onclick = function () {
          Sound.play('tap'); chosen = s; code = '';
          if (!s.needCode) return doLogin(false, true); // 點名字就進入
          renderCode(); $('#loginWho').classList.add('hidden'); $('#loginCode').classList.remove('hidden'); $('#codeTitle').textContent = s.nickname + '，請輸入登入碼';
        };
        box.appendChild(b);
      });
    }).catch(function (e) { $('#whoList').innerHTML = '<p class="err">連不上伺服器：' + esc(e.message) + '</p>'; });
  }
  function renderCode() {
    var sh = $('#codeShow'); sh.innerHTML = '';
    for (var i = 0; i < Math.max(4, code.length); i++) sh.appendChild(el('span', '', code[i] ? '●' : ''));
  }
  (function buildPad() {
    var pad = $('#pad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✔'].forEach(function (k) {
      var b = el('button', '', k);
      if (k === '✔') b.style.background = '#c8f0cf';
      b.onclick = function () {
        Sound.play('tap'); $('#loginErr').textContent = '';
        if (k === '⌫') code = code.slice(0, -1);
        else if (k === '✔') return doLogin();
        else if (code.length < 8) code += k;
        renderCode();
        if (code.length === 4 && chosen) doLogin(true);
      };
      pad.appendChild(b);
    });
  })();
  function doLogin(auto, noCode) {
    if (!code && !noCode) return;
    $('#whoList').style.opacity = .5;
    API.call('studentLogin', { studentId: chosen.studentId, code: code }).then(function (r) {
      $('#whoList').style.opacity = 1;
      S.token = r.token; localStorage.setItem('sv-token', r.token); S.me = r.me; S.lastLevel = r.me.wallet.level;
      pickHero(function () { enterVillage(true); });
    }).catch(function (e) { $('#whoList').style.opacity = 1; if (noCode) { toast(e.message); return; } if (!auto || code.length >= 4) { $('#loginErr').textContent = e.message; code = ''; renderCode(); Sound.play('gentle'); } });
  }
  $('#backWho').onclick = function () { $('#loginCode').classList.add('hidden'); $('#loginWho').classList.remove('hidden'); };
  function logout() { Sound.bgm(false); S.token = ''; localStorage.removeItem('sv-token'); Voice.leave(); show('login'); $('#loginCode').classList.add('hidden'); $('#loginWho').classList.remove('hidden'); loadWho(); }

  var ZY_BANKS = { '注音': 1, '二拼': 1, '三拼': 1 };
  var GRADE_BANKS = { '一年級': ['注音', '二拼', '三拼'], '四年級': ['四上'], '五年級': ['五上', '基礎字'] };
  function zyBank(w) { return w && ZY_BANKS[w.bank] ? w.bank : ''; }
  function myBanks() {
    var st = (S.me && S.me.settings) || {};
    return (st.banks && st.banks.length) ? st.banks : (GRADE_BANKS[st.grade] || null);
  }
  function phraseZy(w) { var m = window.PHRASE_ZY || {}; return m[w.phrase] || ''; }
  function markPhraseZy(w) {
    var zs = phraseZy(w).split(' '), hit = w.phrase.indexOf(w.char);
    return '<span class="zyphrase">' + zs.map(function (z, i) { return '<span class="' + (i === hit ? 'tchar' : '') + '">' + esc(z) + '</span>'; }).join('') + '</span>';
  }
  function phraseMode(w) {
    if (zyBank(w)) return !!(w.phrase && phraseZy(w)); return S.me && (S.me.settings.readMode || 'phrase') === 'phrase' && w.phrase && w.phrase.indexOf(w.char) >= 0 && w.phrase.length > 1; }
  function markPhrase(w) {
    if (!w.phrase) return '';
    return w.phrase.split('').map(function (c) { return c === w.char ? '<b class="tchar">' + esc(c) + '</b>' : esc(c); }).join('');
  }
  // 點名字後：選擇挑戰人物
  function pickHero(next) {
    var html = '<h2>⚔️ ' + esc(S.me.nickname) + '，選擇你的挑戰人物！</h2><div class="who heropick">';
    HEROES.forEach(function (h, i) { html += '<button data-h="' + h + '" class="' + (S.me.heroId === h ? 'sel' : '') + '"><img src="img/' + h + '.png" alt="">' + HERO_NAMES[i] + '</button>'; });
    modal(html + '</div>');
    $('#modalBody .close-x').classList.add('hidden');
    document.querySelectorAll('.heropick button').forEach(function (b) {
      b.onclick = function () {
        S.me.heroId = b.dataset.h; Sound.play('jump'); call('saveLook', { heroId: S.me.heroId, petId: S.me.petId }).catch(function () {});
        b.classList.add('chosen'); setTimeout(function () { closeModal(); next(); }, 450);
      };
    });
  }
  function checkLevelUp(w) {
    if (!w || !S.me) return;
    if (S.lastLevel && w.level > S.lastLevel) {
      var pet = PETS.filter(function (p) { return p[2] === w.level; })[0];
      var b = el('div', 'levelup', '<div class="lv1">LEVEL UP!</div><div class="lv2">Lv.' + w.level + '・' + esc(w.title) + '</div>' + (pet ? '<div class="lv3"><img src="img/' + pet[0] + '.png" alt="">解鎖新寵物：' + pet[1] + '</div>' : ''));
      document.body.appendChild(b); Sound.play('win'); sparks(innerWidth / 2, innerHeight / 2, 40);
      setTimeout(function () { b.remove(); }, 2600);
    }
    S.lastLevel = w.level;
  }

  // ---------- 村莊 ----------
  function applyBodyPrefs() {
    var st = S.me ? S.me.settings : {};
    var local = JSON.parse(localStorage.getItem('sv-anim') || '{}');
    document.body.classList.toggle('lowstim', !!(st.lowStim || local.mode === 'low'));
    document.body.classList.toggle('reduce', local.mode === 'reduce');
  }
  function renderMe() {
    var m = S.me, w = m.wallet;
    $('#vFace').style.backgroundImage = 'url(img/' + m.heroId + '.png)';
    $('#vName').textContent = m.nickname;
    $('#vLv').textContent = 'Lv.' + w.level + ' ' + w.title;
    $('#vExp').style.width = Math.min(100, Math.round(w.expInLevel / w.expToNext * 100)) + '%';
    $('#vCoins').innerHTML = '<img src="img/item_coin.png" alt="金幣">' + w.coins;
    $('#vHero img').src = 'img/' + m.heroId + '.png';
    $('#vPet img').src = 'img/' + m.petId + '.png';
  }
  function setWallet(w) { if (!w || !S.me) return; S.me.wallet = w; renderMe(); checkLevelUp(w); }
  function enterVillage(fresh) {
    applyBodyPrefs(); show('village'); renderMe(); updateSync(); Sound.bgm(!(S.me.settings.lowStim));
    if (fresh) Sound.ui('welcome');
    var st = S.me.settings, simple = !!(S.me.abilityLevel === 'low' || st.simpleHome);
    var items = [
      ['📜', '今日任務', 'orange', openTasks],
      ['🪙', '金幣尋寶', 'green', function () { openPicker('treasure'); }, st.freePractice !== false && st.modes.indexOf('treasure') >= 0 && !simple],
      ['🐉', '魔王討伐', 'red', function () { openPicker('boss'); }, st.freePractice !== false && st.modes.indexOf('boss') >= 0 && !simple],
      ['📖', '生字圖鑑', 'purple', openBook, !simple],
      ['🐰', '我的寵物', '', openLook],
      ['⚙️', '設定', 'gray', openSettings, !simple],
      ['🚪', '登出', 'gray', function () { if (confirm('要登出嗎？')) logout(); }]
    ];
    if (simple) items.splice(1, 0, ['🌲', '開始冒險', 'green', function () { openPicker('treasure'); }, st.freePractice !== false]);
    var menu = $('#vMenu'); menu.innerHTML = ''; menu.classList.toggle('simple', simple);
    items.forEach(function (it) {
      if (it[4] === false) return;
      var b = el('button', 'btn ' + it[2], '<span class="ic">' + it[0] + '</span>' + it[1]);
      b.onclick = function () { Sound.play('tap'); it[3](); };
      menu.appendChild(b);
    });
    call('myTasks').then(function (t) {
      S.tasks = t;
      var n = t.filter(function (x) { return x.status !== 'done'; }).length;
      var first = menu.firstChild; if (first && n) first.innerHTML = '<span class="ic">📜</span>今日任務（' + n + '）';
      if (S.pendingTask) { var tk = t.filter(function (x) { return x.taskId === S.pendingTask; })[0]; S.pendingTask = null; if (tk) startTask(tk); }
    }).catch(handleErr);
  }
  function updateSync() {
    API.pending().then(function (n) {
      var b = $('#vSync');
      b.className = 'syncbox' + (n ? ' warn' : '');
      b.textContent = n ? '⏳ 有 ' + n + ' 筆待上傳' : (API.mode === 'cloud' ? '☁️ 已同步' : '💾 已存在本機');
    });
  }
  API.onQueue(function (ev) {
    if (ev.type === 'uploaded' && ev.result) setWallet(ev.result.wallet);
    updateSync(); if (G) G.onQueue(ev);
  });

  function openTasks() {
    var html = '<h2>📜 今日任務</h2><div class="task-list">';
    if (!S.tasks.length) html += '<p style="text-align:center;font-size:22px">目前沒有任務，去自由練習吧！</p>';
    S.tasks.forEach(function (t, i) {
      html += '<button class="task ' + (t.status === 'done' ? 'done' : '') + '" data-i="' + i + '"><span class="ic">' + (t.mode === 'boss' ? '🐉' : '🪙') + '</span><span style="flex:1"><div class="t">' + esc(t.title) +
        (t.status === 'done' ? ' ✅' : '') + '</div><div class="chars">' + esc(t.words.map(function (w) { return w.char; }).join('')) + '</div><div class="prog"><i style="width:' + Math.round(t.done / Math.max(1, t.total) * 100) + '%"></i></div><div class="s">完成 ' + t.done + ' / ' + t.total + ' 字' + (t.dueAt ? '・期限 ' + esc(t.dueAt.slice(0, 10)) : '') + '</div></span><span class="ic">▶</span></button>';
    });
    modal(html + '</div>');
    document.querySelectorAll('.task').forEach(function (b) { b.onclick = function () { closeModal(); startTask(S.tasks[+b.dataset.i]); }; });
  }
  function startTask(t) {
    var mode = t.mode;
    if (S.me.settings.modes.indexOf(mode) < 0) mode = S.me.settings.modes[0] || 'treasure';
    startGame({ taskId: t.taskId, title: t.title, mode: mode, words: t.words, taskSettings: t.settings || {} });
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
  // ---------- 自由練習選字（整課／個別勾選） ----------
  var WORLD_ICONS = ['🍁', '🌲', '🍬', '🍄', '❄️', '🌈', '🏛️', '🐉'];
  function openPicker(mode) {
    Promise.all([call('freeWords'), call('myWords').catch(function () { return []; })]).then(function (r) {
      var words = r[0], mine = {}, lessons = {}, sel = {}, banks = myBanks();
      if (banks) { var fw = words.filter(function (w) { return banks.indexOf(w.bank) >= 0 || banks.some(function (b) { return (w.lesson || '').indexOf(b) === 0; }); }); if (fw.length) words = fw; }
      r[1].forEach(function (x) { mine[x.char] = x; });
      words.forEach(function (w) { var k = w.lesson + (w.group && !/基礎字/.test(w.lesson) ? ' ' + w.group + ' 組' : ''); (lessons[k] = lessons[k] || []).push(w); });
      var keys = lessonKeySort(Object.keys(lessons));
      words = [].concat.apply([], keys.map(function (k) { return lessons[k]; }));
      function stars(list) {
        var n = 0, seen = {}; list.forEach(function (w) { if (seen[w.char]) return; seen[w.char] = 1; var m = mine[w.char]; if (m && m.independent > 0) n++; });
        var tot = Object.keys(seen).length, f = tot ? n / tot : 0;
        return { n: f >= 1 ? 3 : f >= 0.66 ? 2 : f >= 0.33 ? 1 : 0, got: n, tot: tot };
      }
      var html = '<h2>' + (mode === 'boss' ? '🐉 魔王討伐' : '🗺️ 冒險地圖') + '：選關卡</h2><div class="tabs"><button class="on" data-t="lesson">關卡地圖</button><button data-t="pick">自己選字</button></div>' +
        '<div id="pLesson" class="stagemap"></div><div id="pPick" class="hidden"><div style="margin-bottom:8px"><button class="btn gray" id="pAll" style="min-height:44px;font-size:18px">全選</button> <button class="btn gray" id="pNone" style="min-height:44px;font-size:18px">取消全選</button></div><div class="pick" id="pGrid"></div>' +
        '<div style="text-align:center;margin-top:12px"><button class="btn green" id="pGo">▶ 出發（<span id="pN">0</span> 字）</button></div></div>';
      modal(html);
      var L = $('#pLesson');
      var SEC = { '注音': '🔤 37 個注音符號', '二拼': '🧩 二拼音（每個聲母 10 個語詞，隨機出題）', '三拼': '🧩 三拼音（每個聲母 10 個語詞，隨機出題）' };
      var lastSec = null, secN = 0;
      function secOf(k) { var m = /^(注音|二拼|三拼)・/.exec(k); return m ? m[1] : /基礎字/.test(k) ? '基礎字' : (/^(.上)/.exec(k) || [, ''])[1]; }
      keys.forEach(function (k, i) {
        var sec = secOf(k);
        if (sec !== lastSec) {
          lastSec = sec; secN = 0;
          var head = el('div', 'stagehead', esc(SEC[sec] || ({ '五上': '📘 南一五上 生字', '四上': '📗 四上 生字', '基礎字': '⭐ 基礎字' })[sec] || sec));
          L.appendChild(head);
          if (SEC[sec]) {
            var pool = words.filter(function (w) { return w.bank === sec; });
            var rb = el('button', 'stage rand', '<span class="snum">🎲</span><span class="sname">' + sec + ' 隨機挑戰</span><span class="schars">從全部 ' + pool.length + ' 題抽 10 題</span>');
            rb.onclick = function () { closeModal(); startGame({ taskId: 'free', title: sec + ' 隨機挑戰', mode: mode, words: shuffle(pool.slice()).slice(0, 10), random: true }); };
            L.appendChild(rb);
          }
        }
        secN++;
        var st = stars(lessons[k]), base = /基礎字/.test(k), zb = SEC[sec] ? sec : '';
        var shown = zb === '注音' ? lessons[k].map(function (w) { return w.char; }).join(' ')
          : zb ? lessons[k].slice(0, 4).map(function (w) { return w.zhuyin; }).join(' ') + ' …' : lessons[k].map(function (w) { return w.char; }).join('');
        var b = el('button', 'stage' + (base ? ' base' : '') + (zb ? ' zy' : '') + (st.n === 3 ? ' clear' : ''),
          '<span class="snum">' + (base ? '⭐' : (WORLD_ICONS[i % 8] + ' ' + secN)) + '</span><span class="sname">' + esc(k.replace(/^五上/, '南一五上 ').replace(/^四上/, '四上 ').replace('基礎字・', '基礎字 ').replace(/^(注音|二拼|三拼)・/, '$1 ')) + '</span>' +
          '<span class="schars">' + esc(shown) + '</span>' +
          '<span class="sstars">' + '★★★'.slice(0, st.n) + '<i>' + '★★★'.slice(st.n) + '</i></span><span class="sprog">自己唸對 ' + st.got + '/' + st.tot + '</span>');
        b.onclick = function () { closeModal(); startGame({ taskId: 'free', title: k, mode: mode, words: lessons[k], random: !!zb }); };
        L.appendChild(b);
      });
      var grid = $('#pGrid'), seen = {};
      words.forEach(function (w) {
        var zb = zyBank(w), key = zb ? w.wordId : w.char;
        if (seen[key]) return; seen[key] = 1;
        var b = el('button', zb && zb !== '注音' ? 'zyb' : '', esc(zb && zb !== '注音' ? w.zhuyin : w.char)); b.onclick = function () { b.classList.toggle('on'); if (b.classList.contains('on')) sel[w.wordId] = w; else delete sel[w.wordId]; $('#pN').textContent = Object.keys(sel).length; };
        b.dataset.id = w.wordId; grid.appendChild(b);
      });
      $('#pAll').onclick = function () { grid.querySelectorAll('button').forEach(function (b) { if (!b.classList.contains('on')) b.click(); }); };
      $('#pNone').onclick = function () { grid.querySelectorAll('button.on').forEach(function (b) { b.click(); }); };
      $('#pGo').onclick = function () { var ws = Object.keys(sel).map(function (k) { return sel[k]; }); if (!ws.length) return toast('請先選字'); closeModal(); startGame({ taskId: 'free', title: '自由練習', mode: mode, words: ws }); };
      document.querySelectorAll('.tabs button').forEach(function (b) {
        b.onclick = function () { document.querySelectorAll('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#pLesson').classList.toggle('hidden', b.dataset.t !== 'lesson'); $('#pPick').classList.toggle('hidden', b.dataset.t !== 'pick'); };
      });
    }).catch(handleErr);
  }

  // ---------- 圖鑑 ----------
  function openBook() {
    call('myWords').then(function (list) {
      var lv = { '已精熟': 'l5', '可獨立唸讀': 'l4', '需要提示': 'l2', '練習中': 'l3', '待老師確認': 'l1' };
      var html = '<h2>📖 我的生字圖鑑</h2>';
      if (!list.length) html += '<p style="text-align:center;font-size:22px">還沒有收集到生字，快去冒險吧！</p>';
      html += '<div class="book">' + list.map(function (x) {
        return '<div class="card"><div class="c">' + esc(x.char) + '</div><span class="m ' + (lv[x.mastery] || '') + '">' + x.mastery + '</span>' +
          '<div>自己唸對 ' + x.independent + ' 次</div><div>提示後唸對 ' + x.prompted + ' 次</div><div>不同天練習 ' + x.distinctSessions + ' 次</div></div>';
      }).join('') + '</div>';
      var redo = list.filter(function (x) { return x.mastery !== '已精熟' && x.mastery !== '可獨立唸讀'; }).map(function (x) { return x.char; });
      if (redo.length) html += '<div style="text-align:center;margin-top:14px"><button class="btn orange" id="redo">🔁 再次挑戰需要複習的字（' + redo.length + '）</button></div>';
      modal(html);
      if (redo.length) $('#redo').onclick = function () {
        call('freeWords').then(function (ws) {
          var pick = ws.filter(function (w) { return redo.indexOf(w.char) >= 0; });
          var seen = {}; pick = pick.filter(function (w) { if (seen[w.char]) return false; seen[w.char] = 1; return true; });
          closeModal(); if (pick.length) startGame({ taskId: 'free', title: '錯字複習', mode: 'treasure', words: pick });
        }).catch(handleErr);
      };
    }).catch(handleErr);
  }

  // ---------- 角色與寵物 ----------
  function openLook() {
    var lvl = S.me.wallet.level, html = '<h2>🎒 換裝與寵物</h2><h3>選角色</h3><div class="who" id="lkHero">';
    HEROES.forEach(function (h, i) { html += '<button data-h="' + h + '" class="' + (S.me.heroId === h ? 'sel' : '') + '"><img src="img/' + h + '.png" alt="">' + HERO_NAMES[i] + '</button>'; });
    html += '</div><h3>選寵物（升級可以解鎖更多寵物）</h3><div class="who" id="lkPet">';
    PETS.forEach(function (p) {
      var locked = lvl < p[2];
      html += '<button data-p="' + p[0] + '" ' + (locked ? 'disabled style="opacity:.45"' : '') + ' class="' + (S.me.petId === p[0] ? 'sel' : '') + '"><img src="img/' + p[0] + '.png" alt="">' + p[1] + (locked ? '<br>🔒 Lv.' + p[2] : '') + '</button>';
    });
    modal(html + '</div>');
    document.querySelectorAll('#lkHero button').forEach(function (b) { b.onclick = function () { S.me.heroId = b.dataset.h; saveLook(); openLook(); }; });
    document.querySelectorAll('#lkPet button').forEach(function (b) { b.onclick = function () { S.me.petId = b.dataset.p; saveLook(); Sound.play('jump'); openLook(); }; });
  }
  function saveLook() { renderMe(); call('saveLook', { heroId: S.me.heroId, petId: S.me.petId }).catch(handleErr); }

  // 麥克風測試：顯示音量、瀏覽器辨識、AI 後臺辨識的結果與速度，方便找出平板的問題
  function micTest() {
    var sp = Voice.support(), ua = navigator.userAgent;
    var dev = /iPad|Macintosh.*Mobile|iPhone/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad／iPhone' : /Android/.test(ua) ? 'Android' : '電腦';
    var br = /EdgA?\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '其他';
    modal('<h2>🎤 麥克風測試</h2><div style="font-size:19px;line-height:1.7">' +
      '<div>裝置：' + dev + '・' + br + '　錄音：' + (sp.mic && sp.recorder ? '✅' : '❌') + '　瀏覽器辨識：' + (sp.asr ? (Voice.asrAvailable() ? '✅' : '⚠️ 已停用') : '❌ 不支援') + '</div>' +
      '<div style="margin:10px 0">音量：<span style="display:inline-block;width:70%;height:22px;background:#eee;border-radius:11px;vertical-align:middle;overflow:hidden"><span id="mtBar" style="display:block;height:100%;width:0;background:#3aa655"></span></span></div>' +
      '<p style="margin:6px 0">按下「開始測試」後，唸「<b>八月</b>」。</p>' +
      '<div id="mtOut" style="background:#fff8e6;border-radius:12px;padding:10px;min-height:90px"></div>' +
      '<div style="text-align:center;margin-top:10px"><button class="btn" id="mtGo">▶ 開始測試</button></div></div>');
    var out = $('#mtOut');
    function line(t) { out.innerHTML += '<div>' + t + '</div>'; }
    $('#mtGo').onclick = function () {
      Voice.prime(); out.innerHTML = ''; this.disabled = true; var btn = this, t0 = Date.now();
      line('🔴 正在聽…（說完會自動停止）');
      Voice.start({ maxSec: 5, onLevel: function (v) { var b = $('#mtBar'); if (b) b.style.width = Math.min(100, v * 600) + '%'; } }).then(function (r) {
        line('音量峰值：' + r.peak + (r.levelKnown ? (r.silent ? ' ❌ 幾乎沒收到聲音' : ' ✅ 有收到聲音') : '（無法偵測音量）'));
        line('瀏覽器辨識（' + ((Date.now() - t0) / 1000).toFixed(1) + ' 秒）：' + (r.alternatives.length ? '✅ ' + esc(r.alternatives.map(function (a) { return a.text; }).join('、')) : '❌ 沒有結果' + (r.asrError ? '（' + esc(r.asrError) + '）' : '')));
        if (API.mode !== 'cloud') { btn.disabled = false; return; }
        var t1 = Date.now(); line('🤖 AI 後臺辨識中…');
        r.audio.then(function (a) { return API.call('asr', { token: S.token, b64: a.b64, mime: a.mime, target: '八', kind: 'phrase', n: 2 }); }).then(function (x) {
          line(x.disabled ? '🤖 AI 後臺辨識：⚠️ 老師還沒設定（老師端「總覽」可以開啟）' : x.error ? '🤖 AI 後臺辨識：❌ ' + esc(x.error) : '🤖 AI 後臺辨識（' + ((Date.now() - t1) / 1000).toFixed(1) + ' 秒）：✅ ' + esc((x.text || '（聽不清楚）') + ' ' + (x.zhuyin || '')));
        }, function (e) { line('🤖 AI 後臺辨識：❌ ' + esc(e.message)); }).then(function () { btn.disabled = false; });
      }, function (e) { line('❌ ' + esc(e.message)); btn.disabled = false; });
    };
  }
  function openSettings() {
    var a = JSON.parse(localStorage.getItem('sv-anim') || '{}').mode || 'full';
    modal('<h2>⚙️ 設定</h2><div style="display:grid;gap:12px;font-size:22px">' +
      '<button class="btn green" id="stMic" style="min-height:52px;font-size:22px">🎤 麥克風測試</button>' +
      '<label><input type="checkbox" id="stSfx" ' + (Sound.enabled ? 'checked' : '') + ' style="width:28px;height:28px"> 遊戲音效</label>' +
      '<label><input type="checkbox" id="stBgm" ' + (Sound.bgmOn ? 'checked' : '') + ' style="width:28px;height:28px"> 背景音樂</label>' +
      '<label><input type="checkbox" id="stVoice" ' + (Sound.voiceOn ? 'checked' : '') + ' style="width:28px;height:28px"> 語音引導</label>' +
      '<div>動畫：<select id="stAnim" style="font-size:20px;padding:6px"><option value="full">完整動畫</option><option value="low">低干擾模式</option><option value="reduce">減少動態效果</option></select></div>' +
      '<p style="font-size:16px;color:#7a5f3a">錄音時會自動暫停背景音樂與所有音效。</p></div>');
    $('#stAnim').value = a;
    $('#stSfx').onchange = function () { Sound.enabled = this.checked; };
    $('#stVoice').onchange = function () { Sound.voiceOn = this.checked; };
    $('#stBgm').onchange = function () { Sound.bgmOn = this.checked; };
    $('#stMic').onclick = function () { Voice.prime(); Sound.unlock(); micTest(); };
    $('#stAnim').onchange = function () { localStorage.setItem('sv-anim', JSON.stringify({ mode: this.value })); applyBodyPrefs(); };
  }

  // ======================================================================
  //                               遊戲
  // ======================================================================
  var G = null;
  // 給老師／測試用的唯讀狀態（不能改金幣，金幣只由後臺計算）
  Object.defineProperty(window, 'G', { get: function () { return G; } });
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function startGame(opt) {
    var st = Object.assign({}, S.me.settings, opt.taskSettings || {});
    if (st.zhuyinHint === undefined) st.zhuyinHint = false; // 測驗生字：預設不給注音
    var words = opt.words.map(function (w) { return { wordId: w.wordId, char: w.char, zhuyin: w.zhuyin, accepted: (w.accepted && w.accepted.length) ? w.accepted : [w.zhuyin], phrase: w.phrase || '', bank: w.bank || '' }; });
    if (st.random || opt.mode === 'boss' || opt.random) words = shuffle(words);
    var g = G = {
      opt: opt, mode: opt.mode, st: st, words: words, idx: 0, sessionId: Core.uid('s_') + Math.random().toString(36).slice(2, 6),
      per: words.map(function () { return { n: 0, zy: false, au: false, done: false, skipped: false, wrongs: 0, coins: 0 }; }),
      combo: 0, maxCombo: 0, streak: 0, coins: 0, exp: 0, state: 'init', startAt: Date.now(),
      limit: opt.mode === 'boss' ? Number(st.timeLimit || 90) : 0, used: 0, lastTick: 0, monsters: [], mi: 0, ended: false, wordShownAt: 0,
      uploads: {}
    };
    if (g.mode === 'boss') {
      var m = Math.min(5, words.length), base = Math.floor(words.length / m), extra = words.length - base * m;
      for (var i = 0; i < m; i++) g.monsters.push({ id: MONSTERS[5 - m + i][0], name: MONSTERS[5 - m + i][1], hp: base + (i >= m - extra ? 1 : 0) });
      g.monsters.forEach(function (x) { x.max = x.hp; });
    }
    g.onQueue = function (ev) {
      if (!G || G !== g) return;
      if (ev.type === 'uploaded') { g.uploads[ev.attemptId] = 'ok'; if (g.state !== 'recording') setUpload('✅ 已成功儲存'); }
      else if (ev.type === 'uploading') setUpload('⬆️ 正在上傳');
      else if (ev.type === 'offline') setUpload('⏳ 等待重新上傳（網路中斷，錄音已暫存）', 'bad');
      else if (ev.type === 'failed') setUpload('⚠️ 上傳失敗：' + ev.error, 'bad');
    };
    applyBodyPrefs();
    API.call('startSession', { token: S.token, sessionId: g.sessionId, taskId: opt.taskId === 'free' ? '' : opt.taskId, mode: g.mode, totalWords: words.length }).catch(function () {});
    buildStage(); show('game');
    Voice.ensureMic().then(function () { showWord(); }, function (e) { showWord(); micError(e.message); });
    tickLoop();
  }
  var uploadMsgT = 0;
  function setUpload(msg, cls) {
    var sEl = $('#gUpload'); if (!sEl) return;
    sEl.textContent = msg; sEl.className = 'chip' + (cls === 'bad' ? ' bad' : '');
    clearTimeout(uploadMsgT); if (!cls) uploadMsgT = setTimeout(function () { sEl.textContent = '💾'; }, 2500);
  }
  function buildStage() {
    var g = G, boss = g.mode === 'boss';
    $('#gScene').className = 'scene ' + (boss ? 'boss' : 'forest');
    $('#gScene').style.backgroundPosition = '0 0';
    g.bgX = 0;
    var ground = boss ? '24%' : '15%';
    $('#gHero').style.bottom = ground; $('#gPet').style.bottom = ground; $('#gMon').style.bottom = ground;
    $('#gHero img').src = 'img/' + S.me.heroId + '.png';
    $('#gPet img').src = 'img/' + S.me.petId + '.png';
    $('#gPet').style.left = '1%';
    $('#gMon').classList.toggle('hidden', !boss);
    $('#gChest').classList.add('hidden'); $('#gChest').src = 'img/item_chest.png';
    $('#gCoins').innerHTML = ''; $('#gCoins').classList.toggle('hidden', boss); $('#gCoins').style.bottom = boss ? '30%' : '22%';
    if (!boss) for (var i = 0; i < 4; i++) $('#gCoins').appendChild(el('div', 'coin'));
    $('#gStrip').classList.toggle('hidden', !boss);
    $('#bZy').classList.toggle('hidden', g.st.zhuyinHint !== true);
    $('#bDemo').classList.toggle('hidden', g.st.audioHint === false);
    $('#bSkip').classList.toggle('hidden', g.st.allowSkip === false);
    var hud = $('#gHud');
    hud.innerHTML = '<div class="chip" id="gCoinChip"><img src="img/item_coin.png" alt="">' + '<span id="gCoinN">' + S.me.wallet.coins + '</span></div>' +
      (boss ? '<div class="hpwrap"><div class="hpname" id="gMonName"></div><div class="hpbar"><i id="gHp"></i></div></div><div class="chip timer" id="gTimer">⏱ ' + g.limit + '</div><div class="chip combo" id="gCombo">🔥 0 連擊</div>'
        : '<div class="chip"><div class="dots" id="gDots"></div></div><div class="chip combo" id="gCombo">🔥 0 連擊</div>') +
      '<div class="chip" id="gUpload">💾</div><button class="btn gray quit" id="bQuit" style="min-height:48px;font-size:18px">🏠 回村莊</button>';
    $('#bQuit').onclick = function () { if (confirm('要結束這次冒險嗎？已唸的紀錄都會保存。')) endGame('quit'); };
    if (boss) spawnMonster(true); else renderDots();
    setTimeout(function () { placeSkyCoin(true); }, 60);
  }
  function renderDots() {
    var d = $('#gDots'); if (!d) return; d.innerHTML = '';
    G.per.forEach(function (p, i) { d.appendChild(el('i', p.done ? 'ok' : p.skipped ? 'skip' : i === G.idx ? 'cur' : '')); });
  }
  function renderStrip() {
    var s = $('#gStrip'); s.innerHTML = '';
    G.words.forEach(function (w, i) { var p = G.per[i]; s.appendChild(el('span', p.done ? 'ok' : p.skipped ? 'skip' : i === G.idx ? 'cur' : '', esc(w.char))); });
  }
  function spawnMonster(first) {
    var g = G, m = g.monsters[g.mi]; if (!m) return;
    var mon = $('#gMon'); mon.className = 'sprite monster appear'; $('#gMon img').src = 'img/' + m.id + '.png';
    setTimeout(function () { mon.className = 'sprite monster mon-idle'; }, 700);
    $('#gMonName').textContent = '第 ' + (g.mi + 1) + ' 關・' + m.name + '（' + m.hp + '/' + m.max + '）';
    $('#gHp').style.width = (m.hp / m.max * 100) + '%';
    if (!first) Sound.play('jump');
  }
  function cur() { return G.words[G.idx]; }
  function setStatus(text, cls) { $('#gStatusT').textContent = text; $('#gStatus').className = 'status ' + (cls || ''); }
  function setMic(mode) {
    var b = $('#bMic'); b.classList.toggle('rec', mode === 'rec'); b.classList.toggle('busy', mode === 'busy');
    $('#micIc').textContent = mode === 'rec' ? '⏹' : mode === 'busy' ? '⏳' : '🎤';
    $('#micT').textContent = mode === 'rec' ? '唸完按我' : mode === 'busy' ? '等一下' : '按我唸';
    b.disabled = mode === 'busy';
  }
  function setState(s) {
    G.state = s;
    document.body.classList.toggle('listening', s === 'recording' || s === 'ready');
    var t = $('#gTimer'); if (t) t.classList.toggle('paused', !(s === 'ready' || s === 'recording'));
  }
  function showWord() {
    var g = G; if (!g || g.ended) return;
    // 找下一個未完成、未跳過的字；都沒有則看是否有跳過的字可以回頭練
    var n = g.words.length, i, found = -1;
    for (i = 0; i < n; i++) { var k = (g.idx + i) % n; if (!g.per[k].done && !g.per[k].skipped) { found = k; break; } }
    if (found < 0) return endGame('complete');
    g.idx = found;
    var w = cur(), p = g.per[g.idx];
    var zb = zyBank(w);
    $('#gCh').textContent = zb && zb !== '注音' ? w.zhuyin : w.char;
    $('#gZy').textContent = p.zy && !zb ? w.zhuyin : '';
    $('#gPh').innerHTML = zb === '注音' ? '<span class="readtag">唸出這個注音</span>'
      : phraseMode(w) ? '<span class="readtag">唸語詞</span>' + (zb ? markPhraseZy(w) : markPhrase(w)) : '';
    $('#gCard').className = 'wordcard appear' + (zb ? ' zycard' + (zb === '注音' ? ' zysym' : '') : '');
    $('#bNext').classList.add('hidden');
    $('#bZy').disabled = false; $('#bDemo').disabled = false;
    if (g.mode === 'boss') renderStrip(); else renderDots();
    setMic('idle'); setState('ready'); g.wordShownAt = Date.now();
    setStatus(g.st.recordMode === 'auto' ? (phraseMode(w) ? '準備：唸出語詞' : '準備錄音…') : (phraseMode(w) ? '按下麥克風，唸出語詞' : '準備錄音：按下麥克風'), '');
    if (g.st.recordMode === 'auto') setTimeout(function () { if (G === g && g.state === 'ready' && !g.ended) record(); }, 900);
    else if (p.n === 0 && g.idx === 0 && !g.saidStart) { g.saidStart = true; Sound.ui('start'); }
  }
  function micError(msg) {
    setStatus('🎤 麥克風無法使用', 'bad');
    modal('<h2>🎤 需要麥克風</h2><p style="font-size:22px;line-height:1.6">' + esc(msg) + '</p><p style="font-size:18px">這個網站只在你按下麥克風、正在唸字的時候收音；離開遊戲就會關閉麥克風。</p><div style="text-align:center"><button class="btn" data-close>知道了</button></div>');
  }

  // ---------- 一次唸讀 ----------
  function record() {
    var g = G; if (!g || g.ended) return;
    if (g.state === 'recording') { Voice.stop(); return; }
    if (g.state !== 'ready') return;
    Sound.stopVoice(); Sound.mute(true);
    setState('recording'); setMic('rec'); setStatus('正在錄音：我在聽你說話', 'rec');
    $('#gCard').classList.add('listening'); Sound.play('start');
    var t0 = Date.now(), resp = t0 - g.wordShownAt;
    Voice.start({ maxSec: Number(g.st.maxRecordSec) || 6, useAsr: g.st.engine !== 'server',
      onLevel: function (v) { $('#bMic .ring').style.setProperty('--lv', 1 + Math.min(.5, v * 4)); },
      onInterim: function (text) {
        var w = cur(); return Judge.isCorrect(Judge.judge(w.char, w.accepted, [{ text: text, confidence: 0.9 }], { strictness: g.st.strictness, phrase: w.phrase || '' }).result);
      } })
      .then(function (r) { Sound.mute(false); afterRecord(g, r, resp); })
      .catch(function (e) { Sound.mute(false); if (G !== g) return; setState('ready'); setMic('idle'); $('#gCard').classList.remove('listening'); micError(e.message); });
  }
  function localReward(p) {
    var R = Object.assign({ first: 10, second: 8, third: 6, zhuyin: 5, audio: 3, streak3: 10 }, (G.st.rewards || {}));
    if (p.au) return R.audio; if (p.zy) return R.zhuyin;
    return p.n === 1 ? R.first : p.n === 2 ? R.second : R.third;
  }
  // 後臺 AI 再聽一次（Gemini）：瀏覽器沒聽到或判定不對時才用；沒設定金鑰就略過
  function serverListen(w, r) {
    if (API.mode !== 'cloud' || S.asrServer === false || r.silent) return Promise.resolve(null);
    var zb = zyBank(w), kind = zb === '注音' ? 'symbol' : phraseMode(w) ? 'phrase' : 'char';
    return r.audio.then(function (a) {
      if (!a.b64) return null;
      return Promise.race([
        API.call('asr', { token: S.token, b64: a.b64, mime: a.mime, target: w.char, kind: kind, n: kind === 'phrase' ? w.phrase.length : 1 }),
        new Promise(function (res) { setTimeout(function () { res(null); }, 9000); })]);
    }).then(function (x) {
      if (!x) return null;
      if (x.disabled) { S.asrServer = false; return null; }
      if (x.error) return null;
      var heard = '', zs = String(x.zhuyin || '').trim().split(/\s+/);
      if (kind === 'symbol') heard = zs[0] || '';
      else if (kind === 'phrase' && zs.length === w.phrase.length) heard = zs[w.phrase.indexOf(w.char)] || '';
      else if (kind === 'char') heard = zs[0] || '';
      return { text: x.text || '', heard: heard };
    }, function () { return null; });
  }
  function afterRecord(g, r, resp) {
    if (G !== g || g.ended) return;
    $('#gCard').classList.remove('listening');
    setState('judging'); setMic('busy'); setStatus('正在辨識…', 'busy');
    var w = cur(), p = g.per[g.idx]; p.n++;
    var opt = { strictness: g.st.strictness, phrase: w.phrase || '' };
    var j = Judge.judge(w.char, w.accepted, r.alternatives, opt);
    var attempt = { attemptId: Core.uid('a_') + Math.random().toString(36).slice(2, 8), sessionId: g.sessionId, taskId: g.opt.taskId, mode: g.mode,
      wordId: w.wordId, char: w.char, alternatives: r.alternatives, asrError: r.asrError, silent: r.silent,
      usedZhuyin: p.zy, usedAudio: p.au, responseMs: resp, totalWords: g.words.length, audioMs: r.durationMs, audioMime: r.mime, clientAt: new Date().toISOString() };
    function finishWith(res) {
      // 音檔在背景收尾後才放進待上傳佇列；遊戲不等它
      r.audio.then(function (a) {
        attempt.audioMime = a.mime; attempt.audioMs = a.durMs || attempt.audioMs;
        if (a.b64) attempt.audioB64 = a.b64; // 小測驗：每次唸讀都保存錄音給老師聽
        return API.queueAttempt(S.token, attempt);
      }).catch(function () {});
      showResult(g, res, w);
    }
    if (Judge.isCorrect(j.result)) return finishWith(j.result);
    if (r.silent) return finishWith('no_speech');
    setStatus('🤖 AI 再仔細聽一次…', 'busy');
    serverListen(w, r).then(function (sv) {
      if (G !== g || g.ended) return;
      if (sv && (sv.text || sv.heard)) {
        var alts = r.alternatives.concat(sv.text ? [{ text: sv.text, confidence: 0.75, engine: 'gemini' }] : []);
        var j2 = Judge.judge(w.char, w.accepted, alts, Object.assign({ heardZhuyin: sv.heard }, opt));
        attempt.alternatives = alts;
        return finishWith(j2.result);
      }
      if (!r.alternatives.length) return finishWith(r.levelKnown && !r.silent ? 'uncertain' : r.asrError ? 'uncertain' : 'no_speech');
      finishWith(j.result);
    });
  }
  function showResult(g, res, w) {
    if (G !== g || g.ended) return;
    var p = g.per[g.idx];
    if (Judge.isCorrect(res)) {
      p.done = true;
      var coins = localReward(p), bonus = 0;
      if (p.n === 1 && !p.zy && !p.au) { g.streak++; if (g.streak % 3 === 0) bonus = Number((g.st.rewards || {}).streak3 || 10); } else g.streak = 0;
      g.combo++; g.maxCombo = Math.max(g.maxCombo, g.combo);
      if (g.mode !== 'boss') { $('#gCombo').textContent = '🔥 ' + g.combo + ' 連擊'; if (g.combo >= 2) comboPop(g.combo); }
      g.coins += coins + bonus;
      $('#gCard').className = 'wordcard ok' + (zyBank(w) ? ' zycard' + (zyBank(w) === '注音' ? ' zysym' : '') : '');
      if (w.phrase) $('#gPh').innerHTML = zyBank(w) ? markPhraseZy(w) + '<span class="zyreveal">' + markPhrase(w) + '</span>' : markPhrase(w); // 唸對後顯示語詞（生字不亮出注音）
      setStatus(res === 'homophone' ? '✅ 唸讀正確（同音）' : '✅ 唸讀正確！', 'ok');
      setState('anim'); setMic('busy');
      Sound.ui(Math.random() < .5 ? 'great' : 'great2');
      var cheer = $('#gPet'); cheer.className = 'sprite pet cheer'; setTimeout(function () { cheer.className = 'sprite pet idle'; }, 1600);
      bubble($('#gPet'), ['好棒！', '太厲害了！', '耶～！'][Math.floor(Math.random() * 3)]);
      var after = function () {
        if (G !== g || g.ended) return;
        $('#gCoinN').textContent = Number($('#gCoinN').textContent) + coins + bonus;
        $('#gCoinChip').classList.remove('bump'); void $('#gCoinChip').offsetWidth; $('#gCoinChip').classList.add('bump');
        if (bonus) { popText('連續三字 +' + bonus, $('#gCoinChip')); }
        if (g.mode === 'boss' && g.monsters[g.mi] && g.monsters[g.mi].hp <= 0) {
          g.mi++;
          if (g.mi >= g.monsters.length) return endGame('complete');
          spawnMonster();
        }
        g.idx = (g.idx + 1) % g.words.length;
        if (g.st.autoNext === false) { $('#bNext').classList.remove('hidden'); setMic('busy'); setState('wait'); }
        else setTimeout(showWord, 150);
      };
      if (g.mode === 'boss') attackAnim(g, after, coins); else runAnim(g, after, coins);
    } else {
      g.combo = 0; g.streak = 0; $('#gCombo').textContent = '🔥 0 連擊';
      var unclear = res === 'uncertain' || res === 'no_speech' || res === 'noise';
      if (!unclear) p.wrongs++;
      $('#gCard').className = 'wordcard bad' + (zyBank(w) ? ' zycard' + (zyBank(w) === '注音' ? ' zysym' : '') : '');
      setStatus(unclear ? (res === 'no_speech' ? '🤔 沒有聽到聲音，請再唸一次' : '🤔 我沒有聽清楚，請再唸一次') : '💪 再試一次', 'bad');
      Sound.play('gentle'); Sound.ui(unclear ? 'unclear' : 'again');
      bubble($('#gPet'), unclear ? '大聲一點點～' : '加油！你可以的！');
      var pet = $('#gPet'); pet.className = 'sprite pet jump'; setTimeout(function () { pet.className = 'sprite pet idle'; }, 800);
      // 唸錯兩次以上：提示按鈕閃一下
      if (p.wrongs >= 1 && g.st.zhuyinHint === true) $('#bZy').classList.add('cheer');
      if (p.wrongs >= 2 && g.st.audioHint !== false) $('#bDemo').classList.add('cheer');
      setTimeout(function () { $('#bZy').classList.remove('cheer'); $('#bDemo').classList.remove('cheer'); }, 1600);
      setMic('idle'); setState('ready'); g.wordShownAt = Date.now();
      if (g.st.recordMode === 'auto') setTimeout(function () { if (G === g && g.state === 'ready' && !g.ended) record(); }, 2600);
    }
  }
  function rect(e) { return e.getBoundingClientRect(); }
  function comboPop(n) {
    var c = el('div', 'combopop', n + ' COMBO!' + (n >= 5 ? ' 🔥🔥' : n >= 3 ? ' 🔥' : ''));
    document.body.appendChild(c); setTimeout(function () { c.remove(); }, 1100);
  }
  function bubble(target, text) {
    var r = rect(target), b = el('div', 'bubble', esc(text));
    b.style.left = (r.left + r.width * .3) + 'px'; b.style.top = (r.top - 50) + 'px'; b.style.position = 'fixed';
    document.body.appendChild(b); setTimeout(function () { b.remove(); }, 1800);
  }
  function popText(t, near) { var r = rect(near), p = el('div', 'pop', esc(t)); p.style.left = r.left + 'px'; p.style.top = (r.bottom + 4) + 'px'; document.body.appendChild(p); setTimeout(function () { p.remove(); }, 1300); }
  function sparks(x, y, n) {
    if (document.body.classList.contains('reduce')) return;
    for (var i = 0; i < (n || 12); i++) {
      var s = el('div', 'spark'); var a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 90;
      s.style.left = x + 'px'; s.style.top = y + 'px'; s.style.setProperty('--dx', Math.cos(a) * d + 'px'); s.style.setProperty('--dy', Math.sin(a) * d + 'px');
      document.body.appendChild(s); setTimeout(function (q) { return function () { q.remove(); }; }(s), 950);
    }
  }
  function flyCoins(fromEl, count) {
    var r = rect(fromEl), to = rect($('#gCoinChip'));
    for (var i = 0; i < Math.min(count, 6); i++) {
      (function (i) {
        var c = el('div', 'flycoin'); c.style.left = (r.left + r.width / 2) + 'px'; c.style.top = (r.top + r.height / 2) + 'px';
        document.body.appendChild(c);
        setTimeout(function () { c.style.left = to.left + 'px'; c.style.top = to.top + 'px'; c.style.transform = 'scale(.6)'; }, 30 + i * 90);
        setTimeout(function () { c.remove(); Sound.play('coin'); }, 850 + i * 90);
      })(i);
    }
  }
  function popAt(el0, txt) { var r = rect(el0), p = el('div', 'pop', esc(txt)); p.style.left = (r.left + r.width / 2 - 30) + 'px'; p.style.top = (r.top - 10) + 'px'; document.body.appendChild(p); setTimeout(function () { p.remove(); }, 1300); }
  // 頭上的浮空金幣：唸對就像跳台遊戲一樣跳起來頂到金幣
  function placeSkyCoin(pop) {
    var sc = $('#gSky'), hero = $('#gHero');
    if (!sc || !G || G.mode === 'boss') { if (sc) sc.classList.add('hidden'); return; }
    var hr = rect(hero), sr = rect($('#game'));
    sc.style.left = (hr.left - sr.left + hr.width / 2 - sc.offsetWidth / 2) + 'px';
    sc.style.top = (hr.top - sr.top - hr.height * 0.55 - 20) + 'px';
    sc.classList.remove('hidden', 'got'); if (pop) { sc.classList.remove('appear'); void sc.offsetWidth; sc.classList.add('appear'); }
  }
  function runAnim(g, done, coins) {
    var hero = $('#gHero'), scene = $('#gScene'), sc = $('#gSky');
    hero.className = 'sprite hero superjump'; Sound.play('jump');
    // 跳到最高點時頂到金幣
    setTimeout(function () {
      if (sc) { var r = rect(sc); sc.classList.add('got'); sparks(r.left + r.width / 2, r.top + r.height / 2, 16); popAt(sc, '+' + coins); flyCoins(sc, Math.max(1, Math.ceil(coins / 3))); }
      Sound.play('coin');
    }, 260);
    setTimeout(function () {
      hero.className = 'sprite hero run';
      g.bgX -= Math.round(window.innerWidth * 0.18); scene.style.backgroundPosition = g.bgX + 'px 0';
    }, 620);
    setTimeout(function () { hero.className = 'sprite hero idle'; placeSkyCoin(true); done(); }, 1000);
  }
  function attackAnim(g, done, coins) {
    var hero = $('#gHero'), mon = $('#gMon'), hr = rect(hero), mr = rect(mon);
    var tier = g.combo >= 5 ? 3 : g.combo >= 3 ? 2 : 1;
    hero.className = 'sprite hero attack';
    Sound.play(tier === 3 ? 'thunder' : tier === 2 ? 'fire' : 'magic');
    $('#gCombo').textContent = '🔥 ' + g.combo + ' 連擊' + (tier === 3 ? '・雷電技能！' : tier === 2 ? '・火焰連擊！' : '');
    var b = el('div', 'magic m' + tier); b.style.left = (hr.right - 30) + 'px'; b.style.top = (hr.top + hr.height * .35) + 'px'; document.body.appendChild(b);
    setTimeout(function () { b.style.left = (mr.left + mr.width * .3) + 'px'; b.style.top = (mr.top + mr.height * .3) + 'px'; }, 20);
    setTimeout(function () {
      b.remove();
      if (tier === 3) { var bolt = el('div', 'bolt'); bolt.style.left = (mr.left + mr.width / 2 - 30) + 'px'; bolt.style.top = '0'; bolt.style.height = (mr.top + mr.height / 2) + 'px'; document.body.appendChild(bolt); setTimeout(function () { bolt.remove(); }, 520); }
      Sound.play('hit'); sparks(mr.left + mr.width / 2, mr.top + mr.height / 2, 10 + tier * 6);
      var m = g.monsters[g.mi]; m.hp = Math.max(0, m.hp - 1);
      $('#gHp').style.width = (m.hp / m.max * 100) + '%';
      $('#gMonName').textContent = '第 ' + (g.mi + 1) + ' 關・' + m.name + '（' + m.hp + '/' + m.max + '）';
      popAt(mon, '+' + coins + ' 🪙');
      if (m.hp <= 0) {
        mon.className = 'sprite monster defeat'; Sound.play('win'); flyCoins(mon, 5);
        setTimeout(function () { hero.className = 'sprite hero idle'; done(); }, 1000);
      } else {
        mon.className = 'sprite monster hit'; flyCoins(mon, 2);
        setTimeout(function () { mon.className = 'sprite monster mon-idle'; hero.className = 'sprite hero idle'; done(); }, 650);
      }
    }, 340);
  }

  // ---------- 提示與按鈕 ----------
  $('#bMic').onclick = function () { Sound.unlock(); Voice.prime(); if (!G) return; if (G.state === 'demo') return toast('示範播完再唸喔'); record(); };
  $('#bZy').onclick = function () {
    if (!G || G.state === 'recording' || G.st.zhuyinHint !== true) return;
    var p = G.per[G.idx]; p.zy = true; $('#gZy').textContent = cur().zhuyin; Sound.play('tap');
  };
  $('#bDemo').onclick = function () {
    if (!G || G.state === 'recording' || G.state === 'judging') return;
    var p = G.per[G.idx], w = cur(); p.au = true;
    var g = G, prev = g.state; setState('demo'); setMic('busy'); setStatus('🔊 聽示範（播放時不收音）', 'busy');
    Sound.word(w.char, false).then(function () { return w.phrase ? Sound.word(w.char, w.phrase) : null; }).then(function () {
      if (G !== g || g.ended) return; setState('ready'); setMic('idle'); setStatus('換你唸唸看', ''); g.wordShownAt = Date.now();
      if (g.st.recordMode === 'auto') setTimeout(function () { if (G === g && g.state === 'ready') record(); }, 600);
    });
  };
  $('#bSkip').onclick = function () {
    if (!G || G.state === 'recording' || G.state === 'judging' || G.state === 'anim') return;
    var p = G.per[G.idx]; p.skipped = true; G.combo = 0; G.streak = 0;
    Sound.ui('skip'); setStatus('先跳過，等一下再練', 'bad');
    G.idx = (G.idx + 1) % G.words.length; setTimeout(showWord, 500);
  };
  $('#bNext').onclick = function () { if (G && G.state === 'wait') showWord(); };
  document.addEventListener('keydown', function (e) { if (G && !G.ended && $('#game').classList.contains('on') && (e.code === 'Space' || e.code === 'Enter') && !$('#modal').classList.contains('on')) { e.preventDefault(); $('#bMic').click(); } });

  // ---------- 計時（只計算學生看字、思考、唸讀的時間） ----------
  function tickLoop() {
    var g = G; g.lastTick = performance.now();
    (function loop() {
      if (G !== g || g.ended) return;
      var t = performance.now(), dt = (t - g.lastTick) / 1000; g.lastTick = t;
      var counting = (g.state === 'ready' || g.state === 'recording') && !document.hidden && navigator.onLine !== false && !$('#modal').classList.contains('on');
      if (counting) g.used += dt;
      if (g.limit) {
        var left = Math.max(0, Math.ceil(g.limit - g.used)), te = $('#gTimer');
        if (te) { te.textContent = (counting ? '⏱ ' : '⏸ ') + left + ' 秒'; te.classList.toggle('low', left <= 10); te.classList.toggle('paused', !counting); }
        if (left <= 0 && g.state !== 'recording' && g.state !== 'judging') return endGame('timeup');
      }
      requestAnimationFrame(loop);
    })();
  }

  // ---------- 結束 ----------
  function endGame(reason) {
    var g = G; if (!g || g.ended) return; g.ended = true;
    $('#gSky').classList.add('hidden');
    Voice.stop(); setTimeout(function () { Voice.leave(); }, 600);
    Sound.mute(false);
    var done = g.per.filter(function (p) { return p.done; }).length;
    var review = g.words.filter(function (w, i) { return !g.per[i].done || g.per[i].wrongs > 0 || g.per[i].zy || g.per[i].au; });
    var bossResult = g.mode === 'boss' ? (g.mi >= g.monsters.length ? 'win' : reason === 'timeup' ? 'timeup' : 'quit') : '';
    var defeated = g.mode === 'boss' ? Math.min(g.mi, g.monsters.length) : 0;
    var finish = function () {
      return API.flush().then(function () {
        return call('finishSession', { sessionId: g.sessionId, maxCombo: g.maxCombo, bossResult: bossResult, elapsedSec: Math.round(g.used || (Date.now() - g.startAt) / 1000) });
      }).then(function (r) { setWallet(r.wallet); return r; }).catch(function (e) { return { rewards: [], offline: true, error: e.message }; });
    };
    if (reason === 'quit') { finish(); G = null; enterVillage(); return; }
    var hero = $('#gHero'), chest = $('#gChest');
    var showSummary = function (r) {
      var extra = (r.rewards || []).reduce(function (m, x) { return m + Number(x.amount); }, 0);
      var title = g.mode === 'boss' ? (bossResult === 'win' ? '🏆 打敗魔王了！' : '⏰ 時間到！') : '🎉 關卡完成！';
      var firstOk = g.per.filter(function (p) { return p.done && p.n === 1 && !p.au && !p.zy; }).length, rate = firstOk / Math.max(1, g.words.length);
      var nStar = rate >= 0.9 ? 3 : rate >= 0.6 ? 2 : done > 0 ? 1 : 0;
      var html = '<div class="result"><p class="big">' + title + '</p><div class="bigstars">' + [0, 1, 2].map(function (i) { return '<span class="' + (i < nStar ? 'on' : '') + '" style="animation-delay:' + (0.3 + i * 0.35) + 's">★</span>'; }).join('') + '</div>' +
        (g.mode !== 'boss' ? '<img class="chest-big" src="img/item_chest_open.png" alt="">' : bossResult === 'win' ? '<img class="chest-big" src="img/item_chest_open.png" alt="">' : '') +
        '<div class="stats"><div>唸對<b>' + done + ' / ' + g.words.length + '</b>字</div><div>獲得金幣<b>' + (g.coins + extra) + '</b></div>' +
        (g.mode === 'boss' ? '<div>擊敗怪物<b>' + defeated + ' / ' + g.monsters.length + '</b></div><div>最高連擊<b>' + g.maxCombo + '</b></div><div>使用時間<b>' + Math.round(g.used) + '</b>秒</div>' : '') +
        '</div>' + (extra ? '<p style="font-size:22px">完成獎勵 +' + extra + ' 金幣</p>' : '') +
        (r.offline ? '<p class="err">網路中斷：紀錄已暫存在這台裝置，連線後會自動上傳。</p>' : '') +
        (review.length ? '<p style="font-size:20px;margin:8px 0 0">還要多練習的字</p><div class="review-chars">' + esc(review.map(function (w) { return w.char; }).join('')) + '</div>' : '') +
        '<div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:14px">' +
        (review.length ? '<button class="btn orange" id="rAgain">🔁 再次挑戰這些字</button>' : '') + '<button class="btn green" id="rHome">🏠 回村莊</button></div></div>';
      modal(html); [0, 1, 2].forEach(function (i) { if (i < nStar) setTimeout(function () { Sound.play('coin'); }, 300 + i * 350); });
      if (review.length) $('#rAgain').onclick = function () { closeModal(); startGame({ taskId: g.opt.taskId, title: g.opt.title, mode: g.mode === 'boss' ? 'boss' : 'treasure', words: review, taskSettings: g.opt.taskSettings }); };
      $('#rHome').onclick = function () { closeModal(); G = null; enterVillage(); };
    };
    setStatus(g.mode === 'boss' ? (bossResult === 'win' ? '🏆 討伐成功！' : '⏰ 時間到，紀錄已保存') : '🎉 完成！打開寶箱！', 'ok');
    setMic('busy'); setState('done');
    if (g.mode === 'boss' && bossResult !== 'win') { Sound.ui('timeup'); finish().then(showSummary); return; }
    // 寶箱：角色走過去、打開、勝利跳舞
    chest.classList.remove('hidden'); chest.src = 'img/item_chest.png';
    $('#gCard').className = 'wordcard hidden';
    hero.className = 'sprite hero run'; hero.style.transition = 'left 1.2s'; hero.style.left = '52%';
    Sound.ui(g.mode === 'boss' ? 'boss_win' : 'done');
    setTimeout(function () {
      chest.src = 'img/item_chest_open.png'; Sound.play('chest'); var cr = rect(chest); sparks(cr.left + cr.width / 2, cr.top + cr.height / 3, 30);
      hero.className = 'sprite hero victory'; $('#gPet').className = 'sprite pet cheer';
    }, 1300);
    finish().then(function (r) {
      setTimeout(function () {
        hero.style.transition = ''; hero.style.left = ''; $('#gCard').className = 'wordcard';
        showSummary(r);
      }, 2800);
    });
  }

  window.addEventListener('resize', function () { if (G && !G.ended && G.mode !== 'boss') placeSkyCoin(false); });

  // ---------- 啟動 ----------
  function boot() {
    loadWho();
    if (S.token) {
      call('me').then(function (me) { S.me = me; S.lastLevel = me.wallet.level; enterVillage(); }).catch(function () { S.token = ''; localStorage.removeItem('sv-token'); });
    }
    if (API.mode === 'cloud') API.flush();
  }
  boot();
})();
