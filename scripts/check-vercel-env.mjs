import { webConfigurationIssues } from '../lib/foundation/config.ts'

// Vercel injects the target's variables before the build command. Local builds
// continue to use Next's own .env loading and need no deployment credentials.
if (process.env.VERCEL === '1' || process.env.VERCEL_ENV) {
  const issues = webConfigurationIssues(process.env)
  if (issues.length) {
    console.error('[CCB] Missing or invalid Vercel settings: ' + issues.join(', '))
    console.error('[CCB] Set them for this deployment environment and rebuild. See DEPLOYMENT.md.')
    process.exitCode = 1
  } else if (process.env.VERCEL_ENV === 'production') {
    console.info('[CCB] Production excludes internal workspaces. Use a protected Preview for internal testing.')
  }
}
