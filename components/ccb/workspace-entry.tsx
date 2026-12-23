'use client'
import {useSyncExternalStore} from 'react'
import {subscribe,sessionActor} from '@/lib/trust-access/browser'
import {peerUser} from '@/lib/trust-access/fixtures'
import dynamic from 'next/dynamic'

// The isolated fixture app has a separate navigation and data graph.
const Opening=()=> <main className="app-loading">Opening your workspace…</main>
const CcbApp=dynamic(()=>import('./ccb-app').then(m=>m.CcbApp),{loading:Opening})

export function WorkspaceEntry(){
  const mode=useSyncExternalStore(subscribe,()=>sessionActor()===peerUser?'peer':'main',()=>'loading')
  return mode === 'loading' ? <Opening/>
    : <CcbApp key={mode} peer={mode === 'peer'} />
}
