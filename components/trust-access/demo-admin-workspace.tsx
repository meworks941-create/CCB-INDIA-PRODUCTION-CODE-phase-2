'use client'

import { useState, type FormEvent } from 'react'
import { currentDemoReviewer, currentEventOperator, currentFinancialReviewer, demoReviewSource, reviewerPassword, signInDemoReviewer, signInEventOperator, signInFinancialReviewer, signOutDemoReviewer } from '../../lib/trust-access/admin-browser'
import {financialFixtures} from '../../lib/financial-admin/policy'
import {FinancialManagement} from './financial-management'
import {AdminNotificationInbox,NotificationOperations} from '../ccb/notifications'
import {enabled as notificationsEnabled,eventOperator} from '../../lib/notifications/policy'
import { ReportsModeration } from './moderation'
import { TrustReview } from './review'
import { Shell, styles, useLocalView } from './shared'

export function DemoAdminWorkspace() {
  const session = useLocalView(currentDemoReviewer)
  const financial = useLocalView(currentFinancialReviewer)
  const operator = useLocalView(currentEventOperator)
  const [section, setSection] = useState<'access' | 'reports' | 'events' | 'finance'>('access')
  const [selectedResource,setSelectedResource]=useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      if (!signInDemoReviewer(password) && !signInFinancialReviewer(password) && !signInEventOperator(password)) {
        setError('Sign-in could not be confirmed.')
        return
      }
      setSection('access')
      setSelectedResource('')
      setPassword('')
      setError('')
    } catch {
      setError('Demo sign-in is unavailable in this browser.')
    }
  }

  return <Shell title="Demo Admin workspace">
    <nav aria-label="Workspace navigation" className={styles.adminNavigation}>
      <a href="/">Creator and Brand workspaces</a>
      <a href="/brand-access">Brand access</a>
      {(session.value||financial.value||operator.value) && <button type="button" className={styles.quiet} onClick={signOutDemoReviewer}>Sign out reviewer</button>}
    </nav>
    {session.loading || session.error ? <p role={session.error ? 'alert' : 'status'}>{session.error || 'Loading workspace…'}</p>
      : operator.value ? <NotificationOperations user={operator.value}/>
      : financial.value ? <>
        {notificationsEnabled&&<nav aria-label="Finance workspace sections" className={styles.adminNavigation}>
          <button onClick={()=>setSection('finance')}>Financial Management</button>
          <button onClick={()=>setSection('events')}>Finance notifications</button>
        </nav>}
        {section==='events'&&notificationsEnabled
          ? <AdminNotificationInbox navigate={()=>setSection('finance')}/>
          : <FinancialManagement key={financial.value.id} principal={financial.value}/>}
        </>
      : session.value ? <>
        <nav aria-label="Trust and Access sections" className={styles.adminNavigation}>
          <button type="button" aria-pressed={section === 'access'} onClick={() => {setSelectedResource('');setSection('access')}}>Brand Access Requests</button>
          <button type="button" aria-pressed={section === 'reports'} onClick={() => {setSelectedResource('');setSection('reports')}}>Reports &amp; Moderation</button>
          {notificationsEnabled&&<button type="button" aria-pressed={section==='events'} onClick={()=>setSection('events')}>Reviewer notifications</button>}
        </nav>
        {section === 'access' ? <TrustReview key={selectedResource} source={demoReviewSource} initialRequest={selectedResource}/> : section==='events'&&notificationsEnabled
          ? <AdminNotificationInbox navigate={(page,resource)=>{setSelectedResource(resource);setSection(page==='Admin access'?'access':'reports')}}/>
          : <ReportsModeration key={selectedResource} initialCase={selectedResource}/>}
      </>
      : <section aria-labelledby="demo-admin-sign-in">
        <h2 id="demo-admin-sign-in">Reviewer sign-in</h2>
        <p>Use a fictional Trust &amp; Access or Financial Management account.</p>
        <form onSubmit={signIn}>
          <label>Local reviewer password<input type="password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button>Sign in as demo reviewer</button>
          <details><summary>Fictional reviewer credentials</summary><p>Trust &amp; Access {reviewerPassword}</p>
            <ul>{financialFixtures.map(account=><li key={account.id}>{account.label} {account.password}</li>)}
              {notificationsEnabled&&<li>Event operator {eventOperator.password}</li>}</ul>
          </details>
        </form>
      </section>}
  </Shell>
}

