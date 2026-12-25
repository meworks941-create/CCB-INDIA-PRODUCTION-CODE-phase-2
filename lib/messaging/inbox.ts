// Use device-local calendar boundaries, including DST changes.
export function messageDate(value:string|Date,now=new Date(),separator=false){
 const date=new Date(value)
 if(!Number.isFinite(date.getTime()))return ''
 const day=(d:Date)=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
 const difference=(day(now)-day(date))/86400000
 if(!difference)return separator?'Today':messageClock.format(date)
 if(difference===1)return 'Yesterday'
 return date.toLocaleDateString('en-IN',difference>1&&difference<7&&!separator?{weekday:'short'}:
  {day:'numeric',month:'short',year:date.getFullYear()!==now.getFullYear()?'numeric':undefined})
}
export const messageClock=new Intl.DateTimeFormat('en-IN',{hour:'numeric',minute:'2-digit',hour12:true})

export type Draft={text:string;operation?:{body:string;id:string};error?:string;pending?:boolean}
export function sendAttempt(draft:Draft,body:string){
 return draft.operation?.body===body?draft.operation:{body,id:crypto.randomUUID()}
}
export function insertEmoji(text:string,start:number,end:number,emoji:string,limit:number){
 const value=text.slice(0,start)+emoji+text.slice(end)
 return value.length<=limit?{text:value,caret:start+emoji.length}:null
}
