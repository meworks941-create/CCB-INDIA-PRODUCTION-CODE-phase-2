import {notFound,redirect} from 'next/navigation'
import {verifiedSubject} from '@/lib/foundation/auth.server'
import {AccountAuthLayout} from '@/components/ccb/account-entry'
import {OperationalJobs} from '@/components/trust-access/operational-jobs'
import {operationStatus} from '@/app/notifications/actions'
import {signOut} from '@/app/login/actions'
export default async function OperationsPage(){
 if(!await verifiedSubject())redirect('/login')
 const data=await operationStatus()
 if(!data)notFound()
 return <AccountAuthLayout wide role="Operations" title="Event processing">
  <OperationalJobs initial={data}/>
  <form action={signOut}><button type="submit" className="small-button">Sign out</button></form>
 </AccountAuthLayout>
}
