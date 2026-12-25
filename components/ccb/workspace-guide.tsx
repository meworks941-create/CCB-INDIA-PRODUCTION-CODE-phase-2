'use client'
import {commercialAudience} from '@/lib/release-scope'
import {useEffect,useState} from 'react'
import {purpose} from './studio'
import {Search,ArrowUpRight} from 'lucide-react'
import {publicationHistory} from '@/app/professional/actions'
import {authenticatedPages} from '@/lib/foundation/workspace-navigation'
import type {Workspace} from '@/lib/entitlements/catalog'

export function WorkspaceGuide({kind,go}:{kind:Workspace;go:(page:string)=>void}){
 const [query,ask]=useState('')
 const hints:Record<string,string>={
  Settings:'Edit your professional profile and review account access.',
  Messages:'Open a conversation to search messages or adjust read sharing and mute preferences.',
  Connections:'Manage invitations, connected participants and blocks.',
  Collaborations:'Check accepted terms, change a deadline by mutual agreement or review deliverables.',
  Notifications:'Find unread activity or change notification preferences.',
  Reports:'Choose a collaboration and metric. A verified publication is needed to measure results.',
  'Campaign reporting':'Compare delivery and publication. Choose a campaign to save an objective and date range.',
  'Discover Brands':'Find organizations and request professional connections.',
  'Discover Creators':'Search professional profiles. A connection does not automatically grant analytics.',
  'View as Brand':'Preview your discovery card and the details visible to a Brand.',
  'Content Studio':'Prepare content privately. Instagram publishing is disabled.',
  'Growth Analytics':'Check measurement coverage before comparing follower counts.',
  'Goal planner':'Set a goal, review progress or pause it.',
  Drafts:'Create a private draft, find saved work or plan a date.',
  Sharing:'Manage performance and audience preferences for eligible ' + commercialAudience + '.',
  'Content Approvals':'Review the latest version and request a change or approve it.',
  Applications:'Compare applicants and review proposals.',
  'Campaigns':'Review opportunities or manage campaigns available in this workspace.'
 }
 const [topic,pick]=useState('')
 const suggestions=kind==='creator'?['Growth Analytics','Drafts','Sharing','Collaborations']:['Discover Creators',kind==='agent'?'Discover Brands':'Applications','Campaigns','Collaborations']
 const terms=query.toLowerCase().split(/\W+/).filter(t=>t.length>2&&!['how','can','the','where','for','and','what'].includes(t))
 const matches=authenticatedPages(kind).filter(x=>x!=='Copilot').map(page=>({page,score:terms.filter(t=>(page+' '+(hints[page]??purpose(page))).toLowerCase().includes(t)).length}))
  .filter(x=>terms.length?x.score>0:topic?x.page===topic:!!hints[x.page]).sort((a,b)=>b.score-a.score).slice(0,6)
 return <section className="panel workspace-guide"><div className="guide-search"><h2>What would you like to do?</h2>
 <label><Search size={19} aria-hidden="true"/><input type="search" aria-label="Search workspace guidance" maxLength={140} value={query} placeholder="How do I change a deadline?" onChange={e=>{pick('');ask(e.target.value)}}/></label>
 <p>Your search stays in this tab.</p></div>
 <div className="campaign-card-actions">{suggestions.filter(x=>authenticatedPages(kind).includes(x)).map(x=><button type="button" key={x} className="small-button" aria-pressed={topic===x} onClick={()=>{ask('');pick(topic===x?'':x)}}>{x}</button>)}</div>
 <h3>{query?'Search results':topic?'Next step':'Suggested tasks'}</h3>
 <div aria-live="polite">{matches.map(({page})=><button type="button" key={page} onClick={()=>go(page)} className="guide-topic" aria-label={page}><strong>{page}</strong><ArrowUpRight size={16} aria-hidden="true"/><span>{hints[page]||purpose(page)||null}</span></button>)}
 {!matches.length&&<p>No matching topics. Try a page name or a shorter question.</p>}</div></section>
}

export function PublicationActivity({workspace,go}:{workspace:string;go:(p:string)=>void}){
 const [offset,move]=useState(0),[version,refresh]=useState(0)
 const [items,set]=useState<Awaited<ReturnType<typeof publicationHistory>>>()
 useEffect(()=>{
  let active=true
  set(undefined)
  publicationHistory(workspace,offset).then(data=>{if(active)set(data)}).catch(()=>{if(active)set(null)})
  return ()=>{active=false}
 },[workspace,offset,version])
 return <section className="panel"><h2 className="panel-title">Publication history</h2>
 <p>Saved drafts do not automatically change the live portfolio. Visitor counts are unavailable.</p>
 {items?.slice(0,10).map(x=><p key={x.number}>Version {x.number} · Draft {x.draft} · {new Date(x.published).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST · {x.active?'Published':'No longer active'}</p>)}
 {!items?.length&&<p role="status">{items===undefined?'Loading history…':items===null?'History unavailable.':'No published versions yet.'}</p>}
 <div className="campaign-card-actions">{offset>0&&<button className="small-button" onClick={()=>move(offset-10)}>Newer</button>}
 {items&&items.length>10&&<button className="small-button" onClick={()=>move(offset+10)}>Older</button>}
 <button className="small-button" onClick={()=>refresh(v=>v+1)}>Refresh history</button>
 <button className="small-button" onClick={()=>go('Portfolio Builder')}>Edit portfolio</button></div></section>
}

