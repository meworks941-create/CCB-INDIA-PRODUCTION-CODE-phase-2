'use client'
import {Fragment,useEffect,useLayoutEffect,useRef,useState,type FormEvent} from 'react'
import {useSearchParams} from 'next/navigation'
import {ArrowLeft,ArrowUpRight,Check,ChevronDown,Copy,Ellipsis,LockKeyhole,Search,Send,Smile,SquarePen,X} from 'lucide-react'
import {acknowledgeMessages,threadOptions,getInbox,getNetwork,getThread,sendMessage} from '@/app/social/actions'
import {messageBody} from '@/lib/foundation/social-input'
import {mergeMessagePages,type ConversationRow,type InboxCursor,type NetworkPerson} from '@/lib/foundation/social-model'
import {workspaceHref} from '@/lib/foundation/workspace-navigation'
import {messageParts,messageTextLimit,validText} from '@/lib/messaging/content'
import {insertEmoji,messageClock,messageDate,sendAttempt,type Draft} from '@/lib/messaging/inbox'
import type {Side} from '@/lib/connections/model'
import {SafetyReportButton} from './authenticated-safety'
import {Avatar} from './profile-media'
import {MessagingProfile} from './messaging-profile'
import {useSocialRefresh} from './use-social-refresh'
import './chat.css'

type Selection={conversation?:string;relationship?:string}
type Thread=NonNullable<Extract<Awaited<ReturnType<typeof getThread>>,{ok:true}>['value']>
type Props={workspace:string;binding:string;side:Side}
const labels={creator:'Creator',brand:'Brand',agent:'Agency'}
const filters=['All','Unread','Brands','Creators'] as const
const emojis=Array.from('😀😄😁😂😍🥳😊😎🤝👏👍🙌🎉✨🔥💜💯✅🙏🚀💡📅📸🎬')
const empty:Draft={text:''}

function Portrait({person}:{person:{participant_id:string;name:string;kind?:Side}}){
 return <span className="ms-avatar"><Avatar id={person.participant_id} name={person.name} brand={person.kind==='brand'}/></span>
}
function Picker({workspace,pick,close,version}:{workspace:string;pick:(s:Selection)=>void;close:()=>void;version:number}){
 const panel=useRef<HTMLDialogElement>(null)
 const [query,search]=useState(''),[cursor,page]=useState<(string|null)[]>([null])
 const [results,set]=useState<{rows:NetworkPerson[];more:boolean}>()
 const [error,fail]=useState(false),[attempt,retry]=useState(0)
 useEffect(()=>{const node=panel.current!;node.showModal();return ()=>node.close()},[])
 useEffect(()=>{
  let active=true
  const timer=setTimeout(async()=>{
   if(document.hidden)return
   const response=await getNetwork(workspace,'recipient','all',query,cursor.at(-1)??null).catch(()=>null)
   if(active){fail(!response?.ok);set(response?.ok?response.value:undefined)}
  },query?230:0)
  return ()=>{active=false;clearTimeout(timer)}
 },[workspace,query,cursor,attempt,version])
 return <dialog ref={panel} className="ms-picker" onCancel={close} aria-label="New message">
  <header><h2>New message</h2><button onClick={close} aria-label="Close"><X/></button></header>
  <label className="ms-search"><Search size={18}/><input type="search" maxLength={120} placeholder="Search connections" aria-label="Search connections" value={query} onChange={e=>{search(e.target.value);page([null]);set(undefined);fail(false)}}/></label>
  {error?<p role="alert">Unable to load connections. <button onClick={()=>retry(n=>n+1)}>Retry</button></p>:!results?<p role="status">Loading connections…</p>:
   results.rows.length?results.rows.map(person=><button className="ms-row" key={person.participant_id} onClick={()=>pick({relationship:person.relationship_id!})}>
    <Portrait person={person}/><span className="ms-summary"><strong>{person.name}</strong><span>{[labels[person.kind],person.location,person.category].filter(Boolean).join(' · ')}</span></span>
    <ArrowUpRight size={18}/></button>):<p>{query?'No matching connections.':'No eligible connected recipients.'} <a href={workspaceHref(workspace,'Connections')}>Find connections</a></p>}
  {(cursor.length>1||results?.more)&&<nav className="ms-pages"><button disabled={cursor.length===1} onClick={()=>page(cursor.slice(0,-1))}>Previous</button>
   <button disabled={!results?.more} onClick={()=>{if(results?.more)page([...cursor,results.rows.at(-1)!.participant_id])}}>Next</button></nav>}
 </dialog>
}
function selection(params:Pick<URLSearchParams,'get'>):Selection|null{
 const conversation=params.get('conversation'),relationship=params.get('relationship')
 return conversation?{conversation}:relationship?{relationship}:null
}
export function AuthenticatedMessaging(props:Props){
 return <Mailbox key={props.binding||props.workspace} {...props}/>
}
function Mailbox(props:Props){
 const {workspace}=props
 const params=useSearchParams()
 const [selected,select]=useState(()=>selection(params))
 const [filter,chooseFilter]=useState<typeof filters[number]>('All')
 const [query,search]=useState(''),[term,commit]=useState('')
 const [pages,page]=useState<(InboxCursor|null)[]>([null])
 const [inbox,set]=useState<{key:string;rows:ConversationRow[];more:boolean;unread:number}>()
 const [error,fail]=useState(false),[chooser,show]=useState(false)
 const [drafts,save]=useState<Record<string,Draft>>({})
 const [attempt,retry]=useState(0)
 const {version,connected,refresh}=useSocialRefresh(workspace)
 const cursor=pages.at(-1)??null
 const key=JSON.stringify([term,filter,cursor])
 const current=inbox?.key===key?inbox:null
 const root=useRef<HTMLElement>(null)
 const last=useRef<HTMLButtonElement|null>(null)
 const selectedKey=selected?.conversation??selected?.relationship
 useEffect(()=>{
  const back=()=>select(selection(new URLSearchParams(location.search)))
  const wipe=()=>{save({});set(undefined);select(null);show(false)}
  window.addEventListener('popstate',back)
  window.addEventListener('ccb:directory-logout',wipe)
  return ()=>{window.removeEventListener('popstate',back);window.removeEventListener('ccb:directory-logout',wipe)}
 },[])
 useEffect(()=>{
  const el=root.current!,viewport=window.visualViewport
  function size(){
   const header=el.closest('.main-area')?.querySelector('.topbar')?.getBoundingClientRect().height??0
   const nav=el.closest('.app-shell')?.querySelector('.mobile-nav')?.getBoundingClientRect().height??0
   el.style.setProperty('--chat-height',Math.max(180,(viewport?.height??innerHeight)-header-nav)+'px')
  }
  size()
  viewport?.addEventListener('resize',size)
  window.addEventListener('resize',size)
  return ()=>{viewport?.removeEventListener('resize',size);window.removeEventListener('resize',size)}
 },[])
 useEffect(()=>{
  if(term===query)return
  const timer=setTimeout(()=>{page([null]);commit(query)},query?220:0)
  return ()=>clearTimeout(timer)
 },[term,query])
 useEffect(()=>{
  let active=true
  const timer=setTimeout(async()=>{
   if(document.hidden)return
   const kind=filter==='Brands'?'brand':filter==='Creators'?'creator':'all'
   const result=await getInbox(workspace,term,filter==='Unread',cursor,kind).catch(()=>null)
   if(!active)return
   fail(!result?.ok)
   if(!result?.ok){if(result?.denied){set(undefined);select(null);save({})}return}
   const next={key,...result.value}
   set(old=>JSON.stringify(old)===JSON.stringify(next)?old:next)
  },0)
  return ()=>{active=false;clearTimeout(timer)}
 },[workspace,version,term,filter,cursor,key,attempt])
 function choose(target:Selection|null){
  show(false)
  const url=new URL(location.href)
  url.searchParams.delete('relationship');url.searchParams.delete('conversation')
  if(target?.relationship)url.searchParams.set('relationship',target.relationship)
  if(target?.conversation)url.searchParams.set('conversation',target.conversation)
  if(!selected&&target)window.history.pushState({...history.state},'',url)
  else window.history.replaceState({...history.state},'',url)
  select(target)
  if(!target)requestAnimationFrame(()=>last.current?.focus({preventScroll:true}))
 }
 function patch(pair:string,draft:Draft){save(old=>({...old,[pair]:draft}))}
 return <section className="ms" ref={root} aria-label="Private messaging" data-conversation-open={!!selected}>
  <aside className="ms-inbox" aria-label="Inbox">
   <header><h2>Messages</h2><span className="ms-live" data-live={connected&&!error} role="status">{connected&&!error?'Live':error?'Offline':'Syncing'}</span>
    <button onClick={()=>show(true)} title="New message" aria-label="New message"><SquarePen size={19}/></button></header>
   <label className="ms-search"><Search size={19}/><input type="search" maxLength={120} aria-label="Search conversations" placeholder="Search conversations" value={query} onChange={e=>search(e.target.value)}/></label>
   <nav className="ms-tabs" aria-label="Filter conversations">{filters.map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{chooseFilter(f);page([null])}}>{f}{f==='Unread'&&!!inbox?.unread&&<span>{inbox.unread}</span>}</button>)}</nav>
   {error&&<p role="alert">Messages unavailable. <button onClick={()=>retry(n=>n+1)}>Retry</button></p>}
   <div className="ms-list" key={key}>
    {!current&&!error?<p role="status">Loading messages…</p>:current?.rows.length?current.rows.map(row=>
     <button className="ms-row" key={row.id} aria-current={selectedKey&&(selectedKey===row.id||selectedKey===row.relationship_id)?'true':undefined}
      data-unread={Number(row.count_unread)>0} onClick={e=>{last.current=e.currentTarget;choose({conversation:row.id})}}>
      <Portrait person={row}/><span className="ms-summary"><strong>{row.name}</strong><span>{row.own?'You: ':''}{row.preview}</span>
       {!row.can_send&&<small><LockKeyhole size={12}/>Read-only</small>}</span>
      <span className="ms-indicators"><time dateTime={row.latest_at}>{messageDate(row.latest_at)}</time>{Number(row.count_unread)>0&&<b>{row.count_unread}<span className="sr-only"> unread</span></b>}</span>
     </button>):!error&&<p role="status">{term?'No matching conversations.':filter==='Unread'?'You’re all caught up.':'No conversations in this view.'}</p>}
    {(pages.length>1||current?.more)&&<nav className="ms-pages" aria-label="Inbox pages">
     <button disabled={pages.length===1} onClick={()=>page(pages.slice(0,-1))}>Previous</button>
     <button disabled={!current?.more} onClick={()=>{const row=current?.rows.at(-1);if(row)page([...pages,{at:row.latest_at,id:row.id}])}}>Next</button>
    </nav>}
   </div>
  </aside>
  {selected?<Chat key={selectedKey} {...props} target={selected} version={version} drafts={drafts} patch={patch} back={()=>choose(null)} refresh={refresh}/>:
   <div className="ms-empty"><img src="/messaging-bubbles.svg" width="258" height="207" alt=""/><h2>Your conversations</h2><p>Choose a chat or start a new one.</p><button className="ms-primary" onClick={()=>show(true)}><SquarePen size={19}/>New message</button></div>}
  {chooser&&<Picker workspace={workspace} version={version} close={()=>show(false)} pick={choose}/>}
 </section>
}
type ChatProps=Props&{target:Selection;version:number;drafts:Record<string,Draft>;patch:(pair:string,next:Draft)=>void;back:()=>void;refresh:()=>void}
function Chat({workspace,binding,side,target,version,drafts,patch,back,refresh}:ChatProps){
 const [thread,set]=useState<Thread|null>()
 const [problem,fail]=useState(''),[attempt,retry]=useState(0)
 const [status,tell]=useState(''),[emoji,toggle]=useState(false),[menu,options]=useState(false)
 const [dialog,open]=useState<'profile'|'manage'|null>(null)
 const [evidence,mark]=useState<string[]>([]),[find,searchThread]=useState('')
 const [busy,lock]=useState(false),[loading,fetching]=useState(false),[atEnd,follow]=useState(true)
 const log=useRef<HTMLDivElement>(null),input=useRef<HTMLTextAreaElement>(null)
 const commands=useRef<HTMLDivElement>(null),picker=useRef<HTMLDivElement>(null)
 const ack=useRef(''),sending=useRef(false),generation=useRef(0)
 const stick=useRef(true),anchor=useRef<{height:number;top:number}|null>(null)
 const summary=thread?.summary,prefs=thread?.options,person=summary??thread?.recipient
 const pair=person?.relationship_id??''
 const draft=drafts[pair]??empty
 const canSend=!!person&&(!summary||summary.can_send)
 const rows=thread?.messages
 const visible=rows?.filter(row=>row.body.toLowerCase().includes(find.toLowerCase()))??[]
 const latest=rows?.at(-1)?.id
 function clear(){
  generation.current++
  set(null);mark([]);options(false);open(null);searchThread('');toggle(false)
 }
 useEffect(()=>{
  let active=true
  const timer=setTimeout(async()=>{
   if(document.hidden)return
   const result=await getThread(workspace,target).catch(()=>null)
   if(!active)return
   if(!result?.ok){
    if(result?.denied){clear();fail('')}
    else fail('Could not refresh this conversation.')
    return
   }
   fail('')
   const next=result.value
   if(!next){clear();return}
   set(old=>{
    if(!old?.summary||old.summary.id!==next.summary?.id)return next
    const pages=mergeMessagePages(old.messages,next.messages)
    const contiguous=!next.messages.length||!old.messages.length||BigInt(next.messages[0].sequence)<=BigInt(old.messages.at(-1)!.sequence)+BigInt(1)
    const merged=contiguous?{...next,messages:pages,more:old.more&&next.more}:next
    return JSON.stringify(old)===JSON.stringify(merged)?old:merged
   })
  },0)
  return ()=>{active=false;clearTimeout(timer)}
 },[workspace,target,version,attempt])
 useEffect(()=>{
  if(!summary||find||!atEnd||document.visibilityState==='hidden'||dialog||problem||!Number(summary.count_unread))return
  const {id,last_sequence}=summary,key=id+':'+last_sequence
  if(ack.current===key)return
  ack.current=key
  void acknowledgeMessages(workspace,id,last_sequence).then(result=>{
   if(result.ok)refresh()
   else ack.current=''
  }).catch(()=>{ack.current=''})
 },[workspace,summary,atEnd,find,dialog,problem,refresh,version])
 useLayoutEffect(()=>{
  const node=log.current
  if(!node)return
  if(anchor.current){
   node.scrollTop=anchor.current.top+node.scrollHeight-anchor.current.height
   anchor.current=null
  }else if(stick.current&&!find)node.scrollTop=node.scrollHeight
 },[latest,rows?.[0]?.id,find,pair])
 useLayoutEffect(()=>{
  const area=input.current
  if(!area)return
  area.style.height='auto'
  area.style.height=Math.min(area.scrollHeight,130)+'px'
  if(stick.current&&log.current)log.current.scrollTop=log.current.scrollHeight
 },[draft.text,pair,canSend])
 useLayoutEffect(()=>{
  const node=log.current
  if(!node)return
  // Keyboard, sidebar and viewport changes reflow the same message text.
  // Keep following only when the reader was already at the end.
  const observer=new ResizeObserver(()=>{
   if(stick.current&&!find)node.scrollTop=node.scrollHeight
  })
  observer.observe(node)
  return ()=>observer.disconnect()
 },[pair,find])
 useEffect(()=>{
  if(pair&&matchMedia('(pointer:fine)').matches)input.current?.focus({preventScroll:true})
 },[pair])
 useEffect(()=>{
  if(!emoji&&!menu)return
  const outside=(e:Event)=>{
   if(!picker.current?.contains(e.target as Node))toggle(false)
   if(!commands.current?.contains(e.target as Node)&&!document.querySelector('[role=dialog]'))options(false)
  }
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.querySelector('[role=dialog]')){
   if(emoji){toggle(false);input.current?.focus()}
   if(menu){options(false);commands.current?.querySelector('button')?.focus()}
  }}
  window.addEventListener('pointerdown',outside);window.addEventListener('keydown',key)
  return ()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('keydown',key)}
 },[menu,emoji])
 async function older(){
  if(!rows?.length||loading)return
  fetching(true)
  const token=generation.current
  const answer=await getThread(workspace,target,rows[0].sequence).catch(()=>null)
  fetching(false)
  if(generation.current!==token)return
  if(!answer?.ok){if(answer?.denied)clear();else tell('Could not load earlier messages. Try again.');return}
  const previous=answer.value
  if(!previous){clear();return}
  const node=log.current
  if(node&&previous.messages.length)anchor.current={top:node.scrollTop,height:node.scrollHeight}
  tell('')
  set(old=>old?{...old,more:previous.more,messages:mergeMessagePages(previous.messages,old.messages)}:old)
 }
 async function update(mute:boolean,share:boolean){
  if(!summary||!prefs||busy)return
  lock(true)
  const answer=await threadOptions(workspace,summary.id,prefs.revision,mute,share).catch(()=>null)
  if(answer?.ok)set(old=>old?.summary?.id===summary.id&&old.options&&old.options.revision<=answer.value.revision?{...old,options:answer.value}:old)
  tell(answer?.ok?'Conversation preferences saved.':'Could not change this setting. Try again.')
  lock(false);retry(n=>n+1)
 }
 async function send(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!canSend||sending.current||draft.pending||!validText(draft.text)||problem)return
  const value=messageBody(draft.text),operation=sendAttempt(draft,value)
  sending.current=true
  patch(pair,{text:draft.text,operation,pending:true})
  toggle(false);tell('')
  const result=await sendMessage(workspace,pair,value,operation.id).catch(()=>null)
  sending.current=false
  if(result?.ok){
   patch(pair,empty)
   stick.current=true;follow(true);searchThread('');refresh()
  }else{
   patch(pair,{text:draft.text,operation,error:result?.message??'Message not confirmed.'})
   if(result?.denied)refresh()
  }
  input.current?.focus()
 }
 function insert(icon:string){
  const area=input.current
  if(!area)return
  const next=insertEmoji(draft.text,area.selectionStart,area.selectionEnd,icon,messageTextLimit)
  if(!next){tell('Message length limit reached.');return}
  patch(pair,{text:next.text});toggle(false)
  requestAnimationFrame(()=>{area.focus();area.setSelectionRange(next.caret,next.caret)})
 }
 const goBack=<button type="button" className="ms-back" aria-label="Back to inbox" title="Back to inbox" onClick={back}><ArrowLeft size={20}/></button>
 const recovery=problem&&<p role="alert">{problem} <button onClick={()=>retry(n=>n+1)}>Retry</button></p>
 if(!person||!thread)return <div className="ms-empty">{goBack}{recovery||<p role="status">{thread===null?'You no longer have access to this conversation.':'Loading conversation…'}</p>}</div>
 const profile=()=>{options(false);open('profile')}
 const peerKind=person.kind
 return <section className="ms-thread" aria-label="Conversation">
  <header>{goBack}<Portrait person={person}/><div className="ms-name"><h2>{person.name}</h2>
   <span>{peerKind&&<>{labels[peerKind]} · </>}{canSend?<><Check size={15}/>Connected</>:<><LockKeyhole size={14}/>Read-only</>}</span></div>
   {peerKind!=='agent'&&<button className="ms-profile" onClick={profile}>View profile <ArrowUpRight size={17}/></button>}
   <div ref={commands} className="ms-commands">
    <button aria-expanded={menu} aria-label="Conversation options" onClick={()=>options(!menu)}><Ellipsis/></button>
    {menu&&<div className="ms-menu">
     {peerKind!=='agent'&&<><button onClick={profile}>View profile</button><button onClick={()=>{options(false);open('manage')}}>Manage connection</button></>}
     {summary&&<label>Search loaded messages<input type="search" maxLength={120} value={find} onChange={e=>searchThread(e.target.value)}/></label>}
     {prefs&&<><label><input type="checkbox" checked={prefs.muted} disabled={busy} onChange={e=>update(e.target.checked,prefs.share)}/> Mute new message notifications</label>
      <label><input type="checkbox" checked={prefs.share} disabled={busy} onChange={e=>update(prefs.muted,e.target.checked)}/> Share my read position</label>
      <small>When enabled, the other participant can see which messages you’ve read, including earlier ones.</small></>}
     {summary&&<details><summary>Report conversation</summary><fieldset><legend>Select up to three received messages</legend>
      {rows?.filter(m=>m.sender_participant_id!==workspace).map(m=><label key={m.id}><input type="checkbox" checked={evidence.includes(m.id)} disabled={evidence.length>=3&&!evidence.includes(m.id)}
       onChange={e=>mark(ids=>e.target.checked?[...ids,m.id]:ids.filter(id=>id!==m.id))}/>{m.body.slice(0,100)}</label>)}</fieldset>
      {!!evidence.length&&<SafetyReportButton workspace={workspace} target={{kind:'conversation',conversation:summary.id,messages:evidence}} title="conversation"/>}</details>}
    </div>}
   </div>
  </header>
  {recovery}
  {find&&<p role="status">{visible.length} matches for “{find}” <button onClick={()=>searchThread('')}>Clear search</button></p>}
  <div className="ms-log" ref={log} role="log" aria-label="Message history" tabIndex={0} onScroll={e=>{
   const node=e.currentTarget
   stick.current=node.scrollHeight-node.clientHeight-node.scrollTop<55
   follow(stick.current)
  }}>
   {thread.more&&<button className="ms-older" disabled={loading} onClick={()=>void older()}>{loading?'Loading…':'Load older messages'}</button>}
   {!rows?.length&&<p>Start the conversation with a message.</p>}
   {visible.map((row,i)=>{
    const own=row.sender_participant_id===workspace
    const date=new Date(row.created_at),previous=visible[i-1]
    const first=!previous||date.toDateString()!==new Date(previous.created_at).toDateString()
    const group=!first&&previous.sender_participant_id===row.sender_participant_id&&date.getTime()-new Date(previous.created_at).getTime()<300000
    return <Fragment key={row.id}>
     {first&&<div className="ms-day">{messageDate(date,new Date(),true)}</div>}
     <article data-own={own} data-group={group} className="ms-message">
      {!own&&!group&&<Portrait person={person}/>}
      <div><p>{messageParts(row.body).map((part,index)=>part.href?<a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>:<span key={index}>{part.text}</span>)}</p>
       <footer><time dateTime={date.toISOString()}>{messageClock.format(date)}</time>
        {own&&prefs?.seen&&BigInt(prefs.seen)>=BigInt(row.sequence)&&<small>Seen</small>}
        <button aria-label="Copy message" title="Copy message" onClick={async()=>{try{await navigator.clipboard.writeText(row.body);tell('Message copied.')}catch{tell('Select the message text to copy it manually.')}}}><Copy size={13}/></button>
        {!own&&summary&&<SafetyReportButton workspace={workspace} target={{kind:'message',conversation:summary.id,message:row.id}} title="message"/>}
       </footer>
      </div>
     </article>
    </Fragment>
   })}
  </div>
  {!atEnd&&!find&&<button className="ms-jump" onClick={()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight}}>Latest messages <ChevronDown size={15}/></button>}
  {status&&<p role="status">{status} <button onClick={()=>tell('')} aria-label="Dismiss"><X size={14}/></button></p>}
  {canSend?<form className="ms-compose" onSubmit={send}>
   {draft.error&&<p role="alert">{draft.error} <button type="submit" disabled={!!problem}>Retry</button></p>}
   <div className="ms-entry">
    <textarea ref={input} rows={1} aria-label="Write a message" placeholder="Write a message…" value={draft.text} readOnly={draft.pending} maxLength={messageTextLimit}
     onChange={e=>patch(pair,{text:e.target.value})}
     onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();e.currentTarget.form?.requestSubmit()}}}/>
    <div ref={picker}><button type="button" disabled={draft.pending} aria-label="Insert emoji" aria-expanded={emoji} onClick={()=>toggle(!emoji)}><Smile size={22}/></button>
     {emoji&&<div className="ms-emoji" role="group" aria-label="Emoji">{emojis.map(icon=><button key={icon} type="button" onClick={()=>insert(icon)}>{icon}</button>)}</div>}</div>
    <button className="ms-primary" disabled={draft.pending||!!problem||!validText(draft.text)} aria-label="Send message"><Send size={21}/></button>
   </div>
   {(draft.pending||draft.text.length>3700)&&<small role="status">{draft.pending?'Sending…':draft.text.length+' / '+messageTextLimit}</small>}
  </form>:<div className="ms-readonly"><LockKeyhole size={15}/>Read-only{peerKind!=='agent'&&<button onClick={profile}>View connection options</button>}</div>}
  {dialog&&<MessagingProfile workspace={workspace} side={side} binding={binding} id={person.participant_id} pair={pair} version={version} manage={dialog==='manage'} changed={refresh} close={()=>open(null)}/>}
 </section>
}
