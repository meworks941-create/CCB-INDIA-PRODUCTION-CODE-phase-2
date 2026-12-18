import { performance } from 'node:perf_hooks'
import { cpus, platform, arch } from 'node:os'
import { brandCreatorProfile, ownerBrandPreview } from '../lib/connections/projection.ts'
import { RelationshipIndex, permissions } from '../lib/connections/model.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio } from '../lib/portfolio-projection.ts'
import { portfolioOwner, currentPortfolio } from '../lib/portfolio-consumers.ts'
import { ReviewIndex, reviewPolicy } from '../lib/reputation/model.ts'
import { ModerationIndex } from '../lib/moderation/model.ts'

const now=new Date('2026-12-10T12:00:00.000Z'), at=now.getTime()
const owner={user:'creator-user',side:'creator',participant:portfolioOwner.id}
const brand={user:'brand-user',side:'brand',participant:'bench-org'}
const creatorParty={side:'creator',id:owner.participant}
const pair={creator:owner.participant,org:brand.participant}
const baseAuth={actor:()=>true,creator:()=>true,organization:()=>true}
const equal=(x,y)=>x===y
const settings={...initialPortfolioSettings(portfolioOwner.id),selectedSections:['expertise','analytics','collaborations'],
  selectedCollaborationIds:['bench-0'],selectedMetrics:['completedCollaborations']}
const publish=publishPortfolio(initialPortfolio,settings,portfolioOwner,[])
if(!publish.ok)throw Error('Fixture profile could not be published')
let counter=0
function measure(run,repeat=1){
  const values=[]
  for(let i=0;i<9;i++){
    const start=performance.now()
    for(let j=0;j<repeat;j++)counter+=Number(run(j))||0
    if(i>=2)values.push((performance.now()-start)/repeat)
  }
  values.sort((a,b)=>a-b)
  return {median:+values[3].toFixed(7),p95:+values.at(-1).toFixed(7)}
}
const rows=[]
for(const count of [100,1000,10000]){
  const reviews=new ReviewIndex(), cases=new ModerationIndex()
  const proofs=new Map()
  const collaborators=Array.from({length:count},(_,i)=>{
    const id='bench-'+i, creator=i%20===0?owner.participant:'creator-'+i
    const org='fixture-org-'+i, completedAt=at-reviewPolicy.publicationHoldMs
    const proof={creator,org,collaboration:id,evidence:'completion-'+i,completedAt}
    proofs.set(id,proof)
    reviews.submit(baseAuth,{user:'brand-'+i,side:'brand',participant:org},key=>proofs.get(key)??null,id,
      {rating:i%5+1,text:'Controlled published review',operation:'review-'+i},at)
    cases.submit({kind:'submit',id:'report-'+i,operation:'operation-'+i,reporter:{user:'brand-'+i,side:'brand',participant:org},
      target:{kind:'profile',party:{side:'creator',id:creator}},category:'privacy',proof:{party:{side:'creator',id:creator},
        evidence:[{kind:'profile',reference:creator,fact:'Professional profile'}]},explanation:'Controlled report '+i,at})
    if(i%20===1){
      const reviewer={reviewer:'fixture-reviewer'}
      cases.change(reviewer,{kind:'start',id:'report-'+i,actor:reviewer.reviewer,operation:'start-'+i,expected:1,at})
      cases.change(reviewer,{kind:'restrict-social',id:'report-'+i,actor:reviewer.reviewer,operation:'restrict-'+i,expected:2,at,
        reason:'Controlled restriction',notice:'Controlled notice'})
    }
    return {id,workflow:{lifecycle:'completed',ownerCreatorId:creator,scopeConfirmed:true,sourceKind:'internal',provenance:'accepted-application'}}
  })
  const input={portfolio:publish.value,studio:null,collaborations:collaborators}
  const resolve=id=>proofs.get(id)??null
  const prepared=reviews.reputation(resolve,at)
  const auth={...baseAuth,social:(side,id)=>!cases.socialRestricted({side,id})}
  const notConnected={actor:brand,auth,index:new RelationshipIndex()}
  const connected={actor:brand,auth,index:new RelationshipIndex()}
  connected.index.apply(auth,brand,pair,{action:'request',revision:0,attempt:null,operation:'request'},now.toISOString())
  connected.index.apply(auth,owner,pair,{action:'accept',revision:1,attempt:'request',operation:'accept'},now.toISOString())
  const revoked={...input,portfolio:{...input.portfolio,disclosure:{...settings,selectedMetrics:[]}}}
  const records=Array.from({length:count},(_,i)=>['creator-'+i, publish.value])
  records[0]=[owner.participant,publish.value]
  const lookup=new Map(records)
  const n=100
  const record={
    prepareIndexes:measure(()=>new Map(records).size+reviews.reputation(resolve,at).summary(creatorParty).count),
    canonicalLookup:measure(()=>!!lookup.get(owner.participant),3000),
    brandNotConnected:measure(()=>brandCreatorProfile(notConnected,input,now).portfolio.metrics.length,n),
    brandConnected:measure(()=>brandCreatorProfile(connected,input,now).portfolio.metrics.length,n),
    previewNotConnected:measure(()=>ownerBrandPreview(owner,auth,owner.participant,'not-connected',input,now).portfolio.metrics.length,n),
    previewConnected:measure(()=>ownerBrandPreview(owner,auth,owner.participant,'connected',input,now).portfolio.metrics.length,n),
    c14:measure(()=>currentPortfolio(input,'brand-profile',now).metrics.length,n),
    reputationSummary:measure(()=>prepared.summary(creatorParty).count,3000),
    moderation:measure(i=>cases.socialRestricted({side:'creator',id:'creator-'+(i%count)}),3000),
    actualScope:measure(()=>permissions(auth,brand,connected.index.get(pair)).visible,3000),
    switchMode:measure(i=>equal(ownerBrandPreview(owner,auth,owner.participant,i%2?'connected':'not-connected',input,now).access,'connected'),n),
    invalidate:measure(()=>ownerBrandPreview(owner,auth,owner.participant,'connected',revoked,now).portfolio.metrics.length,n),
  }
  rows.push({records:count,subjectReviews:prepared.summary(creatorParty).count,measurements:record})
}
console.log(JSON.stringify({environment:{node:process.version,os:platform(),arch:arch(),cpu:cpus()[0]?.model},units:'milliseconds',
  warmup:2,samples:7,rows},null,2))
if(!Number.isFinite(counter))throw Error('Invalid benchmark result')
