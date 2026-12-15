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
        errs=[]; reqs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None); pg.on('request',lambda r: reqs.append(r.url) if not r.url.startswith('file:') else None)
        await pg.goto(ROOT+'/demo/index.html'); await pg.wait_for_selector('#demo-note',timeout=20000); await pg.wait_for_timeout(1200)
        R={'chip':await pg.inner_text('#mode'),'font':await pg.evaluate("getComputedStyle(document.body).fontFamily.split(',')[0]"),'font_loaded':await pg.evaluate("document.fonts.check('500 16px Inter')")}
        await pg.click('#drawer a[data-view="deals"]'); await pg.wait_for_timeout(300); await pg.click('#main tbody tr'); await pg.wait_for_timeout(900)
        R['deal']=await pg.inner_text('#main h1'); R['tiles']=len(await pg.query_selector_all('.pill'))
        await pg.click('text=Qualification'); await pg.wait_for_timeout(300); await pg.click('.tape.can'); await pg.wait_for_timeout(300); R['quote_opens_transcript']=await pg.is_visible('.overlay mark'); await pg.keyboard.press('Escape')
        await pg.fill('#q','Which objections came up?'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(1500); R['ask_message']=(await pg.inner_text('#toast'))[:120]
        for v in ['home','review','calls','voice','answers','copy','learning','setup']:
            await pg.click(f'#drawer a[data-view="{v}"]'); await pg.wait_for_timeout(250)
        await pg.screenshot(path=OUT+'/demo_home.png') if False else None
        for w in (900,390):
            await pg.set_viewport_size({'width':w,'height':850}); await pg.goto(ROOT+'/demo/index.html'); await pg.wait_for_selector('#demo-note'); await pg.wait_for_timeout(500)
            R['hscroll%d'%w]=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        await pg.set_viewport_size({'width':1440,'height':1000}); await pg.wait_for_timeout(600); await pg.screenshot(path=OUT+'/demo_home.png')
        R['outside_requests']=reqs; R['errors']=errs; print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
