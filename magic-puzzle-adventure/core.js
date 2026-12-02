'use strict'
const Core = (() => {
  const themes = ['動物森林','恐龍島','魔法菇菇村','魔法寵物','機器人','海底世界','甜點王國','太空冒險','交通工具','魔法寶藏','童話城堡','可愛小怪獸']
  const variants = ['森林探險','瀑布恐龍谷','蘑菇圖書館','月光茶會','機器人工坊','珊瑚與海龜','鬆餅小鎮','火星漫遊','鄉間小車站','水晶洞穴','彩虹城堡','怪獸野餐']
  const arts = [...themes,...variants].map((name, i) => ({id:'world-'+i, name, src:'assets/world-'+i+'.webp', theme:themes[i%themes.length]}))
  const names = {five:'五上生字',basic:'基礎字',zhuyin:'注音與拼讀',times:'九九乘法',add:'加法',sub:'減法',mix:'加減混合',custom:'自訂教材'}
  const types = {
    'hear-char':'聽音找國字','hear-zh':'聽音找注音','char-zh':'看國字找注音','zh-char':'看注音找國字',
    'pic-char':'看圖片找國字','char-pic':'看國字找圖片','hear-pic':'聽音找圖片','pic-zh':'看圖片找注音','char-match':'看文字配對','custom-pair':'自訂題目與答案',
    'math-answer':'算式找答案','answer-math':'答案找算式','math-hear':'聽算式找答案','array-math':'陣列或數量圖找算式','array-answer':'陣列或數量圖找答案'
  }
  const modes = {a:'整張配對拼圖',b:'答對解鎖拼圖',c:'點選配對拼圖',d:'限時魔法挑戰'}
  const basicSpeechModes = {context:'提示語詞＋單字（如：月亮的月）',character:'只念單字（如：月）',word:'只念語詞（如：月亮）'}
  const sizes = {2:[1,2],3:[1,3],4:[2,2],6:[2,3],8:[2,4],9:[3,3],12:[3,4],16:[4,4],18:[3,6],20:[4,5],25:[5,5],36:[6,6]}
  const defaults = {
    level:'進階',pieces:6,rows:2,cols:3,shape:'rect',mode:'a',flow:'ordered',hint:'pale',hintAfter:2,exclude:true,repeatVoice:false,auto:false,
    indices:false,reveal:0,big:false,low:false,seconds:90,choices:3,art:'random',zhVertical:false,vertical:false,
    basicSpeechMode:'context',basicVoice:'auto',max:20,digits:'any',calcRule:'any',draw:18,timesRepeat:1,voice:true,volume:.85,rate:.82,sfx:true,sfxVolume:.45,music:false,musicVolume:.2,
    coins:10,bonus:20,streak:5,mission:15,starRate:80,boardTitle:'',paperMode:'single',listen:false,orient:'portrait',color:'color',key:true,
    name:true,date:true,font:20,cut:.35,space:1.2,paperSize:'auto',qr:'none',copies:1,variant:'image',soundDraft:false,pet:true
  }
  const presets = {
    '基礎':{pieces:4,mode:'b',hint:'color',choices:2,big:true,auto:true,hintAfter:1,repeatVoice:true},
    '進階':{pieces:6,mode:'a',hint:'pale',choices:3,big:false,auto:false,hintAfter:2,repeatVoice:false},
    '挑戰':{pieces:12,mode:'a',hint:'blank',choices:5,big:false,auto:false,hintAfter:3,repeatVoice:false}
  }
  const zhRegex = /^[ㄅ-ㄩ˙ˊˇˋ]+$/u
  const isMath = (bank) => ['times','add','sub','mix'].includes(bank)
  const isGenerated = (bank) => ['add','sub','mix'].includes(bank)
  const configuredTypes = (bank) => isMath(bank) ? Object.keys(types).slice(-5) :
    bank==='zhuyin' ? ['hear-zh','char-match'] : bank==='custom' ? ['custom-pair',...Object.keys(types).slice(0,9)] : Object.keys(types).slice(0,9)
  const typeDefaults = {five:['hear-char'],basic:['hear-char'],zhuyin:['hear-zh'],times:['math-answer'],add:['math-answer'],sub:['math-answer'],mix:['math-answer'],custom:['custom-pair']}
  const shuffle = (items) => {
    const result = [...items]
    for (let i=result.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1))
      ;[result[i],result[j]]=[result[j],result[i]]
    }
    return result
  }
  const uid = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
  const int = (value, low, high, fallback=low) => Number.isFinite(+value) && value!=='' ? Math.min(high,Math.max(low,Math.round(+value))) : fallback
  const grouped = (rows, key='group') => {
    const out=new Map()
    for (const row of rows) {
      const group=row[key] || '其他'
      if (!out.has(group)) out.set(group,[])
      out.get(group).push(row)
    }
    return out
  }
  function regroup(count, settings) {
    const shape=settings.shape
    const wanted=settings.pieces==='custom' ? [settings.rows,settings.cols] : sizes[settings.pieces] || [2,3]
    if (count===wanted[0]*wanted[1]) return wanted
    if (count===1) return [1,1]
    if (sizes[count]) return sizes[count]
    let cols=Math.min(wanted[1],count)
    if (shape==='strip') cols=Math.min(cols,3)
    return [Math.ceil(count/cols),cols]
  }
  function digitRule(a,b,subtract) {
    let event=false
    let cross=false
    while (a||b) {
      const x=a%10, y=b%10
      if (subtract ? x<y : x+y>9) {
        event=true
        if (subtract && Math.floor(a/10)>0 && Math.floor(a/10)%10===0) cross=true
      }
      a=Math.floor(a/10)
      b=Math.floor(b/10)
    }
    return {event,cross}
  }
  function generate(bank, settings, count, blocked = new Set(), usedResults = new Set()) {
    const max=int(settings.max,1,10000,20)
    const maxRows=int(count,1,324,18)
    const signs=bank==='mix'?['+','−']:[bank==='sub'?'−':'+']
    const digitSpec=/^[1-4][1-4]$/.test(settings.digits) ? [...settings.digits].map(Number):null
    const out=[]
    function floorFor(d) { return d===1?0:10**(d-1) }
    function ceilFor(d) { return Math.min(max,10**d-1) }
    function add(a,b,sign,unique) {
      if (a===0 && b===0) return
      const subtract=sign==='−'
      const value=subtract?a-b:a+b
      if (value<0||value>max||a>max||b>max) return
      const {event,cross}=digitRule(a,b,subtract)
      const rule=settings.calcRule
      if ((rule==='none'&&event)||(rule==='event'&&!event)||(rule==='cross'&&(!subtract||!cross))) return
      const id='arith-'+sign+a+'-'+b
      if (blocked.has(id)||(unique&&usedResults.has(value))) return
      const row={id,a,b,sign,value,group:subtract?'減法':'加法',kind:'math',text:a+' '+sign+' '+b}
      out.push(row)
      blocked.add(id)
      usedResults.add(value)
    }
    const amin=digitSpec?floorFor(digitSpec[0]):0, amax=digitSpec?ceilFor(digitSpec[0]):max
    const bmin=digitSpec?floorFor(digitSpec[1]):0, bmax=digitSpec?ceilFor(digitSpec[1]):max
    if (amin>amax||bmin>bmax) return out
    const random=(lo,hi)=>lo+Math.floor(Math.random()*(hi-lo+1))
    const permitted=(a,b,s)=>s==='−'?b<=a:a+b<=max
    for (let i=0; i<16000&&out.length<maxRows;i++) {
      const a=random(amin,amax), b=random(bmin,bmax), s=signs[out.length%signs.length]
      if (permitted(a,b,s)) add(a,b,s,i<3500)
      if (i===9000&&signs.length>1) signs.reverse()
    }
    if (max<=110 && out.length<maxRows) {
      for(let a=amin;a<=amax&&out.length<maxRows;a++) {
        for(let b=bmin;b<=bmax&&out.length<maxRows;b++) {
          for(const s of signs) { if (out.length<maxRows&&permitted(a,b,s)) add(a,b,s,false) }
        }
      }
    }
    return out
  }
  const item = (kind,value,alt='') => ({kind,value,alt})
  const text = (value) => item('text',value)
  const zh = (value) => item('zh',value)
  const label = (obj) => !obj ? '' : obj.kind==='image'||obj.kind==='emoji' ? (obj.alt||'圖片') :
    obj.kind==='array' ? obj.alt : obj.kind==='audio' ? '🔊' : String(obj.value)
  function basicSpeech(row, mode=defaults.basicSpeechMode) {
    const word=row.cue?.trim()
    if(mode==='character')return row.text
    if(mode==='word')return word||row.text
    if(row.speech?.trim())return row.speech.trim()
    return word&&word!==row.text&&word.includes(row.text)?word+'的'+row.text:row.text
  }
  function makeQ(row, type, basicSpeechMode=null) {
    const c=text(row.text), z=zh(row.zh||row.text)
    const p=row.image?item('image',row.image,row.cue||row.text):row.icon?item('emoji',row.icon,row.cue||row.text):null
    const listening=item('audio','')
    let question,answer,speech=basicSpeechMode?basicSpeech(row,basicSpeechMode):row.speech||row.cue||row.text,cue='',paper=null
    switch(type) {
      case 'hear-char': if(row.kind==='symbol'||row.kind==='syllable')return null
        question=listening;answer=c;cue=row.cue||'';paper=text(row.zh||row.text);break
      case 'hear-zh': if(!row.zh&&row.kind!=='symbol')return null
        question=listening;answer=z;paper=row.kind==='symbol'||row.kind==='syllable'?text(row.cue||row.text):c;break
      case 'char-zh': if(!row.zh||row.kind==='syllable')return null
        question=c;answer=z;cue=row.cue||'';break
      case 'zh-char': if(!row.zh||row.kind==='syllable')return null
        question=z;answer=c;cue=row.cue||'';break
      case 'pic-char':question=p;answer=c;break
      case 'char-pic':question=c;answer=p;break
      case 'hear-pic':question=listening;answer=p;paper=c;break
      case 'pic-zh':if(!row.zh)return null
        question=p;answer=z;break
      case 'char-match':
        question=row.kind==='symbol'||row.kind==='syllable'?z:c;answer=question;break
      case 'custom-pair':
        question=row.promptImage?item('image',row.promptImage,row.prompt||'題目圖片'):row.prompt||!row.audio?text(row.prompt||row.text):listening
        answer=row.answerImage?item('image',row.answerImage,row.answer||row.text):zhRegex.test(row.answer||'')?zh(row.answer):text(row.answer||row.text)
        paper=text(row.prompt||'');break
      default: {
        if(row.kind!=='math') return null
        const {a,b,sign,value}=row
        const expr=item('math',row.text)
        const result=item('math',String(value))
        const array=item('array',{a,b,sign,value},sign==='×'?a+' 排，每排 '+b+' 個':a+(sign==='−'?' 個，劃掉 ':' 個和 ') + b+' 個')
        const signWord={'×':'乘以','+':'加','−':'減'}[sign]
        speech=a+' '+signWord+' '+b
        if(type==='answer-math'){question=result;answer=expr}
        else if(type==='math-hear'){question=listening;answer=result;paper=expr}
        else if(type==='array-math'){question=array;answer=expr}
        else if(type==='array-answer'){question=array;answer=result}
        else {question=expr;answer=result}
      }
    }
    if(!question||!answer)return null
    const answerKey=answer.kind==='image'?answer.value:label(answer)
    return {qid:uid(),rowId:row.id,entry:row.text,type,question,answer,answerKey,cue,paper,speech,audio:basicSpeechMode?'':row.audio||'',voiceKey:row.voiceKey||row.id,symbol:row.kind==='symbol',recordName:row.kind==='math'?row.text:row.text}
  }
  function matches(question, candidate) {
    if(question.answer.kind==='math'&&candidate.answer.kind==='math'&&question.type==='answer-math') {
      const parts=String(candidate.answer.value).match(/^(\d+)\s*([×+−])\s*(\d+)$/)
      if (!parts) return false
      const a=+parts[1], b=+parts[3]
      return ({'×':a*b,'+':a+b,'−':a-b})[parts[2]]===+question.question.value
    }
    return question.answer.kind===candidate.answer.kind && question.answerKey===candidate.answerKey
  }
  function cut(rows, settings) {
    const n=settings.pieces==='custom'?settings.rows*settings.cols:+settings.pieces
    const limit=int(n,1,36,6)
    const plan=[]
    for(let i=0;i<rows.length;i+=limit) plan.push(rows.slice(i,i+limit))
    return plan
  }
  return {themes,arts,names,types,modes,sizes,defaults,presets,isMath,isGenerated,configuredTypes,typeDefaults,basicSpeechModes,basicSpeech,zhRegex,shuffle,uid,int,grouped,regroup,digitRule,generate,makeQ,matches,label,cut}
})()
if(typeof module!=='undefined') module.exports=Core
