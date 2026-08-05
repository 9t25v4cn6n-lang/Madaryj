from pathlib import Path
import asyncio, json, hashlib, re
from audit_checkpoints import CDP, GEOMETRY_JS, setup_feedback

ROOT=Path('/mnt/data/Madarij-release-engineering')
FINAL=ROOT/'release'/'Madarij-public.html'
BASE=ROOT/'checkpoints'/'T00-baseline.html'
OUT=ROOT/'release'/'qa'
OUT.mkdir(parents=True,exist_ok=True)


def extract_json(path, ident):
    s=path.read_text('utf-8')
    m=re.search(rf'<script id="{re.escape(ident)}" type="application/json">(.*?)</script>',s,re.S)
    if not m: raise RuntimeError(f'missing {ident}')
    return m.group(1), json.loads(m.group(1))

async def mount_feedback(cdp):
    await cdp.eval("""(()=>{const q=DATA.questions.find(item=>item.category==='death')||DATA.questions[0];state={questions:[q],index:0,score:0,answers:[],started:Date.now(),duration:0,mode:'qa',category:q.category};route('quiz',false);renderQuestion();const index=q.options.findIndex(option=>option.valueId===q.correctValueId);answerQuestion(index);return q.id})()""")
    await cdp.wait(.7)

async def mount_longest(cdp):
    return await cdp.eval("""(()=>{
      const candidates=TABLES.narratorCards.map(card=>({card,profile:profileMap.get(card.profileId),display:String(card.quick?.identity?.displayName||card.detail?.identity?.displayName||profileMap.get(card.profileId)?.name||'')})).filter(item=>item.profile&&item.display);
      const selected=candidates.sort((a,b)=>b.display.length-a.display.length)[0];const p=selected.profile;
      const q=DATA.questions[0];state={questions:[q],index:0,score:0,answers:[],started:Date.now(),duration:0,mode:'qa',category:q.category};
      route('quiz',false);renderQuestion();
      const panel=document.getElementById('answerPanel');panel.classList.add('show');panel.classList.remove('wrong');
      document.getElementById('answerContext').innerHTML=narratorContextCard(p,'target');
      mountNarratorCards();
      return {id:p.id,name:p.name,displayName:selected.display,length:selected.display.length};
    })()""")

async def special_desktop():
    report={}
    async with CDP(9781,FINAL,1440,1000) as cdp:
        await cdp.eval("setLanguage('en');route('home',false);true")
        await cdp.wait(.5)
        await cdp.screenshot(OUT/'english-home-1440.png')
        report['englishHome']=await cdp.eval(GEOMETRY_JS)

        await cdp.eval("setLanguage('ar');settings.readingSize='large';syncReadingSize();true")
        await mount_feedback(cdp)
        await cdp.screenshot(OUT/'large-text-card-1440.png',selector="document.querySelector('.narrator-card-reference-host')")
        report['largeTextCard']=await cdp.eval(GEOMETRY_JS)

        await cdp.eval("settings.readingSize='default';syncReadingSize();settings.theme='folio';syncTheme();true")
        await cdp.screenshot(OUT/'folio-card-1440.png',selector="document.querySelector('.narrator-card-reference-host')")
        report['folioCard']=await cdp.eval(GEOMETRY_JS)

        await cdp.eval("settings.theme='manuscript';syncTheme();true")
        await cdp.screenshot(OUT/'manuscript-card-1440.png',selector="document.querySelector('.narrator-card-reference-host')")
        report['manuscriptCard']=await cdp.eval(GEOMETRY_JS)

        await cdp.eval("settings.theme='archive';syncTheme();true")
        longest=await mount_longest(cdp)
        await cdp.wait(.5)
        await cdp.screenshot(OUT/'longest-source-name-card-1440.png',selector="document.querySelector('.narrator-card-reference-host')")
        report['longestProfile']=longest
        report['longestDesktop']=await cdp.eval(GEOMETRY_JS)

        # Exercise every generation state reachable from the card, using only rendered source-derived state.
        timeline=await cdp.eval("""(()=>{
          const host=document.querySelector('.narrator-card-reference-host');const root=host.shadowRoot;
          const seen=[];const metrics=[];
          function record(){const active=root.querySelector('.nc-generation-card.is-active');const badge=active?.querySelector('.nc-generation-badge')?.textContent.trim()||'';const r=active?.getBoundingClientRect();const panel=root.querySelector('.nc-timeline-card')?.getBoundingClientRect();const track=root.querySelector('.nc-generation-cards')?.getBoundingClientRect();seen.push(badge);metrics.push({badge,width:r?.width||0,height:r?.height||0,scrollHeight:active?.scrollHeight||0,clientHeight:active?.clientHeight||0,panelHeight:panel?.height||0,trackHeight:track?.height||0});}
          record();
          for(let i=0;i<12;i++){const cards=[...root.querySelectorAll('.nc-generation-card')];const next=cards[cards.length-1];if(!next||next.classList.contains('is-active'))break;next.click();record();}
          for(let i=0;i<12;i++){const cards=[...root.querySelectorAll('.nc-generation-card')];const prev=cards[0];if(!prev||prev.classList.contains('is-active'))break;prev.click();record();}
          return {seen:[...new Set(seen)],metrics};
        })()""")
        report['timelineStates']=timeline

        # Directory progressive rendering and full-data search.
        directory=await cdp.eval("""(()=>{
          route('explore',false);renderDirectory('');
          const first=document.querySelectorAll('.profile-card').length;const hasMore=!!document.getElementById('directoryMore');
          document.getElementById('directoryMore')?.click();
          const second=document.querySelectorAll('.profile-card').length;
          const last=DATA.profiles[DATA.profiles.length-1];
          const input=document.getElementById('profileSearch');input.value=last.name;renderDirectory(last.name);
          const searchCount=document.querySelectorAll('.profile-card').length;
          return {first,hasMore,second,searchCount,searchName:last.name};
        })()""")
        report['directory']=directory

        # Modal focus semantics using a real source-backed profile card.
        focus=await cdp.eval("""(()=>new Promise(resolve=>{
          route('explore',false);renderDirectory('');
          const trigger=document.querySelector('.profile-card');trigger.focus();trigger.click();
          setTimeout(()=>{const openActive={id:document.activeElement.id,cls:document.activeElement.className};document.querySelector('.dialog-close').click();setTimeout(()=>resolve({openActive,restored:document.activeElement===trigger}),60)},100)
        }))()""",await_promise=True)
        report['focus']=focus

        # Complete a real quiz session deterministically by choosing source-defined correct values.
        quiz=await cdp.eval("""(()=>{
          startQuiz('quick','mixed');
          let guard=0;
          while(!document.getElementById('quizView').classList.contains('hidden')&&guard<30){
            const q=state.questions[state.index];if(!q)break;
            const idx=q.options.findIndex(option=>option.valueId===q.correctValueId);answerQuestion(idx);
            if(state.index>=state.questions.length-1){nextQuestion();break}else nextQuestion();
            guard++;
          }
          return {guard,view:document.getElementById('resultView').classList.contains('hidden')?'not-result':'result',score:state.score,total:state.questions.length};
        })()""")
        report['quizFlow']=quiz
        report['resources']=await cdp.eval("performance.getEntriesByType('resource').map(e=>e.name).filter(name=>/^https?:/.test(name))")
        report['errors']=cdp.error_events()
    return report

async def special_mobile():
    report={}
    async with CDP(9782,FINAL,390,844) as cdp:
        await mount_longest(cdp)
        await cdp.wait(.5)
        await cdp.screenshot(OUT/'longest-source-name-card-390.png',selector="document.querySelector('.narrator-card-reference-host')")
        report['longestMobile']=await cdp.eval(GEOMETRY_JS)
        await cdp.eval("settings.readingSize='large';syncReadingSize();true")
        await cdp.wait(.3)
        await cdp.screenshot(OUT/'large-text-card-390.png',selector="document.querySelector('.narrator-card-reference-host')")
        report['largeTextMobile']=await cdp.eval(GEOMETRY_JS)
        report['errors']=cdp.error_events()
    async with CDP(9783,FINAL,320,700) as cdp:
        await cdp.eval("route('home',false);true");await cdp.wait(.4)
        await cdp.screenshot(OUT/'narrow-home-header-320.png')
        report['narrowHome']=await cdp.eval(GEOMETRY_JS)
        header=await cdp.eval("""(()=>{const h=document.querySelector('.topbar').getBoundingClientRect();const visible=[...document.querySelectorAll('.topbar button,.topbar a')].filter(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return s.display!=='none'&&r.width>0&&r.height>0}).map(el=>{const r=el.getBoundingClientRect();return {id:el.id,cls:el.className,w:r.width,h:r.height,left:r.left,right:r.right}});return {header:{left:h.left,right:h.right,width:h.width},visible,overflow:visible.some(x=>x.left<h.left-1||x.right>h.right+1)};})()""")
        report['narrowHeader']=header
        await mount_feedback(cdp);await cdp.wait(.5)
        await cdp.screenshot(OUT/'narrow-card-320.png',selector="document.querySelector('.narrator-card-reference-host')")
        report['narrowCard']=await cdp.eval(GEOMETRY_JS)
        report['errors320']=cdp.error_events()
    return report

async def main():
    base_raw,base_db=extract_json(BASE,'quizDatabase')
    final_raw,final_db=extract_json(FINAL,'quizDatabase')
    static={
      'databaseRawShaBaseline':hashlib.sha256(base_raw.encode()).hexdigest(),
      'databaseRawShaFinal':hashlib.sha256(final_raw.encode()).hexdigest(),
      'databaseRawUnchanged':base_raw==final_raw,
      'profileCountBaseline':len(base_db['tables']['profiles']),
      'profileCountFinal':len(final_db['tables']['profiles']),
      'externalMarkupDependencies':re.findall(r'<(?:script|link|img)[^>]+(?:src|href)="(https?://[^"]+)"',FINAL.read_text('utf-8')),
      'generationOverrideConstantAbsent':'GENERATION_REFERENCE_OVERRIDES' not in FINAL.read_text('utf-8'),
      'releaseSizeBytes':FINAL.stat().st_size,
      'releaseSha256':hashlib.sha256(FINAL.read_bytes()).hexdigest(),
    }
    report={'static':static,'desktop':await special_desktop(),'mobile':await special_mobile()}
    # Gate summary.
    cards=[]
    for branch in ('desktop','mobile'):
      for value in report[branch].values():
        if isinstance(value,dict) and 'cards' in value: cards.extend(value['cards'])
    all_errors=report['desktop'].get('errors',[])+report['mobile'].get('errors',[])+report['mobile'].get('errors320',[])
    report['gates']={
      'rawDatabaseUnchanged':static['databaseRawUnchanged'],
      'profileCountUnchanged':static['profileCountBaseline']==static['profileCountFinal'],
      'noRequiredExternalMarkupAssets':len(static['externalMarkupDependencies'])==0,
      'noHardcodedGenerationOverride':static['generationOverrideConstantAbsent'],
      'noRuntimeErrors':len(all_errors)==0,
      'noPageOverflow':all(v.get('page',{}).get('pageOverflow',0)<=1 for branch in ('desktop','mobile') for v in report[branch].values() if isinstance(v,dict) and 'page' in v),
      'noCardClipping':all(not c.get('clipped') for c in cards),
      'noCardOverlaps':all(not c.get('overlaps') for c in cards),
      'noInvalidSvg':all(c.get('invalidShadowPaths',0)==0 for c in cards),
      'minimumNameFont':min([c.get('nameFont',0) for c in cards if c.get('nameFont',0)>0] or [0]),
      'directoryProgressive':report['desktop']['directory']['first']==24 and report['desktop']['directory']['second']==48 and report['desktop']['directory']['searchCount']>=1,
      'quizFlowComplete':report['desktop']['quizFlow']['view']=='result' and report['desktop']['quizFlow']['score']==report['desktop']['quizFlow']['total'],
      'focusCorrect':report['desktop']['focus']['openActive']['id']=='dialogName' and report['desktop']['focus']['restored'],
      'narrowHeaderContained':not report['mobile']['narrowHeader']['overflow'],
      'noRuntimeNetworkResources':len(report['desktop']['resources'])==0,
    }
    report['gates']['allPassed']=all(v is True or (k=='minimumNameFont' and v>=16) for k,v in report['gates'].items() if k!='allPassed')
    (OUT/'final-release-qa.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
    print(json.dumps({'gates':report['gates'],'static':static,'timelineStates':report['desktop']['timelineStates'],'longestProfile':report['desktop']['longestProfile']},ensure_ascii=False,indent=2))

if __name__=='__main__': asyncio.run(main())
