// Trailing, non-overlapping seven-day windows. A gap invalidates the
// whole week. Never infer daily observations from period totals.
export function profileWeeks(points:readonly {date:string;value:number|null}[]){
 const weeks:{start:string;end:string;value:number|null}[]=[]
 for(let i=points.length;i>=7;i-=7){
  const week=points.slice(i-7,i)
  const first=Date.parse(week[0].date)
  const valid=week.every(({date,value},index)=>Date.parse(date)===first+index*86400000&&value!==null&&Number.isFinite(value)&&value>=0)
  weeks.unshift({start:week[0].date,end:week[6].date,value:valid?week.reduce((n,p)=>n+p.value!,0):null})
 }
 return weeks
}
