import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { databaseConfig } from './config.ts'
export function postgresOptions(purpose: 'verification' | 'workspace' | 'profile' | 'trends') {
  return { ...databaseConfig(process.env, purpose), ssl: { rejectUnauthorized: true,
    ca: readFileSync(join(process.cwd(), 'lib/foundation/supabase-ca.crt'), 'utf8') },
    connectionTimeoutMillis: 7000, statement_timeout: 5000, query_timeout: 7000,
    application_name: 'ccb-p01-' + purpose }
}
