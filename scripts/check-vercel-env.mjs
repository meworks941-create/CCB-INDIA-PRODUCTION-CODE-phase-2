import { databaseConfig, webConfigurationIssues } from '../lib/foundation/config.ts'

// Vercel injects the target's variables before the build command. Local builds
// continue to use Next's own .env loading and need no deployment credentials.
if (process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
  const issues = webConfigurationIssues(process.env)
  const env = process.env
  const reported = env.CCB_F05_AUDIENCE_70A
  if (reported && reported !== '0' && (reported !== '1' || env.VERCEL_ENV !== 'preview' ||
      env.VERCEL_GIT_COMMIT_REF !== 'internal-preview' || env.CCB_F05_INTERNAL_DIRECTORY_69 !== '1')) {
    issues.push('CCB_F05_AUDIENCE_70A (leave off unless approved for the protected internal-preview directory)')
  }
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_GIT_COMMIT_REF === 'internal-preview') {
    if (env.VERCEL !== '1') issues.push('VERCEL')
    if (env.CCB_ENVIRONMENT !== 'internal_test') issues.push('CCB_ENVIRONMENT')
    const release = env.CCB_F05_INTERNAL_DIRECTORY_69
    if (release === '1') {
      const alias = env.VERCEL_BRANCH_URL?.toLowerCase()
      if (!alias || !/^[a-z0-9-]+\.vercel\.app$/.test(alias)) issues.push('VERCEL_BRANCH_URL')
      if (!alias || env.CCB_F05_PROTECTED_PREVIEW_HOST?.toLowerCase() !== alias)
        issues.push('CCB_F05_PROTECTED_PREVIEW_HOST (must match VERCEL_BRANCH_URL)')
      if ((env.CCB_F05_REVIEW_SECRET?.trim().length ?? 0) < 32) issues.push('CCB_F05_REVIEW_SECRET')
    } else if (release === '0') {
      console.warn('[CCB] Internal analytics disclosure paused by CCB_F05_INTERNAL_DIRECTORY_69.')
    } else {
      issues.push('CCB_F05_INTERNAL_DIRECTORY_69 (1 when approved, 0 to pause)')
    }
    if (env.CCB_F04_INGEST === '1' || env.CCB_F04_SWEEP === '1') {
      try { databaseConfig(env, 'trends') } catch { issues.push('CCB_F04_WORKER_DATABASE_URL') }
    }
    if (env.DATABASE_URL || env.SUPABASE_SECRET_KEY)
      console.warn('[CCB] Remove operator-only DATABASE_URL and SUPABASE_SECRET_KEY from Preview.')
  } else if (env.VERCEL_ENV === 'preview' && env.CCB_F05_INTERNAL_DIRECTORY_69 === '1') {
    issues.push('VERCEL_GIT_COMMIT_REF (scope Migration 69 to internal-preview)')
  }
  if (issues.length) {
    console.error('[CCB] Missing or invalid Vercel settings: ' + issues.join(', '))
    console.error('[CCB] Set them for this deployment environment and rebuild. See DEPLOYMENT.md.')
    process.exitCode = 1
  } else if (process.env.VERCEL_ENV === 'production') {
    console.info('[CCB] Production excludes internal workspaces. Use a protected Preview for internal testing.')
  }
}
