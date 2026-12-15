import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); cx=await b.new_context(viewport={'width':1440,'height':1000}); await cx.grant_permissions(['clipboard-read','clipboard-write']); pg=await cx.new_page()
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.goto(ROOT+'/demo/index.html#deals'); await pg.wait_for_selector('#main tbody tr',timeout=20000); await pg.wait_for_timeout(800)
        await pg.click('#main tbody tr'); await pg.wait_for_timeout(700); await pg.click('text=Handover'); await pg.wait_for_selector('#handover'); await pg.wait_for_timeout(500)
        R={'sections':await pg.eval_on_selector_all('#main .panel h2','x=>x.map(e=>e.innerText)')}
        R['equal_rows']=await pg.evaluate("[...document.querySelectorAll('#main .two')].every(g=>{const hs=[...g.children].map(c=>Math.round(c.getBoundingClientRect().height));return Math.max(...hs)-Math.min(...hs)<=1})")
        await pg.click('#ho-slack'); await pg.wait_for_timeout(300)
        try: R['clipboard']=(await pg.evaluate("navigator.clipboard.readText()"))[:60]
        except Exception as e: R['clipboard']='unreadable in this browser: '+str(e)[:40]
        await pg.click('#ho-pdf'); await pg.wait_for_timeout(600); R['pdf_fallback_or_saved']=(await pg.inner_text('#toast'))[:80] or ('dialog' if await pg.locator('.overlay').count() else '')
        await pg.keyboard.press('Escape')
        over="(()=>{const m=document.querySelector('#main').getBoundingClientRect();return [...document.querySelectorAll('#main *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>m.right+1}).length})()"
        R['overflow1440']=await pg.evaluate(over); R['which390']=None; await pg.screenshot(path=OUT+'/handover.png')
        for w in (900,390):
            await pg.set_viewport_size({'width':w,'height':850}); await pg.wait_for_timeout(300); R[f'overflow{w}']=await pg.evaluate(over); R[f'who{w}']=await pg.evaluate(over.replace('.length','.slice(0,3).map(e=>e.tagName+"."+e.className+":"+e.textContent.slice(0,30))')); R[f'hscroll{w}']=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        R['errors']=errs; print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
