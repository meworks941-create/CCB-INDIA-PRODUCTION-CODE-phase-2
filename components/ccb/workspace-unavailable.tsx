import { ArrowRight, Database } from 'lucide-react'

export function UnavailablePanel({title,detail,action,onAction,columns}:{
 title:string;detail:string;action?:string;onAction?:()=>void;columns?:readonly string[]
}){
 return <section className="panel">
  <div className="panel-head"><h2 className="panel-title">{title}</h2>
   {action && <button className="text-action" disabled={!onAction} onClick={onAction}>{action}<ArrowRight size={13} aria-hidden="true"/></button>}
  </div>
  {columns && <div className="table-wrap"><table className="data-table"><thead><tr>{columns.map(column=><th key={column}>{column}</th>)}</tr></thead>
   <tbody><tr><td colSpan={columns.length}>{detail}</td></tr></tbody></table></div>}
  {!columns && <div className="b01-compact-empty"><Database size={16} aria-hidden="true"/><span>{detail}</span></div>}
 </section>
}
