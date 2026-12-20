import {readFileSync} from 'node:fs'

// Pin local development to the checked-out branch. No release switch goes into the client bundle.
function buildBranch(){
  if(process.env.VERCEL)return process.env.VERCEL_GIT_COMMIT_REF??''
  try{return readFileSync('.git/HEAD','utf8').trim()==='ref: refs/heads/internal-preview'?'internal-preview':''}
  catch{return ''}
}
/** @type {import('next').NextConfig} */
const nextConfig = {
  env: { CCB_F05_BUILD_BRANCH:buildBranch() },
  // Separate local verification builds can run alongside the normal developer workspace.
  ...(process.env.NEXT_PUBLIC_CCB_E07_FIXTURE === 'controlled' ? {distDir:'.next-e07'} :
    process.env.NEXT_PUBLIC_CCB_E07_FIXTURE === 'variant' ? {distDir:'.next-e07-variant'} : {}),
  outputFileTracingIncludes: { '/*': ['./lib/foundation/supabase-ca.crt'] },
  // Only the public TLS root belongs in a function bundle. Credentials stay on the host.
  outputFileTracingExcludes: {
    '/*': ['./.env*', './.ccb-private/**/*', './.tmp/**/*', './docs/**/*'],
  },
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
