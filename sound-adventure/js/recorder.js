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
          if (ctx.state !== 'running') ctx.resume();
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

  // 必須在按鈕點擊的當下呼叫：解鎖音訊環境（iPad/手機若在非點擊時建立會被暫停，音量偵測就永遠是 0）
  function prime() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state !== 'running') ctx.resume();
    } catch (e) {}
  }
  var FATAL = { 'not-allowed': 1, 'service-not-allowed': 1, 'audio-capture': 1, 'language-not-supported': 1, 'network': 1 };
  var netFails = 0;
  /**
   * 開始一次唸讀。先回傳判定用資料（不等音檔）：{ alternatives, asrError, early, silent, peak, durationMs, audio:Promise, mime }
   * opt: { maxSec, onLevel(v), onInterim(text) → true 表示已唸對可提前結束, useAsr }
   */
  function start(opt) {
    opt = opt || {};
    if (current) current.stop();
    return ensureMic().then(function (s) {
      if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return new Promise(function (resolve) {
        var mime = pickMime(), chunks = [], t0 = performance.now(), alts = [], asrError = '', peak = 0, voiced = 0, lastInterim = '';
        var rec = null, recog = null, done = false, raf = 0, silenceSince = 0, heard = false, early = false, maxT = 0, asrOn = false, restarts = 0;
        var maxMs = (opt.maxSec || 6) * 1000;
        var audioResolve; var audio = new Promise(function (r) { audioResolve = r; });
        try { rec = mime ? new MediaRecorder(s, { mimeType: mime, audioBitsPerSecond: 64000 }) : new MediaRecorder(s); }
        catch (e) { rec = new MediaRecorder(s); }
        rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        rec.onstop = function () {
          var type = (rec.mimeType || mime || 'audio/webm');
          var blob = new Blob(chunks, { type: type });
          var durMs = Math.round(performance.now() - t0);
          blobToB64(blob).then(function (b64) { audioResolve({ blob: blob, b64: b64, mime: type, durMs: durMs }); });
        };
        function levelOk() { return !!(analyser && ctx && ctx.state === 'running'); }
        function finish() {
          if (done) return; done = true; cancelAnimationFrame(raf); clearTimeout(maxT);
          try { if (recog) recog.abort(); } catch (e) {}
          // 辨識器沒給最終結果時，保留最後的即時結果
          if (!alts.length && lastInterim) alts.push({ text: lastInterim, confidence: 0.5, interim: true });
          // 唸對提前結束時多錄 0.6 秒，避免截掉字尾
          setTimeout(function () { try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {} }, early ? 600 : 150);
          current = null;
          var lv = levelOk();
          resolve({ alternatives: alts, asrError: asrError, early: early,
            silent: lv ? (peak < 0.012 || voiced < 3) : false, levelKnown: lv,
            peak: Math.round(peak * 1000) / 1000, durationMs: Math.round(performance.now() - t0), audio: audio,
            mime: rec.mimeType || mime || 'audio/webm' });
        }
        current = { stop: function () {
          if (recog && asrOn) { try { recog.stop(); } catch (e) {} setTimeout(finish, 700); } else finish();
        } };
        rec.start(200);
        function startRecog() {
          recog = new SR(); asrOn = true;
          recog.lang = 'zh-TW'; recog.interimResults = true; recog.maxAlternatives = 5; recog.continuous = false;
          recog.onresult = function (e) {
            var interim = '';
            for (var i = e.resultIndex; i < e.results.length; i++) {
              var r = e.results[i];
              if (r.isFinal) { for (var k = 0; k < r.length; k++) if (r[k].transcript) alts.push({ text: r[k].transcript, confidence: r[k].confidence || null }); }
              else interim += r[0].transcript;
            }
            if (done) return;
            if (interim) lastInterim = interim;
            if (alts.length) { finish(); return; } // 一有最終結果就立刻判定
            if (interim && opt.onInterim && opt.onInterim(interim)) { // 即時結果已唸對 → 立刻結束
              alts.push({ text: interim, confidence: null, interim: true }); early = true; finish();
            }
          };
          recog.onerror = function (e) {
            asrError = e.error || 'error';
            if (e.error === 'network') netFails++;
            if (FATAL[e.error] && (e.error !== 'network' || netFails >= 2)) asrDisabled = true;
          };
          recog.onend = function () {
            asrOn = false;
            if (done) return;
            if (alts.length) { finish(); return; }
            var left = maxMs - (performance.now() - t0);
            // 小朋友常常停頓才開口：辨識器先結束了就重新開始聽，直到時間到
            // 已經說完（有聲音且安靜一陣子）就不再等，直接交給後臺 AI 辨識
            var spokeAndStopped = levelOk() && heard && silenceSince && performance.now() - silenceSince > 400;
            if (spokeAndStopped) { finish(); return; }
            if (!FATAL[asrError] && left > 1200 && restarts < 6) { restarts++; try { startRecog(); return; } catch (x) {} }
            // 辨識器不能用：改靠音量判斷，說完 0.8 秒後結束（交給後臺辨識）
            if (!levelOk()) { if (heard || left < 300) finish(); else setTimeout(function () { if (!done) finish(); }, Math.max(0, left)); }
          };
          try { recog.start(); } catch (e) { asrError = 'start-failed'; asrOn = false; }
        }
        var useAsr = SR && opt.useAsr !== false && !asrDisabled;
        if (useAsr) startRecog(); else if (!SR) asrError = 'unsupported'; else if (asrDisabled) asrError = asrError || 'disabled';
        function tick() {
          var v = level(); peak = Math.max(peak, v);
          if (v > 0.03) { voiced++; heard = true; silenceSince = 0; } else if (heard && !silenceSince) silenceSince = performance.now();
          if (opt.onLevel) opt.onLevel(v);
          // 沒有辨識器在聽時，用音量判斷「說完了」
          if (!asrOn && heard && silenceSince && performance.now() - silenceSince > 800) { finish(); return; }
          raf = requestAnimationFrame(tick);
        }
        tick();
        maxT = setTimeout(function () { current && current.stop(); }, maxMs);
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
  return { support: support, ensureMic: ensureMic, prime: prime, start: start, stop: stop, leave: leave, blobToB64: blobToB64,
    isRecording: function () { return !!current; }, asrAvailable: function () { return !!SR && !asrDisabled; } };
})();
