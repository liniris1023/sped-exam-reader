import asyncio,edge_tts,os
Z='ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙㄧㄨㄩㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ'
Q=[('書包','包','ㄅㄠ'),('河馬','河','ㄏㄜ'),('蛋糕','糕','ㄍㄠ'),('草莓','草','ㄘㄠ'),('太陽','陽','ㄧㄤ'),('青蛙','青','ㄑㄧㄥ'),('鯨魚','鯨','ㄐㄧㄥ'),('電話','話','ㄏㄨㄚ'),('猴子','猴','ㄏㄡ'),('剪刀','刀','ㄉㄠ'),('蜜蜂','蜂','ㄈㄥ'),('螃蟹','蟹','ㄒㄧㄝ'),('彩虹','虹','ㄏㄨㄥ'),('毛巾','巾','ㄐㄧㄣ'),('青椒','椒','ㄐㄧㄠ'),('蜻蜓','蜓','ㄊㄧㄥ')]
J={f's{i}':(c,'-10%') for i,c in enumerate(Z)}
for i,t in enumerate(['一聲','二聲','三聲','四聲','輕聲']): J[f't{i}']=(t,'-10%')
for i,(w,c,z) in enumerate(Q):
    J[f'w{i}']=(f'{w}。{w}的{c}。','-20%'); J[f'p{i}']=('，'.join(z)+f'，{c}。{w}的{c}。','-20%')
J.update({'ok0':('答對了，好棒！','+0%'),'ok1':('好厲害！','+0%'),'ok2':('太棒了，得到積木了！','+0%'),'no5':('再試試看，從五個裡面選一個。','-10%'),'no3':('沒關係，從三個裡面選一個。','-10%'),'no':('再試試看，你可以的！','-5%'),'done':('哇！積木組好了，它動起來了！','+0%'),'how':('看圖，寫出畫線的字的注音。先按注音，再按聲調。','-15%')})
async def m():
    s=asyncio.Semaphore(6)
    async def g(k,v):
        async with s:
            for _ in range(4):
                try: await edge_tts.Communicate(v[0],'zh-TW-HsiaoChenNeural',rate=v[1]).save(f'site/audio/{k}.mp3'); return
                except Exception as e: err=e; await asyncio.sleep(1)
            print('FAIL',k,err)
    await asyncio.gather(*[g(k,v) for k,v in J.items()])
asyncio.run(m())
