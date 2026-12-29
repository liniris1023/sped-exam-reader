/* 我的小島 — 資料、同步、畫面（學生端與老師端共用） */
(function () {
  'use strict';
  const { LS, Store } = HZ;
  const DIR = 'images/isle/';
  // cost：要幾顆星；w：寬度（佔畫面 %）；zone：land 草地／water 水面／sky 天空
  const CATALOG = [
    ['flowers', '小花圃', 3, 12], ['glowshroom', '發光蘑菇', 4, 10], ['starlamp', '星星路燈', 4, 5.5],
    ['sakura', '櫻花樹', 6, 13], ['picnic', '野餐桌', 6, 12], ['tent', '小帳篷', 8, 14],
    ['boat', '小木船', 8, 14, 'water'], ['shroomhouse', '蘑菇小屋', 10, 15], ['bridge', '小拱橋', 10, 14],
    ['moonswing', '月亮鞦韆', 12, 13], ['fountain', '水晶噴泉', 12, 14], ['treehouse', '樹屋', 14, 17],
    ['windmill', '小風車', 15, 13], ['greenhouse', '玻璃花房', 15, 16], ['lighthouse', '燈塔', 16, 10],
    ['balloon', '熱氣球', 18, 12, 'sky'], ['rainbow', '彩虹拱門', 20, 18], ['chest', '星星寶箱', 20, 11],
  ].map(([k, name, cost, w, zone]) => ({ k, name, cost, w, zone: zone || 'land', img: DIR + k + '.webp' }));
  const BY = Object.fromEntries(CATALOG.map(c => [c.k, c]));
  // 小島主人：每位有自己的動作（mv）和會說的話；happy 是開心時的圖
  const PALS = [
    ['莓莓', 'bounce', ['今天也要甜甜的！', '寫對字，草莓就長大囉！', '你寫的字好可愛！']],
    ['阿吼', 'stomp', ['吼～你好厲害！', '恐龍也想學寫字！', '一起把字寫大大！']],
    ['波波', 'swim', ['跟著鯨魚出發！', '噗咻～噴水囉！', '慢慢寫，不用急！']],
    ['綿綿', 'float', ['呼～好舒服喔！', '我釣到一顆星星了！', '寫累了就休息一下。']],
    ['蜜蜜', 'buzz', ['嗡嗡嗡，加油加油！', '蜂蜜分你吃一口！', '你今天好認真！']],
    ['小宇', 'float', ['三、二、一，發射！', '我從星星上看到你了！', '這個字，像星星一樣亮！']],
    ['葵葵', 'sway', ['今天天氣真好！', '你來了，我好開心！', '每天寫一點，就會長大！']],
    ['咻咻', 'pop', ['變變變！', '看我把字變成星星！', '噹啷～你答對了嗎？']],
    ['滑滑', 'slide', ['哇哇哇～好滑喔！', '跌倒了，再站起來就好！', '再寫一個字吧！']],
  ].map(([name, mv, say], i) => {
    const f = x => `${DIR}pal${i + 1}${x}.webp`;
    // 每個動作是幾張圖輪流播：[圖…]、每張幾毫秒
    return { name, mv, say, img: f(''), happy: f('-happy'), pitch: [1.35, .8, 1.2, .95, 1.45, 1.05, 1.25, 1, 1.15][i], acts: {
      wave: [[f('-wave'), f('')], 320], talk: [[f('-wave'), f('-happy')], 260], walk: [[f('-walk1'), f('-walk2')], 230],
      dance: [[f('-dance1'), f('-dance2')], 380], cheer: [[f('-happy'), f('-dance1'), f('-happy'), f('-dance2')], 300],
      think: [[f('-think')], 1000], care: [[f('-care')], 1000] } };
  });
  // 播動作：ms 後回到平常的樣子
  const motionOff = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function act(im, pal, name, ms) {
    clearInterval(im._f); clearTimeout(im._e);
    im.classList.remove(...[...im.classList].filter(c => c.startsWith('act-')));
    const a = pal.acts[name]; if (!a) { im.src = pal.img; return; }
    let i = 0; im.src = a[0][0]; im.classList.add('act-' + name);
    if (a[0].length > 1 && !motionOff()) im._f = setInterval(() => { if (!im.isConnected) return clearInterval(im._f); im.src = a[0][++i % a[0].length]; }, a[1]);
    if (ms) im._e = setTimeout(() => act(im, pal, ''), ms);
  }
  // 先把這位角色的圖載好，第一次動才不會閃
  function preload(pal) { if (pal._p) return; pal._p = [pal.happy].concat(...Object.values(pal.acts).map(a => a[0])).map(s => { const m = new Image(); m.src = s; return m; }); }
  const KIDS = PALS.length, MAX_ITEMS = 40;
  // who 一個數字存兩件事：小島主人 + 動物夥伴 × 16（兩個都要跨平板同步）
  const kidOf = isl => (isl.who || 0) % 16;
  const petOf = isl => Math.floor((isl.who || 0) / 16);

  /* 一次寫對 2 顆星，看提示後寫對 1 顆星；老師改判後會跟著變 */
  function points(r) {
    const f = r.override || r.correct, h = String(r.hints || '');
    return (f === 'Y' ? 2 : !r.override && h.includes('部件提示後寫對') ? 1 : 0) + bonusOf(h, '連擊') + bonusOf(h, '寶箱');
  }
  // 獎勵跟著那一題存在 hints（連擊+1、寶箱+3），後台不用另外記就能跨平板同步
  function bonusOf(h, name) { const m = new RegExp(name + '\\+(\\d)').exec(h || ''); return m ? Math.min(3, +m[1]) : 0; }
  const cleanHints = h => String(h || '').split('、').filter(x => x && !/^(連擊|寶箱)\+\d$/.test(x)).join('、');

  /* 每日任務：一天寫 10 個字（不管對錯）多 3 顆星。作答編號前 8 碼就是作答時間 */
  const DAILY_GOAL = 10, DAILY_STARS = 3;
  function dayKey(id) {
    const t = parseInt(String(id).slice(0, 8), 36);
    if (!(t > 1.7e12 && t < Date.now() + 864e5)) return '';
    return new Date(t).toDateString();
  }
  function daysOf(ids) { const m = {}; ids.forEach(id => { const k = dayKey(id); if (k) m[k] = (m[k] || 0) + 1; }); return m; }
  const dailyStars = days => Object.values(days).filter(n => n >= DAILY_GOAL).length * DAILY_STARS;
  function streakOf(days) {
    const d = new Date(); let n = 0;
    if (!days[d.toDateString()]) d.setDate(d.getDate() - 1);
    while (days[d.toDateString()]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  const totalOf = rs => rs.reduce((a, r) => a + points(r), 0) + dailyStars(daysOf(rs.map(r => r.id)));

  /* 小島等級：看總共得過幾顆星，花掉也不會降級 */
  const LEVELS = [[0, '新芽小島'], [20, '花園小島'], [50, '森林小島'], [90, '星光小島'], [140, '彩虹小島'], [200, '夢幻小島'], [300, '傳說小島'], [450, '星星王國']];
  function levelOf(earned) {
    let i = LEVELS.length - 1; while (earned < LEVELS[i][0]) i--;
    const next = LEVELS[i + 1];
    return { n: i + 1, name: LEVELS[i][1], need: next ? next[0] - earned : 0, pct: next ? (earned - LEVELS[i][0]) / (next[0] - LEVELS[i][0]) * 100 : 100 };
  }
  const spent = isl => Object.values(isl.items || {}).reduce((a, x) => a + (BY[x.k] ? BY[x.k].cost : 0), 0);
  function merge(a, b) {
    a = a || {}; b = b || {};
    const items = Object.assign({}, a.items);
    Object.entries(b.items || {}).forEach(([id, x]) => { if (!items[id] || (x.t || 0) >= (items[id].t || 0)) items[id] = x; });
    const n = (b.whoT || 0) >= (a.whoT || 0) ? b : a;
    return { items, who: n.who || 0, whoT: n.whoT || 0 };
  }

  /* 試玩：只存在這台平板，每次進來重新開始，不送成績 */
  const DEMO = '__demo__';
  function resetDemo() { LS.set('hz_pet_' + DEMO, 0); LS.set('hz_isle_' + DEMO, { rows: { start: { p: 40, t: 0 } }, island: { items: {}, who: 0, whoT: 0 }, dirty: false }); }

  /* ---------- 每位學生的小島（平板先存一份，再跟後台合併） ---------- */
  const key = sid => 'hz_isle_' + sid;
  const load = sid => Object.assign({ rows: {}, island: { items: {}, who: 0, whoT: 0 }, dirty: false }, LS.get(key(sid), {}));
  const store = (sid, d) => LS.set(key(sid), d);
  function balance(sid) {
    const d = load(sid);
    const days = daysOf(Object.keys(d.rows));
    const earned = Object.values(d.rows).reduce((a, r) => a + r.p, 0) + dailyStars(days);
    return { earned, level: levelOf(earned), today: days[new Date().toDateString()] || 0, streak: streakOf(days), left: Math.max(0, earned - spent(d.island)), island: d.island, dirty: d.dirty };
  }
  function addResult(sid, r) {
    const d = load(sid); d.rows[r.id] = { p: points(r), t: Date.now() }; store(sid, d);
    return points(r);
  }
  function change(sid, fn) {
    const d = load(sid); fn(d.island); d.dirty = true; store(sid, d);
    clearTimeout(change.h); change.h = setTimeout(() => sync(sid), 1200);
  }
  // 送出這台的修改 → 讀回後台最新的小島與作答；連不上就用這台存的
  async function sync(sid) {
    if (sid === DEMO) return true;
    if (!Store.isRemote()) {
      const d = load(sid); d.rows = {}; d.dirty = false;
      LS.get('hz_results', []).filter(r => r.sid === sid).forEach(r => { d.rows[r.id] = { p: points(r), t: 0 }; });
      store(sid, d); return true;
    }
    try {
      await Store.flush();
      const before = load(sid);
      if (before.dirty) {
        const sent = JSON.stringify(before.island);
        const r = await fetch(Store.api, { method: 'POST', body: JSON.stringify({ action: 'saveIsland', sid, island: before.island }) });
        const j = await r.json();
        if (!j.ok) throw new Error(j.error || '小島儲存失敗');
        const d = load(sid);
        d.dirty = JSON.stringify(d.island) !== sent; // 傳送途中又蓋了東西，下次再送
        d.island = merge(d.island, j.island); store(sid, d);
      }
      const r = await fetch(Store.api + '?action=island&stu=' + encodeURIComponent(sid) + '&t=' + Date.now());
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || '讀取小島失敗');
      const d = load(sid), rows = {};
      // 剛寫完、還沒傳到後台的也要算進來
      const pend = new Set(LS.get('hz_pending', []).map(x => x.id));
      Object.entries(d.rows).forEach(([id, x]) => { if (pend.has(id) || Date.now() - x.t < 120000) rows[id] = x; });
      j.rows.forEach(x => { rows[x.id] = { p: points(x), t: 0 }; });
      d.rows = rows; d.island = merge(j.island, d.island); store(sid, d);
      return true;
    } catch (e) { console.warn('island sync failed', e); return false; }
  }

  /* ---------- 位置 ---------- */
  const E = { cx: 50, cy: 50, rx: 36, ry: 17 }; // 草地的橢圓範圍（%）
  function clamp(zone, x, y) {
    if (zone === 'sky') return [Math.min(90, Math.max(10, x)), Math.min(45, Math.max(28, y))];
    if (zone === 'water') return [Math.min(90, Math.max(10, x)), Math.min(97, Math.max(76, y))];
    const dx = (x - E.cx) / E.rx, dy = (y - E.cy) / E.ry, L = Math.hypot(dx, dy);
    return L <= 1 ? [x, y] : [E.cx + dx / L * E.rx, E.cy + dy / L * E.ry];
  }
  // 找一個離其他建築最遠的空位
  function freeSpot(isl, zone) {
    if (zone === 'sky') return [15 + Math.random() * 70, 30];
    if (zone === 'water') return [Math.random() < .5 ? 16 + Math.random() * 10 : 76 + Math.random() * 10, 88];
    const pts = Object.values(isl.items || {}).filter(x => BY[x.k] && BY[x.k].zone === 'land').map(x => [x.x, x.y]).concat([[50, 63]]);
    let best = [50, 45], bd = -1;
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * .95;
      const p = [E.cx + Math.cos(a) * r * E.rx, E.cy + Math.sin(a) * r * E.ry];
      const d = Math.min(...pts.map(q => Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.8)));
      if (d > bd) { bd = d; best = p; }
    }
    return best;
  }
  // 還沒選主人時照名單順序分配，才不會重複
  let roster = [];
  const setRoster = list => { roster = list.map(s => String(s.id)); };
  const defaultKid = sid => { const at = roster.indexOf(String(sid)); if (at >= 0) return at % KIDS + 1; let h = 0; for (const ch of String(sid)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % KIDS + 1; };

  const palOf = (isl, sid) => PALS[(kidOf(isl) || defaultKid(sid)) - 1] || PALS[0];

  /* ---------- 畫小島 ---------- */
  function render(el, sid, isl, opt) {
    opt = opt || {};
    const sig = JSON.stringify([sid, isl, opt.fresh, !!opt.small]);
    if (el._sig === sig) return; // 沒有變就不重畫，散步動畫才不會跳
    el._sig = sig;
    el.className = 'isle-stage' + (opt.small ? ' small' : '');
    el.style.backgroundImage = `url(${DIR}island${opt.small ? '-s' : ''}.webp)`;
    el.innerHTML = '';
    const put = (src, x, y, w, cls, alt) => {
      const s = .82 + (y - 33) / 34 * .3; // 越前面越大
      const im = new Image(); im.src = src; im.alt = alt || ''; im.draggable = false; im.className = 'isle-item ' + (cls || '');
      im.style.cssText = `left:${x}%;top:${y}%;width:${w * Math.min(1.15, Math.max(.8, s))}%;z-index:${Math.round(y * 10)}`;
      el.appendChild(im); return im;
    };
    Object.entries(isl.items || {}).forEach(([id, it]) => {
      const c = BY[it.k]; if (!c) return;
      const [x, y] = clamp(c.zone, +it.x || 50, +it.y || 50);
      const im = put(c.img, x, y, c.w, 'z-' + c.zone + (opt.fresh === id ? ' fresh' : ''), c.name);
      if (opt.tap) { im.classList.add('tap'); im.onclick = () => opt.tap(im, c); }
      if (opt.onmove) drag(el, im, c, p => opt.onmove(id, p));
    });
    const pal = palOf(isl, sid);
    put(pal.img, 45, 66, opt.small ? 23 : 14.5, 'kid mv-' + pal.mv, pal.name);
    const palTap = opt.tap || opt.palTap;
    if (palTap) { preload(pal); const k = el.querySelector('.kid'); k.classList.add('tap'); k.onclick = () => palTap(k, null); }
    const pet = petOf(isl);
    if (pet) put(`images/animals/cheer${pet}.webp`, opt.small ? 66 : 58, 67, opt.small ? 14 : 8.5, 'pet' + (palTap ? ' tap' : ''), '動物夥伴').onclick = e => palTap && palTap(e.target, null);
  }
  function drag(el, im, c, done) {
    let off = null, pos = null;
    im.classList.add('movable');
    const pt = e => { const r = el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 100, (e.clientY - r.top) / r.height * 100]; };
    im.addEventListener('pointerdown', e => {
      e.preventDefault(); try { im.setPointerCapture(e.pointerId); } catch (x) {}
      const p = pt(e); off = [parseFloat(im.style.left) - p[0], parseFloat(im.style.top) - p[1]]; im.classList.add('drag');
    });
    im.addEventListener('pointermove', e => {
      if (!off) return; const p = pt(e); pos = clamp(c.zone, p[0] + off[0], p[1] + off[1]);
      im.style.left = pos[0] + '%'; im.style.top = pos[1] + '%'; im.style.zIndex = Math.round(pos[1] * 10);
    });
    const end = () => { if (!off) return; off = null; im.classList.remove('drag'); if (pos) done(pos); pos = null; };
    im.addEventListener('pointerup', end); im.addEventListener('pointercancel', end);
  }

  window.Isle = { setRoster, DEMO, resetDemo, bonusOf, cleanHints, DAILY_GOAL, DAILY_STARS, totalOf, levelOf, DIR, PALS, palOf, act, preload, motionOff, CATALOG, BY, KIDS, MAX_ITEMS, kidOf, petOf, points, spent, merge, balance, addResult, change, sync, freeSpot, defaultKid, render };
})();
