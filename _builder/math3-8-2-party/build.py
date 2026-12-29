import re,os,sys,json,asyncio,ssl,subprocess
O='site'
src=open(O+'/data.js').read()
js=subprocess.run(['node','-e','global.window=global;require("./site/data.js");console.log(JSON.stringify(QS))'],capture_output=True,text=True,check=True).stdout
QS=json.loads(js); D='零一二三四五六七八九'
def zh(n):
    n=int(n); return D[n] if n<10 else '十'+(D[n%10] if n%10 else '')
def say(t):
    t=re.sub(r'<(\d+)/(\d+)>',lambda m:zh(m[2])+'分之'+zh(m[1]),t).replace('~','')
    t=re.sub(r'\d+(?= ?(個|枝|格|份))',lambda m:'兩' if m[0]=='2' else zh(m[0]),t)
    return re.sub(r'\d+',lambda m:zh(m[0]),t).replace(' ','')
A={}
for i,q in enumerate(QS): A[f'q{i}']=q['say'];A[f'h{i}a']=say(q['h'][0]);A[f'h{i}b']=say(q['h'][1])
for i,t in enumerate(['好厲害！','真棒！','答對了！','你好會！','太強了！']): A[f'p{i}']=t
open(O+'/aud.js','w').write('window.AUD='+json.dumps(A,ensure_ascii=False)+';'); 
for k,v in A.items(): print(k,v)
txt=src+''.join(open(f'{O}/{f}').read() for f in('index.html','teacher.html','explain.html'))+open('src/world.js').read()+'0123456789／（），。、？！：；'
open('chars.txt','w').write(''.join(sorted(set(c for c in txt if ord(c)>31))))
subprocess.run(['pyftsubset','/home/claude/B.ttf','--text-file=chars.txt','--flavor=woff2','--layout-features=*','--output-file='+O+'/lib/zy.woff2'],check=True)
subprocess.run('npx esbuild src/world.js --minify --format=iife --log-level=error --outfile=site/lib/world.js',shell=True,check=True)
async def m():
    import edge_tts,edge_tts.communicate as c
    c._SSL_CTX=ssl.create_default_context(cafile='/root/.ccr/ca-bundle.crt')
    for k,t in A.items():
        f=f'{O}/a/{k}.mp3'
        if os.path.exists(f) and os.path.getsize(f)>2000: continue
        for n in range(5):
            try: await edge_tts.Communicate(t,'zh-TW-HsiaoChenNeural',rate='-12%',proxy=os.environ.get('HTTPS_PROXY')).save(f);break
            except Exception as e: err=e;await asyncio.sleep(2)
        else: print('FAIL',k,err);return
if '--tts' in sys.argv: asyncio.run(m())
