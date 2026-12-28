/* 生字冒險谷：讀音判定核心（瀏覽器與 Apps Script 後臺共用同一份程式）
 * 判斷以「讀音」為核心：
 *   1. 辨識文字含目標字                → correct（AI 判定正確）
 *   2. 辨識文字中有字的讀音＝指定讀音    → homophone（AI 判定同音正確）
 *   3. 聲母韻母相同、只有聲調不同        → uncertain（AI 無法確認，交老師覆核；嚴格模式判錯）
 *   4. 有辨識文字但讀音都不符            → wrong（AI 判定錯誤）
 *   5. 沒有辨識文字                      → no_speech（未收到有效語音）
 * 注意：瀏覽器語音辨識回傳的是「文字」，聲調是由文字反推，並非直接量測音訊聲調。
 */
var Judge = (function () {
  var TONES = { 'ˊ': 2, 'ˇ': 3, 'ˋ': 4, '˙': 5 };
  function dict() {
    if (typeof ZHUYIN_DICT !== 'undefined') return ZHUYIN_DICT;
    if (typeof window !== 'undefined' && window.ZHUYIN_DICT) return window.ZHUYIN_DICT;
    return {};
  }
  function splitTone(z) {
    z = String(z || '').trim();
    var tone = 1, base = '';
    for (var i = 0; i < z.length; i++) {
      var ch = z.charAt(i);
      if (TONES[ch]) tone = TONES[ch]; else if (ch !== ' ') base += ch;
    }
    return { base: base, tone: tone };
  }
  function normZ(z) { var s = splitTone(z); return s.base + s.tone; }
  function readings(ch) { return dict()[ch] || []; }
  function isHan(ch) { return /[㐀-鿿豈-﫿]/.test(ch); }
  function hanOnly(text) {
    var out = [];
    String(text || '').split('').forEach(function (c) { if (isHan(c)) out.push(c); });
    return out;
  }
  /** 直接輸入生字：拆字、去空白標點、處理重複 */
  function splitInput(text, keepDuplicates) {
    var chars = hanOnly(text), seen = {}, out = [];
    chars.forEach(function (c) { if (keepDuplicates || !seen[c]) { seen[c] = 1; out.push(c); } });
    return out;
  }
  function suggest(ch) {
    var r = readings(ch);
    return { char: ch, zhuyin: r[0] || '', all: r, polyphone: r.length > 1 };
  }
  /**
   * @param {string} target 目標字
   * @param {string[]} accepted 老師確認的可接受讀音（注音）
   * @param {{text:string,confidence:number}[]} alts 辨識候選
   * @param {{strictness?:'lenient'|'normal'|'strict', heardZhuyin?:string}} opt
   */
  /** 語詞比對：在辨識文字中找和語詞等長的片段，逐字比讀音（目標字要聲調完全相同，其他字只比聲母韻母，容許一字辨識誤差） */
  function phraseMatch(target, phrase, acc, accBase, alt, idx) {
    var p = hanOnly(phrase), t = hanOnly(alt.text), ti = p.indexOf(target), best = null;
    if (p.length < 2 || ti < 0 || t.length < p.length) return null;
    if (t.join('').indexOf(p.join('')) >= 0) return { rank: 0.5 + idx * 0.01, result: 'correct', ch: target, z: readings(target)[0] || '' };
    for (var s = 0; s + p.length <= t.length; s++) {
      var tc = t[s + ti], tz = tc === target ? acc[0] : normZ(readings(tc)[0] || ''), tExact = tc === target || acc.indexOf(tz) >= 0;
      var tBase = accBase.indexOf(tz.slice(0, -1)) >= 0, others = 0, need = p.length - 1;
      for (var k = 0; k < p.length; k++) {
        if (k === ti) continue;
        var a = t[s + k], b = p[k];
        if (a === b || normZ(readings(a)[0] || 'x').slice(0, -1) === normZ(readings(b)[0] || 'y').slice(0, -1)) others++;
      }
      var okOthers = need <= 1 ? others >= need : others >= need - 1;
      if (!okOthers) continue;
      var c = tExact ? { rank: (tc === target ? 1 : 2) + idx * 0.01, result: tc === target ? 'correct' : 'homophone', ch: tc, z: tz }
        : tBase ? { rank: 4 + idx * 0.01, result: 'tone', ch: tc, z: tz } : null;
      if (c && (!best || c.rank < best.rank)) best = c;
    }
    return best;
  }
  /**
   * @param {string} target 目標字
   * @param {string[]} accepted 老師確認的可接受讀音（注音）
   * @param {{text:string,confidence:number}[]} alts 辨識候選
   * @param {{strictness?:'lenient'|'normal'|'strict', heardZhuyin?:string, phrase?:string}} opt
   */
  function judge(target, accepted, alts, opt) {
    opt = opt || {};
    var acc = (accepted && accepted.length ? accepted : readings(target).slice(0, 1)).map(normZ);
    var accBase = acc.map(function (z) { return z.slice(0, -1); });
    var longLimit = Math.max(4, hanOnly(opt.phrase || '').length + 4); // 唸「語詞的某」等說法不算太長
    alts = (alts || []).filter(function (a) { return a && String(a.text || '').trim(); });
    var best = { result: alts.length ? 'wrong' : 'no_speech', text: alts[0] ? alts[0].text : '',
      matchedChar: '', matchedZhuyin: '', confidence: alts[0] ? alts[0].confidence : null, rank: 9 };
    function consider(rank, result, a, ch, z) {
      if (rank < best.rank) best = { result: result, text: a.text, matchedChar: ch, matchedZhuyin: z,
        confidence: a.confidence, rank: rank };
    }
    alts.forEach(function (a, idx) {
      if (opt.phrase) {
        var pm = phraseMatch(target, opt.phrase, acc, accBase, a, idx);
        if (pm) consider(pm.rank, pm.result === 'tone' ? (opt.strictness === 'strict' ? 'wrong' : 'uncertain') : pm.result, a, pm.ch, pm.z);
      }
      var chars = hanOnly(a.text);
      var tooLong = chars.length > longLimit;
      chars.forEach(function (c) {
        if (c === target) { consider(tooLong ? 3 : 1 + idx * 0.01, tooLong ? 'uncertain' : 'correct', a, c, readings(c)[0] || ''); return; }
        // 辨識出的其他字只採用其主要讀音，避免罕用破音造成誤判
        readings(c).slice(0, 1).forEach(function (z) {
          var n = normZ(z);
          if (acc.indexOf(n) >= 0) consider(tooLong ? 3.5 : 2 + idx * 0.01, tooLong ? 'uncertain' : 'homophone', a, c, z);
          else if (accBase.indexOf(n.slice(0, -1)) >= 0) consider(4 + idx * 0.01, opt.strictness === 'strict' ? 'wrong' : 'uncertain', a, c, z);
        });
      });
    });
    // 後臺音訊模型直接回報聽到的注音（Gemini），可作為聲調輔助依據
    if (opt.heardZhuyin) {
      var h = normZ(opt.heardZhuyin);
      if (acc.indexOf(h) >= 0 && best.rank > 2) best = { result: 'homophone', text: best.text || opt.heardZhuyin,
        matchedChar: '', matchedZhuyin: opt.heardZhuyin, confidence: best.confidence, rank: 2 };
      else if (accBase.indexOf(h.slice(0, -1)) >= 0 && best.rank > 4)
        best = { result: opt.strictness === 'strict' ? 'wrong' : 'uncertain', text: best.text, matchedChar: '',
          matchedZhuyin: opt.heardZhuyin, confidence: best.confidence, rank: 4 };
    }
    // 寬鬆模式：辨識結果完全不相關、但信心很低時，不直接判錯，改為待確認
    if (best.result === 'wrong' && opt.strictness === 'lenient' && best.confidence != null && best.confidence < 0.35)
      best.result = 'uncertain';
    delete best.rank;
    return best;
  }
  var LABEL = { correct: 'AI 判定正確', homophone: 'AI 判定同音正確', wrong: 'AI 判定錯誤',
    uncertain: 'AI 無法確認', no_speech: '未收到有效語音', noise: '環境噪音或收音異常', pending: '等待老師覆核',
    acceptable: '構音可接受', retry: '需再練習', unsure: '老師無法確認' };
  function isCorrect(r) { return r === 'correct' || r === 'homophone' || r === 'acceptable'; }
  return { judge: judge, splitInput: splitInput, suggest: suggest, readings: readings, normZ: normZ,
    splitTone: splitTone, LABEL: LABEL, isCorrect: isCorrect };
})();
if (typeof module !== 'undefined') module.exports = Judge;
