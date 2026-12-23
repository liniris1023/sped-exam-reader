import json,re,hashlib,os,asyncio,ssl,sys,shutil
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from data import *
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.join(HERE,'../../guoyu5-l10-quiz')
os.makedirs(OUT+'/a',exist_ok=True)
PUN='，。？！「」、；：'
def runs(s,mode=''):  # ~書名~ _專名_ → [[text,mode]]
    r=[]
    for x in re.split(r'(~[^~]+~|_[^_]+_)',s):
        if not x: continue
        if x[0]=='~': r.append([x[1:-1],'b'])
        elif x[0]=='_': r.append([x[1:-1],'p'])
        else: r.append([x,''])
    return r
plain=lambda s:''.join(t for t,_ in runs(s))
def tokens(src):
    out=[];keys=[]
    def add(s,k):
        m=re.match(rf'^([{PUN}]*)(.*?)([{PUN}]*)$',s)
        a,b,c=m.groups()
        if k is not None: a,b,c='',s,''
        if a: out.append({'x':[[a,'']]})
        if b: out.append({'w':runs(b),**({'k':k} if k is not None else {})})
        if c: out.append({'x':[[c,'']]})
    for part in re.split(r'/',src):
        for x in re.split(r'(\{[^}]+\})',part):
            if not x: continue
            if x[0]=='{':
                w,t=x[1:-1].split('|'); keys.append({'t':t,'s':plain(w)}); add(w,len(keys)-1)
            else: add(x,None)
    return out,keys
say=lambda s:re.sub(r'□+','空格',plain(re.sub(r'\{([^|]+)\|[^}]+\}',r'\1',s).replace('/',''))).replace('「','').replace('」','')
D=[];S=set(UI.values())
no=[0,0,0]
for sec,stem,op,a,tip,teach in Q:
    no[sec]+=1; tk,ks=tokens(stem)
    d=dict(sec=sec,no=no[sec],tk=tk,ks=ks,op=[runs(o) for o in op],a=a,tip=tip,teach=teach,say=say(stem),os=[f'{i+1}，{say(o)}' for i,o in enumerate(op)])
    assert len(op)==4; D.append(d); S|={d['say'],tip,*d['os']}
assert no==[5,12,2]
clean=lambda s:s.replace('「','').replace('」','')
AUD={clean(s):hashlib.md5(clean(s).encode()).hexdigest()[:10] for s in S}
for f in os.listdir(OUT+'/a'):
    if f[:-4] not in AUD.values(): os.remove(OUT+'/a/'+f)
js='window.QZ='+json.dumps(dict(secs=SECS,q=D,ui=UI,aud=AUD),ensure_ascii=False,separators=(',',':'))+';'
open(OUT+'/data.js','w').write(js)
for f in ('index.html','teacher.html','explain.html'): shutil.copy(HERE+'/'+f,OUT+'/'+f) if os.path.exists(HERE+'/'+f) else None
if '--tts' in sys.argv:
    import edge_tts,edge_tts.communicate as c
    ca='/root/.ccr/ca-bundle.crt'
    if os.path.exists(ca): c._SSL_CTX=ssl.create_default_context(cafile=ca)
    sem=asyncio.Semaphore(5)
    async def one(t,h):
        f=f'{OUT}/a/{h}.mp3'
        if os.path.exists(f) and os.path.getsize(f)>2000: return
        async with sem:
            for k in range(5):
                try: await edge_tts.Communicate(t,'zh-TW-HsiaoChenNeural',rate='-10%',proxy=os.environ.get('HTTPS_PROXY')).save(f); return
                except Exception as e: err=e; await asyncio.sleep(2)
            print('FAIL',t,err)
    async def m(): await asyncio.gather(*[one(t,h) for t,h in AUD.items()])
    asyncio.run(m())
for d in D: print(d['sec'],d['no'],'|'.join(('*' if 'k' in t else '')+''.join(r[0] for r in t.get('w',t.get('x'))) for t in d['tk']),'=>',d['a']+1)
have=set(os.listdir(OUT+'/a')); print(len(AUD),'audio; missing',sum(h+'.mp3' not in have for h in AUD.values()))
