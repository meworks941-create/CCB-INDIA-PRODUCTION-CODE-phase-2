'use client'
import {useId,useState} from 'react'
import './audience-columns.css'

const labels={age:'Age',gender:'Gender',city:'City',country:'Country'}
export type AudienceGroup={
 dimension:string
 period:string
 rows:{label:string;share:number;count?:number}[]
}
const percent=new Intl.NumberFormat('en-IN',{style:'percent',maximumFractionDigits:2})
const number=new Intl.NumberFormat('en-IN')

// Callers own eligibility, population and denominator. Never turn a label
// or a partial list into a new percentage.
export function AudienceColumns({groups,owner=false,focus,highlights}:{
 groups:AudienceGroup[];owner?:boolean;focus?:string
 highlights?:Partial<Record<keyof typeof labels,string>>
}){
 const [active,set]=useState('')
 const [expanded,expand]=useState<string[]>([])
 const id=useId()
 return <div className="aud-columns">
  {Object.entries(labels).map(([dimension,title])=>{
   const group=groups.find(g=>g.dimension===dimension)
   const rows=group?.rows.filter(r=>Number.isFinite(r.share)&&r.share>=0&&r.share<=1)??[]
   if(focus&&focus!==dimension)return null
   const leader=highlights?.[dimension as keyof typeof labels]
   if(!rows.length&&!owner&&!highlights)return null
   const peak=Math.max(...rows.map(r=>r.share))
   const open=expanded.includes(dimension)
   const limit=dimension==='age'?8:5
   return <section key={dimension} className="aud-column" data-selected={focus===dimension}>
    <h4>{title}</h4>
    {!rows.length?leader?<dl className="aud-highlight">
      <dt>{dimension==='age'?'Largest adult age group':'Leading country'}</dt>
      <dd>{leader}</dd>
     </dl>:<small>{owner?'Not reported':'Unavailable'}</small>:<>
     <small>{group!.period}</small>
     {rows.slice(0,open?undefined:limit).map(({label,share,count},i)=>{
      const key=id+dimension+i
      const value=percent.format(share)
      return <button key={key} className="aud-value" type="button" data-leader={share===peak&&peak>0}
       aria-describedby={active===key?key:undefined}
       onPointerEnter={()=>set(key)} onPointerLeave={()=>set('')} onClick={()=>set(key)}
       onFocus={()=>set(key)} onBlur={()=>set('')} onKeyDown={event=>{if(event.key==='Escape'&&active){event.preventDefault();event.stopPropagation();set('')}}}>
       <span>{label}</span><strong>{value}</strong>
       <i aria-hidden><b style={{width:share*100+'%'}}/></i>
       {active===key&&<span role="tooltip" id={key}>{label} · {value}{count!=null?' · '+number.format(count)+' reported':''} · {group!.period}</span>}
      </button>
     })}
     {rows.length>limit&&<button type="button" className="aud-more" aria-expanded={open} onClick={()=>expand(open?expanded.filter(k=>k!==dimension):[...expanded,dimension])}>{open?'Show fewer':'Show all '+rows.length}</button>}
    </>}
   </section>
  })}
 </div>
}
