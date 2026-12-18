'use client'
import {createContext,useContext} from 'react'
import type {Prepared} from '@/lib/instagram/prepare'
export const InstagramData=createContext<Prepared|null>(null)
export const useInstagram=()=>useContext(InstagramData)
