import { AccountAuthLayout } from '@/components/ccb/account-entry'
import { Button } from '@/components/ui/button'
import { recoverPassword } from '../login/actions'

export default async function Recovery({searchParams}:{searchParams:Promise<{error?:string}>}) {
  return <AccountAuthLayout role="Account" title="Recover your account" description="Enter the one-time recovery token supplied by your account administrator.">
    <form className="demo-login-form" action={recoverPassword}>
      <label className="form-field"><span>Recovery token</span><input className="form-control" type="password" autoComplete="off" name="token_hash" required/></label>
      <label className="form-field"><span>New password</span><input className="form-control" type="password" autoComplete="new-password" name="password" required minLength={12}/></label>
      {(await searchParams).error && <p role="alert">The recovery token or new password was not accepted.</p>}
      <Button type="submit">Reset password</Button>
    </form><a href="/login">Back to sign-in</a>
  </AccountAuthLayout>
}
