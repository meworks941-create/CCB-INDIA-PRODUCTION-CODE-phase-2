import test from 'node:test'
import assert from 'node:assert/strict'
import { marketplaceCreators, verifiedCreatorProfile } from '../lib/ccb-data.ts'
import { currentPortfolio, portfolioOwner } from '../lib/portfolio-consumers.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio } from '../lib/portfolio-projection.ts'
import { analyzeGrowth } from '../lib/growth/engine.ts'
import { dayNumber, isoDay, definitions } from '../lib/growth/contracts.ts'
import { discloseMetrics, evaluateMetric } from '../lib/portfolio-disclosure.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { buildIndex, retrieve, orderHits, pageOf } from '../lib/discovery/search.ts'

const owner = verifiedCreatorProfile
const today = '2026-12-09'
const sample = (id,patch={}) => ({...marketplaceCreators[0],id,name:id,handle:'@'+id,...patch})
const profile = {name:'ఆశ Rao',handle:owner.handle,headline:'Visual stories',bio:'Local guide',categories:['Travel','Travel'],skills:['Editing'],languages:['తెలుగు'],services:['Reels'],location:'Pune',metrics:[]}
const dataset = (samples=[],p=profile,brand='FinEdge India') => buildIndex(discoveryRows(brand,samples,p,owner,today))
const ids = (index,q='',f={},sort='relevance') => orderHits(retrieve(index,q,f).hits,sort).map(h=>h.item.row.id)
const raw = {accountId:owner.id,provenance:'measured',observedOn:'2026-12-08',windowStart:'2026-11-09',windowEndExclusive:today,windowDays:30,scope:'organic'}
const rate = {...raw,metric:'engagementPerReach',value:0,denominator:200}
const audience = (metric,label) => ({...raw,metric,value:null,complete:true,distribution:[{label,share:.4},{label:'Other',share:.6}]})
const view = (evidence,selected=evidence.map(e=>e.metric)) => ({...profile,metrics:discloseMetrics({ownerId:owner.id,viewerRole:'brand',surface:'brand-profile',published:true,selected,evidence,asOf:today})})

test('F01–04 identity precedence, punctuation, scripts, aliases and repeated tokens',()=>{
  const index=dataset([sample('a',{name:'Moving Guide',handle:'@r.rao'}),sample('b',{name:'R.Rao'}),sample('c',{name:'R.Rao Life'})])
  assert.deepEqual(ids(index,'  @R.RAO  ').slice(0,3),['a','b','c'])
  assert.deepEqual(ids(index,'Moving Guide'),['a'])
  for (const q of ['ఆశ','telugu editing','తెలుగు editing','  EDITING editing ','guId visual','Reels']) assert.ok(ids(index,q).includes(owner.id))
  assert.deepEqual(ids(index,'moving moving'),ids(index,'moving'))
  assert.deepEqual(ids(index,'z'.repeat(10000)),[])
})
test('F05–06 inclusive ranges and OR within, AND across dimensions',()=>{
  const index=dataset([9999,10000,50000,50001].map((followers,i)=>sample('c'+i,{followers,category:i%2?'Food':'Finance',language:i===3?'Tamil':'Hindi'})),null)
  assert.deepEqual(ids(index,'',{choices:{category:['Food','Finance'],language:['Hindi']},ranges:{followers:{min:10000,max:50000}}}),['c1','c2'])
  for(const r of [{min:5,max:2},{min:NaN},{min:-1},{max:.5}]) assert.ok(retrieve(index,'',{ranges:{followers:r}}).error)
})
test('F07–09 measured zero, unavailable, scope, metric and exact reporting window',()=>{
  const query=p=>ids(dataset([sample('a')],p),'',{ranges:{engagement:{min:0}}})
  assert.deepEqual(query(view([rate])),[owner.id])
  for(const patch of [{metric:'growthPercent'},{denominator:0},{scope:'organic-and-paid'},{windowStart:'2026-12-02',windowDays:7},{accountId:'other'}]) assert.deepEqual(query(view([{...rate,...patch}])),[])
  assert.deepEqual(ids(dataset([] ,view([]))),[owner.id])
})
test('F10–12 independent follower marginals, inclusive share, separate creator city',()=>{
  const index=dataset([],view([audience('audienceCountries','India'),audience('audienceAges','18–24')]))
  const filters={choices:{location:['Pune']},audience:{audienceCountries:{label:'India',percent:40},audienceAges:{label:'18–24',percent:40}}}
  assert.deepEqual(ids(index,'',filters),[owner.id])
  assert.deepEqual(ids(index,'',{...filters,choices:{location:['India']}}),[])
  filters.audience.audienceCountries.percent=40.01
  assert.deepEqual(ids(index,'',filters),[])
  assert.deepEqual(Object.keys(index[0].row.audience).sort(),['audienceAges','audienceCountries'])
})
test('F13–14 revocation and hidden values are observationally identical for totals, ordering, facets and filters',()=>{
  const a=[sample('a')]
  const before=dataset(a,view([rate]))
  const denied=value=>dataset(a,view([{...rate,value}],[]))
  assert.equal(ids(before,'',{ranges:{engagement:{min:0}}}).length,1)
  assert.deepEqual(ids(denied(0),'',{ranges:{engagement:{min:0}}}),[])
  for(const q of ['','0','private']) assert.deepEqual(retrieve(denied(0),q),retrieve(denied(150),q))
  assert.deepEqual(ids(denied(0),'',{},'engagement'),ids(denied(150),'',{},'engagement'))
})
test('F15–17 unpublished, invalid Brand, ambiguous identities and foreign accounts',()=>{
  const a=sample('a')
  assert.deepEqual(ids(dataset([a,a],null)),['a'])
  assert.deepEqual(ids(dataset([a,{...a,name:'conflict'}],null)),[])
  assert.deepEqual(ids(dataset([a,sample('b',{handle:a.handle})],null)),[])
  assert.deepEqual(ids(dataset([owner],{...profile,handle:'@other'})),[])
  assert.deepEqual(ids(dataset([a],profile,' ')),[])
  assert.deepEqual(ids(dataset([],view([{...rate,accountId:'other'}])),'',{ranges:{engagement:{min:0}}}),[])
})
test('F18–19 only declared availability and comparable demo listings, free vs missing',()=>{
  const index=dataset([sample('a',{rate:0,availability:'Limited'}),sample('b',{rate:22000})])
  assert.deepEqual(ids(index,'',{choices:{availability:['Limited']},ranges:{rate:{max:0}}}),['a'])
  assert.deepEqual(ids(index,'under ₹20k'),['a'])
  assert.deepEqual(ids(index,'',{ranges:{rate:{min:0}}}),['a','b'])
})
test('F20–23 stable ordering, bounded pagination, distinct disjunctive facets, reset',()=>{
  const samples=Array.from({length:19},(_,i)=>sample('c'+i,{name:'Same'}))
  const idx=dataset(samples), other=dataset([...samples].reverse())
  const hits=orderHits(retrieve(idx,'').hits,'name')
  assert.deepEqual(ids(idx),ids(other))
  assert.deepEqual([1,2,3].flatMap(p=>pageOf(hits,p).rows),hits)
  assert.equal(pageOf(hits,999).page,3)
  assert.equal(pageOf([],1).pages,0)
  assert.equal(retrieve(idx,'',{choices:{category:['Finance']}}).facets.category.get('Travel'),1)
  assert.equal(ids(idx,'nothere').length,0)
  assert.equal(ids(idx,'!!!').length,20)
})
test('F24–25 retention, insufficient audience evidence, upstream suppression and private field allowlist',()=>{
  const old={...rate,observedOn:'2026-10-01'}
  assert.equal(evaluateMetric(old,owner.id,today).reason,'stale')
  assert.equal(evaluateMetric({...audience('audienceCities','Pune'),complete:false},owner.id,today).reason,'invalid-distribution')
  const index=dataset([],{...view([old]),email:'secretword',diagnostics:'secretword',projects:['secretword'],collaborations:['secretword']})
  assert.deepEqual(ids(index,'secretword'),[])
  assert.ok(!JSON.stringify(index).includes('secretword'))
  assert.deepEqual(ids(index,'',{ranges:{engagement:{min:0}}}),[])
})
test('F27 deterministic ten-thousand creator workload',()=>{
  const rows=Array.from({length:10000},(_,i)=>sample('c'+i,{category:i%2?'Food':'Finance'}))
  const f={choices:{category:['Food']}}
  const a=ids(dataset(rows,null),'',f)
  assert.equal(a.length,5000)
  assert.deepEqual(a,ids(dataset(rows.reverse(),null),'',f))
})
test('content and account performance retain distinct units, evidence and periods',()=>{
  const evidence=[{...raw,metric:'views',value:800},{...raw,metric:'reach',value:600},{...raw,metric:'formatViews',format:'Reels',evidenceCount:3,value:12.5}]
  const row=dataset([],view(evidence))[0].row
  assert.deepEqual(row.values,{views:800,reach:600,reelViews:12.5})
  assert.equal(dataset([],view([{...evidence[2],evidenceCount:2}]))[0].row.values.reelViews,undefined)
})

test('F14/F26 real growth selector through publication, Brand search, policy revocation and unpublication',()=>{
  const settings = {...initialPortfolioSettings(owner.id),selectedSections:['expertise','analytics'],selectedMetrics:['followers']}
  const publication = publishPortfolio(initialPortfolio,settings,portfolioOwner,[])
  assert.ok(publication.ok)
  const context = { account:owner.id, provenance:'measured', source:'controlled fixture', zone:'UTC' }
  const observations = Array.from({length:8},(_,i)=>{
    const date = isoDay(dayNumber(today)-7+i)
    return {...context,metric:'followers',unit:definitions.followers[0],aggregation:definitions.followers[1],
      scope:'account',version:1,start:date,end:date,observedAt:date+'T00:00:00Z',availability:'available',value:65+i*5}
  })
  const analytics = {growth:{accountId:owner.id,result:analyzeGrowth(observations,context,today,7)}}
  const directory = portfolio => dataset([],currentPortfolio({portfolio,analytics,studio:null,collaborations:[]},'brand-profile',new Date(today+'T05:00Z')))
  const restricted = { ...publication.value,disclosure:{...settings,selectedMetrics:[]} }
  const threshold = {ranges:{followers:{min:100,max:100}}}
  assert.deepEqual(ids(directory(publication.value),'',threshold),[owner.id])
  assert.deepEqual(ids(directory(restricted),'',threshold),[])
  assert.deepEqual(ids(directory(restricted),'telugu'),[owner.id])
  assert.deepEqual(ids(directory({...restricted,published:false}),'telugu'),[])
})
test('language and category aliases collapse facet options while retaining original display',()=>{
  const idx = dataset([sample('a',{language:'Hindi',category:'Technology'})],{...profile,languages:['हिन्दी','Hindi'],categories:['Tech']})
  const result = retrieve(idx,'',{choices:{category:['Technology'],language:['Hindi']}})
  assert.equal(result.hits.length,2)
  assert.equal(result.facets.language.get('Hindi'),2)
  assert.deepEqual(idx.find(item=>item.row.id===owner.id).row.fields.language,['हिन्दी','Hindi'])
})

