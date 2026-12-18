import {agentUser,agentName,accounts} from '../lib/trust-access/fixtures.ts'
import {RelationshipIndex} from '../lib/connections/model.ts'
import {Conversation} from '../lib/messaging/model.ts'

export async function seedLegacyThread(js){
 const creator={side:'creator',participant:'creator-owner',user:accounts[0].id}
 const brand={side:'brand',participant:accounts[1].org,user:accounts[1].id}
 const pair={creator:creator.participant,org:brand.participant},authority={actor:()=>true,creator:()=>true,organization:()=>true}
 const relationships=new RelationshipIndex(),thread=new Conversation(pair),at='2026-12-01T10:00:00.000Z'
 relationships.apply(authority,creator,pair,{action:'request',operation:'legacy-request',revision:0,attempt:null},at)
 relationships.apply(authority,brand,pair,{action:'accept',operation:'legacy-accept',revision:1,attempt:'legacy-request'},at)
 thread.send({actor:brand,authority,relationships},{operation:'legacy-message',text:'Preserved pre-E12 message',connectionRevision:2},at)
 const stored={'ccb:relationships:v1':JSON.stringify({version:1,entries:relationships.entries}),['ccb:messages:v1:'+thread.id]:thread.encode()}
 await js('Object.entries('+JSON.stringify(stored)+').forEach(([k,v])=>localStorage.setItem(k,v))')
}

export async function verifyAgentCampaign({check,wait,js,page,account,tap,fill,state,day}){
 const title='E12 studio campaign',creator=accounts[0].id
 const campaign=await js(state+'.campaigns.find(c=>c.title==="E12 studio campaign").id')
 const application=state+'.applications.find(a=>a.campaignId==='+JSON.stringify(campaign)+')'
 const record=state+'.professional.deals.find(a=>a.campaignId==='+JSON.stringify(campaign)+')'
 const open=async(user,screen)=>{await account(user);await page(user===creator?'creator':'agent',screen)}
 const find=(selector)=>'[...document.querySelectorAll('+JSON.stringify(selector)+')].find(e=>e.innerText.includes('+JSON.stringify(title)+'))'
 await open(creator,'Brand Opportunities')
 const listing=find('.opportunity-discovery-card')
 await wait('!!('+listing+')');await js('('+listing+').querySelector("button.primary").click()')
 await tap('Review & apply','.opportunity-detail-drawer button')
 await fill('#opportunity-proposed-fee','20000')
 await js('document.querySelector(".opportunity-acknowledgement input").click()')
 await tap('Submit application','.opportunity-detail-drawer button');await check('('+application+')?.status==="Under review"')
 await open(agentUser,'Applications');await fill('.b09-review select',campaign)
 await wait('!!document.querySelector(".b09-applicant details")');await js('document.querySelector(".b09-applicant details").open=true')
 await tap('Shortlist applicant','.b09-applicant button');await tap('Confirm decision','.b09-confirmation button');await check('('+application+')?.status==="Shortlisted"')
 await tap('Select applicant','.b09-applicant button');await tap('Confirm decision','.b09-confirmation button');await check('('+application+')?.status==="Accepted"')
 async function negotiation(user){await open(user,'Collaborations');const rel=find('[class*="relationship"]');await wait('!!('+rel+')');await js('('+rel+').click();window.confirm=()=>true')}
 await negotiation(agentUser);await fill('[name="unitAmount-0"]','20000');await fill('[name="requirements-0"]','Create the agreed educational Reel.')
 await fill('[name="revisionAllowance"]','1');await fill('[name="contentInstructions"]','Follow the approved campaign brief.');await fill('[name="expiresAt"]',day(2)+'T18:00')
 await tap('Send version 1');await tap('Explicitly accept revision 1')
 await negotiation(creator);await js('[...document.querySelectorAll(\'[class*="offerCard"] input[type=checkbox]\')].forEach(e=>{if(!e.checked)e.click()})')
 await tap('Explicitly accept revision 1');await check('!!('+record+')?.workflow.negotiation.agreement')
 const id=await js('('+record+').id'),unit='[data-testid=b11-unit]'
 async function execution(user,screen){await open(user,screen);await fill('[data-testid=b11-execution] select',id);await js('window.confirm=()=>true')}
 await execution(creator,'Collaborations');await tap('Start execution');await fill(unit+' [name=reference]','https://example.com/fictional-e12-submission')
 await fill(unit+' [name=description]','Controlled educational caption');await tap('Submit for delivery')
 await execution(agentUser,'Content Approvals');await tap('Approve v1');await check('('+record+').workflow.deliverables.some(d=>d.state==="approved"||d.reviewHistory?.length)')
}

export async function verifyAgentCase({connections,tap,check,wait,fill,js,goto,pixels,capture}){
 await connections(accounts[0].id,agentName);await tap('Professional profile','.e02-row button')
 await tap('Report profile');await fill('dialog[open] select','harassment');await fill('dialog[open] textarea','Controlled report about this Agent professional profile.')
 await tap('Submit report','dialog[open] button');await check('document.querySelector("dialog[open]")?.innerText.includes("Report received.")')
 const id=await js('document.querySelector("dialog[open] strong").innerText');await tap('Close','dialog[open] button')
 if(!process.env.CCB_E12_DEV)return
 await goto('/demo-admin');await fill('input[type=password]','ReviewerDemo1!');await tap('Sign in as demo reviewer')
 await tap('Reports & Moderation');const shell='[aria-label="Reports and moderation"]',panel='[aria-label="Moderation case"]'
 await fill(shell+' input',id);await tap('Open '+id,shell+' button')
 await fill(panel+' [aria-label="Reviewer findings"] select','start');await tap('Record action',panel+' button')
 await check('document.querySelector('+JSON.stringify(panel)+')?.innerText.includes("Decision recorded.")')
 await fill(panel+' [aria-label="Reviewer findings"] select','restrict-social');await fill(panel+' textarea','Controlled case-scoped moderation finding.')
 await js('window.confirm=()=>true');await tap('Record action',panel+' button')
 await wait('JSON.parse(localStorage.getItem("ccb:moderation:v1")).entries.some(e=>e.id==='+JSON.stringify(id)+'&&e.kind==="restrict-social")')
 await capture('agent-moderation-'+pixels+'.png')
}
