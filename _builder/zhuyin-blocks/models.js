import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const mats={};const mat=(c,o={})=>{const k=c+JSON.stringify(o);return mats[k]||(mats[k]=new T.MeshStandardMaterial({color:c,roughness:.32,metalness:.02,...o}))};
const glass=()=>mat('#7fd8ff',{transparent:true,opacity:.8,roughness:.08});
export const ghostMat=new T.MeshBasicMaterial({color:'#8fb2d8',transparent:true,opacity:.16,depthWrite:false});
const gc={};
function box(w,h,d,studs){const k=[w,h,d,studs].join();if(gc[k])return gc[k];
 let g=new RoundedBoxGeometry(w,h,d,2,Math.min(.1,w/4,h/4,d/4)).toNonIndexed();const L=[g];
 if(studs){const nx=Math.max(1,Math.round(w/.75)),nz=Math.max(1,Math.round(d/.75));for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const s=new T.CylinderGeometry(.2,.2,.16,14).toNonIndexed();s.translate((i-(nx-1)/2)*w/nx,h/2+.07,(j-(nz-1)/2)*d/nz);L.push(s)}}
 return gc[k]=mergeGeometries(L)}
const starG=(r,d)=>{const s=new T.Shape();for(let i=0;i<10;i++){const a=Math.PI/2+i*Math.PI/5,q=i%2?r*.48:r;s[i?'lineTo':'moveTo'](Math.cos(a)*q,Math.sin(a)*q)}const g=new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:2});g.translate(0,0,-d/2);return g};
class Builder{
 constructor(){this.root=new T.Group();this.b={};this.meshes=[];this.list=[]}
 bone(n,p,par,alt){const g=new T.Group();g.position.set(...p);(par?this.b[par]:this.root).add(g);this.b[n]=g;this.list.push({g,p:new T.Vector3(...p),r:new T.Vector3(...(alt?.r0||[0,0,0])),ap:new T.Vector3(...(alt?.p||p)),ar:new T.Vector3(...(alt?.r||alt?.r0||[0,0,0]))});return n}
 add(bone,part,geo,m,p,r){const x=new T.Mesh(geo,m);x.position.set(...p);if(r)x.rotation.set(...r);x.castShadow=x.receiveShadow=true;x.userData={part,home:x.position.clone(),mat:m};this.b[bone].add(x);this.meshes.push(x);return x}
 box(bone,part,p,s,c,st=1,r){return this.add(bone,part,box(...s,st),typeof c=='string'?mat(c):c,p,r)}
 ball(bone,part,p,r,c,sc){const x=this.add(bone,part,new T.SphereGeometry(r,24,18),typeof c=='string'?mat(c):c,p);if(sc)x.scale.set(...sc);return x}
 cyl(bone,part,p,r1,r2,h,c,rot,seg=24){return this.add(bone,part,new T.CylinderGeometry(r1,r2,h,seg),typeof c=='string'?mat(c):c,p,rot)}
 star(bone,part,p,r,d,c,rot){return this.add(bone,part,starG(r,d),mat(c),p,rot)}
 wheel(n,part,p,par,r=.9,w=.6,c='#f4f6fa'){this.bone(n,p,par);this.cyl(n,part,[0,0,0],r,r,w,'#2b3140',[0,0,Math.PI/2],28);for(const s of[-1,1]){this.cyl(n,part,[s*w*.42,0,0],r*.55,r*.55,w*.24,c,[0,0,Math.PI/2],20);this.box(n,part,[s*w*.56,0,0],[.08,r*.9,r*.2],'#7b8496',0);this.box(n,part,[s*w*.56,0,0],[.08,r*.2,r*.9],'#7b8496',0)}}
 eye(bone,part,x,y,z,r=.26){for(const s of[-1,1]){this.ball(bone,part,[s*x,y,z],r,'#262b3a',[1,1.25,.5]);this.ball(bone,part,[s*x+r*.3,y+r*.45,z+r*.42],r*.34,'#ffffff')}}
}
const S=Math.sin,PI=Math.PI,hump=p=>S(p*PI);
function robot(b,c){
 b.bone('body',[0,5.3,0],null,{p:[0,c.y,.8],r:[PI/2,0,0]});
 b.box('body',1,[0,.6,0],[3.2,2,2],c.a);b.box('body',1,[0,-.85,0],[2,.9,1.6],c.d,0);b.box('body',1,[0,-1.5,0],[2.7,.6,1.7],c.b,0);
 b.bone('head',[0,1.75,0],'body',{p:[0,.3,0]});b.cyl('head',3,[0,.05,0],.35,.35,.4,c.d);b.box('head',3,[0,.85,0],[1.5,1.3,1.4],c.a);b.box('head',3,[0,.75,.62],[1.15,.75,.35],'#e9eef6',0);b.box('head',3,[0,.95,.78],[1.05,.28,.14],mat('#3fe0ff',{emissive:'#19b9e8',emissiveIntensity:.9}),0);
 for(const s of[-1,1]){b.box('head',3,[s*.86,.95,0],[.22,.7,.5],c.c,0);b.box('head',3,[s*.86,1.5,0],[.14,.7,.2],c.c,0)}
 for(const [n,s] of[['L',-1],['R',1]]){
  b.bone('arm'+n,[s*2.35,.75,0],'body',{r:[c.arm,0,0]});b.box('arm'+n,2,[0,0,0],[1.35,1.35,1.6],c.b);b.box('arm'+n,2,[0,-1,0],[.8,.9,.9],c.d,0);b.box('arm'+n,2,[0,-2,0],[1.15,1.4,1.3],c.a,0);b.box('arm'+n,2,[0,-2.95,0],[.85,.6,.9],c.d,0);b.box('arm'+n,2,[0,-1.7,.68],[.7,.5,.14],c.c,0);
  b.bone('leg'+n,[s*.95,-1.7,0],'body');b.box('leg'+n,0,[0,-.7,0],[1.05,1.3,1.2],c.d,0);b.box('leg'+n,0,[0,-2.1,0],[1.45,1.9,1.6],c.a,0);b.box('leg'+n,0,[0,-1.55,.85],[.9,.7,.25],c.c,0);
  b.bone('foot'+n,[0,-3.2,0],'leg'+n,{r:[PI/2,0,0]});b.box('foot'+n,0,[0,-.1,.3],[1.45,.6,2.2],c.b)}
}
function robotIdle(b,t,k){const q=1-k;b.body.position.y+=S(t*2)*.08*q;b.head.rotation.y=S(t*.9)*.35*q;b.armL.rotation.x+=S(t*2)*.12*q;b.armR.rotation.x-=S(t*2)*.12*q}
const dance=(b,p,t,k)=>{const e=hump(Math.min(1,p*1.0)),q=(1-k)*Math.min(1,e*3);b.body.position.y+=Math.abs(S(t*6))*.7*q;b.body.rotation.z+=S(t*6)*.14*q;b.armL.rotation.z-=(1.6+S(t*12)*.6)*q;b.armR.rotation.z+=(1.6-S(t*12)*.6)*q;b.legL.rotation.x+=S(t*6)*.5*q;b.legR.rotation.x-=S(t*6)*.5*q};
function hero(b,c){
 b.bone('body',[0,4.1,0]);b.box('body',1,[0,.75,0],[2.5,1.7,1.5],c.a);b.box('body',1,[0,-.45,0],[1.9,.8,1.3],c.a,0);b.box('body',1,[0,-.95,0],[2.05,.35,1.4],c.c,0);
 c.emb(b);
 b.bone('head',[0,1.65,0],'body');b.box('head',3,[0,.95,0],[2,1.7,1.8],'#ffd9b5',0);b.box('head',3,[0,1.1,.86],[2.06,.72,.24],c.m,0);
 for(const s of[-1,1]){b.ball('head',3,[s*.46,1.08,.98],.23,'#ffffff',[1,1.15,.5]);b.ball('head',3,[s*.44,1.06,1.08],.13,'#262b3a',[1,1.2,.5])}b.box('head',3,[0,.42,.92],[.55,.13,.08],'#d8574a',0);b.box('head',3,[0,1.95,-.1],[2.15,.6,2],c.h);b.box('head',3,[0,1.3,-.85],[2.1,1.2,.4],c.h,0);
 for(const [n,s] of[['L',-1],['R',1]]){b.bone('arm'+n,[s*1.65,1.3,0],'body');b.box('arm'+n,2,[0,-.2,0],[.85,1.1,.95],c.a);b.box('arm'+n,2,[0,-1.35,0],[.9,1.3,1],c.b,0);b.box('arm'+n,2,[0,-2.2,0],[.75,.5,.8],'#ffd9b5',0);
  b.bone('leg'+n,[s*.55,-1.1,0],'body');b.box('leg'+n,0,[0,-.8,0],[.95,1.5,1.1],c.a,0);b.box('leg'+n,0,[0,-2.05,0],[1.05,1.2,1.2],c.b,0);b.box('leg'+n,0,[0,-2.75,.2],[1.05,.45,1.65],c.b)}
 b.bone('cape',[0,1.45,-.9],'body');b.box('cape',2,[0,-.65,0],[2.5,1.4,.18],c.k,0);b.bone('cape2',[0,-1.3,0],'cape');b.box('cape2',2,[0,-.65,0],[2.8,1.4,.18],c.k,0);b.bone('cape3',[0,-1.3,0],'cape2');b.box('cape3',2,[0,-.5,0],[3.1,1.1,.18],c.k,0)}
function heroIdle(b,t){b.body.position.y+=S(t*2)*.05;b.head.rotation.y=S(t*.8)*.3;b.armL.rotation.z=-.18;b.armR.rotation.z=.18;b.armL.rotation.x=S(t*2)*.1;b.armR.rotation.x=-S(t*2)*.1;b.cape.rotation.x=.18+S(t*2.4)*.07;b.cape2.rotation.x=S(t*2.4-.8)*.12;b.cape3.rotation.x=S(t*2.4-1.6)*.16}
const fly=(b,p,t)=>{const e=Math.min(1,hump(p)*1.8);b.body.position.y+=e*3.2+S(t*4)*.2*e;b.body.rotation.x+=e*.75;b.body.position.x+=S(p*2*PI)*3;b.body.rotation.z-=S(p*2*PI)*.4;b.armR.rotation.x=-2.9*e;b.armL.rotation.x+=.5*e;b.head.rotation.x=-.6*e;b.cape.rotation.x+=.5*e;b.cape2.rotation.x+=S(t*14)*.25*e;b.cape3.rotation.x+=S(t*14-1)*.35*e};
const punch=(b,p,t)=>{const e=Math.min(1,hump(p)*2.5),s=S(p*PI*6);b.armL.rotation.x=-1.55*Math.max(0,s)*e;b.armR.rotation.x=-1.55*Math.max(0,-s)*e;b.body.rotation.y+=s*.5*e;b.body.position.z+=Math.abs(s)*.5*e};
const jump=(b,p,t)=>{const e=Math.abs(S(p*PI*3));b.body.position.y+=e*2;b.body.scale.set(1+.08*(1-e),1-.1*(1-e)+.06*e,1+.08*(1-e))};
const spin=(b,p)=>{const q=p*p*(3-2*p);b.body.rotation.y+=q*PI*4;b.body.position.y+=hump(p)*1.6};
export const MODELS=[
{id:'gale',name:'疾風號',cat:'變形機器人',icon:'🤖',c:'#27b36a',tf:['變成跑車','變回機器人'],build(b){
 const c={a:'#27b36a',b:'#f2f5fa',c:'#ff9a2e',d:'#4a5468',y:1.5,arm:PI};robot(b,c);
 b.bone('hood',[0,.65,1.25],'body',{r0:[PI/2,0,0],p:[0,2.45,-.15],r:[0,0,0]});b.box('hood',3,[0,0,0],[2.3,.5,1.5],c.a,0);b.box('hood',3,[0,-.55,0],[1.9,.8,1.2],c.b,0);for(const s of[-1,1])b.box('hood',3,[s*.8,.28,-.1],[.5,.12,.5],mat('#fff3a6',{emissive:'#ffd84a',emissiveIntensity:.8}),0);b.box('hood',3,[0,.28,.35],[.8,.1,.35],c.d,0);
 b.bone('cabin',[0,.5,-1.35],'body',{p:[0,-.5,-1.45]});b.box('cabin',1,[0,0,0],[2.3,1.9,.8],glass(),0);b.box('cabin',1,[0,-.1,-.45],[1.9,1.1,.2],c.a,0);
 b.bone('spoil',[0,1.3,-2.1],'body',{p:[0,-4.2,-1.9]});b.box('spoil',3,[0,0,0],[3.7,.8,.22],c.c,0);for(const s of[-1,1])b.box('spoil',3,[s*.95,0,.5],[.2,.4,.9],c.d,0);
 for(const [n,s] of[['L',-1],['R',1]]){b.wheel('wf'+n,2,[s*.95,0,.35],'arm'+n,1,.6,c.c);b.wheel('wr'+n,0,[s*.98,-2.1,.35],'leg'+n,1,.6,c.c)}},
 idle(b,t,k){robotIdle(b,t,k);for(const w of['wfL','wfR','wrL','wrR'])b[w].rotation.x=(w[1]=='f'?-1:1)*t*7*k;b.body.position.y+=S(t*18)*.025*k},
 moves:[['跳舞',dance,1],['衝刺',(b,p,t)=>{b.body.position.z+=S(p*2*PI)*5},2]]},
{id:'wing',name:'天翼號',cat:'變形機器人',icon:'🤖',c:'#7a5be0',tf:['變成噴射機','變回機器人'],build(b){
 const c={a:'#7a5be0',b:'#f2f5fa',c:'#ffd23e',d:'#454c66',y:3.4,arm:0};robot(b,c);
 b.star('body',1,[0,.7,1.1],.62,.18,c.c);
 b.bone('nose',[0,-.4,-1.7],'body',{p:[0,2.6,0]});b.cyl('nose',3,[0,.5,0],.25,1,2.2,c.b);b.ball('nose',3,[0,1.62,0],.27,c.c);
 b.bone('cock',[0,1,-1.15],'body');b.ball('cock',1,[0,0,0],.7,glass(),[1,1.5,.8]);
 for(const [n,s] of[['L',-1],['R',1]]){b.bone('wg'+n,[s*.9,.4,-1.2],'body',{r0:[0,0,s*.75],r:[0,0,-s*.25]});b.box('wg'+n,2,[s*2.1,0,0],[3.8,1.7,.28],c.a,0);b.box('wg'+n,2,[s*4.1,-.25,0],[.6,2,.34],c.c,0);b.box('wg'+n,2,[s*2,-.6,-.05],[3.4,.35,.32],c.b,0);b.box('leg'+n,0,[0,-2.4,-1.3],[.2,1.5,1.2],c.c,0);
  b.bone('fl'+n,[0,-4.6,0],'leg'+n);b.cyl('fl'+n,0,[0,-.4,0],.5,.08,1.6,mat('#ff9b30',{emissive:'#ff7a1a',emissiveIntensity:1,transparent:true,opacity:.85}))}},
 idle(b,t,k){robotIdle(b,t,k);b.body.position.y+=S(t*1.6)*.35*k;b.body.rotation.z+=S(t*1.2)*.12*k;for(const n of['flL','flR'])b[n].scale.setScalar(Math.max(.001,k*(.85+S(t*30)*.18)))},
 moves:[['跳舞',dance,1],['翻滾飛行',(b,p)=>{const q=p*p*(3-2*p);b.body.rotation.y+=0;b.body.rotation.z+=q*PI*2;b.body.position.y+=hump(p)*2},2]]},
{id:'fire',name:'勇勇消防車',cat:'交通工具',icon:'🚒',c:'#e8453c',build(b){const r='#e8453c',w='#f5f7fb',y='#ffd23e',d='#4a5468';b.bone('body',[0,0,0]);
 b.box('body',0,[0,1.2,0],[3.2,.6,9],d,0);for(const [i,z] of[[0,3],[1,-1.4],[2,-3.4]])for(const s of[-1,1])b.wheel('w'+i+(s+1),0,[s*1.65,.95,z],'body',.95,.6);
 b.box('body',1,[0,2.4,-1.6],[3.4,1.8,5.6],r);b.box('body',1,[0,2,-1.6],[3.5,.35,5.65],w,0);for(const s of[-1,1])for(const z of[-3.2,-1.6,0])b.box('body',1,[s*1.72,2.7,z],[.12,.75,1.1],'#c9d2df',0);
 b.box('body',2,[0,2.1,2.9],[3.4,1.2,2.9],r,0);b.box('body',2,[0,3.25,2.7],[3.1,1.2,2.4],glass(),0);b.box('body',2,[0,4,2.7],[3.3,.35,2.6],r);for(const s of[-1,1])b.box('body',2,[s*1.15,2,4.4],[.6,.5,.16],mat('#fff3a6',{emissive:'#ffd84a',emissiveIntensity:.7}),0);b.box('body',2,[0,1.5,4.45],[3.4,.45,.35],w,0);
 b.eye('body',2,.62,3.25,3.95,.3);
 for(const s of[-1,1]){b.bone('sir'+(s+1),[s*.8,4.4,2.7],'body');b.box('sir'+(s+1),3,[0,0,0],[.9,.45,.6],mat(s<0?'#ff5548':'#3d8dff',{emissive:s<0?'#ff2a1a':'#1565ff',emissiveIntensity:.7}),0)}
 b.bone('lad',[0,3.75,-3.8],'body');b.box('lad',3,[0,-.1,0],[1.8,.5,1.2],d,0);for(const s of[-1,1])b.box('lad',3,[s*.6,.3,2.6],[.22,.3,6],y,0);for(let i=0;i<7;i++)b.box('lad',3,[0,.3,.2+i*.8],[1.1,.16,.2],w,0)},
 idle(b,t){b.body.position.y+=S(t*16)*.02;for(const n in b)if(/^w\d/.test(n))b[n].rotation.x=t*3;b.sir0.scale.setScalar(S(t*9)>0?1.25:.8);b.sir2.scale.setScalar(S(t*9)>0?.8:1.25)},
 moves:[['升雲梯',(b,p,t)=>{const e=Math.min(1,hump(p)*1.8);b.lad.rotation.x=-e*.95;b.lad.rotation.y=S(p*PI*2)*.6*e}],['出動',(b,p,t)=>{b.body.position.z+=S(p*2*PI)*4;b.body.position.y+=Math.abs(S(t*10))*.25*hump(p)}]]},
{id:'heli',name:'蜂鳥直升機',cat:'交通工具',icon:'🚁',c:'#ff9a2e',build(b){const o='#ff9a2e',u='#2f86d6',w='#f5f7fb',d='#4a5468';b.bone('body',[0,2,0]);
 for(const s of[-1,1]){b.box('body',0,[s*1.35,-1.6,.2],[.35,.3,5],d,0);for(const z of[-1.1,1.4])b.box('body',0,[s*1.15,-.95,z],[.25,1.3,.25],d,0,[0,0,s*.25])}b.box('body',0,[0,-.1,0],[2.9,.7,4],u,0);
 b.box('body',1,[0,1.2,-.6],[3,2,2.9],o);b.box('body',1,[0,1.1,1.6],[2.7,1.7,1.6],glass(),0);b.box('body',1,[0,2.05,1.4],[2.9,.35,2],o,0);b.box('body',1,[0,.35,2.2],[2.8,.5,.8],u,0);b.eye('body',1,.6,1.2,2.42,.32);for(const s of[-1,1])b.box('body',1,[s*1.52,1.3,-.6],[.12,.9,1.4],glass(),0);
 b.box('body',2,[0,1.5,-3.3],[1.1,1,2.8],o,0);b.box('body',2,[0,1.6,-5.2],[.8,.7,1.6],u,0);b.box('body',2,[0,2.5,-5.7],[.3,1.6,1],u,0);b.box('body',2,[0,1.6,-5.4],[2.6,.2,.7],w,0);b.bone('tr',[.35,2.7,-5.7],'body');b.box('tr',2,[0,0,0],[.12,1.7,.25],w,0);b.box('tr',2,[0,0,0],[.12,.25,1.7],w,0);
 b.bone('rot',[0,2.9,-.4],'body');b.cyl('rot',3,[0,-.3,0],.25,.35,.8,d);b.box('rot',3,[0,.15,0],[9,.14,.6],w,0);b.box('rot',3,[0,.16,0],[.6,.14,9],w,0);for(const s of[-1,1]){b.box('rot',3,[s*4.1,.18,0],[.8,.16,.62],'#e8453c',0);b.box('rot',3,[0,.19,s*4.1],[.62,.16,.8],'#e8453c',0)}b.ball('rot',3,[0,.35,0],.32,'#ffd23e')},
 idle(b,t){b.rot.rotation.y=t*9;b.tr.rotation.x=t*14;b.body.position.y+=.6+S(t*2)*.3;b.body.rotation.z=S(t*1.4)*.06},
 moves:[['高高飛',(b,p,t)=>{b.body.position.y+=hump(p)*4;b.rot.rotation.y=t*22;b.body.rotation.x+=S(p*2*PI)*.3}],['繞圈圈',(b,p)=>{const a=p*2*PI;b.body.position.x+=S(a)*3.5;b.body.position.z+=(Math.cos(a)-1)*2.5;b.body.rotation.y+=a;b.body.rotation.z-=.35*hump(p);b.body.position.y+=hump(p)*1.5}]]},
{id:'star',name:'星光俠',cat:'英雄',icon:'🦸',c:'#1fa7a0',build(b){hero(b,{a:'#1fa7a0',b:'#f5f7fb',c:'#ffd23e',m:'#17556b',h:'#6a4630',k:'#ff8a3c',emb:b=>b.star('body',1,[0,.8,.86],.62,.16,'#ffd23e')});b.star('head',3,[0,2.75,-.1],.5,.2,'#ffd23e')},idle:heroIdle,moves:[['飛起來',fly],['星星連拳',punch]]},
{id:'hana',name:'花火女俠',cat:'英雄',icon:'🦸',c:'#e4559a',build(b){hero(b,{a:'#e4559a',b:'#7446b8',c:'#ffffff',m:'#7446b8',h:'#3d3550',k:'#8fd3f4',emb:b=>{for(let i=0;i<5;i++){const a=i*PI*.4+PI/2;b.ball('body',1,[Math.cos(a)*.38,.8+S(a)*.38,.8],.25,'#ffffff',[1,1,.5])}b.ball('body',1,[0,.8,.86],.2,'#ffd23e')}});
 for(const s of[-1,1]){b.bone('pt'+(s+1),[s*1.15,1.9,-.3],'head');b.ball('pt'+(s+1),3,[0,0,0],.25,'#ffd23e');b.box('pt'+(s+1),3,[s*.45,-.5,0],[.75,1,.75],'#3d3550',0);b.box('pt'+(s+1),3,[s*.55,-1.3,0],[.55,.8,.55],'#3d3550',0)}
 b.cyl('armL',2,[-.55,-1.4,0],.95,.95,.2,'#ffd23e',[0,0,PI/2]);b.cyl('armL',2,[-.68,-1.4,0],.55,.55,.12,'#e4559a',[0,0,PI/2])},
 idle(b,t){heroIdle(b,t);b.pt0.rotation.z=S(t*2.4)*.15;b.pt2.rotation.z=-S(t*2.4)*.15},moves:[['飛起來',fly],['旋風轉',spin]]},
{id:'cloud',name:'雲朵咪',cat:'魔法精靈',icon:'✨',c:'#8fb7f2',build(b){const w='#ffffff',l='#b9a4ee',u='#a9d4fb';b.bone('body',[0,2.1,0]);
 for(const [n,x,z] of[['a',-.85,.9],['b',.85,.9],['c',-.85,-.9],['d',.85,-.9]]){b.bone('l'+n,[x,-.7,z],'body');b.box('l'+n,0,[0,-.65,0],[.85,1.3,.85],u,0);b.box('l'+n,0,[0,-1.2,.05],[.95,.35,1],l,0)}
 b.box('body',1,[0,.2,0],[3,2,3.3],w);for(const [x,y,z,r] of[[-1.4,.5,.6,.8],[1.4,.5,.6,.8],[-1.4,.2,-.8,.85],[1.4,.2,-.8,.85],[0,.9,-1.3,.9]])b.ball('body',1,[x,y,z],r,w);
 b.bone('head',[0,1.5,1.3],'body');b.box('head',3,[0,.6,0],[2.7,2.1,2.1],w);b.eye('head',3,.62,.65,1.08,.34);for(const s of[-1,1])b.ball('head',3,[s*1.02,.15,1.02],.25,'#ffb3c8',[1.1,.7,.4]);b.ball('head',3,[0,.3,1.08],.13,'#e07a9a');
 for(const s of[-1,1]){b.bone('ear'+(s+1),[s*.85,1.6,0],'head');b.box('ear'+(s+1),3,[s*.15,.5,0],[.7,1.2,.45],l,0,[0,0,-s*.2]);b.box('ear'+(s+1),3,[s*.13,.45,.2],[.36,.75,.16],'#ffd0de',0,[0,0,-s*.2]);b.bone('wing'+(s+1),[s*1.5,1,-.4],'body');b.box('wing'+(s+1),2,[s*1,.25,0],[1.9,.28,1.2],u);b.box('wing'+(s+1),2,[s*2.1,.45,-.1],[.9,.24,.8],l,0)}
 b.star('head',3,[0,2.15,.5],.42,.2,'#ffd23e');b.bone('tail',[0,.7,-1.8],'body');['#ff8f8f','#ffd25e','#8fdc8f','#8fc4ff'].forEach((c,i)=>b.box('tail',2,[0,.25+i*.42,-.35-i*.32],[.9,.5,.8],c,i==3))},
 idle(b,t){b.body.position.y+=.25+S(t*2)*.18;b.head.rotation.z=S(t*1.3)*.12;b.head.rotation.y=S(t*.7)*.3;b.wing0.rotation.z=-S(t*7)*.4;b.wing2.rotation.z=S(t*7)*.4;b.tail.rotation.y=S(t*4)*.4;b.ear0.rotation.z=S(t*3)*.1;b.ear2.rotation.z=-S(t*3)*.1},
 moves:[['跳跳',jump],['轉圈飛',spin]]},
{id:'melon',name:'西瓜鯨',cat:'魔法精靈',icon:'✨',c:'#3fae5a',build(b){const g='#3fae5a',k='#1f7a3f',r='#ff6b6b';b.bone('body',[0,2.6,0]);
 b.box('body',0,[0,-1.05,.1],[3.1,.8,4],r,0);b.box('body',0,[0,-.55,.1],[3.5,.35,4.4],'#eafbe0',0);for(const [x,z] of[[-1,1.9],[0,2.02],[1,1.9]])b.ball('body',0,[x,-1.05,z+.12],.13,'#2b2b33',[1,1.4,.5]);
 b.box('body',1,[0,.55,.1],[3.7,1.9,4.6],g);for(const x of[-1.25,0,1.25])b.box('body',1,[x,.55,.1],[.45,2.02,4.72],k,0);
 for(const s of[-1,1]){b.bone('fin'+(s+1),[s*1.85,-.2,.6],'body');b.box('fin'+(s+1),2,[s*.8,-.1,-.1],[1.7,.35,1.3],g)}b.bone('tail',[0,.5,-2.2],'body');b.box('tail',2,[0,0,-.6],[1.8,1.1,1.4],g,0);b.box('tail',2,[0,.2,-1.6],[1.1,.8,1],k,0);for(const s of[-1,1])b.box('tail',2,[s*.9,.6,-2.2],[1.7,.35,1.1],g,1,[0,s*.4,s*.2]);
 b.eye('body',3,1,.55,2.5,.36);for(const s of[-1,1])b.ball('body',3,[s*1.5,.02,2.42],.27,'#ffb3c8',[1.1,.7,.4]);b.box('body',3,[0,.05,2.48],[.6,.14,.1],'#23303a',0);
 b.bone('spr',[0,1.6,.3],'body');b.cyl('spr',3,[0,.3,0],.1,.13,.7,k);for(const s of[-1,1])b.ball('spr',3,[s*.5,.72,0],.5,'#7fd957',[1,.35,.6]);
 b.bone('wat',[0,2,.3],'body');for(let i=0;i<7;i++){const a=i*PI*2/7;b.ball('wat',3,[Math.cos(a)*(.4+i%2*.5),1+i%3*.5,S(a)*.6],.24,mat('#6fc9ff',{transparent:true,opacity:.85}))}},
 idle(b,t){b.body.position.y+=.4+S(t*1.6)*.35;b.body.rotation.x=S(t*1.6+1)*.08;b.fin0.rotation.z=S(t*3)*.4;b.fin2.rotation.z=-S(t*3)*.4;b.tail.rotation.x=S(t*3)*.25;b.spr.rotation.z=S(t*2)*.2;b.wat.scale.setScalar(.001)},
 moves:[['噴水',(b,p,t)=>{const e=Math.min(1,hump(p)*2);b.wat.scale.set(e,e*(1+Math.abs(S(t*9))),e);b.wat.rotation.y=t*4;b.body.position.y+=S(t*9)*.15*e}],['游泳轉圈',spin]]}
];
export function make(def){const b=new Builder();def.build(b);b.root.scale.setScalar({fire:1.2,heli:1.2,star:1.12,hana:1.12,cloud:1.4,melon:1.4}[def.id]||1);return{def,root:b.root,b:b.b,list:b.list,meshes:b.meshes,k:0,kT:0,owned:4,t:Math.random()*9,act:null}}
const ease=x=>x*x*(3-2*x);
export function setOwned(m,n){m.owned=n;for(const x of m.meshes){const o=x.userData.part<n;x.material=o?x.userData.mat:ghostMat;x.castShadow=o;x.position.copy(x.userData.home);x.scale.setScalar?0:0}}
export function pose(m,dt){m.t+=dt;if(m.k!==m.kT){const d=dt/1.6;m.k=m.kT>m.k?Math.min(m.kT,m.k+d):Math.max(m.kT,m.k-d)}const e=ease(m.k);
 for(const l of m.list){l.g.position.lerpVectors(l.p,l.ap,e);l.g.rotation.set(l.r.x+(l.ar.x-l.r.x)*e,l.r.y+(l.ar.y-l.r.y)*e,l.r.z+(l.ar.z-l.r.z)*e);l.g.scale.setScalar(1)}
 if(m.k>0&&m.k<1)m.b.body.position.y+=S(m.k*PI)*2;
 if(m.owned>=4)m.def.idle(m.b,m.t,e);else{if(m.b.wat)m.b.wat.scale.setScalar(.001);if(m.b.flL){m.b.flL.scale.setScalar(.001);m.b.flR.scale.setScalar(.001)}}
 if(m.act&&m.owned>=4){m.act.p+=dt/2.6;if(m.act.p>=1)m.act=null;else m.act.f(m.b,m.act.p,m.t,e)}}
