'use client'
import { createBrowserClient } from '@supabase/ssr'
// Public configuration is supplied by a server component after the project pin has been validated.
export function browserAuth(config: { url: string; key: string }) {
  if (!config.key.startsWith('sb_publishable_')) throw Error('A publishable key is required.')
  return createBrowserClient(config.url, config.key)
}
