import type {NetworkPerson} from '../foundation/social-model.ts'

// P03 orders by unique participant id and returns a 21st lookahead row.
// Bound both memory and P11's batch of consent checks to 500 identities.
export async function discoveryBatch(after:string|null,read:(cursor:string|null)=>Promise<NetworkPerson[]>){
 const rows:NetworkPerson[]=[]
 const seen=new Set<string>()
 let cursor=after
 while(rows.length<500){
  const page=await read(cursor)
  for(const row of page.slice(0,20)){
   if(row.kind!=='creator'||row.own_block||!row.participant_id||seen.has(row.participant_id)||row.participant_id===after)throw Error('Invalid directory response')
   seen.add(row.participant_id)
   rows.push(row)
  }
  if(page.length<=20)return {rows,more:false}
  cursor=rows.at(-1)!.participant_id
 }
 return {rows,more:true}
}

