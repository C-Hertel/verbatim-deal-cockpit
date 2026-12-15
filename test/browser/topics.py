import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
src=open(HERE+'/t.py').read(); STUB=src.split('STUB = r"""')[1].split('"""')[0]
VTT="WEBVTT\\n\\n" + "".join(f"{i}\\n00:00:{i:02d}.000 --> 00:00:{i+1:02d}.000\\n{'Dana Kowalski' if i%2 else 'Sam Ortiz'}: {'We need door to door results before March and the report must show a reference curve.' if i%2 else 'Understood, we will send the comparison document this week.'}\\n\\n" for i in range(1,12))
MORE=r"""
(function(){ const base=window.claude.use; window.__topicPrompts=[];
 window.claude={use:async(n)=>{ const s=await base(n); if(n!=='sample'||!s) return s;
  const wrap=(fn)=>async(p,...r)=>{ const text=typeof p==='string'?p:JSON.stringify(p);
    if(text.includes('Sort each one into a subcategory')){ window.__topicPrompts.push(text); const m=/Items: (\[.*\])\n/.exec(typeof p==='string'?p:(p.prompt||p.messages?.[0]?.content||text)); const items=m?JSON.parse(m[1]):[];
      const names=['Dock scheduling','dock schedulings','Downtime cost','Data residency']; return {text:JSON.stringify({assign:items.map((x,i)=>({ref:x.ref,topic:names[i%4]}))}),truncated:false}; }
    return fn(p,...r); };
  const out={}; for(const k of Object.keys(s)) out[k]=typeof s[k]==='function'?wrap(s[k].bind(s)):s[k]; return typeof s==='function'?wrap(s):out; }}; })();
"""
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1000})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script(STUB+MORE); await pg.goto(ROOT+'/app/index.html#voice'); await pg.wait_for_selector('#topics',timeout=20000); await pg.wait_for_timeout(600)
        R={'demo_topics':await pg.eval_on_selector_all('#topics .chip','b=>b.map(x=>x.innerText)')}
        await pg.click('#topics .chip >> text=Late departures'); await pg.wait_for_timeout(200); R['filtered']=await pg.locator('#main .grid .panel').count()
        await pg.screenshot(path=OUT+'/topics.png')
        R['sort_button_in_demo_data']=await pg.locator('#topics-sort').count()
        # add a real call: its phrases come back from the stand-in AI without a subcategory
        drop="""(vtt)=>{const dt=new DataTransfer(); dt.items.add(new File([vtt],'Acme_Discovery_2026-03-09.vtt',{type:'text/vtt'})); window.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));}"""
        await pg.click('#dfab'); await pg.click('.overlay >> text=Paste text'); await pg.click('text=Use the sample call'); await pg.click('text=Analyze call'); await pg.wait_for_selector('text=/findings? need your review|Review one by one/',timeout=40000); await pg.wait_for_timeout(500)
        await pg.click('#drawer a[data-view="voice"]'); await pg.wait_for_selector('#topics'); await pg.wait_for_timeout(400)
        R['sort_label']=await pg.inner_text('#topics-sort') if await pg.locator('#topics-sort').count() else None
        if R['sort_label']:
            await pg.click('#topics-sort'); await pg.wait_for_timeout(1200); R['toast']=await pg.inner_text('#toast'); R['after_sort']=await pg.eval_on_selector_all('#topics .chip','b=>b.map(x=>x.innerText)'); R['prompt_has_refs']=await pg.evaluate("window.__topicPrompts.length>0 && window.__topicPrompts[0].includes('\\\"ref\\\"')")
            await pg.click('#topics-edit'); await pg.wait_for_selector('.overlay input'); await pg.screenshot(path=OUT+'/topics-edit.png')
            await pg.fill('.overlay input >> nth=0','Rotor checks'); await pg.click('.overlay >> text=Save'); await pg.wait_for_timeout(400); R['after_rename']=await pg.eval_on_selector_all('#topics .chip','b=>b.map(x=>x.innerText)')
        await pg.click('#drawer a[data-view="answers"]'); await pg.wait_for_timeout(500); R['answers_topics']=await pg.eval_on_selector_all('#topics .chip','b=>b.map(x=>x.innerText)')
        for w in (1440,900,390):
            await pg.set_viewport_size({'width':w,'height':900}); await pg.wait_for_timeout(250); R[f'hscroll{w}']=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        R['errors']=errs; print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
