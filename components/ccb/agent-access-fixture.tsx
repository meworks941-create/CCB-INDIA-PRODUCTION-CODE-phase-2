'use client'
import {useState, type FormEvent} from 'react'
import { AccountAuthLayout } from '@/components/ccb/account-entry'
import { Button } from '@/components/ui/button'
import {fixtureDirectory} from '@/lib/trust-access/fixtures'
import {agentEmail,agentPassword,enterAgentFixture} from '@/lib/trust-access/agent'
import {switchSession} from '@/lib/trust-access/browser'
import {localDemo} from '@/lib/entitlements/local'

export default function AgentAccess(){
  const [register,setRegister]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState('')
  function submit(e:FormEvent){
    e.preventDefault()
    try {
      if (!localDemo || !['localhost','127.0.0.1','[::1]'].includes(location.hostname)) throw Error('Controlled local access required.')
      const user=enterAgentFixture(fixtureDirectory(),localStorage,email,password,register)
      switchSession(user)
      location.assign('/?workspace=agent&page=Overview')
    } catch(e){setError(e instanceof Error?e.message:'Sign-in unavailable.')}
  }
  return <AccountAuthLayout role="Agency" title={register ? 'Register an Agency' : 'Agency sign-in'}
    description={register ? 'Register the fictional Meridian Talent Studio account to manage its own campaigns.' : 'Sign in with your agency email and password.'}>
    <form className="demo-login-form" onSubmit={submit}>
      <label className="form-field"><span>Agency email</span><input className="form-control" autoComplete="username" type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label className="form-field"><span>Password</span><input className="form-control" type="password" autoComplete={register ? 'new-password' : 'current-password'}
        required value={password} onChange={e => setPassword(e.target.value)} /></label>
      {error && <p className="login-error" role="alert">{error}</p>}
      <Button type="submit">{register ? 'Register and enter workspace' : 'Sign in'}</Button>
    </form>
    <div className="account-auth-actions"><Button variant="outline" onClick={() => { setRegister(!register); setError('') }}>
      {register ? 'Use existing registration' : 'Register fictional Agency'}</Button><a href="/">Back to workspace</a></div>
    <details className="account-auth-details"><summary>Fictional account details</summary><p>{agentEmail} · {agentPassword}</p></details>
  </AccountAuthLayout>
}
