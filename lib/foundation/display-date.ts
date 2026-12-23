// A civil day has no UTC offset. Convert only timestamped events to the display zone.
export function displayDate(value:string,zone='Asia/Kolkata',withTime=false){
 const day=/^\d{4}-\d{2}-\d{2}$/.test(value)
 if(!day&&!/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:?\d{2})$/.test(value))return '—'
 const date=new Date(value)
 if(!Number.isFinite(date.getTime())||day&&date.toISOString().slice(0,10)!==value)return '—'
 const timeZone=day?'UTC':zone
 const label=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone}).format(date)
 return !day&&withTime?label+' · '+new Intl.DateTimeFormat('en-IN',{hour:'numeric',minute:'2-digit',timeZone}).format(date):label
}
