import {evaluateMetric,type SafeMetric} from '../portfolio-disclosure.ts'
import type {ComparisonProfile} from '../creator-comparison/model.ts'
import type {Outcomes} from '../creator-evaluation/delivery.ts'
export type DirectoryEntry={completedWork?:{done:number;total:number;agreements:number};outcomes?:Outcomes|null;id:string;name:string;category:string|null;location:string|null;followers:string|null;observed:string|null;saved:boolean}
export function released(row:Pick<DirectoryEntry,'id'|'followers'|'observed'>,day:string):SafeMetric|null{
 if(row.followers===null||!/^\d+$/.test(row.followers)||!Number.isSafeInteger(Number(row.followers)))return null
 // Only participant-scoped disclosure rows are accepted here. The provider account ID stays private.
 return evaluateMetric({metric:'followers',accountId:row.id,observedOn:row.observed,provenance:'measured',value:Number(row.followers)},row.id,day).metric
}
export function profile(row:DirectoryEntry,day:string):ComparisonProfile{
 const metric=released(row,day)
 return {row:{id:row.id,name:row.name,handle:'',description:'',source:metric?'published':'professional',fields:{category:row.category?[row.category]:[],location:row.location?[row.location]:[],language:[],service:[],skill:[],availability:[]},audience:{},values:metric?{followers:metric.value}:{}},
  portfolio:metric?{metrics:[metric],collaborations:[],content:[]}:null}
}
