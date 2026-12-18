'use client'

import {SubscriptionContext, SubscriptionPage, useWorkspaceSubscription} from './subscription'
import { useContext, useState } from 'react'
import { conversationId } from '@/lib/messaging/model'
import { Connections, NetworkContext, OrganizationConnections } from './connections'
import { OpenMessages } from './message-entry'
import type { PortfolioProjection } from '@/lib/portfolio-projection'
import { ReportProvider, SafetyReports } from './reporting'
import { ReviewProvider, ReviewActivity } from './reputation'
import { Messaging } from './messaging'
import { NotificationInbox, useNotifications } from './notifications'
import {enabled as notificationsEnabled} from '@/lib/notifications/policy'

export function OrganizationNetworking({ org }: { org: string }) {
  const access=useWorkspaceSubscription('brand',org,true)
  return <SubscriptionContext.Provider value={access}><OrganizationConnections org={org} render={portfolio => <OrganizationActivity key={org} portfolio={portfolio} />} /></SubscriptionContext.Provider>
}

export function OrganizationActivity({ portfolio }: { portfolio: PortfolioProjection | null }) {
  const network = useContext(NetworkContext)
  const pages=['Connections','Messages','Reviews','Safety reports','Subscription','Notifications'] as const
  const [page, setPage] = useState<(typeof pages)[number]>('Connections')
  const [selected, select] = useState('')
  const notifications=useNotifications(network?.actor)
  return <ReportProvider actor={network?.actor}><ReviewProvider actor={network?.actor}>
    <OpenMessages.Provider value={pair => { select(conversationId(pair)); setPage('Messages') }}>
      <nav aria-label="Organization workspace">
        {pages.filter(label=>label!=='Notifications'||notificationsEnabled).map(label => (
          <button key={label} className="small-button" aria-pressed={page === label} onClick={() => { select(''); setPage(label) }}>{label}</button>
        ))}
      </nav>
      {page==='Notifications'?<NotificationInbox controller={notifications} navigate={(destination,resource)=>{
        const supported=pages.find(label=>label===destination)
        if(supported){select(destination==='Messages'?resource:'');setPage(supported)}
        else if(destination==='Brand access')location.assign('/brand-access')
      }}/>:page==='Subscription'?<SubscriptionPage/>:page === 'Safety reports' ? <SafetyReports /> : page === 'Reviews' ? <ReviewActivity /> : page === 'Messages' ?
        <Messaging selected={selected} onSelect={select} portfolio={portfolio} /> : <Connections portfolio={portfolio} />}
    </OpenMessages.Provider>
  </ReviewProvider></ReportProvider>
}
