import {agenciesVisible} from '@/lib/release-scope'
import { AccountAuthLayout } from './account-entry'
import { Button } from '@/components/ui/button'
import { signIn } from '@/app/login/actions'
import type { ParticipantKind } from '@/lib/foundation/access'

export function ParticipantLogin({kind,error}:{kind:ParticipantKind;error?:string}) {
  const role = kind==='agent'?'Agency':kind[0].toUpperCase() + kind.slice(1)
  return <AccountAuthLayout role={role} title={role + ' sign-in'}>
    <nav className="ccb-role-links" aria-label="Account type">
      {(['creator','brand','agent'] as const).filter(type=>agenciesVisible||type!=='agent').map((type,i)=><a key={type} href={['/login','/brand-access','/agent-access'][i]} aria-current={kind===type?'page':undefined}>{['Creator','Brand','Agency'][i]}</a>)}
    </nav>
    <form className="demo-login-form" action={signIn}>
      <input type="hidden" name="kind" value={kind}/>
      <label className="form-field"><span>Email address</span><input className="form-control" type="email" autoComplete="username" name="email" required maxLength={320}/></label>
      <label className="form-field"><span>Password</span><input className="form-control" type="password" autoComplete="current-password" name="password" required maxLength={4096}/></label>
      {error && <p className="login-error" role="alert">{error === 'credentials' ? 'The email or password was not accepted.' : error === 'signed-out-locally' ? 'Signed out of this browser. Remote sign-out could not be confirmed.' : 'Sign-in is temporarily unavailable.'}</p>}
      <Button type="submit">Sign in</Button>
    </form>
    <nav className="account-auth-actions" aria-label="Account access">
      <a href={'/register?kind='+kind}>Register</a>
      <a href="/account-recovery">Recover account</a>
    </nav>
  </AccountAuthLayout>
}
