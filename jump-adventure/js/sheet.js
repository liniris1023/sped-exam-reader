/* 描寫學習單（學生端、老師端共用）：每個字一列＝語詞圖＋大字示範＋描寫格＋自己寫 */
var Sheet = (function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mark(w) { return esc(w.ip || w.p).split(w.c).join('<em>' + w.c + '</em>'); }
  function cell(ch, cls) { return '<div class="sc ' + (cls || '') + '">' + (ch ? '<span>' + ch + '</span>' : '') + '</div>'; }
  /** groups:[{name,grade,items:[word]}]  o:{size,trace,blank,phrase,zy} */
  function html(groups, o) {
    o = Object.assign({ size: 2, trace: 3, phrase: true, zy: false }, o || {});
    var right = 13.9, n = Math.floor((right + .001) / o.size), trace = Math.min(o.trace, n - 1);
    var min = Math.max(4.35, o.size * (o.phrase ? 2 : 1) + (o.phrase ? .75 : .35)), per = Math.max(1, Math.floor(25.6 / (min + .2))), rowH = Math.floor((25.6 / per - .2) * 100) / 100;
    var out = '', d = new Date(), date = (d.getMonth() + 1) + '月' + d.getDate() + '日';
    groups.forEach(function (g) {
      for (var p = 0; p < g.items.length; p += per) {
        var pg = Math.floor(p / per) + 1, tot = Math.ceil(g.items.length / per);
        out += '<section class="sp" style="--s:' + o.size + 'cm;--rh:' + rowH + 'cm"><header><b>生字描寫學習單</b><span>姓名：<u>' + (esc(g.name) || '　　　　') + '</u></span><span>日期：' + date + '</span><span class="pg">' + pg + '／' + tot + '</span></header>' +
          '<p class="tip">① 看圖念一念　② 描一描灰色的字　③ 自己寫一寫</p>';
        g.items.slice(p, p + per).forEach(function (w) {
          var ph = w.ip || w.p, L = Array.from(ph), line = '', line2 = '';
          for (var i = 0; i < n; i++) line += i < trace ? cell(w.c, 'tr') : cell('');
          if (o.phrase) { var k = 0, t = 0; while (k + L.length <= n && t < 3) { for (var j = 0; j < L.length; j++) line2 += cell(t === 0 ? L[j] : '', 'tr'); k += L.length; t++; if (k + L.length + .3 <= n && t < 3) line2 += '<i class="gap"></i>'; } }
          out += '<div class="sr"><div class="pic">' + (w.im ? '<img src="' + w.im + '" alt="">' : '') + '<div class="ph">' + mark(w) + '</div></div>' +
            '<div class="big">' + cell(w.c, 'md') + (o.zy ? '<small>' + esc(w.z) + '</small>' : '') + '</div>' +
            '<div class="wr"><div class="ln">' + line + '</div>' + (o.phrase ? '<div class="ln">' + line2 + '</div>' : '') + '</div></div>';
        });
        out += '</section>';
      }
    });
    return out;
  }
  function print(groups, o) {
    var box = document.getElementById('printArea') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'printArea' }));
    box.innerHTML = html(groups, o);
    var im = [].slice.call(box.querySelectorAll('img'));
    var t = new Promise(function (r) { setTimeout(r, 6000); });
    return Promise.race([t, Promise.all(im.map(function (i) { return i.complete ? 1 : new Promise(function (r) { i.onload = i.onerror = r; }); }).concat(document.fonts ? [document.fonts.load('40px Iansui', '生')] : []))])
      .then(function () { window.print(); });
  }
  return { html: html, print: print, mark: mark, esc: esc };
})();
