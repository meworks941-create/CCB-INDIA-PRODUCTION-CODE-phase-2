// Only the test bundler aliases server actions here. No env loading, auth or database.
import {fixture} from '../tests/p09-fixture.mjs'
import {ownerReport} from '../lib/instagram/report.ts'
import {createElement} from 'react'
import {createRoot} from 'react-dom/client'
import {InstagramWorkspace} from '../components/ccb/instagram-workspace.tsx'
import {profile} from '../lib/instagram/disclosure.ts'
import {CreatorComparison} from '../components/ccb/creator-comparison.tsx'

const ok=value=>({ok:true,value})
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata'}).format(new Date())
const date=n=>new Date(Date.parse(day)-19800000-n*86400000).toISOString()
const data={...fixture(1),state:'connected',username:'controlled_fixture',generation:1,revision:1,sync:'complete',lastSync:date(0),
 connection:'fixture',drafts:[],savedMarkets:[],savedFindings:[],targets:[],preferences:null,goals:[],actions:[],experiments:[],reports:[]}
data.media[0].collected=date(0)
data.media[0].published=date(1)
data.media[0].caption='PRIVATE-CAPTION'
data.balances=[{key:'followers_count',value:1250,at:date(0),collected:date(0)},...Object.entries({views:600,reach:200,total_interactions:20,profile_views:8}).map(([key,value])=>({key:'period_'+key,start:date(30),ending:date(0),collected:date(0),value}))]
data.audience[0].collected=date(0)
const refs=[{collaboration:'test',publication:'ref',media:data.media[0].id,association:'receipt',title:'PRIVATE-CAMPAIGN'}]
export async function instagramPage(){return ok({internal:true,configured:true,data})}
export async function reportHistory(){return []}
export async function publications(){return ok(refs)}
export async function currentReport(){return ok(window.withdrawn?null:ownerReport(data,refs,'test'))}
export async function syncInstagram(){return ok('Instagram sync complete.')}
export async function opportunityPage(){return ok({rows:[],more:false})}
export async function creatorCalendar(){return ok({items:[],settings:null})}
export async function saveTool(_owner,command,_id,_rev,fields){window.saved=command;return ok(true)}
export const shareViews=()=>{throw Error('Writes disabled')},associate=shareViews,beginInstagram=shareViews,changeInstagram=shareViews
const root=createRoot(document.getElementById('fixture'))
const noop=()=>{}
window.show=page=>{
 if(['brand','agent','withdrawn'].includes(page)){
  const directory=new Map(['a','b'].map(id=>[id,profile({id,name:'Test '+id,observed:day,category:'Fashion',location:null,followers:page==='brand'&&id==='a'?'1250':null},day)]))
  root.render(createElement(CreatorComparison,{key:page,authenticated:true,directory,selected:['a','b'],day,saved:[],toggle:noop,save:noop,open:noop,matching:noop}))
 }else root.render(createElement(InstagramWorkspace,{key:page,workspace:'fixture-owner',page,onNavigate:window.show}))
}
window.print=()=>{window.printCopy=document.querySelector('.c15-print-root')?.cloneNode(true)}
window.show('Overview')

