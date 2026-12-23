export const historyModes:Readonly<Record<string,string>>=Object.freeze({
 Passport:'passport',Relationships:'activity','Creator CRM':'activity',Conflicts:'conflicts',
 'Campaign Analytics':'reports','Content Calendar':'feed','Overview':'activity',
 'Rate intelligence':'rates','Campaign reporting':'reports','Affiliate & Attribution':'reports','Intelligence feed':'feed'
})
export type ContractRow={
 id:string;campaignId:string;campaign:string;partner:string;acceptedAt:string;agreementVersion:number;lifecycle:string
 amount:string|null;agreements:number;finished:number;overdue:number;deadline:string|null
 progress:{completed:number;total:number;approved:number;published:number}
 units:{id:string;title:string;state:string;dueDate:string|null;simultaneous:number}[]
}

