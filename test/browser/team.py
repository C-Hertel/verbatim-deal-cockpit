import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json, importlib.util, sys
spec=importlib.util.spec_from_file_location('t',HERE+'/t.py'); src=open(HERE+'/t.py').read()
STUB=src.split('STUB = r"""')[1].split('"""')[0]
DB=r"""
(function(){
 const base=window.claude.use; const store=window.__store={}; const subs=[];
 const md={fromCache:false,hasPendingWrites:false};
 const snapDoc=(p)=>({id:p.split('/').pop(),exists:p in store,data:()=>store[p],metadata:md});
 const colSnap=(col)=>{const docs=Object.keys(store).filter(p=>p.startsWith(col+'/')&&p.slice(col.length+1).indexOf('/')<0).sort().map(snapDoc);return {docs,size:docs.length,empty:!docs.length,metadata:md}};
 const fire=()=>setTimeout(()=>subs.slice().forEach(s=>s.cb(colSnap(s.col))),30);
 window.__fire=fire; window.__subs=subs;
 const collection=(col)=>({path:col,get:async()=>colSnap(col),onSnapshot:(cb)=>{const s={col,cb};subs.push(s);setTimeout(()=>cb(colSnap(col)),10);return ()=>{const i=subs.indexOf(s);if(i>=0)subs.splice(i,1)}},
   doc:(id)=>{const p=col+'/'+id;return {id,path:p,get:async()=>snapDoc(p),set:async(v)=>{store[p]=JSON.parse(JSON.stringify(v));fire()},delete:async()=>{delete store[p];fire()}}}});
 const user={id:async()=>'u_me',isOwner:async()=>true,can:async()=>true,profiles:async(ids)=>Object.fromEntries(ids.map(i=>[i,{name:i==='u_ann'?'Ann Example':''}]))};
 window.claude={use:async(n)=>n==='db'?{collection}:n==='user'?user:base(n)};
})();
"""
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':900})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script(STUB+DB)
        await pg.goto(ROOT+'/app/index.html')
        await pg.wait_for_selector('.kpis',timeout=20000); await pg.wait_for_timeout(800)
        R={}
        R['chip1']=await pg.inner_text('#mode')
        await pg.click('#dfab'); await pg.click('.overlay >> text=Paste text'); await pg.click('text=Use the sample call'); await pg.click('text=Analyze call')
        await pg.wait_for_function("Object.keys(window.__store).some(k=>k.includes('/lists/calls/')&&window.__store[k].status.tag==='done')",timeout=30000)
        await pg.wait_for_timeout(600)
        R['personal_docs']=await pg.evaluate("Object.keys(window.__store).filter(k=>k.startsWith('data/users/u_me')).length")
        R['subs']=await pg.evaluate("window.__subs.length")
        nav=lambda v: pg.click('#drawer a[data-view="%s"]'%v)
        await nav('setup'); await pg.fill('#set-company','typed and not saved'); await pg.evaluate("window.__fire()"); await pg.wait_for_timeout(400)
        R['typing_kept']=await pg.input_value('#set-company')
        await pg.click('#ws-copy'); await pg.click('.overlay >> text=Copy to team'); await pg.wait_for_timeout(1200)
        R['team_docs']=await pg.evaluate("Object.keys(window.__store).filter(k=>k.startsWith('team/')).length")
        R['by']=await pg.evaluate("Object.entries(window.__store).filter(([k])=>k.startsWith('team/lists/calls/')).map(([k,v])=>v.by)")
        await pg.click('#ws-team'); await pg.wait_for_timeout(900)
        R['chip2']=await pg.inner_text('#mode'); R['pref']=await pg.evaluate("window.__store['data/users/u_me/prefs']")
        await nav('calls'); await pg.wait_for_timeout(300)
        R['team_rows']=await pg.eval_on_selector_all('tbody tr','r=>r.map(x=>x.innerText.replace(/\\s+/g," "))')
        await pg.evaluate("""(()=>{const s=window.__store; s['team/lists/deals/dX']={id:'dX',name:'Teammate deal',outcome:'open',created:9e12,value:0};
          s['team/lists/calls/cX']={id:'cX',title:'Call added by a teammate',transcript:'Buyer: we need this before March.',dealId:'dX',date:'2026-12-11',source:'paste',created:9e12,status:{tag:'new'},by:'u_ann'}; window.__fire();})()""")
        await pg.wait_for_timeout(900)
        R['after_teammate']=await pg.eval_on_selector_all('tbody tr','r=>r.map(x=>x.innerText.replace(/\\s+/g," "))')
        await pg.screenshot(path=OUT+'/team_calls.png')
        await nav('setup'); await pg.wait_for_timeout(300); await pg.screenshot(path=OUT+'/team_setup.png',full_page=True)
        await pg.click('#ws-me'); await pg.wait_for_timeout(900)
        R['chip3']=await pg.inner_text('#mode'); await nav('calls'); await pg.wait_for_timeout(300)
        R['personal_rows']=await pg.eval_on_selector_all('tbody tr','r=>r.length')
        R['subs_end']=await pg.evaluate("window.__subs.length")
        for w in (900,390):
            await pg.set_viewport_size({'width':w,'height':800}); await pg.goto(ROOT+'/app/index.html#setup'); await pg.wait_for_selector('#ws-me',timeout=20000); await pg.wait_for_timeout(500)
            R['hscroll%d'%w]=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
        R['errors']=errs
        print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
