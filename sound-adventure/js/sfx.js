/* 生字冒險谷：音效（Web Audio 即時合成，無版權素材）與示範語音 */
var Sound = (function () {
  var ctx = null, master = null, enabled = true, voiceOn = true, muted = false, sfxVol = 0.5;
  var player = new Audio(); player.preload = 'auto';
  try { var s = JSON.parse(localStorage.getItem('sv-sound') || '{}'); if (s.sfx === false) enabled = false; if (s.voice === false) voiceOn = false; if (s.vol != null) sfxVol = s.vol; } catch (e) {}
  function save() { localStorage.setItem('sv-sound', JSON.stringify({ sfx: enabled, voice: voiceOn, vol: sfxVol, bgm: bgmOn })); }
  function ac() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.connect(ctx.destination); }
    master.gain.value = muted || !enabled ? 0 : sfxVol;
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(f, t, d, type, vol, slide) {
    var c = ac(), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, c.currentTime + t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, c.currentTime + t + d);
    g.gain.setValueAtTime(0.0001, c.currentTime + t); g.gain.exponentialRampToValueAtTime(vol || 0.3, c.currentTime + t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t + d);
    o.connect(g); g.connect(master); o.start(c.currentTime + t); o.stop(c.currentTime + t + d + 0.05);
  }
  function noise(t, d, vol, hp) {
    var c = ac(), b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), x = b.getChannelData(0);
    for (var i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length);
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = 'highpass'; f.frequency.value = hp || 800; g.gain.value = vol || 0.2;
    s.buffer = b; s.connect(f); f.connect(g); g.connect(master); s.start(c.currentTime + t);
  }
  var FX = {
    coin: function () { tone(988, 0, .08, 'square', .15); tone(1319, .07, .25, 'square', .15); },
    jump: function () { tone(300, 0, .25, 'square', .12, 700); },
    magic: function () { tone(500, 0, .35, 'sawtooth', .1, 1400); noise(0, .3, .12, 2000); },
    fire: function () { noise(0, .6, .3, 300); tone(200, 0, .5, 'sawtooth', .12, 80); },
    thunder: function () { noise(0, .9, .4, 100); tone(90, 0, .8, 'square', .15, 40); },
    hit: function () { tone(160, 0, .15, 'square', .2, 60); noise(0, .12, .2, 600); },
    chest: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * .09, .3, 'triangle', .2); }); },
    win: function () { [523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone(f, i * .14, .3, 'triangle', .22); }); },
    gentle: function () { tone(440, 0, .25, 'sine', .15); tone(523, .18, .35, 'sine', .15); },
    tap: function () { tone(660, 0, .06, 'sine', .12); },
    start: function () { tone(880, 0, .12, 'sine', .2); },
    stop: function () { tone(660, 0, .12, 'sine', .2); }
  };
  // 背景音樂：即時合成的輕快小旋律（無版權素材），錄音時跟著靜音
  var bgmOn = true, bgmTimer = 0, bgmGain = null, bgmStep = 0;
  try { var b0 = JSON.parse(localStorage.getItem('sv-sound') || '{}'); if (b0.bgm === false) bgmOn = false; } catch (e) {}
  var MEL = [523, 659, 784, 659, 587, 698, 880, 698, 523, 659, 784, 1047, 988, 784, 659, 587];
  var BASS = [131, 131, 175, 175, 147, 147, 196, 196];
  function bgmTick() {
    var c = ac(); if (!bgmGain) { bgmGain = c.createGain(); bgmGain.gain.value = 0.07; bgmGain.connect(master); }
    var t = c.currentTime + 0.05, f = MEL[bgmStep % MEL.length];
    [[f, 0.22, 'triangle', 0.5], [BASS[Math.floor(bgmStep / 2) % BASS.length], 0.4, 'sine', 0.7]].forEach(function (n, i) {
      if (i === 1 && bgmStep % 2) return;
      var o = c.createOscillator(), g = c.createGain(); o.type = n[2]; o.frequency.value = n[0];
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(n[3], t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1]);
      o.connect(g); g.connect(bgmGain); o.start(t); o.stop(t + n[1] + 0.05);
    });
    bgmStep++;
  }
  function bgm(on) {
    clearInterval(bgmTimer); bgmTimer = 0;
    if (on && bgmOn && enabled) bgmTimer = setInterval(function () { if (!muted && !busy) bgmTick(); }, 260);
  }
  function play(name) { if (!enabled || muted) return; try { FX[name] && FX[name](); } catch (e) {} }
  function mute(v) { muted = v; if (master) master.gain.value = v || !enabled ? 0 : sfxVol; if (v) stopVoice(); }

  // 示範語音：優先使用預先產生的曉臻 mp3，沒有才用裝置內建的中文語音
  var busy = false, synthUtter = null;
  function stopVoice() { try { player.pause(); player.currentTime = 0; } catch (e) {} if (window.speechSynthesis) speechSynthesis.cancel(); busy = false; }
  function speakFile(src, rate) {
    return new Promise(function (res) {
      stopVoice(); busy = true; player.src = src; player.playbackRate = rate || 1;
      player.onended = player.onerror = function () { busy = false; res(); };
      var p = player.play(); if (p && p.catch) p.catch(function () { busy = false; res(); });
    });
  }
  function speakText(text, rate) {
    return new Promise(function (res) {
      if (!window.speechSynthesis) return res();
      stopVoice(); busy = true;
      var u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; u.rate = rate || 0.75;
      var v = speechSynthesis.getVoices().filter(function (x) { return /zh[-_]TW/i.test(x.lang); })[0]; if (v) u.voice = v;
      u.onend = u.onerror = function () { busy = false; res(); };
      synthUtter = u; speechSynthesis.speak(u);
    });
  }
  /** 唸生字：phrase=true 時唸「語詞的某」 */
  function word(ch, phrase, rate) {
    if (muted) return Promise.resolve();
    var idx = window.AUDIO_INDEX || {};
    if (phrase && phrase !== true && idx['p/' + phrase]) return speakFile('audio/phrases/' + encodeURIComponent(phrase) + '.mp3', rate);
    var key = phrase ? ch + '_p' : ch;
    if (idx[key]) return speakFile('audio/words/' + encodeURIComponent(key) + '.mp3', rate);
    return speakText(phrase && phrase !== true ? phrase + '的' + ch : ch, (rate || 1) * 0.7);
  }
  function ui(key, fallback) {
    if (!voiceOn || muted) return Promise.resolve();
    var idx = window.AUDIO_INDEX || {};
    if (idx['ui/' + key]) return speakFile('audio/ui/' + key + '.mp3');
    return fallback ? speakText(fallback, 0.9) : Promise.resolve();
  }
  return { play: play, mute: mute, bgm: bgm, get bgmOn() { return bgmOn; }, set bgmOn(v) { bgmOn = v; save(); bgm(v); }, word: word, ui: ui, stopVoice: stopVoice, isBusy: function () { return busy; },
    unlock: function () { ac(); }, get enabled() { return enabled; }, set enabled(v) { enabled = v; save(); },
    get voiceOn() { return voiceOn; }, set voiceOn(v) { voiceOn = v; save(); } };
})();
