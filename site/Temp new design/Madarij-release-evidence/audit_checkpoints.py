from pathlib import Path
import asyncio, base64, json, os, subprocess, time, urllib.request, sys, signal
import websockets

ROOT=Path('/mnt/data/Madarij-release-engineering')
CHECK=ROOT/'checkpoints'; SHOTS=ROOT/'screenshots'; LOGDIR=ROOT/'logs'

class CDP:
    def __init__(self,port,html_path,width,height):
        self.port=port; self.path=html_path; self.width=width; self.height=height; self.proc=None; self.ws=None; self.seq=0; self.events=[]
    async def __aenter__(self):
        profile=f'/tmp/madarij-cdp-{self.port}'
        subprocess.run(['rm','-rf',profile],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        self.proc=subprocess.Popen(['/usr/bin/chromium','--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',f'--remote-debugging-port={self.port}','--remote-debugging-address=127.0.0.1','--remote-allow-origins=*',f'--user-data-dir={profile}',f'--window-size={self.width},{self.height}','about:blank'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,start_new_session=True)
        info=None
        for _ in range(400):
            try:
                arr=json.load(urllib.request.urlopen(f'http://127.0.0.1:{self.port}/json/list',timeout=1))
                if arr: info=arr[0]; break
            except Exception: await asyncio.sleep(.05)
        if not info: raise RuntimeError('No DevTools target')
        self.ws=await websockets.connect(info['webSocketDebuggerUrl'],max_size=200_000_000,origin=f'http://127.0.0.1:{self.port}')
        await self.cmd('Page.enable'); await self.cmd('Runtime.enable'); await self.cmd('Log.enable')
        await self.cmd('Emulation.setDeviceMetricsOverride',{'width':self.width,'height':self.height,'deviceScaleFactor':1,'mobile':False,'screenWidth':self.width,'screenHeight':self.height})
        ft=await self.cmd('Page.getFrameTree'); frame=ft['frameTree']['frame']['id']
        html=self.path.read_text('utf-8')
        await self.cmd('Page.setDocumentContent',{'frameId':frame,'html':html},timeout=300)
        await self.wait_ready()
        await self.eval("history.pushState=()=>{};history.replaceState=()=>{};slideAssetUrl=(imagePath)=>SLIDE_ASSETS[imagePath]||'';window.scrollTo(0,0);true")
        return self
    async def __aexit__(self,*args):
        try: await self.ws.close()
        except: pass
        if self.proc:
            try: os.killpg(self.proc.pid,signal.SIGKILL)
            except: pass
            try:self.proc.wait(timeout=10)
            except: pass
    async def cmd(self,method,params=None,timeout=120):
        self.seq+=1; ident=self.seq
        await self.ws.send(json.dumps({'id':ident,'method':method,'params':params or {}},ensure_ascii=False))
        while True:
            msg=json.loads(await asyncio.wait_for(self.ws.recv(),timeout=timeout))
            if msg.get('id')==ident:
                if 'error' in msg: raise RuntimeError(f"{method}: {msg['error']}")
                return msg.get('result',{})
            self.events.append(msg)
    async def eval(self,expression,await_promise=False,timeout=120):
        r=await self.cmd('Runtime.evaluate',{'expression':expression,'returnByValue':True,'awaitPromise':await_promise},timeout=timeout)
        res=r.get('result',{})
        if res.get('subtype')=='error': raise RuntimeError(res.get('description'))
        return res.get('value')
    async def wait_ready(self):
        for _ in range(240):
            val=await self.eval('document.readyState+"|"+document.title+"|"+(document.body?document.body.scrollHeight:0)')
            if val and val.startswith('complete|') and ('مدارج' in val or 'Madarij' in val):
                await asyncio.sleep(.7); return
            await asyncio.sleep(.1)
        raise RuntimeError('App did not initialize')
    async def set_metrics(self,width,height):
        self.width=width; self.height=height
        await self.cmd('Emulation.setDeviceMetricsOverride',{'width':width,'height':height,'deviceScaleFactor':1,'mobile':False,'screenWidth':width,'screenHeight':height})
        await self.wait(.3)
    async def wait(self,seconds=.25): await asyncio.sleep(seconds)
    async def screenshot(self,path,selector=None):
        path.parent.mkdir(parents=True,exist_ok=True)
        params={'format':'png','fromSurface':True,'captureBeyondViewport':bool(selector)}
        if selector:
            rect=await self.eval(f'''(()=>{{const el={selector};if(!el)return null;const r=el.getBoundingClientRect();return{{x:r.left+scrollX,y:r.top+scrollY,width:r.width,height:r.height}}}})()''')
            if rect and rect['width']>0 and rect['height']>0:
                params['clip']={'x':max(0,rect['x']-4),'y':max(0,rect['y']-4),'width':rect['width']+8,'height':rect['height']+8,'scale':1}
        data=await self.cmd('Page.captureScreenshot',params,timeout=120)
        path.write_bytes(base64.b64decode(data['data']))
    def error_events(self):
        out=[]
        for e in self.events:
            m=e.get('method'); p=e.get('params',{})
            if m=='Runtime.exceptionThrown': out.append({'type':'exception','text':p.get('exceptionDetails',{}).get('text'),'description':p.get('exceptionDetails',{}).get('exception',{}).get('description')})
            elif m=='Log.entryAdded' and p.get('entry',{}).get('level')=='error': out.append({'type':'error','text':p['entry'].get('text')})
            elif m=='Runtime.consoleAPICalled' and p.get('type')=='error': out.append({'type':'error','text':' '.join(str(a.get('value') or a.get('description') or '') for a in p.get('args',[]))})
        return out

GEOMETRY_JS=r'''(()=>{
 const visible=el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0};
 const pageOverflow=Math.max(0,document.documentElement.scrollWidth-innerWidth);
 const invalidPaths=[...document.querySelectorAll('path[d]')].filter(p=>/(?:NaN|Infinity|undefined)/.test(p.getAttribute('d')||'')).length;
 const isActuallyClipped=el=>{const s=getComputedStyle(el);const clipsX=['hidden','clip'].includes(s.overflowX);const clipsY=['hidden','clip'].includes(s.overflowY);return (clipsX&&el.scrollWidth>el.clientWidth+2)||(clipsY&&el.scrollHeight>el.clientHeight+3)};
 const critical=[...document.querySelectorAll('h1,h2,.method-note code,.profile-card h3,.dialog-inner h2')].filter(visible).filter(isActuallyClipped).map(el=>({tag:el.tagName,cls:el.className,text:(el.textContent||'').trim().slice(0,80),cw:el.clientWidth,sw:el.scrollWidth,ch:el.clientHeight,sh:el.scrollHeight,overflow:getComputedStyle(el).overflow}));
 const smallTargets=[...document.querySelectorAll('button')].filter(visible).map(el=>({el,r:el.getBoundingClientRect()})).filter(x=>x.r.width<40||x.r.height<40).map(x=>({text:(x.el.textContent||x.el.getAttribute('aria-label')||'').trim().slice(0,40),w:Math.round(x.r.width),h:Math.round(x.r.height),cls:x.el.className}));
 const cards=[];
 for(const host of document.querySelectorAll('.narrator-card-reference-host')){
   const root=host.shadowRoot;if(!root)continue;
   const card=root.querySelector('.nc-card');
   const clipped=[...root.querySelectorAll('.nc-profile-link,.nc-kunya,.nc-meta-copy,.nc-mobile-meta-value,.nc-grade-caveat,.nc-rel-role,.nc-rel-name,.nc-fact-label,.nc-fact-text,.nc-generation-name,.nc-generation-range,.nc-generation-figures,.nc-map-footer-item span,.nc-geography-text bdi')].filter(visible).filter(isActuallyClipped).map(el=>({cls:el.className,text:(el.textContent||'').trim().slice(0,80),cw:el.clientWidth,sw:el.scrollWidth,ch:el.clientHeight,sh:el.scrollHeight,overflow:getComputedStyle(el).overflow}));
   const overlaps=[];
   const intersects=(a,b)=>{const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();return Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1};
   const pairs=[['.nc-generation-name','.nc-generation-tag'],['.nc-generation-range','.nc-generation-figures']];
   root.querySelectorAll('.nc-generation-card').forEach((g,i)=>pairs.forEach(([a,b])=>{const x=g.querySelector(a),y=g.querySelector(b);if(x&&y&&intersects(x,y))overlaps.push(`${i}:${a}:${b}`)}));
   const pill=root.querySelector('.nc-death-pill');if(pill)root.querySelectorAll('.nc-axis-label').forEach((label,i)=>{if(intersects(pill,label))overlaps.push(`pill:axis:${i}`)});
   const profile=root.querySelector('.nc-profile-link');
   const mapDashes=[...root.querySelectorAll('.nc-map-footer-item,.nc-fact-cell')].filter(el=>(el.textContent||'').trim()==='—').length;
   const generationCards=[...root.querySelectorAll('.nc-generation-card')].filter(visible).length;
   const invalidShadowPaths=[...root.querySelectorAll('path[d]')].filter(p=>/(?:NaN|Infinity|undefined)/.test(p.getAttribute('d')||'')).length;
   cards.push({width:card?.getBoundingClientRect().width||0,height:card?.getBoundingClientRect().height||0,clipped,overlaps,nameFont:profile?parseFloat(getComputedStyle(profile).fontSize):0,mapDashes,generationCards,invalidShadowPaths,mapMode:root.querySelector('.nc-geography-text')?'text':root.querySelector('.nc-map-projected')?'projected':'unavailable'});
 }
 const focused=document.activeElement;
 const focusStyle=focused?getComputedStyle(focused):null;
 return {viewport:{w:innerWidth,h:innerHeight},page:{scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,pageOverflow},critical,smallTargets:innerWidth<=390?smallTargets:[],invalidPaths,cards,focus:{tag:focused?.tagName,cls:focused?.className||'',outline:focusStyle?focusStyle.outlineStyle+' '+focusStyle.outlineWidth:''},directoryCards:document.querySelectorAll('.profile-card').length,directoryMore:!!document.getElementById('directoryMore')};
})()'''

async def setup_feedback(cdp):
    await cdp.eval("""(()=>{const q=DATA.questions.find(item=>item.category==='death')||DATA.questions[0];state={questions:[q],index:0,score:0,answers:[],started:Date.now(),duration:0,mode:'audit',category:q.category};route('quiz',false);renderQuestion();return q.id})()""")
    await cdp.wait(.25)
    await cdp.eval("""(()=>{const q=state.questions[0];const index=q.options.findIndex(option=>option.valueId===q.correctValueId);answerQuestion(index);return index})()""")
    await cdp.wait(.7)

async def state_screens(cdp,outdir,label):
    metrics=[]
    async def snap(name,action=None,scroll=0,selector=None):
        if action: await cdp.eval(action)
        await cdp.eval(f'window.scrollTo(0,{scroll})'); await cdp.wait(.35)
        await cdp.screenshot(outdir/f'{label}_{name}.png',selector=selector)
        geometry=await cdp.eval(GEOMETRY_JS)
        metrics.append({'state':name,'geometry':geometry})
    await snap('home_top',"route('home',false)")
    home_practice=await cdp.eval("document.getElementById('practice').offsetTop")
    await snap('home_practice',scroll=max(0,int(home_practice)-50))
    await snap('quiz_question',"(()=>{const q=DATA.questions.find(item=>item.category==='death')||DATA.questions[0];state={questions:[q],index:0,score:0,answers:[],started:Date.now(),duration:0,mode:'audit',category:q.category};route('quiz',false);renderQuestion();return true})()")
    await setup_feedback(cdp)
    await snap('feedback_page')
    await snap('narrator_card',selector="document.querySelector('.narrator-card-reference-host')")
    await snap('result',"(()=>{if(!state.questions.length){const q=DATA.questions[0];state={questions:[q],index:0,score:1,answers:[],started:Date.now(),duration:60,mode:'audit',category:q.category}}state.score=state.questions.length;state.duration=60;document.getElementById('resultPercent').textContent='100%';document.getElementById('correctStat').textContent=formatNumber(state.score);document.getElementById('wrongStat').textContent='0';document.getElementById('timeStat').textContent='1:00';renderResultText();route('result',false);return true})()")
    await snap('directory_top',"route('explore',false)")
    grid_y=await cdp.eval("document.getElementById('profileGrid').offsetTop")
    await snap('directory_records',scroll=max(0,int(grid_y)-80))
    await snap('profile_top',"(()=>{route('explore',false);const p=[...DATA.profiles].sort((a,b)=>String(b.name).length-String(a.name).length)[0];openProfile(p.id);return p.id})()")
    dialog=await cdp.eval("document.getElementById('profileDialog').getBoundingClientRect().height")
    if dialog and dialog>cdp.height:
        await cdp.eval("document.querySelector('#profileDialog .dialog-inner').scrollTop=99999")
    await snap('profile_bottom')
    await cdp.eval("document.getElementById('profileDialog').close()")
    await snap('about',"route('about',false)")
    await snap('theme_menu',"(()=>{route('home',false);document.getElementById('themeToggle').click();return true})()")
    return metrics

async def responsive_screens(cdp,outdir,label):
    metrics=[]
    async def snap(name,action=None,selector=None):
        if action: await cdp.eval(action)
        await cdp.eval('window.scrollTo(0,0)'); await cdp.wait(.35)
        await cdp.screenshot(outdir/f'{label}_{name}.png',selector=selector)
        metrics.append({'state':name,'geometry':await cdp.eval(GEOMETRY_JS)})
    await snap('home',"route('home',false)")
    await snap('quiz',"(()=>{const q=DATA.questions.find(item=>item.category==='death')||DATA.questions[0];state={questions:[q],index:0,score:0,answers:[],started:Date.now(),duration:0,mode:'audit',category:q.category};route('quiz',false);renderQuestion();return true})()")
    await setup_feedback(cdp)
    await snap('card',selector="document.querySelector('.narrator-card-reference-host')")
    await snap('directory',"route('explore',false)")
    await snap('about',"route('about',false)")
    return metrics

async def audit_one(path,index):
    outdir=SHOTS/path.stem; outdir.mkdir(parents=True,exist_ok=True)
    report={'checkpoint':path.name,'runs':[]}
    port=9400+index*4
    async with CDP(port,path,1440,1000) as cdp:
        metrics=await state_screens(cdp,outdir,'desktop')
        report['runs'].append({'viewport':'1440x1000','states':metrics,'errors':cdp.error_events()})
    async with CDP(port+1,path,768,1024) as cdp:
        metrics=await responsive_screens(cdp,outdir,'tablet')
        report['runs'].append({'viewport':'768x1024','states':metrics,'errors':cdp.error_events()})
    async with CDP(port+2,path,390,844) as cdp:
        metrics=await responsive_screens(cdp,outdir,'mobile')
        report['runs'].append({'viewport':'390x844','states':metrics,'errors':cdp.error_events()})
    cards=[c for run in report['runs'] for state in run['states'] for c in state['geometry']['cards']]
    report['summary']={
      'runtimeErrors':len({json.dumps(error,sort_keys=True) for run in report['runs'] for error in run['errors']}),
      'pageOverflowStates':sum(1 for run in report['runs'] for state in run['states'] if state['geometry']['page']['pageOverflow']>1),
      'clippedCardNodes':sum(len(c['clipped']) for c in cards),
      'cardOverlapFindings':sum(len(c['overlaps']) for c in cards),
      'invalidSvgPaths':sum(state['geometry']['invalidPaths']+sum(c['invalidShadowPaths'] for c in state['geometry']['cards']) for run in report['runs'] for state in run['states']),
      'minNarratorNameFont':min([c['nameFont'] for c in cards if c['nameFont']>0] or [0]),
      'maxDirectoryCards':max([state['geometry']['directoryCards'] for run in report['runs'] for state in run['states']] or [0])
    }
    return report

async def main():
    all_reports=[]
    paths=sorted(CHECK.glob('T*.html'))[3:]
    for i,path in enumerate(paths):
        print('AUDIT',path.name,flush=True)
        try:
            rep=await audit_one(path,i); all_reports.append(rep)
            (LOGDIR/f'{path.stem}-audit.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2),'utf-8')
            print(rep['summary'],flush=True)
        except Exception as e:
            rep={'checkpoint':path.name,'fatal':repr(e)};all_reports.append(rep);print('FATAL',e,flush=True)
            (LOGDIR/f'{path.stem}-audit.json').write_text(json.dumps(rep,ensure_ascii=False,indent=2),'utf-8')
    (LOGDIR/'all-checkpoint-audits.json').write_text(json.dumps(all_reports,ensure_ascii=False,indent=2),'utf-8')
    print(json.dumps([{'checkpoint':r.get('checkpoint'),'summary':r.get('summary'),'fatal':r.get('fatal')} for r in all_reports],ensure_ascii=False,indent=2))

if __name__=='__main__': asyncio.run(main())
