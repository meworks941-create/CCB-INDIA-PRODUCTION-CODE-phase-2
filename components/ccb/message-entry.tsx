'use client'

import { createContext } from 'react'
import type { Pair } from '@/lib/connections/model'

export const OpenMessages = createContext<((pair: Pair) => void) | null>(null)
