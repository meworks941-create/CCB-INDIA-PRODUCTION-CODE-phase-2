'use client'
import {BrandLogo} from '@/components/ccb/brand'
import { useEffect, useReducer, useState, type ReactNode } from 'react'
import { context, subscribe } from '../../lib/trust-access/browser'
import styles from './access.module.css'
export {styles}
export function Shell({title,children}:{title:string;children:ReactNode}) {
  return <main className={styles.shell}><section className={styles.panel}><BrandLogo/><h1>{title}</h1>{children}</section></main>
}
export function useLocalView<T>(read: () => T, subscribeToChanges = subscribe) {
  const [ready,setReady]=useState(false)
  const [,refresh]=useReducer((n:number)=>n+1,0)
  useEffect(()=>{setReady(true);return subscribeToChanges(refresh)},[subscribeToChanges])
  if (!ready) return {loading:true} as const
  try {return {value:read()} as const}
  catch {return {error:'Access records are unavailable. Reload to try again.'} as const}
}
export function useContextView<T>(read: (ctx: ReturnType<typeof context>) => T) {
  return useLocalView(() => read(context()))
}
export const issue=(error:unknown)=>error instanceof Error ? error.message:'The change could not be saved.'

