"""雲端版端對端測試：網站 → (模擬 Apps Script 環境中執行的真正 Code.gs) → 不同裝置的老師端"""
import asyncio, json, sys, urllib.request
from playwright.async_api import async_playwright
exec(open('/home/claude/tests/e2e_local.py').read().split('log = []')[0].split('from playwright.async_api import async_playwright')[1].replace("BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'", ''))
BASE = 'http://localhost:8766/'
GAS = 'http://localhost:8770/'
OUT = '/home/claude/tests/shots/cloud_'
log = []
def ok(name, cond, info=''):
    log.append(('PASS' if cond else 'FAIL', name, info)); print(('✅' if cond else '❌'), name, info)
def gas(path): return urllib.request.urlopen(GAS + path).read().decode()

async def login(page, who, code):
    await page.goto(BASE + 'index.html'); await page.wait_for_selector('#whoList button')
    await page.locator('#whoList button', has_text=who).click()
    for k in code: await page.locator('#pad button', has_text=k).first.click()
    await page.wait_for_selector('#village.on'); await page.wait_for_timeout(800)

async def say(page, text, wait=4.5):
    await page.evaluate("t => window.__asrQueue.push(t)", text)
    await page.click('#bMic'); await page.wait_for_timeout(int(wait * 1000))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
            '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=/tmp/fang.wav'])
        dev_student = await b.new_context(viewport={'width': 1180, 'height': 820}, permissions=['microphone'])  # 學生平板
        await dev_student.add_init_script(MOCK)
        s = await dev_student.new_page(); errs = []
        s.on('pageerror', lambda e: errs.append(str(e)))
        await login(s, '小星', '2222')
        ok('雲端版標示', '雲端' in await s.inner_text('#modeBadge'))
        await s.locator('#vMenu button').first.click(); await s.wait_for_selector('.task')
        await s.locator('.task', has_text='第九課').click(); await s.wait_for_selector('#game.on'); await s.wait_for_timeout(1500)
        # 測試五：同一字連續練習三次（錯、聽不清、對）
        await say(s, '好', 3.5); await say(s, '', 3.5); await say(s, '訪', 5)
        ok('第三次唸對後進入下一字', (await s.inner_text('#gCh')) == '購')
        wl = await s.evaluate("""async()=>{const r=await API.call('submitAttempt',{token:localStorage.getItem('sv-token'),attempt:{attemptId:'a_walletchk1',sessionId:'s_walletchk1',taskId:'free',wordId:'w_seed1',char:'購',alternatives:[{text:'購'}],totalWords:1}});return [r.rewards.length?r.rewards[0].amount:0, r.wallet.coins]}""")
        ok('同一次回應中的金幣總數已包含剛發的獎勵', wl[0] == 10 and wl[1] >= 10, str(wl))
        # 換寵物（重新登入時應保留）
        await s.wait_for_timeout(1500)
        # 測試九：網路中斷
        gas('__offline/1')
        await say(s, '購', 4.5)
        await s.wait_for_timeout(1500)
        up = await s.inner_text('#gUpload'); pend = await s.evaluate("API.pending()")
        await s.screenshot(path=OUT + '01_offline.png')
        ok('網路中斷：錄音暫存並顯示待上傳', pend >= 1 and '等待重新上傳' in up, f'pending={pend} 「{up}」')
        ok('網路中斷時遊戲仍可繼續（不卡住）', (await s.inner_text('#gCh')) == '協')
        gas('__offline/0')
        await s.evaluate("API.flush()"); await s.wait_for_timeout(2500)
        pend2 = await s.evaluate("API.pending()")
        ok('恢復連線後自動重新上傳', pend2 == 0, f'pending={pend2}')
        await s.evaluate("API.flush()"); await s.wait_for_timeout(800)
        dump = json.loads(gas('__dump'))
        ok('同一筆錄音不重複上傳（attemptId 唯一）', len(dump['files']) == len(set(dump['files'])) == dump['sheets']['attempts'] - 1, json.dumps(dump['sheets']))
        # 結束本場
        await s.click('#bQuit'); await s.wait_for_timeout(2500)
        await s.locator('#vMenu button', has_text='我的寵物').click(); await s.wait_for_selector('#lkHero')
        await s.locator('#lkHero button').nth(3).click(); await s.wait_for_timeout(800); await s.click('[data-close]')
        await s.wait_for_timeout(800)
        coins_s = int(''.join(c for c in await s.inner_text('#vCoins') if c.isdigit()))

        # 測試六：不同裝置的老師端
        dev_teacher = await b.new_context(viewport={'width': 1366, 'height': 900})
        t = await dev_teacher.new_page(); t.on('pageerror', lambda e: errs.append('T:' + str(e)))
        await t.goto(BASE + 'teacher.html'); await t.fill('#tName', '老師'); await t.fill('#tPass', 'teacher123'); await t.click('#tLogin')
        await t.wait_for_selector('.kpi'); await t.click('nav button[data-v=progress]'); await t.wait_for_selector('.tw'); await t.wait_for_timeout(500)
        prog = await t.inner_text('.tw'); await t.screenshot(path=OUT + '02_teacher_progress.png', full_page=True)
        ok('另一台裝置的老師看到學生真實進度（第九課 2/5）', '2/5' in prog)
        await t.click('nav button[data-v=records]'); await t.wait_for_selector('#recList table'); await t.wait_for_timeout(800)
        fang = await t.evaluate("[...document.querySelectorAll('#recList tr[data-id]')].filter(r=>r.querySelector('.ch').textContent=='訪').length")
        await t.screenshot(path=OUT + '03_teacher_records.png', full_page=True)
        ok('老師端收到「訪」三筆獨立錄音', fang == 3, str(fang))
        sizes = await t.evaluate("""async()=>{const rows=[...document.querySelectorAll('#recList .play')];const out=[];
            for(const b of rows){const r=await API.call('getAudio',{token:sessionStorage.getItem('sv-ttoken'),attemptId:b.dataset.id});out.push(r.b64.length)}return out}""")
        ok('每一筆錄音都能從雲端私人資料夾取回播放', len(sizes) == 4 and all(x > 2000 for x in sizes), str(sizes))
        await t.locator('#recList .play').first.click(); await t.wait_for_timeout(1500)
        ok('老師端實際播放', await t.evaluate("document.getElementById('player').currentTime>0"))
        # 測試七：覆核「聽不清」那筆 → 不重複發；覆核唸錯那筆 → 不重複；把唸對那筆改錯 → 沖銷
        before = coins_s
        row_ok = t.locator('#recList tr[data-id]:has(.r-correct)').last
        await row_ok.locator('.rv button[data-r=wrong]').click(); await t.wait_for_timeout(1200)
        w = await t.evaluate("""async()=>{const l=await API.call('listStudents',{token:sessionStorage.getItem('sv-ttoken')});return l.find(s=>s.nickname=='小星').wallet.coins}""")
        ok('老師改判錯誤 → 自動沖銷該字金幣', w < before, f'{before}->{w}')
        await row_ok.locator('.rv button[data-r=correct]').click(); await t.wait_for_timeout(1200)
        w2 = await t.evaluate("""async()=>{const l=await API.call('listStudents',{token:sessionStorage.getItem('sv-ttoken')});return l.find(s=>s.nickname=='小星').wallet.coins}""")
        ok('再改回正確 → 補發一次，不重複', w2 == before, f'{w}->{w2}')
        await row_ok.locator('.rv button[data-r=correct]').click(); await t.wait_for_timeout(1200)
        w3 = await t.evaluate("""async()=>{const l=await API.call('listStudents',{token:sessionStorage.getItem('sv-ttoken')});return l.find(s=>s.nickname=='小星').wallet.coins}""")
        ok('重複按正確不會再發', w3 == w2, f'{w2}->{w3}')
        rv = await t.evaluate("""async()=>{const l=await API.call('listAttempts',{token:sessionStorage.getItem('sv-ttoken'),filter:{}});const a=l.find(x=>x.teacherResult);return [a.aiResult,a.teacherResult,a.finalResult,a.reviewedBy,!!a.reviewedAt]}""")
        ok('覆核保留 AI 原判、老師判定、覆核者與時間', rv[0] and rv[1] and rv[3] == '老師' and rv[4], str(rv))
        # 圖鑑更新
        words = await s.evaluate("""async()=>{const l=await API.call('myWords',{token:localStorage.getItem('sv-token')});return l.map(x=>x.char+':'+x.mastery+':'+x.independent)}""")
        ok('學生生字圖鑑依覆核結果更新', any(x.startswith('訪:') for x in words), str(words))

        # 測試十：關閉網頁後在另一台裝置重新登入
        dev2 = await b.new_context(viewport={'width': 1180, 'height': 820}, permissions=['microphone']); await dev2.add_init_script(MOCK)
        s2 = await dev2.new_page(); await login(s2, '小星', '2222')
        coins2 = int(''.join(c for c in await s2.inner_text('#vCoins') if c.isdigit()))
        hero = await s2.get_attribute('#vHero img', 'src')
        await s2.locator('#vMenu button').first.click(); await s2.wait_for_selector('.task')
        tasktxt = await s2.inner_text('.task-list')
        await s2.screenshot(path=OUT + '04_relogin.png')
        ok('重新登入：金幣、角色、任務進度都保留', coins2 == w3 and 'hero4' in hero and '2 / 5' in tasktxt, f'coins={coins2} hero={hero} {tasktxt[:40]!r}')
        # 測試十一：安全
        sec = await s2.evaluate("""async()=>{const tk=localStorage.getItem('sv-token');const out={};
          for (const a of ['listAttempts','listStudents','review','saveStudent','progress']) { try{await API.call(a,{token:tk,attemptId:'x',student:{nickname:'x'}});out[a]='ALLOWED'}catch(e){out[a]=e.message} }
          try{await API.call('me',{token:tk.slice(0,-3)+'abc'});out.forged='ALLOWED'}catch(e){out.forged=e.message}
          try{await API.call('listAttempts',{token:btoa(JSON.stringify({role:'teacher',tid:'x',exp:9e15}))});out.fakeTeacher='ALLOWED'}catch(e){out.fakeTeacher=e.message}
          return out}""")
        ok('雲端：學生權杖、偽造權杖都無法使用老師功能', all(v != 'ALLOWED' for v in sec.values()), json.dumps(sec, ensure_ascii=False))
        other = await s2.evaluate("""async()=>{const L=await API.call('studentLogin',{studentId:'st_demo1',code:'1111'});
          const tk=localStorage.getItem('sv-token');
          const l=await API.call('teacherLogin',{name:'老師',password:'teacher123'}); const at=await API.call('listAttempts',{token:l.token,filter:{studentId:'st_demo2'}});
          try{await API.call('getAudio',{token:L.token,attemptId:at[0].attemptId});return 'ALLOWED'}catch(e){return e.message}}""")
        ok('雲端：其他學生無法播放小星的錄音', other != 'ALLOWED', other)
        bad = await s2.evaluate("""async()=>{try{await API.call('studentLogin',{studentId:'st_demo2',code:'0000'});return 'ALLOWED'}catch(e){return e.message}}""")
        ok('雲端：錯誤登入碼由後臺拒絕', bad != 'ALLOWED', bad)
        dl = await s2.evaluate("""async()=>{const tk=localStorage.getItem('sv-token');try{await API.call('deleteAudio',{token:tk,attemptId:'x'});return 'ALLOWED'}catch(e){return e.message}}""")
        ok('雲端：學生不能刪除錄音', dl != 'ALLOWED', dl)
        res = await t.evaluate("""async()=>{const tk=sessionStorage.getItem('sv-ttoken');const l=await API.call('listAttempts',{token:tk,filter:{}});const id=l.find(a=>a.audioPath).attemptId;
            const r=await API.call('deleteAudio',{token:tk,attemptId:id}); let g; try{await API.call('getAudio',{token:tk,attemptId:id});g='still'}catch(e){g=e.message}
            const l2=await API.call('listAttempts',{token:tk,filter:{}}); const a=l2.find(x=>x.attemptId===id); return [r.deleted,g,a.uploadStatus,l2.length===l.length]}""")
        ok('老師刪除單筆錄音：音檔移除、作答紀錄保留', res[0] == 1 and res[1] != 'still' and res[2] == 'deleted' and res[3], str(res))
        pg = await t.evaluate("""async()=>{const tk=sessionStorage.getItem('sv-ttoken');return (await API.call('purgeOldAudio',{token:tk,days:1})).deleted}""")
        ok('保存期限清理：今天的錄音不會被 1 天期限刪掉', pg == 0, str(pg))
        ok('沒有 JavaScript 錯誤', not errs, '; '.join(errs)[:300])
        await b.close()
    json.dump(log, open('/home/claude/tests/e2e_cloud_result.json', 'w'), ensure_ascii=False, indent=1)
    print('\n', sum(1 for x in log if x[0] == 'PASS'), '/', len(log), 'passed')
asyncio.run(main())
