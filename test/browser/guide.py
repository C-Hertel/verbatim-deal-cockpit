import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1000})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto(ROOT+'/demo/index.html'); await pg.wait_for_selector('#demo-note',timeout=20000)
        R={}
        await pg.click('text=Take the tour'); await pg.wait_for_selector('#tour'); await pg.wait_for_timeout(600)
        R['step1']=await pg.inner_text('.tour-text h2')
        await pg.mouse.move(5,5); await pg.wait_for_timeout(7600); R['auto_advanced_to']=await pg.inner_text('.tour-text h2')
        await pg.hover('.tour-text'); cur=await pg.inner_text('.tour-text h2'); await pg.wait_for_timeout(8000); R['paused_on_hover']=(await pg.inner_text('.tour-text h2'))==cur
        await pg.screenshot(path=OUT+'/guide_tour.png')
        seen=[]
        for i in range(6):
            await pg.click(f'.tour-rail li >> nth={i} >> button'); await pg.wait_for_timeout(3300); seen.append(await pg.inner_text('.tour-text h2'))
            if i==3: await pg.screenshot(path=OUT+'/guide_step4.png')
        R['steps']=seen
        R['flow_cols']=len(await pg.query_selector_all('.flow-col')); R['flow_nodes']=len(await pg.query_selector_all('.flow-node')); R['ref_sections']=len(await pg.query_selector_all('.ref'))
        over="(()=>{const m=document.querySelector('#main').getBoundingClientRect();return [...document.querySelectorAll('#main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>m.right+1&&!e.closest('.tour-rail')}).length})()"
        R['overflow1440']=await pg.evaluate(over)
        await pg.evaluate("document.querySelector('#flow').scrollIntoView()"); await pg.wait_for_timeout(700); await pg.screenshot(path=OUT+'/guide_flow.png')
        await pg.click('.flow-node >> text=Deal overview'); await pg.wait_for_timeout(400); R['node_opens']=await pg.inner_text('#main h1')
        for w in (900,390):
            await pg.set_viewport_size({'width':w,'height':850}); await pg.goto(ROOT+'/demo/index.html#guide'); await pg.wait_for_selector('#tour'); await pg.wait_for_timeout(600)
            R[f'hscroll{w}']=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth"); R[f'overflow{w}']=await pg.evaluate(over)
        await pg.screenshot(path=OUT+'/guide_390.png')
        cx=await b.new_context(viewport={'width':1440,'height':1000},reduced_motion='reduce'); p2=await cx.new_page(); await p2.goto(ROOT+'/demo/index.html#guide'); await p2.wait_for_selector('#tour'); await p2.wait_for_timeout(400)
        R['reduced_motion_visible']=await p2.evaluate("[...document.querySelectorAll('.scene .sc-in,.scene .sc-check,.scene .sc-bar')].every(e=>getComputedStyle(e).opacity==='1')")
        R['errors']=errs; print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
