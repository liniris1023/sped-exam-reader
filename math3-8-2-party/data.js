/* 8-2 單位分數的累加：題目依「南一課本 8 格活動單」⑴～⒀。
   文字標記：<a/b> 分數；#n 第 n 個答案格；(#n) 括號答案格；~ 後面一個字換破音（芫荽注音 ss01）；\n 換行 */
window.EXAM='小三數學8-2分數派對';
window.QS=[
{v:['bar',9,3,'#8ecbff'],t:'<3/9> 是由 (#0) 個 <1/9>\n所組成的。',a:[3],say:'九分之三是由幾個九分之一所組成的？',b:[3,9]},
{v:['bar',10,4,'#ffc56e'],t:'<4/10> 是由 (#0) 個 <1/10>\n所組成的。',a:[4],say:'十分之四是由幾個十分之一所組成的？',b:[4,10]},
{v:['pie',8,5,'pizza'],t:'<5/8> 是由 (#0) 個 <1/8>\n所組成的。',a:[5],say:'八分之五是由幾個八分之一所組成的？',b:[5,8]},
{v:['bar',5,5,'#8fd99a'],t:'5 個 <1/5> 合起來\n是 <#0/#1> 。',a:[5,5],say:'五個五分之一合起來是幾分之幾？',b:[5,5]},
{cells:[1,2,3,4],v:['pie',6,4,'pie'],t:'1 個水果派，平分成 6 份。',a:[1,2,3,6,4,6],say:'一個水果派，平分成六份。一份、兩份、三份、四份，各是幾個水果派？',b:[4,6]},
{v:['pie',6,6,'pie'],t:'1 個水果派，平分成 6 份。\n6 份是 <#0/#1> 個水果派，\n也可以說是 (#2) 個水果派。',a:[6,6,1],say:'一個水果派，平分成六份。六份是幾分之幾個水果派？也可以說是幾個水果派？',b:[6,6]},
{v:['seq',6],t:'依照順序，用分數填填看。',seq:['<1/6>','<#0/#1>','<3/6>','<#2/#3>','<5/6>','<#4/#5>'],a:[2,6,4,6,6,6],say:'依照順序，用分數填填看。',b:[6,6]},
{v:['bar',9,0,'#ffb27a',6],t:'6 個 <1/9> 合起來是 <#0/#1> 。',a:[6,9],say:'六個九分之一合起來是幾分之幾？',b:[6,9]},
{v:['bar',12,0,'#8ecbff',8],t:'<8/12> 是由 (#0) 個 <1/12>\n合起來的。',a:[8],say:'十二分之八是由幾個十二分之一合起來的？',b:[8,12]},
{v:['bar',11,0,'#d3b2ff',6],t:'<6/11> 是由 (#0) 個 <1/11>\n合起來的。',a:[6],say:'十一分之六是由幾個十一分之一合起來的？',b:[6,11]},
{v:['pen',12,0,'',5],t:'1 盒鉛筆有 12 枝，\n5 枝是 (#0) 個 <1/12> 盒，\n也就是 <#1/#2> 盒鉛筆。',a:[5,5,12],say:'一盒鉛筆有十二枝，五枝是幾個十二分之一盒？也就是幾分之幾盒鉛筆？',b:[5,12]},
{v:['pen',12,0,'',7],t:'1 盒鉛筆有 12 枝，\n<7/12> 盒是 (#0) 個 <1/12> 盒，\n也就是 (#1) 枝鉛筆。',a:[7,7],say:'一盒鉛筆有十二枝，十二分之七盒是幾個十二分之一盒？也就是幾枝鉛筆？',b:[7,12]},
{v:['pen',12,12,''],t:'1 盒鉛筆有 12 枝，\n1 盒是 <#0/12> 盒。',a:[12],say:'一盒鉛筆有十二枝，一盒是十二分之幾盒？',b:[12,12]}];
/* 提示：k 看哪裡（第一次答錯），s 示範（第二次答錯，配合一個一個數） */
[['看分子！分子是幾，就有幾個 <1/9> 。','一個一個~數，~數到 <3/9> ，有 3 個 <1/9> 。'],
['看分子！分子是幾，就有幾個 <1/10> 。','一個一個~數，~數到 <4/10> ，有 4 個 <1/10> 。'],
['看分子！分子是幾，就有幾個 <1/8> 。','一個一個~數，~數到 <5/8> ，有 5 個 <1/8> 。'],
['~數~數看有幾個，寫在上面。平分成幾份，寫在下面。','5 個 <1/5> ，全部都有，是 <5/5> 。'],
['有幾份，分子就寫幾。平分成 6 份，分母是 6 。','1 份是 <1/6> ，2 份是 <2/6> ，每次多 1 份。'],
['~數~數看有幾份。全部拿走，就是 1 整個。','6 份全部都有，是 <6/6> 個，也就是 1 個。'],
['分母不變，分子每次多 1 。','<1/6> 、 <2/6> 、 <3/6> ，分子是 1、2、3，一直~數下去。'],
['先點 6 格塗上顏色。有幾個寫上面，平分成幾份寫下面。','塗 6 格，全部有 9 格，是 <6/9> 。'],
['看分子！分子是幾，就有幾個 <1/12> 。','一個一個~數，~數到 <8/12> ，有 8 個 <1/12> 。'],
['看分子！分子是幾，就有幾個 <1/11> 。','一個一個~數，~數到 <6/11> ，有 6 個 <1/11> 。'],
['1 枝就是 <1/12> 盒。有幾枝，就有幾個 <1/12> 盒。','5 枝是 5 個 <1/12> 盒，合起來是 <5/12> 盒。'],
['看分子！分子是幾，就有幾個 <1/12> 盒。1 個 <1/12> 盒就是 1 枝。','<7/12> 盒是 7 個 <1/12> 盒，就是 7 枝。'],
['1 盒是全部的鉛筆。全部有幾枝？','全部有 12 枝，1 盒是 <12/12> 盒。']].forEach((h,i)=>QS[i].h=h);
window.STAGE=[{n:'彈跳積木道',q:[0,3]},{n:'水果派滾滾坡',q:[4,6]},{n:'彩帶大橋',q:[7,9]},{n:'鉛筆冠軍路',q:[10,12]}];
window.stageAt=i=>STAGE.findIndex(s=>i<=s.q[1]);
/* ---------- 畫面共用 ---------- */
window.esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
window.fr=(n,d)=>`<span class="fr"><b class="n">${n}</b><i></i><b class="d">${d}</b></span>`;
/* box(i,型)：型 n 分子、d 分母、k 整數 */
window.fmt=(t,box=(i)=>'')=>t.replace(/<(#?\d+)\/(#?\d+)>/g,(_,a,b)=>'\u0001'+[a,b].map((x,j)=>x[0]==='#'?box(+x.slice(1),j?'d':'n'):`<b class="${j?'d':'n'}">${x}</b>`).join('<i></i>')+'\u0002')
 .replace(/\(#(\d+)\)/g,(_,i)=>`<span class="pa">（${box(+i,'k')}）</span>`).replace(/~(.)/g,'<span class="v">$1</span>').replace(/\n/g,'<br>').replace(/\u0001/g,'<span class="fr">').replace(/\u0002/g,'</span>');
{let u=0;
const tag=(x,y,n,d,s=1)=>`<g class="lb" transform="translate(${x} ${y}) scale(${s})"><rect x="-15" y="-24" width="30" height="48" rx="7" fill="#fff" opacity=".93"/><text y="-5" fill="#d32f2f">${n}</text><path d="M-11 0H11" stroke="#333" stroke-width="2"/><text y="19" fill="#1565c0">${d}</text></g>`;
const cnt=(x,y,k)=>`<g class="ct" transform="translate(${x} ${y})"><circle r="15" fill="#ff5d8f" stroke="#fff" stroke-width="3"/><text y="7" fill="#fff">${k}</text></g>`;
/* 圖：每一份都是 .p[data-k]；class on 代表有顏色 */
window.pic=(v,k=v[2])=>{const[t,n,,c]=v;u++;
 if(t==='bar'){const w=660/n;return`<svg class="pic bar" viewBox="-6 -34 672 128">${[...Array(n)].map((_,i)=>`<g class="p${i<k?' on':''}" data-k="${i}" style="--c:${c}"><rect x="${i*w}" y="0" width="${w}" height="88"/>${tag(i*w+w/2,44,1,n,n>10?.92:1.05)}${cnt(i*w+w/2,-16,i+1)}</g>`).join('')}</svg>`}
 if(t==='pie'){const R=100,P=a=>[120+R*Math.sin(a),120-R*Math.cos(a)],f=x=>x.toFixed(1);return`<svg class="pic pie" viewBox="0 0 240 240"><defs><clipPath id="pc${u}"><circle cx="120" cy="120" r="${R}"/></clipPath></defs><g clip-path="url(#pc${u})"><image href="img/${c}.webp" x="16" y="16" width="208" height="208" preserveAspectRatio="xMidYMid slice"/></g>${[...Array(n)].map((_,i)=>{const a=i/n*6.2832,b=(i+1)/n*6.2832,m=(a+b)/2,[x,y]=P(a),[X,Y]=P(b);return`<g class="p${i<k?' on':''}" data-k="${i}"><path class="cov" d="M120 120L${f(x)} ${f(y)}A${R} ${R} 0 0 1 ${f(X)} ${f(Y)}Z"/>${tag(120+62*Math.sin(m),120-62*Math.cos(m),1,n,.78)}${cnt(120+100*Math.sin(m),120-100*Math.cos(m),i+1)}</g>`}).join('')}</svg>`}
 if(t==='pen')return`<svg class="pic pen" viewBox="0 -36 660 196"><rect x="4" y="2" width="652" height="154" rx="16" fill="#eef6ff" stroke="#5b9be6" stroke-width="6"/>${[...Array(12)].map((_,i)=>`<g class="p${i<k?' on':''}" data-k="${i}"><rect x="${12+i*53}" y="8" width="53" height="142" fill="transparent" stroke="none"/><image href="img/pencil.webp" x="${22+i*53}" y="12" width="33" height="134"/>${tag(38.5+i*53,96,1,12,.86)}${cnt(38.5+i*53,-14,i+1)}</g>`).join('')}</svg>`;
 return''}}
/* 作答判斷：回傳每格對錯；err 說明錯在哪裡（給老師看） */
window.judge=(q,x)=>q.a.map((a,i)=>+x[i]===a);
window.pairs=q=>{const s=q.cells?'<#0/6><#1/6><#2/#3><#4/#5>':(q.seq||[]).join('')+q.t;return[...s.matchAll(/<#(\d+)\/#(\d+)>/g)].map(m=>[+m[1],+m[2]])};
window.why=(q,x)=>{const o=new Set,p=pairs(q),inP=new Set(p.flat());p.forEach(([n,d])=>{const A=q.a[n],B=q.a[d],a=+x[n],b=+x[d];if(a===A&&b===B)return;if(A!==B&&a===B&&b===A)o.add('分子分母寫反');else{if(b!==B)o.add('分母寫錯');if(a!==A)o.add('分子寫錯')}});
 q.a.forEach((a,i)=>{if(!inP.has(i)&&+x[i]!==a)o.add(q.t.includes('(#'+i+')')?(q.b[1]===+x[i]&&a!==q.b[1]?'看成分母':'個數寫錯'):'分子寫錯')});return[...o]};
/* 把某次作答寫成一句文字 */
window.ansText=(q,x)=>{const g=i=>x&&x[i]!=null&&x[i]!==''?x[i]:'□',f=(n,d)=>fr(n,d);if(q.cells)return[f(g(0),6),f(g(1),6),f(g(2),g(3)),f(g(4),g(5))].join('、');if(q.seq)return[f(g(0),g(1)),f(g(2),g(3)),f(g(4),g(5))].join('、');
 return[...q.t.matchAll(/<#(\d+)\/(#?)(\d+)>|\(#(\d+)\)/g)].map(m=>m[4]!=null?`<b class="k">${g(+m[4])}</b>`:f(g(+m[1]),m[2]?g(+m[3]):m[3])).join('、')};
