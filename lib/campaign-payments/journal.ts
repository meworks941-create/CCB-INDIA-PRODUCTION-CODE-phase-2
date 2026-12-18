export type Posting<Account extends string>={account:Account;paise:number}
export function balanced<T extends Posting<string>>(entries:readonly T[]){
  if(entries.some(entry=>!Number.isSafeInteger(entry.paise))||
     entries.reduce((total,entry)=>total+BigInt(entry.paise),BigInt(0))!==BigInt(0))throw Error('Unbalanced financial posting.')
  return entries
}
