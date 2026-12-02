'use strict'
const {names,types,modes,sizes,presets,arts,defaults,int,shuffle,grouped,uid,isGenerated,isMath,configuredTypes,typeDefaults,label,makeQ,matches}=Core
const $=(s,r=document)=>r.querySelector(s)
const $$=(s,r=document)=>[...r.querySelectorAll(s)]
const app=$('#app')
const dialog=$('#dialog')
const key='magic-puzzle-classroom-v1'
const emptyStore=()=>({settings:{...defaults},bank:'five',selected:{},types:{},custom:[],overrides:{},arts:[],favorites:[],groups:[],history:[],album:{},coins:0,stars:0,items:[],pets:[],profile:'',pin:null,host:'',voicePacks:{}})
const storageDb=new Promise(resolve=>{
  if(!('indexedDB' in window)){resolve(null);return}
  const req=indexedDB.open(key,1)
  req.onupgradeneeded=()=>req.result.createObjectStore('data')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>resolve(null)
})
let data=emptyStore(), unlocked=false, prev=[], currentGame=null, timer=null, currentPrint=[], view='', filter='', groupFilter='', topicFilter=''
let selectedDraft=null, recording=null, recordingStream=null, lastFocus=null, saving=Promise.resolve(), shareTask=null
let audioManifest={}
const safe=(s='')=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const options=(pairs,chosen)=>pairs.map(x=>{
  const [v,l]=Array.isArray(x)?x:[x,x]
  return '<option value="'+safe(v)+'" '+(String(v)===String(chosen)?'selected':'')+'>'+safe(l)+'</option>'
}).join('')
const b=(action,label,cls='',value='')=>'<button type="button" class="'+cls+'" data-action="'+action+'" data-value="'+safe(value)+'">'+label+'</button>'
const select=(title,k,values,settings=data.settings)=>'<label>'+title+'<select data-setting="'+k+'">'+options(values,settings[k])+'</select></label>'
const input=(title,k,type='text',attributes='')=>'<label>'+title+'<input data-setting="'+k+'" type="'+type+'" value="'+safe(data.settings[k])+'" '+attributes+'></label>'
const check=(title,k)=>'<label class="check"><input type="checkbox" data-setting="'+k+'" '+(data.settings[k]?'checked':'')+'>'+title+'</label>'
const fld=(name,title,type='text',val='',extra='')=>'<label>'+title+'<input name="'+name+'" type="'+type+'" value="'+safe(val)+'" '+extra+'></label>'
const artList=()=>[...arts,...data.arts]
const rowsOf=(bank=data.bank)=>{
  const base=bank==='custom'?data.custom:BANK[bank]||[]
  return base.map(x=>({...x,...data.overrides[x.id]}))
}
const basicEntries=new Map(BANK.basic.map(row=>[row.id,row]))
const basicEntry=(id)=>basicEntries.has(id)?{...basicEntries.get(id),...data.overrides[id]}:null
const bankTypes=()=>data.types[data.bank]||typeDefaults[data.bank]
const sel=()=>new Set(data.selected[data.bank]??(data.bank==='five'?BANK.five.slice(0,5).map(x=>x.id):[]))
const setSel=(ids)=>{data.selected[data.bank]=[...ids];prev=[];save();renderSelection()}
const permittedImage=(src)=>typeof src==='string'&&(/^(assets\/world-\d+\.webp|assets\/hero\.webp)$/.test(src)||/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src))
const permittedAudio=(src)=>typeof src==='string'&&/^data:audio\/[\w.+-]+(?:;codecs=[\w.+-]+)?;base64,[A-Za-z0-9+/=]+$/.test(src)
function hydrated(value) {return {...emptyStore(),...value,settings:{...defaults,...value?.settings}}}
async function readStorage(){
  try {
    const db=await storageDb
    if(db){
      const result=await new Promise((ok,no)=>{
        const req=db.transaction('data').objectStore('data').get('local')
        req.onsuccess=()=>ok(req.result)
        req.onerror=()=>no(req.error)
      })
      if(result)return hydrated(result)
    }
    return hydrated(JSON.parse(localStorage.getItem(key)||'null')||{})
  } catch {return emptyStore()}
}
function save(){
  $('#wallet').textContent=data.coins
  const snapshot=structuredClone(data)
  saving=saving.catch(()=>{}).then(async ()=>{
    const db=await storageDb
    if(db) await new Promise((ok,no)=>{
      const tx=db.transaction('data','readwrite')
      tx.objectStore('data').put(snapshot,'local')
      tx.oncomplete=ok
      tx.onerror=()=>no(tx.error)
      tx.onabort=()=>no(tx.error)
    })
    else localStorage.setItem(key,JSON.stringify(snapshot))
  }).catch(()=>announce('此裝置無法儲存資料。可在教師中心下載備份。'))
  return saving
}
function pageTitle(heading,detail=''){
  return '<div class="page-title"><h1>'+heading+'</h1>'+(detail?'<p>'+detail+'</p>':'')+'</div>'
}
function announce(msg){
  $('#live').textContent=msg
  const notice=$('#notice')
  if(notice){notice.textContent=msg;notice.hidden=false}
}
function activate(next){
  if(location.hash==='#'+next)route()
  else location.hash=next
}
function openModal(title,body){
  lastFocus=document.activeElement
  dialog.innerHTML='<h2>'+title+'</h2>'+body
  if(!dialog.open)dialog.showModal()
}
function closeModal(){if(dialog.open)dialog.close()}
dialog.addEventListener('close',()=>{stopRecording(true);lastFocus?.focus()})
function home(){
  const hubs=[
    ['國語魔法學院','五上生字、基礎字、注音與拼讀','字','build/five',0],
    ['數學冒險王國','九九乘法、加法、減法與混合挑戰','×','build/times',7],
    ['自訂拼圖工坊','加入文字、圖片與自己的語音','✦','workshop',2],
    ['學習單列印中心','A4 剪貼拼圖、聽音題與答案頁','□','paper',6],
    ['魔法收藏圖鑑','收集金幣、星星、寶箱和魔法寵物','★','album',3],
    ['教師設定中心','管理題庫、常用組別與學習紀錄','⚙','teacher',9]
  ]
  return '<section class="hero"><div class="hero-body"><h1>魔法拼圖<br><span>冒險王</span></h1><p>聽一聽、找一找，拼出你的魔法世界！</p><div class="hero-actions"><a class="button gold" href="#build/five">開始冒險</a><a class="button outline" href="#paper">製作學習單</a></div></div></section>'+
    '<section class="home-section"><div class="section-heading"><h2>選擇你的冒險</h2></div><div class="hub-grid">'+hubs.map(([title,info,icon,url,i])=>'<a class="hub" href="#'+url+'"><span class="hub-art" style="background-image:url(assets/world-'+i+'.webp)"><span class="hub-icon" aria-hidden="true">'+icon+'</span></span><div class="hub-copy"><h3>'+title+'</h3><p>'+info+'</p></div></a>').join('')+'</div></section>'
}
function taiwanVoices(){
  return window.speechSynthesis?.getVoices().filter(voice=>/^zh[-_]TW$/i.test(voice.lang))||[]
}
function basicVoiceOptions(){
  return [['auto','自動（教師音檔優先）'],...taiwanVoices().map(v=>[v.voiceURI,v.name])]
}
function refreshBasicVoiceOptions(){
  const field=$('[data-setting="basicVoice"]')
  if(field)field.innerHTML=options(basicVoiceOptions(),data.settings.basicVoice)
}
function basicSpeechControls(){
  return '<section class="panel"><h2>基礎字報讀</h2><div class="fields">'+
    select('報讀方式','basicSpeechMode',Object.entries(Core.basicSpeechModes))+
    select('播放語音','basicVoice',basicVoiceOptions())+
    '</div><div class="actions">'+b('basic-speech-sample','試聽「月」','','b月')+b('basic-speech-sample','試聽「山」','','b山')+
    '</div><p class="muted">語音清單依這台裝置的臺灣華語語音顯示。</p><p class="muted" id="basic-speech-sample" hidden></p><p class="muted" id="speech-status" role="status"></p></section>'
}
function settingsBoard(){
  const art=data.settings.art
  const fixed=artList().find(x=>x.id===art)
  return '<section class="panel"><h2>拼圖與遊戲</h2><div class="fields">'+
    select('難度','level',Object.keys(presets))+
    select('遊戲模式','mode',Object.entries(modes))+
    select('每關拼片數','pieces',[...Object.keys(sizes),'custom'].map(x=>[x,x==='custom'?'自訂列與欄':x+' 塊']))+
    select('形狀','shape',[['rect','長方形'],['square','正方形'],['strip','長條形'],['jigsaw','凹凸卡榫']])+
    (data.settings.pieces==='custom'?input('橫列','rows','number','min="1" max="6"')+input('直欄','cols','number','min="1" max="6"'):'')+
    select('出題方式','flow',[['ordered','依順序把全部題目分關'],['shuffle','隨機分關完成全部題目'],['sample','抽一關'],['wrong','錯題優先，仍完成全部題目'],['loop','循環複習']])+
    (data.settings.mode==='b'?select('每題選項數','choices',[2,3,4,5,6]):'')+
    (data.settings.mode==='d'?input('倒數秒數','seconds','number','min="5" max="999" list="times-list"')+'<datalist id="times-list"><option value="30"><option value="60"><option value="90"><option value="120"><option value="180"></datalist>':'')+
    select('拼圖圖片','art',[['random','全圖庫隨機'],['mystery','神秘圖片'],['favorite','收藏圖片隨機'],...Core.themes.map((theme,i)=>['theme:'+i,theme+'・隨機']),...artList().map(x=>[x.id,x.name])])+
    '</div>'+(fixed&&permittedImage(fixed.src)?'<img class="art-preview" src="'+fixed.src+'" alt="'+safe(fixed.name)+'">':'')+
    '<div class="actions"><a class="button" href="#assets">管理或上傳圖片</a></div>'+
    '<details class="group"><summary>鷹架與畫面</summary><div class="fields">'+select('拼圖底圖','hint',[['color','彩色'],['pale','淡色'],['mono','黑白'],['silhouette','輪廓'],['blank','空白格線']])+input('答錯幾次提示','hintAfter','number','min="0" max="10"')+input('開局顯示拼片提示數','reveal','number','min="0" max="12"')+'</div><div class="checks">'+
    check('拼片編號提示','indices')+check('排除選錯的選項','exclude')+check('答錯重播語音','repeatVoice')+check('放大文字與選項','big')+check('低刺激模式','low')+check('直式注音','zhVertical')+check('直式加減算式','vertical')+check('寵物陪伴','pet')+'</div></details>'+
    '<details class="group"><summary>報讀、音效與音樂</summary><p class="muted" id="voice-count"></p><div class="checks">'+check('題目報讀','voice')+check('自動播放題目','auto')+check('遊戲音效','sfx')+check('背景音樂','music')+check('啟用未經確認的注音示範音','soundDraft')+'</div><div class="fields">'+input('語音音量','volume','range','min="0" max="1" step=".05"')+input('報讀速度','rate','range','min=".55" max="1.25" step=".05"')+input('音效音量','sfxVolume','range','min="0" max="1" step=".05"')+input('音樂音量','musicVolume','range','min="0" max="1" step=".05"')+'</div></details></section>'
}
function bankPanel(){
  return '<section class="panel"><h2>選擇測驗內容</h2><div class="tabs">'+Object.entries(names).map(([id,n])=>'<a class="button tab" href="#build/'+id+'" aria-pressed="'+(data.bank===id)+'">'+n+'</a>').join('')+'</div><div id="selectors"></div></section>'+
    '<section class="panel"><h2>出題方式</h2><div class="checks">'+configuredTypes(data.bank).map(t=>'<label class="check"><input data-type="'+t+'" type="checkbox" '+(bankTypes().includes(t)?'checked':'')+'>'+types[t]+'</label>').join('')+'</div><p class="muted">勾選多個題型會混合出題。圖片與語音題依教材已有的素材出題。</p></section>'
}
function build(){
  return pageTitle(isMath(data.bank)?'數學冒險王國':data.bank==='custom'?'自訂拼圖工坊':'國語魔法學院','選好考題，再開始遊戲或製作剪貼學習單。')+
    '<div class="columns"><div>'+bankPanel()+'<section class="panel"><h2>題目預覽</h2><p id="notice" class="note" role="status" hidden></p><div class="actions">'+b('preview','預覽或重新出題')+b('save-group','儲存常用設定')+b('share','分享目前任務')+'</div><div id="preview"></div></section></div><div>'+(data.bank==='basic'?basicSpeechControls():'')+settingsBoard()+'<section class="panel"><h2>開始活動</h2><div class="actions">'+b('start','開始電子遊戲','primary')+b('make-paper','製作紙本學習單')+'</div></section></div></div>'
}
function renderSelection(){
  const target=$('#selectors')
  if(!target)return
  if(isGenerated(data.bank)){
    target.innerHTML='<div class="fields">'+input('數字或答案上限','max','number','min="1" max="10000" list="number-limits"')+
      '<datalist id="number-limits">'+[5,10,20,50,100,1000,10000].map(n=>'<option value="'+n+'">').join('')+'</datalist>'+
      select('算式位數','digits',[['any','不限位數'],...['11','21','22','31','32','33','41','42','43','44'].map(n=>[n,n[0]+' 位數與 '+n[1]+' 位數'])])+
      select('進退位','calcRule',[['any','混合'],['none','不進／退位'],['event','進／退位'],...(data.bank==='add'?[]:[['cross','跨零退位']])])+
      input('生成題數','draw','number','min="1" max="324"')+'</div><p class="muted">減法答案為 0 或正數。預覽後可鎖定指定題目。</p>'
    return
  }
  const all=rowsOf()
  target.innerHTML='<div class="fields"><label>搜尋生字、注音、語詞或算式<input id="filter" value="'+safe(filter)+'" type="search" placeholder="輸入關鍵字"></label>'+
    (data.bank==='basic'?'<label>教學狀態<select id="group-filter">'+options([['','全部狀態'],'已教','未教','複習中','待確認'],groupFilter)+'</select></label>':
      data.bank==='times'?input('每道算式出現次數','timesRepeat','number','min="1" max="4"'):'')+
    (data.bank==='zhuyin'?'<label>依注音教材篩選<select id="topic-filter">'+options([['','所有分類'],['sounds','37 個基本符號'],['syllables','完整音節'],...Array.from(grouped(all).keys())],topicFilter)+'</select></label>':'')+
    '</div><div class="toolbar">'+b('all',data.bank==='five'?'全冊選取':'全選')+(data.bank==='zhuyin'?b('all-symbols','選取 37 符號'):'')+b('invert','反向選取')+b('none','清除選取')+b('batch-select','批次貼上選取')+
    (data.bank==='custom'||data.bank==='zhuyin'?'<a href="#workshop" class="button">新增自訂教材</a>':'')+
    '</div><div class="fields"><label>常用範圍<select id="quick-group"><option value="">選擇組別</option>'+options([
      ...BANK.presets.map((x,i)=>['p'+i,x.name]).filter((x,i)=>BANK.presets[i].bank===data.bank),
      ...data.groups.map((x,i)=>['g'+i,x.name]).filter((x)=>data.groups[+x[0].slice(1)].bank===data.bank)
    ],'')+'</select></label></div><p><b id="selection-total"></b></p><div id="row-groups"></div>'
  renderGroups()
}
function visibleRows(){
  let rows=rowsOf()
  const needle=filter.trim().toLowerCase().replaceAll(' ','')
  if(needle)rows=rows.filter(r=>[r.text,r.cue,r.zh].some(v=>String(v||'').toLowerCase().replaceAll(' ','').includes(needle)))
  if(groupFilter&&data.bank==='basic')rows=rows.filter(r=>r.status===groupFilter)
  if(topicFilter&&data.bank==='zhuyin')rows=rows.filter(r=>topicFilter==='sounds'?r.kind==='symbol':topicFilter==='syllables'?r.kind==='syllable':r.group===topicFilter)
  return rows
}
function renderGroups(){
  const target=$('#row-groups')
  if(!target)return
  const expanded=new Set($$('details[open]',target).map(x=>x.dataset.group))
  const all=visibleRows(), chosen=sel()
  $('#selection-total').textContent='已選 '+chosen.size+' 項'
  target.innerHTML=Array.from(grouped(all)).map(([g,list],i)=>{
    const picked=list.filter(r=>chosen.has(r.id)).length
    return '<details class="group" data-group="'+safe(g)+'" '+(expanded.has(g)||filter||topicFilter||i===0?'open':'')+'><summary>'+safe(g)+' <small>'+picked+'／'+list.length+'</small></summary><div class="actions">'+b('select-group',picked===list.length?'取消整組':'選取整組','',g)+'</div><div class="chips">'+list.map(r=>
      '<button type="button" class="chip '+(isMath(data.bank)?'mathchip':'')+'" data-action="pick" data-value="'+safe(r.id)+'" aria-pressed="'+chosen.has(r.id)+'" title="'+safe([r.zh,r.cue,r.status,r.taughtDate].filter(Boolean).join(' · '))+'">'+safe(r.text)+'</button>').join('')+'</div>'+
      (list.some(r=>r.alternates)?'<details><summary>多音字讀音</summary><div class="fields">'+list.filter(r=>r.alternates).map(r=>'<label>'+safe(r.text)+'<select data-reading="'+r.id+'">'+options([r.originalReading||[r.zh,r.cue+' '+r.zh],...r.alternates.map(x=>[x.zh,x.cue+' '+x.zh])],r.zh)+'</select></label>').join('')+'</div></details>':'')+'</details>'
  }).join('')||'<p class="muted">這個範圍沒有題目。</p>'
}
function refreshPicked(focus){
  renderGroups()
  renderPreview()
  if(focus) $$('[data-action="pick"]').find(x=>x.dataset.value===focus)?.focus({preventScroll:true})
}
function allowTeacher(){
  if(!data.pin||unlocked)return true
  openModal('解鎖教師設定','<form id="unlock-form">'+fld('pin','教師 PIN','password','','required autofocus inputmode="numeric"')+'<div class="actions"><button class="primary">解鎖</button>'+b('close','取消')+'</div><p id="modal-note" role="status"></p></form>')
  return false
}
function applySoundMode(){
  document.body.classList.toggle('quiet',!!data.settings.low)
  const voiceCount=$('#voice-count')
  if(voiceCount)voiceCount.textContent='報讀優先使用教師音檔。基本注音採教育部真人錄音，數學用曉臻語音，其他生字與拼讀使用裝置的臺灣華語。'
}
function route(){
  const hash=location.hash.slice(1)||'home'
  const [id,sub]=hash.split('/')
  if(view==='game'&&id!=='game'&&currentGame&&!currentGame.completed){
    saveRecord(false)
    currentGame=null
  }
  view=id
  stopSpeech()
  stopMusic()
  clearInterval(timer)
  timer=null
  closeModal()
  if(['teacher','assets','workshop'].includes(id)&&data.pin&&!unlocked){
    app.innerHTML=pageTitle('教師設定已鎖定')+b('unlock','輸入教師 PIN','primary')
  }else if(id==='build'){
    if(sub&&names[sub]&&data.bank!==sub){data.bank=sub;filter='';groupFilter='';topicFilter='';prev=[];save()}
    app.innerHTML=build()
    renderSelection()
    renderPreview()
  }else if(id==='paper'){
    app.innerHTML=paperPage();renderPrint()
  }else if(id==='game'&&currentGame){renderGame();beginClock()}
  else if(id==='album')app.innerHTML=album()
  else if(id==='teacher')app.innerHTML=teacher()
  else if(id==='assets')app.innerHTML=assetsPage()
  else if(id==='workshop')app.innerHTML=workshop()
  else if(id==='listen')renderListen(hash.slice(7))
  else if(id==='task')renderTask(hash.slice(5))
  else {view='home';app.innerHTML=home()}
  $$('nav a').forEach(a=>a.getAttribute('href')==='#'+view?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'))
  applySoundMode()
  fillBuiltin()
  $('#wallet').textContent=data.coins
  app.focus({preventScroll:true})
  window.scrollTo(0,0)
}
function renderPreview(){
  const box=$('#preview')
  if(!box)return
  box.innerHTML=prev.length?'<p class="muted">共 '+prev.length+' 題</p><ol id="preview-list">'+prev.map((x,i)=>'<li>'+safe(x.question.kind==='audio'?'聽語音':label(x.question))+' 配對 '+safe(label(x.answer))+
    ' <small>'+safe(data.bank==='basic'?x.speech:x.cue||types[x.type])+'</small> '+b('sample-speech','🔊','',i)+
    (isGenerated(data.bank)?' '+b('lock-row',x.locked?'已鎖定':'鎖定','',i)+' '+b('regen-row','換題','',i):'')+'</li>').join('')+'</ol>':''
}
function wrongWeights(){
  const result={}
  for(const rec of data.history)for(const q of rec.wrong||[])result[q.rowId]=(result[q.rowId]||0)+q.wrong
  return result
}
function createPreview(reload=false){
  const settings=data.settings, bank=data.bank, picked=sel(), useTypes=bankTypes()
  if(!useTypes.length){announce('先勾選至少一個題型。');return false}
  if(prev.length&&!reload)return true
  const locked=isGenerated(bank)&&reload?prev.filter(x=>x.locked):[]
  let rows=isGenerated(bank)?Core.generate(bank,settings,Math.max(1,settings.draw-locked.length),new Set(locked.map(x=>x.rowId)),new Set(locked.map(x=>+x.answer.value))):rowsOf(bank).filter(x=>picked.has(x.id))
  if(isGenerated(bank)&&settings.draw<=locked.length)rows=[]
  if(bank==='times')rows=Array.from({length:settings.timesRepeat},()=>rows).flat()
  if(settings.flow==='shuffle'||settings.flow==='sample')rows=shuffle(rows)
  if(settings.flow==='wrong'){
    const weights=wrongWeights()
    rows.sort((a,b)=>(weights[b.id]||0)-(weights[a.id]||0))
  }
  const next=[], skipped=[]
  function recentDuplicate(q,candidate){
    return candidate.some(x=>matches(x,q)||matches(q,x))
  }
  const limit=settings.pieces==='custom'?settings.rows*settings.cols:+settings.pieces
  for(const row of rows){
    const fit=shuffle(useTypes).map(t=>makeQ(row,t,bank==='basic'?settings.basicSpeechMode:null)).filter(Boolean)
    if(!fit.length){skipped.push(row.text);continue}
    const batch=next.slice(next.length-next.length%limit)
    next.push(fit.find(q=>!recentDuplicate(q,batch))||fit[0])
  }
  let result=[...next]
  for(const q of locked)result.splice(Math.min(prev.indexOf(q),result.length),0,q)
  if(settings.flow==='sample')result=result.slice(0,limit)
  if(!result.length){prev=[];renderPreview();announce(rows.length?'勾選的教材缺少指定題型所需的圖片或注音。':'請選題目，或放寬數字範圍與進退位條件。');return false}
  prev=result
  renderPreview()
  if(skipped.length)announce('有 '+skipped.length+' 項缺少該題型的素材，已使用 '+result.length+' 題。')
  else if(isGenerated(bank)&&result.length<settings.draw&&settings.flow!=='sample')announce('依目前條件共找到 '+result.length+' 題。')
  else {const notice=$('#notice');if(notice)notice.hidden=true}
  return true
}
function selectedArt(settings=data.settings){
  const list=artList(), pick=settings.art
  const named=list.find(x=>x.id===pick)
  if(named)return named
  if(pick==='favorite')return shuffle(list.filter(x=>data.favorites.includes(x.id)))[0]||shuffle(arts)[0]
  if(pick.startsWith('theme:')){
    const name=Core.themes[+pick.split(':')[1]]
    return shuffle(list.filter(x=>x.theme===name))[0]||shuffle(arts)[0]
  }
  return shuffle(list)[0]||arts[0]
}
function getLayout(qs,settings){
  let [rows,cols]=Core.regroup(qs.length,settings)
  if(settings.shape==='strip'&&qs.length>1&&settings.pieces!=='custom'){
    cols=Math.min(cols,3)
    while(qs.length%cols&&cols>1)cols--
    rows=Math.ceil(qs.length/cols)
  }
  return {rows,cols,count:rows*cols}
}
function sliceStyle(art,i,{rows,cols}){
  if(!permittedImage(art.src))return ''
  const x=cols<=1?0:(i%cols)*100/(cols-1), y=rows<=1?0:Math.floor(i/cols)*100/(rows-1)
  return '--slice:url('+art.src+');--pos:'+x+'% '+y+'%;--size:'+cols*100+'% '+rows*100+'%'
}
function symbolHtml(value,vertical){
  if(!vertical)return safe(value)
  const stripped=String(value).replace(/[˙ˊˇˋ]/g,'')
  const tone=String(value).match(/[˙ˊˇˋ]/)?.[0]
  return '<span class="vertical-zh">'+(tone==='˙'?'<span class="light">˙</span>':'')+[...stripped].map(c=>'<span>'+safe(c)+'</span>').join('')+(tone&&tone!=='˙'?'<span class="tone">'+tone+'</span>':'')+'</span>'
}
function display(obj,s=data.settings){
  if(!obj)return ''
  const {kind,value,alt}=obj
  if(kind==='image'&&permittedImage(value))return '<span class="prompt-value"><img src="'+value+'" alt="'+safe(alt||'題目圖片')+'"></span>'
  if(kind==='emoji')return '<span class="prompt-value emoji" role="img" aria-label="'+safe(alt)+'">'+safe(value)+'</span>'
  if(kind==='zh'||(kind==='text'&&Core.zhRegex.test(value)))return '<span class="prompt-value zh">'+symbolHtml(value,s.zhVertical)+'</span>'
  if(kind==='array'){
    const {a,b,sign}=value
    if(sign==='×'||a+b<=40){
      const cols=sign==='×'?b:Math.min(8,a+b||1)
      const n=sign==='×'?a*b:sign==='−'?a:a+b
      return '<span class="dot-array" role="img" aria-label="'+safe(alt)+'" style="grid-template-columns:repeat('+cols+',auto)">'+Array.from({length:n},(_,i)=>'<i style="'+(i>=a&&sign==='+'?'color:#19815a':i>=a-b&&sign==='−'?'opacity:.32;outline:1px solid #b8454d':'')+'"></i>').join('')+'</span>'
    }
    return '<span class="prompt-value math">'+safe(alt)+'</span>'
  }
  if(kind==='math'&&s.vertical&&/^(\d+)\s([+−])\s(\d+)$/.test(value)){
    const parts=value.split(' ')
    return '<span class="prompt-value math"><span class="vertical-math"><span>'+parts[0]+'</span><span>'+parts[1]+' '+parts[2]+'</span></span></span>'
  }
  return '<span class="prompt-value '+(kind==='math'?'math':'')+'">'+safe(value)+'</span>'
}
let activeAudio=null, utterance=null, backing=null, lastSpeechId=0, lastSpoken=''
function stopSpeech(){
  lastSpeechId++
  if(activeAudio){activeAudio.pause();activeAudio=null}
  if('speechSynthesis' in window)speechSynthesis.cancel()
  utterance=null
  if(backing)backing.volume=data.settings.musicVolume
}
function stopMusic(){
  if(backing){backing.pause();backing=null}
}
function music(){
  if(!currentGame?.settings.music||currentGame.settings.low||backing)return
  backing=new Audio('assets/music.wav')
  backing.loop=true
  backing.volume=currentGame.settings.musicVolume
  backing.play().catch(()=>stopMusic())
}
function sound(name){
  const s=currentGame&&view==='game'?currentGame.settings:data.settings
  if(!s.sfx)return
  const audio=new Audio('assets/'+name+'.wav')
  audio.volume=s.low?s.sfxVolume*.35:s.sfxVolume
  audio.play().catch(()=>{})
}
function speechStatus(message){
  lastSpoken=message
  const box=$('#speech-status')
  if(box)box.textContent=message
  $('#live').textContent=message
}
function speech(q,force=false){
  const s=currentGame&&view==='game'?currentGame.settings:data.settings
  if(!s.voice&&!force){speechStatus('報讀已關閉');return}
  const override=data.overrides[q.rowId]||{}
  const basic=basicEntry(q.rowId)
  const chosenVoice=basic&&data.settings.basicVoice!=='auto'?taiwanVoices().find(v=>v.voiceURI===data.settings.basicVoice):null
  const recordingText=basic&&(basic.audioSpeech||basic.speech||basic.cue||basic.text)
  const recorded=basic?(q.draftAudio??(!chosenVoice&&recordingText===q.speech?basic.audio:'')):q.audio||override.audio
  const clip=audioManifest[q.voiceKey]
  const asset=clip&&(!clip.text||q.speech===clip.text)?clip:null
  stopSpeech()
  const stamp=lastSpeechId
  const restore=()=>{
    if(stamp!==lastSpeechId)return
    if(backing)backing.volume=s.musicVolume
  }
  if(backing)backing.volume=s.musicVolume*.22
  function device(){
    if(stamp!==lastSpeechId)return
    if(q.symbol&&!s.soundDraft){speechStatus('此注音等待老師確認音檔，請由老師報讀。');restore();return}
    if(!q.speech||!('speechSynthesis' in window)){
      speechStatus('本裝置暫無口語報讀，請由老師報讀。');restore();return
    }
    const voices=taiwanVoices()
    const voice=chosenVoice||voices.find(v=>/曉臻|HsiaoChen/i.test(v.name))||
      voices.find(v=>/美佳|Meijia/i.test(v.name))||voices[0]
    if(!voice){speechStatus('此裝置沒有臺灣華語語音，請由老師報讀或補上音檔。');restore();return}
    utterance=new SpeechSynthesisUtterance(q.speech)
    utterance.lang='zh-TW'
    utterance.voice=voice
    utterance.rate=s.rate
    utterance.volume=s.volume
    utterance.onend=restore
    utterance.onerror=()=>{
      if(stamp!==lastSpeechId)return
      restore();speechStatus('裝置語音暫時無法播放，請由老師報讀。')
    }
    speechStatus('裝置語音 · '+voice.name+(q.symbol?'（未確認示範）':''))
    speechSynthesis.speak(utterance)
  }
  const src=permittedAudio(recorded)?recorded:asset&&(!q.symbol||asset.verified||s.soundDraft)&&/^voice\/[\p{L}\p{N}_.-]+\.mp3$/u.test(asset.file)?asset.file:null
  const spokenMath=String(q.speech||'').match(/^(\d+) (加|減|乘以) (\d+)$/)
  let chain=src?[src]:[]
  if(!src&&spokenMath){
    const index={'加':14,'減':15,'乘以':16}[spokenMath[2]]
    const parts=[...numberTokens(+spokenMath[1]),index,...numberTokens(+spokenMath[3])]
    const files=parts.map(n=>audioManifest['token-'+n]?.file)
    if(files.every(Boolean))chain=files
  }
  if(!chain.length){device();return}
  function playNext(){
    if(stamp!==lastSpeechId)return
    const next=chain.shift()
    if(!next){restore();return}
    const player=new Audio(next)
    activeAudio=player
    player.playbackRate=s.rate
    player.volume=s.volume
    player.onended=playNext
    player.play().catch(device)
  }
  speechStatus(src&&permittedAudio(recorded)?'教師音檔':asset?.source==='moe'?'教育部《國語注音符號手冊》真人錄音':'曉臻・臺灣華語')
  playNext()
}
function numberTokens(value){
  if(value<=9)return [value]
  const digits=[...String(value)].map(Number), result=[]
  let gap=false
  for(let i=0;i<digits.length;i++){
    const digit=digits[i], power=digits.length-1-i
    if(!digit){gap=result.length>0;continue}
    if(gap){result.push(0);gap=false}
    if(!(digit===1&&i===0&&power===1))result.push(digit)
    if(power>0)result.push(9+power)
  }
  return result
}
function makeGame(qs=prev,overrides={}){
  const settings={...data.settings,...overrides.settings}
  const all=Core.cut(qs,settings)
  currentGame={settings,rounds:all,round:0,bank:overrides.bank||data.bank,art:overrides.art||selectedArt(settings),
    matched:new Set(),used:new Set(),distracted:new Map(),counts:new Map(),selected:null,results:[],
    wrong:0,plays:0,hints:0,first:0,total:0,roundCoins:0,runCoins:0,streak:0,star:0,
    start:Date.now(),startRound:Date.now(),remaining:settings.seconds*1000,clockStart:null,paused:false,timeout:false,finishedRound:false,
    completed:false,recorded:false,questName:overrides.name||names[data.bank],optionIds:[],order:[],artLocked:!!overrides.art,unlimited:false}
  initRound()
  activate('game')
  music()
}
function initRound(){
  const g=currentGame
  g.qs=g.rounds[g.round]
  g.order=shuffle(g.qs)
  g.optionIds=[]
  g.matched=new Set()
  g.used=new Set()
  g.distracted=new Map()
  g.counts=new Map()
  g.selected=null
  g.finishedRound=false
  g.paused=false
  g.timeout=false
  g.unlimited=false
  g.remaining=g.settings.seconds*1000
  g.clockStart=null
  g.roundCoins=0
  g.startRound=Date.now()
  g.feedback=''
  g.lastIndex=null
  g.lastPlayed=null
  g.choiceIndex=-1
  lastSpoken=''
}
const speaker=(i,large=false)=>'<button type="button" class="speaker '+(large?'large':'')+'" data-action="game-speech" data-value="'+i+'" aria-label="播放第 '+(i+1)+' 題">🔊</button>'
function gameLayout(){
  const g=currentGame,s=g.settings
  const layout=getLayout(g.qs,s)
  const hide=s.hint==='blank'||s.art==='mystery'||s.low
  const complete=g.matched.size===g.qs.length&&!s.low
  const kind=layout.cols>=5?' compact':''
  const style='--cols:'+layout.cols+';--piece-aspect:'+pieceAspect(g.art,layout,s.shape)
  const board='<div class="board '+(complete?'complete ':'')+s.hint+kind+'" style="'+style+'">'+Array.from({length:layout.count},(_,i)=>{
    const q=g.qs[i], solved=g.matched.has(i), visible=i<s.reveal, css=' style="'+sliceStyle(g.art,i,layout)+'"'
    if(!q)return '<div class="slot '+(complete?'solved':'')+'"'+css+' aria-hidden="true"></div>'
    if(solved)return '<div class="slot solved '+(g.lastIndex===i?'just-solved':'')+'"'+css+' role="img" aria-label="第 '+(i+1)+' 題已完成"></div>'
    const cue=q.cue&&q.type!=='hear-char'?'<small class="cue">'+safe(q.cue)+'</small>':''
    const isAudio=q.question.kind==='audio'
    const icon=s.mode==='b'?'<span aria-hidden="true">✧</span>':isAudio?speaker(i):display(q.question,s)
    return '<div class="slot '+(s.shape==='jigsaw'?'jigsaw':'')+'"'+css+' data-slot="'+i+'" tabindex="'+(s.mode==='b'?'-1':'0')+'" role="group" aria-label="第 '+(i+1)+' 題'+(q.question.kind==='audio'?'，聽音':'')+'">'+
      ((!hide||visible)&&(!s.low||visible)?'<span class="hint-image"></span>':'')+(s.indices?'<span class="num">'+(i+1)+'</span>':'')+
      icon+(s.mode==='b'?'':cue)+(s.mode!=='b'&&!isAudio&&s.voice?'<button type="button" class="small-speaker" data-action="game-speech" data-value="'+i+'" aria-label="播放第 '+(i+1)+' 題">🔊</button>':'')+'</div>'
  }).join('')+'</div>'
  const i=activeQuestion()
  if(s.mode==='b'&&!g.finishedRound)buildChoices(i)
  const qs=s.mode==='b'?g.optionIds:g.order
  const choiceCols=s.mode==='b'?Math.min(3,qs.length):layout.cols
  const allowed=Math.max(1,choiceCols)
  const tiles='<div class="tiles '+kind+'" style="--cols:'+allowed+';--piece-aspect:'+pieceAspect(g.art,layout,s.shape)+'">'+qs.map(q=>{
    const index=q.fake?i:g.qs.indexOf(q)
    const wrong=g.distracted.get(i)?.has(q.qid)
    return '<button type="button" class="tile '+(g.used.has(q.qid)?'used ':'')+(wrong?'excluded ':'')+(s.shape==='jigsaw'?'jigsaw':'')+'" data-tile="'+safe(q.qid)+'" aria-pressed="'+(g.selected===q.qid)+'" '+(wrong&&s.exclude&&s.mode==='b'?'disabled':'')+' style="'+sliceStyle(g.art,index,layout)+'">'+
      (!hide&&!q.fake?'<span class="piece-image"></span>':'')+display(q.answer,s)+(s.indices&&!q.fake?'<span class="num">'+(index+1)+'</span>':'')+'</button>'
  }).join('')+'</div>'
  return '<section class="game-layout '+(s.big?'big':'')+'"><div class="game-panel"><h2>拼圖底板</h2>'+board+'</div><div class="game-panel"><h2>'+ (s.mode==='b'?'選出答案':'答案拼片')+'</h2>'+
    (s.mode==='b'&&!g.finishedRound?'<div class="one-question">'+(g.qs[i].question.kind==='audio'?speaker(i,true):display(g.qs[i].question,s))+
    (g.qs[i].cue&&g.qs[i].type!=='hear-char'?'<small class="cue">'+safe(g.qs[i].cue)+'</small>':'')+'</div>':'')+tiles+
    '<p class="game-feedback pet" id="game-feedback" role="status">'+(s.pet?'✦ ':'')+safe(g.feedback||'')+'</p><p class="muted" id="speech-status">'+safe(lastSpoken)+'</p></div></section>'
}
function activeQuestion(){return currentGame.qs.findIndex((_,i)=>!currentGame.matched.has(i))}
function buildChoices(i){
  if(i<0)return
  const g=currentGame, q=g.qs[i]
  if(g.choiceIndex===i&&g.optionIds.length)return
  const n=int(g.settings.choices,2,6)
  let pool=[...g.qs,...rowsOf(g.bank).map(row=>makeQ(row,q.type)).filter(Boolean)]
  const selected=[q]
  pool=shuffle(pool.filter(x=>!matches(q,x)&&x.answer.kind===q.answer.kind))
  for(const x of pool){
    if(selected.length===n)break
    if(!selected.some(r=>r.answerKey===x.answerKey))selected.push({...x,qid:uid(),fake:true})
  }
  const fallback=q.answer.kind==='math'?(q.type==='answer-math'?[0,1,2,3,4,5].map(x=>(+q.question.value+x+1)+' + 0'):[-2,-1,1,2,3,4,5,6,7].map(x=>+q.answer.value+x).filter(x=>x>=0).map(String)):
    /^[ㄅ-ㄩ˙ˊˇˋ]+$/u.test(String(q.answer.value))?BANK.zhuyin.slice(0,37).map(r=>r.text):
    q.answer.kind==='emoji'?['✨','🎨','🦋','🐢','🪁','🌈']:q.answer.kind==='image'?[]:['山','水','火','日','月','口','田']
  for(const value of shuffle(fallback)){
    if(selected.length===n)break
    if(selected.some(r=>r.answerKey===value))continue
    selected.push({qid:uid(),answer:{kind:q.answer.kind,value,alt:q.answer.kind==='emoji'?'其他圖案':''},answerKey:value,fake:true})
  }
  if(q.answer.kind==='image'){
    for(const art of arts){
      if(selected.length>=n)break
      if(selected.some(r=>r.answerKey===art.src))continue
      selected.push({qid:uid(),answer:{kind:'image',value:art.src,alt:'其他圖片'},answerKey:art.src,fake:true})
    }
  }
  g.choiceIndex=i
  g.optionIds=shuffle(selected)
}
function renderGame(){
  const g=currentGame,s=g.settings
  document.body.classList.toggle('quiet',!!s.low)
  const status=g.timeout?'時間到':g.paused?'已暫停':g.finishedRound?'拼圖完成':''
  if(g.completed){
    app.innerHTML=pageTitle('冒險任務完成！')+'<div class="panel celebrate"><img class="summary-art" src="'+g.art.src+'" alt="'+safe(g.art.name)+'"><p>這次完成 '+g.total+' 題，獲得 <b>'+g.runCoins+'</b> 金幣和 <b>'+g.star+'</b> 顆星星。</p><div class="actions">'+b('game-again','再玩一次','primary')+'<a class="button" href="#album">查看收藏</a><a class="button" href="#home">回首頁</a></div></div>'
    return
  }
  app.innerHTML='<div class="game-header"><h1>'+safe(g.questName)+'</h1><div class="toolbar"><a class="button" href="#home">回首頁</a>'+b('game-restart','重新開始')+(!g.finishedRound?b('game-pause',g.paused?'繼續遊戲':'暫停'):'')+'</div></div>'+
    '<div class="game-meta"><span>第 '+(g.round+1)+'／'+g.rounds.length+' 關</span><span>拼好 '+g.matched.size+'／'+g.qs.length+' 塊</span><span>🪙 '+data.coins+'</span>'+
    (s.mode==='d'&&!g.unlimited?'<span id="clock">⏱ '+Math.ceil(g.remaining/1000)+' 秒</span>':'')+
    '<progress max="'+g.qs.length+'" value="'+g.matched.size+'" aria-label="本關進度"></progress></div>'+
    (g.finishedRound?'<div class="panel celebrate"><h2>拼圖完成！</h2><p>'+safe(g.art.name)+'已加入收藏，這一關獲得 '+g.roundCoins+' 金幣。</p><div class="actions">'+
      b('chest',g.chestOpened?'寶箱已開啟':'開啟魔法寶箱','gold')+b('advance',g.round+1<g.rounds.length?'下一關':s.flow==='loop'?'繼續複習':'完成任務','primary')+
      (s.flow==='loop'&&g.round+1===g.rounds.length?b('finish','完成任務'):'')+'</div></div>':
      g.paused||g.timeout?'<div class="panel"><h2>'+status+'</h2><p>已完成的拼片和作答紀錄會保留。</p><div class="actions">'+b('game-continue','繼續完成','primary')+b('game-restart','重新挑戰')+'</div></div>':'')+
    '<div class="game-toolbar actions">'+(!g.paused&&!g.timeout&&!g.finishedRound?b('game-replay','🔊 重播語音')+b('game-hint','看提示'):'')+'</div>'+
    '<div '+(g.paused||g.timeout?'inert':'')+'>'+gameLayout()+'</div>'
}
function pieceAspect(art,l,shape){
  if(shape==='square')return '1'
  if(shape==='strip')return '2.6'
  const ratio=art.ratio||1.5
  return Math.min(4,Math.max(.4,ratio*l.rows/l.cols))
}
function beginClock(){
  const g=currentGame
  if(!g||view!=='game'||g.settings.mode!=='d'||g.unlimited||g.finishedRound||g.paused||g.timeout||timer)return
  g.clockStart=Date.now()
  timer=setInterval(()=>{
    if(g.paused||g.timeout||g.finishedRound||view!=='game')return
    const remain=Math.max(0,g.remaining-(Date.now()-g.clockStart))
    const clock=$('#clock')
    if(clock)clock.textContent='⏱ '+Math.ceil(remain/1000)+' 秒'
    if(remain<=0){pauseClock();g.timeout=true;stopSpeech();stopMusic();renderGame();saveRecord(false)}
  },180)
}
function pauseClock(){
  const g=currentGame
  if(g?.clockStart){g.remaining=Math.max(0,g.remaining-(Date.now()-g.clockStart));g.clockStart=null}
  clearInterval(timer)
  timer=null
}
function tryAnswer(i,id){
  const g=currentGame
  if(!g||g.paused||g.timeout||g.finishedRound||g.matched.has(i)||g.used.has(id))return
  const question=g.qs[i]
  const candidate=(g.settings.mode==='b'?g.optionIds:g.order).find(q=>q.qid===id)
  if(!question||!candidate)return
  g.selected=null
  if(matches(question,candidate)){
    const attempts=g.counts.get(i)||0
    if(attempts===0)g.first++
    g.total++
    g.streak++
    g.matched.add(i)
    g.used.add(id)
    g.lastIndex=i
    const coins=g.settings.coins+(g.streak%3===0?g.settings.streak:0)
    data.coins+=coins;g.roundCoins+=coins;g.runCoins+=coins
    g.feedback='答對了！獲得 '+coins+' 枚金幣。'
    if(g.matched.size===g.qs.length){
      g.finishedRound=true
      pauseClock()
      stopSpeech()
      stopMusic()
      data.coins+=g.settings.bonus
      g.roundCoins+=g.settings.bonus;g.runCoins+=g.settings.bonus
      const previous=data.album[g.art.id]
      data.album[g.art.id]={date:new Date().toISOString(),count:(previous?.count||0)+1,art:g.art}
      const won=Math.round(g.first*100/g.total)>=g.settings.starRate?3:2
      data.stars+=won;g.star+=won
      g.chestOpened=false
      sound('win')
    }else{
      sound('snap')
      window.setTimeout(()=>sound(g.streak%3===0?'streak':'coin'),100)
    }
    renderGame()
    if(g.finishedRound)saveRecord(false)
    else if(g.settings.auto)playGame(activeQuestion(),false)
    celebrateTile(i,g.finishedRound)
  }else{
    const count=(g.counts.get(i)||0)+1
    g.counts.set(i,count)
    g.wrong++
    g.streak=0
    const result=g.results.find(x=>x.rowId===question.rowId&&x.type===question.type)
    if(result)result.wrong++
    else g.results.push({...question,wrong:1})
    if(g.settings.exclude&&g.settings.mode==='b'){
      if(!g.distracted.has(i))g.distracted.set(i,new Set())
      g.distracted.get(i).add(id)
    }
    g.feedback='再試一次，你可以重聽題目。'
    if(g.settings.hintAfter&&count>=g.settings.hintAfter){
      g.hints++
      g.feedback='提示：'+hintText(question)
    }
    sound('wrong')
    renderGame()
    $$('[data-tile]').find(x=>x.dataset.tile===id)?.classList.add('wrong')
    if(g.settings.repeatVoice)playGame(i,false)
    else if(g.settings.voice&&audioManifest['token-17'])setTimeout(()=>{if(currentGame===g&&!g.paused&&!g.finishedRound&&g.feedback.startsWith('再試一次'))speech({speech:'再試一次',voiceKey:'token-17'})},180)
  }
  save()
}

function celebrateTile(index, round){
  if(currentGame.settings.low||matchMedia('(prefers-reduced-motion:reduce)').matches)return
  const slot=$$('.board .slot')[index]
  if(!slot)return
  const rect=slot.getBoundingClientRect()
  const sparkle=document.createElement('span')
  sparkle.className=round?'burst big-burst':'burst'
  sparkle.setAttribute('aria-hidden','true')
  sparkle.style.left=(rect.left+rect.width/2)+'px'
  sparkle.style.top=(rect.top+rect.height/2)+'px'
  sparkle.textContent=round?'✦ ★ ✦':'✦ +🪙'
  document.body.append(sparkle)
  setTimeout(()=>sparkle.remove(),680)
}
function hintText(q){
  if(q.cue)return q.cue
  if(q.type.startsWith('array-'))return q.question.alt
  if(q.answer.kind==='image'||q.answer.kind==='emoji')return '看看與「'+q.answer.alt+'」相關的圖片。'
  return '找找「'+label(q.answer)+'」這張拼片。'
}
function playGame(i,count=true){
  const g=currentGame,q=g?.qs[i]
  if(!q||g.paused||g.timeout||g.finishedRound)return
  if(count)g.plays++
  g.lastPlayed=i
  speech(q)
}
function saveRecord(completed){
  const g=currentGame
  if(!g||(!g.total&&!g.wrong&&!g.plays))return
  const namesList=[...new Set(g.rounds.flat().map(q=>q.recordName))]
  const record={id:g.recordId||(g.recordId=uid()),date:new Date().toISOString(),profile:data.profile,bank:g.bank,name:g.questName,
    planned:g.rounds.flat().length,answered:g.total,first:g.first,wrong:g.results,errors:g.wrong,replays:g.plays,hints:g.hints,
    elapsed:Math.max(0,Math.floor((Date.now()-g.start)/1000)),nameList:namesList,completed}
  const old=data.history.findIndex(x=>x.id===record.id)
  if(old<0)data.history.unshift(record)
  else data.history[old]=record
  if(data.history.length>150)data.history.length=150
  save()
}
function advance(finish=false){
  const g=currentGame
  if(!g?.finishedRound)return
  if(g.round+1<g.rounds.length&&!finish){g.round++;if(!g.artLocked)g.art=selectedArt(g.settings);initRound();renderGame();beginClock();music();if(g.settings.auto)playGame(0,false);return}
  if(g.settings.flow==='loop'&&!finish){
    g.round=0;initRound();renderGame();beginClock();music();if(g.settings.auto)playGame(0,false);return
  }
  if(g.completed)return
  g.completed=true
  data.coins+=g.settings.mission
  g.runCoins+=g.settings.mission
  saveRecord(true)
  save()
  renderGame()
}
let drag=null
app.addEventListener('pointerdown',e=>{
  const tile=e.target.closest('[data-tile]'),g=currentGame
  if(!tile||!g||view!=='game'||g.paused||g.timeout||g.finishedRound||['b','c'].includes(g.settings.mode)||e.button!==0||!e.isPrimary)return
  drag={tile,id:tile.dataset.tile,x:e.clientX,y:e.clientY,pointer:e.pointerId,moved:false}
  tile.setPointerCapture(e.pointerId)
})
app.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.pointer)return
  if(!drag.moved&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<8)return
  if(!drag.moved){
    drag.moved=true
    drag.ghost=drag.tile.cloneNode(true)
    drag.ghost.classList.add('ghost')
    drag.ghost.style.width=drag.tile.offsetWidth+'px'
    drag.ghost.style.height=drag.tile.offsetHeight+'px'
    drag.ghost.setAttribute('aria-hidden','true')
    drag.ghost.tabIndex=-1
    document.body.append(drag.ghost)
    drag.tile.classList.add('drag-origin')
    sound('pick')
  }
  drag.ghost.style.left=e.clientX+'px'
  drag.ghost.style.top=e.clientY+'px'
  drag.hover?.classList.remove('drop-hover')
  drag.hover=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slot]')
  drag.hover?.classList.add('drop-hover')
})
let blockClick=0
function finishDrag(e,cancel=false){
  if(!drag||drag.pointer!==e.pointerId)return
  const d=drag
  drag=null
  if(!d.moved)return
  blockClick=Date.now()+380
  d.ghost.remove()
  d.tile.classList.remove('drag-origin')
  d.hover?.classList.remove('drop-hover')
  if(!cancel&&d.hover)tryAnswer(+d.hover.dataset.slot,d.id)
}
app.addEventListener('pointerup',finishDrag)
app.addEventListener('pointercancel',e=>finishDrag(e,true))
app.addEventListener('keydown',e=>{
  const slot=e.target.closest('[data-slot]')
  if(e.target!==slot||!slot||!['Enter',' '].includes(e.key))return
  e.preventDefault()
  clickSlot(+slot.dataset.slot)
})
function clickSlot(i){
  const g=currentGame
  if(!g||g.paused||g.timeout||g.finishedRound||g.settings.mode==='b')return
  if(g.selected)tryAnswer(i,g.selected)
  else playGame(i)
}
function paperPage(){
  return pageTitle('學習單列印中心','電子遊戲和紙本使用相同的題目。每關各有一組可剪貼的拼圖。')+
    '<div class="columns"><div><section class="panel"><h2>列印預覽</h2><div class="actions">'+b('render-paper','更新預覽','primary')+b('print','一鍵列印')+b('pdf','下載 PDF')+b('png','下載 PNG')+
    '<a class="button" href="#build/'+data.bank+'">更改題目</a></div><p id="notice" class="note" role="status" hidden></p><div id="paper-preview"></div></section></div><div><section class="panel"><h2>紙本設定</h2><div class="fields">'+
    input('學習單名稱','boardTitle','text','maxlength="60"')+select('拼圖排版','paperMode',[['single','單頁剪貼'],['double','雙頁大格']])+
    select('A4 方向','orient',[['portrait','直式'],['landscape','橫式']])+select('用色','color',[['color','彩色'],['gray','黑白'],['ink','省墨']])+
    select('拼片大小','paperSize',[['auto','配合紙張'],['compact','精簡'],['large','放大']])+input('字體大小（pt）','font','number','min="12" max="42"')+
    input('剪裁線粗細（mm）','cut','number','min=".2" max="1" step=".05"')+input('拼片間距（mm）','space','number','min="0" max="4" step=".1"')+
    input('生成份數','copies','number','min="1" max="5"')+select('多份版本','variant',[['image','換圖片，沿用題目'],['questions','同圖片，重新安排題目']])+
    select('紙本報讀連結','qr',[['none','老師現場報讀'],['whole','共同 QR Code'],['each','每題個別 QR Code']])+
    '</div><div class="checks">'+check('保留聽音題','listen')+check('姓名欄','name')+check('日期欄','date')+check('教師答案頁與報讀稿','key')+'</div>'+
    '<p class="muted">聽音題可看題號請老師報讀。啟用 QR Code 時，掃描後開啟編號語音頁面。</p></section></div></div>'
}
const cleanEntry=(q)=>({rowId:q.rowId,speech:q.speech,voiceKey:q.voiceKey,symbol:q.symbol})
function encode(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value))
  return btoa(Array.from(bytes,x=>String.fromCharCode(x)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
}
function decode(value,max=1000000){
  if(!value||value.length>max||!/^[\w-]+$/.test(value))throw Error('連結格式無效')
  const s=atob(value.replaceAll('-','+').replaceAll('_','/'))
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(s,c=>c.charCodeAt(0))))
}
function hostedBase(){
  const input=data.host||(/^https?:$/.test(location.protocol)&&!['localhost','127.0.0.1'].includes(location.hostname)?location.href.split('#')[0]:'')
  if(!input)return ''
  try{
    const url=new URL(input)
    if(!['https:','http:'].includes(url.protocol))return ''
    url.hash=''
    return url.href
  }catch{return ''}
}
function qrImg(base,questions){
  try{
    const compact=questions.map((q,i)=>[q.rowId,q.speech,q.voiceKey,q.symbol?1:0,q.paperNumber||i+1])
    const url=base+'#listen/'+encode(compact)
    const code=qrcode(0,'M')
    code.addData(url)
    code.make()
    return '<a href="'+safe(url)+'"><img class="qr" src="'+code.createDataURL(4,16)+'" alt="掃描播放題目"></a>'
  }catch{return '<small>連結過長，請使用個別 QR Code 或報讀稿。</small>'}
}
function paperMetrics(layout,s,half,extra=0){
  const land=s.orient==='landscape'
  const width=land?297:210, height=land?210:297
  const paperBody=height-16
  const maxHeight=Math.max(40,paperBody-27-extra)
  const gap=+s.space
  const cellW=(width-16-(layout.cols-1)*gap)/layout.cols
  const desired=s.shape==='square'?cellW:s.shape==='strip'?cellW/2.6:cellW/1.45
  const gridBudget=half?(maxHeight-16)/2:maxHeight-4
  const limit=(gridBudget-(layout.rows-1)*gap)/layout.rows
  const preferred=s.paperSize==='compact'?desired*.76:s.paperSize==='large'?desired*1.22:desired
  const cell=Math.max(9,Math.min(preferred,limit))
  const size=Math.min(+s.font,Math.floor(cell*1.65))
  return {'--paper-w':width+'mm','--paper-h':height+'mm','--cols':layout.cols,'--space':gap+'mm','--cut':s.cut+'mm','--paper-font':size+'pt','--cell':cell+'mm'}
}
const styleOf=(obj)=>Object.entries(obj).map(([k,v])=>k+':'+v).join(';')
function sheetsFor(qs,art,s,index){
  const layout=getLayout(qs,s)
  const listen=s.listen&&(qs.some(q=>q.question.kind==='audio'))
  const audioQuestions=qs.filter(q=>q.question.kind==='audio')
  const base=hostedBase()
  const oddQR=listen&&s.qr==='each'&&base
  const wholeQR=listen&&s.qr==='whole'&&base
  const inlineQR=oddQR&&audioQuestions.length<=10
  const extras=inlineQR?Math.ceil(audioQuestions.length/(s.orient==='landscape'?12:9))*23:wholeQR?10:0
  const half=s.paperMode==='single'
  const metrics=paperMetrics(layout,s,half,extras)
  const title=s.boardTitle.trim()||names[data.bank]+'・魔法拼圖'
  const paper=(content)=>'<article class="paper '+s.color+'" style="'+styleOf(metrics)+'">'+content+'</article>'
  const heading=(extra='')=>'<h2>'+safe(title)+'</h2><p>第 '+index+' 份'+extra+'</p>'+
    (s.name||s.date?'<p>'+(s.name?'姓名 __________________　':'')+(s.date?'日期 __________________':'')+'</p>':'')
  const instruction='<p>把答案拼片剪下來，貼到正確的題目格。</p>'
  const grid=(answers)=>'<div class="paper-grid">'+(answers?shuffle(qs):Array.from({length:layout.count},(_,i)=>qs[i])).map(q=>{
    if(!q)return '<div class="paper-cell" aria-hidden="true"></div>'
    const i=qs.indexOf(q)
    const auditory=q.question.kind==='audio'
    let obj=answers?q.answer:auditory?q.paper||q.question:q.question
    if(!answers&&auditory&&!listen&&q.type==='hear-zh'&&(!q.paper||label(q.paper)===label(q.answer)))obj={kind:'text',value:'老師報讀'}
    const view=(!answers&&auditory&&listen)?'<b aria-label="聽第 '+(i+1)+' 題">♪</b>':'<b>'+display(obj,s)+'</b>'
    const cue=(!answers&&!auditory&&q.cue)?'<span class="cue">'+safe(q.cue)+'</span>':''
    const duplicates=qs.some(x=>x!==q&&matches(x,q))
    const number=(!answers||s.indices||duplicates)?'<span class="num">'+(i+1)+'</span>':''
    return '<div class="paper-cell '+(answers?'cut ':'')+(s.shape==='jigsaw'?'paper-jigsaw':'')+'" style="'+sliceStyle(art,i,layout)+'">'+
      (answers?'<span class="piece-image"></span>':s.hint!=='blank'&&s.art!=='mystery'?'<span class="hint-image"></span>':'')+
      number+view+cue+(s.shape==='jigsaw'&&answers?paperCutLine(layout,i):'')+'</div>'
  }).join('')+'</div>'
  const qrRow=()=>'<div class="qr-row">'+qs.map((q,i)=>q.question.kind==='audio'?'<div>第 '+(i+1)+' 題'+qrImg(base,[{...q,paperNumber:i+1}])+'</div>':'').join('')+'</div>'
  const qr=wholeQR?qrImg(base,qs):''
  const out=[paper(qr+heading()+instruction+(listen?'<p>聽音題請依題號播放，或聽老師報讀。</p>':'')+grid(false)+
    (half?'<h3>答案拼片</h3>'+grid(true):'')+(inlineQR?qrRow():''))]
  if(!half)out.push(paper(heading(' · 答案拼片')+instruction+grid(true)))
  if(oddQR&&!inlineQR)out.push(paper(heading(' · 個別語音 QR Code')+qrRow()))
  if(s.key||listen){
    const keys=qs.map((q,i)=>'<li><b>'+String(i+1).padStart(2,'0')+'</b>　'+safe(q.question.kind==='audio'?q.speech||q.entry:label(q.question))+' → '+safe(label(q.answer))+
      (q.symbol?'（老師確認發音）':'')+'</li>').join('')
    out.push(paper(heading(s.key?' · 教師答案與報讀稿':' · 教師報讀稿')+
      (s.key?'<img class="key-art" src="'+art.src+'" alt="'+safe(art.name)+'">':'')+
      '<ul class="answer-key">'+keys+'</ul>'))
  }
  return out
}
function paperCutLine(layout,i){
  const row=Math.floor(i/layout.cols), col=i%layout.cols
  const top=row>0?'H39 Q40 21 50 21 Q60 21 61 11 H88':'H88'
  const right=col+1<layout.cols?'V37 Q99 38 99 50 Q99 62 88 63 V89':'V89'
  const bottom=row+1<layout.rows?'H61 Q60 99 50 99 Q40 99 39 89 H12':'H12'
  const left=col>0?'V63 Q23 62 23 50 Q23 38 12 37 V11':'V11'
  return '<svg class="jigsaw-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M12 11 '+top+' '+right+' '+bottom+' '+left+' Z" vector-effect="non-scaling-stroke"/></svg>'
}
function renderPrint(refresh=false){
  const box=$('#paper-preview')
  if(!box)return
  if(!prev.length){
    currentPrint=[]
    $('#print-output').innerHTML=''
    if(!refresh){box.innerHTML='<p class="note">先到題庫選題，按「製作紙本學習單」，也可直接預覽目前設定。</p>';return}
    if(!createPreview()){box.innerHTML='';return}
  }
  const s=data.settings, rounds=Core.cut(prev,s)
  const firstArt=selectedArt()
  const artPool=artList().filter(a=>a.id!==firstArt.id)
  const docs=[]
  for(let copy=0;copy<s.copies;copy++){
    const task=s.variant==='questions'&&copy?Core.cut(shuffle(prev),s):rounds
    for(const [i,qs] of task.entries()){
      const art=copy&&s.variant==='image'&&artPool.length?artPool[(copy+i-1)%artPool.length]:i&&s.variant!=='questions'?selectedArt():firstArt
      docs.push(...sheetsFor(qs,art,s,copy*rounds.length+i+1))
    }
  }
  currentPrint=docs
  box.innerHTML='<p class="muted">'+docs.length+' 頁 A4。列印實體剪貼時請使用 100% 比例。</p><div class="sheets">'+docs.join('')+'</div>'
  $('#print-output').innerHTML=docs.join('')
  let css=$('#page-css')
  if(!css){css=document.createElement('style');css.id='page-css';document.head.append(css)}
  css.textContent='@page{size:A4 '+s.orient+';margin:0}'
  if(s.listen&&s.qr!=='none'&&!hostedBase())announce('尚無可掃描的網站網址。請在教師設定填寫發布網址，或使用教師報讀稿。')
}
function renderListen(payload){
  let qs
  try{
    const parsed=decode(payload,14000)
    if(!Array.isArray(parsed)||!parsed.length||parsed.length>36||parsed.some(x=>!Array.isArray(x)||![4,5].includes(x.length)||x.slice(0,3).some(y=>typeof y!=='string'||y.length>160)))throw Error()
    qs=parsed.map(([rowId,speech,voiceKey,symbol,number],i)=>({rowId,speech,voiceKey,symbol:!!symbol,number:int(number,1,36,i+1)}))
  }catch{app.innerHTML=pageTitle('語音連結無法開啟','請使用完整 QR Code 或請老師報讀。');return}
  shareTask={qs}
  app.innerHTML=pageTitle('學習單語音','依照學習單上的題號播放，可以重複聽。')+'<div class="panel"><div class="chips">'+qs.map((q,i)=>b('listen-speech','🔊 第 '+q.number+' 題','tab',i)).join('')+'</div><p id="speech-status" class="muted" role="status"></p></div>'
}
function taskPayload(){
  const compact=prev.map(x=>{
    const plain={...x,audio:''}
    for(const field of ['question','answer','paper']){
      if(plain[field]?.kind==='image'&&!/^assets\/world-/.test(plain[field].value))throw Error('含自訂圖片的題目請使用備份匯入，方便保留原始素材。')
    }
    return plain
  })
  const selected=selectedArt()
  const base=hostedBase()
  if(!base)throw Error('先在教師設定填寫網站發布網址。')
  if(compact.length>216)throw Error('分享連結支援最多 216 題。')
  const map=compact.map(x=>[x.rowId,x.entry,x.type,x.question,x.answer,x.answerKey,x.cue,x.paper,x.speech,x.voiceKey,x.symbol?1:0])
  const settings={...data.settings}
  delete settings.basicVoice
  const url=base+'#task/'+encode([data.bank,settings,selected.id.startsWith('world-')?selected.id:'world-2',map])
  if(url.length>64000)throw Error('任務連結太長，請分成較小的題組。')
  return url
}
function renderTask(payload){
  try{
    const t=decode(payload,65000)
    if(!Array.isArray(t)||!names[t[0]]||!t[1]||!Array.isArray(t[3])||!t[3].length||t[3].length>216)throw Error()
    const qs=t[3].map(x=>{
      if(!Array.isArray(x)||x.length!==11)throw Error()
      const [rowId,entry,type,question,answer,answerKey,cue,paper,speech,voiceKey,symbol]=x
      if(typeof rowId!=='string'||!types[type]||!validPrompt(question)||!validPrompt(answer)||paper&&!validPrompt(paper))throw Error()
      return {qid:uid(),rowId,entry,type,question,answer,answerKey,cue,paper,speech,voiceKey,symbol,recordName:entry}
    })
    const settings={...defaults}
    for(const k of ['pieces','rows','cols','choices','seconds','shape','mode','hint','flow','auto','exclude','hintAfter','reveal','indices','voice','low','big','zhVertical','vertical']){
      if(typeof t[1][k]===typeof defaults[k]||k==='pieces'&&t[1][k]==='custom')settings[k]=t[1][k]
      if(ranges[k])settings[k]=int(settings[k],...ranges[k],defaults[k])
    }
    if(!Object.hasOwn(modes,settings.mode))settings.mode='a'
    const art=arts.find(a=>a.id===t[2])||arts[2]
    shareTask={qs,settings,art,bank:t[0],name:names[t[0]]}
    app.innerHTML=pageTitle(names[t[0]]+'拼圖任務','共 '+qs.length+' 題。準備好就開始拼圖。')+'<div class="panel"><img class="summary-art" src="'+art.src+'" alt="'+safe(art.name)+'">'+b('start-share','開始任務','primary')+'</div>'
  }catch{app.innerHTML=pageTitle('任務連結無法開啟','請向老師索取完整的任務連結。')}
}
function validPrompt(obj){
  if(!obj||!['text','zh','image','emoji','math','array','audio'].includes(obj.kind))return false
  if(obj.kind==='image')return permittedImage(obj.value)
  if(obj.kind==='array')return obj.value&&['+','−','×'].includes(obj.value.sign)&&['a','b'].every(k=>Number.isInteger(obj.value[k])&&obj.value[k]>=0&&obj.value[k]<=10000)
  return typeof obj.value==='string'&&obj.value.length<=500
}
function album(){
  const found=Object.values(data.album)
  const world=new Map([...artList(),...found.map(x=>x.art)].map(x=>[x.id,x]))
  return pageTitle('魔法收藏圖鑑','完成拼圖，解鎖魔法世界的圖畫。')+'<div class="panel"><div class="row"><b>🪙 '+data.coins+' 金幣</b><b>⭐ '+data.stars+' 星星</b><b>🖼️ '+found.length+' 張收藏</b></div>'+
    '<p style="margin-top:.7rem">魔法寵物 '+(data.pets.map(safe).join('　')||'等待你開啟寶箱')+'</p>'+
    '<p>收藏道具 '+(data.items.map(safe).join('　')||'完成拼圖後開啟魔法寶箱')+'</p></div><div class="hub-grid">'+[...world.values()].map(a=>{
      const m=data.album[a.id]
      return '<article class="hub"><img loading="lazy" class="album-art '+(!m?'unknown':'')+'" src="'+(permittedImage(a.src)?a.src:arts[0].src)+'" alt="'+(m?safe(a.name):'等待解鎖')+'"><div class="hub-copy"><h3>'+safe(a.name)+'</h3><p>'+(m?'完成 '+m.count+' 次 · '+dateText(m.date):'尚未解鎖')+'</p></div></article>'
    }).join('')+'</div>'
}
function dateText(value){
  const date=new Date(value)
  return Number.isFinite(+date)?new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'short'}).format(date):''
}
function teacher(){
  return pageTitle('教師設定中心','教材與紀錄儲存在目前的裝置與瀏覽器。')+
    '<div class="columns"><div><section class="panel"><h2>教材與常用設定</h2><div class="actions"><a class="button primary" href="#build/'+data.bank+'">建立拼圖任務</a><a class="button" href="#workshop">題庫與音檔</a><a class="button" href="#assets">圖片素材庫</a></div>'+
    '<div style="margin-top:1rem">'+[...BANK.presets.map((x,i)=>({...x,code:'p'+i})),...data.groups.map((x,i)=>({...x,code:'g'+i}))].map(g=>'<div class="row group"><b>'+safe(g.name)+'</b>'+b('load-group','套用','',g.code)+(g.code.startsWith('g')?b('delete-group','刪除','',g.code):'')+'</div>').join('')+'</div></section>'+
    '<section class="panel"><h2>本機學習紀錄</h2><p id="notice" class="note" role="status" hidden></p>'+
    (data.history.length?'<div class="scroll-x"><table class="mini-table"><thead><tr><th>日期</th><th>學生／範圍</th><th>首次答對率</th><th>完成度</th><th>錯題</th></tr></thead><tbody>'+
      data.history.slice(0,30).map((r,i)=>'<tr><td>'+dateText(r.date)+'</td><td>'+safe(r.profile||'未命名')+'<br><small>'+safe(r.name)+'</small></td><td>'+Math.round(r.first*100/(r.answered||1))+'%</td><td>'+r.answered+'／'+r.planned+'</td><td>'+b('record-details','明細','',i)+(r.wrong?.length?' '+b('retry-wrong','重練','',i):'')+'</td></tr>').join('')+
      '</tbody></table></div>':'<p class="muted">完成拼圖後，會在這裡看到作答紀錄。</p>')+
      '<div class="actions">'+b('export-records','下載紀錄')+'</div></section></div>'+
      '<div><section class="panel"><h2>裝置與資料</h2><form id="teacher-form"><div class="fields">'+
      fld('profile','學生暱稱（本機）','text',data.profile,'maxlength="25"')+
      fld('host','教學網站發布網址','url',data.host,'placeholder="https://…"')+
      fld('pin','修改本機教師 PIN','password','','inputmode="numeric" pattern="[0-9]{4,8}" placeholder="留空沿用目前設定"')+
      '</div><button class="primary">儲存裝置設定</button> '+(data.pin?b('lock','鎖定教師中心')+b('remove-pin','移除 PIN'):'')+'</form><p class="muted">本機 PIN 供授課時鎖定管理頁。紀錄留在此裝置，可用備份搬移。</p>'+
      '<div class="actions">'+b('backup','下載完整備份')+b('restore','從備份還原')+'</div></section>'+
      '<section class="panel"><h2>遊戲獎勵</h2><div class="fields">'+input('答對金幣','coins','number','min="0" max="999"')+input('通關金幣','bonus','number','min="0" max="999"')+input('連對三題加碼','streak','number','min="0" max="999"')+input('完成任務金幣','mission','number','min="0" max="999"')+input('三顆星的首次答對率（%）','starRate','number','min="0" max="100"')+'</div></section></div></div>'
}
function workshop(){
  return pageTitle('自訂拼圖工坊','新增圖片配對、注音、生活管理或社會技巧題目，也可替內建教材補錄音檔。')+
    '<div class="columns"><div><section class="panel"><h2>自訂題庫</h2><p id="notice" class="note" role="status" hidden></p><div class="actions">'+b('add-entry','新增題目','primary')+b('paste-entry','批次貼上文字')+
    b('import-bank','匯入 CSV／JSON')+b('export-bank','匯出自訂題庫')+'<a class="button" href="#build/custom">用自訂題庫出題</a></div>'+
    (data.custom.length?'<div class="scroll-x"><table class="mini-table"><thead><tr><th>分類</th><th>題目</th><th>答案</th><th>操作</th></tr></thead><tbody>'+data.custom.map(r=>
      '<tr><td>'+safe(r.group)+'</td><td>'+safe(r.prompt||r.text)+'</td><td>'+safe(r.answer||r.text)+'</td><td>'+b('edit-entry','編輯','',r.id)+' '+b('duplicate-entry','複製','',r.id)+' '+b('delete-entry','刪除','',r.id)+'</td></tr>').join('')+'</tbody></table></div>':'<p class="muted" style="margin-top:.6rem">可先加「魚」，再上傳魚的圖片或錄製讀音。</p>')+
    '</section></div><div><section class="panel"><h2>修改內建教材</h2><form id="builtin-form"><div class="fields"><label>題庫<select id="builtin-bank" name="bank">'+options([['five',names.five],['basic',names.basic],['zhuyin',names.zhuyin]],'five')+'</select></label><label>字詞或符號<select id="builtin-list" name="id"></select></label></div><button>編輯讀音、圖片與教學狀態</button></form>'+
    '<p class="muted" style="margin-top:.6rem">可為每個項目保存老師確認的發音。支援一次匯入多個同名 MP3，檔名填教材代號，例如 f9-3.mp3。</p>'+
    '<div class="actions">'+b('voice-pack','批次匯入音檔')+b('voice-draft','下載待錄音清單')+'</div></section></div></div>'
}
function assetsPage(){
  return pageTitle('圖片素材庫','選用原創主題圖，或上傳自己的拼圖照片。')+
    '<section class="panel"><div class="actions">'+b('asset-upload','上傳 JPG、PNG、WebP','primary')+'<a class="button" href="#build/'+data.bank+'">繼續選題</a></div><p id="notice" class="note" role="status" hidden></p></section>'+
    '<div class="hub-grid">'+artList().map(a=>'<div class="hub"><img loading="lazy" class="album-art" src="'+(permittedImage(a.src)?a.src:arts[0].src)+'" alt="'+safe(a.name)+'"><div class="hub-copy"><h3>'+safe(a.name)+'</h3><div class="actions">'+b('use-art','使用','',a.id)+b('favorite-art',data.favorites.includes(a.id)?'取消收藏':'收藏','',a.id)+
      (a.id.startsWith('local-')?b('edit-art','裁切與旋轉','',a.id)+b('delete-art','刪除','',a.id):'')+'</div></div></div>').join('')+'</div>'
}
function fillBuiltin(){
  const el=$('#builtin-list')
  if(!el)return
  const bank=$('#builtin-bank').value
  el.innerHTML=options(rowsOf(bank).map(r=>[r.id,[r.text,r.group,r.zh,r.id].filter(Boolean).join('　')]),'')
}
function confirmAction(title,msg,action,value){
  openModal(title,'<p>'+safe(msg)+'</p><div class="actions">'+b(action,'確認','primary',value)+b('close','取消')+'</div>')
}
function entryDialog(id='',bank='custom'){
  const row=rowsOf(bank).find(x=>x.id===id)||{}
  const built=bank!=='custom'
  selectedDraft={id,bank,audio:row.audio||'',image:row.image||'',promptImage:row.promptImage||'',answerImage:row.answerImage||''}
  openModal(built?'編輯「'+safe(row.text)+'」':'自訂題目','<form id="entry-form"><div class="fields">'+
    (!built?fld('text','教材名稱','text',row.text||'','required maxlength="70"')+fld('group','題庫分類','text',row.group||'自訂題庫','maxlength="36"')+
      fld('prompt','題目文字（純聽音可留白）','text',row.prompt||'','maxlength="160"')+fld('answer','答案文字','text',row.answer||'','maxlength="100"'):'')+
      fld('zh','讀音／注音','text',row.zh||'','maxlength="16"')+fld('cue','常用語詞','text',row.cue||'','maxlength="80"')+
      fld('speech','自訂報讀內容','text',row.speech||'','maxlength="160"')+fld('note','教師備註','text',row.note||'','maxlength="160"')+
      (bank==='basic'?'<label>教學狀態<select name="status">'+options(['待確認','已教','複習中','未教'],row.status)+'</select></label>'+fld('taughtDate','教學日期','date',row.taughtDate||'')+fld('group','自訂分類','text',row.group||'','maxlength="36"'):'')+
      '</div><div class="actions">'+b('entry-file','一般配對圖片','','image')+(!built?b('entry-file','題目圖片','','promptImage')+b('entry-file','答案圖片','','answerImage'):'')+
      b('entry-audio','上傳音檔')+b('record','開始錄音')+b('stop-record','停止錄音')+b('entry-play','預聽報讀')+b('clear-audio','移除音檔')+
      '</div><div class="actions"><button class="primary">儲存</button>'+b('close','取消')+'</div><p id="modal-note" class="muted" role="status"></p></form>')
}
function modalNote(message){
  const p=$('#modal-note')
  if(p)p.textContent=message
}
function filePick(accept,multiple,callback){
  const picker=document.createElement('input')
  picker.type='file'
  picker.accept=accept
  picker.multiple=multiple
  picker.addEventListener('change',async ()=>{
    try {await callback([...picker.files])}
    catch(e){if(dialog.open)modalNote(e.message||'檔案處理失敗。');else announce(e.message||'檔案處理失敗。')}
  },{once:true})
  picker.click()
}
function readData(file){
  return new Promise((ok,no)=>{
    const r=new FileReader()
    r.onload=()=>ok(r.result)
    r.onerror=()=>no(new Error('無法讀取檔案。'))
    r.readAsDataURL(file)
  })
}
async function imageData(file,max=1000){
  if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20e6)throw Error('請選擇 20 MB 以下的 JPG、PNG 或 WebP。')
  const bmp=await createImageBitmap(file)
  const scale=Math.min(1,max/Math.max(bmp.width,bmp.height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale))
  canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height)
  bmp.close()
  return {src:canvas.toDataURL('image/webp',.88),ratio:canvas.width/canvas.height}
}
async function audioData(file){
  if(!file||!file.type.startsWith('audio/')||file.size>10e6)throw Error('請選擇 10 MB 以下的 MP3、WAV 或其他音檔。')
  const val=await readData(file)
  if(!permittedAudio(val))throw Error('瀏覽器無法識別此音檔格式。')
  return val
}
async function record(){
  if(recording)return
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){modalNote('錄音需要 HTTPS 或本機伺服器，以及麥克風權限。');return}
  const target=selectedDraft
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(!dialog.open||target!==selectedDraft){stream.getTracks().forEach(x=>x.stop());return}
    recordingStream=stream
    const media=new MediaRecorder(stream)
    recording=media
    let chunks=[], expired=false
    const clock=setTimeout(()=>stopRecording(),25000)
    media.addEventListener('dataavailable',e=>{if(e.data.size)chunks.push(e.data)})
    media.addEventListener('stop',async ()=>{
      clearTimeout(clock)
      stream.getTracks().forEach(x=>x.stop())
      if(recording===media){recording=null;recordingStream=null}
      if(!chunks.length||!dialog.open||target!==selectedDraft||expired)return
      try {
        const content=await readData(new Blob(chunks,{type:media.mimeType?.split(';')[0]||'audio/webm'}))
        if(selectedDraft===target){target.audio=content;modalNote('錄音已完成。可預聽，再按儲存。')}
      }catch{modalNote('錄音完成，但檔案無法儲存。')}
    })
    media.discard=()=>{expired=true;chunks=[]}
    media.start()
    modalNote('錄音中，最長 25 秒。')
  }catch{modalNote('無法取得麥克風。請檢查裝置權限，或改用上傳。')}
}
function stopRecording(discard=false){
  if(recording?.state==='recording'){
    if(discard)recording.discard()
    recording.stop()
  }else if(discard&&recordingStream)recordingStream.getTracks().forEach(x=>x.stop())
}
function safeString(x,n=160){return typeof x==='string'?x.trim().slice(0,n):''}
function normalizedRow(r,fallback='自訂題庫'){
  if(!r||typeof r!=='object')return null
  const text=safeString(r.text||r['國字']||r['教材名稱']||r.word,70)
  if(!text)return null
  const kind=safeString(r.kind,20)
  const item={id:'custom-'+uid(),text,group:safeString(r.group||r['分類'],36)||fallback,kind:['symbol','syllable'].includes(kind)?kind:'custom'}
  for(const k of ['prompt','answer','zh','cue','speech','note'])item[k]=safeString(r[k],k==='zh'?16:160)
  for(const k of ['image','promptImage','answerImage'])if(permittedImage(r[k]))item[k]=r[k]
  if(permittedAudio(r.audio))item.audio=r.audio
  return item
}
function parseCsv(raw){
  const all=[]
  let row=[],v='',quoted=false
  function pushLine(){row.push(v);if(row.some(x=>x.trim()))all.push(row);row=[];v=''}
  for(let i=0;i<raw.length;i++){
    const c=raw[i]
    if(c==='"'){
      if(quoted&&raw[i+1]==='"'){v+='"';i++}
      else quoted=!quoted
    }else if(!quoted&&c===','){row.push(v);v=''}
    else if(!quoted&&c==='\n')pushLine()
    else if(c!=='\r'||quoted)v+=c
  }
  if(quoted)throw Error('CSV 的引號沒有成對，請檢查檔案。')
  pushLine()
  if(!all.length)return []
  const headers=all.shift().map(x=>x.trim().replace(/^\ufeff/,''))
  const map={'題目':'prompt','答案':'answer','注音':'zh','語詞':'cue','報讀':'speech','備註':'note'}
  return all.map(c=>Object.fromEntries(headers.map((k,i)=>[map[k]||k,c[i]])))
}
async function importBank(file){
  if(!file||file.size>20e6)throw Error('請選擇 20 MB 以下的 CSV 或 JSON。')
  const raw=await file.text()
  const parsed=file.name.toLowerCase().endsWith('.csv')?parseCsv(raw):JSON.parse(raw.replace(/^\ufeff/,''))
  const rows=Array.isArray(parsed)?parsed:parsed.rows
  if(!Array.isArray(rows))throw Error('題庫格式需要題目陣列。')
  const result=rows.slice(0,600).map(x=>normalizedRow(x)).filter(Boolean)
  if(!result.length)throw Error('無法辨識教材名稱。CSV 第一欄可使用 text 或「國字」。')
  addCustomRows(result)
  announce('已匯入 '+result.length+' 項。')
}
function addCustomRows(rows){
  const known=new Set(data.custom.map(r=>r.group+'\n'+r.text+'\n'+r.prompt+'\n'+r.answer))
  for(const row of rows){
    const fingerprint=row.group+'\n'+row.text+'\n'+row.prompt+'\n'+row.answer
    if(!known.has(fingerprint)){data.custom.push(row);known.add(fingerprint)}
  }
  save();route()
}
function adjustArt(id){
  const art=data.arts.find(a=>a.id===id)
  if(!art)return
  openModal('裁切與旋轉圖片','<form id="art-form" data-id="'+safe(id)+'"><img id="art-preview" class="summary-art" src="'+art.src+'" alt=""><div class="fields">'+
    fld('name','圖片名稱','text',art.name,'required maxlength="70"')+
    '<label>主題<select name="theme">'+options(['自訂素材',...Core.themes],art.theme)+'</select></label>'+
    '<label>裁切比例<select name="crop">'+options([['none','原比例'],['1','正方形 1:1'],['1.5','橫式 3:2'],['0.667','直式 2:3']], 'none')+'</select></label>'+
    '<label>旋轉角度<select name="angle">'+options([[0,'原方向'],[90,'右轉 90°'],[180,'旋轉 180°'],[270,'左轉 90°']],0)+'</select></label>'+
    '</div><div class="actions"><button class="primary">套用裁切</button>'+b('close','取消')+'</div><p id="modal-note" role="status"></p></form>')
}
async function transformed(art,angle,crop){
  const img=new Image()
  img.src=art.src
  await img.decode()
  const rotated=document.createElement('canvas')
  const swapped=angle%180===90
  rotated.width=swapped?img.naturalHeight:img.naturalWidth
  rotated.height=swapped?img.naturalWidth:img.naturalHeight
  const ctx=rotated.getContext('2d')
  ctx.translate(rotated.width/2,rotated.height/2)
  ctx.rotate(angle*Math.PI/180)
  ctx.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2)
  const ratio=crop==='none'?rotated.width/rotated.height:+crop
  const out=document.createElement('canvas')
  out.width=Math.round(Math.min(rotated.width,rotated.height*ratio))
  out.height=Math.round(Math.min(rotated.height,rotated.width/ratio))
  out.getContext('2d').drawImage(rotated,(out.width-rotated.width)/2,(out.height-rotated.height)/2)
  return {src:out.toDataURL('image/webp',.9),ratio:out.width/out.height}
}
function loadGroup(which){
  const index=+which.slice(1), built=which.startsWith('p')
  const g=built?BANK.presets[index]:data.groups[index]
  if(!g)return
  data.bank=g.bank
  if(!built){
    data.settings={...data.settings,...g.settings}
    data.types[g.bank]=g.types
  }
  data.selected[g.bank]=built?rowsOf(g.bank).filter(r=>g.chars.includes(r.text)).map(r=>r.id):g.ids
  prev=[];filter='';topicFilter='';groupFilter=''
  save();activate('build/'+g.bank)
}
function parseSelection(raw){
  const rows=rowsOf()
  const tokens=raw.trim().split(/[\s、,，；;]+/u).filter(Boolean)
  const needle=raw.replace(/[\s、,，；;]+/gu,'')
  return rows.filter(r=>tokens.includes(r.text)||tokens.includes(r.text.replaceAll(' ',''))||
    (['five','basic'].includes(data.bank)&&[...r.text].length===1&&needle.includes(r.text))).map(r=>r.id)
}
function validBackup(obj){
  if(!obj||obj.version!==1||!obj.data||!names[obj.data.bank])throw Error('這個檔案不是本網站的備份。')
  const x=obj.data
  for(const k of ['custom','arts','groups','history','favorites','items','pets'])if(!Array.isArray(x[k]))throw Error('備份缺少必要的清單。')
  for(const a of [...x.arts,...Object.values(x.album||{}).map(r=>r.art)])if(!a||!permittedImage(a.src))throw Error('備份包含無法開啟的圖片。')
  for(const c of [...x.custom,...Object.values(x.overrides||{})]){
    if(!c||['image','promptImage','answerImage'].some(k=>c[k]&&!permittedImage(c[k]))||c.audio&&!permittedAudio(c.audio))throw Error('備份包含無法開啟的教材素材。')
  }
  return hydrated(x)
}
const ranges={rows:[1,6],cols:[1,6],seconds:[5,999],choices:[2,6],hintAfter:[0,10],reveal:[0,12],max:[1,10000],draw:[1,324],timesRepeat:[1,4],
  coins:[0,999],bonus:[0,999],streak:[0,999],mission:[0,999],starRate:[0,100],font:[12,42],copies:[1,5]}
const floats=new Set(['volume','rate','sfxVolume','musicVolume','cut','space'])
const paperSettings=new Set(['boardTitle','paperMode','listen','orient','color','key','name','date','font','cut','space','paperSize','qr','copies','variant'])
const questionSettings=new Set(['flow','max','digits','calcRule','draw','timesRepeat'])
function syncNumberFields(){
  for(const el of $$('input[type=number][data-setting], input[type=range][data-setting]',app)){
    const k=el.dataset.setting
    if(!el.value)continue
    if(ranges[k])data.settings[k]=int(el.value,...ranges[k],defaults[k])
    else if(floats.has(k))data.settings[k]=Math.max(+el.min,Math.min(+el.max,+el.value))
  }
}
document.addEventListener('input',e=>{
  const el=e.target
  if(el.id==='filter'){filter=el.value;renderGroups()}
  if(!el.dataset.setting||!['number','range'].includes(el.type))return
  if(questionSettings.has(el.dataset.setting)&&el.value&&+el.value!==data.settings[el.dataset.setting]){
    prev=[]
    renderPreview()
  }
  syncNumberFields()
})
document.addEventListener('change',async e=>{
  const el=e.target
  if(el.id==='group-filter'){groupFilter=el.value;renderGroups()}
  if(el.id==='topic-filter'){topicFilter=el.value;renderGroups()}
  if(el.id==='quick-group'&&el.value)loadGroup(el.value)
  if(el.id==='builtin-bank')fillBuiltin()
  if(el.dataset.type){
    const next=new Set(bankTypes())
    el.checked?next.add(el.dataset.type):next.delete(el.dataset.type)
    data.types[data.bank]=[...next]
    prev=[];save();renderPreview()
  }
  if(el.dataset.reading){
    const id=el.dataset.reading,r=BANK.five.find(x=>x.id===id)
    const chosen=[r,...r.alternates].find(x=>x.zh===el.value)
    data.overrides[id]={...data.overrides[id],zh:chosen.zh,cue:chosen.cue,voiceKey:chosen===r?r.id:r.id+'-alt-'+r.alternates.indexOf(chosen),originalReading:[r.zh,r.cue+' '+r.zh]}
    prev=[];save();renderPreview()
  }
  const k=el.dataset.setting
  if(k){
    let result=el.type==='checkbox'?el.checked:el.value
    if(ranges[k])result=int(result,...ranges[k],defaults[k])
    if(floats.has(k)){
      const num=Number(result), lo=Number(el.min), hi=Number(el.max)
      result=Number.isFinite(num)&&el.value!==''?Math.max(lo,Math.min(hi,num)):defaults[k]
    }
    if(k==='pieces')result=result==='custom'?result:+result
    data.settings[k]=result
    if(k==='level')Object.assign(data.settings,presets[result])
    if(questionSettings.has(k)){prev=[];renderPreview()}
    if(k==='basicSpeechMode'){
      prev=prev.map(q=>({...q,speech:Core.basicSpeech(basicEntry(q.rowId),result)}))
      renderPreview()
    }
    if(k==='basicSpeechMode'||k==='basicVoice'){
      stopSpeech()
      $('#basic-speech-sample').hidden=true
      $('#speech-status').textContent=''
    }
    save()
    if(view==='build'&&['level','pieces','mode','art'].includes(k)){
      const region=$('#selectors')
      const stored=[...$$('details[open]',region)].map(x=>x.dataset.group)
      route()
      $$('details[data-group]').forEach(el=>{if(stored.includes(el.dataset.group))el.open=true})
      $('[data-setting="'+k+'"]')?.focus()
    }
    if(view==='paper'&&paperSettings.has(k))renderPrint()
    applySoundMode()
  }
  if(el.closest('#art-form')&&['angle','crop'].includes(el.name)){
    const form=el.form
    const orig=data.arts.find(a=>a.id===form.dataset.id)
    const f=new FormData(form)
    try{const res=await transformed(orig,+f.get('angle'),f.get('crop'));$('#art-preview').src=res.src}catch{modalNote('圖片預覽無法開啟。')}
  }
})
function returnAfterChange(){
  closeModal()
  save()
  route()
}
async function pinDigest(pin){
  if(globalThis.crypto?.subtle){
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('magic-puzzle-pin:'+pin))
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
  }
  return 'local-'+pin.split('').reverse().join('')
}
document.addEventListener('submit',async e=>{
  const form=e.target,id=form.id
  if(!id)return
  e.preventDefault()
  const f=new FormData(form)
  if(id==='unlock-form'){
    if(await pinDigest(f.get('pin'))!==data.pin){modalNote('PIN 有誤，請再試一次。');return}
    unlocked=true;returnAfterChange()
  }
  if(id==='teacher-form'){
    data.profile=safeString(f.get('profile'),25)
    data.host=safeString(f.get('host'),400)
    if(f.get('pin')){data.pin=await pinDigest(f.get('pin'));unlocked=true}
    save();announce('已儲存設定。')
  }
  if(id==='group-form'){
    const name=safeString(f.get('name'),40)
    if(!name)return
    data.groups.push({name,bank:data.bank,settings:{...data.settings},types:[...bankTypes()],ids:[...sel()]})
    returnAfterChange()
  }
  if(id==='paste-form'){
    const raw=f.get('content').trim()
    if(f.get('operation')==='pick'){
      const ids=parseSelection(raw)
      setSel(new Set([...sel(),...ids]))
      closeModal();announce('找到 '+ids.length+' 個對應項目。')
    }else{
      const fallback=safeString(f.get('group'),36)||'自訂題庫'
      const rows=raw.split(/\n/).flatMap(line=>line.includes('\t')?[line]:line.split(/[、,，\s]+/u)).filter(Boolean).slice(0,500).map(line=>{
        let [text,answer,zh,cue]=line.trim().split('\t')
        if(!answer&&Core.zhRegex.test(text))return normalizedRow({text,prompt:text,answer:text,zh:text,kind:text.length===1?'symbol':'syllable'},fallback)
        return normalizedRow({text,answer,prompt:text,zh,cue},fallback)
      }).filter(Boolean)
      if(!rows.length){modalNote('請貼上至少一個字詞。');return}
      closeModal();addCustomRows(rows);announce('已加入 '+rows.length+' 項，重複題目已合併。')
    }
  }
  if(id==='builtin-form')entryDialog(f.get('id'),f.get('bank'))
  if(id==='entry-form'){
    const draft=selectedDraft
    if(recording){modalNote('請先停止錄音，再按儲存。');return}
    const fields=Object.fromEntries(f)
    if(fields.zh&&!Core.zhRegex.test(fields.zh.trim())){modalNote('注音欄請使用注音符號及聲調。');return}
    const row={...fields,zh:fields.zh?.trim(),audio:draft.audio,image:draft.image,promptImage:draft.promptImage,answerImage:draft.answerImage}
    if(draft.bank==='basic'){
      const old=basicEntry(draft.id)
      row.audioSpeech=draft.audio===old.audio?old.audioSpeech||old.speech||old.cue||old.text:
        Core.basicSpeech({...old,...row},data.settings.basicSpeechMode)
    }
    if(draft.bank==='custom'){
      const item=normalizedRow(row)
      if(!item){modalNote('請填寫教材名稱。');return}
      if(draft.id){
        const old=data.custom.find(x=>x.id===draft.id)
        data.custom=data.custom.map(r=>r.id===draft.id?{...item,id:r.id,kind:old.kind}:r)
      }else data.custom.push(item)
    }else{
      data.overrides[draft.id]={...data.overrides[draft.id],...row}
    }
    prev=[];returnAfterChange()
  }
  if(id==='art-form'){
    const art=data.arts.find(a=>a.id===form.dataset.id)
    try{
      const result=await transformed(art,+f.get('angle'),f.get('crop'))
      Object.assign(art,result,{name:safeString(f.get('name'),70),theme:f.get('theme')})
      returnAfterChange()
    }catch{modalNote('無法裁切此圖片。')}
  }
})
let restoreData=null
function pasteDialog(pick){
  openModal(pick?'批次選取':'批次新增教材','<form id="paste-form"><input type="hidden" name="operation" value="'+(pick?'pick':'add')+'">'+
    (!pick?fld('group','分類','text','自訂題庫','maxlength="36"'):'')+
    '<label class="field">'+(pick?'貼上生字、符號或算式':'一行一字，或貼上以 Tab 分隔的題目、答案、注音、語詞')+'<textarea name="content" required autofocus></textarea></label>'+
    '<div class="actions"><button class="primary">'+(pick?'選取':'新增')+'</button>'+b('close','取消')+'</div><p id="modal-note" role="status"></p></form>')
}
function chest(){
  const g=currentGame
  if(!g||!g.finishedRound||g.chestOpened)return
  g.chestOpened=true
  const result=Math.floor(Math.random()*4)
  const pet=shuffle(['星星貓','月亮兔','寶石狐','菇菇仔'])[0]
  const item=shuffle(['紫晶帽','星光披風','魔法徽章','森林花冠'])[0]
  let note='獲得 15 枚魔法金幣！'
  if(result===0&&!data.pets.includes(pet)){data.pets.push(pet);note='新夥伴加入：'+pet+'！'}
  else if(result===1&&!data.items.includes(item)){data.items.push(item);note='獲得收藏道具：'+item+'！'}
  else if(result===2){
    const candidate=shuffle(arts.filter(a=>!data.album[a.id]))[0]
    if(candidate){
      data.album[candidate.id]={date:new Date().toISOString(),count:0,art:candidate}
      note='獲得收藏圖畫：'+candidate.name+'！'
      sound('unlock')
    }else{data.coins+=15;g.runCoins+=15}
  }else{data.coins+=15;g.runCoins+=15}
  sound('chest')
  save();renderGame()
  openModal('魔法寶箱','<p class="celebrate">🎁 '+note+'</p>'+b('close','收下獎勵','primary'))
}
function regenRow(i){
  if(prev[i]?.locked)return
  const blocked=new Set(prev.map(q=>q.rowId))
  const used=new Set(prev.flatMap(q=>[q.answer.kind==='math'?+q.answer.value:NaN]))
  const result=Core.generate(data.bank,data.settings,1,blocked,used)[0]
  if(!result){announce('目前條件沒有其他符合的題目。');return}
  prev[i]=makeQ(result,prev[i].type)
  renderPreview()
}
document.addEventListener('click',async e=>{
  const tile=e.target.closest('[data-tile]')
  if(tile&&view==='game'){
    if(Date.now()<blockClick)return
    const g=currentGame
    if(g.paused||g.timeout||g.finishedRound)return
    if(g.settings.mode==='b'){tryAnswer(activeQuestion(),tile.dataset.tile);return}
    g.selected=g.selected===tile.dataset.tile?null:tile.dataset.tile
    $$('[data-tile]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tile===g.selected)))
    if(g.selected)sound('pick')
    return
  }
  const control=e.target.closest('[data-action]')
  if(!control){const slot=e.target.closest('[data-slot]');if(slot&&view==='game')clickSlot(+slot.dataset.slot);return}
  const {action,value:v}=control.dataset
  if(view==='build'||view==='paper'||view==='teacher')syncNumberFields()
  const g=currentGame
  const n=+v
  switch(action){
    case 'close':closeModal();break
    case 'all':setSel(new Set([...sel(),...rowsOf().map(r=>r.id)]));renderPreview();break
    case 'all-symbols':setSel(new Set([...sel(),...rowsOf().filter(r=>r.kind==='symbol').map(r=>r.id)]));break
    case 'none':setSel(new Set());renderPreview();break
    case 'invert':setSel(new Set(rowsOf().filter(r=>!sel().has(r.id)).map(r=>r.id)));renderPreview();break
    case 'pick': {
      const ids=sel()
      ids.has(v)?ids.delete(v):ids.add(v)
      data.selected[data.bank]=[...ids];prev=[];save();refreshPicked(v);break
    }
    case 'select-group': {
      const group=visibleRows().filter(r=>r.group===v), ids=sel()
      const has=group.every(r=>ids.has(r.id))
      group.forEach(r=>has?ids.delete(r.id):ids.add(r.id))
      setSel(ids);renderPreview();break
    }
    case 'batch-select':pasteDialog(true);break
    case 'preview':sound('click');createPreview(true);break
    case 'lock-row':prev[n].locked=!prev[n].locked;renderPreview();break
    case 'regen-row':regenRow(n);break
    case 'sample-speech':if(prev[n])speech(prev[n],true);break
    case 'basic-speech-sample':{
      const q=makeQ(basicEntry(v),'hear-char',data.settings.basicSpeechMode)
      const sample=$('#basic-speech-sample')
      sample.textContent='報讀內容：'+q.speech
      sample.hidden=false
      speech(q,true)
      break
    }
    case 'save-group':
      if(allowTeacher())openModal('儲存常用設定','<form id="group-form">'+fld('name','組別名稱','text','','required maxlength="40" autofocus')+'<div class="actions"><button class="primary">儲存</button>'+b('close','取消')+'</div></form>')
      break
    case 'share':
      if(!createPreview())break
      try{openModal('分享拼圖任務','<p>可在有此網站存取權的裝置開啟。老師上傳的音檔留在原裝置。</p><input id="task-link" readonly value="'+safe(taskPayload())+'"><div class="actions">'+b('copy-link','複製連結','primary')+b('close','關閉')+'</div><p id="modal-note" role="status"></p>')}catch(err){announce(err.message)}
      break
    case 'copy-link':{
      const input=$('#task-link')
      input.select()
      try{await navigator.clipboard.writeText(input.value);modalNote('已複製任務連結。')}catch{modalNote('已選取連結，可用 Ctrl+C 或長按複製。')}
      break
    }
    case 'start':
      if(createPreview()){sound('click');makeGame();if(data.settings.auto)playGame(0,false)}
      break
    case 'start-share':
      if(shareTask?.qs.length){makeGame(shareTask.qs,shareTask);if(currentGame.settings.auto)playGame(0,false)}
      break
    case 'make-paper':if(createPreview())activate('paper');break
    case 'render-paper':renderPrint(true);break
    case 'print':if(!currentPrint.length)renderPrint(true);if(currentPrint.length)window.print();break
    case 'pdf':case 'png':{
      if(!currentPrint.length)renderPrint(true)
      if(!currentPrint.length)break
      const pages=$$('#paper-preview .paper')
      control.disabled=true
      announce('正在輸出 '+pages.length+' 頁…')
      try{await Exporter.sheets(pages,action,{...data.settings},'魔法拼圖學習單');announce('檔案已產生。')}
      catch(err){announce(err.message||'匯出失敗，請使用一鍵列印。')}
      finally{control.disabled=false}
      break
    }
    case 'game-speech':playGame(n);break
    case 'game-replay':playGame(g.lastPlayed??activeQuestion());break
    case 'listen-speech':if(shareTask?.qs[n])speech(shareTask.qs[n],true);break
    case 'game-hint': {
      const i=g.lastPlayed!=null&&!g.matched.has(g.lastPlayed)?g.lastPlayed:activeQuestion()
      if(i<0)break
      g.hints++;g.feedback='提示：'+hintText(g.qs[i]);renderGame();break
    }
    case 'game-pause':
      if(g.timeout)break
      if(g.paused){g.paused=false;renderGame();beginClock();music()}
      else{g.paused=true;pauseClock();stopSpeech();stopMusic();renderGame()}
      break
    case 'game-continue':
      if(g.timeout)g.unlimited=true
      g.timeout=false;g.paused=false;renderGame();beginClock();music();break
    case 'game-restart':case 'game-again': {
      if(!g.completed)saveRecord(false)
      makeGame(g.rounds.flat(),{settings:g.settings,bank:g.bank,art:g.art,name:g.questName})
      if(g.settings.auto)playGame(0,false)
      break
    }
    case 'advance':advance();break
    case 'finish':advance(true);break
    case 'chest':chest();break
    case 'unlock':allowTeacher();break
    case 'lock':unlocked=false;route();break
    case 'remove-pin':confirmAction('移除教師 PIN','移除後，此裝置可直接開啟教師設定。','confirm-pin');break
    case 'confirm-pin':data.pin=null;unlocked=false;returnAfterChange();break
    case 'load-group':loadGroup(v);break
    case 'delete-group':confirmAction('刪除常用組別','確定移除這個已儲存的組別？','confirm-group-delete',v);break
    case 'confirm-group-delete':data.groups.splice(+v.slice(1),1);returnAfterChange();break
    case 'backup':Exporter.saveJSON({version:1,data},'魔法拼圖-完整備份.json');break
    case 'restore':filePick('.json,application/json',false,async files=>{
      if(!files[0])return
      if(files[0].size>45e6)throw Error('備份上限為 45 MB。')
      restoreData=validBackup(JSON.parse(await files[0].text()))
      confirmAction('還原完整備份','還原會取代此裝置現有的自訂教材、設定與紀錄。','confirm-restore')
    });break
    case 'confirm-restore':if(restoreData){data=restoreData;unlocked=false;restoreData=null;prev=[];returnAfterChange()}break
    case 'export-records':Exporter.saveJSON(data.history,'魔法拼圖-學習紀錄.json');break
    case 'record-details':{
      const r=data.history[n]
      const line='答錯 '+r.errors+' 次 · 重播 '+r.replays+' 次 · 提示 '+r.hints+' 次 · '+r.elapsed+' 秒'
      openModal('作答紀錄','<p>'+line+'</p><p>'+safe((r.nameList||[]).join('、'))+'</p>'+
        (r.wrong?.length?'<ul>'+r.wrong.map(x=>'<li>'+safe(x.recordName)+'（錯 '+x.wrong+' 次）</li>').join('')+'</ul>':'')+b('close','關閉'))
      break
    }
    case 'retry-wrong':{
      const rec=data.history[n]
      if(rec?.wrong?.length)makeGame(rec.wrong.map(x=>{
        const row=basicEntry(x.rowId)
        return {...x,qid:uid(),speech:row?Core.basicSpeech(row,data.settings.basicSpeechMode):x.speech}
      }),{bank:rec.bank,name:'錯題重練'})
      break
    }
    case 'add-entry':entryDialog();break
    case 'edit-entry':entryDialog(v);break
    case 'duplicate-entry':{
      const row=data.custom.find(x=>x.id===v)
      if(row){data.custom.push({...row,id:'custom-'+uid(),text:(row.text+'（副本）').slice(0,70)});save();route()}
      break
    }
    case 'delete-entry':confirmAction('刪除自訂題目','刪除此題目的本機文字與素材？','confirm-entry-delete',v);break
    case 'confirm-entry-delete':{
      data.custom=data.custom.filter(x=>x.id!==v);data.selected.custom=(data.selected.custom||[]).filter(x=>x!==v)
      prev=[];returnAfterChange();break
    }
    case 'paste-entry':pasteDialog(false);break
    case 'import-bank':filePick('.json,.csv,application/json,text/csv',false,async files=>{if(files[0])await importBank(files[0])});break
    case 'export-bank':Exporter.saveJSON({rows:data.custom},'魔法拼圖-自訂題庫.json');break
    case 'entry-file':filePick('image/png,image/jpeg,image/webp',false,async files=>{
      if(files[0]){selectedDraft[v]=(await imageData(files[0],640)).src;modalNote('圖片已加入。請按儲存。')}
    });break
    case 'entry-audio':filePick('audio/*,.mp3,.wav,.m4a,.webm',false,async files=>{
      if(files[0]){selectedDraft.audio=await audioData(files[0]);modalNote('音檔已加入，可先預聽。')}
    });break
    case 'entry-play':{
      const form=$('#entry-form'),f=new FormData(form),draft=selectedDraft
      const old=rowsOf(draft.bank).find(x=>x.id===draft.id)||{}
      const read=draft.bank==='basic'?Core.basicSpeech({...old,...Object.fromEntries(f)},data.settings.basicSpeechMode):f.get('speech')||f.get('cue')||old.cue||f.get('text')||old.text
      speech({rowId:draft.id,speech:read,audio:draft.audio,draftAudio:draft.audio,voiceKey:old.voiceKey||old.id,symbol:old.kind==='symbol'},true)
      modalNote(draft.bank==='basic'?read+' · '+lastSpoken:lastSpoken)
      break
    }
    case 'clear-audio':selectedDraft.audio='';modalNote('按儲存後移除這個教師音檔。');break
    case 'record':record();break
    case 'stop-record':stopRecording();break
    case 'voice-draft':{
      const all=['five','basic','zhuyin'].flatMap(bank=>rowsOf(bank)).flatMap(r=>{
        const basic=basicEntries.has(r.id)
        const previous=r.speech||r.cue||r.text
        const read=basic?Core.basicSpeech(r,data.settings.basicSpeechMode):previous
        if(audioManifest[r.voiceKey||r.id]||r.audio&&(!basic||(r.audioSpeech||previous)===read))return []
        return [{id:r.id,text:r.text,zh:r.zh||r.text,read}]
      })
      Exporter.saveJSON(all,'曉臻語音-待補清單.json')
      break
    }
    case 'voice-pack':filePick('audio/*,.mp3,.wav,.m4a,.webm',true,async files=>{
      const ids=new Set(['five','basic','zhuyin','custom'].flatMap(bank=>rowsOf(bank).map(r=>r.id)))
      let imported=0,errors=0
      for(const file of files){
        const id=file.name.replace(/\.[^.]+$/,'')
        if(!ids.has(id)){errors++;continue}
        try{
          const audio=await audioData(file)
          const custom=data.custom.find(r=>r.id===id)
          if(custom)custom.audio=audio
          else{
            const row=basicEntry(id)
            data.overrides[id]={...data.overrides[id],audio,...(row?{audioSpeech:Core.basicSpeech(row,data.settings.basicSpeechMode)}:{})}
          }
          imported++
        }catch{errors++}
      }
      prev=[];save();announce('已加入 '+imported+' 段教師音檔，有 '+errors+' 個檔案名稱或格式不符。')
    });break
    case 'asset-upload':filePick('image/png,image/jpeg,image/webp',true,async files=>{
      let imported=0,errors=0
      for(const file of files.slice(0,24)){
        try{
          const img=await imageData(file)
          data.arts.push({...img,id:'local-'+uid(),name:file.name.replace(/\.[^.]+$/,'').slice(0,70),theme:'自訂素材'});imported++
        }catch{errors++}
      }
      save();route();announce('已加入 '+imported+' 張圖片'+(errors?'，'+errors+' 張格式或大小不符。':'。'))
    });break
    case 'use-art':data.settings.art=v;save();activate('build/'+data.bank);break
    case 'favorite-art':
      data.favorites=data.favorites.includes(v)?data.favorites.filter(x=>x!==v):[...data.favorites,v]
      save();route();break
    case 'edit-art':adjustArt(v);break
    case 'delete-art':confirmAction('刪除自訂拼圖圖片','確定移除這張上傳圖片？','confirm-art-delete',v);break
    case 'confirm-art-delete':
      data.arts=data.arts.filter(x=>x.id!==v)
      data.favorites=data.favorites.filter(x=>x!==v)
      if(data.settings.art===v)data.settings.art='random'
      returnAfterChange();break
  }
})
window.addEventListener('hashchange',()=>{route();fillBuiltin();if(view==='game'&&currentGame){music();if(currentGame.settings.auto&&!currentGame.matched.size&&!currentGame.lastPlayed)playGame(0,false)}})
window.addEventListener('beforeunload',()=>{if(view==='game')saveRecord(!!currentGame?.completed)})
async function boot(){
  data=await readStorage()
  audioManifest=window.VOICE_BANK||{}
  if('speechSynthesis' in window){
    speechSynthesis.addEventListener('voiceschanged',refreshBasicVoiceOptions)
    speechSynthesis.getVoices()
  }
  route()
  fillBuiltin()
}
boot()
