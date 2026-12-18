import test from 'node:test'
import assert from 'node:assert/strict'
import { RelationshipIndex } from '../lib/connections/model.ts'
import { Conversation, conversationId, conversationPair, availability, inboxPage } from '../lib/messaging/model.ts'
import { messageParts, validText, messageTextLimit } from '../lib/messaging/content.ts'
import { messagingInvalidation, LocalMessaging, messagePrefix } from '../lib/messaging/local.ts'
import { actorKey } from '../lib/trust-access/browser.ts'
import { mutateRelationship } from '../lib/connections/local.ts'
import { executionFixture, step, submitUnit, reviewUnit } from './fixtures/execution.mjs'

const at = '2026-12-10T11:00:00.000Z'
const pair = { creator: 'creator-owner', org: 'brand-demo-finedge-india' }
const creator = { user: 'demo-creator', side: 'creator', participant: pair.creator }
const brand = { user: 'demo-finedge', side: 'brand', participant: pair.org }
const colleague = { ...brand, user: 'brand-colleague' }
const users = [creator, brand, colleague]
const authority = { actor: (id, side, participant) => users.some(a => a.user === id && a.side === side && a.participant === participant),
  creator: id => id === pair.creator, organization: id => id === pair.org }
const historical = a => authority.actor(a.user, a.side, a.participant)
const otherBrand = { user: 'demo-urbanleaf', side: 'brand', participant:'brand-demo-urbanleaf-studio' }

function setup() {
  const relationships = new RelationshipIndex()
  const conversation = new Conversation(pair)
  let serial = 0
  const context = (actor, auth = authority) => ({ actor, authority: auth, relationships })
  const transition = (actor, action) => {
    const { revision, attempt } = relationships.get(pair)
    relationships.apply(authority, actor, pair, { revision, attempt, action, operation:'relationship-'+ ++serial }, at)
  }
  const connect = (start = creator) => { transition(start, 'request'); transition(start === creator ? brand : creator, 'accept') }
  const send = (actor, text, operation = 'message-'+ ++serial) =>
    conversation.send(context(actor), { text, operation, connectionRevision: relationships.get(pair).revision }, at)
  return { relationships, conversation, context, transition, connect, send }
}

test('F01–12 · canonical pair opens from both sides only after valid acceptance', () => {
  for (const proposer of [creator, brand]) {
    const f = setup()
    assert.equal(f.conversation.id, conversationId(pair))
    assert.deepEqual(conversationPair(f.conversation.id), pair)
    for (const actor of [creator, brand, otherBrand, { ...brand, side: 'admin' }, { ...creator, participant:'bad-id' }]) {
      assert.throws(() => f.conversation.summary(f.context(actor)))
    }
    f.transition(proposer, 'request')
    assert.throws(() => f.send(creator, 'pending'))
    f.transition(proposer === creator ? brand : creator, 'accept')
    for (const actor of [creator, brand, colleague]) {
      assert.equal(f.conversation.summary(f.context(actor)).id, f.conversation.id)
      assert.equal(f.conversation.summary(f.context(actor)).status, 'active')
    }
    assert.equal(f.conversation.exists, false)
    assert.equal(f.conversation.internalEvents().length, 0)
    assert.throws(() => f.conversation.summary(f.context(brand,{ ...authority, actor:()=>false })))
    assert.equal(availability(f.context(creator), { ...pair, org:'missing' }, false), 'unavailable')
    for (const bad of ['{}','["a","a"]','["creator-owner","brand-demo-finedge-india",0]','["a", "b"]','null']) assert.equal(conversationPair(bad),null)
  }
})

test('F13–28 · plain text, line breaks, Unicode, size and no cross-pair actor spoofing', () => {
  const f = setup(); f.connect()
  const body = 'Hello, नमस्ते!\nతెలుగు 👋 <script>plain text</script>'
  f.send(creator, body)
  f.send(brand, 'Acknowledged.')
  const toCreator = f.conversation.history(f.context(creator)).messages
  const toBrand = f.conversation.history(f.context(brand)).messages
  assert.equal(toCreator[0].text, body)
  assert.deepEqual(toCreator.map(m=>m.id), toBrand.map(m=>m.id))
  assert.equal(toCreator[0].own, true)
  assert.equal(toBrand[0].own, false)
  assert.equal('actor' in toBrand[0] || 'operation' in toBrand[0], false)
  for (const bad of ['', ' \n\t ', '\u200B', '\0', 'x'.repeat(messageTextLimit+1)]) assert.throws(()=>f.send(brand,bad))
  assert.equal(validText('x'.repeat(messageTextLimit)),true)
  assert.throws(()=>f.send({...brand,participant:otherBrand.participant},'spoof'))
  assert.throws(()=>f.send(otherBrand,'wrong organization'))
  assert.throws(()=>f.conversation.send(f.context(brand,{...authority,actor:()=>false}),{text:'revoked',operation:'stale',connectionRevision:2},at))
  const html='<img src="https://example.com/private.png" onerror="alert(1)"><script>alert(1)</script>'
  assert.deepEqual(messageParts(html),[{text:html}])
  const deceptive='javascript:alert(1) data:text/html,test file:///etc/passwd https://user@example.com https:///example.com https://good.test\\@bad.test https://exam\u200Bple.com'
  assert.deepEqual(messageParts(deceptive),[{text:deceptive}])
  assert.deepEqual(messageParts('Read (https://example.com/brief),\nthen http://example.com.'),[
    {text:'Read ('},{text:'https://example.com/brief',href:'https://example.com/brief'},{text:'),\nthen '},
    {text:'http://example.com',href:'http://example.com/'},{text:'.'}])
})

test('F29–37,77–79 · sequence ordering, exact-operation retries and minimized events', () => {
  const f = setup(); f.connect()
  const first = f.send(creator,'same','repeat')
  assert.equal(f.send(creator,'same','repeat').changed,false)
  assert.throws(()=>f.send(creator,'conflict','repeat'))
  assert.throws(()=>f.send(creator,'','bad'))
  f.send(creator,'same','second')
  f.send(brand,'same','repeat')
  assert.deepEqual(f.conversation.history(f.context(brand)).messages.map(m=>m.sequence),[1,2,3])
  assert.notEqual(f.conversation.history(f.context(brand)).messages[1].id,first.message.id)
  const before = f.conversation.internalEvents()
  assert.equal(before.filter(e=>e.type==='conversation-created').length,1)
  assert.equal(before.filter(e=>e.type==='message-persisted').length,3)
  assert.ok(before.every(e=>!('text' in e)&&!JSON.stringify(e).includes('"same"')))
  assert.equal(f.conversation.markRead(f.context(brand),3),true)
  assert.deepEqual(f.conversation.internalEvents(),before)
  const row = {...f.conversation.summary(f.context(brand)),name:'Asha',target:'creator-owner'}
  assert.deepEqual(inboxPage([{...row,id:'b'},{...row,id:'a'},{...row,id:'c',latestAt:'2027'}],'aSha',false,1).rows.map(r=>r.id),['c','a','b'])
})

test('F38–53 · bounded chronological cursor and monotonic member read positions', () => {
  const f=setup(); f.connect()
  for(let i=1;i<=75;i++)f.send(i%2===0?creator:brand,'message '+i)
  const first=f.conversation.history(f.context(brand))
  assert.deepEqual(first.messages.map(m=>m.sequence),Array.from({length:30},(_,i)=>i+46))
  f.send(creator,'new')
  const next=f.conversation.history(f.context(brand),first.before)
  const earliest=f.conversation.history(f.context(brand),next.before)
  assert.deepEqual([...earliest.messages,...next.messages,...first.messages].map(m=>m.sequence),Array.from({length:75},(_,i)=>i+1))
  for(const cursor of [0,-1,77,1.5,NaN])assert.throws(()=>f.conversation.history(f.context(brand),cursor))
  assert.throws(()=>f.conversation.history(f.context(otherBrand)))
  assert.equal(inboxPage([], '', false, 1).rows.length,0)
  assert.equal(f.conversation.summary(f.context(brand)).unread,38)
  assert.equal(f.conversation.summary(f.context(creator)).unread,38)
  assert.equal(f.conversation.markRead(f.context(brand),50),true)
  assert.equal(f.conversation.markRead(f.context(brand),50),false)
  assert.equal(f.conversation.markRead(f.context(brand),20),false)
  assert.throws(()=>f.conversation.markRead(f.context(otherBrand),50))
  assert.throws(()=>f.conversation.markRead(f.context(brand),77))
  const restored=Conversation.decode(pair,f.conversation.encode(),historical)
  assert.equal(restored.summary(f.context(brand)).unread,13)
  assert.equal(restored.summary(f.context(colleague)).unread,38)
  assert.equal(restored.summary(f.context(creator)).unread,38)
})

test('F54–68,80–82 · stale revisions, private bilateral blocking and existing B10–B11 obligations', () => {
  for (const blocker of [creator,brand]) {
    const f=setup(); f.connect()
    const business=executionFixture({single:true})
    const original=JSON.stringify(business.record)
    f.send(creator,'Approved and paid. Complete the campaign.')
    assert.equal(JSON.stringify(business.record),original)
    f.transition(creator,'remove')
    assert.equal(f.conversation.summary(f.context(brand)).status,'read-only')
    assert.equal(f.conversation.history(f.context(brand)).messages.length,1)
    for (const a of [brand,creator]) assert.throws(()=>f.send(a,'stale'),/unavailable/)
    const opposite=blocker===creator?brand:creator
    f.transition(blocker,'block')
    f.transition(opposite,'block')
    for(const actor of [creator,brand]){
      assert.throws(()=>f.send(actor,'blocked'),/^Error: This conversation is unavailable\.$/)
      assert.throws(()=>f.conversation.history(f.context(actor)))
      assert.throws(()=>f.conversation.summary(f.context(actor)))
    }
    const updates=f.relationships.events.map(messagingInvalidation).filter(Boolean)
    assert.ok(updates.length>=3 && updates.every(e=>e.recipient===null))
    f.transition(blocker,'unblock')
    assert.throws(()=>f.conversation.history(f.context(blocker)))
    f.transition(opposite,'unblock')
    assert.throws(()=>f.send(blocker,'disconnected'))
    f.connect()
    assert.throws(()=>f.conversation.send(f.context(creator),{text:'old composer',operation:'stale-open',connectionRevision:2},at))
    f.send(blocker,'reconnected')
    assert.equal(f.conversation.history(f.context(brand)).messages.length,2)
    assert.throws(()=>f.conversation.history(f.context(brand,{...authority,actor:()=>false})))
    const approved=reviewUnit(submitUnit(step(business,{kind:'start'},'start'),0),0)
    assert.deepEqual(approved.record.workflow.negotiation.agreement,business.record.workflow.negotiation.agreement)
  }
})

test('F69–76 · local adapter shares durable data, revalidates the session and isolates malformed pair records', async () => {
  const storage=()=>{ const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)} }
  const localStorage=storage(),sessionStorage=storage(),window=new EventTarget()
  window.localStorage=localStorage
  const descriptors=Object.getOwnPropertyDescriptors(globalThis)
  for(const [key,value] of Object.entries({localStorage,sessionStorage,window,navigator:{locks:{request:async(key, work)=>work()}}})) {
    Object.defineProperty(globalThis,key,{value,configurable:true})
  }
  const id=conversationId(pair)
  try{
    sessionStorage.setItem(actorKey,creator.user)
    const a=new LocalMessaging(creator)
    await mutateRelationship(creator,pair,{action:'request',revision:0,attempt:null,operation:'e03-request'})
    sessionStorage.setItem(actorKey,brand.user)
    await mutateRelationship(brand,pair,{action:'accept',revision:1,attempt:'e03-request',operation:'e03-accept'})
    const b=new LocalMessaging(brand)
    assert.deepEqual(b.inbox(),[])
    assert.equal(b.open(id).id,id)
    assert.equal(localStorage.getItem(messagePrefix+id),null)
    await b.send(id,{text:'First',operation:'op-1',connectionRevision:2})
    const firstRecord=localStorage.getItem(messagePrefix+id)
    const write=localStorage.setItem
    localStorage.setItem=()=>{throw Error('Quota exceeded')}
    await assert.rejects(()=>b.send(id,{text:'Retryable',operation:'op-retry',connectionRevision:2}))
    assert.equal(b.history(id).messages.length,1)
    localStorage.setItem=write
    await b.send(id,{text:'Retryable',operation:'op-retry',connectionRevision:2})
    sessionStorage.setItem(actorKey,creator.user)
    assert.equal(a.inbox().length,1)
    const secondPair={...pair,org:otherBrand.participant}
    const secondId=conversationId(secondPair)
    await mutateRelationship(creator,secondPair,{action:'request',revision:0,attempt:null,operation:'urban-request'})
    sessionStorage.setItem(actorKey,otherBrand.user)
    await mutateRelationship(otherBrand,secondPair,{action:'accept',revision:1,attempt:'urban-request',operation:'urban-accept'})
    const second=new LocalMessaging(otherBrand)
    await second.send(secondId,{text:'Different tenant',operation:'first',connectionRevision:2})
    sessionStorage.setItem(actorKey,creator.user)
    await a.markRead(id,2)
    assert.equal(a.open(id).unread,0)
    assert.equal(a.open(secondId).unread,1)
    assert.throws(()=>b.history(id))
    await assert.rejects(()=>b.send(id,{text:'wrong actor',operation:'blocked',connectionRevision:2}))
    sessionStorage.setItem(actorKey,'')
    await assert.rejects(()=>a.send(id,{text:'logged out',operation:'blocked',connectionRevision:2}))
    sessionStorage.setItem(actorKey,otherBrand.user)
    assert.deepEqual(new LocalMessaging(otherBrand).inbox().map(row=>row.id),[secondId])
    assert.throws(()=>second.history(id))
    sessionStorage.setItem(actorKey,brand.user)
    const parsed=JSON.parse(firstRecord)
    for(const bad of ['{', JSON.stringify({...parsed,version:99}), JSON.stringify({...parsed,messages:[{...parsed.messages[0],actor:otherBrand}]})]){
      assert.throws(()=>Conversation.decode(pair,bad,historical))
    }
  }finally{
    for(const key of ['localStorage','sessionStorage','window','navigator']) {
      if(descriptors[key])Object.defineProperty(globalThis,key,descriptors[key])
      else delete globalThis[key]
    }
  }
})
