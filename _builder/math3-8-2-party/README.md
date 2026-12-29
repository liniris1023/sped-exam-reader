分數派對大闖關（小三數學 8-2 單位分數的累加）
- 學生端 math3-8-2-party/index.html、老師看板 teacher.html、檢討視窗 explain.html，題目與判斷在 data.js。
- 賽道程式原始檔 src/world.js；build.py 會壓縮成 lib/world.js、重做注音字型 lib/zy.woff2 與語音 a/（--tts）。
- 作答紀錄用根目錄 cloud.js 的 cloudResult／cloudList，考試名稱「小三數學8-2分數派對」。加 ?test=1 會存成測試紀錄。
- 改了 data.js、world.js 要把網頁裡的 ?v=、VER 和 ver.txt 一起加 1，平板才會自動換新版。
