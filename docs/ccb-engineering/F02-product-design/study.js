const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const ic=(key,size=18)=>`<svg class="icon" width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><use href="#i${key}"/></svg>`
const concepts=['Studio','Edition','Signal']
const roles=['Creator','Brand','Agent'], names=['Meera Rao','Aara Living','North Collective']
const pages={home:['House','Overview'],analytics:['ChartNoAxesCombined','Analytics'],work:['BriefcaseBusiness','Campaigns'],discovery:['Compass','Discover creators'],brands:['Building2','Discover brands'],messages:['MessagesSquare','Messages'],finance:['Wallet','Finance'],privacy:['Settings','Settings']}
const frame=self!==top
let design=0,role=0,page='home',mobile=false,dayCount=14,scope='All',thread=0,camp=0,chatOpen=false,missing=false
const prefs={},saved=new Set(),messages={}
const campaigns=['The slow coast','Jaipur in colour','Monsoon diaries']
const people=['Meera Rao','Kabir Singh','Anya Shah','Dev Nair','Tara Patel']
const locations=['Kochi','Jaipur','Mumbai','Pune','Bengaluru']
const projects=['Field Notes','Clay & Co.','Aara Living','Nila Studio','Common Ground']
const nav=()=>Object.keys(pages).filter(k=>k==='brands'?role===2:k==='discovery'?role>0:k==='analytics'?!role:true)
const fmt=n=>n.toLocaleString('en-IN')
const date='Monday, 14 December'
function jump(to,label,cls='text',extra=''){return `<button class="${cls}" data-page="${to}" ${extra}>${label}</button>`}
function pick(k,label,values,at){return `<select aria-label="${label}" id="${k}">${values.map((v,i)=>`<option value="${i}" ${at===i?'selected':''}>${v}</option>`).join('')}</select>`}
const stamp=label=>`<span class="tag">${label}</span>`
const card=(title,content,aside='',classes='')=>`<section class="card ${classes}"><div class="sectionHead"><h2>${title}</h2>${aside}</div>${content}</section>`
function switcher(){
 if(frame)return
 $('#switcher').innerHTML=`<div class="tools"><b>F02 <span> / Design study</span></b><div class="choices">${concepts.map((x,i)=>`<button aria-pressed="${design===i}" data-design="${i}">${'ABC'[i]} <span>${x}</span></button>`).join('')}</div>
 ${pick('role','Preview as',roles,role)}
 ${pick('view','Sample screen',nav().map(k=>pages[k][1]),nav().indexOf(page))}
 <button class="phone" data-action="mobile" aria-label="Toggle phone width" aria-pressed="${mobile}">${ic(mobile?'Monitor':'Smartphone')}</button>
 <small>Fictional data</small></div>`
}
function navItem(k){return jump(k,ic(pages[k][0],20)+'<span>'+pages[k][1]+'</span>','navItem',page===k?'aria-current="page"':'')}
function header(){
 const logo=`<div class="logo"><svg viewBox="0 0 36 34" width="34" height="32" fill="none" aria-hidden="true"><path d="M24 9a12 12 0 1 0 0 16M33 9a12 12 0 1 0 0 16" stroke="currentColor" stroke-width="5" stroke-linecap="${design===1?'square':'round'}"/></svg><span>CCB India</span></div>`
 const user=`<div class="identity">${role?'<b class="org">'+['','AL','NC'][role]+'</b>':face(0)}<div><b>${names[role]}</b><small>${roles[role]} workspace</small></div></div>`
 const navs=nav().map(navItem)
 return `<aside>${logo}<nav aria-label="Workspace">${design===0?'<small>Workspace</small>':''}${navs.join('')}</nav>${user}</aside>
 <header><button class="hamb" aria-label="Open navigation" data-action="menu">${ic('Menu',22)}</button>${logo}
 <div class="crumb">${design===2?'<i></i>':''}${roles[role]} workspace ${ic('ChevronRight',14)} <b>${pages[page][1]}</b></div>
 <div class="headActions">${frame?'<small>Preview</small>':''}<button aria-label="Find a workspace page" class="find" data-action="search">${ic('Search')}<span>Find a page</span><kbd>Ctrl K</kbd></button>${user}</div></header>
 <nav class="dock" aria-label="Quick links">${nav().filter(k=>['home','work','messages','privacy'].includes(k)).map(navItem).join('')}<button class="navItem" data-action="menu">${ic('Menu',20)}<span>More</span></button></nav>`
}
function title(eyebrow,h,actions=''){return `<div class="title"><div><small class="kicker">${eyebrow}</small><h1>${h}</h1></div>${actions}</div>`}
const graph=[360,570,510,820,680,625,880,770,1050,849,1200,1050,1340,1420]
function chart(){
 const a=graph.slice(-dayCount),w=562,h=156,bar=design!==0,unit=w/(a.length-(bar?0:1)),uid='fill'+seq++
 const pts=a.map((v,i)=>[i*unit+(bar?unit/2:0),h-v*h/1500])
 const dates=['30 Nov','1 Dec','2 Dec','3 Dec','4 Dec','5 Dec','6 Dec','7 Dec','8 Dec','9 Dec','10 Dec','11 Dec','12 Dec','13 Dec'].slice(-dayCount)
 const path='M'+pts.map(p=>p.join(',')).join(' L')
 const label='Daily profile visits, '+dates[0]+' to 13 Dec. '+a.map((v,i)=>dates[i]+' '+v).join(', ')
 return `<div class="graph"><div class="ticks"><span>1,500</span><span>1,000</span><span>500</span><span>0</span></div>
 <div><svg role="img" aria-label="${label}" viewBox="0 0 562 156" preserveAspectRatio="none"><defs><linearGradient id="${uid}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".26"/><stop offset="1" stop-color="currentColor" stop-opacity=".01"/></linearGradient></defs>
 ${[0,52,104,156].map(y=>`<path d="M0 ${y}H562" stroke="var(--line)" stroke-dasharray="${y===156?'0':'4 4'}"/>`).join('')}
 ${bar?'':`<path d="${path}L562,156H0Z" fill="url(#${uid})"/><path d="${path}" stroke="currentColor" stroke-width="3" fill="none" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`}
 ${pts.map(([x,y],i)=>`<g><title>${dates[i]} · ${fmt(a[i])} visits</title>${bar?`<rect x="${x-unit*.35}" y="${y}" width="${unit*.7}" height="${h-y}" rx="${design===2?3:0}" fill="${i===a.length-1?'currentColor':'var(--bar)'}"/>`:`<circle cx="${x}" cy="${y}" r="${i===a.length-1?5:3.2}" stroke="var(--card)" stroke-width="2" fill="currentColor"/>`}</g>`).join('')}</svg>
 <div class="dates">${[0,Math.floor(a.length/3),Math.floor(a.length*.67),a.length-1].map(i=>'<span>'+dates[i]+'</span>').join('')}</div></div></div>`
}
function graphCard(){
 return card('Profile visits',missing?`<p class="empty">Daily history is unavailable. No zero values have been substituted.</p>`:
 `<div class="stat">${fmt(graph.slice(-dayCount).reduce((s,x)=>s+x,0))} <small>${dayCount===7?'7':'14'} complete days · IST</small></div>${chart()}<div class="foot"><span class="key">Daily visits</span>${page==='analytics'?'<button data-action="data">View daily values</button>':jump('analytics','Explore analytics '+ic('ArrowUpRight',16))}</div>`,
 pick('period','Visit period',['Last 7 days','Last 14 days'],dayCount===7?0:1),'trend')
}
const schedule=()=>card(role?'Decisions due':'Up next',campaigns.map((x,i)=>`<button class="row" data-camp="${i}"><span class="calendar"><small>DEC</small>${14+i*2}</span><span class="fill"><b>${(role?['Review reel v2','Review applications','Confirm the brief']:['Submit reel v2','Review the brief','Send first draft'])[i]}</b><small>${x} · ${['4 pm','Noon','5 pm'][i]}</small></span>${ic('ChevronRight',16)}</button>`).join(''),stamp('3 items'),'agenda')
function artStrip(){
 const topics=['Kerala by water','A walk through Jaipur','A morning in the hills']
 return card('Content journal',`<div class="strip">${topics.map((x,i)=>`<button data-post="${i}">${landscape([1,2,3][i])}<b>${x}</b><small>${['Reel · 12 Dec','Carousel · 8 Dec','Reel · 4 Dec'][i]}</small></button>`).join('')}</div>`,jump('analytics','Content details '+ic('ArrowRight',15)),'journal')
}
function stats(){
 const vals=role?[['Active campaigns','3','BriefcaseBusiness'],['Applications','17','Users'],['Awaiting review','4','Clock3'],['Due this week','3','CalendarDays']]:[['Followers','28,460','Users'],['Active projects','3','BriefcaseBusiness'],['Due this week','3','CalendarDays'],['Agreed · unpaid','₹32,000','Wallet']]
 return `<div class="stats">${vals.map(([label,n,key],i)=>`<div><small>${ic(key,16)}${label}</small><strong>${missing&&!role&&!i?'Unavailable':n}</strong></div>`).join('')}</div>`
}
function workList(){
 return card('Campaigns',campaigns.map((x,i)=>`<button class="row project" data-camp="${i}">${landscape([1,2,3][i])}<span class="fill"><b>${x}</b><small>${[3,1,2][i]} of ${[4,3,5][i]} approved</small></span><span class="progress"><i style="width:${[75,33.333,40][i]}%"></i></span>${ic('ChevronRight',15)}</button>`).join(''),jump('work','Campaign details '+ic('ArrowUpRight',16)),'projects')
}
function home(){
 const focus=role?'Four applications to review':'Good morning, Meera'
 const action=role?jump('discovery',ic('UserRoundSearch')+' Discover creators','primary'):jump('work','View campaign '+ic('ArrowRight'),'primary')
 const intro=role?'The slow coast · Applications close 18 Dec':'The slow coast · Revised reel due today at 4&nbsp;pm.'
 const main=role?workList():graphCard()
 const extra=role?directoryRows(false,true):artStrip()
 if(!design)return `<section class="hero"><div><small class="kicker">${date}</small><h1>${focus}</h1><p>${intro}</p>${action}</div>${landscape(role?1:0,true)}</section>${stats()}<div class="split">${main}${schedule()}</div>${extra}`
 if(design===1)return title(date+'   /   No. 348',role?'Campaign desk':'Your daily edition',action)+`<div class="spread"><section class="feature">${landscape(role?2:1)}<small class="kicker">01  /  ${role?'Selection':'Today’s priority'}</small><h2>${role?focus:'The slow coast'}</h2><p>${role?intro:'Your revised reel is due today at 4 pm.'}</p>${jump('work','Open campaign '+ic('ArrowUpRight',16))}</section><div>${stats()}${schedule()}</div></div><div class="split">${main}${role?extra:workList()}</div>${role?'':extra}`
 return title(date,role?'Campaign overview':'Workspace overview',action)+stats()+`<div class="console"><div>${main}${role?extra:workList()}</div><div>${card('Delivery progress',`<div class="meter"><div class="ring"><strong>50%</strong></div><div><b>6 of 12 approved</b><small>3 active campaigns</small></div></div>`,ic('CircleDot'))}${schedule()}${card('Inbox',jump('messages',face(2)+'<span class="fill"><b>Anya Shah</b><small>Can we review the brief?</small></span>'+ic('ArrowRight',16),'row'))}</div></div>`
}
function analytics(){
 return title('Private · Creator analytics','Audience activity',`<button class="outline" data-action="missing">${ic(missing?'Eye':'EyeOff')} ${missing?'Show sample values':'Preview missing data'}</button>`)+
 `<div class="split">${graphCard()}${card('Reading this period',missing?'<p>Instagram data is unavailable. Only an authorized account can supply measurements.</p>':`<small>Highest daily count</small><div class="stat">1,420</div><p>13 December had the most visits in this sample. Visits can include repeat visits by the same person.</p>`,ic('LockKeyhole'))}</div>
 ${artStrip()}${card('Data access','<p>This preview uses fictional counts. No Instagram account is connected here.</p>',jump('privacy','Review settings '+ic('ArrowRight')))}`
}

const tags=['Travel','Fashion','Design','Travel','Food']
function directoryRows(brands=false,mini=false){
 const list=brands?projects:people
 return card(brands?'Brand directory':mini?'Creator shortlist':'Professional profiles',`<div class="results">${list.slice(0,mini?3:5).map((name,i)=>`<article data-name="${name} ${locations[i]} ${tags[i]}" data-id="${i}">${!mini&&design===0?landscape([1,2,0,3,1][i]):''}<div class="who">${brands?'<b class="org">'+name[0]+'</b>':face(i)}<div><b>${name}</b><small>${tags[i]} · ${locations[i]}</small></div></div>${mini?'':`<p>${brands?'Professional profile':'Instagram metrics withheld'}</p>`}<div class="actions"><button data-profile="${i}" class="outline">Profile ${ic('ArrowUpRight',15)}</button>${brands||mini?'':`<button data-save="${i}" aria-label="Save ${name} for preview" aria-pressed="${saved.has(i)}">${ic('Bookmark')}</button>`}</div></article>`).join('')}</div><p class="empty" hidden>No matching profiles. Try another name or location.</p>`,mini?jump('discovery','Browse '+ic('ArrowRight',16)):`<small id="total">5 profiles</small>`,mini?'mini':'directory')
}
function discovery(){
 const brands=page==='brands'
 return title('Professional network',pages[page][1],role===2?jump(brands?'discovery':'brands',brands?'Discover creators':'Discover brands','outline'):'')+
 `<div class="filters"><label class="search">${ic('Search')}<input id="lookup" type="search" aria-label="Search profiles" placeholder="Name, location or category"></label>
 ${pick('sort','Sort',['Name A–Z','Name Z–A'],0)}${brands?'':'<label><input id="only" type="checkbox"> Saved in preview</label>'}</div>`+directoryRows(brands)
}
function campaign(){
 const done=[3,1,2][camp],count=[4,3,5][camp]
 return title('Campaign detail',campaigns[camp],pick('campaign','Select campaign',campaigns,camp))+
 `<div class="split work"><div>${card('Deliverables',Array.from({length:count},(_,i)=>`<button class="row" data-unit="${i}">${ic(i<done?'CircleCheck':'Clock3',22)}<span class="fill"><b>${['Reel','Story','Carousel','Reel','Story'][i]} · v${i===done?2:1}</b><small>${i<done?'Approved '+(8+i)+' Dec':'Due '+(14+camp*2+i-done)+' Dec'}</small></span>${stamp(i<done?'Approved':i===done?'Revision due':'Planned')}${ic('ChevronRight',15)}</button>`).join(''),stamp(done+' / '+count+' approved'))}
 ${card('Agreement','<p>One revision is included. Approval applies to the submitted version. Publication references are recorded separately.</p>',jump('finance','View amounts '+ic('ArrowUpRight',14)))}</div>
 <div class="feature">${landscape([1,2,3][camp])}<small class="kicker">Campaign brief</small><h2>${campaigns[camp]}</h2><p>${['A morning on the backwaters, told through local crafts and food.','Follow the colours of the old city from dawn to dusk.','A slow walk through the first rains in the hills.'][camp]}</p>${jump('messages','Open messages '+ic('ArrowRight'),'primary')}</div></div>`
}
function chat(){
 const contacts=[2,1,4],idx=contacts[thread],person=people[idx],msgKey=role+'-'+idx
 const lines=['Can we review the brief?','The first cut is ready.','I’ve added the new dates.']
 return title('Professional network','Messages')+`<div class="chat ${chatOpen?'reading':''}"><section class="threads"><h2>Conversations</h2>${contacts.map((id,i)=>`<button class="row" data-thread="${i}" aria-pressed="${i===thread}">${face(id)}<span class="fill"><b>${people[id]}</b><small>${lines[i]}</small></span></button>`).join('')}</section>
 <section class="conversation"><div class="row"><button class="back" data-action="back" aria-label="Conversations">${ic('ArrowLeft')}</button>${face(idx)}<b class="fill">${person}</b>${jump('privacy',ic('Settings')+' Privacy')}</div>
 <div class="history"><small>Today · 14 Dec</small><p>Hello! I’ve looked through the notes for ${campaigns[thread]}.</p><small>10:15 am</small><p class="mine">Thanks, the timing looks good from my side.</p><small class="mine">10:18 am</small><p>${lines[thread]}</p><small>10:21 am</small><div id="local"></div></div>
 <form id="compose"><input required maxlength="250" aria-label="Preview message" placeholder="Write a sample reply"><button class="primary" aria-label="Add to preview only">${ic('Send')}</button></form>
 <small>Preview only · No messages are sent</small></section></div>`
}
const ledger=[['13 Dec','The slow coast','Unpaid',18000],['12 Dec','Jaipur in colour','Unpaid',14000],['05 Dec','Coastal kitchen','Settled',11000],['02 Dec','Studio visit','Settled',6500]]
function finance(){
 return title('December 2026 · INR',role?'Campaign payments':'Earnings',pick('status','Filter by status',['All','Unpaid','Settled'],['All','Unpaid','Settled'].indexOf(scope)))+
 `<div class="split sums">${card(role?'Settled payments':'Settled earnings','<div class="stat">₹17,500.00</div><small>2 completed settlements in December</small>',ic('CircleCheck'))}${card('Unpaid agreements','<div class="stat">₹32,000.00</div><small>Excluded from the settled total</small>',ic('Clock3'))}</div>`+
 card('Financial history',ledger.map(([dt,name,status,amount],i)=>scope==='All'||scope===status?`<button class="row transaction" data-money="${i}"><span class="fill"><b>${name}</b><small>${dt} · ${status==='Settled'?'Settlement':'Agreement'}</small></span>${stamp(status)}<b>₹${fmt(amount)}.00</b>${ic('ChevronRight',15)}</button>`:'').join(''),'<small>Totals cover the whole month</small>')
}
function privacy(){
 const sections=[['Professional profile','What others can see','Your professional name, category and city can appear in discovery. Private notes are excluded.'],...(!role?[['Instagram','No connected account','Sync is unavailable in this design preview. The internal developer configures authorized accounts on the server. Never enter a token in your profile.'],['Analytics access','No active grants','An individual grant applies only to its named recipient and supported fields. Revoking a grant is separate from disconnecting an account.']]:[]),['Read receipts','Share when I read a message','Only the other participant in this sample conversation would see the receipt.'],['Notifications','Mute conversation alerts','Hides new message alerts for you. Required account notices stay on.']]
 return title('Settings','Privacy & access')+`<div class="split"><div class="card privacy">${sections.map(([name,summary,desc],i)=>`<details ${i===0?'open':''}><summary><span class="fill"><b>${name}</b><small>${summary}</small></span>${ic('ChevronDown')}</summary><p>${desc}</p>${i>sections.length-3?`<label><input type="checkbox" data-pref="${name}" ${prefs[role+name]?'checked':''}> ${summary} in preview</label>`:''}</details>`).join('')}</div>${card('Your choices','<p>Profile visibility, portfolio publication and private analytics are separate decisions.</p><p>These controls only change the preview. Reload to reset.</p>',ic('ShieldCheck',22))}</div>`
}
function render(){
 if(!nav().includes(page))page='home'
 switcher()
 document.body.className=['studio','edition','signal'][design]+(frame?' inside':'')
 const target=$('#screen')
 if(mobile&&!frame){
  target.innerHTML=`<iframe title="Mobile layout at 390 pixels" src="./index.html#${design}-${role}-${page}"></iframe>`
  return
 }
 const view={home,analytics,work:campaign,discovery,brands:discovery,messages:chat,finance,privacy}
 target.innerHTML=header()+'<main tabindex="-1">'+view[page]()+'</main>'
 if(page==='discovery'||page==='brands')filter()
 if(page==='messages')replies()
 if(frame)parent.postMessage({demo:'ccb-preview',page},'*')
}
function filter(){
 const group=$('.directory .results'),rows=[...group.children],q=$('#lookup').value.trim().toLowerCase()
 rows.sort((a,b)=>(+$('#sort').value?-1:1)*a.dataset.name.localeCompare(b.dataset.name)).forEach(x=>{
  x.hidden=!x.dataset.name.toLowerCase().includes(q)||($('#only')?.checked&&!saved.has(+x.dataset.id))
  group.append(x)
 })
 const n=rows.filter(x=>!x.hidden).length
 $('#total').textContent=n+' profile'+(n===1?'':'s')
 $('.directory .empty').hidden=n>0
}
function replies(){
 const box=$('#local')
 box.replaceChildren()
 for(const msg of messages[role+'-'+thread]||[]){
  const p=document.createElement('p');p.textContent=msg;p.className='mine';box.append(p)
 }
 const log=$('.history');log.scrollTop=log.scrollHeight
}
function modal(heading,body){
 const el=$('#detail')
 el.innerHTML=`<div class="sectionHead"><h2 id="dlgTitle">${heading}</h2><button data-action="close" aria-label="Close">${ic('X',21)}</button></div>${body}`
 el.setAttribute('aria-labelledby','dlgTitle')
 if(!el.open)el.showModal()
}
function menu(search=false){
 modal(search?'Find a page':'Workspace',`${search?'<input type="search" id="pageSearch" placeholder="Search sample pages" aria-label="Find a page">':''}<nav>${nav().map(navItem).join('')}</nav>`)
 $('#pageSearch')?.focus()
}
function navigate(k){
 $('#detail').close()
 page=k;chatOpen=false;render();scrollTo(0,0);$('main')?.focus({preventScroll:true})
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button')
 if(!button)return
 const d=button.dataset
 if(d.design!==undefined){design=+d.design;navigate(page)}
 if(d.page)navigate(d.page)
 if(d.camp!==undefined){camp=+d.camp;navigate('work')}
 if(d.thread!==undefined){thread=+d.thread;chatOpen=true;render();$('#compose input').focus({preventScroll:true})}
 if(d.money!==undefined){const [dt,name,state,n]=ledger[d.money];modal(name,`<small>${dt} 2026 · ${state}</small><div class="stat">₹${fmt(n)}.00</div><p>${state==='Settled'?'Settlement included in the monthly total.':'Agreement only. No settlement has been recorded.'}</p>`)}
 if(d.profile!==undefined){const i=+d.profile;modal((page==='brands'?projects:people)[i],landscape(i%4)+'<p>'+tags[i]+' · '+locations[i]+'</p><p>Professional profile only. Private analytics are not shared.</p>'+jump('messages','Go to inbox','primary'))}
 if(d.post!==undefined){const i=+d.post;modal(['Kerala by water','A walk through Jaipur','A morning in the hills'][i],landscape([1,2,3][i])+'<p>Illustrative journal entry · No provider data</p>')}
 if(d.unit!==undefined)modal('Deliverable details','<p>'+campaigns[camp]+' · '+button.querySelector('b').textContent+'</p><p>'+button.querySelector('small').textContent+' · '+button.querySelector('.tag').textContent+'</p>'+jump('messages','Open messages','primary'))
 if(d.save!==undefined){const i=+d.save;if(saved.has(i))saved.delete(i);else saved.add(i);button.setAttribute('aria-pressed',saved.has(i));filter()}
 switch(d.action){
  case 'menu':menu();break
  case 'search':menu(true);break
  case 'mobile':mobile=!mobile;render();break
  case 'back':chatOpen=false;render();break
  case 'missing':missing=!missing;render();break
  case 'close':$('#detail').close();break
  case 'data':modal('Daily profile visits',graph.slice(-dayCount).map((n,i)=>`<div class="row"><span class="fill">${14-dayCount+i===0?'30 Nov':14-dayCount+i+' Dec'}</span><b>${fmt(n)}</b></div>`).join(''));break
 }
})
document.addEventListener('input',e=>{
 if(e.target.id==='lookup')filter()
 if(e.target.id==='pageSearch')for(const item of $$('#detail nav button'))item.hidden=!item.textContent.toLowerCase().includes(e.target.value.trim().toLowerCase())
})
document.addEventListener('change',e=>{
 const el=e.target
 if(el.dataset.pref)prefs[role+el.dataset.pref]=el.checked
 switch(el.id){
  case 'role':role=+el.value;scope='All';saved.clear();navigate('home');break
  case 'view':navigate(nav()[+el.value]);break
  case 'campaign':camp=+el.value;render();break
  case 'status':scope=el.selectedOptions[0].textContent;render();break
  case 'period':dayCount=+el.value?14:7;render();break
  case 'only':case 'sort':filter();break
 }
})
document.addEventListener('submit',e=>{
 e.preventDefault()
 if(e.target.id!=='compose')return
 const input=$('#compose input')
 if(!input.value.trim())return
 ;(messages[role+'-'+thread]??=[]).push(input.value.trim());input.value='';replies();input.focus()
})
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!mobile){e.preventDefault();menu(true)}})
function loadView(){
 const [a,r,k]=location.hash.slice(1).split('-')
 if([0,1,2].includes(+a))design=+a
 if([0,1,2].includes(+r))role=+r
 if(nav().includes(k))page=k
 render()
}
addEventListener('message',e=>{if(mobile&&e.source===$('iframe')?.contentWindow&&e.data?.demo==='ccb-preview'&&nav().includes(e.data.page)){page=e.data.page;switcher()}})
addEventListener('hashchange',loadView)
loadView()
