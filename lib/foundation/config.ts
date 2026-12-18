type Environment = Readonly<Record<string, string | undefined>>

// Public project identifier. A syntactically valid URL for a different project
// must never be accepted by an internal Vercel deployment.
const internalProject = 'xwywyiinrwjelzcwwgyb'

function authIssues(env: Environment) {
  const issues: string[] = []
  const ref = env.CCB_NEW_PROJECT_REF
  if (!ref || !/^[a-z0-9]{20}$/.test(ref) ||
      ((env.VERCEL === '1' || env.VERCEL_ENV) && ref !== internalProject))
    issues.push('CCB_NEW_PROJECT_REF')
  if (ref && ref === env.CCB_OLD_PROJECT_REF)
    issues.push('CCB_OLD_PROJECT_REF conflicts with CCB_NEW_PROJECT_REF')
  if (!ref || env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') !== 'https://' + ref + '.supabase.co')
    issues.push('NEXT_PUBLIC_SUPABASE_URL')
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''))
    issues.push('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
  return issues
}

export function publicAuthConfig(env: Environment) {
  const issues = authIssues(env)
  if (issues.length) throw Error('Missing or invalid Supabase configuration: ' + issues.join(', '))
  return { url: 'https://' + env.CCB_NEW_PROJECT_REF + '.supabase.co', key: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! }
}

export function databaseConfig(env: Environment, purpose: 'verification' | 'workspace' | 'profile' | 'trends') {
  publicAuthConfig(env)
  const raw = env[purpose === 'trends' ? 'CCB_F04_WORKER_DATABASE_URL' : purpose === 'profile' ? 'CCB_PROFILE_DATABASE_URL' : purpose === 'workspace' ? 'CCB_WORKSPACE_DATABASE_URL' : 'DATABASE_URL']
  let db: URL
  try { db = new URL(raw ?? '') } catch { throw Error('Missing or invalid database connection.') }
  const ref = env.CCB_NEW_PROJECT_REF
  if (purpose === 'trends' && ref !== internalProject) throw Error('Unsupported trend project.')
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

// Shared by the Vercel build and request boundary. No network calls or values in diagnostics.
export function webConfigurationIssues(env: Environment) {
  const issues = authIssues(env)
  const authValid = !issues.length
  if (env.VERCEL === '1' && !['production', 'preview', 'development'].includes(env.VERCEL_ENV ?? ''))
    issues.push('VERCEL_ENV (enable Vercel system variables)')
  for (const [purpose, name] of [['workspace', 'CCB_WORKSPACE_DATABASE_URL'], ['profile', 'CCB_PROFILE_DATABASE_URL']] as const) {
    if (!env[name]) issues.push(name)
    else if (authValid) {
      try { databaseConfig(env, purpose) } catch { issues.push(name) }
    }
  }
  return issues
}

export function adminKey(env: Environment) {
  publicAuthConfig(env)
  if (!/^sb_secret_[A-Za-z0-9_-]+$/.test(env.SUPABASE_SECRET_KEY ?? '')) throw Error('Invalid Auth Admin configuration.')
  return env.SUPABASE_SECRET_KEY!
}
