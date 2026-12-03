eval(require('fs').readFileSync('/home/claude/site/data/zhuyin-dict.js','utf8').replace('window.ZHUYIN_DICT','global.ZHUYIN_DICT'));
global.Judge=require('/home/claude/site/js/judge.js'); const Core=require('/home/claude/site/js/core.js');
const db={};const store={all:t=>(db[t]||[]).map(r=>({...r})),find:(t,k,v)=>(db[t]||[]).find(r=>r[k]===v),
insert:(t,r)=>{(db[t]=db[t]||[]).push(r)},update:(t,k,v,p)=>{const r=(db[t]||[]).find(r=>r[k]===v);if(r)Object.assign(r,p)},remove:(t,k,v)=>{db[t]=(db[t]||[]).filter(r=>r[k]!==v)}};
const hash=s=>'h'+s; Core.seed(store,hash);
const audio={};
const C=Core.create({store,hash,sign:o=>JSON.stringify(o),verify:t=>JSON.parse(t),putAudio:(p,b)=>audio[p]=b,getAudio:p=>({b64:audio[p],mime:'audio/webm'})});
const L=C.handle('studentLogin',{studentId:'st_demo2',code:'2222'}); const tok=L.token;
const s=C.handle('startSession',{token:tok,taskId:'t_demo9',mode:'treasure'});
const W=JSON.parse(db.tasks[0].words);
let n=0;const sub=(w,txt,o={})=>C.handle('submitAttempt',{token:tok,attempt:{attemptId:'att00'+(n++),sessionId:s.sessionId,wordId:w.wordId,char:w.char,alternatives:txt?[{text:txt,confidence:.9}]:[],audioB64:'AAAA',audioMime:'audio/webm',...o}});
let r;
r=sub(W[0],'訪');console.log(r.attempt.aiResult,r.attempt.coins,r.wallet.coins);
r=sub(W[1],'夠');console.log(r.attempt.aiResult,r.attempt.coins,r.wallet.coins);
r=sub(W[2],'鞋');console.log('3rd',r.attempt.aiResult,r.rewards.map(x=>x.type+x.amount),r.wallet.coins);
r=sub(W[3],'好');console.log(r.attempt.aiResult,r.attempt.coins);
r=sub(W[3],'哇',{usedZhuyin:true});console.log(r.attempt.aiResult,r.attempt.coins,r.attempt.attemptNumber);
// dup
r=C.handle('submitAttempt',{token:tok,attempt:{attemptId:'att000',sessionId:s.sessionId,wordId:W[0].wordId,char:'訪',alternatives:[{text:'訪'}]}});console.log('dup',r.duplicate,r.wallet.coins);
const T=C.handle('teacherLogin',{name:'老師',password:'teacher123'}).token;
const atts=C.handle('listAttempts',{token:T});console.log('atts',atts.length);
const unc=atts.find(a=>a.aiResult==='uncertain');
r=C.handle('review',{token:T,attemptId:unc.attemptId,result:'acceptable'});console.log('review+',r.rewardChanges.map(x=>x.amount),r.wallet.coins);
r=C.handle('review',{token:T,attemptId:unc.attemptId,result:'acceptable'});console.log('review again',r.rewardChanges.length,r.wallet.coins);
r=C.handle('review',{token:T,attemptId:'att000',result:'wrong'});console.log('review-',r.rewardChanges.map(x=>x.amount),r.wallet.coins);
r=C.handle('review',{token:T,attemptId:'att000',result:'correct'});console.log('review+again',r.rewardChanges.map(x=>x.amount),r.wallet.coins);
r=sub(W[4],'夠');r=C.handle('finishSession',{token:tok,sessionId:s.sessionId});console.log('finish',r.rewards.map(x=>x.type+x.amount),r.completed,r.total,r.wallet);
try{C.handle('listAttempts',{token:tok})}catch(e){console.log('student->teacher',e.message)}
const L1=C.handle('studentLogin',{studentId:'st_demo1',code:'1111'});
try{C.handle('getAudio',{token:L1.token,attemptId:'att000'})}catch(e){console.log('other audio',e.message)}
console.log(C.handle('getAudio',{token:tok,attemptId:'att000'}).b64);
console.log(JSON.stringify(C.handle('progress',{token:T})[0]));
console.log(JSON.stringify(C.handle('overview',{token:T})));
