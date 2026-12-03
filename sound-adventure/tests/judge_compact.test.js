const vm=require('vm'),fs=require('fs');const c=vm.createContext({});
['Dict.gs','Judge.gs'].forEach(f=>vm.runInContext(fs.readFileSync('/home/claude/site/backend/'+f,'utf8'),c));
const J=c.Judge;const t=(ch,acc,x)=>console.log(ch,x,J.judge(ch,acc,[{text:x,confidence:.8}],{}).result);
t('訪',['ㄈㄤˇ'],'仿');t('訪',['ㄈㄤˇ'],'紡');t('訪',['ㄈㄤˇ'],'放');t('訪',['ㄈㄤˇ'],'好');t('行',['ㄏㄤˊ'],'航');t('夠',['ㄍㄡˋ'],'購物');t('協',['ㄒㄧㄝˊ'],'鞋');t('虫',['ㄔㄨㄥˊ'],'蟲');t('鮭',['ㄍㄨㄟ'],'歸');
