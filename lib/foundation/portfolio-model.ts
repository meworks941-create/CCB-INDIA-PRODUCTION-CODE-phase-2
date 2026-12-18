import {initialPortfolioSettings,projectPortfolio,composeMediaKit,publishPortfolio,validatePortfolio,portfolioSections,type PortfolioSettings} from '../portfolio-projection.ts'
import {isPortfolioMetric,type MetricEvidence} from '../portfolio-disclosure.ts'
import {instagramReference,manualReferences,professionalLink} from '../portfolio-references.ts'
import {portfolioTemplates,type PortfolioProfile} from '../portfolio-data.ts'

export type PortfolioRecord={
 owner:string;handle:string;name:string;headline:string|null;bio:string|null;location:string|null;template:string
 revision:number;details:Record<string,unknown>;published:boolean;metrics:string[]
}
export type PortfolioSource={snapshot:PortfolioRecord;metrics:string[];viewer_kind:string;connected:boolean}
const contentSections=portfolioSections.filter(section=>section!=='collaborations')
const strings=(value:unknown)=>Array.isArray(value)?value.filter((x):x is string=>typeof x==='string'):[]
const safeLink=(value:string)=>{
 const cleaned=professionalLink(value)
 if(!cleaned)return null
 const url=new URL(cleaned)
 return url.search||url.hash||url.port?null:cleaned
}
// The canonical public CCB ID is not an Instagram identity. Format its label for the C14 handle field.
const portfolioHandle=(id:string)=>'@'+id.replace(/^@/,'').replace(/[^a-z0-9._]/gi,'_').slice(0,30)
function model(row:PortfolioRecord):PortfolioProfile{
 const d=row.details
 return {
  name:row.name,handle:portfolioHandle(row.handle),headline:row.headline??'',bio:row.bio??'',location:row.location??'',template:portfolioTemplates.find(t=>t.id===row.template)?.id??'editorial',
  categories:strings(d.categories),skills:strings(d.skills),languages:strings(d.languages),services:strings(d.services),
  projects:strings(d.projects),achievements:strings(d.achievements),links:strings(d.links).flatMap(url=>safeLink(url)??[]),
  references:manualReferences(d.references),email:'',published:false,
  mediaKitVariant:'General',mediaKitSubject:'',mediaKitIncludes:{profile:true,basicStats:false,contentSamples:true,caseStudies:false,services:true,rateCard:false,contact:false},
  showRateCard:false,visibleStats:{followers:false,publishedContent:false,views:false,reach:false,interactions:false,engagementRate:false,topContentViews:false},
  caseStudies:[],collaborations:[],testimonials:[],rateCard:'',profileImage:'',coverImage:'',
 }
}
function policy(row:PortfolioRecord,metrics:string[]):PortfolioSettings {
 const defaults=initialPortfolioSettings(row.owner)
 const sections=(value:unknown,fallback:string[])=>Array.isArray(value)?[...new Set(strings(value))].filter(x=>contentSections.some(s=>s===x)):fallback
 const d=row.details
 return {...defaults,selectedMetrics:metrics.filter(isPortfolioMetric),selectedSections:sections(d.sections,defaults.selectedSections),
  selectedContentIds:strings(d.selectedReferences),kitSections:sections(d.kitSections,defaults.kitSections),
  kitMetrics:strings(d.kitMetrics).filter(isPortfolioMetric),kitTitle:typeof d.kitTitle==='string'?d.kitTitle.slice(0,120):'',
  kitLayout:d.kitLayout==='compact'?'compact':'editorial'}
}
export function portfolioFields(form:FormData) {
 function field(name:string,max:number){
  const value=form.get(name)
  if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(value))throw Error('Check '+name+'.')
  return value.trim()
 }
 function lines(name:string,max:number,count=40){
  const elements=field(name,Math.min(16000,(max+2)*count)).split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  if(elements.length>count||elements.some(x=>x.length>max))throw Error('Check '+name+'.')
  return [...new Set(elements)]
 }
 function selection(name:string,allowed:readonly string[]){
  const values=form.getAll(name)
  if(values.some(x=>typeof x!=='string'||!allowed.includes(x)))throw Error('Invalid selection.')
  return [...new Set(values as string[])]
 }
 const name=field('name',100),headline=field('headline',100),bio=field('bio',3000),location=field('location',160),template=field('template',20)
 if(!name||!portfolioTemplates.some(x=>x.id===template))throw Error('Choose a name and template.')
 const links=lines('links',400,10).map(safeLink)
 if(links.includes(null))throw Error('Use HTTPS professional links without credentials or tracking parameters.')
 const urls=new Set<string>()
 const references=lines('references',500,20).map(line=>{
  const [title,raw,...rest]=line.split('|').map(x=>x.trim())
  const url=instagramReference(raw)
  if(rest.length||!url||!title||title.length>160||urls.has(url))throw Error('Use a unique Instagram reference with a title.')
  urls.add(url)
  return {id:'manual:'+url,title,url,format:'Content',description:''}
 })
 const metrics=selection('kitMetrics',Array.from(new Set(form.getAll('kitMetrics').filter((x):x is string=>typeof x==='string'&&isPortfolioMetric(x)))))
 return {name,headline,bio,location,template,details:{categories:lines('categories',160),skills:lines('skills',160),languages:lines('languages',160),
  services:lines('services',160),projects:lines('projects',650),achievements:lines('achievements',650),links,references,
  selectedReferences:references.map(x=>x.id),sections:selection('sections',contentSections),kitSections:selection('kitSections',contentSections),
  kitTitle:field('kitTitle',120),kitLayout:field('kitLayout',20)==='compact'?'compact':'editorial',kitMetrics:metrics}}
}
export function validatePublication(row:PortfolioRecord) {
 return validatePortfolio(model(row),policy(row,row.metrics).selectedSections).valid
}
export function safePortfolioProjection(source:PortfolioSource,kit=false,evidence:readonly MetricEvidence[]=[],asOf=new Date().toISOString().slice(0,10)){
 const row=source.snapshot
 // Authorization and the immutable snapshot came from PostgreSQL. C14 still controls field and evidence eligibility.
 const prepared=source.viewer_kind==='brand'?source.metrics:[]
 const settings=policy(row,prepared)
 const profile=model(row)
 const publication=publishPortfolio(profile,settings,{id:row.owner,handle:profile.handle},[])
 if(!publication.ok)return null
 const output=projectPortfolio({profile:publication.value,policy:settings,expectedOwnerId:row.owner,viewerRole:'brand',surface:kit?'media-kit':'portfolio',evidence,asOf,collaborations:[]})
 if(!output)return null
 return kit?composeMediaKit(output,settings.kitSections,settings.kitMetrics,{title:settings.kitTitle,layout:settings.kitLayout}):output
}
