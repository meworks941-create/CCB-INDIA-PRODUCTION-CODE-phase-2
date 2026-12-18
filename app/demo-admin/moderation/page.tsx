import {AdminNotices} from '@/components/trust-access/admin-notices'
import {notFound,redirect} from 'next/navigation'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {AccountAuthLayout} from '@/components/ccb/account-entry'
import {AuthenticatedSafety} from '@/components/ccb/authenticated-safety'
import {casesPage} from '@/app/commercial/actions'
import {signOut} from '@/app/login/actions'

export default async function ModerationPage(){
 if(!await verifiedSubject())redirect('/login')
 if(!(await casesPage(null,null)).ok)notFound()
 return <AccountAuthLayout wide role="Reviewer" title="Trust & Access"><AdminNotices permission="moderation.review"/>
 <AuthenticatedSafety workspace={null}/>
  <form action={signOut}><button className="small-button" type="submit">Sign out</button></form></AccountAuthLayout>
}

