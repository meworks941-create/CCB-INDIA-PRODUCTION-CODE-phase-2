import {ArrowUpRight,CalendarDays,Compass,FileText,Handshake,Wallet,PanelsTopLeft,ChartNoAxesCombined,Users} from 'lucide-react'

type Go=(page:string)=>void

export function StudioLead({side,go,queue}:{side:'creator'|'brand'|'agent';go:Go;queue?:number|null}){
 const creator=side==='creator'
 const action=creator?'Content Studio':queue?'Applications':'Discover Creators'
 return <section className="studio-lead">
  <div className="studio-kicker">{creator?'Creator studio':side==='agent'?'Agency desk':'Brand desk'}</div>
  <h1>{creator?'Performance Overview':'Campaign overview'}</h1>
  <p>{creator?'Plan your content, track collaborations and explore your audience.':queue==null?'Track active work and review creator applications.':queue===0?'You’re up to date on application decisions.':queue===1?'One application needs your review.':queue+' applications need your review.'}</p>
  <div className="studio-actions"><button className="small-button primary" onClick={()=>go(action)}>{creator?'Open Content Studio':queue?'Review applications':'Discover creators'}<ArrowUpRight size={16}/></button>
  <button className="small-button" onClick={()=>go(creator?'Content Calendar':'Campaigns')}>{creator?'View calendar':'View campaigns'}</button></div>
 </section>
}
const shortcuts=[
 ['Brand Opportunities','Find opportunities','Browse campaign briefs',Compass],
 ['Collaborations','Manage deals','Track agreements and delivery',Handshake],
 ['Earnings','Earnings','Review obligations and settlements',Wallet],
 ['My Portfolio','Portfolio & enquiries','Edit or preview your profile',PanelsTopLeft],
 ['Reports','Growth plans & reports','Check progress against goals',FileText],
 ['Capacity','Availability','Plan your workload',CalendarDays],
] as const
export function CreatorDesk({go}:{go:Go}){
 return <section className="studio-desk">
  <h2 className="panel-title">Creator business pulse</h2>
  <div>{shortcuts.map(([page,label,note,Icon])=><button key={page} onClick={()=>go(page)}>
   <Icon aria-hidden size={22}/><span><strong>{label}</strong><small>{note}</small></span><ArrowUpRight aria-hidden size={16}/>
  </button>)}</div>
 </section>
}
export function MeasurementGuide({go}:{go:Go}){
 return <section className="panel studio-guide"><div><h2 className="panel-title">Your analytics</h2>
 <p className="panel-description">After an authorized sync, you can compare posts, check audience activity and plan your next experiment. Missing measurements stay unavailable.</p></div>
 <div className="studio-actions"><button className="small-button" onClick={()=>go('Content Analytics')}><ChartNoAxesCombined size={16}/>Content analytics</button>
 <button className="small-button" onClick={()=>go('Audience Intelligence')}><Users size={16}/>Audience overview</button></div></section>
}
const help:Record<string,string>={
 'Growth Analytics':'Compare follower changes over complete days with matching observations.',
 'Audience Intelligence':'Explore aggregate audience breakdowns for your connected account.',
 'Engagement Analytics':'See how people interact with your content and how rates are calculated.',
 'Content Analytics':'Compare posts by format and review lifetime measurements.',
 'Posting Intelligence':'Use audience activity to choose times for your content plan.',
 'Growth Forecast':'Compare scenarios based on your available history.',
 'Audience Quality':'Review audience signals and the evidence behind them.',
 'Content Studio':'Organize drafts and plan dates. Nothing here posts to Instagram.',
 'Content Calendar':'Plan upcoming work and check dates across your drafts.',
 'Drafts':'Keep unfinished ideas and plans private to your workspace.',
 'Discover Creators':'Search professional profiles and save creators for comparison.',
 'Discover Brands':'Explore organizations and manage professional connections.',
 'Recommended Creators':'Select a campaign to rank eligible creators against its requirements.',
 'Creator Comparison':'Choose up to four creators to compare available evidence.',
 'Creator Evaluation':'Review an individual profile and your shared work history.',
 'Campaigns':'Review campaign briefs, requirements and delivery dates.',
 'Collaborations':'Follow offers, agreed terms and deliverables in one place.',
 'Earnings':'Track what was agreed and what has actually settled.',
 'Campaign Payments':'Review payment activity and outstanding commitments.',
 'Sharing':'Choose what eligible Brands can see and review your published profile.',
 'Settings':'Manage appearance, your professional profile and account access.',
 'Applications':'Review proposed fees and campaign requirements before deciding.',
 'My Applications':'Follow your submissions and review status changes.',
 'Subscriptions':'Review coverage and renewal details.',
 'Connections':'Manage requests, contacts and blocked accounts.',
 'Campaign reporting':'Review delivery, contributions and changes across comparable periods.',
 'Budget optimizer':'Plan an allocation against your campaign budget and eligible creators.',
 'Content Approvals':'Check the submitted version and any changes requested.',
 'Safety reports':'Follow your cases and respond to requests for more information.',
 'Portfolio Builder':'Save a private draft before choosing what to publish.',
 'View as Brand':'Check what a Brand can see under current permissions.',
}
export function purpose(page:string){return help[page]??''}
