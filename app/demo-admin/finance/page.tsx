import {AdminNotices} from '@/components/trust-access/admin-notices'
import {notFound,redirect} from 'next/navigation'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {AccountAuthLayout} from '@/components/ccb/account-entry'
import {FinancialQueue} from '@/components/trust-access/financial-queue'
import {adminQueue} from '@/app/finance/actions'
import {signOut} from '@/app/login/actions'

export default async function FinancialManagement(){
 if(!await verifiedSubject())redirect('/login')
 const queue=await adminQueue()
 if(!queue.ok)notFound()
 return <AccountAuthLayout wide role="Financial reviewer" title="Financial Management">
  <AdminNotices permission="finance.reconcile"/>
 <FinancialQueue initial={queue.value}/>
  <form action={signOut}><button className="small-button" type="submit">Sign out</button></form>
 </AccountAuthLayout>
}
