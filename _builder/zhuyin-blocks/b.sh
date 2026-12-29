npx esbuild app.js --bundle --minify --format=iife --outfile=site/app.js 2>&1 | grep -i -E "error|kb" 
python3 -c "
import base64;open('site/index.html','w').write(open('page.html').read().replace('@@F',base64.b64encode(open('k.woff2','rb').read()).decode()))"
