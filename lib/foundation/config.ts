type Environment = Readonly<Record<string, string | undefined>>

export function publicAuthConfig(env: Environment) {
  const ref = env.CCB_NEW_PROJECT_REF
  if (!ref || !/^[a-z0-9]{20}$/.test(ref) || ref === env.CCB_OLD_PROJECT_REF)
    throw Error('Confirm the new project reference.')
  const url = 'https://' + ref + '.supabase.co'
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') !== url || !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))
    throw Error('Invalid Supabase authentication configuration.')
  return { url, key }
}

export function databaseConfig(env: Environment, purpose: 'verification' | 'workspace' | 'profile' | 'trends') {
  publicAuthConfig(env)
  const raw = env[purpose === 'trends' ? 'CCB_F04_WORKER_DATABASE_URL' : purpose === 'profile' ? 'CCB_PROFILE_DATABASE_URL' : purpose === 'workspace' ? 'CCB_WORKSPACE_DATABASE_URL' : 'DATABASE_URL']
  let db: URL
  try { db = new URL(raw ?? '') } catch { throw Error('Missing or invalid database connection.') }
  const ref = env.CCB_NEW_PROJECT_REF
  if (purpose === 'trends' && ref !== 'xwywyiinrwjelzcwwgyb') throw Error('Unsupported trend project.')
  const pooled = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(db.hostname)
  const expectedUser = purpose === 'trends' ? 'ccb_f04_runner' : purpose === 'profile' ? 'ccb_p02_profile' : purpose === 'workspace' ? 'ccb_p01_reader' : 'postgres'
  if (!['postgres:', 'postgresql:'].includes(db.protocol) || db.pathname !== '/postgres' || !db.password || db.hash ||
      (db.port && db.port !== '5432') ||
      !(pooled ? db.username === expectedUser + '.' + ref : db.hostname === 'db.' + ref + '.supabase.co' && db.username === expectedUser))
    throw Error('Database project or login does not match the pinned target.')
  // Build explicit driver options. URI parameters cannot override TLS, user, database or startup settings.
  let password: string
  try { password = decodeURIComponent(db.password.replace(/%(?![a-f\d]{2})/gi, '%25')) }
  catch { throw Error('Percent-encode the password in the database URI.') }
  return { host: db.hostname, port: 5432, database: 'postgres', user: db.username,
    password, ssl: { rejectUnauthorized: true } }
}

export function adminKey(env: Environment) {
  publicAuthConfig(env)
  if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(env.SUPABASE_SECRET_KEY ?? '')) throw Error('Invalid Auth Admin configuration.')
  return env.SUPABASE_SECRET_KEY!
}
