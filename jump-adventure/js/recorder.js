/* 生字跳跳冒險：收音＋語音辨識（強化版）
 * - 依教室環境音自動調整「有沒有在說話」的門檻，小聲的孩子也收得到
 * - 錄完後自動：去低頻雜音、剪掉前後空白、把音量拉大，再交給 AI 和老師聽
 * - 平板同時錄音＋辨識互搶麥克風時，自動改成只錄音交給雲端 AI
 */
var Voice = (function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var stream = null, ctx = null, analyser = null, current = null, asrOff = false, netFails = 0, mute2 = 0;
  var FATAL = { 'not-allowed': 1, 'service-not-allowed': 1, 'audio-capture': 1, 'language-not-supported': 1, 'network': 1 };
  function pickMime() {
    if (!window.MediaRecorder) return '';
    return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/aac', 'audio/ogg;codecs=opus'].filter(function (m) { return MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m); })[0] || '';
  }
  function prime() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume(); } catch (e) {} }
  function live() { return stream && stream.getAudioTracks().some(function (t) { return t.readyState === 'live' && !t.muted; }); }
  function ensureMic() {
    if (live()) return Promise.resolve(stream);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('這個瀏覽器不能錄音，請改用 Chrome、Edge 或 Safari'));
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    return navigator.mediaDevices.getUserMedia({ audio: { channelCount: { ideal: 1 }, sampleRate: { ideal: 48000 }, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(function (s) {
        stream = s; prime();
        try { analyser = ctx.createAnalyser(); analyser.fftSize = 1024; var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110; ctx.createMediaStreamSource(s).connect(hp); hp.connect(analyser); } catch (e) { analyser = null; }
        return s;
      }, function (e) {
        throw new Error(e && e.name === 'NotAllowedError' ? '麥克風沒有開啟權限。請按網址列旁的鎖頭圖示，把「麥克風」改成「允許」，再重新整理。'
          : e && e.name === 'NotFoundError' ? '找不到麥克風，請確認裝置有麥克風。' : '麥克風無法啟動：' + (e && e.message || e));
      });
  }
  var buf = null;
  function level() {
    if (!analyser) return 0; buf = buf || new Uint8Array(analyser.fftSize); var sum = 0, i, v;
    if (analyser.getFloatTimeDomainData) { var f = level.f = level.f || new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(f); for (i = 0; i < f.length; i++) sum += f[i] * f[i]; return Math.sqrt(sum / f.length); }
    analyser.getByteTimeDomainData(buf); for (i = 0; i < buf.length; i++) { v = (buf[i] - 128) / 128; sum += v * v; } return Math.sqrt(sum / buf.length);
  }
  function blobToB64(blob) { return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1] || ''); }; r.readAsDataURL(blob); }); }

  // ---------- 聲音加強 ----------
  function decode(ab) { prime(); return new Promise(function (ok, no) { var p = ctx.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); }); }
  function to16k(b) { var O = window.OfflineAudioContext || window.webkitOfflineAudioContext, o = new O(1, Math.max(1, Math.ceil(b.duration * 16000)), 16000), s = o.createBufferSource(), h = o.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 95; s.buffer = b; s.connect(h); h.connect(o.destination); s.start(); return o.startRendering(); }
  /** 剪空白＋音量正規化。回傳 { x, gain, voiced } */
  function polish(x) {
    var F = 320, n = Math.floor(x.length / F), e = [], i, j, s; if (n < 5) return null;
    for (i = 0; i < n; i++) { s = 0; for (j = 0; j < F; j++) { var v = x[i * F + j]; s += v * v; } e.push(Math.sqrt(s / F)); }
    var so = e.slice().sort(function (a, b) { return a - b; }), floor = so[Math.floor(n * .15)], top = so[Math.max(0, n - 3)], thr = Math.max(floor * 2, floor + (top - floor) * .1);
    if (top < .0012 || top < floor * 1.8) return { x: x, gain: 1, voiced: 0 };
    var a = -1, z = -1, c = 0; for (i = 0; i < n; i++) if (e[i] > thr) { c++; if (a < 0) a = i; z = i; }
    a = Math.max(0, a - 14) * F; z = Math.min(x.length, (z + 18) * F); // 前後各留約 0.3 秒，避免切到聲母和字尾
    var pk = 0; for (i = a; i < z; i++) pk = Math.max(pk, Math.abs(x[i])); var g = Math.min(40, .89 / (pk || 1)), y = new Float32Array(z - a);
    for (i = 0; i < y.length; i++) y[i] = x[a + i] * g;
    return { x: y, gain: g, voiced: c * 20 };
  }
  function wav(x) {
    var n = x.length, d = new DataView(new ArrayBuffer(44 + n * 2)), S = function (o, t) { for (var i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
    S(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); S(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 16000, true); d.setUint32(28, 32000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); S(36, 'data'); d.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true);
    return new Blob([d.buffer], { type: 'audio/wav' });
  }
  function enhance(blob) {
    return Promise.race([blob.arrayBuffer().then(decode).then(to16k).then(function (b) { var p = polish(b.getChannelData(0)); return p ? { blob: wav(p.x), mime: 'audio/wav', voiced: p.voiced, gain: p.gain } : null; }), new Promise(function (r) { setTimeout(r, 2500); })]).catch(function () { return null; });
  }

  /** opt: { maxSec, onLevel(0~1), onInterim(text)→true 表示已念對, onSpeech() }
   *  回傳 { alternatives, asrError, silent, levelKnown, quiet, peak, durationMs, audio:Promise } */
  function start(opt) {
    opt = opt || {}; if (current) current.stop(true);
    return ensureMic().then(function (s) {
      prime();
      return new Promise(function (resolve) {
        var mime = pickMime(), chunks = [], t0 = performance.now(), alts = [], inter = [], asrError = '', rec, recog = null, done = false, raf = 0, asrOn = false, restarts = 0, early = false;
        var maxMs = (opt.maxSec || 6) * 1000, lv = [], floor = .004, peak = 0, voicedMs = 0, lastV = 0, lastT = t0, heard = false, usedSR = false, aRes, audio = new Promise(function (r) { aRes = r; });
        try { rec = new MediaRecorder(s, Object.assign({ audioBitsPerSecond: 128000 }, mime ? { mimeType: mime } : {})); } catch (e) { rec = new MediaRecorder(s); }
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          var type = rec.mimeType || mime || 'audio/webm', raw = new Blob(chunks, { type: type }), dur = Math.round(performance.now() - t0);
          enhance(raw).then(function (p) { var b = p && p.voiced ? p.blob : raw; return blobToB64(b).then(function (b64) { aRes({ blob: b, b64: b64, mime: p && p.voiced ? p.mime : type, durMs: dur, voiced: p ? p.voiced : null, gain: p ? p.gain : 1 }); }); });
        };
        function lvOk() { return !!(analyser && ctx && ctx.state === 'running'); }
        function finish() {
          if (done) return; done = true; cancelAnimationFrame(raf); clearTimeout(maxT); current = null;
          try { if (recog) recog.abort(); } catch (e) {}
          inter.reverse().slice(0, 3).forEach(function (t) { if (!alts.some(function (a) { return a.text === t; })) alts.push({ text: t, confidence: .5, interim: true }); }); // 中途聽到的也一起參考
          setTimeout(function () { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {} }, early ? 550 : 220);
          var silent = lvOk() ? voicedMs < 90 : false;
          if (usedSR && !alts.length && silent) { if (++mute2 >= 2) asrOff = true; } else if (alts.length) mute2 = 0; // 辨識器搶走麥克風 → 之後只錄音
          resolve({ alternatives: alts, asrError: asrError, early: early, silent: silent, levelKnown: lvOk(), quiet: !silent && peak < .035, peak: Math.round(peak * 1e4) / 1e4, durationMs: Math.round(performance.now() - t0), audio: audio, mime: rec.mimeType || mime });
        }
        current = { stop: function (now) { if (recog && asrOn && !now) { try { recog.stop(); } catch (e) {} setTimeout(finish, 700); } else finish(); } };
        rec.start(200);
        function run() {
          recog = new SR(); asrOn = usedSR = true; recog.lang = 'zh-TW'; recog.interimResults = true; recog.maxAlternatives = 10; recog.continuous = false;
          recog.onresult = function (e) {
            var it = ''; if (done) return;
            for (var i = e.resultIndex; i < e.results.length; i++) { var r = e.results[i]; if (r.isFinal) { for (var k = 0; k < r.length; k++) if (r[k].transcript) alts.push({ text: r[k].transcript, confidence: r[k].confidence || null }); } else it += r[0].transcript; }
            if (it && inter.indexOf(it) < 0) inter.push(it);
            if (alts.length) return finish();
            if (it && opt.onInterim && opt.onInterim(it)) { alts.push({ text: it, confidence: null, interim: true }); early = true; finish(); }
          };
          recog.onerror = function (e) { asrError = e.error || 'error'; if (e.error === 'network') netFails++; if (FATAL[e.error] && (e.error !== 'network' || netFails >= 2)) asrOff = true; };
          recog.onend = function () {
            asrOn = false; if (done) return; if (alts.length) return finish();
            var left = maxMs - (performance.now() - t0);
            if (heard && performance.now() - lastV > 500) return finish(); // 說完了，交給雲端 AI
            if (!FATAL[asrError] && left > 1200 && restarts < 6) { restarts++; try { run(); return; } catch (x) {} }
            if (!lvOk()) setTimeout(function () { if (!done) finish(); }, Math.max(0, left));
          };
          try { recog.start(); } catch (e) { asrError = 'start-failed'; asrOn = false; }
        }
        if (SR && opt.useAsr !== false && !asrOff) run(); else asrError = SR ? 'disabled' : 'unsupported';
        function tick() {
          var v = level(), now = performance.now(), dt = Math.min(60, now - lastT); lastT = now;
          if (now - t0 > 60) { lv.push(v); if (lv.length % 8 === 0) { var so = lv.slice(-240).sort(function (a, b) { return a - b; }); floor = so[Math.floor(so.length * .2)]; } }
          var thr = Math.max(.0045, Math.min(.05, floor * 2.4 + .002));
          if (v > thr) { peak = Math.max(peak, v); voicedMs += dt; lastV = now; if (!heard && voicedMs > 90) { heard = true; if (opt.onSpeech) opt.onSpeech(); } }
          if (opt.onLevel) opt.onLevel(Math.min(1, Math.max(0, (v - floor) / Math.max(.03, floor * 6))));
          if (!asrOn && heard && now - lastV > 900) return finish(); // 沒有即時辨識時，說完停 0.9 秒就結束
          raf = requestAnimationFrame(tick);
        }
        var maxT = setTimeout(function chk() { if (done) return; if (heard && performance.now() - lastV < 350 && performance.now() - t0 < maxMs + 1500) { maxT = setTimeout(chk, 300); return; } if (current) current.stop(); }, maxMs); // 還在說就多等一下
        tick();
      });
    });
  }
  function leave() { if (current) current.stop(true); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; }
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', function () { if (document.hidden) leave(); });
  return { ensureMic: ensureMic, prime: prime, start: start, stop: function () { if (current) current.stop(); }, leave: leave, blobToB64: blobToB64, polish: polish, enhance: enhance, wav: wav,
    isRecording: function () { return !!current; }, asrAvailable: function () { return !!SR && !asrOff; } };
})();
