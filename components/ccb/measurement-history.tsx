import {useMemo,useState} from 'react'
import {followerHistory} from '@/lib/instagram/observation-history'
import type {Connected} from '@/lib/instagram/prepare'
import {indiaDay} from '@/lib/foundation/professional'
export function MeasurementHistory({data}:{data:Connected}){
 const points=useMemo(()=>followerHistory(data.balances,Date.now()),[data])
 const [offset,move]=useState(0),[from,choose]=useState('')
 const result=points.filter(p=>!from||indiaDay(new Date(p.at))>=from)
 return <details className="panel panel-spaced"><summary>Follower measurement history</summary>
 <p>Change is from the preceding observation, including one before the selected date. Gaps are not daily growth. Target gaps use today’s active goal.</p>
 <label>From (IST)<input type="date" value={from} onChange={e=>{choose(e.target.value);move(0)}}/></label>
 {result.length<2&&<p>Two comparable observations are needed to show change in this period.</p>}
 {result.slice(offset,offset+10).map(p=><article key={p.at}><strong>{new Date(p.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</strong>
 <p>Followers {p.value??'unavailable'} · Change {p.change??'unavailable'}</p>
 {data.goals.filter(g=>g.status==='active'&&g.start<=indiaDay(new Date(p.at))).map(g=><p key={g.id}>Target {g.target} · Remaining {p.value===null?'unavailable':Math.max(0,g.target-p.value)}</p>)}</article>)}
 {offset>0&&<button className="small-button" onClick={()=>move(offset-10)}>Newer observations</button>}
 {result.length>offset+10&&<button className="small-button" onClick={()=>move(offset+10)}>Older observations</button>}</details>
}

