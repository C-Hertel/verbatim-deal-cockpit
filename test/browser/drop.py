import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
src=open(HERE+'/t.py').read(); STUB=src.split('STUB = r"""')[1].split('"""')[0]
from playwright.async_api import async_playwright
VTT="WEBVTT\\n\\n" + "".join(f"{i}\\n00:00:{i:02d}.000 --> 00:00:{i+1:02d}.000\\n{'Dana Kowalski' if i%2 else 'Sam Ortiz'}: {'We need door to door results before March and the report must show a reference curve.' if i%2 else 'Understood, we will send the comparison document this week.'}\\n\\n" for i in range(1,12))
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); cx=await b.new_context(viewport={'width':1440,'height':1000}); pg=await cx.new_page()
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script(STUB); await pg.goto(ROOT+'/app/index.html')
        await pg.wait_for_selector('.kpis',timeout=20000); await pg.wait_for_timeout(800)
        R={}
        drop="""(vtt)=>{const dt=new DataTransfer(); dt.items.add(new File([vtt],'Acme_Discovery_2026-03-09.vtt',{type:'text/vtt'})); window.dispatchEvent(new DragEvent('dragover',{dataTransfer:dt,bubbles:true,cancelable:true})); const on=document.body.classList.contains('dragging'); window.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true})); return on}"""
        R['hint_shown']=await pg.evaluate(drop, VTT.replace('\\n','\n')); await pg.wait_for_timeout(300)
        R['queue']=await pg.inner_text('#call-queue')
        gd=await pg.is_visible('.gate')
        if gd:
            await pg.select_option('#gt-rec','all-agreed'); await pg.select_option('#gt-how','spoken'); await pg.check('#gt-inf'); await pg.check('#gt-spc')
        await pg.click('#files-go'); await pg.wait_for_selector('text=/findings? need your review|Review one by one/',timeout=40000); await pg.wait_for_timeout(500)
        await pg.click('text=Transcript'); await pg.wait_for_timeout(300)
        R['first_turn']=(await pg.inner_text('#main .transcript, #main pre, #main .tx'))[:120] if await pg.query_selector('#main .transcript, #main pre, #main .tx') else (await pg.inner_text('#main'))[-400:-200]
        await pg.click('#drawer a[data-view="calls"]'); await pg.wait_for_timeout(300)
        R['row']=await pg.eval_on_selector_all('#main tbody tr','r=>r.map(x=>x.innerText.replace(/\\s+/g," "))')
        await pg.evaluate(drop, VTT.replace('\\n','\n')); await pg.wait_for_timeout(300)
        if gd:
            await pg.select_option('#gt-rec','all-agreed'); await pg.select_option('#gt-how','spoken'); await pg.check('#gt-inf'); await pg.check('#gt-spc')
        await pg.click('#files-add'); await pg.wait_for_timeout(600); R['dup_toast']=await pg.inner_text('#toast')
        await pg.click('#drawer a[data-view="calls"]'); await pg.wait_for_timeout(300); R['rows_after_dup']=len(await pg.query_selector_all('#main tbody tr'))
        await pg.click('#drawer a[data-view="learning"]'); await pg.wait_for_timeout(300); R['accuracy']=(await pg.inner_text('#accuracy')).replace('\n',' ')[:160]
        for w in (1440,390):
            await pg.set_viewport_size({'width':w,'height':900}); await pg.wait_for_timeout(200)
            R['hscroll%d'%w]=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        R['errors']=errs; print(json.dumps(R,indent=1,ensure_ascii=False)); await b.close()
asyncio.run(main())
