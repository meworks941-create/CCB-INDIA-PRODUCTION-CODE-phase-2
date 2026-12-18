import type { ComparisonProfile } from '../creator-comparison/model'
import { discloseMetrics, type MetricEvidence } from '../portfolio-disclosure.ts'
import { dayNumber, isoDay } from '../growth/contracts.ts'
import { releaseDetails } from './disclosure.ts'
import { evaluateExample, prepareEvaluation } from './model.ts'

export const exampleDay='2026-12-09', exampleBrand='B05 fictional example'
export function exampleDirectory(size=12) {
  const directory=new Map<string,ComparisonProfile>()
  for (let i=0;i<size;i++) {
    const id='b05-example-'+i, today=dayNumber(exampleDay)
    const content=[4000,5000,6000,7000,100000].map((value,j)=>({value,id:'post-'+j,
      title:'Example Reel '+(j+1),format:'reel' as const,publishedOn:isoDay(today-15+j),source:'Instagram reference' as const}))
    const common={accountId:id,provenance:'measured' as const,scope:'organic',zone:'Asia/Kolkata' as const,observedOn:isoDay(today-1)}
    const facts:MetricEvidence[]=[
      {...common,metric:'engagementPerReach',denominator:500,value:i===0?4:2+i/4,windowStart:isoDay(today-30),windowEndExclusive:exampleDay,windowDays:30},
      {...common,metric:'netGrowth',value:35,observedOn:exampleDay,windowStart:isoDay(today-7),windowEndExclusive:exampleDay,windowDays:7},
      {...common,metric:'audienceCountries',value:null,complete:true,distribution:[{label:'India',share:.7},{label:'Nepal',share:.2},{label:'Singapore',share:.1}]},
      ...content.map(p=>({...common,metric:'contentViews' as const,value:p.value,mediaId:p.id,observedOn:isoDay(dayNumber(p.publishedOn)+7),
        windowStart:p.publishedOn,windowEndExclusive:isoDay(dayNumber(p.publishedOn)+7),windowDays:7}))]
    const metrics=discloseMetrics({ownerId:id,viewerRole:'brand',surface:'brand-profile',published:true,
      selected:facts.map(x=>x.metric),contentIds:new Set(content.map(x=>x.id)),evidence:facts,asOf:exampleDay})
    const handle='@example'+i
    const grants=['growthTrend','postEngagement'] as const
    const safe={handle,metrics,content,sections:['analytics' as const]}
    const series=[0,2,4,7].map(offset=>({date:isoDay(today-7+offset),followers:100+offset*5}))
    const detail=i===0 ? releaseDetails({published:true,publishedSnapshot:{ownerId:id,handle,evaluationGrants:[...grants]},disclosure:{ownerId:id,evaluationGrants:[...grants]}},
      safe,id,exampleDay,{growth:{accountId:id,result:{status:'available',data:{zone:'Asia/Kolkata',current:{start:series[0].date,end:exampleDay,quality:{provenance:'measured'},series}}}},
        content:{account:id,status:'available',provenance:'measured',scope:'organic',zone:'Asia/Kolkata',options:{basis:168},cohort:content.map((p,j)=>({
          id:p.id,format:p.format,published:Date.parse(p.publishedOn),collected:Date.parse(p.publishedOn)+7*86400000,observed:true,ageHours:168,views:p.value,
          reach:[100,400,350,300,500][j],interactions:[10,10,null,null,null][j]}))}}) : undefined
    directory.set(id,{row:{id,name:i===0?'Marigold Studio':'Example studio '+i,handle:'@example'+i,source:'published',description:'',
      fields:{category:[],language:[],location:[],skill:[],service:[],availability:[]},values:{},audience:{}},
      portfolio:{metrics,content,collaborations:[],evaluationDetail:detail}})
  }
  return directory
}
export function workedEvaluation() {
  return evaluateExample(prepareEvaluation(exampleBrand,exampleDirectory(),exampleDay),'b05-example-0',{
    due:10,completed:10,timed:10,onTime:8,reviewed:10,revised:1})!
}

