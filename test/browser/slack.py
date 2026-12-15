import os, pathlib
HERE = str(pathlib.Path(__file__).resolve().parent)
ROOT = 'file://' + str(pathlib.Path(__file__).resolve().parents[2])
OUT = str(pathlib.Path(__file__).resolve().parents[1] / 'out')
os.makedirs(OUT, exist_ok=True)
import asyncio, json
src=open(HERE+'/t.py').read(); STUB=src.split('STUB = r"""')[1].split('"""')[0]
MCP=r"""
(function(){ const base=window.claude.use; window.__slack={calls:[],connected:true};
 const mcp={ listTools: async()=>({servers:[]}),
  describeTool: async(server,tool)=> tool==='slack_send_message' ? {name:tool,description:'Sends a message to a Slack channel or user.',inputSchema:{type:'object',properties:{channel_id:{type:'string'},message:{type:'string'},thread_ts:{type:'string'}},required:['channel_id','message']}} : {name:tool,description:'Search channels',inputSchema:{type:'object',properties:{query:{type:'string'}}}},
  callTool: async(server,tool,input)=>{ window.__slack.calls.push({server,tool,input}); if(!window.__slack.connected) throw {code:'server_not_connected',server:'Slack',message:'no connector'};
    if(tool==='slack_search_channels') return {content:[],payload:'Found channels\n#delivery-team (C0123ABCDE)\n#delivery-emea (C0456FGHIJ)'};
    if(tool==='slack_send_message') return {content:[],payload:{ok:true,message_link:'https://acme.slack.com/archives/C0123ABCDE/p17'}};
    throw {code:'not_in_manifest'}; } };
 window.claude={use:async(n)=>n==='mcp'?mcp:base(n)}; })();
"""
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1440,'height':1000})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
        await pg.add_init_script(STUB+MCP); await pg.goto(ROOT+'/app/index.html#deals'); await pg.wait_for_selector('#main tbody tr',timeout=20000); await pg.wait_for_timeout(800)
        await pg.click('#main tbody tr'); await pg.wait_for_timeout(600); await pg.click('text=Handover'); await pg.wait_for_selector('#ho-slack')
        R={}
        await pg.click('#ho-slack'); await pg.wait_for_selector('#sl-q'); R['hint']=await pg.inner_text('#sl-to')
        await pg.click('.overlay >> text=Send to Slack'); await pg.wait_for_timeout(300); R['blocked_without_channel']=await pg.is_visible('#sl-q') and await pg.evaluate("window.__slack.calls.length")==0
        await pg.fill('#sl-q','delivery'); await pg.click('#sl-search'); await pg.wait_for_selector('#sl-list button'); R['channels']=await pg.eval_on_selector_all('#sl-list button','b=>b.map(x=>x.innerText)')
        await pg.click('#sl-list button >> nth=0'); R['to']=await pg.inner_text('#sl-to'); await pg.screenshot(path=OUT+'/slack.png')
        await pg.click('.overlay >> text=Send to Slack'); await pg.wait_for_timeout(500)
        call=await pg.evaluate("window.__slack.calls.find(c=>c.tool==='slack_send_message')")
        R['sent_keys']=sorted(call['input'].keys()); R['sent_channel']=call['input']['channel_id']; R['sent_text']=call['input']['message'][:40]; R['toast']=await pg.inner_text('#toast'); R['dialog_closed']=not await pg.is_visible('#sl-q')
        await pg.click('#ho-slack'); await pg.wait_for_selector('#sl-q'); R['remembered']=await pg.inner_text('#sl-to'); 
        await pg.evaluate("window.__slack.connected=false"); await pg.fill('#sl-q','x'); await pg.click('#sl-search'); await pg.wait_for_timeout(400); R['not_connected']=(await pg.inner_text('#sl-list'))[:90]
        await pg.set_viewport_size({'width':390,'height':850}); await pg.wait_for_timeout(300); R['dialog_fits_390']=await pg.evaluate("(()=>{const r=document.querySelector('.overlay .modal, .overlay > div').getBoundingClientRect();return r.right<=window.innerWidth+1&&r.left>=-1})()")
        R['errors']=errs; print(json.dumps(R,indent=1)); await b.close()
asyncio.run(main())
