import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
src=open(HERE+'/t.py').read(); STUB=src.split('STUB = r"""')[1].split('"""')[0]
MORE=r"""
(function(){ const base=window.claude.use;
 window.claude={use:async(n)=>{ const s=await base(n); if(n!=='sample'||!s) return s;
  const wrap=(fn)=>async(p,...r)=>{ const out=await fn(p,...r); const text=typeof p==='string'?p:JSON.stringify(p);
    if(text.includes('deal qualification analyst')&&out&&typeof out.text==='string'){ const i=out.text.indexOf('{'); const j=JSON.parse(out.text.slice(i));
      j.meddpicc.decision_process.asked={quote:'How do you usually buy software like this?',speaker:'Mara (Seller)'};
      j.meddpicc.champion.asked={quote:'This question was never asked by anyone?',speaker:'Mara (Seller)'};
      j.speakers=[{label:'Mara (Seller)',name:'Mara',side:'seller'},{label:'Jonas Reuter',name:'Jonas Reuter',side:'buyer'}];
      return {...out,text:out.text.slice(0,i)+JSON.stringify(j)}; }
    return out; };
  const o={}; for(const k of Object.keys(s)) o[k]=typeof s[k]==='function'?wrap(s[k].bind(s)):s[k]; return typeof s==='function'?wrap(s):o; }}; })();
"""
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1000})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script(STUB+MORE); await pg.goto(ROOT+'/app/index.html'); await pg.wait_for_selector('.kpis',timeout=20000); await pg.wait_for_timeout(600)
        await pg.click('#dfab'); await pg.click('.overlay >> text=Paste text'); await pg.click('text=Use the sample call'); await pg.click('text=Analyze call'); await pg.wait_for_selector('text=/findings? need your review|Review one by one/',timeout=40000); await pg.wait_for_timeout(600)
        R={'call_tiles':await pg.eval_on_selector_all('.route .pill','b=>b.map(x=>x.innerText.replace(/\\s+/g," "))')}
        await pg.screenshot(path=OUT+'/coach1.png')
        await pg.click('#drawer a[data-view="review"]'); await pg.wait_for_timeout(500)
        txt=await pg.inner_text('#main'); R['review_head']=txt[:200].replace('\n',' | '); R['review_buttons']=list(dict.fromkeys(await pg.eval_on_selector_all('#main button','b=>b.map(x=>x.innerText.trim())')))[:12]
        R['review_has_asked_note']=False; R['ask_again']=False
        for _ in range(16):
            if not await pg.locator('#main button:has-text("Approve")').count(): break
            t=await pg.inner_text('#main')
            if 'Decision process' in t[:400] and 'You asked. The buyer did not answer.' in t: R['review_has_asked_note']=True; R['ask_again']='Ask again:' in t; await pg.screenshot(path=OUT+'/coach1.png')
            await pg.click('#main button:has-text("Approve") >> nth=0'); await pg.wait_for_timeout(200)
        await pg.click('#drawer a[data-view="deals"]'); await pg.wait_for_selector('#main tbody tr'); await pg.click('#main tbody tr'); await pg.wait_for_timeout(500)
        R['deal_tiles']=await pg.eval_on_selector_all('.route .pill','b=>b.map(x=>x.innerText.replace(/\\s+/g," "))')
        await pg.click('text=Qualification >> nth=-1'); await pg.wait_for_timeout(400)
        if await pg.locator('#el-decision_process').count():
            R['deal_card']=(await pg.inner_text('#el-decision_process')).replace('\n',' | ')[:300]; await pg.locator('#el-decision_process').screenshot(path=OUT+'/coach2.png')
        await pg.click('#drawer a[data-view="learning"]'); await pg.wait_for_selector('#coaching'); R['coaching']=(await pg.inner_text('#coaching')).replace('\n',' | ')[:700]
        await pg.locator('#coaching').screenshot(path=OUT+'/coach3.png')
        for w in (1440,900,390):
            await pg.set_viewport_size({'width':w,'height':900}); await pg.wait_for_timeout(250); R[f'hscroll{w}']=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        R['errors']=errs; print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
