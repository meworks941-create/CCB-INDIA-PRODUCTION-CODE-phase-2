import { normalizeBrief, type DraftRule } from './brief.ts'
import { assess, explain } from './scoring.ts'
import type { Candidate } from './features.ts'

// An isolated teaching fixture, never combined with discovery or persisted as a creator.
export function workedExample(){
  const example:Candidate={
    row:{id:'fixture-only',name:'Example studio',handle:'@example',source:'sample',description:'',
      fields:{category:[],skill:[],language:[],location:[],availability:[],service:[]},values:{engagement:7.5,reelViews:7000},
      audience:{audienceCountries:[{label:'India',share:.6},{label:'Other',share:.4}],audienceAges:[{label:'18–24',share:.5},{label:'Other',share:.5}]}},
    attributes:{skill:new Set(['editing','sound','writing','design'])},netGrowth:12,quote:{unit:'per-reel',currency:'INR',amount:10000},
  }
  const inputs:DraftRule[]=[
    {key:'skill',input:'editing,sound,writing,design,animation',mode:'preferred'},
    {key:'country',input:'India',mode:'preferred'},{key:'age',input:'18–24',mode:'preferred'},
    {key:'engagement',input:'10',mode:'preferred'},{key:'reel',input:'10000',mode:'preferred'},
    {key:'growth',input:'10',mode:'preferred'},{key:'price',input:'9000',mode:'preferred'},
  ]
  const match=assess([example],normalizeBrief(inputs),[],'2026-12-09')[0]
  return {score:match.score,details:explain(match)}
}

