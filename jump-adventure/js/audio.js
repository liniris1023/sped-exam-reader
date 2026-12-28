/* 生字跳跳冒險：音效、背景音樂（即時合成）與曉臻語音 */
var Snd = (function () {
  var ctx, master, bgmG, cfg = { sfx: true, bgm: true }, muted = false, timer = 0, step = 0, tune = 0, busy = false;
  try { Object.assign(cfg, JSON.parse(localStorage.getItem('jp-sound') || '{}')); } catch (e) {}
  var player = new Audio(); player.preload = 'auto';
  function ac() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = .85; master.connect(ctx.destination);
      bgmG = ctx.createGain(); bgmG.gain.value = .09; bgmG.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(f, t, d, type, v, to, out) {
    var c = ac(), o = c.createOscillator(), g = c.createGain(), s = c.currentTime + t;
    o.type = type || 'square'; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
    g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(v || .2, s + .012); g.gain.exponentialRampToValueAtTime(.0001, s + d);
    o.connect(g); g.connect(out || master); o.start(s); o.stop(s + d + .03);
  }
  function noise(t, d, v, hp) {
    var c = ac(), b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), x = b.getChannelData(0);
    for (var i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length);
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); f.type = 'highpass'; f.frequency.value = hp; g.gain.value = v;
    s.buffer = b; s.connect(f); f.connect(g); g.connect(master); s.start(c.currentTime + t);
  }
  var FX = {
    coin: function (n) { var k = Math.pow(1.03, n || 0); tone(1175 * k, 0, .07, 'triangle', .25); tone(1760 * k, .05, .22, 'triangle', .22); },
    jump: function () { tone(240, 0, .26, 'triangle', .35, 760); },
    bump: function () { tone(150, 0, .12, 'square', .2, 70); noise(0, .09, .25, 500); },
    stomp: function () { tone(420, 0, .16, 'sawtooth', .16, 90); noise(0, .12, .22, 900); },
    slash: function () { noise(0, .13, .3, 1800); tone(900, 0, .12, 'triangle', .14, 260); },
    hit: function () { tone(190, 0, .16, 'square', .26, 60); noise(0, .12, .3, 500); tone(1200, .02, .08, 'triangle', .15); },
    correct: function () { [784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, i * .085, i === 3 ? .5 : .2, 'triangle', .38); tone(f * 2, i * .085, .16, 'sine', .12); }); for (var i = 0; i < 9; i++) noise(.28 + i * .055 + Math.random() * .03, .05, .13, 1400); },
    super: function () { [523, 659, 784, 1047, 1319, 1568, 2093].forEach(function (f, i) { tone(f, i * .07, .32, 'triangle', .34); }); for (var i = 0; i < 16; i++) noise(.2 + i * .05 + Math.random() * .03, .05, .15, 1300); },
    retry: function () { tone(494, 0, .16, 'sine', .3); tone(392, .15, .16, 'sine', .28); tone(523, .34, .3, 'triangle', .26); },
    land: function () { noise(0, .07, .12, 300); },
    chest: function () { [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { tone(f, i * .07, .28, 'triangle', .22); }); },
    gem: function () { [1319, 1568, 2093].forEach(function (f, i) { tone(f, i * .08, .3, 'sine', .22); }); },
    combo: function () { [784, 988, 1175, 1568].forEach(function (f, i) { tone(f, i * .06, .18, 'square', .09); }); },
    win: function () { [523, 523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone(f, i * .13, .28, 'triangle', .26); tone(f / 2, i * .13, .28, 'sine', .2); }); },
    oops: function () { tone(440, 0, .2, 'sine', .22, 350); tone(330, .16, .3, 'sine', .2, 280); },
    tap: function () { tone(700, 0, .06, 'sine', .18); },
    listen: function () { tone(660, 0, .09, 'sine', .22); tone(990, .08, .12, 'sine', .2); },
    go: function () { tone(523, 0, .12, 'triangle', .25); tone(523, .2, .12, 'triangle', .25); tone(1047, .4, .4, 'triangle', .3); }
  };
  // 每個場景一段自編小旋律：[音階根音, 速度ms, 旋律度數, 低音度數, 波形]
  var SC = [0, 2, 4, 5, 7, 9, 11], MI = [0, 2, 3, 5, 7, 8, 10];
  var TUNES = {
    1: [262, 190, SC, '0247 4 2 1354 3 1 0246 7 5 4320 1 0 ', 'triangle'],
    2: [220, 220, MI, '0 2 4 2 3 5 4 2 1 3 5 3 4 2 1 0 ', 'triangle'],
    3: [247, 250, SC, '0 4 2 4 1 5 3 5 2 6 4 6 5 4 2 1 ', 'sine'],
    4: [294, 170, SC, '0024 420 1135 531 2246 6424 320 0 ', 'square'],
    5: [262, 230, SC, '4 7 6 4 5 4 2 0 1 3 5 4 2 1 0   ', 'sine'],
    6: [196, 200, MI, '0 4 7 4 0 5 7 5 1 4 6 4 3 2 1 0 ', 'sawtooth'],
    7: [208, 170, MI, '0 0 3 2 0 0 4 3 5 4 3 2 1 2 0   ', 'square'],
    8: [233, 210, [0, 1, 4, 5, 7, 8, 11], '0 1 2 1 4 3 2 1 0 2 4 5 4 2 1 0 ', 'triangle']
  };
  function tick() {
    var T = TUNES[tune]; if (!T || muted || busy) return;
    var ch = T[3].charAt(step % T[3].length), f = function (d, o) { return T[0] * Math.pow(2, (T[2][d % 7] + 12 * Math.floor(d / 7)) / 12) * (o || 1); };
    if (ch >= '0') tone(f(+ch, 2), .02, T[1] / 1000 * 1.5, T[4], T[4] === 'square' || T[4] === 'sawtooth' ? .28 : .7, 0, bgmG);
    if (step % 4 === 0) tone(f([0, 3, 4, 0][Math.floor(step / 8) % 4], .5), .02, .32, 'triangle', .9, 0, bgmG);
    if (step % 4 === 2) tone(f([4, 0, 1, 4][Math.floor(step / 8) % 4], 1), .02, .14, 'sine', .4, 0, bgmG);
    step++;
  }
  function bgm(n) { clearInterval(timer); timer = 0; tune = n || 0; step = 0; if (n && cfg.bgm) timer = setInterval(tick, TUNES[n][1]); }
  function stop() { try { player.pause(); } catch (e) {} if (window.speechSynthesis) speechSynthesis.cancel(); busy = false; }
  var resume = null;
  function file(src, fallback) {
    return new Promise(function (res) {
      stop(); busy = true; if (resume) resume(); resume = res; var done = false;
      function end() { if (done) return; done = true; clearTimeout(t); busy = false; res(); }
      var t = setTimeout(end, 7000);
      player.onended = end;
      player.onerror = function () { if (!fallback) return end(); tts(fallback).then(end); };
      player.src = src; player.playbackRate = 1;
      var p = player.play(); if (p && p.catch) p.catch(function () { end(); });
    });
  }
  function tts(text) { // 音檔載不到時改用裝置的臺灣中文語音
    return new Promise(function (res) {
      if (!window.speechSynthesis) return res();
      var u = new SpeechSynthesisUtterance(text), vs = speechSynthesis.getVoices().filter(function (v) { return /zh[-_]TW/i.test(v.lang); });
      u.lang = 'zh-TW'; u.rate = .85; u.voice = vs.filter(function (v) { return /HsiaoChen|曉臻/.test(v.name); })[0] || vs.filter(function (v) { return /Google/.test(v.name); })[0] || vs[0] || null;
      u.onend = u.onerror = res; speechSynthesis.speak(u);
    });
  }
  return {
    fx: function (n, a) { if (cfg.sfx && !muted) try { FX[n](a); } catch (e) {} },
    bgm: bgm, unlock: ac, mute: function (v) { muted = v; if (v) stop(); if (bgmG) bgmG.gain.value = v ? 0 : .09; },
    word: function (w) { return file('audio/x' + w.ai + '.mp3', w.c).then(function () { return new Promise(function (r) { setTimeout(r, 180); }); }).then(function () { return file('audio/x' + w.pi + '.mp3', w.p); }); },
    ui: function (k, t) { return file('audio/ui_' + k + '.mp3', t); }, stop: stop, tts: tts,
    cfg: cfg, save: function () { localStorage.setItem('jp-sound', JSON.stringify(cfg)); }
  };
})();
