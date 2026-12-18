import { isReleasedWorkspacePage } from '@/lib/release-scope'

export function WorkspaceTabs<T extends string>({label,items,active,onSelect,locked,currentLabel}:{
 label:string;currentLabel?:string;items:readonly T[];active:T;onSelect:(item:T)=>void;locked?:(item:T)=>boolean
}){
 const available=items.filter(isReleasedWorkspacePage)
 return <><label className="tab-picker">{label}
  <select value={currentLabel?"":active} onChange={event=>onSelect(event.target.value as T)}>
    {currentLabel&&<option value="" disabled>{currentLabel}</option>}
    {available.map(item=><option key={item} value={item}>{item}{locked?.(item)&&' (Locked)'}</option>)}
  </select>
 </label><div className="toolkit-tabs" role="tablist" aria-label={label} onKeyDown={e=>{
    const nodes=Array.from(e.currentTarget.querySelectorAll('button'))
    const i=nodes.indexOf(e.target as HTMLButtonElement)
    if(i<0||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
    e.preventDefault()
    nodes[e.key==='Home'?0:e.key==='End'?nodes.length-1:(i+(e.key==='ArrowLeft'?-1:1)+nodes.length)%nodes.length]?.focus()
  }}>
  {available.map(item=><button role="tab" type="button" aria-selected={active===item} className={active===item?'selected':''} key={item} onClick={()=>onSelect(item)}>{item}{locked?.(item) && ' (Locked)'}</button>)}
 </div></>
}
