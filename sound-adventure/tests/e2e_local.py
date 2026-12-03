"""端對端測試（本機展示版）：真實 MediaRecorder 錄下假麥克風音檔，語音辨識以模擬結果注入（headless 瀏覽器無法連 Google 辨識服務）"""
import asyncio, json, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
OUT = '/home/claude/tests/shots/'
MOCK = r"""
(() => {
  window.__asrQueue = [];
  class FakeSR {
    constructor(){ this.lang=''; }
    start(){
      const self=this, txt = window.__asrQueue.length ? window.__asrQueue.shift() : null;
      window.__asrStarted = (window.__asrStarted||0)+1;
      setTimeout(()=>{
        if (txt === '__error__') { self.onerror && self.onerror({error:'network'}); }
        else if (txt) {
          const alt = txt.split('|').map(t=>({transcript:t, confidence:0.82}));
          const r = Object.assign(alt, {isFinal:true});
          self.onresult && self.onresult({resultIndex:0, results:[r]});
        }
        self.onend && self.onend();
      }, 1500);
      // 模擬真實瀏覽器：先送出即時（未定稿）結果
      if (txt && txt !== '__error__') setTimeout(()=>{ const r=Object.assign([{transcript:txt.split('|')[0],confidence:0}],{isFinal:false}); self.onresult && self.onresult({resultIndex:0, results:[r]}); }, 500);
    }
    stop(){} abort(){}
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  window.confirm = () => true;
})();
"""
log = []
def ok(name, cond, info=''):
    log.append(('PASS' if cond else 'FAIL', name, info)); print(('✅' if cond else '❌'), name, info)

async def say(page, text, wait=4.5):
    await page.evaluate("t => window.__asrQueue.push(t)", text)
    await page.click('#bMic')
    await page.wait_for_timeout(int(wait * 1000))

async def main():
    import os; os.makedirs(OUT, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=/tmp/fang.wav', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, permissions=['microphone'])
        await ctx.add_init_script(MOCK)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append('console:' + m.text) if m.type == 'error' else None)
        await page.goto(BASE + 'index.html')
        await page.wait_for_selector('#whoList button')
        await page.screenshot(path=OUT + '01_login.png')
        n = await page.locator('#whoList button').count(); ok('登入畫面顯示學生頭像', n == 4, f'{n} 位')
        # 錯誤登入碼
        await page.locator('#whoList button', has_text='小星').click()
        for k in '9999': await page.locator('#pad button', has_text=k).first.click()
        await page.wait_for_timeout(500)
        ok('錯誤登入碼被後臺拒絕', '不對' in await page.inner_text('#loginErr'))
        for k in '2222': await page.locator('#pad button', has_text=k).first.click()
        await page.wait_for_selector('#village.on', timeout=5000)
        await page.wait_for_timeout(800)
        await page.screenshot(path=OUT + '02_village.png')
        ok('登入後進入冒險村莊', True, await page.inner_text('#vName'))
        # 今日任務
        await page.locator('#vMenu button').first.click()
        await page.wait_for_selector('.task')
        await page.screenshot(path=OUT + '03_tasks.png')
        await page.locator('.task', has_text='第九課').click()
        await page.wait_for_selector('#game.on'); await page.wait_for_timeout(1500)
        await page.screenshot(path=OUT + '04_game.png')
        ok('遊戲畫面顯示第一個生字', (await page.inner_text('#gCh')) == '訪')
        coins0 = int(await page.inner_text('#gCoinN'))
        # 1. 訪 → 辨識為「仿」（同音）
        await page.evaluate("t => window.__asrQueue.push(t)", '仿')
        t_click = await page.evaluate("performance.now()")
        await page.click('#bMic'); await page.wait_for_timeout(250)
        await page.screenshot(path=OUT + '05_recording.png')
        st = await page.inner_text('#gStatusT'); ok('錄音中顯示「正在錄音」', '正在錄音' in st, st)
        for _ in range(60):
            if '正確' in await page.inner_text('#gStatusT'): break
            await page.wait_for_timeout(25)
        react = (await page.evaluate("performance.now()")) - t_click
        ok('一唸對就立刻判定（不用等錄音結束）', react < 1200, f'按下麥克風後 {react:.0f} ms 判定正確（模擬即時辨識在 500 ms 出現）')
        await page.wait_for_timeout(230); await page.screenshot(path=OUT + '06_jump.png')
        await page.wait_for_timeout(100); await page.screenshot(path=OUT + '06_correct.png')
        st = await page.inner_text('#gStatusT'); ok('同音字「仿」判定為唸讀正確（同音）', '同音' in st, st)
        await page.wait_for_timeout(1400)
        coins1 = int(await page.inner_text('#gCoinN')); ok('第一次獨立唸對 +10 金幣', coins1 - coins0 == 10, f'{coins0}->{coins1}')
        ok('自動進入下一字「購」', (await page.inner_text('#gCh')) == '購')
        # 2. 購 → 「好」錯誤
        await say(page, '好', 2.4)
        await page.screenshot(path=OUT + '07_wrong.png')
        st = await page.inner_text('#gStatusT'); ok('唸錯顯示「再試一次」且停在原字', '再試一次' in st and (await page.inner_text('#gCh')) == '購', st)
        c = int(await page.inner_text('#gCoinN')); ok('唸錯不給金幣、不扣金幣', c == coins1)
        # 3. 購 → 沒有辨識結果但有聲音 → 我沒有聽清楚
        await say(page, '', 2.4)
        st = await page.inner_text('#gStatusT'); ok('辨識不到文字 → 我沒有聽清楚（待確認，不判錯）', '沒有' in st, st)
        # 4. 購 → 「夠」（同音），第三次 → 6 金幣
        await say(page, '夠', 4.2)
        c2 = int(await page.inner_text('#gCoinN')); ok('第三次唸對 +6 金幣', c2 - c == 6, f'{c}->{c2}')
        # 5. 協 → 先看注音 → 「鞋」
        ok('下一字「協」', (await page.inner_text('#gCh')) == '協')
        await page.click('#bZy'); await page.wait_for_timeout(300)
        ok('注音提示顯示ㄒㄧㄝˊ', 'ㄒㄧㄝˊ' in await page.inner_text('#gZy'))
        await say(page, '鞋', 4.2)
        c3 = int(await page.inner_text('#gCoinN')); ok('看注音後唸對 +5 金幣', c3 - c2 == 5, f'{c2}->{c3}')
        # 6. 挖 → 聽示範（播放時麥克風鎖住）→ 唸對
        await page.click('#bDemo'); await page.wait_for_timeout(200)
        ok('播放示範時麥克風按鈕停用', await page.is_disabled('#bMic'))
        await page.wait_for_timeout(3500)
        await say(page, '挖', 4.2)
        c4 = int(await page.inner_text('#gCoinN')); ok('聽示範後唸對 +3 金幣', c4 - c3 == 3, f'{c3}->{c4}')
        # 7. 夠 → 先跳過，再回來唸對
        await page.click('#bSkip'); await page.wait_for_timeout(1200)
        await page.wait_for_timeout(5000)
        await page.screenshot(path=OUT + '08_skip_end.png')
        txt = await page.inner_text('#modalBody') if await page.is_visible('#modal.on') else ''
        ok('跳過後任務結束並列出待複習字', '還要多練習' in txt and '夠' in txt, txt[:80].replace('\n', ' '))
        await page.screenshot(path=OUT + '09_result.png')
        # 再次挑戰
        await page.click('#rAgain'); await page.wait_for_timeout(1500)
        ok('再次挑戰帶入複習字', len(await page.inner_text('#gCh')) == 1)
        # 唸完全部
        for i in range(6):
            ch = await page.inner_text('#gCh')
            if not await page.evaluate("!!G && !G.ended"): break
            await say(page, ch, 4.2)
        await page.wait_for_timeout(4500)
        await page.screenshot(path=OUT + '10_chest.png')
        ok('全部唸完開寶箱／結果', await page.is_visible('#modal.on'))
        pending = await page.evaluate("API.pending()")
        ok('待上傳佇列清空（每筆都已儲存）', pending == 0, str(pending))

        # ---------- 老師端 ----------
        t = await ctx.new_page(); t.on('pageerror', lambda e: errs.append('T:' + str(e)))
        await t.goto(BASE + 'teacher.html')
        await t.fill('#tName', '老師'); await t.fill('#tPass', 'teacher123'); await t.click('#tLogin')
        await t.wait_for_selector('.kpi'); await t.wait_for_timeout(500)
        await t.screenshot(path=OUT + '11_teacher_overview.png', full_page=True)
        await t.click('nav button[data-v=records]'); await t.wait_for_selector('#recList table'); await t.wait_for_timeout(400)
        rows = await t.locator('#recList tr[data-id]').count()
        plays = await t.locator('#recList .play').count()
        await t.screenshot(path=OUT + '12_teacher_records.png', full_page=True)
        ok('老師端收到每一次唸讀（含唸錯、待確認）', rows >= 9, f'{rows} 筆')
        ok('每筆都有獨立錄音可播放', plays == rows, f'{plays} 個播放鍵')
        buy = await t.evaluate("T => 0") if False else await t.evaluate("[...document.querySelectorAll('#recList tr[data-id]')].filter(r=>r.querySelector('.ch').textContent=='購').length")
        ok('「購」第一場唸三次＋複習一次 → 四筆獨立錄音', buy == 4, str(buy))
        # 播放一筆：確認音檔不是空的
        size = await t.evaluate("""async () => { const out=[]; for (const b of document.querySelectorAll('#recList .play')) {
            const r = await API.call('getAudio',{token:sessionStorage.getItem('sv-ttoken'),attemptId:b.dataset.id}); out.push(r.b64.length); } return out; }""")
        ok('每一筆都有錄到音檔，且有含語音的錄音（假麥克風是 1 秒語音＋2 秒靜音循環）', min(size) > 300 and max(size) > 2000, str(size))
        await t.locator('#recList .play').first.click(); await t.wait_for_timeout(1500)
        playing = await t.evaluate("!document.getElementById('player').paused || document.getElementById('player').currentTime>0")
        ok('老師端可播放錄音', playing)
        # 覆核：把「沒有聽清楚」那筆改成構音可接受 → 不會補發（同場已有獎勵），把第一筆「錯誤」那筆改正確也不重複
        coinsBefore = await t.evaluate("""async()=>{const l=await API.call('listStudents',{token:sessionStorage.getItem('sv-ttoken')});return l.find(s=>s.nickname=='小星').wallet.coins}""")
        unc = t.locator('#recList tr[data-id]:has(.r-no_speech), #recList tr[data-id]:has(.r-uncertain)').first
        await unc.locator('.rv button[data-r=acceptable]').click(); await t.wait_for_timeout(600)
        coinsAfter = await t.evaluate("""async()=>{const l=await API.call('listStudents',{token:sessionStorage.getItem('sv-ttoken')});return l.find(s=>s.nickname=='小星').wallet.coins}""")
        ok('覆核同一場已得獎的字不重複發金幣', coinsAfter == coinsBefore, f'{coinsBefore}->{coinsAfter}')
        await t.click('nav button[data-v=progress]'); await t.wait_for_selector('.tw'); await t.wait_for_timeout(300)
        await t.screenshot(path=OUT + '13_teacher_progress.png', full_page=True)
        prog = await t.inner_text('.tw')
        ok('闖關進度顯示小星第九課 5/5 已完成', '5/5' in prog, '')
        await t.click('nav button[data-v=quick]'); await t.wait_for_timeout(1200)
        await t.screenshot(path=OUT + '14_teacher_quick.png')
        # 題庫：直接輸入拆字
        await t.click('nav button[data-v=words]'); await t.wait_for_selector('#wIn')
        await t.fill('#wIn', '訪購協挖夠'); await t.click('#wSplit'); await t.wait_for_selector('#wPrev table')
        cnt = await t.locator('#wPrev tr[data-i]').count(); ok('輸入「訪購協挖夠」自動拆成 5 字', cnt == 5)
        await t.fill('#wIn', '行，長、 樂\n行'); await t.click('#wSplit'); await t.wait_for_timeout(500)
        cnt = await t.locator('#wPrev tr[data-i]').count(); ok('逗號頓號換行與重複字處理（行長樂）', cnt == 3, str(cnt))
        poly = await t.inner_text('#wPrev'); ok('破音字列出多個讀音供老師勾選', 'ㄒㄧㄥˊ' in poly and 'ㄏㄤˊ' in poly)
        await t.fill('#wLesson', '第十課')
        await t.locator('#wPrev tr[data-i]').first.locator('.r').nth(0).uncheck()
        await t.locator('#wPrev tr[data-i]').first.locator('.r').nth(1).check()
        await t.click('#wCfAll'); await t.click('#wSave'); await t.wait_for_timeout(800)
        await t.screenshot(path=OUT + '15_teacher_words.png', full_page=True)
        w = await t.evaluate("""async()=>{const l=await API.call('listWords',{token:sessionStorage.getItem('sv-ttoken')});return l.filter(x=>x.lesson=='第十課').map(x=>x.char+':'+x.accepted.join('/'))}""")
        ok('老師指定破音字讀音（行＝ㄏㄤˊ）', any(x.startswith('行:ㄏㄤˊ') for x in w), str(w))
        # 任務：跨課選字派送
        await t.click('nav button[data-v=tasks]'); await t.wait_for_selector('#kGrid')
        await t.locator('#kGrid label', has_text='訪').first.click(); await t.locator('#kGrid label', has_text='撲').first.click(); await t.locator('#kGrid label', has_text='行').first.click()
        await t.fill('#tTitle', '跨課測試'); await t.check('input[name=as][value=pick]'); await t.locator('.sp').nth(1).check()
        await t.click('#tGo'); await t.wait_for_timeout(800)
        tasks = await t.evaluate("""async()=>{const l=await API.call('listTasks',{token:sessionStorage.getItem('sv-ttoken')});return l.map(x=>x.title+':'+x.words.map(w=>w.char).join(''))}""")
        ok('跨課選字建立任務並保存當下版本', any(x == '跨課測試:訪撲行' for x in tasks), str(tasks))
        await t.screenshot(path=OUT + '16_teacher_tasks.png', full_page=True)

        # ---------- 安全：學生權杖不能做老師的事 ----------
        sec = await page.evaluate("""async()=>{const tk=localStorage.getItem('sv-token');const out={};
          for (const a of ['listAttempts','listStudents','review','saveStudent']) { try{await API.call(a,{token:tk,attemptId:'x',student:{nickname:'x'}});out[a]='ALLOWED'}catch(e){out[a]=e.message} }
          return out}""")
        ok('學生權杖無法進入老師功能', all(v != 'ALLOWED' for v in sec.values()), json.dumps(sec, ensure_ascii=False))
        other = await page.evaluate("""async()=>{const tk=localStorage.getItem('sv-token');
          const T=await API.call('teacherLogin',{name:'老師',password:'teacher123'});
          const l=await API.call('listAttempts',{token:T.token}); const o=l.find(a=>a.studentId!=='st_demo2');
          // 先讓另一位學生產生一筆紀錄
          const L=await API.call('studentLogin',{studentId:'st_demo1',code:'1111'});
          const r=await API.call('submitAttempt',{token:L.token,attempt:{attemptId:'a_secTest01',sessionId:'s_secTest',taskId:'free',wordId:'w_seed0',char:'訪',alternatives:[{text:'訪'}],audioB64:'AAAA',audioMime:'audio/webm'}});
          try{await API.call('getAudio',{token:tk,attemptId:'a_secTest01'});return 'ALLOWED'}catch(e){return e.message}}""")
        ok('學生不能播放其他學生的錄音', other != 'ALLOWED', other)
        fake = await page.evaluate("""async()=>{const tk=localStorage.getItem('sv-token');const me=await API.call('me',{token:tk});
          try{await API.call('submitAttempt',{token:tk,attempt:{attemptId:'a_dupTest1',sessionId:'s_x1',taskId:'free',wordId:'w_seed0',char:'訪',alternatives:[{text:'訪'}],coins:9999}});}catch(e){}
          const r2=await API.call('submitAttempt',{token:tk,attempt:{attemptId:'a_dupTest1',sessionId:'s_x1',taskId:'free',wordId:'w_seed0',char:'訪',alternatives:[{text:'訪'}]}});
          const me2=await API.call('me',{token:tk}); return [me.wallet.coins, me2.wallet.coins, r2.duplicate]}""")
        ok('學生無法自行指定金幣、重複送出不重複發放', fake[1] - fake[0] == 10 and fake[2] is True, str(fake))

        # ---------- 魔王討伐（高組：自動錄音、限時） ----------
        await page.evaluate("localStorage.removeItem('sv-token')"); await page.reload()
        await page.wait_for_selector('#whoList button')
        await page.locator('#whoList button', has_text='阿翔').click()
        for k in '3333': await page.locator('#pad button', has_text=k).first.click()
        await page.wait_for_selector('#village.on'); await page.wait_for_timeout(600)
        await page.screenshot(path=OUT + '17_village_high.png')
        await page.locator('#vMenu button').first.click(); await page.wait_for_selector('.task')
        await page.locator('.task', has_text='魔王').click()
        await page.wait_for_selector('#game.on'); await page.wait_for_timeout(500)
        words = await page.evaluate("G.words.map(w=>w.char)")
        # 依出題順序預先排好每次自動收音的辨識結果（第 3 字故意唸錯一次）
        seq = words[:2] + ['好'] + words[2:]
        await page.evaluate("q => { window.__asrQueue.push(...q) }", seq)
        await page.wait_for_timeout(1300)
        await page.screenshot(path=OUT + '18_boss.png')
        ok('魔王模式依題數產生 5 隻怪物', await page.evaluate("G.monsters.length") == 5, str(await page.evaluate("G.monsters.map(m=>m.name+m.max)")))
        ok('高組自動錄音（出題即收音，不用按鍵）', (await page.evaluate("window.__asrStarted||0")) >= 1)
        # 等到進入辨識／攻擊動畫
        for _ in range(40):
            if await page.evaluate("G.state") in ('anim', 'judging'): break
            await page.wait_for_timeout(50)
        used_b = await page.evaluate("G.used"); st = await page.evaluate("G.state")
        await page.wait_for_timeout(700); used_c = await page.evaluate("G.used")
        await page.screenshot(path=OUT + '19_boss_attack.png')
        ok('辨識與攻擊動畫期間倒數暫停', st in ('anim', 'judging') and abs(used_c - used_b) < 0.05, f'state={st} {used_b:.2f}->{used_c:.2f}')
        await page.wait_for_timeout(1500)
        ok('唸對後魔王血量減少', await page.evaluate("G.monsters[0].hp") < await page.evaluate("G.monsters[0].max"))
        shot = False
        for i in range(140):
            if not await page.evaluate("!!G && !G.ended"): break
            if not shot and await page.evaluate("G.combo") >= 3:
                await page.wait_for_timeout(900); await page.screenshot(path=OUT + '20_boss_combo.png'); shot = True
            await page.wait_for_timeout(500)
        combo = await page.evaluate("G ? G.maxCombo : -1")
        await page.wait_for_timeout(5000)
        await page.screenshot(path=OUT + '21_boss_result.png')
        txt = await page.inner_text('#modalBody') if await page.is_visible('#modal.on') else ''
        ok('擊敗 5 隻怪物並顯示結果（連擊、時間、金幣）', '打敗魔王' in txt and '最高連擊' in txt and '5 / 5' in txt, txt[:120].replace('\n', ' '))
        ok('唸錯一次後連擊重算', combo == len(words) - 2, f'maxCombo={combo}')

        # ---------- 手機版面 ----------
        m = await b.new_context(viewport={'width': 390, 'height': 760}, is_mobile=True, has_touch=True, permissions=['microphone'])
        await m.add_init_script(MOCK)
        mp = await m.new_page(); await mp.goto(BASE + 'index.html'); await mp.wait_for_selector('#whoList button')
        await mp.locator('#whoList button', has_text='測試者').click()
        for k in '0000': await mp.locator('#pad button', has_text=k).first.click()
        await mp.wait_for_selector('#village.on'); await mp.wait_for_timeout(600)
        await mp.screenshot(path=OUT + '22_mobile_village.png')
        await mp.locator('#vMenu button', has_text='金幣尋寶').click(); await mp.wait_for_selector('#pLesson button')
        await mp.screenshot(path=OUT + '23_mobile_picker.png')
        await mp.locator('#pLesson button').first.click(); await mp.wait_for_selector('#game.on'); await mp.wait_for_timeout(1200)
        await mp.screenshot(path=OUT + '24_mobile_game.png')
        over = await mp.evaluate("document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('#game .controls button, #gCard')].some(e=>{const r=e.getBoundingClientRect();return r.right>innerWidth+1||r.left<-1})")
        ok('手機直式沒有版面溢出', not over)
        fs = await mp.evaluate("parseFloat(getComputedStyle(document.getElementById('gCh')).fontSize)")
        ok('手機上生字夠大（≥96px）', fs >= 96, f'{fs}px')
        lg = await b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, permissions=['microphone'])
        await lg.add_init_script(MOCK); lp = await lg.new_page()
        await lp.goto(BASE + 'index.html'); await lp.wait_for_selector('#whoList button')
        await lp.locator('#whoList button', has_text='測試者').click()
        for k in '0000': await lp.locator('#pad button', has_text=k).first.click()
        await lp.wait_for_selector('#village.on'); await lp.wait_for_timeout(500); await lp.screenshot(path=OUT + '25a_landscape_village.png'); await lp.locator('#vMenu button', has_text='金幣尋寶').click(); await lp.wait_for_selector('#pLesson button')
        await lp.locator('#pLesson button').first.click(); await lp.wait_for_selector('#game.on'); await lp.wait_for_timeout(1200)
        await lp.screenshot(path=OUT + '25_mobile_landscape.png')
        # 低干擾模式
        await lp.evaluate("document.body.classList.add('lowstim')"); await lp.wait_for_timeout(300)
        await lp.screenshot(path=OUT + '26_lowstim.png')

        ok('沒有 JavaScript 錯誤', not [e for e in errs if 'favicon' not in e and 'fonts.g' not in e], '; '.join(errs)[:300])
        await b.close()
    json.dump(log, open('/home/claude/tests/e2e_local_result.json', 'w'), ensure_ascii=False, indent=1)
    print('\n', sum(1 for x in log if x[0] == 'PASS'), '/', len(log), 'passed')

asyncio.run(main())
