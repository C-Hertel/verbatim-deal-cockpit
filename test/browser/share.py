import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
src=open(HERE+'/t.py').read(); STUB=src.split('STUB = r"""')[1].split('"""')[0]
NONE="window.claude={use:async(n)=>null};"
SLOW="window.claude={use:(n)=>new Promise(()=>{})};"
from playwright.async_api import async_playwright
async def run(p,name,init):
    b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1000})
    errs=[]; reqs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None); pg.on('request',lambda r: reqs.append(r.url) if not r.url.startswith('file:') and not r.url.startswith('data:') else None)
    if init: await pg.add_init_script(init)
    import time; t=time.time()
    await pg.goto(ROOT+'/share/index.html'); await pg.wait_for_selector('.kpis',timeout=30000); await pg.wait_for_timeout(500)
    R={'case':name,'ready_s':round(time.time()-t,1),'chip':await pg.inner_text('#mode') if await pg.locator('#mode').count() else await pg.evaluate("[...document.querySelectorAll('.chip')].map(x=>x.innerText).find(x=>/demo|browser|workspace/i.test(x))"),
       'visitor_note':await pg.locator('#demo-note').count(),'steps':await pg.eval_on_selector_all('#demo-note li','l=>l.map(x=>x.innerText)'),'font':await pg.evaluate("getComputedStyle(document.body).fontFamily.split(',')[0]"),'outside':reqs,'errors':errs}
    if name=='owner of a copy':
        await pg.click('#dfab'); await pg.click('.overlay >> text=Paste text'); await pg.click('text=Use the sample call'); await pg.click('text=Analyze call'); await pg.wait_for_selector('text=/findings? need your review|Review one by one/',timeout=40000); R['analysis_runs']=True
    else:
        await pg.screenshot(path=OUT+'/share.png')
    await b.close(); return R
async def main():
    async with async_playwright() as p:
        out=[await run(p,'owner of a copy',STUB), await run(p,'visitor, Claude says no',NONE), await run(p,'visitor, Claude stays silent',SLOW), await run(p,'no platform at all',None)]
        print(json.dumps(out,indent=1))
asyncio.run(main())
