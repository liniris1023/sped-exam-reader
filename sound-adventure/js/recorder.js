/* 生字冒險谷：錄音＋語音辨識
 * 每次唸讀＝一次 MediaRecorder 錄音（獨立音檔）＋同時進行的瀏覽器語音辨識（zh-TW）。
 * 只在 start() 到結束之間收音；leave() 會關閉麥克風。
 */
var Voice = (function () {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var stream = null, ctx = null, analyser = null, current = null;
  var asrDisabled = false; // 某些手機同時錄音＋辨識會衝突，失敗一次後自動改用「只錄音」

  function pickMime() {
    if (!window.MediaRecorder) return '';
    var list = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/aac', 'audio/ogg;codecs=opus'];
    for (var i = 0; i < list.length; i++) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(list[i])) return list[i];
    return '';
  }
  function support() {
    return { mic: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia), recorder: !!window.MediaRecorder,
      asr: !!SR, secure: window.isSecureContext !== false, mime: pickMime() };
  }
  function ensureMic() {
    if (stream && stream.getTracks().some(function (t) { return t.readyState === 'live'; })) return Promise.resolve(stream);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('這個瀏覽器不能錄音，請改用 Chrome、Edge 或 Safari'));
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(function (s) {
        stream = s;
        try {
          ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
          analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
          ctx.createMediaStreamSource(s).connect(analyser);
        } catch (e) { analyser = null; }
        return s;
      }, function (e) {
        var m = e && e.name === 'NotAllowedError' ? '麥克風沒有開啟權限。請按網址列旁的鎖頭圖示，把「麥克風」改成「允許」，再重新整理。'
          : e && e.name === 'NotFoundError' ? '找不到麥克風，請確認裝置有麥克風。' : '麥克風無法啟動：' + (e && e.message || e);
        throw new Error(m);
      });
  }
  function level() {
    if (!analyser) return 0;
    var a = new Uint8Array(analyser.fftSize); analyser.getByteTimeDomainData(a);
    var sum = 0; for (var i = 0; i < a.length; i++) { var v = (a[i] - 128) / 128; sum += v * v; }
    return Math.sqrt(sum / a.length);
  }
  function blobToB64(blob) {
    return new Promise(function (res) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1] || ''); }; r.readAsDataURL(blob); });
  }

  /**
   * 開始一次唸讀。回傳 Promise：{ blob, b64, mime, durationMs, alternatives, asrError, silent, peak }
   * opt: { maxSec, onLevel(v), onInterim(text), useAsr }
   */
  function start(opt) {
    opt = opt || {};
    if (current) current.stop();
    return ensureMic().then(function (s) {
      if (ctx && ctx.state === 'suspended') ctx.resume();
      return new Promise(function (resolve) {
        var mime = pickMime(), chunks = [], t0 = performance.now(), alts = [], asrError = '', peak = 0, voiced = 0;
        var rec = null, recog = null, done = false, raf = 0, silenceSince = 0, heard = false;
        try { rec = mime ? new MediaRecorder(s, { mimeType: mime, audioBitsPerSecond: 48000 }) : new MediaRecorder(s); }
        catch (e) { rec = new MediaRecorder(s); }
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          var type = (rec.mimeType || mime || 'audio/webm');
          var blob = new Blob(chunks, { type: type });
          blobToB64(blob).then(function (b64) {
            resolve({ blob: blob, b64: b64, mime: type, durationMs: Math.round(performance.now() - t0), alternatives: alts,
              asrError: asrError, silent: peak < 0.02 || voiced < 3, peak: Math.round(peak * 1000) / 1000 });
          });
        };
        function finish() {
          if (done) return; done = true; cancelAnimationFrame(raf); clearTimeout(maxT);
          try { if (recog) recog.abort(); } catch (e) {}
          setTimeout(function () { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {} }, 250);
          current = null;
        }
        current = { stop: function () {
          // 手動停止：先讓辨識送出最後結果
          if (recog) { try { recog.stop(); } catch (e) {} setTimeout(finish, 900); } else finish();
        } };
        rec.start(200);
        var useAsr = SR && opt.useAsr !== false && !asrDisabled;
        if (useAsr) {
          recog = new SR();
          recog.lang = 'zh-TW'; recog.interimResults = true; recog.maxAlternatives = 5; recog.continuous = false;
          recog.onresult = function (e) {
            var interim = '';
            for (var i = e.resultIndex; i < e.results.length; i++) {
              var r = e.results[i];
              if (r.isFinal) { for (var k = 0; k < r.length; k++) alts.push({ text: r[k].transcript, confidence: r[k].confidence || null }); }
              else interim += r[0].transcript;
            }
            if (interim && opt.onInterim) opt.onInterim(interim);
          };
          recog.onerror = function (e) {
            asrError = e.error || 'error';
            if (e.error === 'audio-capture' || e.error === 'service-not-allowed') asrDisabled = true;
          };
          recog.onend = function () { setTimeout(finish, 150); };
          try { recog.start(); } catch (e) { asrError = 'start-failed'; recog = null; }
        } else if (!SR) asrError = 'unsupported';
        // 音量偵測：顯示收音動畫；沒有瀏覽器辨識時，用「說完後安靜 1.2 秒」自動停止
        function tick() {
          var v = level(); peak = Math.max(peak, v);
          if (v > 0.035) { voiced++; heard = true; silenceSince = 0; } else if (heard && !silenceSince) silenceSince = performance.now();
          if (opt.onLevel) opt.onLevel(v);
          if (!recog && heard && silenceSince && performance.now() - silenceSince > 1200) { finish(); return; }
          raf = requestAnimationFrame(tick);
        }
        tick();
        var maxT = setTimeout(function () { current && current.stop(); }, (opt.maxSec || 6) * 1000);
      });
    });
  }
  function stop() { if (current) current.stop(); }
  function leave() {
    if (current) current.stop();
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    stream = null;
  }
  window.addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', function () { if (document.hidden) leave(); });
  return { support: support, ensureMic: ensureMic, start: start, stop: stop, leave: leave, blobToB64: blobToB64,
    isRecording: function () { return !!current; }, asrAvailable: function () { return !!SR && !asrDisabled; } };
})();
