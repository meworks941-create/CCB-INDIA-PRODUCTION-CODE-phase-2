'use client'
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react'
import type {Prepared} from '@/lib/instagram/prepare'
export const InstagramData=createContext<Prepared|null>(null)
export const useInstagram=()=>useContext(InstagramData)

// Only carry presentation state across the keyed Settings → Overview remount.
// No account data, access decisions or session storage survive the navigation.
type Receipt={warning:string|null;configured:boolean;setup:string;oauth:boolean}
export const InstagramHandoff=createContext<{receipt:Receipt|null;remember:(value:Receipt)=>void}>({receipt:null,remember:()=>{}})
export function InstagramNavigation({page,children}:{page:string;children:ReactNode}){
 const [receipt,remember]=useState<Receipt|null>(null)
 useEffect(()=>{remember(null)},[page])
 const value=useMemo(()=>({receipt,remember}),[receipt])
 return <InstagramHandoff.Provider value={value}>{children}</InstagramHandoff.Provider>
}
