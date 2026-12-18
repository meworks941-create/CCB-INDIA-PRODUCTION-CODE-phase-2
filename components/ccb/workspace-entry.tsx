'use client'
import {useSyncExternalStore} from 'react'
import {subscribe,sessionActor} from '@/lib/trust-access/browser'
import {peerUser} from '@/lib/trust-access/fixtures'
import {CcbApp} from './ccb-app'

export function WorkspaceEntry(){
  const mode=useSyncExternalStore(subscribe,()=>sessionActor()===peerUser?'peer':'main',()=>'loading')
  return mode === 'loading' ? <main className="app-loading">Opening your workspace…</main>
    : <CcbApp key={mode} peer={mode === 'peer'} />
}
