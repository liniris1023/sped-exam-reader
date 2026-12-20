/* 學生端 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { Store, LS, esc, speak, toast, sfx } = HZ;
  let CFG = null, ME = null, TEST = null, ITEMS = [], QI = 0, RESULTS = [];
  let pad = null, Q = null; // Q = 目前題目狀態

  function show(id) {
    ['scrName', 'scrTests', 'scrGame', 'scrDone'].forEach(s => $(s).classList.toggle('hidden', s !== id));
    window.scrollTo(0, 0);
  }

  /* ---------- 1. 名字 ---------- */
  async function init() {
    try { CFG = await Store.getConfig(); }
    catch (e) { $('nameEmpty').innerHTML = '連不到老師後台，請檢查網路後重新整理。'; $('nameEmpty').classList.remove('hidden'); return; }
    const grid = $('nameGrid'); grid.innerHTML = '';
    const emo = { high: '🦁', mid: '🐼', low: '🐣' };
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
        b.innerHTML = `${emo[s.group] || '🙂'} ${esc(s.name)}`;
        b.onclick = () => pickStudent(s);
        grid.appendChild(b);
      });
    });
    $('nameEmpty').classList.toggle('hidden', CFG.students.length > 0);
    HZ.waitVoices().then(() => { $('voiceTip').textContent = '🔊 聲音：' + HZ.voiceName(); });
    Store.isRemote() && Store.flush();
  }
  function pickStudent(s) {
    ME = s; LS.set('hz_last_student', s.id);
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
    $('testEmpty').classList.toggle('hidden', tests.length > 0);
    show('scrTests');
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

  /* ---------- 2. 開始測驗 ---------- */
  function startTest(t) {
    TEST = t; ITEMS = t.items.slice(); QI = 0; RESULTS = [];
    $('whoG').textContent = '👤 ' + ME.name;
    show('scrGame');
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

  async function loadQuestion() {
    const it = ITEMS[QI];
    const group = ME.group || 'high';
    Q = { item: it, group, tries: 0, cands: [], hints: [], t0: Date.now(), traceMiss: null, puzzle: '', done: false, sd: null };
    $('qno').textContent = `第 ${QI + 1} / ${ITEMS.length} 題`;
    $('prog').style.width = (QI / ITEMS.length * 100) + '%';
    $('pWord').textContent = HZ.blankWord(it);
    $('pZy').textContent = CFG.settings.showZhuyin && it.z ? it.z : '';
    $('pSent').textContent = HZ.blankSentence(it);
    $('saySent').classList.toggle('hidden', !it.s);
    $('fb').textContent = ''; $('fb').className = 'feedback'; $('cands').innerHTML = '';
    $('nextBtn').classList.add('hidden');
    $('submitBtn').disabled = false;
    pad.clear(); pad.eraser = false; $('tPen').classList.add('on'); $('tEraser').classList.remove('on');

    // 依組別決定提示
    $('pSent').classList.toggle('hidden', group === 'high');
    $('hintRow').classList.toggle('hidden', group !== 'high');
    $('hint1').disabled = !it.s; $('hint2').disabled = false;
    $('partsBox').classList.add('hidden');
    $('steps').classList.toggle('hidden', group !== 'low');
    if (group === 'low' && !CFG.settings.lowSelfWrite) $('steps').querySelector('[data-s="write"]').classList.add('hidden');
    else $('steps').querySelector('[data-s="write"]').classList.remove('hidden');

    Q.sd = await HZ.loadStrokes(it.c);
    if (group === 'mid') showParts();
    if (group === 'low') {
      if (Q.sd) { showParts(); setStep('puzzle'); buildPuzzle(); }
      else { setStep('trace'); buildTrace(); }
    } else setStep('write');
    setTimeout(() => sayWord(), 300);
  }

  function sayWord() {
    const it = Q.item;
    speak(it.w && it.w !== it.c ? `${it.w}的${it.c}` : `${it.c}`, CFG.settings.rate);
  }
  $('sayWord').onclick = sayWord;
  $('saySent').onclick = () => speak(Q.item.s, CFG.settings.rate);
  $('hint1').onclick = () => { $('pSent').classList.remove('hidden'); if (!Q.hints.includes('句子')) Q.hints.push('句子'); speak(Q.item.s, CFG.settings.rate); };
  $('hint2').onclick = () => { if (!Q.sd) return toast('這個字沒有部件資料'); showParts(); if (!Q.hints.includes('部件')) Q.hints.push('部件'); };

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
    sfx('ok'); celebrate('🧩');
    $('fb').textContent = '拼對了！這是「' + Q.item.c + '」'; $('fb').className = 'feedback ok';
    speak(Q.item.c, CFG.settings.rate);
    setTimeout(() => { $('fb').textContent = ''; setStep('trace'); buildTrace(); }, 1600);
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
  function afterTrace(isReview) {
    sfx('ok');
    if (isReview) { return showNext(); }
    if (Q.group === 'low' && CFG.settings.lowSelfWrite) {
      $('fb').textContent = '描得很好！換你自己寫寫看'; $('fb').className = 'feedback ok';
      speak('描得很好！換你自己寫寫看', CFG.settings.rate);
      setTimeout(() => { $('fb').textContent = ''; setStep('write'); }, 1500);
    } else if (Q.group === 'low') {
      Q.correct = 'Y'; Q.firstTry = 'Y'; finishQuestion();
    }
  }

  /* ---------- 寫好了：AI 辨識 ---------- */
  $('submitBtn').onclick = async () => {
    if (pad.isEmpty()) { toast('先在格子裡寫字喔！'); return; }
    $('submitBtn').disabled = true; $('fb').textContent = '🔍 AI 看看你寫的字…'; $('fb').className = 'feedback';
    Q.tries++;
    const img = pad.thumb(200);
    Q.imgs = (Q.imgs || []).concat(img);
    let cands = null;
    try { cands = await HZ.recognize(pad); } catch (e) { cands = null; }
    if (!cands) {
      Q.cands.push('(無法辨識)');
      Q.correct = '?'; Q.firstTry = Q.tries === 1 ? '?' : 'N';
      $('fb').textContent = '網路好像不穩，老師會幫你看這個字 👍'; $('fb').className = 'feedback';
      return finishQuestion();
    }
    Q.cands.push(cands.slice(0, 5).join(''));
    const k = Math.max(1, +CFG.settings.leniency || 3);
    const ok = cands.slice(0, k).includes(Q.item.c);
    $('cands').innerHTML = 'AI 看到：' + cands.slice(0, 5).map((c, i) => `<span${c === Q.item.c ? ' style="background:#dff3e4;color:#2e7d43"' : ''}>${esc(c)}</span>`).join('');
    if (ok) {
      Q.correct = 'Y'; Q.firstTry = Q.tries === 1 ? 'Y' : 'N';
      $('fb').textContent = ['太棒了！寫對了！', '答對了，好厲害！', '完全正確！'][QI % 3]; $('fb').className = 'feedback ok';
      sfx('ok'); celebrate('⭐'); speak('答對了', CFG.settings.rate);
      return finishQuestion();
    }
    sfx('no');
    const max = Math.max(1, +CFG.settings.maxTries || 2);
    if (Q.tries < max) {
      $('fb').textContent = '差一點點！再寫一次'; $('fb').className = 'feedback no';
      speak('差一點點，再寫一次', CFG.settings.rate);
      if (Q.group !== 'low' && Q.sd) { showParts(); if (Q.group === 'high' && !Q.hints.includes('部件')) Q.hints.push('部件(答錯後)'); }
      setTimeout(() => { pad.clear(); $('submitBtn').disabled = false; }, 900);
      return;
    }
    Q.correct = 'N'; Q.firstTry = 'N';
    saveResult();
    $('fb').textContent = '沒關係，我們一起看正確的寫法'; $('fb').className = 'feedback no';
    speak('沒關係，我們一起看正確的寫法', CFG.settings.rate);
    setTimeout(() => { $('fb').textContent = ''; $('cands').innerHTML = ''; setStep('review'); $('steps').classList.add('hidden'); buildTrace(true); }, 1500);
  };

  function finishQuestion() { saveResult(); showNext(); }
  function saveResult() {
    if (Q.saved) return; Q.saved = true;
    const it = Q.item;
    const r = {
      id: HZ.uid(), ts: new Date().toISOString(), student: ME.name, sid: ME.id, group: HZ.GROUP_NAMES[Q.group] || Q.group,
      testId: TEST.id, testName: TEST.name, char: it.c, word: it.w || '', correct: Q.correct || 'Y', firstTry: Q.firstTry || (Q.correct === 'Y' ? 'Y' : 'N'),
      tries: Q.tries, cands: Q.cands.join(' | '), hints: Q.hints.join('、'), puzzle: Q.puzzle || '', traceMiss: Q.traceMiss == null ? '' : Q.traceMiss,
      secs: Math.round((Date.now() - Q.t0) / 1000), img: (Q.imgs || []).slice(-1)[0] || '',
    };
    RESULTS.push(r);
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
    const ratio = ok / RESULTS.length;
    const stars = ratio >= 0.9 ? 3 : ratio >= 0.6 ? 2 : 1;
    $('doneStars').textContent = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
    $('doneScore').textContent = `寫對 ${ok} / ${RESULTS.length} 個字`;
    $('doneTitle').textContent = stars === 3 ? '超級厲害！' : stars === 2 ? '很棒喔！' : '有進步，繼續加油！';
    $('doneGrid').innerHTML = RESULTS.map(r => `<div class="sum-item ${r.correct === 'Y' ? 'ok' : 'no'}">${esc(r.char)}<small>${r.correct === 'Y' ? '✔' : r.correct === '?' ? '待老師看' : '再練習'}</small></div>`).join('');
    show('scrDone');
    speak($('doneTitle').textContent + $('doneScore').textContent, CFG.settings.rate);
  }
  $('againBtn').onclick = () => startTest(TEST);
  $('homeBtn').onclick = () => pickStudent(ME);
  $('backName').onclick = () => { show('scrName'); init(); };
  $('quitGame').onclick = () => { if (confirm('確定要離開嗎？已作答的題目會保留。')) pickStudent(ME); };

  function celebrate(e) {
    const c = $('celebrate'); c.textContent = e; c.classList.add('show');
    setTimeout(() => c.classList.remove('show'), 700);
  }
  window.addEventListener('online', () => Store.isRemote() && Store.flush().then(ok => ok && $('offline').classList.add('hidden')));
  init();
})();
