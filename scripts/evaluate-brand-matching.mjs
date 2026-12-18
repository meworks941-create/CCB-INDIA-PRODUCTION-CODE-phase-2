import { buildIndex,orderHits,retrieve } from '../lib/discovery/search.ts'
import { candidates,engagementCohort } from '../lib/brand-matching/features.ts'
import { normalizeBrief } from '../lib/brand-matching/brief.ts'
import { assess,rank } from '../lib/brand-matching/scoring.ts'
import { rankingQuality,sensitivity } from '../lib/brand-matching/evaluation.ts'

// Hand-authored editorial cases. The scenario grades are fixed before executing any ranker.
const examples=[
  ['a','Household budget lessons','Finance','education',1,6000,8000],
  ['b','Savings explainers','Finance','education',8,4500,2200],
  ['c','Travel on a budget','Travel','guides',6,18000,140000],
  ['d','Train travel guides','Travel','guides',3,12000,7800],
  ['e','Finance comedy','Finance','comedy',null,26000,120000],
  ['f','City food guide','Food','guides',5,9000,70000],
]
const index=buildIndex(examples.map(([id,name,category,skill,engagement,reelViews,followers])=>({id,name,handle:'@'+id,source:'sample',description:name,
  fields:{category:[category],skill:[skill],service:['Reels'],location:[],language:[],availability:[]},
  values:{engagement:engagement??undefined,reelViews,followers},audience:{}})))
const rows=candidates(index,null,'2026-12-09'),cohort=engagementCohort(rows)
for(const [category,skill,grades] of [['Finance','education',[3,3,1,0,0,0]],['Travel','guides',[0,0,2,3,0,1]]]){
  const brief=normalizeBrief([['category',category],['skill',skill],['engagement','5'],['reel','10000']].map(([key,input])=>({key,input,mode:'preferred'})))
  const matches=assess(rows,brief,cohort,'2026-12-09')
  const labels=new Map(examples.map(([id],i)=>[id,grades[i]]))
  const grade=order=>({order:order.slice(0,3),...rankingQuality(order,labels,3)})
  const text=retrieve(index,category)
  const study=sensitivity(rows,brief,cohort,'2026-12-09',3)
  const influential=study.perturbations.filter(x=>x.jaccard!==1||x.largestShifts.length)
  console.log(JSON.stringify({category,model:grade(rank(matches).filter(m=>m.group==='recommended').map(m=>m.id)),
    categoryOnly:grade([...rows].sort((a,b)=>Number(b.row.fields.category.includes(category))-Number(a.row.fields.category.includes(category))||a.row.id.localeCompare(b.row.id)).map(c=>c.row.id)),
    followers:grade(orderHits(retrieve(index,'').hits,'followers').map(h=>h.item.row.id)),text:grade(orderHits(text.hits,'relevance').map(h=>h.item.row.id)),
    alternative:study.alternative,influential:influential.map(x=>[x.group,x.change,x.jaccard,x.largestShifts[0]])}))
}
