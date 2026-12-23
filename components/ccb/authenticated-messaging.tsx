'use client'
import {displayDate} from '@/lib/foundation/display-date'
import { SafetyReportButton } from './authenticated-safety'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {useSearchParams} from 'next/navigation'
import {ArrowLeft,MessageCircle,Send} from 'lucide-react'
import {acknowledgeMessages,threadOptions,getInbox,getNetwork,getThread,sendMessage} from '@/app/social/actions'
import {messageBody} from '@/lib/foundation/social-input'
import {mergeMessagePages,type ConversationRow,type InboxCursor,type MessageRow,type NetworkPerson} from '@/lib/foundation/social-model'
import {messageParts,messageTextLimit,validText} from '@/lib/messaging/content'
import {useSocialRefresh} from './use-social-refresh'
import styles from './messaging.module.css'

type Selection={conversation?:string;relationship?:string}
type Thread=NonNullable<Extract<Awaited<ReturnType<typeof getThread>>,{ok:true}>['value']>
const time=new Intl.DateTimeFormat('en-IN',{hour:'numeric',minute:'2-digit'})
export function AuthenticatedMessaging({workspace}:{workspace:string}){
 const relationship=useSearchParams().get('relationship')??undefined
 const [selected,setSelected]=useState<Selection|null>(relationship?{relationship}:null)
 const [query,setQuery]=useState(''),[unread,setUnread]=useState(false),[cursors,setCursors]=useState<(InboxCursor|null)[]>([null])
 const [list,setList]=useState<{key:string;error:boolean}>()
 const [inbox,setInbox]=useState<ConversationRow[]>([]),[more,setMore]=useState(false)
 const [chooser,setChooser]=useState(false),[recipients,setRecipients]=useState<NetworkPerson[]>([])
 const [recipientCursor,setRecipientCursor]=useState<(string|null)[]>([null]),[recipientMore,setRecipientMore]=useState(false)
 const [thread,setThread]=useState<Thread|null>(null),[older,setOlder]=useState<MessageRow[]>([]),[oldMore,setOldMore]=useState<boolean>()
 const [find,searchThread]=useState(''),[atEnd,follow]=useState(true)
 const [evidence,setEvidence]=useState<string[]>([])
 const [body,setBody]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false)
 const {version,connected,refresh}=useSocialRefresh(workspace)
 const history=useRef<HTMLDivElement>(null)
 const acknowledged=useRef('')
 const command=useRef<{value:string;id:string}|null>(null)
 const historyGeneration=useRef(0)
 const listKey=JSON.stringify([workspace,query,unread,chooser,chooser?recipientCursor:cursors])
 const loaded=list?.key===listKey
 const selectionKey=selected?.conversation??selected?.relationship??''
 const readKey=thread?.summary?.id
 const rows=thread?mergeMessagePages(older,thread.messages):[]
 useEffect(()=>{
  let active=true
  const timer=setTimeout(async()=>{
   if(!active||document.hidden)return
   const result=chooser?null:await getInbox(workspace,query,unread,cursors.at(-1)??null).catch(()=>null)
   if(active&&!chooser){
    setList({key:listKey,error:!result?.ok})
    if(result?.ok){setInbox(result.value.rows);setMore(result.value.more)}
    else{setInbox([]);setMore(false)}
   }
   if(active&&chooser){
    const eligible=await getNetwork(workspace,'recipient','all',query,recipientCursor.at(-1)??null).catch(()=>null)
    if(active){setList({key:listKey,error:!eligible?.ok});setRecipients(eligible?.ok?eligible.value.rows:[]);setRecipientMore(eligible?.ok?eligible.value.more:false)}
   }
  },query?180:0)
  return()=>{active=false;clearTimeout(timer)}
 },[workspace,query,unread,cursors,version,chooser,recipientCursor,listKey])
 useEffect(()=>{
  if(!selected||document.hidden)return
  let active=true
  const clearThread=()=>{
   historyGeneration.current++
   setThread(null);setOlder([]);setOldMore(undefined)
  }
  const timer=setTimeout(()=>void getThread(workspace,selected).then(result=>{
   if(!active)return
   if(result.ok&&result.value)setThread(result.value)
   else clearThread()
  }).catch(()=>{if(active)clearThread()}),0)
  return()=>{active=false;clearTimeout(timer)}
 },[workspace,selected,version])
 useEffect(()=>{
  if(!readKey||!thread?.summary||find||!atEnd||document.visibilityState==='hidden'||!Number(thread.summary.count_unread))return
  const through=thread.summary.last_sequence
  const cursor=readKey+':'+through
  if(acknowledged.current===cursor)return
  acknowledged.current=cursor
  void acknowledgeMessages(workspace,readKey,through).then(result=>{
   if(result.ok)refresh()
   else acknowledged.current=''
  }).catch(()=>{acknowledged.current=''})
 },[workspace,readKey,thread,find,atEnd])
 useEffect(()=>{
  const node=history.current
  if(node&&atEnd&&!find)node.scrollTop=node.scrollHeight
 },[selectionKey,thread?.messages.at(-1)?.id,atEnd,find])
 function choose(target:Selection|null){
  setEvidence([]);searchThread('');follow(true)
  historyGeneration.current++
  acknowledged.current=''
  setSelected(target);setThread(null);setOlder([]);setOldMore(undefined);setStatus('');setBody('');command.current=null
 }
 async function loadOlder(){
  if(!selected||!rows.length)return
  const generation=historyGeneration.current
  const result=await getThread(workspace,selected,rows[0].sequence).catch(()=>null)
  if(generation!==historyGeneration.current)return
  if(result?.ok&&result.value){setOlder(previous=>[...result.value!.messages,...previous]);setOldMore(result.value.more)}
  else {setThread(null);setOlder([]);setOldMore(undefined)}
 }
 const prefs=thread?.options
 async function update(mute:boolean,share:boolean){
  if(!readKey||!prefs||busy)return
  setBusy(true)
  const answer=await threadOptions(workspace,readKey,prefs.revision,mute,share).catch(()=>null)
  if(answer?.ok)setThread(current=>current?.summary?.id===readKey&&current.options&&current.options.revision<=answer.value.revision?{...current,options:answer.value}:current)
  setStatus(answer?.ok?'Conversation preferences saved.':'Could not change this setting. Refresh and try again.')
  setBusy(false);refresh()
 }
 const destination=thread?.summary??thread?.recipient
 const sending=!!destination&&(!thread?.summary||thread.summary.can_send)
 async function send(event:FormEvent<HTMLFormElement>){
  event.preventDefault()
  if(!destination||!sending||busy||!validText(body))return
  const value=messageBody(body),relationship=destination.relationship_id
  const fingerprint=relationship+'\n'+value
  const generation=historyGeneration.current
  if(command.current?.value!==fingerprint)command.current={value:fingerprint,id:crypto.randomUUID()}
  setBusy(true)
  try{
   const outcome=await sendMessage(workspace,relationship,value,command.current.id)
   if(generation===historyGeneration.current){
    if(outcome.ok){choose({conversation:outcome.value.conversationId});setStatus('Sent.')}
    else setStatus(outcome.message)
   }
   refresh()
  }catch{if(generation===historyGeneration.current)setStatus('Connection interrupted. Retry to send the same message.')}
  finally{setBusy(false)}
 }
 return <section className={styles.workspace} aria-label="Private messaging" data-conversation-open={!!selected}>
  <aside className={styles.inbox} aria-label="Inbox">
   <div className="conversation-heading"><h2>Messages</h2>
    <span role="status" data-live={connected}>{connected?'Live':'Checking periodically'}</span></div>
   <button className="small-button" aria-pressed={chooser} onClick={()=>{setChooser(!chooser);setQuery('');setRecipientCursor([null])}}>{chooser?'Back to inbox':'New message'}</button>
   <label className={styles.search}>Search by participant<input type="search" value={query} maxLength={120} onChange={e=>{setQuery(e.target.value);setCursors([null]);setRecipientCursor([null])}}/></label>
   {!chooser&&<label className={styles.filter}><input type="checkbox" checked={unread} onChange={e=>{setUnread(e.target.checked);setCursors([null])}}/> Unread only</label>}
   <div className={styles.list}>
    {!loaded?<p role="status">Loading messages…</p>:list?.error?<p role="status">Messages unavailable. <button className="text-action" onClick={refresh}>Retry</button></p>:chooser?recipients.map(row=><button key={row.participant_id} className={styles.row} onClick={()=>{choose({relationship:row.relationship_id!});setChooser(false);setQuery('')}}><span className={styles.avatar}>{row.name.slice(0,2)}</span><span className={styles.summary}><strong>{row.name}</strong><span>Connected {row.kind}</span></span></button>):
     inbox.map(row=><button key={row.id} className={styles.row} aria-current={thread?.summary?.id===row.id?'true':undefined} onClick={()=>choose({conversation:row.id})}>
      <span className={styles.avatar}>{row.name.slice(0,2)}</span><span className={styles.summary}><strong>{row.name}</strong><span>{row.preview}</span>{!row.can_send&&<small>Read-only</small>}</span>
      <span className={styles.indicators}><time dateTime={row.latest_at}>{time.format(new Date(row.latest_at))}</time>{Number(row.count_unread)>0&&<span className={styles.unread}>{row.count_unread}<span className="sr-only"> unread</span></span>}</span></button>)}
    {loaded&&!list?.error&&!(chooser?recipients:inbox).length&&<p>{chooser?'No eligible connected recipients.':'No conversations in this view.'}</p>}
   </div>
   {((chooser?recipientCursor:cursors).length>1||(chooser?recipientMore:more))&&<nav className={styles.pages} aria-label="Inbox pages">
    <button className="small-button" disabled={(chooser?recipientCursor:cursors).length===1} onClick={()=>chooser?setRecipientCursor(recipientCursor.slice(0,-1)):setCursors(cursors.slice(0,-1))}>Previous</button>
    <button className="small-button" disabled={!(chooser?recipientMore:more)} onClick={()=>{const row=inbox.at(-1),recipient=recipients.at(-1);if(chooser&&recipient)setRecipientCursor([...recipientCursor,recipient.participant_id]);else if(row)setCursors([...cursors,{at:row.latest_at,id:row.id}])}}>Next</button>
   </nav>}
  </aside>
  {destination?<section className={styles.thread}><header className={styles.header}><button className="small-button" onClick={()=>choose(null)}><ArrowLeft size={15}/> Inbox</button><div><h2>{destination.name}</h2><span>{sending?'Professional conversation':'Read-only conversation'}</span></div></header>
   <div className={styles.history} onScroll={e=>{const node=e.currentTarget;follow(node.scrollHeight-node.clientHeight-node.scrollTop<40)}} ref={history} aria-label="Message history" role="log">
    {prefs&&<details><summary>Conversation preferences</summary>
     <label><input type="checkbox" checked={prefs.muted} disabled={busy} onChange={e=>update(e.target.checked,prefs.share)}/> Mute new message notifications</label>
     <label><input type="checkbox" checked={prefs.share} disabled={busy} onChange={e=>update(prefs.muted,e.target.checked)}/> Share my read position</label>
     <p>Sharing lets the other participant see which messages you have read, including earlier messages. Turn it off to stop sharing.</p></details>}
    {thread?.summary&&<><label>Search loaded messages<input type="search" value={find} onChange={e=>searchThread(e.target.value)} maxLength={120}/></label>
    {find&&<p role="status">{rows.filter(x=>x.body.toLowerCase().includes(find.toLowerCase())).length} matches in {rows.length} loaded messages</p>}</>}
    {thread?.summary&&<details><summary>Report conversation</summary>
     <fieldset><legend>Select up to three received messages</legend>
     {rows.filter(m=>m.sender_participant_id!==workspace).map(m=><label key={m.id}><input type="checkbox" checked={evidence.includes(m.id)} disabled={evidence.length>=3&&!evidence.includes(m.id)}
       onChange={e=>setEvidence(ids=>e.target.checked?[...ids,m.id]:ids.filter(id=>id!==m.id))}/>{m.body.slice(0,100)}</label>)}</fieldset>
     {!!evidence.length&&<SafetyReportButton workspace={workspace} target={{kind:'conversation',conversation:thread.summary.id,messages:evidence}} title="conversation"/>}</details>}
    {(oldMore??thread?.more)&&<button className="small-button" onClick={()=>void loadOlder()}>Load older messages</button>}
    {rows.filter(x=>x.body.toLowerCase().includes(find.toLowerCase())).map(row=><article key={row.id} className={styles.bubble} data-own={row.sender_participant_id===workspace}><p>{messageParts(row.body).map((part,index)=>part.href?<a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.text}</a>:<span key={index}>{part.text}</span>)}</p><time dateTime={new Date(row.created_at).toISOString()}>{displayDate(row.created_at.toISOString(),time.resolvedOptions().timeZone)} · {time.format(new Date(row.created_at))}</time>
    {row.sender_participant_id===workspace&&<small> · {prefs?.seen&&BigInt(prefs.seen)>=BigInt(row.sequence)?'Seen':'Sent'} </small>}
    <button className="small-button" onClick={async()=>{try{await navigator.clipboard.writeText(row.body);setStatus('Message copied.')}catch{setStatus('Select the message text to copy it manually.')}}}>Copy message</button>{row.sender_participant_id!==workspace && thread?.summary && <SafetyReportButton workspace={workspace} target={{kind:'message',conversation:thread.summary.id,message:row.id}} title="message"/>}</article>)}
   </div>
   <form className={styles.composer} onSubmit={send}>
   {(!atEnd||find)&&<button type="button" className="small-button" onClick={()=>{searchThread('');follow(true)}}>Latest messages</button>}<label className="sr-only" htmlFor="professional-message">Message</label><textarea id="professional-message" placeholder={sending?'Write a message':'Sending is unavailable'} value={body} disabled={!sending||busy} onChange={e=>setBody(e.target.value)} maxLength={messageTextLimit}/>
    <div className={styles.sendRow}><p role="status">{status||body.length+' / '+messageTextLimit}</p><button className="small-button primary" disabled={!sending||busy||!validText(body)}><Send size={14}/> Send</button></div></form>
  </section>:<div className={styles.empty}>{selected&&<button className="small-button" onClick={()=>choose(null)}><ArrowLeft size={14}/> Inbox</button>}<MessageCircle size={28}/><p role="status">{selected?'This conversation is unavailable.':'Choose a conversation to see your messages.'}</p></div>}
 </section>
}
