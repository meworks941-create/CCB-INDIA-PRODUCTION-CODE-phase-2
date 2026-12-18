import { AccountAuthLayout } from './account-entry'
import { Button } from '@/components/ui/button'
import { signIn } from '@/app/login/actions'
import type { ParticipantKind } from '@/lib/foundation/access'

export function ParticipantLogin({kind,error}:{kind:ParticipantKind;error?:string}) {
  const role = kind[0].toUpperCase() + kind.slice(1)
  return <AccountAuthLayout role={role} title={role + ' sign-in'} description="Sign in with your account email and password.">
    <form className="demo-login-form" action={signIn}>
      <input type="hidden" name="kind" value={kind}/>
      <label className="form-field"><span>Email</span><input className="form-control" type="email" autoComplete="username" name="email" required maxLength={320}/></label>
      <label className="form-field"><span>Password</span><input className="form-control" type="password" autoComplete="current-password" name="password" required maxLength={4096}/></label>
      {error && <p className="login-error" role="alert">{error === 'credentials' ? 'The email or password was not accepted.' : error === 'signed-out-locally' ? 'Signed out of this browser. Remote sign-out could not be confirmed.' : 'Sign-in is temporarily unavailable.'}</p>}
      <Button type="submit">Sign in</Button>
    </form>
    <nav className="account-auth-actions" aria-label="Account access">
      {kind !== 'creator' && <a href="/login">Creator sign-in</a>}{kind !== 'brand' && <a href="/brand-access">Brand sign-in</a>}{kind !== 'agent' && <a href="/agent-access">Agent sign-in</a>}
      <a href={'/register?kind='+kind}>Registration</a>
      <a href="/account-recovery">Recover account</a>
    </nav>
  </AccountAuthLayout>
}
