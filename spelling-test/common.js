/* 聽寫小島嶼 — 共用程式（資料、儲存、語音、辨識、部件） */
(function () {
  'use strict';
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  /* ---------- 後台位址 ---------- */
  function getApi() {
    try {
      const u = new URL(location.href).searchParams.get('api');
      if (u) LS.set('hz_api', u);
    } catch (e) {}
    return LS.get('hz_api', '') || (window.HZ_DEFAULT_API || '');
  }

  const DEFAULT_SETTINGS = { leniency: 3, structure: 1, rate: 0.8, lowSelfWrite: true, maxTries: 2, showZhuyin: false };

  function emptyConfig() {
    return { students: [], tests: [], settings: Object.assign({}, DEFAULT_SETTINGS), updated: 0 };
  }

  /* ---------- 儲存層：有後台用 Apps Script，沒有就存在本機 ---------- */
  const Store = {
    api: getApi(),
    isRemote() { return !!this.api; },
    async getConfig() {
      if (this.isRemote()) {
        try {
          const r = await fetch(this.api + '?action=config&t=' + Date.now());
          const j = await r.json();
          const cfg = Object.assign(emptyConfig(), j.config || {});
          cfg.settings = Object.assign({}, DEFAULT_SETTINGS, cfg.settings || {});
          LS.set('hz_config_cache', cfg);
          return cfg;
        } catch (e) {
          console.warn('config fetch failed', e);
          const c = LS.get('hz_config_cache', null);
          if (c) return c;
          throw e;
        }
      }
      const cfg = Object.assign(emptyConfig(), LS.get('hz_config', {}));
      cfg.settings = Object.assign({}, DEFAULT_SETTINGS, cfg.settings || {});
      return cfg;
    },
    async saveConfig(cfg, pin) {
      cfg.updated = Date.now();
      if (this.isRemote()) {
        const r = await fetch(this.api, { method: 'POST', body: JSON.stringify({ action: 'saveConfig', pin, config: cfg }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || '儲存失敗');
        LS.set('hz_config_cache', cfg);
        return true;
      }
      LS.set('hz_config', cfg);
      return true;
    },
    async addResult(res) {
      if (this.isRemote()) {
        const queue = LS.get('hz_pending', []);
        queue.push(res);
        LS.set('hz_pending', queue);
        return this.flush();
      }
      const all = LS.get('hz_results', []);
      all.push(res);
      LS.set('hz_results', all);
      return true;
    },
    async flush() {
      const queue = LS.get('hz_pending', []);
      if (!queue.length) return true;
      try {
        const r = await fetch(this.api, { method: 'POST', body: JSON.stringify({ action: 'results', results: queue }) });
        const j = await r.json();
        // 傳送途中可能又寫了新的字，只清掉這次送出的
        if (j.ok) { const sent = new Set(queue.map(x => x.id)); LS.set('hz_pending', LS.get('hz_pending', []).filter(x => !sent.has(x.id))); return true; }
      } catch (e) { console.warn('flush failed', e); }
      return false;
    },
    async getResults(pin) {
      if (this.isRemote()) {
        const r = await fetch(this.api + '?action=results&pin=' + encodeURIComponent(pin) + '&t=' + Date.now());
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || '讀取失敗');
        return j.results || [];
      }
      return LS.get('hz_results', []);
    },
    // 老師端：全部學生的小島
    async getIslands(pin) {
      if (this.isRemote()) {
        const r = await fetch(this.api + '?action=islands&pin=' + encodeURIComponent(pin) + '&t=' + Date.now());
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || '讀取小島失敗');
        return j.islands || {};
      }
      const o = {};
      LS.get('hz_config', { students: [] }).students.forEach(s => { o[s.id] = (LS.get('hz_isle_' + s.id, {}) || {}).island || { items: {} }; });
      return o;
    },
    async overrideResult(pin, id, correct) {
      if (this.isRemote()) {
        const r = await fetch(this.api, { method: 'POST', body: JSON.stringify({ action: 'override', pin, id, correct }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || '更新失敗');
        return true;
      }
      const all = LS.get('hz_results', []);
      const x = all.find(r => r.id === id);
      if (x) { x.override = correct ? 'Y' : 'N'; LS.set('hz_results', all); }
      return true;
    },
    async deleteResults(pin, ids) {
      if (this.isRemote()) {
        const r = await fetch(this.api, { method: 'POST', body: JSON.stringify({ action: 'deleteResults', pin, ids }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || '刪除失敗');
        return true;
      }
      const set = new Set(ids);
      LS.set('hz_results', LS.get('hz_results', []).filter(r => !set.has(r.id)));
      return true;
    },
    async checkPin(pin) {
      if (this.isRemote()) {
        const r = await fetch(this.api + '?action=checkPin&pin=' + encodeURIComponent(pin));
        const j = await r.json();
        return !!j.ok;
      }
      return pin === LS.get('hz_local_pin', '1234');
    },
  };

  /* ---------- 字庫 ---------- */
  const WD = window.WORD_DATA || { lessons: {}, chars: {} };
  function lessonChars(grade, lesson) {
    const s = (WD.lessons[grade] || {})[lesson] || '';
    const nm = ((WD.lessonNames || {})[grade] || {})[lesson];
    return Array.from(s).map(c => Object.assign({ c, src: nm ? grade + '・' + nm : grade + '第' + lesson + '課' }, WD.chars[c + '@' + grade + lesson]));
  }
  function findChar(c) {
    for (const k in WD.chars) if (k.split('@')[0] === c) return Object.assign({ c }, WD.chars[k]);
    return null;
  }
  const strokeCache = {};
  async function loadStrokes(c) {
    // 筆順一律用教育部標準楷書：課本生字直接載入，其他字到 strokes/ 找；真的沒有才用外部資料
    const conv = m => ({ strokes: m.st, medians: m.md, g: m.g || null, moe: true });
    if ((window.MOE_ST || {})[c]) return conv(MOE_ST[c]);
    if (strokeCache[c]) return strokeCache[c];
    try {
      const r = await fetch('strokes/' + c.codePointAt(0) % 64 + '.json');
      const m = r.ok && (await r.json())[c];
      if (m) return (strokeCache[c] = conv(m));
    } catch (e) {}
    try {
      const r = await fetch('https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/' + encodeURIComponent(c) + '.json');
      if (!r.ok) throw new Error('no data');
      const j = await r.json();
      const g = (window.PART_GROUPS || {})[c];
      strokeCache[c] = { strokes: j.strokes, medians: j.medians, radStrokes: j.radStrokes, g: g && g.length === j.strokes.length ? g : null };
      return strokeCache[c];
    } catch (e) { strokeCache[c] = null; return null; }
  }

  /* 單一國字用標準楷書的字形畫出來，每台平板看到的都一樣 */
  function charHtml(c) {
    const k = strokeCache[c], m = (window.MOE_ST || {})[c] || (k && k.moe && { st: k.strokes });
    return m ? `<svg class="ci" role="img" aria-label="${esc(c)}" viewBox="0 0 1024 1024"><g transform="translate(0,900) scale(1,-1)">${m.st.map(d => `<path d="${d}"/>`).join('')}</g></svg>` : esc(c);
  }
  /* 把一個題目整理成完整資訊 */
  function promptText(item) {
    const w = item.w || '';
    if (!w) return item.c;
    if (w === item.c) return item.c;
    return w + '的' + item.c;
  }
  function blankWord(item) {
    const w = item.w || item.c;
    return Array.from(w).map(ch => ch === item.c ? '（　）' : ch).join('') + (w.length > 1 ? ' 的（　）' : '');
  }
  function blankSentence(item) {
    return (item.s || '').split(item.c).join('（　）');
  }

  /* ---------- 語音 ---------- */
  let voices = [];
  function loadVoices() { try { voices = speechSynthesis.getVoices(); } catch (e) {} }
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  // 語音優先順序：edge 曉臻（zh-TW-HsiaoChenNeural）→ Google 國語（臺灣）→ 其他台灣自然語音 → 任何 zh-TW → 任何中文
  function pickVoice() {
    const tw = voices.filter(v => /zh[-_]TW/i.test(v.lang) || /Taiwan|臺灣|台灣/.test(v.name));
    const find = (re, list) => (list || voices).find(v => re.test(v.name));
    return find(/HsiaoChen|曉臻/i)
      || find(/Google/i, tw)
      || find(/Natural|Online|Neural/i, tw)
      || tw[0]
      || voices.find(v => /zh[-_](Hant|HK)/i.test(v.lang))
      || voices.find(v => /^zh|cmn/i.test(v.lang))
      || null;
  }
  function voiceName() { const v = pickVoice(); return v ? v.name : '（這台裝置沒有中文語音）'; }
  // 平板的語音清單常常晚一點才載入，最多等 1.5 秒
  function waitVoices() {
    return new Promise(res => {
      if (voices.length || !('speechSynthesis' in window)) return res();
      let done = false; const fin = () => { if (!done) { done = true; loadVoices(); res(); } };
      speechSynthesis.addEventListener && speechSynthesis.addEventListener('voiceschanged', fin, { once: true });
      setTimeout(fin, 1500);
    });
  }
  function speak(text, rate, pitch) {
    return new Promise(async resolve => {
      if (!('speechSynthesis' in window) || !text) return resolve();
      try {
        await waitVoices();
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice();
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'zh-TW';
        u.rate = rate || 0.8; if (pitch) u.pitch = pitch;
        u.onend = resolve; u.onerror = resolve;
        speechSynthesis.speak(u);
        setTimeout(resolve, 8000);
      } catch (e) { resolve(); }
    });
  }

  /* ---------- 手寫板 ---------- */
  class Pad {
    constructor(canvas) {
      this.cv = canvas; this.ctx = canvas.getContext('2d');
      this.strokes = []; this.cur = null; this.eraser = false;
      this.resize();
      const down = e => { e.preventDefault(); this.cv.setPointerCapture(e.pointerId); this.cur = { pts: [], erase: this.eraser }; this.add(e); };
      const move = e => { if (!this.cur) return; e.preventDefault(); this.add(e); };
      const up = e => {
        if (!this.cur) return;
        if (this.cur.pts.length) this.strokes.push(this.cur);
        this.cur = null; this.redraw();
        this.onchange && this.onchange();
      };
      canvas.addEventListener('pointerdown', down);
      canvas.addEventListener('pointermove', move);
      canvas.addEventListener('pointerup', up);
      canvas.addEventListener('pointercancel', up);
      window.addEventListener('resize', () => this.resize());
    }
    resize() {
      const r = this.cv.getBoundingClientRect();
      if (!r.width) return;
      const dpr = window.devicePixelRatio || 1;
      this.cv.width = r.width * dpr; this.cv.height = r.height * dpr;
      this.w = r.width; this.h = r.height;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.redraw();
    }
    add(e) {
      const r = this.cv.getBoundingClientRect();
      this.cur.pts.push([e.clientX - r.left, e.clientY - r.top, Date.now()]);
      this.redraw();
    }
    redraw() {
      const c = this.ctx; c.clearRect(0, 0, this.w, this.h);
      const all = this.cur ? this.strokes.concat([this.cur]) : this.strokes;
      for (const s of all) {
        c.lineCap = 'round'; c.lineJoin = 'round';
        c.globalCompositeOperation = s.erase ? 'destination-out' : 'source-over';
        c.strokeStyle = '#1f2937'; c.lineWidth = s.erase ? 34 : Math.max(8, this.w / 38);
        c.beginPath();
        s.pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
        if (s.pts.length === 1) c.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
        c.stroke();
      }
      c.globalCompositeOperation = 'source-over';
    }
    undo() { this.strokes.pop(); this.redraw(); this.onchange && this.onchange(); }
    clear() { this.strokes = []; this.redraw(); this.onchange && this.onchange(); }
    // 紙上真正看得到的筆畫：被橡皮擦擦掉的部分要拿掉
    visible() {
      let out = [];
      this.strokes.forEach(s => {
        if (!s.erase) { out.push(s.pts.map(p => [p[0], p[1]])); return; }
        const dense = a => { const r = []; a.forEach((p, i) => { if (i) { const q = a[i - 1], n = Math.floor(Math.hypot(p[0] - q[0], p[1] - q[1]) / 5); for (let k = 1; k < n; k++) r.push([q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n]); } r.push([p[0], p[1]]); }); return r; };
        const E = dense(s.pts), next = [];
        out.forEach(st => {
          let cur = [], cutAny = false; const keep = [];
          dense(st).forEach(p => { if (E.some(e => Math.hypot(e[0] - p[0], e[1] - p[1]) < 17)) { cutAny = true; if (cur.length) keep.push(cur); cur = []; } else cur.push(p); });
          if (cur.length) keep.push(cur);
          if (!cutAny) next.push(st); else keep.forEach(k => { let l = 0; for (let i = 1; i < k.length; i++) l += Math.hypot(k[i][0] - k[i - 1][0], k[i][1] - k[i - 1][1]); if (l > this.w * .025) next.push(k); });
        });
        out = next;
      });
      return out;
    }
    isEmpty() { return !this.visible().length; }
    thumb(size) {
      size = size || 120;
      const o = document.createElement('canvas'); o.width = size; o.height = size;
      const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, size, size);
      x.drawImage(this.cv, 0, 0, size, size);
      return o.toDataURL('image/jpeg', 0.6);
    }
  }

  /* ---------- AI 手寫辨識（Google 手寫輸入服務） ---------- */
  // 同一個字用三種筆順各辨識一次（見 recog.js），所以學生的筆順不影響結果
  async function recognize(pad, strokes, sd, ch) {
    const sets = HZR.variants(strokes, sd, ch);
    const body = {
      options: 'enable_pre_space',
      requests: sets.map(st => ({ writing_guide: { writing_area_width: Math.round(pad.w), writing_area_height: Math.round(pad.h) }, ink: HZR.ink(st), language: 'zh_TW' })),
    };
    const r = await fetch('https://inputtools.google.com/request?ime=handwriting&app=mobilesearch&cs=1&oe=UTF-8', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const j = await r.json();
    if (j[0] !== 'SUCCESS') throw new Error('辨識失敗');
    return j[1].map(x => (x[1] || []).filter(w => Array.from(w).length === 1).slice(0, 8));
  }
  const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
  /* 判斷學生寫得對不對：辨識是不是這個字 ＋ 每個部件、每一筆有沒有在對的位置 */
  async function judge(pad, ch, sd, settings) {
    const strokes = pad.visible(), lists = await recognize(pad, strokes, sd, ch);
    const level = settings.structure == null ? 1 : +settings.structure;
    const names = [...new Set(lists.map(l => l[0]))].filter(c => c && c !== ch).slice(0, 3);
    const rivals = sd && level >= 0 ? await Promise.all(names.map(async c => ({ c, sd: await within(loadStrokes(c), 1500) }))) : [];
    const res = HZR.judge({ strokes, ch, sd, lists, rivals, level, topK: Math.max(1, +settings.leniency || 3) });
    res.cands = lists.reduce((a, l) => a.concat(l.filter(c => !a.includes(c))), []);
    return res;
  }

  /* ---------- 部件 SVG ---------- */
  const COLORS = ['#ef6f6c', '#4aa8e8', '#5bb974', '#f2a93b'];
  function partGroups(sd) {
    const n = sd.strokes.length;
    const g = sd.g && sd.g.length === n ? Array.from(sd.g).map(Number) : null;
    const k = g ? Math.max(...g) + 1 : 1;
    const parts = [];
    for (let i = 0; i < k; i++) parts.push([]);
    for (let s = 0; s < n; s++) parts[g ? g[s] : 0].push(s);
    return parts.filter(p => p.length);
  }
  function partBBox(sd, idx) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    idx.forEach(i => (sd.medians[i] || []).forEach(([x, y]) => {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }));
    // hanzi-writer 座標：y 向上，轉成 SVG 向下
    return { x: x0 - 40, y: 900 - y1 - 40, w: x1 - x0 + 80, h: y1 - y0 + 80 };
  }
  function svgEl(tag, attrs) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  function gridSvg(withGrid) {
    const svg = svgEl('svg', { viewBox: '0 0 1024 1024', class: 'char-svg' });
    if (withGrid) {
      svg.appendChild(svgEl('rect', { x: 4, y: 4, width: 1016, height: 1016, fill: '#fff', stroke: '#d9534f', 'stroke-width': 8, rx: 24 }));
      svg.appendChild(svgEl('line', { x1: 512, y1: 0, x2: 512, y2: 1024, stroke: '#f3b0ae', 'stroke-width': 4, 'stroke-dasharray': '24 18' }));
      svg.appendChild(svgEl('line', { x1: 0, y1: 512, x2: 1024, y2: 512, stroke: '#f3b0ae', 'stroke-width': 4, 'stroke-dasharray': '24 18' }));
    }
    return svg;
  }
  function partGroupEl(sd, idx, color) {
    const g = svgEl('g', {});
    const inner = svgEl('g', { transform: 'translate(0,900) scale(1,-1)' });
    idx.forEach(i => inner.appendChild(svgEl('path', { d: sd.strokes[i], fill: color })));
    g.appendChild(inner);
    return g;
  }
  /* 打散部件圖（中組提示） */
  function scatteredSvg(sd, seed, hot) {
    const svg = gridSvg(false);
    svg.setAttribute('class', 'char-svg scattered');
    const parts = partGroups(sd);
    let rnd = seed || 7;
    const rand = () => { rnd = (rnd * 9301 + 49297) % 233280; return rnd / 233280; };
    const n = parts.length;
    parts.forEach((idx, i) => {
      const g = partGroupEl(sd, idx, COLORS[i % 4]);
      const b = partBBox(sd, idx);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      // 讓部件分開：沿著離中心的方向推開
      let dx = cx - 512, dy = cy - 512;
      const len = Math.hypot(dx, dy) || 1;
      if (len < 60) { const a = (i / n) * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a); }
      else { dx /= len; dy /= len; }
      const push = 130 + rand() * 50;
      const rot = (rand() - 0.5) * 50;
      const sc = 0.6;
      // 新中心點，限制部件不超出畫面
      let nx = 512 + (cx - 512) * sc + dx * push, ny = 512 + (cy - 512) * sc + dy * push;
      const hw = b.w * sc / 2 + 10, hh = b.h * sc / 2 + 10;
      nx = Math.max(hw, Math.min(1024 - hw, nx)); ny = Math.max(hh, Math.min(1024 - hh, ny));
      g.setAttribute('transform', `translate(${nx - cx * sc} ${ny - cy * sc}) rotate(${rot} ${cx * sc} ${cy * sc}) scale(${sc})`);
      if (hot && hot.includes(i)) g.setAttribute('class', 'hot');
      svg.appendChild(g);
    });
    return svg;
  }
  /* 完整字（描紅用的灰字或答案） */
  function fullCharSvg(sd, color, withGrid) {
    const svg = gridSvg(withGrid);
    svg.appendChild(partGroupEl(sd, sd.strokes.map((_, i) => i), color || '#333'));
    return svg;
  }
  function partColoredSvg(sd, withGrid) {
    const svg = gridSvg(withGrid);
    partGroups(sd).forEach((idx, i) => svg.appendChild(partGroupEl(sd, idx, COLORS[i % 4])));
    return svg;
  }

  /* ---------- 小工具 ---------- */
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])); }
  function toast(msg, ms) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms || 2200);
  }
  /* 可愛音效（Web Audio 合成，不用下載音檔） */
  function sfx(kind, n) {
    try {
      const ac = sfx.ac || (sfx.ac = new (window.AudioContext || window.webkitAudioContext)());
      if (ac.state === 'suspended') ac.resume();
      const T = ac.currentTime;
      const tone = (f, t, d, type, vol, slideTo) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type || 'sine'; o.frequency.setValueAtTime(f, T + t);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, T + t + d);
        g.gain.setValueAtTime(0.0001, T + t);
        g.gain.exponentialRampToValueAtTime(vol || 0.2, T + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, T + t + d);
        o.connect(g); g.connect(ac.destination); o.start(T + t); o.stop(T + t + d + 0.05);
      };
      if (kind === 'note') { tone(523 * Math.pow(2, [0, 0, 2, 4, 5, 7, 9][n] / 12), 0, 0.4, 'triangle', 0.2); tone(262, 0, 0.12, 'sine', 0.14); }
      else if (kind === 'jump') tone(320, 0, 0.16, 'sine', 0.2, 760);
      else if (kind === 'combo') { // 連擊越多，音越高
        const k = Math.pow(1.06, Math.min(12, n || 1));
        [784, 988, 1318].forEach((f, i) => tone(f * k, i * 0.07, 0.25, 'triangle', 0.22));
      } else if (kind === 'chest') {
        tone(180, 0, 0.25, 'triangle', 0.25, 120);
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.25 + i * 0.08, 0.4, 'triangle', 0.18));
      } else if (kind === 'level') {
        [523, 523, 523, 698, 880, 1046].forEach((f, i) => tone(f, [0, .12, .24, .38, .54, .72][i], i > 4 ? 0.8 : 0.22, 'triangle', 0.24));
      } else if (kind === 'win') {          // 叮叮噹～ 小鈴鐺上行＋閃亮尾音
        [784, 988, 1175, 1568].forEach((f, i) => { tone(f, i * 0.11, 0.35, 'triangle', 0.22); tone(f * 2, i * 0.11, 0.2, 'sine', 0.06); });
        [2093, 2637, 3136].forEach((f, i) => tone(f, 0.5 + i * 0.07, 0.25, 'sine', 0.08));
      } else if (kind === 'ok') {
        [660, 880, 1046].forEach((f, i) => tone(f, i * 0.12, 0.3, 'triangle', 0.2));
      } else if (kind === 'snap' || kind === 'pop') {
        tone(500, 0, 0.12, 'sine', 0.25, 1200);
      } else if (kind === 'oops') {  // 啵～噗 柔和下滑，不刺耳
        tone(520, 0, 0.22, 'sine', 0.18, 360); tone(392, 0.22, 0.32, 'sine', 0.16, 300);
      } else {
        tone(330, 0, 0.2, 'sine', 0.16); tone(262, 0.15, 0.25, 'sine', 0.14);
      }
    } catch (e) {}
  }
  /* 可愛動物圖（Gemini 繪製） */
  const ANIMALS = window.HZ_ANIMALS || {};
  const ANIMAL_EMOJI = { hello: ['🐰', '🐻', '🐱', '🐼'], think: ['🤔', '🐰', '🐼'], cheer: ['🥳', '🐶', '🐱', '🦊'], comfort: ['🐻', '🐰', '🐨'] };
  function animalImg(kind, cls) {
    const list = ANIMALS[kind] || ANIMALS[kind === 'hello' ? 'think' : 'cheer'] || [];
    const pick = typeof kind === 'number' ? null : list[Math.floor(Math.random() * list.length)];
    const fb = () => { const sp = document.createElement('span'); sp.className = 'animal-emoji ' + (cls || ''); const e = ANIMAL_EMOJI[kind] || ['🐰']; sp.textContent = e[Math.floor(Math.random() * e.length)]; return sp; };
    const src = typeof kind === 'string' && kind.startsWith('images/') ? kind : pick;
    if (!src) return fb();
    const img = new Image(); img.src = src; img.alt = ''; img.className = 'animal ' + (cls || '');
    img.onerror = () => img.replaceWith(fb());
    return img;
  }
  function animalFor(id) {
    const all = ANIMALS.face || ANIMALS.think || [];
    if (!all.length) return 'hello';
    let h = 0; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return all[h % all.length];
  }
  /* 語詞圖片：images/words 裡依「字|語詞」對照 */
  function wordImage(it) {
    const m = window.HZ_WORD_IMG || {};
    return m[it.c + '|' + (it.w || '')] || m[it.c] || '';
  }


  const GROUP_NAMES = { high: '高組', mid: '中組', low: '低組' };
  const GRADES = ['一年級', '二年級', '三年級', '四年級', '五年級', '六年級'];
  const NO_GRADE = '未設定年級';
  // 依年級分組（照 GRADES 順序，未設定的放最後）；回傳 [[年級, [{s, i}]]]
  function byGrade(students) {
    const m = new Map();
    GRADES.concat([NO_GRADE]).forEach(g => m.set(g, []));
    (students || []).forEach((s, i) => {
      const g = s.grade || NO_GRADE;
      if (!m.has(g)) m.set(g, []);
      m.get(g).push({ s, i });
    });
    return [...m.entries()].filter(([, a]) => a.length);
  }

  window.HZ = {
    LS, Store, WD, charHtml, lessonChars, findChar, loadStrokes, promptText, blankWord, blankSentence,
    animalImg, animalFor, wordImage, speak, voiceName, waitVoices, Pad, recognize, judge, partGroups, partBBox, svgEl, gridSvg, partGroupEl, scatteredSvg, fullCharSvg, partColoredSvg,
    uid, esc, toast, sfx, GROUP_NAMES, GRADES, NO_GRADE, byGrade, COLORS, DEFAULT_SETTINGS,
  };
})();
