from pathlib import Path
import re,base64,json,urllib.request,io
from PIL import Image
import os
root=Path(__file__).resolve().parents[1]
BASE=os.environ.get('GJ_TEST_BASE','http://127.0.0.1:8765')
def asset(p):
 im=Image.open(p);im.thumbnail((1100,1100));buf=io.BytesIO();im.save(buf,format='WEBP',quality=86);return 'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode()
assets={str(p.relative_to(root)):asset(p) for p in (root/'img').glob('*.webp')}
html=(root/'index.html').read_text();css=(root/'app.css').read_text()
for key,val in assets.items():css=css.replace(key,val)
html=re.sub(r'<link rel="stylesheet"[^>]*>',lambda m:'<style>'+css+'</style>',html)
for name in ['revision-lab.js','review-studio.js','ornaments.js','library.js']:
 html=re.sub(r'<script src="'+re.escape(name)+r'[^\"]*"></script>',lambda m:'<script>'+ (root/name).read_text()+'</script>',html)
# Set actual API snapshots and image URL rewriting, including dynamically created assets.
api={}
for endpoint in ['/api/status','/api/library','/api/archive','/api/collection','/api/library?discipline=%E6%95%99%E8%82%B2%E5%AD%A6%E4%B8%8E%E6%95%99%E5%AD%A6%E7%A0%94%E7%A9%B6']:
 try:api[endpoint]=json.loads(urllib.request.urlopen(BASE+endpoint).read())
 except:pass
shim='''<script>const gjAssets=__GJ_ASSET_MARKER__;const gjAPI=__GJ_API_MARKER__;const gjStorage={};Object.defineProperty(window,'localStorage',{value:{getItem:k=>gjStorage[k]??null,setItem:(k,v)=>gjStorage[k]=String(v),removeItem:k=>delete gjStorage[k]}});window.fetch=async (url,opts={})=>{const u=new URL(url,'http://127.0.0.1:8878');const v=gjAPI[u.pathname+u.search]??gjAPI[u.pathname];return new Response(JSON.stringify(v??{}),{status:v?200:404,headers:{'Content-Type':'application/json'}})};const imgSrc=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');Object.defineProperty(HTMLImageElement.prototype,'src',{get:imgSrc.get,set:function(v){imgSrc.set.call(this,gjAssets[v]||v)}});const fix=()=>document.querySelectorAll('img[src^="img/"]').forEach(i=>{i.src=i.getAttribute('src')});new MutationObserver(fix).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['src']});</script>'''.replace('__GJ_ASSET_MARKER__',json.dumps(assets)).replace('__GJ_API_MARKER__',json.dumps(api,ensure_ascii=False))
# avoid huge duplicated img replacement; direct DOM observer applies originals.
html=re.sub(r'src="(img/[^"]+)"',lambda m:'src="'+assets.get(m[1],m[1])+'"',html)
html=html.replace('<body>','<body>'+shim)
def load(page):
 if os.environ.get('GJ_BROWSER_REAL')=='1': page.goto(BASE,wait_until='load')
 else: page.set_content(html,wait_until='load')
 page.wait_for_timeout(800)
