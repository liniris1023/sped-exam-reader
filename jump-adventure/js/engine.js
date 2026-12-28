/* 生字跳跳冒險：畫布遊戲引擎（跑、跳、撞箱子、踩怪物、吃金幣） */
var Engine = (function () {
  var cv, cx, W = 960, H = 540, G = 420, S = 1, raf = 0, last = 0, on = false, T = 0;
  var img = {}, scene = null, hero = null, cam = 0, obs = [], parts = [], coins = [], pops = [], tweens = [], amb = [], pits = [], shake = 0, flagX = 0, speed = 0, hud = { x: 60, y: 40 }, onCoin = null, combo = 0, trail = [];
  var SCENES = {
    1: { n: '陽光草原', top: '#6cc644', edge: '#3f8f2a', body: '#b9793f', dot: '#9c6030', mon: 0, amb: 'petal' },
    2: { n: '魔法森林', top: '#3f9d5a', edge: '#1f5f3a', body: '#6a4a36', dot: '#533827', mon: 1, amb: 'fly' },
    3: { n: '海底世界', top: '#f3d79a', edge: '#c9a25c', body: '#d9b673', dot: '#bd9552', mon: 2, amb: 'bubble' },
    4: { n: '糖果王國', top: '#ff9ec7', edge: '#e0609a', body: '#8a4b2e', dot: '#ffd9e8', mon: 3, amb: 'candy' },
    5: { n: '冰雪世界', top: '#ffffff', edge: '#9fd0f2', body: '#7db9e8', dot: '#a9d6f7', mon: 4, amb: 'snow' },
    6: { n: '星空宇宙', top: '#a78bfa', edge: '#6542c9', body: '#3a2a7a', dot: '#5440a8', mon: 5, amb: 'star' },
    7: { n: '火山城堡', top: '#8a5a50', edge: '#4c2a2a', body: '#3b2430', dot: '#ff7a2f', mon: 6, amb: 'ember' },
    8: { n: '沙漠遺跡', top: '#ffd77a', edge: '#d79a34', body: '#e0a64e', dot: '#c58430', mon: 7, amb: 'sand' }
  };
  function load(src) { return img[src] || (img[src] = new Promise(function (r) { var i = new Image(); i.onload = function () { img[src].el = i; r(i); }; i.onerror = function () { r(null); }; i.src = src; })); }
  function el(src) { return img[src] && img[src].el; }
  function ease(t) { return t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function tw(ms, fn) { return new Promise(function (r) { tweens.push({ t: 0, d: ms / 1000, fn: fn, r: r }); }); }
  function wait(ms) { return tw(ms, function () {}); }

  function size() {
    var r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!r.width) return;
    cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    H = 540; W = H * r.width / r.height;
    if (W < 560) { W = 560; H = W * r.height / r.width; }
    S = cv.width / W; G = H - (H > 620 ? H * .27 : 122);
  }
  function init(canvas) { cv = canvas; cx = cv.getContext('2d'); window.addEventListener('resize', size); }
  function start(o) {
    scene = SCENES[o.scene]; scene.id = o.scene; obs = []; parts = []; coins = []; pops = []; tweens = []; pits = []; trail = []; shake = 0; asking = -1; combo = 0;
    hero = { id: o.hero, x: -120, y: 0, pose: 'run', rot: 0, sq: 1, t: 0, face: '' };
    size(); cam = hero.x - W * .27; onCoin = o.onCoin;
    amb = []; for (var i = 0; i < 26; i++) amb.push({ x: Math.random() * W, y: Math.random() * H, r: Math.random(), p: Math.random() * 6 });
    var list = [load('img/hero' + o.hero + '.webp'), load('img/items.webp'), load('img/monsters.webp'), load('img/scene' + o.scene + '.webp')];
    var mk = -1; slashes = [];
    o.words.forEach(function (w, k) {
      var x = 700 + k * 900, types = ['crate', 'monster', 'arc', 'monster', 'chest', 'gap', 'monster', 'cloud'], t = types[k % types.length]; if (k === o.words.length - 1 && k) t = 'boss';
      if (t === 'monster') mk++; var b = { mi: (scene.mon + mk) % 9, stomp: mk % 3 === 0, x: x, hop: 0, dx: 0, dy: 0, r: 0, hit: 0, k: k, c: o.label ? o.label(w) : w.c, type: t, st: 0, by: 0, sq: 1, a: 1 };
      if (t === 'gap') pits.push([x - 95, x + 125]);
      obs.push(b);
    });
    flagX = 700 + o.words.length * 900 - 250;
    return Promise.all(list).then(function () { on = true; last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); });
  }
  function stop() { on = false; cancelAnimationFrame(raf); }
  function loop(n) {
    if (!on) return;
    var dt = Math.min(.04, (n - last) / 1000); last = n; T += dt;
    for (var i = tweens.length - 1; i >= 0; i--) { var w = tweens[i]; w.t += dt; var k = Math.min(1, w.t / w.d); w.fn(k); if (k >= 1) { tweens.splice(tweens.indexOf(w), 1); w.r(); } }
    step(dt); draw(); raf = requestAnimationFrame(loop);
  }

  // ---------- 動作 ----------
  function runTo(x) {
    hero.pose = 'run';
    var from = hero.x, d = Math.max(250, (x - from) / .46);
    return tw(d, function (k) { hero.x = from + (x - from) * k; hero.rot = .06; }).then(function () { hero.rot = 0; });
  }
  function jump(dx, y1, h, ms) {
    var x0 = hero.x, y0 = hero.y; Snd.fx('jump'); dust(hero.x, 8); hero.pose = 'jump';
    return tw(ms, function (k) { hero.x = x0 + dx * k; hero.y = y0 + (y1 - y0) * k + 4 * h * k * (1 - k); hero.rot = -.12 + .24 * k; hero.sq = 1 + .1 * Math.sin(k * Math.PI); grab(); })
      .then(function () { hero.rot = 0; hero.sq = .82; if (!hero.y) dust(hero.x, 8); Snd.fx('land'); return tw(110, function (k) { hero.sq = .82 + .18 * k; }); });
  }
  function grab() { coins.forEach(function (c) { if (c.st === 0 && Math.abs(c.x - hero.x) < 58 && Math.abs(c.y - (hero.y + 70)) < 80) take(c); }); }
  var ccount = 0, asking = -1, slashes = [];
  function take(c) { c.st = 1; c.t = 0; c.sx = c.x - cam; c.sy = G - c.y; Snd.fx('coin', ccount++ % 14); for (var i = 0; i < 5; i++) spark(c.x, G - c.y, '#ffe27a'); }
  function burst(x, y, n, gem) { for (var i = 0; i < n; i++) coins.push({ x: x, y: y, vx: (Math.random() - .5) * 330, vy: 330 + Math.random() * 260, st: 2, t: -i * .035, gem: gem && !i, r: Math.random() * 6 }); }
  function spark(x, y, c) { parts.push({ x: x, y: y, vx: (Math.random() - .5) * 260, vy: (Math.random() - .7) * 260, t: 0, d: .5 + Math.random() * .3, c: c, r: 3 + Math.random() * 5, s: 1 }); }
  function dust(x, n) { for (var i = 0; i < n; i++) parts.push({ x: x + (Math.random() - .5) * 40, y: G - hero.y - 2, vx: (Math.random() - .5) * 140, vy: -Math.random() * 70, t: 0, d: .45, c: 'rgba(255,255,255,.85)', r: 5 + Math.random() * 7 }); }
  function confetti() { var C = ['#ff6b57', '#ffcb2e', '#4fc05a', '#38a9f0', '#b78bff']; for (var i = 0; i < 70; i++) parts.push({ x: cam + Math.random() * W, y: -20 - Math.random() * 200, vx: (Math.random() - .5) * 80, vy: 120 + Math.random() * 160, t: 0, d: 3, c: C[i % 5], r: 5 + Math.random() * 5, conf: 1 }); }
  function pop(text, color, big) { pops.push({ x: hero.x + 20, y: G - hero.y - 175, t: 0, text: text, c: color || '#fff', big: big }); }

  /** 跑到第 k 個關卡前面 */
  function approach(k) { return runTo(obs[k].x - 215).then(function () { hero.pose = 'stand'; asking = k; }); }
  /** 唸對了：依關卡種類演出，n＝金幣數 */
  function perform(k, n) {
    var b = obs[k], p; ccount = 0; asking = -1; b.done = 1;
    if (b.type === 'crate') p = runTo(b.x - 6).then(function () {
      Snd.fx('jump'); hero.pose = 'jump'; dust(hero.x, 8); var top = 74;
      return tw(230, function (k) { hero.y = top * (1 - (1 - k) * (1 - k)); hero.sq = 1.1; });
    }).then(function () {
      Snd.fx('bump'); shake = 7; b.st = 1; burst(b.x, 330, n); for (var i = 0; i < 12; i++) spark(b.x, G - 235, '#ffd23f');
      tw(260, function (k) { b.by = 34 * Math.sin(k * Math.PI); });
      return tw(260, function (k) { hero.y = 74 * (1 - k * k); hero.sq = 1; });
    }).then(function () { Snd.fx('land'); dust(hero.x, 6); hero.pose = 'cheer'; return wait(560); });
    else if (b.type === 'arc') { for (var i = 0; i < n; i++) { var q = (i + .5) / n; coins.push({ x: b.x - 175 + 340 * q, y: 70 + 4 * 165 * q * (1 - q), st: 0, t: 0, r: i, hold: 1 }); }
      p = wait(200).then(function () { return jump(350, 0, 165, 880); }).then(function () { hero.pose = 'cheer'; return wait(380); }); }
    else if (b.type === 'monster' && b.stomp) p = jump(215, 78, 150, 640).then(function () { return stomp(b, n); });
    else if (b.type === 'monster') p = runTo(b.x - 128).then(function () { return slash(b, 1); }).then(function () { return slash(b, 0, n); });
    else if (b.type === 'boss') p = runTo(b.x - 165).then(function () { return slash(b, 1); }).then(function () { return slash(b, 1); }).then(function () { return slash(b, 0, n); }).then(confetti);
    else if (b.type === 'gap') { for (i = 0; i < n; i++) { q = (i + .5) / n; coins.push({ x: b.x - 195 + 405 * q, y: 70 + 4 * 150 * q * (1 - q), st: 0, t: 0, r: i }); }
      p = runTo(b.x - 200).then(function () { return jump(420, 0, 150, 900); }).then(function () { hero.pose = 'cheer'; return wait(380); }); }
    else if (b.type === 'chest') p = jump(215, 82, 130, 620).then(function () {
      b.st = 1; Snd.fx('chest'); shake = 5; burst(b.x, 120, n, true); hero.pose = 'cheer'; for (var i = 0; i < 16; i++) spark(b.x, G - 100, '#fff2a8');
      return wait(620); }).then(function () { return jump(190, 0, 60, 480); });
    else p = jump(215, 118, 110, 560).then(function () { return jump(170, 200, 90, 520); }).then(function () { // 雲朵
      Snd.fx('gem'); burst(hero.x + 10, 320, n, true); hero.pose = 'cheer'; return wait(560); }).then(function () { return jump(190, 0, 40, 620); });
    return p.then(function () { hero.pose = 'run'; hero.y = 0; coins.forEach(function (c) { if (c.st === 0) take(c); }); });
  }
  function slash(b, more, n) { // 揮武器：more＝還沒打倒
    var x = hero.x, H2 = b.type === 'boss' ? 110 : 62; hero.pose = 'ready';
    return tw(more ? 110 : 150, function (k) { hero.x = x - 16 * k; hero.sq = 1 - .08 * k; }).then(function () {
      hero.pose = 'attack'; hero.sq = 1; Snd.fx('slash'); slashes.push({ x: b.x - 38, y: G - H2, t: 0, big: !more, s: b.type === 'boss' ? 1.6 : 1, f: slashes.length % 2 });
      return tw(120, function (k) { hero.x = x - 16 + 58 * k; });
    }).then(function () {
      Snd.fx('hit'); shake = more ? 7 : 13; b.hit = .16; for (var i = 0; i < (more ? 9 : 24); i++) spark(b.x, G - H2, ['#fff', '#ffd23f', '#ff8a70', '#8fe3ff'][i % 4]);
      if (more) return tw(210, function (k) { b.dx = 26 * Math.sin(k * Math.PI); hero.x = x + 42 * (1 - k); });
      b.st = 1; burst(b.x, H2 + 30, n, b.type === 'boss');
      tw(720, function (k) { b.dx = 330 * k; b.dy = 4 * 190 * k * (1 - k * .75); b.r = k * 11; b.a = k > .6 ? (1 - k) / .4 : 1; });
      return wait(300);
    }).then(function () { if (more) return; hero.pose = 'cheer'; return wait(b.type === 'boss' ? 800 : 480); });
  }
  function stomp(b, n) {
    Snd.fx('stomp'); shake = 9; b.st = 1; burst(b.x, 90, n); for (var i = 0; i < 16; i++) spark(b.x, G - 60, ['#fff', '#ffd23f', '#ff8a70'][i % 3]);
    tw(170, function (k) { b.sq = 1 - .75 * k; }).then(function () { return tw(320, function (k) { b.a = 1 - k; }); });
    hero.y = 78; return jump(170, 0, 90, 560).then(function () { hero.pose = 'cheer'; return wait(340); });
  }
  function wrong() { hero.face = '?'; var x = hero.x, m = obs[asking]; combo = 0; if (m && (m.type === 'monster' || m.type === 'boss')) tw(700, function (k) { m.dy = Math.abs(Math.sin(k * 9.42)) * 34 * (1 - k * .5); });
    return tw(480, function (k) { hero.x = x + Math.sin(k * 22) * 9 * (1 - k); }).then(function () { hero.x = x; return wait(500); }).then(function () { hero.face = ''; }); }
  function finish() {
    return runTo(flagX - 95).then(function () { return jump(95, 0, 170, 760); }).then(function () { hero.pose = 'cheer'; Snd.fx('win'); confetti(); return wait(1100); }).then(function () { confetti(); return jump(0, 0, 90, 520); }).then(function () { hero.pose = 'cheer'; return wait(700); });
  }

  // ---------- 每幀 ----------
  function step(dt) {
    hero.t += dt; cam += (hero.x - W * .27 - cam) * Math.min(1, dt * 7); shake *= Math.pow(.02, dt);
    coins = coins.filter(function (c) {
      c.t += dt; c.r += dt * 6;
      if (c.st === 2 && c.t > 0) { c.x += c.vx * dt; c.y += c.vy * dt; c.vy -= 900 * dt; if (c.y < 24) { c.y = 24; c.vy *= -.45; c.vx *= .7; } if (c.t > .62) take(c); }
      if (c.st === 1) { var k = c.t / .5; if (k >= 1) { if (onCoin) onCoin(c); return false; } }
      return true;
    });
    parts = parts.filter(function (p) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.s) p.vy += 500 * dt; if (p.conf) p.x += Math.sin(p.t * 5 + p.r) * 1.4; return p.t < p.d; });
    pops = pops.filter(function (p) { p.t += dt; return p.t < 1.1; });
    if (combo >= 3) { trail.push({ x: hero.x, y: hero.y, t: 0 }); } trail = trail.filter(function (t) { t.t += dt; return t.t < .35; });
    slashes = slashes.filter(function (s) { s.t += dt; return s.t < .24; }); obs.forEach(function (b) { if (b.hit > 0) b.hit -= dt; });
    amb.forEach(function (a) { var m = scene.amb; a.p += dt;
      if (m === 'bubble' || m === 'ember') a.y -= dt * (30 + a.r * 50); else if (m === 'fly' || m === 'star') a.y += Math.sin(a.p) * .3; else a.y += dt * (28 + a.r * 50);
      a.x += Math.sin(a.p * 1.3) * .5 - (m === 'sand' ? 2.2 : .3);
      if (a.y < -10) a.y = H; if (a.y > H + 10) a.y = -8; if (a.x < -10) a.x = W; if (a.x > W + 10) a.x = 0; });
  }
  var IT = { coin: 0, gem: 1, chest: 2, open: 3, crate: 4, flag: 5, heart: 6, cloud: 7, cup: 8 };
  function spr(src, i, x, y, h, o) { // x 中心、y 底部
    var A = window.ATLAS[src], I = el('img/' + src + '.webp'); if (!I || !A) return; o = o || {};
    var c = A.f[i], s = h / (o.ref || c[3]), w = c[2] * s, hh = c[3] * s, ax = (c[4] == null ? c[2] / 2 : c[4]) * s;
    cx.save(); cx.translate(x, y); if (o.rot) { cx.translate(0, -hh / 2); cx.rotate(o.rot); cx.translate(0, hh / 2); } if (o.a != null) cx.globalAlpha = o.a;
    cx.scale(o.sx || 1, o.sy || 1); cx.drawImage(I, c[0], c[1], c[2], c[3], -ax, -hh, w, hh); cx.restore(); return w;
  }
  function sign(b, y) { // 關卡上方的字牌
    if (b.st || b.k === asking || b.done) return; var x = b.x, bob = Math.sin(T * 3 + b.k) * 4; y = Math.max(58, y) + bob;
    cx.save(); cx.translate(x, y); var hw = 12 + 23 * Math.max(1, Array.from(b.c).length) + (b.c.length > 1 ? 0 : 0); cx.fillStyle = '#7a4a1e'; rr(-hw - 6, -41, hw * 2 + 12, 82, 16); cx.fill(); cx.fillStyle = '#fff8e6'; rr(-hw, -36, hw * 2, 70, 11); cx.fill();
    cx.fillStyle = '#2b2350'; cx.font = (b.c.length > 1 ? 44 : 56) + 'px Iansui,"DFKai-SB",serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(b.c, 0, 2);
    cx.fillStyle = '#7a4a1e'; cx.beginPath(); cx.moveTo(-9, 40); cx.lineTo(9, 40); cx.lineTo(0, 53); cx.fill(); cx.restore();
  }
  function rr(x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
  function bg() {
    var I = el('img/scene' + scene.id + '.webp'); if (!I) { cx.fillStyle = '#8fd3ff'; cx.fillRect(0, 0, W, H); return; }
    var h = Math.min(H, G + 90), w = h * I.width / I.height; if (H > G + 90) { cx.fillStyle = scene.body; cx.fillRect(0, h, W, H - h); }
    var off = cam * .28, k = Math.floor(off / w);
    for (; k * w - off < W; k++) { cx.save(); cx.translate(k * w - off, 0); if (((k % 2) + 2) % 2) { cx.translate(w, 0); cx.scale(-1, 1); } cx.drawImage(I, 0, 0, w + 1, h); cx.restore(); }
  }
  function ground() {
    pits.forEach(function (p) { if (p[1] < cam || p[0] > cam + W) return; var g = cx.createLinearGradient(0, G, 0, H); g.addColorStop(0, 'rgba(20,14,45,.35)'); g.addColorStop(.5, '#1b1436'); cx.fillStyle = scene.edge; cx.fillRect(p[0] - cam - 20, G + 14, p[1] - p[0] + 40, H - G); cx.fillStyle = g; cx.fillRect(p[0] - cam - 20, G, p[1] - p[0] + 40, H - G); });
    var a = cam - 40, segs = [], x = a, end = cam + W + 40;
    pits.forEach(function (p) { if (p[1] < a || p[0] > end) return; segs.push([x, p[0]]); x = p[1]; }); segs.push([x, end]);
    segs.forEach(function (s) {
      if (s[1] <= s[0]) return; var X = s[0] - cam, w = s[1] - s[0], d = H - G;
      cx.save(); rr(X, G, w, d + 40, 16); cx.clip(); cx.fillStyle = scene.body; cx.fillRect(X, G, w, d);
      cx.fillStyle = scene.dot; for (var i = Math.floor(s[0] / 64); i * 64 < s[1]; i++) for (var j = 0; j * 44 < d; j++) { rr(i * 64 - cam + (j % 2 ? 34 : 6), G + 46 + j * 44, 24, 12, 6); cx.fill(); }
      cx.fillStyle = scene.edge; cx.fillRect(X, G, w, 32); cx.fillStyle = scene.top; cx.fillRect(X, G, w, 21);
      for (i = Math.floor(s[0] / 34); i * 34 < s[1]; i++) { cx.beginPath(); cx.arc(i * 34 - cam + 17, G + 20, 15, 0, Math.PI); cx.fill(); }
      cx.fillStyle = 'rgba(255,255,255,.35)'; cx.fillRect(X, G + 3, w, 5); cx.restore();
    });
  }
  function drawAmb() {
    var m = scene.amb, C = { petal: '#ffd1e3', fly: '#f6ff9a', bubble: 'rgba(255,255,255,.55)', candy: '#fff', snow: '#fff', star: '#fff7c2', ember: '#ffb24d', sand: 'rgba(255,240,200,.8)' }[m];
    amb.forEach(function (a) { var r = 2 + a.r * 4; cx.globalAlpha = m === 'fly' || m === 'star' ? .35 + .6 * Math.abs(Math.sin(a.p * 1.6)) : .8; cx.beginPath(); cx.arc(a.x, a.y, r, 0, 7);
      if (m === 'bubble') { cx.strokeStyle = C; cx.lineWidth = 2; cx.stroke(); } else { cx.fillStyle = m === 'candy' ? ['#ff8fb8', '#8fd0ff', '#ffe08a'][Math.floor(a.r * 3)] : C; cx.fill(); } }); cx.globalAlpha = 1;
  }
  function draw() {
    cx.setTransform(S, 0, 0, S, 0, 0); cx.clearRect(0, 0, W, H); bg();
    cx.save(); if (shake > .4) cx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    ground(); cx.translate(-cam, 0);
    obs.forEach(function (b) {
      if (b.x < cam - 350 || b.x > cam + W + 350) return;
      if (b.type === 'crate') { spr('items', IT.crate, b.x, G - 235 + 48 - b.by, 96, { a: b.st ? .55 : 1 }); sign(b, G - 330); }
      else if (b.type === 'monster' || b.type === 'boss') { var B = b.type === 'boss', mh = B ? 205 : 108;
        if (!b.st) { cx.fillStyle = 'rgba(0,0,0,.2)'; cx.beginPath(); cx.ellipse(b.x + b.dx, G + 5, mh * .42, 8, 0, 0, 7); cx.fill(); }
        if (b.a > 0) { if (b.hit > 0) cx.filter = 'brightness(1.9)'; spr('monsters', B ? scene.mon : b.mi, b.x + b.dx + (b.hit > 0 ? (Math.random() - .5) * 12 : 0), G + 4 - b.dy, mh, { a: b.a, rot: b.r || Math.sin(T * 3 + b.k) * .04, sy: b.sq * (1 + .05 * Math.sin(T * 6)), sx: 1 + (1 - b.sq) * .4 }); cx.filter = 'none';
          if (B && !b.st) { spr('items', IT.cup, b.x + b.dx + 118, G + 4, 74); } } sign(b, G - (B ? 262 : 176)); }
      else if (b.type === 'chest') { spr('items', b.st ? IT.open : IT.chest, b.x, G + 5, b.st ? 118 : 98, { rot: b.st ? 0 : Math.sin(T * 9) * .03 }); sign(b, G - 172); }
      else if (b.type === 'cloud') { spr('items', IT.cloud, b.x, G - 60 + Math.sin(T * 2) * 3, 82); spr('items', IT.cloud, b.x + 170, G - 142 + Math.sin(T * 2 + 1) * 3, 82); if (!b.st && hero.x < b.x + 120) { spr('items', IT.gem, b.x + 175, G - 255, 56); sign(b, G - 212); } }
      else sign(b, G - (b.type === 'gap' ? 150 : 190));
    });
    spr('items', IT.flag, flagX, G + 4, 235, { rot: Math.sin(T * 2) * .015 }); spr('items', IT.cup, flagX + 130, G + 4, 110);
    coins.forEach(function (c) { if (c.st === 1 || c.t < 0) return; spr('items', c.gem ? IT.gem : IT.coin, c.x, G - c.y + 21, 42, { sx: c.gem ? 1 : Math.max(.15, Math.abs(Math.cos(c.r))) }); });
    trail.forEach(function (t, i) { spr('hero' + hero.id, 0, t.x - 8, G - t.y + 4, 150, { a: .22 * (1 - t.t / .35), ref: window.ATLAS['hero' + hero.id].ref }); });
    slashes.forEach(function (s) { var k = s.t / .24, R = (s.big ? 105 : 78) * s.s; cx.save(); cx.translate(s.x, s.y); cx.scale(s.f ? 1 : 1, s.f ? -1 : 1); cx.globalAlpha = 1 - k * k; cx.rotate(-1.5 + 1.5 * k);
      cx.beginPath(); cx.arc(0, 0, R, -.9, 1.1); cx.arc(-R * .32, 0, R * .92, .85, -.7, true); cx.closePath(); cx.fillStyle = '#fff'; cx.strokeStyle = combo >= 3 ? '#ffcb2e' : '#7fd8ff'; cx.lineWidth = 7; cx.stroke(); cx.fill(); cx.restore(); });
    // 影子與主角
    var inPit = pits.some(function (p) { return hero.x > p[0] && hero.x < p[1]; });
    if (!inPit) { cx.fillStyle = 'rgba(0,0,0,.22)'; cx.beginPath(); cx.ellipse(hero.x, G + 5, Math.max(14, 46 - hero.y * .12), 8, 0, 0, 7); cx.fill(); }
    var f = hero.pose === 'run' ? Math.floor(hero.t * 9) % 2 : hero.pose === 'jump' ? 2 : hero.pose === 'attack' ? 4 : hero.pose === 'cheer' ? 3 : 5, bob = hero.pose === 'run' ? Math.abs(Math.sin(hero.t * 14)) * 9 : 0, br = hero.pose === 'stand' || hero.pose === 'cheer' ? 1 + .025 * Math.sin(T * 5) : 1;
    spr('hero' + hero.id, f, hero.x, G - hero.y - bob + 5, 150, { ref: window.ATLAS['hero' + hero.id].ref, rot: hero.rot + (hero.pose === 'run' ? Math.sin(hero.t * 14) * .045 : 0), sy: hero.sq * br, sx: 2 - hero.sq * br });
    if (hero.face) { cx.font = '900 52px Huninn,sans-serif'; cx.textAlign = 'center'; cx.lineWidth = 9; cx.strokeStyle = '#2b2350'; cx.fillStyle = '#ffcb2e'; cx.strokeText('？', hero.x + 55, G - 150); cx.fillText('？', hero.x + 55, G - 150); }
    parts.forEach(function (p) { cx.globalAlpha = Math.max(0, 1 - p.t / p.d); cx.fillStyle = p.c; if (p.conf) { cx.fillRect(p.x, p.y, p.r * 1.6, p.r * Math.abs(Math.cos(p.t * 6)) + 1); } else if (p.s) star(p.x, p.y, p.r); else { cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill(); } }); cx.globalAlpha = 1;
    pops.forEach(function (p) { var k = p.t / 1.1; cx.globalAlpha = k > .7 ? (1 - k) / .3 : 1; cx.font = '900 ' + (p.big ? 56 : 42) + 'px Huninn,sans-serif'; cx.textAlign = 'center'; cx.lineWidth = 10; cx.lineJoin = 'round'; cx.strokeStyle = '#2b2350'; var y = Math.max(150, p.y) - 46 * k; cx.strokeText(p.text, p.x, y); cx.fillStyle = p.c; cx.fillText(p.text, p.x, y); }); cx.globalAlpha = 1;
    cx.restore(); drawAmb();
    coins.forEach(function (c) { if (c.st !== 1) return; var k = ease(Math.min(1, c.t / .5)), x = c.sx + (hud.x - c.sx) * k, y = c.sy + (hud.y - c.sy) * k - 60 * Math.sin(k * Math.PI); spr('items', c.gem ? IT.gem : IT.coin, x, y + 20, 42 - 14 * k); });
  }
  function star(x, y, r) { cx.beginPath(); for (var i = 0; i < 10; i++) { var a = i * Math.PI / 5 - 1.57, q = i % 2 ? r * .45 : r * 1.3; cx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } cx.fill(); }
  function setHud(node) { var a = node.getBoundingClientRect(), b = cv.getBoundingClientRect(); hud = { x: (a.left + a.width / 2 - b.left) / b.width * W, y: (a.top + a.height / 2 - b.top) / b.height * H }; }
  return { init: init, start: start, stop: stop, approach: approach, perform: perform, wrong: wrong, finish: finish, pop: pop, setHud: setHud, size: size, SCENES: SCENES, load: load,
    setCombo: function (n) { combo = n; } };
})();
