/* 學生端 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { Store, LS, esc, speak, toast, sfx } = HZ;
  let CFG = null, ME = null, TEST = null, ITEMS = [], QI = 0, RESULTS = [];
  let pad = null, Q = null; // Q = 目前題目狀態

  function show(id) {
    ['scrName', 'scrPet', 'scrTests', 'scrIsle', 'scrKid', 'scrPick', 'scrGame', 'scrDone'].forEach(s => $(s).classList.toggle('hidden', s !== id));
    window.scrollTo(0, 0);
  }

  /* ---------- 1. 名字 ---------- */
  async function init() {
    try { CFG = await Store.getConfig(); }
    catch (e) { $('nameEmpty').innerHTML = '連不到老師後台，請檢查網路後重新整理。'; $('nameEmpty').classList.remove('hidden'); return; }
    const ha = $('homeAnimals'); ha.innerHTML = '';
    const pool = [].concat(window.HZ_ANIMALS.cheer || [], window.HZ_ANIMALS.think || []);
    if (pool.length) pool.slice(0, 7).forEach((src, i) => { const im = HZ.animalImg(src); im.style.animationDelay = (i * 0.15) + 's'; ha.appendChild(im); });
    else ha.textContent = '🐰🐻🦊🐼🐱';
    const grid = $('nameGrid'); grid.innerHTML = '';
    const groups = HZ.byGrade(CFG.students);
    groups.forEach(([g, list]) => {
      if (groups.length > 1 || g !== HZ.NO_GRADE) {
        const h = document.createElement('div'); h.className = 'grade-title';
        h.textContent = g === HZ.NO_GRADE ? '其他' : g;
        grid.appendChild(h);
      }
      list.forEach(({ s }) => {
        const b = document.createElement('button');
        b.className = 'name-btn';
        const mini = document.createElement('div'); Isle.render(mini, s.id, Isle.balance(s.id).island, { small: true }); b.appendChild(mini);
        b.insertAdjacentHTML('beforeend', `<span>${esc(s.name)}</span>`);
        b.onclick = () => enterStudent(s);
        grid.appendChild(b);
      });
    });
    $('nameEmpty').classList.toggle('hidden', CFG.students.length > 0);
    HZ.waitVoices().then(() => { $('voiceTip').textContent = '🔊 聲音：' + HZ.voiceName(); });
    Store.isRemote() && Store.flush();
  }
  /* ---------- 動物夥伴（存在這台平板上，每位學生各自一隻） ---------- */
  const PETS = ['小兔子', '小熊', '小貓咪', '熊貓', '小狐狸', '柴犬', '小雞', '企鵝', '倉鼠'];
  const petOf = s => Isle.petOf(Isle.balance(s.id).island) || +LS.get('hz_pet_' + s.id, 0) || 0;
  const kidOf = s => Isle.kidOf(Isle.balance(s.id).island);
  function setWho(s, kid, pet) { LS.set('hz_pet_' + s.id, pet); Isle.change(s.id, x => { x.who = kid + pet * 16; x.whoT = Date.now(); }); }
  const KIND_SET = { hello: 'think', think: 'think', cheer: 'cheer', comfort: 'comfort' };
  // 有選夥伴就用夥伴的動作圖，沒選就隨機
  function buddyImg(kind, cls) {
    const p = ME && petOf(ME);
    return p ? HZ.animalImg(`images/animals/${KIND_SET[kind] || 'think'}${p}.webp`, cls) : HZ.animalImg(kind, cls);
  }
  function showPetPicker(s) {
    $('whoP').textContent = '👤 ' + s.name;
    const g = $('petGrid'); g.innerHTML = '';
    PETS.forEach((name, i) => {
      const b = document.createElement('button'); b.className = 'pet-btn' + (petOf(s) === i + 1 ? ' on' : '');
      b.appendChild(HZ.animalImg(`images/animals/cheer${i + 1}.webp`, 'pet-img'));
      b.insertAdjacentHTML('beforeend', `<span>${name}</span>`);
      b.onmouseenter = () => {};
      b.onclick = () => {
        setWho(s, kidOf(s), i + 1); HZ.sfx('win');
        b.classList.add('picked');
        speak(`你選了${name}！我們一起加油吧！`, CFG.settings.rate);
        setTimeout(() => pickStudent(s, true), 1100);
      };
      g.appendChild(b);
    });
    show('scrPet');
    speak('選一隻你喜歡的動物夥伴', CFG.settings.rate);
  }
  $('changePet').onclick = () => showPetPicker(ME);
  $('backName2').onclick = () => { ME = null; show('scrName'); init(); };

  /* ---------- 我的小島 ---------- */
  let FRESH = null, BUY = null;
  const starTxt = n => `⭐ ${n}`;
  function drawIsle() {
    if (!ME) return;
    const b = Isle.balance(ME.id);
    $('isleName').textContent = $('isleName2').textContent = `🏝️ ${ME.name}的小島`;
    ['hubStars', 'isleStars', 'gameStars'].forEach(id => { $(id).textContent = starTxt(b.left); });
    if (!$('scrTests').classList.contains('hidden')) Isle.render($('hubStage'), ME.id, b.island);
    if (!$('scrIsle').classList.contains('hidden')) {
      if (!$('isleStage').querySelector('.drag')) Isle.render($('isleStage'), ME.id, b.island, { fresh: FRESH, onmove: moveItem });
      const n = Object.keys(b.island.items).length;
      $('shop').querySelectorAll('.shop-btn').forEach(el => {
        const c = Isle.BY[el.dataset.k], ok = b.left >= c.cost && n < Isle.MAX_ITEMS;
        el.classList.toggle('lock', !ok);
        el.querySelector('small').textContent = n >= Isle.MAX_ITEMS ? '小島滿了' : ok ? `⭐ ${c.cost}` : `還差 ${c.cost - b.left} ⭐`;
      });
    }
  }
  function moveItem(id, p) {
    FRESH = null;
    Isle.change(ME.id, x => { const it = x.items[id]; if (it) { it.x = Math.round(p[0] * 10) / 10; it.y = Math.round(p[1] * 10) / 10; it.t = Date.now(); } });
    sfx('snap'); drawIsle();
  }
  async function syncIsle() {
    if (!ME) return;
    const s = ME; $('syncLine').textContent = '☁️ 同步中…';
    const ok = await Isle.sync(s.id);
    if (ME !== s) return;
    $('syncLine').textContent = ok ? (Store.isRemote() ? '☁️ 小島已同步，換平板也看得到' : '') : '⚠️ 現在沒有網路，先存在這台平板';
    drawIsle();
  }
  function openIsle() {
    FRESH = null;
    if (!$('shop').children.length) Isle.CATALOG.forEach(c => {
      const el = document.createElement('button'); el.className = 'shop-btn'; el.dataset.k = c.k;
      el.innerHTML = `<img src="${c.img}" alt=""><span>${c.name}</span><small></small>`;
      el.onclick = () => askBuy(c);
      $('shop').appendChild(el);
    });
    show('scrIsle'); drawIsle();
  }
  function askBuy(c) {
    const left = Isle.balance(ME.id).left;
    if (left < c.cost) { sfx('oops'); toast(`再寫字拿 ${c.cost - left} 顆星，就可以蓋${c.name}！`); return; }
    if (Object.keys(Isle.balance(ME.id).island.items).length >= Isle.MAX_ITEMS) { toast('小島已經蓋滿了，好厲害！'); return; }
    BUY = c; $('buyImg').src = c.img; $('buyTitle').textContent = `要蓋${c.name}嗎？`;
    $('buyCost').textContent = `用掉 ⭐ ${c.cost}，還剩 ⭐ ${left - c.cost}`;
    $('buyModal').classList.remove('hidden');
  }
  $('buyNo').onclick = () => $('buyModal').classList.add('hidden');
  $('buyYes').onclick = () => {
    $('buyModal').classList.add('hidden');
    const c = BUY; BUY = null;
    if (!c || Isle.balance(ME.id).left < c.cost) return;
    FRESH = HZ.uid();
    Isle.change(ME.id, x => { const [px, py] = Isle.freeSpot(x, c.zone); x.items[FRESH] = { k: c.k, x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10, t: Date.now() }; });
    drawIsle(); window.scrollTo(0, 0); sfx('win'); party(true); toast(`${c.name}蓋好了！`);
  };
  function showKidPicker(s) {
    const g = $('kidGrid'); g.innerHTML = '';
    for (let i = 1; i <= Isle.KIDS; i++) {
      const b = document.createElement('button'); b.className = 'pet-btn' + (kidOf(s) === i ? ' on' : '');
      b.setAttribute('aria-label', '小島主人 ' + i);
      b.innerHTML = `<img class="kid-img" src="${Isle.DIR}kid${i}.webp" alt="">`;
      b.onclick = () => { setWho(s, i, petOf(s)); sfx('win'); b.classList.add('picked'); setTimeout(() => pickStudent(s, true), 700); };
      g.appendChild(b);
    }
    show('scrKid');
  }
  $('goIsle').onclick = $('toIsle').onclick = openIsle;
  $('backHub').onclick = () => pickStudent(ME);
  $('changeKid').onclick = () => showKidPicker(ME);
  // 換到別台平板寫字或蓋小島，回到這台時會更新
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncIsle(); });
  setInterval(() => { if (ME && !document.hidden && (!$('scrTests').classList.contains('hidden') || !$('scrIsle').classList.contains('hidden'))) syncIsle(); }, 25000);

  async function enterStudent(s) {
    ME = s; LS.set('hz_last_student', s.id);
    // 這台平板第一次用：先看後台有沒有選過主人和夥伴
    if (!kidOf(s) || !petOf(s)) { toast('正在找你的小島…', 6000); await Isle.sync(s.id); toast('找到了！', 600); if (ME !== s) return; }
    pickStudent(s);
  }
  function pickStudent(s, fromPet) {
    ME = s; LS.set('hz_last_student', s.id);
    if (!kidOf(s)) return showKidPicker(s);
    if (!petOf(s)) return showPetPicker(s);
    $('whoT').textContent = '👤 ' + s.name;
    const tests = CFG.tests.filter(t => t.active !== false && assigned(t, s));
    const list = $('testList'); list.innerHTML = '';
    tests.forEach(t => {
      const b = document.createElement('button');
      b.className = 'test-btn';
      b.innerHTML = `<span>📝 ${esc(t.name)}<br><small>${t.items.length} 個字</small></span><span>開始 ➜</span>`;
      b.onclick = () => startTest(t);
      list.appendChild(b);
    });
    $('teacherTests').classList.toggle('hidden', !tests.length);
    renderBanks();
    show('scrTests'); drawIsle(); syncIsle();
    if (tests.length === 1) speak('你好，' + s.name + '。按開始，就可以挑戰囉！', CFG.settings.rate);
  }
  function assigned(t, s) {
    const tg = t.target || { type: 'all' };
    if (tg.type === 'all') return true;
    if (tg.type === 'grades') return (tg.grades || []).includes(s.grade);
    if (tg.type === 'groups') return (tg.groups || []).includes(s.group);
    if (tg.type === 'students') return (tg.students || []).includes(s.id);
    return true;
  }

  /* ---------- 自己選挑戰：小四、小五、基礎字 → 課次 → 題數 ---------- */
  const BANKS = [
    { key: '四上', name: '小四生字', icon: '🍀', cls: 'b4' },
    { key: '五上', name: '小五生字', icon: '🚀', cls: 'b5' },
    { key: '小五基礎字', name: '基礎字', icon: '🌱', cls: 'b0' },
  ];
  const COUNTS = [5, 10, 0]; // 0 = 全部
  let BANK = null, PICKED = new Set(), COUNT = 5;
  const lessonName = (b, l) => ((HZ.WD.lessonNames || {})[b.key] || {})[l] || `第 ${l} 課`;
  const lessonKeys = b => Object.keys(HZ.WD.lessons[b.key] || {}).map(Number).sort((x, y) => x - y);

  function renderBanks() {
    const g = $('bankGrid'); g.innerHTML = '';
    BANKS.forEach(b => {
      const n = lessonKeys(b).reduce((t, l) => t + HZ.lessonChars(b.key, l).length, 0);
      const el = document.createElement('button'); el.className = 'bank-btn ' + b.cls;
      el.innerHTML = `<span class="bank-icon">${b.icon}</span><span>${b.name}</span><small>${n} 個字</small>`;
      el.onclick = () => openBank(b);
      g.appendChild(el);
    });
  }
  function openBank(b) {
    BANK = b; PICKED = new Set();
    $('whoK').textContent = '👤 ' + ME.name;
    $('pickTitle').textContent = `${b.icon} ${b.name}`;
    const g = $('lessonGrid'); g.innerHTML = '';
    lessonKeys(b).forEach(l => {
      const el = document.createElement('button'); el.className = 'lesson-btn'; el.setAttribute('aria-pressed', 'false');
      el.innerHTML = `<b>${esc(lessonName(b, l))}</b><small>${HZ.lessonChars(b.key, l).length} 個字</small>`;
      el.onclick = () => {
        PICKED.has(l) ? PICKED.delete(l) : PICKED.add(l);
        el.classList.toggle('on', PICKED.has(l)); el.setAttribute('aria-pressed', PICKED.has(l));
        sfx('pop'); updatePick();
      };
      g.appendChild(el);
    });
    const row = $('countRow'); row.innerHTML = '';
    COUNTS.forEach(n => {
      const el = document.createElement('button'); el.className = 'count-btn'; el.dataset.n = n;
      el.textContent = n ? n + ' 個' : '全部';
      el.onclick = () => { COUNT = n; sfx('pop'); updatePick(); };
      row.appendChild(el);
    });
    updatePick(); show('scrPick');
  }
  // 每個字記住自己的課次，老師端的成績就能依課次篩選
  function pickedItems() {
    return [...PICKED].flatMap(l => HZ.lessonChars(BANK.key, l).map(x => ({
      c: x.c, w: x.w, s: x.s, z: x.z,
      tid: `self-${BANK.key}-${l}`, tname: `自選・${BANK.name} ${lessonName(BANK, l)}`,
    })));
  }
  function updatePick() {
    document.querySelectorAll('.count-btn').forEach(e => e.classList.toggle('on', +e.dataset.n === COUNT));
    const all = pickedItems().length, n = COUNT ? Math.min(COUNT, all) : all;
    $('pickStart').disabled = !all;
    $('pickStart').textContent = all ? `開始寫 ${n} 個字 ➜` : BANK.key === '小五基礎字' ? '先選一類' : '先選一課';
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function startSelf() {
    const items = shuffle(pickedItems());
    if (!items.length) return;
    startTest({ id: 'self', name: '自選', items: COUNT ? items.slice(0, COUNT) : items, self: true });
  }
  $('pickStart').onclick = startSelf;
  $('backTests').onclick = () => pickStudent(ME);

  /* ---------- 2. 開始測驗 ---------- */
  function startTest(t) {
    TEST = t; ITEMS = t.items.slice(); QI = 0; RESULTS = [];
    $('whoG').textContent = '👤 ' + ME.name;
    show('scrGame'); drawIsle();
    if (!pad) {
      pad = new HZ.Pad($('pad'));
      $('tPen').onclick = () => { pad.eraser = false; $('tPen').classList.add('on'); $('tEraser').classList.remove('on'); };
      $('tEraser').onclick = () => { pad.eraser = true; $('tEraser').classList.add('on'); $('tPen').classList.remove('on'); };
      $('tUndo').onclick = () => pad.undo();
      $('tClear').onclick = () => pad.clear();
    }
    loadQuestion();
  }

  function setStep(step) {
    Q.step = step;
    $('puzzleArea').classList.toggle('hidden', step !== 'puzzle');
    $('traceArea').classList.toggle('hidden', step !== 'trace' && step !== 'review');
    $('writeArea').classList.toggle('hidden', step !== 'write');
    const order = ['puzzle', 'trace', 'write'];
    document.querySelectorAll('#steps span').forEach(sp => {
      const s = sp.dataset.s;
      sp.classList.toggle('on', s === step);
      sp.classList.toggle('done', order.indexOf(s) < order.indexOf(step));
    });
    if (step === 'write') setTimeout(() => pad.resize(), 30);
  }

  /* 語詞挖空：火鍋的鍋 → 火（　） */
  function wordHtml(it) {
    const w = it.w || it.c;
    if (!w.includes(it.c)) return `${esc(w)} <span class="blank">？</span>`;
    return Array.from(w).map(ch => ch === it.c ? '<span class="blank">？</span>' : esc(ch)).join('');
  }
  function sentHtml(it) {
    return esc(it.s || '').split(esc(it.c)).join('<span class="blank sm">？</span>');
  }
  function setPic(it) {
    const box = $('pPic'), src = HZ.wordImage(it);
    box.innerHTML = '';
    if (src) {
      const img = new Image(); img.alt = it.w || ''; img.src = src;
      img.onerror = () => { box.innerHTML = ''; box.appendChild(HZ.animalImg('think', 'pic-animal')); };
      box.appendChild(img);
    } else box.appendChild(HZ.animalImg('think', 'pic-animal'));
  }
  function fillBlank() { document.querySelectorAll('#pWord .blank,#pSent .blank').forEach(b => { b.textContent = Q.item.c; b.classList.add('ok'); }); }
  function buddySay(kind, text) {
    const b = $('buddy');
    (b.querySelector('img,.animal-emoji')).replaceWith(buddyImg(kind));
    $('buddyText').textContent = text;
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
  }

  async function loadQuestion() {
    const it = ITEMS[QI];
    const group = ME.group || 'high';
    Q = { item: it, group, tries: 0, cands: [], hints: [], t0: Date.now(), traceMiss: null, puzzle: '', done: false, sd: null };
    $('qno').textContent = `第 ${QI + 1} / ${ITEMS.length} 題`;
    $('prog').style.width = (QI / ITEMS.length * 100) + '%';
    $('pWord').innerHTML = wordHtml(it);
    $('pZy').textContent = CFG.settings.showZhuyin && it.z ? it.z : '';
    $('pSent').innerHTML = sentHtml(it);
    setPic(it);
    $('saySent').classList.toggle('hidden', !it.s || group === 'high');
    $('pSent').classList.toggle('hidden', group !== 'low' || !it.s);
    $('fb').textContent = ''; $('fb').className = 'feedback'; $('cands').innerHTML = '';
    $('nextBtn').classList.add('hidden');
    $('needBadge').classList.add('hidden');
    $('tryTag').textContent = '第 1 次';
    $('submitBtn').disabled = false;
    $('partsBox').classList.add('hidden');
    $('steps').classList.add('hidden');
    pad.clear(); pad.eraser = false; $('tPen').classList.add('on'); $('tEraser').classList.remove('on');
    buddySay('hello', ['聽聽看，括號裡是哪個字？', '看圖想一想，寫出括號裡的字！', '你一定可以的，寫寫看！'][QI % 3]);
    Q.sd = await HZ.loadStrokes(it.c);
    setStep('write');
    setTimeout(() => sayWord(), 300);
  }

  function sayWord() { const it = Q.item; speak(it.w || it.c, CFG.settings.rate); }
  $('sayWord').onclick = sayWord;
  $('saySent').onclick = () => { $('pSent').classList.remove('hidden'); if (!Q.hints.includes('句子')) Q.hints.push('句子'); speak(Q.item.s, CFG.settings.rate); };

  function showParts() {
    const box = $('partsSvg'); box.innerHTML = '';
    if (!Q.sd) { $('partsBox').classList.add('hidden'); return; }
    box.appendChild(HZ.scatteredSvg(Q.sd, Q.item.c.charCodeAt(0)));
    $('partsBox').classList.remove('hidden');
  }

  /* ---------- 低組：拼部件（部件放在下方托盤，拖進田字格） ---------- */
  function buildPuzzle() {
    const sd = Q.sd, holder = $('puzzleHolder'); holder.innerHTML = '';
    const parts = HZ.partGroups(sd);
    const n = parts.length, trayY = 1080, trayH = 440;
    const VB = { x: -20, y: -20, w: 1064, h: trayY + trayH + 40 };
    const svg = HZ.svgEl('svg', { viewBox: `${VB.x} ${VB.y} ${VB.w} ${VB.h}`, class: 'puzzle' });
    svg.appendChild(HZ.svgEl('rect', { x: 0, y: 0, width: 1024, height: 1024, fill: '#fff', stroke: '#ef6f6c', 'stroke-width': 10, rx: 24 }));
    svg.appendChild(HZ.svgEl('line', { x1: 512, y1: 0, x2: 512, y2: 1024, stroke: '#f3b0ae', 'stroke-width': 5, 'stroke-dasharray': '24 18' }));
    svg.appendChild(HZ.svgEl('line', { x1: 0, y1: 512, x2: 1024, y2: 512, stroke: '#f3b0ae', 'stroke-width': 5, 'stroke-dasharray': '24 18' }));
    svg.appendChild(HZ.partGroupEl(sd, sd.strokes.map((_, i) => i), '#ececec'));
    svg.appendChild(HZ.svgEl('rect', { x: 0, y: trayY, width: 1024, height: trayH, fill: '#fff6dd', stroke: '#e0c27a', 'stroke-width': 6, rx: 30, 'stroke-dasharray': '20 14' }));
    const order = parts.map((_, i) => i).sort(() => Math.random() - 0.5);
    if (n > 1 && order.every((v, i) => v === i)) order.reverse();
    const cellW = 1024 / n;
    const pieces = [];
    parts.forEach((idx, i) => {
      const b = HZ.partBBox(sd, idx);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      const slot = order.indexOf(i);
      const ts = Math.min(0.9, (cellW - 50) / b.w, (trayH - 60) / b.h);
      const home = { x: cx, y: cy };
      const p = { px: cellW * slot + cellW / 2, py: trayY + trayH / 2, s: ts, ts, locked: false };
      const g = HZ.svgEl('g', { class: 'piece' });
      g.appendChild(HZ.svgEl('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: 'transparent' }));
      g.appendChild(HZ.partGroupEl(sd, idx, HZ.COLORS[i % 4]));
      const place = () => g.setAttribute('transform', `translate(${p.px} ${p.py}) scale(${p.s}) translate(${-cx} ${-cy})`);
      place(); svg.appendChild(g); pieces.push(p);
      let start = null;
      const pt = e => new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      g.addEventListener('pointerdown', e => {
        if (p.locked) return; e.preventDefault();
        svg.appendChild(g); // 先移到最上層，再抓住指標（順序不能反）
        try { g.setPointerCapture(e.pointerId); } catch (err) {}
        const q = pt(e); start = { x: q.x, y: q.y, px: p.px, py: p.py }; g.classList.add('drag');
      });
      g.addEventListener('pointermove', e => {
        if (!start) return; const q = pt(e);
        p.px = start.px + q.x - start.x; p.py = start.py + q.y - start.y;
        p.s = p.py < trayY - 40 ? 1 : p.ts; place();
      });
      const end = () => {
        if (!start) return; start = null; g.classList.remove('drag');
        if (Math.hypot(p.px - home.x, p.py - home.y) < 130) {
          p.px = home.x; p.py = home.y; p.s = 1; p.locked = true; g.classList.add('locked'); place(); sfx('snap');
          if (pieces.every(x => x.locked)) puzzleDone();
        } else if (p.py < trayY - 40) {
          // 放錯位置：輕輕彈回托盤
          sfx('no'); p.px = cellW * slot + cellW / 2; p.py = trayY + trayH / 2; p.s = p.ts; place();
          Q.puzzleMiss = (Q.puzzleMiss || 0) + 1;
        }
      };
      g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    });
    holder.appendChild(svg);
    Q.puzzleT0 = Date.now(); Q.puzzleMiss = 0;
  }
  function puzzleDone() {
    Q.puzzle = Math.round((Date.now() - Q.puzzleT0) / 1000) + '秒' + (Q.puzzleMiss ? `(放錯${Q.puzzleMiss}次)` : '');
    sfx('snap'); buddySay('cheer', '拼好了！現在自己寫一次');
    $('fb').textContent = '拼好了！現在自己寫一次 ✏️'; $('fb').className = 'feedback ok';
    speak('拼好了！現在不看提示，自己寫一次', CFG.settings.rate);
    setTimeout(() => { $('fb').textContent = ''; $('fb').className = 'feedback'; setStep('write'); pad.clear(); $('submitBtn').disabled = false; }, 1800);
  }

  /* ---------- 描寫（hanzi-writer） ---------- */
  let writer = null;
  function buildTrace(isReview) {
    const box = $('traceBox'); box.innerHTML = '';
    const size = Math.min(box.clientWidth || 420, 520);
    const grid = HZ.gridSvg(false); grid.setAttribute('class', 'grid');
    grid.appendChild(HZ.svgEl('line', { x1: 512, y1: 0, x2: 512, y2: 1024, stroke: '#f3b0ae', 'stroke-width': 5, 'stroke-dasharray': '24 18' }));
    grid.appendChild(HZ.svgEl('line', { x1: 0, y1: 512, x2: 1024, y2: 512, stroke: '#f3b0ae', 'stroke-width': 5, 'stroke-dasharray': '24 18' }));
    box.appendChild(grid);
    const holder = document.createElement('div'); holder.style.position = 'relative'; box.appendChild(holder);
    $('traceTip').textContent = isReview ? `正確答案是「${Q.item.c}」，跟著描一次` : '跟著灰色的字，一筆一筆描寫';
    if (!Q.sd) { holder.innerHTML = `<div style="font-size:${size * 0.8}px;text-align:center;line-height:${size}px;color:#ccc">${esc(Q.item.c)}</div>`; setTimeout(afterTrace, 2500); return; }
    writer = HanziWriter.create(holder, Q.item.c, {
      width: size, height: size, padding: 10, showCharacter: false, showOutline: true,
      outlineColor: '#d6d6d6', strokeColor: '#3b3340', drawingColor: '#3b6fd8', drawingWidth: 26,
      highlightColor: '#ffb703', showHintAfterMisses: 1, strokeAnimationSpeed: 1, delayBetweenStrokes: 250,
      charDataLoader: (c, ok, fail) => ok({ strokes: Q.sd.strokes, medians: Q.sd.medians, radStrokes: Q.sd.radStrokes }),
    });
    writer.quiz({
      onComplete: s => { if (!isReview) Q.traceMiss = s.totalMistakes; afterTrace(isReview); },
    });
  }
  $('traceAnim').onclick = () => { if (!writer) return; writer.cancelQuiz(); writer.animateCharacter({ onComplete: () => buildTrace(Q.step === 'review') }); };
  $('traceRestart').onclick = () => buildTrace(Q.step === 'review');
  function afterTrace() { sfx('snap'); showNext(); }

  /* ---------- 寫好了：AI 辨識 ---------- */
  const CHEERS = ['太棒了！寫對了！', '答對了，好厲害！', '完全正確！', '哇！你是生字小勇士！', '寫得好漂亮！'];
  const ENCOURAGE = ['沒關係！看看部件提示，再寫一次', '差一點點！看提示想一想', '別擔心，看部件拼拼看，你可以的！'];
  $('submitBtn').onclick = async () => {
    if (pad.isEmpty()) { toast('先在格子裡寫字喔！'); return; }
    $('submitBtn').disabled = true; $('fb').textContent = '🔍 小動物在看你寫的字…'; $('fb').className = 'feedback';
    Q.tries++;
    const img = pad.thumb(200);
    Q.imgs = (Q.imgs || []).concat(img);
    let cands = null;
    try { cands = await HZ.recognize(pad); } catch (e) { cands = null; }
    if (!cands) {
      Q.cands.push('(無法辨識)');
      if (Q.tries === 1) { Q.correct = '?'; Q.firstTry = '?'; }
      $('fb').textContent = '網路好像不穩，老師會幫你看這個字 👍'; $('fb').className = 'feedback';
      return finishQuestion();
    }
    Q.cands.push(cands.slice(0, 5).join(''));
    const k = Math.max(1, +CFG.settings.leniency || 3);
    const ok = cands.slice(0, k).includes(Q.item.c);
    $('cands').innerHTML = '小動物看到：' + cands.slice(0, 5).map(c => `<span${c === Q.item.c ? ' class="hit"' : ''}>${esc(c)}</span>`).join('');

    if (ok && Q.tries === 1) {          // 第一次就寫對
      Q.correct = 'Y'; Q.firstTry = 'Y';
      const msg = CHEERS[Math.floor(Math.random() * CHEERS.length)];
      $('fb').textContent = msg; $('fb').className = 'feedback ok';
      fillBlank(); buddySay('cheer', msg); party(); HZ.sfx('win'); speak(msg, CFG.settings.rate);
      return finishQuestion();
    }
    if (ok) {                          // 看部件提示後第二次寫對（第一次已算錯）
      Q.correct = 'N'; Q.firstTry = 'N'; Q.hints.push('部件提示後寫對');
      $('fb').textContent = '寫對了！看提示就會了，下次一次寫對！'; $('fb').className = 'feedback ok';
      fillBlank(); buddySay('cheer', '寫對了！這個字要多看幾次喔'); party(true); HZ.sfx('ok'); speak('寫對了！這個字要多看幾次喔', CFG.settings.rate);
      return finishQuestion();
    }
    if (Q.tries === 1) {               // 第一次寫錯 → 算錯，給拆字部件提示
      Q.correct = 'N'; Q.firstTry = 'N';
      const msg = ENCOURAGE[Math.floor(Math.random() * ENCOURAGE.length)];
      HZ.sfx('oops'); buddySay('comfort', msg);
      $('fb').textContent = msg; $('fb').className = 'feedback no';
      $('tryTag').textContent = '第 2 次（有提示）';
      speak(msg, CFG.settings.rate);
      Q.hints.push('部件');
      setTimeout(() => {
        pad.clear(); $('cands').innerHTML = '';
        if (Q.sd && Q.group === 'low') { showParts(); setStep('puzzle'); buildPuzzle(); }
        else { if (Q.sd) showParts(); $('submitBtn').disabled = false; }
      }, 1200);
      return;
    }
    // 第二次還是寫錯 → 標記需加強
    Q.correct = 'N'; Q.firstTry = 'N'; Q.hints.push('需加強');
    saveResult();
    HZ.sfx('oops');
    $('needBadge').classList.remove('hidden');
    $('fb').textContent = '這個字我們要多練習！一起看正確寫法'; $('fb').className = 'feedback no';
    buddySay('comfort', '沒關係，看筆順描一次，就會記住囉！');
    speak('這個字要加強練習喔。沒關係，我們一起看正確的寫法', CFG.settings.rate);
    setTimeout(() => { $('cands').innerHTML = ''; setStep('review'); buildTrace(true); setTimeout(() => $('traceAnim').click(), 400); }, 1800);
  };

  function finishQuestion() { saveResult(); showNext(); }
  function saveResult() {
    if (Q.saved) return; Q.saved = true;
    const it = Q.item;
    const r = {
      id: HZ.uid(), ts: new Date().toISOString(), student: ME.name, sid: ME.id, group: HZ.GROUP_NAMES[Q.group] || Q.group,
      testId: it.tid || TEST.id, testName: it.tname || TEST.name, char: it.c, word: it.w || '', correct: Q.correct || 'Y', firstTry: Q.firstTry || (Q.correct === 'Y' ? 'Y' : 'N'),
      tries: Q.tries, cands: Q.cands.join(' | '), hints: Q.hints.join('、'), puzzle: Q.puzzle || '', traceMiss: Q.traceMiss == null ? '' : Q.traceMiss,
      secs: Math.round((Date.now() - Q.t0) / 1000), img: (Q.imgs || []).slice(-1)[0] || '',
    };
    RESULTS.push(r);
    const got = Isle.addResult(ME.id, r);
    if (got) {
      const gs = $('gameStars'); gs.dataset.plus = `+${got}⭐`; drawIsle();
      gs.classList.remove('gain'); void gs.offsetWidth; gs.classList.add('gain');
    }
    Store.addResult(r).then(ok => $('offline').classList.toggle('hidden', ok !== false));
  }
  function showNext() {
    if (Q.done) return; Q.done = true;
    $('submitBtn').disabled = true;
    $('nextBtn').classList.remove('hidden');
    $('nextBtn').textContent = QI + 1 < ITEMS.length ? '下一題 ➜' : '看成績 🏆';
  }
  $('nextBtn').onclick = () => { QI++; if (QI < ITEMS.length) loadQuestion(); else done(); };

  function done() {
    $('prog').style.width = '100%';
    const ok = RESULTS.filter(r => r.correct === 'Y').length;
    const need = RESULTS.filter(r => (r.hints || '').includes('需加強'));
    const ratio = ok / RESULTS.length;
    const stars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1;
    $('doneStars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
    $('doneScore').textContent = `寫對 ${ok} / ${RESULTS.length} 個字`;
    $('doneTitle').textContent = stars === 3 ? '超級厲害！' : stars === 2 ? '很棒喔！' : '有進步，繼續加油！';
    $('doneGrid').innerHTML = RESULTS.map(r => {
      const nd = (r.hints || '').includes('需加強');
      const cls = r.correct === 'Y' ? 'ok' : nd ? 'need' : r.correct === '?' ? '' : 'no';
      const tag = r.correct === 'Y' ? '✔ 一次就對' : nd ? '⚠ 要加強' : r.correct === '?' ? '待老師看' : '看提示寫對';
      return `<div class="sum-item ${cls}">${esc(r.char)}<small>${tag}</small></div>`;
    }).join('');
    $('needBox').classList.toggle('hidden', !need.length);
    $('needChars').textContent = need.map(r => r.char).join('　');
    const got = RESULTS.reduce((a, r) => a + Isle.points(r), 0);
    $('earnBox').textContent = `🏝️ 這次得到 ⭐ ${got}，可以拿去蓋小島！`;
    $('earnBox').classList.toggle('hidden', !got);
    $('doneMascot').innerHTML = ''; $('doneMascot').appendChild(buddyImg(stars >= 2 ? 'cheer' : 'comfort', 'done-animal'));
    if (stars >= 2) setTimeout(() => party(), 300);
    show('scrDone');
    speak($('doneTitle').textContent + $('doneScore').textContent + (need.length ? '。要加強練習的字有：' + need.map(r => r.char).join('、') : ''), CFG.settings.rate);
  }
  $('againBtn').onclick = () => TEST.self ? startSelf() : startTest(TEST); // 自選的會重新抽字
  $('homeBtn').onclick = () => pickStudent(ME);
  $('backName').onclick = () => { ME = null; show('scrName'); init(); };
  $('quitGame').onclick = () => { if (confirm('確定要離開嗎？已作答的題目會保留。')) pickStudent(ME); };

  function party(small) {
    const layer = $('confetti'); layer.innerHTML = '';
    const items = ['⭐', '🌟', '💖', '🎉', '🍬', '🌸', '✨', '🎈'];
    const n = small ? 14 : 34;
    for (let i = 0; i < n; i++) {
      const e = document.createElement('span');
      e.textContent = items[i % items.length];
      e.style.left = Math.random() * 100 + 'vw';
      e.style.fontSize = (26 + Math.random() * 30) + 'px';
      e.style.animationDelay = (Math.random() * 0.4) + 's';
      e.style.animationDuration = (1.4 + Math.random() * 1.2) + 's';
      layer.appendChild(e);
    }
    const big = $('bigCheer'); big.innerHTML = ''; big.appendChild(buddyImg('cheer'));
    big.classList.remove('show'); void big.offsetWidth; big.classList.add('show');
    setTimeout(() => { layer.innerHTML = ''; big.classList.remove('show'); }, 2600);
  }
  function celebrate(e) {
    const c = $('celebrate'); c.textContent = e; c.classList.add('show');
    setTimeout(() => c.classList.remove('show'), 700);
  }
  window.addEventListener('online', () => Store.isRemote() && Store.flush().then(ok => ok && $('offline').classList.add('hidden')));
  init();
})();
