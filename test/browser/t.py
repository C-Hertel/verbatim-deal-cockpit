import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
from playwright.async_api import async_playwright
STUB = r"""
window.claude={use:async(n)=>{ if(n!=='sample') return null;
 const f=async(p)=>({text:'Sure. Here is the result:\n'+JSON.stringify(await J(p)),truncated:false});
 const J=async(p)=>{ if(p.includes('deal qualification analyst')){ const e=(q,s)=>({quote:q,speaker:s});
   const K=['metrics','economic_buyer','decision_criteria','decision_process','paper_process','identify_pain','champion','competition']; const m={};
   K.forEach(k=>m[k]={score:0,finding:'Not discussed.',evidence:[],confidence:0.9,gap_question:'Ask about '+k});
   m.metrics={score:3,finding:'Late departures cost about 14,000 euros a month in penalties.',evidence:[e('Late departures cost us about 14,000 euros a month in penalties','Jonas Reuter')],confidence:0.9,gap_question:''};
   m.economic_buyer={score:3,finding:'CFO Petra Lang signs above 50,000.',evidence:[e('She signs anything above 50,000','Jonas Reuter')],confidence:0.85,gap_question:'When can we meet Petra?'};
   m.competition={score:2,finding:'RouteGrid, used by sister company.',evidence:[e('This quote was invented by the model','Jonas')],confidence:0.8,gap_question:'What would make RouteGrid lose?'};
   return {title:'Northline discovery',language:'en',call_type:'discovery',summary:'Summary here.',meddpicc:m,next_steps:[{owner:'Mara',action:'Send pilot offer',due:'Friday'}],risks:['Past failed rollout'],competitors_named:['RouteGrid','InventedCo'],participants:[{name:'Jonas Reuter',role:'Head of Ops',side:'buyer'}]}; }
  if(p.includes('collect the buyer')) return {voice:[{phrase:'we are flying blind until ten o\'clock',english:'',category:'pain',speaker:'Jonas'},{phrase:'dead on arrival',english:'',category:'metaphor',speaker:'Jonas'},{phrase:'totally made up phrase',english:'',category:'term',speaker:'J'}],questions:[{verbatim:'And where is the data hosted?',normalized:'Where is customer data hosted?',category:'risk',match_id:null},{verbatim:'What does a pilot cost?',normalized:'What does a pilot cost?',category:'pricing',match_id:null}]};
  if(p.includes('behavioral scientist')) return {style:{pace:'measured',detail_need:'high',risk_posture:'cautious',decision_mode:'evidence first',read:'Careful buyer.',mirror:['Lead with numbers','Offer a reference','Name the risk first'],evidence:[{quote:'A pilot on one depot with real numbers',speaker:'Jonas'}],confidence:0.8},
   drivers:[{driver:'status quo bias',read:'Group standard feels safe.',how_to_use:'Show a freight reference.',evidence:[{quote:'Nobody gets fired for picking what the group already runs',speaker:'Jonas'}],confidence:0.9}],
   commitment:{level:'mixed',change_talk:[{quote:'I will take it to Petra myself',speaker:'Jonas'}],sustain_talk:[{quote:'Hm. Maybe.',speaker:'Jonas'}],hedging:'Some',read:'Real but conditional.',confidence:0.7},
   voice:[{phrase:'we are flying blind until ten o\'clock',english:'',category:'pain',speaker:'Jonas'},{phrase:'dead on arrival',english:'',category:'metaphor',speaker:'Jonas'},{phrase:'totally made up phrase',english:'',category:'term',speaker:'J'}],
   questions:[{verbatim:'And where is the data hosted?',normalized:'Where is customer data hosted?',category:'risk',match_id:null},{verbatim:'What does a pilot cost?',normalized:'What does a pilot cost?',category:'pricing',match_id:null}]};
  if(p.includes('canonical answer')) return {answer:'Data is hosted in Frankfurt.',needs:['Certification details']};
  if(p.includes('mirrors the customer')) return {text:'Hi Jonas, you said you are flying blind until ten o\'clock. Here is the pilot.',mirrored:['flying blind until ten o\'clock']};
  if(p.includes('Answer a question about sales calls')){ const id=p.match(/CALL id=(\w+)/)[1]; return {found:true,answer:'Penalties of about 14,000 euros a month.',evidence:[{call_id:id,quote:'about 14,000 euros a month in penalties',speaker:'Jonas'},{call_id:id,quote:'fabricated quote here',speaker:'x'}]}; }
  if(p.includes('Prepare a seller')) return {objective:'Get the CFO meeting.',opening_line:'You said you are flying blind until ten.',questions:[{ask:'When can we meet Petra?',why:'Economic buyer'}],objections:[{objection:'RouteGrid is the safe choice',response:'Offer a freight reference.'}],proof_to_bring:['Freight reference'],watch_for:['Hedging']};
  return {rules:['Require a quote for competition.']}; };
 return f; }};
"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1100,'height':900})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script(STUB)
        await pg.goto(ROOT+'/app/index.html')
        U=ROOT+'/app/index.html'
        nav=lambda v: pg.click('#drawer a[data-view="%s"]'%v)
        await pg.wait_for_selector('.kpis',timeout=20000); await pg.wait_for_timeout(1500)
        print('kpis:',await pg.locator('.kpi .num').all_inner_texts(), 'badge', await pg.inner_text('#drawer .badge'))
        await pg.screenshot(path='home.png',full_page=True)
        await pg.click('.li'); await pg.wait_for_selector('.tabs'); await pg.screenshot(path='call.png')
        await pg.click('.tabs >> text=Qualification'); await pg.wait_for_selector('.grid .panel')
        print('demo call: notfound',await pg.locator('.tape .v.no').count(),'verified',await pg.locator('.tape .v:not(.no)').count())
        await pg.click('.tape.can >> nth=0'); await pg.wait_for_selector('.transcript mark'); print('mark:',await pg.inner_text('.transcript mark'))
        await pg.click('.modal >> text=Close'); await pg.screenshot(path='qual.png')
        await pg.click('.tabs >> text=Transcript'); await pg.wait_for_selector('.transcript.full')
        await nav('review'); await pg.wait_for_selector('.ctx'); await pg.wait_for_timeout(400); await pg.screenshot(path='review.png')
        print('queue',await pg.inner_text('.head .chip'))
        await pg.keyboard.press('a'); await pg.wait_for_timeout(300); print('after A',await pg.inner_text('.head .chip'))
        await pg.click('#toast button'); await pg.wait_for_timeout(300); print('after undo',await pg.inner_text('.head .chip'))
        await nav('deals'); await pg.wait_for_selector('table'); await pg.wait_for_timeout(1200); await pg.screenshot(path='deals.png')
        await pg.click('tr.click'); await pg.wait_for_selector('.tabs'); await pg.wait_for_timeout(1200); await pg.screenshot(path='deal.png')
        await pg.click('#dfab'); await pg.click('.overlay >> text=Paste text'); await pg.click('text=Use the sample call'); await pg.click('text=Analyze call')
        await pg.wait_for_selector('text=need your review',timeout=15000)
        print('demo gone:',not await pg.evaluate("document.body.innerText.includes('Demo')"), 'persisted calls', await pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('verbatim:v1')).calls).length"))
        await pg.click('text=Review one by one'); await pg.wait_for_selector('text=left')
        await pg.keyboard.press('e'); await pg.wait_for_timeout(200); await pg.keyboard.type(' x'); await pg.click('text=Save and accept'); await pg.wait_for_timeout(300)
        await pg.keyboard.press('r'); await pg.wait_for_timeout(200); await pg.click('text=Confirm reject'); await pg.wait_for_timeout(300)
        await pg.click('#auto'); await pg.click('.opt:has-text("Full auto")'); await pg.wait_for_selector('text=Nothing left to review')
        await nav('deals'); await pg.click('tr.click'); await pg.click('text=Prepare next call'); await pg.wait_for_selector('text=Brief for the next call')
        await pg.click('.tabs >> text=Ask'); await pg.click('text=Who decides, and how?'); await pg.wait_for_selector('text=Ask something else')
        await pg.fill('#q','What about price?'); await pg.keyboard.press('Enter'); await pg.wait_for_selector('main >> text=What about price?'); print('search ask ok')
        await nav('calls'); await pg.wait_for_selector('table'); await pg.click('tr.click'); await pg.click('text=Write follow-up email'); await pg.wait_for_selector('mark'); print('followup ok')
        for v in ['voice','answers','learning','setup']:
            await nav(v); await pg.wait_for_selector('h1')
        print('corrections',await pg.evaluate("Object.keys(JSON.parse(localStorage.getItem('verbatim:v1')).corrections).length"))
        await nav('answers'); await pg.click('text=Draft answer'); await pg.wait_for_selector('text=Facts the answer still needs')
        await pg.set_viewport_size({'width':900,'height':800}); await pg.wait_for_timeout(400); await pg.screenshot(path='rail.png'); print('rail hscroll', await pg.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth'))
        await pg.set_viewport_size({'width':390,'height':800}); await pg.evaluate("localStorage.clear()"); await pg.goto(U+'#home'); await pg.reload(); await pg.wait_for_selector('.kpis'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='mobile.png'); print('mobile hscroll', await pg.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth'))
        await pg.click('#bbar button.nav-i'); await pg.wait_for_timeout(400); await pg.screenshot(path='mobile-drawer.png'); await pg.click('#drawer a[data-view="deals"]'); await pg.wait_for_selector('table'); await pg.click('tr.click'); await pg.wait_for_selector('.tabs'); await pg.wait_for_timeout(600); await pg.screenshot(path='mobile-deal.png')
        print('mobile deal hscroll', await pg.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth'))
        print('errors',errs); await b.close()
asyncio.run(main())
