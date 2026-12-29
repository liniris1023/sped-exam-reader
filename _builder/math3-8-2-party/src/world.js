/* 分數派對：2D 橫向賽道。自動往前跑，點一下就跳（可以連跳兩下） */
{
const L=74,GAP=7.2,STOP=10.2; // 一段長度、缺口寬、停的位置離終點多遠
const TH=[{s:['#6cc9ff','#d9f4ff'],h:['#b4e68f','#8fd672'],a:'#ffd45e',b:'#ff9ecb',c:'#fff3bf',o:'#ff6b9a'},{s:['#ffb0cf','#fff0e4'],h:['#ffd9a0','#ffc27a'],a:'#9be3b4',b:'#ffe08a',c:'#effff3',o:'#ff8f5a'},{s:['#9c8cff','#f0dcff'],h:['#c9b8ff','#ae9af5'],a:'#8fd0ff',b:'#ffc4e4',c:'#eef8ff',o:'#ffb02e'},{s:['#ff9a62','#ffeec2'],h:['#ffcf8f','#f7b26a'],a:'#ffe27a',b:'#8fdedb',c:'#fffbe3',o:'#5b8def'}];
const stage=i=>i<4?0:i<7?1:i<10?2:3,names=['麻糬兔','棉花熊','布丁貓','抹茶龍','蘇打企鵝','草莓豬'];
let cv,g,W=1,H=1,D=1,on={},T=0,last=0,mode='idle',cb=null,cur=0,kind=0,hatN=0,paused=false,u=60,gy=400,px=300,shake=0,flash=0;
const im={},img=n=>{if(!im[n]){im[n]=new Image();im[n].src='img/'+n+'.webp'}return im[n]},ok=i=>i.complete&&i.naturalWidth;
const P={x:0,y:0,v:0,sp:0,n:0,roll:0,sq:0,inv:0,hop:0,no:0,big:0,mag:0,jet:0,sz:1};let pals=[],C={},fx=[];
const rnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;
function init(c,e){cv=c;on=e||{};g=cv.getContext('2d');addEventListener('resize',size);size();['pie','pizza','pencil'].forEach(img);
 addEventListener('keydown',e=>{if(mode==='run'&&(e.key===' '||e.key==='ArrowUp'||e.key==='Enter')&&!e.repeat){e.preventDefault();jump()}});requestAnimationFrame(loop)}
function size(){D=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*D;cv.height=H*D}
/* 產生一段賽道 */
function course(i){if(C[i]||i<0||i>13)return;const r=rnd(i*811+77),c=C[i]={ob:[],st:[],bx:[],pl:[]},s0=i*L;if(i===13)return;
 const K=[['jelly','spring','donut'],['donut','jelly','spring'],['ball','spring','jelly'],['donut','ball','spring']][stage(i)],n=i<4?2:3;
 for(let j=0;j<n;j++){const x=s0+(n===2?20+j*22:16+j*16),k=K[(j+i)%3];c.ob.push({k,x,x0:x,y:0,r:k==='jelly'?.75:.8,ph:r()*6});
  if(k==='spring')for(let q=0;q<6;q++)c.st.push({x:x+1+q*1.05,y:3.4+Math.sin((q+.5)/6*Math.PI)*2.9});
  else for(let q=0;q<5;q++)c.st.push({x:x-2+q*1,y:1.1+Math.sin((q+.5)/5*Math.PI)*2.2})}
 const tb=c.ob.find(o=>o.k!=='spring');c.bx.push({x:tb.x,y:3.3,k:['big','mag','jet'][(i+Math.floor(r()*3))%3]});
 for(let q=0;q<4;q++)c.st.push({x:s0+L-STOP-7+q*1.1,y:1})}
function start(k,i,h,fr){kind=k;hatN=h||0;C={};fx=[];cur=i;Object.assign(P,{x:i*L+(i?1:2),y:0,v:0,sp:0,n:0,roll:0,sq:0,inv:0,hop:0,no:0,big:0,mag:0,jet:0,sz:1});pals=(fr?[0,1,2,3,4,5]:[]).filter(x=>x!==k).slice(0,3).map((x,j)=>({k:x,o:[-2.5,2.5,4.7][j],r:[-2.1,-4,3.6][j],x:0,y:0,v:0,ph:j*2,hop:0}));pals.forEach(a=>a.x=P.x+a.o);course(i);course(i+1);mode='idle';view(true)}
function run(i,done){cur=i;course(i);course(i+1);delete C[i-2];mode='run';cb=done;P.hop=0}
const V=7.4;let cue=0;
const nxt=()=>{let b=null;for(const i of[cur-1,cur]){const c=C[i];if(c)for(const o of c.ob)if(!o.g&&o.k!=='spring'&&o.x-P.x>.2&&(!b||o.x<b.x))b=o}return b};
function jump(){if(mode!=='run'||P.y>0||P.v>0)return;const o=nxt(),d=o?o.x-P.x:99;let v=13.2;if(d<5.5)v=Math.max(13.2,Math.min(17,17*(d+1.9)/V));else if(d<7.6)v=10;P.v=v;P.safe=d<5.5?1.25:0;P.sp=Math.max(P.sp,V);P.sq=-.22;setCue(0);puff(P.x,P.y,5);on.jump&&on.jump()}
function setCue(c){if(!!cue!==!!c)on.cue&&on.cue(!!c);cue=c}
const wait=()=>{mode='ask'},sleep=x=>new Promise(r=>setTimeout(r,x));
async function bridge(n,d){mode='build';await sleep(450);const c=C[cur],w=GAP/n,x=(cur+1)*L-GAP;for(let k=0;k<n;k++){c.pl.push({x:x+k*w,w,d,t:0,k});on.plank&&on.plank(k+1,n,d);await sleep(Math.max(190,Math.min(480,2900/n)))}await sleep(500)}
function puff(x,y,n,c='#fff'){for(let i=0;i<n;i++)fx.push({x,y:y+.2,vx:(Math.random()-.5)*5,vy:Math.random()*3,l:.5,c,r:.16,t:'o'})}
function conf(n){for(let i=0;i<n;i++)fx.push({x:P.x+(Math.random()-.5)*7,y:3+Math.random()*2,vx:(Math.random()-.5)*8,vy:4+Math.random()*7,l:2.2+Math.random(),c:['#ff5d8f','#ffd23f','#3ec9a7','#5b8def','#b07bff'][i%5],r:.17,t:'c',a:Math.random()*6})}
function cheer(){P.hop=1.5;pals.forEach(a=>a.hop=1.5);conf(50)}
const oops=()=>{P.no=1},hat=n=>{hatN=n;P.hop=1.8;conf(80)};
function finish(done){run(13,()=>{mode='party';P.hop=99;pals.forEach(a=>a.hop=99);conf(140);done&&done()})}
const stopAt=()=>cur===13?13*L+20:(cur+1)*L-STOP;
function view(now){const por=W<H,m={run:[por?W/11.5:Math.min(H/9.2,W/14),.76,.27],idle:[Math.min(H/10.5,W/11.5),por?.5:.53,.5],ask:[Math.min(H*(por?.25:.33)/4.4,W/11),por?.235:.315,.5],build:[Math.min(H/8.5,W/14.5),.72,.2],party:[Math.min(H/10.5,W/13),por?.5:.5,.5]}[mode],k=now?1:.09;u+=(m[0]-u)*k;gy+=(H*m[1]-gy)*k;px+=(W*m[2]-px)*k}
/* ---- 更新 ---- */
function step(dt){T+=dt;view();shake=Math.max(0,shake-dt);flash=Math.max(0,flash-dt);const go=mode==='run';
 for(const t of['big','mag','jet','inv'])P[t]=Math.max(0,P[t]-dt);P.sz+=((P.big>0&&go?1.75:1)-P.sz)*Math.min(1,dt*8);
 if(go){const left=stopAt()-P.x,mx=P.jet>0?16:V,hz=P.big>0||P.jet>0||P.y>0||P.v>0?null:nxt(),d=hz?hz.x-P.x:99;P.safe=Math.max(0,(P.safe||0)-dt);let want=Math.min(mx,2+left*2.4);if(d<4.6){setCue(cue+dt);want=Math.min(want,Math.max(0,(d-2.7)*2.6));if(cue>4)jump()}else setCue(0);P.sp+=(want-P.sp)*Math.min(1,dt*(d<4.6&&P.v<=0?12:6));P.x+=P.sp*dt;
  if(P.jet>0&&P.y<1.2){P.v=Math.max(P.v,2)}
  if(left<.25&&P.y<=0){P.sp=0;P.big=P.mag=P.jet=0;mode='idle';const f=cb;cb=null;f&&f()}
  for(const i of[cur-1,cur]){const c=C[i];if(!c)continue;
   for(const s of c.st){if(s.g)continue;const dx=P.x-s.x,dy=P.y+1.1*P.sz-s.y,q=Math.hypot(dx,dy);if(P.mag>0&&q<5.5){s.x+=dx*dt*7;s.y+=dy*dt*7}if(q<1.05*P.sz){s.g=1;fx.push({x:s.x,y:s.y,vx:0,vy:2,l:.35,c:'#ffe066',r:.35,t:'o'});on.coin&&on.coin()}}
   for(const b of c.bx)if(!b.g&&Math.abs(P.x-b.x)<1.1*P.sz&&Math.abs(P.y+1.2-b.y)<1.6){b.g=1;P[b.k]=b.k==='jet'?2:5;if(b.k==='jet')P.inv=0;flash=.15;conf(18);on.item&&on.item(b.k)}
   for(const o of c.ob){if(o.g)continue;const dx=o.x-P.x;if(o.k==='spring'){if(Math.abs(dx)<1.15&&P.y<.6&&P.v<=0){P.v=18;P.n=1;P.sq=-.35;o.t=.4;on.boing&&on.boing()}continue}
    if(Math.abs(dx)<o.r+.55*P.sz&&P.y<o.y+o.r*1.55){if(P.big>0||P.jet>0){o.g=1;o.vx=9;o.vy=9;on.land&&on.land();puff(o.x,1,6,TH[stage(cur)].o)}else if(P.inv<=0&&!(P.safe>0)){P.inv=1.4;P.v=8;P.n=2;P.roll=1;shake=.3;o.g=1;o.vx=6;o.vy=8;on.bonk&&on.bonk()}}}}}
 if(P.y>0||P.v>0){P.v-=34*dt*(P.jet>0?.45:1);P.y+=P.v*dt;if(P.y>4.5&&P.v>0)P.v*=1-Math.min(1,dt*11);if(P.y<=0){P.y=0;P.v=0;P.n=0;P.sq=.25;if(go){puff(P.x,0,4);on.land&&on.land()}}}
 P.sq*=1-Math.min(1,dt*9);P.roll=Math.max(0,P.roll-dt*1.4);P.hop=Math.max(0,P.hop-dt);P.no=Math.max(0,P.no-dt*1.2);
 for(const i in C)for(const o of C[i].ob){if(o.g){o.x+=o.vx*dt;o.vy-=26*dt;o.y+=o.vy*dt;o.a=(o.a||0)+dt*9}else if(o.k==='donut'){o.x=o.x0-Math.max(0,Math.min(6,(P.x+14-o.x0)*.35));o.a=-o.x/.8}else if(o.k==='ball')o.y=Math.abs(Math.sin(T*3+o.ph))*.9;o.t=Math.max(0,(o.t||0)-dt)}
 pals.forEach((a,j)=>{let tx=P.x+(go?a.r:mode==='build'?[-1.6,-2.8,-3.9][j]:a.o);if(mode==='party')tx=13*L+20+[-3,3,5.2][j];if(go)tx=Math.min(tx,stopAt()+a.o);a.x+=(tx-a.x)*Math.min(1,dt*4);a.hop=Math.max(0,a.hop-dt);
  if(go&&a.y<=0&&C[cur]&&[cur,cur+1].some(i=>C[i]&&C[i].ob.some(o=>!o.g&&o.x-a.x>0&&o.x-a.x<1.9)))a.v=13;if(a.y>0||a.v>0){a.v-=34*dt;a.y+=a.v*dt;if(a.y<=0)a.y=a.v=0}});
 fx=fx.filter(f=>{f.l-=dt;f.vy-=(f.t==='c'?9:6)*dt;f.x+=f.vx*dt;f.y+=f.vy*dt;if(f.t==='c')f.vx*=1-dt;return f.l>0})}
/* ---- 畫圖 ---- */
const X=x=>px+(x-P.x)*u,Y=y=>gy-y*u;
const circ=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,Math.max(0,r),0,7);g.fill()},rr=(x,y,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()};
function cloud(x,y,s){g.fillStyle='rgba(255,255,255,.92)';g.beginPath();for(const[a,b,r]of[[0,0,1],[1.1,.2,.75],[-1.1,.25,.7],[.45,-.45,.75]]){g.moveTo(x+a*s+r*s,y+b*s);g.arc(x+a*s,y+b*s,r*s,0,7)}g.fill()}
const lerp=(a,b,t)=>{const p=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),A=p(a),B=p(b);return'#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')};
let sky=[...TH[0].s],hill=[...TH[0].h];
function star(x,y,r,a){g.save();g.translate(x,y);g.scale(Math.cos(a)*.35+.7,1);g.beginPath();for(let i=0;i<10;i++){const t=i/10*6.283-1.571,q=i%2?r*.5:r;g.lineTo(Math.cos(t)*q,Math.sin(t)*q)}g.closePath();g.lineJoin='round';g.lineWidth=r*.3;g.strokeStyle='#f29a00';g.stroke();g.fillStyle='#ffd23f';g.fill();g.restore()}
function sprite(k,h,x,y,s,f,o={}){const i=img('s'+k+h);if(!ok(i))return;const w=s*1.0,hh=w*270/240,sq=o.sq||0;g.save();g.translate(x,y);if(o.roll){g.translate(0,-hh*.4);g.rotate(o.roll*6.283);g.translate(0,hh*.4)}g.rotate(o.tilt||0);g.scale(1+sq*.6,1-sq);g.globalAlpha=o.al??1;g.drawImage(i,f*240,0,240,270,-w/2,-hh*.957,w,hh);g.restore()}
function shadow(x,y,s,h){g.fillStyle='rgba(60,40,90,.2)';g.beginPath();g.ellipse(x,y,s*(1-Math.min(.6,h*.1)),s*.22,0,0,7);g.fill()}
function ground(a,b,t){const x=X(a),w=(b-a)*u,h=Math.max(H-gy+40,u*2.2);if(x>W+50||x+w<-50)return;const r=u*.45;g.save();g.beginPath();g.roundRect(x,gy,w,h,[r,r,0,0]);g.clip();g.fillStyle=t.a;g.fillRect(x,gy,w,h);g.fillStyle=t.b;const s0=Math.floor(a/3)*3;for(let s=s0;s<b;s+=3){const q=X(s);if(q>W+200||q<-200)continue;g.beginPath();g.moveTo(q,gy);g.lineTo(q+u*1.5,gy);g.lineTo(q+u*1.5-h*.35,gy+h);g.lineTo(q-h*.35,gy+h);g.fill()}
 g.fillStyle=t.c;g.fillRect(x,gy,w,u*.3);for(let s=Math.floor(a);s<b;s++){const q=X(s+.5);if(q<-u||q>W+u)continue;g.beginPath();g.arc(q,gy+u*.28,u*.5,0,Math.PI);g.fill()}g.restore()}
function frac(x,y,s,n,d){rr(x-s*.42,y-s*.72,s*.84,s*1.44,s*.2,'#fff');g.textAlign='center';g.textBaseline='middle';g.font=`bold ${s*.6}px Arial`;g.fillStyle='#d32f2f';g.fillText(n,x,y-s*.34);g.fillStyle='#1565c0';g.fillText(d,x,y+s*.38);g.fillStyle='#444';g.fillRect(x-s*.3,y-s*.03,s*.6,Math.max(2,s*.07))}
function ob(o,t){const x=X(o.x),y=Y(o.y),r=o.r*u;if(x<-200||x>W+200)return;g.save();if(!o.g)shadow(x,Y(0)+3,r,o.y);
 if(o.k==='spring'){const c=o.t>0?.45:1;rr(x-u*1.05,Y(0)-u*.62*c,u*2.1,u*.3,u*.15,t.o);rr(x-u*.85,Y(0)-u*.36*c,u*1.7,u*.4*c,u*.1,'#6a5b8c');g.strokeStyle='#fff';g.lineWidth=u*.07;g.beginPath();for(let i=0;i<=8;i++)g.lineTo(x-u*.7+i*u*.175,Y(0)-u*(i%2?.3:.06)*c);g.stroke();g.fillStyle='#fff';g.beginPath();g.moveTo(x,Y(0)-u*(1.5+Math.sin(T*6)*.12));g.lineTo(x+u*.32,Y(0)-u*(1.1+Math.sin(T*6)*.12));g.lineTo(x-u*.32,Y(0)-u*(1.1+Math.sin(T*6)*.12));g.fill();g.restore();return}
 g.translate(x,y-r);if(o.g)g.rotate(o.a||0);
 if(o.k==='donut'){g.rotate(o.a||0);circ(0,0,r,'#d99557');circ(0,0,r*.88,'#ff8fc0');['#fff','#ffe066','#7fd8ff'].forEach((c,i)=>{for(let q=0;q<4;q++){g.save();g.rotate(q*1.57+i*.52);rr(r*.55,-r*.05,r*.24,r*.1,r*.05,c);g.restore()}});circ(0,0,r*.36,sky[1]);g.strokeStyle='#d99557';g.lineWidth=r*.1;g.stroke()}
 if(o.k==='jelly'){const w=1+Math.sin(T*5+o.ph)*.06;g.scale(w,2-w);rr(-r,-r*.9,r*2,r*1.9,r*.55,t.o);rr(-r*.72,-r*.68,r*.4,r*.8,r*.2,'rgba(255,255,255,.55)');circ(-r*.3,r*.08,r*.13,'#33253f');circ(r*.36,r*.08,r*.13,'#33253f');g.strokeStyle='#33253f';g.lineWidth=r*.08;g.lineCap='round';g.beginPath();g.arc(.03*r,r*.3,r*.16,Math.PI,0);g.stroke()}
 if(o.k==='ball'){circ(0,0,r,'#fff');g.save();g.beginPath();g.arc(0,0,r,0,7);g.clip();g.rotate(T*2);['#ff5d8f','#ffd23f','#3ec9a7','#5b8def'].forEach((c,i)=>{g.fillStyle=c;g.beginPath();g.moveTo(0,0);g.arc(0,0,r*1.1,i*1.571,i*1.571+.8);g.fill()});g.restore();circ(0,0,r*.24,'#fff')}
 g.restore()}
function item(x,y,r,k){g.save();g.translate(x,y);if(k==='big'){g.fillStyle='#e8478b';g.beginPath();g.moveTo(0,-r);g.lineTo(r,0);g.lineTo(r*.42,0);g.lineTo(r*.42,r);g.lineTo(-r*.42,r);g.lineTo(-r*.42,0);g.lineTo(-r,0);g.fill()}if(k==='mag'){g.lineWidth=r*.55;g.strokeStyle='#e5383b';g.beginPath();g.arc(0,-r*.1,r*.62,Math.PI,0,true);g.stroke();for(const s of[-1,1])rr(s*r*.62-r*.275,-r*.75,r*.55,r*.55,0,s<0?'#e5383b':'#e5383b'),rr(s*r*.62-r*.275,-r*.95,r*.55,r*.35,0,'#cfd6e4')}if(k==='jet'){g.rotate(.7);rr(-r*.36,-r*.7,r*.72,r*1.4,r*.36,'#5b8def');g.fillStyle='#ff5d8f';g.beginPath();g.moveTo(-r*.36,-r*.4);g.quadraticCurveTo(0,-r*1.4,r*.36,-r*.4);g.fill();circ(0,-r*.05,r*.2,'#fff');g.fillStyle='#ffb02e';g.beginPath();g.moveTo(-r*.3,r*.7);g.lineTo(0,r*1.2);g.lineTo(r*.3,r*.7);g.fill()}g.restore()}
function decor(t,s){const st=stage(Math.min(cur,12)),q=P.x*.35,sz=u*2.6;for(let i=Math.floor((q-6)/9)-1;i<Math.floor((q+22)/9)+1;i++){const x=px+(i*9-q)*u,y=gy+u*.1,z=(Math.abs(i*7)%3)*.22+.85;if(x<-sz*2||x>W+sz*2)continue;g.globalAlpha=.8;
  if(st===0){[['#ff8a8a',0,0],['#7fd8ff',1.15,0],['#ffd45e',.55,1.05]].forEach(([c,a,b])=>{rr(x+a*u*z*1.3,y-(b+1)*u*1.35*z,u*1.3*z,u*1.35*z,u*.22,c);circ(x+(a*1.3+.65)*u*z,y-(b+.5)*u*1.35*z,u*.3*z,'rgba(255,255,255,.6)')})}
  if(st===1){const m=img(i%2?'pie':'pizza');if(ok(m)){g.save();g.translate(x,y-sz*.55*z);g.rotate(Math.sin(T*.4+i)*.25);g.drawImage(m,-sz*.62*z,-sz*.62*z,sz*1.24*z,sz*1.24*z);g.restore()}}
  if(st===2){['#ff8fb3','#ffd45e','#8be0b0','#8fd0ff'].forEach((c,j)=>{g.strokeStyle=c;g.lineWidth=u*.34;g.beginPath();g.arc(x,y,u*(2.7-j*.36)*z,Math.PI,0);g.stroke()})}
  if(st===3){const m=img('pencil');if(ok(m))for(const a of[-.9,0,.9]){const h=u*(4-Math.abs(a))*z;g.drawImage(m,x+a*u*z-h*.093,y-h,h*.186,h)}}g.globalAlpha=1}}
function draw(){const st=stage(Math.min(cur,12)),t=TH[st];sky=sky.map((c,i)=>lerp(c,t.s[i],.06));hill=hill.map((c,i)=>lerp(c,t.h[i],.06));g.setTransform(D,0,0,D,0,0);const G=g.createLinearGradient(0,0,0,gy);G.addColorStop(0,sky[0]);G.addColorStop(1,sky[1]);g.fillStyle=G;g.fillRect(0,0,W,H);if(shake)g.translate(Math.sin(T*70)*shake*22,Math.cos(T*60)*shake*12);
 g.save();g.translate(W*.82,gy*.3);g.fillStyle='rgba(255,255,255,.17)';for(let i=0;i<12;i++){g.rotate(.5236);g.beginPath();g.moveTo(0,0);g.lineTo(-W*.09,-W);g.lineTo(W*.09,-W);g.fill()}circ(0,0,u*.85,'#fff6c9');g.restore();
 for(let i=0;i<7;i++){const w=W+500,x=((i*310-P.x*u*.12-T*8)%w+w)%w-250;cloud(x,gy*(.16+(i*37%50)/100),u*(.5+i%3*.16))}
 for(const[k,v,h]of[[0,.14,2.6],[1,.22,1.7]]){g.fillStyle=hill[k];const w=u*7;for(let i=-1;i<W/w+3;i++){const x=i*w-(P.x*u*v)%w;g.beginPath();g.ellipse(x+k*w*.5,gy+u*.5,w*.72,u*h+u*.5,0,Math.PI,0);g.fill()}}
 decor(t);
 for(let i=0;i<5;i++){const w=W+300,x=((i*410+90-P.x*u*.5)%w+w)%w-150,y=gy*(.34+(i*29%30)/100)+Math.sin(T*1.4+i)*8,r=u*.42;g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(x,y+r);g.quadraticCurveTo(x+8,y+r*2.4,x-4,y+r*3.6);g.stroke();g.fillStyle=['#ff7aa8','#ffd23f','#5bc8f5','#9be07f','#b99aff'][i];g.beginPath();g.ellipse(x,y,r,r*1.2,0,0,7);g.fill();circ(x-r*.35,y-r*.45,r*.18,'rgba(255,255,255,.7)')}
 for(const i of[cur-1,cur,cur+1]){if(i<0||i>13)continue;const k=TH[stage(Math.min(i,12))],a=i?i*L:-30,b=i===13?i*L+70:(i+1)*L-GAP;
  if(i<13&&i>=cur-1){const x=X((i+1)*L-GAP),w=GAP*u;if(x<W&&x+w>0){g.fillStyle='rgba(255,255,255,.0)';for(let q=0;q<7;q++)circ(x+w*(q+.5)/7,H+u*.4-Math.max(0,(Math.sin(T*2+q)*.5+.5))*u*.5,u*.9,'rgba(120,200,255,.55)')}}
  ground(a,b,k);if(i)arch(X(i*L+1.4),k)}
 for(const i in C){const c=C[i],k=TH[stage(Math.min(+i,12))];for(const p of c.pl){p.t=Math.min(1,p.t+.055);const e=p.t<.8?p.t/.8:1,y=Y(0)-(1-e)*(1-e)*u*8,w=p.w*u,h=u*1.75,x=X(p.x);if(x>W+99||x+w<-99)continue;rr(x+1.5,y,w-3,h,Math.min(w*.22,u*.22),p.k%2?k.b:'#fff1b8');g.strokeStyle='rgba(60,40,90,.35)';g.lineWidth=2;g.stroke();frac(x+w/2,y+h*.5,Math.min(w*.95,u*1.05),1,p.d)}}
 if(cur<13&&(mode==='ask'||mode==='build'||mode==='idle')||mode==='run'){}
 if(cur>=12)podium(13*L+20,TH[3]);
 for(const i in C){const c=C[i],k=TH[stage(Math.min(+i,12))];c.ob.forEach(o=>ob(o,k));c.st.forEach(s=>{if(!s.g){const x=X(s.x);if(x>-30&&x<W+30)star(x,Y(s.y)+Math.sin(T*4+s.x)*3,u*.33,T*4+s.x)}});
  c.bx.forEach(b=>{const x=X(b.x),y=Y(b.y)+Math.sin(T*3)*u*.12;if(b.g||x<-90||x>W+90)return;circ(x,y,u*.82,'rgba(255,255,255,.55)');g.strokeStyle='#fff';g.lineWidth=u*.09;g.stroke();item(x,y,u*.46,b.k)})}
 const f=(o,sp)=>o.hop>0?2:sp>1?(Math.floor(T*11+(o.ph||0))%2):2,bob=(o,sp)=>o.hop>0?Math.abs(Math.sin(T*6.5+(o.ph||0)))*(1.1):sp>1&&!(o.y>0)?Math.abs(Math.sin(T*17+(o.ph||0)))*.13:0,sp=mode==='run'?Math.abs(P.sp):0,br=(o)=>sp>1||o.hop>0?0:Math.sin(T*3+(o.ph||0))*.025;
 const lift=x=>mode==='party'?0:0;
 pals.forEach((a,j)=>{const e=mode==='party'?[1,.7,0][j]:0,h=a.y+bob(a,sp),x=X(a.x),y=Y(e)-u*.12;shadow(x,y+3,u*.75,h);sprite(a.k,0,x,y-h*u,u*2.35,mode==='build'?0:f(a,sp),{sq:br(a),tilt:sp>1?Math.sin(T*11+a.ph)*.06:0})});
 {const e=mode==='party'?1.5:0,h=P.y+bob(P,sp),x=X(P.x),y=Y(e)+u*.06;shadow(x,y+3,u*.85*P.sz,h);if(P.jet>0&&sp)for(let i=0;i<3;i++)circ(x-u*(1+i*.45)-Math.random()*8,y-(h+.8)*u,u*(.38-i*.09),['#fff3a8','#ffb02e','#ff6b3d'][i]);if(P.mag>0&&sp){g.strokeStyle='rgba(229,56,59,.4)';g.lineWidth=4;g.beginPath();g.arc(x,y-(h+1)*u,u*(1.5+(T*3%1)*2),0,7);g.stroke()}
  sprite(kind,hatN,x+(P.no>0?Math.sin(P.no*24)*u*.16:0),y-h*u,u*2.65*P.sz,mode==='build'||cue>.4&&sp<1?0:P.y>0&&!P.hop?(P.v>0?1:0):f(P,sp),{sq:P.sq+br(P),roll:P.roll,tilt:sp>1&&P.y<=0?Math.sin(T*11)*.07:P.y>0?-.1:0,al:P.inv>0&&sp&&Math.floor(T*14)%2?.55:1})}
 for(const q of fx){const x=X(q.x),y=Y(q.y);if(q.t==='c'){g.save();g.translate(x,y);g.rotate(q.a+T*5);g.scale(Math.cos(T*8+q.a),1);g.fillStyle=q.c;g.fillRect(-u*.12,-u*.18,u*.24,u*.36);g.restore()}else{g.globalAlpha=Math.max(0,q.l*1.8>1?1:q.l*1.8);circ(x,y,q.r*u,q.c);g.globalAlpha=1}}
 if(cue>0&&mode==='run'){const x=X(P.x),y=Y(3.9)+Math.sin(T*8)*u*.14,f=u*.62;g.font=`${f}px ZY,sans-serif`;g.textAlign='center';g.textBaseline='middle';const w=u*3.9;rr(x-w/2-4,y-u*.55-4,w+8,u*1.1+8,u*.6,'#ff5d8f');rr(x-w/2,y-u*.55,w,u*1.1,u*.55,'#fff');g.fillStyle='#ff5d8f';g.beginPath();g.moveTo(x-u*.25,y+u*.5);g.lineTo(x+u*.25,y+u*.5);g.lineTo(x,y+u*.85);g.fill();g.fillStyle='#e0356f';g.fillText('點一下！',x+u*.12,y)}
 if(flash){g.fillStyle=`rgba(255,255,255,${flash*3})`;g.fillRect(0,0,W,H)}
 if(mode==='run'&&cur<13){const t0=cur*L,p=Math.max(0,Math.min(1,(P.x-t0)/(stopAt()-t0))),w=Math.min(W*.6,420),x=(W-w)/2,y=84;rr(x,y,w,14,7,'rgba(255,255,255,.65)');rr(x,y,Math.max(14,w*p),14,7,'#ff5d8f')}}
function arch(x,t){if(x<-u*4||x>W+u*4)return;for(const s of[-1,1])for(let i=0;i<5;i++)circ(x+s*u*1.75,gy-u*(.35+i*.68),u*.42,i%2?'#fff':t.o);for(let i=0;i<=8;i++){const a=i/8*Math.PI;circ(x+Math.cos(a)*u*1.75,gy-u*3.6-Math.sin(a)*u*1.5,u*.42,i%2?t.o:'#fff')}}
function podium(x,t){for(let i=0;i<=16;i++){const a=i/16*Math.PI;circ(X(x)+Math.cos(a)*u*5.4,gy-Math.sin(a)*u*5.6,u*.55,['#ff5d8f','#ffd23f','#3ec9a7','#5b8def'][i%4])}for(const[a,h,c]of[[0,1.5,'#ffd23f']]){rr(X(x+a)-u*1.35,Y(h),u*2.7,h*u+4,[u*.25,u*.25,0,0],c)}star(X(x),Y(.72),u*.4,0)}
function loop(n){requestAnimationFrame(loop);const dt=Math.min(.04,(n-last)/1000||.016);last=n;if(paused)return;step(dt);draw()}
window.World={init,start,run,wait,bridge,cheer,oops,hat,finish,jump,names,stage,pause:v=>{paused=v},get mode(){return mode},fast(){P.x=stopAt()-2},info:()=>({x:P.x,y:P.y,mode,cur,left:stopAt()-P.x})}
}
