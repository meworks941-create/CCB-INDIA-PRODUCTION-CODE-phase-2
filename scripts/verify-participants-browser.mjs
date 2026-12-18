import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {agentName,agentUser,accounts,peerUser} from '../lib/trust-access/fixtures.ts'
import {agentEmail,agentPassword} from '../lib/trust-access/agent.ts'
import {creators} from '../lib/ccb-data.ts'
import {seedLegacyThread,verifyAgentCampaign,verifyAgentCase} from './participant-browser-workflows.mjs'
const suite=process.env.CCB_E12_EVIDENCE ?? (process.env.CCB_E12_DEV?'E12-participants/dev':'E12-participants')
await verifyBrandBrowser(suite,async({base,js,send,wait,check,width,noOverflow,capture})=>{
 const assertion=check;check=async expr=>{try{await assertion(expr)}catch(error){throw Error(error.message+'\\n'+await js('document.body.innerText.slice(-2700)'))}}
 const until=wait;wait=async expression=>{try{return await until(expression)}catch(error){throw Error(error.message+'\\n'+await js('document.body.innerText.slice(-2400)'))}}
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable')
 const J=JSON.stringify,q=s=>'document.querySelector('+J(s)+')'
 const viewportCheck=noOverflow
 noOverflow=async()=>{try{await viewportCheck()}catch(error){
  const elements=await js('[...document.querySelectorAll("main *")].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(e=>[e.tagName,e.className,e.getBoundingClientRect().width])')
  throw Error(error.message+' '+JSON.stringify(elements))
 }}
 const text=(s='body')=>q(s)+'?.innerText'
 const has=(s,t)=>text(s)+'?.includes('+J(t)+')'
 const goto=async path=>{await send('Page.navigate',{url:base+path});await wait('location.pathname==='+J(path.split('?')[0])+'&&document.readyState==="complete"')}
 const page=(side,name)=>goto('/?workspace='+side+'&page='+encodeURIComponent(name))
 async function tap(label,selector='button'){const expr='[...document.querySelectorAll('+J(selector)+')].find(e=>e.innerText.trim()==='+J(label)+'&&!e.disabled)'
 await wait('!!('+expr+')');await js('('+expr+').click()')}
 async function fill(sel,value){await wait('!!'+q(sel));await js('(()=>{const e='+q(sel)+';Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+J(value)+');e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()')}
 const state='JSON.parse(localStorage.getItem("ccb-india-demo-v1"))'
 async function login(register=false){await goto('/agent-access');await tap('Register fictional Agent')
 await wait(has('h1','Register an Agent'))
 if(!register){await tap('Use existing registration');await wait(has('h1','Agent sign-in'))}
 await fill('input[type=email]',agentEmail);await fill('input[type=password]',agentPassword);await tap(register?'Register and enter workspace':'Sign in');await check(has('.profile-sub','Agent workspace'))}
 async function account(user){await js('sessionStorage.setItem("ccb:trust-access:session",'+J(user)+')')}
 async function connections(user,name){await account(user);await page(user===agentUser?'agent':user===accounts[0].id?'creator':'brand','Connections')
 await fill('.e02-workspace .form-control',name);await wait(has('.e02-row',name))}
 async function message(label){await tap('Message','.e02-row button');await fill('#e03-message',label)
 await js(q('form[aria-label="Message composer"]')+'.requestSubmit()');await check(has('[aria-label="Message history"]',label))}
 const peer=creators.find(c=>c.id==='creator-1').name,owner=creators.find(c=>c.id==='creator-owner').name
 for(const pixels of [1440,375]){
 console.log('E12 viewport',pixels)
 await width(pixels);await goto('/agent-access');await js('localStorage.clear();sessionStorage.clear()');await login(true)
 await seedLegacyThread(js)
 await check(text('.profile-handle')+'==='+J(agentName));await noOverflow();await capture('agent-dashboard-'+pixels+'.png')
 await page('agent','Subscription');await check(has('main','Agent Free'))
 await tap('Prepare test checkout');await tap('Open simulated checkout');await tap('Authorize test mandate')
 await goto('/?workspace=agent&page=Subscription&success=true');await check(has('main','Agent Free'))
 async function outcome(kind){await fill('[data-testid=e08-billing] select',kind);await tap('Apply simulated outcome')}
 await outcome('pay');await check(has('main','Agent Pro'));await outcome('renew');await check(has('[data-testid=e08-billing]','2 funded period'))
 await page('agent','Discover Creators');await wait('!!'+q('.b02-search'));await tap('Save','.page-wrap button');await check(state+'.savedCreatorsByBrand["Meridian Talent Studio"].length===1')
 await page('agent','Creator Evaluation');await check(has('.page-wrap','Evaluation')+'||'+has('.page-wrap','evaluation'))
 await page('agent','Saved Creators');await check('!!'+q('.b06-shortlists'))
 await page('agent','Campaigns');await wait('!!'+q('header button[aria-label="Create campaign"]'));await js(q('header button[aria-label="Create campaign"]')+'.click()')
 await fill('#campaign-title','E12 studio campaign');await fill('#campaign-category','Finance');await fill('#campaign-objective','Awareness')
 await fill('#campaign-city','Hyderabad');await fill('#campaign-description','Controlled agency campaign for an educational Reel.')
 const day=n=>new Date(Date.now()+n*86400000+19800000).toISOString().slice(0,10)
 await tap('Continue');await fill('#campaign-country','India');await tap('Continue');await tap('Continue')
 await js('[...document.querySelectorAll(".campaign-choice-options label")].find(e=>e.innerText.includes("Reel")).querySelector("input").click()')
 await fill('#campaign-slots','2');await fill('#campaign-due-reel',day(5));await tap('Continue')
 await fill('#campaign-budget','100000');await fill('#campaign-deadline',day(2));await fill('#campaign-start',day(3));await fill('#campaign-end',day(8))
 await tap('Continue');await tap('Review and publish')
 await check(state+'.campaigns.some(c=>c.title==="E12 studio campaign"&&c.ownerBrandId==="agent-meridian")')
 await verifyAgentCampaign({check,wait,js,page,account,tap,fill,state,day})
 for(const [user,target,reply] of [[accounts[0].id,owner,'Creator'],[accounts[1].id,'FinEdge India','Brand']]){
 await connections(agentUser,target);await tap('Connect','.e02-row button');await check(has('.e02-row','Withdraw request'))
 await connections(user,agentName);await tap('Accept request','.e02-row button');await message('From '+reply)
 await connections(agentUser,target);await message('From Agent to '+reply);await check(has('[aria-label="Message history"]','From '+reply))
 if(reply==='Brand'){await noOverflow();await capture('agent-brand-messaging-'+pixels+'.png')}
 }
 await connections(agentUser,'FinEdge India');await js('window.confirm=()=>true');await tap('Block account','.e02-row button')
 const listTabs='[aria-label="Connection lists"] button'
 await tap('Blocked accounts',listTabs);await tap('Unblock account','.e02-row button');await wait(has('.e02-workspace','No accounts in this view.'));await tap('Discover',listTabs);await check(has('.e02-row','Connect')+'&&!'+has('.e02-row','Message'))
 await connections(accounts[0].id,peer);await tap('Connect','.e02-row button');await check(has('.e02-row','Withdraw request'))
 await connections(accounts[0].id,'FinEdge India');await tap('Message','.e02-row button')
 await check(has('[aria-label="Message history"]','Preserved pre-E12 message'))
 await account(peerUser);await goto('/?workspace=creator&page=Connections');await check(has('.profile-handle',peer));await fill('.e02-workspace .form-control',owner)
 await tap('Accept request','.e02-row button');await tap('Professional profile','.e02-row button')
 await check(has('.e02-row',owner)+'&&!'+has('.e02-row','Message')+'&&!'+has('.e02-row','analytics'))
 await noOverflow();await capture('creator-peer-'+pixels+'.png')
 await account(accounts[1].id);await page('brand','Connections');await fill('.e02-workspace .form-control','UrbanLeaf Studio')
 await check(has('.e02-workspace','No accounts in this view.'));await page('brand','Subscription');await check(has('main','Brand Free'))
 await verifyAgentCase({connections,tap,check,wait,fill,js,goto,pixels,capture})
 await login();await page('agent','Subscription');await check(has('main','Agent Pro'))
 await tap('Cancel future billing');await tap('Simulate cancellation confirmation');await tap('Advance clock to paid period end');await check(has('main','Agent Free'))
 }
},{commandTimeoutMs:45000})
