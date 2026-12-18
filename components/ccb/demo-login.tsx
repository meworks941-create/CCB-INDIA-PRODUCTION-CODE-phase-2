'use client'

import { useState, type FormEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import type { WorkspaceRole } from '@/lib/ccb-data'
import { Button } from '@/components/ui/button'
import { AccountAccessLinks, AccountAuthLayout, DemoAccountRows, type DemoAccountId } from './account-entry'

const demoAccounts = [
  { email: 'creator@ccb.demo', password: 'CreatorDemo123!', label: 'Wealthcrafter', description: 'Creator workspace · @askwealthcrafter', role: 'creator' as const },
  { email: 'brand@ccb.demo', password: 'BrandDemo123!', label: 'FinEdge India', description: 'Brand workspace · Financial Technology', role: 'brand' as const },
  { email: 'brand2@ccb.demo', password: 'BrandDemo123!', label: 'UrbanLeaf Studio', description: 'Brand workspace · Lifestyle & consumer products', role: 'brand' as const },
]

type DemoLoginProps = { onLogin: (role: WorkspaceRole, brandName?: string) => void; onSelect: (id: DemoAccountId) => void }

export function DemoLogin({ onLogin, onSelect }: DemoLoginProps) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const enterWorkspace = (account: (typeof demoAccounts)[number]) => {
    onLogin(account.role, account.role === 'brand' ? account.label : undefined)
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const account = demoAccounts.find((candidate) => candidate.email === email.trim().toLowerCase() && candidate.password === password)
    if (!account) {
      setError('That email and password do not match a demo account. Use one of the credentials below.')
      return
    }
    setError('')
    enterWorkspace(account)
  }

  return <AccountAuthLayout title="Sign in to CCB India" description="Use your Creator or Brand demo credentials, or choose a demo account below.">
    <form className="demo-login-form" onSubmit={submit}>
      <label className="form-field"><span>Email</span><input className="form-control" type="email" autoComplete="username"
        value={email} onChange={event => setEmail(event.target.value)} required /></label>
      <label className="form-field"><span>Password</span><input className="form-control" type="password" autoComplete="current-password"
        value={password} onChange={event => setPassword(event.target.value)} required /></label>
      {error && <p className="login-error" role="alert">{error}</p>}
      <Button type="submit">Sign in <ArrowRight size={15} /></Button>
    </form>
    <div className="account-auth-section"><h2>Try a demonstration account</h2><DemoAccountRows onSelect={onSelect} /></div>
    <div className="account-auth-section"><h2>Account access</h2><AccountAccessLinks includeCreator={false} /></div>
    <details className="account-auth-details"><summary>Fictional sign-in credentials</summary>
      <ul>{demoAccounts.map(account => <li key={account.email}>{account.label} · {account.email} · {account.password}</li>)}</ul>
    </details>
  </AccountAuthLayout>
}
