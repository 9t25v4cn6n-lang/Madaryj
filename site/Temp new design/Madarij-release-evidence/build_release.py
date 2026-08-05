from pathlib import Path
import re, json, hashlib, shutil, textwrap, sys

ROOT=Path('/mnt/data/Madarij-release-engineering')
BASE=Path('/mnt/data/Madarij-updated.html')
CHECK=ROOT/'checkpoints'
LOG=[]

def sha256_bytes(b): return hashlib.sha256(b).hexdigest()
def sha256_text(s): return sha256_bytes(s.encode('utf-8'))

def extract_script_json(html, script_id):
    m=re.search(rf'<script\s+id="{re.escape(script_id)}"[^>]*>(.*?)</script>',html,re.S)
    if not m: raise ValueError(f'missing {script_id}')
    return m.group(1)

def scan_function(html,name):
    start=html.find('function '+name)
    if start<0: raise ValueError(f'missing function {name}')
    i=start+len('function '+name)
    # find opening paren then match params
    p=html.find('(',i)
    if p<0: raise ValueError(name)
    depth=0; quote=None; esc=False; line_comment=False; block_comment=False
    j=p
    while j<len(html):
        c=html[j]; n=html[j+1] if j+1<len(html) else ''
        if line_comment:
            if c=='\n': line_comment=False
            j+=1; continue
        if block_comment:
            if c=='*' and n=='/': block_comment=False; j+=2; continue
            j+=1; continue
        if quote:
            if esc: esc=False
            elif c=='\\': esc=True
            elif c==quote: quote=None
            j+=1; continue
        if c=='/' and n=='/': line_comment=True; j+=2; continue
        if c=='/' and n=='*': block_comment=True; j+=2; continue
        if c in "'\"`": quote=c; j+=1; continue
        if c=='(': depth+=1
        elif c==')':
            depth-=1
            if depth==0:
                j+=1; break
        j+=1
    brace=html.find('{',j)
    if brace<0: raise ValueError(name)
    depth=0; quote=None; esc=False; line_comment=False; block_comment=False
    k=brace
    while k<len(html):
        c=html[k]; n=html[k+1] if k+1<len(html) else ''
        if line_comment:
            if c=='\n': line_comment=False
            k+=1; continue
        if block_comment:
            if c=='*' and n=='/': block_comment=False; k+=2; continue
            k+=1; continue
        if quote:
            if esc: esc=False
            elif c=='\\': esc=True
            elif c==quote: quote=None
            k+=1; continue
        if c=='/' and n=='/': line_comment=True; k+=2; continue
        if c=='/' and n=='*': block_comment=True; k+=2; continue
        if c in "'\"`": quote=c; k+=1; continue
        if c=='{': depth+=1
        elif c=='}':
            depth-=1
            if depth==0: return start,k+1
        k+=1
    raise ValueError(f'unclosed {name}')

def replace_function(html,name,new_source):
    a,b=scan_function(html,name)
    return html[:a]+textwrap.dedent(new_source).strip()+html[b:]

def insert_before_function(html,name,source):
    a,_=scan_function(html,name)
    return html[:a]+textwrap.dedent(source).strip()+"\n\n    "+html[a:]

def append_main_css(html,css,label):
    marker=f'/* {label} */'
    if marker in html: return html
    idx=html.find('</style>')
    if idx<0: raise ValueError('no style close')
    return html[:idx]+f'\n\n{marker}\n{textwrap.dedent(css).strip()}\n'+html[idx:]

def append_component_css(html,css,label):
    marker=f'/* {label} */'
    if marker in html: return html
    start=html.find('const NARRATOR_CARD_COMPONENT_CSS=String.raw`')
    if start<0: raise ValueError('component css missing')
    start+=len('const NARRATOR_CARD_COMPONENT_CSS=String.raw`')
    end=html.find('`;',start)
    if end<0: raise ValueError('component css end')
    return html[:end]+f'\n{marker}\n{textwrap.dedent(css).strip()}\n'+html[end:]

def insert_before_body_close(html,source,label):
    marker=f'<!-- {label} -->'
    if marker in html: return html
    idx=html.rfind('</body>')
    return html[:idx]+f'\n{marker}\n{source}\n'+html[idx:]

def checkpoint(n,name,html,notes):
    fn=CHECK/f'T{n:02d}-{name}.html'
    fn.write_text(html,'utf-8')
    data=extract_script_json(html,'quizDatabase')
    entry={'tranche':n,'name':name,'file':fn.name,'fileSha256':sha256_text(html),'quizDatabaseSha256':sha256_text(data),'size':len(html.encode('utf-8')),'notes':notes}
    LOG.append(entry)
    return html

html=BASE.read_text('utf-8')
baseline_db_hash=sha256_text(extract_script_json(html,'quizDatabase'))
checkpoint(0,'baseline',html,['Immutable copy of supplied updated standalone HTML. No user-facing changes.'])

# T1 — semantic rendering contract and source-only generation references.
# Remove hardcoded generation narrator data. The timeline may consume a future pipeline table,
# otherwise it deterministically derives labels, ranges and names from the existing raw tables.
start=html.find('const GENERATION_REFERENCE_OVERRIDES={')
end=html.find('let generationReferenceCache=null;',start)
if start<0 or end<0: raise ValueError('generation override block missing')
html=html[:start]+html[end:]

html=replace_function(html,'compactNarratorName',r'''
function compactNarratorName(value=''){
  return String(value ?? '').trim();
}''')
html=replace_function(html,'cardRelationshipName',r'''
function cardRelationshipName(value=''){
  return String(value ?? '').trim();
}''')
html=replace_function(html,'cardNetworkName',r'''
function cardNetworkName(value=''){
  return String(value ?? '').trim();
}''')

html=replace_function(html,'generationReferenceData',r'''
function generationReferenceData(){
  if(generationReferenceCache)return generationReferenceCache;
  const pipelineRows=Array.isArray(TABLES.generationReferences)?TABLES.generationReferences:[];
  if(pipelineRows.length){
    generationReferenceCache=pipelineRows.map(row=>({
      number:Number(row.number),
      label:String(row.label||''),
      range:Array.isArray(row.range)&&row.range.length===2?row.range.map(Number):null,
      names:Array.isArray(row.names)?row.names.map(value=>String(value||'').trim()).filter(Boolean):[]
    })).filter(row=>Number.isFinite(row.number)&&row.label&&row.range?.every(Number.isFinite)).sort((a,b)=>a.number-b.number);
    return generationReferenceCache;
  }
  const buckets=new Map();
  TABLES.profiles.forEach(profile=>{
    const number=arabicOrdinalNumber(profile.tabaqa);
    if(!number)return;
    const bucket=buckets.get(number)||{number,labelCounts:new Map(),years:[],profiles:[]};
    const label=String(profile.tabaqa||'').trim();
    if(label)bucket.labelCounts.set(label,(bucket.labelCounts.get(label)||0)+1);
    const card=narratorCardMap.get(profile.id);
    const assertion=cardDateMap.get(card?.detail?.chronology?.deathAssertionId);
    const years=(assertion?.candidatesAh||[]).filter(Number.isFinite);
    bucket.years.push(...years);
    bucket.profiles.push({
      name:String(profile.pptName||profile.name||'').trim(),
      score:String(profile.slides||'').split(',').filter(Boolean).length
    });
    buckets.set(number,bucket);
  });
  generationReferenceCache=[...buckets.values()].sort((a,b)=>a.number-b.number).map(bucket=>{
    const labels=[...bucket.labelCounts.entries()].sort((a,b)=>b[1]-a[1]||a[0].length-b[0].length||a[0].localeCompare(b[0],'ar'));
    const years=[...new Set(bucket.years)].sort((a,b)=>a-b);
    const seen=new Set();
    const names=bucket.profiles.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name,'ar')).filter(item=>item.name&&!seen.has(item.name)&&(seen.add(item.name),true)).slice(0,5).map(item=>item.name);
    return {number:bucket.number,label:labels[0]?.[0]||'',range:years.length?[years[0],years.at(-1)]:null,names};
  }).filter(group=>group.label&&group.range?.every(Number.isFinite));
  return generationReferenceCache;
}''')

html=replace_function(html,'inferGenerationNumber',r'''
function inferGenerationNumber(label,deathYears=[]){
  const parsed=arabicOrdinalNumber(label);
  if(parsed)return parsed;
  const references=generationReferenceData();
  if(!references.length)return null;
  if(!deathYears.length)return references[0].number;
  const death=(Math.min(...deathYears)+Math.max(...deathYears))/2;
  return references.reduce((best,item)=>{
    const midpoint=(item.range[0]+item.range[1])/2;
    const bestMidpoint=(best.range[0]+best.range[1])/2;
    return Math.abs(midpoint-death)<Math.abs(bestMidpoint-death)?item:best;
  }).number;
}''')

html=replace_function(html,'narratorCardViewModel',r'''
function narratorCardViewModel(profile,role,contextRelation=null){
  const card=narratorCardMap.get(profile.id);if(!card)throw new Error('Missing narrator card '+profile.id);
  const quick=card.quick||{};
  const identity=quick.identity||{};
  const chronology=quick.chronology||{};
  const grading=quick.grading||{};
  const location=locationMap.get(profile.id);
  const locationQuick=location?.quick||{};
  const displayName=String(identity.displayName||profile.name||'').trim();
  const primaryKunya=String(identity.primaryKunya||profile.kunya||'').trim();
  const alternative=String(identity.alternativeKunya||'').trim();
  const kunyaCore=[primaryKunya,alternative?(language==='ar'?`ويقال: ${alternative}`:`also: ${alternative}`):''].filter(Boolean).join('، ');
  const kunyaLine=[kunyaCore,String(identity.descriptor||'').trim()].filter(Boolean).join(' · ');
  const teacherFull=quickConnectionName(profile.id,'teacher',quick.featuredTeacherSelectionIds,contextRelation);
  const studentFull=quickConnectionName(profile.id,'student',quick.featuredStudentSelectionIds,contextRelation);
  const locations=cardLocations(profile.id).filter(item=>item.label&&Array.isArray(item.coordinates)&&item.coordinates.every(Number.isFinite));
  const associationNames=(locationQuick.associationPlaces||[]).map(place=>place.nameAr).filter(Boolean);
  const journeyNames=(locationQuick.journeyPlaces||[]).map(place=>place.nameAr).filter(Boolean);
  const deathPlaceName=locationQuick.deathPlace?.nameAr||'';
  const reportedNames=[...new Set([...associationNames,...journeyNames,deathPlaceName].filter(Boolean))];
  const placeSummary=reportedNames.join('، ');
  const approvedFact=quick.memorableFactIds.map(id=>cardFactMap.get(id)).find(fact=>fact?.approvalStatus==='approved')||null;
  const relationSummary=teacherFull?(language==='ar'?`روى عن ${teacherFull}`:`Transmitted from ${teacherFull}`):studentFull?(language==='ar'?`روى عنه ${studentFull}`:`Transmitted to ${studentFull}`):'';
  const deathAssertion=cardDateMap.get(card.detail.chronology.deathAssertionId);
  const birthAssertion=cardDateMap.get(card.detail.chronology.birthAssertionId);
  const deathYears=[...new Set((deathAssertion?.candidatesAh||[]).filter(Number.isFinite))].sort((a,b)=>a-b);
  const birthYears=[...new Set((birthAssertion?.candidatesAh||[]).filter(Number.isFinite))].sort((a,b)=>a-b);
  const deathLabel=compactDeathDisplay(deathAssertion,chronology.deathDisplay||profile.death);
  const tabaqahLabel=String(chronology.tabaqa||profile.tabaqa||'').trim();
  const tabaqahNumber=inferGenerationNumber(tabaqahLabel,deathYears);
  const statuses=(chronology.biographicalStatuses||[]).map(value=>String(value||'').trim()).filter(Boolean);
  const ordinalGrade=grading.classification==='reliability_judgement';
  const rolePriority=['residence_or_association','death','journey_association'];
  const footerItems=[];
  for(const locationRole of rolePriority){
    const place=locations.find(item=>item.roles.includes(locationRole));
    if(place&&!footerItems.some(item=>item.role===locationRole))footerItems.push({role:locationRole,roleLabel:locationRoleLabel(locationRole),label:place.label});
  }
  const supportingFacts=[
    placeSummary?{label:language==='ar'?'الموطن':'Places',text:placeSummary,sourceField:'locations'}:null,
    relationSummary?{label:language==='ar'?'الرواية':'Transmission',text:relationSummary,sourceField:'relationships'}:null,
    grading.headline?{label:language==='ar'?'المكانة':'Assessment',text:String(grading.headline),sourceField:'grading.headline'}:null,
    identity.descriptor?{label:language==='ar'?'الصفة':'Descriptor',text:String(identity.descriptor),sourceField:'identity.descriptor'}:null
  ].filter(Boolean).slice(0,3);
  const references=generationReferenceData();
  const timelineMax=Math.max(220,...references.flatMap(item=>item.range||[]),...deathYears);
  const scaleMax=Math.ceil(timelineMax/20)*20;
  const mapStatus=location?.detail?.mapGeometryStatus||'';
  const geographyUnavailable=!locations.length;
  return {
    profileId:profile.id,
    role,
    name:displayName,
    networkName:String(profile.pptName||displayName).trim(),
    kunya:kunyaLine,
    statuses,
    death:{label:deathLabel,state:deathLabel?'present':'unavailable-in-source'},
    tabaqah:{number:tabaqahNumber,label:tabaqahLabel,state:tabaqahLabel?'present':'unavailable-in-source'},
    grade:{key:ordinalGrade?(grading.displayBand||null):null,label:String(grading.headline||'').trim(),caveat:String(grading.conciseQualification||'').trim(),state:grading.headline?'present':'unavailable-in-source'},
    geography:{state:geographyUnavailable?'unavailable':'ready',mode:geographyUnavailable?'unavailable':mapStatus==='provisional_private_preview'?'text':'projected',mapStatus,imageUrl:NARRATOR_CARD_ASSETS.neutralMap,mapData:NARRATOR_MAP_DATA,unavailableLabel:t('mapUnavailableLabel'),unavailableNote:t('mapUnavailableNote'),locations,footerItems},
    relations:{teacher:{eyebrow:t('selectedTeachers'),name:String(teacherFull||'').trim(),state:teacherFull?'present':'unavailable-in-source'},student:{eyebrow:t('selectedStudents'),name:String(studentFull||'').trim(),state:studentFull?'present':'unavailable-in-source'}},
    facts:{memory:approvedFact?{label:language==='ar'?'مفتاح التذكّر':'Memory key',text:String(approvedFact.text||'').trim(),sourceField:'approvedMemorableFact'}:null,supporting:supportingFacts},
    generationReferences:references,
    timeline:{scaleMax,birth:{state:birthYears.length?'reported':'missing',candidates:birthYears,label:birthYears.length?compactDeathDisplay(birthAssertion,birthAssertion?.display):''},death:{state:deathYears.length>1?'multiple':deathYears.length===1?'single':'missing',candidates:deathYears,label:deathLabel}},
    provenance:{profileId:profile.id,sourceCommit:DATA.sourceCommit,methods:String(profile.methods||'').trim(),contract:DATA.narratorCardContract},
    debugReferenceUrl:''
  };
}''')

html=replace_function(html,'metadataMarkup',r'''
function metadataMarkup(data,mobile=false){
  const rows=[
    data.death?.label?{key:'death',label:language==='ar'?'الوفاة':'Death',value:ar(data.death.label),icon:icons.calendar}:null,
    data.tabaqah?.label?{key:'generation',label:language==='ar'?'الطبقة':'Generation',value:data.tabaqah.label,icon:icons.generation}:null,
    data.statuses?.[0]?{key:'status',label:language==='ar'?'الوصف':'Status',value:data.statuses[0],icon:icons.eye}:null
  ].filter(Boolean);
  if(mobile)return `<div class="nc-mobile-meta" style="--meta-count:${Math.max(1,rows.length)}">${rows.map(row=>`<div class="nc-mobile-meta-card${row.key==='status'?' nc-mobile-meta-card--status':''}"><span class="nc-mobile-meta-label">${esc(row.label)}</span><span class="nc-mobile-meta-value">${esc(row.value)}</span></div>`).join('')}</div>`;
  return `<section class="nc-meta-panel" aria-label="${language==='ar'?'بيانات أساسية':'Key details'}">${rows.map(row=>`<div class="nc-meta-row${row.key==='status'?' nc-meta-row--status':''}">${row.icon}<span class="nc-meta-copy"><strong>${esc(row.label)}:</strong> ${esc(row.value)}</span></div>`).join('')}</section>`;
}''')

html=replace_function(html,'identityMarkup',r'''
function identityMarkup(data){
  return `<section class="nc-identity"><button class="nc-profile-link" type="button">${esc(data.name)}</button>${data.kunya?`<div class="nc-kunya">${esc(data.kunya)}</div>`:''}<div class="nc-ornament"><span>◇◇◇</span></div></section>`;
}''')

html=replace_function(html,'relationsMarkup',r'''
function relationsMarkup(data,mobile=false){
  const unavailable=language==='ar'?'غير مذكور في المصدر':'Not stated in the source';
  const teacher=data.relations.teacher.name||unavailable;
  const student=data.relations.student.name||unavailable;
  return `<section class="nc-relations nc-panel${mobile?' nc-relations--mobile':''}"><div class="nc-section-title">${icons.relations}<span>${language==='ar'?'شيخ و تلميذ':'Teacher and student'}</span></div><article class="nc-rel-card${data.relations.teacher.name?'':' is-unavailable'}"><div class="nc-rel-role">${esc(data.relations.teacher.eyebrow)}</div><div class="nc-rel-name">${esc(teacher)}</div></article><div class="nc-rel-arrow" aria-hidden="true"></div><article class="nc-rel-card nc-rel-card--narrator"><div class="nc-rel-role">${language==='ar'?'الراوي':'Narrator'}</div><div class="nc-rel-name">${esc(data.networkName||data.name)}</div></article><div class="nc-rel-arrow" aria-hidden="true"></div><article class="nc-rel-card${data.relations.student.name?'':' is-unavailable'}"><div class="nc-rel-role">${esc(data.relations.student.eyebrow)}</div><div class="nc-rel-name">${esc(student)}</div></article></section>`;
}''')

html=replace_function(html,'factsMarkup',r'''
function factsMarkup(data){
  const supporting=(data.facts?.supporting||[]).filter(fact=>fact?.label&&fact?.text).slice(0,3);
  const memory=data.facts?.memory?.text?data.facts.memory:null;
  if(!supporting.length&&!memory)return'';
  const sectionTitle=memory?(language==='ar'?'حقيقة مميزة':'Distinctive fact'):(language==='ar'?'معلومات مميزة':'Distinctive details');
  return `<section class="nc-facts nc-panel" style="--supporting-count:${supporting.length}"><div class="nc-facts-title">${icons.star}<span>${sectionTitle}</span></div>${memory?`<div class="nc-fact-cell nc-fact-cell--memory"><span class="nc-memory-star">★</span><div class="nc-fact-label">${esc(memory.label)}</div><div class="nc-fact-text">${esc(memory.text)}</div></div>`:''}<div class="nc-supporting-facts">${supporting.map(fact=>`<div class="nc-fact-cell"><div class="nc-fact-label">${esc(fact.label)}</div><div class="nc-fact-text">${esc(fact.text)}</div></div>`).join('')}</div></section>`;
}''')

html=replace_function(html,'mapPanelMarkup',r'''
function mapPanelMarkup(data){
  const locations=data.geography.locations||[];
  const unavailable=data.geography.state==='unavailable';
  const footer=(data.geography.footerItems||[]).filter(item=>item?.label&&item?.role).slice(0,3);
  const roleIcon=role=>role==='residence_or_association'?icons.home:icons.pin;
  const textItems=footer.length?footer:locations.filter(item=>item?.label).map(item=>({role:item.role||'association',roleLabel:item.roleLabel||'',label:item.label}));
  const textBody=`<div class="nc-geography-text">${textItems.map(item=>`<div class="nc-geography-item">${roleIcon(item.role)}<span><strong>${esc(item.roleLabel)}</strong><bdi>${esc(item.label)}</bdi></span></div>`).join('')}</div>`;
  const mapBody=data.geography.mode==='projected'?projectedMapMarkup(data.geography):data.geography.mode==='text'?textBody:`<img src="${esc(data.geography.imageUrl)}" alt="">`;
  const showFooter=data.geography.mode==='projected'&&footer.length;
  return `<section class="nc-map-panel${showFooter===1?' has-single-footer':''}${showFooter?'':' has-no-footer'}" aria-label="${language==='ar'?'المواقع المرتبطة بالراوي':'Narrator locations'}"><div class="nc-map${unavailable?' is-unavailable':''}">${mapBody}${unavailable?`<div class="nc-map-empty-state"><strong>${esc(data.geography.unavailableLabel)}</strong><span>${esc(data.geography.unavailableNote)}</span></div>`:''}</div>${showFooter?`<div class="nc-map-footer">${footer.map(item=>`<div class="nc-map-footer-item">${roleIcon(item.role)}<span><strong>${esc(item.roleLabel)}</strong><bdi>: ${esc(item.label)}</bdi></span></div>`).join('')}</div>`:''}</section>`;
}''')

html=append_component_css(html,r'''
.nc-meta-panel:empty{display:none}
.nc-meta-row strong{font-weight:850;color:#8c6119}
.nc-mobile-meta{grid-template-columns:repeat(var(--meta-count,3),minmax(0,1fr))}
.nc-supporting-facts{display:grid;grid-template-columns:repeat(var(--supporting-count,1),minmax(0,1fr));gap:12px;min-width:0}
.nc-geography-text{height:100%;padding:18px;display:grid;align-content:center;gap:10px;background:linear-gradient(145deg,#e9dfcc,#f4ead8);direction:rtl}
.nc-geography-item{min-width:0;display:grid;grid-template-columns:28px minmax(0,1fr);align-items:center;gap:10px;padding:10px 12px;border:1px solid rgba(140,97,25,.2);border-radius:8px;background:rgba(255,252,246,.76)}
.nc-geography-item>svg{width:20px;height:20px;color:#8c6119}
.nc-geography-item>span{min-width:0;display:grid;gap:1px}
.nc-geography-text strong{color:#8c6119;font-size:10px}
.nc-geography-text bdi{color:var(--nc-ink);font-size:13px;font-weight:750;line-height:1.5;overflow-wrap:anywhere}
.nc-map-panel.has-no-footer .nc-map{inset:3px}
.nc-map-panel.has-single-footer .nc-map-footer{grid-template-columns:1fr}
.nc-rel-card.is-unavailable .nc-rel-name{color:var(--nc-muted);font-weight:500}
''','T01 semantic rendering contract')
checkpoint(1,'semantic-contract',html,['Removed hardcoded generation narrator data; generation references now come from a pipeline table when present or are deterministically derived from embedded source tables.','Removed synthetic memory-fact fallback and empty dash fact cells.','Location footer rows are semantic and only render populated source-derived values.'])

# T2 — responsive shell and container based card modes.
html=append_main_css(html,r'''
.hero::before{background:radial-gradient(circle at 22% 20%,var(--ds-accent-soft),transparent 34%)}
.question-panel::after{display:none}
@media(min-width:921px){
  .hero-art{border-inline-start:1px solid var(--ds-rule)}
  .question-copy{border-inline-end:1px solid var(--ds-rule)}
}
@media(max-width:920px){
  .hero{grid-template-columns:1fr;min-height:auto}
  .hero-copy{padding:clamp(38px,8vw,66px)}
  .hero-art{min-height:330px;border:0}
  .question-panel{grid-template-columns:1fr}
  .question-copy{min-height:300px;border:0}
  .options{padding:0}
  .principles{grid-template-columns:1fr}
  .explore-head{align-items:stretch;flex-direction:column}
  .profile-depth-grid{grid-template-columns:1fr}
}
@media(max-width:359px){
  .header-actions{gap:6px}
  #textSizeToggle,#soundToggle{display:none}
  .compact-header-control{display:block}
  .brand-copy{display:none}
}
@media(min-width:360px){.compact-header-control{display:none}}
.compact-header-control{position:relative}
.compact-header-toggle{width:44px;height:44px;border:1px solid var(--ds-rule);border-radius:50%;background:var(--ds-surface);color:var(--ds-ink);font-size:22px;line-height:1;cursor:pointer}
.compact-header-menu{position:absolute;z-index:40;inset-inline-end:0;top:calc(100% + 8px);min-width:176px;padding:6px;border:1px solid var(--ds-rule-strong);border-radius:8px;background:var(--ds-raised);box-shadow:0 16px 45px var(--ds-shadow)}
.compact-header-menu[hidden]{display:none}
.compact-header-menu button{width:100%;min-height:44px;padding:8px 11px;border:0;border-bottom:1px solid var(--ds-rule);background:transparent;color:var(--ds-ink);text-align:start;cursor:pointer}
.compact-header-menu button:last-child{border-bottom:0}
''','T02 responsive shell')

# change card media queries to container queries and stack at 900 px.
start=html.find('const NARRATOR_CARD_COMPONENT_CSS=String.raw`')
end=html.find('`;',start)
segment=html[start:end]
segment=segment.replace('@media(max-width:760px)','@container (max-width:900px)').replace('@media(max-width:390px)','@container (max-width:390px)')
html=html[:start]+segment+html[end:]
html=append_component_css(html,r'''
:host{display:block;width:100%}
.nc-stage{container-type:inline-size;container-name:narrator-card}
@container narrator-card (max-width:900px){.nc-card{max-width:560px}}
''','T02 card container modes')

# Insert compact header menu inside header actions.
needle='</button></div>\n    </div>\n  </header>'
compact='''</button><div class="compact-header-control"><button class="compact-header-toggle" id="compactHeaderToggle" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="إعدادات إضافية">⋯</button><div class="compact-header-menu" id="compactHeaderMenu" hidden><button type="button" id="compactReadingAction">حجم النص</button><button type="button" id="compactSoundAction">الصوت</button></div></div></div>\n    </div>\n  </header>'''
if needle not in html: raise ValueError('header action needle missing')
html=html.replace(needle,compact,1)
compact_script=r'''<script>
(()=>{
  const toggle=document.getElementById('compactHeaderToggle');
  const menu=document.getElementById('compactHeaderMenu');
  if(!toggle||!menu)return;
  const close=()=>{menu.hidden=true;toggle.setAttribute('aria-expanded','false')};
  toggle.addEventListener('click',event=>{event.stopPropagation();const next=!menu.hidden;menu.hidden=!next;toggle.setAttribute('aria-expanded',String(next))});
  document.getElementById('compactReadingAction')?.addEventListener('click',()=>{document.getElementById('textSizeToggle')?.click();close()});
  document.getElementById('compactSoundAction')?.addEventListener('click',()=>{document.getElementById('soundToggle')?.click();close()});
  document.addEventListener('click',event=>{if(!event.target.closest('.compact-header-control'))close()});
})();
</script>'''
html=insert_before_body_close(html,compact_script,'T02 compact header behaviour')
checkpoint(2,'responsive-shell',html,['Moved major page stack breakpoint to 920 px.','Removed fixed 50% seams and tied separation to actual grid children.','Converted narrator card viewport media queries to container queries.','Added narrow-header overflow control while preserving existing functions.'])

# T3 — intrinsic narrator card structure and grade markup.
html=replace_function(html,'gradeMarkup',r'''
function gradeMarkup(data){
  const gradeIndex=grades.findIndex(g=>g.key===data.grade.key);
  const marker=gradeIndex>=0?grades[gradeIndex].position:null;
  const caveat=dedupeClauses(data.grade.caveat);
  const headline=data.grade.label||'';
  return `<section class="nc-grade-panel" aria-label="${language==='ar'?'سلم التقدير':'Reliability scale'}"><div class="nc-grade-scale"><div class="nc-grade-line"></div>${grades.map(g=>`<div class="nc-grade-item" style="left:${g.position}%">${esc(g.label)}</div>`).join('')}${marker===null?(headline?`<div class="nc-grade-unplaced">${esc(headline)}</div>`:''):`<div class="nc-grade-marker" style="left:${marker}%" title="${esc(headline)}"></div>`}</div>${caveat?`<p class="nc-grade-caveat">${esc(caveat)}</p>`:''}</section>`;
}''')

html=replace_function(html,'renderReferenceNarratorCard',r'''
function renderReferenceNarratorCard(host,data,{compare=false}={}){
  if(!host)throw new Error('Host element required');
  let viewGeneration=Number.isFinite(data.tabaqah.number)?data.tabaqah.number:(data.generationReferences?.[0]?.number||1);
  host.innerHTML=`<section class="nc-stage" aria-label="${esc(data.name)}"><div class="nc-card" data-compare="${compare}"><div class="nc-desktop"><div class="nc-top">${metadataMarkup(data)}${identityMarkup(data)}${mapPanelMarkup(data)}${gradeMarkup(data)}</div><div class="nc-lower">${relationsMarkup(data)}<div class="nc-right-stack">${factsMarkup(data)}${timelinePanelMarkup(data,viewGeneration,false)}</div></div></div><div class="nc-mobile">${identityMarkup(data)}${metadataMarkup(data,true)}${gradeMarkup(data)}${mapPanelMarkup(data)}${timelinePanelMarkup(data,viewGeneration,true)}${relationsMarkup(data,true)}${factsMarkup(data)}</div></div></section>`;
  const refreshTimelines=()=>{
    host.querySelectorAll('[data-timeline-mode]').forEach(container=>{container.innerHTML=timelineInnerMarkup(data,viewGeneration,container.dataset.timelineMode==='mobile')});
    bindTimeline();
  };
  const setGeneration=number=>{
    const available=(data.generationReferences||[]).map(item=>item.number);
    if(!available.length)return;
    const requested=Number(number);
    viewGeneration=available.reduce((best,current)=>Math.abs(current-requested)<Math.abs(best-requested)?current:best,available[0]);
    refreshTimelines();
  };
  const bindTimeline=()=>{
    host.querySelectorAll('.nc-generation-card[data-generation]').forEach(button=>button.addEventListener('click',()=>setGeneration(Number(button.dataset.generation))));
    host.querySelectorAll('.nc-timeline-visual').forEach(timeline=>{
      timeline.addEventListener('keydown',event=>{
        const rtl=getComputedStyle(timeline).direction==='rtl';
        if(event.key==='ArrowLeft'){event.preventDefault();setGeneration(viewGeneration+(rtl?1:-1))}
        if(event.key==='ArrowRight'){event.preventDefault();setGeneration(viewGeneration+(rtl?-1:1))}
      });
      let startX=null;
      timeline.addEventListener('pointerdown',event=>{startX=event.clientX;timeline.setPointerCapture?.(event.pointerId)});
      timeline.addEventListener('pointerup',event=>{if(startX===null)return;const delta=event.clientX-startX;startX=null;if(Math.abs(delta)>42)setGeneration(viewGeneration+(delta<0?1:-1))});
    });
  };
  bindTimeline();
  return()=>{};
}''')

html=append_component_css(html,r'''
.nc-card{min-height:0;padding:34px 36px}
.nc-top{height:auto;display:grid;grid-template-columns:minmax(210px,1.05fr) minmax(300px,1.55fr) minmax(300px,1.45fr);grid-template-areas:"meta identity map" "grade grade map";gap:14px;align-items:stretch}
.nc-meta-panel{position:relative;left:auto;top:auto;width:auto;height:auto;min-height:154px;grid-area:meta;padding:8px 14px;grid-template-rows:repeat(auto-fit,minmax(42px,1fr));overflow:visible}
.nc-meta-copy{max-height:none;overflow:visible;line-height:1.55}
.nc-identity{position:relative;left:auto;top:auto;width:auto;height:auto;min-height:154px;grid-area:identity;padding:12px 14px;justify-content:center}
.nc-profile-link{max-height:none;overflow:visible;font-size:clamp(calc(20px + var(--nc-reading-step,0px)),2.2cqw,26px);line-height:1.55;text-wrap:balance}
.nc-kunya{max-height:none;overflow:visible;font-size:calc(15px + var(--nc-reading-step,0px));line-height:1.65;text-wrap:balance}
.nc-map-panel{position:relative;right:auto;top:auto;width:auto;height:auto;min-height:280px;grid-area:map}
.nc-grade-panel{position:relative;left:auto;top:auto;width:auto;height:auto;min-height:112px;grid-area:grade;padding:0 12px 10px;border:1px solid var(--nc-rule);border-radius:14px;background:var(--nc-panel);overflow:visible;direction:ltr}
.nc-grade-scale{position:relative;height:82px}
.nc-grade-line{top:42px}
.nc-grade-item{top:33px}
.nc-grade-marker{top:1px}
.nc-grade-unplaced{top:8px}
.nc-grade-caveat{position:relative;left:auto;top:auto;transform:none;width:100%;max-height:none;margin:0;padding:5px 8px 0;overflow:visible;font-size:calc(11px + var(--nc-reading-step,0px));line-height:1.55;text-align:center;direction:rtl}
.nc-lower{height:auto;min-height:355px;display:grid;grid-template-columns:minmax(245px,28.3%) minmax(0,1fr);gap:19px;align-items:stretch}
.nc-relations{height:auto;min-height:355px;padding:14px 17px}
.nc-rel-card{height:auto;min-height:58px;padding:7px 14px;overflow:visible}
.nc-rel-role{max-height:none;overflow:visible;font-size:calc(10px + var(--nc-reading-step,0px));line-height:1.35}
.nc-rel-name{max-height:none;overflow:visible;font-size:calc(15px + var(--nc-reading-step,0px));line-height:1.5;overflow-wrap:anywhere}
.nc-rel-card--narrator{height:auto;min-height:48px}
.nc-rel-card--narrator .nc-rel-name{font-size:calc(14px + var(--nc-reading-step,0px))}
.nc-right-stack{height:auto;min-width:0;display:grid;grid-template-rows:auto minmax(0,1fr);gap:15px}
.nc-facts{height:auto;min-height:0;padding:12px 16px 16px;display:grid;grid-template-columns:1fr;grid-template-rows:auto auto auto;gap:12px;overflow:visible}
.nc-facts-title{height:auto;min-height:30px}
.nc-fact-cell{min-width:0;height:auto;min-height:62px;padding:12px 10px 9px;overflow:visible}
.nc-fact-label{max-height:none;overflow:visible;font-size:calc(9px + var(--nc-reading-step,0px));line-height:1.4}
.nc-fact-text{max-height:none;overflow:visible;font-size:calc(11px + var(--nc-reading-step,0px));line-height:1.55;overflow-wrap:anywhere}
.nc-fact-cell--memory{min-height:68px}
@container narrator-card (max-width:900px){
  .nc-card{max-width:560px;padding:20px 18px 22px}
  .nc-mobile{gap:13px}
  .nc-mobile .nc-identity{padding:2px 5px 5px}
  .nc-mobile .nc-profile-link{max-height:none;overflow:visible;font-size:calc(21px + var(--nc-reading-step,0px));line-height:1.6}
  .nc-mobile .nc-kunya{max-height:none;overflow:visible;font-size:calc(14px + var(--nc-reading-step,0px));line-height:1.65}
  .nc-mobile-meta-card{height:auto;min-height:56px;overflow:visible}
  .nc-mobile-meta-label{height:auto;overflow:visible}
  .nc-mobile-meta-value{max-height:none;overflow:visible;font-size:calc(12px + var(--nc-reading-step,0px));line-height:1.5}
  .nc-mobile .nc-grade-panel{height:auto;min-height:102px;padding-bottom:8px}
  .nc-mobile .nc-grade-scale{height:74px}
  .nc-mobile .nc-grade-caveat{display:block;font-size:calc(10px + var(--nc-reading-step,0px));padding-top:4px}
  .nc-mobile .nc-map-panel{height:auto;min-height:210px}
  .nc-mobile .nc-map{min-height:168px}
  .nc-mobile .nc-relations{height:auto;min-height:232px}
  .nc-mobile .nc-rel-card{height:auto;min-height:46px}
  .nc-mobile .nc-rel-card--narrator{height:auto;min-height:42px}
  .nc-mobile .nc-rel-role{font-size:calc(9px + var(--nc-reading-step,0px))}
  .nc-mobile .nc-rel-name{font-size:calc(13px + var(--nc-reading-step,0px));line-height:1.45}
  .nc-mobile .nc-rel-card--narrator .nc-rel-name{font-size:calc(12px + var(--nc-reading-step,0px))}
  .nc-mobile .nc-facts{min-height:0;display:grid;grid-template-columns:1fr;grid-template-rows:auto;gap:10px;padding:11px 14px 14px}
  .nc-mobile .nc-facts-title,.nc-mobile .nc-fact-cell,.nc-mobile .nc-fact-cell--memory,.nc-mobile .nc-fact-cell:not(.nc-fact-cell--memory){grid-column:auto;grid-row:auto}
  .nc-mobile .nc-supporting-facts{grid-template-columns:repeat(var(--supporting-count,1),minmax(0,1fr));gap:8px}
  .nc-mobile .nc-fact-label{font-size:calc(9px + var(--nc-reading-step,0px))}
  .nc-mobile .nc-fact-text{font-size:calc(11px + var(--nc-reading-step,0px));line-height:1.55}
}
@container narrator-card (max-width:420px){
  .nc-mobile-meta{grid-template-columns:1fr}
  .nc-mobile .nc-supporting-facts{grid-template-columns:1fr}
  .nc-mobile .nc-profile-link{font-size:calc(19px + var(--nc-reading-step,0px))}
}
''','T03 intrinsic narrator structure')
checkpoint(3,'narrator-intrinsic',html,['Removed all shrink-to-7px behaviour from narrator content.','Rebuilt narrator card around intrinsic grid/flex sizing while retaining the approved composition.','Grade caveat, relationships, facts and metadata now grow to fit source text.'])

# T4 — timeline reconstruction.
html=replace_function(html,'timelineInnerMarkup',r'''
function timelineInnerMarkup(data,viewNumber,mobile=false){
  const references=(data.generationReferences||[]).filter(item=>item?.range?.every(Number.isFinite));
  const visible=visibleGenerationContext(references,viewNumber);
  const scale=data.timeline.scaleMax||220;
  const deathCandidates=(data.timeline.death?.candidates||[]).filter(Number.isFinite);
  const deathPoint=deathCandidates.length?(Math.min(...deathCandidates)+Math.max(...deathCandidates))/2:null;
  const deathPosition=deathPoint===null?null:Math.max(2,Math.min(98,deathPoint/scale*100));
  const tickStep=mobile?50:50;
  const ticks=[];for(let year=0;year<=scale;year+=tickStep)ticks.push(year);
  if(ticks.at(-1)!==scale&&scale-ticks.at(-1)>=tickStep*.72)ticks.push(scale);
  const columns=visible.map(item=>item.number===viewNumber?'1.35fr':'1fr').join(' ');
  return `<div class="nc-timeline-visual" tabindex="0" aria-label="${language==='ar'?'التنقل بين طبقات الرواة':'Navigate narrator generations'}"><div class="nc-death-track">${deathPosition===null?'':`<span class="nc-death-pill" style="left:${deathPosition}%">${esc(ar(data.death.label))}</span><span class="nc-death-connector" style="left:${deathPosition}%"></span><span class="nc-death-dot" style="left:${deathPosition}%"></span>`}</div><div class="nc-axis-track">${ticks.map(year=>{const position=year/scale*100;const labelPosition=year===0?1.5:year===scale?98.5:position;return `<span class="nc-axis-label" style="left:${labelPosition}%">${esc(ar(year))}</span><span class="nc-axis-tick" style="left:${position}%"></span>`}).join('')}<div class="nc-axis"></div></div><div class="nc-range-track">${visible.map((item,index)=>{const left=Math.max(0,item.range[0]/scale*100),right=Math.min(100,item.range[1]/scale*100);return `<span class="nc-range-band" style="left:${left}%;width:${Math.max(2,right-left)}%;--range-row:${index};background:${generationAccent(item.number,viewNumber)}"></span>`}).join('')}</div><div class="nc-generation-cards" style="grid-template-columns:${columns}">${visible.map(item=>{const active=item.number===viewNumber;const narratorGeneration=item.number===data.tabaqah.number;const figures=item.names.slice(0,active?5:3);const chevron=item.number<viewNumber?'<span class="nc-generation-chevron is-left">‹</span>':item.number>viewNumber?'<span class="nc-generation-chevron is-right">›</span>':'';return `<button class="nc-generation-card${active?' is-active':''}" type="button" data-generation="${item.number}" aria-pressed="${active}" style="--gen-accent:${generationAccent(item.number,viewNumber)}"><span class="nc-generation-badge">${ar(item.number)}</span>${chevron}<span class="nc-generation-name">${esc(item.label)}</span>${narratorGeneration?`<span class="nc-generation-tag">${language==='ar'?'طبقته':'Narrator generation'}</span>`:''}<span class="nc-generation-range">${esc(ar(`${item.range[0]}–${item.range[1]} هـ`))}</span>${figures.length?`<span class="nc-generation-figures">${esc(figures.join(' · '))}</span>`:''}</button>`}).join('')}</div></div>`;
}''')

html=append_component_css(html,r'''
.nc-timeline-card{height:auto;min-height:226px;padding:10px 16px 13px;overflow:visible}
.nc-timeline-panel-content{height:auto;min-height:178px}
.nc-timeline-visual{position:relative;height:auto;min-height:178px;display:grid;grid-template-rows:34px 34px 35px minmax(124px,auto);gap:0;direction:ltr}
.nc-death-track,.nc-axis-track,.nc-range-track{position:relative;min-width:0}
.nc-death-pill{top:1px;height:25px;min-width:82px;padding:2px 9px;font-size:10px;line-height:1.35;white-space:nowrap}
.nc-death-connector{top:25px;height:20px}
.nc-death-dot{top:42px}
.nc-axis{top:18px}
.nc-axis-tick{top:14px}
.nc-axis-label{top:0;font-size:9px}
.nc-range-band{top:calc(4px + (var(--range-row) * 9px));height:6px;border-radius:999px}
.nc-generation-cards{position:relative;left:auto;right:auto;top:auto;bottom:auto;height:auto;min-height:124px;display:grid;gap:8px;align-items:stretch}
.nc-generation-card{position:relative;height:auto;min-height:76px;padding:15px 8px 8px;display:grid;grid-template-rows:auto auto auto 1fr;align-content:start;gap:3px;overflow:visible}
.nc-generation-name{height:auto;min-height:20px;display:flex;align-items:center;justify-content:center;font-size:10.5px;line-height:1.35;overflow:visible;text-wrap:balance}
.nc-generation-tag{position:relative;right:auto;top:auto;justify-self:center;width:max-content;max-width:100%;padding:2px 6px;font-size:7.5px;line-height:1.3}
.nc-generation-range{height:auto;min-height:13px;display:block;font-size:8.5px;line-height:1.4;overflow:visible}
.nc-generation-figures{height:auto;min-height:0;display:block;font-size:8.5px;line-height:1.45;overflow:visible;overflow-wrap:anywhere}
.nc-generation-card.is-active .nc-generation-figures{font-size:9.2px}
.nc-generation-badge{z-index:4}
@container narrator-card (max-width:900px){
  .nc-mobile .nc-timeline-card{height:auto;min-height:286px;padding:10px 12px 12px}
  .nc-mobile .nc-timeline-panel-content{height:auto;min-height:235px}
  .nc-mobile .nc-timeline-visual{height:auto;min-height:235px;grid-template-rows:34px 32px 34px minmax(130px,auto)}
  .nc-mobile .nc-death-pill{top:0;height:25px;min-width:78px;font-size:9.5px}
  .nc-mobile .nc-death-connector{top:24px;height:18px}
  .nc-mobile .nc-death-dot{top:39px}
  .nc-mobile .nc-axis{top:17px}
  .nc-mobile .nc-axis-tick{top:13px}
  .nc-mobile .nc-axis-label{top:0;font-size:8.5px}
  .nc-mobile .nc-range-band{top:calc(4px + (var(--range-row) * 9px))}
  .nc-mobile .nc-generation-cards{top:auto;height:auto;min-height:130px;gap:6px}
  .nc-mobile .nc-generation-card{height:auto;min-height:130px;padding:15px 5px 7px;grid-template-rows:auto auto auto 1fr;gap:3px}
  .nc-mobile .nc-generation-name{height:auto;min-height:28px;font-size:9.5px;line-height:1.4}
  .nc-mobile .nc-generation-tag{right:auto;top:auto;font-size:6.8px}
  .nc-mobile .nc-generation-range{height:auto;font-size:8px}
  .nc-mobile .nc-generation-figures{height:auto;font-size:8px;line-height:1.4}
  .nc-mobile .nc-generation-card.is-active .nc-generation-figures{font-size:8.6px}
}
@container narrator-card (max-width:390px){
  .nc-mobile .nc-generation-name{font-size:8.8px}
  .nc-mobile .nc-generation-figures{font-size:7.6px}
  .nc-mobile .nc-generation-card.is-active .nc-generation-figures{font-size:8px}
}
''','T04 timeline tracks')
checkpoint(4,'timeline-rebuild',html,['Reconstructed the timeline into explicit death, axis, range and generation-card tracks.','Removed active tag/title overlap and reduced terminal axis label density on narrow cards.','Retained three visible generations and source-derived hidden states with RTL-aware keyboard navigation.'])

# T5 — geography reliability, safe projection and text-first provisional mode.
html=replace_function(html,'projectedMapMarkup',r'''
function projectedMapMarkup(geography){
  const map=geography.mapData;
  const finitePoint=point=>Array.isArray(point)&&point.length>=2&&Number.isFinite(Number(point[0]))&&Number.isFinite(Number(point[1]));
  const clampLatitude=value=>Math.max(-85,Math.min(85,Number(value)));
  const locations=(geography.locations||[]).filter(item=>finitePoint(item.coordinates)).map(item=>({...item,coordinates:[Number(item.coordinates[0]),clampLatitude(item.coordinates[1])]}));
  if(!map||!locations.length)return'';
  const W=600,H=400,rad=d=>d*Math.PI/180,phi1=rad(20),phi2=rad(40),lambda0=rad(44),phi0=rad(28);
  const n=Math.log(Math.cos(phi1)/Math.cos(phi2))/Math.log(Math.tan(Math.PI/4+phi2/2)/Math.tan(Math.PI/4+phi1/2));
  const F=Math.cos(phi1)*Math.pow(Math.tan(Math.PI/4+phi1/2),n)/n;
  const rho0=F/Math.pow(Math.tan(Math.PI/4+phi0/2),n);
  const raw=point=>{if(!finitePoint(point))return null;const lon=Number(point[0]),lat=clampLatitude(point[1]),phi=rad(lat),lambda=rad(lon),tangent=Math.tan(Math.PI/4+phi/2);if(!Number.isFinite(tangent)||tangent<=0)return null;const rho=F/Math.pow(tangent,n);const projected=[rho*Math.sin(n*(lambda-lambda0)),rho0-rho*Math.cos(n*(lambda-lambda0))];return projected.every(Number.isFinite)?projected:null};
  const lons=locations.map(p=>p.coordinates[0]),lats=locations.map(p=>p.coordinates[1]);
  const rawLon=Math.max(...lons)-Math.min(...lons),rawLat=Math.max(...lats)-Math.min(...lats),lonSpan=Math.max(18,rawLon*1.45),latSpan=Math.max(12,rawLat*1.55),centerLon=(Math.min(...lons)+Math.max(...lons))/2,centerLat=(Math.min(...lats)+Math.max(...lats))/2;
  const bounds={west:centerLon-lonSpan/2,east:centerLon+lonSpan/2,south:clampLatitude(centerLat-latSpan/2),north:clampLatitude(centerLat+latSpan/2)};
  const samples=[];for(let lon=bounds.west;lon<=bounds.east;lon+=1)for(const lat of[bounds.south,bounds.north]){const point=raw([lon,lat]);if(point)samples.push(point)}for(let lat=bounds.south;lat<=bounds.north;lat+=1)for(const lon of[bounds.west,bounds.east]){const point=raw([lon,lat]);if(point)samples.push(point)}
  if(samples.length<2)return'';
  const xs=samples.map(p=>p[0]),ys=samples.map(p=>p[1]);
  const extent={minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
  const dx=extent.maxX-extent.minX,dy=extent.maxY-extent.minY;if(!Number.isFinite(dx)||!Number.isFinite(dy)||dx<=0||dy<=0)return'';
  const scale=Math.min((W-28)/dx,(H-24)/dy);if(!Number.isFinite(scale)||scale<=0)return'';
  const project=point=>{const projected=raw(point);if(!projected)return null;const result=[14+(projected[0]-extent.minX)*scale,12+(extent.maxY-projected[1])*scale];return result.every(Number.isFinite)?result:null};
  const ring=points=>{if(!Array.isArray(points)||points.length<3)return'';const projected=points.map(project).filter(Boolean);if(projected.length<3)return'';const path=projected.map((point,index)=>`${index?'L':'M'}${point.map(value=>value.toFixed(1)).join(' ')}`).join('')+'Z';return /(?:NaN|Infinity|undefined)/.test(path)?'':path};
  const geometryPath=geometry=>{if(!geometry)return'';if(geometry.type==='Polygon')return geometry.coordinates.map(ring).filter(Boolean).join('');if(geometry.type==='MultiPolygon')return geometry.coordinates.flatMap(polygon=>polygon.map(ring)).filter(Boolean).join('');return''};
  const inView=point=>finitePoint(point)&&Number(point[0])>=bounds.west&&Number(point[0])<=bounds.east&&clampLatitude(point[1])>=bounds.south&&clampLatitude(point[1])<=bounds.north;
  const selectedIds=new Set(locations.map(p=>p.placeId)),roleColor={residence_or_association:'#1f5a4b',journey_association:'#315f91',death:'#80647a'};
  const context=(map.places||[]).filter(p=>!selectedIds.has(p.id)&&inView(p.coordinates)&&project(p.coordinates)).sort((a,b)=>Math.hypot(a.coordinates[0]-centerLon,a.coordinates[1]-centerLat)-Math.hypot(b.coordinates[0]-centerLon,b.coordinates[1]-centerLat)).slice(0,9);
  const occupied=[];
  const label=(place,selected)=>{const point=project(place.coordinates);if(!point)return'';const[x,y]=point,font=selected?19:13,w=Math.max(28,String(place.label||place.nameAr).length*font*.7),h=font+5,candidates=[[12,-h/2],[-w-12,-h/2],[8,-h-9],[-w-8,-h-9],[8,8],[-w-8,8]];const choice=candidates.find(([dx,dy])=>{const box={l:x+dx,r:x+dx+w,t:y+dy,b:y+dy+h};return box.l>4&&box.r<W-4&&box.t>4&&box.b<H-4&&!occupied.some(other=>box.l<other.r&&box.r>other.l&&box.t<other.b&&box.b>other.t)});if(!choice)return'';const[dx,dy]=choice,box={l:x+dx,r:x+dx+w,t:y+dy,b:y+dy+h};occupied.push(box);return `<text class="${selected?'nc-map-city-selected':'nc-map-city'}" x="${dx<0?box.r:box.l}" y="${box.t+font}" text-anchor="${dx<0?'end':'start'}">${esc(place.label||place.nameAr)}</text>`};
  for(const location of locations){const point=project(location.coordinates);if(point){const[x,y]=point;occupied.push({l:x-13,r:x+13,t:y-31,b:y+5})}}
  const selectedLabels=locations.map(place=>label(place,true)).join(''),contextLabels=context.map(place=>label(place,false)).join('');
  const countries=(map.basemap?.features||[]).map(feature=>geometryPath(feature.geometry)).filter(Boolean).map(d=>`<path class="nc-map-land" d="${d}"/>`).join('');
  const regions=(map.regionAnchors||[]).filter(region=>inView(region.coordinates)).slice(0,4).map(region=>{const point=project(region.coordinates);return point?`<text class="nc-map-region" x="${point[0]}" y="${point[1]}">${esc(region.nameAr)}</text>`:''}).join('');
  const dots=context.map(place=>{const point=project(place.coordinates);return point?`<circle class="nc-map-context-dot" cx="${point[0]}" cy="${point[1]}" r="2.5"/>`:''}).join('');
  const pins=locations.map(place=>{const point=project(place.coordinates);if(!point)return'';const role=place.roles[0],color=roleColor[role]||'#1f5a4b';return `<g class="nc-map-selected-pin" transform="translate(${point[0]} ${point[1]})"><title>${esc(`${place.roleLabel}: ${place.label}`)}</title><path fill="${color}" d="M0 3C-2-3-11-11-11-21A11 11 0 1 1 11-21C11-11 2-3 0 3Z"/><circle cy="-21" r="3.5"/></g>`}).join('');
  return `<svg class="nc-map-projected" viewBox="0 0 ${W} ${H}" role="img" aria-label="${language==='ar'?'خريطة المواقع المرتبطة بالراوي':'Map of narrator locations'}"><style>.nc-map-projected{display:block;width:100%;height:100%;background:#b8cdd0}.nc-map-land{fill:#e8ddc5;stroke:none}.nc-map-context-dot{fill:#4f5551;opacity:.48;stroke:#f7f2e7;stroke-width:1}.nc-map-city,.nc-map-city-selected,.nc-map-region{direction:rtl;unicode-bidi:plaintext;font-family:'SF Arabic','Segoe UI',Tahoma,Arial,sans-serif}.nc-map-city{fill:#3f4541;opacity:.56;font-size:13px;font-weight:500}.nc-map-city-selected{fill:#174f42;font-size:19px;font-weight:800;paint-order:stroke;stroke:#fffdfa;stroke-width:2px}.nc-map-region{fill:#776f61;opacity:.34;font-size:15px;font-weight:650;text-anchor:middle}.nc-map-selected-pin{stroke:#fffdfa;stroke-width:3;paint-order:stroke;filter:drop-shadow(0 2px 2px rgba(23,61,50,.3))}.nc-map-selected-pin circle{fill:#fffdfa;stroke:none}</style><g>${countries}</g><g>${regions}${dots}${contextLabels}${selectedLabels}</g><g>${pins}</g></svg>`;
}''')

html=replace_function(html,'renderProfileLocationMap',r'''
function renderProfileLocationMap(location){
  if(location?.detail?.mapGeometryStatus==='provisional_private_preview')return'';
  const points=location.detail.matchedPlaceIds.map(placeId=>placeMap.get(placeId)).filter(place=>place?.geometry?.coordinates?.length===2&&place.geometry.coordinates.every(Number.isFinite)).slice(0,8);
  if(!points.length)return'';
  const markers=points.map((place,index)=>{const [longitude,latitude]=place.geometry.coordinates;const x=Math.max(18,Math.min(302,18+(longitude-10)/75*284));const y=Math.max(18,Math.min(150,150-(latitude-5)/45*132));if(!Number.isFinite(x)||!Number.isFinite(y))return'';return `<g class="location-map-marker" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><title>${escapeHtml(place.nameAr)}</title><circle r="10"></circle><text text-anchor="middle" dominant-baseline="central">${formatNumber(index+1)}</text></g>`}).join('');
  return `<div class="location-map" role="img" aria-label="${escapeHtml(t('mapAssociations'))}"><svg viewBox="0 0 320 168" aria-hidden="true"><path class="location-map-grid" d="M18 18H302M18 62H302M18 106H302M18 150H302M18 18V150M89 18V150M160 18V150M231 18V150M302 18V150"></path>${markers}</svg><div class="location-map-legend">${points.map((place,index)=>`<span><b>${formatNumber(index+1)}</b>${escapeHtml(place.nameAr)}</span>`).join('')}</div><p>${escapeHtml(t('mapNotRoute'))}</p></div>`;
}''')

html=replace_function(html,'renderProfileLocations',r'''
function renderProfileLocations(profileId){
  const location=locationMap.get(profileId);if(!location||!location.detail.assertionIds.length)return'';
  const assertions=location.detail.assertionIds.map(id=>locationAssertionMap.get(id)).filter(Boolean);
  const groups=[['residence_or_association','residenceAssociation'],['death','deathPlace'],['journey_association','journeyAssociations']];
  const rendered=groups.map(([role,labelKey])=>{const rows=assertions.filter(row=>row.role===role);if(!rows.length)return'';const placeNames=[...new Set(rows.map(row=>row.placeId?placeMap.get(row.placeId)?.nameAr:'').filter(Boolean))];const sourceValues=[...new Set(rows.map(row=>row.rawSourceValue).filter(Boolean))];const needsReview=rows.some(row=>row.matchStatus!=='resolved'||row.certainty!=='reported');return `<article class="location-group"><div class="location-group-head"><strong>${escapeHtml(t(labelKey))}</strong>${needsReview?`<span class="location-review">${escapeHtml(t('locationUnresolved'))}</span>`:''}</div>${placeNames.length?`<div class="location-chips">${placeNames.map(name=>`<span>${escapeHtml(name)}</span>`).join('')}</div>`:''}${sourceValues.map(value=>`<p lang="ar" dir="rtl">${escapeHtml(value)}</p>`).join('')}</article>`}).join('');
  const journeyNote=assertions.some(row=>row.role==='journey_association')?`<p class="location-note">${escapeHtml(t('journeyOrderNote'))}</p>`:'';
  return `${profileDepthHeading('locations')}${renderProfileLocationMap(location)}<div class="location-groups">${rendered}</div>${journeyNote}`;
}''')
checkpoint(5,'geography-reliability',html,['Clamped and validated all projected coordinates and SVG path geometry.','Provisional map geometry now falls back to source-derived text locations.','Profile maps are omitted when their pipeline status is provisional.'])

# T6 — typography, scaling, localisation and focus.
html=insert_before_function(html,'route',r'''
function focusProgrammatically(target){
  if(!target)return;
  target.classList.add('programmatic-focus-target');
  if(!target.hasAttribute('tabindex'))target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
  target.addEventListener('blur',()=>target.classList.remove('programmatic-focus-target'),{once:true});
}
''')
html=replace_function(html,'route',r'''
function route(name,push=true){
  if(!views.includes(name))name='home';
  const invalidSessionRoute=(name==='quiz'&&!state.questions.length)||(name==='result'&&(!state.questions.length||!state.duration));
  if(invalidSessionRoute){name='home';history.replaceState(null,'','#home')}
  views.forEach(view=>document.getElementById(view+'View').classList.toggle('hidden',view!==name));
  document.querySelectorAll('[data-route]').forEach(element=>{const active=element.dataset.route===name;element.classList.toggle('active',active);if(active)element.setAttribute('aria-current','page');else element.removeAttribute('aria-current')});
  document.querySelector('.mobile-nav').classList.toggle('hidden',name==='quiz'||name==='result');
  if(push&&location.hash!=='#'+name)history.pushState(null,'','#'+name);
  window.scrollTo({top:0,behavior:'smooth'});
  if(name!=='quiz'&&name!=='result')setTimeout(()=>{const view=document.getElementById(name+'View');const heading=view.querySelector('h1,h2');focusProgrammatically(heading||view)},100);
}''')

# Replace explicit programmatic focus calls without altering actual keyboard focus behaviour.
html=html.replace("setTimeout(()=>questionText.focus({preventScroll:true}),80);","setTimeout(()=>focusProgrammatically(questionText),80);")
html=html.replace("setTimeout(()=>panel.focus({preventScroll:true}),80);","setTimeout(()=>focusProgrammatically(panel),80);")
html=html.replace("setTimeout(()=>document.getElementById('resultTitle').focus({preventScroll:true}),120);","setTimeout(()=>focusProgrammatically(document.getElementById('resultTitle')),120);")

# Open profile: source display is updated in T7, but focus is corrected here.
old="document.getElementById('profileDialog').showModal();}"
new="window.__madarijProfileTrigger=document.activeElement;const dialog=document.getElementById('profileDialog');dialog.showModal();setTimeout(()=>focusProgrammatically(document.getElementById('dialogName')),40);}" 
# replace only within openProfile function.
a,b=scan_function(html,'openProfile'); segment=html[a:b]
if old not in segment: raise ValueError('openProfile end not found')
segment=segment.replace(old,new)
html=html[:a]+segment+html[b:]

html=append_main_css(html,r'''
.programmatic-focus-target:focus,.programmatic-focus-target:focus-visible{outline:none!important;box-shadow:none!important}
.method-note code,.source-foot code,.source-foot bdi{overflow-wrap:anywhere;word-break:break-word;unicode-bidi:isolate}
html[lang="en"] .hero h1{font-family:var(--sans);font-size:clamp(54px,6.3vw,88px);font-weight:720;line-height:.98;letter-spacing:-.045em;max-width:10ch;text-wrap:balance}
html[lang="en"] .hero-copy{min-width:0}
@media(max-width:920px){html[lang="en"] .hero h1{font-size:clamp(48px,11vw,72px);max-width:12ch}}
@media(max-width:560px){html[lang="en"] .hero h1{font-size:clamp(41px,14vw,62px);max-width:10ch}}
''','T06 type and focus contract')
html=append_component_css(html,r'''
:host{--nc-reading-step:var(--reading-step,0px);font-family:"SF Arabic","Segoe UI",Tahoma,Arial,sans-serif}
.nc-section-title,.nc-facts-title,.nc-timeline-title{font-size:calc(15.5px + var(--nc-reading-step))}
.nc-meta-row{font-size:calc(15px + var(--nc-reading-step))}
.nc-map-footer-item{font-size:calc(11.5px + var(--nc-reading-step))}
.nc-geography-text bdi{font-size:calc(13px + var(--nc-reading-step))}
.nc-grade-item{font-size:calc(13px + (var(--nc-reading-step) * .55))}
.nc-generation-name{font-size:calc(10.5px + (var(--nc-reading-step) * .7))}
.nc-generation-range,.nc-generation-figures{font-size:calc(8.5px + (var(--nc-reading-step) * .55))}
@container narrator-card (max-width:900px){
  .nc-mobile .nc-timeline-title,.nc-mobile .nc-section-title,.nc-mobile .nc-facts-title{font-size:calc(15px + var(--nc-reading-step))}
  .nc-mobile .nc-generation-name{font-size:calc(9.5px + (var(--nc-reading-step) * .55))}
  .nc-mobile .nc-generation-range,.nc-mobile .nc-generation-figures{font-size:calc(8px + (var(--nc-reading-step) * .45))}
}
''','T06 shadow type scale')
focus_script=r'''<script>
(()=>{
  const dialog=document.getElementById('profileDialog');
  dialog?.addEventListener('close',()=>{const target=window.__madarijProfileTrigger;if(target&&document.contains(target))target.focus({preventScroll:true})});
})();
</script>'''
html=insert_before_body_close(html,focus_script,'T06 dialog focus restoration')
checkpoint(6,'typography-focus',html,['Reading-size custom property now propagates through the Shadow DOM.','English display typography has its own scale.','Programmatic route and modal focus no longer appears as an accidental public outline; keyboard focus remains intact.','Technical text can wrap safely on narrow screens.'])

# T7 — public surfaces: SVG icons, progressive directory, concise provenance.
html=insert_before_function(html,'renderCategories',r'''
function categoryIconSvg(key){
  const common='viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  const paths={
    mixed:'<path d="M4 7h6M14 7h6M7 4v6M17 4v6M4 17h6M14 17h6M7 14v6M17 14v6"/>',
    chain_completion:'<path d="M9.5 14.5 7 17a3.5 3.5 0 0 1-5-5l3-3a3.5 3.5 0 0 1 5 0M14.5 9.5 17 7a3.5 3.5 0 0 1 5 5l-3 3a3.5 3.5 0 0 1-5 0M8.5 15.5l7-7"/>',
    chain_order:'<path d="M5 7h14M15 3l4 4-4 4M19 17H5M9 13l-4 4 4 4"/>',
    chronology_compare:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    famous_identifier:'<path d="M5 18c2-5 4-8 7-12M9 18c2-4 4-7 7-10M6 14c4 0 7 1 11 4"/>',
    teacher:'<path d="M12 20V5M7 10l5-5 5 5"/>',
    student:'<path d="M12 4v15M7 14l5 5 5-5"/>',
    teacher_companion:'<circle cx="12" cy="8" r="3"/><path d="M5 20c1-5 3-7 7-7s6 2 7 7M4 8h3M17 8h3"/>',
    teacher_successor:'<circle cx="9" cy="8" r="3"/><circle cx="16.5" cy="10" r="2.5"/><path d="M3 20c1-5 3-7 6-7 2 0 3.5.6 4.5 2M13 20c.5-3.5 2-5 4.5-5 2 0 3.2 1.3 3.5 5"/>',
    death:'<path d="M7 4h10M9 4v4l3 4 3-4V4M9 20v-4l3-4 3 4v4M7 20h10"/>',
    tabaqa:'<path d="m12 3 8 4-8 4-8-4 8-4ZM4 12l8 4 8-4M4 17l8 4 8-4"/>',
    grade:'<path d="M4 18h16M6 15l3-4 3 2 5-7M17 6h3v3"/>',
    student_companion:'<circle cx="12" cy="8" r="3"/><path d="M5 20c1-5 3-7 7-7s6 2 7 7"/>'
  };
  return `<svg ${common}>${paths[key]||paths.mixed}</svg>`;
}
''')

html=replace_function(html,'renderCategories',r'''
function renderCategories(){
  const order=['mixed','chain_completion','chain_order','teacher','student','teacher_companion','teacher_successor','chronology_compare','death','tabaqa','grade','famous_identifier'];
  document.getElementById('categoryGrid').innerHTML=order.filter(key=>key==='mixed'||DATA.categoryCounts[key]).map(key=>{const meta=CATEGORY_META[key];const count=key==='mixed'?DATA.questions.length:(DATA.categoryCounts[key]||0);return `<button class="category-card ${meta.featured?'featured':''}" data-category="${key}"><span class="category-top"><span class="category-icon">${categoryIconSvg(key)}</span><span class="category-count">${formatNumber(count)} ${t('questionUnit')}</span></span><h3>${localized(meta.label)}</h3><p>${localized(meta.description)}</p></button>`}).join('');
  document.querySelectorAll('[data-category]').forEach(element=>element.addEventListener('click',()=>startQuiz('focus',element.dataset.category)));
}''')

startup_line="syncTheme();applyStaticLanguage();renderCategories();renderProgress();renderDirectory('');syncSound();syncReadingSize();route(location.hash.replace('#','')||'home',false);"
html=html.replace(startup_line,"let directoryVisibleCount=24;\n    let directoryLastQuery='';\n\n    "+startup_line,1)
html=replace_function(html,'renderDirectory',r'''
function renderDirectory(query){
  const normalizedQuery=String(query||'');
  const needle=normalize(normalizedQuery);
  if(normalizedQuery!==directoryLastQuery){directoryVisibleCount=24;directoryLastQuery=normalizedQuery}
  const filtered=DATA.profiles.filter(profile=>!needle||normalize([profile.name,profile.kunya,profile.nasab].join(' ')).includes(needle));
  const visible=filtered.slice(0,directoryVisibleCount);
  document.getElementById('directoryCount').textContent=formatNumber(filtered.length)+' '+t('narratorUnit');
  const cards=visible.map(profile=>`<button class="profile-card" data-profile="${profile.id}"><h3 dir="auto">${escapeHtml(profile.name)}</h3><p dir="auto">${escapeHtml(profile.nasab||profile.kunya||t('recordFallback'))}</p><div class="tags">${[profile.tabaqa,profile.death,profile.kunya].filter(Boolean).slice(0,3).map(value=>`<span class="tag" dir="auto">${escapeHtml(value)}</span>`).join('')}</div></button>`).join('');
  const more=visible.length<filtered.length?`<button class="directory-more" id="directoryMore" type="button">${language==='ar'?`عرض ${formatNumber(Math.min(24,filtered.length-visible.length))} راوياً إضافياً`:`Show ${formatNumber(Math.min(24,filtered.length-visible.length))} more narrators`}</button>`:'';
  document.getElementById('profileGrid').innerHTML=cards||`<p>${t('noResults')}</p>`;
  const grid=document.getElementById('profileGrid');
  if(more)grid.insertAdjacentHTML('afterend',more);
  document.getElementById('directoryMore')?.addEventListener('click',()=>{directoryVisibleCount+=24;document.getElementById('directoryMore')?.remove();renderDirectory(directoryLastQuery)});
  document.querySelectorAll('[data-profile]').forEach(element=>element.addEventListener('click',()=>openProfile(Number(element.dataset.profile))));
}''')

# Ensure repeated renderDirectory calls remove previous load-more button.
html=html.replace("function renderDirectory(query){\n  const normalizedQuery", "function renderDirectory(query){\n  document.getElementById('directoryMore')?.remove();\n  const normalizedQuery",1)

# Replace openProfile with same source logic but public provenance details and focus retained.
html=replace_function(html,'openProfile',r'''
function openProfile(id){
  const p=profileMap.get(id);const card=narratorCardMap.get(id);if(!p||!card)return;
  const identity=card.detail.identity;const death=cardDateMap.get(card.detail.chronology.deathAssertionId);const birth=cardDateMap.get(card.detail.chronology.birthAssertionId);const grade=card.detail.grading;const flags=grade.flagIds.map(flagId=>cardGradingFlagMap.get(flagId)).filter(Boolean);
  document.getElementById('dialogName').textContent=identity.displayName||p.name;
  document.getElementById('dialogSubtitle').textContent=[identity.primaryKunya,identity.descriptor].filter(Boolean).join(' · ')||t('recordFallback');
  document.getElementById('dialogOverview').innerHTML=`${profileDepthHeading('identityDetails')}<div class="depth-fact-list">${depthFact(t('canonicalName'),identity.canonicalName)}${depthFact(t('kunya'),identity.primaryKunya)}${identity.alternativeKunyahs.length?depthFact(t('alternativeKunyahs'),identity.alternativeKunyahs.join('، ')):''}${identity.sourceAlternativeNames.length?depthFact(t('alternativeNames'),identity.sourceAlternativeNames.slice(0,6).join('، ')):''}</div>`;
  document.getElementById('dialogGrading').innerHTML=`${profileDepthHeading('gradingDetails')}<div class="depth-grade-summary"><span>${escapeHtml(t('headlineJudgement'))}</span><strong lang="ar" dir="rtl">${escapeHtml(grade.headline||p.grade||t('recordFallback'))}</strong>${card.quick.grading.conciseQualification?`<p lang="ar" dir="rtl"><b>${escapeHtml(t('materialCaveat'))}:</b> ${escapeHtml(card.quick.grading.conciseQualification)}</p>`:''}</div>${flags.length?`<div class="depth-flags"><span>${escapeHtml(t('importantFlags'))}</span>${flags.map(flag=>`<em lang="ar" dir="rtl">${escapeHtml(flag.evidenceText)}</em>`).join('')}</div>`:''}<div class="depth-source-wording">${depthFact(t('ibnHajarWording'),grade.ibnHajarRaw)}${depthFact(t('dhahabiWording'),grade.alDhahabiRaw)}</div>`;
  document.getElementById('dialogChronology').innerHTML=`${profileDepthHeading('chronologyDetails')}<div class="depth-chronology-summary">${depthFact(t('deathPeriod'),death?.display||p.death)}${depthFact(t('generationLabel'),card.quick.chronology.tabaqa||p.tabaqa)}</div><div class="depth-source-wording">${depthFact(t('reportedDeath'),death?.raw)}${birth?.raw?depthFact(t('reportedBirth'),birth.raw):`<p class="depth-empty">${escapeHtml(t('noBirthReport'))}</p>`}</div>`;
  document.getElementById('dialogRelationships').innerHTML=renderProfileRelationships(card);
  document.getElementById('dialogLocations').innerHTML=renderProfileLocations(id);
  const approvedFacts=card.detail.approvedMemorableFactIds.map(factId=>cardFactMap.get(factId)).filter(fact=>fact?.approvalStatus==='approved');
  const factSection=document.getElementById('dialogFactSection');factSection.hidden=!approvedFacts.length;
  document.getElementById('dialogFacts').innerHTML=approvedFacts.length?`${profileDepthHeading('memorableFacts')}${approvedFacts.map(fact=>`<div class="fact"><strong lang="ar" dir="rtl">${escapeHtml(fact.text)}</strong></div>`).join('')}`:'';
  const publicLine=language==='ar'?'بيانات الراوي من المصدر المثبّت للمشروع':'Narrator data from the project’s pinned source';
  const pinnedLabel=language==='ar'?'المصدر المثبّت':'Pinned source';
  document.getElementById('dialogSource').innerHTML=`<strong>${escapeHtml(publicLine)}</strong><details class="source-details"><summary>${language==='ar'?'تفاصيل المصدر':'Source details'}</summary><div><span>AR‑Sanad ID <bdi dir="ltr">${p.id}</bdi></span><span><a href="${sourceBlobUrl}" target="_blank" rel="noreferrer">${escapeHtml(pinnedLabel)}</a> <bdi dir="ltr">${escapeHtml(DATA.sourceCommit.slice(0,12))}</bdi></span>${p.methods?`<span>${language==='ar'?'طريقة المطابقة':'Matching method'}: <bdi dir="ltr">${escapeHtml(p.methods)}</bdi></span>`:''}<span>${language==='ar'?'عقد البيانات':'Data contract'}: <bdi dir="ltr">${escapeHtml(DATA.narratorCardContract)}</bdi></span></div></details>`;
  window.__madarijProfileTrigger=document.activeElement;
  const dialog=document.getElementById('profileDialog');dialog.showModal();setTimeout(()=>focusProgrammatically(document.getElementById('dialogName')),40);
}''')

html=append_main_css(html,r'''
.category-icon svg{width:20px;height:20px;display:block}
.featured .category-icon svg{width:24px;height:24px}
.directory-more{display:block;min-height:44px;margin:18px auto 0;padding:10px 18px;border:1px solid var(--ds-rule-strong);border-radius:var(--radius-control);background:var(--ds-raised);color:var(--ds-ink);cursor:pointer;font-weight:750}
.directory-more:hover{background:var(--ds-accent-soft)}
.source-foot{font-size:var(--type-body-desktop);line-height:1.65}
.source-details{margin-top:8px;padding-top:8px;border-top:1px solid var(--ds-rule)}
.source-details summary{cursor:pointer;color:var(--ds-accent);font-weight:800}
.source-details>div{display:grid;gap:5px;margin-top:8px;color:var(--ds-muted);font-size:var(--type-caption-desktop)}
.source-details bdi{direction:ltr;unicode-bidi:isolate}
.narrator-profile-dialog .dialog-inner{padding:clamp(22px,3vw,38px)}
.profile-depth-section{padding:18px}
@media(max-width:560px){.source-foot{font-size:var(--type-body-mobile)}.source-details>div{font-size:var(--type-caption-mobile)}}
''','T07 public surfaces')
checkpoint(7,'public-surfaces',html,['Replaced platform-dependent category glyphs with a single embedded SVG system.','Directory now progressively renders source records in batches of 24 while searching the full dataset.','Public profile provenance is concise by default with full source details preserved under disclosure.'])

# T8 — integrated presentation polish. Structural work is complete; tighten alignment and visual consistency.
html=append_main_css(html,r'''
.hero-copy,.question-copy,.options,.profile-card,.principle,.progress-card,.result-card{min-width:0}
.hero p,.section-head p,.explore-head p,.about-hero>p{text-wrap:pretty}
.category-card,.profile-card,.principle,.method-note,.progress-card{overflow:hidden}
.profile-card h3{overflow-wrap:anywhere}
.profile-card p{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dialog-top{align-items:flex-start}
.dialog-close{flex:0 0 auto}
.location-group-head{align-items:flex-start}
.location-review{max-width:50%;text-align:end;line-height:1.35}
@media(max-width:920px){
  .trust-strip{margin:-22px 18px 0;grid-template-columns:1fr}
  .profile-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media(max-width:560px){
  .hero{border-radius:20px}
  .hero-copy{padding:38px 24px 24px}
  .profile-grid{grid-template-columns:1fr}
  .profile-card{padding:16px}
  .dialog-top{gap:12px}
  .location-group-head{display:grid;grid-template-columns:1fr;gap:4px}
  .location-review{max-width:none;text-align:start}
}
''','T08 integrated polish')
html=append_component_css(html,r'''
.nc-card{isolation:isolate}
.nc-panel,.nc-meta-panel,.nc-map-panel,.nc-grade-panel{box-shadow:0 1px 0 rgba(255,255,255,.55) inset}
.nc-map-footer-item span{min-width:0;max-height:none;overflow:visible;line-height:1.45}
.nc-map-footer-item bdi{unicode-bidi:plaintext}
.nc-section-title,.nc-facts-title,.nc-timeline-title{min-height:30px}
.nc-rel-arrow{min-height:34px}
.nc-timeline-visual:focus-visible{outline:2px solid var(--nc-green);outline-offset:4px;border-radius:8px}
.nc-generation-card:focus-visible,.nc-profile-link:focus-visible{outline:2px solid var(--nc-green);outline-offset:3px}
@container narrator-card (max-width:900px){
  .nc-mobile .nc-map-footer{height:auto;min-height:40px}
  .nc-mobile .nc-map-footer-item{min-height:40px;padding:7px 9px}
}
''','T08 card polish')
checkpoint(8,'integrated-polish',html,['Applied final alignment, wrapping, visual-rhythm and mobile-density corrections without changing app function or narrator data.'])

# T9 — release candidate metadata. Keep the app standalone and disable development-only launcher.
html=html.replace('<button class="design-studio-launch" id="designStudioLaunch" type="button" hidden', '<button class="design-studio-launch" id="designStudioLaunch" type="button" hidden disabled',1)
release_comment='''<!-- Madarij public release candidate. Narrator records remain embedded pipeline output; this build does not create or hardcode narrator facts. -->'''
html=html.replace('<!doctype html>','<!doctype html>\n'+release_comment,1)
checkpoint(9,'release-candidate',html,['Standalone release candidate. Development launcher remains disabled.','No narrator database records were added, rewritten or hardcoded.'])

# Integrity check across all checkpoints.
for item in LOG:
    if item['quizDatabaseSha256']!=baseline_db_hash:
        raise RuntimeError(f"Narrator/quiz raw data changed in {item['file']}")

(ROOT/'logs'/'build-log.json').write_text(json.dumps({'baselineQuizDatabaseSha256':baseline_db_hash,'checkpoints':LOG},ensure_ascii=False,indent=2),'utf-8')
(ROOT/'logs'/'build-log.md').write_text('# Madarij engineering build log\n\n'+ '\n'.join(f"- T{e['tranche']:02d} **{e['name']}** — `{e['file']}` — {e['size']:,} bytes — quiz DB unchanged `{e['quizDatabaseSha256'][:12]}…`" for e in LOG), 'utf-8')
# Final public artifact.
final=CHECK/'T09-release-candidate.html'
shutil.copy2(final,ROOT/'release'/'Madarij-public.html')
(ROOT/'release'/'Madarij-public.sha256').write_text(sha256_bytes(final.read_bytes())+'  Madarij-public.html\n','utf-8')
print(json.dumps(LOG,ensure_ascii=False,indent=2))
