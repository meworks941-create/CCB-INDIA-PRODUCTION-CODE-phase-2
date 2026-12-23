// Isolated inspection only. No transport, generic key enumeration or logging.
// A field's presence never proves its unit, meaning or population.
export function countShape(response){
 const metric=response?.data?.[0],total=metric?.total_value
 const group=total?.breakdowns?.[0]
 const rows=Array.isArray(group?.results)?group.results:[]
 const type=v=>Array.isArray(v)?'array':v===null?'null':typeof v
 const field=(obj,key)=>Object.hasOwn(obj??{},key)?{present:true,type:type(obj[key])}:{present:false}
 const shape={}
 for(const [path,obj] of [['root',response],['metric',metric],['total_value',total],['breakdown',group]]){
  const keys=['paging','population_total','reported_total','coverage','complete','truncated','suppressed','missing']
  for(const key of keys)shape[path+'.'+key]=field(obj,key)
  shape[path+'.paging.next']=field(obj?.paging,'next')
 }
 for(const [key,obj,name] of [['data',response,'data'],['metric.total_value',metric,'total_value'],
  ['total_value.value',total,'value'],['total_value.breakdowns',total,'breakdowns'],
  ['breakdown.dimension_keys',group,'dimension_keys'],['breakdown.results',group,'results']])shape[key]=field(obj,name)
 for(const key of ['dimension_values','value','suppressed','missing','truncated']){
  const present=rows.filter(row=>Object.hasOwn(row??{},key))
  shape['cell.'+key]={present:present.length>0,missing:present.length!==rows.length,
   types:[...new Set(present.map(row=>type(row[key])))].sort()}
 }
 return shape
}
