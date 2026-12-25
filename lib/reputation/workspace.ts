// Keep the existing participant/moderation projection as the only source of
// review content. RLS permits the author to see their own submission timestamp.
// Walk P08 keysets in one snapshot so a busy first execution page cannot hide
// completed work. Discard units, commercial terms and offer metadata in SQL.
export const reviewQuery = `
with recursive pages as (
 select null::uuid cursor_id, null::jsonb items, true more
 union all
 select batch.last_id,batch.items,batch.more
 from pages prev
 cross join lateral (
  select max(header->>'id')::uuid last_id, count(*)=11 more,
   jsonb_agg(jsonb_build_object('id',header->>'id','campaign',header->>'campaign',
    'brand',header->>'brand','creator',header->>'creator','kind',header->>'commercialKind',
    'feedback',feedback)) filter(where header->>'lifecycle'='completed') items
  from ccb_private.p08_feedback_page($1,prev.cursor_id)
 ) batch where prev.more
)
select c.id, c.completed_at as completed, a.submitted_at as submitted,
 a.id is not null as authored, item->>'campaign' campaign,
 case when c.creator_participant_id=$1 then c.commercial_owner_participant_id else c.creator_participant_id end partner,
 case when c.creator_participant_id=$1 then item->>'brand' else item->>'creator' end as name,
 case when c.creator_participant_id=$1 then item->>'kind' else 'creator' end as kind,
 item->'feedback' feedback
from pages cross join lateral jsonb_array_elements(pages.items) item
join ccb_private.collaborations c on c.id=(item->>'id')::uuid
left join ccb_private.collaboration_reviews a on a.collaboration_id=c.id and a.author_participant_id=$1
where $1 in (c.creator_participant_id,c.commercial_owner_participant_id)
 and c.creator_participant_id<>c.commercial_owner_participant_id and c.scope_confirmed
 and c.source_kind='platform' and c.lifecycle='completed' and c.completed_at is not null
order by c.completed_at desc,c.id`

export type Entry={id:string;own:boolean;rating:number;feedback:string;published:boolean}
export type ReviewRecord={id:string;partner:string;kind:'brand'|'creator'|'agent';name:string;campaign:string;completed:Date;submitted:Date|null;authored:boolean;feedback:Entry[]}
export type Collaboration=Omit<ReviewRecord,'feedback'|'completed'|'submitted'|'authored'>&{
 completed:string; submitted?:string;received?:Entry;given?:Entry;eligible:boolean
}

export function projectReviews(records:ReviewRecord[],workspace:string,maySubmit:boolean,agencies:boolean){
 const results=new Map<string,Collaboration>()
 for(const row of records){
  const {id,partner,kind,name,campaign,completed,submitted,authored,feedback}=row
  if(!completed||!partner||partner===workspace||results.has(id)||(!agencies&&kind==='agent'))continue
  const valid=feedback.filter(r=>Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5)
  const given=valid.find(r=>r.own)
  const received=valid.find(r=>!r.own&&r.published)
  results.set(id,{id,partner,kind,name,campaign,completed:completed.toISOString(),received,given,
   submitted:given?submitted?.toISOString():undefined,eligible:maySubmit&&!authored&&!given})
 }
 return [...results.values()]
}
export function ratingSummary(items:Collaboration[]){
 const reviews=new Map<string,number>()
 for(const {received} of items)if(received?.published&&!received.own)reviews.set(received.id,received.rating)
 return {count:reviews.size,average:reviews.size?[...reviews.values()].reduce((a,b)=>a+b,0)/reviews.size:null}
}
