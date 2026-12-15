import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
from playwright.async_api import async_playwright
U=ROOT+'/app/index.html'
JS="""()=>{const out={};const add=(k,el)=>{const r=el.getBoundingClientRect();if(!r.width)return;const key=k+' '+Math.round(r.height*10)/10+'px/'+getComputedStyle(el).fontSize;out[key]=(out[key]||0)+1};
document.querySelectorAll('#main .btn:not(.sm), .modal .btn:not(.sm)').forEach(e=>add('button',e));document.querySelectorAll('#main .btn.sm').forEach(e=>add('button-compact',e));
document.querySelectorAll('#main select, .modal select').forEach(e=>add('select',e));document.querySelectorAll('#main input[type=text], #main input[type=date], .modal input[type=text], .modal input[type=date]').forEach(e=>add('input',e));
document.querySelectorAll('#main .dial, .modal .dial').forEach(e=>add('segmented',e));document.querySelectorAll('#main button.chip').forEach(e=>add('filter-chip',e));document.querySelectorAll('#main span.chip').forEach(e=>add('status-chip',e));
const h1=document.querySelector('#main h1');const m=document.querySelector('#main>div');out['h1-left']=h1?Math.round(h1.getBoundingClientRect().left-m.getBoundingClientRect().left):null;out['first-is-head']=m.firstElementChild.className;return out}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':900})
        await pg.goto(U); await pg.wait_for_selector('.kpis')
        tot={}
        async def rec(name):
            r=await pg.evaluate(JS); print(name, json.dumps(r))
        await rec('home')
        for v in ['review','calls','deals','voice','answers','copy','learning','setup']:
            await pg.click('#drawer a[data-view="%s"]'%v); await pg.wait_for_selector('#main h1'); await pg.wait_for_timeout(200); await rec(v)
            if v in('voice','answers','copy'): await pg.screenshot(path='a-%s.png'%v)
        await pg.click('#drawer a[data-view="deals"]'); await pg.click('tr.click'); await pg.wait_for_selector('.tabs'); await rec('deal')
        await pg.click('#drawer a[data-view="calls"]'); await pg.click('tr.click'); await pg.wait_for_selector('.tabs'); await rec('call')
        await pg.click('.tabs >> text=Qualification'); await rec('call-qual')
        await pg.click('#dfab'); await pg.wait_for_selector('.modal'); await rec('add-call dialog'); await pg.screenshot(path='a-modal.png')
        await b.close()
asyncio.run(main())
