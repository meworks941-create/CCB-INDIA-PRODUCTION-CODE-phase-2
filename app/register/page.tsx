import {agenciesVisible} from '@/lib/release-scope'
import { AccountAuthLayout } from '@/components/ccb/account-entry'
import { signIn } from '../login/actions'
import { isKind } from '@/lib/foundation/access'
import { Button } from '@/components/ui/button'
export default async function Register({searchParams}:{searchParams:Promise<{kind?:string}>}){
 const requested=(await searchParams).kind
 const kind=isKind(requested)&&(agenciesVisible||requested!=='agent')?requested:'creator'
 return <AccountAuthLayout role={kind==='agent'?'Agency':kind==='brand'?'Brand':'Creator'} title="Activate your workspace" description="Registration is invitation-only. Use the email and temporary password issued for your account.">
 <form className="demo-login-form" action={signIn}><input type="hidden" name="kind" value={kind}/>
 <label className="form-field">Email<input className="form-control" name="email" type="email" required autoComplete="username"/></label>
 <label className="form-field">Password<input className="form-control" name="password" type="password" required autoComplete="current-password"/></label>
 <Button type="submit">Continue</Button></form>
 <a href="mailto:info@ccbindia.org?subject=CCB%20India%20workspace%20invitation%20request">Request an invitation</a>
 <a href={kind==='creator'?'/login':'/'+kind+'-access'}>Back to sign-in</a></AccountAuthLayout>
}
