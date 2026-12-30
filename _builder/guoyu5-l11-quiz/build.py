import json,re,hashlib,os,asyncio,ssl,sys,shutil,subprocess
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
from data import *
OUT=os.path.normpath(os.path.join(HERE,'../../guoyu5-l11-quiz'))
PUN='，。？！「」、；：'
def tokens(src):
    out=[]
    def add(s,k):
        a,b,c=('',s,'') if k else re.match(rf'^([{PUN}]*)(.*?)([{PUN}]*)$',s).groups()
        if a: out.append({'x':a})
        if b: out.append({'w':b,**({'k':k} if k else {})})
        if c: out.append({'x':c})
    for part in src.split('/'):
        for x in re.split(r'(\{[^}]+\})',part):
            if not x: continue
            if x[0]=='{': w,t=x[1:-1].split('|'); add(w,t)
            else: add(x,None)
    return out
clean=lambda s:re.sub('[「」]','',s)
def say(s):
    s=re.sub(r'\{「([^|]+)」\|neg\}',r'，\1，',s).replace('吉姆/說：/「','吉姆說：'); s=re.sub(r'\{([^|]+)\|[^}]+\}',r'\1',s).replace('/','')
    return clean(re.sub('，([？。])',r'\1',s))
D=[];S=set(map(clean,UI.values()))
for i,(sec,ty,who,stem,op,a,tip,teach,why,ev,item) in enumerate(Q):
    assert len(op)==4==len(why) and op[a]
    for p,l in ev: P[p][2][l]
    d=dict(sec=sec,ty=ty,who=who,no=i+1,tk=tokens(stem),op=op,a=a,tip=tip,teach=teach,why=why,ev=ev,item=item,say=say(stem),os=[f'{k+1}，{clean(o)}' for k,o in enumerate(op)])
    D.append(d); S|={d['say'],clean(tip),clean(why[a]),*d['os']}
for _,n,ls in P: S|={clean(l) for l in ls}
AUD={s:hashlib.md5(s.encode()).hexdigest()[:10] for s in S}
for f in os.listdir(OUT+'/a'):
    if f[:-4] not in AUD.values(): os.remove(OUT+'/a/'+f)
js='window.QZ='+json.dumps(dict(secs=SECS,q=D,text=P,ui=UI,aud=AUD),ensure_ascii=False,separators=(',',':'))+';'
open(OUT+'/data.js','w').write(js)
for f in ('index.html','teacher.html','explain.html','base.css'):
    if os.path.exists(HERE+'/'+f): shutil.copy(HERE+'/'+f,OUT+'/'+f)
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
if '--font' in sys.argv: # 全字庫正楷體，只留用到的字
    src=sys.argv[sys.argv.index('--font')+1]
    chars=''.join(sorted(set(js+'0123456789①②③④：（）第段')))
    subprocess.run(['pyftsubset',src,'--text='+chars,'--flavor=woff2','--output-file='+OUT+'/lib/twkai.woff2'],check=True)
for d in D: print(d['no'],d['ty'],'|'.join(('*' if 'k' in t else '')+t.get('w',t.get('x')) for t in d['tk']),'=>',d['a']+1,'//',d['say'])
have=set(os.listdir(OUT+'/a')); print(len(AUD),'audio; missing',sum(h+'.mp3' not in have for h in AUD.values()))
