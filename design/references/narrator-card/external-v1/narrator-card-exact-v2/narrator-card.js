const DESIGN_WIDTH = 1726;
const DESIGN_HEIGHT = 592;

const grades = [
  {key:'daif',label:'ضعيف',position:7},
  {key:'layyin',label:'لين',position:24.5},
  {key:'maqbul',label:'مقبول',position:42},
  {key:'saduq',label:'صدوق',position:62.2},
  {key:'thiqah',label:'ثقة',position:78.5},
  {key:'thiqah_thabt',label:'ثقة ثبت',position:94.2}
];

const esc = (v='') => String(v)
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#039;');
const ar = value => String(value).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[Number(d)]);
const dedupeClauses = value => {
  const seen=new Set();
  return String(value||'').split(/[؛;]/).map(part=>part.trim()).filter(part=>{
    const key=part.replace(/[\s،,:.]+/g,' ').trim();
    if(!key||seen.has(key)) return false;
    seen.add(key); return true;
  }).join('؛ ');
};

const icons = {
  eye:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  calendar:`<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18"/></svg>`,
  people:`<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-4 2.4-7 6-7s6 3 6 7M14 14c3.5 0 6 2.3 6 6"/></svg>`,
  home:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 9-7 9 7v9h-6v-6H9v6H3Z"/></svg>`,
  pin:`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22s7-6.1 7-13a7 7 0 1 0-14 0c0 6.9 7 13 7 13Z"/><circle cx="12" cy="9" r="2.4"/></svg>`
};

function fitText(el,min=12){
  if(!el) return;
  el.style.removeProperty('font-size');
  let size=parseFloat(getComputedStyle(el).fontSize);
  while((el.scrollWidth>el.clientWidth || el.scrollHeight>el.clientHeight) && size>min){
    size-=.5; el.style.fontSize=`${size}px`;
  }
}

function projectedMapMarkup(geography){
  const map=geography.mapData,locations=geography.locations||[];
  if(!map||!locations.length)return'';
  const W=600,H=400,rad=d=>d*Math.PI/180,phi1=rad(20),phi2=rad(40),lambda0=rad(44),phi0=rad(28);
  const n=Math.log(Math.cos(phi1)/Math.cos(phi2))/Math.log(Math.tan(Math.PI/4+phi2/2)/Math.tan(Math.PI/4+phi1/2));
  const F=Math.cos(phi1)*Math.pow(Math.tan(Math.PI/4+phi1/2),n)/n,rho0=F/Math.pow(Math.tan(Math.PI/4+phi0/2),n);
  const raw=([lon,lat])=>{const phi=rad(lat),lambda=rad(lon),rho=F/Math.pow(Math.tan(Math.PI/4+phi/2),n);return[rho*Math.sin(n*(lambda-lambda0)),rho0-rho*Math.cos(n*(lambda-lambda0))];};
  const lons=locations.map(p=>p.coordinates[0]),lats=locations.map(p=>p.coordinates[1]),rawLon=Math.max(...lons)-Math.min(...lons),rawLat=Math.max(...lats)-Math.min(...lats),lonSpan=Math.max(18,rawLon*1.45),latSpan=Math.max(12,rawLat*1.55),centerLon=(Math.min(...lons)+Math.max(...lons))/2,centerLat=(Math.min(...lats)+Math.max(...lats))/2;
  const bounds={west:centerLon-lonSpan/2,east:centerLon+lonSpan/2,south:centerLat-latSpan/2,north:centerLat+latSpan/2};
  const samples=[];for(let lon=bounds.west;lon<=bounds.east;lon+=1)for(const lat of[bounds.south,bounds.north])samples.push(raw([lon,lat]));for(let lat=bounds.south;lat<=bounds.north;lat+=1)for(const lon of[bounds.west,bounds.east])samples.push(raw([lon,lat]));
  const xs=samples.map(p=>p[0]),ys=samples.map(p=>p[1]),extent={minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)},scale=Math.min((W-28)/(extent.maxX-extent.minX),(H-24)/(extent.maxY-extent.minY));
  const project=point=>{const[x,y]=raw(point);return[14+(x-extent.minX)*scale,12+(extent.maxY-y)*scale];};
  const ring=points=>points.map((point,i)=>`${i?'L':'M'}${project(point).map(v=>v.toFixed(1)).join(' ')}`).join('')+'Z';
  const geometryPath=geometry=>geometry.type==='Polygon'?geometry.coordinates.map(ring).join(''):geometry.type==='MultiPolygon'?geometry.coordinates.flatMap(p=>p.map(ring)).join(''):'';
  const inView=point=>point[0]>=bounds.west&&point[0]<=bounds.east&&point[1]>=bounds.south&&point[1]<=bounds.north;
  const selectedIds=new Set(locations.map(p=>p.placeId)),roleColor={residence_or_association:'#1f5a4b',journey_association:'#315f91',death:'#80647a'};
  const context=map.places.filter(p=>!selectedIds.has(p.id)&&inView(p.coordinates)).sort((a,b)=>Math.hypot(a.coordinates[0]-centerLon,a.coordinates[1]-centerLat)-Math.hypot(b.coordinates[0]-centerLon,b.coordinates[1]-centerLat)).slice(0,9);
  const occupied=[];
  const label=(place,selected)=>{const[x,y]=project(place.coordinates),font=selected?19:13,w=Math.max(28,String(place.label||place.nameAr).length*font*.7),h=font+5,candidates=[[12,-h/2],[-w-12,-h/2],[8,-h-9],[-w-8,-h-9],[8,8],[-w-8,8]];const choice=candidates.find(([dx,dy])=>{const b={l:x+dx,r:x+dx+w,t:y+dy,b:y+dy+h};return b.l>4&&b.r<W-4&&b.t>4&&b.b<H-4&&!occupied.some(o=>b.l<o.r&&b.r>o.l&&b.t<o.b&&b.b>o.t);});if(!choice)return'';const[dx,dy]=choice,b={l:x+dx,r:x+dx+w,t:y+dy,b:y+dy+h};occupied.push(b);return`<text class="${selected?'nc-map-city-selected':'nc-map-city'}" x="${dx<0?b.r:b.l}" y="${b.t+font}" text-anchor="${dx<0?'end':'start'}">${esc(place.label||place.nameAr)}</text>`;};
  for(const location of locations){const[x,y]=project(location.coordinates);occupied.push({l:x-13,r:x+13,t:y-31,b:y+5});}
  const selectedLabels=locations.map(place=>label(place,true)).join(''),contextLabels=context.map(place=>label(place,false)).join('');
  const countries=map.basemap.features.map(f=>geometryPath(f.geometry)).filter(Boolean).map(d=>`<path class="nc-map-land" d="${d}"/>`).join('');
  const regions=map.regionAnchors.filter(r=>inView(r.coordinates)).slice(0,4).map(r=>{const[x,y]=project(r.coordinates);return`<text class="nc-map-region" x="${x}" y="${y}">${esc(r.nameAr)}</text>`;}).join('');
  const dots=context.map(place=>{const[x,y]=project(place.coordinates);return`<circle class="nc-map-context-dot" cx="${x}" cy="${y}" r="2.5"/>`;}).join('');
  const pins=locations.map(place=>{const[x,y]=project(place.coordinates),role=place.roles[0],color=roleColor[role]||'#1f5a4b';return`<g class="nc-map-selected-pin" transform="translate(${x} ${y})"><title>${esc(`${place.roleLabel}: ${place.label}`)}</title><path fill="${color}" d="M0 3C-2-3-11-11-11-21A11 11 0 1 1 11-21C11-11 2-3 0 3Z"/><circle cy="-21" r="3.5"/></g>`;}).join('');
  return`<svg class="nc-map-projected" viewBox="0 0 ${W} ${H}" role="img" aria-label="خريطة المواقع المرتبطة بالراوي"><style>.nc-map-projected{display:block;width:100%;height:100%;background:#b8cdd0}.nc-map-land{fill:#e8ddc5;stroke:none}.nc-map-context-dot{fill:#4f5551;opacity:.48;stroke:#f7f2e7;stroke-width:1}.nc-map-city,.nc-map-city-selected,.nc-map-region{direction:rtl;unicode-bidi:plaintext;font-family:'SF Arabic','Noto Sans Arabic','Segoe UI',Tahoma,Arial,sans-serif}.nc-map-city{fill:#3f4541;opacity:.56;font-size:13px;font-weight:500}.nc-map-city-selected{fill:#174f42;font-size:19px;font-weight:800;paint-order:stroke;stroke:#fffdfa;stroke-width:2px}.nc-map-region{fill:#776f61;opacity:.34;font-size:15px;font-weight:650;text-anchor:middle}.nc-map-selected-pin{stroke:#fffdfa;stroke-width:3;paint-order:stroke;filter:drop-shadow(0 2px 2px rgba(23,61,50,.3))}.nc-map-selected-pin circle{fill:#fffdfa;stroke:none}</style><g>${countries}</g><g>${regions}${dots}${contextLabels}${selectedLabels}</g><g>${pins}</g></svg>`;
}

function mapMarkup(data){
  const locations = data.geography.locations || [];
  const dynamic = data.geography.mode === 'projected';
  const unavailable = data.geography.state === 'unavailable';
  const tbc = data.geography.state === 'tbc';
  return `<section class="nc-map${unavailable?' is-unavailable':''}${tbc?' is-tbc':''}" aria-label="${tbc?'المواقع قيد المراجعة':'خريطة المواقع'}">
    ${dynamic?projectedMapMarkup(data.geography):`<img src="${esc(data.geography.imageUrl)}" alt="${unavailable?'':'خريطة توضح المواقع المرتبطة بالراوي'}">`}
    ${unavailable?`<div class="nc-map-empty-state"><strong>${esc(data.geography.unavailableLabel)}</strong><span>${esc(data.geography.unavailableNote)}</span></div>`:''}
    ${tbc?`<div class="nc-map-tbc"><span>TBC</span><strong>${esc(data.geography.tbcLabel)}</strong><small>${esc(data.geography.tbcNote)}</small></div>`:''}
  </section>`;
}

function timelineMarkup(data){
  const scale=Math.max(1,Number(data.timeline.scaleMax)||300);
  const birth=data.timeline.birth||{state:'missing',candidates:[]};
  const death=data.timeline.death||{state:'missing',candidates:[]};
  const deathMin=death.candidates.length?Math.min(...death.candidates):null;
  const deathMax=death.candidates.length?Math.max(...death.candidates):null;
  const birthMin=birth.candidates.length?Math.min(...birth.candidates):null;
  const birthMax=birth.candidates.length?Math.max(...birth.candidates):null;
  const deathPosition=deathMin===null?null:((deathMin+deathMax)/2)/scale*100;
  const estimatedBirthPosition=deathPosition===null?null:Math.max(0,((deathMin+deathMax)/2-45)/scale*100);
  let chronology='';
  if(deathPosition!==null && birth.state==='reported'){
    const start=Math.min(...birth.candidates)/scale*100;
    const end=deathMax/scale*100;
    chronology=`<div class="nc-timeline-life" style="left:${start}%;width:${Math.max(1.5,end-start)}%"><span class="nc-timeline-birth-dot" title="${esc(birth.label)}"></span><span class="nc-timeline-death-dot" title="${esc(death.label)}"></span></div>`;
  }else if(deathPosition!==null){
    chronology=`<div class="nc-timeline-unknown-life" style="left:${estimatedBirthPosition}%;width:${Math.max(1.5,deathPosition-estimatedBirthPosition)}%" aria-label="الميلاد غير مذكور؛ امتداد تقريبي غير مؤرخ"></div><span class="nc-timeline-death-dot is-standalone" style="left:${deathPosition}%"></span>`;
  }
  const uncertainty=death.state==='multiple'&&deathMin!==null?`<span class="nc-timeline-uncertainty" style="left:${deathMin/scale*100}%;width:${Math.max(2.4,(deathMax-deathMin)/scale*100)}%"></span>`:'';
  const deathLabel=deathPosition===null?'':`<span class="nc-timeline-death-label" style="left:${Math.max(18,Math.min(82,deathPosition))}%"><bdi dir="rtl">${esc(ar(death.label))}</bdi></span>`;
  const tabaqahNumber=Number(data.tabaqah.number);
  const activeEra=Number.isFinite(tabaqahNumber)?(tabaqahNumber===1?0:tabaqahNumber<=6?1:tabaqahNumber<=9?2:3):-1;
  const eraLabels=['الصحابة','التابعون','أتباع التابعين','من بعدهم'];
  return `<div class="nc-timeline">
    ${data.timeline.labels.map((i,index,items)=>`<span class="nc-timeline-label${index===0?' is-start':index===items.length-1?' is-end':''}" style="left:${Number(i.position)}%">${esc(i.label)}</span>`).join('')}
    <div class="nc-timeline-axis"></div>
    ${chronology}${uncertainty}${deathLabel}
    ${birth.state==='missing'&&deathPosition!==null?`<span class="nc-timeline-birth-missing" style="left:${estimatedBirthPosition}%">الميلاد غير مذكور</span>`:''}
  </div>
  <div class="nc-timeline-tabaqat" aria-label="الطبقات">
    <div class="nc-tabaqa-chips">${Array.from({length:12},(_,index)=>`<span class="nc-tabaqa-chip${tabaqahNumber===index+1?' is-active':''}">${ar(index+1)}</span>`).join('')}</div>
    <div class="nc-era-groups">${eraLabels.map((label,index)=>`<span class="nc-era-group${activeEra===index?' is-active':''}">${label}</span>`).join('')}</div>
  </div>`;
}

export function renderNarratorCard(host,data,{compare=false}={}){
  if(!host) throw new Error('Host element required');
  const gradeIndex=grades.findIndex(g=>g.key===data.grade.key);
  const marker=gradeIndex>=0?grades[gradeIndex].position:null;
  const tabaqahPrefix=Number.isFinite(data.tabaqah.number)?`${ar(data.tabaqah.number)} · `:'';
  const gradePrefix=marker===null?'وصف المصدر':'تقديره';
  const statuses=(data.statuses||[]).join(' · ');
  const gradeCaveat=dedupeClauses(data.grade.caveat);

  host.innerHTML=`<section class="nc-stage" aria-label="${esc(data.name)}"><div class="nc-canvas" data-compare="${compare}" style="--nc-generation-color:${esc(data.tabaqah.color||'#34735a')}">
    <div class="nc-shell"></div>
    <header class="nc-tab">${icons.eye}<span>البطاقة السريعة (نظرة أولى)</span></header>
    <div class="nc-generation-badge"><span class="nc-generation-label">الطبقة</span><strong>${tabaqahPrefix}${esc(data.tabaqah.label)}</strong>${statuses?`<span class="nc-biographical-status">${esc(statuses)}</span>`:''}</div>
    <section class="nc-identity"><h1 class="nc-title" data-fit>${esc(data.name)}</h1><div class="nc-kunya" data-fit>${esc(data.kunya)}</div><div class="nc-ornament"><span>◇◇◇</span></div></section>

    <section class="nc-meta" aria-label="بيانات أساسية">
      <div class="nc-meta-row" data-fit>${icons.calendar}<span>الوفاة: <bdi dir="ltr">${esc(ar(data.death.label))}</bdi></span></div>
    </section>

    ${mapMarkup(data)}
    <div class="nc-map-meta">${data.geography.locations?.length
      ?data.geography.locations.slice(0,3).map(location=>`<div class="nc-map-meta-row"><span class="nc-map-legend-number">${ar(location.number)}</span><span><strong>${esc(location.roleLabel)}</strong> · ${esc(location.label)}</span></div>`).join('')
      :`<div class="nc-map-meta-row nc-map-meta-row--empty">${icons.pin}<span>الموقع: <strong>${esc(data.geography.unavailableLabel)}</strong></span></div>`}
    </div>

    <section class="nc-grade" data-grade-band="${esc(data.grade.key||'unplaced')}" aria-label="سلم التقدير">
      <div class="nc-grade-line"></div>
      <div class="nc-grade-items">${grades.map(g=>`<div class="nc-grade-item${g.key===data.grade.key?' is-selected':''}" style="left:${g.position}%">${esc(g.label)}</div>`).join('')}</div>
      ${marker===null?'':`<div class="nc-grade-marker" style="left:${marker}%"><span class="nc-grade-marker-pin"></span><span class="nc-grade-marker-star">✹</span></div>`}
      <div class="nc-grade-value${marker===null?' is-unplaced':''}" style="${marker===null?'left:50%':`left:${marker}%`}">${gradePrefix}: ${esc(data.grade.label)}</div>
      ${gradeCaveat?`<div class="nc-grade-caveat">تنبيه: ${esc(gradeCaveat)}</div>`:''}
    </section>

    <section class="nc-relations nc-panel">
      <div class="nc-relations-title">من اتصل به من شيوخ وتلاميذ (حالياً)</div>
      <article class="nc-rel-node nc-rel-node--student"><div class="nc-rel-eyebrow">${esc(data.relations.student.eyebrow)}</div><div class="nc-rel-name" data-fit>${esc(data.relations.student.name)}</div></article>
      <span class="nc-rel-arrow nc-rel-arrow--left">↔</span>
      <article class="nc-rel-node nc-rel-node--main"><div class="nc-rel-name" data-fit>${esc(data.networkName||data.name)}</div><div class="nc-rel-eyebrow">الراوي</div></article>
      <span class="nc-rel-arrow nc-rel-arrow--right">↔</span>
      <article class="nc-rel-node nc-rel-node--teacher"><div class="nc-rel-eyebrow">${esc(data.relations.teacher.eyebrow)}</div><div class="nc-rel-name" data-fit>${esc(data.relations.teacher.name)}</div></article>
    </section>

    <section class="nc-fact nc-panel"><div class="nc-fact-title"><span>${esc(data.memorableFactLabel||'حقيقة مميزة')}</span><span class="nc-fact-star">★</span></div><div class="nc-fact-body" data-fit>${esc(data.memorableFact)}</div></section>

    <section class="nc-timeline-card nc-panel"><div class="nc-timeline-title">الخط الزمني والطبقات (الهجري)</div>${timelineMarkup(data)}</section>
    ${data.debugReferenceUrl?`<img class="nc-debug-reference" src="${esc(data.debugReferenceUrl)}" alt="">`:''}
  </div></section>`;

  const resize=()=>{
    host.querySelectorAll('[data-fit]').forEach(e=>fitText(e));
  };
  resize();
  document.fonts?.ready.then(resize);
  const ro=new ResizeObserver(resize);ro.observe(host);
  return()=>ro.disconnect();
}
