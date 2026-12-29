/* 生字判斷 — 不管筆順和筆畫方向，但每個部件、每一筆都要在對的位置 */
(function (root) {
  'use strict';
  const STEP = .025, HALF = Math.PI;
  const angDiff = (a, b) => { let d = Math.abs(a - b) % HALF; return d > HALF / 2 ? HALF - d : d; };
  /* 把筆畫切成等距的點，每點記方向（不分頭尾）與所屬筆畫 */
  function sample(strokes) {
    const out = [];
    strokes.forEach((s, si) => {
      const L = [0]; for (let i = 1; i < s.length; i++) L.push(L[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
      const len = L[L.length - 1], n = Math.max(2, Math.round(len / STEP) + 1), pts = [];
      let j = 0;
      for (let k = 0; k < n; k++) {
        const t = len * k / (n - 1); while (j < s.length - 2 && L[j + 1] < t) j++;
        const d = L[j + 1] - L[j] || 1, r = Math.min(1, Math.max(0, (t - L[j]) / d)), b = s[j + 1] || s[j];
        pts.push([s[j][0] + (b[0] - s[j][0]) * r, s[j][1] + (b[1] - s[j][1]) * r]);
      }
      pts.forEach((p, k) => { const a = pts[Math.max(0, k - 2)], b = pts[Math.min(n - 1, k + 2)]; out.push({ x: p[0], y: p[1], a: Math.atan2(b[1] - a[1], b[0] - a[0]), s: si, dot: len < .07 }); });
    });
    return out;
  }
  const box = P => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; P.forEach(p => { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }); return { x: a, y: b, w: c - a, h: d - b }; };
  /* 學生的字縮放到跟標準字一樣大（允許偏胖偏瘦，但有限度） */
  function fit(strokes, B) {
    const b = box([].concat(...strokes)), S = Math.max(B.w, B.h), m = Math.max(b.w, b.h, 1e-6);
    let sx = b.w > m * .2 && B.w > S * .2 ? B.w / b.w : S / m, sy = b.h > m * .2 && B.h > S * .2 ? B.h / b.h : S / m;
    const R = 1.7; if (sx / sy > R) sx = sy * R; if (sy / sx > R) sy = sx * R;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, X = B.x + B.w / 2, Y = B.y + B.h / 2;
    return strokes.map(s => s.map(p => [(p[0] - cx) * sx + X, (p[1] - cy) * sy + Y]));
  }
  const cost = (p, q) => { const dx = p.x - q.x, dy = p.y - q.y, s = p.dot || q.dot ? 0 : Math.sin(angDiff(p.a, q.a)); return dx * dx + dy * dy + .0144 * s * s; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* 每個點找最近的墨水，算出一組「縮放＋平移」 */
  function solve(T, U, r, smin, smax, tmax) {
    const pr = []; T.forEach(p => { let b = r * r, q = null; for (const u of U) { const c = cost(p, u); if (c < b) { b = c; q = u; } } if (q) pr.push([p, q]); });
    if (pr.length < Math.max(3, T.length * .3)) return;
    const mean = f => pr.reduce((a, x) => a + f(x), 0) / pr.length;
    const cx = mean(x => x[0].x), cy = mean(x => x[0].y), qx = mean(x => x[1].x), qy = mean(x => x[1].y);
    const reg = pr.length * .004;
    const sc = (k, c, q) => { let a = reg, b = reg; pr.forEach(x => { a += (x[0][k] - c) * (x[1][k] - q); b += (x[0][k] - c) ** 2; }); return clamp(a / b, smin, smax); };
    const sx = sc('x', cx, qx), sy = sc('y', cy, qy), tx = clamp(qx - cx, -tmax, tmax), ty = clamp(qy - cy, -tmax, tmax);
    T.forEach(p => { p.x = cx + tx + (p.x - cx) * sx; p.y = cy + ty + (p.y - cy) * sy; });
  }
  /* 標準字：medians 是 y 向上 1024 座標 */
  function template(sd) {
    const st = sd.medians.map(m => m.map(p => [p[0] / 1024, (900 - p[1]) / 1024]));
    const n = st.length, g = sd.g && sd.g.length === n ? Array.from(sd.g).map(Number) : st.map(() => 0);
    return { st, g, box: box([].concat(...st)) };
  }
  function lens(st) { return st.map(s => { let l = 0; for (let i = 1; i < s.length; i++) l += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return l; }); }
  // 筆畫資料和台灣標準字（芫荽字形）寫法不同的地方，不拿來扣分
  const SKIP = {"姿": [1], "螺": [4], "登": [2], "咖": [7], "器": [9], "斧": [4], "醉": [5], "蝶": [4], "葵": [5], "譯": [6, 14], "悅": [4], "昂": [5], "銳": [8, 9]};
  // 同一個字的不同寫法，不當成「寫成別的字」
  const SAME = { 內: '内', 戶: '户戸', 遙: '遥', 麵: '麺麪', 衛: '衞', 慎: '愼', 卷: '巻', 鷹: '鹰', 鹵: '卤', 票: '票', 緩: '缓', 訊: '讯', 羽: '羽' };
  const NO_EXTRA = '姿螺轉躍警偷與遙彈揮蕾登峰咖郁醋器扁掉鑰扇謎穩掃讚障似妒慚甕泉斧醉浸愈鱗霜蝶葵麥椒譯究扭勸繫禱悅昂銳歸戶車魚';
  // 用「外框」和「重心」兩種方式對齊，取比較合的那一次，某一筆寫得特別長也不會整個字歪掉
  function compare(strokes, sd, ch) {
    const t = template(sd), a = one(fit(strokes, t.box), t, ch);
    if (!a.miss.length && !a.ex.some(e => e.f < .3 && e.l > .12)) return a;
    const b = one(fitMass(strokes, t), t, ch);
    return b.score > a.score ? b : a;
  }
  function fitMass(strokes, t) {
    const st = P => { const n = P.length, mx = P.reduce((a, p) => a + p.x, 0) / n, my = P.reduce((a, p) => a + p.y, 0) / n; return [mx, my, Math.sqrt(P.reduce((a, p) => a + (p.x - mx) ** 2, 0) / n), Math.sqrt(P.reduce((a, p) => a + (p.y - my) ** 2, 0) / n)]; };
    const us = fit(strokes, t.box), u = st(sample(us)), v = st(sample(t.st));
    const sx = u[2] > .05 && v[2] > .05 ? clamp(v[2] / u[2], .7, 1.4) : 1, sy = u[3] > .05 && v[3] > .05 ? clamp(v[3] / u[3], .7, 1.4) : 1;
    return us.map(s => s.map(p => [(p[0] - u[0]) * sx + v[0], (p[1] - u[1]) * sy + v[1]]));
  }
  function one(us, t, ch) {
    const skip = SKIP[ch], T = sample(t.st), U = sample(us);
    T.forEach(p => { p.x0 = p.x; p.y0 = p.y; });
    const parts = [...new Set(t.g)].map(k => T.filter(p => t.g[p.s] === k)), by = t.st.map((_, i) => T.filter(p => p.s === i));
    solve(T, U, .3, .8, 1.25, .1); solve(T, U, .22, .85, 1.18, .08);
    if (parts.length > 1) { parts.forEach(P => solve(P, U, .2, .75, 1.33, .12)); parts.forEach(P => solve(P, U, .15, .85, 1.18, .06)); }
    by.forEach(P => solve(P, U, .14, .8, 1.25, .05));
    by.forEach(P => solve(P, U, .11, .85, 1.18, .035));
    // 一個墨水點只能配一個標準點，少寫一橫才不會被旁邊那橫矇混過去
    const R = .1, prs = [];
    T.forEach((p, i) => U.forEach((q, j) => { const c = cost(p, q); if (c < R * R) prs.push([c, i, j]); }));
    prs.sort((a, b) => a[0] - b[0]);
    const tu = new Uint8Array(T.length), uu = new Uint8Array(U.length); let sum = 0, n = 0;
    prs.forEach(([c, i, j]) => { if (tu[i] || uu[j]) return; tu[i] = uu[j] = 1; U[j].m = i; sum += Math.sqrt(c); n++; });
    const tl = lens(t.st), ul = lens(us);
    const frac = (P, used, i) => { let a = 0, b = 0; P.forEach((p, k) => { if (p.s === i) { b++; a += used[k]; } }); return a / b; };
    const near = (p, Q, r) => Q.some(q => Math.hypot(p.x - q.x, p.y - q.y) < r);
    const fr = t.st.map((_, i) => frac(T, tu, i)), miss = [], extra = [];
    const low = fr.map((_, i) => i).filter(i => !(skip && skip.includes(i)));
    fr.forEach((f, i) => { if (f < (tl[i] < .12 ? .25 : .42) && !(skip && skip.includes(i))) miss.push(i); });
    us.forEach((_, i) => { if (!NO_EXTRA.includes(ch || '-') && ul[i] > .12 && frac(U, uu, i) < .3) extra.push(i); });
    const ex = us.map((_, i) => ({ f: frac(U, uu, i), l: ul[i], i })); const cov = n / T.length, cu = n / U.length;
    return { score: n ? 2 * cov * cu / (cov + cu) * (1 - sum / n * 2) : 0, cov, cu, miss, extra, missLen: miss.reduce((a, i) => a + tl[i], 0), extraLen: extra.reduce((a, i) => a + ul[i], 0), parts: [...new Set(miss.map(i => t.g[i]))], fr, tl, ex, low, g: t.g, noExtra: NO_EXTRA.includes(ch || '-'), order: orderOf(us, U, T, t) };
  }
  /* 每一筆對應到標準字的第幾筆、方向是否相反 */
  function orderOf(us, U, T, t) {
    return us.map((_, i) => {
      const P = U.filter(p => p.s === i && p.m != null);
      if (P.length < 2) return { k: 99, rev: null };
      const cnt = {}; P.forEach(p => { const s = T[p.m].s; cnt[s] = (cnt[s] || 0) + 1; });
      const k = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], M = P.filter(p => T[p.m].s === k).map(p => p.m);
      let d = 0; for (let j = 1; j < M.length; j++) d += Math.sign(M[j] - M[j - 1]);
      return { k: Math.min(...Object.keys(cnt).map(Number).filter(s => cnt[s] >= P.length * .25)), rev: M.length > 1 ? d < 0 : null };
    });
  }
  /* 消除筆順影響：同一個字用「原本」「由上到下由左到右」「標準筆順」三種順序各辨識一次 */
  function geo(st) {
    const f = s => { const a = s[0], b = s[s.length - 1], dx = b[0] - a[0], dy = b[1] - a[1]; return (Math.abs(dx) > Math.abs(dy) * 1.2 ? dx < 0 : dy < 0) ? s.slice().reverse() : s; };
    const B = box([].concat(...st)), S = Math.max(B.w, B.h) || 1, key = s => { const b = box(s); return (b.y + b.h * .3) / S + (b.x + b.w * .3) / S * .55; };
    return st.map(f).sort((a, b) => key(a) - key(b));
  }
  function variants(st, sd, ch) {
    const out = [st, geo(st)];
    if (sd) {
      const o = compare(st, sd, ch).order;
      out.push(st.map((s, i) => ({ s: o[i].rev === null ? geo([s])[0] : o[i].rev ? s.slice().reverse() : s, k: o[i].k, i })).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.s));
    }
    return out;
  }
  // 重新給每個點時間，辨識服務才不會受停頓影響
  function ink(st) { let t = 0; return st.map(s => { t += 180; const T0 = s.map(() => (t += 12)); return [s.map(p => Math.round(p[0])), s.map(p => Math.round(p[1])), T0]; }); }
  /* 結構檢查：0 寬鬆、1 標準、2 嚴格。回傳少了哪幾筆、多了幾筆 */
  function structure(q, level) {
    const th = [.18, .3, .42][level];
    const miss = q.fr.map((_, i) => i).filter(i => q.miss.concat(q.low).includes(i) && q.fr[i] < (q.tl[i] < .12 ? Math.min(.25, th) : th));
    const extra = q.ex.filter(e => !q.noExtra && e.f < [.1, .2, .3][level] && e.l > [.25, .15, .12][level]);
    // 少一筆又多一筆、長度差不多：只是那一筆位置偏了，不算錯（嚴格時才算）
    if (level < 2 && miss.length === 1 && extra.length === 1 && Math.abs(q.tl[miss[0]] - extra[0].l) < .12) return { ok: true, miss: [], extra: 0 };
    return { ok: !miss.length && !extra.length, miss, extra: extra.length };
  }
  /* 綜合判斷。lists：三種順序的辨識結果；rivals：[{c, sd}] 辨識服務認為更像的字 */
  function judge(o) {
    const { strokes, ch, sd, lists, rivals, level, topK } = o;
    const ranks = lists.map(l => l.indexOf(ch)).filter(i => i >= 0), best = ranks.length ? Math.min(...ranks) : 99;
    if (!sd || level < 0) return { ok: best < topK, why: '' };
    const q = compare(strokes, sd, ch), st = structure(q, level);
    let riv = null; (rivals || []).forEach(r => { if (r.sd && !(SAME[ch] || '').includes(r.c)) { const s = compare(strokes, r.sd, r.c).score; if (!riv || s > riv.s) riv = { c: r.c, s }; } });
    const parts = [...new Set(st.miss.map(i => q.g[i]))];
    if (riv && riv.s > q.score + (best === 0 ? .05 : -.02)) return { ok: false, why: 'other', like: riv.c, score: q.score, parts };
    if (best < topK || (st.ok && q.score > .86)) { // 結構很完整但辨識服務沒認出來，也算對
      if (st.ok) return { ok: true, why: '', score: q.score };
      return { ok: false, why: st.miss.length ? 'miss' : 'extra', n: st.miss.length || st.extra, parts, score: q.score };
    }
    return { ok: false, why: '', parts, score: q.score };
  }
  root.HZR = { structure, judge, variants, ink, compare, sample, template, fit, box };
})(typeof window === 'undefined' ? globalThis : window);
