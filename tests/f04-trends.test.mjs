// Frozen pre-66 comparison. All eight original cases run without a network transport.
import test from 'node:test'
import assert from 'node:assert/strict'
import {retrieve,source,parseFeed,Pause} from './f04-legacy/rss.ts'
import {classify} from './f04-legacy/topics.ts'
import {rank} from './f04-legacy/rank.ts'
import {RegionalReader,cadence} from './f04-legacy/worker.ts'

const at=Date.parse('2026-11-23T08:00:00Z')
const wrap=items=>'<rss xmlns:ht="https://trends.google.com/trending/rss"><channel><link>'+source('IN')+'</link>'+items+'</channel></rss>'
const topic=(title,value='100+',date=at)=>'<item><title>'+title+'</title><ht:approx_traffic>'+value+'</ht:approx_traffic><pubDate>'+new Date(date).toUTCString()+'</pubDate></item>'
const feed=parseFeed(wrap(['Education','Football','Technology','Music','Travel','Health'].map(s=>topic(s)).join('')),'IN',at)
const empty={profile:'',marketShare:null,posts:[],window:null}

test('F04 restricts endpoint, redirects, content type, size, XML and region',async()=>{
 for(const geo of ['XX','IN&x=1','constructor',null,'__proto__'])assert.throws(()=>source(geo))
 for(const s of ['','<bad>',wrap(''),wrap(topic('A','9+',at-8*86400000)),wrap(topic('B','1+',at+900000)),wrap(topic('&lt;script&gt;')),'<!DOCTYPE rss>'+wrap(topic('Bad'))])assert.throws(()=>parseFeed(s,'IN',at))
 assert.throws(()=>parseFeed(wrap(topic('Local')),'US',at))
 await assert.rejects(retrieve('GB',async()=>new Response('<html>')))
 await assert.rejects(retrieve('GB',async()=>new Response('x'.repeat(524289),{headers:{'content-type':'text/xml'}})))
 const result=await retrieve('IN',async(url,options)=>{
  assert.equal(url,'https://trends.google.com/trending/rss?geo=IN')
  assert.equal(options.redirect,'error')
  assert.equal(options.cache,'no-store')
  assert.equal(options.credentials,'omit')
  return new Response(wrap('<item><title>Test</title></item>'),{headers:{'content-type':'text/xml'}})
 })
 assert.equal(result.items[0].traffic,null)
 assert.equal(result.items[0].published,null)
})
test('F04 handles untrusted news, equivalent topics, traffic floors and ambiguity',()=>{
 const news=url=>'<ht:news_item><ht:news_item_title>Title &amp; context</ht:news_item_title><ht:news_item_url>'+url+'</ht:news_item_url></ht:news_item>'
 const xml=wrap(topic('क्रिकेट score','1.2M+').replace('</item>',[...['https://127.0.0.1/','https://user@domain.org','javascript:foo','http://example.org','https://example.org/article'].map(news),'</item>'].join(''))+topic('क्रिकेट SCORE!','99+')+topic('Unknown','unavailable'))
 const {items}=parseFeed(xml,'IN',at)
 assert.equal(items.length,2)
 assert.equal(items[0].traffic,1200000)
 assert.equal(items[0].category,'sports')
 assert.equal(items[0].news.length,1)
 assert.equal(items[1].traffic,null)
 assert.equal(classify('సినిమా'),'entertainment')
 assert.equal(classify('news sports'),'other')
 assert.equal(classify('unknown',['cricket','cricket match']),'sports')
})
test('F04 isolates profiles and falls back to general searches without a manufactured score',()=>{
 const result=rank(feed,empty,at)
 assert.equal(result.top.length,5)
 assert.ok(result.items.every(t=>t.score===null&&t.format===null))
 for(const profile of ['Travel','Health','Education']){
  const r=rank(feed,{...empty,profile},at)
  assert.equal(r.top[0],profile)
  assert.ok(r.items.every(t=>t.score>=0&&t.score<=100))
 }
 assert.deepEqual(rank(feed,empty,at),result)
})
test('F04 uses median post observations with a three-post floor and topic evidence',()=>{
 const posts=[60,75,2000].map(views=>({category:'education',text:'education',format:'carousel',views,engagement:2}))
 const r=rank(feed,{...empty,marketShare:.3,posts},at)
 const item=r.items.find(t=>t.title==='Education')
 assert.deepEqual(item.format,{format:'carousel',count:3,views:75,basis:'topic'})
 assert.ok(item.factors.some(f=>f.label.includes('engagement')))
 assert.equal(rank(feed,{...empty,posts:posts.slice(0,2)},at).items[0].format,null)
})
test('F04 shares concurrent work, drops expired data, recovers and refills after restart',async()=>{
 let now=at,calls=0
 const reader=new RegionalReader(async()=>{if(++calls===2)throw Error('timeout');return {...feed,retrieved:now}},()=>now,1800000)
 assert.equal(cadence('1'),1800000)
 assert.equal(cadence('15'),900000)
 const reads=await Promise.all(Array.from({length:100},()=>reader.read('IN')))
 assert.equal(calls,1)
 assert.ok(reads.every(r=>r.feed.retrieved===at))
 now+=1800000
 assert.equal((await reader.read('IN')).feed,null)
 await reader.read('IN')
 assert.equal(calls,2)
 now+=60000
 assert.equal((await reader.read('IN')).feed.retrieved,now)
 const fresh=new RegionalReader(async()=>({...feed,retrieved:now+4000}))
 assert.equal((await fresh.read('IN')).feed.retrieved,now+4000)
})
test('F04 respects rate limits across regions',async()=>{
 let now=at,calls=0
 const reader=new RegionalReader(async()=>{calls++;throw Object.assign(new Pause(),{delay:3600000})},()=>now)
 await reader.read('IN')
 now+=3599000
 await reader.read('US')
 assert.equal(calls,1)
 now+=1000
 await reader.read('US')
 assert.equal(calls,2)
})

test('F04 startup scheduler refreshes ten markets without a visitor and ignores duplicate registrations',async t=>{
 const {startTrendWorker}=await import('./f04-legacy/worker.ts')
 t.mock.timers.enable({apis:['setTimeout']})
 let now=at
 const calls=[]
 globalThis.ccbRegionalReader=new RegionalReader(async geo=>{calls.push(geo);return {...feed,geo,retrieved:now}},()=>now,1800000)
 try{
  startTrendWorker()
  startTrendWorker()
  const settle=()=>new Promise(r=>setImmediate(r))
  await settle()
  for(let i=0;i<10;i++){t.mock.timers.tick(3000);await settle()}
  assert.equal(new Set(calls).size,10)
  assert.equal(calls.length,10)
  now+=1800000
  for(let i=0;i<10;i++){t.mock.timers.tick(3000);await settle()}
  assert.equal(calls.length,20)
  assert.equal((await globalThis.ccbRegionalReader.read('IN')).feed.retrieved,now)
  assert.equal(calls.length,20)
 }finally{
  clearTimeout(globalThis.ccbTrendTimer)
  delete globalThis.ccbTrendTimer
  delete globalThis.ccbRegionalReader
 }
})

test('F04 infers a subject from two publisher sections without treating general news paths as evidence',()=>{
 const story=(id,section)=>'<ht:news_item><ht:news_item_title>Update '+id+'</ht:news_item_title><ht:news_item_url>https://news.example.org/'+section+'/'+id+'?category=finance</ht:news_item_url></ht:news_item>'
 const category=(a,b)=>parseFeed(wrap(topic('A name').replace('</item>',story(1,a)+story(2,b)+'</item>')),'IN',at).items[0].category
 assert.equal(category('sports','cricket'),'sports')
 assert.equal(category('sports','film'),'other')
 assert.equal(category('news','latest-news'),'other')
})
