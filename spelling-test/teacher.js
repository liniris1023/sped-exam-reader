/* 老師端 */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const { Store, LS, esc, toast } = HZ;
  let CFG = null, PIN = '', RESULTS = [];
  let grade = '五上', lesson = 1;
  let SEL = []; // 這次題目 [{c,w,s,z,src}]

  /* ---------- 登入 ---------- */
  $('modeLine').textContent = Store.isRemote() ? '☁️ 已連線 Google 試算表後台' : '💻 本機模式（資料只存在這台電腦，可到「設定」連線後台）';
  $('loginTip').textContent = Store.isRemote() ? '密碼是你在 Apps Script 設定的 TEACHER_PIN' : '本機模式預設密碼：1234';
  $('pinIn').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
  $('loginBtn').onclick = login;
  async function login() {
    const pin = $('pinIn').value.trim();
    let ok = false;
    try { ok = await Store.checkPin(pin); } catch (e) { toast('連不到後台：' + e.message); return; }
    if (!ok) { toast('密碼不對喔'); return; }
    PIN = pin; sessionStorage.setItem('hz_pin', pin);
    $('login').classList.add('hidden'); $('main').classList.remove('hidden');
    await reload();
  }
  async function reload() {
    CFG = await Store.getConfig();
    renderStudents(); renderGradeBtns(); renderSel(); renderTests(); renderSettings(); renderTargets();
  }
  const saved = sessionStorage.getItem('hz_pin');
  if (saved) { $('pinIn').value = saved; login(); }

  document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    ['tabStudents', 'tabMake', 'tabTests', 'tabIsle', 'tabResults', 'tabStats', 'tabPractice', 'tabSettings'].forEach(t => $(t).classList.toggle('hidden', t !== b.dataset.tab));
    if (b.dataset.tab === 'tabResults') loadResults();
    if (b.dataset.tab === 'tabIsle') loadIsles();
    if (b.dataset.tab === 'tabMake') renderTargets();
    if (b.dataset.tab === 'tabPractice') initPractice();
    if (b.dataset.tab === 'tabStats') initStats();
  });

  async function save(msg) {
    try { await Store.saveConfig(CFG, PIN); toast(msg || '已儲存 ✔'); return true; }
    catch (e) { toast('儲存失敗：' + e.message, 4000); return false; }
  }

  /* ---------- 學生 ---------- */
  function renderStudents() {
    const body = $('stuBody'); body.innerHTML = '';
    HZ.byGrade(CFG.students).forEach(([g, list]) => {
      const h = document.createElement('tr'); h.className = 'grade-head';
      h.innerHTML = `<td colspan="4">📘 ${esc(g)} <span class="muted">（${list.length} 人）</span></td>`;
      body.appendChild(h);
      list.forEach(({ s }) => {
        const tr = document.createElement('tr');
        const opts = HZ.GRADES.map(x => `<option ${s.grade === x ? 'selected' : ''}>${x}</option>`).join('');
        tr.innerHTML = `<td><input type="text" value="${esc(s.name)}" style="width:160px"></td>
          <td><select>${s.grade ? '' : `<option value="" selected>${HZ.NO_GRADE}</option>`}${opts}</select></td>
          <td><span class="grp">${['high', 'mid', 'low'].map(k => `<button class="${k} ${s.group === k ? 'on' : ''}" data-g="${k}">${HZ.GROUP_NAMES[k]}</button>`).join('')}</span></td>
          <td><button class="btn small ghost">🗑️</button></td>`;
        tr.querySelector('input').oninput = e => { s.name = e.target.value.trim(); };
        tr.querySelector('select').onchange = e => { s.grade = e.target.value; renderStudents(); };
        tr.querySelectorAll('.grp button').forEach(b => b.onclick = () => { s.group = b.dataset.g; renderStudents(); });
        tr.querySelector('.ghost').onclick = () => {
          if (confirm(`刪除 ${s.name}？（成績會保留）`)) { CFG.students.splice(CFG.students.indexOf(s), 1); renderStudents(); }
        };
        body.appendChild(tr);
      });
    });
    if (!CFG.students.length) body.innerHTML = '<tr><td colspan="4" class="muted">還沒有學生，請在上面輸入名字。</td></tr>';
  }
  $('addStu').onclick = () => {
    const names = $('newNames').value.split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean);
    if (!names.length) return toast('請輸入名字');
    names.forEach(n => CFG.students.push({ id: HZ.uid(), name: n, grade: $('newGrade').value, group: $('newGroup').value }));
    $('newNames').value = ''; renderStudents(); toast('記得按「儲存學生」');
  };
  $('saveStu').onclick = async () => { if (await save('學生名單已儲存 ✔')) $('stuSaved').textContent = '已儲存 ' + new Date().toLocaleTimeString(); };

  /* ---------- 出題 ---------- */
  function renderGradeBtns() {
    const gb = $('gradeBtns'); gb.innerHTML = '';
    Object.keys(HZ.WD.lessons).forEach(g => {
      const b = document.createElement('button'); b.textContent = /^[一二三四五六]上$/.test(g) ? g.replace('上', '年級上學期') + ((HZ.WD.publisher || {})[g] ? '（' + HZ.WD.publisher[g] + '）' : '') : '⭐ ' + g;
      b.className = g === grade ? 'on' : '';
      b.onclick = () => { grade = g; lesson = 1; renderGradeBtns(); };
      gb.appendChild(b);
    });
    const lb = $('lessonBtns'); lb.innerHTML = '';
    Object.keys(HZ.WD.lessons[grade] || {}).map(Number).sort((a, b) => a - b).forEach(l => {
      const nm = ((HZ.WD.lessonNames || {})[grade] || {})[l]; const b = document.createElement('button'); b.textContent = nm || `第${l}課`;
      b.className = l === lesson ? 'on' : '';
      b.onclick = () => { lesson = l; renderGradeBtns(); };
      lb.appendChild(b);
    });
    renderChips();
  }
  function renderChips() {
    const box = $('chips'); box.innerHTML = '';
    HZ.lessonChars(grade, lesson).forEach(it => {
      const b = document.createElement('button');
      const on = SEL.some(x => x.c === it.c);
      b.className = 'chip' + (on ? ' on' : ''); b.innerHTML = HZ.charHtml(it.c); b.title = it.w + '：' + it.s;
      b.onclick = () => { toggle(it); };
      box.appendChild(b);
    });
  }
  function toggle(it, force) {
    const i = SEL.findIndex(x => x.c === it.c);
    if (i >= 0 && force !== true) SEL.splice(i, 1);
    else if (i < 0 && force !== false) SEL.push({ c: it.c, w: it.w || '', s: it.s || '', z: it.z || '', src: it.src || '' });
    renderChips(); renderSel(); suggestName();
  }
  $('selAll').onclick = () => HZ.lessonChars(grade, lesson).forEach(it => toggle(it, true));
  $('selNone').onclick = () => HZ.lessonChars(grade, lesson).forEach(it => toggle(it, false));
  $('directAdd').onclick = () => {
    const txt = $('directIn').value;
    const re = /([㐀-鿿豈-﫿])(?:\s*[(（]([^)）]*)[)）])?/g;
    let m, n = 0;
    while ((m = re.exec(txt))) {
      const c = m[1]; let w = (m[2] || '').trim();
      if (SEL.some(x => x.c === c)) continue;
      const db = HZ.findChar(c);
      const it = { c, w: w || (db ? db.w : ''), s: db && (!w || w === db.w) ? db.s : '', z: db ? db.z : '', src: '自訂' };
      SEL.push(it); n++;
    }
    $('directIn').value = '';
    renderSel(); renderChips(); suggestName();
    toast(n ? `加入 ${n} 個字` : '沒有新的字');
  };
  $('directIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('directAdd').click(); });
  $('shuffleSel').onclick = () => { SEL.sort(() => Math.random() - 0.5); renderSel(); };
  $('clearSel').onclick = () => { SEL = []; renderSel(); renderChips(); };

  function renderSel() {
    $('selCount').textContent = SEL.length;
    const body = $('selBody'); body.innerHTML = '';
    SEL.forEach((it, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td style="font-size:32px;text-align:center">${esc(it.c)}</td>
        <td><input type="text" value="${esc(it.w)}" placeholder="例：${esc(it.c)}子"></td>
        <td><input type="text" value="${esc(it.s)}" placeholder="例句（要包含這個字）"></td>
        <td class="pv"></td>
        <td><button class="btn small ghost">✕</button></td>`;
      const [wi, si] = tr.querySelectorAll('input');
      wi.oninput = () => { it.w = wi.value.trim(); };
      si.oninput = () => { it.s = si.value.trim(); };
      if (!it.w) wi.style.borderColor = '#ef6f6c';
      tr.querySelector('.ghost').onclick = () => { SEL.splice(i, 1); renderSel(); renderChips(); };
      body.appendChild(tr);
      HZ.loadStrokes(it.c).then(sd => {
        const td = tr.querySelector('.pv');
        if (!sd) { td.innerHTML = '<span class="muted">無筆畫資料</span>'; return; }
        const svg = HZ.partColoredSvg(sd, true); svg.style.width = '56px'; td.appendChild(svg);
        const sc = HZ.scatteredSvg(sd, it.c.charCodeAt(0)); sc.style.width = '56px'; td.appendChild(sc);
      });
    });
    if (!SEL.length) body.innerHTML = '<tr><td colspan="5" class="muted">從上面點選或輸入字</td></tr>';
  }
  function suggestName() {
    if ($('testName').dataset.touched) return;
    const srcs = [...new Set(SEL.map(x => x.src).filter(Boolean))];
    const d = new Date();
    $('testName').value = (srcs.length === 1 ? srcs[0] : srcs.length ? '綜合' : '') + ` 生字測驗 ${d.getMonth() + 1}/${d.getDate()}`;
  }
  $('testName').oninput = () => { $('testName').dataset.touched = '1'; };

  document.querySelectorAll('input[name=tgt]').forEach(r => r.onchange = () => {
    const v = document.querySelector('input[name=tgt]:checked').value;
    $('tgtGrades').classList.toggle('hidden', v !== 'grades');
    $('tgtGroups').classList.toggle('hidden', v !== 'groups');
    $('tgtStudents').classList.toggle('hidden', v !== 'students');
  });
  function renderTargets() {
    const box = $('tgtStudents'); box.innerHTML = '';
    const gb = $('tgtGrades'); gb.innerHTML = '';
    HZ.byGrade(CFG ? CFG.students : []).forEach(([g, list]) => {
      const line = document.createElement('div'); line.className = 'tgt-grade';
      line.innerHTML = `<b>${esc(g)}</b>　`;
      list.forEach(({ s }) => {
        const l = document.createElement('label');
        l.innerHTML = `<input type="checkbox" value="${esc(s.id)}"> ${esc(s.name)} <span class="pill ${s.group}">${HZ.GROUP_NAMES[s.group]}</span>　`;
        line.appendChild(l);
      });
      box.appendChild(line);
      if (g !== HZ.NO_GRADE) {
        const l = document.createElement('label');
        l.innerHTML = `<input type="checkbox" value="${esc(g)}"> ${esc(g)}（${list.length} 人）　`;
        gb.appendChild(l);
      }
    });
    if (!gb.children.length) gb.innerHTML = '<span class="muted">學生還沒有設定年級，請先到「學生與分組」設定。</span>';
  }
  $('saveTest').onclick = async () => {
    if (!SEL.length) return toast('請先選字');
    const missing = SEL.filter(x => !x.w);
    if (missing.length && !confirm(`「${missing.map(x => x.c).join('')}」沒有語詞，念題時只會念單字。確定建立嗎？`)) return;
    const type = document.querySelector('input[name=tgt]:checked').value;
    const target = { type };
    if (type === 'grades') { target.grades = [...$('tgtGrades').querySelectorAll('input:checked')].map(x => x.value); if (!target.grades.length) return toast('請勾選年級'); }
    if (type === 'groups') { target.groups = [...$('tgtGroups').querySelectorAll('input:checked')].map(x => x.value); if (!target.groups.length) return toast('請勾選組別'); }
    if (type === 'students') { target.students = [...$('tgtStudents').querySelectorAll('input:checked')].map(x => x.value); if (!target.students.length) return toast('請勾選學生'); }
    const t = { id: HZ.uid(), name: $('testName').value.trim() || '生字測驗', items: SEL.map(x => ({ c: x.c, w: x.w, s: x.s, z: x.z })), target, active: true, created: Date.now() };
    CFG.tests.unshift(t);
    if (await save('測驗已建立 ✔ 學生端重新整理就看得到')) {
      SEL = []; $('testName').dataset.touched = ''; $('testName').value = '';
      renderSel(); renderChips(); renderTests();
    }
  };

  /* ---------- 測驗清單 ---------- */
  function targetText(t) {
    const tg = t.target || { type: 'all' };
    if (tg.type === 'grades') return (tg.grades || []).join('、');
    if (tg.type === 'groups') return tg.groups.map(g => HZ.GROUP_NAMES[g]).join('、');
    if (tg.type === 'students') return tg.students.map(id => (CFG.students.find(s => s.id === id) || {}).name || '?').join('、');
    return '全部學生';
  }
  function renderTests() {
    const body = $('testBody'); body.innerHTML = '';
    CFG.tests.forEach((t, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td><b>${esc(t.name)}</b><div class="muted">${new Date(t.created).toLocaleDateString()}</div></td>
        <td style="font-size:22px">${esc(t.items.map(x => x.c).join(''))}</td>
        <td>${esc(targetText(t))}</td>
        <td><button class="btn small ${t.active !== false ? 'green' : ''}">${t.active !== false ? '開放中' : '已關閉'}</button></td>
        <td><button class="btn small" data-a="edit">複製來改</button> <button class="btn small ghost" data-a="del">🗑️</button></td>`;
      tr.querySelector('td:nth-child(4) button').onclick = async () => { t.active = t.active === false; renderTests(); await save(t.active ? '已開放' : '已關閉'); };
      tr.querySelector('[data-a=edit]').onclick = () => {
        SEL = t.items.map(x => Object.assign({ src: '' }, x)); $('testName').value = t.name + '（2）'; $('testName').dataset.touched = '1';
        renderSel(); renderChips(); document.querySelector('[data-tab=tabMake]').click();
      };
      tr.querySelector('[data-a=del]').onclick = async () => { if (confirm(`刪除「${t.name}」？`)) { CFG.tests.splice(i, 1); renderTests(); await save('已刪除'); } };
      body.appendChild(tr);
    });
    if (!CFG.tests.length) body.innerHTML = '<tr><td colspan="5" class="muted">還沒有測驗</td></tr>';
  }

  /* ---------- 成績 ---------- */
  async function loadResults() {
    try { RESULTS = await Store.getResults(PIN); } catch (e) { toast('讀取成績失敗：' + e.message); RESULTS = []; }
    RESULTS.sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
    const stus = [...new Set(RESULTS.map(r => r.student))];
    const tests = [...new Map(RESULTS.map(r => [r.testId, r.testName])).entries()];
    const fs = $('fStu').value, ft = $('fTest').value, fg = $('fGrade').value;
    const grades = [...new Set(RESULTS.map(gradeOf))].sort((a, b) => HZ.GRADES.concat([HZ.NO_GRADE]).indexOf(a) - HZ.GRADES.concat([HZ.NO_GRADE]).indexOf(b));
    $('fGrade').innerHTML = '<option value="">全部年級</option>' + grades.map(g => `<option ${g === fg ? 'selected' : ''}>${esc(g)}</option>`).join('');
    $('fStu').innerHTML = '<option value="">全部學生</option>' + stus.map(s => `<option ${s === fs ? 'selected' : ''}>${esc(s)}</option>`).join('');
    $('fTest').innerHTML = '<option value="">全部測驗</option>' + tests.map(([id, n]) => `<option value="${esc(id)}" ${id === ft ? 'selected' : ''}>${esc(n)}</option>`).join('');
    renderResults();
  }
  const finalOf = r => r.override || r.correct;
  const isNeed = r => (r.hints || '').includes('需加強') && finalOf(r) !== 'Y';
  function gradeOf(r) {
    const st = (CFG.students || []).find(x => x.id === r.sid) || (CFG.students || []).find(x => x.name === r.student);
    return (st && st.grade) || HZ.NO_GRADE;
  }
  function filtered() {
    const fs = $('fStu').value, ft = $('fTest').value, fr = $('fRes').value, fg = $('fGrade').value;
    return RESULTS.filter(r => (!fg || gradeOf(r) === fg) && (!fs || r.student === fs) && (!ft || r.testId === ft) && (!fr || (fr === 'NEED' ? isNeed(r) : finalOf(r) === fr)));
  }
  function renderResults() {
    const rows = filtered();
    // 統計卡
    const by = {};
    rows.forEach(r => { (by[r.student] = by[r.student] || []).push(r); });
    $('statCards').innerHTML = Object.entries(by).map(([n, rs]) => {
      const ok = rs.filter(r => finalOf(r) === 'Y').length, ft = rs.filter(r => r.firstTry === 'Y').length;
      const need = [...new Set(rs.filter(isNeed).map(r => r.char))].join('');
      const wrong = [...new Set(rs.filter(r => finalOf(r) === 'N' && !isNeed(r)).map(r => r.char))].join('');
      return `<div class="stat"><div>${esc(n)} <span class="pill gr">${esc(gradeOf(rs[0]))}</span> <span class="pill">${esc(rs[0].group)}</span></div>
        <b>${Math.round(ok / rs.length * 100)}%</b> <span class="muted">答對 ${ok}/${rs.length}｜一次就對 ${ft}</span>
        <div class="bar"><div style="width:${ok / rs.length * 100}%"></div></div>
        ${need ? `<div class="need-line">⚠ 需加強：<span>${esc(need)}</span></div>` : ''}
        ${wrong ? `<div class="muted" style="margin-top:4px">第一次寫錯：<span style="font-size:20px;color:#c0392b">${esc(wrong)}</span></div>` : ''}</div>`;
    }).join('') || '<div class="muted">還沒有成績</div>';
    const body = $('resBody'); body.innerHTML = '';
    rows.forEach(r => {
      const f = finalOf(r);
      const tr = document.createElement('tr'); if (isNeed(r)) tr.className = 'need-row';
      const d = new Date(r.ts);
      const hint = Isle.cleanHints(r.hints), extra = [hint && '提示:' + hint, r.puzzle && '拼字' + r.puzzle, r.traceMiss !== '' && r.traceMiss != null && '描錯' + r.traceMiss + '筆'].filter(Boolean).join('<br>');
      tr.innerHTML = `<td class="muted">${d.getMonth() + 1}/${d.getDate()} ${d.toTimeString().slice(0, 5)}</td>
        <td>${esc(r.student)}<div class="muted">${esc(gradeOf(r))}</div></td><td><span class="pill">${esc(r.group)}</span></td><td class="muted">${esc(r.testName)}</td>
        <td style="font-size:30px">${HZ.charHtml(r.char)}<div class="muted">${esc(r.word)}</div></td>
        <td>${r.img ? `<img class="thumb" src="${r.img}">` : ''}</td>
        <td style="font-size:18px">${esc(r.cands)}</td>
        <td class="${f === 'Y' ? 'ok' : f === 'N' ? 'no' : 'q'}">${f === 'Y' ? '✔ 對' : f === 'N' ? '✘ 錯' : '？待確認'}${isNeed(r) ? '<div class="need-tag">⚠ 需加強</div>' : ''}${r.override ? '<div class="muted">老師改判</div>' : ''}</td>
        <td><span class="pill st-${stageOf(r).toLowerCase()}">${STAGE_TXT[stageOf(r)]}</span></td><td>${r.tries}</td><td class="muted">${extra}</td><td>${r.secs}</td>
        <td><button class="btn small" data-v="Y">✔</button> <button class="btn small" data-v="N">✘</button></td>`;
      const img = tr.querySelector('.thumb');
      if (img) img.onclick = () => { $('zoomImgEl').src = r.img; $('zoomImg').classList.remove('hidden'); };
      tr.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => {
        try { await Store.overrideResult(PIN, r.id, b.dataset.v === 'Y'); r.override = b.dataset.v; renderResults(); toast('已改判'); }
        catch (e) { toast(e.message); }
      });
      body.appendChild(tr);
    });
    if (!rows.length) body.innerHTML = '<tr><td colspan="13" class="muted">沒有資料</td></tr>';
  }
  $('zoomImg').onclick = () => $('zoomImg').classList.add('hidden');
  ['fGrade', 'fStu', 'fTest', 'fRes'].forEach(id => $(id).onchange = renderResults);
  $('refreshRes').onclick = loadResults;
  $('csvRes').onclick = () => {
    const cols = [['ts', '時間'], ['student', '學生'], ['grade', '年級'], ['group', '組別'], ['testName', '測驗'], ['char', '字'], ['word', '語詞'], ['correct', 'AI判定'], ['override', '老師改判'], ['stage', '作答歷程'], ['firstTry', '第一次就對'], ['tries', '書寫次數'], ['cands', 'AI候選字'], ['hints', '提示'], ['puzzle', '拼字時間'], ['traceMiss', '描寫錯筆'], ['secs', '秒數']];
    const lines = [cols.map(c => c[1]).join(',')].concat(filtered().map(r => cols.map(c => '"' + String(c[0] === 'grade' ? gradeOf(r) : c[0] === 'stage' ? STAGE_TXT[stageOf(r)] : c[0] === 'hints' ? Isle.cleanHints(r.hints) : r[c[0]] == null ? '' : r[c[0]]).replace(/"/g, '""') + '"').join(',')));
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '生字測驗成績.csv'; a.click();
  };

  /* ---------- 學生小島：小島、今天作答、錯字 ---------- */
  let iBusy = false;
  async function loadIsles() {
    if (iBusy) return; iBusy = true;
    $('iSync').textContent = '讀取中…';
    try {
      const [res, isl, cfg] = await Promise.all([Store.getResults(PIN), Store.getIslands(PIN), Store.getConfig()]);
      RESULTS = res; renderIsles(isl, cfg.students);
      $('iSync').textContent = `更新於 ${new Date().toLocaleTimeString()}`;
    } catch (e) { $('iSync').textContent = '讀取失敗：' + e.message; }
    iBusy = false;
  }
  $('iRefresh').onclick = loadIsles;
  setInterval(() => { if (PIN && !document.hidden && !$('tabIsle').classList.contains('hidden')) loadIsles(); }, 30000);
  const dayOf = d => { d = new Date(d); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  function renderIsles(islands, students) {
    Isle.setRoster(students);
    const body = $('iBody'); body.innerHTML = '';
    HZ.byGrade(students).forEach(([g, list]) => {
      body.insertAdjacentHTML('beforeend', `<div class="section-title" style="margin-top:16px">📘 ${esc(g)}</div>`);
      const grid = document.createElement('div'); grid.className = 'isle-cards'; body.appendChild(grid);
      list.forEach(({ s }) => {
        const isl = islands[s.id] || { items: {} };
        const rs = RESULTS.filter(r => String(r.sid) === String(s.id)).sort((a, b) => (a.ts || '').localeCompare(b.ts || ''));
        const today = rs.filter(r => dayOf(r.ts) === dayOf(Date.now()));
        const okN = a => a.filter(r => stageOf(r) === 'Y').length;
        const earned = Isle.totalOf(rs), lv = Isle.levelOf(earned);
        // 每個字看「最近一次」：還沒一次寫對的是目前的錯字，後來寫對的算學會了
        const by = {};
        rs.forEach(r => { const o = by[r.char] = by[r.char] || { bad: 0 }; const sg = stageOf(r); if (sg === 'H' || sg === 'N') { o.bad++; if (r.img) o.img = r.img; } if (sg !== 'Q') o.last = sg; });
        const wrong = Object.entries(by).filter(([, o]) => o.last === 'H' || o.last === 'N').sort((a, b) => b[1].bad - a[1].bad);
        const fixed = Object.entries(by).filter(([, o]) => o.bad && o.last === 'Y').map(([c]) => c);
        const n = Object.values(isl.items || {}).filter(x => Isle.BY[x.k]).length;
        const card = document.createElement('div'); card.className = 'isle-card';
        card.innerHTML = `<div class="top"><span class="name">${esc(s.name)}</span><span class="pill">${esc(HZ.GROUP_NAMES[s.group] || '')}</span><span class="pill">⭐ 剩 ${Math.max(0, earned - Isle.spent(isl))}／共 ${earned}</span><span class="pill">Lv.${lv.n} ${lv.name}</span><span class="pill">🏠 ${n} 個建設</span></div>
          <div class="stage"></div>
          <div class="line"><b>今天</b>：${today.length ? `寫了 ${today.length} 題，一次寫對 ${okN(today)} 題（${pct(okN(today), today.length)}%）` : '還沒作答'}</div>
          <div class="line"><b>全部</b>：${rs.length ? `${rs.length} 題，一次寫對 ${pct(okN(rs), rs.length)}%｜最近一次 ${new Date(rs[rs.length - 1].ts).toLocaleString()}` : '還沒有作答'}</div>
          ${rs.length ? `<div class="line"><b>最近寫的字</b><div class="last-row">${rs.slice(-10).reverse().map(r => `<span class="l-${stageOf(r)}" title="${esc(STAGE_TXT[stageOf(r)])}">${esc(r.char)}</span>`).join('')}</div></div>` : ''}
          <div class="line"><b>目前的錯字</b>${wrong.length ? `<div class="wrong-row">${wrong.slice(0, 12).map(([c, o]) => `<span class="wrong-c">${esc(c)}${/^data:image\//.test(o.img || '') ? `<img src="${esc(o.img)}" alt="學生寫的${esc(c)}">` : ''}<small>錯 ${o.bad} 次<br>${o.last === 'N' ? '要加強' : '提示後對'}</small></span>`).join('')}</div>${wrong.length > 12 ? `<div class="muted">還有：${esc(wrong.slice(12).map(x => x[0]).join(''))}</div>` : ''}` : '：沒有'}</div>
          ${fixed.length ? `<div class="line" style="color:#2e7d43"><b>錯過、後來寫對</b>：<span style="font-size:24px">${esc(fixed.join(''))}</span></div>` : ''}
          <div class="actions" style="justify-content:flex-start"><button class="btn small" data-a="res">看作答明細</button><button class="btn small pink" data-a="ws">印錯題練習單</button></div>`;
        Isle.render(card.querySelector('.stage'), s.id, isl);
        card.querySelector('[data-a=res]').onclick = () => goResults(s.name);
        card.querySelector('[data-a=ws]').onclick = () => goPractice(s.name);
        grid.appendChild(card);
      });
    });
    if (!students.length) body.innerHTML = '<div class="muted">還沒有學生</div>';
  }
  function goResults(name) { document.querySelector('[data-tab=tabResults]').click(); setTimeout(() => { $('fStu').value = name; renderResults(); }, 600); }
  function goPractice(name) {
    const s = CFG.students.find(x => x.name === name);
    document.querySelector('[data-tab=tabPractice]').click();
    setTimeout(() => { if (s) { $('pStu').value = s.id; document.querySelector('input[name=pMode][value=first]').checked = true; collectWrong(); } }, 700);
  }

  /* ---------- 學習分析 ---------- */
  // 每題作答結果分成：一次就對 Y／看提示後寫對 H／需加強 N／待確認 Q
  function stageOf(r) {
    const f = finalOf(r);
    if (r.override === 'Y') return r.firstTry === 'Y' ? 'Y' : 'H';
    if (f === 'Y') return r.firstTry === 'N' ? 'H' : 'Y';
    if (f === '?') return 'Q';
    if ((r.hints || '').includes('需加強')) return 'N';
    if ((r.hints || '').includes('部件提示後寫對')) return 'H';
    return +r.tries >= 2 ? 'N' : 'H';
  }
  const STAGE_TXT = { Y: '✔ 一次就對', H: '🧩 提示後寫對', N: '⚠ 需加強', Q: '？待確認' };
  let aReady = false;
  async function initStats() {
    $('aSync').textContent = '讀取中…';
    try { RESULTS = await Store.getResults(PIN); } catch (e) { toast('讀取成績失敗：' + e.message); RESULTS = RESULTS || []; }
    $('aSync').textContent = (Store.isRemote() ? '☁️ 已同步 Google 試算表後台（所有平板的作答都會在這裡）' : '💻 本機模式：只看得到這台裝置上的作答。要看全部平板，請到「設定」連線後台。') + `｜共 ${RESULTS.length} 筆作答｜更新於 ${new Date().toLocaleTimeString()}`;
    const keep = id => $(id).value;
    const g = keep('aGrade'), st = keep('aStu'), t = keep('aTest');
    const grades = [...new Set(RESULTS.map(gradeOf))];
    $('aGrade').innerHTML = '<option value="">全部年級</option>' + grades.map(x => `<option>${esc(x)}</option>`).join(''); $('aGrade').value = g;
    const stus = [...new Set(RESULTS.map(r => r.student))];
    $('aStu').innerHTML = '<option value="">全部學生</option>' + stus.map(x => `<option>${esc(x)}</option>`).join(''); $('aStu').value = st;
    const tests = [...new Map(RESULTS.map(r => [r.testId, r.testName])).entries()];
    $('aTest').innerHTML = '<option value="">全部測驗</option>' + tests.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join(''); $('aTest').value = t;
    if (!aReady) {
      aReady = true;
      ['aGrade', 'aStu', 'aTest', 'aFrom', 'aTo'].forEach(id => $(id).onchange = renderStats);
      $('aRefresh').onclick = initStats;
    }
    renderStats();
  }
  function statRows() {
    const g = $('aGrade').value, st = $('aStu').value, t = $('aTest').value, from = $('aFrom').value, to = $('aTo').value;
    return RESULTS.filter(r => (!g || gradeOf(r) === g) && (!st || r.student === st) && (!t || r.testId === t)
      && (!from || (r.ts || '').slice(0, 10) >= from) && (!to || (r.ts || '').slice(0, 10) <= to));
  }
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  function renderStats() {
    const rows = statRows();
    // 每位學生
    const by = {};
    rows.forEach(r => (by[r.student] = by[r.student] || []).push(r));
    $('aCards').innerHTML = '';
    Object.entries(by).sort((a, b) => a[0].localeCompare(b[0])).forEach(([name, rs]) => {
      const c = { Y: [], H: [], N: [], Q: [] };
      rs.forEach(r => c[stageOf(r)].push(r));
      const uniq = list => [...new Set(list.map(r => r.char))];
      const days = [...new Set(rs.map(r => (r.ts || '').slice(0, 10)))].sort();
      const last = rs.map(r => r.ts || '').sort().pop();
      const avgSec = Math.round(rs.reduce((a, r) => a + (+r.secs || 0), 0) / rs.length);
      const n = rs.length;
      const card = document.createElement('div'); card.className = 'a-card';
      card.innerHTML = `<div class="top"><span class="name">${esc(name)}</span><span class="pill gr">${esc(gradeOf(rs[0]))}</span><span class="pill">${esc(rs[0].group || '')}</span></div>
        <div><span class="big">${pct(c.Y.length, n)}%</span> <span class="muted">一次就寫對（${c.Y.length}/${n} 題）｜最後寫對 ${pct(c.Y.length + c.H.length, n)}%</span></div>
        <div class="a-bar"><div class="st-y" style="width:${pct(c.Y.length, n)}%"></div><div class="st-h" style="width:${pct(c.H.length, n)}%"></div><div class="st-n" style="width:${pct(c.N.length, n)}%"></div><div class="st-q" style="width:${pct(c.Q.length, n)}%"></div></div>
        <div class="a-row">🧩 看提示後寫對（第 1 次錯）：<span class="chs">${esc(uniq(c.H).join('')) || '—'}</span></div>
        <div class="a-row" style="color:#c45c00">⚠ 第 2 次還是寫錯（需加強）：<span class="chs"><b>${esc(uniq(c.N).join('')) || '—'}</b></span></div>
        ${c.Q.length ? `<div class="a-row">？待確認：<span class="chs">${esc(uniq(c.Q).join(''))}</span>（到「成績」改判）</div>` : ''}
        <div class="a-row muted">練習 ${days.length} 天、共 ${n} 題｜平均每題 ${avgSec} 秒｜最近一次 ${last ? new Date(last).toLocaleString() : ''}</div>
        <div class="btns"><button class="btn small" data-a="res">看作答明細</button><button class="btn small pink" data-a="ws">印這位的錯題練習單</button></div>`;
      card.querySelector('[data-a=res]').onclick = () => goResults(name);
      card.querySelector('[data-a=ws]').onclick = () => goPractice(name);
      $('aCards').appendChild(card);
    });
    if (!rows.length) $('aCards').innerHTML = '<div class="muted">這個範圍還沒有作答紀錄</div>';
    // 每個字
    const ch = {};
    rows.forEach(r => {
      const k = r.char; if (!k) return;
      const o = ch[k] = ch[k] || { c: k, w: r.word, n: 0, Y: 0, H: 0, N: 0, Q: 0, who: {} };
      const sg = stageOf(r); o.n++; o[sg]++;
      if (sg === 'N' || sg === 'H') o.who[r.student] = (o.who[r.student] === 'N' || sg === 'N') ? 'N' : 'H';
    });
    const list = Object.values(ch).map(o => Object.assign(o, { err: (o.H + o.N * 1.5) / Math.max(1, o.n - o.Q) }))
      .sort((a, b) => b.err - a.err || b.N - a.N || b.n - a.n);
    $('aChars').innerHTML = list.map(o => {
      const rate = pct(o.H + o.N, o.n - o.Q || 1);
      const who = Object.entries(o.who).map(([n, s]) => `<span class="pill ${s === 'N' ? 'st-n' : 'st-h'}">${esc(n)}</span>`).join(' ');
      return `<tr${o.N ? ' class="need-row"' : ''}><td style="font-size:30px">${HZ.charHtml(o.c)}</td><td>${esc(o.w || '')}</td><td>${o.n}</td><td>${o.Y}</td><td>${o.H}</td><td>${o.N ? '<b style="color:#c45c00">' + o.N + '</b>' : 0}</td>
        <td class="rate" style="color:${rate >= 50 ? '#c0392b' : rate >= 25 ? '#b7791f' : '#2e7d43'}">${rate}%</td><td>${who || '<span class="muted">—</span>'}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="muted">沒有資料</td></tr>';
  }

  /* ---------- 錯題練習單 ---------- */
  let P_CHARS = [], pReady = false, pSize = 2;
  async function initPractice() {
    try { RESULTS = await Store.getResults(PIN); } catch (e) { toast('讀取成績失敗：' + e.message); RESULTS = RESULTS || []; }
    const cur = $('pStu').value;
    let html = '<option value="">（請選學生）</option><option value="__all">全部學生（每人一份）</option>';
    HZ.byGrade(CFG.students).forEach(([g, list]) => {
      html += `<optgroup label="${esc(g)}">` + list.map(({ s }) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('') + '</optgroup>';
      if (g !== HZ.NO_GRADE) html += `<option value="__g:${esc(g)}">${esc(g)}全部（每人一份）</option>`;
    });
    $('pStu').innerHTML = html; $('pStu').value = cur;
    const ct = $('pTest').value;
    const tests = [...new Map(RESULTS.map(r => [r.testId, r.testName])).entries()];
    $('pTest').innerHTML = '<option value="">全部測驗</option>' + tests.map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('');
    $('pTest').value = ct;
    if (!pReady) {
      pReady = true;
      $('pCount').innerHTML = [3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 20].map(n => `<option ${n === 7 ? 'selected' : ''}>${n}</option>`).join('');
      ['pStu', 'pTest', 'pFrom', 'pTo'].forEach(id => $(id).onchange = () => { collectWrong(); });
      document.querySelectorAll('input[name=pMode]').forEach(r => r.onchange = collectWrong);
      ['pCount', 'pTrace', 'pWord', 'pWordCount', 'pZy', 'pStroke'].forEach(id => $(id).onchange = renderWs);
      $('pSize').querySelectorAll('button').forEach(b => b.onclick = () => {
        pSize = +b.dataset.v; $('pSize').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); renderWs();
      });
      $('pReset').onclick = collectWrong;
      $('pAddBtn').onclick = addPracticeChars;
      $('pAdd').addEventListener('keydown', e => { if (e.key === 'Enter') addPracticeChars(); });
      $('pPrint').onclick = () => { if (!P_CHARS.length) return toast('還沒有要練習的字'); window.print(); };
    }
    collectWrong();
  }
  function practiceStudents() {
    const v = $('pStu').value;
    if (!v) return [];
    if (v === '__all') return CFG.students.slice();
    if (v.startsWith('__g:')) return CFG.students.filter(s => s.grade === v.slice(4));
    return CFG.students.filter(s => s.id === v);
  }
  // 依學生收集錯字：[{stu, items:[{c,w,z,n}]}]
  function collectWrong() {
    const stus = practiceStudents();
    const tid = $('pTest').value, from = $('pFrom').value, to = $('pTo').value;
    const mode = document.querySelector('input[name=pMode]:checked').value;
    P_CHARS = stus.map(st => {
      const map = new Map();
      RESULTS.filter(r => (r.sid === st.id || (!r.sid && r.student === st.name))
        && (!tid || r.testId === tid)
        && (!from || (r.ts || '').slice(0, 10) >= from) && (!to || (r.ts || '').slice(0, 10) <= to))
        .forEach(r => {
          const f = finalOf(r);
          const wrong = mode === 'need' ? isNeed(r) : (f === 'N' || (mode === 'first' && r.firstTry === 'N'));
          if (!wrong || !r.char) return;
          const it = map.get(r.char) || { c: r.char, w: r.word || '', n: 0 };
          it.n++; if (isNeed(r)) it.need = true; if (!it.w && r.word) it.w = r.word; map.set(r.char, it);
        });
      const items = [...map.values()].map(it => { const db = HZ.findChar(it.c); return Object.assign(it, { w: it.w || (db ? db.w : ''), z: db ? db.z : '' }); });
      return { stu: st, items };
    }).filter(x => x.items.length || stus.length === 1);
    renderPChips(); renderWs();
  }
  function renderPChips() {
    const box = $('pChips'); box.innerHTML = '';
    let total = 0;
    P_CHARS.forEach(grp => {
      if (P_CHARS.length > 1) { const h = document.createElement('div'); h.style.cssText = 'width:100%;font-weight:700;margin-top:6px'; h.textContent = grp.stu.name + '（' + (grp.stu.grade || '') + '）'; box.appendChild(h); }
      grp.items.forEach((it, i) => {
        total++;
        const b = document.createElement('button'); b.className = 'chip on x' + (it.need ? ' need' : ''); b.innerHTML = HZ.charHtml(it.c);
        b.title = (it.w || '') + (it.n ? `（錯 ${it.n} 次）` : '') + '｜點一下拿掉';
        b.onclick = () => { grp.items.splice(i, 1); renderPChips(); renderWs(); };
        box.appendChild(b);
      });
    });
    $('pCountChars').textContent = total;
    if (!$('pStu').value) box.innerHTML = '<span class="muted">請先選學生</span>';
    else if (!total) box.innerHTML += '<span class="muted">這段時間沒有寫錯的字 🎉　也可以在下面自己加字</span>';
  }
  function addPracticeChars() {
    if (!P_CHARS.length) {
      const st = practiceStudents();
      if (!st.length) { P_CHARS = [{ stu: { name: '', grade: '' }, items: [] }]; }
    }
    const txt = $('pAdd').value, re = /([㐀-鿿豈-﫿])(?:\s*[(（]([^)）]*)[)）])?/g;
    let m, n = 0;
    while ((m = re.exec(txt))) {
      const db = HZ.findChar(m[1]);
      P_CHARS.forEach(grp => {
        if (grp.items.some(x => x.c === m[1])) return;
        grp.items.push({ c: m[1], w: (m[2] || '').trim() || (db ? db.w : ''), z: db ? db.z : '', n: 0 }); n++;
      });
    }
    $('pAdd').value = ''; renderPChips(); renderWs();
    toast(n ? '已加入' : '沒有新的字');
  }
  function wsCell(cm, child) {
    const d = document.createElement('div'); d.className = 'ws-cell';
    d.style.width = d.style.height = cm + 'cm';
    if (child) d.appendChild(child);
    return d;
  }
  let wsToken = 0;
  async function renderWs() {
    const token = ++wsToken;
    $('pWordOpt').style.visibility = $('pWord').checked ? 'visible' : 'hidden';
    const paper = $('wsPaper'); paper.innerHTML = '';
    const count = +$('pCount').value, trace = Math.min(+$('pTrace').value, count), withWord = $('pWord').checked;
    const wordTimes = withWord ? +$('pWordCount').value : 0, showZy = $('pZy').checked, colored = $('pStroke').checked;
    const d = new Date(), today = `${d.getMonth() + 1}/${d.getDate()}`;
    for (const grp of P_CHARS) {
      if (!grp.items.length) continue;
      const page = document.createElement('div'); page.className = 'ws-page';
      page.innerHTML = `<div class="ws-head"><h2>✏️ 生字錯題練習</h2><div class="meta">${grp.stu.grade ? esc(grp.stu.grade) + '　' : ''}姓名：<u>　${esc(grp.stu.name) || '　　　　'}　</u>　日期：${today}</div></div>
        <div class="ws-tip">先看示範字${trace ? '，描紅 ' + trace + ' 次' : ''}，再一筆一筆自己寫。${wordTimes ? '最後把語詞抄寫一遍。' : ''}</div>`;
      paper.appendChild(page);
      for (const it of grp.items) {
        const sd = await HZ.loadStrokes(it.c);
        if (token !== wsToken) return;
        const row = document.createElement('div'); row.className = 'ws-item';
        const model = document.createElement('div'); model.className = 'ws-model';
        const big = Math.max(pSize, 2.2);
        let modelSvg;
        if (sd) modelSvg = colored ? HZ.partColoredSvg(sd, false) : HZ.fullCharSvg(sd, '#222', false);
        else { modelSvg = document.createElement('div'); modelSvg.textContent = it.c; modelSvg.style.cssText = `font-size:${big * 0.72}cm;line-height:${big}cm;text-align:center;position:absolute;inset:0;z-index:1`; }
        model.appendChild(wsCell(big, modelSvg));
        if (showZy && it.z) model.insertAdjacentHTML('beforeend', `<div class="zy">${esc(it.z)}</div>`);
        if (it.need) model.insertAdjacentHTML('afterbegin', '<div class="ws-need">⚠ 加強</div>');
        if (withWord && it.w) model.insertAdjacentHTML('beforeend', `<div class="w">${esc(it.w).split(esc(it.c)).join('<em>' + esc(it.c) + '</em>')}</div>`);
        row.appendChild(model);
        const cells = document.createElement('div'); cells.className = 'ws-cells';
        for (let k = 0; k < count; k++) {
          let ch = null;
          if (k < trace) {
            if (sd) ch = HZ.fullCharSvg(sd, '#c9c9c9', false);
            else { ch = document.createElement('div'); ch.textContent = it.c; ch.style.cssText = `color:#ccc;font-size:${pSize * 0.72}cm;line-height:${pSize}cm;text-align:center;position:absolute;inset:0;z-index:1`; }
          }
          cells.appendChild(wsCell(pSize, ch));
        }
        if (wordTimes && it.w) {
          const wr = document.createElement('div'); wr.className = 'ws-wordrow';
          wr.innerHTML = `<span class="lbl">抄語詞「${esc(it.w)}」</span>`;
          for (let t = 0; t < wordTimes; t++) {
            const g = document.createElement('span'); g.className = 'grp';
            Array.from(it.w).forEach(() => g.appendChild(wsCell(pSize)));
            wr.appendChild(g);
          }
          cells.appendChild(wr);
        }
        row.appendChild(cells);
        page.appendChild(row);
      }
    }
    if (!paper.children.length) paper.innerHTML = '<div class="muted" style="padding:20px;text-align:center">選好學生後，這裡會出現練習單預覽</div>';
  }

  /* ---------- 設定 ---------- */
  function studentUrl() {
    const u = new URL('index.html', location.href);
    if (Store.api && !window.HZ_DEFAULT_API) u.searchParams.set('api', Store.api);
    return u.toString();
  }
  function renderSettings() {
    HZ.waitVoices().then(() => { $('voiceNow').textContent = HZ.voiceName(); });
    const s = CFG.settings;
    $('sLen').value = String(s.leniency); $('sStruct').value = String(s.structure == null ? 1 : s.structure); 
    $('sRate').value = s.rate; $('sRateV').textContent = s.rate;
    $('sZy').checked = !!s.showZhuyin;
    const url = studentUrl();
    $('stuLink').value = url; $('openStu').href = url;
    $('qr').innerHTML = '';
    if (window.QRCode) new QRCode($('qr'), { text: url, width: 180, height: 180 });
    $('apiIn').value = Store.api || '';
    $('apiState').innerHTML = Store.isRemote()
      ? '☁️ 已連線後台。學生成績會存到你的 Google 試算表，任何平板都能作答。'
      : '💻 目前是「本機模式」：學生、測驗、成績只存在這台裝置的瀏覽器裡（適合先試用）。要讓多台平板作答、老師在自己電腦看成績，請照說明部署 Apps Script，再把網址貼在下面。';
    $('localPinRow').classList.toggle('hidden', Store.isRemote());
    $('localPin').value = LS.get('hz_local_pin', '1234');
  }
  $('sRate').oninput = () => { $('sRateV').textContent = $('sRate').value; };
  $('testVoice').onclick = () => { $('voiceNow').textContent = HZ.voiceName(); HZ.speak('鄉下的鄉', +$('sRate').value); };
  $('saveSet').onclick = async () => {
    Object.assign(CFG.settings, { leniency: +$('sLen').value, structure: +$('sStruct').value, rate: +$('sRate').value, showZhuyin: $('sZy').checked });
    await save('設定已儲存 ✔');
  };
  $('copyLink').onclick = () => { navigator.clipboard && navigator.clipboard.writeText($('stuLink').value); toast('已複製'); };
  $('apiSave').onclick = async () => {
    const u = $('apiIn').value.trim();
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) return toast('網址格式應該是 https://script.google.com/macros/s/…/exec', 4000);
    try { const r = await fetch(u + '?action=ping'); const j = await r.json(); if (!j.ok) throw new Error(); }
    catch (e) { return toast('連不上這個網址，請確認部署時「誰可以存取」選「所有人」', 5000); }
    LS.set('hz_api', u); toast('連線成功，重新整理中…'); sessionStorage.removeItem('hz_pin');
    setTimeout(() => location.href = location.pathname, 900);
  };
  $('apiClear').onclick = () => { LS.set('hz_api', ''); sessionStorage.removeItem('hz_pin'); location.href = location.pathname; };
  $('localPinSave').onclick = () => { LS.set('hz_local_pin', $('localPin').value.trim() || '1234'); toast('密碼已更新'); };
  $('pushLocal').onclick = async () => {
    if (!Store.isRemote()) return toast('請先連線後台');
    const local = LS.get('hz_config', null);
    if (!local) return toast('這台裝置沒有本機資料');
    if (!confirm(`上傳本機的 ${local.students.length} 位學生、${local.tests.length} 個測驗到後台？（會合併，不會刪掉後台已有的）`)) return;
    const ids = new Set(CFG.students.map(s => s.id)); local.students.forEach(s => ids.has(s.id) || CFG.students.push(s));
    const tids = new Set(CFG.tests.map(s => s.id)); local.tests.forEach(t => tids.has(t.id) || CFG.tests.push(t));
    if (await save('已上傳 ✔')) reload();
  };
})();
