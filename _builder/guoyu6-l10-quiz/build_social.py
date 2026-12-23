import sys, json, hashlib, asyncio, os, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import certifi; certifi.where = lambda: '/root/.ccr/ca-bundle.crt'
import edge_tts
from data_social import build, UI, ui_extra

REPO = "/home/claude/sped-exam-reader"
OUT = f"{REPO}/guoyu6-l10-quiz"
os.makedirs(f"{OUT}/a", exist_ok=True)

secs = build()
texts = set()
def walk(x):
    if isinstance(x, list):
        if len(x) == 2 and x[0] == "zh" and isinstance(x[1], str): texts.add(x[1]); return
        for y in x: walk(y)
    elif isinstance(x, dict):
        for k, v in x.items(): walk(v)
walk(secs)
texts |= set(UI) | set(ui_extra())

aud = {}
for t in sorted(texts):
    aud["zh|" + t] = "a/" + hashlib.md5(t.encode()).hexdigest()[:10] + ".mp3"

sem = asyncio.Semaphore(4)
async def gen(t, path):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    async with sem:
        for _ in range(3):
            try:
                await edge_tts.Communicate(t, "zh-TW-HsiaoChenNeural").save(path); return
            except Exception as e:
                err = e; await asyncio.sleep(2)
        print("FAIL", t, err)
async def main():
    await asyncio.gather(*[gen(t, f"{OUT}/{p}") for t, p in ((k[3:], v) for k, v in aud.items())])
asyncio.run(main())
# remove clips no longer used
used={os.path.basename(v) for v in aud.values()}
for f in os.listdir(f"{OUT}/a"):
    if f not in used: os.remove(f"{OUT}/a/{f}")
# drop missing clips (browser voice fallback)
aud = {k: v for k, v in aud.items() if os.path.exists(f"{OUT}/{v}") and os.path.getsize(f"{OUT}/{v}") > 0}

import shutil
shutil.copytree(f"{REPO}/kongcheng6-quiz/lib", f"{OUT}/lib", dirs_exist_ok=True)
src = open(f"{REPO}/math6-exam1/index.html", encoding="utf-8").read()
head = src[:src.index("<script>\nconst DATA=")]
head = head.replace("<title>六上數學第一次評量報讀</title>", "<title>國語第十課練習卷報讀</title>")
head = head.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate"><meta http-equiv="Pragma" content="no-cache"><meta http-equiv="Expires" content="0">',1)
for a_, b_ in [("https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js","lib/html2canvas.min.js"),
               ("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js","lib/jspdf.umd.min.js"),
               ("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js","lib/qrcode.min.js")]:
    assert a_ in head; head = head.replace(a_, b_)
extra = open(os.path.join(os.path.dirname(__file__), "social_extra.css"), encoding="utf-8").read()
head = head.replace('<div class="wrap">\n  <div class="tools"', "<style>\n" + extra + "\n</style>\n" + '<div class="wrap">\n  <div class="tools"', 1)
js = open(os.path.join(os.path.dirname(__file__), "social_app.js"), encoding="utf-8").read()
js = js.replace("/*DATA*/", json.dumps({"secs": secs, "aud": aud}, ensure_ascii=False))
open(f"{OUT}/index.html", "w", encoding="utf-8").write(head + "<script>\n" + js + "</script>\n\n</body></html>\n")
print("clips", len(aud), "of", len(texts))

# ---------- 測試版（guoyu6-l10-quiz-test）：可自由跳題、一鍵填答、直接交卷；音檔共用正式版 ----------
html = open(f"{OUT}/index.html", encoding="utf-8").read()
def rep(a, b):
    global html
    assert a in html, a[:60]
    html = html.replace(a, b)
rep("<title>國語第十課練習卷報讀</title>", "<title>國語第十課練習卷報讀測試版</title>")
rep('"a/', '"../guoyu6-l10-quiz/a/')
rep('src="lib/', 'src="../guoyu6-l10-quiz/lib/')
rep("</style>\n<div class=\"wrap\">", ".testbar{margin-top:.6rem;border:3px dashed var(--bad);color:var(--bad);border-radius:.7rem;padding:.4rem .8rem;font-weight:900;font-size:.85rem;display:flex;flex-wrap:wrap;gap:.4rem .8rem;align-items:center}\n.testbar .tool{color:var(--fg)}\n</style>\n<div class=\"wrap\">")
rep('  <main id="main"></main>', '<div class="testbar" role="note"><b>測試版</b>　可以自由跳題，不用每題都寫；作答不會影響學生的正式版。\n  <span class="row" style="gap:.4rem"><button type="button" class="tool" id="tFill">一鍵隨機填答</button><button type="button" class="tool" id="tSubmit">直接交卷看 PDF</button><button type="button" class="tool" id="tClear">清除全部答案</button></span></div>\n  <main id="main"></main>')
rep('const KEY="guoyu6-l10-quiz-1151-pub";', 'const KEY="guoyu6-l10-quiz-1151-pub-test";')
rep('sped-exam-reader/guoyu6-l10-quiz/";', 'sped-exam-reader/guoyu6-l10-quiz-test/";')
rep('$("nextBtn").classList.toggle("locked",!isDone(it));', '$("nextBtn").classList.toggle("locked",false);')
rep("function reach(){ const n", "function reach(){ return ITEMS.length-1; const n")
rep("  if(!isDone(it)){ say1(", "  if(false){ say1(")
rep('${miss.length?" disabled":""}>${miss.length?"寫完才能交卷":"交卷"}', '>${miss.length?"還是要交卷（測試）":"交卷"}')
rep('$("submitBtn").onclick=()=>{ if(ITEMS.some(it=>!isDone(it)))return; st.t1', '$("submitBtn").onclick=()=>{ st.t1')
rep('const PDF_BASE="六上國語第十課練習卷_耶誕節";', 'const PDF_BASE="六上國語第十課練習卷_測試版";')
rep("applySettings();\nif(!checkHash())", """$("tFill").onclick=()=>{ ITEMS.forEach(it=>{ const r=n=>Math.floor(Math.random()*n);
  if(it.t==="tf")st.ans[it.id]=r(2); else if(it.t==="choice")st.ans[it.id]=r(4);
  else if(it.t==="order"){ const p=["1","2","3","4"]; for(let i=3;i>0;i--){ const j=r(i+1); [p[i],p[j]]=[p[j],p[i]]; } st.ans[it.id]=p.join(""); }
  else { let v=""; for(let k=0;k<it.o.length;k++) if(Math.random()<.5)v+=k; st.ans[it.id]=v||"0"; } });
  if(!st.t0)st.t0=Date.now(); save(); show(view==="home"?"home":"q"); };
$("tSubmit").onclick=()=>{ stopSpeak(); if(!st.t0)st.t0=Date.now(); st.t1=Date.now(); save(); show("done"); };
$("tClear").onclick=()=>{ stopSpeak(); st.ans={}; st.i=0; st.t0=null; st.t1=null; save(); show("home"); };
applySettings();
if(!checkHash())""")
os.makedirs(f"{REPO}/guoyu6-l10-quiz-test", exist_ok=True)
open(f"{REPO}/guoyu6-l10-quiz-test/index.html", "w", encoding="utf-8").write(html)
print("test version written")

rep('href="teacher.html"', 'href="../guoyu6-l10-quiz/teacher.html?test=1"')
open(f"{REPO}/guoyu6-l10-quiz-test/index.html", "w", encoding="utf-8").write(html)

# ---------- 老師後台 ----------
t = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "teacher.html"), encoding="utf-8").read()
tdata = [{"no": s["no"], "zh": s["zh"], "per": s["per"], "pct": s["pct"], "items": [{k: it.get(k) for k in ("lab", "stem", "o", "a", "why")} | {"t": it.get("t", s["type"])} for it in s["items"]]} for s in secs]
open(f"{OUT}/teacher.html", "w", encoding="utf-8").write(t.replace("/*DATA*/", json.dumps(tdata, ensure_ascii=False)))
print("teacher page written")
