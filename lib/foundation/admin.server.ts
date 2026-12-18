import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { publicAuthConfig, adminKey } from './config'
// Provisioning only. Ordinary requests never import this factory.
export function provisioningAuth() {
  return createClient(publicAuthConfig(process.env).url, adminKey(process.env),
    { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } }).auth.admin
}
