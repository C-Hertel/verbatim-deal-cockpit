import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json, os
src=open(HERE+'/t.py').read(); STUB=src.split('STUB = r"""')[1].split('"""')[0]
os.makedirs(OUT+'/docs',exist_ok=True)
open(OUT+'/docs/messaging-framework.md','w').write('# Messaging\n\nWe cut late departures for freight depots. Proof: 14 depots live, 31% fewer late departures.\n'*3)
open(OUT+'/docs/Positioning.md','w').write('# Positioning\n\nFor depot managers who rebuild routes by hand.\n'+'Detail line about the market. '*40)
open(OUT+'/docs/product_explanation.txt','w').write('The planner rebuilds routes every morning in four minutes. '*1200)
open(OUT+'/docs/deck.pdf','wb').write(b'%PDF-1.4 x')
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1100})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script(STUB); await pg.goto(ROOT+'/app/index.html#setup'); await pg.wait_for_selector('#sources',timeout=20000); await pg.wait_for_timeout(600)
        R={'empty':(await pg.inner_text('#sources'))[-90:]}
        await pg.set_input_files('#src-file',[OUT+'/docs/'+f for f in ['messaging-framework.md','Positioning.md','product_explanation.txt','deck.pdf']]); await pg.wait_for_timeout(900)
        R['toast']=await pg.inner_text('#toast')
        R['rows']=await pg.eval_on_selector_all('#sources tbody tr','rs=>rs.map(r=>[r.cells[0].innerText,r.querySelector("select").value,r.cells[2].innerText,r.cells[3].innerText])')
        R['note']=await pg.inner_text('#sources p.small >> nth=-1')
        await pg.locator('#sources').scroll_into_view_if_needed(); await pg.locator('#sources').screenshot(path=OUT+'/sources.png')
        await pg.click('#sources tbody tr >> nth=2 >> text=Turn off'); await pg.wait_for_timeout(300); R['after_off']=await pg.eval_on_selector_all('#sources tbody tr','rs=>rs.map(r=>r.cells[3].innerText)'); R['note2']=await pg.inner_text('#sources p.small >> nth=-1')
        await pg.reload(); await pg.wait_for_selector('#sources tbody tr'); R['persisted']=await pg.locator('#sources tbody tr').count()
        over="(()=>{const m=document.querySelector('#main').getBoundingClientRect();return [...document.querySelectorAll('#sources *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>m.right+1&&!e.closest('.scroll')}).length})()"
        for w in (1440,900,390):
            await pg.set_viewport_size({'width':w,'height':900}); await pg.wait_for_timeout(250); R[f'overflow{w}']=await pg.evaluate(over); R[f'hscroll{w}']=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        R['errors']=errs; print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
