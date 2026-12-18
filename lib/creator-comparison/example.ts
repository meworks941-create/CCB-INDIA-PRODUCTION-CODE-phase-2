import { discloseMetrics, type MetricEvidence } from '../portfolio-disclosure.ts'
import type { PortfolioProjection } from '../portfolio-projection'
import type { ComparisonProfile } from './model.ts'

export const exampleDate = '2026-12-09'

/** Isolated examples with clearly fictional identities and evidence. Never registered in Brand storage. */
export function comparisonExample(): Map<string,ComparisonProfile> {
  return new Map(['Juniper Studio','Lotus Media','Monsoon Works'].map((name,index)=>{
    const id = 'example-' + index
    const shortWindow = index === 2
    const scope = { accountId:id,provenance:'measured',observedOn:'2026-12-08',windowStart:shortWindow?'2026-12-02':'2026-11-09',
      windowEndExclusive:exampleDate,windowDays:shortWindow?7:30,scope:'organic',zone:'Asia/Kolkata' } as const
    const evidence: MetricEvidence[] = [
      {...scope,metric:'engagementPerReach',denominator:1000,value:[5.2,3.4,6.1][index]},
      {...scope,metric:'formatViews',format:'Reels',evidenceCount:5,value:[6000,5300,5200][index]},
      {...scope,metric:'audienceCountries',value:null,complete:true,distribution:[{label:'India',share:index===0?.6:.5},{label:'Other',share:index===0?.4:.5}]},
    ]
    const metrics=discloseMetrics({ownerId:id,viewerRole:'brand',surface:'brand-profile',published:true,selected:evidence.map(row=>row.metric),evidence,asOf:exampleDate})
    const handle='@example'+index
    const portfolio:PortfolioProjection={name,handle,headline:'Fictional worked example',categories:['Education'],languages:['English'],skills:['Editing'],
      services:['Reels'],projects:[],collaborations:[],metrics,sections:['expertise','services','analytics']}
    const row:ComparisonProfile['row']={id,name,handle,source:'published',description:'Fictional worked example',
      fields:{category:portfolio.categories,language:portfolio.languages,skill:portfolio.skills,service:portfolio.services,location:[],availability:[]},values:{},audience:{}}
    return [id,{row,portfolio:{metrics,collaborations:[]},commercial:{quote:{amount:index===0?10000:12000,currency:'INR',unit:shortWindow?'per-campaign':'per-reel'}}}]
  }))
}
