import {useId} from 'react'
import {ArrowDownRight,ArrowUpRight,Table2} from 'lucide-react'
import {comparisonScale,periodLabels,changeLabel,type PeriodValue} from '@/lib/instagram/period-display'

const count=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2})
function Change({row}:{row:PeriodValue}){
 const direction=row.change==null||row.change===0?'flat':row.change>0?'up':'down'
 const Icon=direction==='up'?ArrowUpRight:ArrowDownRight
 return <span className="period-change" data-direction={direction}>
  {direction!=='flat'&&<Icon size={15} aria-hidden="true"/>}
  {changeLabel(row)}
 </span>
}

export function PeriodComparison({rows,days,today,metric,note,independent=false}:{
 rows:PeriodValue[];days:number;today:string;metric:string;note?:string;independent?:boolean
}){
 const title=useId()
 const labels=periodLabels(today,days)
 const limit=comparisonScale(rows)
 const available=rows.some(r=>r.prior!=null)
 return <section className="period-view" aria-labelledby={title}>
  <div className="period-caption"><h3 id={title}>{metric}</h3><span>Complete days &middot; IST</span></div>
  <div className="period-key">
   <span><i/>Current <b>{labels.current}</b></span>
   {available&&<span><i/>Prior <b>{labels.prior}</b></span>}
  </div>

  <ul className="period-plot">
   {rows.map(row=>{
    const max=independent?comparisonScale([row]):limit
    return <li key={row.label}>
     <div className="period-label"><strong>{row.label}</strong>{available&&<Change row={row}/>}</div>
     {(['value','prior'] as const).map(field=>{
      const value=row[field],now=field==='value'
      if(!now&&!available)return null
      const label=now?'Current':'Prior'
      const text=value==null?'Unavailable':count.format(value)
      return <div className="period-pair" key={field} title={row.label+' · '+label+' · '+text}>
       <span className="sr-only">{label} </span>
       <div aria-hidden="true">{value!=null&&<i style={{width:value/max*100+'%'}}/>}</div><span>{text}</span>
      </div>
     })}
    </li>
   })}
  </ul>
  {note&&<p className="chart-context">{note}{independent&&' Scales vary by row.'}</p>}
  {available?<details className="period-data">
   <summary><Table2 size={16} aria-hidden="true"/>Compare with the preceding {days} days</summary>
   <div className="table-wrap">
    <table aria-label={metric+' for consecutive '+days+' day periods'} role="table">
     <thead role="rowgroup"><tr role="row">{['Measure','Prior','Current','Change'].map(h=><th key={h} role="columnheader" scope="col">{h}</th>)}</tr></thead>
     <tbody role="rowgroup">{rows.map(row=><tr role="row" key={row.label}>
      <th role="rowheader" scope="row">{row.label}</th>
      <td role="cell"><span aria-hidden="true">Prior</span>{row.prior==null?'Unavailable':count.format(row.prior)}</td>
      <td role="cell"><span aria-hidden="true">Current</span>{count.format(row.value)}</td>
      <td role="cell"><span aria-hidden="true">Change</span><Change row={row}/></td>
     </tr>)}</tbody>
    </table>
   </div>
   {rows.some(r=>r.prior===0)&&<p>A percentage change needs a prior value above zero.</p>}
  </details>:<p>No prior observation for the preceding {days} days.</p>}
 </section>
}