/* 音近判斷：AI 聽單一個字時常把音近的字弄混（鷹→音、愈→月、績→七），這些不該算孩子念錯。
 * 只放寬「一個地方」：聲母相近、或韻母相近、或只有聲調不同；聲母韻母都不同仍算念錯。 */
var Near = (function () {
  var INI = 'ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ';
  var CI = ['ㄅㄆ', 'ㄉㄊ', 'ㄍㄎ', 'ㄐㄑ', 'ㄓㄔ', 'ㄗㄘ', 'ㄓㄗ', 'ㄔㄘ', 'ㄕㄙ', 'ㄋㄌ', 'ㄌㄖ', 'ㄈㄏ', 'ㄗㄔ', 'ㄓㄘ'];
  var CF = ['ㄣ/ㄥ', 'ㄧㄣ/ㄧㄥ', 'ㄨㄣ/ㄨㄥ', 'ㄢ/ㄤ', 'ㄧㄢ/ㄧㄤ', 'ㄨㄢ/ㄨㄤ', 'ㄩㄣ/ㄩㄥ', 'ㄩ/ㄩㄝ', 'ㄧ/ㄧㄝ', 'ㄡ/ㄛ', 'ㄣ/ㄢ', 'ㄨㄛ/ㄡ', 'ㄜ/ㄦ', 'ㄟ/ㄝ', 'ㄨㄛ/ㄛ', 'ㄩ/ㄧ', 'ㄩㄢ/ㄧㄢ'];
  function part(z) { var b = Judge.splitTone(z).base, i = INI.indexOf(b.charAt(0)) >= 0 && b ? b.charAt(0) : ''; return [i, b.slice(i.length)]; }
  function two(a, b) {
    var x = part(a), y = part(b); if (!x.join('') || !y.join('')) return false;
    if (x[0] === y[0] && x[1] === y[1]) return true;
    if (x[1] === y[1]) return CI.some(function (p) { return p.indexOf(x[0]) >= 0 && p.indexOf(y[0]) >= 0 && x[0] && y[0]; });
    if (x[0] === y[0]) return CF.some(function (p) { var q = p.split('/'); return (q[0] === x[1] && q[1] === y[1]) || (q[1] === x[1] && q[0] === y[1]); });
    return false;
  }
  function han(t) { return Array.from(String(t || '')).filter(function (c) { return /[一-鿿]/.test(c); }); }
  /** w：題目；alts：聽到的文字；z：AI 直接回報的注音。語詞模式時其他字也要音近 */
  function hit(w, alts, z, phrase) {
    var P = Array.from(w.p), at = P.indexOf(w.c), ok = function (h) { return w.a.some(function (a) { return two(a, h); }); };
    if (z && !phrase && ok(z)) return z;
    for (var i = 0; i < alts.length; i++) {
      var t = han(alts[i].text), r = function (c) { return Judge.readings(c)[0] || ''; };
      if (phrase) { if (t.length !== P.length || !ok(r(t[at]))) continue; if (P.every(function (c, k) { return k === at || c === t[k] || two(r(c), r(t[k])); })) return alts[i].text; }
      else if (t.length && t.length <= 2) { if (t.length === 1 ? ok(r(t[0])) : t[0] === t[1] && ok(r(t[0]))) return alts[i].text; }
    }
    return '';
  }
  return { two: two, hit: hit };
})();
if (typeof module !== 'undefined') module.exports = Near;
