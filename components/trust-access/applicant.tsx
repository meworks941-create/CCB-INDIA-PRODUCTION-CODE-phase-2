'use client'
import {actorFeature} from '../../lib/entitlements/local'
import { OrganizationNetworking } from '../ccb/organization-networking'
import { ApplicantNotificationInbox } from '../ccb/notifications'
import { enabled as notificationsEnabled } from '../../lib/notifications/policy'
import { useState, type FormEvent } from 'react'
import { readOrganizationWorkspace } from '../../lib/trust-access/workspace'
import { DEMO_STORAGE_KEY } from '../../lib/portfolio-data'
import { verification } from '../../lib/trust-access/verification'
import { accountForEmail, accounts, fixtureDirectory, sampleForm } from '../../lib/trust-access/fixtures'
import { classifyEmail, canAccessBrandWorkspace } from '../../lib/trust-access/policy'
import { actorKey, fixturePassword, switchSession, transact, workspaceAccess } from '../../lib/trust-access/browser'
import { industries, labels, limits, regions, type Form } from '../../lib/trust-access/requests'
import { AccountAuthLayout } from '../ccb/account-entry'
import { Button } from '../ui/button'
import { issue, styles, useContextView } from './shared'

const descriptions={invalid:'Enter a valid email address.',consumer:'Personal email addresses require an individual access review.',disallowed:'This email provider is ineligible. Use a different email provider.',unknown:'This domain has no verified business evidence. You may request a review.', 'business-candidate':'This company domain is a candidate. We also check email ownership and organization membership.'}
const titles:Record<keyof typeof limits,string>={name:'Applicant name',business:'Business or organization name',email:'Email address',phone:'Contact number',industry:'Industry',country:'Country',state:'State or territory',city:'City',link:'Website or professional profile (optional)',description:'Business description',reason:'Reason for requesting access'}

function RequestForm({org,email,onSave,busy}:{org:string;email:string;onSave:(f:Form)=>void;busy:boolean}) {
  const initial=sampleForm(org,email)
  const [form,set]=useState<Form>({...initial,name:'',business:'',phone:'',city:'',link:'',description:'',reason:'',industry:'',state:''})
  const update=(k:keyof Form,value:string|boolean)=>set(s=>({...s,[k]:value,...(k==='country'?{state:''}:{})}))
  const field=(k:keyof typeof limits, options?:readonly string[]) => <label key={k}>{titles[k]}{options?
    <select name={k} value={form[k]} required onChange={e=>update(k,e.target.value)}><option value="">Choose…</option>{options.map(x=><option key={x}>{x}</option>)}</select>:
    k==='reason'||k==='description'?<textarea name={k} maxLength={limits[k]} required value={form[k]} onChange={e=>update(k,e.target.value)}/>:
    <input name={k} type={k==='email'?'email':k==='phone'?'tel':k==='link'?'url':'text'} required={k!=='link'} maxLength={limits[k]} readOnly={k==='email'} value={form[k]} onChange={e=>update(k,e.target.value)}/>}</label>
  return <form onSubmit={e=>{e.preventDefault();onSave(form)}}><p>Tell our review team about your organization. Use fictional details in this local demonstration.</p><button className={styles.quiet} type="button" onClick={()=>set(initial)}>Use fictional example</button><div className={styles.grid}>{field('name')}{field('business')}{field('email')}{field('phone')}{field('industry',industries)}{field('country',Object.keys(regions))}{field('state',regions[form.country])}{field('city')}</div>{field('link')}{field('description')}{field('reason')}<label className={styles.check}><input type="checkbox" required checked={form.consent} onChange={e=>update('consent',e.target.checked)}/>I consent to the review team using these details to assess Brand access.</label><button disabled={busy}>Submit access request</button></form>
}
export function ApplicantAccess() {
  const [email,setEmail]=useState(''),[checked,setChecked]=useState(false),[password,setPassword]=useState('')
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[apply,setApply]=useState(false),[workspace,setWorkspace]=useState(false)
  const [response,setResponse]=useState(''),[busy,setBusy]=useState(false)
  const view=useContextView(({actor,dir,repo,service})=>{
    const account=accounts.find(a=>a.id===actor && a.org && dir.organization(a.org)?.kind!=='agent')
    if (!account) return null
    const row=repo.current(actor,account.org)
    const proof=verification(dir,actor,account.org,repo.grant(actor,account.org),row?.status)
    const access=canAccessBrandWorkspace(dir,actor,account.org,repo.grant(actor,account.org))
    const home=workspace && access.allowed ? readOrganizationWorkspace(dir,actor,account.org,repo.grant(actor,account.org),()=>{
      if(!actorFeature('FUN-025'))return []
      const raw=localStorage.getItem(DEMO_STORAGE_KEY)
      if(!raw)return []
      const records=JSON.parse(raw).campaigns
      if(!Array.isArray(records))throw new Error('Campaigns unavailable.')
      return records
    }):null
    return {account,proof,home,org:dir.organization(account.org)!,status:row && service.applicant(actor,row.id),access}
  })
  function reset() {switchSession('');setApply(false);setWorkspace(false);setNotice('');setError('');setPassword('');setResponse('');setChecked(false)}
  const classification=classifyEmail(email)
  function login(e:FormEvent) {
    e.preventDefault();setError('');setNotice('')
    if (!checked) {setChecked(true);return}
    const a=accountForEmail(email)
    if (!a?.org || fixtureDirectory().organization(a.org)?.kind==='agent' || password !== (a.id===accounts[1].id || a.id===accounts[2].id ? 'BrandDemo123!' : fixturePassword) || ['invalid','disallowed'].includes(classification.kind)) {setError('Sign-in is unavailable with those local credentials.');return}
    switchSession(a.id);setPassword('')
  }
  const data=view.value
  async function save(form?:Form,next?:'pending'|'withdrawn') {
    if (!data || busy) return
    setBusy(true);setError('')
    const operation=crypto.randomUUID()
    try {await transact(data.account.id,({service,actor})=>form?service.submit(actor,data.org.id,form,operation):service.change(actor,data.status!.id,{operation,expected:data.status!.revision,next:next!,message:response,note:''}))
      setApply(false);setResponse('');setNotice(form?'Request submitted. Your application is pending review.':'Request updated.')
    }catch(e){setError(issue(e))}finally{setBusy(false)}
  }
  if (view.loading || view.error) return <AccountAuthLayout role="Brand" title="Brand access"><p role="status">{view.error || 'Loading your access status…'}</p></AccountAuthLayout>
  if (!data) return <AccountAuthLayout role="Brand" title="Brand sign-in" description="Use your business email to check eligibility for your organization’s workspace.">
    <form className="demo-login-form" onSubmit={login}>
      <label className="form-field"><span>Business email</span><input className="form-control" type="email" autoComplete="username" value={email}
        required maxLength={254} onChange={e => { setEmail(e.target.value); setChecked(false); setError('') }} /></label>
      {checked && <p role="status" className={styles.notice}>{descriptions[classification.kind]}</p>}
      {checked && !['invalid','disallowed'].includes(classification.kind) && <label className="form-field"><span>Password</span>
        <input className="form-control" required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>}
      {error && <p className="login-error" role="alert">{error}</p>}
      <Button type="submit">{checked ? 'Sign in to continue' : 'Check eligibility'}</Button>
    </form>
    <div className="account-auth-actions"><Button variant="outline" onClick={() => { setEmail(email.trim() || accounts[3].email); setChecked(true); setPassword(''); setApply(true); setError('') }}>
      Don’t have a company email? Request Brand Access</Button><a href="/">Back to workspace</a></div>
    <details className="account-auth-details"><summary>Fictional sign-in accounts</summary>
      <p>For individual review use {accounts[3].email} or {accounts[4].email}. For company verification use {accounts[5].email}. Applicant password: {fixturePassword}.
        Existing Brand owners can use brand@ccb.demo or brand2@ccb.demo with BrandDemo123!.</p>
    </details>
  </AccountAuthLayout>
  const {account,org,status,access}=data
  const showForm=apply && !access.allowed && (!status || ['withdrawn','rejected','revoked'].includes(status.status))
  const showWorkspace=workspace && access.allowed
  return <AccountAuthLayout wide role="Brand" title={showWorkspace?org.name:showForm?'Request Brand Access':'Your Brand access'}><div className={styles.application}><p>{account.email} · {org.name}</p>
    {error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status" className={styles.notice}>{notice}</p>}
    {showWorkspace?<><h2>Organization workspace</h2><p>You have {data.home?.role} access to {org.name}.</p><h2>Campaigns</h2>{data.home?.campaigns.length?<ul>{data.home.campaigns.map(c=><li key={c.id}>{c.title} &middot; {c.status}</li>)}</ul>:<p>Your organization has no campaigns yet.</p>}{org.legacyWorkspace?<a href="/">Open Brand dashboard</a>:<OrganizationNetworking org={org.id}/>}<div className={styles.actions}><button onClick={()=>setWorkspace(false)}>Access details</button></div></>:
    showForm?<RequestForm key={account.id} org={org.id} email={account.email} busy={busy} onSave={f=>void save(f)}/>:<>
    <h2>{status?labels[status.status]:access.allowed?'Business domain verified':'Business verification pending'}</h2>
    <p>Email ownership {data.proof.email} for this fictional account. {access.allowed?(data.proof.classification==='individual-exception'?'Your individual exception is active.':'Your business-domain evidence is current.'):'Your organization workspace requires approval.'}</p>
    {status&&<ol>{status.history.map((h,i)=><li key={i}><strong>{labels[h.status]}</strong>{h.message&&' · '+h.message}</li>)}</ol>}
    {access.allowed?<button onClick={()=>{if(workspaceAccess(account.id,org.id).allowed && sessionStorage.getItem(actorKey)===account.id){setNotice('');setWorkspace(true)}}}>Enter Brand workspace</button>:
    !status||['withdrawn','rejected','revoked'].includes(status.status)?<button onClick={()=>{setNotice('');setApply(true)}}>Request Brand Access</button>:<>
    {status.status==='information'&&<form onSubmit={e=>{e.preventDefault();void save(undefined,'pending')}}><label>Additional information<textarea required maxLength={1000} value={response} onChange={e=>setResponse(e.target.value)}/></label><button disabled={busy}>Send response</button></form>}
    <button className={styles.quiet} disabled={busy} onClick={()=>{if(window.confirm('Withdraw this request?'))void save(undefined,'withdrawn')}}>Withdraw request</button></>}</>}
    {notificationsEnabled&&status&&!showWorkspace&&!showForm&&<ApplicantNotificationInbox
      actor={{side:'brand',participant:org.id,user:account.id}}
      navigate={()=>document.querySelector('h1')?.scrollIntoView({block:'start'})}/>}
    <div className={styles.actions}><button className={styles.quiet} onClick={reset}>Sign out</button></div></div></AccountAuthLayout>
}

