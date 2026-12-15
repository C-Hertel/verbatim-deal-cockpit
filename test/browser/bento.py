import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
src=open(HERE+'/t.py').read(); STUB=src.split('STUB = r"""')[1].split('"""')[0]
from playwright.async_api import async_playwright
JS="""()=>{const out={};
 const rows=(sel)=>[...document.querySelectorAll(sel)].map(g=>{const k=[...g.children].map(c=>c.getBoundingClientRect());const byTop={};k.forEach(r=>{(byTop[Math.round(r.top)]??=[]).push(Math.round(r.height*10)/10)});return Object.values(byTop)});
 out.two=rows('#main .two'); out.kpis=rows('#main .kpis'); out.route=rows('#main .route'); out.grid=rows('#main .grid');
 out.cut=[...document.querySelectorAll('#main .pill b, #main .pill small, #main .kpi .k')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent);
 const m=document.querySelector('#main').getBoundingClientRect(); out.over=[...document.querySelectorAll('#main .panel,#main .kpi,#main .pill')].filter(e=>{const r=e.getBoundingClientRect();return r.right>m.right+1}).length;
 out.h=document.documentElement.scrollWidth>document.documentElement.clientWidth; return out}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1000})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        await pg.add_init_script(STUB); await pg.goto(ROOT+'/app/index.html')
        await pg.wait_for_selector('.kpis',timeout=20000); await pg.wait_for_timeout(1200)
        R={}
        for w in (1440,1100,900,390):
            await pg.set_viewport_size({'width':w,'height':1000})
            for name,go in (('home','#home'),('deal',None),('call',None)):
                if name=='home': await pg.evaluate("location.hash='#home'"); await pg.wait_for_timeout(500)
                if name=='deal': await pg.evaluate("location.hash='#deals'"); await pg.wait_for_timeout(400); await pg.click('tbody tr'); await pg.wait_for_timeout(1300)
                if name=='call': await pg.evaluate("location.hash='#calls'"); await pg.wait_for_timeout(400); await pg.click('tbody tr'); await pg.wait_for_timeout(1300)
                r=await pg.evaluate(JS)
                bad=[(k,row) for k in ('two','kpis','route','grid') for g in r[k] for row in g if max(row)-min(row)>1]
                R[f'{name}@{w}']={'unequal_rows':bad,'cut':r['cut'],'over':r['over'],'hscroll':r['h']}
                if name=='deal' and w in (1440,390): await pg.screenshot(path=OUT+f'/deal_{w}.png',full_page=True)
        R['errors']=errs; print(json.dumps(R,indent=0)); await b.close()
asyncio.run(main())
